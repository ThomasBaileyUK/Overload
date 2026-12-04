// Progression engine: double progression driven by "reps left in the tank" (effort).
// Effort scale per set: negative = reps short of target (failed), 0 = target hit with nothing left,
// +1..+3 = reps left in the tank, +4 = too easy.

export const round = (x, step) => Math.round(x / step) * step;
const fix = (x) => Math.round(x * 100) / 100;

export function workingWeight(sets) {
  if (!sets.length) return 0;
  const counts = new Map();
  for (const s of sets) counts.set(s.w, (counts.get(s.w) || 0) + 1);
  let best = sets[0].w, n = 0;
  for (const [w, c] of counts) if (c > n || (c === n && w > best)) { best = w; n = c; }
  return best;
}

export function e1rm(w, reps, effort = 0) {
  const r = reps + Math.max(0, Math.min(effort ?? 0, 4));
  if (!w) return 0;
  return w * (1 + r / 30);
}

export function bestSet(sets) {
  let best = null, v = -1;
  for (const s of sets) { const x = e1rm(s.w, s.reps, s.effort); if (x > v) { v = x; best = s; } }
  return best;
}

export function sessionE1rm(sets) { return sets.reduce((m, s) => Math.max(m, e1rm(s.w, s.reps, s.effort)), 0); }

export function avgEffort(sets) {
  const e = sets.filter((s) => s.effort != null).map((s) => s.effort);
  return e.length ? e.reduce((a, b) => a + b, 0) / e.length : null;
}

// Effort implied by reps vs target: if short, the set is negative automatically.
export function impliedEffort(reps, target) { return reps < target ? reps - target : null; }

// Strength holds for ~3 weeks off, then declines (avg ~14.5% after ~7 weeks; Bosquet et al. 2013 meta-analysis).
export function comebackFactor(days) {
  if (days < 22) return 1;
  if (days <= 35) return 0.92;
  if (days <= 70) return 0.85;
  if (days <= 140) return 0.8;
  return 0.7;
}
const DAY = 864e5;
const floorTo = (x, step) => Math.max(0, Math.floor(x / step + 1e-9) * step);

// Nearest real weight to the scaled one, but always at least one step lighter than before
function comebackW(w, factor, step) {
  let x = Math.round((w * factor) / step) * step;
  if (x >= w) x = w - step;
  return fix(Math.max(0, x));
}

/** Per-set weight plan from last session: keeps ramps (weights going up across sets), treats a
 *  drop late in the exercise as a fatigue back-off and plans it at the top weight instead. */
function planFrom(lastSets, delta, n, factor = 1, step = 2.5) {
  const out = [];
  let prev = null;
  for (let i = 0; i < n; i++) {
    const src = lastSets[Math.min(i, lastSets.length - 1)];
    let w = src.w;
    if (prev != null && i < lastSets.length && w < prev.src) w = prev.src; // back-off -> plan at previous weight
    const planned = factor === 1 ? fix(Math.max(0, w + delta)) : comebackW(w, factor, step);
    out.push({ w: planned });
    prev = { src: w };
  }
  return out;
}

/**
 * @param ex {range:[lo,hi], step, eq}
 * @param history past entries for this exact exercise variant, newest first: {date, target, sets:[{w,reps,effort}], note}
 * @param opts {now, planned}
 * @returns {weight, target, plan:[{w}], action, label, reason, stall, last, gapDays}
 */
export function suggest(ex, history, opts = {}) {
  const [lo, hi] = ex.range;
  const step = ex.step || 2.5;
  const now = opts.now || Date.now();
  const past = history.filter((h) => h.sets && h.sets.length);
  if (!past.length) {
    return { action: 'start', weight: null, plan: null, target: lo, label: 'Weight finder', reason: `First time on this one. Start light, aim for ${lo} reps and rate the reps left in the tank — the app then calculates your working weight for the next sets.`, stall: false, last: null, gapDays: null };
  }
  const last = past[0];
  const sets = last.sets;
  const n = opts.planned || sets.length;
  const top = Math.max(...sets.map((s) => s.w));
  const topSets = sets.filter((s) => s.w === top);
  const tgt = Math.min(hi, Math.max(lo, last.target || lo));
  const eff = (s) => s.effort ?? impliedEffort(s.reps, tgt) ?? 1;
  const efforts = topSets.map(eff);
  const avg = efforts.reduce((a, b) => a + b, 0) / efforts.length;
  const minEffort = Math.min(...efforts);
  const minReps = Math.min(...topSets.map((s) => s.reps));
  const allTop = topSets.every((s) => s.reps >= hi);
  const allHit = topSets.every((s) => s.reps >= tgt);
  const isBW = ex.eq === 'BW';
  const lastT = new Date(last.date).getTime();
  const gapDays = Number.isFinite(lastT) ? Math.floor((now - lastT) / DAY) : 0;
  const lastInfo = { date: last.date, weight: top, target: tgt, sets, avg, note: last.note || '' };

  // Coming back after a break: scale every set down, first set recalibrates in the session
  const f = comebackFactor(gapDays);
  if (f < 1 && !isBW) {
    const plan = planFrom(sets, 0, n, f, step);
    const pct = Math.round((1 - f) * 100);
    return { action: 'comeback', weight: plan[0].w, plan, target: tgt, label: `Welcome back: start at ${plan[0].w} kg`, reason: `${gapDays} days since you last did this. Strength usually holds for about 3 weeks then fades, so weights are ${pct}% lighter than last time (${top} kg). Rate your first set honestly — the app recalibrates from it, and muscle memory brings you back quickly.`, stall: false, last: lastInfo, gapDays };
  }

  // Previous best (last 12 months) for fast rebuilding after a comeback or deload
  const yearAgo = now - 365 * DAY;
  const prevBest = Math.max(0, ...past.slice(1).filter((h) => new Date(h.date).getTime() > yearAgo).map((h) => Math.max(...h.sets.map((s) => s.w))));

  let out;
  if (prevBest > top && allHit && avg >= 2 && !isBW) {
    const w = fix(Math.min(prevBest, top + 2 * step));
    out = { action: 'increase', weight: w, target: tgt, label: `Rebuild to ${w} kg`, reason: `You've lifted ${prevBest} kg here before and that felt easy (avg +${avg.toFixed(1)}), so you can climb back faster than normal — two steps at a time until you're back to your best.` };
  } else if (avg >= 4 && minEffort >= 0) {
    const jump = allTop ? 2 * step : step;
    out = { action: 'increase', weight: fix(top + jump), target: allTop ? lo : tgt, label: `Go up ${jump} kg`, reason: `Last time felt too easy (avg +${avg.toFixed(1)}). Jumping the weight so your sets land in the productive 0–3 reps-in-reserve zone.` };
  } else if (allTop && avg >= 1 && minEffort >= 0) {
    out = { action: 'increase', weight: fix(top + step), target: lo, label: `Go up to ${fix(top + step)} kg`, reason: `You hit ${hi} reps at ${top} kg with reps to spare (avg +${avg.toFixed(1)}). Add one weight step and drop back to ${lo} reps — then build up again.` };
  } else if (allHit) {
    if (tgt < hi) {
      const nt = Math.min(hi, Math.max(tgt + 1, minReps));
      out = { action: 'add-rep', weight: top, target: nt, label: `Aim for ${nt} reps`, reason: `Your ${top} kg sets all hit ${tgt}. Same weights, aim for ${nt} reps per set (double progression: reps first, then weight).` };
    } else {
      out = { action: 'repeat', weight: top, target: hi, label: 'Repeat and own it', reason: `You hit the top of the range but with nothing left (avg ${fmtE(avg)}). Repeat until it feels like +1 or easier, then the weight goes up.` };
    }
  } else if (avg >= -2) {
    const prev = past[1];
    const prevTop = prev ? Math.max(...prev.sets.map((s) => s.w)) : null;
    const prevMissed = prev && prevTop === top && prev.sets.filter((s) => s.w === prevTop).some((s) => s.reps < (prev.target || lo));
    if (prevMissed && top - step >= 0 && !isBW) {
      out = { action: 'decrease', weight: fix(Math.max(0, top - step)), target: tgt, label: `Drop to ${fix(top - step)} kg`, reason: 'Two sessions in a row short of target at this weight. Step back one increment, rebuild the reps, then push past it.' };
    } else {
      out = { action: 'repeat', weight: top, target: tgt, label: 'Repeat these weights', reason: `Some ${top} kg sets fell short of ${tgt} (avg ${fmtE(avg)}). Same weights and target — beat last time's reps.` };
    }
  } else {
    out = { action: 'decrease', weight: fix(Math.max(0, top - step)), target: tgt, label: `Drop to ${fix(Math.max(0, top - step))} kg`, reason: `Sets were well short of target (avg ${fmtE(avg)}). Lower the weight one step so you train in the right rep range.` };
  }
  out.plan = planFrom(sets, out.weight - top, n);

  let stall = false;
  if (past.length >= 4) {
    const recent = past.slice(0, 3).map((h) => sessionE1rm(h.sets));
    const before = sessionE1rm(past[3].sets);
    if (Math.max(...recent) <= before * 1.005) stall = true;
  }
  if (stall) out.reason += ' ⚠ No progress for 3 sessions — consider a lighter week (deload) or swapping to another variant of this movement.';
  return { ...out, stall, last: lastInfo, gapDays };
}

/** Weight that should give `targetReps` with `rir` reps left, estimated from a set just done. */
export function weightFor(w, reps, effort, targetReps, rir, step) {
  const e1 = w * (1 + (reps + Math.max(0, effort ?? 0)) / 30);
  return fix(floorTo(e1 / (1 + (targetReps + rir) / 30), step));
}

/** In-session coaching after a set: returns {next, tip} for the following set. */
export function afterSet({ w, reps, effort, target, step, setIndex, planned, action, plannedNext }) {
  let next = plannedNext ?? w;
  let tip = null;
  const calibrating = setIndex === 0 && (action === 'start' || action === 'comeback');
  let wt = null;
  if (calibrating && (effort >= 4 || effort <= -2 || reps - target >= 3)) {
    // +4 means "too easy": count it as ~6 left in the tank
    const e1 = w * (1 + (reps + (effort >= 4 ? 6 : Math.max(0, effort))) / 30);
    wt = fix(Math.max(0, Math.round(e1 / (1 + (target + 2) / 30) / step) * step));
  }
  if (wt != null && Math.abs(wt - w) >= step) {
    next = wt; tip = `Weight finder: from that set, ${wt} kg should give about ${target} reps with 2 in the tank.`;
  } else if (effort <= -3) {
    const wt = weightFor(w, reps, 0, target, 1, step);
    if (wt < next) { next = wt; tip = `Missed by ${-effort} — dropped to ${wt} kg so the next set lands near ${target} reps. (Missing by 1–2? Keep the weight.)`; }
  } else if (effort < 0) {
    tip = `Close enough — keep the weight. A rep or two fewer on later sets is normal fatigue.`;
  } else if (effort >= 4 && setIndex < planned - 1) {
    next = fix(Math.max(next, w + step));
    tip = `Too easy — next set goes up to ${next} kg.`;
  }
  return { next: fix(next), tip };
}

export function fmtE(e) {
  if (e == null || Number.isNaN(e)) return '–';
  const r = Math.round(e * 10) / 10;
  return (r > 0 ? '+' : '') + r;
}

export function warmups(weight, step, kind, eq) {
  if (!weight || !(kind === 'heavy' || kind === 'comp') || eq === 'BW') return [];
  const minW = eq === 'BB' ? 20 : step;
  const scheme = kind === 'heavy' ? [[0.5, 8], [0.7, 5], [0.85, 3]] : [[0.5, 10], [0.75, 5]];
  const out = [];
  for (const [pct, reps] of scheme) {
    const w = Math.max(minW, round(weight * pct, step));
    if (w < weight && !out.some((o) => o.w === w)) out.push({ w: fix(w), reps });
  }
  return out;
}
