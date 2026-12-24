# Schema do estado, dos eventos e do painel

Leia para integrar outra ferramenta, mudar o painel ou entender por que algo aparece como aparece.
Versão do schema: `1.3`. Protocolo WebSocket: `1`.

**Sumário**
1. [Visão geral](#1-visão-geral)
2. [`office-state.json`](#2-office-statejson)
3. [Eventos](#3-eventos)
4. [WebSocket e HTTP](#4-websocket-e-http)
5. [Hooks do Claude Code](#5-hooks-do-claude-code)
6. [Como o painel escolhe a fonte](#6-como-o-painel-escolhe-a-fonte)
7. [Mapa e lugares](#7-mapa-e-lugares)
8. [Status, cores e movimento](#8-status-cores-e-movimento)
9. [Temas](#9-temas)
10. [Projeção e desenho](#10-projeção-e-desenho)
11. [Como estender](#11-como-estender)

## 1. Visão geral

```
 state_updater.py ──grava──► office-live/office-state.json ──lê──► ws_bridge.py ──snapshot──┐
   (passos do protocolo)         │            └─ office-state.js (espelho para file://)     ▼
                                 └────────────── leitura direta, sem ponte ───────►  office-dashboard.html
                                                                                            ▲
 hooks do Claude Code ─stdin─► claude_hooks_adapter.py ──POST /event──► ws_bridge.py ─agent_state─┘
   (cada ferramenta)                 └── sem ponte: grava em agent_state no próprio arquivo
```

Há dois tipos de informação, e a diferença importa:

- **Passos** (`events`): o que aconteceu no projeto. Numerados, permanentes, vão para o diário e o replay.
- **Pulsos** (`agent_state`): o que alguém está fazendo neste segundo. Expiram sozinhos e não contam como progresso.

Conteúdo de `office-live/`: `office-state.json` (fonte da verdade), `office-state.js` (o mesmo, em `<script>`),
`office-events.jsonl` (histórico completo, um evento por linha), `office-dashboard.html`, `archive/`, `.gitignore`
com `*` e, com a ponte ligada, `office-bridge.js` (porta e senha da sessão).

## 2. `office-state.json`

```json
{
  "schema_version": "1.3",
  "run_id": "20261224171730-a1b2c3",
  "seq": 71,
  "created_at": "2026-12-24T17:17:30.832Z",
  "updated_at": "2026-12-24T17:17:36.102Z",
  "project": {
    "name": "App Rotina", "request": "...", "type": "launch", "type_label": "Lançamento completo",
    "size": "large", "size_label": "Grande", "size_auto": true,
    "status": "running", "summary": "", "deliverables": [{"path": "entregas/escopo.md", "label": "Escopo"}],
    "started_at": "...", "finished_at": null
  },
  "ui": {"theme_mode": "cozy", "time_of_day": "auto", "updated_at": null},
  "meeting": {"active": false, "topic": "", "attendees": []},
  "kanban": {"todo": ["T4"], "doing": ["T2"], "review": [], "done": ["T1"]},
  "agent_state": {
    "dev-1": {"status": "working", "bubble": "Editando api.py", "tool": "Edit", "phase": "start",
              "source": "hook", "at_ms": 1798133045000, "ttl_ms": 600000}
  },
  "agents": [],
  "tasks": [],
  "approved_files": {"entregas/escopo.md": {"sha256": "...", "task": "T4"}},
  "events": []
}
```

| Campo | Valores e regras |
|---|---|
| `seq` | Número do último evento; cresce de um em um |
| `run_id` | Muda a cada `init`. O painel recomeça quando ele muda |
| `project.type` | `technical` · `product` · `growth` · `launch` |
| `project.size` · `size_label` | `small` Pequeno · `medium` Médio · `large` Grande. Ausente em estados 1.2: vale como `large` |
| `project.size_auto` | `true`: sobe sozinho quando entram tarefas. `false`: fixado com `size` ou `--size` |
| `project.status` | `planning` · `running` · `blocked` · `done` |
| `duty` | Opcional. Plantão entre pedidos: `rounds_utc` (`["11:43"]`), `since`, `last_at` e `items` (`{"text", "due"}`, até 6). Passa de um projeto para o outro. Sem ele, o painel não mostra plantão |
| `ui.theme_mode` | `cozy` · `dark_studio` |
| `ui.time_of_day` | `auto` · `morning` · `golden` · `night` (só afeta o Cozy) |
| `ui.updated_at` | `null` = padrão; o painel só obedece a uma escolha mais nova que a do navegador |
| `kanban` | Índice derivado de `tasks[].column`, regravado a cada comando. Para mover um cartão, use os comandos |
| `agent_state` | Último pulso por agente. Usado quando a ponte está desligada; vale até `at_ms + ttl_ms` |
| `events` | Os 160 mais recentes; os demais estão no `.jsonl` |

**Agente**

```json
{"id": "intel", "name": "Ravi", "short": "Concorrência", "title": "Analista de Concorrência & Produto",
 "role": "intel", "color": "#8A8F3D", "accessory": "fedora", "desk": "war_room_intel", "enabled": true,
 "location": "war_room_intel", "status": "working", "bubble": "Lendo reviews de 1 estrela",
 "task": "T1", "files": ["pesquisa/reviews.csv"]}
```

**Tarefa**

```json
{"id": "T1", "title": "Mapear concorrentes", "detail": "", "column": "done",
 "assignee": "intel", "reviewer": "qa", "depends_on": [], "progress": 100, "blocked": "", "rework": 0,
 "artifacts": [{"path": "entregas/dossie.md", "kind": "competitor_matrix", "label": "Matriz de concorrentes",
                "by": "intel", "at": "...", "approved": true,
                "data": {"rows": [], "total": 8, "highlights": [], "anti_features": []}}],
 "reviews": [{"at": "...", "by": "qa", "verdict": "approved", "notes": "Abri as 2 fontes"}],
 "audit": {"policies": {"verdict": "ok", "note": ""}},
 "handoffs": [{"from": "intel", "to": "architect", "from_role": "intel", "to_role": "architect",
               "type": "handoff_brief", "at": "..."}],
 "created_at": "...", "started_at": "...", "done_at": "..."}
```

`column`: `todo` (A Fazer) · `doing` (Em Andamento) · `review` (Em Revisão) · `done` (Concluído).
`reviews[].verdict`: `approved` · `rejected` · `reopened`. `artifacts[].kind`: `file`, `competitor_matrix`,
`social_playbook`, `media_plan`, `utm_spec`, `ab_test_backlog`, `copy_deck` (colunas no catálogo de papéis).

Limites: balão 60 caracteres, título 90, célula de tabela 160, 12 linhas por tabela no estado.

## 3. Eventos

```json
{"seq": 11, "at": "2026-12-24T17:17:31.946Z", "type": "handoff_brief",
 "agent": "intel", "to": "desk_architect", "status": "handoff", "bubble": "Gap de onboarding detectado",
 "task": "T1", "target": "architect", "carry": true, "reply": "Recebido!", "text": "Gap de onboarding detectado",
 "set": {"agents": {"intel": {"location": "desk_architect", "status": "handoff"}}, "tasks": {"T1": {"handoffs": []}}}}
```

`set` traz **só o que mudou** desde o evento anterior, inclusive uma lista alterada, que vai inteira. `null` em
`set.tasks` ou `set.agents` remove o item. Aplicando os `set` em ordem, o painel reconstrói qualquer momento; é
assim que o replay funciona. Ao final da fila, ele confere com o estado completo.

| Tipo | Quem age | Campos próprios | Cena |
|---|---|---|---|
| `project` · `plan` | CEO | `tasks` | Recebe o pedido; distribui no quadro |
| `task` · `team` | — | | Só o quadro ou a equipe muda |
| `start` · `progress` · `say` · `move` | Agente | `progress`, `from` | Vai à mesa, trabalha, fala |
| `artifact` | Agente | `artifact_kind` | Entregável entra na ficha |
| `handoff` · `handoff_brief` | Origem | `target`, `carry`, `reply`, `files` | Leva a pasta até a mesa do outro |
| `trend_sync` | Social | `targets`, `moves` | Todos se juntam no Social Studio |
| `submit` | Responsável | `target`, `files` | Entrega ao revisor e vai à copa |
| `review` · `approve` · `reject` | Revisor | `target`, `author` | Bancada; carimbo; devolução |
| `ad_audit` | QA | `target`, `checks` | Vai à sala de Tráfego Pago conferir os painéis |
| `escalate` · `reopen` | CEO | | Terceira devolução; reabertura |
| `block` · `unblock` | Agente | | Alerta vermelho e retorno |
| `meeting` · `meeting_end` | CEO | `moves` | Todos à mesa redonda, e de volta. Pedido pequeno não tem |
| `finish` | CEO | `files` | Confete e resumo |
| `idle` | Agente | `quiet: true` | Volta à copa ou à mesa; não entra no diário |

No diário, `handoff_brief`, `trend_sync`, `ad_audit` e entregas de mídia viram cartões de rota
(*Concorrência → Arquiteto: Gap de onboarding detectado*), reunidos no filtro **Growth**.

## 4. WebSocket e HTTP

`python3 server/ws_bridge.py --dir office-live [--port 8765] [--open] [--quiet] [--check]`

**Do servidor para o painel** (JSON, uma mensagem por quadro):

| `type` | Conteúdo | Quando |
|---|---|---|
| `hello` | `{"type":"hello","protocol":1,"has_state":true}` | Ao conectar |
| `snapshot` | `{"type":"snapshot","state":{…office-state.json…}}` | Ao conectar e a cada gravação (até 0,12 s depois) |
| `agent_state` | Um pulso | Assim que chega |
| `empty` | — | Ainda não há projeto, ou o arquivo sumiu |
| `pong` | `at_ms` | Resposta a `ping` |

**Do cliente para o servidor:** `{"type":"get_state"}`, `{"type":"ping"}` ou um pulso.

**Pulso** (por WebSocket ou `POST /event`, sozinho ou em lista de até 50):

```json
{"type": "agent_state", "agent": "ads", "status": "thinking", "bubble": "Revisando UTMs",
 "tool": "Read", "phase": "start", "source": "hook", "at_ms": 1798133045000, "ttl_ms": 20000}
```

`agent` e `status` são obrigatórios; `error` vira `blocked`. Sem `ttl_ms`, vale 20 s (de 0,5 s a 15 min). Um pulso
mais antigo que o último do mesmo agente é ignorado, porque hooks assíncronos chegam fora de ordem. O balão some
quando o pulso expira e o agente volta ao que o estado diz.

Qualquer programa local pode animar o escritório:

```bash
curl -s http://localhost:8765/event -H 'Content-Type: application/json' \
  -d '{"agent":"dev-1","status":"working","bubble":"Publicando em homologação"}'
```

**HTTP:** `/` (leva ao painel), `/office-dashboard.html`, `/office-state.json`, `/office-replay.html`, `/health`.

**Segurança.** Escuta só em `127.0.0.1` e `::1`; confere `Host` (contra DNS rebinding) e `Origin`. Uma página
aberta por `file://` precisa da senha de `office-bridge.js`, que muda a cada execução e some ao encerrar. Os
espelhos `.js` nunca saem por HTTP, pois qualquer site poderia carregá-los com `<script>`. Não exponha a porta na rede.

## 5. Hooks do Claude Code

`claude_hooks_adapter.py` recebe o JSON do hook pela entrada padrão e o converte em pulso. Roda em modo assíncrono,
termina sempre com código 0 e não escreve nada na saída, para não interferir na sessão.

| Hook | Agente | Resultado |
|---|---|---|
| `UserPromptSubmit` | CEO | `thinking` "Lendo o pedido" |
| `PreToolUse` | Quem está agindo | Conforme a ferramenta (abaixo) |
| `PostToolUse` | idem | `thinking`, o mesmo balão por 6 s |
| `PostToolUseFailure` | idem | `blocked` "Deu erro, tentando de novo" por 15 s |
| `PermissionRequest`, `Notification` | idem / CEO | `blocked` "Preciso da sua permissão" |
| `SubagentStart` · `SubagentStop` | Subagente | `thinking` "Assumindo a tarefa" · `done` "Terminei minha parte" |
| `SessionStart` · `PreCompact` · `Stop` | CEO | "Abrindo o escritório" · "Organizando as anotações" · "Pronto, sua vez" |

Ferramentas: `Edit` e `Write` → `working` "Editando api.py"; `Read`, `Grep`, `Glob` → `thinking`; `WebSearch` e
`WebFetch` → `thinking`; `Bash` → `working` "Rodando npm" ou "Rodando os testes"; `Agent` → `handoff` "Delegando uma
tarefa"; `AskUserQuestion` → `blocked` "Esperando você responder"; `mcp__servidor__*` → `working` "Usando servidor".
O texto muda com o papel: uma pesquisa na web do `intel` aparece como "Analisando concorrente".

**De quem é a ação.** O agente principal começa como CEO. Quando `state_updater.py start dev-1 T3` dá certo, quem o
rodou passa a ser `dev-1`; com `review`, o revisor; depois de `submit`, `approve` ou `reject`, volta a CEO. Um
subagente é reconhecido pelo tipo (`qa`, `designer`, `Explore` → pesquisa, `Plan` → arquiteto) ou ganha o primeiro
construtor livre, até rodar o próprio `start`.

**Privacidade.** Saem daqui o nome da ferramenta, o nome do arquivo sem a pasta e a primeira palavra do comando.
Conteúdo de arquivo, comando completo, texto do pedido e resultados não são enviados nem gravados.

`--install` acrescenta os hooks a `.claude/settings.local.json` (configuração pessoal: confira se o projeto a ignora no
git), preserva os que já existem e
guarda uma cópia `.bak-office`. `--uninstall` tira só os do escritório. Com `OFFICE_DEBUG=1`, erros vão para stderr.

## 6. Como o painel escolhe a fonte

1. **WebSocket**: na página servida pela ponte, na mesma porta; em `file://`, a porta e a senha de
   `office-bridge.js`; senão, `ws://localhost:8765`. Mostra **Ao vivo**. Se cair, mostra **Reconectando** e
   tenta de novo, sem perder a posição de ninguém.
2. **Arquivo**: `office-state.json` por HTTP ou `office-state.js` por `file://`, a cada 0,7 s. Mostra
   **Ao vivo (arquivo)**.
3. **Artefato no claude.ai**: assina o documento `office/state` do banco do artefato.
4. **Replay**: HTML gerado por `export`, com os eventos embutidos em `<script id="office-embedded">`.
5. **Nada encontrado**: **Modo Demo / Offline**, com botão para simular. Se um projeto começar depois, o painel
   passa sozinho para o vivo.

O **diretor** encena a fila: cada evento vira uma cena; cenas de agentes diferentes correm juntas, e as que
disputam o mesmo agente ou tarefa esperam. Com fila longa ele acelera. Um passo registrado tem prioridade sobre um
pulso do mesmo agente. Ao abrir no meio do projeto, o painel já mostra o estado atual, sem reencenar tudo.

Atalhos: espaço pausa, `+` e `-` dão zoom, `0` enquadra, setas movem, `T` troca o tema, `Esc` fecha. Abrir com
`#sim` (ou `#sim=technical`) inicia a simulação. Com "reduzir movimento" no sistema, partículas e transições somem.

## 7. Mapa e lugares

30 × 22 tiles, com `x` crescendo para baixo e à direita da tela e `y` para baixo e à esquerda. Corredores nas
linhas 6–7 e 14–15 ligam as salas por arcos de madeira (ou batentes de metal, no Dark Studio).

```
       x→  0          7            13          19                     30
  y=0      ┌──────────┬────────────┬───────────┬──────────────────────┐
           │ Diretoria│ Arquitetura│ Pesquisa  │       Reuniões       │
  y=6      ├──────────┴────────────┴─ corredor ┴──────────────────────┤
  y=8      │ Copa     │ Desenvolvimento   (18) │ Design (23) │   QA   │
  y=14     ├──────────┴───────────── corredor ─┴─────────────┴────────┤
  y=16     │ War Room (8) │ Social Studio (15) │ Copy (20) │ Tráfego  │
  y=22     └──────────────┴────────────────────┴───────────┴──────────┘
```

| Lugar (`location`) | Sala | O que há |
|---|---|---|
| `desk_ceo` | Diretoria | Tapete vermelho, mesa de mogno, luminária de banqueiro, globo |
| `desk_architect` | Arquitetura | Prancheta de blueprint, tubos de projeto |
| `desk_researcher` | Pesquisa | Mesa de leitura, tapete azul |
| `meeting` | Reuniões | Mesa redonda, tela de status |
| `coffee` | Copa | Máquina, sofá, canecas com vapor; é onde os ociosos ficam |
| `desk_dev_1` a `desk_dev_4`, `desk_flex_1`, `desk_flex_2` | Desenvolvimento | Dois monitores por mesa, servidor |
| `whiteboard` · `library` | Arquitetura · Pesquisa | Quadro branco · estantes, para visitas |
| `kanban` | Desenvolvimento | O mural do escritório: uma miniatura do Kanban real |
| `desk_designer` | Design | Mesa inclinada, paleta, cavalete, mural de cores |
| `desk_qa` | QA | Bancada, luminária de foco, lupa, carimbos, checklist |
| `war_room_intel` | War Room | Radar, dossiês, mural com alfinetes |
| `social_studio` | Social Studio | Fundo infinito, câmera, ring light, telas verticais |
| `copy_desk` | Copy | Máquina de escrever, pena, rascunhos |
| `ads_control_room` | Tráfego Pago | Funil e curva de ROAS, lanternas, bússola |

Sinônimos aceitos: `desk` (a própria mesa), `desk_dev`, `war_room`, `desk_intel`, `desk_social`, `desk_copy`,
`desk_ads`, `ads_room`, ou o ID de um agente (a mesa dele).

## 8. Status, cores e movimento

| `status` | Cor | Sinal sobre a cabeça | Comportamento |
|---|---|---|---|
| `idle` | Cinza `#9aa8ad` | "z" | Copa: respira, toma café, a caneca solta vapor |
| `thinking` | Amarelo `#f6c63c` | Reticências | Sentado, tela acesa, sem digitar |
| `working` | Azul `#46a6ff` | Raio | Digita; tela animada e fagulhas |
| `handoff` | Roxo `#b683ff` | Seta | Anda com a pasta na mão |
| `blocked` (`error`) | Vermelho `#ff5a4f` | Exclamação | Parado; o balão com o motivo fica aberto |
| `done` | Verde `#35e07f` | Visto | Volta à copa com o balão da aprovação |

A mesma cor aparece num anel no chão, sob o agente. O estado nunca depende só da cor: há sempre um ícone, e o nome
aparece na ficha.

Caminhada em 4 quadros, nas quatro diagonais; respiração em repouso; dois quadros de digitação. A rota sai de um A*
sobre os tiles, que respeita móveis e paredes baixas e só cruza salas pelos arcos. O balão de texto fica visível por
alguns segundos e dá lugar ao ícone.

**Nada treme.** Ícones, balões e o anel no chão ficam fixos em relação ao agente: usam o mesmo arredondamento de pixel
do sprite e não têm balanço próprio. Quando dois balões se encontram, quem já estava falando guarda o lugar e o outro
desliza até uma vaga. A respiração troca de quadro a cada 1,5 s. Ao mexer no desenho, mantenha isso: movimento só
quando significa algo (andar, digitar, café soltando vapor).

## 9. Temas

O tema troca só paleta, materiais e luz. Mapa, personagens, posições e progresso continuam os mesmos, com uma
transição suave no canvas. A escolha fica em `localStorage` (`office.theme`, `office.tod`) e pode vir do estado (`ui`).

| | `cozy` (padrão) | `dark_studio` |
|---|---|---|
| Clima | RPG de fazenda em 16 bits: madeira, pergaminho, plantas | Estúdio noturno: grafite, vidro, néon contido |
| Piso | Tábuas `#c99763` / `#b07d4f`, tapetes com franja | Placas `#111318` / `#181c24`, contorno de LED por sala |
| Paredes | Creme, lambri e friso dourado; tijolo e madeira escura nos estúdios | Grafite com arestas `#2f3846` |
| Luz | Manhã → tarde dourada → noite (100, 75 e 75 s), ou fixa | Sem ciclo: monitores, LED e luminárias |
| Partículas | Poeira dourada nos raios de sol | Brilho das telas |
| Janelas do HUD | Pergaminho `#f9e6bb`, moldura dupla de madeira | `#111318`, borda fina, cantos de 8 px |
| Destaque | Verde `#4f9a3d`, âmbar | Ciano `#22d3ee`, âmbar `#fbbf24` |
| Letra | Pixel: Press Start 2P em títulos curtos, VT323 no texto | Fonte do sistema; pixel só no mapa |

As fontes pixel vão embutidas no HTML, reduzidas aos caracteres usados. Nada é baixado da internet.

**Tokens.** O HUD usa variáveis CSS em `:root` e em `:root[data-office=dark_studio]`: `--panel`, `--ink`, `--soft`,
`--accent`, `--btn`, `--line`, `--ok`, `--warn`, `--guess`, `--edge`, `--round`, `--title`, `--text`. As cores de status
são iguais nos dois. No canvas, `regrade()` converte os materiais de madeira para grafite e preserva cores saturadas
(roupas, plantas, telas), o que mantém os personagens reconhecíveis.

## 10. Projeção e desenho

- **Isométrica 2:1.** `tela = (x − y, (x + y) / 2 − z)`, com 16 unidades por tile: cada losango mede 32 × 16 px.
- **Móveis em volume.** Cada um é montado com caixas, cilindros e rampas, rasterizado uma vez com profundidade e
  contorno, e fatiado por tile. As fatias entram na ordenação por profundidade (algoritmo do pintor) junto com os
  agentes; por isso alguém passa atrás da mesa e na frente da cadeira.
- **Nitidez.** O mundo é desenhado em resolução de pixel art, sem suavização, e ampliado de forma que pixels fiquem
  do mesmo tamanho em qualquer zoom. Textos do HUD usam a resolução da tela.
- **Luz.** Um mapa de luz multiplicado sobre a cena, com cada luminária e monitor como fonte.
- **Desempenho.** Piso, paredes e móveis ficam em cache; por quadro, só se desenham agentes, telas, partículas e luz.
  Se a máquina não acompanhar numa tela de alta densidade, o painel reduz a resolução sozinho.

## 11. Como estender

- **Novo agente:** `team add` (catálogo, seção 6). Não exige mudar o painel.
- **Novo tipo de tabela:** acrescente em `KINDS`, no `state_updater.py` **e** no HTML, com as mesmas colunas.
- **Novo tipo de evento:** emita com `office.emit("tipo", agente, …)` e dê uma cena a ele no diretor. Tipos
  desconhecidos não quebram o painel: ele aplica o `set` e segue.
- **Outra fonte de eventos** (CI, monitor, bot): envie pulsos para `POST /event`.
- Ao mudar um campo existente, aumente `SCHEMA_VERSION` e mantenha a leitura do formato anterior.
