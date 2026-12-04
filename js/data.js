// Static data: muscles, exercise library (Virgin Active Moorgate kit), templates.
// Weights are stored in kg everywhere.

export const MUSCLES = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', rearDelts: 'Rear delts',
  biceps: 'Biceps', triceps: 'Triceps', quads: 'Quads', hamstrings: 'Hamstrings',
  glutes: 'Glutes', adductors: 'Adductors', calves: 'Calves', core: 'Core', lowerBack: 'Lower back',
};

export const EQUIP = {
  BB: { label: 'Barbell', brand: 'Eleiko', zone: 'Eleiko racks & platforms' },
  DB: { label: 'Dumbbell', brand: 'Eleiko', zone: 'Eleiko free weights' },
  MC: { label: 'Machine', brand: 'Technogym', zone: 'Technogym machines' },
  PL: { label: 'Plate-loaded', brand: 'Technogym', zone: 'Technogym machines' },
  CB: { label: 'Cable', brand: 'Technogym', zone: 'Cables' },
  SM: { label: 'Smith machine', brand: '', zone: 'Eleiko racks & platforms' },
  BW: { label: 'Bodyweight (+added)', brand: '', zone: 'Bodyweight' },
  KB: { label: 'Kettlebell', brand: 'Eleiko', zone: 'Eleiko free weights' },
};

export const MOVEMENTS = {
  'flat-press': 'Flat chest press', 'incline-press': 'Incline chest press', 'chest-fly': 'Chest fly', dips: 'Dips',
  'vertical-pull': 'Vertical pull', row: 'Row', 'straight-arm': 'Straight-arm pulldown', hinge: 'Hip hinge',
  'back-ext': 'Back extension', 'overhead-press': 'Shoulder press', 'lateral-raise': 'Lateral raise',
  'rear-delt': 'Rear delt', shrug: 'Shrug', curl: 'Biceps curl', 'hammer-curl': 'Hammer curl',
  'triceps-ext': 'Triceps extension', 'close-press': 'Close-grip press', squat: 'Squat', 'leg-press': 'Leg press',
  lunge: 'Lunge / split squat', 'leg-ext': 'Leg extension', 'leg-curl': 'Leg curl', 'hip-thrust': 'Hip thrust',
  abductor: 'Hip abduction', adductor: 'Hip adduction', calf: 'Calf raise', crunch: 'Crunch', 'leg-raise': 'Leg raise',
  'anti-rotation': 'Rotation / anti-rotation',
};

// kind: heavy = big barbell compound, comp = other compound, iso = isolation, small = small isolation
const KIND_RANGE = { heavy: [6, 10], comp: [8, 12], iso: [10, 15], small: [12, 20] };
export const KIND_REST = { heavy: 150, comp: 120, iso: 90, small: 75 };

function E(id, name, mv, m, s, eq, kind, step, range) {
  return { id, name, mv, m, s, eq, kind, step, range: range || KIND_RANGE[kind], uni: UNI.has(id) };
}
// Logged one side at a time by default (each can be switched in the exercise's settings)
const UNI = new Set(['db-lateral', 'cb-lateral', 'db-1arm-row', 'cb-single-pulldown', 'db-bulgarian', 'db-walking-lunge', 'sm-split-squat', 'cb-kickback']);

export const EXERCISES = [
  // Chest
  E('bb-bench', 'Barbell bench press', 'flat-press', ['chest'], ['triceps', 'shoulders'], 'BB', 'heavy', 2.5),
  E('db-bench', 'Dumbbell bench press', 'flat-press', ['chest'], ['triceps', 'shoulders'], 'DB', 'comp', 2),
  E('tg-chest-press', 'Technogym chest press', 'flat-press', ['chest'], ['triceps', 'shoulders'], 'MC', 'comp', 5),
  E('pl-chest-press', 'Plate-loaded chest press', 'flat-press', ['chest'], ['triceps', 'shoulders'], 'PL', 'comp', 2.5),
  E('sm-bench', 'Smith machine bench press', 'flat-press', ['chest'], ['triceps', 'shoulders'], 'SM', 'comp', 2.5),
  E('bb-incline', 'Incline barbell bench press', 'incline-press', ['chest'], ['shoulders', 'triceps'], 'BB', 'heavy', 2.5),
  E('db-incline', 'Incline dumbbell press', 'incline-press', ['chest'], ['shoulders', 'triceps'], 'DB', 'comp', 2),
  E('sm-incline', 'Smith machine incline press', 'incline-press', ['chest'], ['shoulders', 'triceps'], 'SM', 'comp', 2.5),
  E('pl-incline', 'Plate-loaded incline press', 'incline-press', ['chest'], ['shoulders', 'triceps'], 'PL', 'comp', 2.5),
  E('tg-pec-deck', 'Technogym pectoral (pec deck)', 'chest-fly', ['chest'], [], 'MC', 'iso', 2.5),
  E('cb-fly-high', 'Cable fly (high to low)', 'chest-fly', ['chest'], [], 'CB', 'iso', 2.5),
  E('cb-fly-low', 'Cable fly (low to high)', 'chest-fly', ['chest'], ['shoulders'], 'CB', 'iso', 2.5),
  E('db-fly', 'Dumbbell fly', 'chest-fly', ['chest'], [], 'DB', 'iso', 2),
  E('bw-dips', 'Dips (bodyweight + added)', 'dips', ['chest', 'triceps'], ['shoulders'], 'BW', 'comp', 2.5, [6, 12]),
  // Back
  E('tg-lat-pulldown', 'Technogym lat pulldown (wide)', 'vertical-pull', ['back'], ['biceps'], 'MC', 'comp', 5),
  E('cb-close-pulldown', 'Close-grip cable pulldown', 'vertical-pull', ['back'], ['biceps'], 'CB', 'comp', 2.5),
  E('cb-single-pulldown', 'Single-arm cable pulldown', 'vertical-pull', ['back'], ['biceps'], 'CB', 'iso', 2.5),
  E('bw-pullup', 'Pull-up (bodyweight + added)', 'vertical-pull', ['back'], ['biceps'], 'BW', 'comp', 2.5, [6, 10]),
  E('bb-row', 'Barbell bent-over row', 'row', ['back'], ['biceps', 'rearDelts'], 'BB', 'heavy', 2.5),
  E('db-chest-row', 'Chest-supported dumbbell row', 'row', ['back'], ['biceps', 'rearDelts'], 'DB', 'comp', 2),
  E('db-1arm-row', 'Single-arm dumbbell row', 'row', ['back'], ['biceps'], 'DB', 'comp', 2),
  E('cb-seated-row', 'Seated cable row', 'row', ['back'], ['biceps', 'rearDelts'], 'CB', 'comp', 5),
  E('tg-low-row', 'Technogym low row', 'row', ['back'], ['biceps', 'rearDelts'], 'MC', 'comp', 5),
  E('pl-row', 'Plate-loaded / T-bar row', 'row', ['back'], ['biceps', 'rearDelts'], 'PL', 'comp', 2.5),
  E('cb-straight-arm', 'Cable straight-arm pulldown', 'straight-arm', ['back'], [], 'CB', 'iso', 2.5),
  E('bb-deadlift', 'Barbell deadlift', 'hinge', ['hamstrings', 'glutes', 'lowerBack'], ['back'], 'BB', 'heavy', 2.5, [5, 8]),
  E('bb-rdl', 'Barbell Romanian deadlift', 'hinge', ['hamstrings', 'glutes'], ['lowerBack'], 'BB', 'heavy', 2.5),
  E('db-rdl', 'Dumbbell Romanian deadlift', 'hinge', ['hamstrings', 'glutes'], ['lowerBack'], 'DB', 'comp', 2),
  E('bw-back-ext', '45° back extension (+plate)', 'back-ext', ['lowerBack', 'glutes'], ['hamstrings'], 'BW', 'iso', 2.5),
  E('tg-lower-back', 'Technogym lower back', 'back-ext', ['lowerBack'], ['glutes'], 'MC', 'iso', 2.5),
  // Shoulders
  E('bb-ohp', 'Standing barbell overhead press', 'overhead-press', ['shoulders'], ['triceps'], 'BB', 'heavy', 2.5),
  E('db-shoulder-press', 'Seated dumbbell shoulder press', 'overhead-press', ['shoulders'], ['triceps'], 'DB', 'comp', 2),
  E('tg-shoulder-press', 'Technogym shoulder press', 'overhead-press', ['shoulders'], ['triceps'], 'MC', 'comp', 5),
  E('cb-shoulder-press', 'Cable shoulder press', 'overhead-press', ['shoulders'], ['triceps'], 'CB', 'comp', 2.5),
  E('sm-shoulder-press', 'Smith machine seated press', 'overhead-press', ['shoulders'], ['triceps'], 'SM', 'comp', 2.5),
  E('db-lateral', 'Dumbbell lateral raise', 'lateral-raise', ['shoulders'], [], 'DB', 'small', 1),
  E('cb-lateral', 'Cable lateral raise', 'lateral-raise', ['shoulders'], [], 'CB', 'small', 2.5),
  E('tg-lateral', 'Machine lateral raise', 'lateral-raise', ['shoulders'], [], 'MC', 'small', 2.5),
  E('tg-rear-delt', 'Technogym reverse pec deck', 'rear-delt', ['rearDelts'], ['back'], 'MC', 'small', 2.5),
  E('cb-face-pull', 'Cable face pull', 'rear-delt', ['rearDelts'], ['back'], 'CB', 'iso', 2.5, [12, 15]),
  E('db-rear-fly', 'Dumbbell rear-delt fly', 'rear-delt', ['rearDelts'], [], 'DB', 'small', 1),
  E('cb-reverse-fly', 'Cable reverse fly', 'rear-delt', ['rearDelts'], [], 'CB', 'small', 2.5),
  E('db-shrug', 'Dumbbell shrug', 'shrug', ['back'], [], 'DB', 'iso', 2),
  // Arms
  E('ez-curl', 'EZ-bar curl', 'curl', ['biceps'], [], 'BB', 'comp', 2.5, [8, 12]),
  E('db-curl', 'Dumbbell curl', 'curl', ['biceps'], [], 'DB', 'iso', 2, [8, 12]),
  E('db-incline-curl', 'Incline dumbbell curl', 'curl', ['biceps'], [], 'DB', 'iso', 1),
  E('cb-curl', 'Cable curl', 'curl', ['biceps'], [], 'CB', 'iso', 2.5),
  E('cb-bayesian', 'Bayesian cable curl', 'curl', ['biceps'], [], 'CB', 'iso', 2.5),
  E('tg-arm-curl', 'Technogym arm curl (preacher)', 'curl', ['biceps'], [], 'MC', 'iso', 2.5),
  E('db-hammer', 'Dumbbell hammer curl', 'hammer-curl', ['biceps'], [], 'DB', 'iso', 2, [8, 12]),
  E('cb-rope-hammer', 'Rope hammer curl', 'hammer-curl', ['biceps'], [], 'CB', 'iso', 2.5),
  E('cb-pushdown', 'Rope triceps pushdown', 'triceps-ext', ['triceps'], [], 'CB', 'iso', 2.5),
  E('cb-overhead-ext', 'Overhead cable triceps extension', 'triceps-ext', ['triceps'], [], 'CB', 'iso', 2.5),
  E('tg-arm-ext', 'Technogym arm extension', 'triceps-ext', ['triceps'], [], 'MC', 'iso', 2.5),
  E('ez-skull', 'EZ-bar skull crusher', 'triceps-ext', ['triceps'], [], 'BB', 'iso', 2.5, [8, 12]),
  E('db-overhead-ext', 'Dumbbell overhead extension', 'triceps-ext', ['triceps'], [], 'DB', 'iso', 2),
  E('bb-close-bench', 'Close-grip bench press', 'close-press', ['triceps', 'chest'], ['shoulders'], 'BB', 'heavy', 2.5),
  // Legs
  E('bb-squat', 'Barbell back squat', 'squat', ['quads', 'glutes'], ['adductors'], 'BB', 'heavy', 2.5),
  E('bb-front-squat', 'Barbell front squat', 'squat', ['quads'], ['glutes'], 'BB', 'heavy', 2.5),
  E('pl-hack-squat', 'Hack squat', 'squat', ['quads'], ['glutes'], 'PL', 'comp', 5),
  E('sm-squat', 'Smith machine squat', 'squat', ['quads', 'glutes'], [], 'SM', 'comp', 2.5),
  E('db-goblet', 'Goblet squat', 'squat', ['quads'], ['glutes'], 'DB', 'comp', 2, [10, 15]),
  E('tg-leg-press', 'Technogym leg press', 'leg-press', ['quads', 'glutes'], [], 'MC', 'comp', 5),
  E('pl-leg-press', '45° plate-loaded leg press', 'leg-press', ['quads', 'glutes'], [], 'PL', 'comp', 5),
  E('db-bulgarian', 'Bulgarian split squat (DB)', 'lunge', ['quads', 'glutes'], [], 'DB', 'comp', 2),
  E('db-walking-lunge', 'Walking lunge (DB)', 'lunge', ['quads', 'glutes'], [], 'DB', 'comp', 2),
  E('sm-split-squat', 'Smith machine split squat', 'lunge', ['quads', 'glutes'], [], 'SM', 'comp', 2.5),
  E('tg-leg-ext', 'Technogym leg extension', 'leg-ext', ['quads'], [], 'MC', 'iso', 2.5),
  E('tg-seated-curl', 'Technogym seated leg curl', 'leg-curl', ['hamstrings'], [], 'MC', 'iso', 2.5),
  E('tg-lying-curl', 'Lying leg curl', 'leg-curl', ['hamstrings'], [], 'MC', 'iso', 2.5),
  E('bb-hip-thrust', 'Barbell hip thrust', 'hip-thrust', ['glutes'], ['hamstrings'], 'BB', 'comp', 2.5),
  E('sm-hip-thrust', 'Smith machine hip thrust', 'hip-thrust', ['glutes'], ['hamstrings'], 'SM', 'comp', 2.5),
  E('tg-glute', 'Technogym glute machine', 'hip-thrust', ['glutes'], [], 'MC', 'iso', 2.5),
  E('cb-kickback', 'Cable glute kickback', 'hip-thrust', ['glutes'], [], 'CB', 'small', 2.5, [12, 15]),
  E('tg-abductor', 'Technogym abductor', 'abductor', ['glutes'], [], 'MC', 'small', 2.5),
  E('tg-adductor', 'Technogym adductor', 'adductor', ['adductors'], [], 'MC', 'small', 2.5),
  E('sm-calf', 'Standing calf raise (Smith/machine)', 'calf', ['calves'], [], 'SM', 'iso', 5),
  E('tg-seated-calf', 'Seated calf raise', 'calf', ['calves'], [], 'PL', 'small', 2.5),
  E('lp-calf', 'Leg press calf press', 'calf', ['calves'], [], 'MC', 'small', 5),
  // Core
  E('cb-crunch', 'Kneeling cable crunch', 'crunch', ['core'], [], 'CB', 'iso', 2.5),
  E('tg-ab-crunch', 'Technogym abdominal crunch', 'crunch', ['core'], [], 'MC', 'iso', 2.5),
  E('bw-ab-wheel', 'Ab wheel rollout', 'crunch', ['core'], [], 'BW', 'comp', 2.5, [8, 12]),
  E('bw-hanging-raise', 'Hanging knee/leg raise', 'leg-raise', ['core'], [], 'BW', 'iso', 2.5),
  E('cb-pallof', 'Cable Pallof press', 'anti-rotation', ['core'], [], 'CB', 'iso', 2.5),
  E('tg-rotary-torso', 'Technogym rotary torso', 'anti-rotation', ['core'], [], 'MC', 'small', 2.5),
];

// Templates: [exerciseId, sets]
function T(id, name, group, items, note) {
  return { id, name, group, builtIn: true, note: note || '', items: items.map(([exId, sets]) => ({ exId, sets })) };
}

export const TEMPLATES = [
  T('t-upper-a', 'Upper A', 'Split days', [['bb-bench', 3], ['cb-seated-row', 3], ['db-shoulder-press', 3], ['tg-lat-pulldown', 3], ['cb-lateral', 3], ['cb-curl', 2], ['cb-pushdown', 2]]),
  T('t-upper-b', 'Upper B', 'Split days', [['db-incline', 3], ['cb-close-pulldown', 3], ['tg-shoulder-press', 3], ['db-chest-row', 3], ['tg-pec-deck', 2], ['tg-rear-delt', 3], ['db-incline-curl', 2], ['cb-overhead-ext', 2]]),
  T('t-lower-a', 'Lower A', 'Split days', [['bb-squat', 3], ['bb-rdl', 3], ['tg-leg-press', 3], ['tg-seated-curl', 3], ['sm-calf', 3], ['cb-crunch', 3]]),
  T('t-lower-b', 'Lower B', 'Split days', [['pl-hack-squat', 3], ['bb-hip-thrust', 3], ['db-bulgarian', 2], ['tg-leg-ext', 3], ['tg-lying-curl', 3], ['tg-seated-calf', 3], ['bw-hanging-raise', 2]]),
  T('t-push', 'Push', 'Split days', [['bb-bench', 3], ['db-incline', 3], ['tg-shoulder-press', 3], ['cb-fly-high', 2], ['db-lateral', 3], ['cb-pushdown', 3], ['cb-overhead-ext', 2]]),
  T('t-pull', 'Pull', 'Split days', [['tg-lat-pulldown', 3], ['bb-row', 3], ['cb-seated-row', 2], ['cb-straight-arm', 2], ['cb-face-pull', 3], ['db-curl', 3], ['db-hammer', 2]]),
  T('t-legs', 'Legs', 'Split days', [['bb-squat', 3], ['bb-rdl', 3], ['tg-leg-press', 3], ['tg-leg-ext', 2], ['tg-seated-curl', 3], ['sm-calf', 4]]),
  T('t-full-a', 'Full Body A', 'Split days', [['bb-squat', 3], ['bb-bench', 3], ['cb-seated-row', 3], ['tg-seated-curl', 2], ['db-lateral', 2], ['cb-crunch', 2]]),
  T('t-full-b', 'Full Body B', 'Split days', [['bb-rdl', 3], ['db-incline', 3], ['tg-lat-pulldown', 3], ['tg-leg-press', 2], ['cb-curl', 2], ['cb-pushdown', 2]]),
  T('t-full-c', 'Full Body C', 'Split days', [['pl-hack-squat', 3], ['tg-chest-press', 3], ['db-chest-row', 3], ['bb-hip-thrust', 2], ['tg-rear-delt', 2], ['sm-calf', 2]]),
  T('t-chest-tri', 'Chest & Triceps', 'Muscle groups', [['bb-bench', 3], ['db-incline', 3], ['tg-pec-deck', 3], ['bw-dips', 2], ['cb-pushdown', 3], ['cb-overhead-ext', 3]]),
  T('t-back-bi', 'Back & Biceps', 'Muscle groups', [['tg-lat-pulldown', 3], ['bb-row', 3], ['db-1arm-row', 3], ['cb-straight-arm', 2], ['ez-curl', 3], ['cb-bayesian', 2]]),
  T('t-shoulders-abs', 'Shoulders & Abs', 'Muscle groups', [['bb-ohp', 3], ['cb-lateral', 4], ['tg-rear-delt', 3], ['cb-face-pull', 2], ['db-shrug', 2], ['cb-crunch', 3], ['bw-hanging-raise', 2]]),
  T('t-chest', 'Chest focus', 'Muscle groups', [['db-incline', 3], ['bb-bench', 3], ['tg-chest-press', 2], ['cb-fly-low', 3], ['tg-pec-deck', 2]]),
  T('t-back', 'Back focus', 'Muscle groups', [['bw-pullup', 3], ['db-chest-row', 3], ['cb-seated-row', 3], ['cb-single-pulldown', 2], ['cb-straight-arm', 2], ['bw-back-ext', 2]]),
  T('t-shoulders', 'Shoulders focus', 'Muscle groups', [['db-shoulder-press', 3], ['cb-lateral', 3], ['db-lateral', 2], ['tg-rear-delt', 3], ['cb-face-pull', 2]]),
  T('t-arms', 'Arms (biceps & triceps)', 'Muscle groups', [['bb-close-bench', 3], ['ez-curl', 3], ['cb-overhead-ext', 3], ['db-incline-curl', 3], ['cb-pushdown', 2], ['db-hammer', 2]]),
  T('t-legs-quad', 'Legs – quad focus', 'Muscle groups', [['bb-front-squat', 3], ['pl-hack-squat', 3], ['tg-leg-ext', 3], ['db-walking-lunge', 2], ['tg-seated-calf', 3]]),
  T('t-legs-post', 'Legs – glutes & hamstrings', 'Muscle groups', [['bb-rdl', 3], ['bb-hip-thrust', 3], ['tg-lying-curl', 3], ['db-bulgarian', 2], ['tg-abductor', 2]]),
  T('t-glutes', 'Glutes', 'Muscle groups', [['bb-hip-thrust', 4], ['db-bulgarian', 3], ['tg-glute', 3], ['cb-kickback', 2], ['tg-abductor', 3]]),
  T('t-core', 'Core & back health', 'Muscle groups', [['cb-crunch', 3], ['cb-pallof', 3], ['bw-hanging-raise', 3], ['bw-back-ext', 3]]),
];

// Split options per number of training days. Each option is a list of template ids (one per training day).
export const SPLITS = {
  1: [{ name: 'Full body', days: ['t-full-a'] }],
  2: [
    { name: 'Full body A/B', days: ['t-full-a', 't-full-b'] },
    { name: 'Upper / Lower', days: ['t-upper-a', 't-lower-a'] },
  ],
  3: [
    { name: 'Full body A/B/C', days: ['t-full-a', 't-full-b', 't-full-c'] },
    { name: 'Push / Pull / Legs', days: ['t-push', 't-pull', 't-legs'] },
    { name: 'Upper / Lower / Full', days: ['t-upper-a', 't-lower-a', 't-full-c'] },
  ],
  4: [
    { name: 'Upper / Lower ×2', days: ['t-upper-a', 't-lower-a', 't-upper-b', 't-lower-b'] },
    { name: 'Push / Pull / Legs + Upper', days: ['t-push', 't-pull', 't-legs', 't-upper-b'] },
    { name: 'Body-part split', days: ['t-chest-tri', 't-back-bi', 't-legs', 't-shoulders-abs'] },
    { name: 'Full body ×4', days: ['t-full-a', 't-full-b', 't-full-c', 't-full-a'] },
  ],
  5: [
    { name: 'Upper / Lower + Push / Pull / Legs', days: ['t-upper-a', 't-lower-a', 't-push', 't-pull', 't-legs'] },
    { name: 'Body-part split', days: ['t-chest', 't-back', 't-legs-quad', 't-shoulders', 't-arms'] },
    { name: 'Upper / Lower ×2 + Arms & shoulders', days: ['t-upper-a', 't-lower-a', 't-upper-b', 't-lower-b', 't-shoulders'] },
  ],
  6: [
    { name: 'Push / Pull / Legs ×2', days: ['t-push', 't-pull', 't-legs', 't-push', 't-pull', 't-legs-post'] },
    { name: 'Upper / Lower ×3', days: ['t-upper-a', 't-lower-a', 't-upper-b', 't-lower-b', 't-upper-a', 't-lower-a'] },
  ],
  7: [
    { name: 'Push / Pull / Legs ×2 + Core', days: ['t-push', 't-pull', 't-legs', 't-push', 't-pull', 't-legs-post', 't-core'] },
  ],
};

export const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DAY_NAMES = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
export const SLOTS = { am: 'AM', lunch: 'Lunch', pm: 'PM' };

// Boditrax 2.0 metrics, in the order the Virgin Active app shows them.
// calc: worked out by the app. legacy: older fields, only shown when a reading has them.
// group: body-part detail from the Muscle / Fat / Water / Cellular Integrity screens.
export const BODITRAX_FIELDS = [
  { key: 'score', label: 'Boditrax score', unit: '', step: 1, main: true },
  { key: 'metAge', label: 'Metabolic age', unit: 'yrs', step: 1, main: true },
  { key: 'weight', label: 'Weight', unit: 'kg', step: 0.1, main: true },
  { key: 'waterKg', label: 'Water', unit: 'kg', step: 0.1 },
  { key: 'muscleMass', label: 'Muscle', unit: 'kg', step: 0.1, main: true },
  { key: 'fatMass', label: 'Fat', unit: 'kg', step: 0.1, main: true },
  { key: 'fatPct', label: 'Body fat', unit: '%', step: 0.1, main: true, calc: true },
  { key: 'musclePct', label: 'Muscle', unit: '% of weight', step: 0.1, calc: true },
  { key: 'bone', label: 'Bone', unit: 'kg', step: 0.1 },
  { key: 'cellular', label: 'Cellular integrity', unit: '', step: 0.1 },
  { key: 'ffm', label: 'Fat free', unit: 'kg', step: 0.1 },
  { key: 'visceral', label: 'Visceral fat', unit: '', step: 1, main: true },
  { key: 'bmr', label: 'BMR', unit: 'kcal', step: 1, main: true },
  { key: 'tdee', label: 'TDEE', unit: 'kcal', step: 1 },
  { key: 'legScore', label: 'Leg muscle score', unit: '', step: 1 },
  { key: 'bmi', label: 'BMI', unit: '', step: 0.1 },
  { key: 'physique', label: 'Physique score', unit: '', step: 1 },
  { key: 'protein', label: 'Protein', unit: '%', step: 1 },
  { key: 'sarcopenia', label: 'Sarcopenia', unit: 'kg/m²', step: 0.1 },
  { key: 'functional', label: 'Functional muscle', unit: '%', step: 1 },
  // body parts
  { key: 'mCore', label: 'Muscle – core', unit: 'kg', step: 0.1, group: 'muscle' },
  { key: 'mArmL', label: 'Muscle – left arm', unit: 'kg', step: 0.1, group: 'muscle' },
  { key: 'mArmR', label: 'Muscle – right arm', unit: 'kg', step: 0.1, group: 'muscle' },
  { key: 'mLegL', label: 'Muscle – left leg', unit: 'kg', step: 0.1, group: 'muscle' },
  { key: 'mLegR', label: 'Muscle – right leg', unit: 'kg', step: 0.1, group: 'muscle' },
  { key: 'fCore', label: 'Fat – core', unit: 'kg', step: 0.1, group: 'fat' },
  { key: 'fArmL', label: 'Fat – left arm', unit: 'kg', step: 0.1, group: 'fat' },
  { key: 'fArmR', label: 'Fat – right arm', unit: 'kg', step: 0.1, group: 'fat' },
  { key: 'fLegL', label: 'Fat – left leg', unit: 'kg', step: 0.1, group: 'fat' },
  { key: 'fLegR', label: 'Fat – right leg', unit: 'kg', step: 0.1, group: 'fat' },
  { key: 'icwKg', label: 'Intracellular water', unit: 'kg', step: 0.1, group: 'water' },
  { key: 'ecwKg', label: 'Extracellular water', unit: 'kg', step: 0.1, group: 'water' },
  { key: 'ecwPct', label: 'Extracellular share', unit: '% of water', step: 0.1, group: 'water', calc: true },
  { key: 'ciTorsoL', label: 'Cellular – left torso', unit: '', step: 0.1, group: 'cell' },
  { key: 'ciTorsoR', label: 'Cellular – right torso', unit: '', step: 0.1, group: 'cell' },
  { key: 'ciArmL', label: 'Cellular – left arm', unit: '', step: 0.1, group: 'cell' },
  { key: 'ciArmR', label: 'Cellular – right arm', unit: '', step: 0.1, group: 'cell' },
  { key: 'ciLegL', label: 'Cellular – left leg', unit: '', step: 0.1, group: 'cell' },
  { key: 'ciLegR', label: 'Cellular – right leg', unit: '', step: 0.1, group: 'cell' },
  { key: 'ciTorsoLow', label: 'Cellular – lower torso', unit: '', step: 0.1, group: 'cell' },
  // older fields, shown only when a reading has them
  { key: 'water', label: 'Total body water', unit: '%', step: 0.1, legacy: true },
  { key: 'ecw', label: 'Extracellular water ratio', unit: '%', step: 0.1, legacy: true },
  { key: 'segArmL', label: 'Lean – left arm', unit: 'kg', step: 0.01, legacy: true },
  { key: 'segArmR', label: 'Lean – right arm', unit: 'kg', step: 0.01, legacy: true },
  { key: 'segTrunk', label: 'Lean – trunk', unit: 'kg', step: 0.1, legacy: true },
  { key: 'segLegL', label: 'Lean – left leg', unit: 'kg', step: 0.01, legacy: true },
  { key: 'segLegR', label: 'Lean – right leg', unit: 'kg', step: 0.01, legacy: true },
];
export const BODITRAX_GROUPS = { muscle: 'Muscle by body part', fat: 'Fat by body part', water: 'Water split', cell: 'Cellular integrity by body part' };

const r1 = (x) => Math.round(x * 10) / 10;
/** Values Boditrax 2.0 doesn't show directly: body fat % (fat ÷ weight), muscle % of weight, extracellular share of water. */
export function withBodyFat(r) {
  const out = { ...r };
  if (out.weight > 0) {
    const fat = out.fatMass != null ? out.fatMass : out.ffm != null ? out.weight - out.ffm : null;
    if (fat != null && fat > 0) out.fatPct = r1((fat / out.weight) * 100);
    if (out.muscleMass > 0) out.musclePct = r1((out.muscleMass / out.weight) * 100);
  }
  const icw = out.icwKg, ecw = out.ecwKg;
  if (icw > 0 && ecw > 0) out.ecwPct = r1((ecw / (icw + ecw)) * 100);
  return out;
}

// Once the Boditrax → Overload Shortcut is shared from an iPhone (Share → Copy iCloud Link), paste the link here.
export const SHORTCUT_URL = 'https://www.icloud.com/shortcuts/d5fe663ee5d34992a04e345899c4e84c';
