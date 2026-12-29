// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../features.js', async (orig) => ({ FEATURES: { ...(await orig()).FEATURES, lightTheme: true } }));

import { state } from '../state.js';
import { createShell } from '../shell.js';
import { THEME_KEY, applyTheme, getTheme, initTheme, toggleTheme } from '../theme.js';
import { SETTINGS_STORAGE_KEY, initRiskSelects, normalizeProfile, onRiskProfileChange, setRiskProfile } from '../riskProfile.js';

const SKELETON = `
<a class="skip-link" href="#conteudo">Pular</a>
<header class="app-header">
  <nav id="primary-nav" aria-label="Principal"></nav>
  <select id="investmentProfile" data-risk-select data-risk-prefix="Perfil: "></select>
  <div id="header-actions"></div><div id="account-slot"></div>
</header>
<main id="conteudo" tabindex="-1"><button id="in-main">x</button>
  <select id="settings-profile" data-risk-field></select></main>
<nav id="bottom-nav" aria-label="Atalhos"></nav>
<div id="more-sheet" hidden><div class="sheet-scrim"></div>
  <div id="more-sheet-panel" role="dialog" aria-modal="true" tabindex="-1">
    <button type="button" data-sheet-close aria-label="Fechar"></button>
    <div id="more-sheet-body"></div></div></div>`;

let ctx;
let onNavigate;
let onAction;
let shell;
const q = (s) => document.querySelector(s);
const names = (root) => [...root.querySelectorAll('button, a')].map((b) => b.textContent.trim());

function mount(next = {}) {
    shell?.sheet.close({ restoreFocus: false }); // não deixa o listener de Esc da folha anterior vazar
    ctx = { user: null, plan: 'free', ready: true, page: 'dashboard', ...next };
    onNavigate = vi.fn();
    onAction = vi.fn();
    document.body.innerHTML = SKELETON;
    document.body.className = '';
    initRiskSelects();
    shell = createShell({ getContext: () => ctx, onNavigate, onAction });
    shell.render();
}

beforeEach(() => {
    localStorage.clear();
    state.settings.profile = 'moderate';
    state.investmentProfile = 'moderate';
    mount();
});

describe('menu por tipo de usuário (desktop, barra e folha do mesmo array)', () => {
    it('visitante: Mercado, Market Exit, Alertas, Chat IA; Entrar e Criar conta; sem Trade Bot', () => {
        expect(names(q('#primary-nav'))).toEqual(['Mercado', 'Market Exit', 'Alertas']);
        expect(names(q('#header-actions'))).toEqual(['Chat IA']);
        expect(names(q('#bottom-nav'))).toEqual(['Mercado', 'Market Exit', 'Alertas', 'Chat IA', 'Mais']);
        expect(q('#account-slot').textContent).toContain('Entrar');
        expect(q('#account-slot').textContent).toContain('Criar conta');
        expect(q('#more-sheet').textContent).not.toContain('Trade Bot');
        expect(q('#more-sheet').textContent).not.toContain('Sair');
    });
    it('antes de a sessão resolver não mostra "Entrar"', () => {
        mount({ ready: false });
        expect(q('#account-slot').children).toHaveLength(0);
    });
    it('free logado: e-mail, plano Gratuito, Sair; sem Trade Bot', () => {
        mount({ user: { email: 'a@b.com' }, plan: 'free' });
        expect(q('#more-sheet-body').textContent).toContain('a@b.com');
        expect(q('#more-sheet-body').textContent).toContain('Plano: Gratuito');
        expect(q('#more-sheet-body').textContent).toContain('Sair');
        expect(document.body.textContent).not.toContain('Trade Bot');
    });
    it.each(['premium', 'owner'])('%s: Trade Bot no desktop e na folha', (plan) => {
        mount({ user: { email: 'a@b.com' }, plan });
        expect(names(q('#primary-nav'))).toContain('Trade Bot');
        expect(q('#more-sheet-body').textContent).toContain('Trade Bot');
    });
    it('e-mail com HTML é texto, nunca marcação', () => {
        mount({ user: { email: '<img src=x onerror=alert(1)>@x.com' }, plan: 'free' });
        expect(document.querySelector('img')).toBeNull();
    });
    it('tem data-tour nos alvos do menu e aria-current no item ativo', () => {
        mount({ user: { email: 'a@b.com' }, plan: 'owner', page: 'crypto' });
        for (const t of ['nav-mercado', 'nav-market-exit', 'nav-alertas', 'nav-trade-bot', 'chat-ia', 'account-menu']) {
            expect(document.querySelector(`[data-tour="${t}"]`), t).not.toBeNull();
        }
        expect(q('#primary-nav [data-nav-id="dashboard"]').getAttribute('aria-current')).toBe('page');
        expect(q('#bottom-nav [data-nav-id="dashboard"]').getAttribute('aria-current')).toBe('page');
        expect(q('#primary-nav [data-nav-id="alerts"]').hasAttribute('aria-current')).toBe(false);
    });
    it('clique navega pelo id e o badge aparece em todos os itens de alertas', () => {
        q('#bottom-nav [data-nav-id="market-exit"]').click();
        expect(onNavigate).toHaveBeenCalledWith('market-exit');
        window.dispatchEvent(new CustomEvent('alerts:count', { detail: { count: 3 } }));
        const badges = [...document.querySelectorAll('[data-alert-badge]')];
        expect(badges.length).toBeGreaterThanOrEqual(2);
        expect(badges.every((b) => b.textContent === '3' && !b.hidden)).toBe(true);
        expect(q('#primary-nav [data-nav-id="alerts"]').getAttribute('aria-label')).toBe('Alertas, 3 ativos');
        shell.render();
        expect(q('#bottom-nav [data-alert-badge]').textContent).toBe('3');
    });
    it('Chat IA e ações disparam handlers', () => {
        q('#header-actions [data-nav-id="chat-ia"]').click();
        expect(onNavigate).toHaveBeenCalledWith('chat-ia');
        q('#account-slot [data-action="signup"]').click();
        expect(onAction).toHaveBeenCalledWith('signup');
    });
});

describe('folha "Mais" (diálogo acessível)', () => {
    const key = (k, opts = {}) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...opts }));

    it('abre, move o foco para dentro e deixa o resto inert', () => {
        const more = q('#more-btn');
        more.focus();
        more.click();
        expect(q('#more-sheet').hidden).toBe(false);
        expect(q('#more-sheet-panel').contains(document.activeElement)).toBe(true);
        expect(more.getAttribute('aria-expanded')).toBe('true');
        expect(q('#conteudo').hasAttribute('inert')).toBe(true);
        expect(q('header.app-header').hasAttribute('inert')).toBe(true);
        expect(q('#bottom-nav').hasAttribute('inert')).toBe(true);
    });
    it('Esc fecha, remove inert e devolve o foco ao botão "Mais"', () => {
        const more = q('#more-btn');
        more.focus();
        more.click();
        key('Escape');
        expect(q('#more-sheet').hidden).toBe(true);
        expect(q('#conteudo').hasAttribute('inert')).toBe(false);
        expect(document.activeElement).toBe(more);
        expect(more.getAttribute('aria-expanded')).toBe('false');
    });
    it('prende o foco: Tab no último volta ao primeiro; Shift+Tab no primeiro vai ao último', () => {
        mount({ user: { email: 'a@b.com' }, plan: 'premium' });
        q('#more-btn').click();
        const focusables = [...q('#more-sheet-panel').querySelectorAll('button, select, a[href]')];
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        last.focus();
        key('Tab');
        expect(document.activeElement).toBe(first);
        key('Tab', { shiftKey: true });
        expect(document.activeElement).toBe(last);
    });
    it('botão fechar e fundo escuro fecham; ação de conta fecha e dispara o handler', () => {
        q('#more-btn').click();
        q('[data-sheet-close]').click();
        expect(q('#more-sheet').hidden).toBe(true);
        q('#more-btn').click();
        q('#more-sheet .sheet-scrim').click();
        expect(q('#more-sheet').hidden).toBe(true);
        q('#more-btn').click();
        q('#more-sheet [data-action="settings"]').click();
        expect(q('#more-sheet').hidden).toBe(true);
        expect(onAction).toHaveBeenCalledWith('settings');
    });
    it('navegar pela folha fecha e navega; tema mantém a folha aberta', () => {
        mount({ user: { email: 'a@b.com' }, plan: 'owner' });
        q('#more-btn').click();
        q('#more-sheet [data-action="theme"]').click();
        expect(onAction).toHaveBeenCalledWith('theme');
        expect(q('#more-sheet').hidden).toBe(false);
        q('#more-sheet [data-nav-id="trade-bot"]').click();
        expect(q('#more-sheet').hidden).toBe(true);
        expect(onNavigate).toHaveBeenCalledWith('trade-bot');
    });
});

describe('menu da conta (desktop)', () => {
    beforeEach(() => mount({ user: { email: 'a@b.com' }, plan: 'free' }));
    it('abre por clique, setas navegam, Esc fecha e devolve o foco', () => {
        const trigger = q('#account-menu-btn');
        trigger.focus();
        trigger.click();
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        const items = [...q('#account-menu-panel').querySelectorAll('button, a')];
        expect(document.activeElement).toBe(items[0]);
        items[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
        expect(document.activeElement).toBe(items[1]);
        items[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
        expect(document.activeElement).toBe(items[items.length - 1]);
        document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(q('#account-menu-panel').hidden).toBe(true);
        expect(document.activeElement).toBe(trigger);
    });
    it('item do menu dispara a ação e fecha; "Ver o tour de novo" existe', () => {
        q('#account-menu-btn').click();
        expect(q('#account-menu-panel').textContent).toContain('Ver o tour de novo');
        q('#account-menu-panel [data-action="tour"]').click();
        expect(onAction).toHaveBeenCalledWith('tour');
        expect(q('#account-menu-panel').hidden).toBe(true);
    });
});

describe('tema persistido', () => {
    it('alterna, grava em localStorage e reflete aria-pressed em todos os controles', () => {
        mount({ user: { email: 'a@b.com' }, plan: 'free' });
        q('#account-menu-btn').click();
        const controls = () => [...document.querySelectorAll('[data-theme-toggle]')];
        expect(controls().length).toBeGreaterThanOrEqual(2);
        expect(controls().every((c) => c.getAttribute('aria-pressed') === 'true')).toBe(true);
        toggleTheme();
        expect(getTheme()).toBe('light');
        expect(localStorage.getItem(THEME_KEY)).toBe('light');
        expect(controls().every((c) => c.getAttribute('aria-pressed') === 'false')).toBe(true);
        expect(controls().every((c) => c.querySelector('i').className.includes('fa-sun'))).toBe(true);
    });
    it('restaura o tema salvo ao iniciar', () => {
        localStorage.setItem(THEME_KEY, 'light');
        initTheme();
        expect(document.body.classList.contains('light-theme')).toBe(true);
        applyTheme('dark');
        expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    });
});

describe('perfil de risco: uma fonte de verdade', () => {
    it('rótulos em português no header ("Perfil: ...") e no modal', () => {
        expect([...q('#investmentProfile').options].map((o) => o.textContent)).toEqual(['Perfil: Conservador', 'Perfil: Moderado', 'Perfil: Agressivo']);
        expect([...q('#settings-profile').options].map((o) => o.textContent)).toEqual(['Conservador', 'Moderado', 'Agressivo']);
    });
    it('mudar no header persiste e atualiza folha e modal', () => {
        const cb = vi.fn();
        const off = onRiskProfileChange(cb);
        const header = q('#investmentProfile');
        header.value = 'aggressive';
        header.dispatchEvent(new Event('change', { bubbles: true }));
        expect(state.settings.profile).toBe('aggressive');
        expect(state.investmentProfile).toBe('aggressive');
        expect(JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY)).profile).toBe('aggressive');
        expect(q('#settings-profile').value).toBe('aggressive');
        expect(q('#more-sheet select').value).toBe('aggressive');
        expect(cb).toHaveBeenCalledWith('aggressive', { persist: true });
        off();
    });
    it('mudar na folha atualiza o header; ao redesenhar o menu o valor continua', () => {
        const sel = q('#more-sheet select');
        sel.value = 'conservative';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        expect(q('#investmentProfile').value).toBe('conservative');
        shell.render();
        expect(q('#more-sheet select').value).toBe('conservative');
    });
    it('hidratação sem persistir nem notificar; valor inválido vira Moderado', () => {
        const cb = vi.fn();
        const off = onRiskProfileChange(cb);
        setRiskProfile('conservative', { persist: false, notify: false });
        expect(cb).not.toHaveBeenCalled();
        expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).toBeNull();
        expect(q('#investmentProfile').value).toBe('conservative');
        expect(normalizeProfile('xyz')).toBe('moderate');
        off();
    });
});
