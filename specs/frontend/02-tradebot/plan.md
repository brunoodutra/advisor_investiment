# Plano técnico — Spec 02 Trade Bot

## Estratégia
Reescrever por camadas mantendo a API do backend. Entregar em etapas que deixam a tela sempre funcional: (1) extrair e testar a lógica pura, (2) novo shell e primeira dobra, (3) migrar painéis secundários, (4) remover o legado.

## Estrutura de módulos (`frontend/dashboard/tradebot/`)
| Arquivo | Conteúdo |
|---|---|
| `store.js` | estado da tela (dados, seleção, aba, filtros), `subscribe`, derivados (dado antigo, modo) |
| `poller.js` | polling com `visibilitychange`, sem sobreposição, backoff em erro |
| `format.js` | moeda, %, duração, sinal de P&L, rótulos (puro, testado) |
| `trades.js` | `extractClosedTrades`, ciclo COMPRA→VENDA, `repairExitPrice`, filtros/ordenação (puro, testado) |
| `kpis.js` | KPIs principais e avançados a partir de trades e resumo (puro, testado) |
| `views/statusBar.js`, `views/kpiStrip.js`, `views/positions.js`, `views/recent.js`, `views/equity.js` | render da primeira dobra, atualizando células |
| `views/history.js`, `views/performance.js`, `views/market.js`, `views/logs.js` | abas secundárias |
| `views/positionDetail.js` | painel lateral com gráfico (entrada/stop/alvo) |
| `commands.js` | toggle, fechar tudo, fechar posição, salvar config; confirmação e registro em Logs |
| `ui/confirm.js`, `ui/banner.js`, `ui/dialog.js` | confirmação acessível (foco preso, Esc), faixas de erro e diálogo base |
| `access.js` | `canUseTradeBot()` único ponto para o premium |

`tradeBotDashboard.js` vira um arquivo fino que monta tudo e mantém `showTradeBotPage`/`renderTradeBotCard` (usados por `script.js`) até a remoção.

## HTML e CSS
- Novo `#trade-bot-page` mais curto, com landmarks (`header`, `main`, `section` com `aria-label`) e IDs novos e estáveis (`data-tb="..."`), sem depender dos IDs antigos.
- `tradebot.css` novo com tokens; `tradebot-hmi.css` fica até a etapa 4 e então é removido. Componentes CSS reutilizáveis (`.tb-table`, `.tb-kpi`, `.tb-badge`, `.tb-banner`) para servir depois às outras telas (F3).
- Gráficos: manter Chart.js e lightweight-charts já usados; trocar só cores/tema pelos tokens.

## Decisões técnicas
- **Atualização por células:** as views recebem o estado e atualizam texto/atributos de nós existentes; listas usam chave por id de posição.
- **Dado antigo:** `lastOkAt` no store; faixa aparece quando `now - lastOkAt > 2 × intervalo`.
- **Comandos idempotentes na UI:** botão em `aria-busy` até a resposta; erro 401 mapeado para mensagem de token.
- **Modo REAL/PAPER:** vem do bloco `environment` da API; nunca inferido no cliente. Desconhecido mostra "Modo —".
- **Paridade:** `tasks.md` lista cada função do arquivo antigo com seu destino; nenhuma é apagada sem equivalente.

## Testes
- Vitest unitário: `format`, `trades`, `kpis` com fixtures reais anonimizadas do `/trade_bot/dashboard`.
- Vitest + jsdom: estados (carregando, vazio, erro, antigo, 401), confirmação de "Fechar tudo" (cancelar não chama API; confirmar chama uma vez), pausa do polling com aba oculta.
- Verificação visual manual em 1280×720 e 390 px (sem navegador de testes disponível no ambiente de desenvolvimento do assistente).

## Riscos
- Regressão por perder um dado raro do painel antigo → checklist de paridade e comparação lado a lado com dados reais antes de remover o legado.
- Sem dados reais de bot ligado durante o desenvolvimento → fixtures e modo PAPER; validar com o operador antes do merge.
- Gating verdadeiro fica na F7; até lá o servidor continua aberto para leitura.
