// Food log: a running total of what you've eaten against your targets.
// Scan a packet's nutrition label (read on the phone), add basics from the built-in list (veg, herbs,
// spices, meat, staples), build cooked meals from several items, and quick-add your regulars.
import { state, save, uid } from './store.js';
import { FOOD_DB, FOOD_BY_ID } from './fooddb.js';
import { parseLabel, macroCheck } from './labelparse.js';
import { readLabel } from './ocr.js';
import { esc, on, render, nav, toast, icon, sheet, closeSheet, confirmSheet, actions } from './ui.js';

const r1 = (x) => Math.round(x * 10) / 10;
const num = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };
export const dkey = (d = new Date()) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const shift = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return dkey(d); };
let day = null; // null = today
const curDay = () => day || dkey();

const S = () => {
  state.foodLog ||= {}; state.myFoods ||= []; state.myMeals ||= []; state.foodUse ||= {}; state.foodPins ||= [];
  return state;
};

// ---------- foods ----------
export function macrosFor(per100, g) {
  const k = (g || 0) / 100;
  return { kcal: Math.round((per100.kcal || 0) * k), p: r1((per100.p || 0) * k), c: r1((per100.c || 0) * k), f: r1((per100.f || 0) * k) };
}
export function mealTotals(m) {
  const t = { kcal: 0, p: 0, c: 0, f: 0, g: 0 };
  for (const it of m.items) { const x = macrosFor(it.per100, it.g); t.kcal += x.kcal; t.p += x.p; t.c += x.c; t.f += x.f; t.g += it.g; }
  const n = Math.max(0.5, m.portions || 1);
  const per = { kcal: Math.round(t.kcal / n), p: r1(t.p / n), c: r1(t.c / n), f: r1(t.f / n) };
  return { total: { kcal: Math.round(t.kcal), p: r1(t.p), c: r1(t.c), f: r1(t.f), g: Math.round(t.g) }, per };
}
function getFood(ref) {
  const [type, id] = ref.split(':');
  if (type === 'db') { const f = FOOD_BY_ID[id]; return f && { ref, kind: 'food', name: f.name, per100: f, units: f.u, basis: /juice|milk|drink|beer|wine|coffee/i.test(f.name) ? 'ml' : 'g' }; }
  if (type === 'my') {
    const f = S().myFoods.find((x) => x.id === id); if (!f) return null;
    const units = [];
    if (f.serving?.g) units.push([f.serving.label || 'serving', f.serving.g]);
    if (f.pack?.g) units.push(['whole pack', f.pack.g]);
    return { ref, kind: 'food', name: f.name, per100: f.per100, units, basis: f.basis || 'g', my: f };
  }
  if (type === 'meal') { const m = S().myMeals.find((x) => x.id === id); return m && { ref, kind: 'meal', name: m.name, meal: m, per: mealTotals(m).per }; }
  return null;
}

// ---------- log ----------
const logOf = (k) => (S().foodLog[k] ||= []);
function addEntry(food, { g = null, portions = null } = {}, k = curDay(), quiet = false) {
  const macros = food.kind === 'meal'
    ? { kcal: Math.round(food.per.kcal * portions), p: r1(food.per.p * portions), c: r1(food.per.c * portions), f: r1(food.per.f * portions) }
    : macrosFor(food.per100, g);
  const e = { id: uid('e'), ref: food.ref, name: food.name, ...(g != null ? { g } : {}), ...(portions != null ? { portions } : {}), ...macros, t: Date.now() };
  logOf(k).push(e);
  const u = S().foodUse[food.ref] || { n: 0 };
  S().foodUse[food.ref] = { n: u.n + 1, last: Date.now(), ...(g != null ? { g } : {}), ...(portions != null ? { portions } : {}) };
  save();
  if (!quiet) toast(`Added ${food.name} · ${macros.kcal} kcal`);
  return e;
}
export function dayTotals(k = curDay()) {
  const t = { kcal: 0, p: 0, c: 0, f: 0 };
  for (const e of logOf(k)) { t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f; }
  return { kcal: Math.round(t.kcal), p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f) };
}
const amountText = (e) => (e.portions != null ? `${e.portions} portion${e.portions === 1 ? '' : 's'}` : `${Math.round(e.g)} ${getFood(e.ref)?.basis || 'g'}`);

function quickList() {
  const pins = S().foodPins;
  const use = S().foodUse;
  const refs = [...new Set([...pins, ...Object.keys(use).sort((a, b) => (use[b].n - use[a].n) || (use[b].last - use[a].last))])];
  return refs.map(getFood).filter(Boolean).slice(0, 10);
}
const lastAmt = (f) => {
  const u = S().foodUse[f.ref] || {};
  if (f.kind === 'meal') return { portions: u.portions || 1 };
  return { g: u.g || f.units?.[0]?.[1] || 100 };
};

// ---------- views ----------
function bar(label, val, tgt, unit = 'g') {
  const pct = tgt ? Math.min(100, (val / tgt) * 100) : 0;
  return `<div class="mbar"><div class="mbar-h"><span>${label}</span><b>${val}${unit}</b>${tgt ? `<em>/ ${tgt}${unit}</em>` : ''}</div><div class="mbar-t"><div class="${tgt && val > tgt * 1.05 ? 'over' : ''}" style="width:${pct}%"></div></div></div>`;
}

export function viewLog(goal) {
  S();
  const k = curDay(), today = dkey();
  const t = dayTotals(k);
  const list = logOf(k).slice().sort((a, b) => b.t - a.t);
  const q = quickList();
  const pins = S().foodPins.map(getFood).filter(Boolean);
  const yesterday = logOf(shift(k, -1));
  const label = k === today ? 'Today' : k === shift(today, -1) ? 'Yesterday' : new Date(k + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const left = goal ? goal.kcal - t.kcal : null;
  return `<div class="card">
    <div class="dnav"><button class="iconbtn" data-act="fdDay" data-n="-1" aria-label="Previous day">${icon('back')}</button><b>${label}</b><button class="iconbtn flip" data-act="fdDay" data-n="1" ${k >= today ? 'disabled' : ''} aria-label="Next day">${icon('back')}</button></div>
    <div class="kcalhead"><b>${t.kcal.toLocaleString('en-GB')}</b><span>kcal${goal ? ` of ${goal.kcal.toLocaleString('en-GB')}` : ''}</span>${left != null ? `<em class="${left < 0 ? 'bad' : ''}">${left >= 0 ? `${left.toLocaleString('en-GB')} left` : `${(-left).toLocaleString('en-GB')} over`}</em>` : ''}</div>
    <div class="mbar big"><div class="mbar-t"><div class="${goal && t.kcal > goal.kcal * 1.05 ? 'over' : ''}" style="width:${goal ? Math.min(100, (t.kcal / goal.kcal) * 100) : 0}%"></div></div></div>
    <div class="mbars">${bar('Protein', t.p, goal?.proteinG)}${bar('Carbs', t.c, goal?.carbG)}${bar('Fat', t.f, goal?.fatG)}</div>
    ${goal ? '' : '<p class="hint">Set up your numbers under Targets & plan to see what\'s left for the day.</p>'}
    <div class="fd-actions">
      <button class="btn primary" data-act="scanLabel" data-to="log">${icon('camera')} Scan label</button>
      <button class="btn" data-act="addFood" data-to="log">${icon('plus')} Add food</button>
      <button class="btn" data-go="#/meal/new">${icon('food')} Build a meal</button>
    </div>
  </div>
  ${q.length ? `<div class="card"><div class="card-h"><h2>Quick add</h2>${pins.length >= 2 ? `<button class="linkbtn sm" data-act="addUsual">Add all ★ (${pins.length})</button>` : ''}</div>
    <div class="qchips">${q.map((f) => { const a = lastAmt(f); const pinned = S().foodPins.includes(f.ref); return `<button class="qchip" data-act="quickAdd" data-ref="${esc(f.ref)}">${pinned ? '<i>★</i>' : ''}<span>${esc(f.name)}</span><small>${a.portions != null ? `${a.portions} portion${a.portions === 1 ? '' : 's'}` : `${a.g} ${f.basis}`}</small></button>`; }).join('')}</div>
    <p class="hint">One tap adds your usual amount. Star your daily regulars (tap an item in your log) to keep them at the front.</p></div>` : ''}
  <div class="card"><div class="card-h"><h2>${list.length ? `${list.length} item${list.length > 1 ? 's' : ''}` : 'Nothing logged yet'}</h2>${!list.length && yesterday.length ? `<button class="linkbtn sm" data-act="copyDay">Copy ${k === today ? 'yesterday' : 'previous day'} (${yesterday.length})</button>` : ''}</div>
    ${list.length ? `<div class="list">${list.map((e) => `<button class="li" data-act="editEntry" data-id="${e.id}"><div><div class="li-t">${S().foodPins.includes(e.ref) ? '★ ' : ''}${esc(e.name)}</div><div class="li-s">${amountText(e)} · P ${Math.round(e.p)} · C ${Math.round(e.c)} · F ${Math.round(e.f)}</div></div><b class="kc">${e.kcal}</b></button>`).join('')}</div>`
      : '<p class="muted sm">Scan a packet, add a basic like carrots or rice, or build a meal you\'ve cooked.</p>'}
  </div>
  <button class="btn ghost wide" data-go="#/myfoods">Your saved foods & meals</button>`;
}

// ---------- search & amount ----------
let pickMode = 'log';
function searchSheet(mode) {
  pickMode = mode;
  sheet(`<h3>${mode === 'meal' ? 'Add an ingredient' : 'Add food'}</h3>
    <input id="fs-q" type="search" data-on="fsQ" placeholder="Search: carrot, chicken, coriander, your foods…" autocomplete="off">
    <div class="row gap mt"><button class="btn ghost grow sm" data-act="scanLabel" data-to="${mode}">${icon('camera')} Scan label</button><button class="btn ghost grow sm" data-act="manualFood" data-to="${mode}">${icon('edit')} Type in a label</button></div>
    <div id="fs-res" class="fs-res">${results('')}</div>`, { tall: true });
}
function results(q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (name) => words.every((w) => name.toLowerCase().includes(w));
  const row = (ref, name, sub) => `<button class="li" data-act="pickFood" data-ref="${esc(ref)}"><div><div class="li-t">${esc(name)}</div><div class="li-s">${sub}</div></div>${icon('plus')}</button>`;
  const per = (v, b = 'g') => `${Math.round(v.kcal)} kcal · P ${r1(v.p || 0)} per 100 ${b}`;
  const meals = pickMode === 'meal' ? [] : S().myMeals.filter((m) => hit(m.name));
  const mine = S().myFoods.filter((f) => hit(f.name));
  const basics = words.length ? FOOD_DB.filter((f) => hit(f.name)) : [];
  let h = '';
  if (meals.length) h += `<div class="grp">Your meals</div><div class="list">${meals.map((m) => row('meal:' + m.id, m.name, `${mealTotals(m).per.kcal} kcal a portion`)).join('')}</div>`;
  if (mine.length) h += `<div class="grp">Your foods</div><div class="list">${mine.map((f) => row('my:' + f.id, f.name, per(f.per100, f.basis))).join('')}</div>`;
  if (basics.length) h += `<div class="grp">Basics</div><div class="list">${basics.slice(0, 40).map((f) => row('db:' + f.id, f.name, per(f))).join('')}</div>`;
  if (!words.length) h += `<p class="hint">Type to search ${FOOD_DB.length} basics: fresh veg, fruit, herbs, spices, meat, fish, dairy, rice, pasta, oils and sauces.</p>`;
  else if (!h) h = `<p class="muted sm">Nothing called “${esc(q)}”. Scan its label or type it in.</p>`;
  return h;
}

let amt = null; // { food, g, portions, entryId, mode }
function amountSheet(food, mode, entry = null) {
  const a = entry ? { g: entry.g ?? null, portions: entry.portions ?? null } : lastAmt(food);
  amt = { food, mode, entryId: entry?.id || null, g: a.g ?? null, portions: a.portions ?? (food.kind === 'meal' ? 1 : null) };
  if (food.kind === 'food' && amt.g == null) amt.g = 100;
  const pinned = S().foodPins.includes(food.ref);
  const isMeal = food.kind === 'meal';
  const chips = isMeal
    ? [0.5, 1, 1.5, 2].map((p) => `<button class="chip" data-act="amtSet" data-p="${p}">${p}</button>`).join('')
    : [...(food.units || []), ['100 ' + food.basis, 100]].map(([l, g]) => `<button class="chip" data-act="amtSet" data-g="${g}">${esc(l)}${l.startsWith('100 ') ? '' : ` · ${g} ${food.basis}`}</button>`).join('');
  sheet(`<h3>${esc(food.name)}</h3>
    <p class="muted sm">${isMeal ? `${food.per.kcal} kcal · P ${food.per.p} · C ${food.per.c} · F ${food.per.f} per portion` : `${Math.round(food.per100.kcal)} kcal · P ${r1(food.per100.p || 0)} · C ${r1(food.per100.c || 0)} · F ${r1(food.per100.f || 0)} per 100 ${food.basis}`}</p>
    <label>${isMeal ? 'Portions' : `Amount (${food.basis})`}<input id="amt-v" type="text" inputmode="decimal" data-on="amtIn" value="${isMeal ? amt.portions : amt.g}"></label>
    <div class="chips">${chips}</div>
    <div class="amt-prev" id="amt-prev">${amtPreview()}</div>
    ${mode === 'log' ? `<label class="toggle"><input type="checkbox" id="amt-pin" ${pinned ? 'checked' : ''}><span><b>★ Daily regular</b> — keep at the front of Quick add, and add with “Add all ★”.</span></label>` : ''}
    <div class="row gap mt">${entry ? `<button class="btn ghost danger-text" data-act="amtDel">${icon('trash')} Remove</button>` : ''}<button class="btn primary grow" data-act="amtOk">${entry ? 'Save' : mode === 'meal' ? 'Add to meal' : 'Add'}</button></div>`);
  setTimeout(() => { const el = document.getElementById('amt-v'); if (el && !entry) { el.focus(); el.select(); } }, 250);
}
function amtPreview() {
  const { food } = amt;
  const m = food.kind === 'meal'
    ? { kcal: Math.round(food.per.kcal * (amt.portions || 0)), p: r1(food.per.p * (amt.portions || 0)), c: r1(food.per.c * (amt.portions || 0)), f: r1(food.per.f * (amt.portions || 0)) }
    : macrosFor(food.per100, amt.g || 0);
  return `<b>${m.kcal} kcal</b><span>P ${m.p}g</span><span>C ${m.c}g</span><span>F ${m.f}g</span>`;
}

// ---------- scanning ----------
let scanTo = 'log';
function fileInput() {
  let el = document.getElementById('lbl-file');
  if (!el) {
    el = document.createElement('input');
    el.type = 'file'; el.accept = 'image/*'; el.id = 'lbl-file'; el.hidden = true;
    document.body.appendChild(el);
    el.addEventListener('change', () => { const f = el.files && el.files[0]; if (f) scanFile(f); });
  }
  return el;
}
async function scanFile(file) {
  sheet(`<h3>${icon('camera')} Reading the label</h3><p class="muted" id="lbl-prog">Getting ready…</p><div class="ocr"><div class="ocr-bar"><div id="lbl-bar" style="width:4%"></div></div></div><p class="hint">It's read on your phone; the photo isn't uploaded anywhere. The first scan downloads the reader (about 5 MB), after that it works offline.</p>`);
  const prog = (p) => {
    const t = document.getElementById('lbl-prog'), b = document.getElementById('lbl-bar');
    if (!t) return;
    if (p.step === 'download') { t.textContent = 'Downloading the reader (first time only)…'; if (b) b.style.width = Math.round(5 + (p.pct || 0) * 25) + '%'; }
    else { t.textContent = p.pass === 2 ? 'Taking a second look…' : 'Reading the numbers…'; if (b) b.style.width = Math.round((p.pass === 2 ? 65 : 30) + (p.pct || 0) * 35) + '%'; }
  };
  try {
    const r = await readLabel(file, parseLabel, prog);
    labelForm(r);
  } catch (err) {
    labelForm(null, err && err.message === 'offline' ? "Couldn't download the reader — you seem to be offline. Type the numbers in, or try again with signal." : "Couldn't read that photo. Type the numbers in from the packet.");
  }
}

let lf = null;
function labelForm(parsed, msg = '', existing = null) {
  const v = existing ? existing.per100 : parsed?.per100 || {};
  lf = {
    id: existing?.id || null,
    name: existing?.name || '',
    basis: existing?.basis || parsed?.basis || 'g',
    per100: { kcal: v.kcal ?? null, p: v.p ?? null, c: v.c ?? null, f: v.f ?? null, sugar: v.sugar ?? null, sat: v.sat ?? null, fibre: v.fibre ?? null, salt: v.salt ?? null },
    serving: existing?.serving?.g ?? parsed?.serving?.g ?? null,
    servingLabel: existing?.serving?.label || parsed?.serving?.label || 'serving',
    pack: existing?.pack?.g ?? null,
    g: parsed?.serving?.g || null,
    edit: !!existing,
  };
  const fld = (k, label, step = 'decimal') => `<label>${label}<input type="text" inputmode="${step}" data-on="lfIn" data-k="${k}" value="${lf.per100[k] ?? ''}" placeholder="–"></label>`;
  const warn = parsed?.warnings?.filter((w) => !/add up/.test(w)) || [];
  sheet(`<h3>${existing ? 'Edit food' : parsed ? 'Check the numbers' : 'Type in a label'}</h3>
    ${msg ? `<div class="coach">${icon('sparkle')} ${esc(msg)}</div>` : parsed ? `<p class="muted sm">Read ${parsed.found}/4 main values. Check them against the packet before saving.</p>` : ''}
    ${warn.map((w) => `<p class="hint">${esc(w)}</p>`).join('')}
    <div class="form">
      <label>Name<input id="lf-name" data-on="lfName" value="${esc(lf.name)}" placeholder="e.g. Tesco chicken tikka masala" autocomplete="off"></label>
      <div class="row gap"><span class="grow muted sm">Values per 100</span><div class="seg sm">${['g', 'ml'].map((b) => `<button class="${lf.basis === b ? 'sel' : ''}" data-act="lfBasis" data-b="${b}">${b}</button>`).join('')}</div></div>
      <div class="grid2">${fld('kcal', 'Calories (kcal)', 'numeric')}${fld('p', 'Protein (g)')}${fld('c', 'Carbohydrate (g)')}${fld('f', 'Fat (g)')}</div>
      <div id="lf-check">${checkLine()}</div>
      <details class="acc sm"><summary>Sugars, saturates, fibre, salt</summary><div class="grid2 mt">${fld('sugar', 'of which sugars (g)')}${fld('sat', 'of which saturates (g)')}${fld('fibre', 'Fibre (g)')}${fld('salt', 'Salt (g)')}</div></details>
      <div class="grid2"><label>Serving size (${lf.basis})<input type="text" inputmode="decimal" data-on="lfNum" data-k="serving" value="${lf.serving ?? ''}" placeholder="optional"></label><label>Pack size (${lf.basis})<input type="text" inputmode="decimal" data-on="lfNum" data-k="pack" value="${lf.pack ?? ''}" placeholder="optional"></label></div>
      ${existing ? '' : `<div class="grp">How much did you have?</div>
      <label>Amount (${lf.basis})<input id="lf-g" type="text" inputmode="decimal" data-on="lfNum" data-k="g" value="${lf.g ?? ''}" placeholder="e.g. 150"></label>
      <div class="chips" id="lf-chips">${lfChips()}</div>
      <div class="amt-prev" id="lf-prev">${lfPreview()}</div>`}
    </div>
    <div class="row gap mt">${existing ? '' : `<button class="btn ghost" data-act="lfSave" data-add="0">Save only</button>`}<button class="btn primary grow" data-act="lfSave" data-add="${existing ? 0 : 1}">${existing ? 'Save' : scanTo === 'meal' ? 'Save & add to meal' : 'Save & add'}</button></div>
    <p class="hint">Saved to your foods, so next time it's in search and Quick add — no need to scan again.</p>`, { tall: true });
}
function checkLine() {
  const c = macroCheck(lf.per100);
  if (!c) return '';
  return `<p class="check ${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : '!'} Macros make ${c.est} kcal vs ${lf.per100.kcal} on the label${c.ok ? '' : ' — double-check the numbers'}</p>`;
}
function lfChips() {
  const out = [];
  if (lf.serving) out.push([`${lf.servingLabel} · ${lf.serving} ${lf.basis}`, lf.serving]);
  if (lf.pack) out.push([`whole pack · ${lf.pack} ${lf.basis}`, lf.pack]);
  out.push([`100 ${lf.basis}`, 100]);
  return out.map(([l, g]) => `<button class="chip" data-act="lfAmt" data-g="${g}">${esc(l)}</button>`).join('');
}
function lfPreview() {
  if (!lf.g || lf.per100.kcal == null) return '<span class="muted">Enter an amount to see what you had</span>';
  const m = macrosFor(lf.per100, lf.g);
  return `<b>${m.kcal} kcal</b><span>P ${m.p}g</span><span>C ${m.c}g</span><span>F ${m.f}g</span>`;
}
function saveLabelFood() {
  const name = lf.name.trim();
  if (!name) { toast('Give it a name so you can find it again'); document.getElementById('lf-name')?.focus(); return null; }
  const v = { ...lf.per100 };
  if (v.kcal == null && v.p != null && v.c != null && v.f != null) v.kcal = Math.round(4 * v.p + 4 * v.c + 9 * v.f);
  if (v.kcal == null) { toast('Add the calories (kcal) per 100 ' + lf.basis); return null; }
  for (const k of ['p', 'c', 'f']) if (v[k] == null) v[k] = 0;
  const rec = { name, basis: lf.basis, per100: v, serving: lf.serving ? { g: lf.serving, label: lf.servingLabel } : null, pack: lf.pack ? { g: lf.pack } : null };
  const list = S().myFoods;
  let f = lf.id ? list.find((x) => x.id === lf.id) : list.find((x) => x.name.toLowerCase() === name.toLowerCase());
  if (f) Object.assign(f, rec); else { f = { id: uid('f'), created: Date.now(), ...rec }; list.push(f); }
  save();
  return getFood('my:' + f.id);
}

// ---------- meal builder ----------
function draft(id) {
  const st = S();
  if (id && id !== 'new') {
    if (!st.mealDraft || st.mealDraft.editing !== id) {
      const m = st.myMeals.find((x) => x.id === id);
      if (m) st.mealDraft = { editing: id, name: m.name, portions: m.portions, items: m.items.map((x) => ({ ...x })) };
    }
  } else if (!st.mealDraft || st.mealDraft.editing) st.mealDraft = { editing: null, name: '', portions: 1, items: [] };
  return st.mealDraft;
}
export function viewMeal(id) {
  const d = draft(id);
  const tot = mealTotals(d);
  return `<header class="page-head"><button class="iconbtn" data-back="#/food" aria-label="Back">${icon('back')}</button><h1 class="h-sm">${d.editing ? 'Edit meal' : 'Build a meal'}</h1></header>
  <p class="muted sm">For anything you cook: add each ingredient with how much went in (scan the packets, pick basics like onion, garlic or coriander), then say how many portions it makes.</p>
  <div class="card"><label>Meal name<input data-on="mdName" value="${esc(d.name)}" placeholder="e.g. Chicken curry, batch of 4" autocomplete="off"></label></div>
  <div class="card"><div class="card-h"><h2>Ingredients</h2><span class="muted sm">${d.items.length ? `${tot.total.g} g in total` : ''}</span></div>
    ${d.items.length ? `<div class="mitems">${d.items.map((it, j) => { const m = macrosFor(it.per100, it.g); return `<div class="mitem"><div class="grow"><div class="li-t">${esc(it.name)}</div><div class="li-s" id="md-k-${j}">${m.kcal} kcal · P ${m.p}</div></div><label class="mg"><input type="text" inputmode="decimal" data-on="mdG" data-j="${j}" value="${it.g}"><span>${it.basis || 'g'}</span></label><button class="iconbtn" data-act="mdDel" data-j="${j}" aria-label="Remove">${icon('x')}</button></div>`; }).join('')}</div>` : '<p class="muted sm">No ingredients yet.</p>'}
    <div class="row gap mt"><button class="btn grow" data-act="scanLabel" data-to="meal">${icon('camera')} Scan label</button><button class="btn grow" data-act="addFood" data-to="meal">${icon('plus')} Add ingredient</button></div>
  </div>
  <div class="card"><div class="row gap"><span class="grow"><b>Makes</b></span><button class="step sm" data-act="mdPort" data-n="-1" aria-label="Fewer portions">${icon('minus')}</button><b class="port">${d.portions}</b><button class="step sm" data-act="mdPort" data-n="1" aria-label="More portions">${icon('plus')}</button><span>portion${d.portions === 1 ? '' : 's'}</span></div>
    <div class="mtot" id="md-tot">${mdTot(tot)}</div>
  </div>
  <div class="row gap"><button class="btn ghost grow" data-act="mdSave" data-log="0">Save meal</button><button class="btn primary grow" data-act="mdSave" data-log="1">Save & log a portion</button></div>`;
}
// update numbers in place (no re-render, so a tap that blurs the field still lands)
function mdRefresh(j) {
  const d = S().mealDraft; const it = d.items[j];
  const m = macrosFor(it.per100, it.g);
  const k = document.getElementById('md-k-' + j); if (k) k.textContent = `${m.kcal} kcal · P ${m.p}`;
  const t = document.getElementById('md-tot'); if (t) t.innerHTML = mdTot(mealTotals(d));
}
const mdTot = (tot) => `<div><span>Per portion</span><b>${tot.per.kcal} kcal</b><em>P ${tot.per.p}g · C ${tot.per.c}g · F ${tot.per.f}g</em></div><div><span>Whole dish</span><b>${tot.total.kcal} kcal</b><em>P ${tot.total.p}g · C ${tot.total.c}g · F ${tot.total.f}g</em></div>`;
function addToMeal(food, g) {
  const d = S().mealDraft || draft('new');
  d.items.push({ ref: food.ref, name: food.name, g, basis: food.basis, per100: { kcal: food.per100.kcal, p: food.per100.p || 0, c: food.per100.c || 0, f: food.per100.f || 0 } });
  save();
}

// ---------- saved foods ----------
export function viewMyFoods() {
  const st = S();
  const pin = (ref) => `<button class="iconbtn star ${st.foodPins.includes(ref) ? 'on' : ''}" data-act="pinRef" data-ref="${esc(ref)}" aria-label="Daily regular">★</button>`;
  return `<header class="page-head"><button class="iconbtn" data-back="#/food" aria-label="Back">${icon('back')}</button><h1 class="h-sm">Saved foods & meals</h1></header>
  <p class="muted sm">★ = daily regular: always at the front of Quick add, and “Add all ★” logs them in one go.</p>
  <div class="card"><div class="card-h"><h2>Meals</h2><button class="linkbtn sm" data-go="#/meal/new">${icon('plus')} New</button></div>
    ${st.myMeals.length ? `<div class="list">${st.myMeals.map((m) => `<div class="li"><button class="grow tl" data-go="#/meal/${m.id}"><div class="li-t">${esc(m.name)}</div><div class="li-s">${mealTotals(m).per.kcal} kcal a portion · makes ${m.portions}</div></button>${pin('meal:' + m.id)}<button class="iconbtn" data-act="delMy" data-ref="meal:${m.id}" aria-label="Delete">${icon('trash')}</button></div>`).join('')}</div>` : '<p class="muted sm">Meals you build are saved here.</p>'}</div>
  <div class="card"><div class="card-h"><h2>Foods</h2><button class="linkbtn sm" data-act="manualFood" data-to="log">${icon('plus')} New</button></div>
    ${st.myFoods.length ? `<div class="list">${st.myFoods.map((f) => `<div class="li"><button class="grow tl" data-act="editMy" data-id="${f.id}"><div class="li-t">${esc(f.name)}</div><div class="li-s">${Math.round(f.per100.kcal)} kcal · P ${r1(f.per100.p)} per 100 ${f.basis}</div></button>${pin('my:' + f.id)}<button class="iconbtn" data-act="delMy" data-ref="my:${f.id}" aria-label="Delete">${icon('trash')}</button></div>`).join('')}</div>` : '<p class="muted sm">Every label you scan is saved here.</p>'}</div>`;
}

// ---------- actions ----------
on({
  fdDay: (el) => { const n = +el.dataset.n; const k = shift(curDay(), n); day = k >= dkey() ? null : k; render(); },
  scanLabel: (el) => { scanTo = el.dataset.to || 'log'; const i = fileInput(); i.value = ''; i.click(); },
  manualFood: (el) => { scanTo = el.dataset.to || 'log'; labelForm(null); },
  addFood: (el) => searchSheet(el.dataset.to || 'log'),
  // 'input' only: a 'change' fires when a tap on a result blurs the box, and re-rendering then would swallow the tap
  fsQ: (el, e) => { if (e?.type === 'change') return; const r = document.getElementById('fs-res'); if (r) r.innerHTML = results(el.value); },
  pickFood: (el) => { const f = getFood(el.dataset.ref); if (f) amountSheet(f, pickMode); },
  amtSet: (el) => {
    if (el.dataset.p) amt.portions = +el.dataset.p; else amt.g = +el.dataset.g;
    const v = document.getElementById('amt-v'); if (v) v.value = el.dataset.p || el.dataset.g;
    document.getElementById('amt-prev').innerHTML = amtPreview();
  },
  amtIn: (el) => { const x = num(el.value); if (amt.food.kind === 'meal') amt.portions = x; else amt.g = x; document.getElementById('amt-prev').innerHTML = amtPreview(); },
  amtOk: () => {
    const { food, mode, entryId } = amt;
    const isMeal = food.kind === 'meal';
    const q = isMeal ? amt.portions : amt.g;
    if (!q || q <= 0) return toast(isMeal ? 'How many portions?' : 'How much did you have?');
    const pin = document.getElementById('amt-pin');
    if (pin) { const p = S().foodPins; const has = p.includes(food.ref); if (pin.checked && !has) p.push(food.ref); if (!pin.checked && has) p.splice(p.indexOf(food.ref), 1); }
    if (mode === 'meal') { addToMeal(food, q); closeSheet(); render(); toast(`Added ${food.name}`); return; }
    if (entryId) {
      const list = logOf(curDay()); const i = list.findIndex((e) => e.id === entryId);
      if (i >= 0) { const old = list[i]; list.splice(i, 1); const e = addEntry(food, isMeal ? { portions: q } : { g: q }, curDay(), true); e.t = old.t; }
      toast('Updated');
    } else addEntry(food, isMeal ? { portions: q } : { g: q });
    save(); closeSheet(); render();
  },
  amtDel: () => { const list = logOf(curDay()); const i = list.findIndex((e) => e.id === amt.entryId); if (i >= 0) list.splice(i, 1); save(); closeSheet(); render(); toast('Removed'); },
  editEntry: (el) => {
    const e = logOf(curDay()).find((x) => x.id === el.dataset.id); if (!e) return;
    const f = getFood(e.ref);
    if (!f) return confirmSheet(e.name, `${e.kcal} kcal. The saved food behind this entry was deleted, so it can only be removed.`, 'Remove', () => { const l = logOf(curDay()); l.splice(l.indexOf(e), 1); save(); render(); });
    amountSheet(f, 'log', e);
  },
  quickAdd: (el) => { const f = getFood(el.dataset.ref); if (!f) return; addEntry(f, lastAmt(f)); render(); },
  addUsual: () => { const fs = S().foodPins.map(getFood).filter(Boolean); fs.forEach((f) => addEntry(f, lastAmt(f), curDay(), true)); save(); render(); toast(`Added ${fs.length} regulars`); },
  copyDay: () => { const from = logOf(shift(curDay(), -1)); const to = logOf(curDay()); for (const e of from) to.push({ ...e, id: uid('e'), t: Date.now() }); save(); render(); toast(`Copied ${from.length} items`); },
  lfName: (el) => { lf.name = el.value; },
  lfBasis: (el) => { lf.basis = el.dataset.b; document.querySelectorAll('[data-act=lfBasis]').forEach((b) => b.classList.toggle('sel', b.dataset.b === lf.basis)); },
  lfIn: (el) => { lf.per100[el.dataset.k] = num(el.value); const c = document.getElementById('lf-check'); if (c) c.innerHTML = checkLine(); const p = document.getElementById('lf-prev'); if (p) p.innerHTML = lfPreview(); },
  lfNum: (el, e) => {
    lf[el.dataset.k] = num(el.value);
    if (el.dataset.k !== 'g' && e?.type !== 'change') { const ch = document.getElementById('lf-chips'); if (ch) ch.innerHTML = lfChips(); }
    const p = document.getElementById('lf-prev'); if (p) p.innerHTML = lfPreview();
  },
  lfAmt: (el) => { lf.g = +el.dataset.g; const i = document.getElementById('lf-g'); if (i) i.value = lf.g; document.getElementById('lf-prev').innerHTML = lfPreview(); },
  lfSave: (el) => {
    const add = el.dataset.add === '1';
    if (add && (!lf.g || lf.g <= 0)) { toast('How much did you have?'); document.getElementById('lf-g')?.focus(); return; }
    const food = saveLabelFood(); if (!food) return;
    if (add) { if (scanTo === 'meal') { addToMeal(food, lf.g); toast(`Added ${food.name} to the meal`); } else addEntry(food, { g: lf.g }); }
    else toast(lf.edit ? 'Saved' : `Saved ${food.name} to your foods`);
    save(); closeSheet(); render();
  },
  editMy: (el) => { const f = S().myFoods.find((x) => x.id === el.dataset.id); if (f) labelForm(null, '', f); },
  delMy: (el) => {
    const [type, id] = el.dataset.ref.split(':');
    const st = S(); const list = type === 'meal' ? st.myMeals : st.myFoods; const it = list.find((x) => x.id === id);
    if (!it) return;
    confirmSheet(`Delete ${it.name}?`, 'It goes from search and Quick add. Days you already logged keep their numbers.', 'Delete', () => {
      list.splice(list.indexOf(it), 1); st.foodPins = st.foodPins.filter((r) => r !== el.dataset.ref); delete st.foodUse[el.dataset.ref]; save(); render();
    });
  },
  pinRef: (el) => { const p = S().foodPins; const r = el.dataset.ref; const i = p.indexOf(r); if (i >= 0) p.splice(i, 1); else p.push(r); save(); render(); },
  mdName: (el) => { S().mealDraft.name = el.value; save(); },
  mdG: (el) => { const d = S().mealDraft; const x = num(el.value); if (x != null && x >= 0) { d.items[+el.dataset.j].g = x; save(); mdRefresh(+el.dataset.j); } },
  mdDel: (el) => { S().mealDraft.items.splice(+el.dataset.j, 1); save(); render(); },
  mdPort: (el) => { const d = S().mealDraft; d.portions = Math.max(1, Math.min(20, d.portions + +el.dataset.n)); save(); render(); },
  mdSave: (el) => {
    const st = S(); const d = st.mealDraft;
    if (!d.items.length) return toast('Add at least one ingredient');
    if (!d.name.trim()) { toast('Give the meal a name'); document.querySelector('[data-on=mdName]')?.focus(); return; }
    let m = d.editing ? st.myMeals.find((x) => x.id === d.editing) : null;
    const rec = { name: d.name.trim(), portions: d.portions, items: d.items };
    if (m) Object.assign(m, rec); else { m = { id: uid('m'), created: Date.now(), ...rec }; st.myMeals.push(m); }
    st.mealDraft = null; save();
    nav('#/food');
    if (el.dataset.log === '1') setTimeout(() => amountSheet(getFood('meal:' + m.id), 'log'), 150);
    else toast(`Saved ${m.name}`);
  },
});
