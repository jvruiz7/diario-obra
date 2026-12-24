#!/usr/bin/env python3
"""state_updater.py — o "motor de regras" do escritório virtual.

Cada comando lê `office-state.json`, valida a transição contra o protocolo,
grava o novo estado de forma atômica e registra um evento que o
`office-dashboard.html` transforma em movimento, balão e cartão no Kanban.

O arquivo `office-state.json` é a fonte da verdade. Com `server/ws_bridge.py`
ligado, cada gravação chega ao painel por WebSocket na hora; sem ele, o painel
lê o próprio arquivo, então nada depende de servidor.

Só usa a biblioteca padrão. Requer Python 3.8 ou mais novo.

Uso rápido:
    python3 state_updater.py init --project "Loja" --request "Criar a loja" --type technical
    python3 state_updater.py task add "Desenhar o checkout" --to designer
    python3 state_updater.py start designer T1 --say "Rascunhando o checkout"
    python3 state_updater.py submit designer T1 --artifact checkout.html
    python3 state_updater.py review T1
    python3 state_updater.py approve T1 --notes "Abri em 360px e 1440px, sem quebra"
    python3 state_updater.py finish --summary "Checkout pronto"

Pedido pequeno, em dois comandos:
    python3 state_updater.py quick dev-1 "Corrigir o frete" --say "Lendo o cálculo"
    python3 state_updater.py done --artifact frete.py --notes "Rodei 3 CEPs; total confere"

Ajuda completa: `state_updater.py --help` e `state_updater.py COMANDO --help`.
"""
import argparse
import contextlib
import copy
import datetime as dt
import hashlib
import io
import json
import os
import re
import shutil
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

SCHEMA_VERSION = "1.3"
STATE_FILE = "office-state.json"
MIRROR_FILE = "office-state.js"
EVENTS_FILE = "office-events.jsonl"
DASHBOARD_FILE = "office-dashboard.html"
BRIDGE_FILE = "office-bridge.js"   # porta e senha da ponte; escrito por server/ws_bridge.py
LOCK_FILE = ".office.lock"
TEMPLATE = Path(__file__).resolve().parent.parent / "templates" / DASHBOARD_FILE
EMBED_MARK = '<script type="application/json" id="office-embedded">null</script>'

MAX_EVENTS_IN_STATE = 160   # o histórico completo fica em office-events.jsonl
MAX_ROWS_IN_STATE = 12      # linhas de tabela por entregável no painel
MAX_CELL = 160
MAX_BUBBLE = 60
ESCALATE_AFTER = 3          # devoluções do QA antes de escalar ao CEO

THEMES = ("cozy", "dark_studio")
TIMES = ("auto", "morning", "golden", "night")
STATUSES = ("idle", "thinking", "working", "handoff", "blocked", "done")
COLUMNS = ("todo", "doing", "review", "done")
COLUMN_LABELS = {"todo": "A Fazer", "doing": "Em Andamento", "review": "Em Revisão", "done": "Concluído"}
ACCESSORIES = ("none", "tie", "hardhat", "glasses", "headphones", "beret", "magnifier",
               "fedora", "phone", "visor", "pencil", "cap")

# ---------------------------------------------------------------- elenco

ROSTER = [
    dict(id="ceo", name="Augusta", short="CEO", title="CEO / Diretora", role="ceo",
         color="#D9A21B", accessory="tie", desk="desk_ceo"),
    dict(id="architect", name="Tales", short="Arquiteto", title="Arquiteto / Planejador", role="architect",
         color="#1FA39A", accessory="hardhat", desk="desk_architect"),
    dict(id="researcher", name="Íris", short="Pesquisa", title="Pesquisadora / Analista", role="researcher",
         color="#A9713F", accessory="glasses", desk="desk_researcher"),
    dict(id="dev-1", name="Bento", short="Dev 1", title="Construtor / Dev", role="dev",
         color="#3B7DDD", accessory="headphones", desk="desk_dev_1"),
    dict(id="dev-2", name="Lia", short="Dev 2", title="Construtora / Dev", role="dev",
         color="#27A8D6", accessory="headphones", desk="desk_dev_2"),
    dict(id="dev-3", name="Caio", short="Dev 3", title="Construtor / Dev", role="dev",
         color="#4C6FA8", accessory="cap", desk="desk_dev_3"),
    dict(id="dev-4", name="Nara", short="Dev 4", title="Construtora / Dev", role="dev",
         color="#2B8C8C", accessory="headphones", desk="desk_dev_4"),
    dict(id="designer", name="Mia", short="Designer", title="Designer / UI", role="designer",
         color="#E8628F", accessory="beret", desk="desk_designer"),
    dict(id="qa", name="Otto", short="QA", title="QA / Revisor Crítico", role="qa",
         color="#C8403A", accessory="magnifier", desk="desk_qa"),
    dict(id="intel", name="Ravi", short="Concorrência", title="Analista de Concorrência & Produto",
         role="intel", color="#8A8F3D", accessory="fedora", desk="war_room_intel"),
    dict(id="social", name="Zoe", short="Social Media", title="Estrategista de Social Media & Trends",
         role="social", color="#F08A24", accessory="phone", desk="social_studio"),
    dict(id="copy", name="Theo", short="Copywriter", title="Copywriter de Conversão",
         role="copy", color="#7465C9", accessory="pencil", desk="copy_desk"),
    dict(id="ads", name="Malu", short="Tráfego Pago", title="Gestora de Tráfego Pago & Performance",
         role="ads", color="#2FA866", accessory="visor", desk="ads_control_room"),
]
DEV_IDS = ("dev-1", "dev-2", "dev-3", "dev-4")
CORE = ("ceo", "qa")

DESKS = ("desk_ceo", "desk_architect", "desk_researcher", "desk_dev_1", "desk_dev_2", "desk_dev_3",
         "desk_dev_4", "desk_designer", "desk_qa", "desk_flex_1", "desk_flex_2",
         "war_room_intel", "social_studio", "copy_desk", "ads_control_room")
SHARED = ("meeting", "coffee", "kanban", "whiteboard", "library")
LOCATIONS = DESKS + SHARED
LOCATION_ALIASES = {"desk_dev": "desk_dev_1", "desk_intel": "war_room_intel", "war_room": "war_room_intel",
                    "desk_social": "social_studio", "desk_copy": "copy_desk", "desk_ads": "ads_control_room",
                    "ads_room": "ads_control_room", "desk": None}

# ---------------------------------------------------------------- tipos de projeto

PROJECT_TYPES = {
    "technical": dict(label="Projeto técnico",
                      team=("architect", "researcher", "designer"), devs=2, required=()),
    "product": dict(label="Produto",
                    team=("architect", "researcher", "designer", "intel", "copy"), devs=2,
                    required=("intel", "architect")),
    "growth": dict(label="Aquisição e crescimento",
                   team=("designer", "social", "copy", "ads"), devs=1,
                   required=("social", "copy", "ads")),
    "launch": dict(label="Lançamento completo",
                   team=("architect", "researcher", "designer", "intel", "social", "copy", "ads"), devs=2,
                   required=("intel", "architect", "social", "copy", "ads")),
}
# ---------------------------------------------------------------- tamanho do pedido

# O tamanho decide a equipe e as etapas; o QA existe em todos.
#   small   só quem faz, QA e CEO; `quick` abre e `done` confere, aprova e encerra
#   medium  só os papéis que têm tarefa; as regras da rota valem para quem participa
#   large   a rota inteira, com os papéis obrigatórios
SIZES = {
    "small": dict(label="Pequeno", most=2),
    "medium": dict(label="Médio", most=5),
    "large": dict(label="Grande", most=None),
}
SIZE_NAMES = {"small": "small", "pequeno": "small", "medium": "medium", "medio": "medium", "médio": "medium",
              "large": "large", "grande": "large", "auto": "auto"}

# Se o papel de origem produziu algo e o destino está ativo, o handoff é obrigatório.
MANDATORY_HANDOFFS = (("intel", "architect"), ("intel", "copy"),
                      ("social", "copy"), ("social", "designer"), ("ads", "qa"))

# ---------------------------------------------------------------- entregáveis estruturados

BASIS = {"verified": "Verificado", "estimate": "Estimativa", "hypothesis": "Hipótese"}
KINDS = {
    "competitor_matrix": dict(label="Matriz de concorrentes", basis=True, columns=(
        ("name", "Concorrente"), ("type", "Tipo"), ("positioning", "Posicionamento"),
        ("price", "Preço"), ("strengths", "Pontos fortes"), ("gap", "Gap / dor"))),
    "social_playbook": dict(label="Playbook social", basis=True, columns=(
        ("format", "Formato"), ("hook", "Gancho"), ("retention", "Retenção"),
        ("angle", "Ângulo"), ("proof", "Prova social"))),
    "media_plan": dict(label="Plano de mídia", basis=True, columns=(
        ("platform", "Plataforma"), ("funnel", "Funil"), ("audience", "Público"),
        ("creative", "Criativo"), ("budget", "Orçamento"), ("target", "Meta CPA/ROAS"))),
    "utm_spec": dict(label="Especificação de UTMs", basis=False, columns=(
        ("source", "source"), ("medium", "medium"), ("campaign", "campaign"),
        ("content", "content"), ("url", "Destino"))),
    "ab_test_backlog": dict(label="Backlog de testes A/B", basis=False, columns=(
        ("hypothesis", "Hipótese"), ("variant_a", "A"), ("variant_b", "B"),
        ("metric", "Métrica"), ("priority", "Prioridade"))),
    "copy_deck": dict(label="Deck de copy", basis=False, columns=(
        ("piece", "Peça"), ("headline", "Headline"), ("body", "Texto"), ("cta", "CTA"))),
}
AUDIT_CHECKS = {
    "policies": "Políticas de anúncio",
    "claims": "Promessas e provas",
    "utm": "UTMs",
    "funnel_match": "Funil × landing page",
    "rejection_risk": "Risco de rejeição",
}


DEFAULT_UI = {"theme_mode": "cozy", "time_of_day": "auto", "updated_at": None}


class OfficeError(Exception):
    """Transição recusada pelo protocolo. A mensagem diz como corrigir."""


# ---------------------------------------------------------------- utilidades

def now():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def clip(text, limit):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    return text if len(text) <= limit else text[:limit - 1].rstrip() + "…"


def slug_id(text):
    return bool(re.fullmatch(r"[a-z0-9][a-z0-9-]{0,30}", text or ""))


def norm_status(value):
    value = {"error": "blocked", "erro": "blocked"}.get(value, value)
    if value not in STATUSES:
        raise OfficeError("Status inválido: %s. Use: %s." % (value, ", ".join(STATUSES)))
    return value


def indexed(items):
    return {item["id"]: item for item in items}


def diff_state(old, new):
    """Só o que mudou. O dashboard reaplica isto para reconstruir qualquer momento."""
    out = {}
    for key in ("project", "meeting"):
        before, after = old.get(key) or {}, new.get(key) or {}
        changed = {k: v for k, v in after.items() if before.get(k, "\0") != v}
        if changed:
            out[key] = copy.deepcopy(changed)
    for key in ("agents", "tasks"):
        before, after = indexed(old.get(key, [])), indexed(new.get(key, []))
        changed = {}
        for ident, item in after.items():
            prev = before.get(ident, {})
            fields = {k: v for k, v in item.items() if prev.get(k, "\0") != v}
            if fields:
                changed[ident] = copy.deepcopy(fields)
        for ident in before:
            if ident not in after:
                changed[ident] = None
        if changed:
            out[key] = changed
    return out


def fingerprint(path):
    """sha256 de um arquivo ou de uma pasta inteira."""
    digest = hashlib.sha256()
    path = Path(path)
    if path.is_dir():
        files = sorted(p for p in path.rglob("*") if p.is_file())
    else:
        files = [path]
    for item in files:
        if path.is_dir():
            digest.update(item.relative_to(path).as_posix().encode("utf-8"))
        with open(item, "rb") as handle:
            for chunk in iter(lambda: handle.read(1 << 20), b""):
                digest.update(chunk)
    return digest.hexdigest()


def is_url(text):
    return bool(re.match(r"https?://", str(text)))


# ---------------------------------------------------------------- persistência

class Office:
    def __init__(self, directory):
        self.dir = Path(directory).expanduser().resolve()
        self.root = self.dir.parent
        self.state = None
        self.pending = []
        self._base = {}

    # -- arquivos

    @property
    def state_path(self):
        return self.dir / STATE_FILE

    @contextmanager
    def lock(self, timeout=20.0):
        """Trava do sistema operacional: some sozinha se o processo morrer."""
        self.dir.mkdir(parents=True, exist_ok=True)
        handle = open(self.dir / LOCK_FILE, "a+b")
        deadline, held = time.time() + timeout, False
        try:
            while not held:
                try:
                    if os.name == "nt":
                        import msvcrt
                        handle.seek(0)
                        msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
                    else:
                        import fcntl
                        fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                    held = True
                except OSError:
                    if time.time() > deadline:
                        raise OfficeError("O escritório está ocupado há mais de %d s. Tente de novo." % timeout)
                    time.sleep(0.02)
            yield
        finally:
            if held and os.name == "nt":
                import msvcrt
                try:
                    handle.seek(0)
                    msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
                except OSError:
                    pass
            handle.close()

    @staticmethod
    def write_atomic(path, text):
        fd, tmp = tempfile.mkstemp(dir=str(path.parent), prefix=".tmp-", suffix=path.suffix)
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(text)
            os.chmod(tmp, 0o644)
            for attempt in range(40):
                try:
                    os.replace(tmp, path)
                    return
                except PermissionError:   # Windows: o navegador está lendo o arquivo
                    if attempt == 39:
                        raise
                    time.sleep(0.05)
        finally:
            if os.path.exists(tmp):
                os.unlink(tmp)

    def load(self):
        if not self.state_path.exists():
            raise OfficeError("Nenhum escritório aberto em %s. Rode `init` primeiro "
                              "(ou aponte a pasta certa com --dir)." % self.dir)
        try:
            self.state = json.loads(self.state_path.read_text(encoding="utf-8"))
        except ValueError as exc:
            raise OfficeError("%s está corrompido (%s). O histórico continua em %s."
                              % (self.state_path, exc, EVENTS_FILE))
        self.state["ui"] = dict(DEFAULT_UI, **(self.state.get("ui") or {}))
        self.state.setdefault("agent_state", {})
        self.state["schema_version"] = SCHEMA_VERSION
        self._base = copy.deepcopy(self.state)
        return self.state

    def save(self):
        self.state["updated_at"] = now()
        self.state["kanban"] = {column: [t["id"] for t in self.state["tasks"] if t["column"] == column]
                                for column in COLUMNS}
        if self.pending:
            with open(self.dir / EVENTS_FILE, "a", encoding="utf-8", newline="\n") as handle:
                for event in self.pending:
                    handle.write(json.dumps(event, ensure_ascii=False, separators=(",", ":")) + "\n")
            self.pending = []
        self.state["events"] = self.state["events"][-MAX_EVENTS_IN_STATE:]
        self.write_atomic(self.state_path, json.dumps(self.state, ensure_ascii=False, indent=1))
        # Espelho .js: é o que permite acompanhar ao vivo abrindo o HTML direto do disco (file://),
        # onde o navegador bloqueia fetch() mas deixa carregar <script>.
        compact = json.dumps(self.state, ensure_ascii=True, separators=(",", ":"))
        self.write_atomic(self.dir / MIRROR_FILE,
                          "window.__officeState && window.__officeState(%s);\n" % compact)

    # -- consultas

    def agent(self, ident, enabled=True):
        found = indexed(self.state["agents"]).get(ident)
        if not found:
            raise OfficeError("Agente desconhecido: %s. Elenco: %s."
                              % (ident, ", ".join(a["id"] for a in self.state["agents"])))
        if enabled and not found["enabled"]:
            raise OfficeError("%s está desativado neste projeto. Ative com `team enable %s`." % (ident, ident))
        return found

    def task(self, ident):
        found = indexed(self.state["tasks"]).get(ident)
        if not found:
            raise OfficeError("Tarefa desconhecida: %s. Existentes: %s."
                              % (ident, ", ".join(t["id"] for t in self.state["tasks"]) or "nenhuma"))
        return found

    def by_role(self, role):
        return [a for a in self.state["agents"] if a["role"] == role and a["enabled"]]

    def location(self, text, agent=None):
        if text == "desk" and agent:
            return agent["desk"]
        text = LOCATION_ALIASES.get(text, text)
        everyone = indexed(self.state["agents"])
        if text in everyone:
            return everyone[text]["desk"]
        if text not in LOCATIONS:
            raise OfficeError("Local inválido: %s. Use um destes: %s." % (text, ", ".join(LOCATIONS)))
        return text

    def relpath(self, path):
        if is_url(path):
            return str(path)
        full = Path(path).expanduser()
        full = full if full.is_absolute() else Path.cwd() / full
        try:
            return Path(os.path.relpath(str(full), str(self.root))).as_posix()
        except ValueError:     # Windows: outra unidade de disco
            return full.as_posix()

    def abspath(self, rel):
        path = Path(rel)
        return path if path.is_absolute() else self.root / path

    # -- eventos

    def emit(self, kind, agent=None, **fields):
        """Fecha um passo: o evento carrega em `set` tudo que mudou desde o anterior."""
        self.refresh_project_status()
        self.state["seq"] += 1
        event = {"seq": self.state["seq"], "at": now(), "type": kind}
        if agent:
            actor = self.agent(agent, enabled=False)
            event.update(agent=agent, to=actor["location"], status=actor["status"])
            self.state["agent_state"].pop(agent, None)   # o passo registrado vale mais que o pulso dos hooks
            if actor["bubble"]:
                event["bubble"] = actor["bubble"]
        for key, value in fields.items():
            if value not in (None, "", [], {}):
                event[key] = value
        event["set"] = diff_state(self._base, self.state)
        self._base = copy.deepcopy(self.state)
        self.state["events"].append(event)
        self.pending.append(event)
        return event

    def refresh_project_status(self):
        project = self.state["project"]
        if project["status"] in ("done",):
            return
        if any(t["blocked"] for t in self.state["tasks"]) or \
                any(a["status"] == "blocked" for a in self.state["agents"]):
            project["status"] = "blocked"
        elif any(t["column"] != "todo" for t in self.state["tasks"]):
            project["status"] = "running"
        else:
            project["status"] = "planning"

    def release(self, agent, status="idle", bubble=""):
        """Solta a tarefa atual e manda o agente para o café."""
        agent.update(status=status, bubble=clip(bubble, MAX_BUBBLE), task=None, location="coffee", files=[])


@contextmanager
def session(directory, write=True):
    office = Office(directory)
    if not office.state_path.exists():      # não cria pasta por engano só para ler
        office.load()
    with office.lock():
        office.load()
        yield office
        if write:
            office.save()


def within(args):
    """O escritório que um comando composto já abriu, ou um novo."""
    return contextlib.nullcontext(args.office) if getattr(args, "office", None) else session(args.dir)


def say_ok(office, text, hint=None):
    print("#%d %s" % (office.state["seq"], text))
    if hint:
        print("   próximo: " + hint)


# ---------------------------------------------------------------- init

def new_agent(base, enabled):
    agent = dict(base)
    agent.update(enabled=enabled, location="coffee", status="idle", bubble="", task=None, files=[])
    return agent


def size_name(text):
    size = SIZE_NAMES.get(str(text).strip().lower())
    if not size:
        raise OfficeError("Tamanho inválido: %s. Use pequeno, medio, grande ou auto." % text)
    return size


def size_for(count, kind):
    """O tamanho que o plano pede. Lançamento completo é grande por definição."""
    if kind == "launch":
        return "large"
    if not count:                      # sem plano ainda: vale o que a rota promete
        return "large" if PROJECT_TYPES[kind]["required"] else "medium"
    return next((name for name, size in SIZES.items() if size["most"] and count <= size["most"]), "large")


def project_size(office):
    return office.state["project"].get("size") or "large"      # estado anterior à versão 1.3


def required_roles(office):
    """Papéis que a rota exige. Fora do tamanho grande, só os que já têm tarefa."""
    wanted = PROJECT_TYPES[office.state["project"]["type"]]["required"]
    if project_size(office) == "large":
        return wanted
    present = {office.agent(t["assignee"], enabled=False)["role"] for t in office.state["tasks"]}
    return tuple(role for role in wanted if role in present)


def set_size(office, size, text):
    office.state["project"].update(size=size, size_label=SIZES[size]["label"])
    office.emit("team", None, text=text)


def grow(office):
    """O pedido cresceu no meio do caminho? O escritório cresce junto, salvo se o tamanho foi fixado."""
    project = office.state["project"]
    if not project.get("size_auto"):
        return
    size, order = size_for(len(office.state["tasks"]), project["type"]), list(SIZES)
    if order.index(size) > order.index(project_size(office)):
        set_size(office, size, "O pedido cresceu: agora é %s" % SIZES[size]["label"].lower())
        missing = [r for r in required_roles(office)
                   if not any(office.agent(t["assignee"], enabled=False)["role"] == r for t in office.state["tasks"])]
        print("O pedido cresceu: tamanho %s.%s" % (SIZES[size]["label"].lower(), " A rota %s passa a exigir tarefa de %s "
              "(ou fixe com `size medio`)." % (project["type"], ", ".join(missing)) if missing else ""))


def cmd_size(args):
    with session(args.dir) as office:
        size, project = size_name(args.size), office.state["project"]
        project["size_auto"] = size == "auto"
        if size == "auto":
            size = size_for(len(office.state["tasks"]), project["type"])
        set_size(office, size, "Tamanho do pedido: %s" % SIZES[size]["label"].lower())
        for role in required_roles(office):
            if not office.by_role(role):
                join(office, next(a for a in office.state["agents"] if a["role"] == role))
        say_ok(office, "tamanho %s" % SIZES[size]["label"].lower())


def join(office, agent):
    """Quem recebe tarefa entra na equipe. Devolve True se a pessoa estava fora."""
    if agent["enabled"]:
        return False
    if any(a["enabled"] and a["desk"] == agent["desk"] and a["id"] != agent["id"] for a in office.state["agents"]):
        raise OfficeError("A mesa %s está ocupada." % agent["desk"])
    agent["enabled"] = True
    office.release(agent)
    office.emit("team", None, text="%s entrou no time" % agent["name"])
    print("%s entrou na equipe" % agent["id"])
    return True


def read_plan(source):
    plan = json.loads(Path(source).read_text(encoding="utf-8"))
    plan = plan if isinstance(plan, dict) else {"tasks": plan}
    if not isinstance(plan.get("tasks"), list):
        raise OfficeError("O plano precisa de uma lista \"tasks\".")
    return plan


def cmd_init(args):
    open_office(args, read_plan(args.plan) if args.plan else {"tasks": []})


def open_office(args, plan):
    office = Office(args.dir)
    kind = PROJECT_TYPES[args.type]
    size = size_name(args.size)
    auto = size == "auto"
    if auto:
        size = size_for(len(plan["tasks"]), args.type)
    guests, assigned = plan.get("team") or [], {t.get("assignee") or t.get("to") for t in plan["tasks"]}
    without = {x.strip() for x in (args.without or "").split(",") if x.strip()}
    extra = {x.strip() for x in (args.with_ or "").split(",") if x.strip()}
    known = {a["id"] for a in ROSTER}
    for ident in sorted(x for x in without & assigned if x):
        raise OfficeError("%s tem tarefa no plano: tire de --without ou passe a tarefa a outro." % ident)
    for ident in without | extra:
        if ident not in known:
            raise OfficeError("Agente desconhecido: %s. Elenco: %s." % (ident, ", ".join(sorted(known))))
    for ident in without:
        if ident in CORE:
            raise OfficeError("%s não pode sair: todo projeto passa pelo QA e volta ao CEO." % ident)
        if size == "large" and ident in kind["required"]:
            raise OfficeError("%s é obrigatório em projeto grande do tipo %s. Escolha outro --type ou --size se ele "
                              "não se aplica." % (ident, args.type))
    whole = size == "large"
    devs = (kind["devs"] if whole else 0) if args.devs is None else args.devs
    if not 0 <= devs <= 4:
        raise OfficeError("--devs aceita de 0 a 4.")
    active = (set(CORE) | set(kind["team"] if whole else ()) | set(DEV_IDS[:devs]) | extra | assigned) - without

    with office.lock():
        duty = None
        if office.state_path.exists():
            office.load()
            if office.state["project"]["status"] != "done" and not args.force:
                raise OfficeError("Já existe um projeto aberto aqui: \"%s\". Encerre com `finish`, use outra "
                                  "pasta com --dir, ou recomece com --force (o anterior é arquivado)."
                                  % office.state["project"]["name"])
            duty = office.state.get("duty")        # o plantão é do escritório, não do projeto
            archive = office.dir / "archive" / time.strftime("%Y%m%d-%H%M%S")
            archive.mkdir(parents=True, exist_ok=True)
            for name in (STATE_FILE, EVENTS_FILE):
                if (office.dir / name).exists():
                    shutil.move(str(office.dir / name), str(archive / name))
            print("Projeto anterior arquivado em %s" % archive)
        stamp = now()
        office.pending, office._base = [], {}
        office.state = {
            "schema_version": SCHEMA_VERSION,
            "run_id": "%s-%s" % (time.strftime("%Y%m%d%H%M%S"), os.urandom(3).hex()),
            "seq": 0, "created_at": stamp, "updated_at": stamp,
            "project": {"name": clip(args.project, 80), "request": clip(args.request, 600), "type": args.type,
                        "type_label": kind["label"], "size": size, "size_label": SIZES[size]["label"],
                        "size_auto": auto, "status": "planning", "summary": "", "deliverables": [],
                        "started_at": stamp, "finished_at": None},
            "ui": dict(DEFAULT_UI, theme_mode=args.theme or "cozy", updated_at=stamp if args.theme else None),
            "meeting": {"active": False, "topic": "", "attendees": []},
            "kanban": {column: [] for column in COLUMNS}, "agent_state": {},
            "agents": [new_agent(a, a["id"] in active) for a in ROSTER],
            "tasks": [], "approved_files": {}, "events": [],
        }
        if duty:
            office.state["duty"] = duty
        ceo = office.agent("ceo")
        ceo.update(location="desk_ceo", status="thinking", bubble="Projeto novo na mesa!")
        office.emit("project", "ceo", text="Pedido recebido: " + clip(args.request, 200))
        for guest in guests:
            hire(office, **guest)
        if plan["tasks"]:
            add_tasks(office, plan["tasks"])
        office.save()
        if not TEMPLATE.exists():
            raise OfficeError("Não achei o painel em %s." % TEMPLATE)
        shutil.copyfile(str(TEMPLATE), str(office.dir / DASHBOARD_FILE))
        # O painel é efêmero: não deve ir parar no repositório do projeto por acidente.
        ignore = office.dir / ".gitignore"
        if not ignore.exists():
            ignore.write_text("*\n", encoding="utf-8")
    print("Escritório aberto: %s (%s, tamanho %s)" % (office.state["project"]["name"], kind["label"],
                                                       SIZES[size]["label"].lower()))
    print("Equipe: " + ", ".join(a["id"] for a in office.state["agents"] if a["enabled"]))
    print("Painel: %s" % (office.dir / DASHBOARD_FILE).as_uri())
    print("Tempo real: python3 \"%s\" --dir \"%s\" (WebSocket em ws://localhost:8765)"
          % (Path(__file__).resolve().parent.parent / "server" / "ws_bridge.py", office.dir))
    if not plan["tasks"]:
        print("   próximo: `task add \"título\" --to AGENTE` para cada tarefa")


# ---------------------------------------------------------------- tarefas

def add_tasks(office, items):
    created = []
    for item in items:
        number = 1 + max([int(m.group(1)) for m in
                          (re.fullmatch(r"T(\d+)", t["id"]) for t in office.state["tasks"]) if m] or [0])
        ident = item.get("id") or "T%d" % number
        if ident in indexed(office.state["tasks"]):
            raise OfficeError("Já existe uma tarefa %s." % ident)
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,12}", ident):
            raise OfficeError("ID de tarefa inválido: %s (use até 12 letras, números, - ou _)." % ident)
        title = clip(item.get("title"), 90)
        if not title:
            raise OfficeError("Toda tarefa precisa de um título.")
        assignee = office.agent(item.get("assignee") or item.get("to") or "", enabled=False)
        join(office, assignee)
        reviewer = "ceo" if assignee["role"] == "qa" else "qa"
        task = {"id": ident, "title": title, "detail": clip(item.get("detail"), 600), "column": "todo",
                "assignee": assignee["id"], "reviewer": reviewer,
                "depends_on": list(item.get("depends_on") or []), "progress": 0, "blocked": "",
                "rework": 0, "artifacts": [], "reviews": [], "audit": {}, "handoffs": [],
                "created_at": now(), "started_at": None, "done_at": None}
        office.state["tasks"].append(task)
        created.append(ident)
    everyone = indexed(office.state["tasks"])
    for ident in created:
        for dep in everyone[ident]["depends_on"]:
            if dep not in everyone:
                raise OfficeError("%s depende de %s, que não existe." % (ident, dep))
    check_cycles(everyone)
    ceo = office.agent("ceo")
    if not ceo["task"] and office.state["project"]["status"] != "done":
        ceo.update(location="kanban", status="working", bubble="Distribuindo tarefas")
    office.emit("plan", "ceo", tasks=created,
                text="%d %s no quadro" % (len(created), "tarefa nova" if len(created) == 1 else "tarefas novas"))
    grow(office)
    return created


def check_cycles(tasks):
    state = {}

    def visit(ident, trail):
        if state.get(ident) == 2:
            return
        if state.get(ident) == 1:
            raise OfficeError("Dependência circular: %s." % " → ".join(trail + [ident]))
        state[ident] = 1
        for dep in tasks[ident]["depends_on"]:
            if dep in tasks:
                visit(dep, trail + [ident])
        state[ident] = 2

    for ident in tasks:
        visit(ident, [])


def cmd_task(args):
    with session(args.dir, write=args.action != "list") as office:
        if args.action == "add":
            if not args.value or not args.to:
                raise OfficeError("Uso: task add \"título\" --to AGENTE [--depends T1,T2] [--detail TEXTO]")
            deps = [x.strip() for x in (args.depends or "").split(",") if x.strip()]
            created = add_tasks(office, [dict(id=args.id, title=args.value, assignee=args.to,
                                              depends_on=deps, detail=args.detail)])
            if office.state["project"]["status"] == "done":
                office.state["project"].update(status="running", finished_at=None)
            say_ok(office, "%s criada para %s" % (created[0], args.to))
        elif args.action == "import":
            plan = read_plan(args.value)
            for guest in plan.get("team") or []:
                hire(office, **guest)
            created = add_tasks(office, plan["tasks"])
            say_ok(office, "%d tarefas criadas: %s" % (len(created), ", ".join(created)))
        elif args.action == "edit":
            task = office.task(args.value)
            if args.title:
                task["title"] = clip(args.title, 90)
            if args.detail:
                task["detail"] = clip(args.detail, 600)
            if args.depends is not None:
                task["depends_on"] = [x.strip() for x in args.depends.split(",") if x.strip()]
                for dep in task["depends_on"]:
                    office.task(dep)
                check_cycles(indexed(office.state["tasks"]))
            if args.to:
                if task["column"] not in ("todo",):
                    raise OfficeError("%s já começou. Use `handoff ... --reassign` para trocar o responsável."
                                      % task["id"])
                new = office.agent(args.to, enabled=False)
                join(office, new)
                task["assignee"] = new["id"]
                task["reviewer"] = "ceo" if new["role"] == "qa" else "qa"
            office.emit("task", None, task=task["id"], text="Tarefa ajustada: " + task["title"])
            say_ok(office, "%s ajustada" % task["id"])
        elif args.action == "remove":
            task = office.task(args.value)
            if task["column"] not in ("todo",):
                raise OfficeError("Só dá para remover tarefa em A Fazer. %s está em %s."
                                  % (task["id"], COLUMN_LABELS[task["column"]]))
            users = [t["id"] for t in office.state["tasks"] if task["id"] in t["depends_on"]]
            if users:
                raise OfficeError("%s é dependência de %s." % (task["id"], ", ".join(users)))
            office.state["tasks"].remove(task)
            office.emit("task", None, text="Tarefa removida: " + task["title"])
            say_ok(office, "%s removida" % task["id"])
        else:
            print_tasks(office)


def cmd_start(args):
    with within(args) as office:
        agent, task = office.agent(args.agent), office.task(args.task)
        if task["column"] in ("review", "done"):
            raise OfficeError("%s está em %s. %s" % (
                task["id"], COLUMN_LABELS[task["column"]],
                "Espere o parecer do revisor." if task["column"] == "review" else "Use `reopen` para reabrir."))
        if agent["task"] and agent["task"] != task["id"]:
            raise OfficeError("%s já está em %s. Entregue com `submit`, ou dê a tarefa a outro agente."
                              % (agent["id"], agent["task"]))
        if task["assignee"] != agent["id"]:
            if task["column"] == "doing":
                raise OfficeError("%s está com %s. Use `handoff %s %s --task %s --reassign`."
                                  % (task["id"], task["assignee"], task["assignee"], agent["id"], task["id"]))
            if agent["role"] != office.agent(task["assignee"], enabled=False)["role"]:
                raise OfficeError("%s é de %s. Troque com `task edit %s --to %s` se foi intencional."
                                  % (task["id"], task["assignee"], task["id"], agent["id"]))
            task["assignee"] = agent["id"]
        waiting = [d for d in task["depends_on"] if office.task(d)["column"] != "done"]
        if waiting:
            raise OfficeError("%s depende de %s, ainda sem aprovação do QA." % (task["id"], ", ".join(waiting)))
        gate_architecture(office, agent)
        fresh = task["column"] == "todo"
        task.update(column="doing", blocked="", started_at=task["started_at"] or now(),
                    progress=max(5, task["progress"]) if fresh else task["progress"])
        agent.update(task=task["id"], location=agent["desk"], status=norm_status(args.status), files=[],
                     bubble=clip(args.say or task["title"], MAX_BUBBLE))
        office.emit("start", agent["id"], task=task["id"],
                    text=("Começou: " if fresh else "Retomou: ") + task["title"])
        settle_ceo(office, except_id=agent["id"])
        say_ok(office, "%s em %s → %s" % (agent["id"], task["id"], agent["location"]),
               "faça o trabalho e depois `submit %s %s --artifact ARQUIVO`" % (agent["id"], task["id"]))


def settle_ceo(office, except_id=None):
    """Quando o trabalho começa, o CEO sai do quadro e volta à sala para acompanhar."""
    ceo = office.agent("ceo")
    if ceo["id"] != except_id and not ceo["task"] and ceo["location"] == "kanban":
        ceo.update(location="desk_ceo", status="thinking", bubble="Acompanhando a equipe")
        office.emit("idle", "ceo", quiet=True)


def gate_architecture(office, agent):
    """Projeto de produto: a leitura de mercado vem antes de fechar o escopo."""
    project = office.state["project"]
    if agent["role"] != "architect" or "intel" not in required_roles(office):
        return
    ready = [t for t in office.state["tasks"] if t["column"] == "done"
             and office.agent(t["assignee"], enabled=False)["role"] == "intel"
             and any(a["kind"] == "competitor_matrix" for a in t["artifacts"])]
    if not ready:
        raise OfficeError("Projeto do tipo %s: a arquitetura só começa depois que o dossiê de concorrência "
                          "(com competitor_matrix) for aprovado pelo QA." % project["type"])
    if not handoff_done(office, "intel", "architect"):
        raise OfficeError("Falta entregar o dossiê ao arquiteto: "
                          "`brief intel architect --task %s --say \"principal gap\"`." % ready[-1]["id"])


def cmd_progress(args):
    with session(args.dir) as office:
        agent = office.agent(args.agent)
        if not agent["task"]:
            raise OfficeError("%s não tem tarefa em andamento. Use `start` antes." % agent["id"])
        task = office.task(agent["task"])
        if args.pct is not None:
            if not 0 <= args.pct <= 100:
                raise OfficeError("--pct vai de 0 a 100.")
            task["progress"] = args.pct
        for path in args.file or []:
            rel = office.relpath(path)
            agent["files"] = ([f for f in agent["files"] if f != rel] + [rel])[-8:]
        if args.status:
            agent["status"] = norm_status(args.status)
        if args.say:
            agent["bubble"] = clip(args.say, MAX_BUBBLE)
        office.emit("progress", agent["id"], task=task["id"], text=clip(args.say or "", 200),
                    progress=task["progress"])
        say_ok(office, "%s %s em %d%%" % (agent["id"], task["id"], task["progress"]))


def cmd_say(args):
    with session(args.dir) as office:
        agent = office.agent(args.agent)
        agent["bubble"] = clip(args.text, MAX_BUBBLE)
        if args.status:
            agent["status"] = norm_status(args.status)
        office.emit("say", agent["id"], task=agent["task"], text=clip(args.text, 240))
        say_ok(office, "%s: %s" % (agent["id"], agent["bubble"]))


def cmd_move(args):
    with session(args.dir) as office:
        agent = office.agent(args.agent)
        origin = agent["location"]
        agent["location"] = office.location(args.location, agent)
        if args.status:
            agent["status"] = norm_status(args.status)
        if args.say is not None:
            agent["bubble"] = clip(args.say, MAX_BUBBLE)
        office.emit("move", agent["id"], task=agent["task"], text=clip(args.say or "", 200), **{"from": origin})
        say_ok(office, "%s: %s → %s" % (agent["id"], origin, agent["location"]))


# ---------------------------------------------------------------- entregáveis

def load_data(kind, source):
    """Lê e valida a prévia estruturada de um entregável."""
    spec = KINDS[kind]
    raw = json.loads(Path(source).read_text(encoding="utf-8"))
    if isinstance(raw, list):
        raw = {"rows": raw}
    rows = raw.get("rows") or []
    if not rows:
        raise OfficeError("%s: o JSON precisa de \"rows\" com ao menos uma linha." % source)
    keys = [c[0] for c in spec["columns"]]
    clean = []
    for number, row in enumerate(rows, 1):
        filled = [k for k in keys if str(row.get(k, "")).strip()]
        if len(filled) < 2:
            raise OfficeError("%s, linha %d: preencha as colunas de %s: %s."
                              % (source, number, kind, ", ".join(keys)))
        item = {k: clip(row.get(k, ""), MAX_CELL) for k in keys}
        basis = row.get("basis")
        if spec["basis"] and basis not in BASIS:
            raise OfficeError("%s, linha %d: informe \"basis\": verified, estimate ou hypothesis. O leitor precisa "
                              "saber o que é dado e o que é suposição." % (source, number))
        if basis:
            if basis not in BASIS:
                raise OfficeError("%s, linha %d: basis inválido (%s)." % (source, number, basis))
            if basis == "verified" and not str(row.get("source_ref", "")).strip():
                raise OfficeError("%s, linha %d: \"verified\" exige \"source_ref\" (link ou arquivo consultado). "
                                  "Sem fonte, marque como estimate ou hypothesis." % (source, number))
            item["basis"] = basis
            item["source_ref"] = clip(row.get("source_ref", ""), 240)
        if kind == "utm_spec":
            check_utm(source, number, row)
        clean.append(item)
    return {"rows": clean[:MAX_ROWS_IN_STATE], "total": len(clean),
            "highlights": [clip(x, 200) for x in (raw.get("highlights") or [])][:8],
            "anti_features": [clip(x, 200) for x in (raw.get("anti_features") or [])][:8]}


def check_utm(source, number, row):
    for key in ("source", "medium", "campaign"):
        value = str(row.get(key, ""))
        if not re.fullmatch(r"[a-z0-9][a-z0-9_.\-]*|\{\{?[\w.\-]+\}?\}", value):
            raise OfficeError("%s, linha %d: utm_%s=\"%s\" inválido. Use minúsculas, sem espaço nem acento."
                              % (source, number, key, value))
    if row.get("url") and not str(row["url"]).startswith("https://"):
        raise OfficeError("%s, linha %d: a URL de destino precisa começar com https://." % (source, number))


def attach(office, task, agent, path, kind="file", label=None, data=None, missing_ok=False):
    rel = office.relpath(path)
    if not is_url(rel) and not missing_ok and not office.abspath(rel).exists():
        raise OfficeError("Arquivo não encontrado: %s. O painel só registra entregas que existem." % rel)
    entry = next((a for a in task["artifacts"] if a["path"] == rel), None)
    if entry is None:
        entry = {"path": rel, "kind": "file", "label": "", "by": agent["id"], "at": now(),
                 "approved": False, "data": None}
        task["artifacts"].append(entry)
    if kind != "file" or data:
        entry["kind"], entry["data"] = kind, data
    entry["label"] = clip(label or entry["label"] or
                          (KINDS[kind]["label"] if kind in KINDS else Path(rel).name), 80)
    entry.update(by=agent["id"], at=now(), approved=False)
    return entry


def cmd_artifact(args):
    with session(args.dir) as office:
        agent, task = office.agent(args.agent), office.task(args.task)
        if task["assignee"] != agent["id"] or task["column"] != "doing":
            raise OfficeError("%s só anexa entregáveis à própria tarefa em andamento." % agent["id"])
        if args.data and args.kind == "file":
            raise OfficeError("--data precisa de --kind: %s." % ", ".join(KINDS))
        data = load_data(args.kind, args.data) if args.data else None
        if args.kind != "file" and not data:
            raise OfficeError("--kind %s precisa de --data ARQUIVO.json com as linhas da tabela." % args.kind)
        entry = attach(office, task, agent, args.path, args.kind, args.label, data)
        agent["bubble"] = clip(args.say or entry["label"] + " pronto", MAX_BUBBLE)
        office.emit("artifact", agent["id"], task=task["id"], artifact_kind=args.kind,
                    text="%s: %s" % (entry["label"], entry["path"]))
        say_ok(office, "%s anexado a %s (%s)" % (entry["path"], task["id"], args.kind))


# ---------------------------------------------------------------- comunicação entre agentes

def handoff_done(office, source_role, target_role):
    for task in office.state["tasks"]:
        for item in task["handoffs"]:
            if item["from_role"] == source_role and item["to_role"] == target_role:
                return True
    return False


def note_handoff(office, task, source, target, kind):
    if task is not None:
        task["handoffs"].append({"from": source["id"], "to": target["id"], "from_role": source["role"],
                                 "to_role": target["role"], "type": kind, "at": now()})


def shared_task(office, source, ident):
    if ident:
        return office.task(ident)
    if source["task"]:
        return office.task(source["task"])
    own = [t for t in office.state["tasks"] if t["assignee"] == source["id"] and t["column"] == "done"]
    if own:
        return own[-1]
    raise OfficeError("Diga de qual tarefa é este material com --task.")


def go_back(office, agent):
    """Depois de uma visita, volta à mesa (se tem tarefa) ou ao café."""
    if agent["task"]:
        agent.update(location=agent["desk"], status="working", bubble="")
    elif agent["id"] == "ceo":
        agent.update(location="desk_ceo", status="thinking", bubble="")
    else:
        office.release(agent)
    office.emit("idle", agent["id"], quiet=True)


def deliver(office, kind, source, targets, task, text, reply, files, reassign=False):
    for target in targets:
        if target["id"] == source["id"]:
            raise OfficeError("Origem e destino são o mesmo agente.")
        note_handoff(office, task, source, target, kind)
        source.update(location=target["desk"], status="handoff", bubble=clip(text, MAX_BUBBLE))
        if reassign:
            if target["task"]:
                raise OfficeError("%s já está em %s." % (target["id"], target["task"]))
            task["assignee"] = target["id"]
            source["task"] = None
        office.emit(kind, source["id"], task=task["id"] if task else None, target=target["id"], carry=True,
                    reply=clip(reply, MAX_BUBBLE), text=clip(text, 240), files=files)


def cmd_handoff(args):
    kind = {"handoff": "handoff", "brief": "handoff_brief"}[args.command]
    with session(args.dir) as office:
        source = office.agent(args.source)
        targets = [office.agent(x.strip()) for x in args.targets.split(",") if x.strip()]
        reassign = getattr(args, "reassign", False)
        if source["status"] == "blocked":
            raise OfficeError("%s está bloqueado. Use `unblock %s` antes." % (source["id"], source["id"]))
        if reassign and len(targets) != 1:
            raise OfficeError("--reassign aceita um único destino.")
        task = shared_task(office, source, args.task)
        if reassign and (task["column"] != "doing" or task["assignee"] != source["id"]):
            raise OfficeError("--reassign vale para a tarefa que %s está fazendo agora." % source["id"])
        if not reassign:
            for target in targets:
                if target["id"] == task["reviewer"] and task["column"] == "doing" \
                        and task["assignee"] == source["id"]:
                    raise OfficeError("Para mandar %s à revisão use `submit %s %s`." %
                                      (task["id"], source["id"], task["id"]))
        files = [office.relpath(p) for p in args.artifact or []]
        for rel in files:
            if not is_url(rel) and not office.abspath(rel).exists():
                raise OfficeError("Arquivo não encontrado: %s." % rel)
        deliver(office, kind, source, targets, task, args.say, args.reply, files, reassign)
        go_back(office, source)
        say_ok(office, "%s → %s (%s)" % (source["id"], ", ".join(t["id"] for t in targets), kind),
               "`start %s %s`" % (targets[0]["id"], task["id"]) if reassign else None)


def cmd_trend_sync(args):
    """Roda rápida no estúdio: quem participa vai até o Social Studio e volta."""
    with session(args.dir) as office:
        source = office.agent(args.source)
        targets = [office.agent(x.strip()) for x in args.targets.split(",") if x.strip()]
        task = shared_task(office, source, args.task)
        spot = source["desk"]
        files = [office.relpath(p) for p in args.artifact or []]
        before = {t["id"]: (t["location"], t["status"], t["bubble"]) for t in targets}
        source.update(location=spot, status="handoff", bubble=clip(args.say, MAX_BUBBLE))
        for target in targets:
            note_handoff(office, task, source, target, "trend_sync")
            if target["status"] != "blocked":
                target.update(location=spot, status="thinking", bubble="")
        office.emit("trend_sync", source["id"], task=task["id"], targets=[t["id"] for t in targets],
                    moves={x["id"]: spot for x in [source] + targets}, text=clip(args.say, 240), files=files)
        for target in targets:
            where, status, bubble = before[target["id"]]
            target.update(location=where, status=status, bubble=bubble)
            office.emit("idle", target["id"], quiet=True)
        go_back(office, source)
        say_ok(office, "trend_sync: %s com %s" % (source["id"], ", ".join(before)))


# ---------------------------------------------------------------- revisão

def cmd_submit(args):
    with within(args) as office:
        agent, task = office.agent(args.agent), office.task(args.task)
        if task["assignee"] != agent["id"]:
            raise OfficeError("%s é de %s." % (task["id"], task["assignee"]))
        if task["column"] != "doing":
            raise OfficeError("%s está em %s; só dá para enviar o que está em andamento."
                              % (task["id"], COLUMN_LABELS[task["column"]]))
        if task["blocked"]:
            raise OfficeError("%s está bloqueada: %s. Use `unblock` antes." % (task["id"], task["blocked"]))
        for path in args.artifact or []:
            attach(office, task, agent, path)
        if not task["artifacts"] and not args.no_artifact:
            raise OfficeError("Envie ao menos um --artifact, ou explique com --no-artifact \"motivo\".")
        for item in task["artifacts"]:
            if not is_url(item["path"]) and not office.abspath(item["path"]).exists():
                raise OfficeError("Arquivo não encontrado: %s." % item["path"])
        required = {"intel": ("competitor_matrix",), "ads": ("media_plan", "utm_spec")}.get(agent["role"], ())
        first = not any(t["id"] != task["id"] and t["column"] in ("review", "done")
                        and t["assignee"] == agent["id"] for t in office.state["tasks"])
        lacking = [k for k in required if not any(a["kind"] == k for a in task["artifacts"])]
        if lacking and first and agent["role"] in required_roles(office):
            raise OfficeError("A primeira entrega de %s precisa de %s. Anexe com `artifact %s %s ARQUIVO "
                              "--kind %s --data DADOS.json`." % (agent["id"], " e ".join(lacking), agent["id"],
                                                                 task["id"], lacking[0]))
        reviewer = office.agent(task["reviewer"])
        task.update(column="review", progress=100, audit={})
        note_handoff(office, task, agent, reviewer, "handoff")
        text = args.say or ("Checar CTAs e UTMs" if agent["role"] == "ads" else "%s pronta para revisão" % task["id"])
        agent.update(location=reviewer["desk"], status="handoff", bubble=clip(text, MAX_BUBBLE))
        office.emit("submit", agent["id"], task=task["id"], target=reviewer["id"], carry=True,
                    reply="Recebido, vou revisar", text=clip(args.no_artifact or text, 240),
                    files=[a["path"] for a in task["artifacts"]])
        office.release(agent)
        office.emit("idle", agent["id"], quiet=True)
        say_ok(office, "%s em revisão (%s → %s)" % (task["id"], agent["id"], reviewer["id"]),
               "`review %s`" % task["id"])


def is_paid_media(office, task):
    return office.agent(task["assignee"], enabled=False)["role"] == "ads" or \
        any(a["kind"] in ("media_plan", "utm_spec") for a in task["artifacts"])


def reviewing(office, ident):
    task = office.task(ident)
    if task["column"] != "review":
        raise OfficeError("%s está em %s, não em revisão." % (task["id"], COLUMN_LABELS[task["column"]]))
    reviewer = office.agent(task["reviewer"])
    if reviewer["task"] != task["id"]:
        raise OfficeError("A revisão de %s ainda não foi aberta. Rode `review %s`, examine a entrega e só "
                          "então dê o parecer." % (task["id"], task["id"]))
    return task, reviewer


def cmd_review(args):
    with within(args) as office:
        task = office.task(args.task)
        if task["column"] != "review":
            raise OfficeError("%s está em %s. Primeiro `submit`." % (task["id"], COLUMN_LABELS[task["column"]]))
        reviewer = office.agent(task["reviewer"])
        if reviewer["task"] and reviewer["task"] != task["id"]:
            raise OfficeError("%s ainda está revisando %s." % (reviewer["id"], reviewer["task"]))
        reviewer.update(task=task["id"], location=reviewer["desk"], status="working",
                        files=[a["path"] for a in task["artifacts"]][-8:],
                        bubble=clip(args.say or "Revisando %s" % task["id"], MAX_BUBBLE))
        office.emit("review", reviewer["id"], task=task["id"], text="Revisando: " + task["title"])
        hint = "`audit %s --check policies=ok ...`" % task["id"] if is_paid_media(office, task) \
            else "`approve %s --notes ...` ou `reject %s --issue ...`" % (task["id"], task["id"])
        say_ok(office, "%s revisando %s" % (reviewer["id"], task["id"]), hint)


def cmd_audit(args):
    """Auditoria de mídia paga: o QA vai à sala de métricas e registra cada item."""
    with session(args.dir) as office:
        task, reviewer = reviewing(office, args.task)
        audit = dict(task["audit"])
        for item in args.check:
            key, sep, value = item.partition("=")
            verdict, _, note = value.partition(":")
            if key not in AUDIT_CHECKS or not sep or verdict not in ("ok", "fail", "na"):
                raise OfficeError("--check inválido: %s. Formato: ITEM=ok|fail|na[:nota]. Itens: %s."
                                  % (item, ", ".join(AUDIT_CHECKS)))
            if verdict != "ok" and not note.strip():
                raise OfficeError("%s=%s precisa de nota: %s=%s:motivo." % (key, verdict, key, verdict))
            audit[key] = {"verdict": verdict, "note": clip(note, 200)}
        task["audit"] = audit
        ads_desk = "ads_control_room"
        failed = [k for k, v in audit.items() if v["verdict"] == "fail"]
        reviewer.update(location=ads_desk, status="working", bubble=clip(
            args.say or ("Achei: " + AUDIT_CHECKS[failed[0]] if failed else "Checando CTAs e UTMs"), MAX_BUBBLE))
        marks = {"ok": "ok", "fail": "falhou", "na": "não se aplica"}
        office.emit("ad_audit", reviewer["id"], task=task["id"], target=task["assignee"],
                    checks={k: v["verdict"] for k, v in audit.items()},
                    text="; ".join("%s: %s%s" % (AUDIT_CHECKS[k], marks[v["verdict"]],
                                                 " (%s)" % v["note"] if v["note"] else "")
                                   for k, v in audit.items()))
        reviewer.update(location=reviewer["desk"], bubble="")
        office.emit("idle", reviewer["id"], quiet=True)
        left = [k for k in AUDIT_CHECKS if k not in audit]
        say_ok(office, "auditoria de %s: %d de %d itens" % (task["id"], len(audit), len(AUDIT_CHECKS)),
               "faltam %s" % ", ".join(left) if left else
               ("`reject %s --issue ...`" % task["id"] if failed else "`approve %s --notes ...`" % task["id"]))


def cmd_approve(args):
    with within(args) as office:
        task, reviewer = reviewing(office, args.task)
        if len(args.notes.strip()) < 12:
            raise OfficeError("Diga em --notes o que foi conferido (comando rodado, tela aberta, norma lida).")
        if is_paid_media(office, task):
            left = [k for k in AUDIT_CHECKS if k not in task["audit"]]
            failed = [k for k, v in task["audit"].items() if v["verdict"] == "fail"]
            if left:
                raise OfficeError("Mídia paga exige auditoria completa. Faltam: %s. Use `audit %s --check ...`."
                                  % (", ".join(left), task["id"]))
            if failed:
                raise OfficeError("A auditoria reprovou: %s. Use `reject`." % ", ".join(failed))
        for item in task["artifacts"]:
            item["approved"] = True
            if not is_url(item["path"]):
                full = office.abspath(item["path"])
                if not full.exists():
                    raise OfficeError("%s sumiu depois do envio; não dá para aprovar." % item["path"])
                office.state["approved_files"][item["path"]] = {"sha256": fingerprint(full), "task": task["id"]}
            else:
                office.state["approved_files"][item["path"]] = {"sha256": None, "task": task["id"]}
        task.update(column="done", done_at=now(), progress=100)
        task["reviews"].append({"at": now(), "by": reviewer["id"], "verdict": "approved",
                                "notes": clip(args.notes, 600)})
        author = office.agent(task["assignee"], enabled=False)
        if not author["task"]:
            author.update(status="done", bubble="%s aprovada!" % task["id"])
        reviewer.update(task=None, files=[], status="handoff", location="desk_ceo",
                        bubble=clip(args.say or "%s aprovada" % task["id"], MAX_BUBBLE))
        office.emit("approve", reviewer["id"], task=task["id"], target="ceo" if reviewer["id"] != "ceo" else None,
                    carry=reviewer["id"] != "ceo", reply="Ótimo, %s recebida" % task["id"],
                    text=clip(args.notes, 300), author=author["id"])
        go_back(office, reviewer)
        left = [t["id"] for t in office.state["tasks"] if t["column"] != "done"]
        say_ok(office, "%s aprovada e entregue ao CEO" % task["id"],
               "restam " + ", ".join(left) if left else "`finish --summary ...`")


def cmd_reject(args):
    with session(args.dir) as office:
        task, reviewer = reviewing(office, args.task)
        author = office.agent(task["assignee"])
        issues = [clip(x, 300) for x in args.issue]
        task["rework"] += 1
        task.update(column="doing", progress=min(task["progress"], 70))
        task["reviews"].append({"at": now(), "by": reviewer["id"], "verdict": "rejected",
                                "notes": " | ".join(issues)})
        count = "%d %s a corrigir" % (len(issues), "ponto" if len(issues) == 1 else "pontos")
        busy = author["task"]
        reviewer.update(task=None, files=[], status="handoff", location=author["desk"],
                        bubble=clip(args.say or count, MAX_BUBBLE))
        if not busy:
            author.update(task=task["id"], location=author["desk"], status="thinking",
                          bubble=clip("Corrigindo: " + issues[0], MAX_BUBBLE))
        office.emit("reject", reviewer["id"], task=task["id"], target=author["id"], carry=True,
                    reply="" if busy else "Vou corrigir", text=" | ".join(issues))
        go_back(office, reviewer)
        hint = "corrija e depois `submit %s %s`" % (author["id"], task["id"])
        if busy:
            hint = "%s está em %s; retome com `start %s %s` depois" % (author["id"], busy, author["id"], task["id"])
        if task["rework"] >= ESCALATE_AFTER:
            ceo = office.agent("ceo")
            if not ceo["task"]:
                ceo.update(status="thinking", location="desk_ceo",
                           bubble=clip("%s voltou %d vezes. Vou replanejar" % (task["id"], task["rework"]), MAX_BUBBLE))
                office.emit("escalate", "ceo", task=task["id"],
                            text="%s voltou %d vezes do QA" % (task["id"], task["rework"]))
            hint = "PARE: %s já voltou %d vezes. Replaneje (divida a tarefa, mude a abordagem) ou pergunte ao usuário." \
                % (task["id"], task["rework"])
        say_ok(office, "%s devolvida a %s (%dª vez)" % (task["id"], author["id"], task["rework"]), hint)


def cmd_reopen(args):
    with session(args.dir) as office:
        task = office.task(args.task)
        if task["column"] != "done":
            raise OfficeError("%s não está concluída." % task["id"])
        task.update(column="todo", progress=0, done_at=None, audit={})
        for item in task["artifacts"]:
            item["approved"] = False
            office.state["approved_files"].pop(item["path"], None)
        task["reviews"].append({"at": now(), "by": "ceo", "verdict": "reopened", "notes": clip(args.reason, 600)})
        if office.state["project"]["status"] == "done":
            office.state["project"].update(status="running", finished_at=None)
        ceo = office.agent("ceo")
        if not ceo["task"]:
            ceo.update(location="kanban", status="working", bubble="Reabrindo %s" % task["id"])
        office.emit("reopen", "ceo", task=task["id"], text=clip(args.reason, 240))
        say_ok(office, "%s reaberta" % task["id"], "`start %s %s`" % (task["assignee"], task["id"]))


# ---------------------------------------------------------------- bloqueios

def cmd_block(args):
    with session(args.dir) as office:
        agent = office.agent(args.agent)
        if agent["task"]:
            office.task(agent["task"])["blocked"] = clip(args.reason, 200)
        agent.update(status="blocked", bubble=clip(args.reason, MAX_BUBBLE))
        office.emit("block", agent["id"], task=agent["task"], text=clip(args.reason, 240))
        say_ok(office, "%s bloqueado: %s" % (agent["id"], args.reason),
               "resolva ou pergunte ao usuário, depois `unblock %s`" % agent["id"])


def cmd_unblock(args):
    with session(args.dir) as office:
        agent = office.agent(args.agent)
        if agent["status"] != "blocked":
            raise OfficeError("%s não está bloqueado." % agent["id"])
        if agent["task"]:
            office.task(agent["task"])["blocked"] = ""
            agent.update(status="working", bubble=clip(args.say or "Desbloqueado!", MAX_BUBBLE))
        else:
            agent.update(status="idle", bubble=clip(args.say, MAX_BUBBLE))
        office.emit("unblock", agent["id"], task=agent["task"], text=clip(args.say or "Voltou ao trabalho", 240))
        say_ok(office, "%s desbloqueado" % agent["id"])


# ---------------------------------------------------------------- reunião e encerramento

def cmd_meeting(args):
    with session(args.dir) as office:
        meeting = office.state["meeting"]
        if args.action == "start":
            if meeting["active"]:
                raise OfficeError("Já há uma reunião em andamento: %s." % meeting["topic"])
            who = [x.strip() for x in args.who.split(",") if x.strip()] if args.who else \
                [a["id"] for a in office.state["agents"] if a["enabled"]]
            people = [office.agent(x) for x in who]
            meeting.update(active=True, topic=clip(args.topic, 120), attendees=who)
            for person in people:
                person["location"] = "meeting"
                if person["status"] not in ("blocked", "done"):
                    person["status"] = "thinking"
                person["bubble"] = ""
            lead = "ceo" if "ceo" in who else who[0]
            office.agent(lead)["bubble"] = clip(args.topic, MAX_BUBBLE)
            office.emit("meeting", lead, moves={x: "meeting" for x in who}, text=clip(args.topic, 240))
            say_ok(office, "reunião: %s" % args.topic, "`meeting end`")
        else:
            if not meeting["active"]:
                raise OfficeError("Não há reunião em andamento.")
            who = list(meeting["attendees"])
            meeting.update(active=False, attendees=[])
            moves = {}
            for ident in who:
                person = office.agent(ident, enabled=False)
                if person["task"]:
                    person.update(location=person["desk"],
                                  status="blocked" if person["status"] == "blocked" else "working", bubble="")
                elif ident == "ceo":
                    person.update(location="desk_ceo", status="thinking", bubble="")
                else:
                    person.update(location="coffee", status="done" if person["status"] == "done" else "idle",
                                  bubble="")
                moves[ident] = person["location"]
            office.emit("meeting_end", None, moves=moves, text=clip(args.topic or meeting["topic"], 240))
            say_ok(office, "reunião encerrada")


def missing_handoffs(office):
    """Handoffs obrigatórios cuja origem já entregou algo e que ainda não aconteceram."""
    out = []
    for source, target in MANDATORY_HANDOFFS:
        worked = [t for t in office.state["tasks"] if t["column"] == "done"
                  and office.agent(t["assignee"], enabled=False)["role"] == source]
        if worked and office.by_role(target) and not handoff_done(office, source, target):
            out.append((source, target, worked[-1]["id"]))
    return out


def cmd_finish(args):
    with within(args) as office:
        tasks = office.state["tasks"]
        if not tasks:
            raise OfficeError("Não há tarefas: nada a encerrar.")
        pending = ["%s (%s)" % (t["id"], COLUMN_LABELS[t["column"]]) for t in tasks if t["column"] != "done"]
        if pending:
            raise OfficeError("Ainda há tarefas abertas: %s." % ", ".join(pending))
        for role in required_roles(office):
            if not any(office.agent(t["assignee"], enabled=False)["role"] == role for t in tasks):
                raise OfficeError("Projeto grande do tipo %s exige ao menos uma tarefa de %s. Se ele não se aplica, "
                                  "ajuste com `size medio`."
                                  % (office.state["project"]["type"], role))
        gaps = missing_handoffs(office)
        if gaps:
            raise OfficeError("Handoffs obrigatórios pendentes: " + "; ".join(
                "`brief %s %s --task %s --say ...`" % g for g in gaps))
        approved = office.state["approved_files"]
        if args.deliverable:
            wanted = []
            for item in args.deliverable:
                path, _, label = item.partition("|")
                wanted.append((office.relpath(path.strip()), label.strip()))
        else:
            wanted = [(a["path"], a["label"]) for t in tasks for a in t["artifacts"]]
        result, seen = [], set()
        for rel, label in wanted:
            if rel in seen:
                continue
            seen.add(rel)
            if rel not in approved:
                raise OfficeError("%s não passou pelo QA. Anexe a uma tarefa e aprove antes de entregar." % rel)
            stamp = approved[rel]
            if stamp["sha256"]:
                full = office.abspath(rel)
                if not full.exists():
                    raise OfficeError("%s foi aprovado mas não existe mais." % rel)
                if fingerprint(full) != stamp["sha256"]:
                    raise OfficeError("%s mudou depois da aprovação. Rode `reopen %s --reason ...` e revise de novo."
                                      % (rel, stamp["task"]))
            result.append({"path": rel, "label": clip(label or Path(rel).name, 80)})
        people = [a for a in office.state["agents"] if a["enabled"]]
        if project_size(office) == "small":        # pedido pequeno não convoca reunião
            for person in people:
                person.update(status="done", bubble="", task=None, files=[])
            office.agent("ceo")["location"] = "desk_ceo"
        else:
            office.state["meeting"].update(active=True, topic="Status final", attendees=[a["id"] for a in people])
            for person in people:
                person.update(location="meeting", status="done", bubble="", task=None, files=[])
            office.agent("ceo")["bubble"] = "Status final: tudo aprovado"
            office.emit("meeting", "ceo", moves={a["id"]: "meeting" for a in people}, text="Status final")
        office.state["project"].update(status="done", summary=clip(args.summary, 1500), deliverables=result,
                                       finished_at=now())
        office.agent("ceo")["bubble"] = "Projeto entregue!"
        office.emit("finish", "ceo", text=clip(args.summary, 600), files=[r["path"] for r in result])
        say_ok(office, "projeto concluído" + (" com %d %s" % (len(result), "entregável" if len(result) == 1
                                                               else "entregáveis") if result else ""))
        for item in result:
            print("   - %s: %s" % (item["label"], item["path"]))


# ---------------------------------------------------------------- pedido pequeno em dois comandos

def begin(args, office, ident):
    args.office, args.task, args.status = office, ident, "working"
    with contextlib.redirect_stdout(io.StringIO()):
        cmd_start(args)


def cmd_quick(args):
    """Abre (se preciso), cria a tarefa e começa. Com um projeto em andamento, a tarefa entra nele."""
    office, running = Office(args.dir), None
    if office.state_path.exists():
        office.load()
        running = office.state if office.state["project"]["status"] != "done" else None
    cast = indexed(running["agents"] if running else ROSTER)
    if args.specialist and args.agent not in cast:
        team = [{"id": args.agent, "title": args.specialist, "accessory": "glasses"}]
    elif args.agent in cast:
        team = []
    else:
        raise OfficeError("Agente desconhecido: %s. Elenco: %s. Para criar um, use --specialist \"Cargo\"."
                          % (args.agent, ", ".join(cast)))
    task = {"title": args.title, "assignee": args.agent, "detail": args.detail}
    if not clip(args.title, 90):
        raise OfficeError("Diga em poucas palavras o que vai ser feito.")
    if running:
        busy = cast.get(args.agent, {}).get("task")
        if busy:
            raise OfficeError("%s está em %s. Livres agora: %s." % (args.agent, busy, ", ".join(
                a["id"] for a in running["agents"] if a["enabled"] and not a["task"] and a["id"] not in CORE) or "ninguém"))
        with session(args.dir) as office:
            for guest in team:
                hire(office, **guest)
            ident = add_tasks(office, [task])[0]
            if args.request:
                office.emit("task", None, task=ident, text="Pedido no meio do projeto: " + clip(args.request, 200))
            begin(args, office, ident)
    else:
        args.project, args.request, args.type, args.size = args.title, args.request or args.title, "technical", "auto"
        args.devs = args.with_ = args.without = args.theme = None
        args.force, ident = False, "T1"
        open_office(args, {"team": team, "tasks": [task]})
        with session(args.dir) as office:
            begin(args, office, ident)
    print("%s em %s. Faça, confira e rode: done %s --artifact ARQUIVO --notes \"o que foi conferido\""
          % (args.agent, ident, ident))


def cmd_done(args):
    """Entrega, revisão e aprovação de uma tarefa já conferida. No pedido pequeno, também encerra."""
    if len(args.notes.strip()) < 12:
        raise OfficeError("Diga em --notes o que foi conferido (comando rodado, tela aberta, norma lida).")
    office = Office(args.dir)
    office.load()
    if not args.task:
        going = [t["id"] for t in office.state["tasks"] if t["column"] in ("doing", "review")]
        if len(going) != 1:
            raise OfficeError("Diga qual tarefa: %s." % (", ".join(going) or "nenhuma está em andamento"))
        args.task = going[0]
    task = office.task(args.task)
    if is_paid_media(office, task):
        raise OfficeError("Mídia paga passa pela auditoria: use submit, review, audit e approve.")
    if task["column"] not in ("doing", "review"):
        raise OfficeError("%s está em %s." % (task["id"], COLUMN_LABELS[task["column"]]))
    reviewer = office.agent(task["reviewer"])
    if reviewer["task"] and reviewer["task"] != task["id"]:
        raise OfficeError("%s ainda está revisando %s." % (reviewer["id"], reviewer["task"]))
    args.agent, summary, say = task["assignee"], args.summary, args.say
    # Tudo numa gravação só: se um passo for recusado, nada muda.
    with session(args.dir) as office, contextlib.redirect_stdout(io.StringIO()):
        args.office = office
        if task["column"] == "doing":
            cmd_submit(args)
        args.say = None
        if reviewer["task"] != task["id"]:
            cmd_review(args)
        cmd_approve(args)
        left = [t["id"] for t in office.state["tasks"] if t["column"] != "done"]
        close = project_size(office) == "small" and not left and not missing_handoffs(office)
        if close:
            args.summary, args.deliverable = summary or "Pronto: %s." % task["title"], None
            cmd_finish(args)
        text = "%s aprovada%s" % (task["id"], " e pedido encerrado" if close else "")
        steps = next_steps(office)
    say_ok(office, text, steps[0] if steps and not close else None)


# ---------------------------------------------------------------- equipe

def hire(office, id, title=None, name=None, short=None, role=None, color="#4F8A8B", accessory="none", desk=None,
         quiet=False):
    """Cria um especialista que o elenco não tem (jurídico, orçamentista, SEO...)."""
    agents = office.state["agents"]
    if not slug_id(id) or id in indexed(agents):
        raise OfficeError("ID inválido ou já usado: %s (minúsculas, números e hífen)." % id)
    if accessory not in ACCESSORIES:
        raise OfficeError("Acessório inválido: %s. Use: %s." % (accessory, ", ".join(ACCESSORIES)))
    if not re.fullmatch(r"#[0-9A-Fa-f]{6}", color):
        raise OfficeError("A cor precisa ser hexadecimal, como #44AA88.")
    used = {a["desk"] for a in agents if a["enabled"]}
    desk = office.location(desk) if desk else \
        next((d for d in ("desk_flex_1", "desk_flex_2", "desk_dev_4", "desk_dev_3") if d not in used), None)
    if not desk or desk in used:
        raise OfficeError("Não há mesa livre. Desative alguém ou escolha outra com --desk.")
    title, name = clip(title or "Especialista", 60), clip(name or id.capitalize(), 20)
    agents.append(new_agent(dict(id=id, name=name, short=clip(short or name, 16), title=title,
                                 role=role or "custom", color=color, accessory=accessory, desk=desk), True))
    text = "%s entrou no time (%s)" % (name, title)
    if not quiet:
        office.emit("team", None, text=text)
    return text


def cmd_team(args):
    with session(args.dir, write=args.action != "list") as office:
        agents = office.state["agents"]
        if args.action == "list":
            for a in agents:
                print("%-11s %-9s %-38s %s" % (a["id"], "ativo" if a["enabled"] else "inativo", a["title"], a["desk"]))
            return
        if not args.id:
            raise OfficeError("Uso: team %s ID" % args.action)
        if args.action == "add":
            text = hire(office, args.id, title=args.title, name=args.name, short=args.short, role=args.role,
                        color=args.color, accessory=args.accessory, desk=args.desk, quiet=True)
        else:
            agent = office.agent(args.id, enabled=False)
            enable = args.action == "enable"
            if not enable:
                if agent["id"] in CORE:
                    raise OfficeError("%s não pode sair: toda entrega passa pelo QA e volta ao CEO." % agent["id"])
                if agent["role"] in required_roles(office) \
                        and len(office.by_role(agent["role"])) == 1:
                    raise OfficeError("%s é obrigatório neste tipo de projeto." % agent["id"])
                open_tasks = [t["id"] for t in office.state["tasks"]
                              if t["assignee"] == agent["id"] and t["column"] != "done"]
                if open_tasks:
                    raise OfficeError("%s ainda tem %s." % (agent["id"], ", ".join(open_tasks)))
            elif any(a["enabled"] and a["desk"] == agent["desk"] and a["id"] != agent["id"] for a in agents):
                raise OfficeError("A mesa %s está ocupada." % agent["desk"])
            agent["enabled"] = enable
            office.release(agent)
            text = "%s %s" % (agent["name"], "entrou no time" if enable else "saiu do time")
        office.emit("team", None, text=text)
        say_ok(office, text)


# ---------------------------------------------------------------- aparência

def cmd_theme(args):
    if not args.mode and not args.time:
        raise OfficeError("Uso: theme cozy|dark_studio [--time auto|morning|golden|night]")
    with session(args.dir) as office:
        ui = office.state["ui"]
        ui.update(theme_mode=args.mode or ui["theme_mode"], time_of_day=args.time or ui["time_of_day"],
                  updated_at=now())
        say_ok(office, "tema: %s, hora do dia: %s" % (ui["theme_mode"], ui["time_of_day"]))


# ---------------------------------------------------------------- plantão

def clock_utc(text, offset):
    """"07:43" no fuso -4 vira "11:43" em UTC, que é o que o painel guarda."""
    try:
        hour, minute = (int(x) for x in str(text).split(":"))
    except ValueError:
        hour, minute = -1, 0
    if not (0 <= hour <= 23 and 0 <= minute <= 59):
        raise OfficeError("Horário inválido: %s. Use HH:MM." % text)
    total = (hour * 60 + minute - int(round(offset * 60))) % 1440
    return "%02d:%02d" % divmod(total, 60)


def duty_item(text):
    due, bar, rest = str(text).partition("|")
    if not bar:
        due, rest = "", text
    due = due.strip()
    if due:
        try:
            time.strptime(due, "%Y-%m-%d")
        except ValueError:
            raise OfficeError("Prazo inválido: %s. Use \"AAAA-MM-DD|o que falta\"." % due)
    if not clip(rest, 110):
        raise OfficeError("Diga o que falta em cada --item.")
    return {"text": clip(rest, 110), "due": due}


def cmd_duty(args):
    """Rondas com hora marcada. Só registre horários que existem de verdade numa agenda ou cron."""
    with session(args.dir) as office:
        if args.off:
            office.state.pop("duty", None)
            say_ok(office, "plantão desligado")
            return
        duty = office.state.get("duty")
        if args.at:
            if args.offset is None or not -12 <= args.offset <= 14:
                raise OfficeError("Diga o fuso dos horários em --offset, de -12 a 14 (Brasília é -3).")
            duty = dict(duty or {"items": [], "last_at": None}, since=now(),
                        rounds_utc=sorted({clock_utc(t, args.offset) for t in args.at}))
        if not duty:
            raise OfficeError("O plantão está desligado. Ligue com `duty --at 08:00 --offset -3`, depois de agendar "
                              "a ronda de verdade.")
        if args.item is not None:
            if len(args.item) > 6:
                raise OfficeError("No máximo 6 pendências no plantão: deixe só o que tem prazo ou espera alguém.")
            duty["items"] = sorted((duty_item(x) for x in args.item if x.strip()), key=lambda x: x["due"] or "9")
        if args.round:
            duty["last_at"] = now()
        office.state["duty"] = duty
        say_ok(office, "plantão: rondas às %s (UTC), %d pendência%s" % (
            " e ".join(duty["rounds_utc"]), len(duty["items"]), "" if len(duty["items"]) == 1 else "s"))


# ---------------------------------------------------------------- leitura

def print_tasks(office):
    for column in COLUMNS:
        items = [t for t in office.state["tasks"] if t["column"] == column]
        print("%s (%d)" % (COLUMN_LABELS[column], len(items)))
        for t in items:
            extra = []
            if t["blocked"]:
                extra.append("BLOQUEADA: " + t["blocked"])
            if t["rework"]:
                extra.append("%dª volta" % t["rework"])
            if t["depends_on"] and column == "todo":
                extra.append("depende de " + ", ".join(t["depends_on"]))
            print("  %-5s %-10s %3d%%  %s%s" % (t["id"], t["assignee"], t["progress"], t["title"],
                                                "  [%s]" % "; ".join(extra) if extra else ""))


def next_steps(office):
    done = {t["id"] for t in office.state["tasks"] if t["column"] == "done"}
    steps = []
    for t in office.state["tasks"]:
        if t["column"] == "review":
            steps.append("review %s" % t["id"])
        elif t["column"] == "doing" and not t["blocked"] and project_size(office) == "small":
            steps.append("done %s --artifact ARQUIVO --notes ..." % t["id"])
        elif t["column"] == "todo" and set(t["depends_on"]) <= done:
            if not office.agent(t["assignee"], enabled=False)["task"]:
                steps.append("start %s %s" % (t["assignee"], t["id"]))
    steps += ["brief %s %s --task %s --say ..." % g for g in missing_handoffs(office)]
    if office.state["tasks"] and len(done) == len(office.state["tasks"]) and not steps \
            and office.state["project"]["status"] != "done":
        steps.append("finish --summary ...")
    return steps


def cmd_status(args):
    with session(args.dir, write=False) as office:
        if args.json:
            print(json.dumps(office.state, ensure_ascii=False, indent=1))
            return
        project = office.state["project"]
        print("%s · %s · tamanho %s · %s · evento #%d" % (
            project["name"], project["type_label"], SIZES[project_size(office)]["label"].lower(), project["status"],
            office.state["seq"]))
        print_tasks(office)
        print("Equipe")
        for a in office.state["agents"]:
            if a["enabled"]:
                print("  %-11s %-9s %-17s %s" % (a["id"], a["status"], a["location"], a["task"] or ""))
        steps = next_steps(office)
        if steps:
            print("Próximos passos possíveis")
            for step in steps:
                print("  " + step)


def cmd_validate(args):
    with session(args.dir, write=False) as office:
        state, problems = office.state, []
        tasks, agents = indexed(state["tasks"]), indexed(state["agents"])
        for a in agents.values():
            if a["status"] not in STATUSES:
                problems.append("%s: status %s" % (a["id"], a["status"]))
            if a["location"] not in LOCATIONS:
                problems.append("%s: local %s" % (a["id"], a["location"]))
            if a["task"] and a["task"] not in tasks:
                problems.append("%s aponta para %s, que não existe" % (a["id"], a["task"]))
        for t in tasks.values():
            if t["column"] not in COLUMNS:
                problems.append("%s: coluna %s" % (t["id"], t["column"]))
            if t["assignee"] not in agents:
                problems.append("%s: responsável %s não existe" % (t["id"], t["assignee"]))
            if t["column"] == "done" and not any(r["verdict"] == "approved" for r in t["reviews"]):
                problems.append("%s está concluída sem aprovação" % t["id"])
        if project_size(office) not in SIZES:
            problems.append("tamanho %s" % project_size(office))
        if state["ui"]["theme_mode"] not in THEMES or state["ui"]["time_of_day"] not in TIMES:
            problems.append("ui inválida: %s" % state["ui"])
        placed = sorted(x for ids in (state.get("kanban") or {}).values() for x in ids)
        if placed != sorted(tasks) or any(tasks[x]["column"] != c for c, ids in state["kanban"].items() for x in ids):
            problems.append("o índice kanban não bate com as tarefas")
        for ident, pulse in state["agent_state"].items():
            if ident not in agents or pulse.get("status") not in STATUSES:
                problems.append("agent_state inválido: %s" % ident)
        seqs = [e["seq"] for e in state["events"]]
        if seqs and seqs != list(range(seqs[0], state["seq"] + 1)):
            problems.append("a sequência de eventos tem buracos")
        if problems:
            raise OfficeError("Estado inconsistente:\n  - " + "\n  - ".join(problems))
        print("Estado válido: %d tarefas, %d agentes, %d eventos." % (len(tasks), len(agents), state["seq"]))


# ---------------------------------------------------------------- replay

def cmd_export(args):
    """Um único HTML com o projeto inteiro dentro: abre em qualquer lugar e reproduz do começo ao fim."""
    with session(args.dir, write=False) as office:
        events = [json.loads(line) for line in
                  (office.dir / EVENTS_FILE).read_text(encoding="utf-8").splitlines() if line.strip()]
        state = dict(office.state, events=events, agent_state={})
        payload = json.dumps(state, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
        html = TEMPLATE.read_text(encoding="utf-8")
        if html.count(EMBED_MARK) != 1:
            raise OfficeError("O painel %s não tem o ponto de inserção esperado." % TEMPLATE)
        html = html.replace(EMBED_MARK, EMBED_MARK.replace("null", "@@", 1).replace("@@", payload))
        out = Path(args.out).expanduser() if args.out else office.dir / "office-replay.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        Office.write_atomic(out.resolve(), html)
        print("Replay com %d eventos: %s" % (len(events), out.resolve()))


# ---------------------------------------------------------------- linha de comando

def build_parser():
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--dir", default=os.environ.get("OFFICE_DIR", "office-live"),
                        help="pasta do escritório (padrão: office-live, ou a variável OFFICE_DIR)")
    parser = argparse.ArgumentParser(prog="state_updater.py", description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True, metavar="COMANDO")

    def add(name, func, help_text):
        p = sub.add_parser(name, parents=[common], help=help_text, description=help_text)
        p.set_defaults(func=func)
        return p

    p = add("init", cmd_init, "abre o escritório para um projeto")
    p.add_argument("--project", required=True, help="nome curto do projeto")
    p.add_argument("--request", required=True, help="o pedido do usuário")
    p.add_argument("--type", choices=sorted(PROJECT_TYPES), default="technical", help="rota do projeto")
    p.add_argument("--size", default="auto", help="pequeno, medio, grande ou auto (padrão: pelo plano)")
    p.add_argument("--devs", type=int, help="quantos construtores (0 a 4)")
    p.add_argument("--with", dest="with_", help="agentes extras, separados por vírgula")
    p.add_argument("--without", help="agentes a deixar de fora")
    p.add_argument("--plan", help="JSON com as tarefas e, se preciso, os especialistas extras")
    p.add_argument("--theme", choices=THEMES, help="visual inicial do painel (padrão: cozy)")
    p.add_argument("--force", action="store_true", help="arquiva o projeto aberto e recomeça")

    p = add("quick", cmd_quick, "pedido pequeno: abre, cria a tarefa e começa (ou encaixa no projeto aberto)")
    p.add_argument("agent"), p.add_argument("title", help="o que vai ser feito, em poucas palavras")
    p.add_argument("--request", help="o pedido do usuário"), p.add_argument("--detail"), p.add_argument("--say")
    p.add_argument("--specialist", metavar="CARGO", help="cria o agente com esse cargo, se ele não existe")

    p = add("done", cmd_done, "entrega, revisa e aprova uma tarefa já conferida; no pedido pequeno, encerra")
    p.add_argument("task", nargs="?", help="padrão: a única em andamento")
    p.add_argument("--notes", required=True, help="o que foi conferido"), p.add_argument("--say")
    p.add_argument("--artifact", action="append"), p.add_argument("--no-artifact", help="motivo de não haver arquivo")
    p.add_argument("--summary", help="o que ficou pronto (texto do painel)")

    p = add("size", cmd_size, "fixa o tamanho do pedido, ou volta ao automático")
    p.add_argument("size", help="pequeno, medio, grande ou auto")

    p = add("task", cmd_task, "cria, importa, ajusta, remove ou lista tarefas")
    p.add_argument("action", choices=("add", "import", "edit", "remove", "list"))
    p.add_argument("value", nargs="?", help="título (add), arquivo (import) ou ID (edit, remove)")
    p.add_argument("--to", help="agente responsável")
    p.add_argument("--id"), p.add_argument("--title"), p.add_argument("--detail")
    p.add_argument("--depends", help="IDs separados por vírgula")

    p = add("start", cmd_start, "o agente vai à mesa e começa (ou retoma) a tarefa")
    p.add_argument("agent"), p.add_argument("task"), p.add_argument("--say", help="balão curto")
    p.add_argument("--status", default="working")

    p = add("progress", cmd_progress, "atualiza percentual, arquivos e balão da tarefa atual")
    p.add_argument("agent"), p.add_argument("--pct", type=int), p.add_argument("--say")
    p.add_argument("--file", action="append", help="arquivo sendo editado (repita)"), p.add_argument("--status")

    p = add("say", cmd_say, "mostra um balão sem mudar a tarefa")
    p.add_argument("agent"), p.add_argument("text"), p.add_argument("--status")

    p = add("move", cmd_move, "leva o agente a um local do mapa")
    p.add_argument("agent"), p.add_argument("location"), p.add_argument("--say"), p.add_argument("--status")

    p = add("artifact", cmd_artifact, "anexa um entregável à tarefa, com prévia estruturada")
    p.add_argument("agent"), p.add_argument("task"), p.add_argument("path")
    p.add_argument("--kind", choices=["file"] + sorted(KINDS), default="file")
    p.add_argument("--data", help="JSON com as linhas da tabela"), p.add_argument("--label"), p.add_argument("--say")

    for name, text in (("handoff", "leva material a outro agente"),
                       ("brief", "entrega um briefing (evento handoff_brief) a um ou mais agentes")):
        p = add(name, cmd_handoff, text)
        p.add_argument("source"), p.add_argument("targets", help="destino, ou destinos separados por vírgula")
        p.add_argument("--say", required=True, help="a conclusão que está sendo passada")
        p.add_argument("--task"), p.add_argument("--artifact", action="append")
        p.add_argument("--reply", default="Recebido!")
        if name == "handoff":
            p.add_argument("--reassign", action="store_true", help="passa também a responsabilidade pela tarefa")

    p = add("trend-sync", cmd_trend_sync, "roda rápida sobre formatos e ganchos no estúdio de social")
    p.add_argument("source"), p.add_argument("targets"), p.add_argument("--say", required=True)
    p.add_argument("--task"), p.add_argument("--artifact", action="append")

    p = add("submit", cmd_submit, "envia a tarefa para revisão")
    p.add_argument("agent"), p.add_argument("task"), p.add_argument("--artifact", action="append")
    p.add_argument("--no-artifact", help="motivo de não haver arquivo"), p.add_argument("--say")

    p = add("review", cmd_review, "o revisor abre a revisão")
    p.add_argument("task"), p.add_argument("--say")

    p = add("audit", cmd_audit, "auditoria de mídia paga, item a item")
    p.add_argument("task"), p.add_argument("--say")
    p.add_argument("--check", action="append", required=True, metavar="ITEM=ok|fail|na[:nota]",
                   help="itens: " + ", ".join(AUDIT_CHECKS))

    p = add("approve", cmd_approve, "aprova e leva a entrega ao CEO")
    p.add_argument("task"), p.add_argument("--notes", required=True, help="o que foi conferido"), p.add_argument("--say")

    p = add("reject", cmd_reject, "devolve com a lista de problemas")
    p.add_argument("task"), p.add_argument("--issue", action="append", required=True), p.add_argument("--say")

    p = add("reopen", cmd_reopen, "reabre uma tarefa concluída")
    p.add_argument("task"), p.add_argument("--reason", required=True)

    p = add("block", cmd_block, "marca o agente (e a tarefa) como bloqueado")
    p.add_argument("agent"), p.add_argument("--reason", required=True)
    p = add("unblock", cmd_unblock, "remove o bloqueio")
    p.add_argument("agent"), p.add_argument("--say")

    p = add("meeting", cmd_meeting, "reúne agentes na sala de reuniões")
    p.add_argument("action", choices=("start", "end")), p.add_argument("--topic", default="Alinhamento")
    p.add_argument("--who", help="IDs separados por vírgula (padrão: todos)")

    p = add("finish", cmd_finish, "encerra: confere tudo, reúne a equipe e registra o resumo")
    p.add_argument("--summary", required=True)
    p.add_argument("--deliverable", action="append", help="caminho|rótulo (padrão: tudo que foi aprovado)")

    p = add("team", cmd_team, "lista, adiciona, ativa ou desativa agentes")
    p.add_argument("action", choices=("list", "add", "enable", "disable")), p.add_argument("id", nargs="?")
    p.add_argument("--name"), p.add_argument("--short"), p.add_argument("--title"), p.add_argument("--role")
    p.add_argument("--color", default="#4F8A8B"), p.add_argument("--accessory", choices=ACCESSORIES, default="none")
    p.add_argument("--desk")

    p = add("status", cmd_status, "resumo do projeto e próximos passos")
    p.add_argument("--json", action="store_true")
    add("validate", cmd_validate, "confere a consistência do estado")
    p = add("theme", cmd_theme, "troca o visual do painel e a hora do dia")
    p.add_argument("mode", nargs="?", choices=THEMES), p.add_argument("--time", choices=TIMES)
    p = add("duty", cmd_duty, "plantão: horários das rondas e o que está pendente entre um pedido e outro")
    p.add_argument("--at", action="append", help="horário de uma ronda, HH:MM; repita para mais de uma")
    p.add_argument("--offset", type=float, help="fuso desses horários em relação ao UTC (Brasília: -3)")
    p.add_argument("--item", action="append", help="\"AAAA-MM-DD|o que falta\"; repita. Troca a lista; \"\" limpa")
    p.add_argument("--round", action="store_true", help="registra que uma ronda acabou de ser feita")
    p.add_argument("--off", action="store_true", help="desliga o plantão")
    p = add("export", cmd_export, "gera um HTML único com o replay do projeto")
    p.add_argument("--out")
    return parser


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    args = build_parser().parse_args(argv)
    try:
        args.func(args)
        return 0
    except OfficeError as exc:
        print("RECUSADO: %s" % exc, file=sys.stderr)
        return 2
    except (OSError, ValueError, KeyError) as exc:
        print("ERRO: %s: %s" % (type(exc).__name__, exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
