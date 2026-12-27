// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUEST_KEY, createTourStorage, parseState, userKey } from '../storage.js';

const T1 = '2026-01-01T00:00:00.000Z';
const T2 = '2026-02-01T00:00:00.000Z';

function fakeClient({ row = null, error = null, upsertError = null } = {}) {
    const upsert = vi.fn(async () => ({ error: upsertError }));
    const maybeSingle = vi.fn(async () => ({ data: row, error }));
    const client = { from: vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }), upsert })) };
    return { client, upsert, maybeSingle };
}
const remoteRow = (status, version, at) => ({ tour_status: status, tour_version: version, updated_at: at });

beforeEach(() => localStorage.clear());

describe('parseState', () => {
    it('aceita estado válido e rejeita lixo', () => {
        expect(parseState(JSON.stringify({ status: 'completed', version: 1, updatedAt: T1 }))).toEqual({ status: 'completed', version: 1, updatedAt: T1 });
        expect(parseState('{quebrado')).toBeNull();
        expect(parseState(JSON.stringify({ status: 'pending', version: 1 }))).toBeNull();
        expect(parseState(JSON.stringify({ status: 'skipped', version: -1 }))).toBeNull();
        expect(parseState(null)).toBeNull();
    });
});

describe('visitante (só local)', () => {
  it('salva e lê em cdp.tour.v1 com a versão', async () => {
        const s = createTourStorage({ now: () => new Date(T1) });
        expect(await s.load(null)).toBeNull();
        await s.save(null, { status: 'skipped', version: 2 });
        expect(JSON.parse(localStorage.getItem('cdp.tour.v1'))).toMatchObject({ status: 'skipped', version: 2, updatedAt: T1 });
        expect(await s.load(null)).toMatchObject({ status: 'skipped', version: 2 });
    });
    it('JSON corrompido vira "nunca viu"', async () => {
        localStorage.setItem(GUEST_KEY, '{{{');
        expect(await createTourStorage().load(null)).toBeNull();
    });
});

describe('logado', () => {
    it('lê do servidor e guarda cache por usuário', async () => {
        const { client } = fakeClient({ row: remoteRow('completed', 1, T1) });
        const s = createTourStorage({ getClient: () => client });
        expect(await s.load('u1')).toMatchObject({ status: 'completed', version: 1 });
        expect(parseState(localStorage.getItem(userKey('u1')))).toMatchObject({ status: 'completed' });
    });

    it('grava com upsert por user_id e também no local', async () => {
        const { client, upsert } = fakeClient();
        const s = createTourStorage({ getClient: () => client, now: () => new Date(T2) });
        await s.save('u1', { status: 'completed', version: 1 });
        expect(client.from).toHaveBeenCalledWith('user_preferences');
        expect(upsert).toHaveBeenCalledWith({ user_id: 'u1', tour_status: 'completed', tour_version: 1, updated_at: T2 }, { onConflict: 'user_id' });
        expect(parseState(localStorage.getItem(userKey('u1')))).toMatchObject({ status: 'completed' });
    });

    it('erro remoto (tabela inexistente): cai no local, sem lançar e sem insistir', async () => {
        const { client, maybeSingle, upsert } = fakeClient({ error: { code: '42P01' } });
        localStorage.setItem(userKey('u1'), JSON.stringify({ status: 'skipped', version: 1, updatedAt: T1 }));
        const s = createTourStorage({ getClient: () => client });
        expect(await s.load('u1')).toMatchObject({ status: 'skipped' });
        await expect(s.save('u1', { status: 'completed', version: 1 })).resolves.toMatchObject({ status: 'completed' });
        expect(maybeSingle).toHaveBeenCalledTimes(1);
        expect(upsert).not.toHaveBeenCalled();
    });

    it('rede lançando exceção também cai no local', async () => {
        const client = { from: () => { throw new Error('rede'); } };
        const s = createTourStorage({ getClient: () => client });
        expect(await s.load('u1')).toBeNull();
        await expect(s.save('u1', { status: 'skipped', version: 1 })).resolves.toBeTruthy();
    });

    it('sem cliente configurado usa só o local', async () => {
        const s = createTourStorage({ getClient: () => null });
        await s.save('u1', { status: 'completed', version: 1 });
        expect(await s.load('u1')).toMatchObject({ status: 'completed' });
    });

    it('migra o estado de visitante quando o servidor está vazio', async () => {
        localStorage.setItem(GUEST_KEY, JSON.stringify({ status: 'completed', version: 1, updatedAt: T1 }));
        const { client, upsert } = fakeClient({ row: null });
        const s = createTourStorage({ getClient: () => client });
        expect(await s.load('u1')).toMatchObject({ status: 'completed', version: 1 });
        expect(upsert).toHaveBeenCalledTimes(1);
        expect(upsert.mock.calls[0][0]).toMatchObject({ user_id: 'u1', tour_status: 'completed', tour_version: 1 });
    });

    it('não migra nada se o visitante nunca viu e o servidor está vazio', async () => {
        const { client, upsert } = fakeClient({ row: null });
        expect(await createTourStorage({ getClient: () => client }).load('u1')).toBeNull();
        expect(upsert).not.toHaveBeenCalled();
    });

    it('conflito: vale o mais recente (local mais novo sobe para o servidor)', async () => {
        localStorage.setItem(userKey('u1'), JSON.stringify({ status: 'completed', version: 2, updatedAt: T2 }));
        const { client, upsert } = fakeClient({ row: remoteRow('skipped', 1, T1) });
        const s = createTourStorage({ getClient: () => client });
        expect(await s.load('u1')).toMatchObject({ status: 'completed', version: 2 });
        expect(upsert).toHaveBeenCalledTimes(1);
    });

    it('servidor mais novo vence o cache', async () => {
        localStorage.setItem(userKey('u1'), JSON.stringify({ status: 'skipped', version: 1, updatedAt: T1 }));
        const { client, upsert } = fakeClient({ row: remoteRow('completed', 2, T2) });
        expect(await createTourStorage({ getClient: () => client }).load('u1')).toMatchObject({ status: 'completed', version: 2 });
        expect(upsert).not.toHaveBeenCalled();
    });

    it('usuários diferentes no mesmo navegador não herdam o cache um do outro', async () => {
        const s = createTourStorage({ getClient: () => null });
        await s.save('u1', { status: 'completed', version: 1 });
        expect(await s.load('u2')).toBeNull();
    });
});
