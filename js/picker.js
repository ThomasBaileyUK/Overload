// Exercise picker: search, filter by gym zone or muscle, create custom exercises.
import { state, save, allExercises, historyFor, uid } from './store.js';
import { MUSCLES, EQUIP, MOVEMENTS } from './data.js';
import { esc, sheet, closeSheet, updateSheet, on, actions, icon, wLabel, toast } from './ui.js';

const ZONES = ['Eleiko free weights', 'Eleiko racks & platforms', 'Technogym machines', 'Cables', 'Bodyweight'];

export function openPicker(onPick) {
  let q = '', zone = null, muscle = null;
  const list = () => {
    let xs = allExercises();
    if (zone) xs = xs.filter((e) => EQUIP[e.eq].zone === zone);
    if (muscle) xs = xs.filter((e) => e.m.includes(muscle));
    if (q) { const t = q.toLowerCase(); xs = xs.filter((e) => (e.name + ' ' + (MOVEMENTS[e.mv] || '') + ' ' + e.m.map((m) => MUSCLES[m]).join(' ')).toLowerCase().includes(t)); }
    const groups = {};
    for (const e of xs) (groups[MOVEMENTS[e.mv] || 'Custom'] ||= []).push(e);
    if (!xs.length) return `<p class="muted center">No matches. <button class="linkbtn" data-act="customEx">Create a custom exercise</button></p>`;
    return Object.entries(groups).map(([g, es]) => `<div class="grp">${esc(g)}</div>${es.map((e) => { const h = historyFor(e.id)[0]; return `<button class="li" data-act="pickEx" data-id="${e.id}"><div><div class="li-t">${esc(e.name)}</div><div class="li-s">${esc(EQUIP[e.eq].label)} · ${e.m.map((m) => MUSCLES[m]).join(', ')}${h ? ' · last ' + wLabel(h.sets[0].w) : ''}</div></div>${icon('plus')}</button>`; }).join('')}`).join('');
  };
  const chips = () => `<div class="chips scroll">${ZONES.map((z) => `<button class="chip ${zone === z ? 'sel' : ''}" data-act="pkZone" data-z="${esc(z)}">${esc(z)}</button>`).join('')}</div>
    <div class="chips scroll">${Object.entries(MUSCLES).map(([k, v]) => `<button class="chip ${muscle === k ? 'sel' : ''}" data-act="pkMuscle" data-m="${k}">${v}</button>`).join('')}</div>`;
  sheet(`<h3>Add exercise</h3>
    <input id="pk-q" type="search" placeholder="Search e.g. shoulder press, cable, glutes" autocomplete="off">
    <div id="pk-chips">${chips()}</div>
    <div id="pk-list" class="list">${list()}</div>
    <button class="btn ghost wide mt" data-act="customEx">${icon('plus')} Create custom exercise</button>
    <div class="soon">${icon('camera')} <div><b>In development: snap the machine</b><span>Soon you'll be able to photograph a machine to find it. For now, use the gym-zone filters above.</span></div></div>`, { tall: true });
  const qi = document.getElementById('pk-q');
  qi.addEventListener('input', () => { q = qi.value; document.getElementById('pk-list').innerHTML = list(); });
  const refresh = () => { document.getElementById('pk-chips').innerHTML = chips(); document.getElementById('pk-list').innerHTML = list(); };
  actions.pkZone = (el) => { zone = zone === el.dataset.z ? null : el.dataset.z; refresh(); };
  actions.pkMuscle = (el) => { muscle = muscle === el.dataset.m ? null : el.dataset.m; refresh(); };
  actions.pickEx = (el) => { closeSheet(); onPick(el.dataset.id); };
  actions.customEx = () => customSheet(onPick);
}

function customSheet(onPick) {
  updateSheet(`<h3>Custom exercise</h3><div class="form">
    <label>Name<input id="cx-name" placeholder="e.g. Technogym Kinesis chest press"></label>
    <label>Movement (for swaps)<select id="cx-mv">${Object.entries(MOVEMENTS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label>Main muscle<select id="cx-m">${Object.entries(MUSCLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label>Equipment<select id="cx-eq">${Object.entries(EQUIP).map(([k, v]) => `<option value="${k}">${v.label}${v.brand ? ' (' + v.brand + ')' : ''}</option>`).join('')}</select></label>
    <label>Type<select id="cx-kind"><option value="comp">Compound (8–12 reps)</option><option value="heavy">Heavy compound (6–10)</option><option value="iso">Isolation (10–15)</option><option value="small">Small isolation (12–20)</option></select></label>
    <label>Weight step (kg)<input id="cx-step" type="text" inputmode="decimal" value="2.5"></label>
  </div><button class="btn primary wide" data-act="saveCustom">Create</button>`);
  actions.saveCustom = () => {
    const name = document.getElementById('cx-name').value.trim();
    if (!name) return toast('Give it a name');
    const kind = document.getElementById('cx-kind').value;
    const range = { heavy: [6, 10], comp: [8, 12], iso: [10, 15], small: [12, 20] }[kind];
    const ex = { id: uid('cx'), name, mv: document.getElementById('cx-mv').value, m: [document.getElementById('cx-m').value], s: [], eq: document.getElementById('cx-eq').value, kind, step: parseFloat(document.getElementById('cx-step').value) || 2.5, range };
    state.customExercises.push(ex); save();
    closeSheet(); onPick(ex.id); toast('Created ' + name);
  };
}
on({});
