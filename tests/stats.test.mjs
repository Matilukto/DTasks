import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectDays, shadeLevel, currentStreak, bestStreak, monthPercent, tagSummaries } from '../js/stats.js';

const it = (done, tagId = null) => ({ id: Math.random().toString(), done, tagId });
const days = [
  { date: '2026-12-09', items: [it(true), it(false, 'g')] },           // incomplete
  { date: '2026-12-10', items: [it(true), it(true, 'g')] },            // complete
  { date: '2026-12-11', items: [] },                                   // neutral
  { date: '2026-12-12', items: [it(true), it(true, 'g')] },            // complete
  { date: '2026-12-13', items: [it(true)] },                           // complete, no g
  { date: '2026-12-14', items: [it(false), it(true, 'g')] },           // today, incomplete
];
const P = projectDays(days);

test('projectDays with and without tag', () => {
  assert.deepEqual(P[0], { date: '2026-12-09', done: 1, total: 2 });
  assert.deepEqual(projectDays(days, 'g').map(d => d.total), [1, 1, 0, 1, 0, 1]);
});
test('shadeLevel', () => {
  assert.deepEqual([shadeLevel(0, 0), shadeLevel(0, 4), shadeLevel(1, 4), shadeLevel(3, 4), shadeLevel(4, 4)], [null, 0, 1, 2, 3]);
});
test('currentStreak skips neutral, today counts only when complete', () => {
  assert.equal(currentStreak(P, '2026-12-14'), 3);
  const doneToday = projectDays([...days.slice(0, 5), { date: '2026-12-14', items: [it(true)] }]);
  assert.equal(currentStreak(doneToday, '2026-12-14'), 4);
  assert.equal(currentStreak(projectDays(days, 'g'), '2026-12-14'), 3); // 10, 12 complete + today complete for g
});
test('currentStreak stops at a missing date', () => {
  assert.equal(currentStreak(projectDays([{ date: '2026-12-10', items: [it(true)] }]), '2026-12-14'), 0);
});
test('bestStreak', () => {
  assert.equal(bestStreak(P), 3);
});
test('monthPercent excludes today and other months', () => {
  assert.equal(monthPercent(P, '2026-12', '2026-12-14'), 86); // 6 of 7
  assert.equal(monthPercent(P, '2026-11', '2026-12-14'), null);
});
test('tagSummaries', () => {
  const tags = [{ id: 'g', name: 'Workout', color: '#ff8a80' }, { id: 'z', name: 'Unused', color: '#7fb0ff' }, { id: 'd', name: 'Old', color: '#000', deletedAt: 'x' }];
  assert.deepEqual(tagSummaries(days, tags, '2026-12', '2026-12-14').map(s => [s.tag.id, s.percent]), [['g', 67]]);
});
