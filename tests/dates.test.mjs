import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, weekdayOf, addDays, daysBetween, monthOf, monthDays, addMonths } from '../js/dates.js';

test('dayKey uses 3am cutoff', () => {
  assert.equal(dayKey(new Date(2026, 11, 15, 2, 59)), '2026-12-14');
  assert.equal(dayKey(new Date(2026, 11, 15, 3, 0)), '2026-12-15');
  assert.equal(dayKey(new Date(2026, 0, 1, 1, 30)), '2025-12-31');
  assert.equal(dayKey(new Date(2026, 0, 1, 1, 30), 0), '2026-01-01');
});
test('weekdayOf is Monday-based', () => {
  assert.equal(weekdayOf('2026-12-14'), 0);
  assert.equal(weekdayOf('2026-12-15'), 1);
  assert.equal(weekdayOf('2026-12-20'), 6);
});
test('addDays crosses month, year and DST', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(addDays('2026-03-08', 1), '2026-03-09');
  assert.equal(addDays('2026-10-25', 1), '2026-10-26');
});
test('daysBetween and months', () => {
  assert.equal(daysBetween('2026-12-10', '2026-12-15'), 5);
  assert.equal(daysBetween('2026-12-31', '2027-01-02'), 2);
  assert.equal(monthOf('2026-12-15'), '2026-12');
  assert.equal(monthDays('2026-02').length, 28);
  assert.equal(monthDays('2028-02').length, 29);
  assert.deepEqual(monthDays('2026-12').slice(0, 2), ['2026-12-01', '2026-12-02']);
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.equal(addMonths('2027-01', -1), '2026-12');
});
