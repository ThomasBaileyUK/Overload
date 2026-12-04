// First-launch setup: 1) your numbers, 2) activity + training schedule.
// Shown at launch until both are filled in, unless the person chooses "Don't ask again".
import { state, save, getRoutine, getEx, profileDone, scheduleDone, latestBoditrax } from './store.js';
import { DAYS, DAY_NAMES } from './data.js';
import { planOptions } from './splits.js';
import { LIFESTYLE } from './nutrition.js';
import { esc, on, render, toast, heightField, weightField, readHeight, readWeight, icon } from './ui.js';

let laterThisLaunch = false;
let page = 1;

export function shouldShowSetup() {
  return !state.onboarding.dismissed && !laterThisLaunch && (!profileDone() || !scheduleDone());
}

export function applyBestSplit() {
  const opts = planOptions(state.schedule, getRoutine, getEx);
  const keep = opts.find((o) => o.name === state.schedule.splitName);
  const o = keep || opts[0];
  state.schedule.assignments = o ? { ...o.assignments } : {};
  state.schedule.splitName = o ? o.name : null;
  state.schedule.updatedAt = new Date().toISOString();
}

export function openSetup(startPage) {
  page = startPage || (profileDone() ? 2 : 1);
  let root = document.getElementById('onboard');
  if (!root) { root = document.createElement('div'); root.id = 'onboard'; document.body.appendChild(root); }
  root.hidden = false;
  document.body.classList.add('onboarding');
  draw();
}
function close() {
  const root = document.getElementById('onboard');
  if (root) { root.hidden = true; root.innerHTML = ''; }
  document.body.classList.remove('onboarding');
  render();
}

function dots() { return `<div class="ob-dots"><i class="${page === 1 ? 'on' : 'done'}"></i><i class="${page === 2 ? 'on' : ''}"></i></div>`; }
function later() {
  return `<div class="ob-later"><button class="linkbtn" data-act="obLater">Remind me later</button><span>·</span><button class="linkbtn muted" data-act="obNever">Don't ask again</button></div>`;
}

function page1() {
  const p = state.profile, b = latestBoditrax();
  const kg = b?.weight || p.weightKg;
  return `<div class="ob-top">${dots()}<div class="ob-step">Step 1 of 2</div></div>
  <div class="ob-hero"><h1>Welcome to Overload</h1><p class="muted">Two quick steps so your calories, training plan and body map fit you. You can change anything later.</p></div>
  <div class="ob-card">
    <div class="ufield"><div class="ufield-h"><span>Sex</span></div>
      <div class="seg">${[['male', 'Male'], ['female', 'Female']].map(([v, l]) => `<button class="${p.sexSet && p.sex === v ? 'sel' : ''}" data-act="obSex" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="hint">Used for the calorie formula and the body figure.</div></div>
    <div class="ufield"><div class="ufield-h"><span>Age</span></div><div class="pair"><input id="ob-age" type="number" inputmode="numeric" value="${p.age ?? ''}" placeholder="32"><span>years</span></div></div>
    ${heightField('ob-h', p.heightCm, state.settings.heightUnit)}
    ${weightField('ob-w', kg, state.settings.bodyUnit, b?.weight ? 'From your latest Boditrax reading.' : '')}
  </div>
  <div class="ob-actions"><button class="btn primary wide" data-act="obNext">Next ${icon('chev')}</button>${later()}</div>`;
}

function page2() {
  const sch = state.schedule;
  const n = DAYS.filter((d) => sch.days[d]).length;
  const opt = n ? planOptions(sch, getRoutine, getEx).find((o) => o.name === sch.splitName) : null;
  return `<div class="ob-top"><button class="iconbtn sm" data-act="obBack" aria-label="Back">${icon('back')}</button>${dots()}<div class="ob-step">Step 2 of 2</div></div>
  <div class="ob-hero"><h1>Your week</h1><p class="muted">How active you are outside the gym, and when you train.</p></div>
  <div class="ob-card">
    <div class="ufield-h"><span>Day-to-day activity</span></div>
    <div class="ob-opts">${Object.entries(LIFESTYLE).map(([k, v]) => `<button class="ob-opt ${state.profile.lifestyle === k ? 'sel' : ''}" data-act="obLife" data-k="${k}">${esc(v.label)}</button>`).join('')}</div>
  </div>
  <div class="ob-card">
    <div class="ufield-h"><span>Training days</span><span class="muted sm">repeats every week</span></div>
    ${DAYS.map((d) => `<div class="sched-row"><span>${DAY_NAMES[d].slice(0, 3)}</span><div class="seg sm">${[['', 'Off'], ['am', 'AM'], ['lunch', 'Lunch'], ['pm', 'PM']].map(([v, l]) => `<button class="${(sch.days[d] || '') === v ? 'sel' : ''}" data-act="obDay" data-d="${d}" data-v="${v}">${l}</button>`).join('')}</div></div>`).join('')}
    ${opt ? `<div class="ob-plan">${icon('check')}<div><b>${esc(opt.name)}</b> · ${esc(opt.rating.label)}<div class="muted sm">${DAYS.filter((d) => opt.assignments[d]).map((d) => `${DAY_NAMES[d].slice(0, 3)}: ${esc(getRoutine(opt.assignments[d]).name)}`).join(' · ')}</div></div></div>` : ''}
  </div>
  <div class="ob-actions"><button class="btn primary wide" data-act="obFinish" ${n ? '' : 'disabled'}>${n ? 'Finish' : 'Pick at least one day'}</button>${later()}</div>`;
}

function neverDialog() {
  return `<div class="ob-hero center"><div class="big-ic">${icon('gear')}</div><h1>No problem</h1><p class="muted">You can add these any time:</p></div>
  <div class="ob-card ob-where">
    <div><b>Your numbers</b><span>Food tab → Your numbers</span></div>
    <div><b>Training schedule</b><span>Today → This week → Edit schedule, or Settings → Training schedule</span></div>
  </div>
  <div class="ob-actions"><button class="btn primary wide" data-act="obClose">Got it</button></div>`;
}

function draw(html) {
  const root = document.getElementById('onboard');
  root.innerHTML = `<div class="ob-wrap">${html || (page === 1 ? page1() : page2())}</div>`;
  root.scrollTop = 0;
}

function savePage1() {
  const age = parseInt(document.getElementById('ob-age')?.value, 10);
  if (age >= 13 && age <= 100) state.profile.age = age;
  const cm = readHeight('ob-h'); if (cm) state.profile.heightCm = cm;
  const kg = readWeight('ob-w'); if (kg && !latestBoditrax()?.weight) state.profile.weightKg = kg;
  save(true);
}

on({
  obSex: (el) => { state.profile.sex = el.dataset.v; state.profile.sexSet = true; save(); el.parentElement.querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b === el)); },
  obNext: () => { savePage1(); page = 2; draw(); },
  obBack: () => { page = 1; draw(); },
  obLife: (el) => { state.profile.lifestyle = el.dataset.k; save(); draw(); },
  obDay: (el) => {
    if (el.dataset.v) state.schedule.days[el.dataset.d] = el.dataset.v; else delete state.schedule.days[el.dataset.d];
    applyBestSplit(); save(); draw();
  },
  obFinish: () => { state.onboarding.done = true; save(true); close(); toast(profileDone() ? "You're all set" : 'Schedule saved. Add your numbers in Food when ready', 3000); },
  obLater: () => { if (page === 1) savePage1(); laterThisLaunch = true; close(); },
  obNever: () => { if (page === 1) savePage1(); state.onboarding.dismissed = true; save(true); draw(neverDialog()); },
  obClose: () => close(),
});
