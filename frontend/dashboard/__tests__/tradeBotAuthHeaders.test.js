// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { state } from '../state.js';
import { tradeBotAuthHeaders } from '../api.js';

beforeEach(() => {
    localStorage.clear();
    state.auth.session = null;
});

describe('tradeBotAuthHeaders', () => {
    it('sem sessão nem token: só Accept', () => {
        expect(tradeBotAuthHeaders()).toEqual({ Accept: 'application/json' });
    });
    it('com sessão Supabase envia Authorization: Bearer <access_token>', () => {
        state.auth.session = { access_token: 'jwt.abc.def', user: { id: 'u1' } };
        expect(tradeBotAuthHeaders({ 'Content-Type': 'application/json' })).toMatchObject({
            Authorization: 'Bearer jwt.abc.def',
            'Content-Type': 'application/json'
        });
    });
    it('mantém o token manual como alternativa (e envia os dois quando ambos existem)', () => {
        localStorage.setItem('TRADE_BOT_API_TOKEN', 'manual');
        expect(tradeBotAuthHeaders()['X-Trade-Bot-Token']).toBe('manual');
        expect(tradeBotAuthHeaders().Authorization).toBeUndefined();
        state.auth.session = { access_token: 'jwt' };
        const h = tradeBotAuthHeaders();
        expect(h['X-Trade-Bot-Token']).toBe('manual');
        expect(h.Authorization).toBe('Bearer jwt');
    });
});
