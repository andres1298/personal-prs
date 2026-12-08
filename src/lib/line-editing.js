// How a line of the coach's editor changes as it is typed: a picked movement's fields and a machine
// target read from text. Pure, so every rule here is tested in scripts/test-line-editing.mjs.

import { EQUIPMENT, equipmentKind, moveInfo, TARGET_UNITS } from './catalog.js';
import { PERCENT_LIMITS, TARGET_LIMITS, targetValueText, WEIGHT_LIMITS } from './training.js';

export const NO_LOAD = { type: 'none', value: null, base: null };

/**
 * A target as typed: "2:00", "2:5" (2:05) or a bare number of minutes ("45" is 45:00) for a time, and
 * a whole number for calories and meters ("20.5" is not 205). NaN when it is neither; null when empty.
 */
export function parseTarget(text, unit) {
  const clean = text.trim();
  if (clean === '') return null;
  if (unit !== 'time') return /^\d+$/.test(clean) ? Number(clean) : NaN;
  const match = clean.match(/^(\d{1,3})(?::(\d{1,2}))?$/);
  if (!match || (match[2] != null && Number(match[2]) > 59)) return NaN;
  return Number(match[1]) * 60 + Number(match[2] ?? 0);
}

/**
 * A weight or a percentage as typed: "22.5", "22,5" or "22." (still being typed) is a number; empty is
 * null; anything else is NaN, so the field can say so instead of turning "22.5" into 225.
 */
export function parseAmount(text) {
  const clean = String(text).trim().replace(',', '.');
  if (clean === '') return null;
  return /^(\d+\.?\d*|\.\d+)$/.test(clean) ? Number(clean) : NaN;
}

/**
 * Why a line's fixed weight or percentage cannot be saved: { text } to show under the fields, or null.
 * Weights go from 1 to 2000 lb and percentages from 1 to 200 %; an empty field is no load.
 */
export function loadHint(load) {
  if (load.type !== 'weight' && load.type !== 'percent') return null;
  const [min, max] = load.type === 'weight' ? WEIGHT_LIMITS : PERCENT_LIMITS;
  const unit = load.type === 'weight' ? 'lb' : '%';
  for (const value of load.type === 'weight' ? [load.value, load.women] : [load.value]) {
    if (value == null) continue;
    if (Number.isNaN(value)) return { text: load.type === 'weight' ? 'Escribe el peso con números, p. ej. 22.5' : 'Escribe el porcentaje con números' };
    if (!(value >= min && value <= max)) return { text: `Entre ${min} y ${max} ${unit}` };
  }
  return null;
}

/** Whether a target value can be saved: a whole number inside its unit's range. */
export const targetFits = (value, unit) => Number.isInteger(value) && value >= TARGET_LIMITS[unit][0] && value <= TARGET_LIMITS[unit][1];

/**
 * What the coach should know about the target being typed: how a time was read ("= 45:00"), or why a
 * value cannot be saved. Null when there is nothing to say.
 */
export function targetHint(target, focused = null) {
  const { unit } = target;
  const [min, max] = TARGET_LIMITS[unit];
  // Reps that were not a number ("21-15-9") when the machine was picked: the coach writes the target.
  if (target.fromReps && target.value == null && target.women == null) {
    return { warn: true, text: `Una máquina usa una meta: escribe cal, m o tiempo (las reps eran «${target.fromReps}»)` };
  }
  for (const field of ['value', 'women']) {
    const value = target[field];
    // A value still being typed ("1:") is not wrong yet.
    if (value == null || (field === focused?.field && Number.isNaN(value))) continue;
    if (Number.isNaN(value)) return { warn: true, text: unit === 'time' ? 'Escribe el tiempo en m:ss, p. ej. 2:00' : 'Solo números enteros, sin decimales' };
    if (!targetFits(value, unit)) {
      return { warn: true, text: unit === 'time' ? `Entre ${targetValueText(min, 'time')} y ${targetValueText(max, 'time')}` : `Entre ${min} y ${max} ${TARGET_UNITS[unit].label}` };
    }
  }
  if (unit === 'time' && focused) {
    const value = parseTarget(focused.text, 'time');
    if (Number.isNaN(value)) return { warn: false, text: 'Tiempo en m:ss, p. ej. 2:00' };
    if (value != null && targetValueText(value, 'time') !== focused.text.trim()) {
      return { warn: false, text: `= ${targetValueText(value, 'time')}${/^\d+$/.test(focused.text.trim()) ? ' (minutos)' : ''}` };
    }
  }
  return null;
}

// Weights carry over only within the same equipment: "135" on a barbell is not two dumbbells of 135.
// Free text (kind null) holds a plain weight, like a barbell or a vest.
const sameWeight = (before, after) => before === after || (before == null && (after === 'barbell' || after === 'vest'))
  || (after == null && (before === 'barbell' || before === 'vest'));

/**
 * What a newly picked movement brings to its line: its dumbbells or its machine target, and no load it
 * cannot take. A weight written for other equipment is dropped. Free text is often a name half typed,
 * so it changes nothing: the line keeps its fields until a movement matches again.
 */
export function movementPatch(item, movement, timed) {
  if (!movement) return {};
  const info = moveInfo(movement);
  const kind = EQUIPMENT[info.equipment]?.kind ?? null;
  const changed = movement !== item.movement;
  // What the line was for: its movement's equipment, or for free text the fields it still holds.
  const before = equipmentKind(item.movement) ?? (item.count != null ? 'unit' : item.target ? 'machine' : null);
  // Coming back from free text keeps what the coach set (a typo fixed is not a new movement).
  const resumed = !item.movement && before === kind;
  const patch = { count: undefined, target: undefined };
  const loadless = item.load.type === 'percent' || item.load.type === 'max';
  if (changed && item.load.type === 'weight' && !sameWeight(before, kind)) patch.load = NO_LOAD;
  if (kind === 'unit') {
    patch.count = resumed || (!changed && item.count != null) ? item.count : info.defaultCount ?? 1;
    if (loadless) patch.load = NO_LOAD;
  } else if (kind === 'vest') {
    if (loadless) patch.load = NO_LOAD;
  } else if (kind === 'machine') {
    const unit = info.defaultTarget ?? 'cal';
    // Reps typed before the machine ("1000", then Row) become its target, even when they do not fit
    // it: the field then says why, instead of the number disappearing. Reps that are not one number
    // ("21-15-9") stay with the empty target, which asks for one and blocks saving until it is written.
    const reps = item.reps.trim();
    const typed = /^\d+$/.test(reps) ? Number(reps) * (unit === 'time' ? 60 : 1) : null;
    patch.target = (resumed || !changed) && item.target ? item.target
      : { unit, value: typed, women: null, ...(reps && typed == null ? { fromReps: reps } : {}) };
    patch.reps = '';
    patch.load = NO_LOAD;
    patch.log = false;
  } else if (kind === 'none' || info.type !== 'weight') {
    patch.load = NO_LOAD;
  }
  // A barbell lift in a block without a running clock is logged; anything else starts unlogged.
  if (changed && !resumed) patch.log = (kind === 'barbell' || (kind == null && info.type === 'weight')) && !timed;
  return patch;
}
