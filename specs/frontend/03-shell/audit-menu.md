# Auditoria e replanejamento do menu superior (shell do /dash)

Status: proposta · Escopo: `frontend/dashboard/index.html` (nav linhas ~99–200), `script.js` (`wireDashboardChrome`, `initMobileNav`, `updateDemoLockUI`), `ui.js` (`showPage`, `toggleTheme`), `auth.js`, `userSettings.js`, `chat.js`, `alerts.js`, `tradebot/access.js`. Análise só de leitura do código (sem rodar app).

## 1. Inventário

Hoje o header duplica todo o conteúdo: bloco desktop (`#primary-nav`, `#nav-tools`, visível só em `lg+`) e drawer mobile (`#mobile-nav-drawer`) com ids `*-mobile`. Cada botão mobile só chama `desk.click()` (espelhamento em `initMobileNav`).

| Item | O que faz de fato | Deslogado (demo) | Logado | Premium/operador | Backend | Estado |
|---|---|---|---|---|---|---|
| Logo "CryptoDash Pro" (`<a href="/">`) | Sai do dash e vai para a landing | Funciona | Funciona | – | – | OK, mas sai da SPA sem aviso; hoje não é o "início" do app |
| Dashboard (`#nav-dashboard`) | `home_dashboard()` → mostra `dashboard-page` | Funciona (só BTC liberado, banner de demo) | Funciona | – | Binance/CoinGecko direto do browser, `/api/reco` | OK. Usa `onclick` inline + listener (duplo vínculo) |
| Trade Bot (`#nav-trade-bot`) | `canUseTradeBot(user)`; se falso → `goToLogin`; senão `showTradeBotPage()` | **Oculto** por `updateDemoLockUI` (display none) | Hoje `canUseTradeBot = Boolean(user)` → **qualquer logado vê** | Não há checagem de plano/operador no front (comentário diz: "F7, plano no servidor") | `/api/reco/trade_bot/*` com `tradeBotAuthHeaders` | **Regra incorreta**: gating = "logado", não "premium". Proteção real só no token da API |
| Portfolio (`#nav-portfolio`) | `requireAuthThenNavigate('portfolio')` | Redireciona para /login | Abre `portfolio-page` | – | Nenhum | **Decorativo/quebrado**: página tem HTML estático ("Portfolio Simulado", saldo $10.000, "Nenhuma posição"); nenhum JS renderiza `#portfolio-positions`, `#portfolio-balance`, `#transaction-history`; `state.portfolio` nunca é alterado. Promete algo que não existe |
| Alertas (`#nav-alerts`) | `showPage('alerts')`; deslogado avisa "salvos localmente" | Funciona (localStorage) | Funciona (Supabase `alerts`) | – | Supabase (tabela `alerts`) | Funciona; badge `#alert-count`. Fallback local ok. "Criar Alerta" abre modal (`wireAlertsUI`). Existe `showCreateAlert()` vazio (TODO) morto |
| Perfil de risco (`#investmentProfile`, "Moderado") | `updateProfile`: seta `state.investmentProfile`, recarrega recomendações/cards | Funciona, **não persiste** | Muda só em memória; persiste apenas se salvar em Configurações (campo duplicado `settings-profile`) | – | `/api/reco` (recomendação por perfil) | Funciona, mas **duplicado** com o select de Configurações e sem rótulo visível (só `sr-only`/aria-label). Ao hidratar settings, só o select desktop é atualizado (mobile só sincroniza em `change`) – inconsistência. Options inglês×português nos dois selects |
| IA / Chat IA (`#open-ai-chat-btn`) | Abre modal de chat (`initAIChat`) | Abre (sem checagem de login no front) | Abre | – | `CONFIG.apis.chat` → `/chat`, `/chat/stream`, `/chat/reset` | Funciona. Rótulo "IA" no desktop e "Chat IA" no mobile; também há botão no gráfico (`#open-ai-chat-chart-btn`). Listener de `Escape` global fecha modal sem tratar foco |
| Configurações (`#open-settings-btn`) | Abre modal: modelo (CNN/LSTM/GRU), timeframe, candles, intervalo, perfil, som, confiança | Abre; salva em localStorage | Salva também em Supabase `user_settings` | – | Supabase `user_settings` | Funciona. Tem "Modelo de Previsão" LSTM/GRU: confirmar se backend atende (possível opção decorativa). Modal sem `role="dialog"`, sem trap de foco, labels sem `for` |
| Tema (`#theme-toggle-btn`) | Alterna `light-theme` no body | Funciona | Funciona | – | – | **Bugs**: não persiste; troca só o ícone `#theme-icon` (desktop) – o `#theme-icon-mobile` não muda; sem `aria-pressed` |
| E-mail (`#auth-user-label`) | Texto do usuário; `hidden xl:inline` | vazio | Mostra e-mail (truncado) | – | – | Só texto, não clicável; some entre 1024–1279px (usuário não sabe quem está logado). Mobile mostra sempre |
| Entrar (`#auth-login-btn`) | `goToLogin(currentPage)` | Funciona | Oculto | – | Supabase Auth | OK |
| Sair (`#auth-logout-btn`) | `signOut()` e `location.replace('/')` | Oculto | Funciona | – | Supabase Auth | OK, sem confirmação (aceitável) |
| Hambúrguer (`#mobile-nav-toggle`) | Abre/fecha drawer, troca ícone, `aria-expanded` | `<lg` | idem | – | – | Bom: `aria-expanded/controls`. Faltam: fechar com Esc, devolver foco, fechar ao navegar (fecha ao clicar), `aria-current` |
| Seta/aba "Market Exit" | Não há item de menu; só o card clicável no dash → `showMarketExitPage()` cria `#market-exit-page` dinamicamente | Funciona | Funciona | – | `calculateMarketExitScore` | Feature vendida na landing sem entrada no menu; sem item `active` no nav |

Botões principais por página:

| Página | Botão | Efeito | Notas |
|---|---|---|---|
| Dashboard | `#view-toggle-btn` Lista/Cards | `toggleViewMode()` | OK |
| Dashboard | `#demo-unlock-btn` "Fazer cadastro" | `goToLogin('dashboard')` | OK; banner só deslogado |
| Dashboard | Cards de cripto | `showCryptoDetail`; bloqueados em demo (`.locked`) → login | OK |
| Dashboard | Card Market Exit / Card Trade Bot | abre página; Trade Bot só para `canUseTradeBot` | ok |
| Dashboard | `#book-verdict` | `role=status` (informativo) | OK |
| Detalhe (crypto) | `#back-to-dashboard-btn` | `showPage('dashboard')` | OK |
| Detalhe | Régua, 1H/4H/1D/1W, MA, Fib, RSI, MACD, "IA" | gráfico (lightweight-charts) / abre chat | OK; botões sem `aria-pressed` |
| Portfolio | nenhum | – | Página inerte |
| Alertas | `#create-alert-btn` | abre modal; submit cria; toggle/excluir na lista | OK |
| Trade Bot | montado por `tradebot/app.js` | – | Fora deste escopo |

Problemas transversais:
1. `showPage` marca ativo por `nav-${page}` e remove `.active` de **todos** `.nav-btn` (inclusive botões de página, toggle de lista, etc.); o espelho mobile (`nav-*-mobile`) nunca recebe `active`. Detalhe de cripto (`crypto`) e Market Exit não têm item → nenhum item ativo.
2. Sem `aria-current="page"`; item ativo é só cor.
3. Dois `<nav>` aninhados: `<nav aria-label="Principal">` contendo `div role="navigation" aria-label="Páginas"` (landmark redundante).
4. Nav duplicada em HTML (≈ 70 linhas) com ids paralelos e `desk.click()` – frágil.
5. Sem rota/URL por view (já mapeado em F3 do roadmap); botão voltar do browser sai do app.
6. Ações "Trade Bot" escondidas por `style.display` direto, sem `hidden`/atributo de estado.

## 2. Hierarquia atual

Desktop (~1870px): cabem tudo em uma linha – logo, 4 abas, select de perfil, IA, Configurações (com texto em `xl`), tema, e-mail, Entrar/Sair. Não está "estourado", mas mistura 3 níveis no mesmo peso visual (todos `.nav-btn` iguais):
- **Navegação** (Dashboard, Trade Bot, Portfolio, Alertas).
- **Contexto/ação global** (Perfil de risco, Chat IA).
- **Preferência** (Configurações, Tema).
- **Conta** (e-mail, Entrar/Sair).
O select "Moderado" parece um botão de navegação, sem rótulo visível: o usuário não entende o que muda. "IA" é rótulo ambíguo. Tema + Configurações são redundantes (tema poderia viver em Configurações). Em 1024–1279px `#primary-nav` com `flex-wrap` + 8 itens à direita tende a quebrar linha.

Mobile (390px): barra enxuta (logo curto "CD Pro" + hambúrguer) – bom. Drawer é longo e tem 4 blocos na ordem Navegação → Perfil → Ferramentas → Conta, grid 2 colunas, sem Esc, sem trap de foco. Alvos ≥ 44px (min-h-11) apenas na barra; botões do drawer dependem de `.nav-btn` (padding 8px 16px ≈ 38px de altura): **abaixo de 44px**.

Redundâncias: perfil (header × Configurações), IA (header × botão no gráfico – ok, contextual), Portfolio (promessa sem função), Trade Bot visível a qualquer logado.

## 3. Nova arquitetura de informação

Princípio: o /dash deve refletir a landing. A landing vende: **plano de sinal por ativo (BTC grátis, demais com conta)**, **sentimento/notícias**, **Market Exit (temperatura do BTC)**, **chat com contexto**, **alertas**, **alvo/stop por perfil**. Menu = essas capacidades; o que não existe sai.

### 3.1 Grupos e ordem

1. **Marca** (esquerda): logo → leva a "Mercado" (início do app), não à landing. Link "Site" vai para o menu de conta/rodapé.
2. **Navegação primária** (`<nav aria-label="Principal">`):
   - **Mercado** (antigo Dashboard) – visão geral + cards.
   - **Market Exit** – promovido a item (feature da landing); hoje só card.
   - **Alertas** (com badge).
   - **Trade Bot** – só premium/operador.
   - **Carteira** (Portfolio) – **oculto** até existir funcionalidade (flag `FEATURES.portfolio=false`); se for mantido, só com estado "Em breve" fora do menu.
3. **Ações globais** (direita, ícones com rótulo acessível):
   - **Perguntar à IA** (botão primário secundário, mantém ícone + texto "Chat IA" ≥ lg).
   - **Perfil de risco** vira *chip rotulado* "Perfil: Moderado" (select com `<label>` visível "Perfil" em xl, `sr-only` abaixo). Mantido no header porque muda recomendação em todas as telas; remover duplicata do modal de Configurações (ou fazer o modal apenas ler/escrever o mesmo valor) e persistir.
4. **Menu de conta** (dropdown/avatar, `aria-haspopup="menu"`): e-mail, **Configurações**, **Tema** (claro/escuro, persistido), **Plano** (Gratuito/Premium, só leitura por ora), **Site** (landing), **Sair**. Deslogado: botão único **Entrar** + **Criar conta**.

Isso tira Configurações, Tema, e-mail e Sair da linha principal (de 8 itens à direita para 3 controles: Perfil, Chat IA, Conta).

### 3.2 Estados por tipo de usuário

| Item | Visitante (demo) | Logado free | Premium/operador |
|---|---|---|---|
| Mercado | sim (só BTC, banner "Criar conta") | sim, todos os ativos | sim |
| Market Exit | sim | sim | sim |
| Alertas | visível, mostra aviso "salvo neste navegador" (local) – CTA para criar conta | sim (Supabase) | sim |
| Trade Bot | **não renderizado** | **não renderizado** | sim; futuro: "Vincular exchange" na página/Conta |
| Carteira | oculto (flag) | oculto | oculto |
| Chat IA | sim, limitado ao BTC (mensagem clara) | sim | sim |
| Perfil de risco | sim (local) | sim (persiste) | sim |
| Conta | Entrar / Criar conta | menu de conta | menu de conta + selo "Operador" |

Regra técnica: substituir `canUseTradeBot = Boolean(user)` por função que lê um papel/claim (`app_metadata.role === 'operator'` ou `plan === 'premium'`) – **o menu só esconde; a API continua sendo a barreira**. Se o papel ainda não existir no Supabase, manter fallback por flag/env documentado e não exibir o item para free.

### 3.3 Mobile (390px)
- Barra: logo curto + badge de alertas? Não: apenas logo | botão Chat IA (ícone) | hambúrguer.
- Drawer = **sheet** em tela cheia/lateral, com `role="dialog" aria-modal="true"`, foco no primeiro item, Esc fecha, foco volta ao hambúrguer, `inert` no resto.
- Ordem: Navegação (lista vertical, uma coluna, altura ≥ 48px) → Perfil de risco → Conta (e-mail, Configurações, Tema, Sair).
- Fonte única de itens: gerar desktop e drawer de **um mesmo array** (sem ids `*-mobile` e sem `desk.click()`).
- Alternativa avaliada: tab bar inferior (Mercado, Market Exit, Alertas, IA, Conta) – melhor para uso com polegar, mas aumenta escopo; deixar como fase 2.

### 3.4 Acessibilidade
- Um único `<header>` com `<nav aria-label="Principal">`; remover `role="navigation"` aninhado. Menu de conta: botão `aria-haspopup="menu" aria-expanded`, itens `role="menuitem"`, setas/Home/End/Esc.
- Itens de página como `<a href="#/mercado">` (ou `button` até existir router) com `aria-current="page"` no ativo; atualizar em `showPage` (inclusive detalhe de cripto → mantém "Mercado" ativo).
- "Pular para o conteúdo" (`.skip` já existe na landing) e `<main id="conteudo">`.
- `:focus-visible` explícito em `.nav-btn` (hoje não há regra); contraste ≥ 4.5:1 no item ativo; alvos ≥ 44px.
- Tema: `aria-pressed`; ícone muda em ambos os controles; respeitar `prefers-color-scheme` no primeiro acesso e persistir em localStorage.
- Modais (Config, Alerta, Chat): `role="dialog"`, `aria-labelledby`, trap de foco, Esc, devolver foco ao gatilho.
- Badge de alertas com texto acessível ("3 alertas ativos").

### 3.5 Rótulos (PT-BR)
Mercado · Market Exit (manter nome da landing) · Alertas · Trade Bot · Chat IA ("Perguntar à IA" em tooltip) · Perfil de risco: Conservador / Moderado / Agressivo (padronizar também no modal; hoje em inglês) · Configurações · Tema claro/escuro · Entrar · Criar conta · Sair · Plano: Gratuito / Premium.

### 3.6 Wireframes

Desktop (≥1280px):
```
┌────────────────────────────────────────────────────────────────────────────────────────────┐
│ ◢ CryptoDash Pro   Mercado  Market Exit  Alertas(2)  [Trade Bot*]      Perfil:[Moderado ▾] [💬 Chat IA] [ bruno@… ▾ ] │
└────────────────────────────────────────────────────────────────────────────────────────────┘
  * só premium/operador                                          menu de conta ▾
                                                                 ┌──────────────────┐
                                                                 │ bruno@x.com      │
                                                                 │ Plano: Gratuito  │
                                                                 │ ⚙ Configurações  │
                                                                 │ ☾ Tema escuro    │
                                                                 │ ↗ Site           │
                                                                 │ ⎋ Sair           │
                                                                 └──────────────────┘
Visitante:  ... Perfil:[Moderado ▾] [💬 Chat IA]  [Entrar] [Criar conta]
```
Tablet 1024–1279: rótulo "Perfil" e "Chat IA" só ícone/curto; e-mail só dentro do menu.

Mobile (390px):
```
┌──────────────────────────────┐        ┌──────────────────────────────┐
│ ◢ CD Pro        [💬]   [☰]   │  ☰ →   │ Menu                    [✕]  │
└──────────────────────────────┘        │ ▸ Mercado              (ativo)│
                                        │   Market Exit                 │
                                        │   Alertas              (2)    │
                                        │   Trade Bot*                  │
                                        │ ─────────────────────────────│
                                        │ Perfil de risco [Moderado ▾]  │
                                        │ ─────────────────────────────│
                                        │ bruno@x.com · Gratuito        │
                                        │   Configurações               │
                                        │   Tema escuro                 │
                                        │   Sair                        │
                                        └──────────────────────────────┘
```

## 4. Tarefas de implementação (pequenas e ordenadas)

Fase A – correções sem mudar layout (baixo risco)
1. Persistir tema (localStorage + `prefers-color-scheme`) e atualizar ambos os ícones; `aria-pressed`. (`ui.js toggleTheme`)
2. Corrigir `showPage`: ativar só itens do nav (`[data-nav]`), marcar `aria-current`, mapear `crypto`→Mercado, `market-exit`→Market Exit; incluir espelho mobile.
3. Trocar `canUseTradeBot` por checagem de papel/plano (`tradebot/access.js`) + teste unitário (visitante/free/operador); esconder via atributo `hidden`.
4. Esconder **Portfolio** (flag em `config.js`; remover da nav e do espelho) e deixar `requireAuthThenNavigate('portfolio')` inalcançável.
5. Unificar select de perfil: label visível, valores PT-BR no modal, hidratar desktop e mobile juntos; persistir ao mudar (logado) com `saveUserSettings`.

Fase B – estrutura do header
6. Extrair itens para um array (`navItems.js`) e renderizar desktop + drawer a partir dele; remover ids `*-mobile` e `mirrorPairs`.
7. Reestruturar HTML: `<header>` + `<nav aria-label="Principal">`, remover `role=navigation` interno, adicionar `<main id="conteudo">` e skip link.
8. Adicionar item **Market Exit** (reutilizando `showMarketExitPage`, converter para `page-view` fixa no HTML).
9. Menu de conta (dropdown acessível) com e-mail, plano, Configurações, Tema, Site, Sair; deslogado: Entrar + Criar conta (`goToLogin(..., {mode:'signup'})`).
10. Drawer mobile: `role=dialog`, Esc, trap/retorno de foco, alvos ≥ 44px, uma coluna.

Fase C – acabamento
11. CSS: `:focus-visible`, estado `.is-active` por `aria-current`, badge de alertas com `aria-label`.
12. Modais (Config, Alerta, Chat) com semântica de diálogo e foco.
13. Remover código morto (`showCreateAlert`, `onclick` inline do Dashboard, `window.*` não usados) e `console.log` de debug.
14. (Depende de F3 do roadmap) rotas por hash `#/mercado`, `#/market-exit`, `#/alertas`, `#/bot` e converter itens em `<a href>`.
15. Tour de primeiro acesso: passos ancorados nos itens do menu (Mercado → Perfil de risco → Market Exit → Alertas → Chat IA → Conta; + Trade Bot só para premium); flag `localStorage.tourDone` + opção "Refazer tour" no menu de conta. Depende das tarefas 6–9 (alvos estáveis, `data-tour`).

## 5. Riscos de regressão
- **Gating do Trade Bot**: mudar `canUseTradeBot` pode esconder o bot do operador atual se o papel não estiver no token; validar com a conta do operador antes de publicar; a API continua exigindo token (não afrouxar).
- `showPage` é chamado por `auth.js` (`consumeAfterLoginPage`), `alerts`, `crypto` e `tradebot`; mudar a seleção de `.active` pode quebrar botões como `1H/4H` (`.nav-btn-sm.active`) e `view-toggle` que hoje usam a mesma classe `nav-btn` – usar atributo `data-nav` para o menu e **não** limpar `.nav-btn` globalmente.
- Testes e ids: `__tests__` (ex.: `authRedirect`, `assetLayout`) e `tradebot/app.js` podem referenciar `nav-trade-bot`, `trade-bot-card-container`; grep antes de renomear.
- Remover ids `*-mobile` afeta `MutationObserver` do badge e `syncAlertBadge`.
- Esconder Portfolio: links antigos/favoritos e `state.portfolio` (sem consumidores, seguro).
- `goToLogin(state.currentPage)`/`authRedirect` armazenam o nome da página; se renomear "dashboard"→"mercado" apenas no rótulo, **manter o id interno** `dashboard`.
- Conflito de arquivos: o working tree já tem mudanças em `index.html`, `script.js`, `state.js`, `styles.css`, `chart.js` (grid de ativos – `assetLayout.js`); o trabalho do menu toca `index.html` e `script.js`: coordenar/commitar o grid antes ou fazer o menu em módulos novos (`navItems.js`, `accountMenu.js`) para reduzir conflito.
- Tema persistido: o CSS `light-theme` pode ter contrastes ruins (nunca foi muito usado); revisar telas principais antes de ativar `prefers-color-scheme`.
- Landing × dash: renomear "Dashboard"→"Mercado" deve ser alinhado com copy da landing (`/dashboard/` no CTA "abra o painel").

## 6. Decisões em aberto (para o dono)
1. "Carteira": remover de vez ou implementar (posições vindas do Trade Bot/exchange vinculada no futuro)? Recomendação: esconder agora; reaparecer junto da vinculação de exchange.
2. Fonte do papel premium/operador (claim Supabase vs. flag do backend).
3. Perfil de risco no header (recomendado) ou só em Configurações.
4. Tab bar inferior no mobile (fase 2) vs. drawer.
