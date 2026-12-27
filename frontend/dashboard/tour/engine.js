/**
 * Máquina de estados do tour. Pura: sem DOM, sem storage, sem timers.
 * O que toca a página (abrir página/folha, achar o elemento) entra pelo `resolve` injetado.
 */
import { MAX_STEPS } from './steps.js';

export function stepApplies(step, ctx) {
    try {
        return typeof step.when === 'function' ? Boolean(step.when(ctx)) : true;
    } catch {
        return false;
    }
}

/**
 * Lista efetiva de passos para um contexto.
 * @param {readonly any[]} steps
 * @param {object} ctx
 * @param {{seenVersion?: number, max?: number}} [opts] seenVersion > 0: só passos com since maior ("Novidades")
 */
export function selectSteps(steps, ctx, { seenVersion = 0, max = MAX_STEPS } = {}) {
    let list = steps.filter((s) => s.since > seenVersion && stepApplies(s, ctx));
    // Estourou o limite: os opcionais caem do fim para o começo.
    for (let i = list.length - 1; i >= 0 && list.length > max; i--) {
        if (list[i].optional) list = list.filter((_, idx) => idx !== i);
    }
    return list.slice(0, max);
}

/**
 * Decide se o tour abre sozinho.
 * @param {{status?: string, version?: number} | null} stored
 * @returns {{start: boolean, steps: any[], news: boolean}}
 */
export function decideAutoStart(stored, steps, ctx, version, opts = {}) {
    const seen = stored && (stored.status === 'completed' || stored.status === 'skipped') ? Number(stored.version) || 0 : 0;
    if (stored && seen >= version) return { start: false, steps: [], news: false };
    const list = selectSteps(steps, ctx, { ...opts, seenVersion: seen });
    return { start: list.length > 0, steps: list, news: seen > 0 };
}

/**
 * @param {{
 *  steps: any[],
 *  resolve: (step: any, ctx: {direction: 1|-1}) => Promise<any>,
 *  leave?: (step: any) => void,
 *  onChange?: (view: {step: any, index: number, total: number, resolved: any, isFirst: boolean, isLast: boolean}) => void,
 *  onEnd?: (status: 'completed'|'skipped'|'empty') => void,
 *  when?: (step: any) => boolean
 * }} cfg
 *   resolve devolve o alvo (ou true para passo sem alvo); falsy/lançar = passo descartado, o tour segue.
 */
export function createTour({ steps, resolve, leave, onChange, onEnd, when }) {
    let queue = [...steps];
    let index = -1;
    let current = null;
    let token = 0;
    let ended = false;
    let started = false;

    const snapshot = (resolved) => ({
        step: queue[index],
        index,
        total: queue.length,
        resolved,
        isFirst: index === 0,
        isLast: index === queue.length - 1
    });

    function end(status) {
        if (ended) return;
        ended = true;
        token++;
        if (current) leave?.(current);
        current = null;
        onEnd?.(status);
    }

    // Vai para o passo `from` procurando na direção `dir` o primeiro que resolve; descarta os que falham.
    async function goTo(from, dir) {
        const my = ++token;
        let i = from;
        while (i >= 0 && i < queue.length) {
            const step = queue[i];
            let resolved = false;
            try {
                if (!when || when(step)) resolved = await resolve(step, { direction: dir });
            } catch {
                resolved = false;
            }
            if (my !== token || ended) return;
            if (resolved) {
                if (current && current !== step) leave?.(current);
                current = step;
                index = i;
                onChange?.(snapshot(resolved));
                return;
            }
            queue.splice(i, 1); // descartado: o total encolhe
            if (dir < 0) i -= 1;
            // dir > 0: o próximo passo ocupa o mesmo índice
        }
        // Acabou a fila: para frente conclui; para trás fica onde estava.
        if (dir > 0) end(current ? 'completed' : 'empty'); // 'empty': nenhum passo chegou a abrir
        else if (current) {
            index = queue.indexOf(current); // os descartados antes dele deslocaram a posição
            onChange?.(snapshot(true));
        }
    }

    return {
        start() {
            if (started) return Promise.resolve();
            started = true;
            return goTo(0, 1);
        },
        next() {
            if (ended || index < 0) return Promise.resolve();
            if (index >= queue.length - 1) return Promise.resolve(end('completed'));
            return goTo(index + 1, 1);
        },
        prev() {
            if (ended || index <= 0) return Promise.resolve();
            return goTo(index - 1, -1);
        },
        skip: () => end('skipped'),
        finish: () => end('completed'),
        isEnded: () => ended,
        getState: () => (current ? snapshot(true) : null)
    };
}
