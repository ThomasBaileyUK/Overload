// Progress: weekly volume per muscle, trends, insights, exercise and session analysis.
import { state, save, getEx, historyFor, weekStart, sessionsInWeek, setExSetting } from './store.js';
import { MUSCLES, EQUIP, DAYS } from './data.js';
import { suggest, sessionE1rm, e1rm, bestSet, avgEffort, fmtE, comebackFactor, computeStrengthTrend, TREND_RELIABLE, TREND_MAX_REPS, e1rmInfo } from './progression.js';
import { lineChart, columnChart, bandBars } from './charts.js';
import { esc, on, render, nav, wLabel, dispW, units, fmtDur, fmtDay, icon, effortClass, fmtEffort, confirmSheet, LB } from './ui.js';
import { exSettingsSheet, sessionSummary } from './workout.js';

const conv = (kg) => (units() === 'lb' ? kg * LB : kg);

function chips(sets) {
  return `<div class="setchips">${sets.map((z) => `<span>${dispW(z.w)}×${z.sides ? `L${z.sides.L.reps}/R${z.sides.R.reps}` : z.reps} <i class="eff ${effortClass(z.effort)}">${fmtEffort(z.effort)}</i></span>`).join('')}</div>${sets.some((z) => z.note) ? `<div class="hnote">${sets.map((z, k) => (z.note ? `Set ${k + 1}: ${esc(z.note)}` : '')).filter(Boolean).join(' · ')}</div>` : ''}`;
}

export function viewComeback() {
  const used = exercisesUsed();
  const head = `<header class="page-head"><button class="iconbtn" data-back="#/today" aria-label="Back">${icon('back')}</button><h1 class="h-sm">Starting weights</h1></header>`;
  const how = `<div class="card prose"><p><b>How it works.</b> Strength holds for about 3 weeks off, then fades: after 3–5 weeks you start 8% lighter, after 5–10 weeks 15%, after 10–20 weeks 20%, and after longer breaks 30%.</p>
    <p>Then your first set of each exercise is the <b>weight finder</b>: log the reps and how many were left in the tank, and the app works out the weight that should give your target reps with 2 left. After that it climbs back two steps at a time to your previous best, because muscle memory makes regaining much faster than first-time gains.</p>
    <p>Tip: tick <b>Ease-in</b> when you start the workout (one fewer set per exercise) for your first session back.</p></div>`;
  if (!used.length) return head + `<div class="card prose"><p><b>New to training?</b> You don't need to know your weights. For each exercise:</p><p>1. Pick a weight that feels light: you could do about 15 reps.<br>2. Do the target reps and rate how many you had left in the tank.<br>3. The app calculates the right weight for the remaining sets and remembers it for next time.</p><p>Use <b>Ease-in</b> (one fewer set) for your first two weeks while your body adapts, and expect fast progress early on.</p></div>`;
  const rows = used.map(([id, d]) => {
    const ex = getEx(id); if (!ex) return '';
    const h = historyFor(id);
    const s = suggest(ex, h);
    const top = Math.max(...h[0].sets.map((z) => z.w));
    const days = Math.floor((Date.now() - new Date(d).getTime()) / 864e5);
    const start = s.plan ? s.plan[0].w : s.weight;
    return `<button class="li" data-go="#/exercise/${id}"><div class="grow"><div class="li-t">${esc(ex.name)}</div><div class="li-s">Last ${wLabel(top)} · ${days} day${days === 1 ? '' : 's'} ago${comebackFactor(days) < 1 ? ` · −${Math.round((1 - comebackFactor(days)) * 100)}%` : ''}</div></div><div class="cb-w"><b>${wLabel(start)}</b><span>× ${s.target}</span></div></button>`;
  }).join('');
  return head + `<p class="muted sm">What each exercise will start at in your next workout.</p><div class="card"><div class="list">${rows}</div></div>` + how;
}

// Hard sets per muscle: sets within ~4 reps of failure count; secondary muscles count half.
export function muscleSets(sessions) {
  const m = {};
  for (const s of sessions) for (const e of s.entries) {
    const ex = getEx(e.exId); if (!ex) continue;
    const hard = e.sets.filter((x) => (x.effort ?? 0) <= 3).length;
    for (const k of ex.m) m[k] = (m[k] || 0) + hard;
    for (const k of ex.s || []) m[k] = (m[k] || 0) + hard * 0.5;
  }
  return m;
}

function exercisesUsed() {
  const seen = new Map();
  for (let i = state.sessions.length - 1; i >= 0; i--) for (const e of state.sessions[i].entries) if (!seen.has(e.exId)) seen.set(e.exId, state.sessions[i].date);
  return [...seen.entries()];
}

function insights() {
  const out = [];
  const used = exercisesUsed().slice(0, 30);
  for (const [id] of used) {
    const ex = getEx(id); if (!ex) continue;
    const h = historyFor(id);
    const s = suggest(ex, h);
    if (s.action === 'increase') out.push({ kind: 'up', id, text: `${ex.name}: ${s.label.toLowerCase()} next time` });
    if (s.stall) out.push({ kind: 'warn', id, text: `${ex.name}: stalled for 3 sessions — try a lighter week or swap variant` });
    const sided = h.slice(0, 3).flatMap((x) => x.sets.filter((z) => z.sides));
    if (sided.length >= 3) {
      const diff = sided.reduce((d, z) => d + (z.sides.L.reps - z.sides.R.reps), 0) / sided.length;
      if (Math.abs(diff) >= 1.5) out.push({ kind: 'warn', id, text: `${ex.name}: your ${diff < 0 ? 'left' : 'right'} side averages ${Math.abs(diff).toFixed(1)} reps fewer — lead with it each set` });
    }
    if (h.length >= 2) {
      const now = sessionE1rm(h[0].sets), before = Math.max(...h.slice(1).map((x) => sessionE1rm(x.sets)));
      if (now > before * 1.001 && Date.now() - new Date(h[0].date).getTime() < 14 * 864e5) out.push({ kind: 'pr', id, text: `${ex.name}: new best (est. 1-rep max ${dispW(now)} ${units()})` });
    }
  }
  return out.slice(0, 8);
}

export function viewProgress() {
  const now = new Date();
  const last7 = state.sessions.filter((s) => now - new Date(s.date) < 7 * 864e5);
  const ms = muscleSets(last7);
  const planned = DAYS.filter((d) => state.schedule.days[d]).length;
  const wk = sessionsInWeek();
  const weeks = [];
  for (let i = 7; i >= 0; i--) {
    const d = new Date(weekStart()); d.setDate(d.getDate() - i * 7);
    const ss = sessionsInWeek(d);
    weeks.push({ label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: ss.reduce((n, s) => n + s.entries.reduce((k, e) => k + e.sets.length, 0), 0) });
  }
  const ins = insights();
  const used = exercisesUsed();
  const volWeek = wk.reduce((v, s) => v + sessionSummary(s).volume, 0);
  if (!state.sessions.length) return `<header class="page-head"><h1>Progress</h1></header><div class="card empty-card"><h3>Nothing to chart yet</h3><p class="muted">Finish your first workout and this fills with weekly volume per muscle, strength trends for every machine, and when to go up in weight.</p><button class="btn primary" data-go="#/today">Go train</button></div>`;
  return `<header class="page-head"><h1>Progress</h1></header>
  <div class="stats">
    <div class="stat"><span>This week</span><b>${wk.length}<small>/${planned || '–'}</small></b><em>sessions</em></div>
    <div class="stat"><span>Sets</span><b>${wk.reduce((n, s) => n + sessionSummary(s).sets, 0)}</b><em>this week</em></div>
    <div class="stat"><span>Volume</span><b>${Math.round(conv(volWeek) / 100) / 10}<small>k</small></b><em>${units()} lifted</em></div>
  </div>
  ${ins.length ? `<div class="card"><div class="card-h"><h2>Insights</h2></div><div class="list">${ins.map((i) => `<button class="li ins ${i.kind}" data-go="#/exercise/${i.id}"><span class="ins-ic">${i.kind === 'up' ? '↑' : i.kind === 'pr' ? '★' : '!'}</span><div class="li-t">${esc(i.text)}</div>${icon('chev')}</button>`).join('')}</div></div>` : ''}
  <div class="card"><div class="card-h"><h2>Hard sets per muscle</h2><span class="muted sm">last 7 days</span></div>
    ${bandBars(Object.keys(MUSCLES).filter((k) => ms[k] || ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps'].includes(k)).map((k) => ({ label: MUSCLES[k], value: ms[k] || 0 })))}
    <p class="hint">Shaded zone = 10–20 hard sets a week, the range most muscle-growth research points to. Sets with 4+ reps left in the tank don't count as hard; a muscle that only assists (e.g. triceps on bench press) counts half.</p></div>
  <div class="card"><div class="card-h"><h2>Total sets per week</h2></div>${columnChart(weeks)}</div>
  <div class="card"><div class="card-h"><h2>Exercises</h2><span class="muted sm">tap for trends</span></div><div class="list">${used.slice(0, 40).map(([id, d]) => { const ex = getEx(id); if (!ex) return ''; const h = historyFor(id); const b = bestSet(h[0].sets); return `<button class="li" data-go="#/exercise/${id}"><div><div class="li-t">${esc(ex.name)}</div><div class="li-s">${fmtDay(d)} · best ${wLabel(b.w)} × ${b.reps} · ${h.length} session${h.length > 1 ? 's' : ''}</div></div>${icon('chev')}</button>`; }).join('')}</div></div>
  <div class="card"><div class="card-h"><h2>Workout history</h2></div><div class="list">${state.sessions.slice(-25).reverse().map((s) => { const sm = sessionSummary(s); return `<button class="li" data-go="#/session/${s.id}"><div><div class="li-t">${esc(s.name)}</div><div class="li-s">${fmtDay(s.date)} · ${fmtDur(s.duration)} · ${sm.sets} sets</div></div>${icon('chev')}</button>`; }).join('')}</div></div>`;
}

export function viewExercise(id) {
  const ex = getEx(id);
  if (!ex) return `<div class="empty">Exercise not found</div>`;
  const h = historyFor(id);
  const s = suggest(ex, h);
  const asc = h.slice().reverse();
  const e1 = asc.map((x) => {
    const inf = e1rmInfo(x.sets);
    const hiRep = inf.set && inf.set.reps > TREND_MAX_REPS;
    const dim = inf.low || hiRep;
    return { x: new Date(x.date).getTime(), y: conv(inf.v), dim, hiRep, low: inf.low, label: x.sets.map((z) => z.reps).join('/') + ' reps' + (dim ? ` · lower confidence (${hiRep ? 'over 12 reps' : 'no set within 2 of failure'})` : '') };
  });
  const anyDim = e1.some((p) => p.dim), allDim = e1.length && e1.every((p) => p.hiRep);
  const top = asc.map((x) => ({ x: new Date(x.date).getTime(), y: conv(Math.max(...x.sets.map((z) => z.w))) }));
  const eff = asc.map((x) => ({ x: new Date(x.date).getTime(), y: avgEffort(x.sets) ?? 0 }));
  const best = h.length ? Math.max(...h.map((x) => sessionE1rm(x.sets))) : 0;
  return `<header class="page-head"><button class="iconbtn" data-back="#/progress" aria-label="Back">${icon('back')}</button><h1 class="h-sm">${esc(ex.name)}</h1></header>
  <p class="muted sm">${esc(EQUIP[ex.eq].label)}${EQUIP[ex.eq].brand ? ' · ' + EQUIP[ex.eq].brand : ''} · ${ex.range[0]}–${ex.range[1]} reps · step ${ex.step} kg ${ex.notes ? ' · ⚙ ' + esc(ex.notes) : ''}</p>
  <div class="sug ${{ increase: 't-up', decrease: 't-down', 'add-rep': 't-rep', repeat: 't-same', start: 't-start', comeback: 't-start' }[s.action]}"><div class="sug-l">Next time: ${esc(s.label)}${s.weight != null ? ` · ${wLabel(s.weight)} × ${s.target}` : ''}</div><div class="sug-r">${esc(s.reason)}</div></div>
  <div class="row gap"><button class="btn ghost grow" data-act="exSettingsBtn" data-id="${id}">${icon('gear')} Machine settings</button></div>
  ${h.length ? `
  <div class="stats"><div class="stat"><span>Best est. 1RM</span><b>${dispW(best)}<small>${units()}</small></b></div><div class="stat"><span>Sessions</span><b>${h.length}</b></div><div class="stat"><span>Last</span><b class="sm">${fmtDay(h[0].date)}</b></div></div>
  <div class="card"><div class="card-h"><h2>Estimated 1-rep max</h2><span class="muted sm">${units()}</span></div>${lineChart(e1, { unit: units(), ariaLabel: 'Estimated one rep max over time' })}<p class="hint">Combines weight, reps and reps left in the tank so you can compare sessions even when the rep count changes. Uses your sets rated +2 or closer to failure, where the rating is most accurate.</p>${allDim ? `<p class="early">Lower confidence: these sets are over 12 reps, where one-rep-max estimates get less accurate. They're tracked here but left out of your overall strength trend.</p>` : anyDim ? `<p class="early">Dashed points are lower confidence: the best set was over 12 reps, or no set got within 2 reps of failure. Only sets rated +2 or closer (and 12 reps or fewer) give a confident estimate.</p>` : ''}</div>
  <div class="card"><div class="card-h"><h2>Working weight</h2><span class="muted sm">${units()}</span></div>${lineChart(top, { unit: units(), ariaLabel: 'Top weight over time' })}</div>
  <div class="card"><div class="card-h"><h2>Average reps left in the tank</h2></div>${lineChart(eff, { fmt: (v) => fmtE(v), band: [0, 3], ariaLabel: 'Average effort over time' })}<p class="hint">Shaded zone 0 to +3 = productive effort for muscle growth. Consistently above it means the weight's too light.</p></div>
  <div class="card"><div class="card-h"><h2>History</h2></div><div class="list">${h.map((x) => `<div class="li static"><div><div class="li-t">${fmtDay(x.date)} · target ${x.target}</div>${chips(x.sets)}${x.note ? `<div class="hnote">${icon('edit')} ${esc(x.note)}</div>` : ''}</div></div>`).join('')}</div></div>` : '<div class="card empty-card"><p class="muted">No sessions on this exact machine/variant yet.</p></div>'}`;
}
on({ exSettingsBtn: (el) => exSettingsSheet(el.dataset.id) });

export function viewSession(id, justDone) {
  const s = state.sessions.find((x) => x.id === id);
  if (!s) return `<div class="empty">Session not found <button class="btn" data-go="#/progress">Back</button></div>`;
  const sm = sessionSummary(s);
  const prev = (exId) => historyFor(exId).find((x) => new Date(x.date) < new Date(s.date));
  const effCounts = {};
  for (const e of s.entries) for (const x of e.sets) effCounts[x.effort] = (effCounts[x.effort] || 0) + 1;
  const effItems = Object.keys(effCounts).map(Number).sort((a, b) => a - b).map((k) => ({ label: fmtEffort(k) || '0', value: effCounts[k] }));
  const ms = muscleSets([s]);
  const prs = [];
  const rows = s.entries.map((e) => {
    const ex = getEx(e.exId);
    const now = sessionE1rm(e.sets);
    const p = prev(e.exId);
    const before = p ? sessionE1rm(p.sets) : null;
    const allBefore = historyFor(e.exId).filter((x) => new Date(x.date) < new Date(s.date)).map((x) => sessionE1rm(x.sets));
    const isPR = allBefore.length && now > Math.max(...allBefore) * 1.001;
    if (isPR) prs.push(ex.name);
    const vol = e.sets.reduce((v, x) => v + x.w * x.reps, 0);
    const dPct = before ? Math.round(((now - before) / before) * 1000) / 10 : null;
    return `<div class="sess-ex"><button class="sess-ex-h" data-go="#/exercise/${e.exId}"><div><div class="li-t">${esc(ex?.name || e.exId)} ${isPR ? '<span class="pill pr">★ best</span>' : ''}</div>
      <div class="li-s">vol ${Math.round(conv(vol))} ${units()} · avg ${fmtE(avgEffort(e.sets))}${dPct != null ? ` · <span class="${dPct > 0 ? 'good' : dPct < 0 ? 'bad' : ''}">${dPct > 0 ? '+' : ''}${dPct}% vs last</span>` : ' · first time'}</div></div>${icon('chev')}</button>
      ${chips(e.sets)}${e.note ? `<div class="hnote">${icon('edit')} ${esc(e.note)}</div>` : ''}</div>`;
  }).join('');
  return `<header class="page-head"><button class="iconbtn" data-back="#/progress" aria-label="Back">${icon('back')}</button><h1 class="h-sm">${esc(s.name)}</h1></header>
  ${justDone ? `<div class="card done-card"><div class="big-ic">${icon('check')}</div><h2>Workout saved</h2><p class="muted">${prs.length ? `New bests: ${esc(prs.join(', '))}. ` : ''}Your next targets are ready for each exercise.</p></div>` : ''}
  <p class="muted sm">${fmtDay(s.date)} · ${new Date(s.date).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${fmtDur(s.duration)}</p>
  <div class="stats"><div class="stat"><span>Sets</span><b>${sm.sets}</b></div><div class="stat"><span>Volume</span><b>${Math.round(conv(sm.volume))}<small>${units()}</small></b></div><div class="stat"><span>Avg effort</span><b class="eff ${effortClass(Math.round(sm.avg ?? 0))}">${fmtE(sm.avg)}</b></div></div>
  <div class="card"><div class="card-h"><h2>Exercises</h2></div>${rows}</div>
  <div class="card"><div class="card-h"><h2>Effort spread</h2><span class="muted sm">sets per reps-in-tank</span></div>${columnChart(effItems, { height: 120 })}<p class="hint">Most sets between 0 and +3 is the sweet spot. Lots of +4 means it's time to go heavier; lots of negatives means go lighter.</p></div>
  <div class="card"><div class="card-h"><h2>Muscles trained</h2></div>${bandBars(Object.entries(ms).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: MUSCLES[k], value: v })), { min: 3, max: 8, cap: 12 })}<p class="hint">Per session, 3–8 hard sets for a muscle is a productive dose.</p></div>
  <button class="btn ghost danger-text wide" data-act="delSession" data-id="${s.id}">${icon('trash')} Delete this workout</button>`;
}
on({ delSession: (el) => confirmSheet('Delete workout?', 'It will be removed from history and progression.', 'Delete', () => { state.sessions = state.sessions.filter((x) => x.id !== el.dataset.id); save(true); nav('#/progress'); }) });

// ---------- Overall strength trend (Today screen) ----------
export function strengthTrend(weeks = 12) { return computeStrengthTrend(state.sessions, { weeks }); }

export function strengthCard() {
  const t = strengthTrend();
  if (!t.pts.length && !t.lowConf.length) return '';
  const sign = (v) => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10) + '%';
  const names = t.lowConf.map((id) => getEx(id)?.name).filter(Boolean);
  const low = names.length ? `<p class="hint">Not in this trend: ${esc(names.slice(0, 3).join(', '))}${names.length > 3 ? ` and ${names.length - 3} more` : ''}. Sets over 12 reps give less accurate estimates, so they're tracked on each exercise's own page instead.</p>` : '';
  const chart = t.pts.length >= 2
    ? lineChart(t.pts, { unit: '%', ghost: t.ghost, fmt: (v) => (v > 0 ? '+' : '') + Math.round(v) + '%', ariaLabel: 'Strength change, 3-week rolling average' })
    : '<p class="muted sm">Your trend starts the next time you repeat an exercise.</p>';
  return `<div class="card"><div class="card-h"><h2>Strength trend</h2><button class="linkbtn sm" data-go="#/progress">Details</button></div>
    ${t.avg != null ? `<div class="headline"><b class="${t.avg >= 0 ? 'good' : 'bad'}">${sign(t.avg)}</b><span>average across ${t.n} exercise${t.n > 1 ? 's' : ''} since you started · ${t.up} up, ${t.down} down</span></div>` : ''}
    ${chart}
    ${t.pts.length && !t.reliable ? `<p class="early">Early days: trends become more reliable after ${TREND_RELIABLE} sessions (${t.count} so far).</p>` : ''}
    <p class="hint">Line = 3-week rolling average, so one off day doesn't show as a dip; faint dots are single sessions. Each exercise's sets near failure (+2 or closer, 12 reps or fewer) become an estimated one-rep max, compared with the first time you did it.</p>${low}</div>`;
}
