import assert from 'node:assert/strict';
import { test } from 'node:test';
import { OFFLINE_MESSAGE, fetchOrOffline, isNetworkError, requestErrorMessage } from '../src/lib/network-error.js';

test('network failures are recognised whatever the browser words them', () => {
  for (const text of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) {
    assert.equal(isNetworkError(new TypeError(text)), true);
  }
  assert.equal(isNetworkError(Object.assign(new Error(OFFLINE_MESSAGE), { offline: true })), true);
});

test('server errors, aborts and empty values are not network failures', () => {
  assert.equal(isNetworkError(new Error('Failed to fetch')), false);
  assert.equal(isNetworkError(new Error('La sesión ya no existe.')), false);
  assert.equal(isNetworkError(Object.assign(new Error('aborted'), { name: 'AbortError' })), false);
  assert.equal(isNetworkError(null), false);
});

test('network failures map to the Spanish offline message and server messages stay as they are', () => {
  assert.equal(requestErrorMessage(new TypeError('Failed to fetch')), OFFLINE_MESSAGE);
  assert.equal(requestErrorMessage(new Error('No tienes permiso.')), 'No tienes permiso.');
  assert.equal(requestErrorMessage(new Error('')), 'No se pudo completar la solicitud.');
  assert.ok(!/fetch/i.test(OFFLINE_MESSAGE));
});

test('fetchOrOffline turns a rejected fetch into the offline error and passes responses through', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new TypeError('Failed to fetch'); };
    await assert.rejects(fetchOrOffline('/api/x'), (error) => error.message === OFFLINE_MESSAGE && error.offline === true);
    const response = { ok: false, status: 400 };
    globalThis.fetch = async () => response;
    assert.equal(await fetchOrOffline('/api/x'), response);
    globalThis.fetch = async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }); };
    await assert.rejects(fetchOrOffline('/api/x'), (error) => error.name === 'AbortError');
  } finally { globalThis.fetch = original; }
});
