// @vitest-environment jsdom
// @vitest-environment-options {"url": "http://app.test/login/"}
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
const body = html.match(/<body>([\s\S]*)<\/body>/)[1];

const actions = {
    signInPassword: vi.fn(),
    signUp: vi.fn(),
    signInGoogle: vi.fn(),
    requestReset: vi.fn(),
    updatePassword: vi.fn(),
    resendConfirmation: vi.fn()
};
const state = { configured: true, session: null, listener: null };

vi.mock('../../shared/auth/actions.js', () => ({ authActions: actions }));
vi.mock('../../shared/auth/client.js', () => ({ isConfigured: () => state.configured }));
vi.mock('../../shared/auth/session.js', () => ({
    getSession: async () => state.session,
    onAuthChange: (cb) => {
        state.listener = cb;
        return () => {};
    }
}));

const replace = vi.fn();
const $ = (id) => document.getElementById(id);
const flush = () => new Promise((r) => setTimeout(r, 0));
const visibleView = () => [...document.querySelectorAll('[data-view]')].find((e) => !e.hidden)?.dataset.view;

async function load(search = '') {
    vi.resetModules();
    document.body.innerHTML = body;
    history.replaceState(null, '', `/login/${search}`);
    Object.defineProperty(window, 'location', {
        configurable: true,
        value: { ...new URL(`http://app.test/login/${search}`), search, hash: '', href: `http://app.test/login/${search}`, pathname: '/login/', replace }
    });
    await import('../login.js');
    await flush();
}

beforeEach(() => {
    Object.values(actions).forEach((f) => f.mockReset());
    replace.mockReset();
    Object.assign(state, { configured: true, session: null, listener: null });
});

describe('/login', () => {
    it('sem configuração mostra "indisponível" e nenhum campo de chaves', async () => {
        state.configured = false;
        await load();
        expect(visibleView()).toBe('unavailable');
        expect(document.querySelector('#supabase-url, #supabase-anon-key')).toBeNull();
    });

    it('senha errada mostra erro pt-BR e um novo envio funciona sem recarregar', async () => {
        actions.signInPassword
            .mockResolvedValueOnce({ ok: false, error: { code: 'invalid_credentials', message: 'E-mail ou senha incorretos.' } })
            .mockResolvedValueOnce({ ok: true, data: {} });
        await load('?next=%2Fdashboard%2F%23%2Fbot');
        expect(visibleView()).toBe('credentials');

        $('login-email').value = 'a@b.co';
        $('login-password').value = 'errada';
        $('form-login').requestSubmit();
        await flush();
        expect($('login-error').hidden).toBe(false);
        expect($('login-error').textContent).toBe('E-mail ou senha incorretos.');
        expect($('login-submit').disabled).toBe(false);
        expect($('login-email').disabled).toBe(false);
        expect(replace).not.toHaveBeenCalled();

        $('login-password').value = 'certa';
        $('form-login').requestSubmit();
        await flush();
        expect(replace).toHaveBeenCalledWith('/dashboard/#/bot');
    });

    it('validação inline impede envio e marca o campo', async () => {
        await load();
        $('login-email').value = 'invalido';
        $('form-login').requestSubmit();
        await flush();
        expect(actions.signInPassword).not.toHaveBeenCalled();
        expect($('login-email').getAttribute('aria-invalid')).toBe('true');
        expect($('login-email-err').textContent).toMatch(/e-mail válido/);
    });

    it('next malicioso é ignorado', async () => {
        actions.signInPassword.mockResolvedValue({ ok: true, data: {} });
        await load('?next=//evil.com');
        $('login-email').value = 'a@b.co';
        $('login-password').value = 'x';
        $('form-login').requestSubmit();
        await flush();
        expect(replace).toHaveBeenCalledWith('/dashboard/');
    });

    it('já logado redireciona direto', async () => {
        state.session = { user: { id: '1' } };
        await load('?next=%2Fdashboard%2F');
        expect(replace).toHaveBeenCalledWith('/dashboard/');
    });

    it('e-mail não confirmado oferece reenvio', async () => {
        actions.signInPassword.mockResolvedValue({ ok: false, error: { code: 'email_not_confirmed', message: 'Confirme seu e-mail' } });
        await load();
        $('login-email').value = 'a@b.co';
        $('login-password').value = 'x';
        $('form-login').requestSubmit();
        await flush();
        expect($('login-resend').hidden).toBe(false);
    });

    it('cadastro exige política de senha e termos', async () => {
        await load('?mode=signup');
        expect($('form-signup').hidden).toBe(false);
        $('signup-name').value = 'Ana';
        $('signup-email').value = 'a@b.co';
        $('signup-password').value = 'fraca';
        $('form-signup').requestSubmit();
        await flush();
        expect(actions.signUp).not.toHaveBeenCalled();
        expect($('signup-password-err').hidden).toBe(false);
        expect($('signup-terms-err').hidden).toBe(false);
    });

    it('cadastro com confirmação de e-mail mostra a tela de verificação', async () => {
        actions.signUp.mockResolvedValue({ ok: true, data: { needsEmailConfirmation: true } });
        await load('?mode=signup');
        $('signup-name').value = 'Ana';
        $('signup-email').value = 'a@b.co';
        $('signup-password').value = 'Abcdef1!';
        $('signup-terms').checked = true;
        $('form-signup').requestSubmit();
        await flush();
        expect(visibleView()).toBe('verify');
        expect($('verify-email').textContent).toBe('a@b.co');
        expect($('verify-resend').disabled).toBe(true); // cooldown
    });

    it('recuperação: mensagem neutra após pedir link', async () => {
        actions.requestReset.mockResolvedValue({ ok: true, data: {} });
        await load();
        $('to-reset').click();
        expect(visibleView()).toBe('reset-request');
        $('reset-email').value = 'a@b.co';
        $('form-reset').requestSubmit();
        await flush();
        expect(visibleView()).toBe('reset-sent');
    });

    it('mode=reset sem sessão mostra link inválido; com sessão mostra nova senha', async () => {
        await load('?mode=reset');
        expect(visibleView()).toBe('reset-invalid');
        state.session = { user: {} };
        await load('?mode=reset');
        expect(visibleView()).toBe('reset-update');
    });

    it('Google: chama a ação com next e mostra erro se falhar', async () => {
        actions.signInGoogle.mockResolvedValue({ ok: false, error: { code: 'provider_disabled', message: 'Entrar com este provedor não está disponível agora.' } });
        await load('?next=%2Fdashboard%2F');
        $('google-btn').click();
        await flush();
        expect(actions.signInGoogle).toHaveBeenCalledWith({ next: '/dashboard/' });
        expect($('login-error').textContent).toMatch(/não está disponível/);
        expect($('google-btn').disabled).toBe(false);
    });

    it('mostrar/ocultar senha alterna o tipo', async () => {
        await load();
        document.querySelector('[data-toggle-password="login-password"]').click();
        expect($('login-password').type).toBe('text');
        document.querySelector('[data-toggle-password="login-password"]').click();
        expect($('login-password').type).toBe('password');
    });

    it('SIGNED_IN fora de recuperação redireciona sem recarregar', async () => {
        await load('?next=%2Fdashboard%2F');
        state.listener('SIGNED_IN', { id: '1' });
        expect(replace).toHaveBeenCalledWith('/dashboard/');
    });
});
