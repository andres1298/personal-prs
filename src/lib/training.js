// Training sessions shared by the coach's editor, the athlete's plan and the server
// validation. Pure: no DOM and no database. Weights are in lb.
//
// content: { blocks: [{ id, title, notes, score, timer?, rounds?, rest?, items: [item] }] }
//   timer     optional workout clock the athlete starts from the block: a timer-engine config
//             ({ type: 'amrap' | 'emom' | 'tabata' | 'fortime', ...its times and rounds })
//   rounds    optional, more than one: how many times the block's lines are done ("3 rounds for time")
//   ladder    optional rep ladder ([12, 9, 6, 3]): the lines are done once per step with that many reps;
//             a line's own reps ("400 m") then hold for every step. Replaces rounds.
//   rest      optional ms of rest between sets of a block without a clock
// item:    { id, movement, label, sets, reps, load: { type, value, base }, log, notes }
//   movement  catalog name (links the athlete's records) or null for free text in `label`
//   parts     optional, for a complex: [{ reps, movement }] in order; `label` holds its text ("1 Clean + 2 Split Jerk")
//   load.type 'none' | 'weight' (lb; `value` for everyone, or for men when `women` gives theirs) | 'percent'
//             | 'max' (work up to the heaviest of the day)
//   load.base for 'percent': { kind: 'pr', movement, rm } (movement null = the line's own)
//             or { kind: 'item', itemId } (the weight logged on an earlier line of the session)
//   log       whether the athlete records what they did; 'max' lines always do
//   count     optional, dumbbell and kettlebell lines only: 1 or 2 units; `load` is then a 'weight' per unit
//   target    optional, machine lines only: { unit: 'cal' | 'm' | 'time', value, women? } (time in seconds).
//             It is the line's volume: such a line has no reps and no load
// results: { items: { [itemId]: { weight?, reps? } }, blocks: { [blockId]: { value, reps? } } }
//   a block's value is in its score's unit (seconds, reps, lb, calories, meters); for 'rounds' it is
//   the full rounds and `reps` the extra repetitions of the unfinished one. On a dumbbell or
//   kettlebell line `weight` is the lb of each unit, picked from STANDARD_WEIGHTS or the coach's.

import { normalizeConfig, TIMER_TYPES } from './timer-engine.js';

export const LOAD_TYPES = ['none', 'weight', 'percent', 'max'];
export const SCORE_TYPES = ['none', 'time', 'rounds', 'reps', 'calories', 'distance', 'weight'];
export const BASE_RMS = [1, 3, 5];
export const DIVISIONS = ['MEN', 'WOMEN'];
export const LIMITS = { blocks: 12, items: 20, title: 80, notes: 2000, label: 80, reps: 16, comment: 2000, parts: 6, ladder: 10 };
/** What a fixed weight (lb) and a percentage of a record accept. */
export const WEIGHT_LIMITS = [1, 2000];
export const PERCENT_LIMITS = [1, 200];
/** Machine targets: what each unit accepts. Time is in seconds. */
export const TARGET_LIMITS = { cal: [1, 999], m: [1, 42195], time: [5, 3600] };
/**
 * The weights an athlete picks from on a dumbbell or kettlebell line, the same for everyone (lb per
 * unit). The coach's weight is offered too when it is not one of them.
 */
export const STANDARD_WEIGHTS = {
  dumbbell: Array.from({ length: 20 }, (_, index) => 5 * (index + 1)),
  kettlebell: [18, 26, 35, 44, 53, 62, 70, 80, 88, 97, 106],
};
/** Common rep ladders, offered as one-tap choices. */
export const LADDER_PRESETS = [[21, 15, 9], [15, 12, 9], [12, 9, 6, 3], [10, 8, 6, 4, 2], [5, 4, 3, 2, 1], [1, 2, 3, 4, 5]];

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const round5 = (x) => Math.round(x / 5) * 5;

export class TrainingInputError extends Error {}

const fail = (message) => { throw new TrainingInputError(message); };
const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const newId = () => globalThis.crypto.randomUUID();

function text(value, max, field) {
  if (value == null) return '';
  if (typeof value !== 'string') fail(`${field} must be text.`);
  const clean = value.replace(/\r\n?/g, '\n').trim();
  if (clean.length > max) fail(`${field} is too long.`);
  return clean;
}

function numberIn(value, min, max, field) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(`${field} is out of range.`);
  return Math.round(value * 1000) / 1000;
}

function id(value, field) {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) fail(`${field} must be an id.`);
  return value.toLowerCase();
}

function normalizeLoad(input, earlierItems) {
  if (!isObject(input) || !LOAD_TYPES.includes(input.type)) fail('Unknown load type.');
  const { type } = input;
  if (type === 'none' || type === 'max') return { type, value: null, base: null };
  if (type === 'weight') {
    const women = input.women == null ? null : numberIn(input.women, ...WEIGHT_LIMITS, 'Women\'s weight');
    return { type, value: numberIn(input.value, ...WEIGHT_LIMITS, 'Weight'), ...(women ? { women } : {}), base: null };
  }
  const value = numberIn(input.value, ...PERCENT_LIMITS, 'Percentage');
  const base = input.base;
  if (isObject(base) && base.kind === 'item') {
    const itemId = id(base.itemId, 'Base line');
    // Only an earlier line can be the base, so the athlete always reaches it first.
    if (!earlierItems.has(itemId)) fail('The base line must come earlier in the session.');
    return { type, value, base: { kind: 'item', itemId } };
  }
  if (!isObject(base) || base.kind !== 'pr' || !BASE_RMS.includes(base.rm)) fail('Unknown percentage base.');
  return { type, value, base: { kind: 'pr', movement: text(base.movement, LIMITS.label, 'Base movement') || null, rm: base.rm } };
}

// A complex lists at least two movements; fewer is not a complex and the field is dropped.
function normalizeParts(input) {
  if (input == null) return null;
  if (!Array.isArray(input) || input.length > LIMITS.parts) fail('A complex lists up to six movements.');
  const parts = input.map((part) => {
    if (!isObject(part)) fail('A complex part must be an object.');
    const movement = text(part.movement, LIMITS.label, 'Complex movement');
    if (!movement) fail('A complex part needs a movement.');
    return { reps: numberIn(Math.trunc(part.reps), 1, 99, 'Complex reps'), movement };
  });
  return parts.length >= 2 ? parts : null;
}

/** A machine's target: one unit, a whole value for men (or everyone) and optionally another for women. */
function normalizeTarget(input) {
  if (!isObject(input) || !Object.hasOwn(TARGET_LIMITS, input.unit)) fail('Unknown target unit.');
  const [min, max] = TARGET_LIMITS[input.unit];
  const whole = (value, field) => {
    if (!Number.isInteger(value)) fail(`${field} must be a whole number.`);
    return numberIn(value, min, max, field);
  };
  if (input.value == null) fail('A target needs a value.');
  const value = whole(input.value, 'Target');
  const women = input.women == null ? null : whole(input.women, 'Women\'s target');
  return { unit: input.unit, value, ...(women ? { women } : {}) };
}

/** [12, 9, 6, 3] from "12-9-6-3" (dashes, commas or spaces), or null when it is not a ladder of two to ten steps. */
export function parseLadder(text) {
  const parts = String(text ?? '').trim().split(/[\s,\-–—·/]+/).filter(Boolean);
  if (parts.length < 2 || parts.length > LIMITS.ladder || !parts.every((part) => /^\d{1,3}$/.test(part))) return null;
  const steps = parts.map(Number);
  return steps.every((step) => step >= 1) ? steps : null;
}

/** "12-9-6-3" */
export const ladderText = (ladder) => ladder.join('-');

function normalizeLadder(input) {
  if (input == null) return null;
  if (!Array.isArray(input)) fail('A ladder must list its steps.');
  const ladder = parseLadder(input.map((step) => (Number.isInteger(step) ? String(step) : 'x')).join('-'));
  if (!ladder) fail('A ladder has two to ten steps of 1 to 999 reps.');
  return ladder;
}

/** "1 Clean + 2 Split Jerk" from a complex's parts. */
export const complexLabel = (parts) => parts.map((part) => `${part.reps} ${part.movement}`).join(' + ');

function normalizeItem(input, seen, earlierItems) {
  if (!isObject(input)) fail('A line must be an object.');
  const itemId = id(input.id, 'Line id');
  if (seen.has(itemId)) fail('Ids must be unique.');
  seen.add(itemId);
  const movement = text(input.movement, LIMITS.label, 'Movement') || null;
  const label = text(input.label, LIMITS.label, 'Label');
  if (!movement && !label) fail('A line needs a movement or a label.');
  const load = normalizeLoad(input.load, earlierItems);
  if (load.type === 'percent' && load.base.kind === 'pr' && !load.base.movement && !movement) fail('A percentage needs a movement.');
  const parts = movement ? null : normalizeParts(input.parts);
  const reps = text(input.reps, LIMITS.reps, 'Reps');
  // Dumbbells and kettlebells: how many, and a fixed weight per unit (never a percentage of a record).
  // Both come from a movement's equipment, so free text and a complex never carry them.
  const count = input.count == null ? null : input.count;
  if (count != null) {
    if (count !== 1 && count !== 2) fail('A line uses one or two dumbbells or kettlebells.');
    if (load.type !== 'none' && load.type !== 'weight') fail('Dumbbells and kettlebells take a weight in lb.');
    if (!movement) fail('Only a dumbbell or kettlebell movement says how many.');
  }
  // A machine's target is the line's volume, so it replaces the reps, carries no load and logs no weight.
  const target = input.target == null ? null : normalizeTarget(input.target);
  if (target && (count != null || load.type !== 'none' || reps)) fail('A machine target replaces the reps and the load.');
  if (target && !movement) fail('Only a machine movement takes a target.');
  if (target && input.log === true) fail('A machine line logs no weight.');
  return {
    id: itemId, movement, label, ...(parts ? { parts } : {}),
    // One set is the same as none: only two or more are worth saying.
    sets: input.sets == null || Math.trunc(input.sets) === 1 ? null : numberIn(Math.trunc(input.sets), 1, 99, 'Sets'),
    reps,
    load,
    ...(count != null ? { count } : {}),
    ...(target ? { target } : {}),
    log: load.type === 'max' || input.log === true,
    notes: text(input.notes, LIMITS.notes, 'Notes'),
  };
}

/** Returns a clean copy of a session's content or throws TrainingInputError. */
export function normalizeContent(input) {
  if (!isObject(input) || !Array.isArray(input.blocks) || input.blocks.length > LIMITS.blocks) fail('Content must list its blocks.');
  const seen = new Set();
  const earlierItems = new Set();
  const blocks = input.blocks.map((block) => {
    if (!isObject(block) || !Array.isArray(block.items) || block.items.length > LIMITS.items) fail('A block must list its lines.');
    const blockId = id(block.id, 'Block id');
    if (seen.has(blockId)) fail('Ids must be unique.');
    seen.add(blockId);
    if (!SCORE_TYPES.includes(block.score)) fail('Unknown score type.');
    const items = block.items.map((item) => {
      const clean = normalizeItem(item, seen, earlierItems);
      earlierItems.add(clean.id);
      return clean;
    });
    // The timer engine clamps times and rounds to what it can run.
    if (block.timer != null && (!isObject(block.timer) || !TIMER_TYPES.includes(block.timer.type))) fail('Unknown timer type.');
    const ladder = normalizeLadder(block.ladder);
    // A ladder is its own sequence of rounds, so the two never stack.
    const rounds = block.rounds == null || ladder ? null : numberIn(Math.trunc(block.rounds), 1, 99, 'Rounds');
    const rest = block.rest == null ? null : numberIn(Math.round(block.rest / 1000) * 1000, 5000, 3_600_000, 'Rest');
    return {
      id: blockId, title: text(block.title, LIMITS.title, 'Block title'), notes: text(block.notes, LIMITS.notes, 'Block notes'), score: block.score,
      ...(block.timer ? { timer: normalizeConfig(block.timer) } : {}), ...(rounds > 1 ? { rounds } : {}), ...(ladder ? { ladder } : {}), ...(rest ? { rest } : {}), items,
    };
  });
  return { blocks };
}

/** Returns clean results or throws. Ids are not checked against the session: results outlive later edits. */
export function normalizeResults(input) {
  if (!isObject(input)) fail('Results must be an object.');
  const items = {};
  const blocks = {};
  const itemEntries = Object.entries(isObject(input.items) ? input.items : {});
  const blockEntries = Object.entries(isObject(input.blocks) ? input.blocks : {});
  if (itemEntries.length > LIMITS.blocks * LIMITS.items || blockEntries.length > LIMITS.blocks) fail('Too many results.');
  for (const [key, value] of itemEntries) {
    if (!isObject(value)) fail('A result must be an object.');
    const result = {};
    if (value.weight != null) result.weight = numberIn(value.weight, 0.5, 2000, 'Weight');
    if (value.reps != null) result.reps = numberIn(Math.trunc(value.reps), 1, 9999, 'Reps');
    if (Object.keys(result).length) items[id(key, 'Line id')] = result;
  }
  for (const [key, value] of blockEntries) {
    if (!isObject(value)) fail('A score must be an object.');
    if (value.value == null) continue;
    if (value.reps == null) {
      blocks[id(key, 'Block id')] = { value: numberIn(value.value, 0.5, 360000, 'Score') };
      continue;
    }
    // Rounds + reps: zero full rounds is a valid score while there are extra reps.
    const rounds = numberIn(Math.trunc(value.value), 0, 999, 'Rounds');
    const reps = numberIn(Math.trunc(value.reps), 0, 9999, 'Extra reps');
    if (!rounds && !reps) fail('Score is out of range.');
    blocks[id(key, 'Block id')] = { value: rounds, reps };
  }
  return { items, blocks };
}

const COUNTED = ['dumbbell', 'kettlebell'];
const MACHINES = ['row', 'ski', 'bike', 'airbike'];

/**
 * Checks that each line fits its movement's equipment, for the movements the server knows
 * (`equipmentOf(name)` returns 'barbell', 'dumbbell', 'row'…, or undefined when it does not know
 * the name): only dumbbells and kettlebells say how many, only a machine takes a target, and a
 * machine line logs no weight. Lines of movements it does not know are left as they are, so content
 * saved before a movement was deleted keeps saving. Throws TrainingInputError.
 */
export function checkLineEquipment(content, equipmentOf) {
  for (const item of allItems(content)) {
    const equipment = item.movement ? equipmentOf(item.movement) : undefined;
    if (!equipment) continue;
    if (item.count != null && !COUNTED.includes(equipment)) fail(`${item.movement} is not done with dumbbells or kettlebells.`);
    if (item.target && !MACHINES.includes(equipment)) fail(`${item.movement} is not a machine: it takes no target.`);
    if (MACHINES.includes(equipment) && (item.log || item.load.type !== 'none')) fail(`${item.movement} is a machine: it carries and logs no weight.`);
  }
}

/** The weights an athlete may pick on a counted line: its equipment's list, or both lists when the equipment is unknown. */
export function allowedWeights(equipment) {
  return COUNTED.includes(equipment) ? STANDARD_WEIGHTS[equipment] : [...STANDARD_WEIGHTS.dumbbell, ...STANDARD_WEIGHTS.kettlebell];
}

/**
 * Checks the weights an athlete logged on dumbbell and kettlebell lines (the ones with `count`): each
 * new or changed one must be a standard weight of the line's equipment (`equipmentOf(name)`, as in
 * checkLineEquipment; both lists when it is unknown) or one the coach wrote for the line. A weight
 * that is already saved stays valid, so a later edit of the session never blocks saving other
 * results. Throws TrainingInputError.
 */
export function checkLoggedWeights(content, results, previous = null, equipmentOf = () => undefined) {
  for (const item of allItems(content)) {
    if (item.count == null) continue;
    const weight = results.items?.[item.id]?.weight;
    if (weight == null || weight === previous?.items?.[item.id]?.weight) continue;
    const coach = item.load?.type === 'weight' ? [item.load.value, item.load.women] : [];
    if (!allowedWeights(item.movement ? equipmentOf(item.movement) : undefined).includes(weight) && !coach.includes(weight)) {
      fail('Pick one of the standard weights.');
    }
  }
}

/**
 * What an athlete logged on a line: "185 lb × 5 reps", "10 reps". On dumbbells and kettlebells the
 * weight is per unit, so it says how many: "2 × 45 lb × 10 reps".
 */
export function itemResultText(item, result) {
  const weight = result?.weight != null ? `${item.count ? `${item.count} × ` : ''}${result.weight} lb` : null;
  const reps = result?.reps != null ? `${result.reps} reps` : null;
  return [weight, reps].filter(Boolean).join(' × ');
}

const SCORE_UNITS = { reps: 'reps', calories: 'cal', distance: 'm', weight: 'lb' };

/** A block result as text: "12:05", "5 rondas + 12 reps", "42 cal", "2150 m". */
export function formatScore({ value, reps }, type) {
  if (type === 'time') return `${Math.floor(Math.round(value) / 60)}:${String(Math.round(value) % 60).padStart(2, '0')}`;
  if (type === 'rounds') return `${value} ${value === 1 ? 'ronda' : 'rondas'}${reps ? ` + ${reps} reps` : ''}`;
  return `${value} ${SCORE_UNITS[type] ?? ''}`.trim();
}

/** Sorts block results best first: the lowest time, otherwise the highest; extra reps break a tie in rounds. */
export function compareScores(a, b, type) {
  if (type === 'time') return a.value - b.value;
  return b.value - a.value || (type === 'rounds' ? (b.reps ?? 0) - (a.reps ?? 0) : 0);
}

export const emptyContent = () => ({ blocks: [] });
export const emptyResults = () => ({ items: {}, blocks: {} });

export function newItem(patch = {}) {
  return { id: newId(), movement: null, label: '', sets: null, reps: '', load: { type: 'none', value: null, base: null }, log: false, notes: '', ...patch };
}

export function newBlock(patch = {}) {
  return { id: newId(), title: '', notes: '', score: 'none', items: [], ...patch };
}

/** A copy with fresh ids (and percentage bases re-pointed), for pasting a session on another day. */
export function cloneContent(content) {
  const ids = new Map();
  const fresh = (old) => { ids.set(old, newId()); return ids.get(old); };
  return {
    blocks: content.blocks.map((block) => ({
      ...block, id: fresh(block.id),
      items: block.items.map((item) => {
        const base = item.load.base?.kind === 'item' ? { kind: 'item', itemId: ids.get(item.load.base.itemId) } : item.load.base;
        return { ...item, id: fresh(item.id), load: { ...item.load, base } };
      }),
    })),
  };
}

export const allItems = (content) => content.blocks.flatMap((block) => block.items);
export const itemName = (item) => item.movement || item.label;
export const hasLogging = (content) => content.blocks.some((block) => block.score !== 'none' || block.items.some((item) => item.log));

/** A machine target's value as written: "20", "1000", or "2:00" for a time. */
export const targetValueText = (value, unit) => (unit === 'time'
  ? `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}` : String(value));

/** "20 / 15 cal", "1000 m", "2:00" from a machine line's target. */
export function targetText(target) {
  const unit = { cal: ' cal', m: ' m', time: '' }[target.unit];
  const women = target.women ? ` / ${targetValueText(target.women, target.unit)}` : '';
  return `${targetValueText(target.value, target.unit)}${women}${unit}`;
}

/** "5 × 3", "3 series", "8 reps", "20 / 15 cal" or '' from a line's sets and reps, or its machine target. A single set says nothing and is left out. */
export function volumeText(item) {
  if (item.target) return `${item.sets > 1 ? `${item.sets} × ` : ''}${targetText(item.target)}`;
  const sets = item.sets > 1 ? item.sets : null;
  if (sets && item.reps) return `${sets} × ${item.reps}`;
  if (sets) return `${sets} series`;
  return item.reps ? `${item.reps} ${/^\d+$/.test(item.reps) ? (item.reps === '1' ? 'rep' : 'reps') : ''}`.trim() : '';
}

/**
 * How the coach wrote the load, without anyone's numbers: "75 % de 1RM", "185 lb", "Máximo del día".
 * Dumbbells and kettlebells say how many, always: "2 × 50 / 35 lb", "1 × 53 lb".
 */
export function loadText(item, content) {
  const { type, value, base } = item.load;
  if (type === 'weight') {
    const weight = item.load.women ? `${value} / ${item.load.women} lb` : `${value} lb`;
    return item.count ? `${item.count} × ${weight}` : weight;
  }
  if (type === 'max') return 'Máximo del día';
  if (type !== 'percent') return '';
  if (base.kind === 'item') {
    const source = allItems(content).find((other) => other.id === base.itemId);
    return `${value} % de ${source ? `«${itemName(source)}» de hoy` : 'una línea anterior'}`;
  }
  const other = base.movement && base.movement !== item.movement ? ` de ${base.movement}` : '';
  return `${value} % de ${base.rm}RM${other}`;
}

/**
 * The weight a line asks of one athlete. `bestOf(movement, rm)` returns their best record or null.
 * Returns { weight, base, missing }: weight and base are null when there is nothing to compute,
 * and missing is 'pr' or 'item' when a percentage has no base yet, or 'division' when the coach
 * wrote a weight for men and another for women and the athlete has not said which one is theirs.
 */
export function resolveLoad(item, results, bestOf, division = null) {
  const { type, value, base } = item.load;
  if (type === 'weight') {
    if (!item.load.women) return { weight: value, base: null, missing: null };
    if (!DIVISIONS.includes(division)) return { weight: null, base: null, missing: 'division' };
    return { weight: division === 'WOMEN' ? item.load.women : value, base: null, missing: null };
  }
  if (type !== 'percent') return { weight: null, base: null, missing: null };
  const baseWeight = base.kind === 'item'
    ? results?.items?.[base.itemId]?.weight ?? null
    : bestOf(base.movement || item.movement, base.rm);
  if (!(baseWeight > 0)) return { weight: null, base: null, missing: base.kind };
  return { weight: round5(baseWeight * value / 100), base: baseWeight, missing: null };
}

/**
 * The record a logged result would set, or null. Needs a catalog movement and 1, 3 or 5
 * repetitions (logged, or the ones prescribed), and must beat `bestOf(movement, rm)`.
 */
export function recordCandidate(item, result, bestOf) {
  // A dumbbell or kettlebell weight is per unit: never a lift's record.
  if (!item.movement || item.count != null || !(result?.weight > 0)) return null;
  const reps = result.reps ?? (/^\d+$/.test(item.reps) ? Number(item.reps) : item.load.type === 'max' ? 1 : null);
  if (!BASE_RMS.includes(reps)) return null;
  const best = bestOf(item.movement, reps);
  return best == null || result.weight > best ? { movement: item.movement, rm: reps, value: result.weight, previous: best } : null;
}

/* ---------- Dates (YYYY-MM-DD, calendar days without time zones) ---------- */
export const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !value.startsWith('0000') && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

export function addDays(date, days) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** Monday of the week that holds `date`. */
export function weekStart(date) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

export const weekDays = (start) => Array.from({ length: 7 }, (_, index) => addDays(start, index));

/** The Mondays of the weeks a month touches, e.g. monthWeeks('2026-11'). */
export function monthWeeks(month) {
  const weeks = [];
  for (let start = weekStart(`${month}-01`); start.slice(0, 7) <= month; start = addDays(start, 7)) {
    if (addDays(start, 6).slice(0, 7) >= month) weeks.push(start);
  }
  return weeks;
}

export function addMonths(month, count) {
  const [year, index] = month.split('-').map(Number);
  const next = new Date(Date.UTC(year, index - 1 + count, 1));
  return next.toISOString().slice(0, 7);
}
