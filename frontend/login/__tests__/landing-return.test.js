import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function run(search) {
    const location = { search, hash: '', replace: vi.fn() };
    new Function('location', script)(location);
    return location.replace;
}

describe('retorno do login na página inicial', () => {
    it('encaminha o código para /login', () => {
        expect(run('?code=abc')).toHaveBeenCalledWith('/login?code=abc');
        expect(run('?error=x&error_code=y')).toHaveBeenCalledWith('/login?error=x&error_code=y');
    });

    it('não mexe na visita normal', () => {
        expect(run('')).not.toHaveBeenCalled();
        expect(run('?utm_source=x')).not.toHaveBeenCalled();
    });
});
