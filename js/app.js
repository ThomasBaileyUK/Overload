import { state, save, getRoutine, todaysPlan, nextPlanned, sessionsInWeek, boditraxDue, boditraxReminderDay, dayKey, replaceState, resetState, requestPersist, getEx, isoDate } from './store.js';
import { DAYS, DAY_NAMES, SLOTS } from './data.js';
import { planOptions } from './splits.js';
import { esc, on, actions, setRender, render, nav, sheet, closeSheet, toast, confirmSheet, icon, fmtDur, fmtDay, sheetOpen } from './ui.js';
import { viewWorkout, restBar, ensureTicker, startEmpty, sessionSummary } from './workout.js';
import { viewRoutines, viewRoutineEdit, startSheet, musclesOf, estMinutes, daysOff } from './routines.js';
import { viewProgress, viewExercise, viewSession, viewComeback } from './progress.js';
import { viewBody, viewBodyForm, openBoditraxPrompt } from './body.js';
import { viewFood } from './foodview.js';

const LOGO = '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="lg-c"><path d="M0 0H100V37.3H58V49.3H40.8V61.4H25.7V100H0Z"/></clipPath></defs><circle cx="50" cy="50" r="50" fill="var(--accent)"/><circle cx="49.7" cy="49.5" r="31.4" fill="var(--bg)" clip-path="url(#lg-c)"/></svg>';

// ---------- theme ----------
function applyTheme() {
  const t = state.settings.theme;
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#0b0b0d' : '#f3f3f5');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

// ---------- Today ----------
function weekStrip() {
  const done = new Set(sessionsInWeek().map((s) => dayKey(new Date(s.date))));
  const today = dayKey();
  return `<div class="week">${DAYS.map((d) => {
    const slot = state.schedule.days[d];
    const r = slot ? getRoutine(state.schedule.assignments[d]) : null;
    return `<div class="wd ${d === today ? 'today' : ''} ${done.has(d) ? 'done' : ''} ${slot ? 'plan' : ''}"><span>${DAY_NAMES[d][0]}</span><i>${done.has(d) ? icon('check') : slot ? SLOTS[slot] : '·'}</i><small>${r ? esc(shortName(r.name)) : ''}</small></div>`;
  }).join('')}</div>`;
}
const shortName = (n) => n.replace('Full Body', 'Full').replace(' & ', '/').split(' ').slice(0, 2).join(' ');

function viewToday() {
  const now = new Date();
  const hasSchedule = DAYS.some((d) => state.schedule.days[d]);
  const p = todaysPlan();
  const doneToday = state.sessions.filter((s) => isoDate(new Date(s.date)) === isoDate());
  const next = nextPlanned();
  const r = p ? getRoutine(p.routineId) : null;
  const a = state.active;
  const greet = now.getHours() < 12 ? 'Morning' : now.getHours() < 18 ? 'Afternoon' : 'Evening';
  const backupDue = state.sessions.length >= 5 && (!state.lastBackup || now - new Date(state.lastBackup) > 30 * 864e5);
  return `<header class="page-head home"><div><div class="brand">${LOGO}<b>Overload</b></div><div class="eyebrow">${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div><h1>${greet}</h1></div>
    <button class="iconbtn" data-go="#/settings" aria-label="Settings">${icon('gear')}</button></header>
  ${a ? `<button class="card live" data-go="#/workout"><div><div class="eyebrow">In progress · ${fmtDur(Date.now() - a.start)}</div><div class="hero-t">${esc(a.name)}</div></div><span class="btn primary sm">Resume</span></button>` : ''}
  ${!hasSchedule ? `<div class="card hero"><div class="eyebrow">Get set up</div><div class="hero-t">When do you train?</div><p class="muted">Pick your days and AM / Lunch / PM. It repeats every week until you change it, and the app builds a split that fits your rest days.</p><button class="btn primary" data-go="#/schedule">Set my schedule</button></div>`
    : doneToday.length && !a ? `<div class="card hero done"><div class="eyebrow">Today</div><div class="hero-t">${icon('check')} ${esc(doneToday[doneToday.length - 1].name)} done</div><p class="muted">${sessionSummary(doneToday[doneToday.length - 1]).sets} sets in ${fmtDur(doneToday[doneToday.length - 1].duration)}. ${next ? `Next: ${DAY_NAMES[next.day]} ${SLOTS[next.slot]} · ${esc(getRoutine(next.routineId)?.name || '')}` : ''}</p><button class="btn ghost" data-go="#/session/${doneToday[doneToday.length - 1].id}">See analysis</button></div>`
    : p && !a ? `<div class="card hero"><div class="eyebrow">Today · ${SLOTS[p.slot]}</div><div class="hero-t">${esc(r ? r.name : 'Pick a routine')}</div>
        ${r ? `<p class="muted">${r.items.length} exercises · ~${p.slot === 'lunch' && state.settings.expressLunch ? '45' : estMinutes(r)} min · ${musclesOf(r).join(', ')}</p>
        <div class="row gap"><button class="btn primary grow" data-act="startRoutine" data-id="${r.id}">${icon('play')} Start workout</button><button class="btn ghost" data-act="changeToday">Change</button></div>` : `<button class="btn primary" data-act="changeToday">Choose routine</button>`}</div>`
    : !a ? `<div class="card hero rest"><div class="eyebrow">Rest day</div><div class="hero-t">Recover & eat well</div><p class="muted">${next ? `Next: <b>${DAY_NAMES[next.day]} ${SLOTS[next.slot]}</b> · ${esc(getRoutine(next.routineId)?.name || 'routine not set')}` : ''}</p><button class="btn ghost" data-act="changeToday">Train anyway</button></div>` : ''}
  ${comebackCard(a)}
  ${boditraxDue() ? `<div class="card alert"><div><b>Boditrax reading due</b><div class="muted">Weekly scan after ${DAY_NAMES[boditraxReminderDay()]}'s session.</div></div><button class="btn primary sm" data-go="#/body/new">Add</button></div>` : ''}
  ${hasSchedule ? `<div class="card"><div class="card-h"><h2>This week</h2><button class="linkbtn sm" data-go="#/schedule">Edit schedule</button></div>${weekStrip()}</div>` : ''}
  <div class="quick">
    <button class="qa" data-go="#/routines">${icon('dumbbell')}<span>Routines</span></button>
    <button class="qa" data-act="freestyle">${icon('plus')}<span>Freestyle</span></button>
    <button class="qa" data-go="#/body/new">${icon('body')}<span>Boditrax</span></button>
    <button class="qa" data-go="#/food">${icon('food')}<span>Meal plan</span></button>
  </div>
  ${backupDue ? `<div class="card alert"><div><b>Back up your data</b><div class="muted">Everything lives on this phone. Save a backup to Files every few weeks.</div></div><button class="btn ghost sm" data-act="exportJson">Back up</button></div>` : ''}`;
}

function comebackCard(a) {
  if (a) return '';
  const d = daysOff();
  if (!state.sessions.length) return `<button class="card alert" data-go="#/comeback"><div><b>New to training?</b><div class="muted">No idea what weight to pick? Start light — after your first set the app works out your working weight.</div></div>${icon('chev')}</button>`;
  if (d >= 14) return `<button class="card alert" data-go="#/comeback"><div><b>Coming back after ${d} days?</b><div class="muted">See your starting weights for each exercise, adjusted for the time off.</div></div>${icon('chev')}</button>`;
  return '';
}

on({
  changeToday: () => {
    sheet(`<h3>Pick a routine</h3><div class="list">${pickList()}</div>`, { tall: true });
  },
  pickToday: (el) => { closeSheet(); setTimeout(() => startSheet(el.dataset.id), 200); },
  freestyle: () => { if (state.active) return nav('#/workout'); startEmpty(); },
});
import { TEMPLATES } from './data.js';
function pickList() {
  const p = todaysPlan();
  const mine = state.routines.map((r) => item(r)).join('');
  return `${p && p.routineId ? `<div class="grp">Scheduled</div>${item(getRoutine(p.routineId))}` : ''}${mine ? `<div class="grp">My routines</div>${mine}` : ''}<div class="grp">Templates</div>${TEMPLATES.map(item).join('')}`;
  function item(r) { return `<button class="li" data-act="pickToday" data-id="${r.id}"><div><div class="li-t">${esc(r.name)}</div><div class="li-s">${r.items.length} exercises · ${musclesOf(r).join(', ')}</div></div>${icon('chev')}</button>`; }
}

// ---------- Schedule ----------
function viewSchedule() {
  const sch = state.schedule;
  const opts = planOptions(sch, getRoutine, getEx);
  const n = DAYS.filter((d) => sch.days[d]).length;
  const routines = [...state.routines, ...TEMPLATES];
  return `<header class="page-head"><button class="iconbtn" data-go="#/today" aria-label="Back">${icon('back')}</button><h1>Training schedule</h1></header>
  <p class="muted">Set once, it repeats every week until you change it.</p>
  <div class="card sched">${DAYS.map((d) => `<div class="sched-row"><span>${DAY_NAMES[d]}</span><div class="seg sm">${[['', 'Off'], ['am', 'AM'], ['lunch', 'Lunch'], ['pm', 'PM']].map(([v, l]) => `<button class="${(sch.days[d] || '') === v ? 'sel' : ''}" data-act="schedDay" data-d="${d}" data-v="${v}">${l}</button>`).join('')}</div></div>`).join('')}</div>
  ${n ? `<h2 class="section">Recommended splits for ${n} day${n > 1 ? 's' : ''}</h2>
  <p class="muted sm">Arranged around your rest days so the same muscles aren't trained on back-to-back days.</p>
  ${opts.map((o, i) => `<button class="card opt ${sch.splitName === o.name ? 'sel' : ''}" data-act="pickSplit" data-i="${i}">
     <div class="opt-h"><b>${esc(o.name)}</b>${i === 0 ? '<span class="pill">recommended</span>' : ''}<span class="pill ${o.rating.key}">${o.rating.label}</span></div>
     <div class="opt-days">${DAYS.filter((d) => o.assignments[d]).map((d) => `<span><i>${DAY_NAMES[d].slice(0, 3)}</i>${esc(getRoutine(o.assignments[d]).name)}</span>`).join('')}</div></button>`).join('')}
  <h2 class="section">Fine-tune each day</h2>
  <div class="card">${DAYS.filter((d) => sch.days[d]).map((d) => `<label class="sched-pick"><span>${DAY_NAMES[d]} · ${SLOTS[sch.days[d]]}</span><select data-on="assignDay" data-d="${d}">${routines.map((r) => `<option value="${r.id}" ${sch.assignments[d] === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>`).join('')}</div>
  <p class="hint">Lunch sessions default to an express version (first 5 exercises, max 3 sets). You can switch this off in Settings.</p>` : ''}`;
}
function applySplit(i) {
  const opts = planOptions(state.schedule, getRoutine, getEx);
  const o = opts[i] || opts[0];
  if (!o) { state.schedule.assignments = {}; state.schedule.splitName = null; return; }
  state.schedule.assignments = { ...o.assignments };
  state.schedule.splitName = o.name;
}
on({
  schedDay: (el) => {
    const sch = state.schedule;
    if (el.dataset.v) sch.days[el.dataset.d] = el.dataset.v; else delete sch.days[el.dataset.d];
    const opts = planOptions(sch, getRoutine, getEx);
    const idx = Math.max(0, opts.findIndex((o) => o.name === sch.splitName));
    applySplit(idx);
    sch.updatedAt = new Date().toISOString();
    save(); render();
  },
  pickSplit: (el) => { applySplit(+el.dataset.i); save(); render(); toast('Plan updated'); },
  assignDay: (el) => { state.schedule.assignments[el.dataset.d] = el.value; save(); },
});

// ---------- Settings ----------
function viewSettings() {
  const s = state.settings;
  const segs = (key, opts) => `<div class="seg sm">${opts.map(([v, l]) => `<button class="${String(s[key]) === String(v) ? 'sel' : ''}" data-act="setSetting" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  return `<header class="page-head"><button class="iconbtn" data-go="#/today" aria-label="Back">${icon('back')}</button><h1>Settings</h1></header>
  <div class="card settings">
    <div class="set-row"><span>Theme</span>${segs('theme', [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}</div>
    <div class="set-row"><span>Units</span>${segs('units', [['kg', 'kg'], ['lb', 'lb']])}</div>
    <div class="set-row"><span>Rest timer</span>${segs('restScale', [[0.75, 'Shorter'], [1, 'Standard'], [1.25, 'Longer']])}</div>
    <div class="set-row"><span>Express lunch sessions</span>${segs('expressLunch', [[true, 'On'], [false, 'Off']])}</div>
    <div class="set-row"><span>Voice logging button</span>${segs('voice', [[true, 'On'], [false, 'Off']])}</div>
    <button class="set-row link" data-go="#/schedule"><span>Training schedule</span>${icon('chev')}</button>
  </div>
  <h2 class="section">Your data</h2>
  <div class="card">
    <p class="muted sm">Everything is stored on this phone only, with no account and no cloud. ${state.lastBackup ? 'Last backup: ' + fmtDay(state.lastBackup) + '.' : 'Not backed up yet.'}</p>
    <div class="row gap wrap"><button class="btn ghost grow" data-act="exportJson">Back up (JSON)</button><button class="btn ghost grow" data-act="importJson">Restore backup</button><button class="btn ghost grow" data-act="exportCsv">Export sets (CSV)</button></div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>
  </div>
  <h2 class="section">How suggestions work</h2>
  <div class="card prose">
    <p><b>Double progression.</b> Each exercise has a rep range (e.g. 8–12). Keep the weight the same and add reps each session. Once every set hits the top of the range with at least 1 rep left in the tank, the weight goes up by the smallest step that machine allows and reps drop back to the bottom. Then you climb again.</p>
    <p><b>Reps left in the tank.</b> After each set you rate it: 0 = nothing left, +1 to +3 = reps you could still have done, +4 = too easy. If you fall short of the target, the set is logged as minus the missed reps (target 8, got 5 → −3). Suggestions use the average across all sets.</p>
    <p><b>Rules.</b> All sets at the top of the range, avg ≥ +1 → weight up. Avg ≥ +4 → bigger jump. Targets hit → add a rep. Some sets short → repeat. Short twice in a row, or avg ≤ −2 → drop a step. No progress for 3 sessions → suggests a lighter week or a different variant.</p>
    <p><b>Struggling on a later set?</b> If you're going to miss the target by 1–2 reps, keep the weight and do what you can: that's normal fatigue and still a productive set. If you'd miss by 3 or more, drop the weight one step and hit the reps instead. The app does this for you: after a set that misses by 3+, it lowers the next set's weight to one that should land near the target.</p>
    <p><b>Weights per set.</b> If you change weight between sets (e.g. 20 → 22.5 → 25), the app remembers each set's weight and plans the same pattern next time, shifted up or down. A drop at the end because you were tired is planned back at your top weight.</p>
    <p><b>Coming back after a break.</b> Strength holds for about 3 weeks off, then fades. After 3–5 weeks off, weights start 8% lighter; after 5–10 weeks, 15%; longer breaks 20–30%. Your first set then recalibrates, and the app climbs two steps at a time back to your previous best.</p>
    <p><b>Each side.</b> Single-arm and single-leg exercises log left and right separately, and progression follows your weaker side.</p>
    <p><b>Each machine is tracked separately.</b> A cable shoulder press and a dumbbell shoulder press keep their own weights, history and suggestions.</p>
  </div>
  <h2 class="section">Paid connections (off)</h2>
  <div class="card">
    <div class="soon">${icon('heart')}<div><b>Apple Health / Fitness</b><span>Only native iPhone apps can use Apple Health, and that needs a paid Apple Developer account. Export CSV for now.</span></div></div>
    <div class="soon">${icon('camera')}<div><b>Photo → machine recognition</b><span>Needs a Claude API key (paid, separate from Claude Pro).</span></div></div>
    <div class="soon">${icon('sparkle')}<div><b>AI meal plans & Boditrax screenshot reading</b><span>Same — needs a Claude API key.</span></div></div>
  </div>
  <h2 class="section">Install on iPhone</h2>
  <div class="card prose"><p>Open this page in <b>Safari</b> → tap <b>Share</b> → <b>Add to Home Screen</b>. It then opens full-screen like an app and works offline.</p></div>
  <button class="btn ghost danger-text wide mt" data-act="resetAll">Erase all data</button>
  <p class="hint center">Overload · v1.2.1</p>`;
}

function download(name, text, type) {
  const blob = new Blob([text], { type });
  const file = new File([blob], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: name }).catch(() => {});
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
}
on({
  setSetting: (el) => {
    let v = el.dataset.v;
    if (v === 'true') v = true; else if (v === 'false') v = false; else if (!Number.isNaN(+v) && v !== '') v = +v;
    state.settings[el.dataset.k] = v; save(); applyTheme(); render();
  },
  exportJson: () => { state.lastBackup = new Date().toISOString(); save(true); download(`overload-backup-${isoDate()}.json`, JSON.stringify(state), 'application/json'); },
  importJson: () => {
    const inp = document.getElementById('importFile') || Object.assign(document.createElement('input'), { type: 'file', accept: '.json' });
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data || !Array.isArray(data.sessions)) throw new Error('bad');
        confirmSheet('Restore backup?', `This replaces everything on this phone with the backup (${data.sessions.length} workouts).`, 'Restore', () => { replaceState(data); applyTheme(); toast('Backup restored'); nav('#/today'); });
      } catch { toast("That file isn't an Overload backup"); }
    };
    inp.click();
  },
  exportCsv: () => {
    const rows = [['date', 'workout', 'exercise', 'equipment', 'set', 'weight_kg', 'reps', 'target', 'reps_in_tank']];
    for (const s of state.sessions) for (const e of s.entries) { const ex = getEx(e.exId); e.sets.forEach((x, i) => rows.push([s.date.slice(0, 10), s.name, ex?.name || e.exId, ex?.eq || '', i + 1, x.w, x.reps, e.target, x.effort])); }
    download(`overload-sets-${isoDate()}.csv`, rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  },
  resetAll: () => confirmSheet('Erase everything?', 'All workouts, routines, Boditrax readings and settings will be deleted from this phone. Back up first if unsure.', 'Erase all', () => { resetState(); applyTheme(); nav('#/today'); }),
});

// ---------- router & shell ----------
const TABS = [['today', 'Today', 'today'], ['routines', 'Routines', 'dumbbell'], ['progress', 'Progress', 'chart'], ['body', 'Body', 'body'], ['food', 'Food', 'food']];

function route() {
  const parts = (location.hash || '#/today').slice(2).split('?')[0].split('/');
  const q = new URLSearchParams((location.hash.split('?')[1]) || '');
  const [p, id] = parts;
  switch (p) {
    case 'workout': return ['workout', viewWorkout()];
    case 'routines': return ['routines', viewRoutines()];
    case 'routine': return ['routines', viewRoutineEdit(id)];
    case 'progress': return ['progress', viewProgress()];
    case 'exercise': return ['progress', viewExercise(id)];
    case 'session': return ['progress', viewSession(id, q.get('done') === '1' || justFinished === id)];
    case 'body': return ['body', id ? viewBodyForm(id) : viewBody()];
    case 'food': return ['food', viewFood()];
    case 'schedule': return ['today', viewSchedule()];
    case 'settings': return ['today', viewSettings()];
    case 'comeback': return ['progress', viewComeback()];
    default: return ['today', viewToday()];
  }
}
let justFinished = null;
let lastHash = null;

function draw() {
  const [tab, html] = route();
  const view = document.getElementById('view');
  const keepScroll = lastHash === location.hash;
  const y = window.scrollY;
  view.innerHTML = html;
  if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
  lastHash = location.hash;
  const a = state.active;
  document.getElementById('tabs').innerHTML = TABS.map(([k, l, ic]) => `<button class="tab ${tab === k && !location.hash.startsWith('#/workout') ? 'sel' : ''}" data-go="#/${k}">${icon(ic)}<span>${l}</span></button>`).join('')
    + (a && !location.hash.startsWith('#/workout') ? `<button class="tab-live" data-go="#/workout">${icon('timer')} ${esc(a.name)} · resume</button>` : '');
  document.getElementById('restslot').innerHTML = location.hash.startsWith('#/workout') ? restBar() : '';
  document.body.classList.toggle('in-workout', location.hash.startsWith('#/workout'));
}
setRender(draw);

window.addEventListener('hashchange', () => { if (sheetOpen()) closeSheet(); draw(); });

// delegated events
document.addEventListener('click', (e) => {
  const go = e.target.closest('[data-go]');
  if (go) { e.preventDefault(); nav(go.dataset.go); return; }
  const back = e.target.closest('[data-back]');
  if (back) { history.length > 1 ? history.back() : nav('#/progress'); return; }
  const act = e.target.closest('[data-act]');
  if (act && actions[act.dataset.act]) { e.preventDefault(); actions[act.dataset.act](act, e); }
});
document.addEventListener('input', (e) => { const el = e.target.closest('[data-on]'); if (el && actions[el.dataset.on]) actions[el.dataset.on](el, e); });
document.addEventListener('change', (e) => { const el = e.target.closest('[data-on]'); if (el && actions[el.dataset.on] && el.tagName !== 'SELECT') { el._commit = true; actions[el.dataset.on](el, e); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSheet(); });
on({ closeSheet: () => closeSheet() });

// mark sessions finished in this run to show the "saved" card
const origFinish = actions.finishNow;
actions.finishNow = (...args) => { const id = state.active?.id; justFinished = id; origFinish(...args); };

// boot
applyTheme();
draw();
window.__overloadBooted = true;
try { sessionStorage.removeItem('overload-repair'); } catch {}
ensureTicker();
requestPersist();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('./sw.js').then((r) => r.update()).catch(() => {});
  // when an update installs, reload once so the new version shows straight away (data is saved first)
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloaded) return; reloaded = true; save(true); location.reload(); });
}

// iOS Home Screen apps: after the keyboard closes the viewport can stay shrunk, leaving a black band at the
// bottom. Force WebKit to re-measure when that happens.
let maxH = window.innerHeight;
addEventListener('resize', () => { maxH = Math.max(maxH, window.innerHeight); });
document.addEventListener('focusout', () => {
  setTimeout(() => {
    const t = document.activeElement;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (window.innerHeight < maxH - 4) {
      const y = window.scrollY;
      document.body.style.display = 'none'; void document.body.offsetHeight; document.body.style.display = '';
      window.scrollTo(0, y);
    }
  }, 150);
});
window.__overload = { state, actions };
