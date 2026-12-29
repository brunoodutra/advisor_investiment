// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createModal } from '../modalA11y.js';

let overlay, opener, onClose, modal;

beforeEach(() => {
    document.body.innerHTML = `
        <button id="opener">abrir</button>
        <div id="m" class="hidden" style="display:none"><div class="wrap"><div class="panel">
            <h3 id="t">Título</h3>
            <button id="first">1</button><input id="mid"><button id="last">3</button>
        </div></div></div>`;
    overlay = document.getElementById('m');
    opener = document.getElementById('opener');
    onClose = vi.fn();
    modal = createModal({ overlay, labelledBy: 't', onClose });
    opener.focus();
});

const press = (key, opts = {}) => document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...opts }));

describe('createModal', () => {
    it('marca o painel como dialog modal rotulado', () => {
        const panel = overlay.querySelector('.panel');
        expect(panel.getAttribute('role')).toBe('dialog');
        expect(panel.getAttribute('aria-modal')).toBe('true');
        expect(panel.getAttribute('aria-labelledby')).toBe('t');
        expect(overlay.getAttribute('aria-hidden')).toBe('true');
    });
    it('abre, foca o primeiro controle e fecha devolvendo o foco', () => {
        modal.open();
        expect(overlay.classList.contains('hidden')).toBe(false);
        expect(overlay.getAttribute('aria-hidden')).toBe('false');
        expect(document.activeElement.id).toBe('first');
        modal.close();
        expect(overlay.classList.contains('hidden')).toBe(true);
        expect(document.activeElement).toBe(opener);
        expect(onClose).toHaveBeenCalledTimes(1);
    });
    it('Esc fecha', () => {
        modal.open();
        press('Escape');
        expect(modal.isOpen()).toBe(false);
        expect(document.activeElement).toBe(opener);
    });
    it('Tab prende o foco no diálogo (volta ao primeiro; Shift+Tab vai ao último)', () => {
        modal.open();
        document.getElementById('last').focus();
        press('Tab');
        expect(document.activeElement.id).toBe('first');
        press('Tab', { shiftKey: true });
        expect(document.activeElement.id).toBe('last');
    });
    it('Esc não faz nada com o modal fechado', () => {
        press('Escape');
        expect(onClose).not.toHaveBeenCalled();
    });
    it('initialFocus tem prioridade', () => {
        const m2 = createModal({ overlay, initialFocus: () => document.getElementById('mid') });
        m2.open();
        expect(document.activeElement.id).toBe('mid');
        m2.close();
    });
});
