// Reads the text of a UK/EU nutrition label (from on-device OCR) into per-100 g values.
// Handles the usual layouts: "Per 100g | Per ½ pack (150g) | %RI", kJ and kcal on one line or two,
// "Energy (kJ)" / "Energy (kcal)" rows, per-serving column first, "<0.5g", "Trace", comma decimals,
// and common OCR slips (g read as 9, kcal as "keal", kJ as "k)", 0 as O, 1 as i, 5 as S).

const NUM = '(\\d+(?:[.,]\\d+)?)';

function clean(line) {
  let s = ' ' + line + ' ';
  s = s.replace(/k\s?[ce][ae]?[l1i|!]/gi, 'kcal');
  s = s.replace(/(\d)\s?k[j)\]1|l](?![a-z])/gi, '$1kJ');
  s = s.replace(/(?<=\d)[il|!](?=\d|kcal|kJ|g\b)/g, '1');
  s = s.replace(/(?<=[\s<(])[oO](?=[gG]\b|[.,]\d|\d)/g, '0');
  s = s.replace(/(?<=\d)[oO](?=\d|g\b|\b)/g, '0');
  s = s.replace(/(?<=[\s(])S(?=\d)/g, '5');
  s = s.replace(/(\d),(\d)/g, '$1.$2');
  return s.trim();
}

const ROWS = [
  ['ignore', /reference|intake|adult|8400|2000\s*kcal/],
  ['sat', /satur/],
  ['sugar', /sugar/],
  ['ignore', /polyol|starch|unsat|mono|poly|lactose|of which\s*$/],
  ['fibre', /fib[rfe]{2}|fiber/],
  ['protein', /prot[eo]in|protein/],
  ['salt', /\bsa[l1i|]?t\b|sodium/],
  ['fat', /\bfat\b|\bfats\b/],
  ['carb', /carbo|\bcarb/],
  ['energy', /energ|kcal|\bkj\b|calorie/],
];

function rowKey(lower) {
  for (const [k, re] of ROWS) if (re.test(lower)) return k;
  return null;
}

function tokens(s) {
  const out = [];
  const re = new RegExp(`(trace|\\bnil\\b|\\btr\\b)|(<\\s*)?${NUM}\\s*(kcal|kj|mg|g|%)?`, 'gi');
  let m;
  while ((m = re.exec(s))) {
    if (m[1]) { out.push({ v: 0, unit: 'g', raw: m[1], lt: false }); continue; }
    const unit = (m[4] || '').toLowerCase();
    if (unit === '%') continue;
    out.push({ v: parseFloat(m[3]), raw: m[3], unit, lt: !!m[2] });
  }
  return out;
}

function header(lines) {
  // find the line that names the columns
  for (let i = 0; i < Math.min(lines.length, 12); i++) {
    const l = lines[i].toLowerCase().replace(/m[l1i!|]{1,2}\b/g, 'ml');
    if (!/100\s*(g|ml)|\bper\b|provides|typical/.test(l)) continue;
    const marks = [];
    let m;
    const re100 = /100\s*(g|ml)\b/g;
    while ((m = re100.exec(l))) marks.push({ i: m.index, type: 'per100', basis: m[1] === 'ml' ? 'ml' : 'g' });
    const reSv = /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/g;
    let servingG = null;
    while ((m = reSv.exec(l))) { const v = parseFloat(m[1].replace(',', '.')); if (v !== 100) { marks.push({ i: m.index, type: 'serving' }); if (servingG == null) servingG = v; } }
    const reW = /\b(serving|pack|pot|bar|portion|can|bottle|slice|biscuit|item|piece|pouch|tub|sachet|scoop)\b/g;
    while ((m = reW.exec(l))) marks.push({ i: m.index, type: 'serving' });
    if (!marks.length) continue;
    marks.sort((a, b) => a.i - b.i);
    const cols = [];
    for (const mk of marks) if (cols[cols.length - 1] !== mk.type) cols.push(mk.type);
    const unit = marks.find((x) => x.type === 'per100')?.basis || (/\bml\b/.test(l) ? 'ml' : 'g');
    let label = null;
    const lm = l.match(/per\s+([a-z½/0-9 ]*?(serving|pack|pot|bar|portion|can|bottle|slice|biscuit|item|piece|pouch|tub|sachet|scoop))/);
    if (lm) label = lm[1].trim(); else if (/\bserving\b/.test(l)) label = 'serving';
    return { at: i, cols: dedupe(cols), servingG, basis: unit, label };
  }
  return { at: -1, cols: ['per100', 'serving'], servingG: null, basis: 'g', label: null };
}
const dedupe = (c) => c.filter((x, i) => c.indexOf(x) === i);

export function parseLabel(text) {
  const raw = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lines = raw.map(clean);
  const H = header(lines);
  const cols = H.cols;
  const rows = {};
  let kcal = null, kj = null;
  let gUnits = 0;
  const pending = [];
  for (let i = 0; i < lines.length; i++) {
    if (i === H.at) continue;
    const line = lines[i];
    const lower = line.toLowerCase();
    let key = rowKey(lower);
    const tk = tokens(line);
    if (key === 'ignore') continue;
    // values-only line right after a row that had none (OCR split the row)
    if (!key && tk.length && pending.length && !/kcal|kj/i.test(line)) key = pending.pop();
    if (!key) {
      if (/kcal/i.test(line) && kcal == null) { const k = tk.filter((t) => t.unit === 'kcal'); if (k.length) kcal = k.map((t) => t.v); }
      continue;
    }
    if (key === 'energy') {
      const unitHint = /\(?\s*kcal\s*\)?/i.test(line) && !tk.some((t) => t.unit) ? 'kcal' : /\(\s*kj\s*\)/i.test(line) && !tk.some((t) => t.unit) ? 'kj' : null;
      const kc = tk.filter((t) => t.unit === 'kcal' || (unitHint === 'kcal' && !t.unit));
      const kjs = tk.filter((t) => t.unit === 'kj' || (unitHint === 'kj' && !t.unit));
      if (kc.length && kcal == null) kcal = kc.map((t) => t.v);
      if (kjs.length && kj == null) kj = kjs.map((t) => t.v);
      continue;
    }
    if (rows[key]) continue;
    if (!tk.length) { pending.push(key); continue; }
    gUnits += tk.filter((t) => t.unit === 'g').length;
    rows[key] = tk;
  }
  // "g" misread as "9": strip a trailing 9 from unit-less values when the label normally prints g
  const fixG = gUnits >= 2;
  const val = (t) => {
    if (!t) return null;
    if (fixG && !t.unit && /9$/.test(t.raw) && t.raw.length > 1) return parseFloat(t.raw.slice(0, -1).replace(/\.$/, '')) || 0;
    return t.lt ? t.v : t.v;
  };
  const per100Idx = cols.indexOf('per100');
  const servIdx = cols.indexOf('serving');
  const pick = (arr, idx) => (arr && idx >= 0 && idx < arr.length ? arr[idx] : null);
  const energyAt = (idx) => {
    const k = pick(kcal, idx);
    if (k != null) return k;
    const j = pick(kj, idx);
    return j != null ? Math.round(j / 4.184) : null;
  };
  const colVals = (idx) => {
    const o = { kcal: energyAt(idx) };
    for (const [k, name] of [['protein', 'p'], ['carb', 'c'], ['fat', 'f'], ['sugar', 'sugar'], ['sat', 'sat'], ['fibre', 'fibre'], ['salt', 'salt']]) o[name] = val(pick(rows[k], idx));
    return o;
  };
  let per100 = per100Idx >= 0 ? colVals(per100Idx) : null;
  const serving = servIdx >= 0 ? colVals(servIdx) : null;
  let servingG = H.servingG;
  const warnings = [];
  // infer the serving size from the two columns if the header didn't say
  if (per100 && serving && !servingG) {
    const r = ['p', 'c', 'kcal'].map((k) => (per100[k] > 0 && serving[k] > 0 ? (serving[k] / per100[k]) * 100 : null)).filter(Boolean).sort((a, b) => a - b);
    if (r.length) servingG = Math.round(r[Math.floor(r.length / 2)]);
  }
  // only a per-serving column: scale to 100 g
  if (!per100 && serving && servingG) {
    per100 = {};
    for (const [k, v] of Object.entries(serving)) per100[k] = v == null ? null : Math.round((v * 100 / servingG) * 10) / 10;
    warnings.push(`Only per-serving values found; scaled to per 100 ${H.basis} using the ${servingG} ${H.basis} serving.`);
  }
  if (!per100) per100 = colVals(0);
  // fill gaps from the serving column
  if (serving && servingG) for (const k of Object.keys(per100)) if (per100[k] == null && serving[k] != null) per100[k] = Math.round((serving[k] * 100 / servingG) * 10) / 10;
  const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
  for (const k of Object.keys(per100)) per100[k] = k === 'kcal' ? (per100[k] == null ? null : Math.round(per100[k])) : (k === 'salt' ? (per100[k] == null ? null : Math.round(per100[k] * 100) / 100) : r1(per100[k]));
  const found = ['kcal', 'p', 'c', 'f'].filter((k) => per100[k] != null).length;
  const check = macroCheck(per100);
  if (check && !check.ok) warnings.push(`The numbers don't add up (macros make ${check.est} kcal vs ${per100.kcal} kcal on the label). Check them against the packet.`);
  if (found < 4) warnings.push('Some values could not be read. Fill in the gaps from the packet.');
  return { basis: H.basis, per100, serving: servingG ? { g: servingG, label: H.label } : null, found, warnings };
}

/** Energy from macros (protein 4, carbs 4, fat 9, fibre 2) vs the label's kcal. */
export function macroCheck(v) {
  if (v.kcal == null || v.p == null || v.c == null || v.f == null) return null;
  const est = Math.round(4 * v.p + 4 * v.c + 9 * v.f + 2 * (v.fibre || 0));
  const diff = Math.abs(est - v.kcal);
  return { est, ok: diff <= Math.max(25, v.kcal * 0.15) };
}
