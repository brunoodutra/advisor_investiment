/**
 * Perfil de risco: UMA fonte de verdade (state.settings.profile + state.investmentProfile).
 * Todos os selects [data-risk-select] (header, folha) e o campo do modal de Configurações
 * leem e escrevem por aqui, com os mesmos rótulos em português.
 */
import { state } from './state.js';

export const RISK_PROFILES = Object.freeze([
    { value: 'conservative', label: 'Conservador' },
    { value: 'moderate', label: 'Moderado' },
    { value: 'aggressive', label: 'Agressivo' }
]);

export const SETTINGS_STORAGE_KEY = 'cryptoDashboardSettings';
const listeners = new Set();

export function normalizeProfile(value) {
    return RISK_PROFILES.some((p) => p.value === value) ? value : 'moderate';
}

export function riskProfileLabel(value) {
    return RISK_PROFILES.find((p) => p.value === normalizeProfile(value)).label;
}

/** Preenche as opções de um select (prefix: 'Perfil: ' no chip do header). */
export function fillRiskOptions(select, prefix = '') {
    select.textContent = '';
    for (const p of RISK_PROFILES) {
        const opt = document.createElement('option');
        opt.value = p.value;
        opt.textContent = `${prefix}${p.label}`;
        select.appendChild(opt);
    }
    select.value = normalizeProfile(state.settings.profile);
}

/** Todos os selects de perfil (inclusive o do modal) passam a mostrar o valor atual. */
export function syncRiskSelects(root = document) {
    const value = normalizeProfile(state.settings.profile);
    root.querySelectorAll('[data-risk-select], [data-risk-field]').forEach((sel) => {
        if (sel.value !== value) sel.value = value;
    });
}

/** Chamado depois de aplicar uma mudança (persist: true). Usado para salvar no servidor e atualizar telas. */
export function onRiskProfileChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

/**
 * @param {string} value
 * @param {{persist?: boolean, notify?: boolean}} [opts] persist=false quando o valor já veio salvo (hidratação, modal); notify=false não dispara o refresh das telas
 */
export function setRiskProfile(value, { persist = true, notify = true } = {}) {
    const profile = normalizeProfile(value);
    const changed = state.settings.profile !== profile || state.investmentProfile !== profile;
    state.settings.profile = profile;
    state.investmentProfile = profile;
    syncRiskSelects();
    if (persist) {
        try {
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(state.settings));
        } catch {
            /* sem armazenamento: vale nesta sessão */
        }
    }
    if (changed && notify) listeners.forEach((cb) => cb(profile, { persist }));
    return changed;
}

/** Preenche os selects da página e liga a mudança ao setter único (delegado: serve a folha, recriada a cada render). */
export function initRiskSelects(root = document) {
    root.querySelectorAll('[data-risk-select], [data-risk-field]').forEach((sel) => fillRiskOptions(sel, sel.dataset.riskPrefix || ''));
    root.addEventListener('change', (e) => {
        if (e.target?.matches?.('[data-risk-select]')) setRiskProfile(e.target.value);
    });
}
