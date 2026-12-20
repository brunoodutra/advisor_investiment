/**
 * Único ponto de decisão sobre quem vê o Trade Bot na interface.
 * Só esconde a tela: a proteção real é o token na API (e, na F7, o plano no servidor).
 */
export const canUseTradeBot = (user) => Boolean(user);
