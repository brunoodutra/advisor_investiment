import { describe, expect, it } from 'vitest';
import { BLOCK_IDS, DEFAULT_LAYOUT, isValidLayout } from '../assetLayout.js';
import { MAX_H, clampBlock, colAt, describeBlock, getBlock, minWidth, moveBlock, resizeBlock, rowAt } from '../assetLayoutModel.js';

const noOverlap = (l) => l.blocks.every((a, i) => l.blocks.every((b, j) => i >= j || !(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)));

describe('modelo do editor de layout', () => {
    it('encaixa em inteiros e respeita limites e mínimos', () => {
        expect(clampBlock({ id: 'chart', x: 2.4, y: 1.6, w: 2, h: 99 })).toEqual({ id: 'chart', x: 2, y: 2, w: 4, h: MAX_H });
        expect(clampBlock({ id: 'info', x: 11, y: -3, w: 5, h: 0 })).toEqual({ id: 'info', x: 7, y: 0, w: 5, h: 1 });
        expect(clampBlock({ id: 'info', x: 0, y: 0, w: 1, h: 1 }).w).toBe(minWidth('info'));
        expect(minWidth('chart')).toBe(4);
    });

    it('mover para uma área livre mantém o resultado válido', () => {
        const l = moveBlock(DEFAULT_LAYOUT, 'sentiment', { x: 0, y: 2 });
        expect(l).toEqual(DEFAULT_LAYOUT);
        expect(isValidLayout(moveBlock(DEFAULT_LAYOUT, 'info', { x: 99, y: 99 }))).toBe(true);
    });

    it('colisão: o bloco movido fica onde foi solto e os sobrepostos descem em cascata', () => {
        const l = moveBlock(DEFAULT_LAYOUT, 'recommendation', { x: 3, y: 0 }); // em cima do gráfico
        expect(getBlock(l, 'recommendation')).toMatchObject({ x: 3, y: 0, w: 3, h: 1 });
        expect(getBlock(l, 'chart').y).toBeGreaterThanOrEqual(1);
        expect(noOverlap(l)).toBe(true);
        expect(isValidLayout(l)).toBe(true);
    });

    it('redimensionar sobre outro bloco empurra o de baixo; nunca sobrepõe', () => {
        const l = resizeBlock(DEFAULT_LAYOUT, 'chart', { w: 12, h: 5 });
        expect(getBlock(l, 'chart')).toMatchObject({ x: 0, w: 12, h: 5 });
        expect(noOverlap(l)).toBe(true);
        expect(isValidLayout(l)).toBe(true);
    });

    it('largura mínima: gráfico ≥ 4, demais ≥ 3, e x+w ≤ 12', () => {
        expect(getBlock(resizeBlock(DEFAULT_LAYOUT, 'chart', { w: 1, h: 1 }), 'chart').w).toBe(4);
        expect(getBlock(resizeBlock(DEFAULT_LAYOUT, 'info', { w: 1, h: 1 }), 'info').w).toBe(3);
        const r = resizeBlock(DEFAULT_LAYOUT, 'chart', { w: 20, h: 1 });
        const c = getBlock(r, 'chart');
        expect(c.x + c.w).toBeLessThanOrEqual(12);
        expect(getBlock(resizeBlock(DEFAULT_LAYOUT, 'info', { w: 3, h: 50 }), 'info').h).toBe(MAX_H);
    });

    it('linhas vazias são compactadas', () => {
        const l = moveBlock(DEFAULT_LAYOUT, 'sentiment', { x: 0, y: 20 });
        expect(getBlock(l, 'sentiment').y).toBeLessThanOrEqual(3);
    });

    it('qualquer sequência de operações aleatórias continua válida', () => {
        let l = DEFAULT_LAYOUT;
        let seed = 7;
        const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
        for (let i = 0; i < 300; i += 1) {
            const id = BLOCK_IDS[rnd(4)];
            l = rnd(2) ? moveBlock(l, id, { x: rnd(14) - 1, y: rnd(10) - 1 }) : resizeBlock(l, id, { w: rnd(14), h: rnd(14) });
            expect(isValidLayout(l)).toBe(true);
            expect(noOverlap(l)).toBe(true);
        }
    });

    it('ponteiro vira coluna e linha', () => {
        const m = { left: 100, top: 50, cols: Array(12).fill(60), colGap: 20, rows: [200, 100], rowGap: 20 };
        expect(colAt(m, 99)).toBe(0);
        expect(colAt(m, 100 + 80 * 3 + 5)).toBe(3);
        expect(colAt(m, 5000)).toBe(11);
        expect(rowAt(m, 60)).toBe(0);
        expect(rowAt(m, 50 + 220 + 10)).toBe(1);
        expect(rowAt(m, 50 + 220 + 100 + 500)).toBeGreaterThan(2);
    });

    it('anúncio em pt-BR', () => {
        expect(describeBlock(DEFAULT_LAYOUT, 'chart')).toBe('Gráfico: coluna 4, largura 9, linha 1, altura 2');
    });
});
