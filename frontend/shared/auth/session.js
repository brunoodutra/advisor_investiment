import { getClient } from './client.js';

/** @returns {Promise<import('@supabase/supabase-js').Session | null>} */
export async function getSession() {
    const client = getClient();
    if (!client) return null;
    try {
        const { data } = await client.auth.getSession();
        return data?.session ?? null;
    } catch {
        return null;
    }
}

export async function getUser() {
    return (await getSession())?.user ?? null;
}

/**
 * Observa mudanças de sessão. Retorna função para cancelar.
 * @param {(event: string, user: any | null) => void} callback
 */
export function onAuthChange(callback) {
    const client = getClient();
    if (!client) return () => {};
    const { data } = client.auth.onAuthStateChange((event, session) => {
        callback(event, session?.user ?? null);
    });
    return () => data?.subscription?.unsubscribe();
}

export async function signOut() {
    const client = getClient();
    if (!client) return { ok: true };
    try {
        const { error } = await client.auth.signOut();
        return error ? { ok: false, error } : { ok: true };
    } catch (error) {
        return { ok: false, error };
    }
}
