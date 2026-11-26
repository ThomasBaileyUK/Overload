// Spoken / typed set logging: "10 reps at 40 kilos, two left in the tank", "failed at 6", "12 at 42.5 easy"

const SMALL = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, a: null };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const HOMOPHONES = { to: 'two', too: 'two', for: 'four', won: 'one', ate: 'eight', tree: 'three', free: 'three' };

export function wordsToNumbers(text) {
  let t = text.toLowerCase().replace(/½/g, '.5').replace(/(\d),(\d)/g, '$1.$2').replace(/-/g, ' ');
  const toks = t.split(/\s+/).filter(Boolean);
  // Homophones ("to", "for") only count as numbers right before a set word: "two left", "for reps"
  for (let k = 0; k < toks.length; k++) {
    const next = (toks[k + 1] || '').replace(/[^a-z]/g, '');
    if (HOMOPHONES[toks[k]] && /^(left|more|reps?|kilos?|kg|spare|reserve|extra)$/.test(next)) toks[k] = HOMOPHONES[toks[k]];
  }
  const out = [];
  let i = 0;
  const isNumWord = (w) => (w in SMALL && w !== 'a') || w in TENS || w === 'hundred';
  while (i < toks.length) {
    const w = toks[i];
    if (isNumWord(w)) {
      let val = 0, cur = 0, last = null;
      while (i < toks.length) {
        const x = toks[i];
        if (x in SMALL && x !== 'a') {
          if (last === 'small' || (last === 'tens' && SMALL[x] >= 10)) break;
          cur += SMALL[x]; last = 'small'; i++;
        } else if (x in TENS) {
          if (last === 'small' || last === 'tens') break;
          cur += TENS[x]; last = 'tens'; i++;
        } else if (x === 'hundred') { cur = (cur || 1) * 100; last = null; i++; }
        else if (x === 'and' && last === null && cur >= 100 && toks[i + 1] && (toks[i + 1] in SMALL || toks[i + 1] in TENS) && toks[i + 1] !== 'a') { i++; }
        else break;
      }
      val += cur;
      // decimals: "point five", "and a half"
      if (toks[i] === 'point' && toks[i + 1] && toks[i + 1] in SMALL) { val += SMALL[toks[i + 1]] / 10; i += 2; }
      else if ((toks[i] === 'and' && toks[i + 1] === 'a' && /^half/.test(toks[i + 2] || '')) ) { val += 0.5; i += 3; }
      else if (toks[i] === 'and' && /^half/.test(toks[i + 1] || '')) { val += 0.5; i += 2; }
      out.push(String(val));
      continue;
    }
    if (/^\d+(\.\d+)?$/.test(w) && toks[i + 1] === 'and' && toks[i + 2] === 'a' && /^half/.test(toks[i + 3] || '')) { out.push(String(parseFloat(w) + 0.5)); i += 4; continue; }
    if (/^\d+(\.\d+)?$/.test(w) && toks[i + 1] === 'point' && /^\d$/.test(toks[i + 2] || '')) { out.push(w + '.' + toks[i + 2]); i += 3; continue; }
    out.push(w); i++;
  }
  return out.join(' ');
}

const NUM = '(\\d+(?:\\.\\d+)?)';

/**
 * @param text spoken/typed phrase
 * @param ctx {target, units:'kg'|'lb', weight (kg, current)}
 * @returns {reps, weightKg, effort, failed, heard}
 */
export function parseSet(text, ctx = {}) {
  const t = ' ' + wordsToNumbers(text).replace(/[,!?]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const res = { reps: null, weightKg: null, effort: null, failed: false, heard: t.trim() };
  let used = [];
  const take = (m) => { if (m) used.push(m.index, m.index + m[0].length); return m; };
  const LB = 2.20462;
  const defaultLb = ctx.units === 'lb';

  // weight with explicit unit
  let m = take(t.match(new RegExp(NUM + '\\s*(kgs?|kilos?|kilograms?|kg\\b|lbs?|pounds?)')));
  if (m) {
    const v = parseFloat(m[1]);
    res.weightKg = /lb|pound/.test(m[2]) ? v / LB : v;
  }
  // failed at N
  m = t.match(new RegExp("(fail(?:ed)?|couldn'?t(?: get)?|could not(?: get)?|missed|only got|only did)(?:\\s*(?:at|on|after))?\\s*" + NUM + '?'));
  if (m) {
    res.failed = true;
    if (m[2]) { res.reps = parseInt(m[2], 10); used.push(m.index, m.index + m[0].length); }
  }
  // reps with explicit word
  if (res.reps == null) {
    m = take(t.match(new RegExp(NUM + '\\s*(reps?|repetitions?|times)\\b')));
    if (m) res.reps = parseInt(m[1], 10);
  }
  if (res.reps == null) {
    m = take(t.match(new RegExp('\\b(?:did|got|done|managed)\\s*' + NUM)));
    if (m) res.reps = parseInt(m[1], 10);
  }
  // reps in reserve
  m = t.match(new RegExp(NUM + '\\s*(?:more\\s*)?(?:reps?\\s*)?(left|in the tank|in reserve|spare|rir|more|extra)\\b'));
  if (m) { res.effort = Math.min(4, parseInt(m[1], 10)); used.push(m.index, m.index + m[0].length); }
  if (res.effort == null) {
    m = t.match(/\bplus\s*(\d)|\+\s*(\d)/);
    if (m) { res.effort = Math.min(4, parseInt(m[1] || m[2], 10)); used.push(m.index, m.index + m[0].length); }
  }
  if (res.effort == null) {
    m = t.match(/\bminus\s*(\d)|\s-\s*(\d)/);
    if (m) { res.effort = -parseInt(m[1] || m[2], 10); used.push(m.index, m.index + m[0].length); }
  }
  // "at 40" / "@ 40" / "with 40" weight without unit
  if (res.weightKg == null) {
    m = take(t.match(new RegExp('(?:\\bat|@|\\bwith|\\busing)\\s*' + NUM)));
    if (m) { const v = parseFloat(m[1]); res.weightKg = defaultLb ? v / LB : v; }
  }
  // leftover bare numbers
  const isUsed = (idx) => { for (let k = 0; k < used.length; k += 2) if (idx >= used[k] && idx < used[k + 1]) return true; return false; };
  const bare = [];
  const re = new RegExp(NUM, 'g');
  let mm;
  while ((mm = re.exec(t))) if (!isUsed(mm.index)) bare.push(parseFloat(mm[1]));
  if (bare.length) {
    if (res.reps == null && res.weightKg == null && bare.length >= 2) {
      // "40 by 10" / "10 at 40": the value in a plausible rep range closest to target is reps
      const target = ctx.target || 10;
      const cand = bare.slice(0, 2);
      const repIdx = cand.map((v, i) => ({ v, i, d: Number.isInteger(v) && v <= 30 ? Math.abs(v - target) : 999 })).sort((a, b) => a.d - b.d)[0].i;
      res.reps = cand[repIdx];
      const wv = cand[1 - repIdx];
      res.weightKg = defaultLb ? wv / LB : wv;
    } else if (res.reps == null && Number.isInteger(bare[0]) && bare[0] <= 40) {
      res.reps = bare[0];
    } else if (res.weightKg == null && res.reps != null) {
      res.weightKg = defaultLb ? bare[0] / LB : bare[0];
    }
  }
  // effort words
  if (res.effort == null && !res.failed) {
    if (/\b(too easy|very easy|super easy|way too light)\b/.test(t)) res.effort = 4;
    else if (/\b(very hard|really hard|max(imal)?|all out|to failure|nothing left|grind(ed|y)?|brutal|empty)\b/.test(t)) res.effort = 0;
    else if (/\b(easy|light|comfortable|smooth)\b/.test(t)) res.effort = 3;
    else if (/\b(good|solid|moderate|ok|okay|fine|decent)\b/.test(t)) res.effort = 2;
    else if (/\b(hard|tough|difficult|heavy|challenging)\b/.test(t)) res.effort = 1;
  }
  if (res.failed && res.reps == null && ctx.target) res.reps = Math.max(0, ctx.target - 1);
  if (res.reps != null && ctx.target && res.reps < ctx.target) res.effort = res.reps - ctx.target;
  else if (res.failed && res.effort == null) res.effort = 0;
  if (res.weightKg != null) res.weightKg = Math.round(res.weightKg * 100) / 100;
  return res;
}

export function speechSupported() {
  return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function listen({ onResult, onEnd, onError }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new SR();
  rec.lang = 'en-GB';
  rec.interimResults = true;
  rec.continuous = false;
  rec.onresult = (e) => {
    let text = '', final = false;
    for (let i = 0; i < e.results.length; i++) { text += e.results[i][0].transcript; if (e.results[i].isFinal) final = true; }
    onResult(text, final);
  };
  rec.onerror = (e) => onError && onError(e.error);
  rec.onend = () => onEnd && onEnd();
  rec.start();
  return rec;
}
