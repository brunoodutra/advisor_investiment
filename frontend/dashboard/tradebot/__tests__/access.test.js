import { describe, expect, it } from 'vitest';
import { canUseTradeBot } from '../access.js';

const user = { id: 'u1' };

describe('canUseTradeBot', () => {
    it('visitante nunca, mesmo com plano', () => {
        expect(canUseTradeBot(null, 'owner')).toBe(false);
        expect(canUseTradeBot(undefined, undefined)).toBe(false);
    });
    it('logado free não vê', () => {
        expect(canUseTradeBot(user, 'free')).toBe(false);
        expect(canUseTradeBot(user, undefined)).toBe(false);
    });
    it('premium e owner veem', () => {
        expect(canUseTradeBot(user, 'premium')).toBe(true);
        expect(canUseTradeBot(user, 'owner')).toBe(true);
    });
});
