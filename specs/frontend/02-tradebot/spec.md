# Spec 02 — Tela do Trade Bot (redesenho)

Status: implementada (aguardando teste do operador) · Depende de: [00-roadmap](../00-roadmap.md) §6 (tokens) e [01-auth](../01-auth/spec.md) (concluída)

## Contexto
A tela está em `frontend/dashboard/index.html` (`#trade-bot-page`, ~560 linhas de HTML), `tradeBotDashboard.js` (1.828 linhas) e `tradebot-hmi.css` (1.206 linhas). O `DESIGN.md` já descreve um "Operator Desk" (blotter plano, hairlines, cor só para P&L e status), mas a implementação acumulou peças: faixa de status com lâmpada e botão de emergência em estilo industrial, 7 "readouts", 8 "wells", 8 abas, 8 KPIs avançados, heatmap, timeline, 4 gráficos e 3 modais. Resultado relatado: tela "horrível" e pesada.

O Trade Bot é um painel privado do operador (PRODUCT.md): o desenho serve a quem monitora risco aberto e comanda o bot, não a investidores.

## Dados e comandos existentes (não mudam nesta spec)
- Leitura: `GET /trade_bot/dashboard`, `GET /trade_bot/config` (via `api.js`).
- Comandos: `POST /trade_bot/toggle`, `/emergency_close`, `/positions/close`, `/config`.
- Hoje os `POST` exigem `X-Trade-Bot-Token` **só se** `TRADE_BOT_API_TOKEN` estiver definido; os `GET` são sempre abertos.

## Objetivo
Uma tela única, legível em 5 segundos: **o que está aberto, quanto estou arriscando, o que fechou por último e se o bot está operando**, com comandos claros e seguros. Visual alinhado aos tokens unificados (latão, Archivo + Plex Mono), sem a estética industrial.

## Fora de escopo
- Lógica do bot, estratégia e backend.
- Gating de plano premium e vínculo de exchange por usuário (F7). Ver riscos.
- Novos indicadores ou gráficos. Só reorganizar e simplificar os existentes.

## Requisitos funcionais
- **RF1 Primeira dobra (sem rolar, 1280×720):** barra de status/comandos, 4 KPIs (P&L aberto, exposição/investido, realizado, hoje), lista de posições abertas e últimos ciclos fechados. Nada disso fica atrás de aba.
- **RF2 Barra de status:** nome, estado (Ligado / Pausado / Offline / Erro), **modo sempre visível** (PAPER em aviso, REAL em perigo, "Modo —" quando desconhecido), hora do último dado com marcação de dado antigo, e os comandos Ligar/Pausar, Fechar tudo, Configurar. Sem lâmpada, sem botão-cogumelo.
- **RF3 Posições abertas:** tabela compacta (ativo, lado, entrada, atual, P&L em valor e %, stop, alvo, tempo aberto), ordenável; clicar numa linha abre o detalhe (gráfico de preço com entrada/stop/alvo) em painel lateral, não em bloco extra no fluxo.
- **RF4 Ciclos fechados:** lista dos últimos N como ciclo (COMPRA→VENDA), motivo de saída, P&L com sinal e rótulo textual (LUCRO/PREJUÍZO), duração.
- **RF5 Equity:** gráfico com alternância Equity / Drawdown / P&L diário.
- **RF6 Abas secundárias** (só o que não cabe na primeira dobra): Histórico (tabela filtrável + CSV), Desempenho (KPIs avançados + heatmap), Mercado, Logs. As abas "Roster" e redundantes são fundidas ou removidas após revisão (ver Questões).
- **RF7 Comandos destrutivos:** Fechar tudo e fechar por ativo abrem confirmação dentro do site (nunca `confirm()` nativo) mostrando nº de posições, exposição, P&L aberto e o estado resultante. O resultado do comando fica registrado em Logs; toast é só efêmero.
- **RF8 Estados:** carregando (skeleton), vazio ("Nenhuma posição aberta", distinguindo bot pausado de bot sem sinais), erro de API (faixa com "Tentar de novo" e hora do último dado válido), dado antigo (> 2× intervalo de atualização), sem token / 401 (mensagem clara para configurar o token do operador), offline.
- **RF9 Atualização:** polling com pausa quando a aba do navegador está oculta e retomada ao voltar; sem sobreposição de requisições.
- **RF10 Acesso:** a tela e o item de menu só aparecem para usuário logado (já feito). A preparação para o premium (F7) deve ser um único ponto de verificação (`canUseTradeBot()`), hoje retornando `true` para logado.

## Requisitos de UX/UI
- **UX1** Tokens de `shared/tokens.css`; fonte Archivo na UI e Plex Mono tabular em todos os números alinhados à direita.
- **UX2** Cor só para P&L (sinal), compra/venda, status e modo. Toda cor de P&L vem com sinal (+/−) e seta ou rótulo.
- **UX3** Painéis planos com separadores finos; raio 0 em tabelas e KPIs, 4px em controles.
- **UX4** Linhas de 32–36 px; números à direita; cabeçalho fixo na tabela de posições.
- **UX5** Mobile (≤ 860 px): barra de status compacta, KPIs 2×2, posições como cartões empilhados, comandos acessíveis com alvo ≥ 44 px.
- **UX6** Acessibilidade: foco visível, rótulos nos botões de ícone, `aria-live` para mudanças de estado do bot e resultados de comando, confirmação com foco preso e Esc para fechar.
- **UX7** Copy em pt-BR com o mesmo nome para a mesma ação ("Fechar tudo" no botão, na confirmação e no registro).

## Requisitos não funcionais
- **RNF1** Sem regressão funcional: todo comando e métrica atual continua disponível (a revisão de abas pode fundir, não perder dados).
- **RNF2** `tradeBotDashboard.js` dividido em módulos (api/estado, KPIs, posições, histórico, gráficos, modais) sem arquivo acima de ~400 linhas.
- **RNF3** `tradebot-hmi.css` substituído por CSS com tokens, sem `style=""` inline nem classes industriais (lamp, estop, key).
- **RNF4** Atualização de dados sem recriar o DOM inteiro (atualiza células) para não perder foco e seleção.
- **RNF5** Testes unitários das funções puras (formatação, P&L, ciclos, filtros) e de integração (jsdom) dos estados e da confirmação.

## Critérios de aceite
1. Em 1280×720, sem rolar, aparecem: modo + estado, 4 KPIs, posições abertas e últimos ciclos.
2. Com API fora do ar, a tela mostra a faixa de erro com "Tentar de novo" e mantém o último dado válido com a hora; ao voltar, atualiza sozinha.
3. Fechar tudo mostra posições, exposição e P&L antes de executar; Cancelar não chama a API; confirmar chama uma vez (sem duplo clique) e registra o resultado em Logs.
4. Em modo REAL o selo é visível em qualquer aba e em qualquer largura.
5. P&L negativo aparece com "−", seta e rótulo, e é legível sem distinguir cores.
6. Aba do navegador oculta: nenhuma requisição de polling; ao voltar, atualiza em até 1 ciclo.
7. Sem token do operador, os comandos exibem "Token do operador ausente ou inválido" em vez de falhar em silêncio.
8. Nenhuma função de `tradeBotDashboard.js` antigo ficou sem equivalente (checklist de paridade em `tasks.md`).

## Riscos e decisões de segurança (importante)
- **Ocultar a tela não protege os dados.** `GET /trade_bot/dashboard` e `/config` são abertos, e os `POST` ficam abertos se o token não estiver definido no servidor. A proteção real (validar o JWT do Supabase e o plano na API, inclusive nos `GET`) pertence à **F7** e deve ser feita antes de abrir o site para outros usuários.
- O token do operador hoje vive no navegador (`localStorage`/query). Aceitável para um único operador; não serve para multiusuário.

## Decisões (2026-12-20, revisão de UX e advisor)
- Abas: **Diagnóstico, Histórico, Logs**. "Roster" (duplicava as posições) e "Mercado" (exibia dados fictícios quando a API não respondia) foram removidas.
- Diagnóstico responde perguntas: ganho, ativos, motivos de saída, risco, stop (em R) e horários. Sharpe/Sortino removidos (nunca eram calculados). Razões só a partir de 20 fechamentos; horários, de 30.
- Período (7/30/90/tudo) compartilhado entre Diagnóstico e Histórico.
- Confirmação: fechar tudo, fechar um ativo e ligar em REAL. Pausar não confirma.
- A configuração não altera mais o estado ligado/pausado (isso é só na barra).

## Paridade: o que deixou de existir
Busca/filtro de posições abertas; minigráfico na linha (está no detalhe); tempo ligado; perfil/estratégia no cabeçalho; busca textual no histórico (há filtro por ativo); filtro de nível nos logs; heatmap mensal (trocado por dia × horário); painel de mercado.
