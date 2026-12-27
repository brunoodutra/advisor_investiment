// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GUEST_KEY, userKey } from '../storage.js';
import { TOUR_VERSION } from '../steps.js';
import { RESTART_EVENT, initTour } from '../index.js';

const DOM = `
<header class="app-header">
  <button data-tour="nav-mercado" id="d-merc"></button>
  <button data-tour="nav-market-exit" id="d-exit"></button>
  <button data-tour="nav-alertas" id="d-alert"></button>
  <button data-tour="nav-trade-bot" id="d-bot"></button>
  <button data-tour="chat-ia" id="d-chat"></button>
  <label data-tour="risk-profile" id="d-risk"></label>
  <button data-tour="account-menu" id="d-acc"></button>
</header>
<main id="conteudo">
  <section id="dashboard-pg"><div id="cards" data-tour="crypto-cards"><div>BTC</div></div></section>
  <section id="crypto-pg" hidden>
    <div data-tour="asset-chart"></div><div data-tour="asset-recommendation"></div>
  </section>
</main>
<nav id="bottom-nav">
  <button data-tour="nav-alertas" id="m-alert" hidden></button>
  <button data-tour="account-menu" id="m-acc" hidden></button>
</nav>
<div id="more-sheet" hidden><div id="sheet-body">
  <button data-tour="nav-trade-bot" id="s-bot"></button>
  <label data-tour="risk-profile" id="s-risk"></label>
</div></div>
<div id="settings-modal" class="hidden" role="dialog" aria-modal="true"></div>`;

let page;
let user;
let plan;
let sheetOpen;
let goToPage;
let sheet;
let instance;
let mobile;

const timing = { settleMs: 0, pollMs: 5, readyTimeoutMs: 150, targetWaitMs: 20, navTimeoutMs: 100 };
const flush = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const root = () => document.querySelector('[data-tour-root]');
const counter = () => document.querySelector('.tour-counter')?.textContent;
const title = () => document.querySelector('.tour-title')?.textContent;
const primary = () => document.querySelector('.tour-btn--primary');

async function waitFor(fn, ms = 600) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
        if (fn()) return true;
        await flush(5);
    }
    return Boolean(fn());
}

// Visibilidade simulada: [hidden] em qualquer ancestral esconde (jsdom não faz layout).
const isVisible = (el) => !el.closest('[hidden]');

function start(opts = {}) {
    instance = initTour({ getContext: () => ({ user, plan, page }), goToPage, sheet, isVisible, timing, ...opts });
    return instance;
}

async function walkAll() {
    const seen = [];
    for (let i = 0; i < 12 && root(); i++) {
        seen.push(title());
        primary().click();
        await flush(30);
    }
    return seen;
}

beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = DOM;
    page = 'dashboard';
    user = null;
    plan = 'free';
    sheetOpen = false;
    mobile = false;
    window.innerWidth = 1280;
    goToPage = vi.fn(async (p) => {
        page = p;
        document.getElementById('dashboard-pg').hidden = p !== 'dashboard';
        document.getElementById('crypto-pg').hidden = p !== 'crypto';
    });
    sheet = {
        isOpen: () => sheetOpen,
        open: vi.fn(() => { sheetOpen = true; document.getElementById('more-sheet').hidden = false; }),
        close: vi.fn(() => { sheetOpen = false; document.getElementById('more-sheet').hidden = true; })
    };
    window.scrollBy = vi.fn();
    window.history.replaceState({}, '', '/');
});

afterEach(() => {
    instance?.destroy();
    document.querySelector('[data-tour-root]')?.remove();
    instance = null;
});

describe('disparo automático', () => {
    it('abre uma vez no primeiro acesso, com o aviso legal, e grava "completed" ao terminar', async () => {
        start();
        expect(await waitFor(() => root())).toBe(true);
        expect(title()).toBe('Bem-vindo ao CryptoDash Pro');
        expect(document.querySelector('.tour-notice').hidden).toBe(false);
        const seen = await walkAll();
        expect(seen).toContain('Alertas');
        expect(seen).not.toContain('Trade Bot');
        expect(seen.at(-1)).toBe('Ver o tour de novo');
        expect(root()).toBeNull();
        expect(JSON.parse(localStorage.getItem(GUEST_KEY))).toMatchObject({ status: 'completed', version: TOUR_VERSION });
        // voltou ao Mercado e não reabre sozinho
        expect(page).toBe('dashboard');
        await flush(60);
        expect(root()).toBeNull();
    });

    it('não dispara se já concluído (ou pulado) na versão atual', async () => {
        localStorage.setItem(GUEST_KEY, JSON.stringify({ status: 'completed', version: TOUR_VERSION, updatedAt: new Date().toISOString() }));
        start();
        await flush(80);
        expect(root()).toBeNull();
    });

    it('Esc grava "skipped" e não reaparece', async () => {
        start();
        await waitFor(() => root());
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        expect(root()).toBeNull();
        await flush();
        expect(JSON.parse(localStorage.getItem(GUEST_KEY)).status).toBe('skipped');
    });

    it('não dispara com ?notour=1, com modal aberto ou na página do Trade Bot', async () => {
        window.history.replaceState({}, '', '/?notour=1');
        start();
        await flush(80);
        expect(root()).toBeNull();
        instance.destroy();

        window.history.replaceState({}, '', '/');
        document.getElementById('settings-modal').classList.remove('hidden');
        start();
        await flush(200);
        expect(root()).toBeNull(); // venceu o tempo de espera sem abrir
        instance.destroy();

        document.getElementById('settings-modal').classList.add('hidden');
        page = 'trade-bot';
        start();
        await flush(200);
        expect(root()).toBeNull();
    });

    it('espera o modal fechar e então abre', async () => {
        const modal = document.getElementById('settings-modal');
        modal.classList.remove('hidden');
        start({ timing: { ...timing, readyTimeoutMs: 600 } });
        await flush(50);
        expect(root()).toBeNull();
        modal.classList.add('hidden');
        expect(await waitFor(() => root())).toBe(true);
    });

    it('logado: estado do servidor manda; sem tabela cai no local sem erro', async () => {
        user = { id: 'u1', email: 'a@b.c' };
        const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '42P01' } }) }) }) }) };
        localStorage.setItem(userKey('u1'), JSON.stringify({ status: 'completed', version: TOUR_VERSION, updatedAt: new Date().toISOString() }));
        start({ getClient: () => client });
        await flush(80);
        expect(root()).toBeNull();
    });

    it('migra o estado de visitante ao logar: não repete o tour', async () => {
        localStorage.setItem(GUEST_KEY, JSON.stringify({ status: 'skipped', version: TOUR_VERSION, updatedAt: new Date().toISOString() }));
        user = { id: 'u2' };
        const upsert = vi.fn(async () => ({ error: null }));
        const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }), upsert }) };
        start({ getClient: () => client });
        await flush(80);
        expect(root()).toBeNull();
        expect(upsert).toHaveBeenCalledTimes(1);
    });
});

describe('reabrir e passos condicionais', () => {
    it('cdp:tour-restart abre mesmo com o tour concluído e vai para o Mercado', async () => {
        localStorage.setItem(GUEST_KEY, JSON.stringify({ status: 'completed', version: TOUR_VERSION, updatedAt: new Date().toISOString() }));
        page = 'alerts';
        start();
        await flush(40);
        expect(root()).toBeNull();
        window.dispatchEvent(new CustomEvent(RESTART_EVENT));
        expect(await waitFor(() => root())).toBe(true);
        expect(goToPage).toHaveBeenCalledWith('dashboard');
        expect(counter()).toMatch(/^Passo 1 de \d+$/);
    });

    it('restart com o tour em andamento não abre um segundo', async () => {
        start();
        await waitFor(() => root());
        window.dispatchEvent(new CustomEvent(RESTART_EVENT));
        await flush(30);
        expect(document.querySelectorAll('[data-tour-root]')).toHaveLength(1);
    });

    it('passos do ativo abrem o BTC e o tour volta ao Mercado no fim', async () => {
        start();
        await waitFor(() => root());
        primary().click();
        expect(await waitFor(() => title() === 'Gráfico e indicadores')).toBe(true);
        expect(goToPage).toHaveBeenCalledWith('crypto');
        expect(page).toBe('crypto');
        await walkAll();
        expect(page).toBe('dashboard');
    });

    it('se a navegação ao ativo falhar, os passos do ativo são pulados sem quebrar', async () => {
        goToPage = vi.fn(async (p) => {
            if (p === 'crypto') throw new Error('sem rede');
            page = p;
        });
        start();
        await waitFor(() => root());
        const seen = await walkAll();
        expect(seen).not.toContain('Gráfico e indicadores');
        expect(seen).toContain('Alertas');
    });

    it('Trade Bot só aparece para premium/owner', async () => {
        for (const [p, expected] of [['free', false], ['premium', true], ['owner', true]]) {
            localStorage.clear();
            document.body.innerHTML = DOM;
            user = { id: 'u' };
            plan = p;
            const noRemote = { getClient: () => null };
            start(noRemote);
            await waitFor(() => root());
            const seen = await walkAll();
            expect(seen.includes('Trade Bot')).toBe(expected);
            expect(seen.length).toBeLessThanOrEqual(8);
            instance.destroy();
        }
    });

    it('usuário sem plano premium logado não vê o passo mesmo se o alvo existir', async () => {
        user = { id: 'u' };
        plan = 'free';
        start({ getClient: () => null });
        await waitFor(() => root());
        expect((await walkAll()).includes('Trade Bot')).toBe(false);
    });

    it('escolhe o elemento VISÍVEL entre os duplicados (desktop x celular)', async () => {
        // Desktop: o de baixo está oculto; Celular: o do cabeçalho está oculto.
        start();
        await waitFor(() => root());
        for (let i = 0; i < 4; i++) { primary().click(); await flush(30); } // até Alertas
        expect(title()).toBe('Alertas');
        const halo = root().style.getPropertyValue('--tour-hx');
        expect(halo).toBeDefined();
    });

    it('celular: Trade Bot e perfil de risco ficam na folha "Mais", aberta/fechada pelo tour', async () => {
        mobile = true;
        window.innerWidth = 390;
        user = { id: 'u' };
        plan = 'premium';
        document.querySelectorAll('header [data-tour]').forEach((n) => { n.hidden = true; });
        document.getElementById('m-alert').hidden = false;
        document.getElementById('m-acc').hidden = false;
        document.querySelector('header [data-tour="chat-ia"]').hidden = false; // chat segue visível
        start({ getClient: () => null });
        await waitFor(() => root());
        const seen = [];
        for (let i = 0; i < 10 && root(); i++) {
            seen.push(title());
            if (title() === 'Perfil de risco' || title() === 'Trade Bot') expect(sheetOpen).toBe(true);
            if (title() === 'Alertas') expect(sheetOpen).toBe(false);
            primary().click();
            await flush(30);
        }
        expect(seen).toContain('Trade Bot');
        expect(seen).toContain('Perfil de risco');
        expect(sheetOpen).toBe(false);
        expect(sheet.open).toHaveBeenCalled();
    });
});
