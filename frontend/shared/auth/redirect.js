/**
 * Utilitários de redirecionamento seguro para o fluxo de login.
 * `next` vem da URL (controlável por terceiros): só caminhos internos passam.
 */
export const DEFAULT_NEXT = '/dashboard/';
const PROBE_ORIGIN = 'https://probe.invalid';
const NEXT_STORAGE_KEY = 'auth:next';

/**
 * Valida um destino pós-login. Retorna caminho+query+hash interno ou `fallback`.
 * @param {unknown} raw
 * @param {string} [fallback]
 * @returns {string}
 */
export function safeNext(raw, fallback = DEFAULT_NEXT) {
    if (typeof raw !== 'string') return fallback;
    const value = raw.trim();
    if (!value.startsWith('/')) return fallback;
    if (value.startsWith('//') || value.includes('\\')) return fallback;
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;

    let url;
    try {
        url = new URL(value, PROBE_ORIGIN);
    } catch {
        return fallback;
    }
    if (url.origin !== PROBE_ORIGIN) return fallback;
    // Nunca voltar para a própria página de login (evita laço).
    if (url.pathname === '/login' || url.pathname.startsWith('/login/')) return fallback;
    const normalized = `${url.pathname}${url.search}${url.hash}`;
    // A normalização pode produzir '//host' (ex.: '/..//evil.com'): protocolo relativo = open redirect.
    if (normalized.startsWith('//')) return fallback;
    return normalized;
}

/**
 * Monta a URL de login preservando o destino.
 * @param {string} [next]
 * @param {{mode?: 'login'|'signup', reason?: string}} [opts]
 */
export function buildLoginUrl(next, opts = {}) {
    const params = new URLSearchParams();
    const safe = safeNext(next, '');
    if (safe) params.set('next', safe);
    if (opts.mode === 'signup') params.set('mode', 'signup');
    if (opts.reason) params.set('reason', opts.reason);
    const qs = params.toString();
    return qs ? `/login?${qs}` : '/login';
}

/** Guarda `next` para sobreviver ao desvio por provedor OAuth. */
export function rememberNext(next, storage = globalThis.sessionStorage) {
    try {
        storage?.setItem(NEXT_STORAGE_KEY, safeNext(next));
    } catch {
        /* storage indisponível: segue sem persistir */
    }
}

/** Lê e apaga o `next` guardado. */
export function consumeRememberedNext(storage = globalThis.sessionStorage) {
    try {
        const value = storage?.getItem(NEXT_STORAGE_KEY);
        storage?.removeItem(NEXT_STORAGE_KEY);
        return value ? safeNext(value) : null;
    } catch {
        return null;
    }
}
