# Protocolo de orquestração

Como o trabalho anda, do pedido à entrega. As regras marcadas com 🔒 são impostas pelo
`state_updater.py` (código de saída 2 e `RECUSADO:`); as demais dependem de você.

**Sumário**
1. [Do pedido ao plano](#1-do-pedido-ao-plano)
2. [Rotas por tipo de projeto](#2-rotas-por-tipo-de-projeto)
3. [Ciclo de vida da tarefa](#3-ciclo-de-vida-da-tarefa)
4. [Handoffs](#4-handoffs)
5. [Revisão e auditoria](#5-revisão-e-auditoria)
6. [Reuniões, bloqueios e replanejamento](#6-reuniões-bloqueios-e-replanejamento)
7. [Trabalho em paralelo](#7-trabalho-em-paralelo)
8. [Transparência sobre dados](#8-transparência-sobre-dados)
9. [Encerramento](#9-encerramento)
10. [Usuário em outra máquina](#10-usuário-em-outra-máquina)
11. [Exemplo completo de lançamento](#11-exemplo-completo-de-lançamento)
12. [Referência rápida de comandos](#12-referência-rápida-de-comandos)

## 1. Do pedido ao plano

1. Leia o pedido e o que já existe no projeto. Se faltar algo que muda o plano, pergunte antes do `init`.
2. Escolha a rota pelo resultado esperado, não pelas palavras usadas. "Quero vender mais meu curso" é
   `growth`; "quero criar um curso para vender" é `launch`.
3. Escreva o plano com as tarefas que o pedido precisa. Cada uma termina em algo que o QA consegue abrir. A
   quantidade define o tamanho: até 2, pequeno; de 3 a 5, médio; 6 ou mais, grande. `launch` é sempre grande.
4. Marque dependências só onde uma entrega alimenta a outra. Dependência a mais deixa gente parada na copa.
5. `office init ... --plan plano.json`. Depois do `init`, use `task add`, `task edit` e `task remove`
   (🔒 só em tarefas que ainda estão em A Fazer).

O que muda com o tamanho:

| | Pequeno | Médio | Grande |
|---|---|---|---|
| Equipe | Quem faz, QA e CEO | Quem tem tarefa, QA e CEO | A rota inteira |
| 🔒 Papéis obrigatórios da rota | Não | Só valem para quem participa | Todos precisam de tarefa |
| 🔒 Handoffs obrigatórios | Entre quem participa | Entre quem participa | Entre quem participa |
| 🔒 Aprovação do QA com nota | Sim | Sim | Sim |
| 🔒 Auditoria de mídia paga | Sim | Sim | Sim |
| Comandos | `quick` e `done` | Ciclo por tarefa e `finish` | Ciclo por tarefa e `finish` |
| Reunião final | Não | Sim | Sim |

**O pedido cresceu.** Com `task add` ou `quick`, o tamanho sobe sozinho quando passa do limite; nunca desce
sozinho. `office size pequeno|medio|grande` fixa o tamanho, e `office size auto` volta a medir pelas tarefas. Se
passar a grande numa rota com papéis obrigatórios que não se aplicam, fixe em `medio`.

**Chegou um pedido pequeno no meio de outro projeto.** Use `quick`: ele cria a tarefa no projeto aberto, com alguém
livre, e o `done` a encerra sem mexer no resto. Se o pedido não tem relação com o projeto e ele vai demorar, use
outra pasta (`--dir office-live-2`) para não misturar os resumos.

**Sem plano no `init`.** `technical` abre médio, só com CEO e QA, e a equipe entra conforme as tarefas chegam. As
outras rotas abrem grandes, com a equipe toda.

## 2. Rotas por tipo de projeto

As exigências de papéis abaixo valem por inteiro no tamanho grande. No médio e no pequeno, valem para os papéis
que têm tarefa: se a concorrência não está no plano, o arquiteto não espera por ela.

### `technical`: projeto técnico
Pesquisa → arquitetura → construção (devs e designer em paralelo) → QA. Dispense a pesquisa quando os
requisitos já estão claros.

### `product`: produto
```
intel (dossiê + matriz + anti-features) ─QA─► brief ► architect (escopo do MVP) ─► dev / designer
                                              └─────► copy (proposta de valor) ─────────┘
```
🔒 O arquiteto só começa depois que uma tarefa do `intel` com `competitor_matrix` foi aprovada **e** entregue
a ele com `brief`. 🔒 `intel` e `architect` precisam ter ao menos uma tarefa cada.

### `growth`: aquisição e crescimento
```
social (playbook) ─QA─► trend-sync ► copy ─┬─► ads (plano + UTMs + testes) ─► QA (auditoria)
                                 └─► designer (criativos) ─┘
```
🔒 `social`, `copy` e `ads` precisam ter ao menos uma tarefa cada. Leia a landing existente antes: a copy
do anúncio tem de bater com ela.

### `launch`: lançamento completo
As duas anteriores juntas. `intel` e `social` começam em paralelo; escopo e copy vêm em seguida;
construção e criativos depois; mídia por último, porque aponta para a landing pronta.
🔒 Exige `intel`, `architect`, `social`, `copy` e `ads`.

## 3. Ciclo de vida da tarefa

```
A Fazer ──start──► Em Andamento ──submit──► Em Revisão ──approve──► Concluído
   ▲                    ▲                        │                      │
   │                    └────────reject──────────┘                      │
   └───────────────────────────reopen───────────────────────────────────┘
```

| Passo | Quem | O que o painel mostra | Travas 🔒 |
|---|---|---|---|
| `start` | Responsável | Vai à mesa, senta, a tela acende | Dependências aprovadas; uma tarefa por agente |
| `progress` | Responsável | Balão, barra e arquivos mudam | Precisa de tarefa em andamento |
| `artifact` | Responsável | Entregável aparece na ficha | Arquivo existe; dados válidos |
| `submit` | Responsável | Leva a pasta ao QA e vai para a copa | Ao menos um arquivo, ou `--no-artifact "motivo"` |
| `review` | Revisor | QA examina na bancada | Uma revisão por vez |
| `approve` | Revisor | Carimbo; QA leva ao CEO | Revisão aberta; notas com 12 ou mais caracteres; auditoria, se mídia |
| `reject` | Revisor | QA volta ao autor com os pontos | Ao menos um `--issue` |

Status dos agentes: `idle` (cinza, na copa), `thinking` (amarelo: lendo, pesquisando, planejando), `working`
(azul: produzindo), `handoff` (roxo: levando algo), `blocked` (vermelho: parado ou erro; `error` é aceito como
sinônimo), `done` (verde: parte concluída). `start` usa `working`; passe `--status thinking` quando a etapa for
de leitura.

**Ritmo de registro.** Um `start`, de um a quatro `progress` e um `submit` por tarefa contam bem a história. O
painel encena os eventos em ordem e acelera quando a fila cresce; uma rajada no fim vira correria sem sentido.
Vários comandos seguidos cabem numa chamada só, ligados por `&&`.

## 4. Handoffs

| Comando | Evento | Quando usar |
|---|---|---|
| `brief ORIGEM DESTINO[,DESTINO] --say "conclusão"` | `handoff_brief` | Passar uma conclusão que muda o trabalho do outro |
| `trend-sync social copy,designer --say "gancho"` | `trend_sync` | Alinhar formato e gancho, todos no estúdio |
| `handoff ORIGEM DESTINO --say "..."` | `handoff` | Entregar material avulso |
| `handoff ... --reassign` | `handoff` | Trocar o responsável no meio da tarefa |

**Obrigatórios** 🔒 (o `finish` recusa se a origem entregou algo, o destino está ativo e a passagem não houve):

| Origem | Destino | O que precisa ir |
|---|---|---|
| `intel` | `architect` | Gaps que viram escopo, anti-features que viram corte |
| `intel` | `copy` | Dor nas palavras do cliente, diferença que dá para provar |
| `social` | `copy` | Ganchos, ângulos, vocabulário |
| `social` | `designer` | Formatos, medidas, ritmo de corte |
| `ads` | `qa` | Acontece no `submit`; a auditoria completa a passagem |

O `--say` leva a **conclusão**, não o assunto: "Onboarding em 3 telas vence os 3 rivais", em vez de
"Resultado da pesquisa". Para quem recebe, abra o arquivo e use o conteúdo; o handoff só vale se muda o
que vem depois.

## 5. Revisão e auditoria

1. `office review T3` abre a revisão. 🔒 Sem ela não há `approve` nem `reject`.
2. Confira de verdade, seguindo a tabela do QA no catálogo. Se for solo, mude de postura: você agora quer
   achar o defeito. Se houver subagente, use um que não escreveu a entrega.
3. Decida:
   - `office approve T3 --notes "o que foi feito para conferir"`
   - `office reject T3 --issue "onde, o que acontece, o que deveria acontecer" [--issue ...]`

🔒 **Mídia paga** (tarefas de `ads`, ou com `media_plan`/`utm_spec`): preencha os cinco itens antes de aprovar.

```bash
office audit T9 --check policies=ok --check claims=ok --check utm=ok
office audit T9 --check "funnel_match=fail:landing diz 14 dias grátis, anúncio diz 30" \
                --check "rejection_risk=na:sem categoria sensível"
```

Um `fail` impede a aprovação. Rejeite, corrija, envie de novo: a auditoria recomeça do zero.

🔒 **Aprovação vale para aquele conteúdo.** O script guarda o sha256 do que foi aprovado. Se o arquivo mudar, o
`finish` recusa até um `reopen` e nova revisão. Por isso, faça ajustes finos antes de enviar.

**Quem revisa o QA:** 🔒 tarefas do `qa` são revisadas pelo `ceo`.

## 6. Reuniões, bloqueios e replanejamento

- `office meeting start --topic "Alinhar escopo" [--who intel,architect,ceo]`, decida, `office meeting end`. Use
  quando uma decisão afeta várias pessoas: no início, ou quando duas entregas se contradizem.
- `office block dev-1 --reason "Falta a chave da API"` e, resolvido, `office unblock dev-1`. Enquanto isso, toque
  tarefas que não dependem daquela. Se só o usuário resolve, pergunte logo.
- Na terceira devolução da mesma tarefa, o CEO assume 🔒 (evento `escalate`) e o script manda parar. As saídas são
  dividir a tarefa, mudar a abordagem ou levar a escolha ao usuário. Uma quarta tentativa igual não resolve.
- O usuário mudou de ideia? `task add`, `task edit`, `reopen`. Se o projeto virou outro, encerre ou pergunte antes de
  usar `init --force`, que arquiva o atual em `office-live/archive/`.

## 7. Trabalho em paralelo

O script usa uma trava de arquivo: vários processos podem registrar passos ao mesmo tempo sem se atropelar.

Delegue a subagentes quando houver duas ou mais tarefas **independentes** e cada uma for grande o bastante para
compensar explicar o contexto do zero. Mantenha com você o que exige a conversa inteira: plano, conflitos entre
entregas, resposta ao usuário.

| Cuidado | Por quê |
|---|---|
| Um dono por arquivo | Dois devs no mesmo arquivo se sobrescrevem |
| Contrato pronto antes de dividir | Sem ele, cada um inventa a própria interface |
| `start`, `progress` e `submit` pelo próprio subagente | É o que faz o mapa mostrar a verdade |
| Conferir o que voltou | O relato do subagente não substitui abrir o arquivo |

Sem subagentes, o painel ainda mostra um agente por vez trabalhando, e isso está certo. Não use `start` em cinco
tarefas de uma vez para dar impressão de movimento.

## 8. Transparência sobre dados

Antes de estimar, veja se o dado real está ao alcance: arquivo exportado, conector ligado, página pública, busca.

| Base | Significa | Como escrever |
|---|---|---|
| `verified` | Consultei agora | "R$ 19/mês (site, consultado em 24/12/2026)" |
| `estimate` | Referência ou conta minha | "CPA de R$ 10 a 18, supondo ticket de R$ 29 e 3 meses de permanência" |
| `hypothesis` | Aposta a testar | "Gancho com criança deve reter mais; validar com 3 variações" |

🔒 `verified` sem `source_ref` é recusado. Não troque a base para passar pela validação: se não consultou, é
estimativa. Nunca invente nome de concorrente, avaliação, depoimento ou métrica. No resumo final, diga o que
precisa de validação e quanto custa validar ("50 conversões, cerca de R$ 600").

## 9. Encerramento

O `finish` 🔒 confere: todas as tarefas aprovadas, papéis obrigatórios representados (no tamanho grande), handoffs feitos, entregáveis
aprovados e sem alteração posterior. Então reúne a equipe e grava o resumo. No pedido
pequeno, o `done` chama essa conferência e não há reunião.

`--summary` é o texto que o usuário lê no painel: o que ficou pronto e o que depende dele, em até quatro frases.
`--deliverable "caminho|rótulo"` limita a lista ao que interessa.

A resposta final na conversa segue a ordem do SKILL.md: resultado, entregáveis, o que foi conferido, estimativas, decisões.

## 10. Usuário em outra máquina

Numa sessão na nuvem, `http://localhost:8765` aponta para a máquina dele, onde não há nada. Não passe esse
endereço. Em ordem de preferência:

**a) Artefato ao vivo no claude.ai**, se houver ferramentas de artefato (nomes com `artifacts` ou `Artifact`):

1. Publique `templates/office-dashboard.html` como `index.html`, título "Escritório virtual".
2. Declare a capacidade `db` (`{"db": {}}`). O painel então assina o documento `office/state`.
3. Depois de cada etapa que mereça ser vista (início, entregas, revisões, fim), grave o conteúdo de
   `office-live/office-state.json` nesse documento com `set`, passando a versão anterior. Existe limite de
   gravações e de 256 KB por documento: atualize por etapa, não por comando.
4. O artefato nasce privado. Se o usuário quiser que mais gente veja, ele decide pelo botão de compartilhar;
   lembre que o estado contém o pedido e os nomes dos arquivos.

**b) Replay no final:** `office export --out replay.html` gera um HTML único, com linha do tempo, que abre em
qualquer navegador sem servidor. Envie o arquivo.

**c) Só texto:** em cada marco, conte em uma linha quem fez o quê.

## 11. Exemplo completo de lançamento

```bash
office init --project "App Rotina" --request "Lançar um app de rotina infantil" --type launch --plan plano.json
office meeting start --topic "Meta: lançar em 4 semanas" && office meeting end

# Mercado e social em paralelo
office start intel T1 --say "Mapeando 8 concorrentes"
office start social T3 --say "Medindo ganchos de 2 s"
office artifact intel T1 entregas/concorrentes.md --kind competitor_matrix --data dados/matriz.json
office submit intel T1 && office review T1
office approve T1 --notes "Abri as fontes das 2 linhas verificadas; o resto está marcado"
office brief intel architect,copy --task T1 --say "Gap de onboarding detectado"

office artifact social T3 entregas/playbook.md --kind social_playbook --data dados/playbook.json
office submit social T3 && office review T3
office approve T3 --notes "Ganchos com base declarada e links abertos"
office trend-sync social copy,designer --task T3 --say "Prova nos 2 s iniciais"

# Escopo, copy, construção: start → trabalho → submit → review → approve em cada uma
office start architect T4 --say "Cortando o que não é MVP"
office start copy T5 --say "Headline pela dor do onboarding"

# Mídia, por último
office start ads T9 --say "Fechando o CPA máximo"
office artifact ads T9 entregas/midia.md --kind media_plan --data dados/midia.json
office artifact ads T9 entregas/utms.csv --kind utm_spec --data dados/utms.json
office submit ads T9 && office review T9
office audit T9 --check policies=ok --check claims=ok --check utm=ok --check funnel_match=ok \
  --check "rejection_risk=na:sem categoria sensível"
office approve T9 --notes "Abri as 6 URLs; oferta igual à da landing; metas marcadas como estimativa"

office finish --summary "Pronto para lançar. As metas de CPA são estimativas; valide nas 50 primeiras conversões."
```

## 12. Referência rápida de comandos

| Comando | Principais opções |
|---|---|
| `quick AGENTE "título"` | `--request` `--detail` `--say` `--specialist "Cargo"` |
| `done [TAREFA]` | `--notes` `--artifact` (repetível) `--no-artifact "motivo"` `--summary` `--say` |
| `size pequeno\|medio\|grande\|auto` | — |
| `init` | `--project` `--request` `--type` `--size` `--plan` `--devs` `--with` `--without` `--theme` `--force` |
| `task add "título"` / `import` / `edit` / `remove` / `list` | `--to` `--depends T1,T2` `--detail` `--title` `--id` |
| `start AGENTE TAREFA` | `--say` `--status` |
| `progress AGENTE` | `--pct` `--say` `--file` (repetível) `--status` |
| `say AGENTE "texto"` · `move AGENTE LOCAL` | `--status` · `--say` |
| `artifact AGENTE TAREFA ARQUIVO` | `--kind` `--data` `--label` `--say` |
| `handoff` · `brief` · `trend-sync` | `--say` `--task` `--artifact` `--reply` `--reassign` (só `handoff`) |
| `submit AGENTE TAREFA` | `--artifact` (repetível) `--no-artifact "motivo"` `--say` |
| `review TAREFA` · `audit TAREFA` | `--say` · `--check ITEM=ok\|fail\|na[:nota]` |
| `approve TAREFA` · `reject TAREFA` · `reopen TAREFA` | `--notes` · `--issue` (repetível) · `--reason` |
| `block AGENTE` · `unblock AGENTE` | `--reason` · `--say` |
| `meeting start\|end` | `--topic` `--who` |
| `finish` | `--summary` `--deliverable "caminho\|rótulo"` (repetível) |
| `team list\|add\|enable\|disable` | `--name` `--short` `--title` `--role` `--color` `--accessory` `--desk` |
| `theme [cozy\|dark_studio]` | `--time auto\|morning\|golden\|night` |
| `status` · `validate` · `export` | `--json` · — · `--out` |

Todos aceitam `--dir PASTA` (padrão `office-live`, ou a variável `OFFICE_DIR`). Códigos de saída: 0 feito,
1 erro de arquivo ou formato, 2 recusado pelo protocolo.
