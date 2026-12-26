/**
 * Grade da tela do ativo: cada bloco tem posição e tamanho em uma grade de 12 colunas.
 * Hoje só o layout padrão é usado; o editor futuro só precisa gravar um layout válido
 * com saveLayout(), e loadLayout() já valida o que estiver salvo.
 *
 * Bloco: { id, x, y, w, h } — x/w em colunas (0–11), y/h em linhas da grade.
 * As linhas crescem com o conteúdo dos blocos, então `h` é quantas linhas o bloco ocupa.
 */
export const COLUMNS = 12;
export const STORAGE_KEY = 'cryptodash.assetLayout.v1';
export const BLOCK_IDS = ['info', 'chart', 'recommendation', 'sentiment'];

export const DEFAULT_LAYOUT = Object.freeze({
    version: 1,
    blocks: Object.freeze([
        Object.freeze({ id: 'info', x: 0, y: 0, w: 3, h: 1 }),
        Object.freeze({ id: 'chart', x: 3, y: 0, w: 9, h: 2 }),
        Object.freeze({ id: 'recommendation', x: 0, y: 1, w: 3, h: 1 }),
        Object.freeze({ id: 'sentiment', x: 0, y: 2, w: 12, h: 1 })
    ])
});

const isInt = (v) => Number.isInteger(v);

function validBlock(b) {
    return (
        b &&
        BLOCK_IDS.includes(b.id) &&
        [b.x, b.y, b.w, b.h].every(isInt) &&
        b.x >= 0 &&
        b.y >= 0 &&
        b.w >= 1 &&
        b.h >= 1 &&
        b.h <= 12 &&
        b.x + b.w <= COLUMNS
    );
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

export function isValidLayout(raw) {
    const blocks = Array.isArray(raw?.blocks) ? raw.blocks : null;
    if (!blocks || blocks.length !== BLOCK_IDS.length || !blocks.every(validBlock)) return false;
    if (new Set(blocks.map((b) => b.id)).size !== BLOCK_IDS.length) return false;
    for (let i = 0; i < blocks.length; i += 1) for (let j = i + 1; j < blocks.length; j += 1) if (overlaps(blocks[i], blocks[j])) return false;
    return true;
}

/** Devolve o layout se for válido (todos os blocos, sem sobreposição); senão, o padrão. */
export function normalizeLayout(raw) {
    if (!isValidLayout(raw)) return DEFAULT_LAYOUT;
    return { version: 1, blocks: raw.blocks.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })) };
}

export function loadLayout(storage = globalThis.localStorage) {
    try {
        const raw = storage?.getItem(STORAGE_KEY);
        return raw ? normalizeLayout(JSON.parse(raw)) : DEFAULT_LAYOUT;
    } catch {
        return DEFAULT_LAYOUT;
    }
}

export function saveLayout(layout, storage = globalThis.localStorage) {
    if (!isValidLayout(layout)) return false;
    try {
        storage?.setItem(STORAGE_KEY, JSON.stringify(normalizeLayout(layout)));
        return true;
    } catch {
        return false;
    }
}

/** Posiciona os blocos e reordena o DOM por linha/coluna (ordem de leitura e de foco, e do celular). */
export function applyLayout(grid, layout = DEFAULT_LAYOUT) {
    const { blocks } = normalizeLayout(layout);
    const ordered = [...blocks].sort((a, b) => a.y - b.y || a.x - b.x);
    for (const b of ordered) {
        const el = grid.querySelector(`[data-block="${b.id}"]`);
        if (!el) continue;
        el.style.gridColumn = `${b.x + 1} / span ${b.w}`;
        el.style.gridRow = `${b.y + 1} / span ${b.h}`;
        grid.appendChild(el);
    }
}

export function initAssetLayout(root = document, storage = globalThis.localStorage) {
    const grid = root.getElementById ? root.getElementById('asset-grid') : root.querySelector('#asset-grid');
    if (grid) applyLayout(grid, loadLayout(storage));
    return grid;
}
