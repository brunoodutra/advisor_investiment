/**
 * Editor de layout da tela do ativo (camada de DOM). Regras puras em assetLayoutModel.js.
 * Mouse/toque por Pointer Events; teclado em cada bloco; salvar grava em localStorage
 * (saveLayout) e avisa o gancho de sincronização (setLayoutSyncHook) para uso futuro com a conta.
 * Sem innerHTML: só createElement/textContent.
 */
import { DEFAULT_LAYOUT, applyLayout, loadLayout, saveLayout } from './assetLayout.js';
import { BLOCK_LABELS, changedBlocks, colAt, describeBlock, getBlock, moveBlock, resizeBlock, rowAt, sameLayout } from './assetLayoutModel.js';

export const WIDE_QUERY = '(min-width: 1200px)';

let syncHook = null;
/**
 * Ponto de extensão para sincronizar com a conta (Supabase) no futuro.
 * `fn(layout)` é chamada após cada "Salvar" bem-sucedido (pode ser assíncrona; erros são ignorados
 * e o layout local continua valendo). Passe null para remover.
 */
export function setLayoutSyncHook(fn) {
    syncHook = typeof fn === 'function' ? fn : null;
}

const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
};

function gridMetrics(grid) {
    const rect = grid.getBoundingClientRect();
    const cs = getComputedStyle(grid);
    const tracks = (v) => (v || '').split(/\s+/).map(parseFloat).filter(Number.isFinite);
    return {
        left: rect.left,
        top: rect.top,
        cols: tracks(cs.gridTemplateColumns),
        rows: tracks(cs.gridTemplateRows),
        colGap: parseFloat(cs.columnGap) || 0,
        rowGap: parseFloat(cs.rowGap) || 0
    };
}

/** Posiciona sem reordenar o DOM (reordenar tiraria o foco do bloco em edição). */
function placeBlocks(grid, layout) {
    for (const b of layout.blocks) {
        const node = grid.querySelector(`[data-block="${b.id}"]`);
        if (!node) continue;
        node.style.gridColumn = `${b.x + 1} / span ${b.w}`;
        node.style.gridRow = `${b.y + 1} / span ${b.h}`;
    }
}

export function initAssetLayoutEditor({
    root = document,
    storage = globalThis.localStorage,
    matchMedia = globalThis.matchMedia?.bind(globalThis)
} = {}) {
    const grid = root.querySelector('#asset-grid');
    const button = root.querySelector('#asset-layout-edit-btn');
    if (!grid || !button) return null;

    const mql = matchMedia ? matchMedia(WIDE_QUERY) : null;
    const isWide = () => (mql ? mql.matches : window.innerWidth >= 1200);

    let editing = false;
    let saved = null; // layout salvo ao entrar
    let draft = null;
    let keyMode = null; // { id, mode: 'move'|'resize', snapshot }
    let drag = null; // { id, kind, start, pending, startPx, pointerId, handle }
    let bar = null;
    let live = null;
    let ghost = null;
    let pageObserver = null;

    const blocksEls = () => [...grid.querySelectorAll('[data-block]')];
    const announce = (msg) => {
        if (!live) return;
        live.textContent = '';
        live.textContent = msg;
    };

    /* ---------- estado do botão ---------- */
    function syncButton() {
        button.hidden = !isWide() && !editing;
    }

    /* ---------- desenho ---------- */
    function render() {
        placeBlocks(grid, draft);
    }

    function setDraft(next, id, verb) {
        const before = draft;
        draft = next;
        render();
        if (!id) return;
        if (sameLayout(before, next)) {
            announce(`${BLOCK_LABELS[id]}: limite alcançado`);
            return;
        }
        const pushed = changedBlocks(before, next, id).length > 0;
        announce(`${describeBlock(next, id)}${pushed ? '. Outros blocos foram empurrados para baixo.' : ''}`);
        void verb;
    }

    function showGhost(layout, id) {
        const b = getBlock(layout, id);
        if (!ghost) {
            ghost = el('div', 'asset-ghost');
            ghost.setAttribute('aria-hidden', 'true');
            grid.appendChild(ghost);
        }
        ghost.style.gridColumn = `${b.x + 1} / span ${b.w}`;
        ghost.style.gridRow = `${b.y + 1} / span ${b.h}`;
        ghost.textContent = `${BLOCK_LABELS[id]} · col. ${b.x + 1}, larg. ${b.w}, alt. ${b.h}`;
    }
    function hideGhost() {
        ghost?.remove();
        ghost = null;
        grid.querySelectorAll('.is-dragging').forEach((n) => n.classList.remove('is-dragging'));
    }

    /* ---------- ponteiro ---------- */
    function onPointerDown(ev, blockEl, kind) {
        if (drag || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
        ev.preventDefault();
        endKeyMode(false);
        const id = blockEl.dataset.block;
        drag = { id, kind, start: draft, pending: draft, startPx: { x: ev.clientX, y: ev.clientY }, pointerId: ev.pointerId, handle: ev.currentTarget, metrics: gridMetrics(grid) };
        try { drag.handle.setPointerCapture(ev.pointerId); } catch { /* jsdom/sem captura */ }
        blockEl.classList.add('is-dragging');
        showGhost(draft, id);
        announce(`${BLOCK_LABELS[id]}: arrastando`);
    }

    function onPointerMove(ev) {
        if (!drag || ev.pointerId !== drag.pointerId) return;
        const m = gridMetrics(grid);
        const dCol = colAt(m, ev.clientX) - colAt(m, drag.startPx.x);
        const dRow = rowAt(m, ev.clientY) - rowAt(m, drag.startPx.y);
        const b = getBlock(drag.start, drag.id);
        drag.pending = drag.kind === 'move'
            ? moveBlock(drag.start, drag.id, { x: b.x + dCol, y: b.y + dRow })
            : resizeBlock(drag.start, drag.id, { w: b.w + dCol, h: b.h + dRow });
        showGhost(drag.pending, drag.id);
    }

    function endDrag(commit) {
        if (!drag) return;
        const { id, pending, handle, pointerId } = drag;
        try { handle.releasePointerCapture(pointerId); } catch { /* ok */ }
        drag = null;
        hideGhost();
        if (commit) setDraft(pending, id);
        else announce(`${BLOCK_LABELS[id]}: ação cancelada`);
    }

    /* ---------- teclado ---------- */
    function endKeyMode(revert) {
        if (!keyMode) return;
        const { id, snapshot } = keyMode;
        keyMode = null;
        grid.querySelector(`[data-block="${id}"]`)?.removeAttribute('data-edit-mode');
        if (revert) {
            draft = snapshot;
            render();
            announce(`${BLOCK_LABELS[id]}: ação cancelada. ${describeBlock(draft, id)}`);
        }
    }

    function startKeyMode(blockEl, mode) {
        const id = blockEl.dataset.block;
        const snapshot = keyMode?.id === id ? keyMode.snapshot : draft;
        keyMode = { id, mode, snapshot };
        blockEl.dataset.editMode = mode;
        announce(`${BLOCK_LABELS[id]}: modo ${mode === 'move' ? 'mover' : 'redimensionar'}. Use as setas. Enter alterna, Esc cancela.`);
    }

    function onBlockKeydown(ev) {
        const blockEl = ev.currentTarget;
        if (ev.target !== blockEl || !editing) return;
        const id = blockEl.dataset.block;
        if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            startKeyMode(blockEl, keyMode?.id === id && keyMode.mode === 'move' ? 'resize' : 'move');
            return;
        }
        const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
        if (!dir || keyMode?.id !== id) return;
        ev.preventDefault();
        const b = getBlock(draft, id);
        const next = keyMode.mode === 'move'
            ? moveBlock(draft, id, { x: b.x + dir[0], y: b.y + dir[1] })
            : resizeBlock(draft, id, { w: b.w + dir[0], h: b.h + dir[1] });
        setDraft(next, id);
    }

    function onDocKeydown(ev) {
        if (!editing || ev.key !== 'Escape') return;
        if (drag) { ev.preventDefault(); endDrag(false); return; }
        if (keyMode) { ev.preventDefault(); endKeyMode(true); return; }
        if (bar && !bar.querySelector('.asset-bar__confirm').hidden) { ev.preventDefault(); toggleConfirm(false); }
    }

    /* ---------- estrutura de edição ---------- */
    function decorate(blockEl) {
        const id = blockEl.dataset.block;
        blockEl.classList.add('asset-block--editing');
        blockEl.tabIndex = 0;
        for (const child of blockEl.children) child.setAttribute('inert', '');
        const overlay = el('div', 'asset-edit');
        overlay.dataset.editOverlay = '';
        overlay.setAttribute('aria-hidden', 'true');
        const move = el('span', 'asset-edit__handle asset-edit__handle--move', '✥');
        move.dataset.handle = 'move';
        const label = el('span', 'asset-edit__label', BLOCK_LABELS[id]);
        const resize = el('span', 'asset-edit__handle asset-edit__handle--resize', '◢');
        resize.dataset.handle = 'resize';
        move.title = 'Arrastar para mover';
        resize.title = 'Arrastar para redimensionar';
        for (const [h, kind] of [[move, 'move'], [resize, 'resize']]) {
            h.addEventListener('pointerdown', (ev) => onPointerDown(ev, blockEl, kind));
            h.addEventListener('pointermove', onPointerMove);
            h.addEventListener('pointerup', (ev) => { if (drag && ev.pointerId === drag.pointerId) endDrag(true); });
            h.addEventListener('pointercancel', () => endDrag(false));
        }
        overlay.append(move, label, resize);
        blockEl.appendChild(overlay);
        blockEl.addEventListener('keydown', onBlockKeydown);
        blockEl.addEventListener('focus', onBlockFocus);
        blockEl.addEventListener('blur', onBlockBlur);
    }
    function onBlockFocus(ev) {
        announce(`${describeBlock(draft, ev.currentTarget.dataset.block)}. Enter para mover ou redimensionar.`);
    }
    function onBlockBlur(ev) {
        if (keyMode?.id === ev.currentTarget.dataset.block) endKeyMode(false);
    }
    function undecorate(blockEl) {
        blockEl.classList.remove('asset-block--editing', 'is-dragging');
        blockEl.removeAttribute('tabindex');
        blockEl.removeAttribute('data-edit-mode');
        blockEl.querySelector(':scope > [data-edit-overlay]')?.remove();
        for (const child of blockEl.children) child.removeAttribute('inert');
        blockEl.removeEventListener('keydown', onBlockKeydown);
        blockEl.removeEventListener('focus', onBlockFocus);
        blockEl.removeEventListener('blur', onBlockBlur);
    }

    function toggleConfirm(open) {
        bar.querySelector('.asset-bar__actions').hidden = open;
        bar.querySelector('.asset-bar__confirm').hidden = !open;
        (bar.querySelector(open ? '[data-act="confirm-restore"]' : '[data-act="restore"]'))?.focus();
    }

    function buildBar() {
        const b = el('div', 'asset-bar');
        b.setAttribute('role', 'region');
        b.setAttribute('aria-label', 'Personalizar tela');
        const title = el('span', 'asset-bar__title', 'Personalizar tela');
        const hint = el('span', 'asset-bar__hint', 'Arraste pela alça ✥ ou use Tab, Enter e as setas.');
        const actions = el('div', 'asset-bar__actions');
        const mk = (act, text, cls) => {
            const x = el('button', `asset-bar__btn ${cls || ''}`.trim(), text);
            x.type = 'button';
            x.dataset.act = act;
            return x;
        };
        actions.append(mk('save', 'Salvar', 'asset-bar__btn--primary'), mk('cancel', 'Cancelar'), mk('restore', 'Restaurar padrão'));
        const confirm = el('div', 'asset-bar__confirm');
        confirm.hidden = true;
        confirm.append(el('span', 'asset-bar__ask', 'Voltar ao layout padrão? Vale ao salvar.'), mk('confirm-restore', 'Restaurar', 'asset-bar__btn--primary'), mk('keep', 'Manter o atual'));
        b.append(title, hint, actions, confirm);
        b.addEventListener('click', (ev) => {
            const act = ev.target.closest?.('[data-act]')?.dataset.act;
            if (act === 'save') api.save();
            else if (act === 'cancel') api.cancel();
            else if (act === 'restore') toggleConfirm(true);
            else if (act === 'keep') toggleConfirm(false);
            else if (act === 'confirm-restore') { api.restore(); toggleConfirm(false); }
        });
        return b;
    }

    /* ---------- ciclo ---------- */
    function enter() {
        if (editing || !isWide()) return false;
        editing = true;
        saved = loadLayout(storage);
        draft = saved;
        live = el('div', 'sr-only');
        live.setAttribute('role', 'status');
        live.setAttribute('aria-live', 'polite');
        bar = buildBar();
        document.body.append(bar, live);
        document.body.classList.add('asset-editing');
        grid.classList.add('asset-grid--editing');
        blocksEls().forEach(decorate);
        button.setAttribute('aria-pressed', 'true');
        document.addEventListener('keydown', onDocKeydown);
        const page = grid.closest('.page-view');
        if (page && typeof MutationObserver !== 'undefined') {
            pageObserver = new MutationObserver(() => { if (!page.classList.contains('active')) api.cancel(); });
            pageObserver.observe(page, { attributes: true, attributeFilter: ['class'] });
        }
        blocksEls()[0]?.focus();
        announce('Modo de personalização ativado. Tab percorre os blocos.');
        return true;
    }

    function leave(finalLayout) {
        if (!editing) return;
        endDrag(false);
        endKeyMode(false);
        editing = false;
        pageObserver?.disconnect();
        pageObserver = null;
        document.removeEventListener('keydown', onDocKeydown);
        blocksEls().forEach(undecorate);
        grid.classList.remove('asset-grid--editing');
        document.body.classList.remove('asset-editing');
        bar?.remove();
        live?.remove();
        bar = null;
        live = null;
        applyLayout(grid, finalLayout);
        button.setAttribute('aria-pressed', 'false');
        syncButton();
        button.focus?.();
    }

    const api = {
        enter,
        isEditing: () => editing,
        getDraft: () => draft,
        save() {
            if (!editing) return false;
            const ok = saveLayout(draft, storage);
            if (!ok) { announce('Não foi possível salvar o layout.'); return false; }
            const finalLayout = draft;
            leave(finalLayout);
            try { Promise.resolve(syncHook?.(finalLayout)).catch(() => {}); } catch { /* sincronização é opcional */ }
            return true;
        },
        cancel() {
            if (!editing) return;
            leave(saved);
        },
        /** Volta o rascunho ao padrão (só persiste ao salvar). */
        restore() {
            if (!editing) return;
            setDraft(DEFAULT_LAYOUT, null);
            announce('Layout padrão restaurado. Salve para manter.');
        },
        destroy() {
            if (editing) api.cancel();
            button.removeEventListener('click', onButton);
            mql?.removeEventListener?.('change', onMedia);
        }
    };

    function onButton() { if (editing) api.cancel(); else enter(); }
    function onMedia() {
        if (!isWide() && editing) api.cancel();
        syncButton();
    }
    button.addEventListener('click', onButton);
    mql?.addEventListener?.('change', onMedia);
    if (!mql) window.addEventListener('resize', onMedia);
    syncButton();
    return api;
}
