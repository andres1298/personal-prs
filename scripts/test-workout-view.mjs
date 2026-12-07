import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setCatalog } from '../src/lib/catalog.js';
import { normalizeContent, newBlock, newItem } from '../src/lib/training.js';
import {
  blockRows, blockStats, hasRepsColumn, isBarbellLine, isShortReps, joinLoads, repsText, startExercise,
} from '../src/lib/workout-view.js';

setCatalog(null);
const pct = (value, movement = null, rm = 1) => ({ type: 'percent', value, base: { kind: 'pr', movement, rm } });
const fixed = (value, women) => ({ type: 'weight', value, ...(women ? { women } : {}) });
const rowsOf = (items, extra = {}) => {
  const content = normalizeContent({ blocks: [newBlock({ ...extra, items: items.map((item) => newItem(item)) })] });
  return blockRows(content.blocks[0], content);
};

test('pills: rounds, clock, work and rest, always in that order', () => {
  const icons = (block) => blockStats(block).map((stat) => stat.icon);
  assert.deepEqual(icons({ rounds: 5, rest: 120_000 }), ['repeat', 'coffee']);
  assert.deepEqual(icons({ timer: { type: 'tabata', work: 20_000, rest: 10_000, rounds: 8 } }), ['repeat', 'bolt', 'coffee']);
  assert.deepEqual(icons({ timer: { type: 'fortime', cap: 1_080_000 }, rounds: 5, rest: 60_000 }), ['repeat', 'timer', 'coffee']);
  assert.deepEqual(icons({ ladder: [21, 15, 9], rest: 30_000 }), ['stairs', 'coffee']);
  assert.deepEqual(blockStats({}), []);
});

test('pills: the values a tired athlete reads', () => {
  const [rounds, every] = blockStats({ timer: { type: 'emom', interval: 90_000, rounds: 12 }, rounds: 3 });
  assert.deepEqual(rounds, { icon: 'repeat', value: 12, label: 'rondas' }, 'an EMOM counts its own rounds');
  assert.deepEqual(every, { icon: 'timer', before: 'cada', value: '1:30' });
  assert.equal(blockStats({ timer: { type: 'emom', interval: 45_000, rounds: 10 } })[1].value, '45s');
  assert.equal(blockStats({ timer: { type: 'amrap', duration: 1_200_000 } })[0].value, '20:00');
  assert.equal(blockStats({ timer: { type: 'fortime', cap: 360_000 } })[0].label, 'cap');
  assert.equal(blockStats({ ladder: [21, 15, 9] })[0].value, '21-15-9');
  assert.equal(blockStats({ rounds: 1 }).length, 0, 'one round is not worth a pill');
  assert.equal(blockStats({ rest: 90_000 })[0].value, '1:30');
});

test('reps: sets × reps, the reps alone, or nothing', () => {
  assert.equal(repsText({ sets: 5, reps: '3' }), '5×3');
  assert.equal(repsText({ sets: 1, reps: ' 12 ' }), '12');
  assert.equal(repsText({ sets: 3, reps: '' }), '3×');
  assert.equal(repsText({ reps: null }), '');
  assert.equal(isShortReps('5×5'), true);
  assert.equal(isShortReps('1000'), true);
  assert.equal(isShortReps('21-15-9'), false);
  assert.equal(isShortReps('1000 m'), false);
});

test('the reps column exists only when a line has short reps', () => {
  assert.equal(hasRepsColumn({ items: [{ reps: '21-15-9' }, { reps: '' }] }), false);
  assert.equal(hasRepsColumn({ items: [{ reps: '21-15-9' }, { reps: '10' }] }), true);
  assert.equal(hasRepsColumn({ items: [] }), false);
});

test('only barbell lines open the plate calculator', () => {
  assert.equal(isBarbellLine({ movement: 'Back Squat' }), true);
  assert.equal(isBarbellLine({ movement: null, parts: [{ reps: '1', movement: 'Clean' }, { reps: '2', movement: 'Split Jerk' }] }), true);
  assert.equal(isBarbellLine({ movement: null, label: 'DB Shoulder Press' }), false);
  assert.equal(isBarbellLine({ movement: null, label: 'KB Swing' }), false);
  assert.equal(isBarbellLine({ movement: 'Pull-ups' }), false, 'a weighted pull-up is not loaded on a bar');
  assert.equal(isBarbellLine({ movement: 'Fran' }), false);
  assert.equal(isBarbellLine({ movement: 'Something unknown' }), false);
});

test('the calculator starts from the line: its PR and the weight to use', () => {
  const run = startExercise({ movement: 'Back Squat', rm: 1, base: 250, pct: 70, weight: 175 });
  assert.equal(run.free, false);
  assert.equal(run.move, 'Back Squat');
  assert.equal(run.pct, 70);
  assert.deepEqual([run.extra, run.minus, run.sel], [[], [], 0]);
  assert.equal(startExercise({ movement: 'Back Squat', rm: 3, base: 250, pct: 70, weight: 205 }).pct, 82, 'a logged weight is where it starts');
  assert.equal(startExercise({ movement: 'Back Squat', rm: 3, base: 250, pct: 70, weight: 205 }).rm, 3);
  assert.equal(startExercise({ movement: 'Back Squat', base: 250, pct: 65, weight: null }).pct, 65, 'without a weight, the coach\'s percentage');
  assert.equal(startExercise({ movement: 'Back Squat', base: 250, weight: null }).pct, 70, 'and without either, the default');
  assert.equal(startExercise({ movement: 'Back Squat', base: 250, weight: null }).rm, 1);
});

test('without a PR, the weight itself is the base', () => {
  const free = startExercise({ movement: null, weight: 135 });
  assert.deepEqual([free.free, free.move, free.base, free.pct], [true, null, 135, 100]);
  assert.equal(startExercise({ movement: 'Back Squat', base: 0, weight: 135 }).free, true);
  assert.equal(startExercise({ movement: 'Back Squat', base: null, weight: 135 }).base, 135);
  assert.equal(startExercise({ weight: null }).base, 0, 'nothing to use: the button stays off');
  assert.equal(startExercise({ weight: -5 }).base, 0);
});

test('coach rows: a percentage ladder of one movement reads as one row', () => {
  const rows = rowsOf([
    { movement: 'Back Squat', reps: '5', load: pct(50) },
    { movement: 'Back Squat', reps: '5', load: pct(60) },
    { movement: 'Back Squat', reps: '5', load: pct(70) },
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].load, '50 / 60 / 70 % de 1RM');
  assert.equal(rows[0].volume, '5');
});

test('coach rows: a repeated set is never hidden', () => {
  const rows = rowsOf([
    { movement: 'Back Squat', reps: '8', load: pct(70) },
    { movement: 'Back Squat', reps: '8', load: pct(70) },
  ]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((row) => row.load), ['70 % de 1RM', '70 % de 1RM']);
});

test('coach rows: different bases, kinds of load, reps or notes stay apart', () => {
  assert.equal(rowsOf([{ movement: 'Power Clean', reps: '5', load: pct(55) }, { movement: 'Power Clean', reps: '5', load: fixed(135) }]).length, 2);
  assert.equal(rowsOf([{ movement: 'Power Clean', reps: '5', load: pct(55) }, { movement: 'Power Clean', reps: '5', load: pct(60, null, 3) }]).length, 2);
  assert.equal(rowsOf([{ movement: 'Power Clean', reps: '5', load: pct(55) }, { movement: 'Power Clean', reps: '3', load: pct(60) }]).length, 2);
  assert.equal(rowsOf([{ movement: 'Power Clean', reps: '5', load: pct(55) }, { movement: 'Power Clean', reps: '5', load: pct(60), notes: 'Pausa' }]).length, 2);
  assert.equal(rowsOf([{ movement: 'Power Clean', reps: '5', load: pct(55) }, { movement: 'Hang Power Clean', reps: '5', load: pct(60) }]).length, 2);
  // A back-to-front ladder still reads as one row, and a set that comes back is its own.
  const rows = rowsOf([50, 60, 50].map((value) => ({ movement: 'Deadlift', reps: '3', load: pct(value) })));
  assert.deepEqual(rows.map((row) => row.load), ['50 / 60 % de 1RM', '50 % de 1RM']);
});

test('coach rows: names, notes and loads of every kind of line', () => {
  const [label, fixedRow, none] = rowsOf([
    { movement: 'Back Squat', label: 'Tempo', reps: '5', sets: 3, load: pct(60), notes: '3-1-1' },
    { label: 'DB Shoulder Press', reps: '12', load: fixed(50, 35) },
    { label: 'Row', reps: '1000 m' },
  ]);
  assert.equal(label.notes, 'Tempo · 3-1-1');
  assert.equal(label.volume, '3×5');
  assert.equal(fixedRow.load, '50 / 35 lb');
  assert.equal(none.load, '');
  assert.equal(none.volume, '1000 m');
});

test('joining loads', () => {
  assert.equal(joinLoads([]), '');
  assert.equal(joinLoads(['70 % de 1RM']), '70 % de 1RM');
  assert.equal(joinLoads(['62.5 % de 3RM de Back Squat', '67.5 % de 3RM de Back Squat']), '62.5 / 67.5 % de 3RM de Back Squat');
});
