import { state } from './state.js';
import { showPage } from './ui.js';
import { getClient, isConfigured } from '../shared/auth/client.js';
import { getSession, onAuthChange, signOut } from '../shared/auth/session.js';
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

function setAuthControls() {
    const email = state.auth.user?.email || '';
    const loggedIn = Boolean(state.auth.user);
    for (const suffix of ['', '-mobile']) {
        const label = document.getElementById(`auth-user-label${suffix}`);
        const loginBtn = document.getElementById(`auth-login-btn${suffix}`);
        const logoutBtn = document.getElementById(`auth-logout-btn${suffix}`);
        if (label) label.textContent = email;
        if (loginBtn) loginBtn.style.display = loggedIn ? 'none' : 'inline-flex';
        if (logoutBtn) logoutBtn.style.display = loggedIn ? 'inline-flex' : 'none';
    }
}

function applySession(session) {
    state.auth.session = session || null;
    state.auth.user = session?.user || null;
    setAuthControls();
    window.dispatchEvent(new CustomEvent('auth:changed', { detail: { user: state.auth.user } }));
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

export async function initAuth() {
    if (!isConfigured()) {
        console.error('[auth] Supabase não configurado (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).');
        authReadyResolve?.();
        setAuthControls();
        return null;
    }

    applySession(await getSession());

    onAuthChange((event, user) => {
        const hadUser = Boolean(state.auth.user);
        state.auth.user = user;
        state.auth.session = user ? { user } : null;
        setAuthControls();
        window.dispatchEvent(new CustomEvent('auth:changed', { detail: { user } }));

        // Sessão encerrada fora do botão "Sair" (refresh falhou, outra aba): pede novo login.
        if (event === 'SIGNED_OUT' && hadUser && !loggingOut) {
            goToLogin(state.currentPage, { reason: 'expired' });
        }
    });

    authReadyResolve?.();

    // Voltou do /login querendo abrir uma página específica.
    const page = consumeAfterLoginPage();
    if (page && state.auth.user) showPage(page);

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

export function wireAuthUI() {
    for (const suffix of ['', '-mobile']) {
        document.getElementById(`auth-login-btn${suffix}`)?.addEventListener('click', () => goToLogin(state.currentPage));
        document.getElementById(`auth-logout-btn${suffix}`)?.addEventListener('click', async () => {
            if (loggingOut) return;
            loggingOut = true;
            await signOut();
            // Recarrega na landing: zera todo o estado em memória (dados, polling, cache do usuário).
            location.replace('/');
        });
    }

    // Compatibilidade com links antigos da landing: /dashboard/?auth=login|signup
    const intent = String(new URLSearchParams(location.search).get('auth') || '').toLowerCase();
    if (['signup', 'criar', 'register'].includes(intent)) goToLogin('dashboard', { mode: 'signup' });
    else if (['login', 'entrar', 'signin'].includes(intent)) goToLogin('dashboard');

    setAuthControls();
}
