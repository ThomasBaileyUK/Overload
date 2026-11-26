import { INGREDIENTS, RECIPES, DIETS } from './food.js';

export const LIFESTYLE = {
  sedentary: { label: 'Mostly sitting (<5k steps/day)', f: 1.2 },
  light: { label: 'Desk job + some walking (5–8k steps)', f: 1.3 },
  moderate: { label: 'On my feet a lot (8–12k steps)', f: 1.45 },
  active: { label: 'Physical job / 12k+ steps', f: 1.6 },
};

export const GOALS = {
  lose: { label: 'Lose fat', pct: -0.2, protein: 2.2 },
  'lose-gentle': { label: 'Lose fat (gentle)', pct: -0.1, protein: 2.0 },
  maintain: { label: 'Maintain', pct: 0, protein: 1.8 },
  'lean-gain': { label: 'Lean muscle gain', pct: 0.1, protein: 1.8 },
  gain: { label: 'Faster gain', pct: 0.15, protein: 1.8 },
};

/** Basal metabolic rate. Prefers the Boditrax-measured value, then Katch-McArdle (fat-free mass), then Mifflin-St Jeor. */
export function bmr({ sex, age, heightCm, weightKg, ffm, measured }) {
  if (measured) return { value: Math.round(measured), method: 'Measured by Boditrax' };
  if (ffm) return { value: Math.round(370 + 21.6 * ffm), method: 'Katch-McArdle (uses your fat-free mass)' };
  if (!age || !heightCm || !weightKg) return null;
  const v = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'female' ? -161 : 5);
  return { value: Math.round(v), method: 'Mifflin-St Jeor (age, height, weight)' };
}

/** Net extra calories per day from resistance training (MET ≈ 5, minus the 1 MET you'd burn anyway). */
export function trainingPerDay(weightKg, minutesPerWeek) {
  return Math.round((4 * weightKg * (minutesPerWeek / 60)) / 7);
}

export function targets({ bmrValue, lifestyle, weightKg, trainMinPerWeek, sex }) {
  const f = (LIFESTYLE[lifestyle] || LIFESTYLE.light).f;
  const base = Math.round(bmrValue * f);
  const training = trainingPerDay(weightKg, trainMinPerWeek);
  const maintenance = base + training;
  const floor = Math.max(bmrValue, sex === 'female' ? 1200 : 1500);
  const out = {};
  for (const [k, g] of Object.entries(GOALS)) {
    let delta = Math.round(maintenance * g.pct);
    if (g.pct < 0) delta = Math.max(delta, -750);
    if (g.pct > 0) delta = Math.min(Math.max(delta, 200), 450);
    let kcal = Math.round((maintenance + delta) / 10) * 10;
    let note = '';
    if (kcal < floor) { kcal = Math.round(floor / 10) * 10; note = 'Held at a healthy minimum (not below your BMR).'; }
    const proteinG = Math.round(g.protein * weightKg);
    const fatG = Math.max(Math.round((kcal * 0.27) / 9), Math.round(0.6 * weightKg));
    const carbG = Math.max(0, Math.round((kcal - proteinG * 4 - fatG * 9) / 4));
    const weeklyKg = Math.round((((kcal - maintenance) * 7) / 7700) * 100) / 100;
    out[k] = { ...g, kcal, delta: kcal - maintenance, proteinG, fatG, carbG, weeklyKg, note };
  }
  return { base, training, maintenance, goals: out, lifestyleF: f };
}

// ---------- Meal planning ----------
export function recipeMacros(r, servings = 1) {
  let kcal = 0, p = 0, c = 0, f = 0;
  for (const [k, g] of Object.entries(r.ing)) {
    const i = INGREDIENTS[k];
    if (!i) continue;
    kcal += (i.kcal * g) / 100; p += (i.p * g) / 100; c += (i.c * g) / 100; f += (i.f * g) / 100;
  }
  return { kcal: Math.round(kcal * servings), p: Math.round(p * servings), c: Math.round(c * servings), f: Math.round(f * servings) };
}

export function allowed(r, diets = [], avoid = []) {
  const ex = new Set(), exIng = new Set();
  for (const d of diets) { (DIETS[d]?.excludes || []).forEach((t) => ex.add(t)); (DIETS[d]?.excludeIngredients || []).forEach((t) => exIng.add(t)); }
  const terms = avoid.map((t) => t.trim().toLowerCase()).filter(Boolean);
  for (const k of Object.keys(r.ing)) {
    const i = INGREDIENTS[k];
    if (exIng.has(k)) return false;
    if (i.tags.some((t) => ex.has(t))) return false;
    const nm = i.name.toLowerCase();
    if (terms.some((t) => nm.includes(t) || k.toLowerCase().includes(t) || r.name.toLowerCase().includes(t))) return false;
  }
  return true;
}

function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const q = (x) => Math.round(x * 4) / 4;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function generatePlan({ kcal, protein, fat, diets = [], avoid = [], snacks = 2, seed = Date.now() }) {
  const r = rng(seed);
  const pool = (slot) => shuffle(RECIPES.filter((x) => x.slot === slot && allowed(x, diets, avoid)), r);
  const B = pool('breakfast'), L = pool('lunch'), D = pool('dinner'), S = pool('snack');
  const missing = [];
  if (!B.length) missing.push('breakfast'); if (!L.length) missing.push('lunch'); if (!D.length) missing.push('dinner');
  if (missing.length) return { error: `No ${missing.join(', ')} recipes match those dietary filters. Try removing an "avoid" term.` };
  const shares = { breakfast: 0.25, lunch: 0.3, dinner: 0.35 };
  const days = [];
  for (let d = 0; d < 7; d++) {
    const picks = [
      ['breakfast', B[d % B.length]],
      ['lunch', L[Math.floor(d / 2) % L.length]], // batch-cook: same lunch two days running
      ['dinner', D[d % D.length]],
    ];
    const meals = picks.map(([slot, rec]) => {
      const base = recipeMacros(rec);
      const servings = clamp(q((shares[slot] * kcal) / base.kcal), 0.75, 2);
      return { slot, id: rec.id, servings, ...recipeMacros(rec, servings) };
    });
    let total = meals.reduce((a, m) => a + m.kcal, 0);
    let prot = meals.reduce((a, m) => a + m.p, 0);
    let fats = meals.reduce((a, m) => a + m.f, 0);
    const fatCap = (fat || (kcal * 0.3) / 9) * 1.1;
    const snackPool = shuffle(S, r);
    for (let i = 0; i < snacks; i++) {
      const remaining = kcal - total;
      const slotsLeft = snacks - i;
      if (remaining < 90) break;
      const want = remaining / slotsLeft;
      const proteinShort = protein && prot < protein * 0.95;
      let best = null, bestScore = Infinity;
      for (const s of snackPool) {
        if (meals.some((m) => m.id === s.id)) continue;
        for (const sv of [1, 1.5, 2]) {
          const m = recipeMacros(s, sv);
          let score = Math.abs(m.kcal - want) - (proteinShort ? m.p * 4 : 0) + (sv > 1 ? 15 : 0);
          if (fats + m.f > fatCap) score += (fats + m.f - fatCap) * 6;
          if (protein && prot + m.p > protein * 1.3) score += (prot + m.p - protein * 1.3) * 3;
          if (score < bestScore) { bestScore = score; best = { slot: 'snack', id: s.id, servings: sv, ...m }; }
        }
      }
      if (best) { meals.push(best); total += best.kcal; prot += best.p; fats += best.f; }
    }
    const tot = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }), { kcal: 0, p: 0, c: 0, f: 0 });
    days.push({ meals, totals: tot });
  }
  return { days, kcal, protein, fat, diets, avoid, snacks, seed, created: new Date().toISOString() };
}

export function swapMeal(plan, dayIdx, mealIdx) {
  const meal = plan.days[dayIdx].meals[mealIdx];
  const options = RECIPES.filter((x) => x.slot === meal.slot && allowed(x, plan.diets, plan.avoid) && x.id !== meal.id);
  if (!options.length) return plan;
  const cur = RECIPES.findIndex((x) => x.id === meal.id);
  const next = options.find((x) => RECIPES.indexOf(x) > cur) || options[0];
  const target = meal.kcal;
  const base = recipeMacros(next);
  const servings = meal.slot === 'snack' ? meal.servings : clamp(q(target / base.kcal), 0.75, 2);
  const newMeal = { slot: meal.slot, id: next.id, servings, ...recipeMacros(next, servings) };
  const days = plan.days.map((d, i) => {
    if (i !== dayIdx) return d;
    const meals = d.meals.map((m, j) => (j === mealIdx ? newMeal : m));
    const totals = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f }), { kcal: 0, p: 0, c: 0, f: 0 });
    return { meals, totals };
  });
  return { ...plan, days };
}

export function shoppingList(plan) {
  const totals = {};
  for (const d of plan.days) for (const m of d.meals) {
    const rec = RECIPES.find((x) => x.id === m.id);
    for (const [k, g] of Object.entries(rec.ing)) totals[k] = (totals[k] || 0) + g * m.servings;
  }
  const byAisle = {};
  for (const [k, g] of Object.entries(totals)) {
    const i = INGREDIENTS[k];
    (byAisle[i.aisle] ||= []).push({ key: k, name: i.name, grams: Math.ceil(g / 10) * 10 });
  }
  for (const a in byAisle) byAisle[a].sort((x, y) => x.name.localeCompare(y.name));
  return byAisle;
}
