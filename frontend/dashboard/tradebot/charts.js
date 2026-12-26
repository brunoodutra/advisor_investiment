/** Gráficos SVG simples (sem dependência externa), coloridos por CSS. */
const W = 600;
const H = 180;
const P = 8;

const scale = (values) => {
    let min = Math.min(0, ...values);
    let max = Math.max(0, ...values);
    if (min === max) max = min + 1;
    return (v) => H - P - ((v - min) / (max - min)) * (H - 2 * P);
};

export function lineChart(points, { label, tone = 'accent' } = {}) {
    if (!points.length) return '';
    const series = points.length === 1 ? [points[0], points[0]] : points;
    const y = scale(series.map((p) => p.y));
    const x = (i) => P + (i / (series.length - 1)) * (W - 2 * P);
    const line = series.map((p, i) => `${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
    return `<svg class="tbx-chart tbx-chart--${tone}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label}">
      <line class="tbx-chart__zero" x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>
      <polygon class="tbx-chart__area" points="${P},${y(0).toFixed(1)} ${line} ${W - P},${y(0).toFixed(1)}"/>
      <polyline class="tbx-chart__line" points="${line}"/></svg>`;
}

export function barChart(points, { label } = {}) {
    if (!points.length) return '';
    const y = scale(points.map((p) => p.y));
    const slot = (W - 2 * P) / points.length;
    const width = Math.max(2, Math.min(36, slot * 0.7));
    const bars = points
        .map((p, i) => {
            const top = Math.min(y(p.y), y(0));
            const height = Math.max(1, Math.abs(y(p.y) - y(0)));
            return `<rect class="tbx-chart__bar ${p.y < 0 ? 'is-down' : 'is-up'}" x="${(P + slot * i + (slot - width) / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${width.toFixed(1)}" height="${height.toFixed(1)}"><title>${p.title || ''}</title></rect>`;
        })
        .join('');
    return `<svg class="tbx-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label}">
      <line class="tbx-chart__zero" x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>${bars}</svg>`;
}

/** Preço com linhas de entrada, stop e alvo. */
export function priceChart(closes, { entry, stop, target }) {
    if (closes.length < 2) return '';
    const levels = [entry, stop, target].filter((v) => v > 0);
    const min = Math.min(...closes, ...levels);
    const max = Math.max(...closes, ...levels);
    const y = (v) => H - P - ((v - min) / (max - min || 1)) * (H - 2 * P);
    const x = (i) => P + (i / (closes.length - 1)) * (W - 2 * P);
    const level = (v, cls) => (v > 0 ? `<line class="tbx-chart__level ${cls}" x1="0" x2="${W}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>` : '');
    return `<svg class="tbx-chart tbx-chart--price" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Preço das últimas 48 horas com entrada, stop e alvo">
      ${level(entry, 'is-entry')}${level(stop, 'is-stop')}${level(target, 'is-target')}
      <polyline class="tbx-chart__line" points="${closes.map((c, i) => `${x(i).toFixed(1)},${y(c).toFixed(1)}`).join(' ')}"/></svg>`;
}

/** Várias linhas na mesma escala (%). `lines`: [{ cls, values: [número|null] }]. */
export function multiLineChart(lines, { label }) {
    const all = lines.flatMap((l) => l.values.filter((v) => v !== null));
    const length = Math.max(...lines.map((l) => l.values.length));
    if (!all.length || length < 2) return '';
    const y = scale(all);
    const x = (i) => P + (i / (length - 1)) * (W - 2 * P);
    const paths = lines
        .map((l) => {
            const pts = l.values.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean);
            return pts.length > 1 ? `<polyline class="tbx-chart__line tbx-line--${l.cls}" points="${pts.join(' ')}"/>` : '';
        })
        .join('');
    return `<svg class="tbx-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${label}">
      <line class="tbx-chart__zero" x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>${paths}</svg>`;
}
