import { state, save as saveState } from './store.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const LB = 2.20462;
export const units = () => state.settings.units;
const trim = (x) => String(Math.round(x * 100) / 100);

export function dispW(kg) {
  if (kg == null || Number.isNaN(kg)) return '–';
  if (units() === 'lb') return trim(Math.round(kg * LB * 2) / 2);
  return trim(kg);
}
export function wLabel(kg) { return kg == null ? '–' : `${dispW(kg)} ${units()}`; }
export function toKg(v) { const n = parseFloat(v); if (Number.isNaN(n)) return null; return units() === 'lb' ? Math.round((n / LB) * 1000) / 1000 : n; }
export function dispStep(stepKg) {
  if (units() !== 'lb') return stepKg;
  return stepKg <= 1.25 ? 2.5 : stepKg <= 2.5 ? 5 : 10;
}
/** step a kg value by n display-steps, snapping cleanly in the display unit */
export function stepWeight(kg, stepKg, n) {
  if (units() === 'lb') {
    const s = dispStep(stepKg);
    const cur = Math.round(((kg || 0) * LB) / s) * s;
    return Math.max(0, (cur + n * s) / LB);
  }
  const cur = Math.round((kg || 0) / stepKg) * stepKg;
  return Math.max(0, Math.round((cur + n * stepKg) * 100) / 100);
}

export function fmtEffort(e) {
  if (e == null) return '';
  return e > 0 ? `+${e}` : String(e);
}
export function effortClass(e) { return e == null ? '' : e < 0 ? 'neg' : e === 0 ? 'zero' : e >= 4 ? 'easy' : 'pos'; }

export function fmtDur(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}
export function clock(sec) { sec = Math.max(0, Math.ceil(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }
export function fmtDay(iso) { return new Date(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }

// ---------- action registry ----------
export const actions = {};
export function on(map) { Object.assign(actions, map); }

let renderFn = () => {};
export function setRender(fn) { renderFn = fn; }
export function render() { renderFn(); }
export function nav(hash) { if (location.hash === hash) render(); else location.hash = hash; }
// In-app history so Back returns to wherever you came from
export const navStack = [];
let replacing = false;
export function trackNav(h) {
  if (replacing) { replacing = false; navStack[navStack.length - 1] = h; return; }
  if (navStack.length >= 2 && navStack[navStack.length - 2] === h) navStack.pop(); else navStack.push(h);
}
export function navReplace(hash) { replacing = true; location.replace(hash); }
export function goBack(fallback = '#/today') { if (navStack.length > 1) history.back(); else nav(fallback); }

// ---------- sheet ----------
let sheetClose = null;
export function sheet(html, { onClose, tall } = {}) {
  const root = document.getElementById('sheet');
  root.innerHTML = `<div class="sheet-backdrop" data-act="closeSheet"></div><div class="sheet-panel ${tall ? 'tall' : ''}" role="dialog" aria-modal="true"><div class="sheet-grab"></div><button class="sheet-x" data-act="closeSheet" aria-label="Close"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button><div class="sheet-body">${html}</div></div>`;
  root.hidden = false;
  requestAnimationFrame(() => root.classList.add('open'));
  sheetClose = onClose || null;
  return root.querySelector('.sheet-body');
}
export function updateSheet(html) { const b = document.querySelector('#sheet .sheet-body'); if (b) b.innerHTML = html; }
export function closeSheet() {
  const root = document.getElementById('sheet');
  if (root.hidden) return;
  root.classList.remove('open');
  const fn = sheetClose; sheetClose = null;
  setTimeout(() => { root.hidden = true; root.innerHTML = ''; }, 180);
  if (fn) fn();
}
export const sheetOpen = () => !document.getElementById('sheet').hidden;

let toastT = null;
export function toast(msg, ms = 2400) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.hidden = false; el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.classList.remove('show'); setTimeout(() => (el.hidden = true), 200); }, ms);
}

export function confirmSheet(title, body, okLabel, onOk, danger = true) {
  sheet(`<h3>${esc(title)}</h3><p class="muted">${esc(body)}</p><div class="row gap"><button class="btn ghost grow" data-act="closeSheet">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'} grow" data-act="confirmOk">${esc(okLabel)}</button></div>`);
  actions.confirmOk = () => { closeSheet(); onOk(); };
}

export function icon(name) {
  const p = {
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4M8 22h8"/>',
    swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    chev: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
    dots: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    today: '<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/>',
    dumbbell: '<path d="M6 7v10M18 7v10M3 9.5v5M21 9.5v5M6 12h12"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    body: '<circle cx="12" cy="4.5" r="2.5"/><path d="M5 9h14M12 9v6M12 15l-3.5 7M12 15l3.5 7"/>',
    food: '<path d="M7 2v8a2 2 0 0 0 4 0V2M9 10v12M17 2c-2 2-3 4-3 7s1 4 3 4v9"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  }[name] || '';
  return `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

// ---------- sound (rest timer) ----------
let ctx = null;
export function unlockAudio() {
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {}
}
export function beep() {
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    [0, 0.22, 0.44].forEach((d, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = i === 2 ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, now + d); g.gain.exponentialRampToValueAtTime(0.35, now + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + d + 0.18);
      o.connect(g).connect(ctx.destination); o.start(now + d); o.stop(now + d + 0.2);
    });
  } catch {}
}

// ---------- body measurements (height cm / ft-in, body weight kg / st-lb) ----------
const r1 = (x) => Math.round(x * 10) / 10;
export function cmToFtIn(cm) { let tin = cm / 2.54, ft = Math.floor(tin / 12), inch = Math.round(tin - ft * 12); if (inch === 12) { ft++; inch = 0; } return { ft, inch }; }
export function kgToStLb(kg) { const lb = kg * 2.20462; let st = Math.floor(lb / 14), l = r1(lb - st * 14); if (l >= 14) { st++; l = 0; } return { st, lb: l }; }
export function fmtHeight(cm, unit) { if (!cm) return '–'; if (unit === 'ft') { const { ft, inch } = cmToFtIn(cm); return `${ft}′ ${inch}″`; } return `${Math.round(cm)} cm`; }
export function fmtBodyWeight(kg, unit) { if (!kg) return '–'; if (unit === 'st') { const { st, lb } = kgToStLb(kg); return `${st} st ${lb} lb`; } return `${r1(kg)} kg`; }

/** Height field with its own cm / ft-in toggle. `id` prefixes the inputs. */
export function heightField(id, cm, unit) {
  const seg = `<div class="seg xs">${[['cm', 'cm'], ['ft', 'ft in']].map(([v, l]) => `<button type="button" class="${unit === v ? 'sel' : ''}" data-act="unitToggle" data-u="heightUnit" data-v="${v}">${l}</button>`).join('')}</div>`;
  const inputs = unit === 'ft'
    ? (() => { const v = cm ? cmToFtIn(cm) : { ft: '', inch: '' }; return `<div class="pair"><input id="${id}-ft" type="number" inputmode="numeric" value="${v.ft}" placeholder="5"><span>ft</span><input id="${id}-in" type="number" inputmode="numeric" value="${v.inch}" placeholder="11"><span>in</span></div>`; })()
    : `<div class="pair"><input id="${id}-cm" type="number" inputmode="decimal" value="${cm ? Math.round(cm) : ''}" placeholder="180"><span>cm</span></div>`;
  return `<div class="ufield"><div class="ufield-h"><span>Height</span>${seg}</div>${inputs}</div>`;
}
export function weightField(id, kg, unit, note = '') {
  const seg = `<div class="seg xs">${[['kg', 'kg'], ['st', 'st lb']].map(([v, l]) => `<button type="button" class="${unit === v ? 'sel' : ''}" data-act="unitToggle" data-u="bodyUnit" data-v="${v}">${l}</button>`).join('')}</div>`;
  const inputs = unit === 'st'
    ? (() => { const v = kg ? kgToStLb(kg) : { st: '', lb: '' }; return `<div class="pair"><input id="${id}-st" type="number" inputmode="numeric" value="${v.st}" placeholder="12"><span>st</span><input id="${id}-lb" type="number" inputmode="decimal" value="${v.lb}" placeholder="7"><span>lb</span></div>`; })()
    : `<div class="pair"><input id="${id}-kg" type="number" inputmode="decimal" value="${kg ? r1(kg) : ''}" placeholder="80"><span>kg</span></div>`;
  return `<div class="ufield"><div class="ufield-h"><span>Weight</span>${seg}</div>${inputs}${note ? `<div class="hint">${note}</div>` : ''}</div>`;
}
const num = (id) => { const el = document.getElementById(id); if (!el || el.value === '') return null; const n = parseFloat(el.value.replace(',', '.')); return Number.isNaN(n) ? null : n; };
export function readHeight(id) {
  if (document.getElementById(id + '-cm')) { const c = num(id + '-cm'); return c && c > 50 && c < 260 ? c : null; }
  const ft = num(id + '-ft'), inch = num(id + '-in') || 0;
  if (ft == null) return null;
  const c = (ft * 12 + inch) * 2.54; return c > 50 && c < 260 ? Math.round(c * 10) / 10 : null;
}
export function readWeight(id) {
  if (document.getElementById(id + '-kg')) { const k = num(id + '-kg'); return k && k > 20 && k < 400 ? k : null; }
  const st = num(id + '-st'), lb = num(id + '-lb') || 0;
  if (st == null) return null;
  const k = (st * 14 + lb) / 2.20462; return k > 20 && k < 400 ? Math.round(k * 10) / 10 : null;
}

// switching a height/weight unit keeps what was typed
on({
  unitToggle: (el) => {
    const box = el.closest('.ufield'); const inp = box.querySelector('input');
    const id = inp.id.replace(/-(cm|ft|in|kg|st|lb)$/, '');
    const v = el.dataset.v;
    let html;
    if (el.dataset.u === 'heightUnit') { const cm = readHeight(id); state.settings.heightUnit = v; html = heightField(id, cm, v); }
    else { const kg = readWeight(id); state.settings.bodyUnit = v; html = weightField(id, kg, v, box.querySelector('.hint')?.innerHTML || ''); }
    saveState();
    box.outerHTML = html;
  },
});
