/**
 * Regras puras do editor de layout da tela do ativo (sem DOM): encaixe, limites,
 * colisão e conversão de ponteiro em célula. Tudo devolve um layout que passa em isValidLayout.
 *
 * REGRA DE COLISÃO (única): o bloco que o usuário move/redimensiona fica exatamente onde foi
 * colocado; os blocos que ele sobrepõe são EMPURRADOS PARA BAIXO (em cascata), na ordem de leitura
 * (y, depois x), até não haver sobreposição. Ninguém sobe sozinho; só linhas inteiras vazias
 * são removidas (compactação), então o resultado é previsível e nunca há sobreposição.
 */
import { BLOCK_IDS, COLUMNS, isValidLayout, normalizeLayout } from './assetLayout.js';

export const MIN_W_DEFAULT = 3;
export const MIN_W = Object.freeze({ chart: 4 });
export const MIN_H = 1;
export const MAX_H = 12;
export const MAX_Y = 30;

export const BLOCK_LABELS = Object.freeze({
    info: 'Dados do ativo',
    chart: 'Gráfico',
    recommendation: 'Recomendação da IA',
    sentiment: 'Sentimento e notícias'
});

export const minWidth = (id) => MIN_W[id] ?? MIN_W_DEFAULT;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toInt = (v) => (Number.isFinite(v) ? Math.round(v) : 0);

/** Encaixa um bloco nas colunas/linhas e nos limites (largura mínima, h de 1 a 12, x+w ≤ 12). */
export function clampBlock(block) {
    const w = clamp(toInt(block.w), minWidth(block.id), COLUMNS);
    const h = clamp(toInt(block.h), MIN_H, MAX_H);
    const x = clamp(toInt(block.x), 0, COLUMNS - w);
    const y = clamp(toInt(block.y), 0, MAX_Y);
    return { id: block.id, x, y, w, h };
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** O bloco ativo fica onde está; os demais descem até não bater em ninguém já posicionado. */
function pushDown(blocks, activeId) {
    const active = blocks.find((b) => b.id === activeId);
    const placed = [active];
    const others = blocks.filter((b) => b.id !== activeId).sort((a, b) => a.y - b.y || a.x - b.x);
    for (const original of others) {
        const b = { ...original };
        for (;;) {
            const hit = placed.filter((p) => overlaps(b, p));
            if (!hit.length) break;
            b.y = Math.max(...hit.map((p) => p.y + p.h));
        }
        placed.push(b);
    }
    return placed;
}

/** Remove linhas inteiras vazias (o espaço entre blocos não deve virar vão fantasma na grade). */
function compactRows(blocks) {
    const used = new Set();
    for (const b of blocks) for (let r = b.y; r < b.y + b.h; r += 1) used.add(r);
    const sorted = [...used].sort((a, b) => a - b);
    const map = new Map(sorted.map((r, i) => [r, i]));
    return blocks.map((b) => ({ ...b, y: map.get(b.y) }));
}

function finish(layout, blocks) {
    const byId = new Map(blocks.map((b) => [b.id, b]));
    const next = { version: 1, blocks: BLOCK_IDS.map((id) => byId.get(id)) };
    return isValidLayout(next) ? normalizeLayout(next) : normalizeLayout(layout);
}

function place(layout, id, patch) {
    const base = normalizeLayout(layout);
    const current = base.blocks.find((b) => b.id === id);
    if (!current) return base;
    const target = clampBlock({ ...current, ...patch });
    const blocks = base.blocks.map((b) => (b.id === id ? target : { ...b }));
    return finish(base, compactRows(pushDown(blocks, id)));
}

/** Move o bloco para (x, y) (posições já em células). */
export const moveBlock = (layout, id, { x, y }) => place(layout, id, { x, y });
/** Redimensiona o bloco mantendo o canto superior esquerdo. */
export const resizeBlock = (layout, id, { w, h }) => place(layout, id, { w, h });

export const getBlock = (layout, id) => layout.blocks.find((b) => b.id === id);
export const sameLayout = (a, b) => a.blocks.every((blk) => {
    const o = getBlock(b, blk.id);
    return o && o.x === blk.x && o.y === blk.y && o.w === blk.w && o.h === blk.h;
});
/** Ids dos blocos (exceto `exceptId`) cuja posição/tamanho mudou entre dois layouts. */
export const changedBlocks = (a, b, exceptId) => a.blocks.filter((blk) => blk.id !== exceptId && !sameLayout({ blocks: [blk] }, b)).map((blk) => blk.id);

/** Texto de anúncio (aria-live), colunas e linhas contadas a partir de 1. */
export function describeBlock(layout, id) {
    const b = getBlock(layout, id);
    return `${BLOCK_LABELS[id]}: coluna ${b.x + 1}, largura ${b.w}, linha ${b.y + 1}, altura ${b.h}`;
}

/* ---------- ponteiro -> célula ---------- */

/**
 * metrics: { cols: [px...], colGap, rows: [px...], rowGap, left, top } em coordenadas de tela.
 */
export function cellEdges(sizes, gap, origin) {
    let at = origin;
    return sizes.map((s) => {
        const start = at;
        at += s + gap;
        return start;
    });
}

export function colAt(m, px) {
    const edges = cellEdges(m.cols, m.colGap, m.left);
    let idx = 0;
    edges.forEach((e, i) => { if (px >= e) idx = i; });
    return clamp(idx, 0, COLUMNS - 1);
}

export function rowAt(m, py) {
    const edges = cellEdges(m.rows, m.rowGap, m.top);
    let idx = 0;
    edges.forEach((e, i) => { if (py >= e) idx = i; });
    const last = m.rows.length - 1;
    const end = (edges[last] ?? m.top) + (m.rows[last] ?? 0);
    if (py > end && m.rows.length) idx = last + 1 + Math.floor((py - end) / Math.max(40, (m.rows[last] ?? 80) + m.rowGap));
    return clamp(idx, 0, MAX_Y + MAX_H);
}
