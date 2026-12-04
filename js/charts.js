// Lightweight SVG charts with tap/drag tooltips. Single-series lines (title names the series), bars for volume.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function niceTicks(min, max, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const span = max - min;
  const step0 = span / count;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const norm = step0 / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return ticks;
}

const fmtDate = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** points: [{x: timestamp, y: number, label?}] */
export function lineChart(points, { unit = '', height = 190, fmt = (v) => (Math.round(v * 10) / 10).toString(), band = null, ariaLabel = 'Chart', ghost = [] } = {}) {
  if (!points.length) return `<div class="chart-empty">No data yet</div>`;
  const W = 340, H = height, L = 38, R = 14, T = 14, B = 26;
  const xs = points.map((p) => p.x), ys = points.concat(ghost).map((p) => p.y);
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 864e5 * 3; x1 += 864e5 * 3; }
  const ticks = niceTicks(Math.min(...ys, band ? band[0] : Infinity), Math.max(...ys, band ? band[1] : -Infinity));
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const sx = (x) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const sy = (y) => T + (1 - (y - y0) / (y1 - y0 || 1)) * (H - T - B);
  const pts = points.map((p) => ({ px: Math.round(sx(p.x) * 10) / 10, py: Math.round(sy(p.y) * 10) / 10, x: p.x, y: p.y, label: p.label || '', dim: !!p.dim }));
  const path = pts.map((p, i) => (i ? 'L' : 'M') + p.px + ' ' + p.py).join(' ');
  const area = `${path} L${pts[pts.length - 1].px} ${H - B} L${pts[0].px} ${H - B} Z`;
  const grid = ticks.map((t) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}"/><text class="tick" x="${L - 6}" y="${sy(t) + 3.5}" text-anchor="end">${esc(fmt(t))}</text>`).join('');
  const xt = [x0, (x0 + x1) / 2, x1].map((x, i) => `<text class="tick" x="${sx(x)}" y="${H - 8}" text-anchor="${['start', 'middle', 'end'][i]}">${fmtDate(x)}</text>`).join('');
  const bandRect = band ? `<rect class="band" x="${L}" width="${W - L - R}" y="${sy(band[1])}" height="${Math.max(0, sy(band[0]) - sy(band[1]))}"/>` : '';
  const dots = pts.length <= 40 ? pts.map((p) => `<circle class="dot${p.dim ? ' dim' : ''}" cx="${p.px}" cy="${p.py}" r="3.5"/>`).join('') : '';
  const ghosts = ghost.map((g) => `<circle class="ghost" cx="${Math.round(sx(g.x) * 10) / 10}" cy="${Math.round(sy(g.y) * 10) / 10}" r="2.5"/>`).join('');
  const last = pts[pts.length - 1];
  const data = esc(JSON.stringify({ unit, pts: pts.map((p) => [p.px, p.py, fmtDate(p.x), fmt(p.y), p.label]) }));
  return `<div class="chart" data-chart="${data}" role="img" aria-label="${esc(ariaLabel)}">
<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bandRect}${grid}<line class="axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
${ghosts}<path class="area" d="${area}"/><path class="line" d="${path}"/>${dots}
<circle class="end" cx="${last.px}" cy="${last.py}" r="5"/>${xt}
<line class="cross" x1="0" x2="0" y1="${T}" y2="${H - B}" style="display:none"/><circle class="hl" r="6" cx="0" cy="0" style="display:none"/></svg>
<div class="tip" hidden></div></div>`;
}

/** Vertical columns e.g. sets per week. items: [{label, value, sub?}] */
export function columnChart(items, { height = 150, unit = '', target = null } = {}) {
  if (!items.length) return `<div class="chart-empty">No data yet</div>`;
  const max = Math.max(...items.map((i) => i.value), target || 0, 1);
  return `<div class="cols" style="height:${height}px">${target ? `<div class="col-target" style="bottom:${(target / max) * 100}%"><span>${target}${unit}</span></div>` : ''}${items.map((i) => `<div class="col" title="${esc(i.label)}: ${i.value}${unit}"><div class="col-v">${i.value || ''}</div><div class="col-bar" style="height:${(i.value / max) * 100}%"></div><div class="col-l">${esc(i.label)}</div></div>`).join('')}</div>`;
}

/** Horizontal bars with an optimal band (e.g. 10–20 hard sets per muscle per week) */
export function bandBars(items, { min = 10, max = 20, cap = 26 } = {}) {
  return `<div class="hbars">${items.map((i) => {
    const pct = Math.min(100, (i.value / cap) * 100);
    const st = i.value < min ? 'low' : i.value > max ? 'high' : 'ok';
    const lab = st === 'low' ? 'below' : st === 'high' ? 'above' : 'in range';
    return `<div class="hbar"><div class="hbar-l">${esc(i.label)}</div><div class="hbar-track"><div class="hbar-band" style="left:${(min / cap) * 100}%;width:${((max - min) / cap) * 100}%"></div><div class="hbar-fill ${st}" style="width:${pct}%"></div></div><div class="hbar-v">${Math.round(i.value * 10) / 10}<span class="hbar-s ${st}">${lab}</span></div></div>`;
  }).join('')}</div>`;
}

// Tooltip interaction (delegated)
function handle(e) {
  const c = e.target.closest('.chart');
  if (!c) return;
  const d = JSON.parse(c.dataset.chart);
  const svg = c.querySelector('svg');
  const r = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  const x = ((e.clientX - r.left) / r.width) * vb.width;
  let best = d.pts[0];
  for (const p of d.pts) if (Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p;
  const cross = svg.querySelector('.cross'), hl = svg.querySelector('.hl'), tip = c.querySelector('.tip');
  cross.setAttribute('x1', best[0]); cross.setAttribute('x2', best[0]); cross.style.display = '';
  hl.setAttribute('cx', best[0]); hl.setAttribute('cy', best[1]); hl.style.display = '';
  tip.hidden = false;
  tip.innerHTML = `<b>${esc(best[3])}${esc(d.unit ? ' ' + d.unit : '')}</b><span>${esc(best[2])}${best[4] ? ' · ' + esc(best[4]) : ''}</span>`;
  const px = (best[0] / vb.width) * r.width;
  tip.style.left = Math.max(4, Math.min(r.width - tip.offsetWidth - 4, px - tip.offsetWidth / 2)) + 'px';
}
document.addEventListener('pointerdown', handle);
document.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') handle(e); });
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.chart')) return;
  document.querySelectorAll('.chart .tip').forEach((t) => (t.hidden = true));
  document.querySelectorAll('.chart .cross, .chart .hl').forEach((x) => (x.style.display = 'none'));
});
