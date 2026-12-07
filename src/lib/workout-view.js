// How a workout reads on screen, shared by the athlete's plan and the coach's week view. Pure, so
// every rule here is tested in scripts/test-workout-view.mjs. See docs/ux/WORKOUT_UI.md.

import { moveInfo } from './catalog.js';
import { DEFAULT_PCT } from './plates.js';
import { formatClock } from './timer-engine.js';
import { itemName, ladderText, loadText } from './training.js';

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

/** Whether the block's lines need the reps column: some line has reps short enough for it. */
export const hasRepsColumn = (block) => block.items.some((item) => { const text = repsText(item); return text && isShortReps(text); });

/**
 * Whether the line's weight goes on a barbell, so it opens the plate calculator: a weightlifting
 * movement of the catalog (or the first one of a complex). Dumbbells, kettlebells and weighted
 * bodyweight lines are written as a label or a reps movement and get a plain weight instead.
 */
export function isBarbellLine(item) {
  const movement = item.movement ?? item.parts?.[0]?.movement;
  if (!movement) return false;
  const info = moveInfo(movement);
  return info.tab != null && info.type === 'weight';
}

/**
 * The calculator's starting state for one line. `request` is the line's load: the movement and RM
 * its percentage is based on, and the weight the athlete starts from (the coach's, or the one they
 * already logged). Without a PR to base it on, the weight itself is the base, at 100 %.
 */
export function startExercise({ movement, rm, base, pct, weight }) {
  const clean = { extra: [], minus: [], sel: 0, panel: 'load', view: 'run' };
  if (movement && base > 0) {
    const fromWeight = weight > 0 ? weight / base * 100 : null;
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
    else rows.push({ id: item.id, name, volume, notes, loads: [load] });
  }
  return rows.map(({ loads, ...row }) => ({ ...row, load: joinLoads(loads) }));
}

/** "50 % de 1RM", "60 % de 1RM" → "50 / 60 % de 1RM". */
export function joinLoads(loads) {
  if (loads.length < 2) return loads[0] ?? '';
  const percents = loads.map((load) => load.match(PERCENT));
  return `${percents.map((match) => match[1]).join(' / ')} %${percents[0][2]}`;
}
