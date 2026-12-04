// Turns text copied from Boditrax 2.0 screenshots (iPhone Live Text, or the "Boditrax → Overload"
// Shortcut that reads several screenshots at once) into reading fields.
//
// Screens understood:
//  - Your Latest Scan table: Result | Value | Change   (Change column ignored)
//  - Muscle / Fat detail: Core, Left Arm, Right Arm, Left Leg, Right Leg
//  - Water detail: Intracellular / Extracellular fluid (also "Extra/Intra/ Cellular Water 16.50/24.00kg")
//  - Physique: body type ("Slim Muscular")
// Live Text may read a table row by row or column by column; both are handled.
import { withBodyFat } from './data.js';

const MAIN = [
  ['score', 'boditrax\\s*score'],
  ['metAge', 'metabolic\\s*age'],
  ['legScore', 'leg\\s*muscle\\s*score'],
  ['functional', 'functional\\s*muscle'],
  ['ffm', 'fat[\\s-]*free(?:\\s*mass)?|lean\\s*(?:body\\s*)?mass'],
  ['visceral', 'visceral(?:\\s*fat)?(?:\\s*(?:rating|level))?'],
  ['fatPct', 'body\\s*fat\\s*%|body\\s*fat\\s*percent(?:age)?|fat\\s*%'],
  ['fatMass', 'fat\\s*mass|body\\s*fat|\\bfat\\b'],
  ['muscleMass', '(?:total\\s*)?muscle(?:\\s*mass)?'],
  ['ecw', 'extra[\\s-]*cellular\\s*water(?:\\s*ratio)?|\\becw\\b'],
  ['waterKg', '(?:total\\s*)?(?:body\\s*)?water'],
  ['bone', 'bone(?:\\s*(?:mass|mineral))?'],
  ['cellular', 'cellular\\s*integrity|phase\\s*angle'],
  ['bmr', 'basal\\s*metabolic\\s*rate|\\bbmr\\b'],
  ['tdee', '\\btdee\\b|total\\s*daily\\s*energy(?:\\s*expenditure)?'],
  ['bmi', '\\bbmi\\b'],
  ['physique', 'physique(?:\\s*(?:score|rating))?'],
  ['protein', 'protein'],
  ['sarcopenia', 'sarcopenia'],
  ['weight', '(?:body\\s*)?weight'],
];
const SEGMENTS = [['Core', 'core|trunk|torso'], ['ArmL', 'left\\s*arm'], ['ArmR', 'right\\s*arm'], ['LegL', 'left\\s*leg'], ['LegR', 'right\\s*leg']];
const WATER = [['icwKg', 'intra[\\s-]*cellular(?:\\s*fluid)?:?'], ['ecwKg', 'extra[\\s-]*cellular(?:\\s*fluid)?:?']];

const RANGE = { score: [0, 2000], metAge: [10, 100], weight: [30, 250], waterKg: [15, 90], muscleMass: [15, 120], fatMass: [0.5, 150], fatPct: [2, 70], bone: [0.5, 8], cellular: [0.5, 20], ffm: [20, 160], visceral: [1, 59], bmr: [800, 4500], tdee: [1000, 7000], legScore: [0, 600], bmi: [10, 60], physique: [1, 9], protein: [5, 40], sarcopenia: [3, 20], functional: [0, 100], ecw: [20, 60], icwKg: [5, 60], ecwKg: [3, 40] };
const SEG_RANGE = { m: { Core: [10, 70], ArmL: [0.5, 12], ArmR: [0.5, 12], LegL: [2, 30], LegR: [2, 30] }, f: { Core: [0.1, 80], ArmL: [0.05, 15], ArmR: [0.05, 15], LegL: [0.1, 30], LegR: [0.1, 30] } };
const KG_ONLY = new Set(['weight', 'muscleMass', 'ffm', 'fatMass', 'waterKg', 'bone', 'icwKg', 'ecwKg']);
const PHYSIQUE_TYPES = ['hidden obese', 'obese', 'solidly built', 'under exercised', 'standard muscular', 'standard', 'thin and muscular', 'slim muscular', 'very muscular', 'thin', 'slim'];

// numbers; a leading sign marks the Change column. Times (11:15) are skipped. Unit kept.
const NUM_RE = /([+\-−–]\s?)?(\d{1,4}(?:\.\d{1,2})?)(?![\d:])\s*(kg|%)?/gi;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function parseDate(text) {
  let m = text.match(/(\d{1,2})(?:st|nd|rd|th)?[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s-]+(\d{4})/i);
  if (m) return new Date(+m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1]);
  m = text.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i);
  if (m) return new Date(+m[3], MONTHS.indexOf(m[1].toLowerCase()), +m[2]);
  return null;
}

const normalise = (raw) => raw.replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2');

/** Generic label → value reader. defs: [[key, regex]], ok(key, num) decides plausibility. */
function extract(text, defs, ok) {
  const re = new RegExp('(?:' + defs.map(([, r]) => `(${r})`).join('|') + ')(?:\\s*\\([^)]{0,12}\\))?', 'gi');
  const labels = [];
  let m;
  while ((m = re.exec(text))) {
    const gi = m.slice(1).findIndex((g) => g !== undefined);
    labels.push({ key: defs[gi][0], start: m.index, end: m.index + m[0].length });
  }
  if (!labels.length) return {};
  const nums = [];
  NUM_RE.lastIndex = 0;
  while ((m = NUM_RE.exec(text))) {
    const pos = m.index;
    if (labels.some((l) => pos >= l.start && pos < l.end)) continue;
    if (/[:\d.\/]/.test(text[pos - 1] || '')) continue;
    nums.push({ v: parseFloat(m[2]), signed: !!m[1], unit: (m[3] || '').toLowerCase(), pos });
  }
  const values = (a, b) => nums.filter((n) => n.pos >= a && n.pos < b && !n.signed);
  const found = {};
  const rowHits = labels.filter((l, i) => values(l.end, labels[i + 1] ? labels[i + 1].start : text.length).length).length;
  if (rowHits >= labels.length * 0.5) {
    labels.forEach((l, i) => {
      if (found[l.key] != null) return;
      const v = values(l.end, labels[i + 1] ? labels[i + 1].start : text.length).find((n) => ok(l.key, n));
      if (v) found[l.key] = v.v;
    });
  } else {
    const vals = nums.filter((n) => n.pos >= labels[labels.length - 1].end && !n.signed);
    labels.forEach((l, j) => { if (vals[j] && found[l.key] == null && ok(l.key, vals[j])) found[l.key] = vals[j].v; });
  }
  return found;
}

function screenType(t) {
  if (/total\s*muscle\s*mass/i.test(t)) return 'muscle';
  if (/total\s*fat\s*mass/i.test(t)) return 'fat';
  if (/total\s*water\s*mass|intra[\s-]*cellular\s*fluid|extra[\s-]*cellular\s*fluid/i.test(t)) return 'water';
  if (/score\s*\/\s*12|lower\s*torso/i.test(t)) return 'cell';
  if (/your\s*fat/i.test(t) && /your\s*muscle/i.test(t)) return 'physique';
  return 'main';
}

function parseScreen(raw) {
  const t = normalise(raw);
  const type = screenType(t);
  const out = {};
  // "Extra/Intra/ Cellular Water 16.50/24.00kg" (Boditrax Score breakdown list)
  const ei = t.match(/extra\s*\/\s*intra\s*\/?\s*cellular\s*water[^\d]*(\d{1,2}(?:\.\d{1,2})?)\s*\/\s*(\d{1,2}(?:\.\d{1,2})?)/i);
  if (ei) { out.ecwKg = parseFloat(ei[1]); out.icwKg = parseFloat(ei[2]); }
  const text = ei ? t.replace(ei[0], ' ') : t;
  if (type === 'muscle' || type === 'fat') {
    const p = type === 'muscle' ? 'm' : 'f';
    const seg = extract(text, SEGMENTS, (k, n) => n.unit !== '%' && n.v >= SEG_RANGE[p][k][0] && n.v <= SEG_RANGE[p][k][1]);
    for (const [k, v] of Object.entries(seg)) out[p + k] = v;
    const tot = text.match(new RegExp(`total\\s*${type}\\s*mass:?\\s*(\\d{1,3}(?:\\.\\d{1,2})?)\\s*kg`, 'i'));
    if (tot) out[type === 'muscle' ? 'muscleMass' : 'fatMass'] = parseFloat(tot[1]);
  } else if (type === 'water') {
    Object.assign(out, extract(text, WATER, (k, n) => n.unit !== '%' && n.v >= RANGE[k][0] && n.v <= RANGE[k][1]));
    const tot = text.match(/total\s*water\s*mass:?\s*(\d{1,3}(?:\.\d{1,2})?)\s*kg/i);
    if (tot) out.waterKg = parseFloat(tot[1]);
  } else if (type === 'physique') {
    const low = text.toLowerCase();
    const m = low.match(/\byou\b\s*:?\s*([a-z ]{3,24})/);
    const typeName = m && PHYSIQUE_TYPES.find((p) => m[1].trim().startsWith(p));
    if (typeName) out.physiqueType = typeName.replace(/\b\w/g, (c) => c.toUpperCase());
  } else if (type === 'main') {
    Object.assign(out, extract(text, MAIN, (k, n) => n.v >= RANGE[k][0] && n.v <= RANGE[k][1] && !(KG_ONLY.has(k) && n.unit === '%') && !(k === 'fatPct' && n.unit === 'kg')));
  }
  return { type, found: out };
}

/** Accepts one screen or several joined with "=== SCREEN ===" (from the Shortcut). Returns merged fields and the screens it recognised. */
export function parseBoditraxScreens(raw) {
  const chunks = raw.split(/\n?\s*={2,}\s*screen\s*={2,}\s*\n?/i).map((c) => c.trim()).filter(Boolean);
  const merged = {};
  const screens = [];
  for (const c of chunks) {
    const { type, found } = parseScreen(c);
    if (Object.keys(found).length) screens.push(type);
    for (const [k, v] of Object.entries(found)) if (merged[k] == null) merged[k] = v;
  }
  return { found: withBodyFat(merged), screens };
}

export function parseBoditrax(raw) { return parseBoditraxScreens(raw).found; }
