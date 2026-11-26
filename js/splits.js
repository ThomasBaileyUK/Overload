// Builds the weekly plan from the chosen training days, arranging sessions so the same muscles
// don't get hammered on back-to-back days (taking rest days and the week wrap-around into account).
import { DAYS, SPLITS } from './data.js';

export function muscleLoad(routine, getEx) {
  const load = {};
  for (const it of routine.items) {
    const ex = getEx(it.exId);
    if (!ex) continue;
    for (const m of ex.m) load[m] = (load[m] || 0) + it.sets;
    for (const m of ex.s || []) load[m] = (load[m] || 0) + it.sets * 0.5;
  }
  return load;
}

function overlap(a, b) {
  let s = 0;
  for (const m in a) if (b[m]) s += Math.min(a[m], b[m]);
  return s;
}

function gapPenalty(gap) { return gap === 1 ? 1 : gap === 2 ? 0.3 : 0; }

function* uniquePerms(arr) {
  const sorted = arr.map((v, i) => [v, i]);
  const n = arr.length;
  const used = new Array(n).fill(false);
  const cur = [];
  function* rec() {
    if (cur.length === n) { yield cur.slice(); return; }
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      if (used[i] || seen.has(sorted[i][0])) continue;
      seen.add(sorted[i][0]);
      used[i] = true; cur.push(sorted[i][0]);
      yield* rec();
      cur.pop(); used[i] = false;
    }
  }
  yield* rec();
}

export function scoreOrder(dayIdx, order, loads) {
  let score = 0;
  const n = dayIdx.length;
  if (n < 2) return 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const gap = j === 0 ? 7 - dayIdx[i] + dayIdx[0] : dayIdx[j] - dayIdx[i];
    score += gapPenalty(gap) * overlap(loads[order[i]], loads[order[j]]);
  }
  return score;
}

export function arrange(dayIdx, templateIds, loads) {
  let best = templateIds.slice(), bestScore = scoreOrder(dayIdx, best, loads);
  for (const p of uniquePerms(templateIds)) {
    const s = scoreOrder(dayIdx, p, loads);
    if (s < bestScore - 1e-9) { best = p; bestScore = s; }
  }
  return { order: best, score: bestScore };
}

export function rating(score, n) {
  const per = n > 1 ? score / n : 0;
  if (per < 1.5) return { key: 'great', label: 'Great recovery' };
  if (per < 4) return { key: 'good', label: 'Good recovery' };
  return { key: 'tight', label: 'Some back-to-back overlap' };
}

/** schedule.days: {mon:'pm'|null,...}. Returns options [{name, assignments:{mon:tid}, score, rating}] */
export function planOptions(schedule, getRoutine, getEx) {
  const days = DAYS.filter((d) => schedule.days[d]);
  const n = days.length;
  if (!n) return [];
  const dayIdx = days.map((d) => DAYS.indexOf(d));
  const opts = SPLITS[Math.min(n, 7)] || [];
  return opts.map((o) => {
    const loads = {};
    for (const t of new Set(o.days)) loads[t] = muscleLoad(getRoutine(t), getEx);
    const { order, score } = arrange(dayIdx, o.days, loads);
    const assignments = {};
    days.forEach((d, i) => { assignments[d] = order[i]; });
    return { name: o.name, assignments, score, rating: rating(score, n) };
  });
}
