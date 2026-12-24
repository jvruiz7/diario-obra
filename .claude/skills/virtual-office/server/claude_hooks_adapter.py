#!/usr/bin/env python3
"""claude_hooks_adapter.py — liga os hooks do Claude Code ao escritório virtual.

O Claude Code chama este script a cada ferramenta usada, passando um JSON pela
entrada padrão. O script descobre qual agente do escritório está por trás da
ação, escreve um balão curto ("Editando api.py") e manda o pulso para a ponte
(`ws_bridge.py`). Se a ponte estiver desligada, grava o pulso no campo
`agent_state` de `office-state.json`, que o painel também lê.

    python3 claude_hooks_adapter.py --print-config   # mostra o trecho do settings
    python3 claude_hooks_adapter.py --install        # instala em .claude/settings.local.json
    python3 claude_hooks_adapter.py --uninstall      # remove

Duas promessas:
- Nunca atrapalha o Claude: sai sempre com código 0, sem escrever na saída, e
  desiste rápido se a ponte não responder.
- Só o necessário sai daqui: nome da ferramenta, nome do arquivo (sem a pasta) e
  a primeira palavra do comando. Conteúdo de arquivo, comando completo, texto do
  pedido e resultado de ferramenta nunca são enviados nem gravados.
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parent.parent / "scripts"))
sys.dont_write_bytecode = True      # não deixa __pycache__ no projeto do usuário
import state_updater as office  # noqa: E402

BINDINGS_FILE = ".office-bindings.json"
POST_TIMEOUT = 0.5
LONG = 10 * 60 * 1000          # enquanto a ferramenta roda
SHORT = 6000                   # depois que ela termina
NOTICE = 15000

# Evento -> filtro de ferramentas (None = o evento não usa filtro).
EVENTS = {"SessionStart": None, "UserPromptSubmit": None, "PreToolUse": "*", "PostToolUse": "*",
          "PostToolUseFailure": "*", "PermissionRequest": "*", "Notification": None,
          "SubagentStart": None, "SubagentStop": None, "PreCompact": None, "Stop": None, "SessionEnd": None}

BUILTIN_TYPES = {"explore": "researcher", "plan": "architect", "claude-code-guide": "researcher",
                 "web-fetch": "researcher"}
SPARE = ("dev-1", "dev-2", "dev-3", "dev-4", "designer", "researcher", "architect")

# Balões por especialidade; sem especialidade, vale o texto geral de `describe`.
FLAVOR = {
    "intel": {"search": "Analisando concorrente", "read": "Lendo dossiê", "edit": "Montando a matriz"},
    "social": {"search": "Caçando tendências", "read": "Vendo referências", "edit": "Roteirizando ganchos"},
    "copy": {"search": "Buscando vozes do cliente", "edit": "Escrevendo a copy"},
    "ads": {"search": "Conferindo benchmarks", "read": "Revisando UTMs", "edit": "Ajustando campanhas"},
    "qa": {"read": "Revisando", "search": "Checando a fonte", "edit": "Anotando o parecer"},
    "architect": {"edit": "Desenhando o plano", "read": "Estudando"},
    "designer": {"edit": "Desenhando", "search": "Buscando referências"},
}


# ---------------------------------------------------------------- o que mostrar

def base_name(value):
    name = re.split(r"[\\/]", str(value or "").rstrip("\\/"))[-1]
    return re.sub(r"[\x00-\x1f]", "", name)[:32]


def first_command(command):
    """'cd app && API_KEY=x npm test' vira ('npm', True). Só a palavra do programa sai daqui."""
    testing = bool(re.search(r"\b(pytest|vitest|jest|playwright|go test|cargo test|(npm|pnpm|yarn|bun)( run)? test)\b",
                             str(command)))
    for piece in re.split(r"&&|\|\||;|\n|\|", str(command or "")):
        for word in piece.split():
            if re.match(r"^\w+=", word) or word in ("sudo", "env", "time", "nohup", "exec", "timeout", "command"):
                continue
            word = base_name(word.strip("\"'()"))
            if word in ("cd", "set", "export", "source", "mkdir", "") or word.isdigit():
                break
            return (word if re.fullmatch(r"[A-Za-z0-9._+-]{1,20}", word) else ""), testing
    return "", testing


def describe(tool, data, role):
    """Devolve (status, balão) para uma ferramenta que está começando."""
    data = data if isinstance(data, dict) else {}
    flavor = FLAVOR.get(role, {})
    name = base_name(data.get("file_path") or data.get("notebook_path") or data.get("path"))
    if tool in ("Edit", "MultiEdit", "Write", "NotebookEdit"):
        verb = flavor.get("edit") or ("Criando" if tool == "Write" else "Editando")
        return "working", "%s %s" % (verb, name) if verb in ("Criando", "Editando") and name else \
            "%s: %s" % (verb, name) if name else verb + " arquivo..."
    if tool == "Read":
        verb = flavor.get("read", "Lendo")
        return "thinking", ("%s %s" if verb in ("Lendo", "Revisando", "Estudando") else "%s: %s") % (verb, name) \
            if name else verb + "..."
    if tool in ("Grep", "Glob", "LS"):
        return "thinking", "Procurando nos arquivos"
    if tool == "WebSearch":
        return "thinking", flavor.get("search", "Pesquisando na web")
    if tool == "WebFetch":
        return "thinking", flavor.get("search", "Lendo uma página")
    if tool in ("Bash", "PowerShell"):
        program, testing = first_command(data.get("command"))
        if testing:
            return "working", "Rodando os testes"
        if program == "git":
            return "working", "Organizando o git"
        return "working", "Rodando %s" % program if program else "Usando o terminal"
    if tool in ("Agent", "Task"):
        return "handoff", "Delegando uma tarefa"
    if tool in ("TodoWrite", "TaskCreate", "TaskUpdate", "TaskList"):
        return "thinking", "Organizando as tarefas"
    if tool == "Skill":
        return "thinking", "Consultando o manual"
    if tool in ("AskUserQuestion", "ExitPlanMode"):
        return "blocked", "Esperando você responder"
    if tool.startswith("mcp__"):
        server = re.sub(r"[^A-Za-z0-9 _-]", "", tool.split("__")[1] if tool.count("__") else "")[:20]
        return "working", "Usando %s" % server.replace("_", " ")
    return "working", "Usando %s" % re.sub(r"[^A-Za-z0-9_-]", "", tool)[:24]


# ---------------------------------------------------------------- de quem é a ação

class Desk:
    """Descobre e lembra qual agente do escritório corresponde a cada agente do Claude Code."""

    def __init__(self, directory):
        self.dir = directory
        self.path = directory / BINDINGS_FILE
        self.state = self._read(directory / office.STATE_FILE)
        self.map = self._read(self.path)
        self.roles = {a["id"]: a["role"] for a in office.ROSTER}
        self.enabled = [a["id"] for a in office.ROSTER]
        if self.state.get("agents"):
            self.roles = {a["id"]: a["role"] for a in self.state["agents"]}
            self.enabled = [a["id"] for a in self.state["agents"] if a.get("enabled")]

    @staticmethod
    def _read(path):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else {}
        except (OSError, ValueError):
            return {}

    def bind(self, key, agent):
        """agent=None desfaz o vínculo. Relê antes de gravar: vários hooks rodam ao mesmo tempo."""
        current = self._read(self.path)
        if agent is None:
            if key not in current:
                return
            current.pop(key)
        elif current.get(key) == agent:
            return
        else:
            current.pop(key, None)
            current[key] = agent
        while len(current) > 60:
            current.pop(next(iter(current)))
        self.map = current
        try:
            office.Office.write_atomic(self.path, json.dumps(current, ensure_ascii=False))
        except OSError:
            pass

    def by_type(self, kind):
        kind = str(kind or "").split(":")[-1].strip().lower()
        if kind in self.enabled:
            return kind
        match = next((i for i in self.enabled if self.roles[i] == kind), None)
        if match:
            return match
        guess = BUILTIN_TYPES.get(kind)
        return guess if guess in self.enabled else None

    def resolve(self, payload):
        sub = payload.get("agent_id")
        if not sub:
            main = self.map.get("main:" + str(payload.get("session_id") or ""))
            return main if main in self.enabled else "ceo"
        known = self.map.get(sub)
        if known in self.enabled:
            return known
        agent = self.by_type(payload.get("agent_type"))
        if not agent:
            taken = set(self.map.values()) | {a["id"] for a in self.state.get("agents", []) if a.get("task")}
            free = [i for i in SPARE if i in self.enabled]
            agent = next((i for i in free if i not in taken), free[0] if free else None)
        if agent:
            self.bind(sub, agent)
        return agent

    def learn(self, payload, worked):
        """Comandos do state_updater dizem quem é quem: `start dev-1 T4` veste o crachá do dev-1.

        Só vale depois que o comando deu certo (`worked`); um passo recusado não troca ninguém de mesa."""
        command = str((payload.get("tool_input") or {}).get("command") or "")
        if "state_updater.py" not in command and not re.search(r"\boffice\s+(start|quick|review|submit|done)\b|\$\{?(OFFICE|O|U)\b", command):
            return False
        key = payload.get("agent_id") or "main:" + str(payload.get("session_id") or "")
        calls = re.findall(r"(?:state_updater\.py[\"']?|\$\{?\w+\}?|\boffice)\s+(start|quick|submit|review|approve|reject|done)\s+"
                                    r"([A-Za-z0-9_-]+)", command)
        for verb, who in calls if worked else ():
            if verb in ("start", "quick") and who in self.enabled:
                self.bind(key, who)
            elif verb == "review":
                task = next((t for t in self.state.get("tasks", []) if t["id"] == who), None)
                self.bind(key, task["reviewer"] if task else "qa")
            elif not payload.get("agent_id"):
                self.bind(key, None)
        return bool(calls) or "state_updater.py" in command


# ---------------------------------------------------------------- do hook ao pulso

def to_pulse(payload, desk):
    event = payload.get("hook_event_name")
    tool = str(payload.get("tool_name") or "")
    if event in ("PreToolUse", "PostToolUse", "PostToolUseFailure") and tool in ("Bash", "PowerShell"):
        if desk.learn(payload, event == "PostToolUse"):
            return None        # o próprio state_updater já anima esse passo
    agent = desk.resolve(payload)
    if not payload.get("agent_id") and event in ("Stop", "UserPromptSubmit", "SessionStart", "Notification",
                                                 "PreCompact"):
        agent = "ceo"          # quem conversa com o usuário é sempre a direção
    if event == "SessionEnd":
        desk.bind("main:" + str(payload.get("session_id") or ""), None)
        return None
    if not agent:
        return None
    pulse = {"type": "agent_state", "agent": agent, "tool": tool, "phase": "start", "ttl_ms": NOTICE}
    role = desk.roles.get(agent, "")
    if event == "PreToolUse":
        pulse["status"], pulse["bubble"] = describe(tool, payload.get("tool_input"), role)
        pulse["ttl_ms"] = LONG
    elif event == "PostToolUse":
        pulse.update(status="thinking", bubble=describe(tool, payload.get("tool_input"), role)[1],
                     phase="end", ttl_ms=SHORT)
    elif event == "PostToolUseFailure":
        if payload.get("is_interrupt"):
            pulse.update(status="idle", bubble="Interrompido", phase="end", ttl_ms=SHORT)
        else:
            pulse.update(status="blocked", bubble="Deu erro, tentando de novo", phase="end", ttl_ms=NOTICE)
    elif event == "PermissionRequest":
        pulse.update(status="blocked", bubble="Preciso da sua permissão", ttl_ms=LONG)
    elif event == "Notification":
        waiting = payload.get("notification_type") == "permission_prompt"
        if not waiting and payload.get("notification_type") != "idle_prompt":
            return None
        pulse.update(status="blocked" if waiting else "idle", ttl_ms=LONG if waiting else NOTICE,
                     bubble="Preciso da sua permissão" if waiting else "Esperando você")
    elif event == "UserPromptSubmit":
        pulse.update(status="thinking", bubble="Lendo o pedido")
    elif event == "SessionStart":
        if payload.get("source") not in ("startup", "resume"):
            return None
        pulse.update(status="thinking", bubble="Abrindo o escritório")
    elif event == "SubagentStart":
        pulse.update(status="thinking", bubble="Assumindo a tarefa")
    elif event == "SubagentStop":
        pulse.update(status="done", bubble="Terminei minha parte", phase="end")
        desk.bind(payload.get("agent_id"), None)
    elif event == "PreCompact":
        pulse.update(status="thinking", bubble="Organizando as anotações")
    elif event == "Stop":
        pulse.update(status="done", bubble="Pronto, sua vez", phase="end")
    else:
        return None
    pulse.update(bubble=office.clip(pulse["bubble"], office.MAX_BUBBLE), at_ms=int(time.time() * 1000), source="hook")
    return pulse


def bridge_port(directory):
    try:
        text = (directory / office.BRIDGE_FILE).read_text(encoding="utf-8")
        return int(re.search(r'"port":\s*(\d+)', text).group(1))
    except (OSError, AttributeError, ValueError):
        return None


def send(pulse, directory):
    """Ponte primeiro; se ela não atender, o próprio arquivo de estado."""
    port = os.environ.get("OFFICE_PORT") or bridge_port(directory)
    if port:
        request = urllib.request.Request("http://127.0.0.1:%d/event" % int(port), method="POST",
                                         data=json.dumps(pulse).encode("utf-8"),
                                         headers={"Content-Type": "application/json"})
        try:
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))   # localhost nunca passa por proxy
            with opener.open(request, timeout=POST_TIMEOUT):
                return "bridge"
        except (OSError, urllib.error.URLError):
            pass
    shop = office.Office(directory)
    if not shop.state_path.exists():
        return "none"
    with shop.lock(timeout=2):
        shop.load()
        pulses, now = shop.state["agent_state"], pulse["at_ms"]
        last = pulses.get(pulse["agent"])
        if last and last["at_ms"] > now:
            return "stale"
        shop.state["agent_state"] = {k: p for k, p in pulses.items() if p["at_ms"] + p["ttl_ms"] > now}
        shop.state["agent_state"][pulse["agent"]] = {k: v for k, v in pulse.items() if k not in ("type", "agent")}
        shop.save()
    return "file"


def office_dir(payload):
    if os.environ.get("OFFICE_DIR"):
        base = Path(os.environ.get("CLAUDE_PROJECT_DIR") or payload.get("cwd") or ".")
        return base / Path(os.environ["OFFICE_DIR"]).expanduser()
    for base in (os.environ.get("CLAUDE_PROJECT_DIR"), payload.get("cwd")):
        if base and (Path(base) / "office-live").is_dir():
            return Path(base) / "office-live"
    return None


def run_hook():
    payload = json.loads(sys.stdin.buffer.read(4 << 20).decode("utf-8"))
    directory = office_dir(payload)
    if not directory or not directory.is_dir():
        return                      # sem escritório aberto neste projeto: nada a fazer
    pulse = to_pulse(payload, Desk(directory))
    if pulse:
        send(pulse, directory)


# ---------------------------------------------------------------- instalação

def hook_command(project):
    """Dentro do projeto o caminho usa $CLAUDE_PROJECT_DIR, para funcionar em qualquer máquina."""
    python = "python" if os.name == "nt" else "python3"
    try:
        inside = HERE.relative_to(Path(project).resolve()).as_posix()
        return '%s "$CLAUDE_PROJECT_DIR"/%s' % (python, inside if re.fullmatch(r"[\w./-]+", inside) else '"%s"' % inside)
    except ValueError:
        return '%s "%s"' % (python, HERE.as_posix())


def config(project):
    hooks = {}
    for event, matcher in EVENTS.items():
        group = {"hooks": [{"type": "command", "command": hook_command(project), "timeout": 5, "async": True}]}
        if matcher:
            group = dict(matcher=matcher, **group)
        hooks[event] = [group]
    return {"hooks": hooks}


def is_ours(group):
    return any(HERE.name in str(h.get("command", "")) for h in group.get("hooks", []))


def edit_settings(path, project, install):
    path = Path(path)
    current = {}
    if path.exists():
        text = path.read_text(encoding="utf-8")
        current = json.loads(text) if text.strip() else {}
        if not isinstance(current, dict):
            raise ValueError("%s não é um objeto JSON" % path)
        path.with_name(path.name + ".bak-office").write_text(text, encoding="utf-8")
    hooks = current.setdefault("hooks", {})
    for event in list(hooks):
        hooks[event] = [g for g in hooks[event] if not is_ours(g)]
        if not hooks[event]:
            del hooks[event]
    if install:
        for event, groups in config(project)["hooks"].items():
            hooks.setdefault(event, []).extend(groups)
    if not hooks:
        del current["hooks"]
    path.parent.mkdir(parents=True, exist_ok=True)
    office.Office.write_atomic(path, json.dumps(current, ensure_ascii=False, indent=2) + "\n")
    print("%s em %s" % ("Hooks do escritório instalados" if install else "Hooks do escritório removidos", path))
    if install:
        print("Eventos: " + ", ".join(EVENTS))
        print("Se a sessão atual não reagir, abra uma nova sessão do Claude Code neste projeto.")


def main():
    if len(sys.argv) == 1:
        try:
            run_hook()
        except Exception as exc:                      # um painel nunca pode travar o trabalho
            if os.environ.get("OFFICE_DEBUG"):
                print("escritório: %s: %s" % (type(exc).__name__, exc), file=sys.stderr)
        return 0
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except (AttributeError, ValueError):
        pass
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--print-config", action="store_true", help="mostra o trecho de hooks para colar no settings")
    parser.add_argument("--install", action="store_true", help="acrescenta os hooks, guardando cópia do arquivo")
    parser.add_argument("--uninstall", action="store_true", help="remove só os hooks do escritório")
    parser.add_argument("--project", default=os.environ.get("CLAUDE_PROJECT_DIR") or ".", help="pasta do projeto")
    parser.add_argument("--settings", help="arquivo (padrão: .claude/settings.local.json do projeto)")
    args = parser.parse_args()
    if args.print_config:
        print(json.dumps(config(args.project), ensure_ascii=False, indent=2))
        return 0
    if args.install == args.uninstall:
        parser.error("escolha --print-config, --install ou --uninstall")
    try:
        edit_settings(args.settings or Path(args.project) / ".claude" / "settings.local.json", args.project, args.install)
    except (OSError, ValueError) as exc:
        print("ERRO: %s" % exc, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
