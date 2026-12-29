import { describe, expect, it, vi } from 'vitest';
import { allowedForGuest, conditionText, runCheck, shouldTrigger, statusText, triggerMessage, validPrice } from '../alertsEngine.js';

const alert = (extra = {}) => ({ id: 'a1', crypto_id: 'bitcoin', crypto_symbol: 'BTC', operator: 'gte', target_price: 100, enabled: true, ...extra });

describe('shouldTrigger', () => {
    it('≥ e ≤ comparam com o alvo', () => {
        expect(shouldTrigger(alert(), 100)).toBe(true);
        expect(shouldTrigger(alert(), 99.99)).toBe(false);
        expect(shouldTrigger(alert({ operator: 'lte' }), 100)).toBe(true);
        expect(shouldTrigger(alert({ operator: 'lte' }), 100.01)).toBe(false);
    });
    it('ignora preço ausente, zero, negativo ou inválido (lastPrice ?? 0 não dispara "≤")', () => {
        for (const bad of [null, undefined, 0, '0', -1, NaN, 'abc', '']) {
            expect(shouldTrigger(alert({ operator: 'lte' }), bad)).toBe(false);
        }
    });
    it('alvo precisa ser > 0 e alerta pausado não dispara', () => {
        expect(shouldTrigger(alert({ target_price: 0, operator: 'lte' }), 5)).toBe(false);
        expect(shouldTrigger(alert({ target_price: -3, operator: 'lte' }), 5)).toBe(false);
        expect(shouldTrigger(alert({ enabled: false }), 500)).toBe(false);
    });
    it('validPrice', () => {
        expect(validPrice('12.5')).toBe(12.5);
        expect(validPrice(0)).toBeNull();
    });
});

describe('textos', () => {
    it('mensagem da notificação', () => {
        expect(triggerMessage(alert(), 101234.5)).toBe('BTC chegou a US$ 101,234.50 (alerta: ≥ US$ 100.00)');
        expect(triggerMessage(alert({ operator: 'lte' }), 90)).toContain('(alerta: ≤ US$ 100.00)');
    });
    it('status: Ativo · Pausado · Disparado em dd/mm hh:mm', () => {
        expect(statusText(alert())).toBe('Ativo');
        expect(statusText(alert({ enabled: false }))).toBe('Pausado');
        const d = new Date(2026, 11, 28, 9, 5).toISOString();
        expect(statusText(alert({ enabled: false, last_triggered_at: d }))).toBe('Disparado em 28/12 09:05');
    });
    it('condição', () => {
        expect(conditionText(alert())).toBe('BTC ≥ US$ 100.00');
    });
    it('visitante só BTC', () => {
        expect(allowedForGuest('bitcoin')).toBe(true);
        expect(allowedForGuest('ethereum')).toBe(false);
    });
});

describe('runCheck', () => {
    const binanceSymbol = (id) => ({ bitcoin: 'BTCUSDT', ethereum: 'ETHUSDT' })[id];
    const base = (over) => ({
        alerts: [alert()],
        getPrice: vi.fn(async () => 150),
        binanceSymbol,
        claim: vi.fn(async () => true),
        notify: vi.fn(),
        ...over
    });

    it('dispara uma vez: claim e notificação', async () => {
        const deps = base();
        expect(await runCheck(deps)).toBe(1);
        expect(deps.claim).toHaveBeenCalledTimes(1);
        expect(deps.notify).toHaveBeenCalledWith(deps.alerts[0], 150);
    });
    it('só avisa quem gravou a linha (outra aba já disparou)', async () => {
        const deps = base({ claim: vi.fn(async () => false) });
        expect(await runCheck(deps)).toBe(0);
        expect(deps.notify).not.toHaveBeenCalled();
    });
    it('erro ao gravar não notifica', async () => {
        const deps = base({ claim: vi.fn(async () => { throw new Error('x'); }) });
        expect(await runCheck(deps)).toBe(0);
        expect(deps.notify).not.toHaveBeenCalled();
    });
    it('preço indisponível, zero ou erro de rede não dispara', async () => {
        for (const getPrice of [async () => null, async () => 0, async () => { throw new Error('rede'); }]) {
            const deps = base({ alerts: [alert({ operator: 'lte' })], getPrice });
            expect(await runCheck(deps)).toBe(0);
            expect(deps.claim).not.toHaveBeenCalled();
        }
    });
    it('não consulta preço sem alerta ativo e busca cada símbolo uma vez', async () => {
        const none = base({ alerts: [alert({ enabled: false })] });
        await runCheck(none);
        expect(none.getPrice).not.toHaveBeenCalled();

        const two = base({ alerts: [alert({ id: '1' }), alert({ id: '2', target_price: 120 }), alert({ id: '3', crypto_id: 'ethereum', crypto_symbol: 'ETH' })] });
        expect(await runCheck(two)).toBe(3);
        expect(two.getPrice).toHaveBeenCalledTimes(2);
    });
});
