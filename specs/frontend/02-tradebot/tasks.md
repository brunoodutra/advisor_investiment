# Tarefas — Spec 02 Trade Bot

Cada bloco é um PR. Antes da etapa 2, responder as questões abertas da spec.

## PR 1 — Lógica pura e testes
- [x] Fixture **fictícia** gerada em `tradebot/__fixtures__/` (o repositório é público: dado real não é versionado)
- [x] `format.js`, `trades.js`, `kpis.js` extraídos de `tradeBotDashboard.js` com testes
- [x] `store.js` e `poller.js` (visibilidade, sem sobreposição, backoff) com testes
- [x] `access.js` (`canUseTradeBot`)

## PR 2 — Novo shell e primeira dobra
- [x] `tradebot.css` com tokens; novo HTML de `#trade-bot-page`
- [x] Barra de status (estado, modo, hora, dado antigo) e comandos
- [x] Faixa de 4 KPIs
- [x] Tabela de posições com painel de detalhe
- [x] Últimos ciclos e gráfico de equity
- [x] Estados: carregando, vazio, erro, antigo, 401
- [x] Confirmação acessível de "Fechar tudo" e "Fechar posição"; registro em Logs

## PR 3 — Abas secundárias
- [x] Histórico (filtros, CSV), Desempenho (KPIs avançados, heatmap), Mercado, Logs
- [x] Modal de configuração do bot migrado
- [x] Fundir/remover abas conforme resposta da questão 1

## PR 4 — Mobile, acessibilidade e limpeza
- [x] Layout ≤ 860 px, alvos 44 px
- [x] `aria-live`, foco preso, Esc, rótulos
- [x] Remover `tradebot-hmi.css`, `tradeBotDashboard.js` antigo e IDs legados
- [x] Checklist de paridade completo (abaixo)

## Checklist de paridade (função antiga → destino)
- [x] `renderOpenPositionsRich`, `renderOpenDetailPanel`, `renderPositionSparkline` → `views/positions.js`, `views/positionDetail.js`
- [x] `renderRecentTrades`, `tradeCycleHtml` → `views/recent.js`
- [x] `getSortedFilteredHistory`, `renderHistoryTable`, `initHistoryFilters`, `downloadCSV` → `views/history.js`
- [x] `renderAdvancedKpis`, `renderHeatmap`, `renderDrawdownChart`, `renderTradeBotChartsEnhanced` → `views/performance.js`, `views/equity.js`
- [x] `renderMarketOverview` → `views/market.js`
- [x] `renderTimelineEvents`, `pushCommandBanner` → `views/logs.js`, `ui/banner.js`
- [x] `initMasterToggle`, `initConfirmModal`, `openTbConfirm` → `commands.js`, `ui/confirm.js`
- [x] `initBotConfigModal`, `createCryptoLimitRow` → `views/config.js`
- [x] `applyModeBadge`, `fmtMarketMode`, `setBotStatus`, `updateUptime` → `views/statusBar.js`
- [x] `renderTradeBotCard` (card da home) → mantido, restilizado

Nota: a estrutura final de módulos é `format/model/charts/views/app/api/index/access` (mais enxuta que a do plano).

## Pendente
- [ ] Teste do operador com a API e o bot reais (modo PAPER)
- [ ] Leitor de tela
