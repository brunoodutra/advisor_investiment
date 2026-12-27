import { canUseTradeBotPlan } from '../../shared/auth/plan.js';

/**
 * Único ponto de decisão sobre quem vê o Trade Bot na interface: logado E plano premium/owner.
 * Só esconde a tela: a proteção real é a API (JWT + plano no servidor).
 */
export const canUseTradeBot = (user, plan) => Boolean(user) && canUseTradeBotPlan(plan);
