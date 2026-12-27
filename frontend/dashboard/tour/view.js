/**
 * Camada DOM do tour: cartão acessível (role="dialog"), destaque do alvo, foco, teclado e posicionamento.
 * Sem innerHTML: todo texto entra por textContent. A posição vai por CSS custom properties (sem style inline literal).
 */
import { LEGAL_NOTICE } from './steps.js';

const MOBILE_MAX = 639;
const MARGIN = 12;
const GAP = 12;
const HALO_PAD = 6;
const CARD_MAX_W = 380;
const FOCUSABLE = 'button:not([disabled]):not([hidden]), a[href], [tabindex]:not([tabindex="-1"])';

/** Visível de verdade: tem caixa, não está escondido por CSS e cruza a viewport. */
export function isElementVisible(el, win = window) {
    if (!el || !el.isConnected) return false;
    if (el.closest('[hidden]')) return false;
    if (!el.getClientRects || el.getClientRects().length === 0) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const style = win.getComputedStyle?.(el);
    if (style && (style.visibility === 'hidden' || style.display === 'none')) return false;
    return r.right > 0 && r.left < win.innerWidth; // fora da tela na vertical é ok: o tour rola até lá
}

/** Primeiro elemento VISÍVEL entre os data-tour pedidos (o menu existe duplicado: desktop e celular). */
export function findTarget(names, { doc = document, win = window, isVisible = (el) => isElementVisible(el, win) } = {}) {
    for (const name of names || []) {
        for (const el of doc.querySelectorAll(`[data-tour="${name}"]`)) {
            if (isVisible(el)) return el;
        }
    }
    return null;
}

const clamp = (v, min, max) => Math.min(Math.max(v, min), Math.max(min, max));

/**
 * Cálculo puro de posições. rect = {top,left,width,height} do alvo (ou null).
 * @returns {{halo: object|null, card: {mode: 'dock-top'|'dock-bottom'|'center'|'float', x?: number, y?: number}}}
 */
export function computeLayout({ rect, card, vw, vh }) {
    const mobile = vw <= MOBILE_MAX;
    let halo = null;
    if (rect) {
        const left = clamp(rect.left - HALO_PAD, 0, vw);
        const top = clamp(rect.top - HALO_PAD, 0, vh);
        const right = clamp(rect.left + rect.width + HALO_PAD, 0, vw);
        const bottom = clamp(rect.top + rect.height + HALO_PAD, 0, vh);
        halo = { x: left, y: top, w: Math.max(0, right - left), h: Math.max(0, bottom - top) };
    }
    if (mobile) {
        if (!rect) return { halo, card: { mode: 'dock-bottom' } };
        const centerY = rect.top + rect.height / 2;
        return { halo, card: { mode: centerY > vh / 2 ? 'dock-top' : 'dock-bottom' } };
    }
    if (!rect) return { halo, card: { mode: 'center' } };

    const w = Math.min(CARD_MAX_W, vw - MARGIN * 2);
    const h = card.height;
    const cx = clamp(rect.left + rect.width / 2 - w / 2, MARGIN, vw - w - MARGIN);
    const cy = clamp(rect.top + rect.height / 2 - h / 2, MARGIN, vh - h - MARGIN);
    const below = rect.top + rect.height + GAP;
    const above = rect.top - GAP - h;
    if (below + h <= vh - MARGIN) return { halo, card: { mode: 'float', x: cx, y: below } };
    if (above >= MARGIN) return { halo, card: { mode: 'float', x: cx, y: above } };
    const right = rect.left + rect.width + GAP;
    if (right + w <= vw - MARGIN) return { halo, card: { mode: 'float', x: right, y: cy } };
    const left = rect.left - GAP - w;
    if (left >= MARGIN) return { halo, card: { mode: 'float', x: left, y: cy } };
    // Alvo enorme (ex.: gráfico): o cartão fica no canto, por cima do alvo.
    return { halo, card: { mode: 'float', x: vw - w - MARGIN, y: vh - h - MARGIN } };
}

function el(doc, tag, { cls, text, attrs } = {}) {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
    return node;
}

/**
 * @param {{
 *  doc?: Document, win?: Window,
 *  onNext: () => void, onPrev: () => void, onSkip: () => void
 * }} deps
 */
export function createTourView({ doc = document, win = window, onNext, onPrev, onSkip }) {
    let root = null;
    let parts = null;
    let model = null;
    let opener = null;
    let raf = 0;
    let observer = null;
    let inerted = [];
    let uid = 0;

    function build() {
        uid += 1;
        const titleId = `tour-title-${uid}`;
        const descId = `tour-desc-${uid}`;
        root = el(doc, 'div', { cls: 'tour-root', attrs: { 'data-tour-root': '' } });
        const backdrop = el(doc, 'div', { cls: 'tour-backdrop', attrs: { 'aria-hidden': 'true' } });
        const halo = el(doc, 'div', { cls: 'tour-halo', attrs: { 'aria-hidden': 'true' } });
        const card = el(doc, 'section', {
            cls: 'tour-card',
            attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, 'aria-describedby': descId, tabindex: '-1' }
        });
        const head = el(doc, 'div', { cls: 'tour-card__head' });
        const counter = el(doc, 'p', { cls: 'tour-counter', attrs: { 'aria-live': 'polite', 'aria-atomic': 'true' } });
        const badge = el(doc, 'span', { cls: 'tour-badge', text: 'Novidades', attrs: { hidden: '' } });
        const close = el(doc, 'button', { cls: 'tour-close', text: '×', attrs: { type: 'button', 'aria-label': 'Fechar o tour' } });
        head.append(counter, badge, close);
        const title = el(doc, 'h2', { cls: 'tour-title', attrs: { id: titleId } });
        const body = el(doc, 'p', { cls: 'tour-body', attrs: { id: descId } });
        const notice = el(doc, 'p', { cls: 'tour-notice', text: LEGAL_NOTICE, attrs: { hidden: '' } });
        const legal = el(doc, 'p', { cls: 'tour-legal', text: LEGAL_NOTICE });
        const actions = el(doc, 'div', { cls: 'tour-actions' });
        const skip = el(doc, 'button', { cls: 'tour-btn tour-btn--ghost', text: 'Pular tour', attrs: { type: 'button' } });
        const prev = el(doc, 'button', { cls: 'tour-btn', text: 'Voltar', attrs: { type: 'button' } });
        const next = el(doc, 'button', { cls: 'tour-btn tour-btn--primary', text: 'Próximo', attrs: { type: 'button' } });
        actions.append(skip, prev, next);
        card.append(head, title, body, notice, legal, actions);
        root.append(backdrop, halo, card);
        doc.body.appendChild(root);

        skip.addEventListener('click', () => onSkip());
        close.addEventListener('click', () => onSkip());
        prev.addEventListener('click', () => onPrev());
        next.addEventListener('click', () => onNext());
        parts = { backdrop, halo, card, counter, badge, title, body, notice, legal, skip, prev, next, close };
    }

    // Fundo inerte para leitores de tela e teclado; guarda o que ELE marcou para desfazer só isso.
    function applyInert() {
        releaseBackground();
        for (const node of doc.body.children) {
            if (node === root || node.hasAttribute('inert') || ['SCRIPT', 'STYLE', 'LINK'].includes(node.tagName)) continue;
            node.setAttribute('inert', '');
            inerted.push(node);
        }
    }

    function releaseBackground() {
        inerted.forEach((node) => node.removeAttribute('inert'));
        inerted = [];
    }

    function focusables() {
        return [...parts.card.querySelectorAll(FOCUSABLE)].filter((n) => !n.closest('[hidden]'));
    }

    function onKeydown(e) {
        if (!root) return;
        const key = e.key;
        const handled = () => {
            e.preventDefault();
            e.stopPropagation(); // a folha "Mais" também escuta Esc/Tab em captura: não repassa
        };
        if (key === 'Escape') {
            handled();
            onSkip();
        } else if (key === 'Tab') {
            const items = focusables();
            if (!items.length) return handled();
            const first = items[0];
            const last = items[items.length - 1];
            const active = doc.activeElement;
            if (!parts.card.contains(active)) {
                handled();
                (e.shiftKey ? last : first).focus();
            } else if (e.shiftKey && (active === first || active === parts.card)) {
                handled();
                last.focus();
            } else if (!e.shiftKey && active === last) {
                handled();
                first.focus();
            } else {
                e.stopPropagation();
            }
        } else if ((key === 'ArrowRight' || key === 'ArrowLeft') && parts.card.contains(doc.activeElement)) {
            handled();
            if (key === 'ArrowRight') onNext();
            else if (!model?.isFirst) onPrev();
        }
    }

    function schedule() {
        if (raf || !root) return;
        raf = win.requestAnimationFrame(() => {
            raf = 0;
            place();
        });
    }

    function place() {
        if (!root || !model) return;
        const { card } = parts;
        const target = model.target;
        let rect = null;
        if (target && target.isConnected) {
            const r = target.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) rect = { top: r.top, left: r.left, width: r.width, height: r.height };
        }
        const vw = win.innerWidth;
        const vh = win.innerHeight;
        // Mede o cartão antes de decidir onde ele vai.
        const cardH = card.offsetHeight || 220;
        const layout = computeLayout({ rect, card: { height: cardH }, vw, vh });
        root.dataset.dock = layout.card.mode;
        const set = (name, v) => root.style.setProperty(name, typeof v === 'number' ? `${Math.round(v)}px` : v);
        root.classList.toggle('tour-root--no-target', !layout.halo);
        if (layout.halo) {
            set('--tour-hx', layout.halo.x);
            set('--tour-hy', layout.halo.y);
            set('--tour-hw', layout.halo.w);
            set('--tour-hh', layout.halo.h);
        }
        if (layout.card.mode === 'float') {
            set('--tour-cx', layout.card.x);
            set('--tour-cy', layout.card.y);
        }
    }

    // Leva o alvo para a faixa livre (acima/abaixo do cartão acoplado, abaixo do cabeçalho fixo).
    function bringIntoView(target) {
        if (!target) return;
        const r0 = target.getBoundingClientRect();
        const vh = win.innerHeight;
        const header = doc.querySelector('.app-header');
        const headerBottom = header ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
        const cardH = parts.card.offsetHeight || 0;
        const dock = root.dataset.dock;
        const free = {
            top: dock === 'dock-top' ? cardH + MARGIN : headerBottom + 4,
            bottom: dock === 'dock-bottom' ? vh - cardH - MARGIN : vh - 4
        };
        const inside = r0.top >= free.top && r0.bottom <= free.bottom;
        if (inside) return;
        const band = free.bottom - free.top;
        const desiredTop = r0.height >= band ? free.top + 4 : free.top + (band - r0.height) / 2;
        const delta = r0.top - desiredTop;
        if (typeof win.scrollBy === 'function') win.scrollBy({ top: delta, left: 0, behavior: 'auto' });
        else target.scrollIntoView?.({ block: 'center', behavior: 'auto' }); // sem animação: a posição é medida logo em seguida
    }

    function observe(target) {
        observer?.disconnect();
        observer = null;
        if (target && typeof win.ResizeObserver === 'function') {
            observer = new win.ResizeObserver(schedule);
            observer.observe(target);
        }
    }

    function show(next) {
        const first = !root;
        model = next;
        if (first) {
            opener = doc.activeElement;
            build();
            win.addEventListener('keydown', onKeydown, true); // em window: roda antes da captura da folha "Mais"
            win.addEventListener('resize', schedule);
            win.addEventListener('scroll', schedule, true);
        }
        const p = parts;
        p.counter.textContent = `Passo ${next.index + 1} de ${next.total}`;
        p.badge.hidden = !next.news;
        p.title.textContent = next.title;
        p.body.textContent = next.body;
        p.notice.hidden = !next.notice;
        p.legal.hidden = Boolean(next.notice);
        p.prev.hidden = next.isFirst;
        p.next.textContent = next.isLast ? 'Concluir' : 'Próximo';
        p.skip.hidden = next.isLast;
        applyInert();

        place();
        // Alvo fora da faixa livre: rola e recalcula (a doca depende da posição do alvo).
        bringIntoView(next.target);
        place();
        observe(next.target);

        const active = doc.activeElement;
        const keep = !first && parts.card.contains(active) && !active.closest('[hidden]') && active !== p.card;
        if (!keep) p.next.focus();
    }

    function hide({ fallbackFocus } = {}) {
        if (!root) return;
        win.removeEventListener('keydown', onKeydown, true);
        win.removeEventListener('resize', schedule);
        win.removeEventListener('scroll', schedule, true);
        if (raf) win.cancelAnimationFrame(raf);
        raf = 0;
        observer?.disconnect();
        observer = null;
        releaseBackground();
        root.remove();
        root = null;
        parts = null;
        model = null;
        const back = opener;
        opener = null;
        if (back && back.isConnected && typeof back.focus === 'function') back.focus();
        if (back && doc.activeElement !== back) fallbackFocus?.()?.focus?.(); // o gatilho sumiu (ex.: item do menu fechado)
    }

    return { show, hide, releaseBackground, isOpen: () => Boolean(root), reposition: place, getRoot: () => root };
}
