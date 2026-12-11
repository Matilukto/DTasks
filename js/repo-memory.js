// In-memory repo, used by tests. Same interface as the IndexedDB repo.
// Stores: tags/tasks keyed by id, overrides/days keyed by date, meta keyed by key.
// `meta` is a single record ({key: 'meta', ...}) in replaceAll's argument.
const KEYS = { tags: 'id', tasks: 'id', overrides: 'date', days: 'date', meta: 'key' };
const copy = (v) => structuredClone(v);

export function createMemoryRepo(initial = {}) {
  const data = {};
  for (const name of Object.keys(KEYS)) data[name] = new Map();
  const fill = (name, records) => {
    for (const r of records ?? []) data[name].set(r[KEYS[name]], copy(r));
  };
  const fillAll = (src) => {
    for (const name of Object.keys(KEYS)) {
      fill(name, name === 'meta' ? (src.meta ? [src.meta] : []) : src[name]);
    }
  };
  fillAll(initial);

  return {
    async getAll(store) {
      return [...data[store].values()].map(copy);
    },
    async put(store, value) {
      data[store].set(value[KEYS[store]], copy(value));
    },
    async remove(store, key) {
      data[store].delete(key);
    },
    async replaceAll(src) {
      const staged = copy(src);
      for (const name of Object.keys(KEYS)) data[name].clear();
      fillAll(staged);
    },
  };
}
