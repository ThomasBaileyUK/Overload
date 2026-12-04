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

// Option B: reps-left ratings are least accurate far from failure, so the 1RM estimate only uses sets
// rated +2 or closer (a miss counts: you really did reach failure). If no set qualifies, it falls back to
// all sets with reps-left capped at 3 and is marked lower confidence.
export const NEAR_FAIL = 2;
export const FALLBACK_CAP = 3;
export function e1rmInfo(sets, { maxReps = Infinity } = {}) {
  const ok = sets.filter((s) => s.w > 0 && s.reps > 0 && s.reps <= maxReps);
  const near = ok.filter((s) => (s.effort ?? 0) <= NEAR_FAIL);
  const pool = near.length ? near : ok;
  let v = 0, set = null;
  for (const s of pool) {
    const x = e1rm(s.w, s.reps, near.length ? s.effort : Math.min(s.effort ?? 0, FALLBACK_CAP));
    if (x > v) { v = x; set = s; }
  }
  return { v, set, low: !near.length };
}
export function sessionE1rm(sets) { return e1rmInfo(sets).v; }

// Planned reps left in the tank per set: easing towards the last set. Last set to failure (0) by default.
export function rirPlan(n, lastFail = true) {
  return Array.from({ length: Math.max(0, n) }, (_, k) => Math.min(3, (lastFail ? 0 : 1) + (n - 1 - k)));
}
export const fmtAim = (r) => (r === 0 ? 'to failure' : `+${r} left`);

// ---------- Strength trend ----------
// 1RM estimates get much less accurate above ~10–12 reps, so the headline trend only uses sets of 12 reps or fewer.
// High-rep-only exercises (e.g. lateral raises at 15+) are still tracked on their own page, marked lower confidence.
export const TREND_MAX_REPS = 12;
export const TREND_RELIABLE = 12; // sessions: a full 3-week window on a 4-day split, ~3 outings per exercise
export const TREND_WINDOW_DAYS = 21;
const mean = (a) => a.reduce((p, c) => p + c, 0) / a.length;

export function trendE1rm(sets) { return e1rmInfo(sets, { maxReps: TREND_MAX_REPS }).v; }

/**
 * Each exercise's estimated 1RM (sets ≤12 reps) vs its first logged value, as a %.
 * Raw point per session = average % change across the repeat exercises in it.
 * Plotted line = 3-week rolling average of those raw points, anchored at 0% on your first session.
 * Headline per exercise = average of its last 3 weeks vs its first, then averaged across exercises.
 */
export function computeStrengthTrend(sessions, { now = Date.now(), weeks = 12 } = {}) {
  const asc = sessions.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  const base = {}, hist = {}, seen = new Set(), raw = [];
  let anchor = null, count = 0;
  for (const s of asc) {
    const t = new Date(s.date).getTime();
    const ch = [];
    let used = false;
    for (const e of s.entries || []) {
      if (!e.sets?.length) continue;
      seen.add(e.exId);
      const v = trendE1rm(e.sets);
      if (!v) continue;
      used = true;
      (hist[e.exId] ||= []).push({ t, v });
      if (base[e.exId] == null) { base[e.exId] = v; if (anchor == null) anchor = t; continue; }
      ch.push((v / base[e.exId] - 1) * 100);
    }
    if (used) count++;
    if (ch.length) raw.push({ t, y: mean(ch), n: ch.length });
  }
  const lowConf = [...seen].filter((id) => !hist[id]);
  if (anchor == null) return { pts: [], ghost: [], avg: null, up: 0, down: 0, n: 0, count, reliable: false, lowConf };
  const r1 = (v) => Math.round(v * 10) / 10;
  const from = now - weeks * 7 * DAY;
  const smooth = raw.map((p) => {
    const win = raw.filter((q) => q.t <= p.t && q.t > p.t - TREND_WINDOW_DAYS * DAY);
    return { x: p.t, y: r1(mean(win.map((q) => q.y))), raw: r1(p.y), n: p.n };
  });
  const pts = [];
  if (anchor >= from) pts.push({ x: anchor, y: 0, label: 'Starting point' });
  for (const p of smooth) if (p.x >= from) pts.push({ x: p.x, y: p.y, label: `3-week average · this session ${p.raw > 0 ? '+' : ''}${p.raw}% (${p.n} exercise${p.n > 1 ? 's' : ''})` });
  const ghost = raw.filter((p) => p.t >= from).map((p) => ({ x: p.t, y: r1(p.y) }));
  const per = Object.keys(hist).filter((id) => hist[id].length >= 2).map((id) => {
    const h = hist[id], last = h[h.length - 1].t;
    const recent = h.slice(1).filter((x) => x.t > last - TREND_WINDOW_DAYS * DAY);
    return { id, pct: (mean(recent.map((x) => x.v)) / base[id] - 1) * 100 };
  });
  const avg = per.length ? mean(per.map((p) => p.pct)) : null;
  return {
    pts, ghost, avg, n: per.length,
    up: per.filter((p) => p.pct > 0.5).length, down: per.filter((p) => p.pct < -0.5).length,
    count, reliable: count >= TREND_RELIABLE, lowConf,
  };
}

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
  if (sets.some((x) => x.tgtRir != null)) {
    out = targeted({ topSets, eff, tgt, lo, hi, top, step, prevBest, isBW, past });
  } else if (prevBest > top && allHit && avg >= 2 && !isBW) {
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

// ---------- progression with reps-in-tank targets ----------
// Each set is judged against its own plan (e.g. +2, +1, then the last set to failure).
// To-failure sets (the last set and any added set) count half, and falling up to 2 reps short of the
// rep target on them still counts as on plan, because failing is the point. Falling further short is
// flagged so it gets looked at.
export const FAIL_TOL = 2;
const FAIL_W = 0.5;
export function targetedScore(topSets, eff) {
  const work = topSets.filter((x) => (x.tgtRir ?? 1) > 0);
  const fails = topSets.filter((x) => x.tgtRir === 0);
  const delta = (x) => {
    const e = eff(x);
    if (x.tgtRir === 0) return e >= -FAIL_TOL && e <= 0 ? 0 : e < 0 ? e + FAIL_TOL : e;
    return e - (x.tgtRir ?? 1);
  };
  let num = 0, den = 0;
  for (const x of topSets) { const w = x.tgtRir === 0 && work.length ? FAIL_W : 1; num += delta(x) * w; den += w; }
  const lowFail = fails.filter((x) => eff(x) < -FAIL_TOL);
  return { work, fails, decide: work.length ? work : fails, score: den ? num / den : 0, lowFail };
}

function targeted({ topSets, eff, tgt, lo, hi, top, step, prevBest, isBW, past }) {
  const { decide, score, lowFail } = targetedScore(topSets, eff);
  const allTop = decide.every((x) => x.reps >= hi);
  const allHit = decide.every((x) => x.reps >= tgt);
  const dEff = decide.map(eff);
  const dAvg = dEff.reduce((a, b) => a + b, 0) / dEff.length;
  const minE = Math.min(...dEff);
  const sc = (Math.round(score * 10) / 10);
  const vs = sc > 0 ? `${sc} reps easier than planned` : sc < 0 ? `${-sc} reps harder than planned` : 'right on plan';
  const lf = lowFail[0];
  const lowNote = lf ? ` Your to-failure set only reached ${lf.reps} (target ${tgt}) — more than ${FAIL_TOL} short, so worth a look: rest a little longer, check form, or note anything that was off.` : '';
  if (prevBest > top && allHit && score >= 1 && !isBW) {
    const w = fix(Math.min(prevBest, top + 2 * step));
    return { action: 'increase', weight: w, target: tgt, label: `Rebuild to ${w} kg`, reason: `You've lifted ${prevBest} kg here before and this felt ${vs}, so you can climb back faster than normal — two steps at a time.` };
  }
  if ((score >= 3 || dEff.every((x) => x >= 4)) && minE >= 0) {
    const jump = allTop ? 2 * step : step;
    return { action: 'increase', weight: fix(top + jump), target: allTop ? lo : tgt, label: `Go up ${jump} kg`, reason: `Last time was ${vs}. Jumping the weight so your sets land on plan.` };
  }
  if (allTop && score >= 0 && !lf) {
    return { action: 'increase', weight: fix(top + step), target: lo, label: `Go up to ${fix(top + step)} kg`, reason: `Every set hit ${hi} reps at ${top} kg and it went ${vs}. Add one weight step and drop back to ${lo} reps — then build up again.` };
  }
  if (allTop) {
    return { action: 'repeat', weight: top, target: hi, label: 'Repeat and own it', reason: lf ? `Your main sets hit ${hi} reps.${lowNote} Same weight next time; it goes up once the last set holds up too.` : `You hit the top of the range but it was ${vs}. Repeat until it feels on plan, then the weight goes up.` };
  }
  if (allHit && tgt < hi) {
    const nt = Math.min(hi, Math.max(tgt + 1, Math.min(...decide.map((x) => x.reps))));
    if (score >= -1) return { action: 'add-rep', weight: top, target: nt, label: `Aim for ${nt} reps`, reason: `Your ${top} kg sets hit ${tgt} (${vs}). Same weights, aim for ${nt} reps per set.${lowNote}` };
    return { action: 'repeat', weight: top, target: tgt, label: 'Repeat these weights', reason: `You hit ${tgt} reps but it was ${vs}. Same target until it feels closer to plan.${lowNote}` };
  }
  if (dAvg >= -2) {
    const prev = past[1];
    const prevTop = prev ? Math.max(...prev.sets.map((x) => x.w)) : null;
    const prevSets = prev ? prev.sets.filter((x) => x.w === prevTop && (x.tgtRir == null || x.tgtRir > 0)) : [];
    const prevMissed = prev && prevTop === top && prevSets.some((x) => x.reps < (prev.target || lo));
    if (prevMissed && top - step >= 0 && !isBW) return { action: 'decrease', weight: fix(Math.max(0, top - step)), target: tgt, label: `Drop to ${fix(top - step)} kg`, reason: 'Two sessions in a row short of target before the last set. Step back one increment, rebuild the reps, then push past it.' };
    return { action: 'repeat', weight: top, target: tgt, label: 'Repeat these weights', reason: `Some ${top} kg sets fell short of ${tgt} before the last set. Same weights and target — beat last time's reps.${lowNote}` };
  }
  return { action: 'decrease', weight: fix(Math.max(0, top - step)), target: tgt, label: `Drop to ${fix(Math.max(0, top - step))} kg`, reason: `Sets were well short of target (avg ${fmtE(dAvg)}). Lower the weight one step so you train in the right rep range.` };
}

/** Weight that should give `targetReps` with `rir` reps left, estimated from a set just done. */
export function weightFor(w, reps, effort, targetReps, rir, step) {
  const e1 = w * (1 + (reps + Math.max(0, effort ?? 0)) / 30);
  return fix(floorTo(e1 / (1 + (targetReps + rir) / 30), step));
}

/** In-session coaching after a set: returns {next, tip} for the following set. */
export function afterSet({ w, reps, effort, target, step, setIndex, planned, action, plannedNext, tgtRir = null, nextRir = null }) {
  let next = plannedNext ?? w;
  let tip = null;
  const more = setIndex < planned - 1;
  const nr = nextRir ?? 2;
  const aimNext = nextRir == null ? '' : ` Next set: ${fmtAim(nextRir)}.`;
  const calibrating = setIndex === 0 && (action === 'start' || action === 'comeback');
  let wt = null;
  if (calibrating && (effort >= 4 || effort <= -2 || reps - target >= 3)) {
    // +4 means "too easy": count it as ~6 left in the tank
    const e1 = w * (1 + (reps + (effort >= 4 ? 6 : Math.max(0, effort))) / 30);
    wt = fix(Math.max(0, Math.round(e1 / (1 + (target + nr) / 30) / step) * step));
  }
  const d = tgtRir != null && effort >= 0 ? effort - tgtRir : null;
  if (wt != null && Math.abs(wt - w) >= step) {
    next = wt; tip = `Weight finder: from that set, ${wt} kg should give about ${target} reps with ${nr} in the tank.`;
  } else if (tgtRir === 0 && effort < 0) {
    tip = effort < -FAIL_TOL
      ? `Failed at ${reps} — well short of ${target}. Worth a look: longer rest, form, or an off day? Add a note if something was off.`
      : `Failed at ${reps}, ${-effort} short of ${target} — fine on a to-failure set. It only counts lightly towards your next weight.`;
  } else if (effort <= -3) {
    const wt = weightFor(w, reps, 0, target, Math.max(1, nextRir ?? 1), step);
    if (wt < next) { next = wt; tip = `Missed by ${-effort} — dropped to ${wt} kg so the next set lands near ${target} reps. (Missing by 1–2? Keep the weight.)`; }
  } else if (effort < 0) {
    tip = `Close enough — keep the weight. A rep or two fewer on later sets is normal fatigue.`;
  } else if (d != null && more && d >= 2) {
    next = fix(Math.max(next, w + step));
    tip = `Easier than planned (${fmtE(effort)} vs aim ${fmtE(tgtRir)}) — next set goes up to ${next} kg.${aimNext}`;
  } else if (d != null && more && d <= -3 && w - step > 0) {
    next = fix(Math.min(next, w - step));
    tip = `Much harder than planned (${fmtE(effort)} vs aim ${fmtE(tgtRir)}) — next set drops to ${next} kg.${aimNext}`;
  } else if (d != null && more && d === -2) {
    tip = `Harder than planned (${fmtE(effort)} vs aim ${fmtE(tgtRir)}). Keep the weight — a rep or two fewer next set is fine.${aimNext}`;
  } else if (d != null && more) {
    tip = `On plan.${aimNext}`;
  } else if (effort >= 4 && more) {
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
