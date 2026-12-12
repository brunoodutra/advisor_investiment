import { describe, it, expect } from 'vitest';
import { mapAuthError } from '../errors.js';

describe('mapAuthError', () => {
    it.each([
        ['invalid_credentials', 'E-mail ou senha incorretos.'],
        ['email_not_confirmed', /Confirme seu e-mail/],
        ['user_already_exists', /Já existe uma conta/],
        ['weak_password', /Senha fraca/],
        ['over_request_rate_limit', /Muitas tentativas/],
        ['over_email_send_rate_limit', /e-mail há pouco/],
        ['provider_disabled', /não está disponível/],
        ['otp_expired', /expirou/]
    ])('mapeia %s', (code, expected) => {
        const out = mapAuthError({ code, message: 'Raw english message' });
        expect(out.code).toBe(code);
        typeof expected === 'string' ? expect(out.message).toBe(expected) : expect(out.message).toMatch(expected);
        expect(out.message).not.toMatch(/Raw english/);
    });

    it('não depende do texto da mensagem', () => {
        expect(mapAuthError({ code: 'invalid_credentials', message: 'qualquer' }).message).toBe('E-mail ou senha incorretos.');
    });

    it('detecta erro de rede do supabase-js', () => {
        expect(mapAuthError({ name: 'AuthRetryableFetchError', status: 0, message: 'x' }).code).toBe('network');
        expect(mapAuthError(new TypeError('Failed to fetch')).code).toBe('network');
    });

    it('trata timeout e não configurado', () => {
        expect(mapAuthError({ code: 'timeout' }).recoverable).toBe(true);
        const nc = mapAuthError({ code: 'not_configured' });
        expect(nc.recoverable).toBe(false);
        expect(nc.message).toBe('Login indisponível no momento.');
    });

    it('429 e 5xx sem código', () => {
        expect(mapAuthError({ status: 429 }).code).toBe('over_request_rate_limit');
        expect(mapAuthError({ status: 503 }).code).toBe('server_error');
    });

    it('erro desconhecido nunca vaza texto cru', () => {
        const out = mapAuthError({ code: 'brand_new_code', message: 'Something odd' });
        expect(out.message).toBe('Algo deu errado. Tente de novo em instantes.');
        expect(mapAuthError(null).code).toBe('unknown');
    });
});
