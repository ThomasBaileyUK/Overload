// Calories calculator + weekly meal plan.
import { state, save, latestBoditrax, weekKey, sessionsInWeek, weekStart } from './store.js';
import { DAYS, DAY_NAMES } from './data.js';
import { bmr, targets, LIFESTYLE, GOALS, generatePlan, swapMeal, shoppingList, recipeMacros } from './nutrition.js';
import { RECIPES, DIETS } from './food.js';
import { viewLog } from './foodlog.js';
import { esc, on, render, toast, icon, sheet, heightField, weightField, readHeight, readWeight, fmtBodyWeight } from './ui.js';

let dayTab = (new Date().getDay() + 6) % 7;
let foodTab = 'log';
let showList = false;

function trainingMinutes() {
  // Prefer real data: average weekly minutes over the last 4 weeks; fall back to the schedule
  const ws = weekStart();
  let total = 0, weeksWithData = 0;
  for (let i = 1; i <= 4; i++) {
    const d = new Date(ws); d.setDate(d.getDate() - i * 7);
    const ss = sessionsInWeek(d);
    if (ss.length) { weeksWithData++; total += ss.reduce((m, s) => m + s.duration / 60000, 0); }
  }
  if (weeksWithData >= 2) return { min: Math.round(total / weeksWithData), src: `your last ${weeksWithData} weeks of logged workouts` };
  const sched = DAYS.filter((d) => state.schedule.days[d]);
  const min = sched.reduce((m, d) => m + (state.schedule.days[d] === 'lunch' ? 45 : 60), 0);
  return { min, src: sched.length ? `your schedule (${sched.length} sessions)` : 'no schedule yet' };
}

export function calc() {
  const p = state.profile;
  const b = latestBoditrax();
  const weightKg = p.weightOverride || b?.weight || p.weightKg || null;
  const B = bmr({ sex: p.sex, age: p.age, heightCm: p.heightCm, weightKg, ffm: b?.ffm, measured: b?.bmr });
  if (!B || !weightKg) return { missing: true, weightKg, b };
  const tm = trainingMinutes();
  const t = targets({ bmrValue: B.value, lifestyle: p.lifestyle, weightKg, trainMinPerWeek: tm.min, sex: p.sex });
  return { B, t, tm, weightKg, b };
}

export function viewFood() {
  const p = state.profile;
  const c = calc();
  const wk = weekKey();
  const plan = state.mealPlans[wk];
  const goal = c.t ? c.t.goals[p.goal] : null;
  const prefs = state.mealPrefs;
  const tabs = `<header class="page-head"><h1>Food</h1></header>
  <div class="seg">${[['log', 'Log'], ['plan', 'Targets & plan']].map(([k, l]) => `<button class="${foodTab === k ? 'sel' : ''}" data-act="foodTab" data-k="${k}">${l}</button>`).join('')}</div>`;
  if (foodTab === 'log') return tabs + viewLog(goal);
  return tabs + `
  <div class="card"><div class="card-h"><h2>Your numbers</h2></div>
    <div class="form grid2">
      <label>Sex (for BMR formula)<select data-on="prof" data-k="sex"><option value="male" ${p.sex === 'male' ? 'selected' : ''}>Male</option><option value="female" ${p.sex === 'female' ? 'selected' : ''}>Female</option></select></label>
      <label>Age<input type="number" inputmode="numeric" data-on="prof" data-k="age" value="${p.age ?? ''}" placeholder="e.g. 32"></label>
    </div>
    <div class="grid2 mt hw">${heightField('fd-h', p.heightCm, state.settings.heightUnit)}
      ${c.b?.weight ? `<div class="ufield"><div class="ufield-h"><span>Weight</span></div><div class="pair static">${fmtBodyWeight(c.b.weight, state.settings.bodyUnit)}</div></div>` : weightField('fd-w', p.weightKg, state.settings.bodyUnit)}</div>
    ${c.b?.weight ? `<p class="hint">Weight${c.b.bmr ? ', BMR' : ''}${c.b.ffm ? ', fat-free mass' : ''} taken from your latest Boditrax reading.</p>` : ''}
    <label class="mt">Day-to-day activity (outside the gym)<select data-on="prof" data-k="lifestyle">${Object.entries(LIFESTYLE).map(([k, v]) => `<option value="${k}" ${p.lifestyle === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
  </div>
  ${c.missing ? `<div class="card empty-card"><p class="muted">Add your age, height and weight (or a Boditrax reading) to calculate your calories.</p></div>` : `
  <div class="card"><div class="card-h"><h2>Daily calories</h2></div>
    <div class="calc-break">
      <div><span>Basal (BMR)</span><b>${c.B.value}</b><em>${esc(c.B.method)}</em></div>
      <div><span>+ Daily life</span><b>${c.t.base - c.B.value}</b><em>× ${c.t.lifestyleF} activity factor</em></div>
      <div><span>+ Training</span><b>${c.t.training}</b><em>${c.tm.min} min/week, from ${esc(c.tm.src)}</em></div>
      <div class="tot"><span>= Maintenance</span><b>${c.t.maintenance}</b><em>kcal per day</em></div>
    </div>
    ${c.b?.tdee ? `<p class="hint">Boditrax shows a TDEE of ${c.b.tdee} kcal. That's just your BMR × 1.2, which assumes you sit all day with no training. The figure above adds your actual day-to-day activity and your logged workouts.</p>` : ''}
    <div class="goals">${Object.entries(c.t.goals).map(([k, g]) => `<button class="goal ${p.goal === k ? 'sel' : ''}" data-act="setGoal" data-k="${k}">
      <div class="goal-t">${esc(g.label)}${k === 'lean-gain' ? ' <span class="pill">muscle</span>' : ''}</div>
      <div class="goal-k">${g.kcal}<small> kcal</small></div>
      <div class="goal-m">P ${g.proteinG}g · C ${g.carbG}g · F ${g.fatG}g</div>
      <div class="goal-w">${g.weeklyKg > 0 ? '+' : ''}${g.weeklyKg} kg/week${g.note ? ' · ' + esc(g.note) : ''}</div></button>`).join('')}</div>
    <p class="hint">Lean gain = a ~10% surplus (+200–450 kcal), which builds muscle while keeping fat gain low. Fat loss is capped at a 20% / 750 kcal deficit and never drops below your BMR. Protein is set at 1.8–2.2 g per kg. These are estimates: check your Boditrax trend every 2–3 weeks and adjust by about 150 kcal if your weight isn't moving the way you want.</p>
  </div>
  <div class="card"><div class="card-h"><h2>Meal plan · week of ${new Date(wk).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</h2></div>
    <p class="muted sm">Target: <b>${goal.kcal} kcal</b> · ${goal.proteinG} g protein (${esc(goal.label)})</p>
    <div class="grp">Dietary requirements this week</div>
    <div class="chips">${Object.entries(DIETS).map(([k, d]) => `<button class="chip ${prefs.diets.includes(k) ? 'sel' : ''}" data-act="toggleDiet" data-k="${k}">${esc(d.label)}</button>`).join('')}</div>
    <label>Avoid (comma-separated)<input data-on="avoid" value="${esc(prefs.avoid)}" placeholder="e.g. mushrooms, salmon"></label>
    <div class="row gap mt"><span class="grow">Snacks per day</span><div class="seg sm">${[0, 1, 2, 3].map((n) => `<button class="${prefs.snacks === n ? 'sel' : ''}" data-act="snacks" data-n="${n}">${n}</button>`).join('')}</div></div>
    <button class="btn primary wide mt" data-act="genPlan">${icon('sparkle')} ${plan ? 'Regenerate plan' : 'Generate this week\'s plan'}</button>
    ${plan && plan.kcal !== goal.kcal ? `<p class="hint">This plan was built for ${plan.kcal} kcal; regenerate to match your current target.</p>` : ''}
  </div>
  ${plan ? planView(plan) : ''}`}
  <div class="soon">${icon('sparkle')}<div><b>AI meal plans & calorie review</b><span>Need a paid Claude API connection, so they're off in the free version. This plan is built on your phone from a recipe library matched to your targets.</span></div></div>`;
}

function planView(plan) {
  const d = plan.days[dayTab];
  const tot = d.totals;
  const list = showList ? shoppingList(plan) : null;
  return `<div class="card">
    <div class="daytabs">${DAYS.map((k, i) => `<button class="${i === dayTab ? 'sel' : ''}" data-act="dayTab" data-i="${i}">${DAY_NAMES[k].slice(0, 3)}</button>`).join('')}</div>
    <div class="daytot"><div><b>${tot.kcal}</b><span>/ ${plan.kcal} kcal</span></div><div><b>${tot.p}g</b><span>protein</span></div><div><b>${tot.c}g</b><span>carbs</span></div><div><b>${tot.f}g</b><span>fat</span></div></div>
    <div class="meals">${d.meals.map((m, j) => { const r = RECIPES.find((x) => x.id === m.id); return `<div class="meal"><div class="meal-h"><span class="meal-slot">${m.slot}</span><button class="linkbtn sm" data-act="swapMeal" data-j="${j}">${icon('swap')} Swap</button></div>
      <button class="meal-main" data-act="showRecipe" data-id="${m.id}" data-s="${m.servings}"><div class="li-t">${esc(r.name)}${m.servings !== 1 ? ` <span class="muted">× ${m.servings}</span>` : ''}</div><div class="li-s">${m.kcal} kcal · P ${m.p} · C ${m.c} · F ${m.f}</div></button></div>`; }).join('')}</div>
    <p class="hint">Lunches repeat in pairs so you can batch-cook once for two days.</p>
    <button class="btn ghost wide" data-act="toggleList">${showList ? 'Hide' : 'Show'} shopping list</button>
    ${list ? `<div class="shop">${Object.entries(list).map(([a, items]) => `<div class="grp">${esc(a)}</div>${items.map((i) => `<label class="shop-i"><input type="checkbox"><span>${esc(i.name)}</span><b>${i.grams >= 1000 ? Math.round(i.grams / 100) / 10 + ' kg' : i.grams + ' g'}</b></label>`).join('')}`).join('')}</div>` : ''}
  </div>`;
}

on({
  prof: (el) => {
    const k = el.dataset.k; let v = el.value;
    if (['age', 'heightCm', 'weightKg'].includes(k)) v = v === '' ? null : parseFloat(v);
    state.profile[k] = v; if (k === 'sex') state.profile.sexSet = true; save();
    if (el.tagName === 'SELECT' || el._commit) render();
  },
  foodTab: (el) => { foodTab = el.dataset.k; render(); },
  setGoal: (el) => { state.profile.goal = el.dataset.k; save(); render(); },
  toggleDiet: (el) => { const d = state.mealPrefs.diets; const k = el.dataset.k; state.mealPrefs.diets = d.includes(k) ? d.filter((x) => x !== k) : [...d, k]; save(); render(); },
  avoid: (el) => { state.mealPrefs.avoid = el.value; save(); },
  snacks: (el) => { state.mealPrefs.snacks = +el.dataset.n; save(); render(); },
  genPlan: () => {
    const c = calc(); const g = c.t.goals[state.profile.goal];
    const pr = state.mealPrefs;
    const plan = generatePlan({ kcal: g.kcal, protein: g.proteinG, fat: g.fatG, diets: pr.diets, avoid: pr.avoid.split(','), snacks: pr.snacks, seed: Date.now() });
    if (plan.error) return toast(plan.error, 4000);
    state.mealPlans[weekKey()] = plan;
    // keep only the latest 8 weeks of plans
    const keys = Object.keys(state.mealPlans).sort(); while (keys.length > 8) delete state.mealPlans[keys.shift()];
    save(); render(); toast('Plan ready');
  },
  dayTab: (el) => { dayTab = +el.dataset.i; render(); },
  swapMeal: (el) => { const wk = weekKey(); state.mealPlans[wk] = swapMeal(state.mealPlans[wk], dayTab, +el.dataset.j); save(); render(); },
  toggleList: () => { showList = !showList; render(); },
  showRecipe: (el) => {
    const r = RECIPES.find((x) => x.id === el.dataset.id), sv = +el.dataset.s;
    const m = recipeMacros(r, sv);
    sheet(`<h3>${esc(r.name)}</h3><p class="muted">${sv !== 1 ? `${sv} servings · ` : ''}${m.kcal} kcal · P ${m.p}g · C ${m.c}g · F ${m.f}g</p>
      <div class="grp">Ingredients</div><ul class="ing">${Object.entries(r.ing).map(([k, g]) => `<li><span>${esc(INGREDIENT_NAME(k))}</span><b>${Math.round(g * sv)} g</b></li>`).join('')}</ul>
      ${r.method ? `<div class="grp">Method</div><p>${esc(r.method)}</p>` : ''}`);
  },
});

import { INGREDIENTS } from './food.js';
// height / weight fields on the Food page save when you leave them
document.addEventListener('change', (e) => {
  const id = e.target.id || '';
  if (id.startsWith('fd-h-')) { const cm = readHeight('fd-h'); if (cm) { state.profile.heightCm = cm; save(); render(); } }
  if (id.startsWith('fd-w-')) { const kg = readWeight('fd-w'); if (kg) { state.profile.weightKg = kg; save(); render(); } }
});
const INGREDIENT_NAME = (k) => INGREDIENTS[k]?.name || k;
