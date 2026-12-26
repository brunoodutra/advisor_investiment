/** Chamadas do bot. Erros levam o status HTTP para a tela explicar o que houve. */
import { CONFIG } from '../config.js';
import { tradeBotAuthHeaders, fetchCandlestickData } from '../api.js';

async function request(path, { method = 'GET', body, timeoutMs = 12000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await fetch(`${CONFIG.apis.recommendations}/trade_bot/${path}`, {
            method,
            headers: tradeBotAuthHeaders(body ? { 'Content-Type': 'application/json' } : {}),
            body: body ? JSON.stringify(body) : undefined,
            signal: controller.signal
        });
        if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
        return await response.json();
    } finally {
        clearTimeout(timer);
    }
}

export const tradeBotApi = {
    dashboard: () => request('dashboard'),
    config: () => request('config'),
    saveConfig: (config) => request('config', { method: 'POST', body: config }),
    toggle: (status) => request('toggle', { method: 'POST', body: { status } }),
    closeAll: () => request('emergency_close', { method: 'POST' }),
    closePosition: (symbol) => request('positions/close', { method: 'POST', body: { symbol, reason: 'MANUAL_CLOSE' } }),
    /** Velas diárias desde `startMs` para cada símbolo: { BTCUSDT: [{ t, open, close }] }. Dado público de mercado. */
    async marketHistory(symbols, startMs) {
        const days = Math.min(1000, Math.ceil((Date.now() - startMs) / 86_400_000) + 2);
        const entries = await Promise.all(
            symbols.map(async (symbol) => {
                const rows = await fetchCandlestickData(String(symbol).replace(/(USDT|BUSD|USDC)$/i, ''), '1d', days);
                return [symbol, (rows || []).map((r) => ({ t: r.time * 1000, open: r.open, close: r.close }))];
            })
        );
        return Object.fromEntries(entries);
    },
    async candles(symbol) {
        const rows = await fetchCandlestickData(String(symbol).replace(/(USDT|BUSD|USDC)$/i, ''), '1h', 48);
        return (rows || []).map((r) => Number(Array.isArray(r) ? r[4] : r.close)).filter((v) => v > 0);
    }
};
