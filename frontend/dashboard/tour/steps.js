/**
 * Passos do tour de primeiro acesso: dados puros, sem DOM.
 * Textos curtos, informativos, sem promessa de rendimento.
 *
 * Contrato do passo:
 *  id        estável (testes/telemetria)
 *  since     TOUR_VERSION em que o passo surgiu (quem já viu o tour só vê os novos)
 *  title/body/texto puro (entra na tela por textContent)
 *  targets   valores de [data-tour]; o primeiro elemento VISÍVEL vence (menu existe duplicado: desktop e celular)
 *  page      'dashboard' | 'crypto' | null — página que precisa estar aberta para o alvo existir
 *  sheet     true: no celular o alvo está dentro da folha "Mais" (abre/fecha durante o passo)
 *  optional  entra só se couber no limite de MAX_STEPS (cai primeiro)
 *  when      (ctx) => boolean; ctx = { isPremium, isLoggedIn, isMobile }
 */
export const TOUR_VERSION = 1;
export const MAX_STEPS = 8;
export const LEGAL_NOTICE = 'Informativo — você decide. Não é recomendação de investimento.';

export const TOUR_STEPS = Object.freeze([
    {
        id: 'welcome',
        since: 1,
        title: 'Bem-vindo ao CryptoDash Pro',
        body: 'Um passeio rápido pelo painel. Cada card é um ativo, com o preço e o sinal da IA; clique em um deles para abrir a página do ativo.',
        notice: true,
        targets: ['crypto-cards'],
        page: 'dashboard'
    },
    {
        id: 'chart',
        since: 1,
        title: 'Gráfico e indicadores',
        body: 'Candles, indicadores e as marcações das recomendações. Ligue ou desligue os indicadores que quiser ver.',
        targets: ['asset-chart'],
        page: 'crypto'
    },
    {
        id: 'recommendation',
        since: 1,
        title: 'Recomendação da IA',
        body: 'Mostra o sinal, a confiança e o motivo. O modelo pode errar: use como mais uma informação, não como garantia de resultado.',
        targets: ['asset-recommendation'],
        page: 'crypto'
    },
    {
        id: 'chat',
        since: 1,
        title: 'Chat com a IA',
        body: 'Pergunte sobre o gráfico, os indicadores e a recomendação atual.',
        targets: ['chat-ia']
    },
    {
        id: 'alerts',
        since: 1,
        title: 'Alertas',
        body: 'Cadastre alertas de preço e veja a lista aqui. A checagem automática com aviso ainda não está ativa: por enquanto o alerta fica só registrado, sem notificação.',
        targets: ['nav-alertas']
    },
    {
        id: 'market-exit',
        since: 1,
        optional: true,
        title: 'Market Exit',
        body: 'Indicador de risco do ciclo do mercado, em linguagem simples. É uma leitura de risco, não uma ordem de compra ou venda.',
        targets: ['nav-market-exit']
    },
    {
        id: 'risk-profile',
        since: 1,
        sheet: true,
        title: 'Perfil de risco',
        body: 'Escolha conservador, moderado ou agressivo. As recomendações se ajustam ao perfil escolhido.',
        targets: ['risk-profile']
    },
    {
        id: 'trade-bot',
        since: 1,
        sheet: true,
        title: 'Trade Bot',
        body: 'Automação disponível no seu plano. Envolve risco de perda: leia os avisos da página antes de ativar qualquer coisa.',
        targets: ['nav-trade-bot'],
        when: (ctx) => Boolean(ctx.isPremium)
    },
    {
        id: 'tour-again',
        since: 1,
        title: 'Ver o tour de novo',
        body: 'Para rever este passeio quando quiser, abra o menu da conta (no celular, o botão “Mais”) e escolha “Ver o tour de novo”.',
        targets: ['account-menu'],
        last: true
    }
]);
