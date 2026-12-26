# Auditoria: promessas da landing x /dashboard

Fonte: `frontend/index.html` (landing) lida contra `frontend/dashboard/*.js`, `dashboard/index.html`, `dashboard/tradebot/` e `backend/API/API_setup.py`. Só leitura de código; nada foi executado.

Legenda: **OK** = existe e funciona · **PARCIAL** · **SÓ UI** = existe na tela sem função real · **NÃO EXISTE**.

| # | Promessa | Onde na landing | Situação | Evidência no código | Recomendação |
|---|---|---|---|---|---|
| 1 | Plano de compra/venda/manter do modelo CNN | hero: "Plano de compra, venda ou manter — com entrada, alvo e stop" | OK | `api.js:fetchRecommendation` → `/last_recommendation`; `ui.js` renderiza o card e a lista | Manter |
| 2 | **Entrada**, alvo e stop | hero, `<dt>Entrada</dt>`, "Como funciona: Montar o plano" | PARCIAL | Alvo e stop vêm de `fetchTargetStop` → `/last_target_stop` (`ui.js` ~493-542). Não achei campo "Entrada / preço do sinal" no card do dashboard | Entregar: mostrar o preço do sinal no card. Ou tirar "Entrada" da landing |
| 3 | Alvo/stop por perfil (conservador/moderado/agressivo) | "Alvo e stop por perfil" | OK | Seletor `#investmentProfile`; `profile` vai na query de `last_target_stop` e `specific_recommendation` | Manter |
| 4 | "Últimos planos do modelo" (histórico) | hero, tabela "Últimos planos · Bitcoin" | OK | `api.js:fetchRecommendationHistory` → `/recommendation_history`; `fetchSpecificRecommendation` | Manter |
| 5 | Sem cadastro só BTC; com conta, os demais ativos | "Sem cadastro, só Bitcoin"; "Mais ativos" | OK | `ui.js:isCryptoLocked` (só `bitcoin` sem login); `#demo-lock-banner`; `config.js` tem BTC, ETH, SOL, ADA, XRP | Manter. A landing não diz quantos ativos são: citar "5 ativos" |
| 6 | Sentimento das manchetes | `#sentiment-heading` | OK | `api.js:fetchSentimentAnalysis` → `/sentiment_analysis`; `#sentiment-card` | Manter |
| 7 | Fear & Greed | mostrador da seção "Prova" | OK | `config.js` `apis.fearGreed` (alternative.me); `#fear-greed-*` | Manter |
| 8 | Market Exit: 8 indicadores, score 0–100 | "Oito indicadores on-chain e de mercado somam um score de 0 a 100" | PARCIAL | `marketExit.js`: 8 indicadores com pesos. Há `fallback` com score 50 se falhar (`:189`). `estimatedHashRate` é "aproximação" (`:461`). Links de fontes apontam para lookintobitcoin/blockchaincenter | Rever o cálculo para não chamar de "on-chain" o que é estimado. Mostrar o estado "indisponível" no lugar do 50 neutro |
| 9 | Chat em português que cruza recomendação, sentimento, gráfico e níveis | seção Chat | OK | `chat.js` monta `context` (chart, reco, sentiment, news, market, targetStop); `/chat` e `/chat/stream` | Manter |
| 10 | Chat "com conta" | "usa o chat no contexto do gráfico" (seção Conta) | PARCIAL | `chat.js:openModal` não exige login | Decidir: exigir login (acompanha a landing) ou escrever "chat liberado a todos" |
| 11 | Market Exit no chat | nota: "Market Exit ainda não está disponível no chat" | Honesto | Contexto do chat não envia o Market Exit | Manter o aviso até entregar |
| 12 | **Alertas**: "avisos nos seus pares favoritos quando o preço ou a condição que você definiu dispara" | "Como funciona: Alertas"; "O que a conta libera" | **SÓ UI** | `alerts.js` cria, lista e exclui (Supabase ou localStorage). Não há avaliação de preço, disparo, notificação nem e-mail. `last_triggered_at` só aparece no `select`. O backend não tem nada de alerta | **Maior risco.** Entregar (checagem de preço no cliente + notificação, depois job no servidor) ou reescrever para "cadastre níveis; avisos em breve" e rotular a tela como "Em breve" |
| 13 | Alertas "com conta" | "Com conta, avise-se..." | PARCIAL | Sem login os alertas ficam no localStorage (`script.js:127-132`) | Alinhar o texto: o alerta local funciona sem conta |
| 14 | Configurações e perfil salvos na conta | "salva o perfil" | OK | `userSettings.js` (tabela `user_settings` no Supabase) + `localStorage` | Manter |
| 15 | Gráfico com recomendações, indicadores | "gráfico" (várias seções) | OK | `chart.js`, `indicators.js` (MA, Fibonacci, RSI, MACD), régua, timeframes 1h/4h/1d/1w | Manter. A landing quase não vende isso |
| 16 | Dados: Binance e CoinGecko | `.src` | OK | `config.js` `apis.binance` e `apis.coingecko` | Manter. Fear & Greed é alternative.me: citar |
| 17 | **"Nenhuma ordem sai daqui"; "não é bot de execução e não envia ordens"** | hero, Como funciona, rodapé | **CONTRADIZ O PRODUTO** | O dashboard tem a aba Trade Bot (`tradebot/`) e `API_setup.py` expõe `/trade_bot/toggle`, `/emergency_close` e `/positions/close`. `.env` está em modo REAL. `tradebot/access.js:canUseTradeBot = Boolean(user)` mostra a aba a qualquer logado. A proteção real é o token da API | **Risco alto de propaganda enganosa.** Duas saídas: (a) esconder o Trade Bot de quem não é operador (flag/role) e deixar a landing como está; (b) vender o Trade Bot com aviso de risco. Hoje os dois discursos coexistem |
| 18 | **Portfólio** | não aparece na landing | SÓ UI | `#portfolio-page` com saldo `$10,000.00` fixo e listas vazias; nenhum JS renderiza posições (`state.portfolio` não é usado) | Esconder o item de menu até existir. A landing não promete, mas o dashboard sugere um saldo fictício |
| 19 | Plano/preço: "Sem cobrança agora"; "A assinatura ainda não está à venda"; Institucional por e-mail | seção Conta | OK (honesto) | Nenhum fluxo de pagamento no código | Manter. Não criar tela de planos agora |
| 20 | Selos de confiança/segurança | rodapé: "não é exchange... conteúdo educacional" | OK | Avisos "Informativo — você decide" no card (`ui.js BOOK_NOTE`) e no `index.html` | Manter. Alinhar com o item 17 |
| 21 | CTAs: Criar conta, Entrar, Abrir painel | hero e nav | OK | `/login?mode=signup`, `/login`, `/dashboard/`; `authRedirect.js` | Manter |
| 22 | "Aconselha" em tempo real ("ao vivo") | hero `Ao vivo` | OK | Polling de preços a 30 s e sentimento a 5 min (`config.js updateIntervals`) | Manter |
| 23 | Tour/onboarding de primeiro acesso | não prometido | NÃO EXISTE | Nenhuma ocorrência de tour/onboarding no código | Entregar (pedido do usuário) |

## Resumo

1. A espinha dorsal (sinal CNN, alvo/stop por perfil, histórico, sentimento, Fear & Greed, chat, bloqueio de ativos sem login) existe e funciona.
2. O pior ponto é **Alertas**: a landing promete aviso quando a condição dispara e o código só cadastra e lista. Entregar a checagem ou reescrever o texto; até lá, marcar a tela como "em breve".
3. **Trade Bot** contradiz "nenhuma ordem sai daqui / não é bot de execução". Ele existe, executa ordens e está em modo REAL. Esconder de quem não é operador ou revisar a landing.
4. `canUseTradeBot` só checa se há usuário logado. A API protege com token, mas o menu aparece para qualquer conta nova.
5. **Portfólio** é só UI (saldo fixo de $10.000, sem lógica). Esconder o item do menu.
6. **Entrada** (preço do sinal) é prometida e não aparece no card do dashboard. Mostrar ou retirar do texto.
7. **Market Exit** funciona, mas cai em score 50 neutro quando falha e usa aproximações. Mostrar "indisponível" e rever a palavra "on-chain".
8. O chat é liberado sem login, enquanto a landing o lista entre os itens "com conta". Decidir qual lado muda.
9. Ordem sugerida: (a) texto/esconder Trade Bot e Portfólio (rápido, risco alto), (b) Alertas, (c) Entrada no card, (d) tour de primeiro acesso.
10. Planos e preços estão honestos ("sem cobrança agora"); não há nada a corrigir ali.
