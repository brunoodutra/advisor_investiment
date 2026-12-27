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
 * @param {(event: string, user: any | null, session: any | null) => void} callback
 */
export function onAuthChange(callback) {
    const client = getClient();
    if (!client) return () => {};
    const { data } = client.auth.onAuthStateChange((event, session) => {
        callback(event, session?.user ?? null, session ?? null);
    });
    return () => data?.subscription?.unsubscribe();
}

export async function signOut() {
    const client = getClient();
    if (!client) return { ok: true };
    try {
        const { error } = await client.auth.signOut();
        if (!error) return { ok: true };
        // Sem rede ou token já inválido: encerra ao menos a sessão deste navegador.
        await client.auth.signOut({ scope: 'local' });
        return { ok: true };
    } catch (error) {
        try {
            await client.auth.signOut({ scope: 'local' });
            return { ok: true };
        } catch {
            return { ok: false, error };
        }
    }
}
