import { test } from 'node:test';
import assert from 'node:assert/strict';

// Minimal DOM/browser stubs so js/ui/settings.js can run in Node.
const anchors = [];
globalThis.document = {
  createElement: () => {
    const el = { style: {}, setAttribute(k, v) { this[k] = v; }, addEventListener() {}, append() {}, remove() {}, click() { anchors.push(this.download); } };
    return el;
  },
  body: { append() {} },
};
URL.createObjectURL = () => 'blob:x';
URL.revokeObjectURL = () => {};
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => realSetTimeout(fn, ms, ...a).unref(); // keep the 10s URL-revoke timer from holding the test process open
const { runBackup } = await import('../js/ui/settings.js');

function fakeStore() {
  return { marked: 0, exportData: () => ({ tags: [], tasks: [], overrides: [], days: [], meta: {} }), async markBackedUp() { this.marked++; } };
}
function setNav(nav) { Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true }); }

test('share success marks the backup', async () => {
  let args;
  setNav({ canShare: () => true, share: async (a) => { args = a; } });
  const store = fakeStore();
  assert.equal(await runBackup(store), true);
  assert.equal(store.marked, 1);
  assert.equal(args.title, 'Daily Tasks backup');
  assert.match(args.files[0].name, /^daily-tasks-backup-\d{4}-\d\d-\d\d\.json$/);
});

test('AbortError records nothing and does not download', async () => {
  anchors.length = 0;
  setNav({ canShare: () => true, share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } });
  const store = fakeStore();
  assert.equal(await runBackup(store), false);
  assert.equal(store.marked, 0);
  assert.equal(anchors.length, 0);
});

test('other share errors fall back to download and record', async () => {
  anchors.length = 0;
  setNav({ canShare: () => true, share: async () => { throw new Error('boom'); } });
  const store = fakeStore();
  assert.equal(await runBackup(store), true);
  assert.equal(store.marked, 1);
  assert.equal(anchors.length, 1);
});

test('a concurrent second call returns false without sharing again', async () => {
  let calls = 0;
  let release;
  setNav({ canShare: () => true, share: () => { calls++; return new Promise((r) => { release = r; }); } });
  const store = fakeStore();
  const first = runBackup(store);
  assert.equal(await runBackup(store), false);
  assert.equal(calls, 1);
  release();
  assert.equal(await first, true);
  assert.equal(store.marked, 1);
});
