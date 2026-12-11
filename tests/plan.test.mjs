import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planForDate, mergeSnapshot, sortForToday, countChanges, repeatLabel } from '../js/plan.js';

const tags = new Map([['t-gym', { id: 't-gym', name: 'Workout', color: '#ff8a80' }]]);
const tasks = [
  { id: 'a', title: 'Drink water', weekdays: [0,1,2,3,4,5,6], order: 1, createdAt: '' },
  { id: 'b', title: 'Workout', weekdays: [0,2,4], tagId: 't-gym', order: 0, createdAt: '' },
  { id: 'c', title: 'Old', weekdays: [0,1,2,3,4,5,6], order: 2, createdAt: '', deletedAt: 'x' },
  { id: 'd', title: 'Tagless now', weekdays: [1], tagId: 't-gone', order: 3, createdAt: '' },
];

test('weekday filter, order, deleted task excluded', () => {
  assert.deepEqual(planForDate('2026-12-14', tasks, null, tags).map(i => i.id), ['b', 'a']); // Monday
  assert.deepEqual(planForDate('2026-12-15', tasks, null, tags).map(i => i.id), ['a', 'd']); // Tuesday
});
test('tag fields resolved, deleted tag becomes null', () => {
  const [b] = planForDate('2026-12-14', tasks, null, tags);
  assert.deepEqual([b.tagId, b.tagName, b.tagColor, b.source, b.done], ['t-gym', 'Workout', '#ff8a80', 'original', false]);
  const d = planForDate('2026-12-15', tasks, null, tags).find(i => i.id === 'd');
  assert.equal(d.tagId, null);
});
test('override skips, renames, adds', () => {
  const ov = { date: '2026-12-14', skipped: ['a'], renamed: { b: 'Gym (short)' }, added: [{ id: 'x', title: 'Meeting 2pm', tagId: 't-gym' }] };
  const items = planForDate('2026-12-14', tasks, ov, tags);
  assert.deepEqual(items.map(i => [i.id, i.title, i.source]), [['b', 'Gym (short)', 'original'], ['x', 'Meeting 2pm', 'added']]);
  assert.equal(items[1].tagName, 'Workout');
  assert.equal(countChanges(ov), 3);
  assert.equal(countChanges(null), 0);
});
test('mergeSnapshot keeps done by id', () => {
  const old = [{ id: 'a', done: true }, { id: 'gone', done: true }];
  const merged = mergeSnapshot(old, planForDate('2026-12-14', tasks, null, tags));
  assert.deepEqual(merged.map(i => [i.id, i.done]), [['b', false], ['a', true]]);
});
test('sortForToday is stable, undone first, pure', () => {
  const items = [{ id: 1, done: true }, { id: 2, done: false }, { id: 3, done: true }, { id: 4, done: false }];
  assert.deepEqual(sortForToday(items).map(i => i.id), [2, 4, 1, 3]);
  assert.deepEqual(items.map(i => i.id), [1, 2, 3, 4]);
});
test('repeatLabel', () => {
  assert.equal(repeatLabel([0,1,2,3,4,5,6]), 'Every day');
  assert.equal(repeatLabel([0,1,2,3,4]), 'Mon–Fri');
  assert.equal(repeatLabel([4,0,2]), 'Mon Wed Fri');
  assert.equal(repeatLabel([5,6]), 'Sat Sun');
});
