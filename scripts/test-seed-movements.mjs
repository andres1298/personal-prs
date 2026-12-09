// seedMovements must run as an interactive transaction with timeouts suited to a remote database.
//   node --test scripts/test-seed-movements.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { movementCatalog, seedMovements, seedTransactionOptions } from '../prisma/catalog.mjs';

test('seeds every movement by id inside one interactive transaction with explicit timeouts', async () => {
  const upserts = [];
  let options;
  const tx = { movement: { upsert: async (args) => { upserts.push(args); } } };
  const prisma = { $transaction: async (callback, opts) => { options = opts; assert.equal(typeof callback, 'function'); return callback(tx); } };
  await seedMovements(prisma);
  assert.equal(upserts.length, movementCatalog.length);
  assert.deepEqual(upserts[0], { where: { id: movementCatalog[0].id }, create: movementCatalog[0], update: movementCatalog[0] });
  assert.equal(new Set(upserts.map((u) => u.where.id)).size, movementCatalog.length);
  assert.deepEqual(options, seedTransactionOptions);
  assert.ok(options.timeout > 5_000 && options.maxWait >= 10_000);
});
