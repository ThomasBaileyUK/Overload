// Turns text copied from a Boditrax results screenshot (iPhone Live Text) into reading fields.
// Live Text may put each value before or after its label, or several on one line, so the text is
// read as a sequence of labels and numbers; the layout (value-after vs value-before) is detected,
// and each label takes the first number in its own segment that is plausible for that metric.
const LABELS = [
  ['metAge', 'metabolic\\s*age'],
  ['bmr', 'basal\\s*metabolic\\s*rate|\\bbmr\\b|metabolic\\s*rate'],
  ['ffm', 'fat[\\s-]*free\\s*mass|lean\\s*body\\s*mass|lean\\s*mass'],
  ['fatMass', 'fat\\s*mass'],
  ['fatPct', 'body\\s*fat\\s*(?:%|percentage|percent)?|fat\\s*(?:%|percentage|percent)'],
  ['legScore', 'leg\\s*muscle\\s*score'],
  ['muscleMass', '(?:total\\s*)?muscle\\s*mass'],
  ['visceral', 'visceral\\s*fat(?:\\s*rating|\\s*level)?|visceral'],
  ['bone', 'bone\\s*(?:mineral|mass)?'],
  ['physique', 'physique\\s*(?:rating|score)?'],
  ['ecw', 'extra[\\s-]*cellular\\s*water(?:\\s*ratio)?|\\becw\\b'],
  ['cellular', 'cellular\\s*integrity|phase\\s*angle'],
  ['water', '(?:total\\s*)?body\\s*water|\\bwater\\b|hydration'],
  ['weight', '(?:body\\s*)?weight'],
];
const RANGE = { weight: [30, 250], fatPct: [2, 70], fatMass: [1, 150], muscleMass: [10, 120], ffm: [20, 160], visceral: [1, 59], bone: [0.5, 8], bmr: [800, 4500], metAge: [10, 100], physique: [1, 9], water: [30, 80], ecw: [20, 60], cellular: [0.5, 20], legScore: [0, 600] };

const LABEL_RE = new RegExp(LABELS.map(([, r]) => `(${r})`).join('|'), 'gi');
const NUM_RE = /(\d{1,4}(?:\.\d{1,2})?)\s*(kg|%|kcal|yrs?|years?)?/gi;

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
    if (labels.some((l) => m.index >= l.start && m.index < l.end)) continue;
    nums.push({ v: parseFloat(m[1]), unit: (m[2] || '').toLowerCase(), pos: m.index });
  }
  if (!labels.length || !nums.length) return {};
  const between = (a, b) => nums.filter((n) => n.pos >= a && n.pos < b);
  let after = 0, before = 0;
  labels.forEach((l, i) => {
    if (between(l.end, labels[i + 1] ? labels[i + 1].start : text.length).length) after++;
    if (between(i ? labels[i - 1].end : 0, l.start).length) before++;
  });
  const valueAfter = after >= before;
  const found = {};
  const taken = new Set();
  labels.forEach((l, i) => {
    if (found[l.key] != null) return;
    const seg = valueAfter ? between(l.end, labels[i + 1] ? labels[i + 1].start : text.length) : between(i ? labels[i - 1].end : 0, l.start).reverse();
    const [lo, hi] = RANGE[l.key];
    for (const n of seg) {
      if (taken.has(n.pos) || n.v < lo || n.v > hi) continue;
      if (l.key === 'fatPct' && n.unit === 'kg') { if (found.fatMass == null && n.v <= 150) { found.fatMass = n.v; taken.add(n.pos); } continue; }
      if (l.key === 'fatMass' && n.unit === '%') continue;
      if (['weight', 'muscleMass', 'ffm'].includes(l.key) && n.unit === '%') continue;
      found[l.key] = n.v; taken.add(n.pos);
      break;
    }
  });
  return found;
}
