// Movement catalog, units and formatting shared by the client views. Pure: no DOM.
// type: 'weight' (lb, higher is better, with 1RM/3RM/5RM) | 'time' (seconds, lower is better)
//       | 'reps' (maximum unbroken repetitions, higher is better) | 'none' (programming only, no records)
// equipment: what the movement is done with; it decides the fields of a programmed line (see EQUIPMENT).

export const LB_TO_KG = 0.45359237;
export const RMS = [1, 3, 5];

const BASE_CATALOG = {
  Lift: { type: 'weight', groups: [
    { name: 'Squats', color: '--b-pink', moves: ['Back Squat', 'Front Squat', 'Overhead Squat'] },
    { name: 'Cleans', color: '--b-blue', moves: ['Clean', 'Hang Power Clean', 'Hang Squat Clean', 'Muscle Clean', 'Power Clean', 'Squat Clean'] },
    { name: 'Presses', color: '--b-yellow', moves: ['Strict Press', 'Push Press', 'Bench Press'] },
    { name: 'Jerks', color: '--b-green', moves: ['Push Jerk', 'Split Jerk', 'Clean & Jerk'] },
    { name: 'Snatches', color: '--b-lilac', moves: ['Snatch', 'Power Snatch', 'Hang Power Snatch', 'Squat Snatch'] },
    { name: 'Deadlifts', color: '--b-cyan', moves: ['Deadlift', 'Sumo Deadlift'] },
  ] },
  Cardio: { type: 'time', groups: [
    { name: 'Run', color: '--b-lime', moves: ['400 m', '1 mile', '5 km'] },
    { name: 'Row', color: '--b-cyan', moves: ['500 m Row', '2 km Row'] },
    { name: 'Bike', color: '--b-yellow', moves: ['50 cal Bike'] },
  ] },
  Benchmarks: { type: 'time', groups: [
    { name: 'Girls', color: '--b-lilac', moves: ['Fran', 'Grace', 'Isabel', 'Helen', 'Diane'] },
    { name: 'Heroes', color: '--b-pink', moves: ['Murph', 'DT'] },
  ] },
  Gymnastics: { type: 'reps', groups: [
    { name: 'Gymnastics', color: '--b-lime', moves: [
      'Pull-ups', 'Strict Pull-ups', 'Chest-to-Bar', 'Bar Muscle-Ups', 'Toes-to-Bar', 'Ring Muscle-Ups', 'Ring Dips',
      'Strict HSPU', 'Kipping HSPU', 'Double-Unders', 'Pistols',
    ] },
  ] },
  // Programming only: no records, so it stays out of Records, Execute and the quick upload.
  WOD: { type: 'none', groups: [
    { name: 'Mancuernas', color: '--b-blue', moves: ['DB Snatch', 'DB Clean & Jerk', 'DB Thrusters', 'DB Front Squats', 'DB Push Press', 'DB Box Step-overs', 'DB Walking Lunges', 'Devil Press'] },
    { name: 'Kettlebells', color: '--b-lilac', moves: ['KB Swings', 'American KB Swings', 'Goblet Squats', 'KB Snatch', 'KB Deadlift', 'Turkish Get-up'] },
    { name: 'Chaleco', color: '--b-pink', moves: ['Lunges con chaleco', 'Pull-ups con chaleco', 'Push-ups con chaleco', 'Air Squats con chaleco'] },
    { name: 'Máquinas', color: '--b-cyan', moves: ['Row', 'Ski', 'Bike', 'Air bike'] },
  ] },
};

/**
 * What a movement is done with. `kind` decides the line's fields: 'barbell' (lb or % of a record, plate
 * calculator), 'unit' (dumbbells or kettlebells: 1× or 2× and lb per unit), 'vest' (lb), 'machine'
 * (a target in calories, meters or time instead of reps) or 'none' (no load).
 */
export const EQUIPMENT = {
  barbell: { label: 'Barra', kind: 'barbell', icon: 'barbell' },
  dumbbell: { label: 'Mancuerna', kind: 'unit', icon: 'dumbbell', pair: 'dumbbellPair', one: 'mancuerna', many: 'mancuernas' },
  kettlebell: { label: 'Kettlebell', kind: 'unit', icon: 'kettlebell', pair: 'kettlebellPair', one: 'kettlebell', many: 'kettlebells' },
  vest: { label: 'Chaleco', kind: 'vest', icon: 'vest' },
  row: { label: 'Remo', kind: 'machine', icon: 'rower' },
  ski: { label: 'Ski', kind: 'machine', icon: 'skiErg' },
  bike: { label: 'Bike', kind: 'machine', icon: 'bike' },
  airbike: { label: 'Air bike', kind: 'machine', icon: 'airBike' },
  none: { label: 'Ninguno', kind: 'none', icon: 'person' },
};
export const EQUIPMENT_KEYS = ['none', 'barbell', 'dumbbell', 'kettlebell', 'vest', 'row', 'ski', 'bike', 'airbike'];
/** What a Lift movement can be done with: its record is a weight, so it is loaded and never a machine. */
export const LIFT_EQUIPMENT = ['barbell', 'dumbbell', 'kettlebell', 'vest'];
/** A machine's target unit: 'time' is in seconds and reads as m:ss, without a unit. */
export const TARGET_UNITS = {
  cal: { label: 'cal', long: 'Calorías' },
  m: { label: 'm', long: 'Metros' },
  time: { label: '', long: 'Tiempo' },
};
export const TARGET_UNIT_KEYS = ['cal', 'm', 'time'];

// The shared WOD movements' equipment and preset: kept in step with prisma/catalog.mjs.
const BASE_GEAR = {
  'DB Snatch': ['dumbbell', 1], 'DB Clean & Jerk': ['dumbbell', 1], 'DB Thrusters': ['dumbbell', 2], 'DB Front Squats': ['dumbbell', 2],
  'DB Push Press': ['dumbbell', 2], 'DB Box Step-overs': ['dumbbell', 2], 'DB Walking Lunges': ['dumbbell', 2], 'Devil Press': ['dumbbell', 2],
  'KB Swings': ['kettlebell', 1], 'American KB Swings': ['kettlebell', 1], 'Goblet Squats': ['kettlebell', 1], 'KB Snatch': ['kettlebell', 1],
  'KB Deadlift': ['kettlebell', 1], 'Turkish Get-up': ['kettlebell', 1],
  'Lunges con chaleco': ['vest'], 'Pull-ups con chaleco': ['vest'], 'Push-ups con chaleco': ['vest'], 'Air Squats con chaleco': ['vest'],
  Row: ['row', 'm'], Ski: ['ski', 'cal'], Bike: ['bike', 'cal'], 'Air bike': ['airbike', 'cal'],
};

/** { equipment, defaultCount, defaultTarget } from a preset: lifts are on a barbell, other sections carry nothing. */
function gearOf(name, tab, row = null) {
  const [baseEquipment, preset] = BASE_GEAR[name] ?? [];
  const stored = EQUIPMENT[row?.equipment] ? row.equipment : null;
  // A lift is always loaded: without equipment it is on a barbell.
  const equipment = tab === 'Lift' && (!stored || stored === 'none') ? 'barbell' : stored ?? baseEquipment ?? (tab === 'Lift' ? 'barbell' : 'none');
  const kind = EQUIPMENT[equipment].kind;
  const count = row ? row.defaultCount : preset;
  const target = row ? row.defaultTarget : preset;
  return {
    equipment,
    defaultCount: kind === 'unit' ? (count === 2 ? 2 : 1) : null,
    defaultTarget: kind === 'machine' ? (TARGET_UNITS[target] ? target : 'cal') : null,
  };
}

export const DEMO_RECORDS = [
  { move: 'Back Squat', value: 225, rm: 1, date: '2025-11-10' },
  { move: 'Back Squat', value: 240, rm: 1, date: '2026-02-14' },
  { move: 'Back Squat', value: 250, rm: 1, date: '2026-05-20' },
  { move: 'Back Squat', value: 260, rm: 1, date: '2026-08-30' },
  { move: 'Back Squat', value: 225, rm: 3, date: '2026-04-02' },
  { move: 'Back Squat', value: 235, rm: 3, date: '2026-07-15' },
  { move: 'Back Squat', value: 215, rm: 5, date: '2026-06-10' },
  { move: 'Front Squat', value: 215, rm: 1, date: '2026-07-04' },
  { move: 'Squat Clean', value: 165, rm: 1, date: '2026-09-01' },
  { move: 'Bench Press', value: 140, rm: 1, date: '2026-04-22' },
  { move: 'Fran', value: 312, date: '2026-03-15' },
  { move: 'Fran', value: 285, date: '2026-08-10' },
  { move: 'Pull-ups', value: 15, date: '2026-05-02' },
  { move: 'Pull-ups', value: 18, date: '2026-09-12' },
  { move: 'Bar Muscle-Ups', value: 6, date: '2026-08-21' },
  { move: 'Double-Unders', value: 75, date: '2026-07-30' },
];

// Free text or a movement the catalog does not know: no equipment, so the line keeps the plain weight fields.
const OTHER = { tab: null, type: 'weight', group: { name: 'Otros', color: '--b-gray', moves: [] }, equipment: null, defaultCount: null, defaultTarget: null };

/* ---------- Active catalog ---------- */
// The catalog depends on the member (own movements, shared ones turned off), but the
// query helpers below are called from many views. The app sets the member's catalog
// once per render with setCatalog; until then the shared base catalog applies.
// `info` also knows turned-off movements, so their history keeps its unit and group.
const TABS = { LIFT: 'Lift', CARDIO: 'Cardio', BENCHMARK: 'Benchmarks', GYMNASTICS: 'Gymnastics', WOD: 'WOD' };
export const TAB_CATEGORIES = Object.fromEntries(Object.entries(TABS).map(([category, tab]) => [tab, category]));
export const CUSTOM_GROUP = { name: 'Mis movimientos', color: '--b-lilac' };
// Own movements created before categories existed are stored under this group.
const LEGACY_CUSTOM_GROUP = 'Custom';
// Eight slots so each existing group keeps its hue: teal→cyan, pink, green, amber→yellow, blue, purple→lilac, mint→lime, cyan.
const CUSTOM_COLORS = ['--b-cyan', '--b-pink', '--b-green', '--b-yellow', '--b-blue', '--b-lilac', '--b-lime', '--b-cyan'];

// A member's own group keeps the same color wherever it shows and whatever groups are added later.
function customColor(name) {
  let hash = 0;
  for (const char of name.toLowerCase()) hash = (hash * 31 + char.codePointAt(0)) | 0;
  return CUSTOM_COLORS[Math.abs(hash) % CUSTOM_COLORS.length];
}
const BASE_GROUPS = new Map(Object.values(BASE_CATALOG).flatMap(({ groups }) => groups.map((group) => [group.name, group])));
const BASE_ORDER = new Map(Object.values(BASE_CATALOG).flatMap(({ groups }) => groups.flatMap((group) => group.moves)).map((move, index) => [move, index]));

function indexCatalog(catalog, rows = new Map()) {
  const info = new Map();
  for (const tab in catalog) {
    for (const group of catalog[tab].groups) {
      for (const move of group.moves) info.set(move, { tab, type: catalog[tab].type, group, ...gearOf(move, tab, rows.get(move)) });
    }
  }
  return { catalog, info };
}

let active = indexCatalog(BASE_CATALOG);

/**
 * Builds a member's catalog from /api/movements rows
 * ({ name, category, groupName, measurementType, custom, hidden, equipment, defaultCount, defaultTarget }).
 * Shared movements keep the base order; new ones follow. Hidden ones leave the catalog
 * but stay known to moveInfo. Own movements join the group they were created in, which
 * may be a shared group or one of the member's own; older ones share "Mis movimientos".
 */
export function buildCatalog(movements) {
  const full = Object.fromEntries(Object.entries(BASE_CATALOG).map(([tab, { type }]) => [tab, { type, groups: [] }]));
  const ordered = [...movements].sort((a, b) =>
    (BASE_ORDER.get(a.name) ?? Infinity) - (BASE_ORDER.get(b.name) ?? Infinity) || a.name.localeCompare(b.name));
  // Own movements go last so the shared groups keep their place.
  ordered.sort((a, b) => Number(a.custom) - Number(b.custom));
  for (const movement of ordered) {
    const tab = full[TABS[movement.category]] ?? full.Benchmarks;
    const label = movement.custom && movement.groupName === LEGACY_CUSTOM_GROUP ? CUSTOM_GROUP.name : movement.groupName;
    let group = tab.groups.find((g) => g.name === label);
    if (!group) {
      const color = label === CUSTOM_GROUP.name ? CUSTOM_GROUP.color
        : BASE_GROUPS.get(label)?.color ?? (movement.custom ? customColor(label) : '--b-gray');
      group = { name: label, color, moves: [], hidden: new Set() };
      tab.groups.push(group);
    }
    group.moves.push(movement.name);
    if (movement.hidden) group.hidden.add(movement.name);
  }
  // Rows kept on the device from before equipment existed take it from the section, as before.
  const info = indexCatalog(full, new Map(movements.filter((movement) => movement.equipment).map((movement) => [movement.name, movement]))).info;
  const visible = {};
  for (const tab in full) {
    visible[tab] = { type: full[tab].type, groups: full[tab].groups
      .map(({ hidden, moves, ...group }) => ({ ...group, moves: moves.filter((move) => !hidden.has(move)) }))
      .filter((group) => group.moves.length) };
  }
  return { catalog: visible, info };
}

export function setCatalog(next) {
  active = next ?? indexCatalog(BASE_CATALOG);
}

export const getCatalog = () => active.catalog;
export const CATALOG_TABS = Object.keys(BASE_CATALOG);
/** Sections that keep records: every one but the programming-only WOD. */
export const RECORD_TABS = CATALOG_TABS.filter((tab) => BASE_CATALOG[tab].type !== 'none');
/** The member's catalog without the programming-only sections, for Records. */
export const recordCatalog = () => Object.fromEntries(RECORD_TABS.map((tab) => [tab, active.catalog[tab]]));

export function moveInfo(move) {
  return active.info.get(move) ?? OTHER;
}

/** The movement's equipment key ('dumbbell', 'row'…), or null for free text and unknown movements. */
export const equipmentOf = (move) => (move ? moveInfo(move).equipment : null);
/** The equipment's kind ('barbell', 'unit', 'vest', 'machine', 'none'), or null without equipment. */
export const equipmentKind = (move) => EQUIPMENT[equipmentOf(move)]?.kind ?? null;

/**
 * The movement choices of the record form, as [{ key, label, moves }], and the state of the
 * requested movement. A movement asked for by name (the plan's "Agrega tu 1RM de Snatch") is
 * always offered, so the form never shows one movement and saves another: one the member
 * turned off joins its group ({ hidden: true }), and one outside their catalog gets its own
 * group ({ unknown: true }). The programming-only sections keep no records, so they are never
 * offered, not even when asked for by name ({ refused: true }): the form starts on another movement.
 */
export function recordFormOptions(move, { catalog, info } = active) {
  const groups = Object.entries(catalog).filter(([, category]) => category.type !== 'none').flatMap(([tab, category]) => category.groups.map((group) =>
    ({ key: `${tab}-${group.name}`, label: `${tab} · ${group.name}`, tab, name: group.name, moves: group.moves })));
  const known = move ? info.get(move) : null;
  const refused = known?.type === 'none';
  const listed = !move || refused || groups.some((group) => group.moves.includes(move));
  if (listed) return { groups: groups.map(({ key, label, moves }) => ({ key, label, moves })), hidden: false, unknown: false, refused };
  const tab = known?.tab ?? null;
  const name = known?.group.name ?? OTHER.group.name;
  const index = groups.findIndex((group) => group.tab === tab && group.name === name);
  if (index >= 0) groups[index] = { ...groups[index], moves: [...groups[index].moves, move] };
  else groups.push({ key: `${tab ?? 'other'}-${name}`, label: tab ? `${tab} · ${name}` : name, moves: [move] });
  return { groups: groups.map(({ key, label, moves }) => ({ key, label, moves })), hidden: Boolean(known), unknown: !known, refused: false };
}

const groupsOfType = (type) => Object.values(active.catalog).filter((c) => c.type === type).flatMap((c) => c.groups);
export const weightGroups = () => groupsOfType('weight');
export const repsGroups = () => groupsOfType('reps');

/* ---------- Formatting ---------- */
export const num = (x) => (Math.round(x * 10) / 10).toLocaleString('es-CR');
export const num2 = (x) => (Math.round(x * 100) / 100).toLocaleString('es-CR');
export const toKg = (lb) => num(lb * LB_TO_KG);

export function formatValue(value, type) {
  if (value == null) return '';
  if (type === 'time') {
    const minutes = Math.floor(value / 60);
    const seconds = String(Math.round(value % 60)).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }
  if (type === 'reps') return `${value} reps`;
  return `${value} lb`;
}

// 'm:ss' for times, whole repetitions, decimal with comma or dot for weights. NaN when unreadable.
export function parseValue(text, type) {
  const value = String(text).trim();
  if (type === 'reps') return /^\d{1,4}$/.test(value) ? Number(value) : NaN;
  if (type === 'time') {
    if (!/^\d+(:\d{1,2})?$/.test(value)) return NaN;
    const [minutes, seconds] = value.split(':').map(Number);
    return seconds == null ? minutes : minutes * 60 + seconds;
  }
  return parseFloat(value.replace(',', '.'));
}

export const formatDate = (date) =>
  new Date(`${date}T12:00`).toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' });

export function today(now = new Date()) {
  const date = new Date(now);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

/* ---------- Record queries ---------- */
export function recordsOf(records, move, rm) {
  const { type } = moveInfo(move);
  return records.filter((r) => r.move === move && (type !== 'weight' || (r.rm || 1) === rm));
}

export function bestRecord(records, move, rm = 1) {
  const { type } = moveInfo(move);
  const matches = recordsOf(records, move, rm);
  if (!matches.length) return null;
  return matches.reduce((a, b) => ((type === 'time' ? b.value < a.value : b.value > a.value) ? b : a));
}

export const firstRm = (records, move) => RMS.find((rm) => bestRecord(records, move, rm));

export const latestRecord = (records, move, rm) =>
  recordsOf(records, move, rm).reduce((a, b) => (!a || b.date > a.date ? b : a), null);

// Repetitions are whole numbers from 1 to 9999.
export const isValidReps = (text) => parseValue(text, 'reps') > 0;

// Quick upload accepts up to 4 digits with 2 decimals, strictly positive.
export const isValidQuickWeight = (text) =>
  /^\d{1,4}([.,]\d{1,2})?$/.test(String(text).trim()) && parseValue(text, 'weight') > 0;
