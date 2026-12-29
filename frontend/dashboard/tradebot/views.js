/** Geração de HTML. Todo texto vindo da API passa por escapeHtml. */
import { escapeHtml as esc } from '../utils.js';
import * as f from './format.js';
import { barChart, lineChart, multiLineChart } from './charts.js';
import * as m from './model.js';

export const PERIODS = [
    [7, '7 dias'],
    [30, '30 dias'],
    [90, '90 dias'],
    [0, 'Tudo']
];
const PAGE_SIZE = 15;

export function shell() {
    return `
<div class="tbx">
  <header class="tbx-bar" aria-label="Estado e comandos do bot">
    <div class="tbx-bar__id">
      <h2 class="tbx-title">Trade Bot</h2>
      <span class="tbx-state" data-tb="state" role="status" aria-live="polite">Carregando…</span>
      <span class="tbx-mode" data-tb="mode">Modo —</span>
      <span class="tbx-meta" data-tb="meta"></span>
    </div>
    <div class="tbx-bar__actions">
      <button type="button" class="tbx-btn tbx-btn--primary" data-action="toggle" disabled>Ligar bot</button>
      <button type="button" class="tbx-btn tbx-btn--danger" data-action="close-all" disabled>Fechar tudo</button>
      <button type="button" class="tbx-btn" data-action="config" disabled>Configurar</button>
    </div>
  </header>
  <div class="tbx-banner" data-tb="banner" role="alert" hidden></div>
  <div data-tb="content">
    <dl class="tbx-kpis" data-tb="kpis"></dl>
    <div class="tbx-grid">
      <div class="tbx-col">
      <section class="tbx-panel tbx-panel--positions" aria-labelledby="tbx-h-pos">
        <h3 id="tbx-h-pos">Posições abertas <span class="tbx-count" data-tb="pos-count"></span></h3>
        <div data-tb="positions"></div>
      </section>
      <section class="tbx-panel tbx-panel--equity" aria-labelledby="tbx-h-eq">
        <div class="tbx-panel__head">
          <h3 id="tbx-h-eq">Evolução do resultado</h3>
          <div class="tbx-seg" role="group" aria-label="Gráfico">
            <button type="button" data-chart="equity" aria-pressed="true">Acumulado</button>
            <button type="button" data-chart="drawdown" aria-pressed="false">Queda</button>
            <button type="button" data-chart="daily" aria-pressed="false">Por dia</button>
            <button type="button" data-chart="benchmark" aria-pressed="false">Contra o mercado</button>
          </div>
        </div>
        <div data-tb="equity"></div>
      </section>
      </div>
      <section class="tbx-panel tbx-panel--recent" aria-labelledby="tbx-h-rec">
        <h3 id="tbx-h-rec">Últimos fechamentos</h3>
        <div data-tb="recent"></div>
      </section>
    </div>
    <div class="tbx-tabbar">
      <div class="tbx-tabs" role="tablist" aria-label="Análise">
        <button type="button" role="tab" id="tbx-tab-diag" aria-controls="tbx-p-diag" aria-selected="true" data-tab="diag">Diagnóstico</button>
        <button type="button" role="tab" id="tbx-tab-hist" aria-controls="tbx-p-hist" aria-selected="false" tabindex="-1" data-tab="hist">Histórico</button>
        <button type="button" role="tab" id="tbx-tab-logs" aria-controls="tbx-p-logs" aria-selected="false" tabindex="-1" data-tab="logs">Logs <span class="tbx-count" data-tb="log-count"></span></button>
      </div>
      <div class="tbx-seg" role="group" aria-label="Período" data-tb="periods">
        ${PERIODS.map(([d, l]) => `<button type="button" data-period="${d}" aria-pressed="${d === 0}">${l}</button>`).join('')}
      </div>
    </div>
    <div role="tabpanel" id="tbx-p-diag" aria-labelledby="tbx-tab-diag" data-tb="diag"></div>
    <div role="tabpanel" id="tbx-p-hist" aria-labelledby="tbx-tab-hist" data-tb="hist" hidden>
      <div class="tbx-filters" data-tb="filters"></div>
      <div data-tb="history"></div>
    </div>
    <div role="tabpanel" id="tbx-p-logs" aria-labelledby="tbx-tab-logs" data-tb="logs" hidden></div>
  </div>
  <dialog class="tbx-dialog" data-tb="dialog" aria-labelledby="tbx-dialog-title"></dialog>
</div>`;
}

const empty = (title, text, retry = '') =>
    `<div class="tbx-empty"><strong>${title}</strong><p>${text}</p>${retry ? `<button type="button" class="tbx-btn tbx-btn--small" data-action="${retry}">Tentar de novo</button>` : ''}</div>`;
export const skeleton = () => `<div class="tbx-skeleton" aria-hidden="true"><i></i><i></i><i></i></div>`;
export const pnlHtml = (value, pct) =>
    value === null
        ? '<span class="tbx-flat">—</span>'
        : `<span class="tbx-${f.tone(value)}"><span aria-hidden="true">${f.arrow(value)}</span> ${f.signedMoney(value)}${pct === null || pct === undefined ? '' : ` <small>${f.signedPct(pct)}</small>`}</span>`;

export function kpis({ positions, trades, now = Date.now() }) {
    const priced = positions.filter((p) => p.pnl !== null);
    const openPnl = priced.length ? priced.reduce((a, p) => a + p.pnl, 0) : positions.length ? null : 0;
    const margin = positions.reduce((a, p) => a + p.margin, 0);
    const exposure = positions.reduce((a, p) => a + p.value, 0);
    const today = trades.filter((t) => t.closedAt && m.dayKey(t.closedAt) === m.dayKey(now));
    const todayPnl = today.reduce((a, t) => a + t.pnl, 0);
    const realized = trades.reduce((a, t) => a + t.pnl, 0);
    const n = positions.length;
    const item = (label, value, sub) => `<div class="tbx-kpi"><dt>${label}</dt><dd>${value}</dd><p>${sub}</p></div>`;
    return (
        item('Resultado em aberto', pnlHtml(openPnl), priced.length < n ? `${n - priced.length} sem cotação` : `${n} posiç${n === 1 ? 'ão' : 'ões'}`) +
        item('Investido', f.money(margin), Math.abs(exposure - margin) > 0.005 ? `exposição ${f.money(exposure)}` : 'sem alavancagem') +
        item('Resultado fechado', pnlHtml(realized), `${trades.length} fechamento${trades.length === 1 ? '' : 's'}`) +
        item('Hoje', pnlHtml(todayPnl), today.length ? `${today.length} fechamento${today.length === 1 ? '' : 's'}` : 'nenhum fechamento')
    );
}

export function positions(list, { botRunning, sort, now = Date.now() }) {
    if (!list.length) {
        return empty(
            'Nenhuma posição aberta',
            botRunning
                ? 'O bot está ligado e espera um sinal de compra com a confiança mínima configurada.'
                : 'O bot está pausado, então não abre posições novas. Use “Ligar bot” para voltar a operar.'
        );
    }
    const dir = sort.dir === 'asc' ? 1 : -1;
    const value = { symbol: (p) => p.symbol, pnl: (p) => p.pnl ?? -Infinity, opened: (p) => p.openedAt ?? 0 }[sort.key];
    const sorted = [...list].sort((a, b) => (value(a) > value(b) ? dir : value(a) < value(b) ? -dir : 0));
    const th = (key, label, cls = '') =>
        `<th class="${cls}" aria-sort="${sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" data-sort="${key}">${label}</button></th>`;
    return `<div class="tbx-scroll"><table class="tbx-table tbx-table--cards">
      <thead><tr>${th('symbol', 'Ativo')}${th('pnl', 'Resultado', 'n')}<th class="n">Entrada</th><th class="n">Agora</th><th class="n">Stop</th><th class="n">Alvo</th>${th('opened', 'Aberta há', 'n')}<th><span class="tbx-sr">Ações</span></th></tr></thead>
      <tbody>${sorted
          .map(
              (p) => `<tr>
        <td data-label="Ativo"><button type="button" class="tbx-link" data-position="${esc(p.id)}" data-key="pos-${esc(p.id)}">${esc(f.symbolName(p.symbol))}</button> <small>${f.sideLabel(p.side)}${p.leverage > 1 ? ` ${p.leverage}×` : ''}</small></td>
        <td class="n" data-label="Resultado">${pnlHtml(p.pnl, p.pct)}</td>
        <td class="n" data-label="Entrada">${f.price(p.entry)}</td>
        <td class="n" data-label="Agora">${p.current === null ? '—' : f.price(p.current)}</td>
        <td class="n" data-label="Stop">${levelHtml(p.stop, p.protected)}</td>
        <td class="n" data-label="Alvo">${levelHtml(p.target, p.protected)}</td>
        <td class="n" data-label="Aberta há">${p.openedAt ? f.duration(now - p.openedAt) : '—'}</td>
        <td class="n"><button type="button" class="tbx-btn tbx-btn--small tbx-btn--danger-ghost" data-close="${esc(p.symbol)}" data-key="close-${esc(p.id)}" aria-label="Fechar posição de ${esc(f.symbolName(p.symbol))}">Fechar</button></td>
      </tr>`
          )
          .join('')}</tbody></table></div>`;
}

/** Valor de stop/alvo; sem confirmação da corretora, avisa que é só o plano do bot. */
export function levelHtml(value, isProtected) {
    const lv = f.plannedLevel(value, isProtected);
    return lv.planned ? `${lv.text}<small class="tbx-planned">${f.PLANNED_NOTE}</small>` : lv.text;
}

export function recent(trades) {
    if (!trades.length) return empty('Nenhum fechamento ainda', 'Quando o bot encerrar uma posição, ela aparece aqui com o resultado e o motivo da saída.');
    return `<ul class="tbx-list">${trades
        .slice(0, 8)
        .map(
            (t) => `<li><button type="button" data-trade="${esc(t.id)}" data-key="rec-${esc(t.id)}">
        <span><strong>${esc(f.symbolName(t.symbol))}</strong> <small>${f.cycleLabel(t.side)}</small><br><small>${esc(f.reasonLabel(t.reason))} · ${f.dateTime(t.closedAt)}</small></span>
        <span class="n">${pnlHtml(t.pnl)}<br><small>${t.pnl > 0 ? 'Lucro' : t.pnl < 0 ? 'Prejuízo' : 'Empate'}</small></span></button></li>`
        )
        .join('')}</ul>`;
}

export function equity(trades, kind) {
    const s = m.equitySeries(trades);
    if (!s.equity.length) return empty('Sem histórico para desenhar', 'O gráfico começa no primeiro fechamento.');
    if (kind === 'daily') {
        const data = s.daily.slice(-30).map((d) => ({ y: d.y, title: `${d.x.slice(8)}/${d.x.slice(5, 7)}: ${f.signedMoney(d.y)}` }));
        const best = Math.max(...data.map((d) => d.y));
        const worst = Math.min(...data.map((d) => d.y));
        return `${barChart(data, { label: 'Resultado por dia' })}<p class="tbx-caption">Últimos ${data.length} dias com fechamento · melhor ${f.signedMoney(best)} · pior ${f.signedMoney(worst)}</p>`;
    }
    const series = kind === 'drawdown' ? s.drawdown : s.equity;
    const last = series.at(-1).y;
    const caption =
        kind === 'drawdown'
            ? `Distância do último pico: ${f.signedMoney(last)} · maior queda: ${f.signedMoney(Math.min(...series.map((p) => p.y)))}`
            : `Resultado acumulado: ${f.signedMoney(last)} desde ${f.dateTime(series[0].x)}`;
    return `${lineChart(series, { label: caption, tone: kind === 'drawdown' || last < 0 ? 'down' : 'up' })}<p class="tbx-caption">${caption}</p>`;
}

/** Bot contra só segurar BTC e os ativos do bot. `status`: loading | error | ok. */
export function benchmark(series, status) {
    if (status === 'loading') return skeleton();
    if (!series) return empty('Sem base para comparar', 'A comparação precisa do primeiro fechamento e dos tetos por ativo da configuração do bot.');
    if (status === 'error' || series.last.btc === null) return empty('Preços de mercado indisponíveis', 'Não foi possível buscar os preços agora. Tente de novo em instantes.', 'benchmark-retry');
    const { last, capital, start } = series;
    const pct = (value) => (value === null ? '—' : f.signedPct(value));
    const chart = multiLineChart(
        [
            { cls: 'bot', values: series.days.map((d) => d.bot) },
            { cls: 'btc', values: series.days.map((d) => d.btc) },
            { cls: 'basket', values: series.days.map((d) => d.basket) }
        ],
        { label: `Resultado em % desde ${f.dateTime(start)}: bot ${pct(last.bot)}, só BTC ${pct(last.btc)}` }
    );
    const legend = [
        ['bot', 'Bot', last.bot],
        ['btc', 'Só BTC', last.btc],
        ['basket', 'Os 5 ativos parados', last.basket]
    ]
        .filter(([, , value]) => value !== null)
        .map(([cls, name, value]) => `<li><i class="tbx-swatch tbx-line--${cls}"></i>${name} <strong class="n tbx-${f.tone(value)}">${pct(value)}</strong></li>`)
        .join('');
    const gap = last.bot - last.btc;
    const verdict = `${gap >= 0 ? 'Acima' : 'Abaixo'} de só segurar BTC por ${Math.abs(gap).toFixed(1).replace('.', ',')} pontos percentuais.`;
    return `${chart}<ul class="tbx-legend">${legend}</ul>
      <p class="tbx-caption">${verdict} Desde ${f.dateTime(start)}. Percentual sobre ${f.money(capital)}, a soma dos tetos por ativo da configuração (estimado). O bot passa parte do tempo sem posição e o resultado dele não desconta taxas da corretora.</p>`;
}

/* ---------- Diagnóstico ---------- */

const block = (question, body, wide = false) => `<section class="tbx-panel${wide ? ' tbx-panel--wide' : ''}"><h3>${question}</h3>${body}</section>`;
const stat = (label, value, help) => `<div class="tbx-stat"><span title="${help}" tabindex="0">${label} <i aria-hidden="true">?</i></span><strong>${value}</strong></div>`;
const small = (n) => (n < 5 ? ' <small class="tbx-tag">amostra pequena</small>' : '');

function bars(rows) {
    const max = Math.max(...rows.map((r) => Math.abs(r.value)), 1e-9);
    return `<ul class="tbx-bars">${rows
        .map(
            (r) => `<li class="${r.muted ? 'is-muted' : ''}"><span>${r.label}</span><i><b class="tbx-bg-${f.tone(r.value)}" style="width:${((Math.abs(r.value) / max) * 100).toFixed(1)}%"></b></i><span class="n">${r.text}</span></li>`
        )
        .join('')}</ul>`;
}

export function diagnosis(trades, { totalTrades, periodLabel }) {
    if (!trades.length) {
        return totalTrades
            ? empty('Nenhum fechamento neste período', `Há ${totalTrades} no total. Escolha um período maior.`)
            : empty('Ainda não há o que analisar', 'O diagnóstico começa no primeiro fechamento: quanto o bot ganha, em quais ativos e por que sai.');
    }
    const s = m.summarize(trades);
    const enough = s.count >= m.MIN_SAMPLE_RATIOS;
    const when = periodLabel === 'Tudo' ? 'No total' : `Em ${periodLabel}`;
    const verdict =
        `${when} você ${s.pnl > 0 ? 'ganhou' : s.pnl < 0 ? 'perdeu' : 'ficou no zero a zero'}${s.pnl ? ` ${f.money(Math.abs(s.pnl))}` : ''} em ${s.count} fechamento${s.count === 1 ? '' : 's'}.` +
        (enough && s.perDollarLost !== null ? ` Para cada $1 perdido, ganhou $${s.perDollarLost.toFixed(2)}.` : '');
    const ratio = (v, text) => (!enough ? '<span class="tbx-flat">poucos dados</span>' : v === null ? '—' : text);
    const rk = m.riskStats(trades);
    const flag = (level, text) => `<span class="tbx-flag tbx-flag--${level}">${text}</span>`;
    const money = block(
        'Estou ganhando dinheiro sem passar do risco?',
        `<p class="tbx-verdict">${verdict}</p><div class="tbx-stats">
          ${stat('Resultado', pnlHtml(s.pnl), 'Soma do lucro e prejuízo dos fechamentos do período.')}
          ${stat('Acertos', `${s.wins} de ${s.count}`, 'Quantos fecharam no lucro. Sozinho não diz tudo: compare o ganho médio com a perda média.')}
          ${stat('Ganho médio', s.avgWin === null ? '—' : f.money(s.avgWin), 'Média dos fechamentos com lucro.')}
          ${stat('Perda média', s.avgLoss === null ? '—' : f.money(s.avgLoss), 'Média dos fechamentos com prejuízo.')}
          ${stat('Ganho por $1 perdido', ratio(s.perDollarLost, `$${(s.perDollarLost ?? 0).toFixed(2)}`), 'Acima de 1 há lucro; abaixo de 1, prejuízo.')}
          ${stat('Maior queda', f.signedMoney(rk.maxDrop), 'Maior recuo do resultado acumulado desde um pico, em dólares.')}
          ${stat('Perdas seguidas agora', `${rk.losingStreak} ${rk.losingStreak >= 5 ? flag('bad', 'Perigo') : rk.losingStreak >= 3 ? flag('warn', 'Atenção') : flag('ok', 'Ok')}`, 'Quantos dos últimos fechamentos, em sequência, deram prejuízo.')}
          ${stat('Pior em R', rk.worstR === null ? '—' : `${rk.worstR.toFixed(2)}R ${rk.worstR < -1.5 ? flag('bad', 'Perigo') : rk.worstR < -1.05 ? flag('warn', 'Atenção') : flag('ok', 'Ok')}`, 'R é quanto você aceitou arriscar ao entrar. −1R é perder o previsto; pior que isso, o stop não segurou.')}
        </div>${enough ? '' : `<p class="tbx-caption">Com menos de ${m.MIN_SAMPLE_RATIOS} fechamentos as médias mudam muito. Você tem ${s.count}.</p>`}
        ${s.best ? `<p class="tbx-caption">Melhor: ${f.signedMoney(s.best.pnl)} (${esc(f.symbolName(s.best.symbol))})${s.worst ? ` · Pior: ${f.signedMoney(s.worst.pnl)} (${esc(f.symbolName(s.worst.symbol))})` : ''}</p>` : ''}`,
        true
    );

    const symbols = block(
        'Quais ativos funcionam?',
        bars(
            m.groupBy(trades, (t) => t.symbol).map((g) => ({
                label: `${esc(f.symbolName(g.key))}${small(g.count)}`,
                value: g.pnl,
                muted: g.count < 5,
                text: `${f.signedMoney(g.pnl)}<br><small>${g.wins} de ${g.count} com lucro</small>`
            }))
        )
    );

    const reasons = block(
        'Por que as saídas acontecem?',
        `<table class="tbx-table"><thead><tr><th>Motivo</th><th class="n">Vezes</th><th class="n">Média</th><th class="n">Total</th></tr></thead><tbody>${m
            .groupBy(trades, (t) => f.reasonLabel(t.reason))
            .map((g) => `<tr><td>${esc(g.key)}</td><td class="n">${g.count}</td><td class="n">${f.signedMoney(g.avg)}</td><td class="n">${pnlHtml(g.pnl)}</td></tr>`)
            .join('')}</tbody></table>`,
        true
    );

    const dist = rk.rCount
        ? block(
              'O stop está segurando a perda?',
              bars(m.rDistribution(trades).map((b, i) => ({ label: b.label, value: (i < 3 ? -1 : 1) * b.count, text: String(b.count) }))) +
                  `<p class="tbx-caption">${rk.rCount} de ${s.count} fechamentos têm o risco registrado. R = resultado dividido pelo risco assumido na entrada.</p>`
          )
        : block('O stop está segurando a perda?', empty('Sem risco registrado', 'Os fechamentos do período não gravaram o risco assumido na entrada.'));

    let hours;
    if (s.count < m.MIN_SAMPLE_HOURS) {
        hours = empty('Ainda é cedo', `Este mapa mostra em quais dias e horários o bot acerta mais. Precisa de ${m.MIN_SAMPLE_HOURS} fechamentos; o período tem ${s.count}.`);
    } else {
        const grid = m.hourGrid(trades);
        const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
        hours = `<table class="tbx-table tbx-heat"><thead><tr><th>Abertura</th>${m.HOUR_BANDS.map((b) => `<th class="n">${b}</th>`).join('')}</tr></thead><tbody>${grid
            .map(
                (row, d) =>
                    `<tr><th scope="row">${days[d]}</th>${row.map((c) => (c.count ? `<td class="n tbx-cell-${f.tone(c.pnl)}">${f.signedMoney(c.pnl)}<small>${c.count}×</small></td>` : '<td class="n tbx-flat">—</td>')).join('')}</tr>`
            )
            .join('')}</tbody></table>`;
    }

    return `<div class="tbx-diag">${money}${symbols}${dist}${reasons}${block('Em quais horários funciona melhor?', hours, true)}</div>`;
}

/* ---------- Histórico ---------- */

export function filters(trades, current) {
    const options = (name, label, values, text) =>
        `<label>${label}<select data-filter="${name}"><option value="">Todos</option>${values
            .map((v) => `<option value="${esc(v)}"${current[name] === v ? ' selected' : ''}>${esc(text(v))}</option>`)
            .join('')}</select></label>`;
    const uniq = (fn) => [...new Set(trades.map(fn))].sort();
    return (
        options('symbol', 'Ativo', uniq((t) => t.symbol), f.symbolName) +
        options('reason', 'Motivo', uniq((t) => t.reason), f.reasonLabel) +
        options('outcome', 'Resultado', ['win', 'loss'], (v) => (v === 'win' ? 'Lucro' : 'Prejuízo')) +
        options('side', 'Lado', uniq((t) => t.side), f.sideLabel) +
        `<button type="button" class="tbx-btn tbx-btn--small" data-action="clear-filters">Limpar</button>
         <button type="button" class="tbx-btn tbx-btn--small" data-action="csv">Baixar CSV</button>`
    );
}

export function applyFilters(trades, f_) {
    return trades.filter(
        (t) =>
            (!f_.symbol || t.symbol === f_.symbol) &&
            (!f_.reason || t.reason === f_.reason) &&
            (!f_.side || t.side === f_.side) &&
            (!f_.outcome || (f_.outcome === 'win' ? t.pnl > 0 : t.pnl < 0))
    );
}

export function history(list, { page, sort }) {
    if (!list.length) return empty('Nenhum fechamento com esses filtros', 'Limpe os filtros ou escolha um período maior.');
    const value = { closed: (t) => t.closedAt ?? 0, pnl: (t) => t.pnl, symbol: (t) => t.symbol }[sort.key];
    const dir = sort.dir === 'asc' ? 1 : -1;
    const sorted = [...list].sort((a, b) => (value(a) > value(b) ? dir : value(a) < value(b) ? -dir : 0));
    const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    const current = Math.min(page, pages);
    const s = m.summarize(list);
    const th = (key, label, cls = '') =>
        `<th class="${cls}" aria-sort="${sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" data-hsort="${key}">${label}</button></th>`;
    return `<p class="tbx-totals"><strong>${s.count}</strong> fechamento${s.count === 1 ? '' : 's'} · ${pnlHtml(s.pnl)} · ${s.wins} com lucro</p>
    <div class="tbx-scroll"><table class="tbx-table tbx-table--cards"><thead><tr>${th('symbol', 'Ativo')}${th('closed', 'Fechado em')}<th class="n">Duração</th><th class="n">Entrada → saída</th>${th('pnl', 'Resultado', 'n')}<th class="n">R</th><th>Motivo</th></tr></thead>
    <tbody>${sorted
        .slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)
        .map(
            (t) => `<tr>
      <td data-label="Ativo"><button type="button" class="tbx-link" data-trade="${esc(t.id)}" data-key="h-${esc(t.id)}">${esc(f.symbolName(t.symbol))}</button> <small>${f.sideLabel(t.side)}</small></td>
      <td data-label="Fechado em">${f.dateTime(t.closedAt)}</td>
      <td class="n" data-label="Duração">${t.durationMs === null ? '—' : f.duration(t.durationMs)}</td>
      <td class="n" data-label="Entrada → saída">${f.price(t.entry)} → ${f.price(t.exit)}</td>
      <td class="n" data-label="Resultado">${pnlHtml(t.pnl, t.pct)}</td>
      <td class="n" data-label="R">${t.r === null ? '—' : `${t.r.toFixed(2)}R`}</td>
      <td data-label="Motivo">${esc(f.reasonLabel(t.reason))}</td></tr>`
        )
        .join('')}</tbody></table></div>
    <div class="tbx-pager"><button type="button" class="tbx-btn tbx-btn--small" data-page="${current - 1}" data-key="prev"${current === 1 ? ' disabled' : ''}>Anterior</button>
    <span>Página ${current} de ${pages}</span>
    <button type="button" class="tbx-btn tbx-btn--small" data-page="${current + 1}" data-key="next"${current === pages ? ' disabled' : ''}>Próxima</button></div>`;
}

/* ---------- Logs ---------- */

export function logs(events, commands) {
    const banners = commands
        .map(
            (c, i) =>
                `<div class="tbx-note tbx-note--${c.level}"><div><strong>${esc(c.title)}</strong><p>${esc(c.detail)} · ${f.dateTime(c.at)}</p></div><button type="button" class="tbx-btn tbx-btn--small" data-dismiss="${i}">Dispensar</button></div>`
        )
        .join('');
    if (!events.length) return banners + empty('Sem eventos recentes', 'O bot registra aqui entradas, saídas e alertas.');
    const sorted = [...events].sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
    return `${banners}<table class="tbx-table"><thead><tr><th>Quando</th><th>Evento</th><th>Ativo</th><th>Detalhe</th></tr></thead><tbody>${sorted
        .map((e) => {
            const meta = f.eventMeta(e.event_type);
            const d = e.details || {};
            const parts = [];
            if (d.reason) parts.push(f.reasonLabel(d.reason));
            if (d.pnl_usd !== undefined && d.pnl_usd !== null) parts.push(f.signedMoney(d.pnl_usd));
            if (d.price || d.current_price) parts.push(`preço ${f.price(d.price || d.current_price)}`);
            if (d.opposite_signal_streak) parts.push(`${d.opposite_signal_streak}º sinal contrário`);
            return `<tr><td>${f.dateTime(e.timestamp)}</td><td><span class="tbx-flag tbx-flag--${meta.level === 'error' ? 'bad' : meta.level === 'warn' ? 'warn' : 'info'}">${esc(meta.label)}</span></td><td>${esc(f.symbolName(e.symbol))}</td><td>${esc(parts.join(' · '))}</td></tr>`;
        })
        .join('')}</tbody></table>`;
}
