---
target: "#dashboard-page + nav (Mercado Global / Fear & Greed / Market Exit)"
total_score: 14
max_score: 40
na_heuristics: 
p0_count: 1
p1_count: 3
target_identity: "file:/home/bdutra/projects/advisor_investiment/frontend/dashboard/index.html"
target_fingerprint: "sha256:3963133ce7ffc79262faa8e61055088531d1f360f94482a332cf6d1179fb7435"
target_path: /home/bdutra/projects/advisor_investiment/frontend/dashboard/index.html
timestamp: 2026-10-26T16-54-59Z
slug: frontend-dashboard-index-html
closed: true
---
# Design Critique — frontend/dashboard/index.html (`#dashboard-page` + `nav.app-nav`)

Method: dual-agent (A: 3e73f081-00b1-44bd-9f86-d31622cb1c14 · B: 51c124de-2e4c-47d5-bf84-c055cf07518e)

Surface: Operate. Scope: market overview + sticky nav (user selection), not the Trade Bot desk.

## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 2 | Sem “última atualização” em Mercado Global / F&G / Dominância; Market Cap dos cards `$0.00` parece dado real; no 640px a página atual some no hamburger; fetches falhos só `console.warn` |
| 2 | Match System / Real World | 2 | Produto pt-BR com chrome em inglês: `Market Cap`, `Volume 24h`, `Fear & Greed`, `Neutral`, `SELL`/`HOLD`, `Target`, `Stop Loss`, `Perfil: moderate`; title “Versão Profissional” ≠ CryptoDash Pro |
| 3 | User Control and Freedom | 2 | Logo volta a `/`; hamburger abre/fecha. Cards de KPI com `cursor:pointer` sem destino; Trade Bot card sem `onclick`; drill-in só `div.onclick`; sem undo no perfil |
| 4 | Consistency and Standards | 1 | Nav desktop/mobile duplicada e `showPage()` não marca `#nav-dashboard-mobile`; hamburger `nav-btn` continua visível a 1440px; preço `US$ 79.932,02` vs Target `$77215.8602`; Moderado vs `moderate` |
| 5 | Error Prevention | 1 | Mesmo viewport: Exit **ACUMULAÇÃO — Considere aumentar posições** vs Bitcoin **SELL 62%**; status só por cor; `$0.00` de mcap; tom de ordem sem disclaimer no card |
| 6 | Recognition Rather Than Recall | 2 | `32/100` sem escala; F&G 50/`Neutral` sem definição; `#alt-season-indicator` vazio; `Indicadores: 7/8` sem nomes; ícones FA decorativos |
| 7 | Flexibility and Efficiency | 1 | Único acelerador: `#view-toggle-btn` “Lista”. Sem atalhos, busca, sort, ou teclado nos cards. No 640px, Chat IA é uma de nove ações do drawer |
| 8 | Aesthetic and Minimalist Design | 1 | Cinco KPIs de peso igual (`xl:grid-cols-5`); F&G imprime 50 três vezes; overlay confirma `#fear-greed-number`/`label` 100% cobertos pelo SVG; Trade Bot órfão no grid de mercado |
| 9 | Error Recovery | 1 | Falha de KPI deixa spinner ou `$0.00` sem retry. Toast de detalhe em inglês (“Error loading crypto detail”) |
| 10 | Help and Documentation | 1 | Sem glossário para Fear & Greed, Exit `/100` ou dominância. Chat existe, mas não é contextual a esses widgets |
| **Total** | | **14/40** | **Poor — major UX overhaul required** |

## Design Specificity Verdict

**Start here.** Category-interchangeable. Troca o logo e continua sendo “cap global, gauge de F&G, dominância BTC, cards de ativo.”

**LLM assessment:** O mecanismo próprio do produto — classificação CNN Buy/Sell/Hold + chat agêntico — não é a página. CNN aparece como pílula `SELL`/`HOLD` *dentro* de cada card. Chat some no 640px atrás do hamburger. Market Exit é o único widget com autoria (score, risco, barra, “Clique para ver detalhes”) e ainda assim fala inglês, contradiz o CNN logo abaixo, e compete de igual para igual com Mercado Global. Sora e IBM Plex Mono estão no `<head>` e no Trade Bot; o dashboard typeset em `-apple-system / Segoe UI`. DESIGN.md não cobre esta surface (`scope: #trade-bot-page only`). Trade Bot vaza para a fileira de mercado (`#trade-bot-card-container`) contra “advise in public, execute in private.”

**Deterministic scan:** `detect.mjs` em modo **DEGRADED** (regex fallback; `htmlparser2`/css-tree ausentes — subcontagem). `frontend/dashboard/index.html`: exit 0, 0 findings (markup vazio, preenchido por JS). `frontend/dashboard/`: exit 2, **8 warnings** — `side-tab` ×3 (`marketExit.js:1131`, `1143`; `styles.css:1456`), `border-accent-on-rounded` ×1 (`styles.css:428`), `gradient-text` ×1 (`styles.css:659`), `layout-transition` ×3 (`styles.css:691`, `1345`, `1603`). O overlay ao vivo pegou o que o CLI no HTML não viu: contraste, oclusão de texto no F&G, transições de width nas barras de confiança.

**Visual overlays:** overlays visíveis na aba **[Human]** do browser (viewId `d78c20`). Inject de `detect.js` (porta 8400) sucedeu após retry; `impeccableScan` = **23 findings / 23 elementos**. No `#dashboard-page`: 18. Em `nav.app-nav`: 0. Regras ao vivo: `low-contrast` ×11, `layout-transition` ×5, `text-occlusion` ×2, `gpt-thin-border-wide-shadow` ×3, `tiny-text` ×1, `all-caps-body` ×1. Confirmados no viewport: F&G `#fear-greed-number` e `#fear-greed-label` reportados 100% cobertos pelo SVG; “Clique para ver detalhes” 3.1:1 (`#6b7280` on `#21262d`). Abaixo da dobra: variação 24h `#da3633` 3.3:1; Target/Stop branco-em-vermelho 3.4:1. Falsos positivos prováveis: oclusão do F&G (números ainda legíveis no screenshot); CLI `side-tab`/`gradient-text`/`border-accent` não apareceram no overlay do dashboard; `tiny-text` / `all-caps-body` / `gpt-thin-border-wide-shadow` caíram em Trade Bot/modais, fora do alvo.

## Overall Impression

A fileira de mercado funciona como um clone de overview cripto: densa, escura, informada — e sem tese. O maior problema não é “feio”; é **dois conselhos opostos no mesmo glance** (Exit manda acumular, CNN do Bitcoin manda vender), em cima de KPIs de peso igual e um card de bot privado que não é clicável. Quem chega para decidir sai negociando o produto consigo mesmo.

## What's Working

1. **Chão noturno é produto.** `#0d1117` / cards `#21262d` / hairline `#30363d` — não é Bootstrap claro. No 390px o logo vira **CD Pro**.
2. **Market Exit quer ser o mecanismo.** Score, BAIXO RISCO, barra, 7/8, horário, CTA de detalhe — é o único bloco que não poderia estar num template de CoinMarketCap.
3. **Preço vivo em pt-BR.** `US$ 79.932,02` nos cards; no desktop o chip Dashboard do nav marca a página atual.

## Priority Issues

### [P0] Dois conselhos opostos na superfície de decisão
- **What:** `#market-exit-card-container` mostra **32/100 · BAIXO RISCO · ACUMULAÇÃO - Considere aumentar posições**. O card Bitcoin mostra **SELL 62%** com Target `$77215.8602` / Stop `$82276.7602` (preço ~US$ 79,9k).
- **Why it matters:** O job de Bruno é scan → decidir. Dois sinais próprios discordam sem árbitro. Audiência futura vai ler isso como ordem de investimento.
- **Fix:** Uma headline de regime para o livro (ex.: “Livro CNN: 1 SELL / 4 HOLD”) e rebaixar Exit a contexto de ciclo, *ou* rotular Exit vs CNN com verbos em português. Linha educacional no card. Dinheiro no mesmo formato do preço.
- **Suggested command:** `/impeccable clarify`

### [P1] KPIs de peso igual, Trade Bot vazado, buraco no 640px
- **What:** `.grid.xl:grid-cols-5` dá a Mercado Global, Fear & Greed, Dominância, Market Exit e Trade Bot o mesmo tile ~230×266. No 640px (`sm:grid-cols-2`) o Trade Bot fica sozinho à esquerda. `cursor:pointer` sem `onclick`.
- **Why it matters:** A história do advisor é CNN + chat, não um 5º blotter. Célula vazia + affordance falsa.
- **Fix:** Tirar Trade Bot deste grid (já está no nav). Market Exit ou o livro CNN como lead; F&G/dominância numa faixa compacta.
- **Suggested command:** `/impeccable distill`

### [P1] Jargão EN/PT sem significado
- **What:** `Fear & Greed`, `Market Exit Indicator`, `Market Cap`, `Volume 24h`; label **Neutral**; badges **SELL/HOLD**; `Perfil: moderate | Modelo: CNN`; F&G `50` em `#fear-greed-value` **e** no gauge. Overlay: os dois 50 do gauge reportados ocluídos pelo SVG. Dominância 59,4% com alt-season vazio.
- **Why it matters:** Advisor português que pensa em inglês. 32/100 é recall, não reconhecimento.
- **Fix:** Rótulos pt-BR. Um número por widget. Uma linha de escala sob Exit e F&G. Preencher ou remover alt-season. Corrigir o stacking do gauge (texto acima do SVG, não embaixo).
- **Suggested command:** `/impeccable clarify`

### [P1] Drill-in e nav quebram Operate + a11y
- **What:** No 640px, snapshot interativo: **3** controles — logo, hamburger (33,6px), Lista. KPIs e ativos são `div`+`onclick`. `.page-view` inativos continuam na árvore. A 1440px o nav quebra em 116px e o hamburger ainda é `display:flex`.
- **Why it matters:** Sam não chega na ação primária. Casey tem o alvo no canto superior, <44px. Alex perde “você está no Dashboard” abaixo de `lg`.
- **Fix:** Cards como `<button>`/`<a>`. `aria-hidden` nas views inativas. Sincronizar `#nav-*-mobile` em `showPage`. Não usar `.nav-btn` no hamburger (ou `lg:hidden` que vença o CSS).
- **Suggested command:** `/impeccable harden`

### [P2] Dado morto no caminho de scan
- **What:** Cada row de `#crypto-cards`: **Market Cap: $0.00** (Binance ticker zera `market_cap`). Overlay: Target/Stop 3.4:1; variação negativa 3.3:1; “Clique para ver detalhes” 3.1:1.
- **Why it matters:** `$0.00` é pior que vazio — parece evento de mercado. Contraste falha WCAG no texto de ação.
- **Fix:** Esconder mcap até haver número real; retry nos KPIs; nunca pintar 0 como `$0.00`. Subir contraste dos metadados e da laje Target/Stop.
- **Suggested command:** `/impeccable harden`

## Persona Red Flags

**Alex (Power User):** Nav desktop empilha 9 ações e quebra em duas linhas. Sem teclado nos cards. Lista é o único acelerador e não tem `aria-label`. CNN do livro não é scannável sem abrir Lista (9 colunas). Chat IA ausente no chrome de 640px. `$0.00` de mcap ocupa um slot de scan.

**Sam (Accessibility):** Ação primária é `div.onclick`. Status só por cor (SELL vermelho / HOLD cinza / Exit verde). F&G SVG sem alternativa textual além do 50 duplicado (e o detector marca oclusão). Hamburger 33,6×47. Views inativas não têm `aria-hidden` — o leitor encontra “Trade Bot / Posições abertas / Entrar” olhando o dashboard. Tema no desktop é ícone com `title` só.

**Casey (Mobile, 640px — a largura inspecionada):** Nav = logo + barra 58px + hamburger. Nove opções no drawer, nenhuma na zona do polegar. Precisa rolar quatro KPIs até o Bitcoin. Target/stop é laje vermelha (`$77215.8602`) fácil de ler errado em trânsito. IA invisível. Hamburger <44px.

**Bruno-operator (PRODUCT.md):** Precisa CNN + sentimento + chat num glance. Recebe fileira genérica de mercado, card de bot privado que não abre, CNN enterrado por ativo, e Exit mandando aumentar vs CNN mandando vender. `Perfil: moderate` no card vs Moderado no nav. Sem “dados de XXs atrás” nos tiles globais que ele usa para paper/real.

## Cognitive Load

8/8 falhas do checklist → **alta**. Pontos de decisão com >4 opções: nav desktop (9), drawer 640px (9), cinco ativos para furar, Lista com 9 colunas. Carga extrínseca: reconciliar 32/100 vs SELL vs Neutral vs `$0.00`.

## Emotional Journey

O pico deveria ser “sei o que fazer.” O pico real é um **conflito**: verde “aumente posições” vs vermelho SELL com laje de target/stop. O fim do scan em 640px é uma pilha de HOLD com Market Cap `$0.00` — vale de ruído, não decisão. Sem linha educacional no card, o produto que quer vender acesso de advisor falha no momento de maior risco.

## Minor Observations

- Volume 24h em `text-green-400` é decoração, não sinal.
- `#view-toggle-btn` continua dizendo “Lista” no modo lista.
- Hover `translateY(-2px)` / Exit `hover:scale-105` em tiles Operate.
- Settings: Conservative/Moderate/Aggressive vs nav Conservador/Moderado/Agressivo.
- Document title ≠ nome do produto.
- Banner de demo existe no source; sessão logada não mostrou.
- Overlay: 5 findings off-target (Trade Bot/modais) — não entram nas prioridades desta surface.

## Questions to Consider

- Se a razão de existir é CNN + chat, por que o first viewport é cap global / F&G / dominância?
- Qual a frase única que Bruno deve acreditar em 8 segundos — e qual widget pode dizê-la?
- Por que Trade Bot é KPI de mercado se o produto público não é um bot?
- O que **32/100** significa em português que um comprador retail repetiria a um amigo?
- Por que carregar Sora e IBM Plex Mono e typeset o advisor em system UI?
