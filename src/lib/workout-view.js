// How a workout reads on screen, shared by the athlete's plan and the coach's week view. Pure, so
// every rule here is tested in scripts/test-workout-view.mjs. See docs/ux/WORKOUT_UI.md.

import { EQUIPMENT, equipmentOf, TARGET_UNITS } from './catalog.js';
import { DEFAULT_PCT, round5 } from './plates.js';
import { formatClock } from './timer-engine.js';
import { allowedWeights, DIVISIONS, itemName, ladderText, loadText, STANDARD_WEIGHTS, targetValueText } from './training.js';

const seconds = (ms) => (ms < 60_000 ? `${ms / 1000}s` : formatClock(ms));

/**
 * The block's numbers as pills, always in this order: rounds, clock, work and rest. Each one is an
 * icon, a value and a short word, so a tired athlete reads them by their icon.
 */
export function blockStats({ timer, rounds, ladder, rest }) {
  const count = timer?.type === 'emom' || timer?.type === 'tabata' ? timer.rounds : rounds;
  const stats = [];
  if (count > 1) stats.push({ icon: 'repeat', value: count, label: 'rondas' });
  if (ladder) stats.push({ icon: 'stairs', value: ladderText(ladder), label: 'reps' });
  if (timer?.type === 'fortime') stats.push({ icon: 'timer', value: formatClock(timer.cap), label: 'cap' });
  if (timer?.type === 'amrap') stats.push({ icon: 'timer', value: formatClock(timer.duration), label: 'total' });
  if (timer?.type === 'emom') stats.push({ icon: 'timer', before: 'cada', value: seconds(timer.interval) });
  if (timer?.type === 'tabata') {
    stats.push({ icon: 'bolt', value: seconds(timer.work), label: 'on' });
    stats.push({ icon: 'coffee', value: seconds(timer.rest), label: 'off' });
  }
  if (rest) stats.push({ icon: 'coffee', value: formatClock(rest), label: 'desc.' });
  return stats;
}

/** Most reps that still fit the big column beside the movement ("12", "5×5"); longer ones ("21-15-9") go above it. */
export const SHORT_REPS = 4;

/** The line's volume as written: "5×3" with sets, otherwise its reps, or '' when it has none. */
export function repsText(item) {
  const reps = String(item.reps ?? '').trim();
  return item.sets > 1 ? `${item.sets}×${reps}` : reps;
}

export const isShortReps = (text) => text.length <= SHORT_REPS;

/**
 * The line's volume for one division: { num, unit, women? }, or null when it has none. Reps keep
 * their text ("5×3", unit ''). A machine's target is its volume ("20" cal, "2:00" for a time): a
 * division gets its own value (the men's when the coach wrote one for everyone), and no division
 * (the coach, an athlete who has not picked one) gets the men's with the women's in `women`.
 */
export function lineVolume(item, division = null) {
  const { target } = item;
  if (target) {
    const sets = item.sets > 1 ? `${item.sets}×` : '';
    const unit = TARGET_UNITS[target.unit]?.label ?? '';
    const value = division === 'WOMEN' && target.women ? target.women : target.value;
    // The sets are said once, with the men's value: "3×2:00" over "/ 1:45".
    const women = DIVISIONS.includes(division) || !target.women ? null : targetValueText(target.women, target.unit);
    return { num: `${sets}${targetValueText(value, target.unit)}`, unit, ...(women ? { women } : {}) };
  }
  const reps = repsText(item);
  return reps ? { num: reps, unit: '' } : null;
}

/** Whether the volume fits the big column beside the movement. */
export const fitsColumn = (volume) => Boolean(volume) && isShortReps(volume.num);

/** Whether the block's lines need the reps column: some line has reps (or a target) short enough for it. */
export const hasRepsColumn = (block, division = null) => block.items.some((item) => fitsColumn(lineVolume(item, division)));

/**
 * Dumbbells or kettlebells the catalog no longer knows (a movement deleted after it was programmed, or
 * not loaded yet): the line's count says it is one of them, so it still reads and logs like one.
 */
export const ANY_UNIT = { label: 'Mancuerna o kettlebell', kind: 'unit', icon: 'dumbbell', pair: 'dumbbellPair', one: 'unidad', many: 'unidades' };

/**
 * The line's equipment ({ key, label, kind, icon… }), from its movement; null for free text. A line
 * with a count whose movement is unknown is dumbbells or kettlebells (key null, ANY_UNIT).
 */
export function lineEquipment(item) {
  const key = equipmentOf(item.movement ?? item.parts?.[0]?.movement);
  if (key) return { key, ...EQUIPMENT[key] };
  return item.movement && item.count != null ? { key: null, ...ANY_UNIT } : null;
}

/** The glyph of the line's equipment: the pair for two dumbbells or kettlebells. */
export function equipmentIcon(item) {
  const equipment = lineEquipment(item);
  if (!equipment) return null;
  return item.count === 2 && equipment.pair ? equipment.pair : equipment.icon;
}

/**
 * Whether the line's weight goes on a barbell, so it opens the plate calculator: a movement of the
 * catalog done with a barbell (or a complex that starts with one). Dumbbells, kettlebells, a vest
 * and free text get a plain weight instead.
 */
export const isBarbellLine = (item) => lineEquipment(item)?.kind === 'barbell';

/** Whether the athlete picks the weight they used: a dumbbell or kettlebell line the coach asks to log. */
export const canLogLoad = (item) => lineEquipment(item)?.kind === 'unit' && item.log === true;

/** The coach's fixed weight for one division (the men's for everyone else); null without one. */
export function divisionWeight(load, division) {
  if (load?.type !== 'weight') return null;
  return division === 'WOMEN' && load.women ? load.women : load.value;
}

/**
 * The weights offered on a dumbbell or kettlebell line, lightest first: the standard list, plus the
 * coach's (and one already logged) when they are not in it.
 */
export function standardWeights(equipment, extra = []) {
  // Unknown equipment (key null) offers both lists, as the server accepts; a vest has none.
  const list = equipment == null ? allowedWeights(null) : STANDARD_WEIGHTS[equipment] ?? [];
  return [...new Set([...list, ...extra.filter((weight) => weight > 0)])].sort((a, b) => a - b);
}

/**
 * The percentage of `base` that loads `weight` (rounded to 5 lb, as the calculator does): the
 * coach's `preferred` one when it gives that weight, else a whole one ("66 %", never "65,5 %"),
 * and the exact one only when no whole percentage lands on that weight.
 */
export function percentFor(weight, base, preferred = null) {
  const loads = (pct) => round5(base * pct / 100) === weight;
  if (preferred > 0 && loads(preferred)) return preferred;
  const whole = Math.round(weight / base * 100);
  return loads(whole) ? whole : weight / base * 100;
}

/**
 * The calculator's starting state for one line. `request` is the line's load: the movement and RM
 * its percentage is based on, and the weight the athlete starts from (the coach's, or the one they
 * already logged). Without a PR to base it on, the weight itself is the base, at 100 %.
 */
export function startExercise({ movement, rm, base, pct, weight }) {
  const clean = { extra: [], minus: [], sel: 0, panel: 'load', view: 'run' };
  if (movement && base > 0) {
    const fromWeight = weight > 0 ? percentFor(weight, base, pct) : null;
    return { ...clean, free: false, move: movement, rm: rm ?? 1, base, pct: fromWeight || pct || DEFAULT_PCT };
  }
  return { ...clean, free: true, move: null, rm: 1, base: weight > 0 ? weight : 0, pct: 100 };
}

const PERCENT = /^([\d.]+) %(.*)$/;

/**
 * The block's lines as the coach's rows. Consecutive lines of the same movement and volume that
 * only change their percentage of the same base (a set at 50 %, the next at 60 %…) read as one
 * row; any other repeated line stays its own row, so no set disappears.
 */
export function blockRows(block, content) {
  const rows = [];
  for (const item of block.items) {
    const name = itemName(item);
    const volume = repsText(item);
    const notes = [item.movement && item.label, item.notes].filter(Boolean).join(' · ');
    const load = loadText(item, content);
    const last = rows.at(-1);
    const percent = load.match(PERCENT);
    const lastPercent = last?.loads.at(-1).match(PERCENT);
    const ladder = last && percent && lastPercent && last.name === name && last.volume === volume && last.notes === notes
      && percent[2] === lastPercent[2] && !last.loads.includes(load);
    if (ladder) last.loads.push(load);
    else rows.push({ id: item.id, item, name, volume, cell: lineVolume(item), notes, loads: [load] });
  }
  return rows.map(({ loads, ...row }) => ({ ...row, load: joinLoads(loads) }));
}

/** "50 % de 1RM", "60 % de 1RM" → "50 / 60 % de 1RM". */
export function joinLoads(loads) {
  if (loads.length < 2) return loads[0] ?? '';
  const percents = loads.map((load) => load.match(PERCENT));
  return `${percents.map((match) => match[1]).join(' / ')} %${percents[0][2]}`;
}
