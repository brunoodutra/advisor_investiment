/**
 * Tour de primeiro acesso: liga estado (storage), regras (engine/steps) e tela (view) ao dashboard.
 * Dispara sozinho UMA vez depois do boot, da sessão e do plano; reabre por `cdp:tour-restart`.
 */
import { canUseTradeBot } from '../tradebot/access.js';
import { TOUR_STEPS, TOUR_VERSION } from './steps.js';
import { createTour, decideAutoStart, selectSteps } from './engine.js';
import { createTourStorage } from './storage.js';
import { createTourView, findTarget, isElementVisible } from './view.js';

export const RESTART_EVENT = 'cdp:tour-restart';
const DESKTOP_MIN = 1024; // abaixo disso o menu é a barra inferior + folha "Mais"
const MODAL_SELECTOR = '#settings-modal, #alert-modal, #ai-chat-modal, [role="dialog"][aria-modal="true"]';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const withTimeout = (promise, ms) => Promise.race([promise, sleep(ms)]);

/** Elemento e ancestrais sem hidden/.hidden/display:none (visibilidade "lógica", não depende de layout). */
function isShown(node) {
    for (let n = node; n && n.nodeType === 1; n = n.parentElement) {
        if (n.hasAttribute('hidden') || n.classList.contains('hidden') || n.style.display === 'none') return false;
    }
    return true;
}

/**
 * @param {{
 *  getContext: () => {user?: any, plan?: string, page?: string},
 *  goToPage: (page: 'dashboard'|'crypto') => any,   // abre o Mercado ou o BTC
 *  sheet?: {open: Function, close: Function, isOpen: () => boolean},
 *  getClient?: () => any,
 *  doc?: Document, win?: Window, storage?: Storage,
 *  isVisible?: (el: Element) => boolean,
 *  timing?: {settleMs?: number, pollMs?: number, readyTimeoutMs?: number, targetWaitMs?: number, navTimeoutMs?: number}
 * }} deps
 */
export function initTour({ getContext, goToPage, sheet = null, getClient = () => null, doc = document, win = window, storage, isVisible, timing = {} }) {
    const t = { settleMs: 700, pollMs: 500, readyTimeoutMs: 10000, targetWaitMs: 1200, navTimeoutMs: 4000, ...timing };
    const visible = isVisible || ((el) => isElementVisible(el, win));
    const store = createTourStorage({ getClient, storage });
    let active = false;
    let autoTried = false;

    const userId = () => getContext().user?.id || null;
    const tourCtx = () => {
        const c = getContext();
        return { isPremium: canUseTradeBot(c.user, c.plan), isLoggedIn: Boolean(c.user), isMobile: win.innerWidth < DESKTOP_MIN };
    };
    const currentPage = () => getContext().page || 'dashboard';

    const disabledByUrl = () => {
        const q = new URLSearchParams(win.location?.search || '');
        return q.get('notour') === '1' || q.has('auth') || q.has('code');
    };

    function blockedByUi() {
        if (sheet?.isOpen?.()) return true;
        if (currentPage() === 'trade-bot') return true;
        return [...doc.querySelectorAll(MODAL_SELECTOR)].some((n) => !n.closest('[data-tour-root]') && isShown(n));
    }

    async function waitForTarget(names, root, patient = true) {
        const deadline = Date.now() + (patient ? t.targetWaitMs : 0);
        for (;;) {
            const found = findTarget(names, { doc: root, win, isVisible: visible });
            if (found || Date.now() >= deadline) return found;
            await sleep(50);
        }
    }

    // Navegação mínima do próprio tour; `navigated` diz se precisa devolver o usuário ao Mercado no fim.
    let navigated = false;
    async function ensurePage(page) {
        if (page === 'dashboard' && currentPage() !== 'dashboard') {
            navigated = true;
            await goToPage('dashboard');
        } else if (page === 'crypto' && currentPage() !== 'crypto') {
            navigated = true;
            await withTimeout(Promise.resolve(goToPage('crypto')).catch(() => {}), t.navTimeoutMs);
        }
    }
    function ensureSheet(wantOpen) {
        if (!sheet) return;
        if (wantOpen && !sheet.isOpen()) sheet.open();
        else if (!wantOpen && sheet.isOpen()) sheet.close({ restoreFocus: false });
    }

    async function run({ steps, news }) {
        if (active || !steps.length) return;
        active = true;
        navigated = false;
        let tour = null;
        const view = createTourView({
            doc,
            win,
            onNext: () => tour?.next(),
            onPrev: () => tour?.prev(),
            onSkip: () => tour?.skip()
        });

        const resolve = async (step) => {
            view.releaseBackground(); // a folha "Mais" precisa abrir/fechar sem o fundo inerte do tour
            const c = tourCtx();
            const inSheet = Boolean(step.sheet) && c.isMobile;
            const before = currentPage();
            if (step.page) await ensurePage(step.page);
            if (step.page && currentPage() !== step.page) return false; // a navegação falhou: pula o passo
            const sheetChanged = inSheet !== Boolean(sheet?.isOpen?.());
            ensureSheet(inSheet);
            if (!step.targets?.length) return true;
            const root = inSheet ? doc.getElementById('more-sheet') || doc : doc;
            // Só espera o alvo aparecer quando este passo acabou de trocar de página/abrir a folha.
            const patient = before !== currentPage() || sheetChanged;
            return waitForTarget(step.targets, root, patient);
        };

        tour = createTour({
            steps,
            when: (step) => (typeof step.when === 'function' ? step.when(tourCtx()) : true),
            resolve,
            onChange: ({ step, index, total, resolved, isFirst, isLast }) =>
                view.show({
                    title: step.title,
                    body: step.body,
                    notice: Boolean(step.notice),
                    index,
                    total,
                    isFirst,
                    isLast,
                    news,
                    target: resolved === true ? null : resolved
                }),
            onEnd: (status) => {
                ensureSheet(false);
                view.hide({ fallbackFocus: () => findTarget(['account-menu'], { doc, win, isVisible: visible }) });
                if (navigated && currentPage() !== 'dashboard') void goToPage('dashboard');
                active = false;
                if (status === 'empty') return; // nada foi mostrado: não conta como visto
                // Falha de gravação nunca aparece para o usuário: o local já foi salvo.
                store.save(userId(), { status, version: TOUR_VERSION }).catch(() => {});
            }
        });
        await tour.start();
    }

    async function waitUntilReady(uid) {
        const deadline = Date.now() + t.readyTimeoutMs;
        await sleep(t.settleMs); // deixa o boot e a primeira pintura assentarem (sem flash)
        for (;;) {
            if (userId() !== uid) return false; // a conta mudou no meio
            const cards = doc.querySelector('[data-tour="crypto-cards"]');
            const ready = doc.visibilityState !== 'hidden' && currentPage() === 'dashboard' && cards?.children.length > 0 && !blockedByUi() && !active;
            if (ready) return true;
            if (Date.now() >= deadline) return false;
            await sleep(t.pollMs);
        }
    }

    async function maybeAutoStart() {
        if (autoTried) return;
        autoTried = true;
        if (disabledByUrl()) return;
        const uid = userId();
        let stored = null;
        try {
            stored = await store.load(uid);
        } catch {
            stored = null;
        }
        const decision = decideAutoStart(stored, TOUR_STEPS, tourCtx(), TOUR_VERSION);
        if (!decision.start) return;
        if (!(await waitUntilReady(uid))) return;
        await run({ steps: decision.steps, news: decision.news });
    }

    function restart() {
        if (active) return;
        void run({ steps: selectSteps(TOUR_STEPS, tourCtx()), news: false });
    }
    win.addEventListener(RESTART_EVENT, restart);

    void maybeAutoStart();

    return {
        restart,
        destroy: () => win.removeEventListener(RESTART_EVENT, restart),
        isActive: () => active
    };
}

export { TOUR_VERSION };
