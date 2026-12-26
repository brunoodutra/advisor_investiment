// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTradeBot } from '../app.js';
import { sampleConfig, sampleDashboard } from '../__fixtures__/sample.js';

let root;
let bot;
const flush = () => new Promise((r) => setTimeout(r, 0));
const q = (s) => root.querySelector(s);
const text = (s) => q(s).textContent.replace(/\s+/g, ' ').trim();

function make(data = sampleDashboard(), extra = {}) {
    const api = {
        dashboard: vi.fn(async () => data),
        config: vi.fn(async () => sampleConfig),
        saveConfig: vi.fn(async () => ({})),
        toggle: vi.fn(async () => ({})),
        closeAll: vi.fn(async () => ({ queued: true })),
        closePosition: vi.fn(async () => ({ queued: true })),
        candles: vi.fn(async () => [1, 2, 3]),
        ...extra
    };
    const memory = new Map();
    bot = createTradeBot(root, { api, storage: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) } });
    return api;
}

beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    root = document.getElementById('root');
});
afterEach(() => bot?.stop());

describe('tela do Trade Bot', () => {
    it('mostra modo, estado, KPIs, posições e fechamentos', async () => {
        make();
        await bot.refresh();
        expect(text('[data-tb="mode"]')).toContain('PAPER');
        expect(text('[data-tb="state"]')).toBe('Ligado');
        expect(root.querySelectorAll('.tbx-kpi')).toHaveLength(4);
        expect(root.querySelectorAll('[data-position]')).toHaveLength(3);
        expect(root.querySelectorAll('[data-tb="recent"] li')).toHaveLength(8);
    });

    it('401 explica o token e não habilita comandos', async () => {
        make(null, { dashboard: vi.fn(async () => Promise.reject(Object.assign(new Error(), { status: 401 }))) });
        await bot.refresh();
        expect(text('[data-tb="banner"]')).toContain('Token do operador');
        expect(q('[data-action="close-all"]').disabled).toBe(true);
        expect(q('[data-tb="content"]').hidden).toBe(true);
    });

    it('erro depois de um sucesso mantém o último dado com aviso', async () => {
        const api = make();
        await bot.refresh();
        api.dashboard.mockRejectedValueOnce(new TypeError('offline'));
        await bot.refresh();
        expect(q('[data-tb="banner"]').hidden).toBe(false);
        expect(root.querySelectorAll('[data-position]')).toHaveLength(3);
    });

    it('não faz requisições sobrepostas', async () => {
        const api = make();
        await Promise.all([bot.refresh(), bot.refresh()]);
        expect(api.dashboard).toHaveBeenCalledTimes(1);
    });

    it('estado vazio distingue bot pausado', async () => {
        make(sampleDashboard({ open: 0, closed: 0, status: 'paused' }));
        await bot.refresh();
        expect(text('[data-tb="positions"]')).toContain('pausado');
    });

    it('Fechar tudo: cancelar não chama a API; confirmar chama uma vez e registra', async () => {
        const api = make();
        await bot.refresh();
        q('[data-action="close-all"]').click();
        expect(text('[data-tb="dialog"]')).toContain('Posições abertas3');
        q('[data-dialog="cancel"].tbx-btn:not(.tbx-btn--small)').click();
        await flush();
        expect(api.closeAll).not.toHaveBeenCalled();

        q('[data-action="close-all"]').click();
        q('[data-dialog="accept"]').click();
        await flush();
        await flush();
        expect(api.closeAll).toHaveBeenCalledTimes(1);
        expect(text('[data-tb="logs"]')).toContain('Fechar tudo');
    });

    it('fechar um ativo pede confirmação', async () => {
        const api = make();
        await bot.refresh();
        q('[data-close="ETHUSDT"]').click();
        expect(api.closePosition).not.toHaveBeenCalled();
        q('[data-dialog="accept"]').click();
        await flush();
        expect(api.closePosition).toHaveBeenCalledWith('ETHUSDT');
    });

    it('ligar em REAL confirma; em PAPER e ao pausar não', async () => {
        const real = make(sampleDashboard({ status: 'paused', paper: false }));
        await bot.refresh();
        q('[data-action="toggle"]').click();
        expect(real.toggle).not.toHaveBeenCalled();
        expect(text('[data-tb="dialog"]')).toContain('dinheiro de verdade');
        bot.stop();

        const paper = make(sampleDashboard({ status: 'paused' }));
        await bot.refresh();
        q('[data-action="toggle"]').click();
        await flush();
        expect(paper.toggle).toHaveBeenCalledWith('running');
        bot.stop();

        const on = make(sampleDashboard({ paper: false }));
        await bot.refresh();
        q('[data-action="toggle"]').click();
        await flush();
        expect(on.toggle).toHaveBeenCalledWith('paused');
    });

    it('período vale para diagnóstico e histórico', async () => {
        make();
        await bot.refresh();
        expect(text('[data-tb="history"]')).toContain('34 fechamentos');
        q('[data-period="7"]').click();
        expect(text('[data-tb="history"]')).toMatch(/^9 fechamentos/);
        expect(text('[data-tb="diag"]')).toContain('Em 7 dias');
        expect(text('[data-tb="diag"]')).toContain('poucos dados');
    });

    it('salvar configuração preserva confirmações e não altera o estado do bot', async () => {
        const api = make();
        await bot.refresh();
        q('[data-action="config"]').click();
        await flush();
        q('[data-tb="dialog"] form').requestSubmit();
        await flush();
        const payload = api.saveConfig.mock.calls[0][0];
        expect(payload).toMatchObject({ confirm_reversal_signals: 3, risk_per_trade: 0.015, confidence_threshold: 0.6 });
        expect(payload).not.toHaveProperty('status');
    });

    it('texto da API é escapado', async () => {
        const data = sampleDashboard();
        data.closed_trades[0].symbol = '<img src=x onerror=alert(1)>';
        data.recent_events[0].details.reason = '<script>x</script>';
        make(data);
        await bot.refresh();
        expect(root.querySelector('img, script')).toBeNull();
    });

    it('Contra o mercado: busca os preços uma vez e mostra bot, BTC e os 5 ativos', async () => {
        const day = 86_400_000;
        const marketHistory = vi.fn(async (symbols, start) =>
            Object.fromEntries(symbols.map((s) => [s, Array.from({ length: 60 }, (_, i) => ({ t: start - (start % day) + i * day, open: 100, close: 100 - i * 0.2 }))]))
        );
        make(sampleDashboard(), { marketHistory });
        await bot.refresh();
        q('[data-chart="benchmark"]').click();
        await flush();
        await flush();
        expect(marketHistory).toHaveBeenCalledTimes(1);
        expect(marketHistory.mock.calls[0][0][0]).toBe('BTCUSDT');
        const legend = text('[data-tb="equity"] .tbx-legend');
        expect(legend).toContain('Bot');
        expect(legend).toContain('Só BTC');
        expect(legend).toContain('Os 5 ativos parados');
        expect(text('[data-tb="equity"]')).toContain('estimado');
        q('[data-chart="equity"]').click();
        q('[data-chart="benchmark"]').click();
        await flush();
        expect(marketHistory).toHaveBeenCalledTimes(1);
    });

    it('Contra o mercado: falha ao buscar preços mostra aviso e permite tentar de novo', async () => {
        const marketHistory = vi.fn().mockRejectedValueOnce(new Error('rede')).mockResolvedValue({});
        make(sampleDashboard(), { marketHistory });
        await bot.refresh();
        q('[data-chart="benchmark"]').click();
        await flush();
        await flush();
        expect(text('[data-tb="equity"]')).toContain('Preços de mercado indisponíveis');
        q('[data-action="benchmark-retry"]').click();
        await flush();
        expect(marketHistory).toHaveBeenCalledTimes(2);
    });
});
