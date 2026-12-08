import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDays, addMonths, allowedWeights, checkLineEquipment, checkLoggedWeights, cloneContent, complexLabel, hasLogging, isDate, itemResultText, loadText, monthWeeks, newBlock, newItem, normalizeContent,
  normalizeResults, recordCandidate, resolveLoad, STANDARD_WEIGHTS, targetText, TrainingInputError, volumeText, weekStart,
} from '../src/lib/training.js';

const pr = (movement = null, rm = 1) => ({ kind: 'pr', movement, rm });
const percent = (value, base) => ({ type: 'percent', value, base });
const invalid = (content) => assert.throws(() => normalizeContent(content), TrainingInputError);

function sample() {
  const max = newItem({ movement: 'Clean & Jerk', reps: '1', load: { type: 'max', value: null, base: null } });
  const backOff = newItem({ movement: 'Clean & Jerk', sets: 3, reps: '1', load: percent(85, { kind: 'item', itemId: max.id }) });
  const squat = newItem({ movement: 'Back Squat', sets: 5, reps: '3', load: percent(75, pr()), log: true, notes: ' Tempo 3-1-1 ' });
  const pull = newItem({ label: 'Clean Pull', sets: 3, reps: '3', load: percent(110, pr('Clean & Jerk')) });
  const wod = newBlock({ title: 'WOD', notes: '21-15-9', score: 'time' });
  return { max, backOff, squat, pull, wod, content: { blocks: [newBlock({ title: 'A', items: [max, backOff] }), newBlock({ items: [squat, pull] }), wod] } };
}

test('content is cleaned: text trimmed, a daily maximum is always logged, unknown fields dropped', () => {
  const { content, max, squat } = sample();
  content.blocks[0].extra = 'ignored';
  const clean = normalizeContent(content);
  assert.equal('extra' in clean.blocks[0], false);
  assert.equal(clean.blocks[0].items[0].log, true);
  assert.equal(clean.blocks[0].items[0].id, max.id);
  assert.equal(clean.blocks[1].items[0].notes, 'Tempo 3-1-1');
  assert.deepEqual(clean.blocks[1].items[0].load, squat.load);
  assert.deepEqual(normalizeContent(clean), clean);
});

test('a complex keeps its movements in order next to its text', () => {
  const parts = [{ reps: 1, movement: 'Clean' }, { reps: 2.9, movement: ' Split Jerk ', junk: true }];
  const complex = newItem({ label: complexLabel(parts), parts, sets: 3, load: percent(85, pr('Clean & Jerk')) });
  const [clean] = normalizeContent({ blocks: [newBlock({ items: [complex] })] }).blocks[0].items;
  assert.deepEqual(clean.parts, [{ reps: 1, movement: 'Clean' }, { reps: 2, movement: 'Split Jerk' }]);
  assert.equal(complexLabel(clean.parts), '1 Clean + 2 Split Jerk');
  assert.deepEqual(normalizeContent(cloneContent({ blocks: [newBlock({ items: [clean] })] })).blocks[0].items[0].parts, clean.parts);
  // One movement is not a complex, and a catalog movement never carries parts.
  const dropped = (patch) => 'parts' in normalizeContent({ blocks: [newBlock({ items: [newItem(patch)] })] }).blocks[0].items[0];
  assert.equal(dropped({ label: 'x', parts: [{ reps: 1, movement: 'Clean' }] }), false);
  assert.equal(dropped({ movement: 'Clean', parts }), false);
  assert.equal(dropped({ label: 'x' }), false);
  for (const bad of ['Clean', [{ reps: 0, movement: 'Clean' }, { reps: 1, movement: 'Jerk' }], [{ reps: 1 }, { reps: 1, movement: 'Jerk' }], Array(7).fill({ reps: 1, movement: 'Clean' })]) {
    invalid({ blocks: [newBlock({ items: [newItem({ label: 'x', parts: bad })] })] });
  }
});

test('a block can carry the workout clock the athlete starts', () => {
  const block = (timer) => normalizeContent({ blocks: [newBlock({ title: 'WOD', score: 'time', timer })] }).blocks[0];
  assert.deepEqual(block({ type: 'fortime', cap: 21 * 60_000, junk: 1 }).timer, { type: 'fortime', cap: 1_260_000 });
  assert.deepEqual(block({ type: 'emom', interval: 180_000, rounds: 3 }).timer, { type: 'emom', interval: 180_000, rounds: 3 });
  // Missing or out-of-range values fall back to what the timer can run.
  assert.deepEqual(block({ type: 'amrap' }).timer, { type: 'amrap', duration: 720_000 });
  assert.deepEqual(block({ type: 'tabata', work: 1, rest: 10_000, rounds: 999 }).timer, { type: 'tabata', work: 5_000, rest: 10_000, rounds: 50 });
  assert.equal('timer' in block(null), false);
  assert.equal('timer' in block(undefined), false);
  for (const bad of ['amrap', { type: 'stopwatch' }, []]) invalid({ blocks: [newBlock({ timer: bad })] });
  const copy = cloneContent({ blocks: [block({ type: 'amrap', duration: 600_000 })] });
  assert.deepEqual(copy.blocks[0].timer, { type: 'amrap', duration: 600_000 });
});

test('invalid content is rejected', () => {
  const { content, max } = sample();
  invalid(null);
  invalid({ blocks: 'x' });
  invalid({ blocks: Array.from({ length: 13 }, () => newBlock()) });
  invalid({ blocks: [newBlock({ items: Array.from({ length: 21 }, () => newItem({ label: 'x' })) })] });
  invalid({ blocks: [newBlock({ id: 'not-an-id' })] });
  invalid({ blocks: [newBlock({ score: 'points' })] });
  invalid({ blocks: [newBlock({ items: [newItem()] })] });                                   // neither movement nor label
  invalid({ blocks: [newBlock({ items: [newItem({ label: 'x', load: { type: 'weight', value: 0 } })] })] });
  invalid({ blocks: [newBlock({ items: [newItem({ label: 'x', load: percent(250, pr('Snatch')) })] })] });
  invalid({ blocks: [newBlock({ items: [newItem({ label: 'x', load: percent(80, pr(null, 2)) })] })] });
  invalid({ blocks: [newBlock({ items: [newItem({ label: 'x', load: percent(80, pr()) })] })] }); // a percentage needs a movement
  invalid({ blocks: [newBlock({ items: [newItem({ label: 'x', sets: 0 })] })] });
  invalid({ blocks: [newBlock({ items: [newItem({ label: 'x'.repeat(81) })] })] });
  // Ids are unique across the session, and a line can only build on an earlier one.
  invalid({ blocks: [newBlock({ items: [max, { ...max }] })] });
  invalid({ blocks: [content.blocks[0], { ...content.blocks[0] }] });
  invalid({ blocks: [newBlock({ items: [...content.blocks[0].items].reverse() })] });
});

test('results keep only valid numbers and outlive the session they were logged on', () => {
  const { max, wod } = sample();
  const orphan = newItem().id;
  assert.deepEqual(
    normalizeResults({ items: { [max.id]: { weight: 170.25, reps: 1.9, junk: true }, [orphan]: { reps: 3 }, [newItem().id]: {} }, blocks: { [wod.id]: { value: 312 } } }),
    { items: { [max.id]: { weight: 170.25, reps: 1 }, [orphan]: { reps: 3 } }, blocks: { [wod.id]: { value: 312 } } },
  );
  assert.deepEqual(normalizeResults({}), { items: {}, blocks: {} });
  for (const bad of [null, { items: { nope: { weight: 100 } } }, { items: { [max.id]: { weight: -5 } } }, { items: { [max.id]: { weight: '100' } } },
    { items: { [max.id]: 100 } }, { blocks: { [wod.id]: { value: 1e9 } } }]) {
    assert.throws(() => normalizeResults(bad), TrainingInputError);
  }
});

test('a percentage resolves from the athlete records or from an earlier line, rounded to 5 lb', () => {
  const { max, backOff, squat, pull } = sample();
  const bests = { 'Back Squat:1': 260, 'Clean & Jerk:1': 165 };
  const bestOf = (movement, rm) => bests[`${movement}:${rm}`] ?? null;
  assert.deepEqual(resolveLoad(squat, null, bestOf), { weight: 195, base: 260, missing: null });
  // Percentage of another lift, above 100.
  assert.deepEqual(resolveLoad(pull, null, bestOf), { weight: 180, base: 165, missing: null });
  assert.deepEqual(resolveLoad(squat, null, () => null), { weight: null, base: null, missing: 'pr' });
  // The base is the weight logged today on the earlier line.
  assert.deepEqual(resolveLoad(backOff, { items: {}, blocks: {} }, bestOf), { weight: null, base: null, missing: 'item' });
  assert.deepEqual(resolveLoad(backOff, { items: { [max.id]: { weight: 172 } }, blocks: {} }, bestOf), { weight: 145, base: 172, missing: null });
  assert.deepEqual(resolveLoad(max, null, bestOf), { weight: null, base: null, missing: null });
  assert.deepEqual(resolveLoad(newItem({ label: 'x', load: { type: 'weight', value: 95, base: null } }), null, bestOf), { weight: 95, base: null, missing: null });
});

test('a fixed weight can differ for men and women, and resolves by the athlete division', () => {
  const both = normalizeContent({ blocks: [newBlock({ items: [newItem({ label: 'Thruster', load: { type: 'weight', value: 95, women: 65 } })] })] }).blocks[0].items[0];
  assert.deepEqual(both.load, { type: 'weight', value: 95, women: 65, base: null });
  assert.equal(loadText(both, { blocks: [] }), '95 / 65 lb');
  assert.deepEqual(['MEN', 'WOMEN', null, 'OTHER'].map((division) => resolveLoad(both, null, () => null, division)), [
    { weight: 95, base: null, missing: null }, { weight: 65, base: null, missing: null },
    { weight: null, base: null, missing: 'division' }, { weight: null, base: null, missing: 'division' },
  ]);
  // One weight is for everyone, whatever the division.
  const one = normalizeContent({ blocks: [newBlock({ items: [newItem({ label: 'Thruster', load: { type: 'weight', value: 95, women: null } })] })] }).blocks[0].items[0];
  assert.equal('women' in one.load, false);
  assert.deepEqual(resolveLoad(one, null, () => null), { weight: 95, base: null, missing: null });
  invalid({ blocks: [newBlock({ items: [newItem({ label: 'x', load: { type: 'weight', value: 95, women: -1 } })] })] });
});

test('prescriptions read as the coach wrote them', () => {
  const { content, max, backOff, squat, pull } = sample();
  assert.deepEqual([max, backOff, squat, pull].map((item) => [volumeText(item), loadText(item, content)]), [
    ['1 rep', 'Máximo del día'], ['3 × 1', '85 % de «Clean & Jerk» de hoy'], ['5 × 3', '75 % de 1RM'], ['3 × 3', '110 % de 1RM de Clean & Jerk'],
  ]);
  assert.equal(volumeText(newItem({ sets: 4 })), '4 series');
  assert.equal(volumeText(newItem({ reps: 'máx' })), 'máx');
  assert.equal(hasLogging(content), true);
  assert.equal(hasLogging({ blocks: [newBlock({ items: [newItem({ label: 'x' })] })] }), false);
});

test('a logged weight is a record candidate only for 1, 3 or 5 reps of a catalog movement that beat the best', () => {
  const { max, squat, pull } = sample();
  const bestOf = (movement, rm) => ({ 'Clean & Jerk:1': 165, 'Back Squat:3': 235 })[`${movement}:${rm}`] ?? null;
  assert.deepEqual(recordCandidate(max, { weight: 170 }, bestOf), { movement: 'Clean & Jerk', rm: 1, value: 170, previous: 165 });
  assert.equal(recordCandidate(max, { weight: 165 }, bestOf), null);
  assert.equal(recordCandidate(squat, { weight: 195 }, bestOf), null);
  // The logged reps win over the prescribed ones; a first record of that kind counts.
  assert.deepEqual(recordCandidate(squat, { weight: 200, reps: 5 }, bestOf), { movement: 'Back Squat', rm: 5, value: 200, previous: null });
  assert.equal(recordCandidate(squat, { weight: 300, reps: 2 }, bestOf), null);
  assert.equal(recordCandidate(pull, { weight: 400, reps: 1 }, bestOf), null);
  assert.equal(recordCandidate(max, { reps: 1 }, bestOf), null);
  // A dumbbell or kettlebell weight is per unit: never a lift's record, even on a Lift movement.
  assert.equal(recordCandidate({ movement: 'DB Bench', count: 2, reps: '1', load: weight(50) }, { weight: 500, reps: 1 }, () => null), null);
});

test('a pasted copy has fresh ids and keeps its internal percentage base', () => {
  const { content, max } = sample();
  const copy = cloneContent(normalizeContent(content));
  const [copiedMax, copiedBackOff] = copy.blocks[0].items;
  assert.notEqual(copiedMax.id, max.id);
  assert.equal(copiedBackOff.load.base.itemId, copiedMax.id);
  assert.notEqual(copy.blocks[0].id, content.blocks[0].id);
  assert.deepEqual(normalizeContent(copy), copy);
});

test('calendar dates are plain days', () => {
  assert.deepEqual([isDate('2026-11-11'), isDate('2026-02-30'), isDate('0000-01-01'), isDate('11/11/2026'), isDate(null)], [true, false, false, false, false]);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.deepEqual([weekStart('2026-11-11'), weekStart('2026-11-09'), weekStart('2026-11-15')], ['2026-11-09', '2026-11-09', '2026-11-09']);
  assert.deepEqual(monthWeeks('2026-11'), ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
  assert.deepEqual(monthWeeks('2027-02'), ['2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22']);
  assert.deepEqual([addMonths('2026-12', 1), addMonths('2026-01', -1)], ['2027-01', '2025-12']);
});

/* ---------- Equipment: dumbbells and kettlebells (count) and machines (target) ---------- */
const weight = (value, women) => ({ type: 'weight', value, ...(women ? { women } : {}), base: null });
const NONE = { type: 'none', value: null, base: null };
const lineOf = (patch) => normalizeContent({ blocks: [newBlock({ items: [newItem(patch)] })] }).blocks[0].items[0];
const rejects = (patch) => assert.throws(() => lineOf(patch), TrainingInputError, JSON.stringify(patch));

test('a saved line without the new fields keeps its exact shape', () => {
  const legacy = { id: newItem().id, movement: 'Back Squat', label: '', sets: 5, reps: '3', load: percent(75, pr()), log: true, notes: '' };
  const clean = normalizeContent({ blocks: [newBlock({ items: [legacy] })] }).blocks[0].items[0];
  assert.deepEqual(clean, legacy);
  assert.equal('count' in clean || 'target' in clean, false);
  const text = newItem({ label: 'DB Shoulder Press', reps: '12', load: weight(50, 35) });
  assert.deepEqual(Object.keys(lineOf(text)).sort(), ['id', 'label', 'load', 'log', 'movement', 'notes', 'reps', 'sets']);
});

test('dumbbells and kettlebells: one or two units and a weight per unit, never a percentage', () => {
  assert.equal(lineOf({ movement: 'DB Box Step-overs', reps: '10', count: 2, load: weight(50, 35) }).count, 2);
  assert.equal(lineOf({ movement: 'KB Swings', reps: '15', count: 1, load: NONE }).count, 1);
  for (const count of [0, 3, 1.5, '2', -1]) rejects({ movement: 'DB Snatch', count, load: weight(50) });
  rejects({ movement: 'DB Snatch', count: 1, load: percent(70, pr('Snatch')) });
  rejects({ movement: 'KB Swings', count: 1, load: { type: 'max', value: null, base: null } });
});

test('machines: the target replaces the reps and the load', () => {
  const row = lineOf({ movement: 'Row', target: { unit: 'm', value: 1000, women: 800 } });
  assert.deepEqual(row.target, { unit: 'm', value: 1000, women: 800 });
  assert.equal(row.reps, '');
  assert.equal(row.load.type, 'none');
  assert.deepEqual(lineOf({ movement: 'Bike', target: { unit: 'time', value: 120, junk: 1 } }).target, { unit: 'time', value: 120 });
  assert.deepEqual(lineOf({ movement: 'Ski', target: { unit: 'cal', value: 20, women: null } }).target, { unit: 'cal', value: 20 });
  // Bad unit, out of range, not whole, women without men, or mixed with reps, a load or a count.
  rejects({ movement: 'Row', target: { unit: 'km', value: 1 } });
  rejects({ movement: 'Row', target: { unit: 'cal', value: -5 } });
  rejects({ movement: 'Row', target: { unit: 'cal', value: 0 } });
  rejects({ movement: 'Row', target: { unit: 'cal', value: 1000 } });
  rejects({ movement: 'Row', target: { unit: 'm', value: 42196 } });
  rejects({ movement: 'Row', target: { unit: 'cal', value: 12.5 } });
  rejects({ movement: 'Row', target: { unit: 'time', value: 4 } });
  rejects({ movement: 'Row', target: { unit: 'time', value: 3601 } });
  rejects({ movement: 'Row', target: { unit: 'time', value: '2:00' } });
  rejects({ movement: 'Row', target: { unit: 'cal', women: 15 } });
  rejects({ movement: 'Row', target: { unit: 'cal', value: 20, women: -1 } });
  rejects({ movement: 'Row', target: 'cal' });
  rejects({ movement: 'Row', reps: '10', target: { unit: 'cal', value: 20 } });
  rejects({ movement: 'Row', target: { unit: 'cal', value: 20 }, load: weight(20) });
  rejects({ movement: 'Row', count: 1, target: { unit: 'cal', value: 20 } });
});

test('loads and targets read as the coach wrote them', () => {
  const content = { blocks: [] };
  assert.equal(loadText({ count: 2, load: weight(50, 35) }, content), '2 × 50 / 35 lb');
  assert.equal(loadText({ count: 1, load: weight(53) }, content), '1 × 53 lb', 'a single kettlebell still says 1×');
  assert.equal(loadText({ load: weight(20, 14) }, content), '20 / 14 lb');
  assert.equal(loadText({ count: 2, load: NONE }, content), '');
  assert.equal(targetText({ unit: 'cal', value: 20, women: 15 }), '20 / 15 cal');
  assert.equal(targetText({ unit: 'm', value: 1000 }), '1000 m');
  assert.equal(targetText({ unit: 'time', value: 120, women: 105 }), '2:00 / 1:45');
  assert.equal(volumeText({ reps: '', target: { unit: 'cal', value: 20 } }), '20 cal');
  assert.equal(volumeText({ sets: 3, reps: '', target: { unit: 'm', value: 500 } }), '3 × 500 m');
});

test('logged dumbbell and kettlebell weights: standard ones, the coach\'s, or one already saved', () => {
  assert.deepEqual(STANDARD_WEIGHTS.dumbbell.slice(0, 3), [5, 10, 15]);
  assert.equal(STANDARD_WEIGHTS.dumbbell.at(-1), 100);
  assert.deepEqual(STANDARD_WEIGHTS.kettlebell, [18, 26, 35, 44, 53, 62, 70, 80, 88, 97, 106]);
  const db = newItem({ movement: 'DB Snatch', count: 1, load: weight(22.5, 15), log: true });
  const kb = newItem({ movement: 'KB Swings', count: 1, load: weight(53, 35), log: true });
  const squat = newItem({ movement: 'Back Squat', reps: '5', load: weight(185), log: true });
  const content = { blocks: [newBlock({ items: [db, kb, squat] })] };
  const check = (items, previous) => checkLoggedWeights(content, { items, blocks: {} }, previous);
  check({ [db.id]: { weight: 45 }, [kb.id]: { weight: 62 } });
  check({ [db.id]: { weight: 22.5 }, [kb.id]: { weight: 35 } }, null);
  check({ [squat.id]: { weight: 187.5 } }, null);
  check({ [kb.id]: { reps: 15 } });
  assert.throws(() => check({ [db.id]: { weight: 47 } }), TrainingInputError);
  assert.throws(() => check({ [kb.id]: { weight: 54 } }), TrainingInputError);
  check({ [db.id]: { weight: 47 } }, { items: { [db.id]: { weight: 47 } } });
});

test('count and target come from a movement: never on free text or a complex, and a machine logs no weight', () => {
  rejects({ label: 'DB Press', reps: '10', count: 1, load: weight(50) });
  rejects({ label: 'Remo', target: { unit: 'cal', value: 20 } });
  rejects({ movement: 'Row', target: { unit: 'cal', value: 20 }, log: true });
  assert.equal(lineOf({ movement: 'Row', target: { unit: 'cal', value: 20 }, log: false }).log, false);
});

test('the server ties count and target to the movement\'s equipment when it knows the movement', () => {
  const gear = { 'back squat': 'barbell', 'db snatch': 'dumbbell', 'kb swings': 'kettlebell', row: 'row', 'lunges con chaleco': 'vest' };
  const equipmentOf = (name) => gear[name.toLowerCase()];
  const check = (patch) => checkLineEquipment(normalizeContent({ blocks: [newBlock({ items: [newItem(patch)] })] }), equipmentOf);
  const refused = (patch) => assert.throws(() => check(patch), TrainingInputError, JSON.stringify(patch));
  check({ movement: 'DB Snatch', reps: '10', count: 1, load: weight(50, 35), log: true });
  check({ movement: 'KB Swings', reps: '15', count: 2, load: weight(53) });
  check({ movement: 'Row', target: { unit: 'm', value: 1000 } });
  check({ movement: 'Back Squat', reps: '5', load: weight(185), log: true });
  check({ movement: 'Lunges con chaleco', reps: '20', load: weight(20, 14) });
  // A movement the server does not know (deleted since) keeps saving as it was.
  check({ movement: 'Old DB Press', reps: '10', count: 2, load: weight(40) });
  check({ movement: 'Old Rower', target: { unit: 'cal', value: 20 } });
  refused({ movement: 'Back Squat', reps: '5', count: 2, load: weight(135) });
  refused({ movement: 'Lunges con chaleco', reps: '20', count: 1, load: weight(20) });
  refused({ movement: 'Back Squat', target: { unit: 'cal', value: 20 } });
  refused({ movement: 'DB Snatch', target: { unit: 'cal', value: 20 } });
  refused({ movement: 'Row', reps: '10', log: true });
  refused({ movement: 'Row', reps: '10', load: weight(20) });
  // Content saved before equipment existed has neither field and stays valid.
  check({ movement: 'Back Squat', sets: 5, reps: '3', load: percent(75, pr()), log: true });
});

test('logged weights follow the line\'s own list: dumbbells for a dumbbell, kettlebells for a kettlebell', () => {
  const db = newItem({ movement: 'DB Snatch', count: 1, load: weight(22.5, 15), log: true });
  const kb = newItem({ movement: 'KB Swings', count: 1, load: weight(53, 35), log: true });
  const lost = newItem({ movement: 'Deleted DB', count: 2, load: weight(40), log: true });
  const content = { blocks: [newBlock({ items: [db, kb, lost] })] };
  const equipmentOf = (name) => ({ 'DB Snatch': 'dumbbell', 'KB Swings': 'kettlebell' })[name];
  const check = (items) => checkLoggedWeights(content, { items, blocks: {} }, null, equipmentOf);
  check({ [db.id]: { weight: 45 }, [kb.id]: { weight: 44 } });
  assert.throws(() => check({ [db.id]: { weight: 18 } }), TrainingInputError, 'a kettlebell weight on dumbbells');
  assert.throws(() => check({ [kb.id]: { weight: 10 } }), TrainingInputError, 'a dumbbell weight on a kettlebell');
  check({ [db.id]: { weight: 22.5 }, [kb.id]: { weight: 35 } });
  // Unknown equipment: either list, as the athlete's sheet offers.
  check({ [lost.id]: { weight: 18 } });
  check({ [lost.id]: { weight: 15 } });
  assert.throws(() => check({ [lost.id]: { weight: 19 } }), TrainingInputError);
  assert.deepEqual(allowedWeights('kettlebell'), STANDARD_WEIGHTS.kettlebell);
  assert.equal(allowedWeights(undefined).length, STANDARD_WEIGHTS.dumbbell.length + STANDARD_WEIGHTS.kettlebell.length);
});

test('a logged line reads with its count on dumbbells and kettlebells', () => {
  assert.equal(itemResultText({ count: 2 }, { weight: 45, reps: 10 }), '2 × 45 lb × 10 reps');
  assert.equal(itemResultText({ count: 1 }, { weight: 53 }), '1 × 53 lb');
  assert.equal(itemResultText({}, { weight: 185, reps: 5 }), '185 lb × 5 reps');
  assert.equal(itemResultText({ count: 2 }, { reps: 12 }), '12 reps');
});
