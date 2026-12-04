// State + persistence (on-device localStorage). All weights stored in kg.
import { EXERCISES, TEMPLATES, KIND_REST, DAYS } from './data.js';

const KEY = 'overload:v1';

const DEFAULT = () => ({
  v: 1,
  settings: { units: 'kg', theme: 'system', expressLunch: true, restScale: 1, voice: true, heightUnit: 'cm', bodyUnit: 'kg' },
  onboarding: { dismissed: false, done: false },
  profile: { sex: 'male', age: null, heightCm: null, lifestyle: 'light', goal: 'lean-gain' },
  schedule: { days: {}, splitName: null, assignments: {}, updatedAt: null },
  routines: [],
  exSettings: {},
  customExercises: [],
  sessions: [],
  active: null,
  boditrax: [],
  mealPlans: {},
  mealPrefs: { diets: [], avoid: '', snacks: 2 },
  foodLog: {},
  myFoods: [],
  myMeals: [],
  foodUse: {},
  foodPins: [],
  mealDraft: null,
  lastBackup: null,
  boditraxSnooze: null,
});

export let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT();
    const s = JSON.parse(raw);
    const d = DEFAULT();
    return { ...d, ...s, settings: { ...d.settings, ...s.settings }, profile: { ...d.profile, ...s.profile }, schedule: { ...d.schedule, ...s.schedule }, mealPrefs: { ...d.mealPrefs, ...s.mealPrefs }, onboarding: { ...d.onboarding, ...s.onboarding } };
  } catch (e) {
    console.error('load failed', e);
    return DEFAULT();
  }
}

let t = null;
export function save(now = false) {
  clearTimeout(t);
  const write = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.error('save failed', e); } };
  if (now) write(); else t = setTimeout(write, 150);
}
addEventListener('pagehide', () => save(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) save(true); });

export function replaceState(s) {
  const d = DEFAULT();
  state = { ...d, ...s, settings: { ...d.settings, ...s.settings }, profile: { ...d.profile, ...s.profile }, schedule: { ...d.schedule, ...s.schedule } };
  save(true);
}
export function resetState() { state = DEFAULT(); save(true); }

export async function requestPersist() {
  try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch {}
  return false;
}

// ---------- exercises ----------
const BASE = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
export function allExercises() { return [...EXERCISES, ...state.customExercises].map((e) => getEx(e.id)); }
export function getEx(id) {
  const base = BASE[id] || state.customExercises.find((e) => e.id === id);
  if (!base) return null;
  const o = state.exSettings[id] || {};
  return { ...base, step: o.step ?? base.step, range: o.range ?? base.range, rest: o.rest ?? KIND_REST[base.kind] ?? 90, notes: o.notes || '', uni: o.uni ?? !!base.uni, lastFail: o.lastFail ?? true, custom: !BASE[id] };
}
export function setExSetting(id, patch) { state.exSettings[id] = { ...(state.exSettings[id] || {}), ...patch }; save(); }
export function variantsOf(mv) { return allExercises().filter((e) => e.mv === mv); }

// ---------- routines ----------
export function getRoutine(id) { return TEMPLATES.find((t) => t.id === id) || state.routines.find((r) => r.id === id) || null; }
export function allRoutines() { return [...state.routines, ...TEMPLATES]; }
export function uid(p = 'id') { return p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

// ---------- history ----------
export function historyFor(exId) {
  const out = [];
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    for (const e of s.entries) if (e.exId === exId && e.sets.length) out.push({ date: s.date, target: e.target, sets: e.sets, sessionId: s.id, note: e.note || '' });
  }
  return out; // newest first
}
export function lastSessionDate() { const s = state.sessions[state.sessions.length - 1]; return s ? new Date(s.date) : null; }
export function lastUsed(exId) { const h = historyFor(exId); return h[0] || null; }

// ---------- dates ----------
export function dayKey(d = new Date()) { return DAYS[(d.getDay() + 6) % 7]; }
export function isoDate(d = new Date()) { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
export function weekStart(d = new Date()) { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export function weekKey(d = new Date()) { return isoDate(weekStart(d)); }

// ---------- schedule helpers ----------
export function todaysPlan(d = new Date()) {
  const k = dayKey(d);
  const slot = state.schedule.days[k];
  if (!slot) return null;
  return { day: k, slot, routineId: state.schedule.assignments[k] || null };
}
export function nextPlanned(from = new Date()) {
  for (let i = 1; i <= 7; i++) {
    const d = new Date(from); d.setDate(d.getDate() + i);
    const p = todaysPlan(d);
    if (p) return { ...p, date: d };
  }
  return null;
}
export function sessionsInWeek(d = new Date()) {
  const ws = weekStart(d).getTime(), we = ws + 7 * 864e5;
  return state.sessions.filter((s) => { const t = new Date(s.date).getTime(); return t >= ws && t < we; });
}

// ---------- Boditrax reminder ----------
// Weekly reading due at the end of Monday's session (or the first session of the week if you don't train Monday).
export function boditraxReminderDay() {
  if (state.schedule.days.mon) return 'mon';
  return DAYS.find((d) => state.schedule.days[d]) || 'mon';
}
export function boditraxThisWeek(d = new Date()) {
  const wk = weekKey(d);
  return state.boditrax.find((b) => weekKey(new Date(b.date + 'T12:00')) === wk) || null;
}
export function boditraxDue(d = new Date()) {
  if (boditraxThisWeek(d)) return false;
  const rd = boditraxReminderDay();
  const idx = DAYS.indexOf(rd);
  const todayIdx = (d.getDay() + 6) % 7;
  if (todayIdx < idx) return false;
  // due once a session has been finished on/after the reminder day this week
  const done = sessionsInWeek(d).some((s) => (new Date(s.date).getDay() + 6) % 7 >= idx);
  return done;
}
export function latestBoditrax() { return state.boditrax.slice().sort((a, b) => b.date.localeCompare(a.date))[0] || null; }

// ---------- first-launch setup ----------
export function bodyWeightKg() { return latestBoditrax()?.weight || state.profile.weightKg || null; }
export function profileDone() { const p = state.profile; return !!(p.age && p.heightCm && bodyWeightKg()); }
export function scheduleDone() { return DAYS.some((d) => state.schedule.days[d]); }
