// Routines: your own + built-in templates; editor.
import { state, save, getEx, getRoutine, uid, variantsOf, todaysPlan, lastSessionDate } from './store.js';
import { TEMPLATES, MUSCLES, EQUIP } from './data.js';
import { muscleLoad } from './splits.js';
import { esc, on, render, nav, sheet, closeSheet, toast, confirmSheet, icon, actions, goBack } from './ui.js';
import { openPicker } from './picker.js';
import { startWorkout } from './workout.js';

let tab = 'mine';

export function musclesOf(r) {
  const load = muscleLoad(r, getEx);
  return Object.entries(load).filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([m]) => MUSCLES[m]);
}
export function estMinutes(r) {
  const sets = r.items.reduce((n, i) => n + i.sets, 0);
  return Math.round((sets * 2.6 + 6) / 5) * 5;
}

function card(r, own) {
  return `<div class="rcard"><button class="rcard-main" data-go="#/routine/${r.id}"><div class="rcard-t">${esc(r.name)}</div>
    <div class="rcard-s">${r.items.length} exercises · ~${estMinutes(r)} min · ${musclesOf(r).join(', ')}</div></button>
    <div class="rcard-a"><button class="btn primary sm" data-act="startRoutine" data-id="${r.id}">${icon('play')} Start</button>
    ${own ? '' : `<button class="btn ghost sm" data-act="dupRoutine" data-id="${r.id}">Copy & edit</button>`}</div></div>`;
}

export function viewRoutines() {
  const groups = {};
  for (const t of TEMPLATES) (groups[t.group] ||= []).push(t);
  return `<header class="page-head"><h1>Routines</h1><button class="btn ghost sm" data-act="freestyle">Freestyle</button><button class="btn primary sm" data-act="newRoutine">${icon('plus')} New</button></header>
  <div class="seg"><button class="${tab === 'mine' ? 'sel' : ''}" data-act="rtTab" data-t="mine">My routines</button><button class="${tab === 'tpl' ? 'sel' : ''}" data-act="rtTab" data-t="tpl">Templates</button></div>
  ${tab === 'mine'
    ? (state.routines.length ? state.routines.map((r) => card(r, true)).join('') : `<div class="card empty-card"><h3>Build your own</h3><p class="muted">Start from a template and tweak it, or build from scratch. Every exercise can be swapped for a different machine or technique, and each keeps its own history.</p><div class="row gap"><button class="btn ghost grow" data-act="rtTab" data-t="tpl">Browse templates</button><button class="btn primary grow" data-act="newRoutine">New routine</button></div></div>`)
    : Object.entries(groups).map(([g, ts]) => `<h2 class="section">${esc(g)}</h2>${ts.map((t) => card(t, false)).join('')}`).join('')}`;
}

// Editing works on a draft copy; nothing changes until you tap Save.
let draft = null;   // { id, name, items, isNew, dirty }
const clone = (r, extra = {}) => ({ id: r.id, name: r.name, items: r.items.map((i) => ({ ...i })), isNew: false, dirty: false, ...extra });
const ownRoutine = (id) => state.routines.find((r) => r.id === id) || null;
export const editingDirty = () => !!(draft && draft.dirty);

export function viewRoutineEdit(id) {
  const tpl = getRoutine(id);
  if (!(draft && draft.id === id)) {
    const own = ownRoutine(id);
    draft = own ? clone(own) : null;
  }
  const r = draft || tpl;
  if (!r) return `<div class="empty">Routine not found <button class="btn" data-go="#/routines">Back</button></div>`;
  const own = !!draft;
  return `<header class="page-head"><button class="iconbtn" data-act="rtBack" aria-label="Back">${icon('back')}</button>
    ${own ? `<input class="title-input" value="${esc(r.name)}" data-on="rtName" aria-label="Routine name">` : `<h1>${esc(r.name)}</h1>`}</header>
  ${own ? '' : `<div class="card alert"><div><b>Built-in template</b><div class="muted">Copy it to change exercises, machines or sets.</div></div><button class="btn primary sm" data-act="dupRoutine" data-id="${r.id}">Copy & edit</button></div>`}
  ${own && r.dirty ? `<div class="unsaved">${icon('edit')} Unsaved changes</div>` : ''}
  <p class="muted sm">${r.items.length} exercises · ~${estMinutes(r)} min · ${musclesOf(r).join(', ')}</p>
  <div class="list rt-items">${r.items.length ? r.items.map((it, i) => { const ex = getEx(it.exId); return `<div class="rt-item">
      <div class="rt-main"><div class="li-t">${esc(ex?.name || 'Unknown')}</div><div class="li-s">${esc(EQUIP[ex?.eq]?.label || '')} · ${ex ? ex.range[0] + '–' + ex.range[1] + ' reps' : ''}</div></div>
      ${own ? `<div class="rt-ctl">
        <button class="iconbtn sm" data-act="rtSets" data-i="${i}" data-n="-1" aria-label="Fewer sets">${icon('minus')}</button><span class="rt-sets">${it.sets}×</span><button class="iconbtn sm" data-act="rtSets" data-i="${i}" data-n="1" aria-label="More sets">${icon('plus')}</button>
        <button class="iconbtn sm" data-act="rtMore" data-i="${i}" aria-label="More">${icon('dots')}</button></div>` : `<span class="rt-sets">${it.sets} sets</span>`}
    </div>`; }).join('') : '<p class="muted center sm" style="padding:18px 0">No exercises yet</p>'}</div>
  ${own ? `<button class="btn ghost wide" data-act="rtAdd">${icon('plus')} Add exercise</button>
    <div class="savebar"><button class="btn ghost" data-act="rtStart">${icon('play')} Start</button><button class="btn primary grow" data-act="rtSave">${icon('check')} Save routine</button></div>
    ${r.isNew ? '' : `<button class="btn ghost danger-text wide mt" data-act="rtDelete">${icon('trash')} Delete routine</button>`}`
    : `<div class="row gap mt"><button class="btn primary grow" data-act="startRoutine" data-id="${r.id}">${icon('play')} Start workout</button></div>`}`;
}

function touch() { draft.dirty = true; render(); }
function commit() {
  const rec = { id: draft.id, name: (draft.name || '').trim() || 'Untitled', items: draft.items.map((i) => ({ ...i })) };
  const idx = state.routines.findIndex((r) => r.id === rec.id);
  if (idx >= 0) state.routines[idx] = rec; else state.routines.unshift(rec);
  save(true);
  draft.isNew = false; draft.dirty = false;
  return rec;
}
function leave() { draft = null; goBack('#/routines'); }

on({
  rtTab: (el) => { tab = el.dataset.t; render(); },
  newRoutine: () => { draft = { id: uid('r'), name: 'New routine', items: [], isNew: true, dirty: true }; tab = 'mine'; nav('#/routine/' + draft.id); setTimeout(() => actions.rtAdd(), 300); },
  dupRoutine: (el) => { const t = getRoutine(el.dataset.id); draft = clone(t, { id: uid('r'), name: t.name + ' (mine)', isNew: true, dirty: true }); tab = 'mine'; nav('#/routine/' + draft.id); toast('Copied. Tap Save when you’re done'); },
  rtName: (el) => { draft.name = el.value; if (!draft.dirty) { draft.dirty = true; const u = document.querySelector('.unsaved'); if (!u) render(); } },
  rtSets: (el) => { const it = draft.items[+el.dataset.i]; it.sets = Math.max(1, Math.min(10, it.sets + +el.dataset.n)); touch(); },
  rtAdd: () => { if (!draft) return; openPicker((exId) => { draft.items.push({ exId, sets: 3 }); touch(); }); },
  rtMore: (el) => {
    const i = +el.dataset.i, ex = getEx(draft.items[i].exId);
    const vs = variantsOf(ex.mv).filter((v) => v.id !== ex.id);
    sheet(`<h3>${esc(ex.name)}</h3>
      <div class="row gap"><button class="btn ghost grow" data-act="rtMove" data-i="${i}" data-n="-1">${icon('up')} Move up</button><button class="btn ghost grow" data-act="rtMove" data-i="${i}" data-n="1">${icon('down')} Move down</button></div>
      <div class="grp">Swap machine / technique</div>
      <div class="list">${vs.map((v) => `<button class="li" data-act="rtSwap" data-i="${i}" data-id="${v.id}"><div><div class="li-t">${esc(v.name)}</div><div class="li-s">${esc(EQUIP[v.eq].label)}</div></div>${icon('swap')}</button>`).join('')}</div>
      <button class="btn ghost danger-text wide mt" data-act="rtRemove" data-i="${i}">${icon('trash')} Remove</button>`);
  },
  rtMove: (el) => { const i = +el.dataset.i, j = i + +el.dataset.n; if (j < 0 || j >= draft.items.length) return; [draft.items[i], draft.items[j]] = [draft.items[j], draft.items[i]]; closeSheet(); touch(); },
  rtSwap: (el) => { draft.items[+el.dataset.i].exId = el.dataset.id; closeSheet(); touch(); },
  rtRemove: (el) => { draft.items.splice(+el.dataset.i, 1); closeSheet(); touch(); },
  rtSave: () => {
    if (!draft.items.length) return toast('Add at least one exercise first');
    const name = document.querySelector('.title-input')?.value; if (name != null) draft.name = name;
    const rec = commit(); toast(`Saved “${rec.name}”`); leave();
  },
  rtStart: () => {
    if (!draft.items.length) return toast('Add at least one exercise first');
    const rec = commit(); draft = null; startSheet(rec.id);
  },
  rtBack: () => {
    if (draft && draft.dirty) {
      sheet(`<h3>Save your changes?</h3><p class="muted">You've changed “${esc(draft.name || 'this routine')}”.</p>
        <div class="row gap"><button class="btn ghost danger-text grow" data-act="rtDiscard">Discard</button><button class="btn primary grow" data-act="rtSaveClose">Save</button></div>`);
      return;
    }
    leave();
  },
  rtDiscard: () => { closeSheet(); leave(); },
  rtSaveClose: () => { closeSheet(); if (!draft.items.length) { leave(); return; } commit(); toast('Saved'); leave(); },
  rtDelete: () => { const r = draft; confirmSheet('Delete routine?', `"${r.name}" will be removed. Your workout history stays.`, 'Delete', () => { state.routines = state.routines.filter((x) => x.id !== r.id); for (const d in state.schedule.assignments) if (state.schedule.assignments[d] === r.id) delete state.schedule.assignments[d]; save(true); draft = null; nav('#/routines'); }); },
  startRoutine: (el) => startSheet(el.dataset.id),
});

export function daysOff() { const d = lastSessionDate(); return d ? Math.floor((Date.now() - d.getTime()) / 864e5) : null; }
function easeDefault() { const d = daysOff(); return state.sessions.length < 2 || (d != null && d >= 21); }
function easeReason() {
  const d = daysOff();
  if (d == null || state.sessions.length < 2) return 'On for your first couple of sessions while the app learns your weights.';
  if (d >= 21) return `On because it's been ${d} days — less soreness, quicker comeback.`;
  return 'Handy if you are tired or short on time.';
}

export function startSheet(routineId) {
  const r = getRoutine(routineId);
  if (!r) return;
  if (state.active) return confirmSheet('Workout already running', `Finish or discard "${state.active.name}" first.`, 'Go to it', () => nav('#/workout'), false);
  const p = todaysPlan();
  const lunch = p && p.slot === 'lunch';
  const express = lunch && state.settings.expressLunch;
  sheet(`<h3>${esc(r.name)}</h3><p class="muted">${r.items.length} exercises · ~${estMinutes(r)} min</p>
    <label class="toggle"><input type="checkbox" id="st-express" ${express ? 'checked' : ''}><span><b>Express</b> — first 5 exercises, max 3 sets (~45 min)${lunch ? '. On by default for lunch sessions.' : ''}</span></label>
    <label class="toggle mt"><input type="checkbox" id="st-ease" ${easeDefault() ? 'checked' : ''}><span><b>Ease-in</b> — one fewer set per exercise. ${easeReason()}</span></label>
    <button class="btn primary wide mt" data-act="goStart" data-id="${r.id}">${icon('play')} Start</button>`);
  actions.goStart = (el) => { const x = document.getElementById('st-express').checked, ea = document.getElementById('st-ease').checked; closeSheet(); startWorkout(el.dataset.id, { express: x, ease: ea }); };
}
