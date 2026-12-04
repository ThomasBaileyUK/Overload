// Boditrax 2.0 readings: entry, trends, weekly reminder.
import { state, save, isoDate, boditraxDue, boditraxReminderDay, latestBoditrax, uid } from './store.js';
import { BODITRAX_FIELDS, DAY_NAMES, withBodyFat } from './data.js';
import { lineChart } from './charts.js';
import { parseBoditrax, parseDate } from './bdximport.js';
import { esc, on, render, nav, sheet, closeSheet, toast, confirmSheet, icon, fmtDay } from './ui.js';

// direction: +1 = higher is better, -1 = lower is better, 0 = neutral
const GOOD = { score: 1, waterKg: 1, tdee: 0, bmi: 0, protein: 1, sarcopenia: 1, functional: 1, weight: 0, fatPct: -1, fatMass: -1, muscleMass: 1, ffm: 1, visceral: -1, bone: 1, bmr: 1, metAge: -1, physique: 0, water: 1, ecw: -1, cellular: 1, legScore: 1, segArmL: 1, segArmR: 1, segTrunk: 1, segLegL: 1, segLegR: 1 };
let metric = 'weight';

export function openBoditraxPrompt() {
  sheet(`<div class="center"><div class="big-ic">${icon('body')}</div><h3>Boditrax time</h3>
    <p class="muted">Your weekly reading is due after ${DAY_NAMES[boditraxReminderDay()]}'s session. Hop on the Boditrax at the club, then add the numbers from the Virgin Active app.</p></div>
    <div class="row gap"><button class="btn ghost grow" data-act="closeSheet">Later</button><button class="btn primary grow" data-act="bdxNow">Enter reading</button></div>`);
}
on({ bdxNow: () => { closeSheet(); nav('#/body/new'); } });

function delta(cur, prev, key) {
  if (cur == null || prev == null) return '';
  const d = Math.round((cur - prev) * 100) / 100;
  if (!d) return `<span class="delta">±0</span>`;
  const g = GOOD[key] || 0;
  const cls = g === 0 ? '' : (d > 0) === (g > 0) ? 'good' : 'bad';
  return `<span class="delta ${cls}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
}

export function viewBody() {
  const list = state.boditrax.slice().sort((a, b) => b.date.localeCompare(a.date));
  const latest = list[0], prev = list[1], first = list[list.length - 1];
  const due = boditraxDue();
  const fields = BODITRAX_FIELDS.filter((f) => !f.seg && (!f.legacy || list.some((r) => r[f.key] != null)));
  const pts = list.slice().reverse().filter((r) => r[metric] != null).map((r) => ({ x: new Date(r.date + 'T12:00').getTime(), y: r[metric] }));
  const f = BODITRAX_FIELDS.find((x) => x.key === metric);
  return `<header class="page-head"><h1>Body</h1><button class="btn primary sm" data-go="#/body/new">${icon('plus')} Reading</button></header>
  ${due ? `<div class="card alert"><div><b>Boditrax due this week</b><div class="muted">Do it at the end of ${DAY_NAMES[boditraxReminderDay()]}'s session.</div></div><button class="btn primary sm" data-go="#/body/new">Add</button></div>` : ''}
  ${!latest ? `<div class="card empty-card"><h3>Track your Boditrax 2.0 scans</h3><p class="muted">Each week, step on the Boditrax after your ${DAY_NAMES[boditraxReminderDay()]} session and copy the results here from the Virgin Active app. You'll get trends, and the calorie calculator will use your measured BMR and fat-free mass.</p><button class="btn primary" data-go="#/body/new">Add first reading</button></div>` : `
  <div class="card"><div class="card-h"><h2>Latest · ${fmtDay(latest.date)}</h2>${prev ? `<span class="muted sm">vs ${fmtDay(prev.date)}</span>` : ''}</div>
    <div class="metrics">${fields.filter((x) => latest[x.key] != null).map((x) => `<button class="metric ${metric === x.key ? 'sel' : ''}" data-act="bdxMetric" data-k="${x.key}"><span>${esc(x.label)}</span><b>${latest[x.key]}<small>${x.unit}</small></b>${delta(latest[x.key], prev?.[x.key], x.key)}</button>`).join('')}</div>
    ${first && first !== latest ? `<p class="muted sm">Since first reading (${fmtDay(first.date)}): ${['weight', 'fatPct', 'muscleMass'].filter((k) => latest[k] != null && first[k] != null).map((k) => `${BODITRAX_FIELDS.find((x) => x.key === k).label} ${delta(latest[k], first[k], k)}`).join(' · ')}</p>` : ''}
  </div>
  <div class="card"><div class="card-h"><h2>${esc(f.label)}${f.unit ? ` (${f.unit})` : ''}</h2></div>
    <div class="chips scroll">${fields.map((x) => `<button class="chip ${metric === x.key ? 'sel' : ''}" data-act="bdxMetric" data-k="${x.key}">${esc(x.label)}</button>`).join('')}</div>
    ${pts.length ? lineChart(pts, { unit: f.unit, ariaLabel: f.label + ' over time' }) : '<div class="chart-empty">No values for this metric yet</div>'}
  </div>
  <div class="card"><div class="card-h"><h2>History</h2></div><div class="list">${list.map((r) => `<button class="li" data-go="#/body/${r.id}"><div><div class="li-t">${fmtDay(r.date)}</div><div class="li-s">${[r.weight != null ? r.weight + ' kg' : '', r.fatPct != null ? r.fatPct + '% fat' : '', r.muscleMass != null ? r.muscleMass + ' kg muscle' : ''].filter(Boolean).join(' · ')}</div></div>${icon('chev')}</button>`).join('')}</div></div>`}
  <p class="hint">Boditrax has no public API, so readings come in via screenshot: tap + Reading, then Import from a screenshot.</p>`;
}
on({ bdxMetric: (el) => { metric = el.dataset.k; render(); } });

export function viewBodyForm(id) {
  const r = id && id !== 'new' ? state.boditrax.find((x) => x.id === id) : null;
  const last = latestBoditrax();
  const v = (k) => (r && r[k] != null ? r[k] : '');
  const field = (f) => `<label><span>${esc(f.label)}${f.unit ? ` <span class="muted">(${f.unit})</span>` : ''}${f.calc ? ' <span class="pill">auto</span>' : ''}</span><input type="text" inputmode="decimal" data-k="${f.key}" value="${v(f.key)}" placeholder="${f.calc ? 'fat ÷ weight' : last && last[f.key] != null && !r ? 'last ' + last[f.key] : ''}"></label>`;
  return `<header class="page-head"><button class="iconbtn" data-go="#/body" aria-label="Back">${icon('back')}</button><h1>${r ? 'Edit reading' : 'New Boditrax reading'}</h1></header>
  ${r ? '' : `<div class="card import"><div class="card-h"><h2>${icon('camera')} Import from a screenshot</h2></div>
    <ol class="steps"><li>In the Virgin Active app, open <b>Your Latest Scan</b> and take two screenshots: the top of the table and, after scrolling, the rest.</li><li>Open the first in <b>Photos</b>, press and hold on the text, then tap <b>Select All</b> → <b>Copy</b>.</li><li>Come back and tap <b>Paste results</b>. Repeat for the second screenshot: each paste adds to the form.</li></ol>
    <p class="hint">Use <b>Your Latest Scan</b>, not <b>Compare Results</b>. The Change column is ignored, and body fat % is worked out from Fat ÷ Weight because Boditrax 2.0 doesn't show it.</p>
    <button class="btn primary wide" data-act="bdxPaste">Paste results</button>
    <details class="mt"><summary>Paste didn't work? Paste into a box instead</summary><textarea id="bdx-raw" rows="4" placeholder="Press and hold here → Paste"></textarea><button class="btn ghost wide mt" data-act="bdxParseBox">Read numbers</button></details>
    <p class="hint">Text recognition happens on your iPhone; nothing is uploaded. Always check the numbers before saving.</p></div>`}
  <div class="card form" id="bdx-form">
    <label>Date<input type="date" id="bdx-date" value="${r ? r.date : isoDate()}"></label>
    <div class="grid2">${BODITRAX_FIELDS.filter((f) => !f.seg && (!f.legacy || (r && r[f.key] != null))).map(field).join('')}</div>
    <details><summary>Segmental lean analysis</summary><div class="grid2">${BODITRAX_FIELDS.filter((f) => f.seg).map(field).join('')}</div></details>
    <label>Notes<input id="bdx-notes" value="${esc(r?.notes || '')}" placeholder="e.g. scanned after training, hydrated"></label>
  </div>
  <p class="hint">Fill in whatever you have — every field is optional. For consistent trends, scan at the same point each week (end of the Monday session).</p>
  <div class="row gap">${r ? `<button class="btn ghost danger-text" data-act="bdxDelete" data-id="${r.id}">Delete</button>` : ''}<button class="btn primary grow" data-act="bdxSave" data-id="${r ? r.id : ''}">Save reading</button></div>`;
}
// keep body fat % in step with weight and fat while typing
document.addEventListener('input', (e) => {
  const k = e.target.dataset?.k;
  if (!['weight', 'fatMass', 'ffm'].includes(k) || !document.getElementById('bdx-form')) return;
  updateFatPct();
});
function updateFatPct() {
  const val = (k) => { const x = parseFloat((document.querySelector(`#bdx-form input[data-k="${k}"]`)?.value || '').replace(',', '.')); return Number.isNaN(x) ? undefined : x; };
  const r = withBodyFat({ weight: val('weight'), fatMass: val('fatMass'), ffm: val('ffm') });
  const inp = document.querySelector('#bdx-form input[data-k="fatPct"]');
  if (inp && r.fatPct != null) inp.value = r.fatPct;
}
function fillFromText(text) {
  const found = parseBoditrax(text);
  const keys = Object.keys(found);
  if (!keys.length) { toast('No Boditrax numbers found in that text', 3500); return; }
  for (const k of keys) {
    const inp = document.querySelector(`#bdx-form input[data-k="${k}"]`);
    if (inp) { inp.value = found[k]; inp.classList.add('filled'); }
  }
  updateFatPct();
  const d = parseDate(text);
  if (d && !Number.isNaN(d.getTime())) document.getElementById('bdx-date').value = isoDate(d);
  toast(`Filled ${keys.length} value${keys.length > 1 ? 's' : ''} — check them, then save`, 3500);
  document.getElementById('bdx-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

on({
  bdxPaste: async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t || !t.trim()) throw new Error('empty');
      fillFromText(t);
    } catch {
      const d = document.querySelector('.card.import details'); if (d) d.open = true;
      document.getElementById('bdx-raw')?.focus();
      toast('Press and hold in the box → Paste', 3000);
    }
  },
  bdxParseBox: () => fillFromText(document.getElementById('bdx-raw').value || ''),
  bdxSave: (el) => {
    const rec = { id: el.dataset.id || uid('b'), date: document.getElementById('bdx-date').value || isoDate(), notes: document.getElementById('bdx-notes').value.trim() };
    let n = 0;
    document.querySelectorAll('#bdx-form input[data-k]').forEach((i) => { const x = parseFloat(i.value.replace(',', '.')); if (!Number.isNaN(x)) { rec[i.dataset.k] = x; n++; } });
    if (!n) return toast('Add at least one number');
    if (rec.fatMass != null || rec.ffm != null) Object.assign(rec, withBodyFat(rec));
    const idx = state.boditrax.findIndex((x) => x.id === rec.id);
    if (idx >= 0) state.boditrax[idx] = rec; else state.boditrax.push(rec);
    save(true); toast('Reading saved'); nav('#/body');
  },
  bdxDelete: (el) => confirmSheet('Delete reading?', 'This removes it from your trends.', 'Delete', () => { state.boditrax = state.boditrax.filter((x) => x.id !== el.dataset.id); save(true); nav('#/body'); }),
});
