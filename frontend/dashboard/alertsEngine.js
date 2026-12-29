/**
 * Regras puras dos alertas de preço (sem DOM e sem rede): validação, disparo, textos e o
 * laço de checagem com dependências injetadas.
 */

export const CHECK_INTERVAL_MS = 30000;

const usd = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 8 });
export const formatUsd = (n) => `US$ ${usd.format(n)}`;
const OPS = { gte: '≥', lte: '≤' };

/** Preço utilizável: número finito e > 0 (ausente, 0 ou NaN não dispara nada). */
export function validPrice(value) {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
}

export function isActive(alert) {
    return Boolean(alert) && alert.enabled !== false && !!OPS[alert.operator] && validPrice(alert.target_price) !== null;
}

/** Só preço ≥ ou ≤ do alvo, com preço atual válido. */
export function shouldTrigger(alert, price) {
    if (!isActive(alert)) return false;
    const p = validPrice(price);
    if (p === null) return false;
    const target = validPrice(alert.target_price);
    return alert.operator === 'gte' ? p >= target : p <= target;
}

export function triggerMessage(alert, price) {
    return `${alert.crypto_symbol} chegou a ${formatUsd(price)} (alerta: ${OPS[alert.operator]} ${formatUsd(validPrice(alert.target_price))})`;
}

function pad(n) {
    return String(n).padStart(2, '0');
}

export function formatTriggeredAt(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Ativo · Pausado · Disparado em dd/mm hh:mm */
export function statusText(alert) {
    if (alert.enabled !== false) return 'Ativo';
    const when = alert.last_triggered_at ? formatTriggeredAt(alert.last_triggered_at) : '';
    return when ? `Disparado em ${when}` : 'Pausado';
}

export function conditionText(alert) {
    const target = validPrice(alert.target_price);
    return `${alert.crypto_symbol || ''} ${OPS[alert.operator] || alert.operator || ''} ${target === null ? '—' : formatUsd(target)}`;
}

/** Visitante só pode alertar BTC (salvo no navegador). */
export function allowedForGuest(cryptoId) {
    return cryptoId === 'bitcoin';
}

/**
 * Uma rodada de checagem.
 * @param {object} deps
 * @param {object[]} deps.alerts
 * @param {(binanceSymbol:string)=>Promise<number|string|null>} deps.getPrice
 * @param {(cryptoId:string)=>string|undefined} deps.binanceSymbol
 * @param {(alert:object, price:number)=>Promise<boolean>} deps.claim  grava o disparo único; true só se ESTA chamada o gravou
 * @param {(alert:object, price:number)=>void} deps.notify
 * @returns {Promise<number>} quantos alertas dispararam
 */
export async function runCheck({ alerts, getPrice, binanceSymbol, claim, notify }) {
    const active = (alerts || []).filter(isActive);
    if (!active.length) return 0;

    const symbols = [...new Set(active.map((a) => binanceSymbol(a.crypto_id)).filter(Boolean))];
    const prices = new Map();
    await Promise.all(
        symbols.map(async (sym) => {
            try {
                const p = validPrice(await getPrice(sym));
                if (p !== null) prices.set(sym, p);
            } catch {
                /* preço indisponível: ignora nesta rodada */
            }
        })
    );

    let fired = 0;
    for (const alert of active) {
        const price = prices.get(binanceSymbol(alert.crypto_id));
        if (price === undefined || !shouldTrigger(alert, price)) continue;
        let claimed = false;
        try {
            claimed = await claim(alert, price);
        } catch {
            claimed = false;
        }
        if (!claimed) continue;
        fired++;
        notify(alert, price);
    }
    return fired;
}
