// Turns text copied from a Boditrax 2.0 results screenshot (iPhone Live Text) into reading fields.
// The Virgin Active app shows a table: Result | Value | Change (e.g. "Weight (kg)  64.80  +1.90").
// Live Text may read it row by row or column by column, so both are handled. Signed numbers are
// the Change column and are ignored. Body fat % isn't shown by Boditrax 2.0, so it's calculated.
import { withBodyFat } from './data.js';

// Order matters where labels overlap: longer / more specific first.
const LABELS = [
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
const RANGE = { score: [0, 2000], metAge: [10, 100], weight: [30, 250], waterKg: [15, 90], muscleMass: [15, 120], fatMass: [0.5, 150], fatPct: [2, 70], bone: [0.5, 8], cellular: [0.5, 20], ffm: [20, 160], visceral: [1, 59], bmr: [800, 4500], tdee: [1000, 7000], legScore: [0, 600], bmi: [10, 60], physique: [1, 9], protein: [5, 40], sarcopenia: [3, 20], functional: [0, 100], ecw: [20, 60] };

// label plus an optional unit in brackets, e.g. "Weight (kg)", "Sarcopenia (kg/m²)"
const LABEL_RE = new RegExp('(?:' + LABELS.map(([, r]) => `(${r})`).join('|') + ')(?:\\s*\\([^)]{0,12}\\))?', 'gi');
// numbers; a leading sign marks the Change column. Times (11:15) and dates are skipped.
const NUM_RE = /([+\-−–]\s?)?(\d{1,4}(?:\.\d{1,2})?)(?![\d:])/g;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseDate(text) {
  let m = text.match(/(\d{1,2})(?:st|nd|rd|th)?[\s-]+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?[\s-]+(\d{4})/i);
  if (m) return new Date(+m[3], MONTHS.indexOf(m[2].toLowerCase()), +m[1]);
  m = text.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i);
  if (m) return new Date(+m[3], MONTHS.indexOf(m[1].toLowerCase()), +m[2]);
  return null;
}

export function parseBoditrax(raw) {
  const text = raw.replace(/(\d),(\d{3})(?!\d)/g, '$1$2').replace(/(\d),(\d{1,2})(?!\d)/g, '$1.$2');
  const labels = [];
  let m;
  LABEL_RE.lastIndex = 0;
  while ((m = LABEL_RE.exec(text))) {
    const gi = m.slice(1).findIndex((g) => g !== undefined);
    labels.push({ key: LABELS[gi][0], start: m.index, end: m.index + m[0].length });
  }
  const nums = [];
  NUM_RE.lastIndex = 0;
  while ((m = NUM_RE.exec(text))) {
    const pos = m.index;
    if (labels.some((l) => pos >= l.start && pos < l.end)) continue;
    if (/[:\d.]/.test(text[pos - 1] || '')) continue; // part of a time like 11:15
    nums.push({ v: parseFloat(m[2]), signed: !!m[1], pos });
  }
  if (!labels.length) return {};
  const values = (a, b) => nums.filter((n) => n.pos >= a && n.pos < b && !n.signed);
  const found = {};
  const ok = (key, v) => v >= RANGE[key][0] && v <= RANGE[key][1];

  // Row by row: each label's value sits between it and the next label
  const rowHits = labels.filter((l, i) => values(l.end, labels[i + 1] ? labels[i + 1].start : text.length).length).length;
  if (rowHits >= labels.length * 0.5) {
    labels.forEach((l, i) => {
      if (found[l.key] != null) return;
      const v = values(l.end, labels[i + 1] ? labels[i + 1].start : text.length).find((n) => ok(l.key, n.v));
      if (v) found[l.key] = v.v;
    });
  } else {
    // Column by column: all labels, then the values in the same order (then the changes)
    const last = labels[labels.length - 1].end;
    const vals = nums.filter((n) => n.pos >= last);
    let j = 0;
    for (const l of labels) {
      while (j < vals.length && vals[j].signed) j++;
      if (j >= vals.length) break;
      if (found[l.key] == null && ok(l.key, vals[j].v)) found[l.key] = vals[j].v;
      j++;
    }
  }
  return withBodyFat(found);
}
