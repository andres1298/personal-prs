import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setCatalog } from '../src/lib/catalog.js';
import { loadHint, movementPatch, NO_LOAD, parseAmount, parseTarget, targetFits, targetHint } from '../src/lib/line-editing.js';

setCatalog(null);
const weight = (value, women) => ({ type: 'weight', value, ...(women ? { women } : {}), base: null });
const line = (patch) => ({ movement: null, label: '', reps: '', load: NO_LOAD, log: false, ...patch });

test('a target is read as typed: whole numbers for cal and m, m:ss or minutes for a time', () => {
  assert.equal(parseTarget('20', 'cal'), 20);
  assert.equal(parseTarget(' 1000 ', 'm'), 1000);
  assert.equal(parseTarget('', 'cal'), null);
  assert.ok(Number.isNaN(parseTarget('20.5', 'cal')), '"20.5" is not 205');
  assert.ok(Number.isNaN(parseTarget('20,5', 'm')));
  assert.equal(parseTarget('2:00', 'time'), 120);
  assert.equal(parseTarget('1:5', 'time'), 65, '"1:5" is 1:05');
  assert.equal(parseTarget('45', 'time'), 2700, 'a bare number is minutes');
  assert.ok(Number.isNaN(parseTarget('1:75', 'time')));
  assert.ok(Number.isNaN(parseTarget('1:', 'time')));
  assert.equal(targetFits(999, 'cal'), true);
  assert.equal(targetFits(1000, 'cal'), false);
  assert.equal(targetFits(Number.NaN, 'm'), false);
});

test('the field says how a time was read and why a value cannot be saved', () => {
  assert.deepEqual(targetHint({ unit: 'time', value: 2700 }, { field: 'value', text: '45' }), { warn: false, text: '= 45:00 (minutos)' });
  assert.deepEqual(targetHint({ unit: 'time', value: 65 }, { field: 'value', text: '1:5' }), { warn: false, text: '= 1:05' });
  assert.equal(targetHint({ unit: 'time', value: 120 }, { field: 'value', text: '2:00' }), null, 'written in full: nothing to add');
  assert.deepEqual(targetHint({ unit: 'time', value: Number.NaN }, { field: 'value', text: '1:' }), { warn: false, text: 'Tiempo en m:ss, p. ej. 2:00' });
  assert.deepEqual(targetHint({ unit: 'cal', value: Number.NaN }), { warn: true, text: 'Solo números enteros, sin decimales' });
  assert.deepEqual(targetHint({ unit: 'cal', value: 1000 }), { warn: true, text: 'Entre 1 y 999 cal' });
  assert.deepEqual(targetHint({ unit: 'time', value: 5400 }, { field: 'value', text: '90' }), { warn: true, text: 'Entre 0:05 y 60:00' });
  assert.deepEqual(targetHint({ unit: 'm', value: 1000, women: 0 }), { warn: true, text: 'Entre 1 y 42195 m' });
  assert.equal(targetHint({ unit: 'cal', value: 20, women: 15 }), null);
  assert.equal(targetHint({ unit: 'cal', value: null }), null);
});

test('a weight carries over only within the same equipment', () => {
  const squat = line({ movement: 'Back Squat', reps: '5', load: weight(135), log: true });
  const toDumbbells = movementPatch(squat, 'DB Thrusters', false);
  assert.deepEqual(toDumbbells.load, NO_LOAD, 'a barbell 135 is not two dumbbells of 135');
  assert.equal(toDumbbells.count, 2);
  const thrusters = line({ movement: 'DB Thrusters', reps: '12', count: 2, load: weight(50, 35) });
  const toBar = movementPatch(thrusters, 'Back Squat', false);
  assert.deepEqual(toBar.load, NO_LOAD, 'dumbbells 50 / 35 are not a barbell 50 / 35');
  assert.equal(toBar.count, undefined);
  assert.equal(movementPatch(squat, 'Front Squat', false).load, undefined, 'barbell to barbell keeps the weight');
  assert.equal(movementPatch(thrusters, 'DB Snatch', false).load, undefined, 'dumbbells to dumbbells keep it');
  assert.deepEqual(movementPatch(line({ movement: 'Lunges con chaleco', load: weight(20, 14) }), 'Back Squat', false).load, NO_LOAD, 'a vest is not a barbell');
  assert.deepEqual(movementPatch(line({ movement: 'KB Swings', count: 1, load: weight(53) }), 'Row', false).load, NO_LOAD);
});

test('free text is a name being typed: it changes nothing until a movement matches again', () => {
  const thrusters = line({ movement: 'DB Thrusters', reps: '12', count: 1, load: weight(50, 35), log: true });
  assert.deepEqual(movementPatch(thrusters, null, false), {});
  // A typo fixed: back to the same kind of equipment keeps the count, the weight and logging.
  const typo = { ...thrusters, movement: null, label: 'DB Thrustrs' };
  const back = movementPatch(typo, 'DB Thrusters', false);
  assert.equal(back.count, 1);
  assert.equal(back.load, undefined);
  assert.equal('log' in back, false);
  // Typed over a barbell lift letter by letter: the 135 written for the bar is dropped.
  const typed = line({ movement: null, label: 'DB Thruster', reps: '5', load: weight(135) });
  assert.deepEqual(movementPatch(typed, 'DB Thrusters', false).load, NO_LOAD);
  assert.equal(movementPatch(line({ label: 'Back Squa', load: weight(135) }), 'Back Squat', false).load, undefined, 'free text holds a plain weight');
});

test('reps typed before a machine become its target, even when they do not fit it', () => {
  const big = movementPatch(line({ label: '1000', reps: '1000', log: true }), 'Ski', false);
  assert.deepEqual(big.target, { unit: 'cal', value: 1000, women: null }, 'kept, and the field says it is over 999');
  assert.equal(big.reps, '');
  assert.equal(big.log, false, 'a machine logs no weight');
  assert.deepEqual(movementPatch(line({ reps: '500' }), 'Row', false).target, { unit: 'm', value: 500, women: null });
  assert.deepEqual(movementPatch(line({ reps: '' }), 'Bike', false).target, { unit: 'cal', value: null, women: null });
  assert.equal(movementPatch(line({ movement: 'Back Squat', reps: '5', load: weight(135), log: true }), 'Row', false).log, false);
});

test('reps that are not one number never vanish under a machine: the empty target asks for one', () => {
  const ski = movementPatch(line({ reps: '21-15-9' }), 'Ski', false);
  assert.deepEqual(ski.target, { unit: 'cal', value: null, women: null, fromReps: '21-15-9' });
  assert.equal(ski.reps, '');
  assert.deepEqual(targetHint(ski.target), { warn: true, text: 'Una máquina usa una meta: escribe cal, m o tiempo (las reps eran «21-15-9»)' });
  assert.equal(targetHint({ ...ski.target, value: 20 }), null, 'a written target answers it');
  assert.equal('fromReps' in movementPatch(line({ reps: '' }), 'Ski', false).target, false, 'no reps, nothing to remind');
  assert.equal('fromReps' in movementPatch(line({ reps: '500' }), 'Row', false).target, false);
});

test('weights and percentages are read as typed, never losing their decimal point', () => {
  assert.equal(parseAmount('22.5'), 22.5);
  assert.equal(parseAmount('22,5'), 22.5);
  assert.equal(parseAmount('22.'), 22, 'still typing: the point stays in the field');
  assert.equal(parseAmount('.5'), 0.5);
  assert.equal(parseAmount(' 135 '), 135);
  assert.equal(parseAmount(''), null);
  assert.ok(Number.isNaN(parseAmount('22.5.5')));
  assert.ok(Number.isNaN(parseAmount('abc')));
  assert.ok(Number.isNaN(parseAmount('-5')));
});

test('a weight from 1 to 2000 lb and a percentage from 1 to 200 %, said under the field', () => {
  const weight = (value, women = null) => ({ type: 'weight', value, women, base: null });
  assert.equal(loadHint(weight(22.5, 15)), null);
  assert.equal(loadHint(weight(null, null)), null, 'empty is no load');
  assert.deepEqual(loadHint(weight(0)), { text: 'Entre 1 y 2000 lb' });
  assert.deepEqual(loadHint(weight(99999)), { text: 'Entre 1 y 2000 lb' });
  assert.deepEqual(loadHint(weight(50, 0)), { text: 'Entre 1 y 2000 lb' }, "the women's weight too");
  assert.deepEqual(loadHint(weight(Number.NaN)), { text: 'Escribe el peso con números, p. ej. 22.5' });
  assert.deepEqual(loadHint({ type: 'percent', value: 250, base: null }), { text: 'Entre 1 y 200 %' });
  assert.equal(loadHint({ type: 'percent', value: 72.5, base: null }), null);
  assert.equal(loadHint(NO_LOAD), null);
  assert.equal(loadHint({ type: 'max', value: null, base: null }), null);
});
