// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { FEATURES } from '../features.js';
import { NAV_ITEMS, applyActiveNav, getBarItems, getNavItems, getPrimaryItems, getSheetNavItems, navIdForPage } from '../navItems.js';

const user = { id: 'u1' };
const ids = (items) => items.map((i) => i.id);

const users = {
    visitante: {},
    free: { user, plan: 'free' },
    premium: { user, plan: 'premium' },
    owner: { user, plan: 'owner' }
};

describe('itens do menu por tipo de usuário', () => {
    it('visitante, free: sem Trade Bot', () => {
        for (const who of ['visitante', 'free']) {
            expect(ids(getPrimaryItems(users[who]))).toEqual(['dashboard', 'market-exit', 'alerts']);
            expect(ids(getSheetNavItems(users[who]))).toEqual([]);
        }
    });
    it('premium e owner: Trade Bot na navegação (e na folha do celular)', () => {
        for (const who of ['premium', 'owner']) {
            expect(ids(getPrimaryItems(users[who]))).toEqual(['dashboard', 'market-exit', 'alerts', 'trade-bot']);
            expect(ids(getSheetNavItems(users[who]))).toEqual(['trade-bot']);
        }
    });
    it('plano premium sem login não libera nada', () => {
        expect(ids(getNavItems({ plan: 'premium' }))).not.toContain('trade-bot');
    });
    it('Portfolio fica oculto pela flag única', () => {
        expect(FEATURES.portfolio).toBe(false);
        for (const ctx of Object.values(users)) expect(ids(getNavItems(ctx))).not.toContain('portfolio');
    });
    it('a barra inferior tem 4 atalhos (+ "Mais" no shell) e Chat IA em todos', () => {
        for (const ctx of Object.values(users)) expect(ids(getBarItems(ctx))).toEqual(['dashboard', 'market-exit', 'alerts', 'chat-ia']);
    });
    it('ids estáveis e todos os itens do tour têm data-tour', () => {
        expect(NAV_ITEMS.map((i) => i.id)).toEqual(['dashboard', 'market-exit', 'alerts', 'trade-bot', 'portfolio', 'chat-ia']);
        expect(NAV_ITEMS.map((i) => i.tour)).toEqual(['nav-mercado', 'nav-market-exit', 'nav-alertas', 'nav-trade-bot', 'nav-portfolio', 'chat-ia']);
    });
});

describe('item ativo', () => {
    it('crypto acende Mercado; página sem item não acende nada', () => {
        expect(navIdForPage('crypto')).toBe('dashboard');
        expect(navIdForPage('market-exit')).toBe('market-exit');
        expect(navIdForPage('desconhecida')).toBeNull();
    });
    it('aria-current só em [data-nav-id] e sem mexer em outros botões', () => {
        document.body.innerHTML = `
          <button data-nav-id="dashboard"></button><button data-nav-id="alerts"></button>
          <button data-nav-id="alerts" id="bar"></button><button class="nav-btn active" id="outro"></button>`;
        applyActiveNav('alerts');
        expect([...document.querySelectorAll('[aria-current]')].map((e) => e.dataset.navId)).toEqual(['alerts', 'alerts']);
        expect(document.getElementById('outro').classList.contains('active')).toBe(true);
        applyActiveNav('crypto');
        expect(document.querySelector('[data-nav-id="dashboard"]').getAttribute('aria-current')).toBe('page');
        expect(document.querySelector('[data-nav-id="alerts"]').hasAttribute('aria-current')).toBe(false);
    });
});
