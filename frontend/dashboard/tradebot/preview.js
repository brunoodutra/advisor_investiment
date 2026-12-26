// Só dev server: /dashboard/tradebot/preview.html?state=ok|empty|loading|error|unauthorized|real&tab=diag|hist|logs
import '../../shared/fonts.css';
import '../../shared/tokens.css';
import './tradebot.css';
import { createTradeBot } from './app.js';
import { sampleConfig, sampleDashboard } from './__fixtures__/sample.js';

const q = new URLSearchParams(location.search);
const state = q.get('state') || 'ok';
const fail = (status) => Promise.reject(Object.assign(new Error('x'), { status }));
const data = sampleDashboard({
    closed: state === 'empty' ? 0 : 34,
    open: state === 'empty' ? 0 : 3,
    status: state === 'empty' ? 'paused' : 'running',
    paper: state !== 'real'
});
let calls = 0;
const api = {
    dashboard() {
        calls += 1;
        if (state === 'loading') return new Promise(() => {});
        if (state === 'unauthorized') return fail(401);
        if (state === 'error' && calls > 1) return fail(500);
        return Promise.resolve(data);
    },
    config: async () => sampleConfig,
    marketHistory: async (symbols, startMs) => {
        const days = Math.ceil((Date.now() - startMs) / 86400000) + 1;
        return Object.fromEntries(symbols.map((s, k) => [s, Array.from({ length: days }, (_, i) => {
            const base = 100 * (1 - 0.0045 * i * (1 + k / 8) + Math.sin(i / 4 + k) * 0.03);
            return { t: startMs - (startMs % 86400000) + i * 86400000, open: i ? base : 100, close: base };
        })]));
    },
    candles: async () => Array.from({ length: 48 }, (_, i) => 50000 + Math.sin(i / 5) * 400 + i * 8)
};
const bot = createTradeBot(document.getElementById('trade-bot-page'), { api, storage: null, intervalMs: 3600000 });
await Promise.race([bot.refresh(), new Promise((r) => setTimeout(r, 200))]);
if (state === 'error') await bot.refresh();
if (q.get('tab')) document.querySelector(`[data-tab="${q.get('tab')}"]`).click();
if (q.get('open') === 'confirm') document.querySelector('[data-action="close-all"]').click();
if (q.get('open') === 'position') document.querySelector('[data-position]').click();
