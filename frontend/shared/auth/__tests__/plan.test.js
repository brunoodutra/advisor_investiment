import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canUseTradeBotPlan, clearPlanCache, getCachedPlan, loadPlan, normalizePlan } from '../plan.js';

function clientReturning(result) {
    const maybeSingle = vi.fn(async () => result);
    const eq = vi.fn(() => ({ maybeSingle }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    return { client: { from }, from, select, eq, maybeSingle };
}

beforeEach(() => clearPlanCache());

describe('canUseTradeBotPlan', () => {
    it.each([['premium', true], ['owner', true], ['free', false], ['', false], [undefined, false], ['admin', false]])('%s -> %s', (plan, expected) => {
        expect(canUseTradeBotPlan(plan)).toBe(expected);
    });
});

describe('normalizePlan', () => {
    it('aceita os três planos e ignora caixa/espaços', () => {
        expect(normalizePlan(' Premium ')).toBe('premium');
        expect(normalizePlan('OWNER')).toBe('owner');
    });
    it('valor estranho vira free', () => {
        expect(normalizePlan('vip')).toBe('free');
        expect(normalizePlan(null)).toBe('free');
        expect(normalizePlan(42)).toBe('free');
    });
});

describe('loadPlan', () => {
    it('lê a própria linha de profiles pelo user_id', async () => {
        const { client, from, select, eq } = clientReturning({ data: { plan: 'premium' }, error: null });
        expect(await loadPlan(client, 'u1')).toBe('premium');
        expect(from).toHaveBeenCalledWith('profiles');
        expect(select).toHaveBeenCalledWith('plan');
        expect(eq).toHaveBeenCalledWith('user_id', 'u1');
    });
    it('erro do banco (coluna ausente) = free e não guarda no cache', async () => {
        const { client, maybeSingle } = clientReturning({ data: null, error: { code: '42703' } });
        expect(await loadPlan(client, 'u1')).toBe('free');
        expect(getCachedPlan('u1')).toBeNull();
        maybeSingle.mockResolvedValueOnce({ data: { plan: 'owner' }, error: null });
        expect(await loadPlan(client, 'u1')).toBe('owner');
    });
    it('exceção = free', async () => {
        const client = { from: () => { throw new Error('rede'); } };
        expect(await loadPlan(client, 'u1')).toBe('free');
    });
    it('valor desconhecido = free; linha ausente = free', async () => {
        expect(await loadPlan(clientReturning({ data: { plan: 'gold' }, error: null }).client, 'u1')).toBe('free');
        clearPlanCache();
        expect(await loadPlan(clientReturning({ data: null, error: null }).client, 'u2')).toBe('free');
    });
    it('sem cliente ou sem usuário = free, sem consultar', async () => {
        expect(await loadPlan(null, 'u1')).toBe('free');
        expect(await loadPlan({}, '')).toBe('free');
    });
    it('usa cache em memória e o limpa no logout', async () => {
        const { client, from } = clientReturning({ data: { plan: 'owner' }, error: null });
        await loadPlan(client, 'u1');
        await loadPlan(client, 'u1');
        expect(from).toHaveBeenCalledTimes(1);
        clearPlanCache();
        expect(getCachedPlan('u1')).toBeNull();
        await loadPlan(client, 'u1');
        expect(from).toHaveBeenCalledTimes(2);
    });
    it('consultas simultâneas do mesmo usuário compartilham a requisição', async () => {
        const { client, from } = clientReturning({ data: { plan: 'premium' }, error: null });
        const [a, b] = await Promise.all([loadPlan(client, 'u1'), loadPlan(client, 'u1')]);
        expect([a, b]).toEqual(['premium', 'premium']);
        expect(from).toHaveBeenCalledTimes(1);
    });
});
