// IndexedDB storage: groups, counters, history (one row per change), meta (settings).
const DB_NAME = 'counter-db';
const DB_VERSION = 1;
const DATA_STORES = ['groups', 'counters', 'history'];
let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      db.createObjectStore('groups', { keyPath: 'id' });
      db.createObjectStore('counters', { keyPath: 'id' }).createIndex('groupId', 'groupId');
      db.createObjectStore('history', { keyPath: 'id', autoIncrement: true }).createIndex('counterId', 'counterId');
      db.createObjectStore('meta', { keyPath: 'key' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbPromise;
}

const done = t => new Promise((resolve, reject) => {
  t.oncomplete = () => resolve();
  t.onerror = t.onabort = () => reject(t.error);
});
const request = r => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

export async function getAll(store) {
  const db = await openDB();
  return request(db.transaction(store).objectStore(store).getAll());
}

export async function put(store, value) {
  const db = await openDB();
  const t = db.transaction(store, 'readwrite');
  t.objectStore(store).put(value);
  return done(t);
}

export async function putMany(store, values) {
  const db = await openDB();
  const t = db.transaction(store, 'readwrite');
  const s = t.objectStore(store);
  values.forEach(v => s.put(v));
  return done(t);
}

export async function remove(store, key) {
  const db = await openDB();
  const t = db.transaction(store, 'readwrite');
  t.objectStore(store).delete(key);
  return done(t);
}

export async function addHistory(entry) {
  const db = await openDB();
  const t = db.transaction('history', 'readwrite');
  const r = t.objectStore('history').add(entry);
  await done(t);
  return r.result;
}

export async function addHistoryMany(entries) {
  if (!entries.length) return;
  const db = await openDB();
  const t = db.transaction('history', 'readwrite');
  const s = t.objectStore('history');
  entries.forEach(e => s.add(e));
  return done(t);
}

export async function historyFor(counterId) {
  const db = await openDB();
  return request(db.transaction('history').objectStore('history').index('counterId').getAll(counterId));
}

function deleteHistoryIn(t, counterIds) {
  const idx = t.objectStore('history').index('counterId');
  counterIds.forEach(id => {
    idx.openKeyCursor(IDBKeyRange.only(id)).onsuccess = e => {
      const cur = e.target.result;
      if (cur) { t.objectStore('history').delete(cur.primaryKey); cur.continue(); }
    };
  });
}

export async function clearHistory(counterIds) {
  const db = await openDB();
  const t = db.transaction('history', 'readwrite');
  deleteHistoryIn(t, counterIds);
  return done(t);
}

export async function deleteCounters(ids) {
  const db = await openDB();
  const t = db.transaction(['counters', 'history'], 'readwrite');
  ids.forEach(id => t.objectStore('counters').delete(id));
  deleteHistoryIn(t, ids);
  return done(t);
}

export async function clearData() {
  const db = await openDB();
  const t = db.transaction(DATA_STORES, 'readwrite');
  DATA_STORES.forEach(s => t.objectStore(s).clear());
  return done(t);
}

export async function exportData() {
  const [groups, counters, history] = await Promise.all(DATA_STORES.map(getAll));
  return { groups, counters, history };
}

export async function replaceData({ groups, counters, history }) {
  const db = await openDB();
  const t = db.transaction(DATA_STORES, 'readwrite');
  DATA_STORES.forEach(s => t.objectStore(s).clear());
  groups.forEach(v => t.objectStore('groups').put(v));
  counters.forEach(v => t.objectStore('counters').put(v));
  history.forEach(v => t.objectStore('history').put(v));
  return done(t);
}

export async function getMeta() {
  const rows = await getAll('meta');
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

export function setMeta(key, value) {
  return put('meta', { key, value });
}
