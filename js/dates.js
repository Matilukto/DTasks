// Date helpers. Day keys are 'YYYY-MM-DD' strings; weekdays are 0 = Mon … 6 = Sun.
// The day rolls over at CUTOFF_HOUR local time, not midnight.

export const CUTOFF_HOUR = 3;

const MS_PER_DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');

function keyToUtc(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcToKey(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function dayKey(now, cutoffHour = CUTOFF_HOUR) {
  // Shift the wall-clock fields (not the timestamp) so DST can't skew the result.
  const shifted = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() - cutoffHour);
  return `${shifted.getFullYear()}-${pad(shifted.getMonth() + 1)}-${pad(shifted.getDate())}`;
}

export function weekdayOf(key) {
  return (new Date(keyToUtc(key)).getUTCDay() + 6) % 7;
}

export function addDays(key, n) {
  return utcToKey(keyToUtc(key) + n * MS_PER_DAY);
}

export function daysBetween(a, b) {
  return Math.round((keyToUtc(b) - keyToUtc(a)) / MS_PER_DAY);
}

export function monthOf(key) {
  return key.slice(0, 7);
}

export function monthDays(month) {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`);
}

export function addMonths(month, n) {
  const [y, m] = month.split('-').map(Number);
  const idx = y * 12 + (m - 1) + n;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}
