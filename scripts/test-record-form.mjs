// The record form offers the movement it was opened for, so "Agrega tu 1RM de Snatch" never
// shows another movement. node --test scripts/test-record-form.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCatalog, recordFormOptions, setCatalog } from '../src/lib/catalog.js';

const shared = (name, groupName, category = 'LIFT') => ({ name, category, groupName, measurementType: 'WEIGHT', custom: false, hidden: false });
const MOVEMENTS = [
  shared('Back Squat', 'Squats'), shared('Overhead Squat', 'Squats'),
  shared('Snatch', 'Snatches'), shared('Power Snatch', 'Snatches'), shared('Squat Snatch', 'Snatches'),
  shared('Clean', 'Cleans'),
];
const hide = (...names) => MOVEMENTS.map((movement) => (names.includes(movement.name) ? { ...movement, hidden: true } : movement));
const groupOf = (options, move) => options.groups.find((group) => group.moves.includes(move));
const count = (options, move) => options.groups.flatMap((group) => group.moves).filter((m) => m === move).length;

test('a listed movement keeps the catalog as it is', () => {
  const built = buildCatalog(MOVEMENTS);
  const options = recordFormOptions('Snatch', built);
  assert.equal(options.hidden, false);
  assert.equal(options.unknown, false);
  assert.equal(count(options, 'Snatch'), 1);
  assert.equal(options.groups[0].moves[0], 'Back Squat');
});

test('a movement the athlete turned off is still offered, in its group, and flagged', () => {
  const built = buildCatalog(hide('Snatch', 'Clean'));
  assert.equal(groupOf(recordFormOptions(null, built), 'Snatch'), undefined, 'the plain form keeps it out');
  const options = recordFormOptions('Snatch', built);
  assert.equal(options.hidden, true);
  assert.equal(options.unknown, false);
  assert.equal(count(options, 'Snatch'), 1);
  assert.equal(groupOf(options, 'Snatch').label, 'Lift · Snatches');
  assert.equal(groupOf(options, 'Clean'), undefined, 'only the requested movement comes back');
});

test('a hidden movement whose whole group is hidden brings the group back', () => {
  const options = recordFormOptions('Clean', buildCatalog(hide('Clean')));
  assert.equal(options.hidden, true);
  assert.deepEqual(groupOf(options, 'Clean'), { key: 'Lift-Cleans', label: 'Lift · Cleans', moves: ['Clean'] });
});

test('a movement outside the catalog gets its own group instead of falling back to the first one', () => {
  const options = recordFormOptions('Muscle Snatch', buildCatalog(MOVEMENTS));
  assert.equal(options.unknown, true);
  assert.equal(options.hidden, false);
  assert.deepEqual(groupOf(options, 'Muscle Snatch').moves, ['Muscle Snatch']);
});

test('the programming-only WOD section is never offered, not even by name', () => {
  setCatalog(null);
  const plain = recordFormOptions(null);
  assert.equal(plain.groups.some((group) => group.label.startsWith('WOD')), false);
  const options = recordFormOptions('DB Thrusters');
  assert.equal(options.refused, true);
  assert.equal(options.hidden, false);
  assert.equal(options.unknown, false);
  assert.equal(count(options, 'DB Thrusters'), 0);
  assert.equal(recordFormOptions('Snatch').refused, false);
});

test('the shared base catalog applies until the member catalog loads', () => {
  setCatalog(null);
  const options = recordFormOptions('Snatch');
  assert.equal(options.hidden, false);
  assert.equal(groupOf(options, 'Snatch').label, 'Lift · Snatches');
});
