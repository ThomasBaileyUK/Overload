// Boditrax 2.0 readings: import from screenshots, body-part map, trends, weekly reminder.
import { state, save, isoDate, boditraxDue, boditraxReminderDay, latestBoditrax, uid } from './store.js';
import { BODITRAX_FIELDS, BODITRAX_GROUPS, DAY_NAMES, withBodyFat, SHORTCUT_URL } from './data.js';
import { lineChart } from './charts.js';
import { bodyFigure } from './figure.js';
import { parseBoditraxScreens, parseDate } from './bdximport.js';
import { readScreenshots } from './ocr.js';
import { esc, on, render, nav, sheet, closeSheet, toast, confirmSheet, icon, fmtDay, actions } from './ui.js';

// direction: +1 = higher is better, -1 = lower is better, 0 = neutral
const GOOD = { score: 1, waterKg: 1, tdee: 0, bmi: 0, protein: 1, sarcopenia: 1, functional: 1, weight: 0, fatPct: -1, fatMass: -1, muscleMass: 1, musclePct: 1, ffm: 1, visceral: -1, bone: 1, bmr: 1, metAge: -1, physique: 0, water: 1, ecw: -1, cellular: 1, legScore: 1, icwKg: 1, ecwKg: 0, ecwPct: -1, segArmL: 1, segArmR: 1, segTrunk: 1, segLegL: 1, segLegR: 1 };
for (const f of BODITRAX_FIELDS) if (GOOD[f.key] == null) GOOD[f.key] = f.group === 'fat' ? -1 : 1;
const FIELD = Object.fromEntries(BODITRAX_FIELDS.map((f) => [f.key, f]));
let metric = 'weight';
let mapTab = 'm';

export function openBoditraxPrompt() {
  sheet(`<div class="center"><div class="big-ic">${icon('body')}</div><h3>Boditrax time</h3>
    <p class="muted">Your weekly reading is due after ${DAY_NAMES[boditraxReminderDay()]}'s session. Hop on the Boditrax at the club, then import the results from the Virgin Active app.</p></div>
    <div class="row gap"><button class="btn ghost grow" data-act="closeSheet">Later</button><button class="btn primary grow" data-act="bdxNow">Add reading</button></div>`);
}
on({ bdxNow: () => { closeSheet(); nav('#/body/new'); } });

const fmtV = (v) => (Math.round(v * 100) / 100).toString();
function delta(cur, prev, key) {
  if (cur == null || prev == null) return '';
  const d = Math.round((cur - prev) * 100) / 100;
  if (!d) return `<span class="delta">±0</span>`;
  const g = GOOD[key] || 0;
  const cls = g === 0 ? '' : (d > 0) === (g > 0) ? 'good' : 'bad';
  return `<span class="delta ${cls}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
}

// ---------- body map ----------
// brand-styled change badge: solid cobalt = better, striped = worse, grey = no change
function chg(cur, prev, key) {
  if (cur == null || prev == null) return '';
  const d = Math.round((cur - prev) * 100) / 100;
  if (!d) return `<span class="chg neutral">±0</span>`;
  const better = (d > 0) === (GOOD[key] > 0);
  return `<span class="chg ${better ? 'better' : 'worse'}" title="${better ? 'better' : 'worse'} than last scan">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}</span>`;
}
function side(l, r, part, showPct = true) {
  if (l == null || r == null) return '';
  const diff = Math.round((r - l) * 100) / 100;
  if (!diff) return `<li>${part}: even left and right</li>`;
  const pct = Math.round((Math.abs(diff) / Math.max(l, r)) * 1000) / 10;
  return `<li>${part}: <b>${diff > 0 ? 'right' : 'left'}</b> has ${Math.abs(diff)} kg more${showPct ? ` (${pct}%)` : ''}</li>`;
}
function bodyMap(latest, prev, list) {
  const has = (p) => ['Core', 'ArmL', 'ArmR', 'LegL', 'LegR'].some((s) => latest[p + s] != null);
  const hasCell = ['ciTorsoL', 'ciArmL', 'ciLegL'].some((k) => latest[k] != null);
  if (!has('m') && !has('f') && !hasCell) return '';
  if (mapTab === 'm' && !has('m')) mapTab = has('f') ? 'f' : 'c';
  const tabs = [has('m') && ['m', 'Muscle'], has('f') && ['f', 'Fat'], hasCell && ['c', 'Cellular']].filter(Boolean);
  const cell = (key, label) => {
    const v = latest[key];
    return `<button class="bm-cell ${metric === key ? 'sel' : ''}" data-act="bdxMetric" data-k="${key}"><span>${label}</span><b>${v != null ? fmtV(v) : '–'}${v != null && mapTab !== 'c' ? '<small>kg</small>' : ''}</b>${chg(v, prev?.[key], key)}</button>`;
  };
  let grid, notes = '';
  const toneOf = (key) => {
    const v = latest[key], pv = prev?.[key];
    if (v == null) return 'none';
    if (pv == null || Math.abs(v - pv) < 1e-9) return 'neutral';
    return (v > pv) === (GOOD[key] > 0) ? 'better' : 'worse';
  };
  const reg = (key) => (latest[key] == null ? null : { key, tone: toneOf(key), selected: metric === key });
  if (mapTab === 'c') {
    grid = `<div class="bm-layout"><div class="bm-col">${cell('ciArmL', 'Left arm')}${cell('ciTorsoL', 'Left torso')}${cell('ciLegL', 'Left leg')}</div>
      <div class="bm-fig">${bodyFigure(state.profile.sex, { armL: reg('ciArmL'), armR: reg('ciArmR'), legL: reg('ciLegL'), legR: reg('ciLegR'), core: reg('ciTorsoLow') || reg('cellular') })}${cell('ciTorsoLow', 'Lower torso')}</div>
      <div class="bm-col">${cell('ciArmR', 'Right arm')}${cell('ciTorsoR', 'Right torso')}${cell('ciLegR', 'Right leg')}</div></div>`;
  } else {
    const p = mapTab;
    grid = `<div class="bm-layout"><div class="bm-col">${cell(p + 'ArmL', 'Left arm')}${cell(p + 'LegL', 'Left leg')}</div>
      <div class="bm-fig">${bodyFigure(state.profile.sex, { armL: reg(p + 'ArmL'), armR: reg(p + 'ArmR'), legL: reg(p + 'LegL'), legR: reg(p + 'LegR'), core: reg(p + 'Core') })}${cell(p + 'Core', 'Core')}</div>
      <div class="bm-col">${cell(p + 'ArmR', 'Right arm')}${cell(p + 'LegR', 'Right leg')}</div></div>
      ${prev ? `<div class="fig-key"><span><i class="sw better"></i>better than last scan</span><span><i class="sw worse"></i>worse</span><span><i class="sw neutral"></i>no change</span></div>` : ''}`;
    const lines = [side(latest[p + 'ArmL'], latest[p + 'ArmR'], 'Arms', p === 'm'), side(latest[p + 'LegL'], latest[p + 'LegR'], 'Legs', p === 'm')].filter(Boolean);
    if (p === 'f' && latest.fCore != null && latest.fatMass) lines.push(`<li>${Math.round((latest.fCore / latest.fatMass) * 100)}% of your fat is around your core</li>`);
    // a consistent gap of 5%+ across the last two scans is worth acting on
    if (p === 'm') {
      const gap = (r, a, b) => (r[a] != null && r[b] != null ? (r[b] - r[a]) / Math.max(r[a], r[b]) : null);
      for (const [part, a, b, ex] of [['arm', 'mArmL', 'mArmR', 'single-arm rows, lateral raises and curls'], ['leg', 'mLegL', 'mLegR', 'split squats, lunges and single-leg work']]) {
        const g1 = gap(latest, a, b), g2 = prev ? gap(prev, a, b) : null;
        if (g1 != null && Math.abs(g1) >= 0.05 && (g2 == null || Math.sign(g2) === Math.sign(g1) && Math.abs(g2) >= 0.03)) {
          const weak = g1 > 0 ? 'left' : 'right';
          notes += `<div class="coach">${icon('sparkle')} Your ${weak} ${part} carries ${Math.round(Math.abs(g1) * 100)}% less muscle. In ${ex}, start each set with your ${weak} side and match its reps on the other side.</div>`;
        }
      }
    }
    if (lines.length) notes = `<ul class="bm-notes">${lines.join('')}</ul>` + notes;
  }
  return `<div class="card"><div class="card-h"><h2>Body map</h2>${prev ? `<span class="muted sm">vs ${fmtDay(prev.date)}</span>` : ''}</div>
    ${tabs.length > 1 ? `<div class="seg sm mb">${tabs.map(([k, l]) => `<button class="${mapTab === k ? 'sel' : ''}" data-act="bdxMap" data-t="${k}">${l}</button>`).join('')}</div>` : ''}
    ${grid}${notes}
    <p class="hint">Tap a body part to chart it. Body-part figures from bioimpedance scales are estimates, so trust the trend over several scans more than one reading.</p></div>`;
}
on({ bdxMap: (el) => { mapTab = el.dataset.t; render(); } });

export function viewBody() {
  const list = state.boditrax.slice().sort((a, b) => b.date.localeCompare(a.date));
  const latest = list[0], prev = list[1], first = list[list.length - 1];
  const due = boditraxDue();
  const hasData = (k) => list.some((r) => r[k] != null);
  const fields = BODITRAX_FIELDS.filter((f) => !f.group && (!f.legacy || hasData(f.key)));
  const chipFields = BODITRAX_FIELDS.filter((f) => hasData(f.key));
  if (!FIELD[metric] || (list.length && !hasData(metric))) metric = 'weight';
  const pts = list.slice().reverse().filter((r) => r[metric] != null).map((r) => ({ x: new Date(r.date + 'T12:00').getTime(), y: r[metric] }));
  const f = FIELD[metric];
  return `<header class="page-head"><h1>Body</h1><button class="btn primary sm" data-go="#/body/new">${icon('plus')} Reading</button></header>
  ${due ? `<div class="card alert"><div><b>Boditrax due this week</b><div class="muted">Do it at the end of ${DAY_NAMES[boditraxReminderDay()]}'s session.</div></div><button class="btn primary sm" data-go="#/body/new">Add</button></div>` : ''}
  ${!latest ? `<div class="card empty-card"><h3>Track your Boditrax 2.0 scans</h3><p class="muted">Each week, step on the Boditrax after your ${DAY_NAMES[boditraxReminderDay()]} session and import the results from the Virgin Active app. You'll get trends, a body map of muscle and fat by body part, and calorie targets based on your measured BMR.</p><button class="btn primary" data-go="#/body/new">Add first reading</button></div>` : `
  <div class="card"><div class="card-h"><h2>Latest · ${fmtDay(latest.date)}</h2>${prev ? `<span class="muted sm">vs ${fmtDay(prev.date)}</span>` : ''}</div>
    ${latest.physiqueType ? `<p class="muted sm">Physique type: <b>${esc(latest.physiqueType)}</b></p>` : ''}
    <div class="metrics">${fields.filter((x) => latest[x.key] != null).map((x) => `<button class="metric ${metric === x.key ? 'sel' : ''}" data-act="bdxMetric" data-k="${x.key}"><span>${esc(x.label)}${x.key === 'musclePct' ? ' %' : ''}</span><b>${fmtV(latest[x.key])}<small>${x.key === 'musclePct' ? '%' : x.unit}</small></b>${delta(latest[x.key], prev?.[x.key], x.key)}</button>`).join('')}</div>
    ${first && first !== latest ? `<p class="muted sm">Since first reading (${fmtDay(first.date)}): ${['weight', 'fatPct', 'muscleMass'].filter((k) => latest[k] != null && first[k] != null).map((k) => `${FIELD[k].label}${k === 'fatPct' ? ' %' : ''} ${delta(latest[k], first[k], k)}`).join(' · ')}</p>` : ''}
  </div>
  ${bodyMap(latest, prev, list)}
  <div class="card"><div class="card-h"><h2>${esc(f.label)}${f.unit ? ` (${f.unit})` : ''}</h2></div>
    <div class="chips scroll">${chipFields.map((x) => `<button class="chip ${metric === x.key ? 'sel' : ''}" data-act="bdxMetric" data-k="${x.key}">${esc(x.label)}</button>`).join('')}</div>
    ${pts.length ? lineChart(pts, { unit: f.unit, ariaLabel: f.label + ' over time' }) : '<div class="chart-empty">No values for this metric yet</div>'}
  </div>
  <div class="card"><div class="card-h"><h2>History</h2></div><div class="list">${list.map((r) => `<button class="li" data-go="#/body/${r.id}"><div><div class="li-t">${fmtDay(r.date)}</div><div class="li-s">${[r.weight != null ? r.weight + ' kg' : '', r.fatPct != null ? r.fatPct + '% fat' : '', r.muscleMass != null ? r.muscleMass + ' kg muscle' : ''].filter(Boolean).join(' · ')}</div></div>${icon('chev')}</button>`).join('')}</div></div>`}`;
}
on({ bdxMetric: (el) => { metric = el.dataset.k; render(); setTimeout(() => document.querySelector('.chart, .chart-empty')?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); } });

// ---------- form ----------
export const SHORTCUT_STEPS = `<ol class="steps">
  <li>Open the <b>Shortcuts</b> app → <b>+</b>. Name it <b>Boditrax → Overload</b>.</li>
  <li>Add the action <b>Select Photos</b>, tap its arrow and turn on <b>Select Multiple</b>.</li>
  <li>Add <b>Repeat with Each</b> (it uses the Photos automatically).</li>
  <li>Inside the repeat, add <b>Extract Text from Image</b> (it uses Repeat Item).</li>
  <li>After <b>End Repeat</b>, add <b>Combine Text</b>: tap <i>New Lines</i> and change it to <b>Custom</b>, then type <code>=== SCREEN ===</code></li>
  <li>Add <b>Copy to Clipboard</b>. Done. Optional: share → <b>Add to Home Screen</b>.</li></ol>`;

export function viewBodyForm(id) {
  const r = id && id !== 'new' ? state.boditrax.find((x) => x.id === id) : null;
  const last = latestBoditrax();
  const v = (k) => (r && r[k] != null ? r[k] : '');
  const field = (f) => `<label><span>${esc(f.label)}${f.unit ? ` <span class="muted">(${f.unit})</span>` : ''}${f.calc ? ' <span class="pill">auto</span>' : ''}</span><input type="text" inputmode="decimal" data-k="${f.key}" value="${v(f.key)}" placeholder="${f.calc ? 'calculated' : last && last[f.key] != null && !r ? 'last ' + last[f.key] : ''}"></label>`;
  if (!r) seen = new Set();
  const groupOpen = (g) => r && BODITRAX_FIELDS.some((f) => f.group === g && r[f.key] != null);
  return `<header class="page-head"><button class="iconbtn" data-back="#/body" aria-label="Back">${icon('back')}</button><h1>${r ? 'Edit reading' : 'New Boditrax reading'}</h1></header>
  ${r ? '' : `<div class="card import"><div class="card-h"><h2>${icon('camera')} Import from screenshots</h2></div>
    <p class="sm"><b>Screenshot these in the Virgin Active app:</b> Your Latest Scan (top, then scroll for the rest), then tap into <b>Muscle</b>, <b>Fat</b> and <b>Water</b>. Optional: <b>Physique Score</b> for your body type. The other detail screens repeat the main table, so skip them.</p>
    <button class="btn primary wide" data-act="bdxPick">${icon('camera')} Choose screenshots</button>
    <input type="file" id="bdx-files" accept="image/*" multiple hidden>
    <p class="hint">Pick them all at once from Photos. The app reads them on your phone; the first time it downloads its text reader (about 5 MB), so do that on Wi-Fi.</p>
    <details class="mt"><summary>Other ways: paste text or use the Shortcut</summary>
      <p class="sm"><b>Shortcut:</b> run <b>Boditrax → Overload</b>, pick the screenshots, then tap Paste results.</p>
      ${SHORTCUT_URL ? `<a class="btn ghost wide" href="${SHORTCUT_URL}" target="_blank" rel="noopener">${icon('plus')} Add the Shortcut to your iPhone</a>` : `<details class="inline"><summary>Set up the Shortcut (2 min, once)</summary>${SHORTCUT_STEPS}</details>`}
      <p class="sm mt"><b>One at a time:</b> open a screenshot in Photos, press and hold on the text → Select All → Copy, then Paste results.</p>
      <button class="btn ghost wide" data-act="bdxPaste">Paste results</button>
      <textarea id="bdx-raw" rows="3" class="mt" placeholder="…or press and hold here → Paste, then tap Read numbers"></textarea><button class="btn ghost wide mt" data-act="bdxParseBox">Read numbers</button>
    </details>
    <div id="bdx-status"></div>
    <p class="hint">Nothing is uploaded. The Change column is ignored; body fat %, muscle % and the water split are calculated. Cellular Integrity by body part is a diagram that can't be read reliably, so type those 7 numbers in by hand if you want them.</p></div>`}
  <div class="card form" id="bdx-form">
    <label>Date<input type="date" id="bdx-date" value="${r ? r.date : isoDate()}"></label>
    <div class="grid2">${BODITRAX_FIELDS.filter((f) => !f.group && (!f.legacy || (r && r[f.key] != null))).map(field).join('')}
      <label><span>Physique type</span><input type="text" id="bdx-ptype" value="${esc(r?.physiqueType || '')}" placeholder="e.g. Slim Muscular"></label></div>
    ${Object.entries(BODITRAX_GROUPS).map(([g, title]) => `<details data-group="${g}" ${groupOpen(g) ? 'open' : ''}><summary>${title}</summary><div class="grid2 ${g === 'cell' ? 'cellgrid' : ''}">${BODITRAX_FIELDS.filter((f) => f.group === g).map(field).join('')}</div></details>`).join('')}
    <label>Notes<input id="bdx-notes" value="${esc(r?.notes || '')}" placeholder="e.g. scanned after training, hydrated"></label>
  </div>
  <p class="hint">Fill in whatever you have — every field is optional. For consistent trends, scan at the same point each week (end of the Monday session).</p>
  <div class="row gap">${r ? `<button class="btn ghost danger-text" data-act="bdxDelete" data-id="${r.id}">Delete</button>` : ''}<button class="btn primary grow" data-act="bdxSave" data-id="${r ? r.id : ''}">Save reading</button></div>`;
}

const formVal = (k) => { const x = parseFloat((document.querySelector(`#bdx-form input[data-k="${k}"]`)?.value || '').replace(',', '.')); return Number.isNaN(x) ? undefined : x; };
function updateCalc() {
  const r = withBodyFat({ weight: formVal('weight'), fatMass: formVal('fatMass'), ffm: formVal('ffm'), muscleMass: formVal('muscleMass'), icwKg: formVal('icwKg'), ecwKg: formVal('ecwKg') });
  for (const k of ['fatPct', 'musclePct', 'ecwPct']) {
    const inp = document.querySelector(`#bdx-form input[data-k="${k}"]`);
    if (inp && r[k] != null) inp.value = r[k];
  }
}
document.addEventListener('input', (e) => {
  if (['weight', 'fatMass', 'ffm', 'muscleMass', 'icwKg', 'ecwKg'].includes(e.target.dataset?.k) && document.getElementById('bdx-form')) updateCalc();
});

const SCREEN_NAMES = { main: 'Latest Scan', muscle: 'Muscle', fat: 'Fat', water: 'Water', physique: 'Physique', cell: 'Cellular' };
let seen = new Set();
function fillFromText(text) {
  const { found, screens } = parseBoditraxScreens(text);
  const keys = Object.keys(found);
  if (!keys.length) { toast('No Boditrax numbers found in that text', 3500); return; }
  let n = 0;
  for (const k of keys) {
    if (k === 'physiqueType') { const p = document.getElementById('bdx-ptype'); if (p) { p.value = found[k]; p.classList.add('filled'); n++; } continue; }
    const inp = document.querySelector(`#bdx-form input[data-k="${k}"]`);
    if (inp) { inp.value = found[k]; inp.classList.add('filled'); n++; const d = inp.closest('details'); if (d) d.open = true; }
  }
  updateCalc();
  const d = parseDate(text);
  if (d && !Number.isNaN(d.getTime())) document.getElementById('bdx-date').value = isoDate(d);
  screens.forEach((s) => seen.add(s));
  const want = ['main', 'muscle', 'fat', 'water'];
  const missing = want.filter((s) => !seen.has(s)).map((s) => SCREEN_NAMES[s]);
  const st = document.getElementById('bdx-status');
  if (st) st.innerHTML = `<div class="coach">${icon('check')} Read: ${[...seen].map((s) => SCREEN_NAMES[s]).join(', ')}.${missing.length ? ` Still to paste: ${missing.join(', ')}.` : ' All the key screens are in.'} Check the green values, then save.</div>`;
  toast(`Filled ${n} value${n > 1 ? 's' : ''}`, 2500);
}

function ocrStatus(html) { const st = document.getElementById('bdx-status'); if (st) st.innerHTML = html; }
on({
  bdxPick: () => {
    const inp = document.getElementById('bdx-files');
    inp.value = '';
    inp.onchange = async () => {
      const files = [...inp.files];
      if (!files.length) return;
      const btn = document.querySelector('[data-act=bdxPick]'); if (btn) btn.disabled = true;
      try {
        const text = await readScreenshots(files, ({ step, i, n, pct }) => {
          const total = step === 'download' ? pct : (i + pct) / n;
          ocrStatus(`<div class="ocr"><div class="ocr-t">${step === 'download' ? 'Getting the text reader ready…' : `Reading screenshot ${i + 1} of ${n}…`}</div><div class="ocr-bar"><div style="width:${Math.round(total * 100)}%"></div></div></div>`);
        });
        ocrStatus('');
        fillFromText(text);
      } catch (e) {
        ocrStatus(`<div class="coach">${icon('x')} ${e.message === 'offline' ? "Couldn't download the text reader. Connect to the internet and try again, or use Paste below." : "Couldn't read those screenshots. Try again, or use Paste below."}</div>`);
      } finally { if (btn) btn.disabled = false; }
    };
    inp.click();
  },
  bdxPaste: async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (!t || !t.trim()) throw new Error('empty');
      fillFromText(t);
    } catch {
      const d = document.querySelector('.card.import details.mt'); if (d) d.open = true;
      document.getElementById('bdx-raw')?.focus();
      toast('Press and hold in the box → Paste', 3000);
    }
  },
  bdxParseBox: () => { fillFromText(document.getElementById('bdx-raw').value || ''); document.getElementById('bdx-raw').value = ''; },
  bdxSave: (el) => {
    const rec = { id: el.dataset.id || uid('b'), date: document.getElementById('bdx-date').value || isoDate(), notes: document.getElementById('bdx-notes').value.trim() };
    let n = 0;
    document.querySelectorAll('#bdx-form input[data-k]').forEach((i) => { const x = parseFloat(i.value.replace(',', '.')); if (!Number.isNaN(x)) { rec[i.dataset.k] = x; n++; } });
    const pt = document.getElementById('bdx-ptype').value.trim();
    if (pt) rec.physiqueType = pt;
    if (!n) return toast('Add at least one number');
    Object.assign(rec, withBodyFat(rec));
    const idx = state.boditrax.findIndex((x) => x.id === rec.id);
    if (idx >= 0) state.boditrax[idx] = rec; else state.boditrax.push(rec);
    seen = new Set();
    save(true); toast('Reading saved'); nav('#/body');
  },
  bdxDelete: (el) => confirmSheet('Delete reading?', 'This removes it from your trends.', 'Delete', () => { state.boditrax = state.boditrax.filter((x) => x.id !== el.dataset.id); save(true); nav('#/body'); }),
});

// ---------- Boditrax changes at a glance (Today screen) ----------
let changeBase = 'last';
const CHANGE_KEYS = ['score', 'weight', 'muscleMass', 'fatMass', 'fatPct', 'ffm', 'waterKg', 'visceral', 'bmr', 'metAge', 'cellular', 'bone', 'legScore'];
export function bodyChangeCard() {
  const list = state.boditrax.slice().sort((a, b) => b.date.localeCompare(a.date));
  if (list.length < 2) return '';
  const latest = list[0], base = changeBase === 'first' ? list[list.length - 1] : list[1];
  const rows = CHANGE_KEYS.filter((k) => latest[k] != null && base[k] != null && base[k] !== 0).map((k) => {
    const d = latest[k] - base[k], pct = (d / Math.abs(base[k])) * 100;
    const g = GOOD[k] || 0;
    const tone = Math.abs(d) < 1e-9 ? 'flat' : g === 0 ? 'neutral' : (d > 0) === (g > 0) ? 'better' : 'worse';
    return { k, d, pct, tone };
  });
  if (!rows.length) return '';
  const max = Math.max(5, ...rows.map((r) => Math.abs(r.pct)));
  const better = rows.filter((r) => r.tone === 'better').length, worse = rows.filter((r) => r.tone === 'worse').length;
  const unit = (k) => (k === 'fatPct' ? ' pts' : FIELD[k].unit && FIELD[k].unit !== '%' ? ' ' + FIELD[k].unit : '');
  const fmtD = (r) => `${r.d > 0 ? '+' : r.d < 0 ? '−' : '±'}${Math.abs(Math.round(r.d * 100) / 100)}${unit(r.k)}`;
  return `<div class="card"><div class="card-h"><h2>Body changes</h2><button class="linkbtn sm" data-go="#/body">Details</button></div>
    ${list.length > 2 ? `<div class="seg sm mb">${[['last', 'vs last scan'], ['first', 'vs first scan']].map(([v, l]) => `<button class="${changeBase === v ? 'sel' : ''}" data-act="bdxBase" data-v="${v}">${l}</button>`).join('')}</div>` : ''}
    <p class="muted sm">${fmtDay(base.date)} → ${fmtDay(latest.date)}</p>
    <div class="headline"><b class="good">${better} better</b><b class="bad">${worse} worse</b><span>${rows.length - better - worse} neutral or unchanged</span></div>
    <div class="dbars">${rows.map((r) => `<div class="dbar ${r.tone}"><span class="dbar-l">${esc(FIELD[r.k].label)}${r.k === 'fatPct' ? ' %' : ''}</span>
      <div class="dbar-track"><div class="dbar-mid"></div><div class="dbar-fill" style="${r.pct >= 0 ? 'left:50%' : `right:50%`};width:${(Math.abs(r.pct) / max) * 50}%"></div></div>
      <span class="dbar-v">${fmtD(r)}</span></div>`).join('')}</div>
    <p class="hint">Bars show the % change for each measurement. <span class="lg better">■</span> better <span class="lg worse">■</span> worse <span class="lg neutral">■</span> neither (e.g. weight, BMI). Values beside each bar are the actual change.</p></div>`;
}
on({ bdxBase: (el) => { changeBase = el.dataset.v; render(); } });
