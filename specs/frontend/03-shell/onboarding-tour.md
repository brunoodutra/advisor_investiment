# Tour de primeiro acesso ao dashboard

Status: **implementado** em `frontend/dashboard/tour/` (steps, engine, view, storage, index, tour.css, testes em `__tests__/`). Escopo: `frontend/dashboard/`.
Os textos e a numeração abaixo (seção 3) refletem a implementação; o resto é o plano original (decisões que mudaram estão marcadas).

## 1. Decisão: implementação própria x biblioteca

Recomendação: **implementação própria leve, em ES modules, sem dependência** (~250–350 linhas de JS + ~80 de CSS).

| Critério | driver.js / Shepherd / Intro.js | Própria |
|---|---|---|
| Tamanho | driver.js é o menor (da ordem de 5–6 kB gz); Shepherd traz floating-ui (maior); Intro.js é médio. Versões e tamanhos exatos **precisam ser conferidos** (não verificado, sem rede). | Só o que usamos |
| CSP | Todas injetam `style` inline/estilos dinâmicos. Hoje o nginx não restringe `script-src`, mas a meta é endurecê-lo (ver `security-headers.conf`). `style-src` sem `unsafe-inline` quebraria as libs. | Posicionamento via CSS custom properties no elemento (`el.style.setProperty`, permitido por CSP) ou classes; sem `innerHTML`, sem script inline |
| Segurança | Várias libs aceitam HTML nos textos (`innerHTML`). Conflita com a regra "sem innerHTML". | Só `textContent`/`createElement` |
| Acessibilidade | Varia; foco preso, restauração de foco e `aria-live` costumam ser parciais. Auditar cada lib custa tanto quanto escrever. | Controle total: `role="dialog"`, `aria-labelledby/-describedby`, foco preso e restaurado, Esc, setas, Tab |
| i18n pt-BR | Rótulos configuráveis, mas ainda texto em inglês em alguns casos (aria). | Textos nossos |
| jsdom | Libs dependem de `getBoundingClientRect`/layout, difícil de testar. | Engine pura (estado) separada da camada DOM; DOM testável com mocks de rect |
| Mobile | Popover pode estourar a viewport; o drawer de navegação (`#mobile-nav-drawer`) exige lógica própria de abrir/fechar. | Em telas estreitas, o card vira bottom sheet fixo; sem seta |

Fallback: se o tempo apertar, driver.js é a escolha de menor risco (menor, sem dependências, MIT), com os textos sempre passados como texto puro e `popoverClass` próprio. Reavaliar versão/licença antes de instalar.

## 2. Quando dispara

- **Primeiro acesso:** ao terminar o boot do dashboard (após `auth.js` resolver a sessão e a primeira renderização dos cards), se `tour_state` não indica conclusão da versão atual. Atraso curto (~600 ms) e só se `document.visibilityState === 'visible'` e nenhum modal aberto (`#settings-modal`, `#ai-chat-modal`, login).
- **Logado:** preferência em Supabase (tabela `user_preferences`, seção 5), leitura junto ao carregamento do perfil. localStorage é cache/fallback se a rede falhar ou a tabela não existir; em conflito, vale o valor mais recente (`updated_at`).
- **Visitante/demo:** só localStorage, chave `cdp.tour.v1` com `{ version, status, completedAt }`. Ao logar, se o servidor não tem registro mas o local tem `completed|skipped`, migra o local para o servidor (evita repetir o tour).
- **Reabrir:** item "Ver o tour de novo" no menu da conta (desktop) e na folha "Mais" (celular); dispara `window.dispatchEvent(new CustomEvent('cdp:tour-restart'))`. Reabrir ignora o estado salvo e não o altera, até concluir ou pular de novo.
- **Pular:** botão "Pular tour" em todos os passos, Esc e fechar (X) contam como `skipped`. Não reaparece automaticamente.
- **Concluir:** último passo "Concluir" grava `completed`.
- **Versionamento:** `TOUR_VERSION` (inteiro) no código. Reaparece automaticamente só se `stored.version < TOUR_VERSION` **e** o novo conjunto tem passos marcados `since: N` > versão salva; nesse caso mostra apenas os passos novos ("Novidades"). Mudança de texto não incrementa a versão.
- **Não disparar:** em viewport < 320 px, durante erro de boot, ou com `?notour=1` (útil em e2e).

## 3. Passos (no máximo 8 por usuário; textos em pt-BR)

Alvos por `data-tour` (o 1º elemento **visível** vence: o menu existe duplicado, desktop e barra inferior do celular). Passo com alvo ausente/oculto ou navegação que falha é **pulado** sem erro e o total ("Passo X de Y") encolhe. Portfólio está oculto (`FEATURES.portfolio=false`): sem passo.

| # | id | `data-tour` | Página | Título | Observação |
|---|---|---|---|---|---|
| 1 | `welcome` | `crypto-cards` | Mercado | Bem-vindo ao CryptoDash Pro | Une boas-vindas e "seus ativos". Traz o aviso "Informativo — você decide. Não é recomendação de investimento." em destaque; os demais passos o levam no rodapé do cartão. |
| 2 | `chart` | `asset-chart` | Ativo (BTC) | Gráfico e indicadores | `prepare` abre o BTC; se falhar, pula. |
| 3 | `recommendation` | `asset-recommendation` | Ativo (BTC) | Recomendação da IA | Sem garantia de resultado. |
| 4 | `chat` | `chat-ia` | qualquer | Chat com a IA | |
| 5 | `alerts` | `nav-alertas` | qualquer | Alertas | Honesto: alertas são cadastrados e listados; a checagem de preço com aviso **ainda não existe** (ver `audit-landing-vs-dashboard.md`). Atualizar o texto quando existir. |
| 6 | `market-exit` | `nav-market-exit` | qualquer | Market Exit | `optional`: cai primeiro quando passa de 8 (premium). |
| 7 | `risk-profile` | `risk-profile` | qualquer | Perfil de risco | No celular o seletor está na folha "Mais" (aberta/fechada pelo tour). |
| 8 | `trade-bot` | `nav-trade-bot` | qualquer | Trade Bot | **Condicional:** só premium/owner (`canUseTradeBot`). No celular está na folha "Mais". |
| 9 | `tour-again` | `account-menu` | qualquer | Ver o tour de novo | Último passo: indica onde reabrir (menu da conta; "Mais" no celular). |

Contagem: free = 1,2,3,4,5,6,7,9 (8 passos). Premium/owner = 1,2,3,4,5,7,8,9 (8 passos; o `market-exit` opcional é cortado). Mudanças em relação ao plano inicial: "Seus ativos" foi fundido às boas-vindas; "Leitura do mercado" (`#book-verdict`) e "Portfólio simulado" saíram; "Configurações" virou "Perfil de risco" + "Ver o tour de novo".

Navegação entre páginas: o passo declara `page: 'crypto'|'dashboard'|null` e `prepare()` opcional. Para o passo 4, `prepare` chama a função pública de navegação existente (`changeCrypto`/abrir ativo em `navigation.js`) com `bitcoin`; ao fim/pulo o tour volta para o dashboard (`home_dashboard()`). Nunca alterar estado do usuário (ativo selecionado persistido, perfil) sem restaurar.
Mobile: passos 6–10 que apontam para itens de nav abrem o drawer (`#mobile-nav-drawer`) em `prepare()` e o fecham em `cleanup()`; alvo vira o equivalente `-mobile`.
Aviso legal: "Informativo — você decide. Não é recomendação de investimento." aparece no passo 1 e no rodapé do card de todos os passos (texto pequeno). Sem promessas de ganho, sem linguagem de urgência.

## 4. Arquitetura

```
frontend/dashboard/tour/
  steps.js     // definição declarativa dos passos (dados + funções puras)
  engine.js    // máquina de estados, sem DOM: lista efetiva, next/prev/skip/finish
  view.js      // camada DOM: overlay, spotlight, card, foco, teclado, resize
  storage.js   // leitura/gravação (local + Supabase), merge, versão
  index.js     // startTour({reason}), maybeStartTour(ctx), wiring com auth/navigation
  tour.css     // estilos (usar tokens de shared/tokens.css)
  __tests__/
```

Contrato do passo (`steps.js`):
```js
{
  id: 'chat',                       // estável, usado em telemetria/testes
  since: 1,                         // TOUR_VERSION em que surgiu
  title: 'Chat com a IA',           // texto puro
  body: '...',                      // texto puro (textContent)
  target: ['#open-ai-chat-btn', '#open-ai-chat-btn-mobile'], // 1º visível vence; null = card central
  placement: 'bottom',              // preferência; view faz flip/clamp
  page: null | 'dashboard' | 'crypto',
  when: (ctx) => true,              // ctx: {isPremium, isMobile, isLoggedIn}
  prepare: async (ctx) => {},       // abrir página/drawer; deve ser idempotente
  cleanup: (ctx) => {},
}
```

Engine: `buildQueue(steps, ctx, resolveTarget)` filtra por `when` e alvo existente; `createTour(queue)` expõe `{current, index, total, next, prev, skip, finish, subscribe}`. Se `prepare` ou resolução falhar, o passo é descartado e o tour segue (try/catch + log discreto).

View / acessibilidade:
- Card `role="dialog" aria-modal="true" aria-labelledby aria-describedby`; título em `h2`; contador "Passo 2 de 8" com `aria-live="polite"` somente ao trocar de passo.
- Foco: ao abrir, vai para o card (botão primário); Tab/Shift+Tab ficam presos no card; ao fechar, restaura o elemento que tinha foco antes. Fundo recebe `inert` (fallback `aria-hidden` nos irmãos) para leitor de tela.
- Teclado: Esc = pular; ← / → = anterior/próximo; Enter ativa botão focado.
- Spotlight: 4 painéis ou `box-shadow` grande no elemento-halo; sem bloquear leitura. Alvo rola para a vista (`scrollIntoView({block:'center'})`, `behavior: 'auto'` se `prefers-reduced-motion`).
- `prefers-reduced-motion: reduce`: sem transições/animações.
- Reposiciona em `resize`/`scroll` (rAF throttle) e via `ResizeObserver` do alvo. Contraste AA nos dois temas (usar tokens; `#theme-toggle-btn` alterna tema).
- Mobile (<640 px): card como bottom sheet fixo (largura total, `max-height: 45vh`, rolável), alvo destacado acima; áreas de toque ≥ 44 px.
- CSP/segurança: sem `innerHTML`, sem handlers inline, sem estilos `<style>` injetados (CSS em arquivo); posição do halo via `style.setProperty('--tour-x', ...)`. Se futuramente `style-src` proibir style inline, trocar por classes + `CSSStyleSheet` adotado, ou `setProperty` (verificar caso a caso).

Storage (`storage.js`): `getTourState()`, `saveTourState({status, version})`, `resetLocal()`. Remoto via cliente Supabase existente (`shared/auth/client.js`), upsert `onConflict: user_id`. Erros de rede nunca bloqueiam o tour; falha de gravação mantém local e tenta de novo na próxima sessão.

Integração: `maybeStartTour` chamado uma vez após o boot e após login bem-sucedido (idempotente, flag em memória); botão "Ver tour de novo" em `userSettings.js`/index (id `restart-tour-btn`, + versão mobile). Mudança mínima em `index.html` (um botão e `<link>` do CSS; o JS entra como módulo importado por `script.js`).

### Testes (Vitest + jsdom)
- engine: filtra por `when` (premium vs não), pula alvo ausente/oculto, recalcula total, next/prev nos limites, skip/finish chamam callbacks, `prepare` que lança é descartado.
- storage: sem registro → deve mostrar; `completed` na mesma versão → não; versão menor → só passos novos; fallback local quando remoto falha; migração local→servidor ao logar; chave por versão; JSON corrompido no localStorage tratado.
- view: foco vai ao card e é restaurado; Tab preso (primeiro/último); Esc pula; setas navegam; atributos ARIA; `inert` aplicado e removido; texto com `<script>`/HTML aparece como texto; reduced-motion (mock `matchMedia`) usa `behavior: 'auto'`; limpeza completa dos listeners e nós ao fechar (sem vazamento).
- integração: boot sem alvos (DOM mínimo) não lança; `?notour=1` não abre; botão "Ver tour de novo" abre mesmo com `completed`; não abre com modal aberto.
- Mock de `getBoundingClientRect`/`ResizeObserver`; posição exata fica para verificação manual/e2e (checklist: 360 px, 768 px, 1280 px, tema claro/escuro, leitor de tela NVDA/VoiceOver).

## 5. Migração SQL (não executada)

**Implementada** em `supabase/migrations/add_user_preferences.sql` (como aplicar: `plan-setup.md`, seção 5). Diferenças do rascunho abaixo: sem `pending` (a linha só existe depois de concluir/pular), sem `tour_updated_at`/`created_at` (usa `updated_at`), policies só para `authenticated`. O rascunho fica como referência.

Arquivo sugerido: `supabase/migrations/<timestamp>_user_preferences_tour.sql`

```sql
create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tour_status text not null default 'pending'
    check (tour_status in ('pending','completed','skipped')),
  tour_version integer not null default 0 check (tour_version >= 0),
  tour_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

drop policy if exists "user_preferences_select_own" on public.user_preferences;
create policy "user_preferences_select_own" on public.user_preferences
  for select using (auth.uid() = user_id);

drop policy if exists "user_preferences_insert_own" on public.user_preferences;
create policy "user_preferences_insert_own" on public.user_preferences
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_preferences_update_own" on public.user_preferences;
create policy "user_preferences_update_own" on public.user_preferences
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- sem policy de delete: a linha some via cascade ao excluir o usuário.
```
Alternativa: colunas em `public.profiles` (já tem RLS select/update próprios, mas **não** tem policy de insert; o trigger `handle_new_user` cria a linha). Preferimos tabela separada para não misturar dados de conta com preferências de UI e permitir crescer (layout do grid, ordem do menu, outras flags). Se o plano de grid editável salvar layout, reaproveitar esta tabela com coluna `jsonb` validada.

## 6. Riscos e mitigações

- **Alvo ausente/layout mudou** (grid editável, menu replanejado): seletores por `data-tour="..."` estáveis em vez de ids/classes; passos pulam sozinhos. Recomenda-se adicionar `data-tour` aos alvos na implementação e usar isso em `steps.js`.
- **Tour em cima de modal ou de tela de login:** checagem de pré-condições; não abre se houver `dialog`/modal visível.
- **Dependência das mudanças em curso** (grid editável de blocos do ativo, novo menu): alinhar ids antes de fixar `steps.js`; a spec do menu deve listar os alvos do tour.
- **Foco/leitor de tela** em páginas trocadas por `.page-view`: validar manualmente; `prepare` deve esperar a página estar visível (`requestAnimationFrame` + checagem).
- **Estado inconsistente** (local x servidor): regra "mais recente vence", sem bloquear UX.
- **Falha de RLS/migração não aplicada:** erro 404/42P01 do Supabase é tratado como "sem remoto" e cai para localStorage.
- **Privacidade:** não registrar texto digitado nem dados financeiros; telemetria opcional só com `step id` e ação (próxima/pular), sujeita à política de privacidade.
- **Conteúdo legal:** manter o aviso "informativo, não é recomendação" e revisar os textos do passo 9 (Trade Bot) com o responsável pela spec `02-tradebot`.
- **Versões de bibliotecas** (caso se opte por driver.js): conferir versão, licença e tamanho atuais antes de instalar; fixar versão e checar CSP.
- **Landing x dashboard:** o tour deve refletir apenas o que existe no `/dash`; revisar quando a landing divulgar novas funcionalidades, adicionando passo com `since` novo.

## 7. Ordem de implementação sugerida
1. `engine.js` + `steps.js` + testes. 2. `storage.js` (local) + testes. 3. `view.js` + `tour.css` + testes. 4. Integração e botão "Ver tour de novo". 5. Migração SQL e storage remoto. 6. Adicionar `data-tour` nos alvos. 7. Checklist manual (mobile, temas, leitor de tela).
