/**
 * Cabeçalho do /dash: navegação desktop, barra inferior do celular e folha "Mais".
 * Tudo sai de navItems.js (um array só). Os handlers vêm de fora (script.js), sem importar ui.js.
 */
import { createBottomSheet, getFocusable } from './bottomSheet.js';
import { applyActiveNav, getBarItems, getNavItems, getPrimaryItems, getSheetNavItems } from './navItems.js';
import { GUEST_ACTIONS, createEntryElement, createGuestButton, getAccountEntries, h, planLabel, renderAccountMenu } from './accountMenu.js';
import { fillRiskOptions, syncRiskSelects } from './riskProfile.js';
import { syncThemeControls } from './theme.js';

const icon = (name) => h('i', { cls: `fas ${name}`, attrs: { 'aria-hidden': 'true' } });

function navButton(item, cls) {
    const attrs = { type: 'button', 'data-nav-id': item.id, 'data-tour': item.tour };
    const btn = h('button', { cls, attrs });
    btn.appendChild(icon(item.icon));
    btn.appendChild(h('span', { cls: 'shell-label', text: item.label }));
    if (item.badge) btn.appendChild(h('span', { cls: 'shell-badge', attrs: { 'data-alert-badge': '', hidden: '' } }));
    return btn;
}

/**
 * @param {{
 *  getContext: () => {user?: any, plan?: string, ready?: boolean, page?: string},
 *  onNavigate: (id: string) => void,
 *  onAction: (action: string) => void
 * }} deps
 */
export function createShell({ getContext, onNavigate, onAction }) {
    const $ = (id) => document.getElementById(id);
    const primaryNav = $('primary-nav');
    const headerActions = $('header-actions');
    const accountSlot = $('account-slot');
    const bottomNav = $('bottom-nav');
    const sheetEl = $('more-sheet');
    const panel = $('more-sheet-panel');
    const sheetBody = $('more-sheet-body');
    let alertCount = 0;
    let moreBtn = null;

    const sheet = createBottomSheet({
        sheet: sheetEl,
        panel,
        getOpener: () => moreBtn,
        inertTargets: () => [$('conteudo'), document.querySelector('header.app-header'), bottomNav].filter(Boolean),
        onToggle: (open) => moreBtn?.setAttribute('aria-expanded', open ? 'true' : 'false')
    });

    function applyBadges() {
        document.querySelectorAll('[data-alert-badge]').forEach((badge) => {
            badge.hidden = !alertCount;
            badge.textContent = alertCount ? String(alertCount) : '';
        });
        document.querySelectorAll('[data-nav-id="alerts"]').forEach((btn) => {
            if (alertCount) btn.setAttribute('aria-label', `Alertas, ${alertCount} ${alertCount === 1 ? 'ativo' : 'ativos'}`);
            else btn.removeAttribute('aria-label');
        });
    }

    function renderSheet(ctx) {
        sheetBody.textContent = '';
        const loggedIn = Boolean(ctx.user);
        sheetBody.appendChild(
            loggedIn
                ? h('div', { cls: 'sheet-who' }, [
                    h('strong', { cls: 'account-who__email', text: ctx.user.email || '' }),
                    h('span', { cls: 'plan-chip', text: `Plano: ${planLabel(ctx.plan)}` })
                ])
                : h('div', { cls: 'sheet-who' }, [h('strong', { text: 'Modo demonstração' }), h('span', { cls: 'sheet-muted', text: 'Só o BTC está liberado.' })])
        );
        if (!loggedIn && ctx.ready) {
            const row = h('div', { cls: 'sheet-guest' });
            GUEST_ACTIONS.forEach((g) => row.appendChild(createGuestButton(g, 'sheet-item shell-btn')));
            sheetBody.appendChild(row);
        }
        const items = getSheetNavItems(ctx);
        if (items.length) {
            const list = h('div', { cls: 'sheet-group' });
            items.forEach((item) => list.appendChild(navButton(item, 'sheet-item')));
            sheetBody.appendChild(list);
        }
        const label = h('label', { cls: 'sheet-item sheet-field', attrs: { 'data-tour': 'risk-profile' } }, [h('span', { text: 'Perfil de risco' })]);
        const select = h('select', { cls: 'sheet-select', attrs: { 'data-risk-select': '' } });
        fillRiskOptions(select);
        label.appendChild(select);
        sheetBody.appendChild(label);
        const account = h('div', { cls: 'sheet-group' });
        getAccountEntries(ctx).forEach((e) => account.appendChild(createEntryElement(e, 'sheet-item')));
        sheetBody.appendChild(account);
    }

    function render() {
        const ctx = getContext();
        primaryNav.textContent = '';
        getPrimaryItems(ctx).forEach((item) => primaryNav.appendChild(navButton(item, 'shell-link')));

        headerActions.textContent = '';
        getNavItems(ctx).filter((i) => i.kind === 'action').forEach((item) => headerActions.appendChild(navButton(item, 'shell-btn')));

        renderAccountMenu(accountSlot, ctx, onAction);

        bottomNav.textContent = '';
        getBarItems(ctx).forEach((item) => bottomNav.appendChild(navButton(item, 'bottom-item')));
        moreBtn = h('button', {
            cls: 'bottom-item',
            attrs: { type: 'button', id: 'more-btn', 'aria-haspopup': 'dialog', 'aria-expanded': sheet.isOpen() ? 'true' : 'false', 'aria-controls': 'more-sheet', 'data-tour': 'account-menu' }
        }, [icon('fa-ellipsis'), h('span', { cls: 'shell-label', text: 'Mais' })]);
        bottomNav.appendChild(moreBtn);

        renderSheet(ctx);
        if (sheet.isOpen() && !panel.contains(document.activeElement)) (getFocusable(panel)[0] || panel).focus();

        applyActiveNav(ctx.page || 'dashboard');
        applyBadges();
        syncThemeControls();
        syncRiskSelects();
    }

    // Delegação: o menu é redesenhado quando o plano/sessão chegam.
    function handleClick(e) {
        const nav = e.target.closest('[data-nav-id]');
        if (nav) {
            sheet.close({ restoreFocus: false });
            onNavigate(nav.dataset.navId);
            return;
        }
        const act = e.target.closest('[data-action]');
        if (act && sheet.isOpen() && sheetEl.contains(act)) {
            const action = act.dataset.action;
            if (action === 'theme') return onAction('theme');
            sheet.close({ restoreFocus: action === 'site' });
            if (action !== 'site') onAction(action);
        }
    }
    [primaryNav, headerActions, bottomNav, sheetEl].forEach((n) => n.addEventListener('click', handleClick));

    bottomNav.addEventListener('click', (e) => {
        if (e.target.closest('#more-btn')) sheet.open();
    });
    sheetEl.querySelector('[data-sheet-close]')?.addEventListener('click', () => sheet.close());
    sheetEl.querySelector('.sheet-scrim')?.addEventListener('click', () => sheet.close());
    window.addEventListener('resize', () => {
        if (window.innerWidth >= 1024) sheet.close({ restoreFocus: false });
    });
    window.addEventListener('alerts:count', (e) => {
        alertCount = Number(e.detail?.count) || 0;
        applyBadges();
    });

    return { render, sheet, setPage: (page) => applyActiveNav(page) };
}
