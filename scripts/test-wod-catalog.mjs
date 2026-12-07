// Real CrossFit / functional workouts written in the app's session format. Each entry checks that
// the day can be programmed and that its official score can be recorded and ranked. GAPS pins what
// still cannot be expressed, so lifting a limitation shows up here.
//   node --test scripts/test-wod-catalog.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexStats, sessionStats } from '../src/lib/coach-stats.js';
import { compareScores, formatScore, newBlock, newItem, normalizeContent, normalizeResults, resolveLoad } from '../src/lib/training.js';

const min = (minutes) => Math.round(minutes * 60_000);
const forTime = (cap) => ({ type: 'fortime', cap: min(cap) });
const amrap = (duration) => ({ type: 'amrap', duration: min(duration) });
const emom = (interval, rounds) => ({ type: 'emom', interval: min(interval), rounds });
const tabata = (rounds = 8) => ({ type: 'tabata', work: 20_000, rest: 10_000, rounds });

// "reps movement" per line; a weight in lb as [men, women].
const line = (reps, label, weight, patch = {}) => newItem({
  reps, label, ...(weight ? { load: { type: 'weight', value: weight[0], women: weight[1], base: null } } : {}), ...patch,
});
const move = (reps, movement, weight, patch = {}) => line(reps, '', weight, { movement, ...patch });
const percent = (value, movement, reps) => newItem({ movement, reps, log: true, load: { type: 'percent', value, base: { kind: 'pr', movement: null, rm: 1 } } });
const block = (title, score, items, patch = {}) => newBlock({ title, score, items, ...patch });

// Sample scores per type, written worst first so ranking has to reorder them.
const SAMPLES = {
  time: { scores: [{ value: 720 }, { value: 245 }], best: '4:05' },
  rounds: { scores: [{ value: 17, reps: 30 }, { value: 18, reps: 4 }, { value: 18, reps: 12 }], best: '18 rondas + 12 reps' },
  reps: { scores: [{ value: 180 }, { value: 241 }], best: '241 reps' },
  calories: { scores: [{ value: 38 }, { value: 52 }], best: '52 cal' },
  distance: { scores: [{ value: 930 }, { value: 1105 }], best: '1105 m' },
  weight: { scores: [{ value: 185 }, { value: 225 }], best: '225 lb' },
};

// since: 'before' = already worked; 'new' = needed a score type added for this catalog.
const WODS = [
  // The Girls
  ['Fran', 'before', block('Fran', 'time', [line('', 'Thruster', [95, 65]), line('', 'Pull-up')], { timer: forTime(10), ladder: [21, 15, 9] })],
  ['Grace', 'before', block('Grace', 'time', [move('30', 'Clean & Jerk', [135, 95])], { timer: forTime(10) })],
  ['Isabel', 'before', block('Isabel', 'time', [move('30', 'Snatch', [135, 95])], { timer: forTime(10) })],
  ['Helen', 'before', block('Helen', 'time', [line('400 m', 'Run'), line('21', 'KB swing', [53, 35]), line('12', 'Pull-up')], { timer: forTime(15), rounds: 3 })],
  ['Annie', 'before', block('Annie', 'time', [line('', 'Double-under'), line('', 'Sit-up')], { timer: forTime(15), ladder: [50, 40, 30, 20, 10] })],
  ['Karen', 'before', block('Karen', 'time', [line('150', 'Wall ball', [20, 14])], { timer: forTime(15) })],
  ['Nancy', 'before', block('Nancy', 'time', [line('400 m', 'Run'), move('15', 'Overhead Squat', [95, 65])], { timer: forTime(20), rounds: 5 })],
  ['Barbara', 'before', block('Barbara', 'time', [line('20', 'Pull-up'), line('30', 'Push-up'), line('40', 'Sit-up'), line('50', 'Air squat')], { rounds: 5, rest: min(3) })],
  ['Cindy', 'new', block('Cindy', 'rounds', [line('5', 'Pull-up'), line('10', 'Push-up'), line('15', 'Air squat')], { timer: amrap(20) })],
  ['Mary', 'new', block('Mary', 'rounds', [line('5', 'HSPU'), line('10', 'Pistol'), line('15', 'Pull-up')], { timer: amrap(20) })],
  ['Chelsea (EMOM 30)', 'new', block('Chelsea', 'rounds', [line('5', 'Pull-up'), line('10', 'Push-up'), line('15', 'Air squat')], { timer: emom(1, 30) })],
  ['Lynne', 'before', block('Lynne', 'reps', [line('máx', 'Bench press BW'), line('máx', 'Pull-up')], { rounds: 5 })],
  // Heroes
  ['Murph', 'before', block('Murph', 'time', [line('1 mile', 'Run'), line('100', 'Pull-up'), line('200', 'Push-up'), line('300', 'Air squat'), line('1 mile', 'Run')], { timer: forTime(60) })],
  ['DT', 'before', block('DT', 'time', [move('12', 'Deadlift', [155, 105]), move('9', 'Hang Power Clean', [155, 105]), move('6', 'Push Jerk', [155, 105])], { timer: forTime(15), rounds: 5 })],
  // Open
  ['Open 24.2 (AMRAP 20)', 'new', block('24.2', 'rounds', [line('300 m', 'Row'), move('10', 'Deadlift', [185, 125]), line('50', 'Double-under')], { timer: amrap(20) })],
  ['Open 14.4 (AMRAP, total reps)', 'before', block('14.4', 'reps', [line('60 cal', 'Row'), line('50', 'Toes-to-bar'), line('40', 'Wall ball', [20, 14]), move('30', 'Clean', [135, 95])], { timer: amrap(14) })],
  // Max effort on a monostructural machine
  ['Max calories 10:00 Bike', 'new', block('Bike', 'calories', [line('máx cal', 'Assault bike')], { timer: amrap(10) })],
  ['Max distance 12:00 Run', 'new', block('Run', 'distance', [line('máx m', 'Run')], { timer: amrap(12) })],
  ['Row 30:00 for meters', 'new', block('Row', 'distance', [line('máx m', 'Row')], { timer: amrap(30) })],
  ['Tabata Row, total meters', 'new', block('Tabata Row', 'distance', [line('máx m', 'Row')], { timer: tabata() })],
  ['Tabata Bike, total calories', 'new', block('Tabata Bike', 'calories', [line('máx cal', 'Bike')], { timer: tabata() })],
  ['Tabata Squat, total reps', 'before', block('Tabata Squat', 'reps', [line('máx', 'Air squat')], { timer: tabata() })],
  // EMOM, intervals, ladders
  ['EMOM 12 alternating cal / reps', 'new', block('EMOM', 'calories', [line('15/12 cal', 'Row'), line('10', 'Burpee')], { timer: emom(1, 12) })],
  ['Death by burpees', 'new', block('Death by', 'rounds', [line('+1', 'Burpee')], { timer: emom(1, 30) })],
  ['Every 3:00 × 4 at 50/60/70/75 %', 'before', block('Fuerza', 'none', [50, 60, 70, 75].map((value) => percent(value, 'Back Squat', '5')), { timer: emom(3, 4), notes: 'Una serie por intervalo' })],
  ['5 × 500 m Row, slowest split', 'before', block('Intervals', 'time', [line('500 m', 'Row')], { rounds: 5, rest: min(2) })],
  ['Ladder 10-9-…-1 for time', 'before', block('Ladder', 'time', [move('', 'Deadlift', [225, 155]), line('', 'Burpee')], { timer: forTime(20), ladder: [10, 9, 8, 7, 6, 5, 4, 3, 2, 1] })],
  // Load
  ['Heavy single Snatch', 'before', block('Snatch', 'weight', [newItem({ movement: 'Snatch', reps: '1', load: { type: 'max', value: null, base: null } })])],
  ['CrossFit Total', 'before', block('Total', 'weight', ['Back Squat', 'Strict Press', 'Deadlift'].map((name) => newItem({ movement: name, reps: '1', load: { type: 'max', value: null, base: null } })))],
  // Partner (one score typed by each partner)
  ['Partner AMRAP 20, you go I go', 'new', block('Parejas', 'rounds', [line('10 cal', 'Row'), line('10', 'Box jump')], { timer: amrap(20), notes: 'En parejas, uno trabaja y otro descansa' })],
];

for (const [name, , wod] of WODS) {
  test(`can be programmed and scored: ${name}`, () => {
    const content = normalizeContent({ blocks: [wod] });
    const [clean] = content.blocks;
    assert.equal(clean.score, wod.score);
    assert.deepEqual(clean.timer, wod.timer);
    assert.equal(clean.items.length, wod.items.length);
    if (clean.score === 'none') return;
    const sample = SAMPLES[clean.score];
    const athletes = sample.scores.map((_, at) => ({ id: `a${at}`, name: `Athlete ${at}`, groupIds: ['g'], since: '2026-01-01' }));
    const session = { id: 's', date: '2026-02-01', groupId: 'g', content };
    const logs = sample.scores.map((score, at) => ({ sessionId: 's', athleteId: `a${at}`, completedAt: null, results: normalizeResults({ blocks: { [clean.id]: score } }) }));
    const { metrics } = sessionStats(indexStats({ sessions: [session], logs }), session, athletes);
    assert.equal(formatScore(metrics[0].best, clean.score), sample.best);
  });
}

test('rising percentages resolve to each set\'s own weight', () => {
  const [, , wod] = WODS.find(([name]) => name.startsWith('Every 3:00'));
  const weights = normalizeContent({ blocks: [wod] }).blocks[0].items.map((item) => resolveLoad(item, null, () => 200).weight);
  assert.deepEqual(weights, [100, 120, 140, 150]);
});

test('rounds + reps: zero rounds counts, zero of both does not, and old scores stay valid', () => {
  const id = newBlock().id;
  const clean = (score) => normalizeResults({ blocks: { [id]: score } }).blocks[id];
  assert.deepEqual(clean({ value: 0, reps: 12 }), { value: 0, reps: 12 });
  assert.deepEqual(clean({ value: 5, reps: 0 }), { value: 5, reps: 0 });
  assert.deepEqual(clean({ value: 150 }), { value: 150 });
  for (const bad of [{ value: 0, reps: 0 }, { value: 0 }, { value: -1, reps: 3 }, { value: 1, reps: -1 }, { value: 1, reps: 'x' }]) assert.throws(() => clean(bad));
  assert.equal(formatScore({ value: 1, reps: 0 }, 'rounds'), '1 ronda');
  assert.ok(compareScores({ value: 3, reps: 0 }, { value: 2, reps: 99 }, 'rounds') < 0);
});

test('rounds + reps shows a median instead of an average', () => {
  const wod = block('Cindy', 'rounds', [line('5', 'Pull-up')]);
  const session = { id: 's', date: '2026-02-01', groupId: 'g', content: normalizeContent({ blocks: [wod] }) };
  const athletes = [1, 2, 3].map((n) => ({ id: `a${n}`, name: `A${n}`, groupIds: ['g'], since: '2026-01-01' }));
  const logs = athletes.map((athlete, at) => ({ sessionId: 's', athleteId: athlete.id, results: { items: {}, blocks: { [wod.id]: { value: at + 1, reps: 2 } } } }));
  const [metric] = sessionStats(indexStats({ sessions: [session], logs }), session, athletes).metrics;
  assert.equal(metric.average, null);
  assert.equal(metric.median.value, 2);
});

// Still not possible: the closest the format allows, and what gets lost.
const id = () => newBlock().id;
test('gap: a capped For Time holds a time or reps, never "did not finish, N reps"', () => {
  const key = id();
  assert.deepEqual(normalizeResults({ blocks: { [key]: { value: 600, capped: true } } }).blocks[key], { value: 600 });
});
test('gap: one score per block (no tie-break, per-interval or per-station scores)', () => {
  const key = id();
  assert.deepEqual(normalizeResults({ blocks: { [key]: { value: 241, tiebreak: 512, intervals: [12, 11, 10] } } }).blocks[key], { value: 241 });
});
test('gap: a line records weight and reps only, not calories, meters or time', () => {
  assert.deepEqual(normalizeResults({ items: { [id()]: { calories: 20, distance: 500, time: 95 } } }).items, {});
});
test('gap: a team cannot share one result', () => {
  assert.equal('team' in normalizeContent({ blocks: [{ ...block('Team', 'reps', []), team: 3 }] }).blocks[0], false);
});
test('gap: a clock has at most 50 rounds, so an EMOM 60 is cut short', () => {
  assert.equal(normalizeContent({ blocks: [block('EMOM 60', 'reps', [], { timer: emom(1, 60) })] }).blocks[0].timer.rounds, 50);
});
test('gap: a clock cannot repeat with rest between sets (3 × AMRAP 3:00, Fight Gone Bad)', () => {
  const [clean] = normalizeContent({ blocks: [block('FGB', 'reps', [], { timer: { ...amrap(5), sets: 3, rest: min(1) } })] }).blocks;
  assert.deepEqual(clean.timer, amrap(5));
});
