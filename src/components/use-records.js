'use client';

import { useCallback } from 'react';
import { DEMO_RECORDS } from '../lib/catalog';
import { fetchOrOffline } from '../lib/network-error';
import { cacheKey, useCachedList } from './hooks';

async function send(url, body, method = body ? 'POST' : 'GET') {
  const response = await fetchOrOffline(url, body
    ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : { method, cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'No se pudo completar la solicitud.');
  return data;
}

// Demo records stay in memory with ids of their own; live ones go through the server-verified session.
let demoCount = 0;
const demoId = () => `demo-${++demoCount}`;
const demoApi = {
  getRecords: async () => DEMO_RECORDS.map((record) => ({ ...record, id: demoId() })),
  addRecord: async (record) => ({ ...record, id: demoId() }),
  addRecords: async (records) => records.map((record) => ({ ...record, id: demoId() })),
  updateRecord: async (id, record) => ({ ...record, id }),
  deleteRecord: async () => {},
};
const recordUrl = (id) => `/api/records/${encodeURIComponent(id)}`;
const liveApi = {
  getRecords: async () => (await send('/api/records')).records,
  addRecord: async (record) => (await send('/api/records', record)).record,
  addRecords: async (records) => (await send('/api/records/bulk', { records })).records,
  updateRecord: async (id, record) => (await send(recordUrl(id), record, 'PATCH')).record,
  deleteRecord: async (id) => { await send(recordUrl(id), null, 'DELETE'); },
};

/**
 * Live records open from the copy kept on the device for `scope` and refresh in the background;
 * while `wait` is true only the device copy is shown.
 */
export default function useRecords(hasBackend, scope, wait = false) {
  const api = hasBackend ? liveApi : demoApi;
  const list = useCachedList(api.getRecords, hasBackend ? cacheKey('records', scope) : null, {
    wait, failMessage: 'No se pudieron cargar tus registros. Comprueba tu conexión.',
  });
  const { update } = list;

  const addRecord = useCallback(async (record) => {
    const saved = await api.addRecord(record);
    update((current) => [...(current ?? []), saved]);
    return saved;
  }, [api, update]);

  const addRecords = useCallback(async (records) => {
    const saved = await api.addRecords(records);
    update((current) => [...(current ?? []), ...saved]);
    return saved;
  }, [api, update]);

  // Records kept on the device before ids were sent have none; they can be changed once the list refreshes.
  const updateRecord = useCallback(async (id, record) => {
    const saved = await api.updateRecord(id, record);
    update((current) => (current ?? []).map((item) => (item.id === id ? saved : item)));
    return saved;
  }, [api, update]);

  const deleteRecord = useCallback(async (id) => {
    await api.deleteRecord(id);
    update((current) => (current ?? []).filter((item) => item.id !== id));
  }, [api, update]);

  return {
    records: list.items ?? [], loading: list.loading, error: list.error, stale: list.stale, synced: list.synced,
    reload: list.reload, addRecord, addRecords, updateRecord, deleteRecord,
  };
}
