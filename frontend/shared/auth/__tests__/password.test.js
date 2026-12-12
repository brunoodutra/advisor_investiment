import { describe, it, expect } from 'vitest';
import { validatePassword, isValidEmail } from '../password.js';

describe('validatePassword', () => {
    it('aceita senha forte', () => {
        expect(validatePassword('Abcdef1!').valid).toBe(true);
    });
    it.each([
        ['curta', 'Ab1!'],
        ['sem maiúscula', 'abcdef1!'],
        ['sem minúscula', 'ABCDEF1!'],
        ['sem número', 'Abcdefg!'],
        ['sem símbolo', 'Abcdefg1']
    ])('rejeita %s', (_, pwd) => {
        expect(validatePassword(pwd).valid).toBe(false);
    });
    it('indica qual regra falhou', () => {
        const r = validatePassword('abcdefgh');
        expect(r.rules.filter((x) => !x.ok).map((x) => x.id)).toEqual(['upper', 'digit', 'symbol']);
    });
    it('lida com entrada não-string', () => {
        expect(validatePassword(undefined).valid).toBe(false);
    });
    it('aceita acentos e espaço não conta como símbolo', () => {
        expect(validatePassword('Ação1234').valid).toBe(false);
        expect(validatePassword('Ação123!').valid).toBe(true);
    });
});

describe('isValidEmail', () => {
    it('valida formato básico', () => {
        expect(isValidEmail('a@b.co')).toBe(true);
        expect(isValidEmail('a@b')).toBe(false);
        expect(isValidEmail('a b@c.com')).toBe(false);
        expect(isValidEmail('')).toBe(false);
    });
});
