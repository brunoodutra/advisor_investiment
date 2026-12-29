/** Formatação pura (pt-BR na linguagem, USD nos valores). */
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });

export const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const tone = (v) => (num(v) > 0 ? 'up' : num(v) < 0 ? 'down' : 'flat');

export const money = (v) => usd.format(num(v));
/** Valor com sinal explícito (P&L nunca depende só de cor). */
export const signedMoney = (v) => `${num(v) > 0 ? '+' : num(v) < 0 ? '−' : ''}${usd.format(Math.abs(num(v)))}`;
export const signedPct = (v) => `${num(v) > 0 ? '+' : num(v) < 0 ? '−' : ''}${Math.abs(num(v)).toFixed(2)}%`;
export const arrow = (v) => (num(v) > 0 ? '▲' : num(v) < 0 ? '▼' : '•');

export function price(v) {
    const n = num(v);
    if (!n) return '—';
    const digits = n >= 1000 ? 2 : n >= 1 ? 4 : 6;
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: digits });
}

export function duration(ms) {
    if (!Number.isFinite(ms) || ms < 0) return '—';
    const min = Math.floor(ms / 60000);
    if (min < 60) return `${min}min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `${h}h ${min % 60}min`;
    return `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function dateTime(value) {
    const d = value ? new Date(value) : null;
    if (!d || Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export const symbolName = (s) => String(s || '—').replace(/(USDT|BUSD|USDC)$/i, '') || '—';

export function sideKey(side) {
    const v = String(side || '').toLowerCase();
    if (v === 'buy' || v === 'long') return 'long';
    if (v === 'sell' || v === 'short') return 'short';
    return '';
}
export const sideLabel = (side) => (sideKey(side) === 'short' ? 'Venda' : 'Compra');
export const cycleLabel = (side) => (sideKey(side) === 'short' ? 'Venda → Compra' : 'Compra → Venda');

const REASONS = {
    TAKE_PROFIT: 'Alvo atingido',
    STOP_LOSS: 'Stop',
    REVERSAL: 'Sinal contrário da IA',
    REVERSAL_SIGNAL: 'Sinal contrário da IA',
    TARGET_GIVEBACK: 'Voltou abaixo do alvo',
    RUNNER_SELL: 'Venda depois do alvo',
    MANUAL: 'Fechamento manual',
    MANUAL_CLOSE: 'Fechamento manual',
    EMERGENCY_CLOSE: 'Fechar tudo',
    PROTECTION_FAILED: 'Falha na proteção',
    POSITION_NOT_FOUND: 'Posição não encontrada'
};
export function reasonLabel(reason) {
    const key = String(reason || '').toUpperCase();
    if (!key || key === 'UNKNOWN') return 'Sem motivo registrado';
    if (REASONS[key]) return REASONS[key];
    return key.endsWith('_ERROR') ? 'Erro no fechamento' : String(reason);
}

const EVENTS = {
    ENTRY_SUBMITTED: ['Entrada enviada', 'info'],
    ENTRY_ACCEPTED: ['Entrada aceita', 'info'],
    TRADE_CLOSED: ['Posição fechada', 'info'],
    REVERSAL_SIGNAL: ['Sinal contrário', 'warn'],
    REVERSAL_IGNORED: ['Sinal contrário ignorado', 'warn']
};
export function eventMeta(type) {
    const key = String(type || '').toUpperCase();
    if (EVENTS[key]) return { label: EVENTS[key][0], level: EVENTS[key][1] };
    const level = /ERROR|FAIL|REJECT/.test(key) ? 'error' : /WARN|EMERGENCY/.test(key) ? 'warn' : 'info';
    return { label: key ? key.replace(/_/g, ' ').toLowerCase() : 'Evento', level };
}

export const PLANNED_NOTE = 'Planejado — não confirmado na corretora';

/** Stop/alvo de uma posição aberta: sem `protected === true`, o valor é só o plano do bot. */
export function plannedLevel(value, isProtected) {
    return { text: price(value), planned: !isProtected && num(value) > 0 };
}
