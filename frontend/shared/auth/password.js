/** Política de senha (RF12): 8+ caracteres, maiúscula, minúscula, número e símbolo. */
export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULES = [
    { id: 'length', label: `Pelo menos ${PASSWORD_MIN_LENGTH} caracteres`, test: (v) => v.length >= PASSWORD_MIN_LENGTH },
    { id: 'upper', label: 'Uma letra maiúscula', test: (v) => /\p{Lu}/u.test(v) },
    { id: 'lower', label: 'Uma letra minúscula', test: (v) => /\p{Ll}/u.test(v) },
    { id: 'digit', label: 'Um número', test: (v) => /\d/.test(v) },
    { id: 'symbol', label: 'Um símbolo (ex.: ! @ # $)', test: (v) => /[^\p{L}\d\s]/u.test(v) }
];

/**
 * @param {string} password
 * @returns {{valid: boolean, rules: {id: string, label: string, ok: boolean}[]}}
 */
export function validatePassword(password) {
    const value = typeof password === 'string' ? password : '';
    const rules = PASSWORD_RULES.map(({ id, label, test }) => ({ id, label, ok: test(value) }));
    return { valid: rules.every((r) => r.ok), rules };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** @param {string} email */
export function isValidEmail(email) {
    return EMAIL_RE.test(String(email || '').trim());
}
