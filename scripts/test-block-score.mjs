import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isEmptyDraft, readScoreDraft, SCORE_KINDS, sameScore, scoreDraft } from '../src/lib/block-score.js';
import { SCORE_TYPES, formatScore, newId, normalizeResults } from '../src/lib/training.js';

test('every kind of result a coach can ask for has a label and an "Agregar" noun', () => {
  for (const type of SCORE_TYPES.filter((type) => type !== 'none')) {
    assert.ok(SCORE_KINDS[type]?.label, type);
    assert.ok(SCORE_KINDS[type]?.noun, type);
  }
});

test('a saved score opens as the text that edits it', () => {
  assert.deepEqual(scoreDraft('time', { value: 725 }), { min: '12', sec: '05' });
  assert.deepEqual(scoreDraft('time', null), { min: '', sec: '' });
  assert.deepEqual(scoreDraft('rounds', { value: 5, reps: 12 }), { rounds: '5', reps: '12' });
  assert.deepEqual(scoreDraft('rounds', { value: 5, reps: 0 }), { rounds: '5', reps: '' });
  assert.deepEqual(scoreDraft('distance', { value: 590 }), { value: '590' });
  assert.deepEqual(scoreDraft('weight', undefined), { value: '' });
  assert.ok(isEmptyDraft(scoreDraft('rounds', null)));
  assert.ok(!isEmptyDraft({ value: ' 5 ' }));
});

test('drafts read into the score the plan saves', () => {
  assert.deepEqual(readScoreDraft('distance', { value: ' 590 ' }), { score: { value: 590 } });
  assert.deepEqual(readScoreDraft('calories', { value: '42' }), { score: { value: 42 } });
  assert.deepEqual(readScoreDraft('reps', { value: '150' }), { score: { value: 150 } });
  assert.deepEqual(readScoreDraft('weight', { value: '92,5' }), { score: { value: 92.5 } });
  assert.deepEqual(readScoreDraft('weight', { value: '135' }), { score: { value: 135 } });
  assert.deepEqual(readScoreDraft('time', { min: '12', sec: '5' }), { score: { value: 725 } });
  assert.deepEqual(readScoreDraft('time', { min: '', sec: '45' }), { score: { value: 45 } });
  assert.deepEqual(readScoreDraft('rounds', { rounds: '5', reps: '12' }), { score: { value: 5, reps: 12 } });
  assert.deepEqual(readScoreDraft('rounds', { rounds: '0', reps: '18' }), { score: { value: 0, reps: 18 } }, 'zero rounds with extra reps');
  assert.deepEqual(readScoreDraft('rounds', { rounds: '7', reps: '' }), { score: { value: 7, reps: 0 } });
  assert.deepEqual(readScoreDraft('distance', { value: '' }), { score: null }, 'nothing typed');
});

test('what cannot be saved explains what to fix', () => {
  const invalid = [
    ['distance', { value: '5.5' }], ['distance', { value: '0' }], ['distance', { value: '1000000' }], ['distance', { value: 'abc' }],
    ['calories', { value: '-3' }], ['reps', { value: '10000' }], ['weight', { value: '0' }], ['weight', { value: '12abc' }],
    ['time', { min: '3', sec: '75' }], ['time', { min: '0', sec: '0' }], ['time', { min: 'a', sec: '' }],
    ['rounds', { rounds: '0', reps: '0' }], ['rounds', { rounds: '1000', reps: '' }], ['rounds', { rounds: '2.5', reps: '' }],
  ];
  for (const [type, draft] of invalid) {
    const read = readScoreDraft(type, draft);
    assert.equal(read.score, undefined, `${type} ${JSON.stringify(draft)}`);
    assert.match(read.error, /^Escribe /);
  }
});

test('every score read from a draft is accepted by the server and shown as the athlete typed it', () => {
  const cases = [
    ['distance', { value: '590' }, '590 m'], ['calories', { value: '42' }, '42 cal'], ['reps', { value: '150' }, '150 reps'],
    ['weight', { value: '92,5' }, '92.5 lb'], ['time', { min: '12', sec: '05' }, '12:05'],
    ['rounds', { rounds: '5', reps: '12' }, '5 rondas + 12 reps'], ['rounds', { rounds: '1', reps: '' }, '1 ronda'],
  ];
  for (const [type, draft, text] of cases) {
    const block = newId();
    const { score } = readScoreDraft(type, draft);
    const saved = normalizeResults({ items: {}, blocks: { [block]: score } }).blocks[block];
    assert.deepEqual(saved, score, type);
    assert.equal(formatScore(saved, type), text);
  }
});

test('saving the same result again changes nothing', () => {
  assert.ok(sameScore({ value: 5, reps: 0 }, { value: 5 }));
  assert.ok(sameScore(null, undefined));
  assert.ok(!sameScore({ value: 5, reps: 3 }, { value: 5, reps: 4 }));
  assert.ok(!sameScore(null, { value: 0, reps: 2 }));
});
