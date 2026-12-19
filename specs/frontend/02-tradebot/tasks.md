# Tarefas — Spec 02 Trade Bot

Cada bloco é um PR. Antes da etapa 2, responder as questões abertas da spec.

## PR 1 — Lógica pura e testes
- [ ] Capturar fixture real de `GET /trade_bot/dashboard` (anonimizada) em `tradebot/__fixtures__/`
- [ ] `format.js`, `trades.js`, `kpis.js` extraídos de `tradeBotDashboard.js` com testes
- [ ] `store.js` e `poller.js` (visibilidade, sem sobreposição, backoff) com testes
- [ ] `access.js` (`canUseTradeBot`)

## PR 2 — Novo shell e primeira dobra
- [ ] `tradebot.css` com tokens; novo HTML de `#trade-bot-page`
- [ ] Barra de status (estado, modo, hora, dado antigo) e comandos
- [ ] Faixa de 4 KPIs
- [ ] Tabela de posições com painel de detalhe
- [ ] Últimos ciclos e gráfico de equity
- [ ] Estados: carregando, vazio, erro, antigo, 401
- [ ] Confirmação acessível de "Fechar tudo" e "Fechar posição"; registro em Logs

## PR 3 — Abas secundárias
- [ ] Histórico (filtros, CSV), Desempenho (KPIs avançados, heatmap), Mercado, Logs
- [ ] Modal de configuração do bot migrado
- [ ] Fundir/remover abas conforme resposta da questão 1

## PR 4 — Mobile, acessibilidade e limpeza
- [ ] Layout ≤ 860 px, alvos 44 px
- [ ] `aria-live`, foco preso, Esc, rótulos
- [ ] Remover `tradebot-hmi.css`, `tradeBotDashboard.js` antigo e IDs legados
- [ ] Checklist de paridade completo (abaixo)

## Checklist de paridade (função antiga → destino)
- [ ] `renderOpenPositionsRich`, `renderOpenDetailPanel`, `renderPositionSparkline` → `views/positions.js`, `views/positionDetail.js`
- [ ] `renderRecentTrades`, `tradeCycleHtml` → `views/recent.js`
- [ ] `getSortedFilteredHistory`, `renderHistoryTable`, `initHistoryFilters`, `downloadCSV` → `views/history.js`
- [ ] `renderAdvancedKpis`, `renderHeatmap`, `renderDrawdownChart`, `renderTradeBotChartsEnhanced` → `views/performance.js`, `views/equity.js`
- [ ] `renderMarketOverview` → `views/market.js`
- [ ] `renderTimelineEvents`, `pushCommandBanner` → `views/logs.js`, `ui/banner.js`
- [ ] `initMasterToggle`, `initConfirmModal`, `openTbConfirm` → `commands.js`, `ui/confirm.js`
- [ ] `initBotConfigModal`, `createCryptoLimitRow` → `views/config.js`
- [ ] `applyModeBadge`, `fmtMarketMode`, `setBotStatus`, `updateUptime` → `views/statusBar.js`
- [ ] `renderTradeBotCard` (card da home) → mantido, restilizado
