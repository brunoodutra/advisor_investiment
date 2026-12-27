/**
 * Estado do tour: { status: 'completed'|'skipped', version, updatedAt }.
 * Visitante: só localStorage ('cdp.tour.v1'). Logado: public.user_preferences (RLS, upsert) com
 * localStorage por usuário como cache/fallback. Qualquer falha remota cai no local, sem erro na tela.
 */
export const GUEST_KEY = 'cdp.tour.v1';
export const userKey = (userId) => `${GUEST_KEY}:${userId}`;
const TABLE = 'user_preferences';
const STATUSES = ['completed', 'skipped'];
const REMOTE_TIMEOUT_MS = 3000;

export function parseState(raw) {
    if (!raw) return null;
    try {
        const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (!data || !STATUSES.includes(data.status)) return null;
        const version = Number(data.version);
        if (!Number.isInteger(version) || version < 0) return null;
        const time = Date.parse(data.updatedAt);
        return { status: data.status, version, updatedAt: Number.isNaN(time) ? null : new Date(time).toISOString() };
    } catch {
        return null; // JSON corrompido
    }
}

const ts = (s) => (s?.updatedAt ? Date.parse(s.updatedAt) : 0);
const newest = (a, b) => (!a ? b : !b ? a : ts(b) > ts(a) ? b : a);

function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

/**
 * @param {{getClient?: () => any, storage?: Storage|null, now?: () => Date}} [deps]
 */
export function createTourStorage({ getClient = () => null, storage, now = () => new Date() } = {}) {
    const store = () => {
        try {
            return storage ?? globalThis.localStorage ?? null;
        } catch {
            return null;
        }
    };
    let remoteDown = false; // tabela ausente/erro: não insiste nesta sessão

    const readLocal = (key) => {
        try {
            return parseState(store()?.getItem(key));
        } catch {
            return null;
        }
    };
    const writeLocal = (key, state) => {
        try {
            store()?.setItem(key, JSON.stringify(state));
        } catch {
            /* sem armazenamento: segue em memória */
        }
    };

    async function readRemote(userId) {
        const client = getClient();
        if (!client || remoteDown) return { ok: false, state: null };
        try {
            const { data, error } = await withTimeout(
                client.from(TABLE).select('tour_status, tour_version, updated_at').eq('user_id', userId).maybeSingle(),
                REMOTE_TIMEOUT_MS
            );
            if (error) {
                remoteDown = true;
                return { ok: false, state: null };
            }
            return { ok: true, state: data ? parseState({ status: data.tour_status, version: data.tour_version, updatedAt: data.updated_at }) : null };
        } catch {
            return { ok: false, state: null };
        }
    }

    async function writeRemote(userId, state) {
        const client = getClient();
        if (!client || remoteDown) return false;
        try {
            const { error } = await withTimeout(
                client.from(TABLE).upsert(
                    { user_id: userId, tour_status: state.status, tour_version: state.version, updated_at: state.updatedAt },
                    { onConflict: 'user_id' }
                ),
                REMOTE_TIMEOUT_MS
            );
            if (error) {
                remoteDown = true;
                return false;
            }
            return true;
        } catch {
            return false;
        }
    }

    return {
        /** Estado salvo (ou null = nunca viu). Logado: servidor + cache; migra o estado de visitante se o servidor está vazio. */
        async load(userId) {
            const guest = readLocal(GUEST_KEY);
            if (!userId) return guest;
            const cached = readLocal(userKey(userId));
            const remote = await readRemote(userId);
            if (remote.ok) {
                const best = newest(remote.state, cached);
                // O local é mais novo (gravação que não subiu antes) ou só existe o de visitante: sobe para o servidor.
                const toPush = !remote.state ? newest(cached, guest) : best !== remote.state ? best : null;
                if (toPush) {
                    writeLocal(userKey(userId), toPush);
                    await writeRemote(userId, toPush);
                    return toPush;
                }
                if (best) writeLocal(userKey(userId), best);
                return best;
            }
            return cached ?? guest; // remoto indisponível
        },

        /** Grava local na hora e tenta o servidor. */
        async save(userId, { status, version }) {
            const state = { status, version, updatedAt: now().toISOString() };
            writeLocal(userId ? userKey(userId) : GUEST_KEY, state);
            if (userId) await writeRemote(userId, state);
            return state;
        },

        /** Só testes/suporte. */
        resetLocal(userId) {
            try {
                store()?.removeItem(userId ? userKey(userId) : GUEST_KEY);
            } catch {
                /* ignore */
            }
        }
    };
}
