#!/usr/bin/env python3
"""ws_bridge.py — a ponte de tempo real do escritório virtual.

Uma única porta (padrão 8765, só nesta máquina) faz três coisas:

1. WebSocket em ws://localhost:8765: envia ao painel o estado completo a cada
   mudança de `office-state.json` e repassa os pulsos dos hooks na hora.
2. HTTP em http://localhost:8765: abre o painel no navegador, sem CORS.
3. POST /event: recebe os pulsos de `claude_hooks_adapter.py`.

Só usa a biblioteca padrão. Requer Python 3.8 ou mais novo.

    python3 ws_bridge.py --dir office-live            # deixa rodando
    python3 ws_bridge.py --dir office-live --open     # e abre o navegador
    python3 ws_bridge.py --check                      # já está no ar?

Segurança: escuta apenas em 127.0.0.1 e ::1, confere Host e Origin, e exige uma
senha da página aberta como file://. Assim, um site qualquer aberto no navegador
não consegue ler o projeto nem mandar eventos.
"""
import argparse
import asyncio
import base64
import hashlib
import hmac
import json
import os
import secrets
import signal
import struct
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
sys.dont_write_bytecode = True      # não deixa __pycache__ no projeto do usuário
import state_updater as office  # noqa: E402

PROTOCOL = 1
GUID = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_HEAD = 16 * 1024          # cabeçalho HTTP
MAX_BODY = 64 * 1024          # corpo de POST e mensagem de cliente
MAX_QUEUE = 64                # mensagens acumuladas antes de derrubar um cliente lento
WATCH_EVERY = 0.12            # segundos entre conferências do arquivo de estado
PING_EVERY = 20.0
DEFAULT_TTL = 20000
MAX_TTL = 15 * 60 * 1000
# Os espelhos .js ficam de fora de propósito: qualquer site pode carregar um <script> de localhost.
PUBLIC = {"/" + office.DASHBOARD_FILE: "text/html; charset=utf-8",
          "/" + office.STATE_FILE: "application/json; charset=utf-8",
          "/office-replay.html": "text/html; charset=utf-8"}
LOCAL_NAMES = {"localhost", "127.0.0.1", "[::1]", "::1"}


class Refused(Exception):
    def __init__(self, status, reason):
        super().__init__(reason)
        self.status, self.reason = status, reason


def host_name(value):
    """'localhost:8765' vira 'localhost'; '[::1]:8765' vira '[::1]'."""
    value = (value or "").strip().lower()
    if value.startswith("["):
        return value.split("]")[0] + "]"
    return value.rsplit(":", 1)[0] if ":" in value else value


def is_local_origin(origin):
    parts = urllib.parse.urlsplit(origin)
    return parts.scheme in ("http", "https") and (parts.hostname or "") in LOCAL_NAMES


def clean_pulse(raw):
    """Aceita só os campos do schema, com tamanho limitado. Devolve None se não servir."""
    if not isinstance(raw, dict) or raw.get("type", "agent_state") != "agent_state":
        return None
    agent = raw.get("agent")
    status = {"error": "blocked"}.get(raw.get("status"), raw.get("status"))
    if not isinstance(agent, str) or not office.slug_id(agent) or status not in office.STATUSES:
        return None
    try:
        ttl = min(max(int(raw.get("ttl_ms", DEFAULT_TTL)), 500), MAX_TTL)
        at_ms = int(raw.get("at_ms", time.time() * 1000))
    except (TypeError, ValueError):
        return None
    pulse = {"type": "agent_state", "agent": agent, "status": status,
             "bubble": office.clip(raw.get("bubble"), office.MAX_BUBBLE),
             "tool": office.clip(raw.get("tool"), 40), "phase": "end" if raw.get("phase") == "end" else "start",
             "source": office.clip(raw.get("source") or "client", 20), "at_ms": at_ms, "ttl_ms": ttl}
    return pulse


# ---------------------------------------------------------------- quadros WebSocket (RFC 6455)

def encode_frame(opcode, payload=b""):
    size = len(payload)
    if size < 126:
        head = struct.pack("!BB", 0x80 | opcode, size)
    elif size < 1 << 16:
        head = struct.pack("!BBH", 0x80 | opcode, 126, size)
    else:
        head = struct.pack("!BBQ", 0x80 | opcode, 127, size)
    return head + payload


async def read_frame(reader):
    first, second = await reader.readexactly(2)
    if first & 0x70:
        raise Refused(1002, "extensão não negociada")
    size = second & 0x7F
    if size == 126:
        size = struct.unpack("!H", await reader.readexactly(2))[0]
    elif size == 127:
        size = struct.unpack("!Q", await reader.readexactly(8))[0]
    if not second & 0x80:
        raise Refused(1002, "cliente sem máscara")
    if size > MAX_BODY:
        raise Refused(1009, "mensagem grande demais")
    mask = await reader.readexactly(4)
    data = await reader.readexactly(size)
    if size:
        repeated = (mask * (size // 4 + 1))[:size]
        data = (int.from_bytes(data, "big") ^ int.from_bytes(repeated, "big")).to_bytes(size, "big")
    return bool(first & 0x80), first & 0x0F, data


class Client:
    def __init__(self, writer):
        self.writer = writer
        self.queue = asyncio.Queue(MAX_QUEUE)

    def send(self, message):
        """Enfileira sem esperar. Devolve False quando o cliente não está dando conta."""
        try:
            self.queue.put_nowait(encode_frame(1, message.encode("utf-8")) if isinstance(message, str) else message)
            return True
        except asyncio.QueueFull:
            return False

    async def pump(self):
        while True:
            self.writer.write(await self.queue.get())
            await self.writer.drain()


# ---------------------------------------------------------------- a ponte

class Bridge:
    def __init__(self, directory, port, quiet=False):
        self.dir = Path(directory).expanduser().resolve()
        self.port, self.quiet = port, quiet
        self.token = secrets.token_urlsafe(24)
        self.clients = set()
        self.pulses = {}          # agente -> último pulso ainda válido
        self.snapshot = None      # última mensagem de estado, já serializada
        self.stamp = None
        self.started = time.time()

    def log(self, text):
        if not self.quiet:
            print("[%s] %s" % (time.strftime("%H:%M:%S"), text), flush=True)

    # -- estado

    def read_state(self):
        """Lê o arquivo se ele mudou. A gravação é atômica, então nunca vem pela metade."""
        path = self.dir / office.STATE_FILE
        try:
            info = path.stat()
        except OSError:
            changed, self.stamp, self.snapshot = self.stamp is not None, None, None
            return changed
        stamp = (info.st_mtime_ns, info.st_size, info.st_ino)
        if stamp == self.stamp:
            return False
        try:
            state = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return False
        self.stamp = stamp
        self.snapshot = json.dumps({"type": "snapshot", "state": state}, ensure_ascii=False, separators=(",", ":"))
        return True

    async def watch(self):
        while True:
            await asyncio.sleep(WATCH_EVERY)
            if self.read_state():
                self.broadcast(self.snapshot or json.dumps({"type": "empty"}))

    def broadcast(self, message):
        for client in list(self.clients):
            if not client.send(message):
                self.clients.discard(client)
                client.writer.close()

    def accept_pulse(self, raw):
        pulse = clean_pulse(raw)
        if not pulse:
            return False
        last = self.pulses.get(pulse["agent"])
        if last and pulse["at_ms"] < last["at_ms"]:
            return True           # hooks assíncronos podem chegar fora de ordem: vale o mais novo
        self.pulses[pulse["agent"]] = pulse
        self.broadcast(json.dumps(pulse, ensure_ascii=False, separators=(",", ":")))
        return True

    def live_pulses(self):
        now = time.time() * 1000
        self.pulses = {k: p for k, p in self.pulses.items() if p["at_ms"] + p["ttl_ms"] > now}
        return self.pulses.values()

    # -- HTTP

    async def handle(self, reader, writer):
        try:
            try:
                head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 10)
            except (asyncio.IncompleteReadError, asyncio.LimitOverrunError, asyncio.TimeoutError):
                return
            lines = head.decode("latin-1").split("\r\n")
            parts = lines[0].split(" ")
            if len(parts) != 3:
                return
            headers = {}
            for line in lines[1:]:
                name, colon, value = line.partition(":")
                if colon:
                    headers[name.strip().lower()] = value.strip()
            method, url = parts[0], urllib.parse.urlsplit(parts[1])
            try:
                if host_name(headers.get("host")) not in LOCAL_NAMES:
                    raise Refused(403, "Host não permitido")
                if headers.get("upgrade", "").lower() == "websocket":
                    await self.websocket(reader, writer, url, headers)
                elif method == "POST" and url.path == "/event":
                    await self.post_event(reader, writer, headers)
                elif method in ("GET", "HEAD"):
                    self.get(writer, method, url.path)
                else:
                    raise Refused(405, "Método não permitido")
            except Refused as stop:
                self.reply(writer, stop.status, {"ok": False, "error": stop.reason})
            await writer.drain()
        except (ConnectionError, asyncio.IncompleteReadError):
            pass
        finally:
            writer.close()

    @staticmethod
    def reply(writer, status, body, kind="application/json; charset=utf-8", head_only=False, extra=()):
        data = body if isinstance(body, bytes) else json.dumps(body, ensure_ascii=False).encode("utf-8")
        words = {200: "OK", 302: "Found", 400: "Bad Request", 403: "Forbidden", 404: "Not Found",
                 405: "Method Not Allowed", 413: "Payload Too Large", 415: "Unsupported Media Type"}
        lines = ["HTTP/1.1 %d %s" % (status, words.get(status, "Error")), "Content-Type: " + kind,
                 "Content-Length: %d" % len(data), "Cache-Control: no-store", "Connection: close",
                 "X-Content-Type-Options: nosniff", "Cross-Origin-Resource-Policy: same-origin",
                 "X-Frame-Options: SAMEORIGIN", *extra]
        writer.write(("\r\n".join(lines) + "\r\n\r\n").encode("latin-1") + (b"" if head_only else data))

    def get(self, writer, method, path):
        if path == "/":
            return self.reply(writer, 302, b"", extra=("Location: /" + office.DASHBOARD_FILE,))
        if path == "/health":
            return self.reply(writer, 200, {
                "ok": True, "service": "virtual-office", "protocol": PROTOCOL, "dir": str(self.dir),
                "clients": len(self.clients), "has_state": self.snapshot is not None,
                "uptime_s": round(time.time() - self.started)}, head_only=method == "HEAD")
        if path not in PUBLIC:
            raise Refused(404, "Não encontrado")
        file = self.dir / path.lstrip("/")
        if not file.is_file() and path == "/" + office.DASHBOARD_FILE:
            file = office.TEMPLATE        # ainda sem projeto: mostra o painel vazio
        try:
            data = file.read_bytes()
        except OSError:
            raise Refused(404, "Não encontrado")
        self.reply(writer, 200, data, PUBLIC[path], method == "HEAD")

    async def post_event(self, reader, writer, headers):
        origin = headers.get("origin")
        if origin and not is_local_origin(origin):
            raise Refused(403, "Origin não permitido")
        if not headers.get("content-type", "").lower().startswith("application/json"):
            raise Refused(415, "Envie application/json")
        try:
            size = int(headers.get("content-length", ""))
        except ValueError:
            raise Refused(400, "Falta Content-Length")
        if not 0 < size <= MAX_BODY:
            raise Refused(413, "Corpo grande demais")
        try:
            body = json.loads((await asyncio.wait_for(reader.readexactly(size), 5)).decode("utf-8"))
        except (ValueError, asyncio.TimeoutError):
            raise Refused(400, "JSON inválido")
        pulses = body if isinstance(body, list) else [body]
        accepted = sum(1 for p in pulses[:50] if self.accept_pulse(p))
        self.reply(writer, 200 if accepted else 400, {"ok": bool(accepted), "accepted": accepted,
                                                      "clients": len(self.clients)})

    # -- WebSocket

    def authorize(self, url, origin):
        """Sem Origin = programa local. http://localhost = o próprio painel. file:// precisa da senha."""
        if origin is None or is_local_origin(origin):
            return
        given = urllib.parse.parse_qs(url.query).get("token", [""])[0]
        if (origin == "null" or origin.startswith("file:")) and hmac.compare_digest(given.encode(), self.token.encode()):
            return
        raise Refused(403, "Origin não permitido")

    async def websocket(self, reader, writer, url, headers):
        self.authorize(url, headers.get("origin"))
        key = headers.get("sec-websocket-key", "")
        if headers.get("sec-websocket-version") != "13" or not key:
            raise Refused(400, "Handshake inválido")
        accept = base64.b64encode(hashlib.sha1(key.encode("latin-1") + GUID).digest()).decode("ascii")
        writer.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                      "Sec-WebSocket-Accept: %s\r\n\r\n" % accept).encode("ascii"))
        client = Client(writer)
        if self.read_state():
            self.broadcast(self.snapshot or json.dumps({"type": "empty"}))
        client.send(json.dumps({"type": "hello", "protocol": PROTOCOL, "has_state": self.snapshot is not None}))
        if self.snapshot:
            client.send(self.snapshot)
        for pulse in self.live_pulses():
            client.send(json.dumps(pulse, ensure_ascii=False))
        self.clients.add(client)
        self.log("painel conectado (%d)" % len(self.clients))
        pump = asyncio.ensure_future(client.pump())
        ping = asyncio.ensure_future(self.keep_alive(client))
        code = 1000
        try:
            await self.listen(reader, client)
        except Refused as stop:
            code = stop.status
        except (ConnectionError, asyncio.IncompleteReadError):
            code = None
        finally:
            self.clients.discard(client)
            pump.cancel(), ping.cancel()
            if code:
                try:
                    writer.write(encode_frame(8, struct.pack("!H", code)))
                    await writer.drain()
                except ConnectionError:
                    pass
            self.log("painel saiu (%d)" % len(self.clients))

    async def keep_alive(self, client):
        while True:
            await asyncio.sleep(PING_EVERY)
            client.send(encode_frame(9))

    async def listen(self, reader, client):
        parts, opened = [], False
        while True:
            final, opcode, data = await read_frame(reader)
            if opcode == 8:
                return
            if opcode == 9:
                client.send(encode_frame(10, data))
                continue
            if opcode == 10:
                continue
            if opcode in (1, 2) and opened or opcode == 0 and not opened or opcode not in (0, 1, 2):
                raise Refused(1002, "sequência de quadros inválida")
            parts.append(data)
            opened = not final
            if sum(map(len, parts)) > MAX_BODY:
                raise Refused(1009, "mensagem grande demais")
            if final:
                self.on_message(client, b"".join(parts))
                parts = []

    def on_message(self, client, data):
        try:
            message = json.loads(data.decode("utf-8"))
        except ValueError:
            return
        kind = message.get("type") if isinstance(message, dict) else None
        if kind == "agent_state":
            self.accept_pulse(message)
        elif kind == "get_state":
            client.send(self.snapshot or json.dumps({"type": "empty"}))
        elif kind == "ping":
            client.send(json.dumps({"type": "pong", "at_ms": int(time.time() * 1000)}))

    # -- ciclo de vida

    async def run(self, open_browser=False):
        self.dir.mkdir(parents=True, exist_ok=True)
        ignore = self.dir / ".gitignore"
        if not ignore.exists():
            ignore.write_text("*\n", encoding="utf-8")
        servers = [await asyncio.start_server(self.handle, "127.0.0.1", self.port, limit=MAX_HEAD)]
        self.port = servers[0].sockets[0].getsockname()[1]
        try:                                   # navegadores tentam ::1 primeiro em "localhost"
            servers.append(await asyncio.start_server(self.handle, "::1", self.port, limit=MAX_HEAD))
        except OSError:
            pass
        self.read_state()
        note = self.dir / office.BRIDGE_FILE
        office.Office.write_atomic(note, "window.__officeBridge && window.__officeBridge(%s);\n"
                                   % json.dumps({"port": self.port, "token": self.token}))
        os.chmod(note, 0o600)
        url = "http://localhost:%d/" % self.port
        print("Escritório em tempo real: %s" % url, flush=True)
        print("WebSocket: ws://localhost:%d   pasta: %s   (Ctrl+C encerra)" % (self.port, self.dir), flush=True)
        if open_browser:
            webbrowser.open(url)
        watcher = asyncio.ensure_future(self.watch())
        stop = asyncio.Event()
        for name in ("SIGINT", "SIGTERM"):
            try:
                asyncio.get_running_loop().add_signal_handler(getattr(signal, name), stop.set)
            except (NotImplementedError, AttributeError):     # Windows usa KeyboardInterrupt
                pass
        try:
            await stop.wait()
        finally:
            watcher.cancel()
            for client in list(self.clients):
                client.writer.close()
            for server in servers:
                server.close()
            try:
                note.unlink()
            except OSError:
                pass


def probe(port, timeout=0.6):
    """Descobre se já há uma ponte nesta porta. Devolve o /health ou None."""
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        with opener.open("http://127.0.0.1:%d/health" % port, timeout=timeout) as answer:
            data = json.loads(answer.read(4096).decode("utf-8"))
            return data if data.get("service") == "virtual-office" else None
    except (OSError, ValueError, urllib.error.URLError):
        return None


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dir", default=os.environ.get("OFFICE_DIR", "office-live"), help="pasta do escritório")
    parser.add_argument("--port", type=int, default=int(os.environ.get("OFFICE_PORT", "8765")))
    parser.add_argument("--open", action="store_true", help="abre o painel no navegador")
    parser.add_argument("--quiet", action="store_true", help="não registra conexões")
    parser.add_argument("--check", action="store_true", help="só diz se a ponte está no ar (código 0 = sim)")
    args = parser.parse_args(argv)

    running = probe(args.port) if args.port else None
    if args.check:
        print("No ar: porta %d, pasta %s, %d painel(is)." % (args.port, running["dir"], running["clients"])
              if running else "Nenhuma ponte na porta %d." % args.port)
        return 0 if running else 1
    wanted = str(Path(args.dir).expanduser().resolve())
    if running and running["dir"] == wanted:
        print("A ponte desta pasta já está no ar: http://localhost:%d/" % args.port)
        return 0
    if running:
        print("A porta %d já serve outro escritório (%s). Escolha outra com --port." % (args.port, running["dir"]),
              file=sys.stderr)
        return 2
    try:
        asyncio.run(Bridge(args.dir, args.port, args.quiet).run(args.open))
    except KeyboardInterrupt:
        pass
    except OSError as exc:
        print("Não consegui abrir a porta %d: %s. Tente outra com --port." % (args.port, exc), file=sys.stderr)
        return 1
    print("Ponte encerrada.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
