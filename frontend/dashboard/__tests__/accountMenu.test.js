import { describe, expect, it } from 'vitest';
import { getAccountEntries } from '../accountMenu.js';

describe('menu da conta', () => {
    it('esconde o tema enquanto não existe tema claro', () => {
        expect(getAccountEntries({ user: { email: 'a@b.c' } }).map((e) => e.id)).not.toContain('theme');
    });
    it('visitante não vê Sair', () => {
        expect(getAccountEntries({}).map((e) => e.id)).not.toContain('logout');
    });
});
