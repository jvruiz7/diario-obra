# Investigation report

**Question:** Como o site https://www.ink.app.br/ é construído e o que ele faz: estrutura, mensagem, design, tecnologia e problemas visíveis?

**Purpose:** Análise do site a pedido do usuário (aprendizado/revisão)

**Done when:** Relatório com estrutura, tokens de design, tecnologia, performance e pontos a melhorar, cada um com evidência

## What we looked at

- https://www.ink.app.br/

## What we found

### O site é uma landing page de página única (título 'Ink — Biblioteca de Quadrinhos', pt-BR) que vende acesso a um app web/PWA de leitura de quadrinhos: R$ 29,90/ano ou R$ 37 vitalício no PIX (R$ 34,90 / R$ 42 no cartão), pago pelo Mercado Pago, com garantia de 7 dias.

- **Confidence:** Seen it (observed)
- **Evidence:**
  - `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (url=https://www.ink.app.br/, path=(captura local))

### O catálogo anunciado inclui Marvel, DC, Star Wars, Disney, Turma da Mônica e Mangás, mostrando capas dessas marcas; a página não traz nenhuma menção a licenciamento ou parceria com as editoras.

- **Confidence:** Seen it (observed)
- **Evidence:**
  - `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (url=https://www.ink.app.br/, path=(captura local))

### Por esse preço, sem licença declarada, para o catálogo inteiro dessas editoras, é provável que o conteúdo não seja licenciado (inferência, não verificada).

- **Confidence:** Best guess (inferred)
- **Evidence:**
  - `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (url=https://www.ink.app.br/, path=(captura local))

### Seções na ordem: hero com preço e CTA, prova social (prints do Instagram), organização por herói/arco, leitura balão por balão, eventos semanais gamificados, comunidade (feed, notas, comentários com frases prontas), planos, FAQ e rodapé.

- **Confidence:** Seen it (observed)
- **Evidence:**
  - `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (url=https://www.ink.app.br/, path=(captura local))

### Design: tema escuro (#1a1a1f, cards #16151b), cor de destaque coral #e85d4a, fontes Plus Jakarta Sans, Bricolage Grotesque, Bebas Neue e Cinzel, coluna de 1120 px, cantos de 8 a 12 px, botões em pílula. Sem rolagem lateral em 1440, 768 e 375 px.

- **Confidence:** Seen it (observed)
- **Evidence:**
  - `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (url=https://www.ink.app.br/, path=(captura local))

### Acessibilidade básica medida: 0 imagens sem alt, 0 controles sem nome, lang pt-BR; o FAQ é um acordeão. A página tem 242 imagens e 10.138 px de altura no desktop (12.000+ no celular).

- **Confidence:** Seen it (observed)
- **Evidence:**
  - `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (url=https://www.ink.app.br/, path=(captura local))

### Só existe 1 link de verdade (Instagram do desenvolvedor 'Pacco'); os CTAs são botões e não há formulário na página. Não há meta de CNPJ, termos de uso ou política de privacidade visíveis no texto capturado.

- **Confidence:** Seen it (observed)
- **Evidence:**
  - `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (url=https://www.ink.app.br/, path=(captura local))

### A página carrega o pixel do Facebook (connect.facebook.net) e scripts do Mercado Pago; ambos foram bloqueados pela rede desta sessão, então o checkout não foi observado.

- **Confidence:** Seen it (observed)
- **Evidence:**
  - `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (url=https://www.ink.app.br/, path=(captura local))

## Open questions

- Qual a tecnologia do app (framework, backend) e de onde vem o conteúdo? Precisa de Deep mode e acesso logado. _(severity Medium, Open)_

## How this was done

- **Mode:** Clean room (nothing inside the original was read)
- **Engines:** cdp
- **Limitations:**
  - A fresh private browser: pages behind a login show their signed-out state.
  - Clean room: only what a visitor sees was kept (screenshots, visible text, measured layout and styles); not the page's HTML, CSS rules, scripts, requests or errors.
  - One state of the page: menus, dialogs and content behind interactions are not opened.

## Handoff

Landing capturada em 1440/768/375 px; 8 achados registrados. Próximo: Deep mode para ler HTML/scripts e identificar o framework; liberar connect.facebook.net e mercadopago só se precisar ver o checkout. Armadilhas: cada comando do CLI fecha o navegador (use sessão MCP); web_page_show travou numa sessão MCP.

## Evidence ledger

- `ev_d981f9f9b80e19187a5a89b113a29abbc75483748df622586bcc2c8aa5617257` **web_site_open** — Opened https://www.ink.app.br/: "Ink — Biblioteca de Quadrinhos". (Seen it)
- `ev_c47b9a78341f7f5eeb75bedd4572adf87064f80f14107107e32c2e0c5d9228df` **web_site_open** — Opened https://www.ink.app.br/: "Ink — Biblioteca de Quadrinhos". (Seen it)
- `ev_21ec32fcc1292ea2ad5943b9d1fb6f572b52201b4a00ead16a11fed4632e0fca` **web_site_capture** — Captured https://www.ink.app.br/: 3 screenshot(s), 372 outline items, 8 headings, 242 images, 1 links, 0 forms → (captura local). (Seen it)


