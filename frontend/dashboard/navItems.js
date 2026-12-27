/**
 * Fonte única dos itens de navegação. Desktop, barra inferior e folha "Mais" saem DESTE array.
 * Os ids internos são estáveis (o id `dashboard` é o do redirect pós-login; o rótulo é "Mercado").
 * Módulo sem dependência de ui.js: recebe o contexto por parâmetro.
 */
import { FEATURES } from './features.js';
import { canUseTradeBot } from './tradebot/access.js';

/**
 * kind: 'nav' abre uma página; 'action' dispara uma ação (ex.: chat).
 * bar: aparece na barra inferior do celular (senão vai para a folha "Mais").
 * pages: páginas internas (showPage) que deixam este item ativo.
 */
export const NAV_ITEMS = Object.freeze([
    { id: 'dashboard', kind: 'nav', label: 'Mercado', icon: 'fa-chart-line', pages: ['dashboard', 'crypto'], tour: 'nav-mercado', bar: true },
    { id: 'market-exit', kind: 'nav', label: 'Market Exit', icon: 'fa-gauge-high', pages: ['market-exit'], tour: 'nav-market-exit', bar: true },
    { id: 'alerts', kind: 'nav', label: 'Alertas', icon: 'fa-bell', pages: ['alerts'], tour: 'nav-alertas', bar: true, badge: true },
    { id: 'trade-bot', kind: 'nav', label: 'Trade Bot', icon: 'fa-robot', pages: ['trade-bot'], tour: 'nav-trade-bot', bar: false, requires: 'tradebot' },
    { id: 'portfolio', kind: 'nav', label: 'Portfolio', icon: 'fa-briefcase', pages: ['portfolio'], tour: 'nav-portfolio', bar: false, feature: 'portfolio' },
    { id: 'chat-ia', kind: 'action', label: 'Chat IA', icon: 'fa-comments', pages: [], tour: 'chat-ia', bar: true }
]);

/** @param {{user?: any, plan?: string}} [ctx] */
export function isItemVisible(item, ctx = {}) {
    if (item.feature && !FEATURES[item.feature]) return false;
    if (item.requires === 'tradebot' && !canUseTradeBot(ctx.user, ctx.plan)) return false;
    return true;
}

export function getNavItems(ctx = {}) {
    return NAV_ITEMS.filter((item) => isItemVisible(item, ctx));
}

export const getPrimaryItems = (ctx) => getNavItems(ctx).filter((i) => i.kind === 'nav');
export const getBarItems = (ctx) => getNavItems(ctx).filter((i) => i.bar);
export const getSheetNavItems = (ctx) => getNavItems(ctx).filter((i) => i.kind === 'nav' && !i.bar);

/** Página interna -> id do item de menu (crypto e dashboard acendem "Mercado"). */
export function navIdForPage(page) {
    return NAV_ITEMS.find((i) => i.pages.includes(page))?.id ?? null;
}

/** Marca com aria-current o item da página atual; só toca em elementos [data-nav-id]. */
export function applyActiveNav(page, root = document) {
    const activeId = navIdForPage(page);
    root.querySelectorAll('[data-nav-id]').forEach((el) => {
        if (el.dataset.navId === activeId) el.setAttribute('aria-current', 'page');
        else el.removeAttribute('aria-current');
    });
}
