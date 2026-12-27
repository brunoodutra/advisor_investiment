// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeLayout, createTourView, findTarget, isElementVisible } from '../view.js';

const model = (over = {}) => ({ title: 'Título', body: 'Corpo', index: 0, total: 3, isFirst: true, isLast: false, notice: false, news: false, target: null, ...over });
const key = (k, extra = {}) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...extra }));

let handlers;
let view;
let opener;

beforeEach(() => {
    document.body.innerHTML = '<main id="app"><button id="opener">abrir</button></main><div id="other">x</div>';
    opener = document.getElementById('opener');
    opener.focus();
    handlers = { onNext: vi.fn(), onPrev: vi.fn(), onSkip: vi.fn() };
    view = createTourView({ ...handlers });
});
afterEach(() => view.hide());

describe('acessibilidade do cartão', () => {
    it('role=dialog, aria-modal, título e descrição ligados', () => {
        view.show(model());
        const card = document.querySelector('[role="dialog"]');
        expect(card.getAttribute('aria-modal')).toBe('true');
        expect(document.getElementById(card.getAttribute('aria-labelledby')).textContent).toBe('Título');
        expect(document.getElementById(card.getAttribute('aria-describedby')).textContent).toBe('Corpo');
        expect(document.querySelector('.tour-counter').getAttribute('aria-live')).toBe('polite');
        expect(document.querySelector('.tour-counter').textContent).toBe('Passo 1 de 3');
    });

    it('foco inicial no botão principal e restaurado ao fechar', () => {
        view.show(model());
        expect(document.activeElement.textContent).toBe('Próximo');
        view.hide();
        expect(document.activeElement).toBe(opener);
    });

    it('usa o foco de reserva quando o gatilho sumiu', () => {
        const fallback = document.createElement('button');
        document.body.appendChild(fallback);
        view.show(model());
        opener.remove();
        view.hide({ fallbackFocus: () => fallback });
        expect(document.activeElement).toBe(fallback);
    });

    it('prende o Tab (último -> primeiro, Shift+Tab primeiro -> último)', () => {
        view.show(model({ isFirst: false, index: 1 }));
        const btns = [...document.querySelectorAll('.tour-card button')].filter((b) => !b.hidden);
        btns.at(-1).focus();
        key('Tab');
        expect(document.activeElement).toBe(btns[0]);
        key('Tab', { shiftKey: true });
        expect(document.activeElement).toBe(btns.at(-1));
    });

    it('foco fora do cartão volta para dentro', () => {
        view.show(model());
        opener.focus();
        key('Tab');
        expect(document.querySelector('.tour-card').contains(document.activeElement)).toBe(true);
    });

    it('Esc pula; setas navegam; Voltar some no primeiro passo', () => {
        view.show(model({ isFirst: false, index: 1 }));
        key('ArrowRight');
        key('ArrowLeft');
        key('Escape');
        expect(handlers.onNext).toHaveBeenCalledTimes(1);
        expect(handlers.onPrev).toHaveBeenCalledTimes(1);
        expect(handlers.onSkip).toHaveBeenCalledTimes(1);
        view.show(model());
        expect([...document.querySelectorAll('.tour-btn')].find((b) => b.textContent === 'Voltar').hidden).toBe(true);
        key('ArrowLeft');
        expect(handlers.onPrev).toHaveBeenCalledTimes(1);
    });

    it('Esc/Tab não vazam para outros listeners em captura (folha "Mais")', () => {
        const leaked = vi.fn();
        document.addEventListener('keydown', leaked, true);
        view.show(model());
        key('Escape');
        key('Tab');
        document.removeEventListener('keydown', leaked, true);
        expect(leaked).not.toHaveBeenCalled();
    });

    it('botões Pular, Fechar e Próximo chamam os callbacks; última etapa vira Concluir', () => {
        view.show(model());
        document.querySelector('.tour-btn--ghost').click();
        document.querySelector('.tour-close').click();
        document.querySelector('.tour-btn--primary').click();
        expect(handlers.onSkip).toHaveBeenCalledTimes(2);
        expect(handlers.onNext).toHaveBeenCalledTimes(1);
        view.show(model({ isLast: true, index: 2 }));
        expect(document.querySelector('.tour-btn--primary').textContent).toBe('Concluir');
    });

    it('fundo fica inert enquanto aberto e volta ao normal (sem tocar no que já era inert)', () => {
        document.getElementById('other').setAttribute('inert', '');
        view.show(model());
        expect(document.getElementById('app').hasAttribute('inert')).toBe(true);
        expect(document.querySelector('[data-tour-root]').hasAttribute('inert')).toBe(false);
        view.releaseBackground();
        expect(document.getElementById('app').hasAttribute('inert')).toBe(false);
        view.show(model());
        view.hide();
        expect(document.getElementById('app').hasAttribute('inert')).toBe(false);
        expect(document.getElementById('other').hasAttribute('inert')).toBe(true);
    });

    it('texto com HTML aparece como texto, nunca como marcação', () => {
        view.show(model({ title: '<img src=x onerror=alert(1)>', body: '<script>boom()</script>' }));
        expect(document.querySelector('.tour-card img, .tour-card script')).toBeNull();
        expect(document.querySelector('.tour-body').textContent).toBe('<script>boom()</script>');
    });

    it('aviso legal: destacado na boas-vindas, rodapé nos demais', () => {
        view.show(model({ notice: true }));
        expect(document.querySelector('.tour-notice').hidden).toBe(false);
        expect(document.querySelector('.tour-legal').hidden).toBe(true);
        view.show(model());
        expect(document.querySelector('.tour-legal').textContent).toMatch(/Não é recomendação de investimento/);
    });

    it('limpa nós e listeners ao fechar', () => {
        view.show(model());
        view.hide();
        expect(document.querySelector('[data-tour-root]')).toBeNull();
        key('Escape');
        expect(handlers.onSkip).not.toHaveBeenCalled();
        expect(view.isOpen()).toBe(false);
    });
});

describe('posição', () => {
    it('destaca o alvo (halo via custom properties) e reposiciona', () => {
        const target = document.createElement('div');
        document.body.appendChild(target);
        target.getBoundingClientRect = () => ({ top: 100, left: 200, width: 300, height: 50, bottom: 150, right: 500 });
        view.show(model({ target }));
        const root = document.querySelector('[data-tour-root]');
        expect(root.style.getPropertyValue('--tour-hx')).toBe('194px');
        expect(root.style.getPropertyValue('--tour-hw')).toBe('312px');
        expect(root.dataset.dock).toBe('float');
        target.getBoundingClientRect = () => ({ top: 300, left: 10, width: 100, height: 40, bottom: 340, right: 110 });
        view.reposition();
        expect(root.style.getPropertyValue('--tour-hy')).toBe('294px');
    });

    it('computeLayout: celular acopla em cima/embaixo conforme o alvo; sem alvo centraliza', () => {
        const card = { height: 200 };
        expect(computeLayout({ rect: { top: 700, left: 10, width: 60, height: 50 }, card, vw: 390, vh: 800 }).card.mode).toBe('dock-top');
        expect(computeLayout({ rect: { top: 100, left: 10, width: 60, height: 50 }, card, vw: 390, vh: 800 }).card.mode).toBe('dock-bottom');
        expect(computeLayout({ rect: null, card, vw: 1280, vh: 800 }).card.mode).toBe('center');
    });

    it('computeLayout: desktop põe o cartão abaixo, depois acima, e no canto para alvo enorme', () => {
        const card = { height: 200 };
        const below = computeLayout({ rect: { top: 50, left: 600, width: 100, height: 40 }, card, vw: 1280, vh: 800 }).card;
        expect(below.y).toBeGreaterThan(90);
        const above = computeLayout({ rect: { top: 700, left: 600, width: 100, height: 40 }, card, vw: 1280, vh: 800 }).card;
        expect(above.y).toBeLessThan(700);
        const huge = computeLayout({ rect: { top: 0, left: 0, width: 1280, height: 800 }, card, vw: 1280, vh: 800 }).card;
        expect(huge.x + 380).toBeLessThanOrEqual(1280);
        expect(huge.y + 200).toBeLessThanOrEqual(800);
    });
});

describe('alvos visíveis', () => {
    const mountDuplicates = () => {
        document.body.innerHTML = '<button id="a" data-tour="nav-alertas" hidden></button><button id="b" data-tour="nav-alertas"></button>';
    };
    it('findTarget escolhe o primeiro elemento visível entre os duplicados', () => {
        mountDuplicates();
        const isVisible = (el) => !el.hidden;
        expect(findTarget(['nav-alertas'], { isVisible }).id).toBe('b');
        expect(findTarget(['nao-existe'], { isVisible })).toBeNull();
    });

    it('isElementVisible exige caixa, não [hidden] e interseção horizontal com a viewport', () => {
        mountDuplicates();
        const b = document.getElementById('b');
        expect(isElementVisible(b)).toBe(false); // jsdom: sem layout
        b.getClientRects = () => [{}];
        b.getBoundingClientRect = () => ({ top: 0, left: 10, width: 50, height: 20, right: 60, bottom: 20 });
        expect(isElementVisible(b)).toBe(true);
        b.getBoundingClientRect = () => ({ top: 0, left: window.innerWidth + 10, width: 50, height: 20, right: window.innerWidth + 60, bottom: 20 });
        expect(isElementVisible(b)).toBe(false);
        const a = document.getElementById('a');
        a.getClientRects = () => [{}];
        a.getBoundingClientRect = () => ({ top: 0, left: 10, width: 50, height: 20, right: 60, bottom: 20 });
        expect(isElementVisible(a)).toBe(false);
    });
});
