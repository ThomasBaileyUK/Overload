// Active workout: fast set logging, suggestions, rest timer, voice, swaps.
import { state, save, getEx, getRoutine, historyFor, variantsOf, uid, boditraxDue, setExSetting, todaysPlan } from './store.js';
import { suggest, warmups, fmtE, avgEffort, afterSet, rirPlan, fmtAim, FAIL_TOL } from './progression.js';
import { parseSet, speechSupported, listen } from './voice.js';
import { navReplace, esc, wLabel, dispW, toKg, stepWeight, dispStep, fmtEffort, effortClass, clock, icon, on, render, nav, sheet, closeSheet, updateSheet, toast, confirmSheet, unlockAudio, beep, units, actions } from './ui.js';
import { EQUIP } from './data.js';
import { openPicker } from './picker.js';
import { openBoditraxPrompt } from './body.js';

function makeEntry(exId, sets) {
  const ex = getEx(exId);
  const sug = suggest(ex, historyFor(exId), { planned: sets });
  let w = sug.plan ? sug.plan[0].w : sug.weight;
  if (w == null) {
    // first time on this variant: borrow the last weight used on a sibling variant as a starting guess
    const sib = variantsOf(ex.mv).filter((v) => v.id !== exId && v.eq === ex.eq).map((v) => historyFor(v.id)[0]).filter(Boolean)[0];
    w = sib ? sib.sets[0].w : ex.eq === 'BB' ? 20 : 0;
  }
  return { exId, planned: sets, extra: 0, target: sug.target, sug, plan: sug.plan, sets: [], draftW: w, draftR: sug.target, pending: null, tip: null, note: '' };
}

export function startWorkout(routineId, { express = false, ease = false } = {}) {
  const r = getRoutine(routineId);
  if (!r) return;
  let items = r.items;
  if (express) items = items.slice(0, 5).map((i) => ({ ...i, sets: Math.min(i.sets, 3) }));
  if (ease) items = items.map((i) => ({ ...i, sets: Math.max(1, i.sets - 1) }));
  state.active = { id: uid('s'), routineId, name: r.name + (express ? ' (express)' : '') + (ease ? ' (ease-in)' : ''), start: Date.now(), entries: items.map((i) => makeEntry(i.exId, i.sets)), cur: 0, rest: null, express, ease };
  save(true);
  nav('#/workout');
}

export function startEmpty() {
  state.active = { id: uid('s'), routineId: null, name: 'Freestyle workout', start: Date.now(), entries: [], cur: 0, rest: null };
  save(true);
  nav('#/workout');
}

const A = () => state.active;

// Planned reps left in the tank for set k of an entry. Sets added after the plan (the auto-added
// to-failure set, or any extra you log) aim for failure.
export function rirFor(e, k) {
  const ex = getEx(e.exId);
  const base = e.planned - (e.extra || 0);
  if (k >= base) return 0;
  return rirPlan(base, ex?.lastFail !== false)[k] ?? 0;
}

// ---------- rendering ----------
export function viewWorkout() {
  const a = A();
  if (!a) return `<div class="empty"><p>No workout in progress.</p><button class="btn primary" data-go="#/today">Back to Today</button></div>`;
  const elapsed = Date.now() - a.start;
  const done = a.entries.reduce((n, e) => n + e.sets.length, 0), total = a.entries.reduce((n, e) => n + Math.max(e.planned, e.sets.length), 0);
  return `
  <header class="wk-head">
    <div><div class="eyebrow">Workout · <span id="wk-elapsed">${clock(elapsed / 1000)}</span></div><h1>${esc(a.name)}</h1></div>
    <button class="btn primary sm" data-act="finishWorkout">Finish</button>
  </header>
  <div class="progressbar"><div style="width:${total ? (done / total) * 100 : 0}%"></div></div>
  <div class="entries">${a.entries.map((e, i) => entryCard(e, i, i === a.cur)).join('')}</div>
  <div class="wk-actions">
    <button class="btn ghost" data-act="addExercise">${icon('plus')} Add exercise</button>
    <button class="btn ghost danger-text" data-act="discardWorkout">Discard</button>
  </div>`;
}

function entryCard(e, i, open) {
  const ex = getEx(e.exId);
  const doneAll = e.sets.length >= e.planned;
  const head = `<button class="entry-head" data-act="openEntry" data-i="${i}">
      <div class="entry-title"><span class="entry-n ${doneAll ? 'done' : ''}">${doneAll ? icon('check') : i + 1}</span>
      <div><div class="entry-name">${esc(ex.name)}${ex.uni ? ' <span class="pill">each side</span>' : ''}</div><div class="entry-sub">${EQUIP[ex.eq]?.brand ? EQUIP[ex.eq].brand + ' · ' : ''}${e.sets.length}/${e.planned} sets${e.sets.length ? ' · ' + e.sets.map((s) => s.reps).join(', ') + ' reps' : ''}</div></div></div>
      ${open ? '' : icon('chev')}</button>`;
  if (!open) return `<section class="entry">${head}</section>`;
  const s = e.sug;
  const last = s.last ? `Last${s.gapDays > 1 ? ` (${s.gapDays} days ago)` : ''}: ${setsSummary(s.last.sets)} <span class="eff ${effortClass(Math.round(s.last.avg))}">avg ${fmtE(s.last.avg)}</span>` : 'No history on this machine yet';
  const lastNotes = s.last ? [s.last.note ? esc(s.last.note) : '', ...s.last.sets.map((x, k) => (x.note ? `Set ${k + 1}: ${esc(x.note)}` : ''))].filter(Boolean) : [];
  const planW = e.plan && e.plan.length > 1 && new Set(e.plan.map((p) => p.w)).size > 1 ? e.plan.map((p) => dispW(p.w)).join(' → ') + ' ' + units() : '';
  const tone = { increase: 't-up', decrease: 't-down', 'add-rep': 't-rep', repeat: 't-same', start: 't-start', comeback: 't-start' }[s.action];
  const side = ex.uni ? (e.pending ? 'R' : 'L') : null;
  const wu = e.sets.length === 0 ? warmups(e.draftW, ex.step, ex.kind, ex.eq) : [];
  const [lo, hi] = ex.range;
  const chips = [];
  for (let r = Math.max(1, lo - 2); r <= hi + 1; r++) chips.push(r);
  if (!chips.includes(e.draftR)) chips.push(e.draftR), chips.sort((a, b) => a - b);
  const short = e.draftR < e.target;
  const isBW = ex.eq === 'BW';
  const k = e.sets.length;
  const aim = rirFor(e, k);
  const isExtra = e.extra && k >= e.planned - e.extra && k < e.planned;
  const lastPlanned = k === e.planned - 1;
  const freeW = ['BB', 'DB'].includes(ex.eq);
  return `<section class="entry open">${head}
    <div class="entry-body">
      <div class="entry-tools">
        <button class="chip" data-act="swapVariant" data-i="${i}">${icon('swap')} Swap machine</button>
        <button class="chip" data-act="exSettings" data-id="${ex.id}">${icon('gear')} Settings</button>
        <button class="chip ${e.note ? 'sel' : ''}" data-act="entryNote" data-i="${i}">${icon('edit')} Note</button>
        ${state.settings.voice ? `<button class="chip accent" data-act="voiceLog" data-i="${i}">${icon('mic')} Say it</button>` : ''}
      </div>
      ${e.note ? `<div class="machine-note note">${icon('edit')} ${esc(e.note)}</div>` : ''}
      ${ex.notes ? `<div class="machine-note">${icon('gear')} ${esc(ex.notes)}</div>` : ''}
      <div class="sug ${tone}"><div class="sug-l">${esc(s.label)}${s.stall ? ' <span class="pill warn">stalled</span>' : ''}</div><div class="sug-r">${esc(s.reason)}</div><div class="sug-last">${last}${planW ? `<div class="sug-plan">Plan today: ${planW}</div>` : ''}${lastNotes.length ? `<div class="sug-note">${icon('edit')} ${lastNotes.join(' · ')}</div>` : ''}</div></div>
      ${wu.length ? `<div class="warmup">Warm-up: ${wu.map((w) => `${dispW(w.w)}×${w.reps}`).join(' · ')} ${units()}</div>` : ''}
      ${e.sets.length ? `<ol class="setlist">${e.sets.map((x, j) => setRow(x, i, j)).join('')}</ol>` : ''}
      <div class="logger">
        ${e.tip ? `<div class="coach">${icon('sparkle')} ${esc(e.tip)}</div>` : ''}
        ${side ? `<div class="sides"><span class="${side === 'L' ? 'on' : 'done'}">Left${e.pending ? ` ✓ ${e.pending.reps}` : ''}</span><span class="${side === 'R' ? 'on' : ''}">Right</span></div>` : ''}
        <div class="lg-label">Set ${k + 1}${side ? ` · ${side === 'L' ? 'left' : 'right'} side` : ''}${isExtra ? ' · added set' : k >= e.planned ? ' (extra)' : ''} · target ${e.target} reps</div>
        <div class="aim ${aim === 0 ? 'fail' : ''}"><span>Aim</span><b>${aim === 0 ? 'Go to failure' : `Stop with ${aim} left`}</b>${aim === 0 && freeW ? '<em>Use safeties or a spotter</em>' : ''}</div>
        ${isExtra ? `<button class="linkbtn sm skipx" data-act="skipExtra" data-i="${i}">Skip the added set</button>` : ''}
        <div class="wrow">
          <button class="step" data-act="w" data-i="${i}" data-n="-1" aria-label="Less weight">${icon('minus')}</button>
          <label class="wval"><input type="text" inputmode="decimal" value="${dispW(e.draftW)}" data-on="wInput" data-i="${i}" aria-label="Weight"><span>${isBW ? '+' : ''}${units()}</span></label>
          <button class="step" data-act="w" data-i="${i}" data-n="1" aria-label="More weight">${icon('plus')}</button>
        </div>
        <div class="wstep muted">± ${dispStep(ex.step)} ${units()} per tap${isBW ? ' · added weight' : ''}</div>
        <div class="reps">${chips.map((r) => `<button class="rep ${r === e.draftR ? 'sel' : ''} ${r < e.target ? 'under' : ''} ${r === e.target ? 'tgt' : ''}" data-act="reps" data-i="${i}" data-r="${r}">${r}</button>`).join('')}
          <button class="rep more" data-act="repsAdj" data-i="${i}" data-n="1" aria-label="More reps">+</button>
          <button class="rep more other" data-act="repsCustom" data-i="${i}" aria-label="Type a rep count">Other</button></div>
        ${short
          ? (aim === 0
            ? `<div class="lg-label">Failed at ${e.draftR} (target ${e.target}) → logged as <b class="eff neg">${e.draftR - e.target}</b>${e.target - e.draftR <= FAIL_TOL ? ' <span class="muted">· fine on a to-failure set</span>' : ''}</div>
             <button class="btn ${e.target - e.draftR <= FAIL_TOL ? 'primary' : 'danger-soft'} wide" data-act="logSet" data-i="${i}" data-e="${e.draftR - e.target}">Log set · failed at ${e.draftR}</button>`
            : `<div class="lg-label">Fell short of ${e.target} → logged as <b class="eff neg">${e.draftR - e.target}</b></div>
             <button class="btn danger-soft wide" data-act="logSet" data-i="${i}" data-e="${e.draftR - e.target}">Log set · ${e.draftR} reps (${e.draftR - e.target})</button>`)
          : `<div class="lg-label">Reps left in the tank? <span class="muted">tap to log${aim === 0 && lastPlanned && !e.extra && ex.lastFail !== false ? ' · any left adds one more set' : ''}</span></div>
             <div class="efforts">${[0, 1, 2, 3, 4].map((v) => `<button class="effbtn e${v} ${v === aim ? 'aimed' : ''}" data-act="logSet" data-i="${i}" data-e="${v}"><b>${v === 0 ? '0' : '+' + v}</b><span>${v === aim ? 'aim' : ['failure', '1 left', '2 left', '3 left', 'too easy'][v]}</span></button>`).join('')}</div>`}
      </div>
    </div></section>`;
}

function setsSummary(sets) {
  const same = sets.every((x) => x.w === sets[0].w);
  if (same) return `<b>${wLabel(sets[0].w)}</b> × ${sets.map((x) => (x.sides ? `${x.sides.L.reps}/${x.sides.R.reps}` : x.reps)).join(', ')}`;
  return sets.map((x) => `<b>${dispW(x.w)}</b>×${x.sides ? `${x.sides.L.reps}/${x.sides.R.reps}` : x.reps}`).join(', ') + ' ' + units();
}
function setRow(x, i, j) {
  const aimT = x.tgtRir != null ? ` <small class="aimtag">aim ${x.tgtRir === 0 ? 'fail' : '+' + x.tgtRir}</small>` : '';
  const reps = x.sides ? `<span class="lr">L ${x.sides.L.reps} <i class="eff ${effortClass(x.sides.L.effort)}">${fmtEffort(x.sides.L.effort)}</i> · R ${x.sides.R.reps} <i class="eff ${effortClass(x.sides.R.effort)}">${fmtEffort(x.sides.R.effort)}</i></span>` : `× ${x.reps}`;
  return `<li><button data-act="editSet" data-i="${i}" data-j="${j}"><span class="sn">${j + 1}</span><span class="sw">${wLabel(x.w)}</span><span class="sx">${reps}${aimT}</span><span class="eff ${effortClass(x.effort)}">${fmtEffort(x.effort)}</span></button>${x.note ? `<div class="setnote">${icon('edit')} ${esc(x.note)}</div>` : ''}</li>`;
}

// ---------- rest timer ----------
let restTick = null;
export function restBar() {
  const a = A();
  if (!a || !a.rest) return '';
  const left = (a.rest.until - Date.now()) / 1000;
  return `<div class="restbar ${left <= 0 ? 'over' : ''}" id="restbar">
    <div class="rest-fill" style="width:${Math.max(0, Math.min(100, (left / a.rest.total) * 100))}%"></div>
    <div class="rest-in">${icon('timer')}<span id="rest-time">${left > 0 ? clock(left) : 'Go!'}</span><span class="muted">${left > 0 ? 'rest' : 'next set'}</span>
    <button data-act="restAdj" data-n="-15">−15</button><button data-act="restAdj" data-n="15">+15</button><button data-act="restSkip">Skip</button></div></div>`;
}
function tick() {
  const a = A();
  const el = document.getElementById('wk-elapsed');
  if (a && el) el.textContent = clock((Date.now() - a.start) / 1000);
  if (!a || !a.rest) return;
  const left = (a.rest.until - Date.now()) / 1000;
  const t = document.getElementById('rest-time');
  const bar = document.getElementById('restbar');
  if (t) t.textContent = left > 0 ? clock(left) : 'Go!';
  if (bar) { bar.querySelector('.rest-fill').style.width = Math.max(0, (left / a.rest.total) * 100) + '%'; bar.classList.toggle('over', left <= 0); }
  if (left <= 0 && !a.rest.beeped) { a.rest.beeped = true; beep(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
  if (left < -60) { a.rest = null; save(); document.getElementById('restslot').innerHTML = ''; }
}
export function ensureTicker() { if (!restTick) restTick = setInterval(tick, 250); }

// ---------- actions ----------
const ent = (el) => A().entries[+el.dataset.i];

on({
  openEntry: (el) => { A().cur = +el.dataset.i; save(); render(); },
  w: (el) => { const e = ent(el); const ex = getEx(e.exId); e.draftW = stepWeight(e.draftW, ex.step, +el.dataset.n); save(); render(); },
  wInput: (el) => { const e = ent(el); const v = toKg(el.value); if (v != null) { e.draftW = v; save(); } },
  reps: (el) => { const e = ent(el); e.draftR = +el.dataset.r; save(); render(); },
  repsAdj: (el) => { const e = ent(el); e.draftR = Math.max(0, e.draftR + +el.dataset.n); save(); render(); },
  repsCustom: (el) => repsSheet(+el.dataset.i),
  skipExtra: (el) => { const i = +el.dataset.i, e = A().entries[i]; e.planned = Math.max(e.sets.length, e.planned - e.extra); e.extra = 0; e.tip = null; advance(i); save(); render(); },
  logSet: (el) => {
    unlockAudio();
    const i = +el.dataset.i; const e = A().entries[i];
    const inp = document.querySelector(`input[data-on="wInput"][data-i="${i}"]`);
    if (inp) { const v = toKg(inp.value); if (v != null) e.draftW = v; }
    logSet(i, { w: e.draftW, reps: e.draftR, effort: +el.dataset.e });
  },
  editSet: (el) => editSet(+el.dataset.i, +el.dataset.j),
  restAdj: (el) => { const a = A(); if (a.rest) { a.rest.until += +el.dataset.n * 1000; a.rest.total = Math.max(a.rest.total, (a.rest.until - Date.now()) / 1000); a.rest.beeped = false; save(); tick(); } },
  restSkip: () => { A().rest = null; save(); document.getElementById('restslot').innerHTML = ''; },
  swapVariant: (el) => swapSheet(+el.dataset.i),
  doSwap: (el) => {
    const i = +el.dataset.i, a = A(), e = a.entries[i];
    const ne = makeEntry(el.dataset.id, Math.max(1, e.planned - e.sets.length));
    if (e.sets.length) { e.planned = e.sets.length; a.entries.splice(i + 1, 0, ne); a.cur = i + 1; }
    else a.entries[i] = ne;
    save(); closeSheet(); render(); toast('Swapped to ' + getEx(el.dataset.id).name);
  },
  addExercise: () => openPicker((exId) => { const a = A(); a.entries.push(makeEntry(exId, 3)); a.cur = a.entries.length - 1; save(); render(); setTimeout(() => document.querySelector('.entry.open')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }),
  voiceLog: (el) => voiceSheet(+el.dataset.i),
  entryNote: (el) => noteSheet(+el.dataset.i),
  finishWorkout: () => finishSheet(),
  discardWorkout: () => confirmSheet('Discard workout?', 'Nothing from this session will be saved.', 'Discard', () => { state.active = null; save(true); nav('#/today'); }),
  exSettings: (el) => exSettingsSheet(el.dataset.id),
  plannedAdj: (el) => { const e = ent(el); e.planned = Math.max(e.sets.length, 1, e.planned + +el.dataset.n); save(); render(); },
  removeEntry: (el) => { const a = A(); a.entries.splice(+el.dataset.i, 1); a.cur = Math.min(a.cur, a.entries.length - 1); closeSheet(); save(); render(); },
});

export function logSet(i, { w, reps, effort }) {
  const a = A(), e = a.entries[i], ex = getEx(e.exId);
  if (effort == null || Number.isNaN(effort)) effort = reps < e.target ? reps - e.target : 2;
  if (reps < e.target) effort = reps - e.target;
  w = Math.round(w * 1000) / 1000;
  // One side at a time: left first, then right completes the set
  if (ex.uni && !e.pending) {
    e.pending = { w, reps, effort };
    e.draftR = e.target;
    e.tip = null;
    save(); render();
    toast(`Left: ${reps} reps — now the right side`);
    return;
  }
  let set;
  if (ex.uni && e.pending) {
    const L = e.pending, R = { w, reps, effort };
    const weaker = Math.min(L.reps, R.reps);
    set = { w: Math.min(L.w, R.w), reps: weaker, effort: weaker < e.target ? weaker - e.target : Math.min(L.effort, R.effort), sides: { L, R }, t: Date.now() };
    e.pending = null;
  } else {
    set = { w, reps, effort, t: Date.now() };
  }
  const k = e.sets.length;
  const base = e.planned - (e.extra || 0);
  set.tgtRir = rirFor(e, k);
  if (k >= base) set.extra = true;
  e.sets.push(set);
  // Last set aimed for failure but you had reps left: add one more set at the same weight, to failure.
  const addExtra = ex.lastFail !== false && set.tgtRir === 0 && k === e.planned - 1 && !e.extra && set.effort > 0;
  if (addExtra) { e.planned += 1; e.extra = 1; }
  const plannedNext = e.plan && e.plan[k + 1] ? Math.round((e.plan[k + 1].w + (set.w - (e.plan[k]?.w ?? set.w))) * 100) / 100 : set.w;
  const coach = afterSet({ w: set.w, reps: set.reps, effort: set.effort, target: e.target, step: ex.step, setIndex: k, planned: e.planned, action: e.sug.action, plannedNext: Math.max(0, plannedNext), tgtRir: set.tgtRir, nextRir: k + 1 < e.planned ? rirFor(e, k + 1) : null });
  e.draftW = coach.next;
  e.tip = coach.tip;
  if (addExtra) {
    e.draftW = set.effort >= 4 ? Math.round((set.w + ex.step) * 1000) / 1000 : set.w;
    e.tip = `You had ${set.effort >= 4 ? 'plenty' : set.effort} left, so one more set has been added${set.effort >= 4 ? `, up to ${wLabel(e.draftW)}` : ' at the same weight'}: go to failure. Don't need it? Skip it.`;
  } else if (set.extra && set.effort > 0) {
    e.tip = `Still ${set.effort} left on the added set — the weight goes up sooner next time.`;
  }
  if (set.sides && Math.abs(set.sides.L.reps - set.sides.R.reps) >= 2) {
    const weak = set.sides.L.reps < set.sides.R.reps ? 'left' : 'right';
    e.tip = (e.tip ? e.tip + ' ' : '') + `Your ${weak} side is ${Math.abs(set.sides.L.reps - set.sides.R.reps)} reps behind — start the next set with it.`;
  }
  e.draftR = e.target;
  const rest = Math.round(ex.rest * (state.settings.restScale || 1));
  a.rest = { until: Date.now() + rest * 1000, total: rest, beeped: false };
  advance(i);
  save(); render();
  if (a.cur !== i) setTimeout(() => document.querySelector('.entry.open')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}

function advance(i) {
  const a = A(), e = a.entries[i];
  if (e.sets.length < e.planned) return;
  const next = a.entries.findIndex((x, n) => n > i && x.sets.length < x.planned);
  const any = next >= 0 ? next : a.entries.findIndex((x) => x.sets.length < x.planned);
  if (any >= 0) a.cur = any;
}

function repsSheet(i) {
  const e = A().entries[i];
  sheet(`<h3>Reps for this set</h3><p class="muted">For anything outside the quick buttons, e.g. failing at 2 reps or a long set of 25.</p>
    <div class="form"><label>Reps<input type="number" inputmode="numeric" id="rc-r" min="0" max="100" value="${e.draftR}"></label></div>
    <button class="btn primary wide" data-act="saveRepsCustom">Use these reps</button>`);
  setTimeout(() => { const el = document.getElementById('rc-r'); el?.focus(); el?.select(); }, 250);
  actions.saveRepsCustom = () => {
    const r = parseInt(document.getElementById('rc-r').value, 10);
    if (Number.isNaN(r) || r < 0 || r > 100) { toast('Enter 0–100 reps'); return; }
    e.draftR = r; save(); closeSheet(); render();
  };
}

function editSet(i, j) {
  const e = A().entries[i], s = e.sets[j];
  const sideFields = (k) => `<div class="row gap"><label class="grow">${k === 'L' ? 'Left' : 'Right'} reps<input type="number" inputmode="numeric" id="es-r${k}" value="${s.sides[k].reps}"></label><label class="grow">${k === 'L' ? 'Left' : 'Right'} in the tank<input type="number" inputmode="numeric" id="es-e${k}" value="${s.sides[k].effort}"></label></div>`;
  sheet(`<h3>Set ${j + 1} · ${esc(getEx(e.exId).name)}</h3>
    <div class="form">
      <label>Weight (${units()})<input type="text" inputmode="decimal" id="es-w" value="${dispW(s.w)}"></label>
      ${s.sides ? sideFields('L') + sideFields('R') : `<label>Reps<input type="number" inputmode="numeric" id="es-r" value="${s.reps}"></label>
      <label>Reps left in the tank (−3 to +4; negative = short of target)<input type="number" inputmode="numeric" id="es-e" value="${s.effort}"></label>`}
      <label>Note for this set<input id="es-n" value="${esc(s.note || '')}" placeholder="e.g. grip slipped, felt it in the shoulder"></label>
    </div>
    <div class="row gap"><button class="btn ghost danger-text" data-act="delSet">Delete set</button><button class="btn primary grow" data-act="saveSet">Save</button></div>`);
  actions.saveSet = () => {
    const num = (id) => parseInt(document.getElementById(id).value, 10);
    const w = toKg(document.getElementById('es-w').value);
    if (w != null) { s.w = w; if (s.sides) { s.sides.L.w = w; s.sides.R.w = w; } }
    if (s.sides) {
      for (const k of ['L', 'R']) {
        const r = num('es-r' + k), ef = num('es-e' + k);
        if (!Number.isNaN(r)) s.sides[k].reps = r;
        if (!Number.isNaN(ef)) s.sides[k].effort = Math.max(-10, Math.min(4, ef));
        if (s.sides[k].reps < e.target) s.sides[k].effort = s.sides[k].reps - e.target;
      }
      s.reps = Math.min(s.sides.L.reps, s.sides.R.reps);
      s.effort = s.reps < e.target ? s.reps - e.target : Math.min(s.sides.L.effort, s.sides.R.effort);
    } else {
      const r = num('es-r'), ef = num('es-e');
      if (!Number.isNaN(r)) s.reps = r; if (!Number.isNaN(ef)) s.effort = Math.max(-10, Math.min(4, ef));
      if (s.reps < e.target) s.effort = s.reps - e.target;
    }
    const note = document.getElementById('es-n').value.trim();
    if (note) s.note = note; else delete s.note;
    save(); closeSheet(); render();
  };
  actions.delSet = () => { e.sets.splice(j, 1); save(); closeSheet(); render(); };
}

function noteSheet(i) {
  const e = A().entries[i], ex = getEx(e.exId);
  sheet(`<h3>${icon('edit')} Note · ${esc(ex.name)}</h3><p class="muted">For this exercise in today's workout. It shows up next time you do it. For a single set, tap the set instead. Permanent set-up details (seat height etc.) go in Settings.</p>
    <textarea id="en-t" rows="3" placeholder="e.g. Left shoulder a bit tight, stopped at 10. Try a wider grip next time.">${esc(e.note || '')}</textarea>
    <button class="btn primary wide mt" data-act="saveEntryNote">Save note</button>`);
  setTimeout(() => document.getElementById('en-t')?.focus(), 250);
  actions.saveEntryNote = () => { e.note = document.getElementById('en-t').value.trim(); save(); closeSheet(); render(); };
}

function swapSheet(i) {
  const e = A().entries[i], ex = getEx(e.exId);
  const vs = variantsOf(ex.mv);
  sheet(`<h3>Swap ${esc(ex.name)}</h3><p class="muted">Same movement, different machine or technique. Each one keeps its own weights and history.</p>
    <div class="list">${vs.map((v) => { const h = historyFor(v.id)[0]; return `<button class="li ${v.id === ex.id ? 'cur' : ''}" data-act="doSwap" data-i="${i}" data-id="${v.id}"><div><div class="li-t">${esc(v.name)}</div><div class="li-s">${esc(EQUIP[v.eq]?.label || '')}${h ? ' · last ' + wLabel(h.sets[0].w) + ' × ' + h.sets.map((s) => s.reps).join(',') : ' · not done yet'}</div></div>${v.id === ex.id ? '<span class="pill">current</span>' : icon('chev')}</button>`; }).join('')}</div>
    <div class="row gap mt"><button class="btn ghost grow" data-act="swapAny" data-i="${i}">Pick any exercise</button></div>
    <div class="row gap mt"><button class="btn ghost" data-act="plannedAdj" data-i="${i}" data-n="-1">− set</button><span class="grow center muted">${e.planned} planned sets</span><button class="btn ghost" data-act="plannedAdj" data-i="${i}" data-n="1">+ set</button></div>
    <button class="btn ghost danger-text wide mt" data-act="removeEntry" data-i="${i}">Remove from this workout</button>`);
  actions.swapAny = () => { closeSheet(); setTimeout(() => openPicker((id) => actions.doSwap({ dataset: { i, id } })), 200); };
}

export function exSettingsSheet(id) {
  const ex = getEx(id);
  sheet(`<h3>${esc(ex.name)}</h3><p class="muted">Saved for this exact machine/variant.</p>
    <div class="form">
      <label>Machine set-up notes<textarea id="xs-notes" rows="2" placeholder="e.g. Seat 4, back pad 2, handles in middle">${esc(ex.notes)}</textarea></label>
      <div class="row gap"><label class="grow">Weight step (kg)<input id="xs-step" type="text" inputmode="decimal" value="${ex.step}"></label><label class="grow">Rest (sec)<input id="xs-rest" type="number" inputmode="numeric" value="${ex.rest}"></label></div>
      <label class="toggle"><input type="checkbox" id="xs-fail" ${ex.lastFail !== false ? 'checked' : ''}><span><b>Take the last set to failure</b> — earlier sets stop with reps left (e.g. +2, +1), the last set goes to 0. Turn off for lifts you can't fail safely without a spotter; the last set then aims for +1.</span></label>
      <label class="toggle"><input type="checkbox" id="xs-uni" ${ex.uni ? 'checked' : ''}><span><b>Log each side separately</b> — left and right reps per set (single-arm or single-leg work). Progression follows your weaker side.</span></label>
      <div class="row gap"><label class="grow">Rep range low<input id="xs-lo" type="number" inputmode="numeric" value="${ex.range[0]}"></label><label class="grow">Rep range high<input id="xs-hi" type="number" inputmode="numeric" value="${ex.range[1]}"></label></div>
    </div>
    <p class="hint">Weight step = the smallest jump available on this kit (e.g. Technogym stack 5 kg, cables 2.5 kg, Eleiko dumbbells 2 kg). Upgrade suggestions only use real, available weights.</p>
    <button class="btn primary wide" data-act="saveExSettings">Save</button>`);
  actions.saveExSettings = () => {
    const step = parseFloat(document.getElementById('xs-step').value), rest = parseInt(document.getElementById('xs-rest').value, 10);
    const lo = parseInt(document.getElementById('xs-lo').value, 10), hi = parseInt(document.getElementById('xs-hi').value, 10);
    const patch = { notes: document.getElementById('xs-notes').value.trim(), uni: document.getElementById('xs-uni').checked, lastFail: document.getElementById('xs-fail').checked };
    if (step > 0) patch.step = step; if (rest > 0) patch.rest = rest;
    if (lo > 0 && hi >= lo) patch.range = [lo, hi];
    setExSetting(id, patch);
    // refresh suggestion in active workout
    const a = state.active;
    if (a) for (const e of a.entries) if (e.exId === id && !e.sets.length) { const n = makeEntry(id, e.planned); Object.assign(e, { sug: n.sug, plan: n.plan, target: n.target, draftR: n.target, pending: null }); }
    save(); closeSheet(); render(); toast('Saved');
  };
}

// ---------- voice ----------
let rec = null;
function voiceSheet(i) {
  const e = A().entries[i], ex = getEx(e.exId);
  const sup = speechSupported();
  let parsed = null;
  const preview = () => {
    if (!parsed) return `<div class="vprev muted">Try: “10 reps, ${dispW(e.draftW) || 40} ${units() === 'kg' ? 'kilos' : 'pounds'}, two left in the tank” or “failed at 7”.</div>`;
    const reps = parsed.reps ?? e.draftR, w = parsed.weightKg ?? e.draftW;
    const eff = reps < e.target ? reps - e.target : parsed.effort;
    return `<div class="vprev"><div class="vp"><span>Reps</span><b>${reps}</b></div><div class="vp"><span>Weight</span><b>${wLabel(w)}</b></div><div class="vp"><span>In the tank</span><b class="eff ${effortClass(eff)}">${eff == null ? '?' : fmtEffort(eff)}</b></div></div>
      ${eff == null ? `<div class="lg-label">How many reps left in the tank?</div><div class="efforts">${[0, 1, 2, 3, 4].map((v) => `<button class="effbtn e${v}" data-act="voiceConfirm" data-e="${v}"><b>${v ? '+' + v : '0'}</b></button>`).join('')}</div>` : `<button class="btn primary wide" data-act="voiceConfirm">Log set ${A().entries[i].sets.length + 1}</button>`}`;
  };
  const body = () => `<h3>${icon('mic')} Log by voice</h3><p class="muted">${esc(ex.name)} · target ${e.target} reps${ex.uni ? ` · ${e.pending ? 'right' : 'left'} side` : ''}</p>
    ${sup ? `<button class="btn mic wide" data-act="voiceStart" id="micbtn">${icon('mic')} Tap and speak</button>` : ''}
    <label class="vlabel">${sup ? 'Or type / use the keyboard mic' : 'Tap the field, then the 🎤 on your keyboard and speak'}<input id="vtext" type="text" autocomplete="off" placeholder="10 reps 40 kg 2 left"></label>
    <div id="vprev">${preview()}</div>`;
  sheet(body(), { onClose: () => { try { rec && rec.stop(); } catch {} } });
  const inp = document.getElementById('vtext');
  const update = (text) => { parsed = text.trim() ? parseSet(text, { target: e.target, units: units(), weight: e.draftW }) : null; document.getElementById('vprev').innerHTML = preview(); };
  inp.addEventListener('input', () => update(inp.value));
  if (!sup) setTimeout(() => inp.focus(), 250);
  actions.voiceStart = () => {
    const b = document.getElementById('micbtn');
    b.classList.add('live'); b.innerHTML = `${icon('mic')} Listening…`;
    try {
      rec = listen({
        onResult: (text) => { inp.value = text; update(text); },
        onEnd: () => { b.classList.remove('live'); b.innerHTML = `${icon('mic')} Tap and speak`; },
        onError: (err) => { b.classList.remove('live'); b.innerHTML = `${icon('mic')} Tap and speak`; toast(err === 'not-allowed' ? 'Microphone blocked — use the keyboard mic instead' : 'Voice not available here — use the keyboard mic'); inp.focus(); },
      });
    } catch { toast('Voice not available — use the keyboard mic'); inp.focus(); }
  };
  actions.voiceConfirm = (el) => {
    if (!parsed) return;
    const reps = parsed.reps ?? e.draftR, w = parsed.weightKg ?? e.draftW;
    let eff = reps < e.target ? reps - e.target : parsed.effort;
    if (el.dataset.e != null) eff = +el.dataset.e;
    unlockAudio();
    closeSheet();
    logSet(i, { w, reps, effort: eff });
    toast(`Logged ${reps} × ${wLabel(w)} (${fmtEffort(reps < e.target ? reps - e.target : eff)})`);
  };
}

// ---------- finish ----------
function finishSheet() {
  const a = A();
  const done = a.entries.filter((e) => e.sets.length);
  const left = a.entries.reduce((n, e) => n + Math.max(0, e.planned - e.sets.length), 0);
  if (!done.length) {
    confirmSheet('Nothing logged yet', 'Finish and discard this empty workout?', 'Discard', () => { state.active = null; save(true); nav('#/today'); });
    return;
  }
  sheet(`<h3>Finish workout?</h3><p class="muted">${done.length} exercises, ${done.reduce((n, e) => n + e.sets.length, 0)} sets logged${left ? ` · ${left} planned sets not done` : ''}.</p>
    <div class="row gap"><button class="btn ghost grow" data-act="closeSheet">Keep going</button><button class="btn primary grow" data-act="finishNow">Finish</button></div>`);
}
on({
  finishNow: () => {
    const a = A();
    const end = Date.now();
    const session = { id: a.id, date: new Date(a.start).toISOString(), end: new Date(end).toISOString(), duration: end - a.start, routineId: a.routineId, name: a.name, entries: a.entries.filter((e) => e.sets.length).map((e) => ({ exId: e.exId, target: e.target, sets: e.sets, ...(e.note ? { note: e.note } : {}) })) };
    state.sessions.push(session);
    state.active = null;
    save(true); closeSheet();
    navReplace('#/session/' + session.id);
    setTimeout(() => { if (boditraxDue()) openBoditraxPrompt(); }, 450);
  },
});

export function sessionSummary(s) {
  const sets = s.entries.flatMap((e) => e.sets);
  const volume = sets.reduce((v, x) => v + x.w * x.reps, 0);
  return { sets: sets.length, volume: Math.round(volume), avg: avgEffort(sets) };
}

export function startTodayRoutineId() { const p = todaysPlan(); return p ? p.routineId : null; }
