import { describe, it, expect, vi } from 'vitest';
import { createAuthActions } from '../actions.js';

const ORIGIN = 'https://app.test';
function make(auth, opts = {}) {
    return createAuthActions({ getClient: () => ({ auth }), origin: () => ORIGIN, timeoutMs: 50, ...opts });
}

describe('createAuthActions', () => {
    it('signInPassword: sucesso', async () => {
        const auth = { signInWithPassword: vi.fn().mockResolvedValue({ data: { session: { s: 1 } }, error: null }) };
        const r = await make(auth).signInPassword({ email: ' a@b.co ', password: 'x' });
        expect(r.ok).toBe(true);
        expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'x' });
    });

    it('signInPassword: credencial inválida vira mensagem pt-BR e não lança', async () => {
        const auth = { signInWithPassword: vi.fn().mockResolvedValue({ data: {}, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } }) };
        const r = await make(auth).signInPassword({ email: 'a@b.co', password: 'x' });
        expect(r).toEqual({ ok: false, error: expect.objectContaining({ code: 'invalid_credentials', message: 'E-mail ou senha incorretos.' }) });
    });

    it('retry após falha funciona (sem estado preso)', async () => {
        const auth = {
            signInWithPassword: vi
                .fn()
                .mockResolvedValueOnce({ data: {}, error: { code: 'invalid_credentials' } })
                .mockResolvedValueOnce({ data: { session: {} }, error: null })
        };
        const a = make(auth);
        expect((await a.signInPassword({ email: 'a@b.co', password: 'x' })).ok).toBe(false);
        expect((await a.signInPassword({ email: 'a@b.co', password: 'y' })).ok).toBe(true);
    });

    it('timeout', async () => {
        const auth = { signInWithPassword: vi.fn(() => new Promise(() => {})) };
        const r = await make(auth).signInPassword({ email: 'a@b.co', password: 'x' });
        expect(r.ok).toBe(false);
        expect(r.error.code).toBe('timeout');
    });

    it('rede: exceção do fetch vira erro mapeado', async () => {
        const auth = { signInWithPassword: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) };
        const r = await make(auth).signInPassword({ email: 'a@b.co', password: 'x' });
        expect(r.error.code).toBe('network');
    });

    it('sem cliente configurado', async () => {
        const r = await createAuthActions({ getClient: () => null }).signInPassword({ email: 'a@b.co', password: 'x' });
        expect(r.error.code).toBe('not_configured');
    });

    it('signUp: e-mail já cadastrado (identities vazio) vira erro', async () => {
        const auth = { signUp: vi.fn().mockResolvedValue({ data: { user: { identities: [] }, session: null }, error: null }) };
        const r = await make(auth).signUp({ email: 'a@b.co', password: 'Abcdef1!' });
        expect(r.ok).toBe(false);
        expect(r.error.code).toBe('user_already_exists');
    });

    it('signUp: sem sessão indica confirmação de e-mail; redirect usa next seguro', async () => {
        const auth = { signUp: vi.fn().mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null }) };
        const r = await make(auth).signUp({ email: 'a@b.co', password: 'Abcdef1!', name: ' Ana ', next: '//evil.com' });
        expect(r.ok).toBe(true);
        expect(r.data.needsEmailConfirmation).toBe(true);
        const arg = auth.signUp.mock.calls[0][0];
        expect(arg.options.emailRedirectTo).toBe(`${ORIGIN}/login?next=${encodeURIComponent('/dashboard/')}`);
        expect(arg.options.data).toEqual({ full_name: 'Ana' });
    });

    it('signInGoogle: redirectTo volta para /login com next saneado', async () => {
        const auth = { signInWithOAuth: vi.fn().mockResolvedValue({ data: {}, error: null }) };
        const store = new Map();
        vi.stubGlobal('sessionStorage', { setItem: (k, v) => store.set(k, v), getItem: (k) => store.get(k) ?? null, removeItem: (k) => store.delete(k) });
        await make(auth).signInGoogle({ next: '/dashboard/#/bot' });
        expect(auth.signInWithOAuth).toHaveBeenCalledWith({
            provider: 'google',
            options: { redirectTo: `${ORIGIN}/login?next=${encodeURIComponent('/dashboard/#/bot')}` }
        });
        expect(store.get('auth:next')).toBe('/dashboard/#/bot');
        vi.unstubAllGlobals();
    });

    it('requestReset: usa mode=reset', async () => {
        const auth = { resetPasswordForEmail: vi.fn().mockResolvedValue({ data: {}, error: null }) };
        const r = await make(auth).requestReset({ email: 'a@b.co' });
        expect(r.ok).toBe(true);
        expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.co', { redirectTo: `${ORIGIN}/login?mode=reset` });
    });
});
