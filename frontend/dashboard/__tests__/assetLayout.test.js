// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, STORAGE_KEY, applyLayout, initAssetLayout, loadLayout, normalizeLayout, saveLayout } from '../assetLayout.js';

const memory = (initial = {}) => {
    const data = new Map(Object.entries(initial));
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
};
const grid = () => {
    document.body.innerHTML = `<div id="asset-grid">${['sentiment', 'recommendation', 'chart', 'info'].map((id) => `<section data-block="${id}"></section>`).join('')}</div>`;
    return document.getElementById('asset-grid');
};
const custom = (patch = {}) => ({
    blocks: DEFAULT_LAYOUT.blocks.map((b) => ({ ...b, ...(patch[b.id] || {}) }))
});

describe('layout da tela do ativo', () => {
    it('o padrão é válido e não tem blocos sobrepostos', () => {
        expect(normalizeLayout(DEFAULT_LAYOUT)).toEqual(DEFAULT_LAYOUT);
    });

    it('rejeita bloco fora da grade, sobreposto, repetido, desconhecido ou faltando', () => {
        expect(normalizeLayout(custom({ chart: { x: 6, w: 9 } }))).toBe(DEFAULT_LAYOUT);
        expect(normalizeLayout(custom({ chart: { x: 0, w: 12, y: 0 } }))).toBe(DEFAULT_LAYOUT);
        expect(normalizeLayout(custom({ chart: { w: 0 } }))).toBe(DEFAULT_LAYOUT);
        expect(normalizeLayout(custom({ chart: { x: 1.5 } }))).toBe(DEFAULT_LAYOUT);
        expect(normalizeLayout({ blocks: [...DEFAULT_LAYOUT.blocks.slice(0, 3), { ...DEFAULT_LAYOUT.blocks[0] }] })).toBe(DEFAULT_LAYOUT);
        expect(normalizeLayout({ blocks: [...DEFAULT_LAYOUT.blocks.slice(0, 3), { id: 'x', x: 0, y: 9, w: 1, h: 1 }] })).toBe(DEFAULT_LAYOUT);
        expect(normalizeLayout({ blocks: DEFAULT_LAYOUT.blocks.slice(0, 3) })).toBe(DEFAULT_LAYOUT);
        expect(normalizeLayout(null)).toBe(DEFAULT_LAYOUT);
    });

    it('aceita outro layout válido e descarta campos extras', () => {
        const mine = custom({ chart: { x: 0, w: 12, y: 0, h: 2 }, info: { x: 0, y: 2, w: 6, h: 1 }, recommendation: { x: 6, y: 2, w: 6, h: 1 }, sentiment: { x: 0, y: 3, w: 12, h: 1, evil: '<img>' } });
        const out = normalizeLayout(mine);
        expect(out.blocks.find((b) => b.id === 'chart')).toEqual({ id: 'chart', x: 0, y: 0, w: 12, h: 2 });
        expect(out.blocks.find((b) => b.id === 'sentiment')).not.toHaveProperty('evil');
    });

    it('posiciona os blocos e reordena o DOM por linha e coluna', () => {
        const g = grid();
        applyLayout(g, DEFAULT_LAYOUT);
        expect([...g.children].map((e) => e.dataset.block)).toEqual(['info', 'chart', 'recommendation', 'sentiment']);
        expect(g.querySelector('[data-block="chart"]').style.gridColumn).toBe('4 / span 9');
        expect(g.querySelector('[data-block="chart"]').style.gridRow).toBe('1 / span 2');
    });

    it('lê o layout salvo, ignora lixo e grava só layouts válidos', () => {
        expect(loadLayout(memory())).toBe(DEFAULT_LAYOUT);
        expect(loadLayout(memory({ [STORAGE_KEY]: '{nao e json' }))).toBe(DEFAULT_LAYOUT);
        expect(loadLayout(memory({ [STORAGE_KEY]: JSON.stringify({ blocks: [] }) }))).toBe(DEFAULT_LAYOUT);

        const store = memory();
        const mine = custom({ chart: { x: 0, w: 12, y: 0, h: 2 }, info: { x: 0, y: 2, w: 6, h: 1 }, recommendation: { x: 6, y: 2, w: 6, h: 1 }, sentiment: { x: 0, y: 3, w: 12, h: 1 } });
        expect(saveLayout(mine, store)).toBe(true);
        expect(loadLayout(store).blocks.find((b) => b.id === 'chart').w).toBe(12);
        expect(saveLayout(custom({ chart: { w: 0 } }), store)).toBe(false);
    });

    it('initAssetLayout aplica o layout na página', () => {
        grid();
        const g = initAssetLayout(document, memory());
        expect(g.querySelector('[data-block="info"]').style.gridColumn).toBe('1 / span 3');
    });
});
