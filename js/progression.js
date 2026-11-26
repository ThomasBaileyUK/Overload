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

/**
 * @param ex {range:[lo,hi], step}
 * @param history array of past entries for this exact exercise variant, newest first: {date, target, sets:[{w,reps,effort}]}
 * @returns {weight, target, action, label, reason, stall, last}
 */
export function suggest(ex, history) {
  const [lo, hi] = ex.range;
  const step = ex.step || 2.5;
  const past = history.filter((h) => h.sets && h.sets.length);
  if (!past.length) {
    return { action: 'start', weight: null, target: lo, label: 'First time', reason: `Pick a weight you can lift for about ${lo} reps with 2–3 reps left in the tank. The app takes it from there.`, stall: false, last: null };
  }
  const last = past[0];
  const sets = last.sets;
  const w = workingWeight(sets);
  const tgt = Math.min(hi, Math.max(lo, last.target || lo));
  const efforts = sets.map((s) => (s.effort ?? impliedEffort(s.reps, tgt) ?? 1));
  const avg = efforts.reduce((a, b) => a + b, 0) / efforts.length;
  const minEffort = Math.min(...efforts);
  const minReps = Math.min(...sets.map((s) => s.reps));
  const allTop = sets.every((s) => s.reps >= hi);
  const allHit = sets.every((s) => s.reps >= tgt);
  const isBW = ex.eq === 'BW';
  let out;

  if (avg >= 4 && minEffort >= 0) {
    const jump = allTop ? 2 * step : step;
    out = { action: 'increase', weight: fix(w + jump), target: allTop ? lo : tgt, label: `Go up ${jump} kg`, reason: `Last time felt too easy (avg +${avg.toFixed(1)}). Jumping the weight so your sets land in the productive 0–3 reps-in-reserve zone.` };
  } else if (allTop && avg >= 1 && minEffort >= 0) {
    out = { action: 'increase', weight: fix(w + step), target: lo, label: `Go up to ${fix(w + step)} kg`, reason: `You hit ${hi} reps on every set with reps to spare (avg +${avg.toFixed(1)}). Add one weight step and drop back to ${lo} reps — then build up again.` };
  } else if (allHit) {
    if (tgt < hi) {
      const nt = Math.min(hi, Math.max(tgt + 1, minReps));
      out = { action: 'add-rep', weight: w, target: nt, label: `Aim for ${nt} reps`, reason: `All sets hit ${tgt}. Same weight, aim for ${nt} reps per set (double progression: reps first, then weight).` };
    } else {
      out = { action: 'repeat', weight: w, target: hi, label: 'Repeat and own it', reason: `You hit the top of the range but with nothing left (avg ${fmtE(avg)}). Repeat until it feels like +1 or easier, then the weight goes up.` };
    }
  } else if (avg > -2) {
    const prev = past[1];
    const prevMissed = prev && workingWeight(prev.sets) === w && prev.sets.some((s) => s.reps < (prev.target || lo));
    if (prevMissed && w - step >= 0 && !isBW) {
      out = { action: 'decrease', weight: fix(Math.max(0, w - step)), target: tgt, label: `Drop to ${fix(w - step)} kg`, reason: 'Two sessions in a row short of target at this weight. Step back one increment, rebuild the reps, then push past it.' };
    } else {
      out = { action: 'repeat', weight: w, target: tgt, label: 'Repeat this weight', reason: `Some sets fell short of ${tgt} (avg ${fmtE(avg)}). Same weight and target — beat last time's reps.` };
    }
  } else {
    out = { action: 'decrease', weight: fix(Math.max(0, w - step)), target: tgt, label: `Drop to ${fix(Math.max(0, w - step))} kg`, reason: `Sets were well short of target (avg ${fmtE(avg)}). Lower the weight one step so you train in the right rep range.` };
  }

  // Stall detection: best e1RM of last 3 sessions not above the session before them
  let stall = false;
  if (past.length >= 4) {
    const recent = past.slice(0, 3).map((h) => sessionE1rm(h.sets));
    const before = sessionE1rm(past[3].sets);
    if (Math.max(...recent) <= before * 1.005) stall = true;
  }
  if (stall) out.reason += ' ⚠ No progress for 3 sessions — consider a lighter week (deload) or swapping to another variant of this movement.';
  return { ...out, stall, last: { date: last.date, weight: w, target: tgt, sets, avg } };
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
