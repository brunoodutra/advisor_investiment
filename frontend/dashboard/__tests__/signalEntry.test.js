import { describe, expect, it } from 'vitest';
import { entryBlockHtml, formatSignalWhen, signalEntry } from '../signalEntry.js';

describe('signalEntry', () => {
    it('usa Price, Date e Time do sinal', () => {
        expect(signalEntry({ Price: 101234.5, Date: '2026-12-28', Time: '14:05:00' })).toEqual({ price: 101234.5, when: '28/12 14:05' });
        expect(signalEntry({ Price: '2.5' })?.price).toBe(2.5);
    });
    it('preço ausente, 0 ou inválido vira null (nunca o preço atual)', () => {
        for (const Price of [undefined, null, 0, '0', -2, 'x', '']) {
            expect(signalEntry({ Price, Date: '2026-12-28', Time: '10:00' })).toBeNull();
        }
        expect(signalEntry(null)).toBeNull();
    });
    it('data em formato desconhecido volta como veio', () => {
        expect(formatSignalWhen('28/12/2026', '9:30')).toBe('28/12/2026 09:30');
        expect(formatSignalWhen(undefined, undefined)).toBe('');
    });
});

describe('entryBlockHtml', () => {
    const fmt = (n) => `$${n}`;
    it('mostra rótulo, preço e data/hora', () => {
        const html = entryBlockHtml({ Price: 50, Date: '2026-01-02', Time: '03:04' }, fmt);
        expect(html).toContain('Entrada (preço do sinal)');
        expect(html).toContain('$50');
        expect(html).toContain('02/01 03:04');
    });
    it('sem preço mostra —', () => {
        const html = entryBlockHtml({ Price: 0 }, fmt);
        expect(html).toContain('—');
        expect(html).not.toContain('$0');
    });
});
