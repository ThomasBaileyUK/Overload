// Settings page: preferences, install guide, data, FAQ (with visuals where they help), what's in development.
import { state } from './store.js';
import { esc, icon, fmtDay, on, toast } from './ui.js';
import { SHORTCUT_STEPS } from './body.js';
import { SHORTCUT_URL } from './data.js';


const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

// ---------- visuals ----------
function vizProgression() {
  // 8 → 12 reps at 40 kg, then weight up and back to 8
  const s = [[40, 8], [40, 9], [40, 10], [40, 11], [40, 12], [42.5, 8], [42.5, 9]];
  const W = 320, H = 150, L = 8, B = 30, bw = 30, gap = (W - L * 2 - bw * s.length) / (s.length - 1);
  const y = (r) => H - B - ((r - 6) / 7) * (H - B - 26);
  const bars = s.map(([w, r], i) => {
    const x = L + i * (bw + gap), up = i === 5;
    return `<rect x="${x}" y="${y(r)}" width="${bw}" height="${H - B - y(r)}" rx="5" class="${up ? 'vz-acc' : i === 4 ? 'vz-top' : 'vz-bar'}"/>
      <text x="${x + bw / 2}" y="${y(r) - 6}" class="vz-num">${r}</text>
      <text x="${x + bw / 2}" y="${H - 14}" class="vz-lab">${w}</text>`;
  }).join('');
  const x5 = L + 5 * (bw + gap);
  return `<figure class="viz"><svg viewBox="0 0 ${W} ${H + 8}" role="img" aria-label="Reps rise from 8 to 12 at 40 kg, then the weight goes up to 42.5 kg and reps drop back to 8">
    <line x1="${L}" x2="${W - L}" y1="${y(12)}" y2="${y(12)}" class="vz-dash"/><text x="${W - L}" y="${y(12) - 6}" class="vz-cap" text-anchor="end">top of range</text>
    ${bars}<text x="${x5 + bw / 2}" y="${H + 6}" class="vz-acc-t">+2.5 kg</text>
    <text x="${L}" y="${H + 6}" class="vz-cap">reps above · kg below</text></svg>
    <figcaption>Reps climb at the same weight. Once every set hits the top with reps to spare, the weight steps up and reps reset.</figcaption></figure>`;
}
function vizTank() {
  const cells = [[-3, 'neg'], [-2, 'neg'], [-1, 'neg'], [0, 'zero'], [1, 'pos'], [2, 'pos'], [3, 'pos'], [4, 'easy']];
  return `<figure class="viz"><div class="tank">${cells.map(([v, c]) => `<div class="tank-c ${c}"><b>${v > 0 ? '+' + v : v}</b></div>`).join('')}</div>
    <div class="tank-l"><span style="grid-column:1/4">missed the target by this many</span><span style="grid-column:4/5">max</span><span style="grid-column:5/8" class="sweet">sweet spot for growth</span><span style="grid-column:8/9">too easy</span></div>
    <figcaption>Rate every set by how many more reps you could have done. Fall short of the target and it's scored automatically (target 8, got 5 = −3).</figcaption></figure>`;
}
function vizStruggle() {
  return `<figure class="viz"><div class="fork">
    <div class="fork-c keep"><span>Going to miss by</span><b>1–2 reps</b><em>Keep the weight</em><small>Normal fatigue, still a productive set.</small></div>
    <div class="fork-c drop"><span>Going to miss by</span><b>3+ reps</b><em>Drop one step</em><small>Stay in the growth rep range; the app lowers it for you.</small></div></div></figure>`;
}
function vizComeback() {
  const rows = [['Under 3 weeks', 100], ['3–5 weeks', 92], ['5–10 weeks', 85], ['10–20 weeks', 80], ['20+ weeks', 70]];
  return `<figure class="viz"><div class="cbars">${rows.map(([l, p]) => `<div class="cbar"><span>${l}</span><div class="cbar-t"><div style="width:${p}%"></div></div><b>${p}%</b></div>`).join('')}</div>
    <figcaption>Starting weight after time off, as a share of what you last lifted. Your first set then fine-tunes it.</figcaption></figure>`;
}
function vizVolume() {
  return `<figure class="viz"><div class="vol"><div class="vol-band"></div><div class="vol-m" style="left:${(6 / 26) * 100}%">6<small>low</small></div><div class="vol-m ok" style="left:${(14 / 26) * 100}%">14<small>in range</small></div><div class="vol-m" style="left:${(23 / 26) * 100}%">23<small>high</small></div></div>
    <div class="vol-axis"><span>0</span><span style="left:${(10 / 26) * 100}%">10</span><span style="left:${(20 / 26) * 100}%">20</span></div>
    <figcaption>Hard sets per muscle per week. The shaded 10–20 zone is where most muscle-growth research lands.</figcaption></figure>`;
}
function vizCalories() {
  return `<figure class="viz"><div class="eqn"><span class="eq-b">BMR<small>from Boditrax</small></span><i>+</i><span class="eq-b">Daily life<small>activity level</small></span><i>+</i><span class="eq-b">Training<small>your workouts</small></span><i>=</i><span class="eq-b acc">Maintenance</span></div>
    <figcaption>Then ~10% more for lean muscle gain, or up to 20% less (never below your BMR) to lose fat.</figcaption></figure>`;
}

const FAQ = [
  ['How does the app choose my next weight?', `<p>It uses <b>double progression</b>: reps first, then weight. Each exercise has a rep range (e.g. 8–12).</p>${vizProgression()}<p>Each set is judged against its aim (e.g. +2, +1, then the last set to failure). Rules: every set at the top of the range and on plan or easier → weight up · much easier than planned → bigger jump · targets hit → add a rep · some sets short → repeat · short twice, or well short → drop a step · no progress for 3 sessions → try a lighter week or a different variant.</p><p>The last set and any added set count half, and failing up to 2 reps short of the target on them still counts as on plan, because failing is the point. Falling further short is flagged so you can look at why.</p>`],
  ['What are the aims on each set?', `<p>Each set has a planned number of reps left in the tank. Earlier sets stop short so you don't burn out early, and the last set goes to failure:</p><figure class="viz"><div class="eqn"><span class="eq-b">Set 1<small>stop with 2 left</small></span><i>→</i><span class="eq-b">Set 2<small>stop with 1 left</small></span><i>→</i><span class="eq-b acc">Last set<small>to failure</small></span></div><figcaption>4 sets: +3, +2, +1, failure. Your aim is highlighted on the rating buttons.</figcaption></figure><p>Log what actually happened. If a set is 2+ easier than planned, the next set goes up a step; much harder, it comes down. Had reps left on the last set? One more set is added at the same weight, to failure — skip it if you don't want it.</p><p>Turn off "Take the last set to failure" in an exercise's settings for lifts you can't fail safely (e.g. barbell squat without safeties). Need an odd rep count, like failing at 2? Tap <b>Other</b> on the rep buttons.</p>`],
  ['What does "reps left in the tank" mean?', vizTank()],
  ['I\'m struggling on a later set. Keep the weight or drop it?', vizStruggle()],
  ['Why does each machine have its own numbers?', `<p>A cable shoulder press and a dumbbell shoulder press load you differently, so each variant keeps its own weights, history and suggestions. Swap machines mid-workout and the app picks up that machine's numbers.</p><p>If you change weight between sets (20 → 22.5 → 25), it remembers each set's weight and plans the same pattern next time.</p>`],
  ['Coming back after a break — what weight do I start with?', `<p>Strength holds for about 3 weeks off, then fades. The app scales your starting weights for the time away, then climbs back two steps at a time to your previous best.</p>${vizComeback()}`],
  ['How much should I train each muscle?', vizVolume()],
  ['Single-arm and single-leg exercises', `<p>These log left and right separately. Progression follows your <b>weaker</b> side, and the app tells you when one side is 2+ reps behind so you can lead with it.</p>`],
  ['How are my calories worked out?', vizCalories()],
  ['Logging food: scanning labels and building meals', `<p><b>Packets:</b> Food → Log → <b>Scan label</b> and photograph the nutrition table (flat, in focus, filling most of the frame). It's read on your phone, then you check the numbers, name it and say how much you had. A ✓ shows when the calories match the protein, carbs and fat.</p><p><b>Cooked meals:</b> <b>Build a meal</b>, add each ingredient (scan the packets; onion, garlic, coriander, spices, veg and meat are built in), set how many portions it makes, and log a portion. It's saved for next time.</p><p><b>Regulars:</b> everything you log appears in Quick add with your usual amount. Star your daily ones and “Add all ★” logs them in one tap.</p>`],
  ['How do I get my Boditrax results in?', `<p>Screenshot <b>Your Latest Scan</b> (two screenshots), plus the <b>Muscle</b>, <b>Fat</b> and <b>Water</b> screens. Then Body → + Reading → <b>Choose screenshots</b> and pick them all; the app reads them on your phone and fills in the reading for you to check.</p>`],
];

export function viewSettings() {
  const s = state.settings;
  const segs = (key, opts) => `<div class="seg sm">${opts.map(([v, l]) => `<button class="${String(s[key]) === String(v) ? 'sel' : ''}" data-act="setSetting" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const installed = isStandalone();
  return `<header class="page-head"><button class="iconbtn" data-back="#/today" aria-label="Back">${icon('back')}</button><h1>Settings</h1></header>
  <div class="card settings">
    <div class="set-row"><span>Theme</span>${segs('theme', [['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']])}</div>
    <div class="set-row"><span>Lifting units</span>${segs('units', [['kg', 'kg'], ['lb', 'lb']])}</div>
    <div class="set-row"><span>Height</span>${segs('heightUnit', [['cm', 'cm'], ['ft', 'ft in']])}</div>
    <div class="set-row"><span>Body weight</span>${segs('bodyUnit', [['kg', 'kg'], ['st', 'st lb']])}</div>
    <div class="set-row"><span>Rest timer</span>${segs('restScale', [[0.75, 'Shorter'], [1, 'Standard'], [1.25, 'Longer']])}</div>
    <div class="set-row"><span>Express lunch sessions</span>${segs('expressLunch', [[true, 'On'], [false, 'Off']])}</div>
    <div class="set-row"><span>Voice logging button</span>${segs('voice', [[true, 'On'], [false, 'Off']])}</div>
    <button class="set-row link" data-go="#/schedule"><span>Training schedule</span>${icon('chev')}</button>
    <button class="set-row link" data-act="rerunSetup"><span>Run first-time setup again</span>${icon('chev')}</button>
  </div>

  <details class="card acc install" ${installed ? '' : 'open'}><summary><span>${icon('today')} Install on your iPhone</span>${installed ? '<span class="pill great">installed</span>' : ''}</summary>
    ${installed ? `<p class="muted">You're using the Home Screen app. Nothing else to do.</p>` : ''}
    <p class="muted sm">Apple doesn't let websites install themselves, so this is a one-off, 20-second job in Safari:</p>
    <ol class="istep">
      <li><div class="istep-t"><b>Open the app in Safari</b><span>Not Chrome or another browser.</span></div><button class="btn ghost sm" data-act="copyLink">Copy link</button></li>
      <li><div class="istep-t"><b>Tap ••• next to the address bar</b><span>On iOS 26. Older iOS: tap the Share button instead and skip step 3.</span></div>
        <div class="mock bar"><span class="mock-url">thomasbaileyuk.github.io</span><span class="mock-dots hl">•••</span></div></li>
      <li><div class="istep-t"><b>Tap Share</b></div><div class="mock menu"><span>${icon('back')} Back</span><span class="hl">⬆︎ Share</span><span>☆ Add Bookmark</span></div></li>
      <li><div class="istep-t"><b>Scroll down, tap Add to Home Screen</b></div><div class="mock menu"><span>Add to Reading List</span><span class="hl">⊞ Add to Home Screen</span><span>Find on Page</span></div></li>
      <li><div class="istep-t"><b>Leave “Open as Web App” on, tap Add</b><span>Then always open Overload from its Home Screen icon. Its data is separate from Safari's.</span></div>
        <div class="mock msheet"><div><span>Overload</span><span class="mock-add">Add</span></div><div><span>Open as Web App</span><span class="mock-toggle"></span></div></div></li>
    </ol>
  </details>

  <h2 class="section">Your data</h2>
  <div class="card">
    <p class="muted sm">Everything is stored on this phone only, with no account and no cloud. ${state.lastBackup ? 'Last backup: ' + fmtDay(state.lastBackup) + '.' : 'Not backed up yet.'}</p>
    <div class="row gap wrap"><button class="btn ghost grow" data-act="exportJson">Back up (JSON)</button><button class="btn ghost grow" data-act="importJson">Restore backup</button><button class="btn ghost grow" data-act="exportCsv">Export sets (CSV)</button></div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>
  </div>

  <h2 class="section">Boditrax Shortcut (optional)</h2>
  <div class="card">
    <p class="sm">You don't need it any more: Body → + Reading → <b>Choose screenshots</b> reads them inside the app. The Shortcut is a backup that uses your iPhone's own text recognition.</p>
    ${SHORTCUT_URL ? `<a class="btn primary wide" href="${esc(SHORTCUT_URL)}" target="_blank" rel="noopener">${icon('plus')} Add the Shortcut</a>` : `<details class="inline"><summary>Set it up (2 minutes, once)</summary>${SHORTCUT_STEPS}</details>`}
  </div>

  <h2 class="section">Questions</h2>
  <div class="faq">${FAQ.map(([q, a]) => `<details class="card acc"><summary><span>${esc(q)}</span></summary><div class="acc-b">${a}</div></details>`).join('')}</div>

  <h2 class="section">In development</h2>
  <div class="card dev">
    <div class="soon">${icon('camera')}<div><b>New to the gym? Snap the machine</b><span>Not sure what a machine is called or how to use it? Take a photo: the app recognises it, loads the right exercise with your history, and shows how to set it up.</span></div></div>
    <div class="soon">${icon('heart')}<div><b>Apple Health & Fitness</b><span>Workouts count towards your Activity rings, and your weight and heart rate flow in automatically.</span></div></div>
    <div class="soon">${icon('sparkle')}<div><b>AI meal plans</b><span>Weekly plans written around your tastes and what's in your fridge, not just a recipe library.</span></div></div>
  </div>

  <button class="btn ghost danger-text wide mt" data-act="resetAll">Erase all data</button>
  <p class="hint center">Overload · v1.8</p>`;
}

on({
  copyLink: async () => {
    const url = location.origin + location.pathname;
    try { await navigator.clipboard.writeText(url); toast('Link copied. Paste it into Safari'); } catch { toast(url, 5000); }
  },
});
