# Frontend — Mapa de frentes e plano (SDD)

Status: rascunho para validação · Data: 2026-12-11

## 1. Diagnóstico (estado atual)

| Área | Arquivos | Situação |
|---|---|---|
| Landing | `frontend/index.html` (2255 linhas, CSS+JS inline) | Estilo aprovado. Manter visual; só extrair CSS/JS para arquivos e padronizar tokens. |
| Auth | `dashboard/auth.js`, bloco `#auth-page` em `dashboard/index.html` | Só email/senha. Erros vêm crus do Supabase (inglês), sem mapeamento. Login é uma "page" dentro da SPA, não rota própria. Painel de config do Supabase (URL + anon key) exposto ao usuário. `location.reload()` ao salvar config. Sem Google/OAuth, sem magic link, sem estado de loading/ desabilitar botão, sem verificação de email tratada. |
| Dashboard SPA | `dashboard/index.html` (1244 l.), `ui.js` (1233), `script.js`, `navigation.js` | "Páginas" via `showPage()` com `display` toggling; sem router/URL por view. Tailwind 2.2 via CDN + `styles.css` (2347 l.) misturados; 74 `style=""` inline; ~70 `innerHTML`. |
| Trade Bot | `dashboard/tradeBotDashboard.js` (1828 l.), `tradebot-hmi.css` (1206 l.), `index.html` linhas ~470–1030 | Tela mais densa e feia segundo o dono. DESIGN.md já define "Operator Desk", mas a execução está inchada (fascia, KPI, blotter, 5 abas "Mais"). Ids de JS acoplados ao HTML. |
| Design system | `DESIGN.md`, `PRODUCT.md`, `.impeccable/` | Só cobre o Trade Bot. Landing usa Archivo + IBM Plex Mono; dashboard usa Sora + Plex Mono + Tailwind gray-*. Duas linguagens visuais. |
| Infra de front | Nginx/Vercel, cache-bust manual `?v=...` em cada import | Sem build, sem lint, sem testes; versões `?v=` espalhadas e inconsistentes entre módulos (risco de módulo duplicado). CDNs sem pin/SRI. |
| Código | `chart.js`, `marketExit.js`, `chat.js`, `alerts.js` | Arquivos grandes; estado global em `state.js`; muita manipulação de DOM por id. |
| Docs obsoletos | `frontend/docs/*`, `dashboard/docs/*` | Caminhos antigos (`b:/projects/...`), BUGS_REPORT/IMPROVEMENTS possivelmente defasados. |

## 2. Frentes de atuação

### F0 — Fundação (pré-requisito de tudo)
- Tokens de design únicos (cores, tipografia, espaçamento, raios, sombras) em `frontend/shared/tokens.css`, consumidos por landing, auth e dashboard. Estender `DESIGN.md` para o produto inteiro (hoje é só Trade Bot).
- Direção visual para nicho fintech/cripto/IA: base escura sóbria, acento único (ex.: ciano/verde-água para IA, verde/vermelho reservados para P&L), números tabulares em mono, densidade controlada, "AI" sinalizada por componente próprio (selo de confiança, fonte dos dados, horizonte).
- Decisão de tooling: manter estático (sem framework) **ou** adotar Vite + módulos. Recomendação: Vite (vanilla ES modules) — elimina `?v=` manual, permite importar Supabase/Chart por npm, mantém Docker/Nginx servindo `dist/`.
- Remover Tailwind 2 CDN gradualmente (substituir por CSS com tokens), tirar `style=""` inline.

### F1 — Auth (primeira spec; ver §4)
Login/cadastro profissional, OAuth Google, erros claros sem recarregar a página, rota própria.

### F2 — Tela do Trade Bot (redesenho)
- Reduzir a 1 viewport útil: status/modo (PAPER/REAL) → posições abertas → últimos ciclos → equity. Todo o resto atrás de abas.
- Quebrar `tradeBotDashboard.js` em módulos (api, store, render de painéis, modais de confirmação).
- Tratar estados: carregando, offline, sem posições, erro de API, token ausente.
- Reaproveitar regras já escritas no DESIGN.md (cores só para P&L/status, confirmação in-skin).
- Decisão pendente do PRODUCT.md: esconder o Trade Bot de usuários não-operadores (gating por role/flag).

### F3 — Shell do dashboard e navegação
- Router por hash/pathname (`#/mercado`, `#/ativo/BTC`, `#/bot`, `#/alertas`, `#/config`) para links compartilháveis e botão voltar.
- Nav responsiva consistente, estados vazios/erro/skeleton padronizados, sistema de toasts único.
- Componentes base: Button, Input, Card, Badge, Modal, Tabs, Table, Stat.

### F4 — Telas de mercado / ativo / IA
- Cards de ativo, página de ativo (gráfico + recomendação CNN + target/stop), verdict "book".
- Chat de IA (`chat.js`, 791 l.): layout dock/painel, mensagens com ferramentas usadas visíveis, streaming, erros.
- Market Exit e indicadores: apresentação mais clara, menos texto.

### F5 — Qualidade e robustez
- Camada de API única com timeout, retry, cache e erro tipado (hoje `fetchData` + chamadas espalhadas).
- Escapar HTML nos ~70 `innerHTML` (ou helper de template).
- A11y: foco, contraste, labels, `aria-live` em erros.
- Lint (ESLint + Prettier), testes unitários de utils/api, smoke e2e (Playwright) para login e Trade Bot.
- Limpar docs obsoletos e `index_2.html` / `supabase.local.js` do repo.

### F7 — Plano premium e vínculo com exchange
Ver §7.

### F6 — Landing (baixa prioridade)
Só extrair CSS/JS inline, adotar tokens, atualizar CTAs para a nova rota de auth, página de planos quando houver decisão de preço.

## 3. Ordem sugerida

1. **F0** tokens + decisão de tooling (curta, destrava o resto)
2. **F1** Auth (spec 01) — dor imediata, escopo fechado
3. **F2** Trade Bot — maior ganho visual, depende de tokens/componentes
4. **F3** shell/router + componentes
5. **F4** mercado/ativo/chat
6. **F5** contínuo, em paralelo a partir de F1
7. **F6** por último

Cada frente = uma spec em `specs/frontend/NN-nome/` com `spec.md` (requisitos + critérios de aceite), `plan.md` (design técnico) e `tasks.md`.

## 4. Spec 01 — Auth (esboço para refinar)

**Problemas relatados:** erros de login e necessidade de F5 para "melhorar".

**Causas prováveis no código atual (a confirmar na spec):**
- `onAuthStateChange` só navega se `state.auth.redirectTo` ou `currentPage === 'auth'`; após falha/sucesso parcial a UI (botões login/logout, rótulo) depende de `setAuthControls`, e `auth.js` mostra mensagens crus do Supabase sem limpar estado entre tentativas.
- Chave/URL do Supabase vindas de `localStorage` + painel de config: configuração inválida cai em estado preso até recarregar (`window.location.reload()`).
- Import dinâmico do SDK via CDN; falha de rede deixa `supabase = null` silenciosamente.

**Escopo funcional:**
- Email+senha, **Google OAuth** (`signInWithOAuth`), recuperação e redefinição de senha, reenvio de confirmação, (opcional) magic link.
- Mensagens de erro traduzidas e acionáveis (credenciais inválidas, email não confirmado, rate limit, rede).
- Estados de UI: loading no botão, campos desabilitados durante envio, validação inline, mostrar/ocultar senha, sem reload.
- Sessão: redirecionar para o destino original após login; logout limpa estado; sessão expirada tratada.
- Remover painel de config do Supabase da UI de produção (config via env/build).
- Layout profissional: split com painel de marca/valor (sinais CNN, sentimento) + formulário; termos/privacidade; i18n pt-BR.

**Pré-requisitos externos:** habilitar provider Google no Supabase, criar OAuth Client no Google Cloud, configurar redirect URLs (local, 8080, produção).

**Critérios de aceite (exemplos):**
- Credencial errada → mensagem pt-BR em < 1 s, formulário continua utilizável sem recarregar.
- Login bem-sucedido atualiza nav e vai ao destino sem reload.
- Google: ida e volta restaura a sessão e a rota de origem.

## 5. Decisões tomadas (2026-12-12)

1. **Tooling:** Vite (vanilla ES modules).
2. **Rota de auth:** página própria `/login?next=...` (recomendação aceita pendente de confirmação).
3. **Trade Bot:** só para contas premium; vincular Binance (ou outra exchange) por usuário. Conta do dono = premium. Ver F7.
4. **Visual:** landing como referência de marca, paleta atual do dashboard como sugestão, validado por revisão de UX (§6).
5. **Provedores de login:** e-mail/senha + Google. Sem GitHub/Apple por ora.
6. **Fonte:** Archivo (variável, usando o eixo de largura nos títulos) + IBM Plex Mono tabular nos números. Sora sai.

## 6. Direção visual unificada (revisão de UX)

Veredito: faz sentido. A landing é a mais distintiva (latão + mono + tom grave); o dashboard contribui com neutros e semânticas.

Inconsistências hoje: 3 famílias de verde/vermelho/amarelo; acento latão (landing) vs azul (dashboard) vs nenhum (bot); 3 fontes (Archivo, Sora, system); raios 0 vs 8–12px; tela de login com cara de template Tailwind.

| Token | Valor | Nota |
|---|---|---|
| bg / surface / surface-2 | #0d1117 / #161b22 / #1c2128 | landing também migra para #0d1117 |
| border / border-strong | #30363d / #6e7681 | borda de input precisa de ≥3:1 (WCAG 1.4.11) |
| text / text-muted | #f0f3f6 / #8b949e | AA em todas as superfícies |
| accent | latão da landing, #d7ae58 (convertido de oklch(77% .115 84)) | só CTA, foco e marca; texto escuro sobre ele |
| profit / loss / warn | #3fb950 / #f85149 / #d29922 | warn/PAPER sempre com ícone ou texto (próximo ao latão) |
| Fonte | Archivo (UI e títulos) + IBM Plex Mono tabular | decidido; Sora removida |
| Raio | 0 em tabelas/KPIs, 4px controles, 8px modal | |
| Escala / grade | 11·12·14·16·20·24px / 4px | |

Pendente: revalidar contrastes após fixar o hex do latão; `danger-solid` e `success-solid` com texto branco ficam no limite (usar #b62324 e #2ea043 com texto escuro).

**Login:** CTA latão, inputs em surface-2 com border-strong, labels ligados, `aria-live` nos erros, mostrar/ocultar senha, `autocomplete` correto (`new-password` no cadastro), sinais de confiança reais (conexão criptografada, termos, aviso educacional), sem selos falsos, campos 16px e alvos 44px no mobile.

**Trade Bot:** hierarquia status/modo → P&L aberto e do dia → blotter; linhas 32–36px, números à direita em mono tabular; P&L com sinal e seta (não só cor); estados de carregando, vazio, erro, dado antigo e desconectado.

## 7. F7 — Plano premium e vínculo com exchange (nova frente, spec própria)

- **Plano no servidor:** campo de plano/role no Supabase; a API valida em cada comando do bot. Esconder na UI é só cosmético.
- **Token do `.env`** (`TRADE_BOT_API_TOKEN`) é segredo de servidor, nunca vai ao frontend. A conta do dono é premium por role no banco.
- **Chaves Binance por usuário:** guardadas criptografadas no backend, só permissão de trade (sem saque), nunca no navegador; isolamento por usuário e um bot por conta. Começar com paper por usuário antes de dinheiro real.
- Billing/planos: indefinido no PRODUCT.md; a spec define só o flag de plano até haver decisão.

## 8. Pendências abertas

1. Revalidar contraste de texto sobre `#d7ae58` (on-accent `#0d1117`).
