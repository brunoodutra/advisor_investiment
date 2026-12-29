import { describe, expect, it } from 'vitest';
import * as m from '../model.js';
import * as f from '../format.js';
import { levelHtml } from '../views.js';

const t = (pnl, extra = {}) => m.normalizeTrade({ symbol: 'BTCUSDT', side: 'buy', realized_pnl_usd: pnl, entry_price: 100, quantity: 1, closed_at: '2026-01-02T10:00:00Z', ...extra });

describe('normalizeTrade', () => {
    it('deduz o preço de saída pelo P&L (compra e venda)', () => {
        expect(t(5).exit).toBe(105);
        expect(t(5, { side: 'sell' }).exit).toBe(95);
    });
    it('calcula R só quando há risco registrado', () => {
        expect(t(3, { risk_usd: 1.5 }).r).toBe(2);
        expect(t(3).r).toBeNull();
        expect(t(3, { risk_usd: 0 }).r).toBeNull();
    });
});

describe('métricas', () => {
    const list = [
        t(10, { closed_at: '2026-01-01T00:00:00Z' }),
        t(-4, { closed_at: '2026-01-02T00:00:00Z' }),
        t(-8, { closed_at: '2026-01-03T00:00:00Z', symbol: 'ETHUSDT' })
    ];
    it('resume ganhos e perdas', () => {
        const s = m.summarize(list);
        expect([s.count, s.wins, s.losses, s.pnl]).toEqual([3, 1, 2, -2]);
        expect(s.perDollarLost).toBeCloseTo(10 / 12);
        expect(s.payoff).toBeCloseTo(10 / 6);
    });
    it('sem perdas não inventa razão', () => {
        expect(m.summarize([t(1)]).perDollarLost).toBeNull();
    });
    it('queda e sequência seguem a ordem de fechamento, não a da lista', () => {
        const r = m.riskStats([list[2], list[0], list[1]]);
        expect(r.maxDrop).toBe(-12);
        expect(r.losingStreak).toBe(2);
    });
    it('agrupa por ativo ordenando por resultado', () => {
        expect(m.groupBy(list, (x) => x.symbol).map((g) => [g.key, g.pnl])).toEqual([['BTCUSDT', 6], ['ETHUSDT', -8]]);
    });
    it('filtra por período', () => {
        const now = Date.parse('2026-01-09T00:00:00Z');
        expect(m.byPeriod(list, 7, now)).toHaveLength(2);
        expect(m.byPeriod(list, 0, now)).toHaveLength(3);
    });
});

describe('formatação e CSV', () => {
    it('P&L sempre com sinal', () => {
        expect(f.signedMoney(2)).toBe('+$2.00');
        expect(f.signedMoney(-2)).toBe('−$2.00');
    });
    it('CSV neutraliza fórmulas e preserva números negativos', () => {
        expect(m.toCsv([['=HYPERLINK("x")', -5, 'a,b']])).toBe('"\'=HYPERLINK(""x"")",-5,"a,b"');
    });
});

describe('bot contra o mercado', () => {
    const day = 86_400_000;
    const base = Date.UTC(2026, 0, 10);
    const caps = { BTCUSDT: 100, ETHUSDT: 100 };
    const rows = (...closes) => closes.map((close, i) => ({ t: base + i * day, open: i ? closes[i - 1] : 100, close }));
    const trades = [t(10, { opened_at: new Date(base).toISOString(), closed_at: new Date(base + day).toISOString() })];

    it('soma os tetos por ativo e ignora valores inválidos', () => {
        expect(m.capitalCaps({ config: { max_allocation_per_crypto: { BTCUSDT: 100, ETHUSDT: 0, XRPUSDT: 'x' } } })).toEqual({ BTCUSDT: 100 });
        expect(m.capitalCaps({})).toEqual({});
    });

    it('calcula o bot, só BTC e os ativos parados em % do capital', () => {
        const s = m.benchmarkSeries({
            trades,
            openPnl: -4,
            caps,
            candles: { BTCUSDT: rows(95, 90, 80), ETHUSDT: rows(100, 100, 100) },
            now: base + 2 * day + 1000
        });
        expect(s.capital).toBe(200);
        expect(s.days.map((d) => d.bot)).toEqual([0, 5, 3]);
        s.days.forEach((d, i) => expect(d.btc).toBeCloseTo([-5, -10, -20][i]));
        expect(s.last.basket).toBeCloseTo(-10);
    });

    it('sem velas de um ativo não inventa a comparação dos 5', () => {
        const s = m.benchmarkSeries({ trades, caps, candles: { BTCUSDT: rows(95, 90) }, now: base + day });
        expect(s.last.btc).toBeCloseTo(-10);
        expect(s.last.basket).toBeNull();
    });

    it('sem histórico ou sem tetos não há comparação', () => {
        expect(m.benchmarkSeries({ trades: [], caps, now: base })).toBeNull();
        expect(m.benchmarkSeries({ trades, caps: {}, now: base })).toBeNull();
    });
});

describe('stop confirmado na corretora (U3)', () => {
    const pos = (extra = {}) => m.openPositions({ active_positions: [{ symbol: 'BTCUSDT', side: 'buy', entry_price: 100, stop_loss: 98, take_profit: 105, ...extra }] })[0];
    it('só protected === true confirma o stop', () => {
        expect(pos({ protected: true }).protected).toBe(true);
        expect(pos({ protected: false }).protected).toBe(false);
        expect(pos().protected).toBe(false);
        expect(pos({ protected: 'true' }).protected).toBe(false);
    });
    it('sem confirmação, stop e alvo viram "planejado"', () => {
        expect(f.plannedLevel(98, false).planned).toBe(true);
        expect(f.plannedLevel(98, true).planned).toBe(false);
        expect(f.plannedLevel(0, false).planned).toBe(false);
        expect(levelHtml(98, false)).toContain('Planejado — não confirmado na corretora');
        expect(levelHtml(98, true)).not.toContain('Planejado');
        expect(f.PLANNED_NOTE).toBe('Planejado — não confirmado na corretora');
    });
});
