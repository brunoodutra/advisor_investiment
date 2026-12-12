import { buildLoginUrl } from '../shared/auth/redirect.js';

export const AFTER_LOGIN_PAGE_KEY = 'dashboard:afterLogin';
const DASHBOARD_URL = '/dashboard/';

/**
 * Leva o usuário à página /login e, depois do login, de volta a esta tela.
 * @param {string} [page] página interna do dashboard a reabrir após o login
 * @param {{mode?: 'login'|'signup', reason?: string}} [opts]
 */
export function goToLogin(page, opts = {}) {
    try {
        if (page && page !== 'dashboard') sessionStorage.setItem(AFTER_LOGIN_PAGE_KEY, page);
        else sessionStorage.removeItem(AFTER_LOGIN_PAGE_KEY);
    } catch {
        /* sessionStorage indisponível: volta ao dashboard */
    }
    location.assign(buildLoginUrl(DASHBOARD_URL, opts));
}

/** Lê e apaga a página que o usuário queria abrir antes do login. */
export function consumeAfterLoginPage() {
    try {
        const page = sessionStorage.getItem(AFTER_LOGIN_PAGE_KEY);
        sessionStorage.removeItem(AFTER_LOGIN_PAGE_KEY);
        return page || null;
    } catch {
        return null;
    }
}
