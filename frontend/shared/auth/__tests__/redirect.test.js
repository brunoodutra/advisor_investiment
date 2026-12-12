import { describe, it, expect } from 'vitest';
import { safeNext, buildLoginUrl, rememberNext, consumeRememberedNext } from '../redirect.js';

describe('safeNext', () => {
    it('aceita caminhos internos com query e hash', () => {
        expect(safeNext('/dashboard/#/bot')).toBe('/dashboard/#/bot');
        expect(safeNext('/dashboard/?a=1')).toBe('/dashboard/?a=1');
    });
    it.each([
        'https://evil.com',
        '//evil.com',
        '///evil.com',
        '/\\evil.com',
        '\\\\evil.com',
        'javascript:alert(1)',
        'evil.com',
        '/foo\nbar',
        '/..//evil.com',
        '/a/..//evil.com',
        '/./\t/evil.com',
        undefined,
        null,
        42,
        ''
    ])('rejeita %p', (raw) => {
        const out = safeNext(raw);
        expect(out).toBe('/dashboard/');
    });
    it('caminho com %0d%0a continua interno (um único /)', () => {
        const out = safeNext('/%0d%0a//evil.com');
        expect(out.startsWith('//')).toBe(false);
        expect(out.startsWith('/')).toBe(true);
    });
    it('não volta para /login (evita laço)', () => {
        expect(safeNext('/login?next=/dashboard/')).toBe('/dashboard/');
    });
    it('usa o fallback informado', () => {
        expect(safeNext('//x.com', '')).toBe('');
    });
});

describe('buildLoginUrl', () => {
    it('inclui next válido', () => {
        expect(buildLoginUrl('/dashboard/#/bot')).toBe('/login?next=%2Fdashboard%2F%23%2Fbot');
    });
    it('descarta next inválido', () => {
        expect(buildLoginUrl('//evil.com')).toBe('/login');
    });
    it('suporta mode e reason', () => {
        expect(buildLoginUrl(undefined, { mode: 'signup', reason: 'expired' })).toBe('/login?mode=signup&reason=expired');
    });
});

describe('rememberNext', () => {
    const mem = () => {
        const m = new Map();
        return { setItem: (k, v) => m.set(k, v), getItem: (k) => m.get(k) ?? null, removeItem: (k) => m.delete(k) };
    };
    it('guarda e consome uma vez', () => {
        const s = mem();
        rememberNext('/dashboard/#/bot', s);
        expect(consumeRememberedNext(s)).toBe('/dashboard/#/bot');
        expect(consumeRememberedNext(s)).toBeNull();
    });
    it('sanitiza o valor guardado', () => {
        const s = mem();
        rememberNext('//evil.com', s);
        expect(consumeRememberedNext(s)).toBe('/dashboard/');
    });
});
