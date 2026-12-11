// IndexedDB repo. Same interface as js/repo-memory.js.
// Stores: tags/tasks keyed by id, overrides/days keyed by date, meta by key.
const STORES = { tags: 'id', tasks: 'id', overrides: 'date', days: 'date', meta: 'key' };
const NAMES = Object.keys(STORES);

const asPromise = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const txDone = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });

function openDb(name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      for (const [store, keyPath] of Object.entries(STORES)) req.result.createObjectStore(store, { keyPath });
    };
    req.onsuccess = () => {
      const db = req.result;
      // Let a deleteDatabase or future upgrade from another tab proceed.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function openIdbRepo(name = 'daily-tasks') {
  let db = await openDb(name);

  // If the connection was closed (versionchange, or iOS dropping it after a long suspend),
  // db.transaction throws InvalidStateError. Reopen once and retry.
  async function withDb(op) {
    try {
      return await op(db);
    } catch (e) {
      if (e?.name !== 'InvalidStateError') throw e;
      db = await openDb(name);
      return op(db);
    }
  }

  return {
    getAll: (store) => withDb((d) => asPromise(d.transaction(store, 'readonly').objectStore(store).getAll())),
    put: (store, value) => withDb(async (d) => {
      const tx = d.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      await txDone(tx);
    }),
    remove: (store, key) => withDb(async (d) => {
      const tx = d.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      await txDone(tx);
    }),
    replaceAll: (src) => withDb(async (d) => {
      const tx = d.transaction(NAMES, 'readwrite');
      const done = txDone(tx);
      try {
        for (const store of NAMES) {
          const os = tx.objectStore(store);
          os.clear();
          const records = store === 'meta' ? (src.meta ? [src.meta] : []) : (src[store] ?? []);
          for (const r of records) os.put(r);
        }
      } catch (e) {
        try { tx.abort(); } catch {}
        done.catch(() => {});
        throw e;
      }
      await done;
    }),
    close: () => db.close(),
  };
}
