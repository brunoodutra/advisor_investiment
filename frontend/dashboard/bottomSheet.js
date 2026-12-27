/**
 * Folha inferior ("Mais") como diálogo acessível: Esc fecha, foco preso dentro,
 * restaurado ao fechar; o resto da página fica `inert` enquanto aberta.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), select:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function getFocusable(container) {
    // Sem offsetParent (nulo no jsdom): só descarta o que está em [hidden].
    return [...container.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('[hidden]'));
}

/**
 * @param {{sheet: HTMLElement, panel: HTMLElement, getOpener: () => HTMLElement|null, inertTargets?: () => Element[], onToggle?: (open: boolean) => void}} opts
 */
export function createBottomSheet({ sheet, panel, getOpener, inertTargets = () => [], onToggle }) {
    let open = false;
    let opener = null;

    function onKeydown(e) {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            api.close();
            return;
        }
        if (e.key !== 'Tab') return;
        const items = getFocusable(panel);
        if (!items.length) {
            e.preventDefault();
            panel.focus();
            return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const active = document.activeElement;
        if (e.shiftKey && (active === first || active === panel || !panel.contains(active))) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && (active === last || !panel.contains(active))) {
            e.preventDefault();
            first.focus();
        }
    }

    const api = {
        isOpen: () => open,
        open() {
            if (open) return;
            open = true;
            opener = getOpener?.() || document.activeElement;
            sheet.hidden = false;
            inertTargets().forEach((el) => el.setAttribute('inert', ''));
            document.body.classList.add('sheet-open');
            document.addEventListener('keydown', onKeydown, true);
            onToggle?.(true);
            (getFocusable(panel)[0] || panel).focus();
        },
        close({ restoreFocus = true } = {}) {
            if (!open) return;
            open = false;
            document.removeEventListener('keydown', onKeydown, true);
            sheet.hidden = true;
            // inert sai ANTES de devolver o foco, senão o foco não pousa no gatilho.
            inertTargets().forEach((el) => el.removeAttribute('inert'));
            document.body.classList.remove('sheet-open');
            onToggle?.(false);
            if (restoreFocus && opener && document.contains(opener)) opener.focus();
            opener = null;
        }
    };
    return api;
}
