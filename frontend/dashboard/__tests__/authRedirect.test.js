// @vitest-environment jsdom
// @vitest-environment-options {"url": "http://app.test/dashboard/"}
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AFTER_LOGIN_PAGE_KEY, consumeAfterLoginPage, goToLogin } from '../authRedirect.js';

const assign = vi.fn();
beforeEach(() => {
    sessionStorage.clear();
    assign.mockReset();
    Object.defineProperty(window, 'location', { configurable: true, value: { assign } });
});

describe('goToLogin', () => {
    it('vai para /login?next=/dashboard/ e guarda a página pedida', () => {
        goToLogin('portfolio');
        expect(assign).toHaveBeenCalledWith('/login?next=%2Fdashboard%2F');
        expect(consumeAfterLoginPage()).toBe('portfolio');
        expect(consumeAfterLoginPage()).toBeNull();
    });
    it('não guarda a própria home e repassa mode/reason', () => {
        goToLogin('dashboard', { mode: 'signup' });
        expect(sessionStorage.getItem(AFTER_LOGIN_PAGE_KEY)).toBeNull();
        expect(assign).toHaveBeenCalledWith('/login?next=%2Fdashboard%2F&mode=signup');
        goToLogin('alerts', { reason: 'expired' });
        expect(assign).toHaveBeenLastCalledWith('/login?next=%2Fdashboard%2F&reason=expired');
    });
});
