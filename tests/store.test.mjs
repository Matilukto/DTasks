import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../js/store.js';
import { createMemoryRepo } from '../js/repo-memory.js';

const ALL = [0, 1, 2, 3, 4, 5, 6];
let now;
const clock = () => now;
async function fresh(repo = createMemoryRepo()) {
  const store = createStore(repo, clock);
  await store.load();
  return { store, repo };
}
const titles = (items) => items.map((i) => i.title);

test.beforeEach(() => {
  now = new Date(2026, 11, 14, 9);
});

test('first open creates only today', async () => {
  const { store } = await fresh();
  assert.deepEqual([...store.state.days.keys()], ['2026-12-14']);
});

test('fills every missing day once after a gap across new year', async () => {
  now = new Date(2026, 11, 30, 9);
  const { store } = await fresh();
  const t = await store.saveTask({ title: 'A', weekdays: ALL });
  await store.toggleDone('2026-12-30', t.id);
  now = new Date(2027, 0, 3, 10);
  await store.ensureDays();
  assert.deepEqual([...store.state.days.keys()].sort(), [
    '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
  ]);
  for (const d of ['2026-12-31', '2027-01-01', '2027-01-02']) {
    const items = store.state.days.get(d).items;
    assert.equal(items.length, 1);
    assert.equal(items[0].done, false);
  }
  assert.equal(store.state.days.get('2026-12-30').items[0].done, true);
  await store.ensureDays();
  assert.equal(store.state.days.size, 5);
});

test('rolls over when clock passes 3am', async () => {
  const { store } = await fresh();
  now = new Date(2026, 11, 15, 2, 30);
  assert.equal(store.todayKey(), '2026-12-14');
  now = new Date(2026, 11, 15, 3, 5);
  await store.ensureDays();
  assert.equal(store.state.days.has('2026-12-15'), true);
});

test('clock going back only keeps today existing', async () => {
  const { store } = await fresh();
  now = new Date(2026, 11, 12, 9);
  await store.ensureDays();
  assert.equal(store.state.days.has('2026-12-12'), true);
  assert.equal(store.state.days.size, 2);
});

test('editing daily list midday keeps ticks and leaves past days alone', async () => {
  now = new Date(2026, 11, 13, 9);
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  const b = await store.saveTask({ title: 'B', weekdays: ALL });
  now = new Date(2026, 11, 14, 9);
  await store.ensureDays();
  await store.toggleDone('2026-12-14', a.id);
  await store.toggleDone('2026-12-14', b.id);
  await store.saveTask({ title: 'C', weekdays: ALL });
  await store.saveTask({ id: b.id, title: 'B2', weekdays: ALL });
  await store.deleteTask(a.id);
  const today = store.itemsFor('2026-12-14');
  assert.deepEqual(today.map((i) => [i.title, i.done]), [['B2', true], ['C', false]]);
  assert.deepEqual(titles(store.itemsFor('2026-12-13')), ['A', 'B']);
});

test('custom day: skip, rename, add, back to original', async () => {
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  const b = await store.saveTask({ title: 'B', weekdays: ALL });
  await store.skipForDay('2026-12-17', a.id, true);
  await store.renameForDay('2026-12-17', b.id, 'B*');
  await store.addForDay('2026-12-17', { title: 'Doctor 10am' });
  assert.deepEqual(titles(store.itemsFor('2026-12-17')), ['B*', 'Doctor 10am']);
  assert.deepEqual(store.customDates(), [{ date: '2026-12-17', changes: 3 }]);
  await store.clearOverride('2026-12-17');
  assert.deepEqual(titles(store.itemsFor('2026-12-17')), ['A', 'B']);
  assert.deepEqual(store.customDates(), []);
});

test('an override with zero changes is deleted', async () => {
  const { store, repo } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  await store.skipForDay('2026-12-17', a.id, true);
  await store.skipForDay('2026-12-17', a.id, false);
  assert.equal(store.state.overrides.size, 0);
  assert.deepEqual(await repo.getAll('overrides'), []);
});

test('custom changes for today update today and keep ticks', async () => {
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  await store.saveTask({ title: 'B', weekdays: ALL });
  await store.toggleDone('2026-12-14', a.id);
  await store.addForDay('2026-12-14', { title: 'Meeting 2pm' });
  const items = store.itemsFor('2026-12-14');
  assert.equal(items.length, 3);
  assert.equal(items.find((i) => i.id === a.id).done, true);
});

test('daily task added later appears on a planned custom day', async () => {
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  await store.skipForDay('2026-12-17', a.id, true);
  const d = await store.saveTask({ title: 'D', weekdays: ALL });
  assert.ok(store.itemsFor('2026-12-17').some((i) => i.id === d.id));
});

test('past days: tick and rename, but not plan', async () => {
  now = new Date(2026, 11, 13, 9);
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  now = new Date(2026, 11, 14, 9);
  await store.ensureDays();
  await store.toggleDone('2026-12-13', a.id);
  assert.equal(store.itemsFor('2026-12-13')[0].done, true);
  await store.renamePastItem('2026-12-13', a.id, 'A old');
  assert.equal(store.itemsFor('2026-12-13')[0].title, 'A old');
  assert.equal(store.itemsFor('2026-12-14')[0].title, 'A');
  await assert.rejects(store.skipForDay('2026-12-13', a.id, true), /Past days cannot be planned/);
  await assert.rejects(store.toggleDone('2026-12-20', a.id), /Cannot tick a future day/);
});

test('tags: rename shows on today, delete clears tasks but not past', async () => {
  now = new Date(2026, 11, 13, 9);
  const { store } = await fresh();
  const tag = await store.saveTag({ name: 'Health' });
  const a = await store.saveTask({ title: 'A', weekdays: ALL, tagId: tag.id });
  now = new Date(2026, 11, 14, 9);
  await store.ensureDays();
  await store.saveTag({ id: tag.id, name: 'Gym' });
  assert.equal(store.itemsFor('2026-12-14')[0].tagName, 'Gym');
  assert.equal(store.itemsFor('2026-12-13')[0].tagName, 'Health');
  await store.deleteTag(tag.id);
  assert.equal(store.state.tasks.find((t) => t.id === a.id).tagId, null);
  assert.equal(store.itemsFor('2026-12-14')[0].tagId, null);
  assert.equal(store.itemsFor('2026-12-13')[0].tagId, tag.id);
});

test('rejects blank titles, blank tag names and empty weekdays', async () => {
  const { store } = await fresh();
  await assert.rejects(store.saveTask({ title: '  ', weekdays: [0] }), /Title is required/);
  await assert.rejects(store.saveTask({ title: 'x', weekdays: [] }), /Pick at least one day/);
  await assert.rejects(store.saveTag({ name: ' ' }), /Name is required/);
});

test('moveTask swaps order', async () => {
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  const b = await store.saveTask({ title: 'B', weekdays: ALL });
  await store.moveTask(b.id, -1);
  const live = store.state.tasks.filter((t) => !t.deletedAt).sort((x, y) => x.order - y.order);
  assert.deepEqual(live.map((t) => t.id), [b.id, a.id]);
});

test('backup round trip through store', async () => {
  const { store } = await fresh();
  const tag = await store.saveTag({ name: 'T' });
  await store.saveTask({ title: 'A', weekdays: ALL, tagId: tag.id });
  await store.addForDay('2026-12-20', { title: 'X' });
  const data = store.exportData();
  const { store: other } = await fresh();
  await other.importBackup(data);
  assert.deepEqual([...other.state.days.values()], [...store.state.days.values()]);
  assert.deepEqual(other.state.tasks, store.state.tasks);
  assert.deepEqual(other.state.tags, store.state.tags);
  assert.deepEqual(other.exportData().overrides, data.overrides);
});

test('importBackup rejects invalid data without touching state', async () => {
  const { store } = await fresh();
  await store.saveTask({ title: 'A', weekdays: ALL });
  await assert.rejects(store.importBackup({ tags: [] }), /Not a valid backup file/);
  assert.equal(store.state.tasks.length, 1);
});

test('persists to repo', async () => {
  const { store, repo } = await fresh();
  await store.saveTask({ title: 'A', weekdays: ALL });
  const { store: second } = await fresh(repo);
  assert.equal(second.state.tasks.length, 1);
});

test('meta: backup and banner dismissal persist', async () => {
  const { store, repo } = await fresh();
  await store.markBackedUp();
  await store.dismissBanner();
  const { store: second } = await fresh(repo);
  assert.equal(second.state.meta.lastBackupAt, now.toISOString());
  assert.equal(second.state.meta.bannerDismissedOn, '2026-12-14');
});

test('subscribe fires after changes', async () => {
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  let n = 0;
  const off = store.subscribe(() => n++);
  await store.toggleDone('2026-12-14', a.id);
  assert.equal(n, 1);
  off();
  await store.toggleDone('2026-12-14', a.id);
  assert.equal(n, 1);
});

test('overlapping toggleDone calls keep both ticks', async () => {
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  const b = await store.saveTask({ title: 'B', weekdays: ALL });
  await Promise.all([store.toggleDone('2026-12-14', a.id), store.toggleDone('2026-12-14', b.id)]);
  assert.deepEqual(store.itemsFor('2026-12-14').map((i) => i.done), [true, true]);
});

test('overlapping addForDay calls keep both, and a rejection does not block later calls', async () => {
  const { store } = await fresh();
  const results = await Promise.allSettled([
    store.addForDay('2026-12-17', { title: 'X' }),
    store.addForDay('2026-12-17', { title: ' ' }),
    store.addForDay('2026-12-17', { title: 'Y' }),
  ]);
  assert.deepEqual(results.map((r) => r.status), ['fulfilled', 'rejected', 'fulfilled']);
  assert.deepEqual(titles(store.itemsFor('2026-12-17')), ['X', 'Y']);
});

test('a mutation on a new day still fills the gap before ensureDays runs', async () => {
  const { store } = await fresh();
  await store.saveTask({ title: 'A', weekdays: ALL });
  now = new Date(2026, 11, 17, 9);
  await store.saveTask({ title: 'B', weekdays: ALL });
  await store.ensureDays();
  assert.deepEqual([...store.state.days.keys()].sort(), ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']);
  // B was created on the 17th, so it must not appear on the days that were filled in first.
  assert.deepEqual(titles(store.itemsFor('2026-12-15')), ['A']);
  assert.deepEqual(titles(store.itemsFor('2026-12-17')), ['A', 'B']);
});

test('ticking after the day rolls over works without ensureDays', async () => {
  const { store } = await fresh();
  const a = await store.saveTask({ title: 'A', weekdays: ALL });
  now = new Date(2026, 11, 15, 4);
  await store.toggleDone('2026-12-15', a.id);
  assert.equal(store.itemsFor('2026-12-15')[0].done, true);
  assert.equal(store.state.days.get('2026-12-14').items[0].done, false);
});

function failingPut(repo) {
  let fail = false;
  return { repo: { ...repo, put: async (...a) => { if (fail) throw new Error('disk'); return repo.put(...a); } }, arm: () => { fail = true; } };
}

test('saveTask leaves state unchanged when the write fails', async () => {
  const mem = createMemoryRepo();
  const f = failingPut(mem);
  const { store } = await fresh(f.repo);
  const t = await store.saveTask({ title: 'A', weekdays: ALL });
  const before = JSON.stringify(store.state.tasks);
  f.arm();
  await assert.rejects(store.saveTask({ id: t.id, title: 'A2', weekdays: [0] }), /disk/);
  await assert.rejects(store.saveTask({ title: 'New', weekdays: ALL }), /disk/);
  assert.equal(JSON.stringify(store.state.tasks), before);
});

test('saveTag leaves state unchanged when the write fails', async () => {
  const f = failingPut(createMemoryRepo());
  const { store } = await fresh(f.repo);
  const tag = await store.saveTag({ name: 'Home' });
  const before = JSON.stringify(store.state.tags);
  f.arm();
  await assert.rejects(store.saveTag({ id: tag.id, name: 'Home2' }), /disk/);
  await assert.rejects(store.saveTag({ name: 'Work' }), /disk/);
  assert.equal(JSON.stringify(store.state.tags), before);
});

test('saveMeta (markBackedUp, dismissBanner) leaves state unchanged when the write fails', async () => {
  const f = failingPut(createMemoryRepo());
  const { store } = await fresh(f.repo);
  const before = JSON.stringify(store.state.meta);
  f.arm();
  await assert.rejects(store.markBackedUp(), /disk/);
  await assert.rejects(store.dismissBanner(), /disk/);
  assert.equal(JSON.stringify(store.state.meta), before);
});

test('renaming a day item back to its original title removes the rename', async () => {
  const { store } = await fresh();
  const t = await store.saveTask({ title: 'Run', weekdays: ALL });
  await store.renameForDay('2026-12-16', t.id, 'Jog');
  assert.equal(store.state.overrides.get('2026-12-16').renamed[t.id], 'Jog');
  await store.renameForDay('2026-12-16', t.id, '  Run ');
  assert.equal(store.state.overrides.has('2026-12-16'), false);
});

test('importBackup normalises a meta without key', async () => {
  const { store, repo } = await fresh();
  const data = store.exportData();
  data.meta = { lastBackupAt: '2026-12-01T00:00:00.000Z' };
  await store.importBackup(data);
  assert.equal(store.state.meta.lastBackupAt, '2026-12-01T00:00:00.000Z');
  assert.equal(store.state.meta.key, 'meta');
  const { store: second } = await fresh(repo);
  assert.equal(second.state.meta.lastBackupAt, '2026-12-01T00:00:00.000Z');
});

test('ensureDays emits once after the day rolls over', async () => {
  const { store } = await fresh();
  await store.saveTask({ title: 'A', weekdays: ALL });
  let n = 0;
  store.subscribe(() => n++);
  now = new Date(2026, 11, 15, 4);
  await store.ensureDays();
  assert.equal(n, 1);
  assert.ok(store.state.days.has('2026-12-15'));
});
