# Como trabalhar neste projeto

Responda em português do Brasil.

## Escritório sempre ativo

O usuário pediu em 24/12/2026: "Sempre que eu mandar algo, deve ativar o escritório".

A cada pedido novo, de qualquer tamanho, use a skill `virtual-office` como **primeira ação**, antes de ler
arquivos, buscar dados ou responder:

1. Abra o projeto, ou encaixe a tarefa no que já está aberto (`quick` ou `init`).
2. Atualize o painel e passe o link do escritório ao usuário.
3. Só então comece o trabalho.

Vale também para perguntas: `quick` antes de responder e `done --no-artifact "Respondido no chat"` depois. Se o
usuário mudar de ideia, atualize este arquivo.

## Escritório em tempo integral

O usuário pediu em 24/12/2026: "O escritório tem que funcionar full time". Entre os pedidos, o escritório faz duas
rondas por dia, às 7h43 e às 16h43 de Boa Vista (UTC-4), pela tarefa agendada "Ronda do escritório (plantão)". As rondas
rodam na sessão "Plantão do escritório", separada desta para gastar menos: conferem site, contatos de venda e
prazos, e atualizam o painel.

- Ao fechar um pedido que muda prazos ou pendências, atualize a lista do plantão com `duty --item` (até 6) e
  sincronize o painel.
- A ronda grava o estado no banco do painel (`office/state`). Antes de abrir um pedido, leia de lá: se a versão for
  mais nova que a sua, traga esse estado para `office-live/office-state.json` antes do `quick` ou do `init`.
- A ronda só confere e avisa. Não envia mensagem, não gasta, não altera documentos nem publica.
- Mudou o horário? Mude na tarefa agendada e no painel (`duty --at ... --offset -4`), sempre os dois.
