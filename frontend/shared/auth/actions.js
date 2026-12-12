import { getClient } from './client.js';
import { mapAuthError, notConfiguredError, timeoutError } from './errors.js';
import { rememberNext, safeNext } from './redirect.js';

const DEFAULT_TIMEOUT_MS = 15000;

/**
 * @template T
 * @typedef {{ok: true, data: T} | {ok: false, error: import('./errors.js').AuthFailure}} Result
 */

function withTimeout(promise, ms) {
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(timeoutError()), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Fábrica injetável (facilita testes). Todas as ações retornam Result, nunca lançam.
 * @param {{getClient?: () => any, timeoutMs?: number, origin?: () => string}} [deps]
 */
export function createAuthActions(deps = {}) {
    const resolveClient = deps.getClient || getClient;
    const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const origin = deps.origin || (() => globalThis.location?.origin || '');

    async function run(fn) {
        try {
            const client = resolveClient();
            if (!client) throw notConfiguredError();
            const { data, error } = await withTimeout(fn(client), timeoutMs);
            if (error) return { ok: false, error: mapAuthError(error) };
            return { ok: true, data };
        } catch (err) {
            return { ok: false, error: mapAuthError(err) };
        }
    }

    return {
        signInPassword: ({ email, password }) =>
            run((c) => c.auth.signInWithPassword({ email: String(email).trim(), password })),

        async signUp({ email, password, name, next }) {
            const result = await run((c) =>
                c.auth.signUp({
                    email: String(email).trim(),
                    password,
                    options: {
                        data: name ? { full_name: String(name).trim() } : undefined,
                        emailRedirectTo: `${origin()}/login?next=${encodeURIComponent(safeNext(next))}`
                    }
                })
            );
            if (!result.ok) return result;

            const { user, session } = result.data || {};
            // Com confirmação ativa, e-mail já cadastrado volta como usuário sem identities.
            if (user && Array.isArray(user.identities) && user.identities.length === 0) {
                return { ok: false, error: mapAuthError({ code: 'user_already_exists' }) };
            }
            return { ok: true, data: { user, session, needsEmailConfirmation: !session } };
        },

        async signInGoogle({ next } = {}) {
            const safe = safeNext(next);
            rememberNext(safe);
            return run((c) =>
                c.auth.signInWithOAuth({
                    provider: 'google',
                    options: { redirectTo: `${origin()}/login?next=${encodeURIComponent(safe)}` }
                })
            );
        },

        // Resposta idêntica exista o e-mail ou não (anti-enumeração); só falhas de rede/limite aparecem.
        requestReset: ({ email }) =>
            run((c) =>
                c.auth.resetPasswordForEmail(String(email).trim(), {
                    redirectTo: `${origin()}/login?mode=reset`
                })
            ),

        updatePassword: ({ password }) => run((c) => c.auth.updateUser({ password })),

        resendConfirmation: ({ email }) =>
            run((c) => c.auth.resend({ type: 'signup', email: String(email).trim() }))
    };
}

export const authActions = createAuthActions();
