// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_LAYOUT, STORAGE_KEY, loadLayout } from '../assetLayout.js';
import { initAssetLayoutEditor, setLayoutSyncHook } from '../assetLayoutEditor.js';
import { getBlock } from '../assetLayoutModel.js';

const memory = () => {
    const data = new Map();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
};
const mm = (wide = true) => {
    let cb = null;
    const q = { matches: wide, addEventListener: (_, f) => { cb = f; }, removeEventListener() {} };
    return { fn: () => q, set(v) { q.matches = v; cb?.(); } };
};
function setup({ wide = true } = {}) {
    document.body.innerHTML = `<div id="crypto-page" class="page-view active"><button id="asset-layout-edit-btn" hidden>Personalizar tela</button>
      <div id="asset-grid">${['info', 'chart', 'recommendation', 'sentiment'].map((id) => `<section data-block="${id}"><button>x</button></section>`).join('')}</div></div>`;
    const storage = memory();
    const media = mm(wide);
    const api = initAssetLayoutEditor({ storage, matchMedia: media.fn });
    return { api, storage, media, btn: document.getElementById('asset-layout-edit-btn'), block: (id) => document.querySelector(`[data-block="${id}"]`) };
}
const key = (el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const live = () => document.querySelector('[aria-live]').textContent;

describe('editor de layout da tela do ativo', () => {
    beforeEach(() => setLayoutSyncHook(null));

    it('botão aparece em tela larga e entra/sai do modo edição', () => {
        const { btn, api, block } = setup();
        expect(btn.hidden).toBe(false);
        btn.click();
        expect(api.isEditing()).toBe(true);
        expect(document.querySelector('.asset-bar')).not.toBeNull();
        expect(block('chart').tabIndex).toBe(0);
        expect(block('chart').querySelector('[data-handle="move"]')).not.toBeNull();
        expect(block('chart').querySelector('[data-handle="resize"]')).not.toBeNull();
        expect(block('chart').querySelector('button').hasAttribute('inert')).toBe(true);
        api.cancel();
        expect(document.querySelector('.asset-bar')).toBeNull();
        expect(block('chart').hasAttribute('tabindex')).toBe(false);
        expect(block('chart').querySelector('[data-edit-overlay]')).toBeNull();
    });

    it('teclado: Enter ativa mover, setas movem, anuncia em pt-BR', () => {
        const { btn, block } = setup();
        btn.click();
        const chart = block('chart');
        chart.focus();
        key(chart, 'Enter');
        expect(live()).toContain('modo mover');
        key(chart, 'ArrowDown');
        expect(live()).toMatch(/^Gráfico: coluna 4, largura 9, linha 2/);
        key(chart, 'ArrowLeft');
        expect(live()).toContain('coluna 3');
    });

    it('teclado: Enter alterna para redimensionar e setas mudam largura/altura', () => {
        const { btn, block, api } = setup();
        btn.click();
        const chart = block('chart');
        key(chart, 'Enter');
        key(chart, 'Enter');
        expect(live()).toContain('redimensionar');
        key(chart, 'ArrowLeft');
        expect(live()).toContain('largura 8');
        key(chart, 'ArrowDown');
        expect(getBlock(api.getDraft(), 'chart').h).toBe(3);
        for (let i = 0; i < 20; i += 1) key(chart, 'ArrowLeft');
        expect(getBlock(api.getDraft(), 'chart').w).toBe(4);
        expect(live()).toContain('limite alcançado');
    });

    it('setas sem modo ativo não fazem nada; Esc desfaz a ação atual', () => {
        const { btn, block, api } = setup();
        btn.click();
        const chart = block('chart');
        key(chart, 'ArrowDown');
        expect(api.getDraft()).toEqual(DEFAULT_LAYOUT);
        key(chart, 'Enter');
        key(chart, 'ArrowRight');
        key(chart, 'ArrowDown');
        expect(api.getDraft()).not.toEqual(DEFAULT_LAYOUT);
        key(document.body, 'Escape');
        expect(api.getDraft()).toEqual(DEFAULT_LAYOUT);
        expect(live()).toContain('ação cancelada');
        expect(api.isEditing()).toBe(true);
    });

    it('Salvar grava em localStorage, aplica e chama o gancho de sincronização', () => {
        const { btn, block, api, storage } = setup();
        const hook = vi.fn();
        setLayoutSyncHook(hook);
        btn.click();
        key(block('info'), 'Enter');
        key(block('info'), 'ArrowDown');
        document.querySelector('[data-act="save"]').click();
        expect(api.isEditing()).toBe(false);
        const saved = loadLayout(storage);
        expect(getBlock(saved, 'info').y).toBeGreaterThan(0);
        expect(storage.data.has(STORAGE_KEY)).toBe(true);
        expect(hook).toHaveBeenCalledWith(expect.objectContaining({ blocks: expect.any(Array) }));
        expect(block('info').style.gridRow).toBe(`${getBlock(saved, 'info').y + 1} / span 1`);
    });

    it('Cancelar descarta o rascunho', () => {
        const { btn, block, storage } = setup();
        btn.click();
        key(block('chart'), 'Enter');
        key(block('chart'), 'ArrowDown');
        document.querySelector('[data-act="cancel"]').click();
        expect(storage.data.has(STORAGE_KEY)).toBe(false);
        expect(block('chart').style.gridRow).toBe('1 / span 2');
    });

    it('Restaurar padrão pede confirmação na barra e só vale ao salvar', () => {
        const { btn, block, api, storage } = setup();
        btn.click();
        key(block('chart'), 'Enter');
        key(block('chart'), 'ArrowDown');
        document.querySelector('[data-act="restore"]').click();
        expect(document.querySelector('.asset-bar__confirm').hidden).toBe(false);
        document.querySelector('[data-act="keep"]').click();
        expect(api.getDraft()).not.toEqual(DEFAULT_LAYOUT);
        document.querySelector('[data-act="restore"]').click();
        document.querySelector('[data-act="confirm-restore"]').click();
        expect(api.getDraft()).toEqual(DEFAULT_LAYOUT);
        document.querySelector('[data-act="save"]').click();
        expect(loadLayout(storage)).toEqual(DEFAULT_LAYOUT);
    });

    it('desabilitado no modo estreito e sai da edição, descartando, ao estreitar', () => {
        const { btn, media, api, block, storage } = setup({ wide: false });
        expect(btn.hidden).toBe(true);
        expect(api.enter()).toBe(false);
        media.set(true);
        btn.click();
        key(block('chart'), 'Enter');
        key(block('chart'), 'ArrowDown');
        media.set(false);
        expect(api.isEditing()).toBe(false);
        expect(btn.hidden).toBe(true);
        expect(storage.data.has(STORAGE_KEY)).toBe(false);
        expect(document.querySelector('.asset-bar')).toBeNull();
    });

    it('sai da edição ao sair da página do ativo', async () => {
        const { btn, api } = setup();
        btn.click();
        document.getElementById('crypto-page').classList.remove('active');
        await new Promise((r) => setTimeout(r, 0));
        expect(api.isEditing()).toBe(false);
    });
});
