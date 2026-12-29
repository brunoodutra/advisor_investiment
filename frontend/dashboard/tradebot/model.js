/** Lógica pura: normalização dos trades e métricas do diagnóstico. */
import { num, sideKey } from './format.js';

export const MIN_SAMPLE_RATIOS = 20;
export const MIN_SAMPLE_HOURS = 30;

const time = (v) => {
    const t = v ? new Date(v).getTime() : NaN;
    return Number.isFinite(t) ? t : null;
};

export function normalizeTrade(t) {
    let exit = num(t.exit_price);
    const entry = num(t.entry_price);
    const qty = num(t.quantity);
    const pnl = num(t.realized_pnl_usd ?? t.pnl_usd);
    const side = sideKey(t.side) || 'long';
    // Alguns fechamentos não gravam o preço de saída: deduz pelo P&L.
    if (!(exit > 0) && entry > 0 && qty > 0 && pnl !== 0) exit = side === 'long' ? entry + pnl / qty : entry - pnl / qty;
    const openedAt = time(t.opened_at);
    const closedAt = time(t.closed_at || t.exit_at);
    const risk = num(t.risk_usd);
    return {
        id: String(t.id ?? `${t.symbol}-${t.closed_at}`),
        symbol: String(t.symbol || '—'),
        side,
        entry,
        exit,
        qty,
        stop: num(t.stop_loss),
        target: num(t.take_profit),
        pnl,
        pct: num(t.realized_pnl_percent ?? t.pnl_percent),
        reason: String(t.exit_reason || t.close_reason || 'UNKNOWN').toUpperCase(),
        risk: risk > 0 ? risk : null,
        r: risk > 0 ? pnl / risk : null,
        openedAt,
        closedAt,
        durationMs: openedAt && closedAt ? closedAt - openedAt : null
    };
}

/** Trades fechados, do mais recente ao mais antigo. */
export function closedTrades(data) {
    const raw = Array.isArray(data?.closed_trades) ? data.closed_trades : [];
    return raw.map(normalizeTrade).sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0));
}

export function byPeriod(trades, days, now = Date.now()) {
    if (!days) return trades;
    const from = now - days * 86400000;
    return trades.filter((t) => t.closedAt !== null && t.closedAt >= from);
}

export const dayKey = (ms) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const sum = (list, f) => list.reduce((acc, x) => acc + f(x), 0);

export function summarize(trades) {
    const wins = trades.filter((t) => t.pnl > 0);
    const losses = trades.filter((t) => t.pnl < 0);
    const gross = sum(wins, (t) => t.pnl);
    const lost = Math.abs(sum(losses, (t) => t.pnl));
    const avgWin = wins.length ? gross / wins.length : null;
    const avgLoss = losses.length ? lost / losses.length : null;
    return {
        count: trades.length,
        wins: wins.length,
        losses: losses.length,
        pnl: sum(trades, (t) => t.pnl),
        winRate: trades.length ? (wins.length / trades.length) * 100 : null,
        avgWin,
        avgLoss,
        payoff: avgWin !== null && avgLoss ? avgWin / avgLoss : null,
        perDollarLost: lost > 0 ? gross / lost : null,
        best: wins.reduce((b, t) => (!b || t.pnl > b.pnl ? t : b), null),
        worst: losses.reduce((b, t) => (!b || t.pnl < b.pnl ? t : b), null)
    };
}

export function groupBy(trades, keyFn) {
    const map = new Map();
    for (const t of trades) {
        const key = keyFn(t);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(t);
    }
    return [...map.entries()]
        .map(([key, list]) => ({ key, ...summarize(list), avg: sum(list, (t) => t.pnl) / list.length }))
        .sort((a, b) => b.pnl - a.pnl);
}

const chronological = (trades) => trades.filter((t) => t.closedAt !== null).sort((a, b) => a.closedAt - b.closedAt);

/** Curva de P&L acumulado, queda desde o pico (USD) e P&L por dia. */
export function equitySeries(trades) {
    let total = 0;
    let peak = 0;
    const equity = [];
    const drawdown = [];
    const daily = new Map();
    for (const t of chronological(trades)) {
        total += t.pnl;
        peak = Math.max(peak, total);
        equity.push({ x: t.closedAt, y: total });
        drawdown.push({ x: t.closedAt, y: total - peak });
        const day = dayKey(t.closedAt);
        daily.set(day, (daily.get(day) || 0) + t.pnl);
    }
    return { equity, drawdown, daily: [...daily.entries()].map(([x, y]) => ({ x, y })) };
}

export function riskStats(trades) {
    const { drawdown } = equitySeries(trades);
    let streak = 0;
    for (const t of [...chronological(trades)].reverse()) {
        if (t.pnl < 0) streak += 1;
        else break;
    }
    const withR = trades.filter((t) => t.r !== null);
    return {
        maxDrop: drawdown.reduce((min, p) => Math.min(min, p.y), 0),
        losingStreak: streak,
        worstR: withR.length ? Math.min(...withR.map((t) => t.r)) : null,
        rCount: withR.length
    };
}

export const R_BUCKETS = [
    { label: 'Pior que −1R', test: (r) => r < -1.05 },
    { label: '−1R a −0,5R', test: (r) => r >= -1.05 && r < -0.5 },
    { label: '−0,5R a 0', test: (r) => r >= -0.5 && r < 0 },
    { label: '0 a +1R', test: (r) => r >= 0 && r < 1 },
    { label: '+1R a +2R', test: (r) => r >= 1 && r < 2 },
    { label: '+2R ou mais', test: (r) => r >= 2 }
];
export const rDistribution = (trades) =>
    R_BUCKETS.map((b) => ({ label: b.label, count: trades.filter((t) => t.r !== null && b.test(t.r)).length }));

export const HOUR_BANDS = ['00–06h', '06–12h', '12–18h', '18–24h'];
/** Grade 7 dias × 4 faixas, pelo horário de abertura. */
export function hourGrid(trades) {
    const grid = Array.from({ length: 7 }, () => HOUR_BANDS.map(() => ({ count: 0, pnl: 0 })));
    for (const t of trades) {
        if (!t.openedAt) continue;
        const d = new Date(t.openedAt);
        const cell = grid[d.getDay()][Math.floor(d.getHours() / 6)];
        cell.count += 1;
        cell.pnl += t.pnl;
    }
    return grid;
}

export function openPositions(data) {
    const list = Array.isArray(data?.active_positions) ? data.active_positions : [];
    return list.map((p) => ({
        id: String(p.id ?? p.symbol),
        symbol: String(p.symbol || '—'),
        side: sideKey(p.side) || 'long',
        entry: num(p.entry_price),
        current: p.current_price == null ? null : num(p.current_price),
        qty: num(p.quantity),
        value: num(p.position_value_usd),
        margin: num(p.margin_used_usd),
        leverage: num(p.leverage) || 1,
        stop: num(p.stop_loss),
        target: num(p.take_profit),
        // Só `true` confirma o stop na corretora; ausente/false = apenas planejado pelo bot.
        protected: p.protected === true,
        pnl: p.pnl_usd == null ? null : num(p.pnl_usd),
        pct: p.pnl_percent == null ? null : num(p.pnl_percent),
        openedAt: time(p.opened_at || p.timestamp)
    }));
}

/** CSV com proteção contra injeção de fórmula em planilhas. */
export function toCsv(rows) {
    const cell = (v) => {
        let s = String(v ?? '');
        if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
        return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    return rows.map((r) => r.map(cell).join(',')).join('\n');
}

/* ---------- Bot contra o mercado ---------- */

export const DAY_MS = 86_400_000;
const dayOf = (ms) => Math.floor(ms / DAY_MS);

/** Tetos por ativo da configuração do bot: base de capital estimada da comparação. */
export function capitalCaps(data) {
    const raw = data?.config?.max_allocation_per_crypto;
    const caps = {};
    if (raw && typeof raw === 'object') for (const [symbol, value] of Object.entries(raw)) if (num(value) > 0) caps[symbol] = num(value);
    return caps;
}

/** Primeiro dia de operação do bot (ms), ou null sem histórico. */
export function benchmarkStart(trades) {
    const times = trades.map((t) => t.openedAt || t.closedAt).filter(Boolean);
    return times.length ? Math.min(...times) : null;
}

/**
 * Resultado em % do capital, dia a dia: bot, só BTC e os ativos do bot parados (pesos = tetos).
 * `candles`: { BTCUSDT: [{ t, open, close }] } com velas diárias, t em ms.
 */
export function benchmarkSeries({ trades, openPnl = 0, caps, candles = {}, now }) {
    const capital = Object.values(caps).reduce((a, b) => a + b, 0);
    const start = benchmarkStart(trades);
    if (!(capital > 0) || start === null) return null;
    const first = dayOf(start);
    const last = Math.max(first, dayOf(now));

    const hold = (symbol) => {
        const rows = (candles[symbol] || []).map((r) => ({ day: dayOf(r.t), open: r.open, close: r.close })).sort((a, b) => a.day - b.day);
        const base = rows.find((r) => r.day === first)?.open;
        if (!(base > 0)) return null;
        return (day) => {
            let close = base;
            for (const r of rows) {
                if (r.day > day) break;
                close = r.close;
            }
            return (close / base - 1) * 100;
        };
    };
    const btc = hold('BTCUSDT');
    const holds = Object.keys(caps).map((symbol) => [symbol, hold(symbol)]);
    const basketOk = holds.every(([, fn]) => fn);

    const closed = chronological(trades).filter((t) => t.closedAt);
    const days = [];
    for (let day = first; day <= last; day += 1) {
        const realized = closed.filter((t) => dayOf(t.closedAt) <= day).reduce((sum, t) => sum + t.pnl, 0);
        const pnl = realized + (day === last ? openPnl : 0);
        days.push({
            day: day * DAY_MS,
            bot: (pnl / capital) * 100,
            btc: btc ? btc(day) : null,
            basket: basketOk ? holds.reduce((sum, [symbol, fn]) => sum + (caps[symbol] / capital) * fn(day), 0) : null
        });
    }
    return { capital, start, days, last: days.at(-1) };
}
