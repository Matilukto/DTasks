// Backup file format and reminder rules. Pure functions, no I/O.
import { dayKey } from './dates.js';

export const APP_ID = 'daily-tasks';
export const SCHEMA_VERSION = 1;
export const REMIND_AFTER_DAYS = 7;

const MS_PER_DAY = 86400000;
const NOT_VALID = 'Not a valid backup file';
const TOO_NEW = 'This backup is from a newer version of the app';

export function defaultMeta() {
  return { key: 'meta', lastBackupAt: null, bannerDismissedOn: null, schemaVersion: SCHEMA_VERSION };
}

export function buildBackup({ tags, tasks, overrides, days, meta }, now) {
  return { app: APP_ID, schemaVersion: SCHEMA_VERSION, exportedAt: now.toISOString(), tags, tasks, overrides, days, meta };
}

export function backupFileName(now) {
  return `daily-tasks-backup-${dayKey(now, 0)}.json`;
}

export function parseBackup(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ok: false, error: NOT_VALID };
  }
  if (!obj || typeof obj !== 'object' || obj.app !== APP_ID) return { ok: false, error: NOT_VALID };
  const { tags, tasks, overrides, days } = obj;
  if (![tags, tasks, overrides, days].every(Array.isArray)) return { ok: false, error: NOT_VALID };
  const v = obj.schemaVersion;
  if (!Number.isInteger(v) || v < 1) return { ok: false, error: NOT_VALID };
  if (v > SCHEMA_VERSION) return { ok: false, error: TOO_NEW };
  const isRecord = (x) => x !== null && typeof x === 'object';
  if (![tags, tasks, overrides, days].every((a) => a.every(isRecord))) return { ok: false, error: NOT_VALID };
  return {
    ok: true,
    data: { tags, tasks, overrides, days, meta: obj.meta ?? defaultMeta() },
    summary: {
      exportedAt: obj.exportedAt,
      taskCount: tasks.filter((t) => !t.deletedAt).length,
      dayCount: days.length,
    },
  };
}

export function daysSince(iso, now) {
  if (!iso) return null;
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return null;
  return Math.floor((now.getTime() - then) / MS_PER_DAY);
}

export function needsBackupReminder(meta, now, todayKey) {
  if (meta.bannerDismissedOn === todayKey) return false;
  const days = daysSince(meta.lastBackupAt, now);
  return days === null || days > REMIND_AFTER_DAYS;
}

export function bannerText(meta, now) {
  const days = daysSince(meta.lastBackupAt, now);
  return days === null
    ? 'Back up your tasks · never backed up'
    : `Back up your tasks · last backup ${days} days ago`;
}
