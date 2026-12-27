import { state } from './state.js';
import { showPage } from './ui.js';
import { getClient, isConfigured } from '../shared/auth/client.js';
import { getSession, onAuthChange, signOut } from '../shared/auth/session.js';
import { DEFAULT_PLAN, clearPlanCache, getCachedPlan, loadPlan } from '../shared/auth/plan.js';
import { consumeAfterLoginPage, goToLogin } from './authRedirect.js';

export { goToLogin };

let authReadyResolve = null;
const authReady = new Promise((resolve) => {
    authReadyResolve = resolve;
});
let loggingOut = false;

// Chaves antigas do painel de configuração removido (config agora vem do build).
try {
    localStorage.removeItem('SUPABASE_URL');
    localStorage.removeItem('SUPABASE_ANON_KEY');
} catch {
    /* ignore */
}

function emitAuthChanged() {
    window.dispatchEvent(new CustomEvent('auth:changed', { detail: { user: state.auth.user } }));
}

function setPlan(plan) {
    if (state.auth.plan === plan) return;
    state.auth.plan = plan;
    // Evento próprio: só menu e card do bot reagem; não refaz os fetches do auth:changed.
    window.dispatchEvent(new CustomEvent('plan:changed', { detail: { plan } }));
}

/** Busca o plano da conta atual sem bloquear a tela; descarta a resposta se a conta mudou no meio. */
async function syncPlan(user) {
    const userId = user?.id;
    if (!userId) return setPlan(DEFAULT_PLAN);
    const plan = await loadPlan(getClient(), userId);
    if (state.auth.user?.id !== userId) return;
    setPlan(plan);
}

function applySession(session) {
    const prevId = state.auth.user?.id;
    state.auth.session = session || null;
    state.auth.user = session?.user || null;
    if (prevId !== state.auth.user?.id) {
        state.auth.plan = state.auth.user ? (getCachedPlan(state.auth.user.id) ?? DEFAULT_PLAN) : DEFAULT_PLAN;
    }
    emitAuthChanged();
}

/** Cliente Supabase compartilhado (null se não configurado). */
export function getSupabaseClient() {
    return getClient();
}

export function isLoggedIn() {
    return Boolean(state.auth.user);
}

export async function ensureAuthReady() {
    await authReady;
}

/**
 * @param {{onResumePage?: (page: string) => void}} [opts] abre a página pedida antes do login
 */
export async function initAuth({ onResumePage = showPage } = {}) {
    if (!isConfigured()) {
        console.error('[auth] Supabase não configurado (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
        authReadyResolve?.();
        return null;
    }

    applySession(await getSession());
    // O plano entra antes do primeiro desenho do menu (limite curto: se a rede demorar, chega por plan:changed).
    if (state.auth.user) {
        await Promise.race([syncPlan(state.auth.user), new Promise((resolve) => setTimeout(resolve, 2000))]);
    }

    onAuthChange((event, user, session) => {
        const hadUser = Boolean(state.auth.user);
        const prevId = state.auth.user?.id;
        state.auth.user = user;
        state.auth.session = session || null; // sessão inteira: o access_token vai no Authorization da API
        if (!user) {
            clearPlanCache();
            state.auth.plan = DEFAULT_PLAN;
        } else if (prevId !== user.id) {
            state.auth.plan = getCachedPlan(user.id) ?? DEFAULT_PLAN;
        }
        emitAuthChanged();
        // Fora do callback: consulta ao Supabase dentro do onAuthStateChange pode travar o cliente.
        if (user) setTimeout(() => void syncPlan(user), 0);

        // Sessão encerrada fora do botão "Sair" (refresh falhou, outra aba): pede novo login.
        if (event === 'SIGNED_OUT' && hadUser && !loggingOut) {
            goToLogin(state.currentPage, { reason: 'expired' });
        }
    });

    authReadyResolve?.();

    // Voltou do /login querendo abrir uma página específica.
    const page = consumeAfterLoginPage();
    if (page && state.auth.user) onResumePage(page);

    return getClient();
}

/** Abre `page` se logado; senão manda para /login e volta aqui depois. */
export async function requireAuthThenNavigate(page) {
    await ensureAuthReady();
    if (isLoggedIn()) {
        showPage(page);
        return true;
    }
    goToLogin(page);
    return false;
}

export function login(mode) {
    goToLogin(state.currentPage, mode ? { mode } : {});
}

export async function logout() {
    if (loggingOut) return;
    loggingOut = true;
    clearPlanCache();
    state.auth.plan = DEFAULT_PLAN;
    await signOut();
    // Recarrega na landing: zera todo o estado em memória (dados, polling, cache do usuário).
    location.replace('/');
}

export function wireAuthUI() {
    // Compatibilidade com links antigos da landing: /dashboard/?auth=login|signup
    const intent = String(new URLSearchParams(location.search).get('auth') || '').toLowerCase();
    if (['signup', 'criar', 'register'].includes(intent)) goToLogin('dashboard', { mode: 'signup' });
    else if (['login', 'entrar', 'signin'].includes(intent)) goToLogin('dashboard');
}
