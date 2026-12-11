import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, backupFileName, parseBackup, daysSince, needsBackupReminder, bannerText, defaultMeta } from '../js/backup.js';

const now = new Date(2026, 11, 15, 1, 0);
const data = { tags: [], tasks: [{ id: 'a' }, { id: 'b', deletedAt: 'x' }], overrides: [], days: [{ date: '2026-12-14', items: [] }], meta: defaultMeta() };

test('round trip', () => {
  const r = parseBackup(JSON.stringify(buildBackup(data, now)));
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, data);
  assert.deepEqual([r.summary.taskCount, r.summary.dayCount], [1, 1]);
});
test('file name uses calendar date', () => {
  assert.equal(backupFileName(now), 'daily-tasks-backup-2026-12-15.json');
});
test('rejects bad files', () => {
  assert.deepEqual(parseBackup('nope'), { ok: false, error: 'Not a valid backup file' });
  assert.equal(parseBackup(JSON.stringify({ app: 'other', schemaVersion: 1, tags: [], tasks: [], overrides: [], days: [] })).error, 'Not a valid backup file');
  assert.equal(parseBackup(JSON.stringify({ app: 'daily-tasks', schemaVersion: 1, tags: [], tasks: [], overrides: [] })).error, 'Not a valid backup file');
  assert.equal(parseBackup(JSON.stringify({ ...buildBackup(data, now), schemaVersion: 2 })).error, 'This backup is from a newer version of the app');
});
test('reminder rules', () => {
  const m = defaultMeta();
  assert.equal(needsBackupReminder(m, now, '2026-12-14'), true);
  assert.equal(bannerText(m, now), 'Back up your tasks · never backed up');
  const recent = { ...m, lastBackupAt: new Date(2026, 11, 8, 2, 0).toISOString() };
  assert.equal(daysSince(recent.lastBackupAt, now), 6);
  assert.equal(needsBackupReminder(recent, now, '2026-12-14'), false);
  const old = { ...m, lastBackupAt: new Date(2026, 11, 6).toISOString() };
  assert.equal(needsBackupReminder(old, now, '2026-12-14'), true);
  assert.equal(bannerText(old, now), 'Back up your tasks · last backup 9 days ago');
  assert.equal(needsBackupReminder({ ...old, bannerDismissedOn: '2026-12-14' }, now, '2026-12-14'), false);
});
test('rejects non-object elements', () => {
  const bad = { ...buildBackup(data, now), tasks: [null] };
  assert.deepEqual(parseBackup(JSON.stringify(bad)), { ok: false, error: 'Not a valid backup file' });
  assert.equal(parseBackup(JSON.stringify({ ...buildBackup(data, now), days: [5] })).error, 'Not a valid backup file');
});
test('rejects missing or non-integer schemaVersion', () => {
  const { schemaVersion, ...noVersion } = buildBackup(data, now);
  assert.equal(parseBackup(JSON.stringify(noVersion)).error, 'Not a valid backup file');
  for (const v of ['abc', null, 0, -1, 1.5]) {
    assert.equal(parseBackup(JSON.stringify({ ...buildBackup(data, now), schemaVersion: v })).error, 'Not a valid backup file');
  }
});
test('an unreadable backup date counts as never backed up', () => {
  assert.equal(daysSince('garbage', now), null);
  assert.equal(needsBackupReminder({ ...defaultMeta(), lastBackupAt: 'garbage' }, now, '2026-12-14'), true);
  assert.equal(bannerText({ ...defaultMeta(), lastBackupAt: 'garbage' }, now), 'Back up your tasks · never backed up');
});
