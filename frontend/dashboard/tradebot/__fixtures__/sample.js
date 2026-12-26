/** Dados FICTÍCIOS (gerados), no formato de GET /trade_bot/dashboard. */
const HOUR = 3600000;

export function sampleDashboard({ now = Date.now(), closed = 34, open = 3, status = 'running', paper = true } = {}) {
    const symbols = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT'];
    const bases = [50000, 2500, 120, 1.5, 0.6];
    const closed_trades = Array.from({ length: closed }, (_, i) => {
        const s = i % 5;
        const entry = bases[s];
        const move = [0.021, -0.012, 0.008, -0.02, 0.034, -0.006, 0.011][i % 7];
        const qty = 100 / entry;
        const end = now - (i * 19 + 2) * HOUR;
        return {
            id: `t${i}`,
            symbol: symbols[s],
            side: 'buy',
            quantity: qty,
            entry_price: entry,
            exit_price: entry * (1 + move),
            stop_loss: entry * 0.985,
            take_profit: entry * 1.03,
            realized_pnl_usd: +(100 * move).toFixed(4),
            realized_pnl_percent: +(move * 100).toFixed(2),
            exit_reason: move > 0.02 ? 'TAKE_PROFIT' : move < -0.01 ? 'STOP_LOSS' : 'REVERSAL',
            opened_at: new Date(end - (3 + (i % 9)) * HOUR).toISOString(),
            closed_at: new Date(end).toISOString(),
            risk_usd: 1.5
        };
    });
    const active_positions = Array.from({ length: open }, (_, i) => {
        const entry = bases[i];
        const move = [0.012, -0.007, 0.004][i % 3];
        return {
            id: `p${i}`,
            symbol: symbols[i],
            side: 'buy',
            entry_price: entry,
            current_price: entry * (1 + move),
            quantity: 100 / entry,
            position_value_usd: 100,
            margin_used_usd: 100,
            leverage: 1,
            stop_loss: entry * 0.985,
            take_profit: entry * 1.03,
            pnl_usd: 100 * move,
            pnl_percent: move * 100,
            opened_at: new Date(now - (i + 1) * 5 * HOUR).toISOString()
        };
    });
    return {
        bot_status: status,
        config: { max_allocation_per_crypto: { BTCUSDT: 400, ETHUSDT: 250, SOLUSDT: 220, XRPUSDT: 240, ADAUSDT: 250 } },
        environment: { trading_mode: paper ? 'PAPER' : 'REAL', market_mode: 'SPOT', is_paper: paper },
        summary: { active_positions: open, open_margin_usd: open * 100, open_pnl_usd: 0.9, realized_pnl_usd: 12 },
        closed_trades,
        active_positions,
        recent_events: [
            { timestamp: new Date(now - HOUR).toISOString(), event_type: 'REVERSAL_IGNORED', symbol: 'BTCUSDT', details: { opposite_signal_streak: 1, current_price: 50100 } },
            { timestamp: new Date(now - 2 * HOUR).toISOString(), event_type: 'TRADE_CLOSED', symbol: 'ETHUSDT', details: { reason: 'REVERSAL', pnl_usd: 0.8 } },
            { timestamp: new Date(now - 6 * HOUR).toISOString(), event_type: 'ENTRY_ACCEPTED', symbol: 'SOLUSDT', details: { price: 120 } }
        ]
    };
}

export const sampleConfig = {
    default_crypto_limit: 100,
    max_allocation_per_crypto: { BTCUSDT: 250, ETHUSDT: 200 },
    risk_per_trade: 0.015,
    confidence_threshold: 0.6,
    leverage: 1,
    exit_policy: 'protection',
    confirm_reversal_signals: 3
};
