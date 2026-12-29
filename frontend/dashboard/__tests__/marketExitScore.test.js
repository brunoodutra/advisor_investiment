import { describe, expect, it } from 'vitest';
import { INDICATOR_WEIGHTS, calculateRSI, combineIndicators, coverageLabel } from '../marketExitScore.js';

const all = (score) => Object.fromEntries(Object.keys(INDICATOR_WEIGHTS).map((k) => [k, { score, trend: 'stable' }]));

describe('pesos', () => {
    it('somam 100%', () => {
        const total = Object.values(INDICATOR_WEIGHTS).reduce((a, b) => a + b, 0);
        expect(total).toBeCloseTo(1, 10);
    });
});

describe('combineIndicators', () => {
    it('sem nenhum dado: score null, não 50', () => {
        const r = combineIndicators({});
        expect(r.score).toBeNull();
        expect(r.unavailable).toBe(true);
        expect(r.riskLevel).toBeNull();
    });
    it('peso válido < 60% => Indisponível', () => {
        // mvrv(25) + piCycle(20) = 45%
        const r = combineIndicators({ mvrvZScore: { score: 50 }, piCycle: { score: 50 } });
        expect(r.score).toBeNull();
        expect(r.validWeight).toBe(45);
        expect(coverageLabel(r)).toBeNull();
    });
    it('acima de 60% calcula e é parcial', () => {
        const r = combineIndicators({
            mvrvZScore: { score: 50 }, piCycle: { score: 50 }, puellMultiple: { score: 50 }, nupl: { score: 50 }
        }); // 25+20+12+10 = 67%
        expect(r.score).toBe(50);
        expect(r.partial).toBe(true);
        expect(coverageLabel(r)).toBe('Parcial: 4 de 8 indicadores');
    });
    it('limite: 60% do peso calcula; logo abaixo não', () => {
        // mvrv 25 + piCycle 20 + nupl 10 + fearGreed 8 = 63%
        const ok = combineIndicators({ mvrvZScore: { score: 60 }, piCycle: { score: 60 }, nupl: { score: 60 }, fearGreed: { score: 60 } });
        expect(ok.score).toBe(60);
        // mvrv 25 + piCycle 20 + rsi 8 + rainbow 5 = 58%
        const low = combineIndicators({ mvrvZScore: { score: 60 }, piCycle: { score: 60 }, rsi22: { score: 60 }, rainbowChart: { score: 60 } });
        expect(low.score).toBeNull();
    });
    it('todos os indicadores: não é parcial e a média é ponderada', () => {
        const ind = all(40);
        ind.mvrvZScore = { score: 90 };
        const r = combineIndicators(ind);
        expect(r.partial).toBe(false);
        expect(coverageLabel(r)).toBeNull();
        expect(r.score).toBe(Math.round(40 * 0.75 + 90 * 0.25));
        expect(r.riskLevel.text).toBe('Risco Moderado');
    });
    it('score null de um indicador não conta como zero', () => {
        const ind = all(80);
        ind.fearGreed = { score: null };
        const r = combineIndicators(ind);
        expect(r.validIndicators).toBe(7);
        expect(r.score).toBe(80);
    });
});

describe('calculateRSI', () => {
    it('usa as variações mais recentes, não as mais antigas', () => {
        // 10 altas antigas seguidas de 14 quedas recentes: RSI tem de ser ~0
        const up = Array.from({ length: 10 }, (_, i) => 100 + i);
        const down = Array.from({ length: 14 }, (_, i) => 109 - (i + 1));
        expect(calculateRSI([...up, ...down], 14)).toBe(0);
        // 14 quedas antigas, 14 altas recentes: RSI 100
        const d = Array.from({ length: 14 }, (_, i) => 200 - i);
        const u = Array.from({ length: 14 }, (_, i) => 187 + i + 1);
        expect(calculateRSI([...d, ...u], 14)).toBe(100);
    });
    it('dados insuficientes => null, não 50', () => {
        expect(calculateRSI([1, 2, 3], 14)).toBeNull();
    });
    it('misto', () => {
        const p = [10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10, 11, 10];
        expect(calculateRSI(p, 14)).toBe(50);
    });
});
