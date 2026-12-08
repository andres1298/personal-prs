import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { SourceTextModule, SyntheticModule } from 'node:vm';
import { hasSameOrigin } from '../src/lib/server/access-policy.js';

const source = await readFile(new URL('../src/app/api/records/[id]/route.js', import.meta.url), 'utf8');
const ownerId = '11111111-1111-4111-8111-111111111111';
const recordId = '33333333-3333-4333-8333-333333333333';
const foreignId = '44444444-4444-4444-8444-444444444444';
const origin = 'https://app.example.test';
const validRecord = { move: 'Clean & Jerk', value: 190, date: '2026-10-04', rm: 1, notes: 'Fixed' };

// The real route over a fake session and a fake store where only `recordId` belongs to the owner.
async function routes(access, failure) {
  const calls = [];
  class RecordInputError extends Error {}
  class RecordNotFoundError extends Error {}
  const own = (userId, id) => {
    if (userId !== ownerId || id !== recordId) throw new RecordNotFoundError('Private diagnostic');
  };
  const dependencies = {
    'next/server': { NextResponse: { json: (body, options) => Response.json(body, options) } },
    '../../../../lib/server/auth': { getAccess: async () => access, hasSameOrigin },
    '../../../../lib/server/records': {
      RecordInputError,
      RecordNotFoundError,
      updateRecord: async (userId, id, input) => {
        calls.push(['update', userId, id, input]);
        own(userId, id);
        if (failure === 'input') throw new RecordInputError('Private diagnostic');
        if (failure === 'database') throw new Error('Private database diagnostic');
        return { id, ...input };
      },
      deleteRecord: async (userId, id) => {
        calls.push(['delete', userId, id]);
        own(userId, id);
        if (failure === 'database') throw new Error('Private database diagnostic');
      },
      toLegacyRecord: (record) => record,
    },
  };
  const module = new SourceTextModule(source);
  await module.link((specifier) => {
    const exports = dependencies[specifier];
    if (!exports) throw new Error(`Unexpected dependency: ${specifier}`);
    return new SyntheticModule(Object.keys(exports), function () {
      for (const [name, value] of Object.entries(exports)) this.setExport(name, value);
    });
  });
  await module.evaluate();
  return { handlers: module.namespace, calls };
}

const params = (id = recordId) => ({ params: Promise.resolve({ id }) });
const request = (method, body, requestOrigin = origin) => new Request(`${origin}/api/records/${recordId}`, {
  method, headers: { origin: requestOrigin, 'Content-Type': 'application/json' },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

test('anonymous, unapproved and cross-origin requests never reach persistence', async () => {
  for (const [access, status] of [[{ user: null, authorized: false }, 401], [{ user: { id: ownerId }, authorized: false }, 403]]) {
    const { handlers, calls } = await routes(access);
    assert.equal((await handlers.PATCH(request('PATCH', validRecord), params())).status, status);
    assert.equal((await handlers.DELETE(request('DELETE'), params())).status, status);
    assert.deepEqual(calls, []);
  }
  const { handlers, calls } = await routes({ user: { id: ownerId }, authorized: true });
  assert.equal((await handlers.PATCH(request('PATCH', validRecord, 'https://other.example.test'), params())).status, 403);
  assert.equal((await handlers.DELETE(request('DELETE', undefined, 'https://other.example.test'), params())).status, 403);
  assert.deepEqual(calls, []);
});

test('the owner edits and deletes with the verified server identity', async () => {
  const { handlers, calls } = await routes({ user: { id: ownerId }, authorized: true });
  const updated = await handlers.PATCH(request('PATCH', validRecord), params());
  assert.equal(updated.status, 200);
  assert.equal(updated.headers.get('Cache-Control'), 'private, no-store');
  assert.equal((await updated.json()).record.id, recordId);
  const deleted = await handlers.DELETE(request('DELETE'), params());
  assert.deepEqual([deleted.status, await deleted.json()], [200, { deleted: true }]);
  assert.deepEqual(calls, [
    ['update', ownerId, recordId, { movementName: 'Clean & Jerk', value: 190, performedOn: '2026-10-04', repetitionMax: 1, notes: 'Fixed' }],
    ['delete', ownerId, recordId],
  ]);
});

test("another member's record or an unknown id answers 404 without diagnostics", async () => {
  const { handlers } = await routes({ user: { id: ownerId }, authorized: true });
  for (const id of [foreignId, 'not-a-uuid']) {
    for (const response of [await handlers.PATCH(request('PATCH', validRecord), params(id)), await handlers.DELETE(request('DELETE'), params(id))]) {
      assert.equal(response.status, 404);
      assert.doesNotMatch(await response.text(), /Private/);
    }
  }
});

test('owner injection and invalid payloads do not write', async () => {
  const { handlers, calls } = await routes({ user: { id: ownerId }, authorized: true });
  for (const record of [null, [], { ...validRecord, profileId: ownerId }, { ...validRecord, id: foreignId },
    { ...validRecord, value: '190' }, { ...validRecord, notes: 'x'.repeat(5001) }]) {
    assert.equal((await handlers.PATCH(request('PATCH', record), params())).status, 400);
  }
  assert.deepEqual(calls, []);
});

test('validation and database failures do not disclose private diagnostics', async () => {
  for (const [failure, status] of [['input', 400], ['database', 503]]) {
    const { handlers } = await routes({ user: { id: ownerId }, authorized: true }, failure);
    const response = await handlers.PATCH(request('PATCH', validRecord), params());
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /Private/);
  }
});
