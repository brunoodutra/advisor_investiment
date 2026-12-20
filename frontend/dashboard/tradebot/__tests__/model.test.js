import { describe, expect, it } from 'vitest';
import * as m from '../model.js';
import * as f from '../format.js';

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
