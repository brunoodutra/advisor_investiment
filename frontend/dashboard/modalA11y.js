/**
 * Acessibilidade de modais: role=dialog, aria-modal, rótulo, foco preso no diálogo,
 * Esc para fechar e foco devolvido a quem abriu.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function visible(el) {
    return !el.closest('[hidden]') && el.getAttribute('aria-hidden') !== 'true';
}

/**
 * @param {{overlay: HTMLElement, dialog?: HTMLElement, labelledBy?: string, display?: string, initialFocus?: () => HTMLElement|null, onClose?: () => void}} opts
 *   overlay: elemento que é escondido/mostrado; dialog: o painel (padrão: 1º filho de 1º filho).
 */
export function createModal({ overlay, dialog, labelledBy, display = 'block', initialFocus, onClose }) {
    const panel = dialog || overlay.querySelector('[data-modal-panel]') || overlay.firstElementChild?.firstElementChild || overlay;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    if (labelledBy) panel.setAttribute('aria-labelledby', labelledBy);
    if (!panel.hasAttribute('tabindex')) panel.setAttribute('tabindex', '-1');
    overlay.setAttribute('aria-hidden', overlay.classList.contains('hidden') ? 'true' : 'false');

    let opener = null;
    let isOpen = false;

    const focusables = () => [...panel.querySelectorAll(FOCUSABLE)].filter(visible);

    function onKeydown(e) {
        if (!isOpen) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            close();
            return;
        }
        if (e.key !== 'Tab') return;
        const list = focusables();
        if (!list.length) {
            e.preventDefault();
            panel.focus();
            return;
        }
        const first = list[0];
        const last = list[list.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || !panel.contains(active))) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
            e.preventDefault();
            first.focus();
        }
    }

    function open() {
        if (isOpen) return;
        isOpen = true;
        opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        overlay.classList.remove('hidden');
        overlay.style.display = display;
        overlay.setAttribute('aria-hidden', 'false');
        document.addEventListener('keydown', onKeydown, true);
        const target = initialFocus?.() || focusables()[0] || panel;
        target.focus();
    }

    function close() {
        if (!isOpen) return;
        isOpen = false;
        overlay.classList.add('hidden');
        overlay.style.display = 'none';
        overlay.setAttribute('aria-hidden', 'true');
        document.removeEventListener('keydown', onKeydown, true);
        const back = opener;
        opener = null;
        if (back && back.isConnected) back.focus();
        onClose?.();
    }

    return { open, close, isOpen: () => isOpen, panel };
}
