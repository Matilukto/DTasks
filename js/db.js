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

export async function openIdbRepo(name = 'daily-tasks') {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      for (const [store, keyPath] of Object.entries(STORES)) req.result.createObjectStore(store, { keyPath });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  // Let a deleteDatabase or future upgrade from another tab proceed.
  db.onversionchange = () => db.close();

  return {
    async getAll(store) {
      return asPromise(db.transaction(store, 'readonly').objectStore(store).getAll());
    },
    async put(store, value) {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value);
      await txDone(tx);
    },
    async remove(store, key) {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      await txDone(tx);
    },
    async replaceAll(src) {
      const tx = db.transaction(NAMES, 'readwrite');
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
    },
    close: () => db.close(),
  };
}
