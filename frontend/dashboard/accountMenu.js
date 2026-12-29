/**
 * Menu da conta (desktop) e entradas de conta (também usadas pela folha "Mais" do celular).
 * Disclosure acessível: botão com aria-expanded + lista de botões; setas, Home/End e Esc.
 * Texto vindo de fora (e-mail) entra só por textContent.
 */
import { syncThemeControls } from './theme.js';
import { FEATURES } from './features.js';

export const ACCOUNT_ENTRIES = Object.freeze([
    { id: 'settings', label: 'Configurações', icon: 'fa-cog', action: 'settings' },
    { id: 'theme', label: 'Tema escuro', icon: 'fa-moon', action: 'theme', toggle: true },
    { id: 'tour', label: 'Ver o tour de novo', icon: 'fa-route', action: 'tour' },
    { id: 'site', label: 'Site', icon: 'fa-arrow-up-right-from-square', action: 'site', href: '/' },
    { id: 'logout', label: 'Sair', icon: 'fa-sign-out-alt', action: 'logout', needs: 'user' }
]);

export const GUEST_ACTIONS = Object.freeze([
    { id: 'login', label: 'Entrar', icon: 'fa-sign-in-alt', action: 'login' },
    { id: 'signup', label: 'Criar conta', icon: 'fa-user-plus', action: 'signup', primary: true }
]);

const PLAN_LABELS = { free: 'Gratuito', premium: 'Premium', owner: 'Owner' };
export const planLabel = (plan) => PLAN_LABELS[plan] || PLAN_LABELS.free;

export function accountInitial(user) {
    const ch = String(user?.email || '?').trim().charAt(0);
    return (ch || '?').toUpperCase();
}

/** @param {{user?: any}} ctx */
export function getAccountEntries(ctx = {}) {
    return ACCOUNT_ENTRIES.filter((e) => (e.needs !== 'user' || ctx.user) && (e.id !== 'theme' || FEATURES.lightTheme));
}

export function h(tag, { cls, text, attrs } = {}, children = []) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    children.forEach((c) => node.appendChild(c));
    return node;
}

const icon = (name) => h('i', { cls: `fas ${name}`, attrs: { 'aria-hidden': 'true' } });

/** Botão (ou link, para "Site") de uma entrada de conta. */
export function createEntryElement(entry, cls = 'menu-item') {
    const node = entry.href
        ? h('a', { cls, attrs: { href: entry.href, 'data-action': entry.action } })
        : h('button', { cls, attrs: { type: 'button', 'data-action': entry.action } });
    if (entry.toggle) node.setAttribute('data-theme-toggle', '');
    node.appendChild(icon(entry.icon));
    node.appendChild(h('span', { text: entry.label }));
    return node;
}

export function createGuestButton(entry, cls = 'shell-btn') {
    const node = h('button', { cls: `${cls}${entry.primary ? ' shell-btn--primary' : ''}`, attrs: { type: 'button', 'data-action': entry.action } });
    node.appendChild(icon(entry.icon));
    node.appendChild(h('span', { text: entry.label }));
    return node;
}

/**
 * Desenha o slot de conta do cabeçalho (desktop).
 * @param {HTMLElement} slot
 * @param {{user?: any, plan?: string, ready?: boolean}} ctx
 * @param {(action: string) => void} onAction
 */
export function renderAccountMenu(slot, ctx, onAction) {
    slot.textContent = '';
    if (!ctx.ready) return; // antes da sessão resolver: espaço neutro, sem piscar "Entrar"

    const loggedIn = Boolean(ctx.user);
    if (!loggedIn) GUEST_ACTIONS.forEach((g) => slot.appendChild(createGuestButton(g)));

    const trigger = h('button', {
        cls: loggedIn ? 'account-trigger account-trigger--avatar' : 'account-trigger',
        attrs: {
            type: 'button',
            id: 'account-menu-btn',
            'aria-haspopup': 'true',
            'aria-expanded': 'false',
            'aria-controls': 'account-menu-panel',
            'aria-label': loggedIn ? 'Menu da conta' : 'Mais opções',
            'data-tour': 'account-menu'
        }
    });
    if (loggedIn) trigger.appendChild(h('span', { text: accountInitial(ctx.user), attrs: { 'aria-hidden': 'true' } }));
    else trigger.appendChild(icon('fa-ellipsis'));

    const panel = h('div', { cls: 'account-panel', attrs: { id: 'account-menu-panel', hidden: '' } });
    if (loggedIn) {
        panel.appendChild(h('div', { cls: 'account-who' }, [
            h('strong', { cls: 'account-who__email', text: ctx.user.email || '' }),
            h('span', { cls: 'plan-chip', text: `Plano: ${planLabel(ctx.plan)}` })
        ]));
    }
    const list = h('div', { cls: 'account-list' });
    getAccountEntries(ctx).forEach((e) => list.appendChild(createEntryElement(e)));
    panel.appendChild(list);
    slot.append(trigger, panel);

    const items = () => [...list.querySelectorAll('button, a')];
    const isOpen = () => !panel.hidden;
    function close({ focus = false } = {}) {
        if (!isOpen()) return;
        panel.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', onOutside, true);
        if (focus) trigger.focus();
    }
    function onOutside(e) {
        if (!panel.isConnected) return document.removeEventListener('pointerdown', onOutside, true);
        if (!slot.contains(e.target)) close();
    }
    function open() {
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        document.addEventListener('pointerdown', onOutside, true);
        syncThemeControls();
        items()[0]?.focus();
    }

    trigger.addEventListener('click', () => (isOpen() ? close({ focus: true }) : open()));
    trigger.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' && !isOpen()) {
            e.preventDefault();
            open();
        }
    });
    panel.addEventListener('keydown', (e) => {
        const list2 = items();
        const i = list2.indexOf(document.activeElement);
        if (e.key === 'Escape') {
            e.preventDefault();
            close({ focus: true });
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            list2[(i + 1) % list2.length].focus();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            list2[(i - 1 + list2.length) % list2.length].focus();
        } else if (e.key === 'Home') {
            e.preventDefault();
            list2[0].focus();
        } else if (e.key === 'End') {
            e.preventDefault();
            list2[list2.length - 1].focus();
        } else if (e.key === 'Tab') {
            close();
        }
    });
    panel.addEventListener('click', (e) => {
        const target = e.target.closest('[data-action]');
        if (!target) return;
        const action = target.dataset.action;
        if (action === 'theme') {
            onAction(action); // o menu fica aberto para ver o efeito
            return;
        }
        close();
        if (action === 'site') return; // link normal
        onAction(action);
    });
    slot.querySelectorAll(':scope > [data-action]').forEach((b) => b.addEventListener('click', () => onAction(b.dataset.action)));
}
