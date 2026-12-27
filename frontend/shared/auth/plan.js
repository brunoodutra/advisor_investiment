/**
 * Plano do usuário (public.profiles.plan: 'free' | 'premium' | 'owner').
 * O app só usa isto para MOSTRAR ou ESCONDER recursos; a barreira real é a API.
 */
export const PLANS = Object.freeze(['free', 'premium', 'owner']);
export const DEFAULT_PLAN = 'free';

const cache = new Map(); // userId -> plano (só respostas confirmadas pelo banco)
const inflight = new Map();

/** Valor desconhecido (ou ausente) vira 'free'. */
export function normalizePlan(value) {
    const plan = String(value ?? '').trim().toLowerCase();
    return PLANS.includes(plan) ? plan : DEFAULT_PLAN;
}

export function canUseTradeBotPlan(plan) {
    return plan === 'premium' || plan === 'owner';
}

export function getCachedPlan(userId) {
    return cache.get(userId) ?? null;
}

/** Chamar no logout: nenhum plano de uma conta pode vazar para a próxima. */
export function clearPlanCache() {
    cache.clear();
    inflight.clear();
}

async function fetchPlan(client, userId) {
    try {
        const { data, error } = await client.from('profiles').select('plan').eq('user_id', userId).maybeSingle();
        // Erro (inclusive coluna ainda inexistente): 'free' agora, sem gravar no cache para tentar de novo depois.
        if (error) return { plan: DEFAULT_PLAN, confirmed: false };
        return { plan: normalizePlan(data?.plan), confirmed: true };
    } catch {
        return { plan: DEFAULT_PLAN, confirmed: false };
    }
}

/**
 * @param {{from: Function} | null} client cliente Supabase
 * @param {string} userId
 * @returns {Promise<'free'|'premium'|'owner'>} nunca lança
 */
export async function loadPlan(client, userId) {
    if (!client || !userId) return DEFAULT_PLAN;
    if (cache.has(userId)) return cache.get(userId);
    if (inflight.has(userId)) return inflight.get(userId);

    const job = fetchPlan(client, userId).then(({ plan, confirmed }) => {
        inflight.delete(userId);
        if (confirmed) cache.set(userId, plan);
        return plan;
    });
    inflight.set(userId, job);
    return job;
}
