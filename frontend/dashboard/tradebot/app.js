/** Controle da tela: atualização periódica, interação e comandos. */
import { escapeHtml as esc } from '../utils.js';
import * as f from './format.js';
import * as m from './model.js';
import * as v from './views.js';
import { priceChart } from './charts.js';

const LOG_KEY = 'tradebot:commands';
const MAX_BACKOFF_MS = 120000;

export function errorMessage(err) {
    if (err?.status === 401) return 'Token do operador ausente ou inválido. Abra o painel uma vez com #tradeBotToken=SEU_TOKEN no endereço.';
    if (err?.status === 503) return 'O servidor está sem TRADE_BOT_API_TOKEN configurado. Defina no .env e reinicie a API.';
    if (err?.status) return `A API respondeu com erro ${err.status}.`;
    return 'Não foi possível conectar à API.';
}

export function createTradeBot(root, { api, isActive = () => true, intervalMs = 15000, storage = globalThis.localStorage, now = () => Date.now() }) {
    root.innerHTML = v.shell();
    const $ = (name) => root.querySelector(`[data-tb="${name}"]`);
    const action = (name) => root.querySelector(`[data-action="${name}"]`);
    const dialog = $('dialog');
    const ui = {
        data: null,
        error: null,
        lastOkAt: null,
        busy: false,
        tab: 'diag',
        period: 0,
        chart: 'equity',
        sort: { key: 'opened', dir: 'desc' },
        hsort: { key: 'closed', dir: 'desc' },
        page: 1,
        filters: {},
        bench: { status: 'idle', key: '', candles: {} },
        failures: 0
    };
    let timer = null;
    let inflight = null;
    let stopped = false;
    const listeners = new AbortController();
    const on = (target, type, handler) => target.addEventListener(type, handler, { signal: listeners.signal });

    /* ---------- render ---------- */

    // Só troca o DOM quando o conteúdo muda, preservando o foco.
    function patch(el, html) {
        if (el.__html === html) return;
        const key = el.contains(document.activeElement) ? document.activeElement.getAttribute('data-key') : null;
        el.__html = html;
        el.innerHTML = html;
        if (key) [...el.querySelectorAll('[data-key]')].find((n) => n.getAttribute('data-key') === key)?.focus();
    }

    const commands = () => {
        try {
            return JSON.parse(storage?.getItem(LOG_KEY) || '[]');
        } catch {
            return [];
        }
    };
    const saveCommands = (list) => {
        try {
            storage?.setItem(LOG_KEY, JSON.stringify(list.slice(0, 20)));
        } catch {
            /* sem storage: o registro vale só até recarregar */
        }
    };
    const log = (level, title, detail) => {
        saveCommands([{ level, title, detail, at: now() }, ...commands()]);
        render();
    };

    const environment = () => ui.data?.environment || null;
    const isPaper = () => environment()?.is_paper === true;
    const running = () => ui.data?.bot_status === 'running';
    const stale = () => ui.lastOkAt !== null && now() - ui.lastOkAt > intervalMs * 2;

    function renderStatus() {
        const state = $('state');
        const offline = ui.error && !ui.data;
        const denied = ui.error?.status === 401 || ui.error?.status === 503;
        const status = offline ? 'offline' : !ui.data ? 'loading' : ui.error ? 'error' : ui.data.bot_status;
        const label = { running: 'Ligado', paused: 'Pausado', error: ui.data ? 'Sem atualização' : 'Erro', offline: 'Offline', loading: 'Carregando…' }[status] || 'Desconhecido';
        const shown = denied ? 'Sem acesso' : label;
        if (state.textContent !== shown) state.textContent = shown;
        state.className = `tbx-state is-${status}`;

        const env = environment();
        const mode = $('mode');
        const market = env?.market_mode ? ` · ${env.market_mode === 'SPOT' ? 'Spot' : 'Futuros'}` : '';
        mode.textContent = env ? `${env.is_paper ? 'PAPER (simulação)' : 'REAL (dinheiro real)'}${market}` : 'Modo —';
        mode.className = `tbx-mode ${env ? (env.is_paper ? 'is-paper' : 'is-real') : ''}`;
        $('meta').textContent = ui.lastOkAt ? `Atualizado ${f.dateTime(ui.lastOkAt)}${stale() ? ' · dado antigo' : ''}` : '';

        const toggle = action('toggle');
        toggle.textContent = running() ? 'Pausar bot' : 'Ligar bot';
        toggle.classList.toggle('tbx-btn--primary', !running());
        for (const name of ['toggle', 'close-all', 'config']) {
            action(name).disabled = ui.busy || !ui.data;
        }

        const banner = $('banner');
        const message = ui.error
            ? `${errorMessage(ui.error)}${ui.lastOkAt ? ` Mostrando os dados de ${f.dateTime(ui.lastOkAt)}.` : ''}`
            : stale()
              ? 'Os dados estão desatualizados.'
              : '';
        banner.hidden = !message;
        patch(banner, message ? `<span>${esc(message)}</span><button type="button" class="tbx-btn tbx-btn--small" data-action="retry" data-key="retry">Tentar de novo</button>` : '');
    }

    function benchmarkView(all, open, t) {
        const series = m.benchmarkSeries({
            trades: all,
            openPnl: open.reduce((sum, p) => sum + (p.pnl || 0), 0),
            caps: m.capitalCaps(ui.data),
            candles: ui.bench.candles,
            now: t
        });
        return v.benchmark(series, ui.bench.status === 'idle' ? 'loading' : ui.bench.status);
    }

    async function loadBenchmark(force = false) {
        const all = m.closedTrades(ui.data || {});
        const start = m.benchmarkStart(all);
        const symbols = Object.keys(m.capitalCaps(ui.data));
        if (start === null || !symbols.length || !api.marketHistory) return;
        const key = `${Math.floor(start / m.DAY_MS)}:${symbols.join(',')}`;
        if (!force && ui.bench.key === key && ui.bench.status !== 'error') return;
        ui.bench = { status: 'loading', key, candles: {} };
        render();
        try {
            const candles = await api.marketHistory(['BTCUSDT', ...symbols.filter((s) => s !== 'BTCUSDT')], start);
            if (stopped) return;
            ui.bench = { status: 'ok', key, candles };
        } catch {
            if (stopped) return;
            ui.bench = { status: 'error', key, candles: {} };
        }
        render();
    }

    function render() {
        renderStatus();
        const content = $('content');
        content.hidden = !ui.data && Boolean(ui.error);
        content.setAttribute('aria-busy', String(!ui.data && !ui.error));
        if (!ui.data) {
            for (const name of ['positions', 'recent', 'equity', 'diag']) patch($(name), v.skeleton());
            return;
        }
        const t = now();
        const all = m.closedTrades(ui.data);
        const open = m.openPositions(ui.data);
        patch($('kpis'), v.kpis({ positions: open, trades: all, now: t }));
        $('pos-count').textContent = open.length || '';
        patch($('positions'), v.positions(open, { botRunning: running(), sort: ui.sort, now: t }));
        patch($('recent'), v.recent(all));
        patch($('equity'), ui.chart === 'benchmark' ? benchmarkView(all, open, t) : v.equity(all, ui.chart));

        const period = m.byPeriod(all, ui.period, t);
        const periodLabel = v.PERIODS.find(([d]) => d === ui.period)[1];
        patch($('diag'), v.diagnosis(period, { totalTrades: all.length, periodLabel }));
        patch($('filters'), v.filters(all, ui.filters));
        patch($('history'), v.history(v.applyFilters(period, ui.filters), { page: ui.page, sort: ui.hsort }));
        const events = Array.isArray(ui.data.recent_events) ? ui.data.recent_events : [];
        const cmds = commands();
        patch($('logs'), v.logs(events, cmds));
        $('log-count').textContent = cmds.length || '';
    }

    /* ---------- dados ---------- */

    function schedule() {
        clearTimeout(timer);
        timer = null;
        if (stopped || !isActive() || document.hidden) return;
        const wait = Math.min(intervalMs * 2 ** ui.failures, MAX_BACKOFF_MS);
        timer = setTimeout(() => (isActive() ? refresh() : null), wait);
    }

    function refresh() {
        if (inflight) return inflight; // nunca duas requisições ao mesmo tempo
        clearTimeout(timer);
        inflight = (async () => {
            try {
                const data = await api.dashboard();
                if (!data?.summary) throw new Error('resposta inválida');
                ui.data = data;
                ui.error = null;
                ui.lastOkAt = now();
                ui.failures = 0;
            } catch (err) {
                ui.error = err;
                ui.failures = Math.min(ui.failures + 1, 4);
                // Sem autorização não mostra dado antigo.
                if (err?.status === 401 || err?.status === 503) ui.data = null;
            }
            render();
        })().finally(() => {
            inflight = null;
            schedule();
        });
        return inflight;
    }

    const onVisibility = () => {
        if (document.hidden) clearTimeout(timer);
        else if (isActive()) refresh();
    };
    on(document, 'visibilitychange', onVisibility);

    /* ---------- diálogos ---------- */

    const close = () => {
        if (dialog.open && typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
        dialog.dispatchEvent(new Event('tb:closed'));
    };
    function open(title, body, { side = false } = {}) {
        dialog.className = `tbx-dialog${side ? ' tbx-dialog--side' : ''}`;
        dialog.innerHTML = `<div class="tbx-dialog__head"><h3 id="tbx-dialog-title">${esc(title)}</h3><button type="button" class="tbx-btn tbx-btn--small" data-dialog="cancel">Fechar</button></div>${body}`;
        if (!dialog.open) {
            if (typeof dialog.showModal === 'function') dialog.showModal();
            else dialog.setAttribute('open', '');
        }
    }

    function confirm({ title, stats, note, accept, danger }) {
        const mode = $('mode').textContent;
        open(
            title,
            `<dl class="tbx-facts">${[['Ambiente', mode], ...stats].map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl>
             <p>${esc(note)}</p>
             <div class="tbx-dialog__actions"><button type="button" class="tbx-btn" data-dialog="cancel" autofocus>Cancelar</button><button type="button" class="tbx-btn ${danger ? 'tbx-btn--danger' : 'tbx-btn--primary'}" data-dialog="accept">${esc(accept)}</button></div>`
        );
        dialog.querySelector('[autofocus]')?.focus();
        return new Promise((resolve) => {
            const done = (value) => {
                dialog.removeEventListener('click', onClick);
                dialog.removeEventListener('close', onClose);
                dialog.removeEventListener('tb:closed', onClose);
                resolve(value);
            };
            const onClick = (e) => {
                const choice = e.target.closest('[data-dialog]')?.dataset.dialog;
                if (!choice) return;
                e.stopPropagation();
                done(choice === 'accept');
                close();
            };
            const onClose = () => done(false); // Esc ou fechamento externo
            dialog.addEventListener('click', onClick);
            dialog.addEventListener('close', onClose);
            dialog.addEventListener('tb:closed', onClose);
        });
    }

    /* ---------- comandos ---------- */

    async function run(title, call, describe) {
        ui.busy = true;
        render();
        try {
            const res = await call();
            log('ok', title, describe(res));
        } catch (err) {
            log('bad', `Falha: ${title}`, errorMessage(err));
            selectTab('logs');
        } finally {
            ui.busy = false;
            await inflight;
            await refresh();
        }
    }

    async function toggle() {
        if (ui.busy) return;
        if (running()) return run('Pausar bot', () => api.toggle('paused'), () => 'Bot pausado. Posições abertas continuam abertas.');
        if (!isPaper()) {
            const ok = await confirm({
                title: 'Ligar bot',
                stats: [['Posições abertas', String(m.openPositions(ui.data).length)]],
                note: 'O bot passa a enviar ordens com dinheiro de verdade para a corretora.',
                accept: 'Ligar bot'
            });
            if (!ok) return;
        }
        return run('Ligar bot', () => api.toggle('running'), () => 'Bot ligado.');
    }

    async function closeAll() {
        if (ui.busy) return;
        const list = m.openPositions(ui.data);
        const sum = (fn) => list.reduce((a, p) => a + fn(p), 0);
        const ok = await confirm({
            title: 'Fechar tudo',
            stats: [
                ['Posições abertas', String(list.length)],
                ['Investido', f.money(sum((p) => p.margin))],
                ['Exposição', f.money(sum((p) => p.value))],
                ['Resultado em aberto', f.signedMoney(sum((p) => p.pnl || 0))],
                ['Depois', 'Bot pausado']
            ],
            note: list.length
                ? 'Todas as posições serão fechadas a mercado e o bot deixa de abrir novas.'
                : 'Não há posições abertas. O comando apenas pausa o bot.',
            accept: list.length ? 'Fechar tudo' : 'Pausar bot',
            danger: true
        });
        if (!ok) return;
        return run('Fechar tudo', () => api.closeAll(), (r) =>
            r?.queued ? `Comando enfileirado para ${list.length} posição(ões). Confira em Posições se todas fecharam.` : 'Executado.'
        );
    }

    async function closeOne(symbol) {
        if (ui.busy) return;
        const p = m.openPositions(ui.data).find((x) => x.symbol === symbol);
        if (!p) return;
        const ok = await confirm({
            title: `Fechar ${f.symbolName(symbol)}`,
            stats: [
                ['Lado', f.sideLabel(p.side)],
                ['Exposição', f.money(p.value)],
                ['Resultado em aberto', p.pnl === null ? '—' : f.signedMoney(p.pnl)]
            ],
            note: 'A posição será fechada a mercado. O bot continua no estado atual.',
            accept: 'Fechar posição',
            danger: true
        });
        if (!ok) return;
        return run(`Fechar ${f.symbolName(symbol)}`, () => api.closePosition(symbol), (r) => (r?.queued ? 'Comando enfileirado.' : 'Executado.'));
    }

    /* ---------- detalhes e configuração ---------- */

    const facts = (rows) => `<dl class="tbx-facts">${rows.map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`).join('')}</dl>`;

    async function showPosition(id) {
        const p = m.openPositions(ui.data).find((x) => x.id === id);
        if (!p) return;
        open(
            `${f.symbolName(p.symbol)} · ${f.sideLabel(p.side)}`,
            `${facts([
                ['Resultado', v.pnlHtml(p.pnl, p.pct)],
                ['Entrada', f.price(p.entry)],
                ['Agora', p.current === null ? '—' : f.price(p.current)],
                [p.protected ? 'Stop' : 'Stop (planejado)', v.levelHtml(p.stop, p.protected)],
                [p.protected ? 'Alvo' : 'Alvo (planejado)', v.levelHtml(p.target, p.protected)],
                ['Quantidade', esc(p.qty)],
                ['Investido', f.money(p.margin)],
                ['Aberta em', f.dateTime(p.openedAt)]
            ])}<div data-slot="chart">${v.skeleton()}</div><p class="tbx-caption">Últimas 48 h. Linhas: entrada (cinza), stop (vermelho), alvo (verde).</p>`,
            { side: true }
        );
        let closes = [];
        try {
            closes = await api.candles(p.symbol);
        } catch {
            /* sem gráfico */
        }
        const slot = dialog.querySelector('[data-slot="chart"]');
        if (slot) slot.innerHTML = priceChart(closes, p) || '<p class="tbx-caption">Gráfico indisponível agora.</p>';
    }

    function showTrade(id) {
        const t = m.closedTrades(ui.data).find((x) => x.id === id);
        if (!t) return;
        open(
            `${f.symbolName(t.symbol)} · ${f.cycleLabel(t.side)}`,
            facts([
                ['Resultado', v.pnlHtml(t.pnl, t.pct)],
                ['Em R', t.r === null ? '—' : `${t.r.toFixed(2)}R`],
                ['Motivo da saída', esc(f.reasonLabel(t.reason))],
                ['Entrada', f.price(t.entry)],
                ['Saída', f.price(t.exit)],
                ['Stop', f.price(t.stop)],
                ['Alvo', f.price(t.target)],
                ['Quantidade', esc(t.qty)],
                ['Aberta em', f.dateTime(t.openedAt)],
                ['Fechada em', f.dateTime(t.closedAt)],
                ['Duração', t.durationMs === null ? '—' : f.duration(t.durationMs)]
            ]),
            { side: true }
        );
    }

    const limitRow = (symbol = '', limit = 100) =>
        `<div class="tbx-limit"><input aria-label="Ativo (ex.: BTCUSDT)" name="symbol" value="${esc(symbol)}" placeholder="BTCUSDT" maxlength="20" pattern="[A-Za-z0-9]{5,20}" required><input aria-label="Limite em USDT" name="limit" type="number" min="1" step="any" value="${esc(limit)}" required><button type="button" class="tbx-btn tbx-btn--small" data-config="remove">Remover</button></div>`;

    const EXIT_POLICIES = [
        ['protection', 'Só alvo e stop (ignora o primeiro sinal de venda)'],
        ['target_then_sell', 'Alvo e depois venda (segura acima do alvo)'],
        ['confirm', 'Fecha no 2º candle contrário seguido'],
        ['reversal', 'Fecha no primeiro sinal contrário']
    ];

    async function showConfig() {
        open('Configurar bot', v.skeleton());
        let config;
        try {
            config = await api.config();
        } catch (err) {
            open('Configurar bot', `<p role="alert">${esc(errorMessage(err))}</p>`);
            return;
        }
        const field = (name, label, value, min, max, step) =>
            `<label>${label}<input name="${name}" type="number" min="${min}" max="${max}" step="${step}" value="${esc(value)}" required></label>`;
        const limits = Object.entries(config.max_allocation_per_crypto || {});
        const policy = String(config.exit_policy || 'protection').toLowerCase();
        open(
            'Configurar bot',
            `<form class="tbx-form">
              ${field('default_crypto_limit', 'Limite padrão por ativo (USDT)', config.default_crypto_limit ?? 100, 1, 100000, 'any')}
              ${field('risk', 'Risco por operação (%)', +((config.risk_per_trade ?? 0.015) * 100).toFixed(3), 0.1, 10, 'any')}
              ${field('confidence', 'Confiança mínima do sinal (%)', Math.round((config.confidence_threshold ?? 0.6) * 100), 40, 95, 1)}
              ${field('leverage', 'Alavancagem (×)', config.leverage ?? 1, 1, 50, 1)}
              <label>Saída da posição<select name="exit_policy">${EXIT_POLICIES.map(([val, l]) => `<option value="${val}"${val === policy ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
              <fieldset><legend>Limite por ativo</legend><div data-config="list">${limits.map(([s, l]) => limitRow(s, l)).join('')}</div>
                <button type="button" class="tbx-btn tbx-btn--small" data-config="add">Adicionar ativo</button></fieldset>
              <p role="alert" data-config="error"></p>
              <div class="tbx-dialog__actions"><button type="button" class="tbx-btn" data-dialog="cancel">Cancelar</button><button type="submit" class="tbx-btn tbx-btn--primary">Salvar</button></div>
            </form>`
        );
        const form = dialog.querySelector('form');
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submit = form.querySelector('[type="submit"]');
            if (submit.disabled) return;
            const data = new FormData(form);
            const symbols = data.getAll('symbol');
            const values = data.getAll('limit');
            const payload = {
                default_crypto_limit: Number(data.get('default_crypto_limit')),
                max_allocation_per_crypto: Object.fromEntries(symbols.map((s, i) => [String(s).trim().toUpperCase(), Number(values[i])])),
                risk_per_trade: Number(data.get('risk')) / 100,
                confidence_threshold: Number(data.get('confidence')) / 100,
                leverage: parseInt(data.get('leverage'), 10),
                exit_policy: data.get('exit_policy'),
                confirm_reversal_signals: config.confirm_reversal_signals ?? 2
            };
            submit.disabled = true;
            try {
                await api.saveConfig(payload);
                close();
                log('ok', 'Configurar bot', 'Configuração salva.');
                await refresh();
            } catch (err) {
                submit.disabled = false;
                form.querySelector('[data-config="error"]').textContent = errorMessage(err);
            }
        });
    }

    function downloadCsv() {
        const list = v.applyFilters(m.byPeriod(m.closedTrades(ui.data), ui.period, now()), ui.filters);
        const rows = [
            ['ativo', 'lado', 'aberto', 'fechado', 'entrada', 'saida', 'resultado_usd', 'resultado_pct', 'r', 'motivo'],
            ...list.map((t) => [t.symbol, f.sideLabel(t.side), t.openedAt ? new Date(t.openedAt).toISOString() : '', t.closedAt ? new Date(t.closedAt).toISOString() : '', t.entry, t.exit, t.pnl, t.pct, t.r ?? '', f.reasonLabel(t.reason)])
        ];
        const url = URL.createObjectURL(new Blob([m.toCsv(rows)], { type: 'text/csv;charset=utf-8' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: 'trade-bot-historico.csv' });
        a.click();
        URL.revokeObjectURL(url);
    }

    /* ---------- eventos ---------- */

    function selectTab(name, focus = false) {
        ui.tab = name;
        root.querySelectorAll('[role="tab"]').forEach((t) => {
            const on = t.dataset.tab === name;
            t.setAttribute('aria-selected', String(on));
            t.tabIndex = on ? 0 : -1;
            if (on && focus) t.focus();
        });
        for (const id of ['diag', 'hist', 'logs']) $(id).hidden = id !== name;
        $('periods').hidden = name === 'logs';
    }
    const press = (selector, attr, value) =>
        root.querySelectorAll(selector).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value))));
    const flip = (sort, key) => ({ key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' });

    on(root, 'click', (e) => {
        const el = e.target.closest('button');
        if (!el || el.disabled) return;
        const d = el.dataset;
        if (d.config === 'add') return dialog.querySelector('[data-config="list"]').insertAdjacentHTML('beforeend', limitRow());
        if (d.config === 'remove') return el.closest('.tbx-limit').remove();
        if (d.dialog === 'cancel') return close();
        if (d.action === 'toggle') return toggle();
        if (d.action === 'close-all') return closeAll();
        if (d.action === 'config') return showConfig();
        if (d.action === 'retry') return refresh();
        if (d.action === 'benchmark-retry') return loadBenchmark(true);
        if (d.action === 'csv') return downloadCsv();
        if (d.action === 'clear-filters') {
            ui.filters = {};
            ui.page = 1;
        } else if (d.close) return closeOne(d.close);
        else if (d.position) return showPosition(d.position);
        else if (d.trade) return showTrade(d.trade);
        else if (d.tab) return selectTab(d.tab);
        else if (d.period !== undefined) {
            ui.period = Number(d.period);
            ui.page = 1;
            press('[data-period]', 'period', ui.period);
        } else if (d.chart) {
            ui.chart = d.chart;
            press('[data-chart]', 'chart', ui.chart);
            if (ui.chart === 'benchmark') loadBenchmark();
        } else if (d.sort) ui.sort = flip(ui.sort, d.sort);
        else if (d.hsort) ui.hsort = flip(ui.hsort, d.hsort);
        else if (d.page) ui.page = Number(d.page);
        else if (d.dismiss !== undefined) saveCommands(commands().filter((_, i) => i !== Number(d.dismiss)));
        else return;
        render();
    });
    on(root, 'change', (e) => {
        const name = e.target.dataset?.filter;
        if (!name) return;
        ui.filters[name] = e.target.value;
        ui.page = 1;
        render();
    });
    on(root.querySelector('[role="tablist"]'), 'keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const tabs = ['diag', 'hist', 'logs'];
        const step = e.key === 'ArrowRight' ? 1 : -1;
        selectTab(tabs[(tabs.indexOf(ui.tab) + step + tabs.length) % tabs.length], true);
    });

    render();
    return {
        refresh,
        stop() {
            stopped = true;
            clearTimeout(timer);
            listeners.abort();
        }
    };
}
