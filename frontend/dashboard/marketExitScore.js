/**
 * Núcleo puro do Market Exit: pesos, combinação dos indicadores e RSI.
 * Sem rede nem DOM, para ser testável.
 */

// Única fonte dos pesos: o cálculo e a tela leem daqui (soma 1,00).
export const INDICATOR_WEIGHTS = {
    bitcoinDominance: 0.12,
    mvrvZScore: 0.25,
    fearGreed: 0.08,
    piCycle: 0.20,
    puellMultiple: 0.12,
    nupl: 0.10,
    rsi22: 0.08,
    rainbowChart: 0.05
};

/** Abaixo desta fração do peso total não há score: mostrar "Indisponível". */
export const MIN_WEIGHT_COVERAGE = 0.6;

export function getRiskLevel(score) {
    if (score <= 33) return { level: 'low', color: 'green', text: 'Baixo Risco', emoji: '🟢' };
    if (score <= 66) return { level: 'moderate', color: 'yellow', text: 'Risco Moderado', emoji: '🟡' };
    return { level: 'high', color: 'red', text: 'Alto Risco', emoji: '🔴' };
}

function hasScore(ind) {
    return Boolean(ind) && typeof ind.score === 'number' && Number.isFinite(ind.score);
}

function cycleLabel(score) {
    if (score >= 85) return 'Leitura de ciclo: venda forte';
    if (score >= 70) return 'Leitura de ciclo: venda';
    if (score >= 55) return 'Leitura de ciclo: cautela';
    if (score >= 40) return 'Leitura de ciclo: neutro';
    if (score >= 25) return 'Leitura de ciclo: acumulação';
    return 'Leitura de ciclo: compra forte';
}

/**
 * Combina os indicadores num score 0–100.
 * Peso válido < 60% do total => score null (sem número). 60–99% => parcial.
 * @param {Record<string, {score:number|null, trend?:string}>} indicators
 */
export function combineIndicators(indicators = {}, weights = INDICATOR_WEIGHTS) {
    const keys = Object.keys(weights);
    const totalAll = keys.reduce((s, k) => s + weights[k], 0);
    let weighted = 0;
    let validWeight = 0;
    let validIndicators = 0;
    for (const key of keys) {
        const ind = indicators[key];
        if (!hasScore(ind)) continue;
        weighted += ind.score * weights[key];
        validWeight += weights[key];
        validIndicators++;
    }

    const coverage = totalAll > 0 ? validWeight / totalAll : 0;
    const base = {
        indicators,
        validIndicators,
        totalIndicators: keys.length,
        validWeight: Math.round(coverage * 100),
        timestamp: new Date().toISOString()
    };

    if (coverage < MIN_WEIGHT_COVERAGE - 1e-9) {
        return {
            ...base,
            score: null,
            riskLevel: null,
            trend: 'neutral',
            partial: false,
            recommendation: 'Leitura de ciclo indisponível',
            unavailable: true
        };
    }

    const finalScore = Math.round(weighted / validWeight);
    let adjustedScore = finalScore;
    const scored = Object.values(indicators).filter(hasScore);
    if (finalScore > 80 && scored.filter((i) => i.score > 75).length < 3) {
        adjustedScore = Math.max(70, finalScore - 10);
    }
    if (finalScore < 30 && scored.filter((i) => i.score < 35).length < 3) {
        adjustedScore = Math.min(40, finalScore + 10);
    }

    const withTrend = Object.values(indicators).filter((i) => i && i.trend && i.trend !== 'unknown');
    let trend = 'neutral';
    if (withTrend.length) {
        const up = withTrend.filter((i) => i.trend === 'up').length;
        const down = withTrend.filter((i) => i.trend === 'down').length;
        if (up > down * 1.5) trend = 'up';
        else if (down > up * 1.5) trend = 'down';
    }

    return {
        ...base,
        score: adjustedScore,
        riskLevel: getRiskLevel(adjustedScore),
        trend,
        partial: validIndicators < keys.length,
        recommendation: cycleLabel(adjustedScore),
        unavailable: false
    };
}

/**
 * RSI simples usando as `period` variações MAIS RECENTES (o último fechamento pesa).
 * Dados insuficientes => null (nunca um 50 neutro inventado).
 */
export function calculateRSI(prices, period = 14) {
    if (!Array.isArray(prices) || prices.length < period + 1) return null;
    const recent = prices.slice(-(period + 1));
    let gains = 0;
    let losses = 0;
    for (let i = 1; i < recent.length; i++) {
        const change = recent[i] - recent[i - 1];
        if (!Number.isFinite(change)) return null;
        if (change > 0) gains += change;
        else losses -= change;
    }
    const avgGain = gains / period;
    const avgLoss = losses / period;
    if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
    const rsi = 100 - 100 / (1 + avgGain / avgLoss);
    return Math.round(rsi * 10) / 10;
}

/** Texto do rodapé do card/página: "Parcial: N de 8 indicadores" ou null. */
export function coverageLabel(data) {
    if (!data || data.unavailable || !data.partial) return null;
    return `Parcial: ${data.validIndicators} de ${data.totalIndicators} indicadores`;
}
