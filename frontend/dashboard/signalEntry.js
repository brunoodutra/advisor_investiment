import { escapeHtml } from './utils.js';

/**
 * Entrada do sinal: preço registrado no momento da recomendação (campo Price de
 * /last_recommendation) e a data/hora dele. Preço ausente ou ≤ 0 => null (nunca o preço atual).
 * @returns {{price:number, when:string}|null}
 */
export function signalEntry(rec) {
    if (!rec || typeof rec !== 'object') return null;
    const raw = rec.Price ?? rec.price;
    if (raw === null || raw === undefined || raw === '') return null;
    const price = Number(raw);
    if (!Number.isFinite(price) || price <= 0) return null;
    return { price, when: formatSignalWhen(rec.Date ?? rec.date, rec.Time ?? rec.time) };
}

/** "2026-12-28" + "14:05:00" => "28/12 14:05". Formatos desconhecidos voltam como vieram. */
export function formatSignalWhen(date, time) {
    const d = String(date ?? '').trim();
    const t = String(time ?? '').trim();
    const dm = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const tm = t.match(/^(\d{1,2}):(\d{2})/);
    const dateText = dm ? `${dm[3]}/${dm[2]}` : d;
    const timeText = tm ? `${tm[1].padStart(2, '0')}:${tm[2]}` : t;
    return [dateText, timeText].filter(Boolean).join(' ');
}

/**
 * Bloco "Entrada (preço do sinal)" para o card e a página do ativo.
 * @param {(n:number)=>string} formatPrice
 */
export function entryBlockHtml(rec, formatPrice, { large = false } = {}) {
    const entry = signalEntry(rec);
    const priceText = entry ? formatPrice(entry.price) : '—';
    const when = entry?.when ? `<div class="text-xs opacity-75">${escapeHtml(entry.when)}</div>` : '';
    return `
        <div class="signal-entry">
            <div class="${large ? 'text-sm' : 'font-medium'} opacity-75">Entrada (preço do sinal)</div>
            <div class="${large ? 'text-2xl' : 'text-lg'} font-bold">${priceText}</div>
            ${when}
        </div>`;
}
