import { createClient } from '@supabase/supabase-js';

/** @returns {{url: string, anonKey: string}} */
export function readConfig() {
    return {
        url: String(import.meta.env.VITE_SUPABASE_URL || '').trim(),
        anonKey: String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
    };
}

export function isConfigured() {
    const { url, anonKey } = readConfig();
    return Boolean(url && anonKey) && !anonKey.startsWith('sb_secret_');
}

let client = null;

/** Cliente Supabase único (PKCE, sessão persistida). Retorna null se não configurado. */
export function getClient() {
    if (client) return client;
    if (!isConfigured()) return null;
    const { url, anonKey } = readConfig();
    client = createClient(url, anonKey, {
        auth: {
            flowType: 'pkce',
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    });
    return client;
}

/** Somente testes. */
export function __setClientForTests(next) {
    client = next;
}
