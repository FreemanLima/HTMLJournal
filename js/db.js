// Tiny promise wrapper around IndexedDB.
// Stores: journals, spreads, assets, settings, fonts (all keyed by `id`).

const DB_NAME = 'htmljournal';
const DB_VERSION = 2;
export const STORES = ['journals', 'spreads', 'assets', 'settings', 'fonts'];

let dbPromise;

export function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Database is open in another tab with an older version.'));
    });
  }
  return dbPromise;
}

function wrap(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

export async function get(store, id) {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).get(id));
}

export async function getAll(store) {
  const db = await openDB();
  return wrap(db.transaction(store).objectStore(store).getAll());
}

export async function put(store, value) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(value);
  return done(tx);
}

export async function del(store, id) {
  const db = await openDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(id);
  return done(tx);
}

/**
 * Apply a list of record changes atomically.
 * Each change: { store, key, before, after }. `which` picks 'before' or 'after';
 * a null/undefined value means the record should not exist.
 */
export async function applyChanges(changes, which) {
  const db = await openDB();
  const stores = [...new Set(changes.map(c => c.store))];
  const tx = db.transaction(stores, 'readwrite');
  const finished = done(tx);
  try {
    for (const c of changes) {
      const value = c[which];
      const os = tx.objectStore(c.store);
      if (value == null) os.delete(c.key);
      else os.put(value);
    }
  } catch (err) {
    finished.catch(() => {});
    tx.abort();                 // all or nothing
    throw err;
  }
  return finished;
}

/** Ask the browser not to evict our data (Firefox shows an "Allow" prompt). */
let persistAsked = false;
export async function requestPersistence() {
  if (persistAsked || !navigator.storage?.persist) return;
  persistAsked = true;
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* not fatal */ }
}
