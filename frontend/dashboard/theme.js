/** Tema persistido. O padrão é escuro; o estado fica em localStorage e em aria-pressed. */
export const THEME_KEY = 'cdp:theme';

export function getStoredTheme() {
    try {
        return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
    } catch {
        return 'dark';
    }
}

export function getTheme() {
    return document.body.classList.contains('light-theme') ? 'light' : 'dark';
}

/** Atualiza todos os controles de tema (menu da conta e folha): aria-pressed e ícone. */
export function syncThemeControls() {
    const dark = getTheme() === 'dark';
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
        btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
        const icon = btn.querySelector('i');
        if (icon) icon.className = `fas ${dark ? 'fa-moon' : 'fa-sun'}`;
    });
}

export function applyTheme(theme, { persist = true } = {}) {
    const light = theme === 'light';
    document.body.classList.toggle('light-theme', light);
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    if (persist) {
        try {
            localStorage.setItem(THEME_KEY, light ? 'light' : 'dark');
        } catch {
            /* armazenamento indisponível: vale só nesta sessão */
        }
    }
    syncThemeControls();
}

export function toggleTheme() {
    applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
}

export function initTheme() {
    applyTheme(getStoredTheme(), { persist: false });
}
