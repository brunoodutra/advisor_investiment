// Segurança: a base da API recebe o token do operador em cada requisição. Por isso ela NUNCA
// pode vir de parâmetro de URL ou do localStorage em produção (um link malicioso
// "?recommendationsBase=https://evil" capturaria o token). Overrides existem só no dev server.
function isDevBuild() {
    return Boolean(import.meta.env.DEV);
}

function devOverride(name) {
    if (!isDevBuild()) return '';
    const fromQuery = new URLSearchParams(window.location.search).get(name);
    return fromQuery || window.localStorage.getItem(name) || '';
}

function getRecommendationsBase() {
    const override = devOverride('recommendationsBase');
    if (override) return override;

    const fromEnv = String(import.meta.env.VITE_RECOMMENDATIONS_API_BASE || '').trim();
    if (fromEnv) return fromEnv;

    const host = window.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local');
    if (isLocal) return 'http://127.0.0.1:8000';
    return '/api/reco';
}

function getChatBase() {
    return devOverride('chatBase') || getRecommendationsBase();
}

const TOKEN_STORAGE_KEY = 'TRADE_BOT_API_TOKEN';

/**
 * Token do operador. Aceita entrega única por "#tradeBotToken=..." (fragmento não vai para
 * servidores nem Referer) e o remove da URL na hora. Query string não é aceita (vaza em
 * histórico, logs e Referer).
 */
function getTradeBotToken() {
    try {
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const fromHash = hash.get('tradeBotToken');
        if (fromHash) {
            window.localStorage.setItem(TOKEN_STORAGE_KEY, fromHash.trim());
            hash.delete('tradeBotToken');
            const rest = hash.toString();
            history.replaceState(null, '', `${window.location.pathname}${window.location.search}${rest ? `#${rest}` : ''}`);
        }
        return window.localStorage.getItem(TOKEN_STORAGE_KEY) || '';
    } catch {
        return '';
    }
}

export const CONFIG = {
    cryptos: [
        { id: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', binanceSymbol: 'BTCUSDT', color: '#f7931a' },
        { id: 'ethereum', symbol: 'ETH', name: 'Ethereum', binanceSymbol: 'ETHUSDT', color: '#627eea' },
        { id: 'solana', symbol: 'SOL', name: 'Solana', binanceSymbol: 'SOLUSDT', color: '#00d4aa' },
        { id: 'cardano', symbol: 'ADA', name: 'Cardano', binanceSymbol: 'ADAUSDT', color: '#0033ad' },
        { id: 'ripple', symbol: 'XRP', name: 'Ripple', binanceSymbol: 'XRPUSDT', color: '#23292f' }
    ],
    apis: {
        binance: 'https://api.binance.com/api/v3',
        coingecko: 'https://api.coingecko.com/api/v3',
        fearGreed: 'https://api.alternative.me/fng/',
        recommendations: getRecommendationsBase(),
        chat: getChatBase()
    },
    tradeBotApiToken: getTradeBotToken(),
    updateIntervals: {
        prices: 30000, // 30s
        fearGreed: 300000, // 5min
        global: 60000, //1 min
        sentiment: 300000, // 5min
        chart : 60000,
    },
    chart: {
        defaultVisibleCandles: 50, // Número padrão de candles visíveis no autoajuste
        autoZoomBuffer: 5 // Buffer adicional para o zoom automático
    }
};
