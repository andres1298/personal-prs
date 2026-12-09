import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { SourceTextModule, SyntheticModule } from 'node:vm';

const coachId = '11111111-1111-4111-8111-111111111111';
const otherCoachId = '33333333-3333-4333-8333-333333333333';
const anaId = '22222222-2222-4222-8222-222222222222';
const benId = '44444444-4444-4444-8444-444444444444';

class CoachingError extends Error { constructor(code) { super(code); this.code = code; } }

async function link(path, dependencies) {
  const module = new SourceTextModule(await readFile(new URL(path, import.meta.url), 'utf8'));
  await module.link((specifier) => {
    const exports = dependencies[specifier];
    if (!exports) throw new Error(`Unexpected dependency: ${specifier}`);
    return new SyntheticModule(Object.keys(exports), function () {
      for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
    });
  });
  await module.evaluate();
  return module.namespace;
}

// A tiny in-memory stand-in for the three tables these services touch. Deleting a session cascades
// to its logs and comments, as the schema does.
function fakeDatabase() {
  const data = {
    sessions: [{ id: 's1', coachId }, { id: 's2', coachId }],
    logs: [
      { sessionId: 's1', athleteId: anaId }, { sessionId: 's1', athleteId: benId }, { sessionId: 's1', athleteId: coachId },
      { sessionId: 's2', athleteId: coachId },
    ],
    comments: [{ sessionId: 's1', athleteId: anaId, body: 'Felt heavy' }, { sessionId: 's1', athleteId: benId, body: 'Done' }],
  };
  const matches = (row, where) => Object.entries(where).every(([key, value]) => (value && typeof value === 'object' && 'not' in value ? row[key] !== value.not : row[key] === value));
  const client = {
    trainingSession: {
      findFirst: async ({ where }) => data.sessions.find((row) => matches(row, where)) ?? null,
      delete: async ({ where }) => {
        data.sessions = data.sessions.filter((row) => row.id !== where.id);
        data.logs = data.logs.filter((row) => row.sessionId !== where.id);
        data.comments = data.comments.filter((row) => row.sessionId !== where.id);
      },
    },
    sessionLog: {
      count: async ({ where }) => data.logs.filter((row) => matches(row, where)).length,
      deleteMany: async ({ where }) => {
        const gone = data.logs.filter((row) => matches(row, where));
        data.logs = data.logs.filter((row) => !gone.includes(row));
        return { count: gone.length };
      },
    },
    $transaction: async (work) => work(client),
  };
  return { data, client };
}

async function services(client) {
  const requireId = (value) => { if (typeof value !== 'string' || !value) throw new CoachingError('invalid_input'); return value; };
  return link('../src/lib/server/training.js', {
    'server-only': {},
    './prisma.js': { getPrisma: () => client },
    './coaching.js': { activeCoachIds: async () => [], assertCoachOf: async () => {}, CoachingError, requireId },
    './movements.js': { equipmentLookup: async () => () => undefined },
    '../training.js': {
      allItems: () => [], checkLineEquipment() {}, checkLoggedWeights() {}, emptyResults: () => ({ items: {}, blocks: {} }), isDate: () => true,
      LIMITS: { comment: 2000 }, normalizeContent: (value) => value, normalizeResults: (value) => value,
    },
  });
}

const code = (expected) => (error) => error?.code === expected;

test('an athlete deletes only their own log and keeps their comments', async () => {
  const { data, client } = fakeDatabase();
  const { deleteLog } = await services(client);
  await deleteLog(anaId, 's1');
  assert.deepEqual(data.logs.filter((row) => row.sessionId === 's1').map((row) => row.athleteId), [benId, coachId]);
  assert.equal(data.comments.length, 2);
  assert.ok(data.sessions.some((row) => row.id === 's1'));
});

test('deleting a log that is not yours or does not exist is not found', async () => {
  const { data, client } = fakeDatabase();
  const { deleteLog } = await services(client);
  await assert.rejects(deleteLog(anaId, 's2'), code('not_found'));
  await assert.rejects(deleteLog(anaId, 'missing'), code('not_found'));
  await deleteLog(anaId, 's1');
  await assert.rejects(deleteLog(anaId, 's1'), code('not_found'));
  assert.equal(data.logs.length, 3);
});

test('a session athletes logged needs an explicit confirmation to be deleted', async () => {
  const { data, client } = fakeDatabase();
  const { deleteSession } = await services(client);
  await assert.rejects(deleteSession(coachId, 's1'), code('has_logs'));
  await assert.rejects(deleteSession(coachId, 's1', {}), code('has_logs'));
  for (const confirmLogs of ['true', 1, 'yes']) await assert.rejects(deleteSession(coachId, 's1', { confirmLogs }), code('has_logs'));
  assert.equal(data.sessions.length, 2);
  await deleteSession(coachId, 's1', { confirmLogs: true });
  assert.deepEqual(data.sessions.map((row) => row.id), ['s2']);
  assert.deepEqual([data.logs.filter((row) => row.sessionId === 's1').length, data.comments.length], [0, 0]);
});

test('only the coach who owns the session can delete it, confirmed or not', async () => {
  const { data, client } = fakeDatabase();
  const { deleteSession } = await services(client);
  await assert.rejects(deleteSession(otherCoachId, 's1', { confirmLogs: true }), code('not_found'));
  await assert.rejects(deleteSession(anaId, 's1', { confirmLogs: true }), code('not_found'));
  await assert.rejects(deleteSession(coachId, 'missing', { confirmLogs: true }), code('not_found'));
  assert.equal(data.sessions.length, 2);
});

test("the coach's own log does not need confirming", async () => {
  const { data, client } = fakeDatabase();
  const { deleteSession } = await services(client);
  await deleteSession(coachId, 's2');
  assert.deepEqual(data.sessions.map((row) => row.id), ['s1']);
  assert.equal(data.logs.filter((row) => row.sessionId === 's2').length, 0);
});
