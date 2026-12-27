/** Ponto de entrada usado pelo dashboard. */
import '../../shared/fonts.css';
import '../../shared/tokens.css';
import './tradebot.css';
import { showPage } from '../ui.js';
import { state } from '../state.js';
import { canUseTradeBot } from './access.js';
import { escapeHtml } from '../utils.js';
import { createTradeBot, errorMessage } from './app.js';
import { tradeBotApi } from './api.js';
import { signedMoney, money, tone } from './format.js';

let instance = null;

export async function loadTradeBotDashboardPage() {
    const page = document.getElementById('trade-bot-page');
    if (!page) return;
    instance ??= createTradeBot(page, { api: tradeBotApi, isActive: () => page.classList.contains('active') });
    await instance.refresh();
}

export async function showTradeBotPage() {
    // A API é a barreira real; aqui só se evita abrir a tela para quem não tem o plano.
    if (!canUseTradeBot(state.auth?.user, state.auth?.plan)) return;
    showPage('trade-bot');
    await loadTradeBotDashboardPage();
}

/** Card resumido na home. */
export async function renderTradeBotCard(container) {
    if (!container) return;
    const card = (body) => `<div class="crypto-card p-6 tradebot-card"><h3 class="text-lg font-semibold mb-3">Trade Bot</h3>${body}</div>`;
    try {
        const { summary } = await tradeBotApi.dashboard();
        const row = (label, value, cls = '') => `<div class="flex justify-between"><span class="text-gray-400">${label}</span><span class="tbx-num ${cls}">${escapeHtml(value)}</span></div>`;
        const pnl = summary.realized_pnl_usd;
        container.innerHTML = card(
            `<div class="space-y-2 text-sm">${row('Posições abertas', String(summary.active_positions || 0))}${row('Investido', money(summary.open_margin_usd))}${row('Resultado em aberto', signedMoney(summary.open_pnl_usd), `tbx-${tone(summary.open_pnl_usd)}`)}${row('Resultado fechado', signedMoney(pnl), `tbx-${tone(pnl)}`)}</div>`
        );
    } catch (err) {
        container.innerHTML = card(`<p class="text-sm text-gray-400">${escapeHtml(errorMessage(err))}</p>`);
    }
}
