import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCatalog, moveInfo, RECORD_TABS, recordCatalog, setCatalog } from '../src/lib/catalog.js';
import { normalizeContent, newBlock, newItem } from '../src/lib/training.js';
import {
  blockRows, blockStats, canLogLoad, divisionWeight, equipmentIcon, fitsColumn, hasRepsColumn, isBarbellLine, isShortReps, joinLoads,
  ANY_UNIT, lineEquipment, lineVolume, percentFor, repsText, standardWeights, startExercise,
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

test("the calculator's percentage is a whole number whenever one loads the weight", () => {
  // 95 lb of a 145 lb 1RM is 65.5 %: 66 % also loads 95, so that is what the sheet shows.
  assert.equal(percentFor(95, 145), 66);
  assert.equal(startExercise({ movement: 'Bench Press', base: 145, pct: 70, weight: 95 }).pct, 66);
  assert.equal(percentFor(100, 145, 70), 70, "the coach's percentage when it gives that weight");
  assert.equal(percentFor(105, 145, 70), 72, 'else the whole one that does');
  assert.ok(Math.abs(percentFor(1005, 1000) - 100.5) < 1e-9, 'the exact one only when no whole percentage lands on it');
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

/* ---------- Equipment ---------- */
const target = (unit, value, women) => ({ unit, value, ...(women ? { women } : {}) });

test('volume per division: reps as written, a machine target for the athlete\'s division', () => {
  const bike = { movement: 'Air bike', reps: '', target: target('cal', 20, 15) };
  assert.deepEqual(lineVolume(bike, 'MEN'), { num: '20', unit: 'cal' });
  assert.deepEqual(lineVolume(bike, 'WOMEN'), { num: '15', unit: 'cal' });
  assert.deepEqual(lineVolume(bike, null), { num: '20', unit: 'cal', women: '15' }, 'no division: both, the women\'s second');
  assert.deepEqual(lineVolume(bike), { num: '20', unit: 'cal', women: '15' });
  const row = { movement: 'Row', reps: '', target: target('m', 1000) };
  assert.deepEqual(lineVolume(row, 'WOMEN'), { num: '1000', unit: 'm' }, 'one value is for everyone');
  assert.deepEqual(lineVolume(row, null), { num: '1000', unit: 'm' });
  assert.deepEqual(lineVolume({ target: target('time', 120, 105) }, null), { num: '2:00', unit: '', women: '1:45' });
  assert.deepEqual(lineVolume({ sets: 3, target: target('cal', 15) }, 'MEN'), { num: '3×15', unit: 'cal' });
  assert.deepEqual(lineVolume({ sets: 3, target: target('time', 120, 105) }, null), { num: '3×2:00', unit: '', women: '1:45' }, 'the sets are said once');
  assert.deepEqual(lineVolume({ sets: 3, target: target('cal', 20, 15) }, 'WOMEN'), { num: '3×15', unit: 'cal' });
  assert.deepEqual(lineVolume({ sets: 5, reps: '3' }, 'WOMEN'), { num: '5×3', unit: '' });
  assert.equal(lineVolume({ reps: '' }, 'MEN'), null);
  assert.equal(fitsColumn(lineVolume({ target: target('m', 42195) })), false, 'a marathon goes above the name');
  assert.equal(fitsColumn(lineVolume({ reps: '21-15-9' })), false);
  assert.equal(fitsColumn(null), false);
  assert.equal(hasRepsColumn({ items: [{ reps: '21-15-9' }, { reps: '', target: target('cal', 20) }] }), true, 'a target fills the column');
  assert.equal(hasRepsColumn({ items: [{ reps: '' }, { reps: '', target: target('m', 42195) }] }, 'MEN'), false);
});

test('equipment comes from the catalog movement; free text has none', () => {
  setCatalog(null);
  assert.equal(lineEquipment({ movement: 'Back Squat' }).kind, 'barbell');
  assert.equal(lineEquipment({ movement: 'DB Box Step-overs' }).key, 'dumbbell');
  assert.equal(lineEquipment({ movement: 'KB Swings' }).kind, 'unit');
  assert.equal(lineEquipment({ movement: 'Lunges con chaleco' }).kind, 'vest');
  assert.equal(lineEquipment({ movement: 'Row' }).kind, 'machine');
  assert.equal(lineEquipment({ movement: 'Pull-ups' }).kind, 'none');
  assert.equal(lineEquipment({ movement: '500 m Row' }).kind, 'none', 'a cardio record is not a machine line');
  assert.equal(lineEquipment({ movement: null, label: 'DB Shoulder Press' }), null);
  assert.equal(equipmentIcon({ movement: 'DB Box Step-overs', count: 2 }), 'dumbbellPair');
  assert.equal(equipmentIcon({ movement: 'KB Swings', count: 1 }), 'kettlebell');
  assert.equal(equipmentIcon({ movement: 'Air bike' }), 'airBike');
  assert.equal(equipmentIcon({ label: 'x' }), null);
  assert.deepEqual([moveInfo('DB Thrusters').defaultCount, moveInfo('KB Swings').defaultCount, moveInfo('Row').defaultTarget], [2, 1, 'm']);
});

test('the barbell is read from the equipment, including the member\'s own movements', () => {
  setCatalog(buildCatalog([
    { name: 'Back Squat', category: 'LIFT', groupName: 'Squats', measurementType: 'WEIGHT', custom: false, hidden: false, equipment: 'barbell' },
    { name: 'Zercher Squat', category: 'LIFT', groupName: 'Squats', measurementType: 'WEIGHT', custom: true, hidden: false, equipment: 'barbell' },
    { name: 'DB Bench', category: 'LIFT', groupName: 'Presses', measurementType: 'WEIGHT', custom: true, hidden: false, equipment: 'dumbbell', defaultCount: 2 },
    { name: 'Sandbag Carry', category: 'WOD', groupName: 'Mis movimientos', measurementType: 'NONE', custom: true, hidden: false, equipment: 'none' },
    // A copy kept on the device from before equipment existed: a lift is on a barbell.
    { name: 'Front Squat', category: 'LIFT', groupName: 'Squats', measurementType: 'WEIGHT', custom: false, hidden: false },
    { name: 'Box Squat', category: 'LIFT', groupName: 'Squats', measurementType: 'WEIGHT', custom: true, hidden: false, equipment: 'none' },
    { name: 'KB Swings', category: 'WOD', groupName: 'Kettlebells', measurementType: 'NONE', custom: false, hidden: false, equipment: 'kettlebell', defaultCount: 1 },
  ]));
  assert.equal(isBarbellLine({ movement: 'Zercher Squat' }), true);
  assert.equal(isBarbellLine({ movement: 'Front Squat' }), true);
  assert.equal(isBarbellLine({ movement: 'Box Squat' }), true, 'a lift without equipment is on a barbell');
  assert.equal(isBarbellLine({ movement: 'DB Bench' }), false, 'a lift done with dumbbells keeps the plain weight');
  assert.equal(moveInfo('DB Bench').defaultCount, 2);
  assert.equal(isBarbellLine({ movement: 'KB Swings' }), false);
  assert.equal(isBarbellLine({ movement: 'Sandbag Carry' }), false);
  assert.equal(isBarbellLine({ movement: null, parts: [{ reps: 1, movement: 'Zercher Squat' }, { reps: 1, movement: 'KB Swings' }] }), true);
  // The WOD section is for programming only: Records never shows it.
  assert.equal(RECORD_TABS.includes('WOD'), false);
  assert.equal('WOD' in recordCatalog(), false);
  setCatalog(null);
});

test('only a dumbbell or kettlebell line the coach asks to log lets the athlete pick the weight', () => {
  assert.equal(canLogLoad({ movement: 'DB Box Step-overs', count: 2, log: true }), true);
  assert.equal(canLogLoad({ movement: 'KB Swings', count: 1, log: true }), true);
  assert.equal(canLogLoad({ movement: 'KB Swings', count: 1, log: false }), false);
  assert.equal(canLogLoad({ movement: 'Lunges con chaleco', log: true }), false, 'a vest is never picked');
  assert.equal(canLogLoad({ movement: 'Back Squat', log: true }), false, 'a barbell has its calculator');
  assert.equal(canLogLoad({ movement: 'Row', log: true }), false);
  assert.equal(canLogLoad({ label: 'DB Press', log: true }), false);
});

test('the standard weights, with the coach\'s when it is not one of them', () => {
  const dumbbells = standardWeights('dumbbell');
  assert.equal(dumbbells.length, 20);
  assert.deepEqual([dumbbells[0], dumbbells.at(-1)], [5, 100]);
  assert.deepEqual(standardWeights('kettlebell'), [18, 26, 35, 44, 53, 62, 70, 80, 88, 97, 106]);
  assert.deepEqual(standardWeights('dumbbell', [50]).length, 20, 'a standard coach weight is not repeated');
  const offList = standardWeights('dumbbell', [22.5, 110, null, 0]);
  assert.deepEqual(offList.slice(2, 5), [15, 20, 22.5]);
  assert.equal(offList.at(-1), 110);
  assert.equal(offList.length, 22);
  assert.deepEqual(standardWeights('kettlebell', [40]).slice(2, 5), [35, 40, 44]);
  assert.deepEqual(standardWeights('vest', [20]), [20]);
  assert.equal(divisionWeight({ type: 'weight', value: 50, women: 35 }, 'WOMEN'), 35);
  assert.equal(divisionWeight({ type: 'weight', value: 50 }, 'WOMEN'), 50);
  assert.equal(divisionWeight({ type: 'weight', value: 50, women: 35 }, null), 50);
  assert.equal(divisionWeight({ type: 'none' }, 'MEN'), null);
});

test('coach rows: dumbbells, kettlebells and machine targets', () => {
  const [db, kb, bike] = rowsOf([
    { movement: 'DB Box Step-overs', reps: '10', count: 2, load: fixed(50, 35), log: true },
    { movement: 'KB Swings', reps: '15', count: 1, load: fixed(53, 35) },
    { movement: 'Air bike', target: { unit: 'cal', value: 20, women: 15 } },
  ]);
  assert.equal(db.load, '2 × 50 / 35 lb');
  assert.equal(kb.load, '1 × 53 / 35 lb');
  assert.equal(bike.load, '');
  assert.deepEqual(bike.cell, { num: '20', unit: 'cal', women: '15' });
  assert.equal(bike.volume, '', 'a target has no reps text');
  assert.deepEqual(db.cell, { num: '10', unit: '' });
});

test('a dumbbell or kettlebell line whose movement is gone still reads and logs from its count', () => {
  setCatalog(null);
  const lost = { movement: 'Deleted DB Press', count: 2, load: fixed(40), log: true };
  const equipment = lineEquipment(lost);
  assert.equal(equipment.kind, 'unit');
  assert.equal(equipment.key, null);
  assert.equal(equipment.one, ANY_UNIT.one);
  assert.equal(equipmentIcon(lost), 'dumbbellPair');
  assert.equal(canLogLoad(lost), true, 'it opens the standard weights, never a typed weight');
  assert.equal(isBarbellLine(lost), false);
  const both = standardWeights(null, [40]);
  assert.equal(both.includes(18) && both.includes(15) && both.includes(40), true, 'both lists, as the server accepts');
  assert.equal(lineEquipment({ movement: 'Deleted Squat', load: fixed(135) }), null, 'without a count it is plain');
  assert.equal(lineEquipment({ label: 'DB Press', count: 2 }), null, 'free text never counts');
});
