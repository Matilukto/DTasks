// Streaks, percentages and calendar shading, computed from Day[] ({date, items}).
import { addDays, monthOf } from './dates.js';

export function projectDays(days, tagId = null) {
  return days
    .map((day) => {
      const items = tagId == null ? day.items : day.items.filter((i) => i.tagId === tagId);
      return { date: day.date, done: items.filter((i) => i.done).length, total: items.length };
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export function shadeLevel(done, total) {
  if (total === 0) return null;
  if (done === 0) return 0;
  const ratio = done / total;
  if (ratio < 0.5) return 1;
  if (ratio < 1) return 2;
  return 3;
}

const isComplete = (d) => d.total > 0 && d.done === d.total;

export function currentStreak(projected, todayKey) {
  const byDate = new Map(projected.map((d) => [d.date, d]));
  let streak = 0;
  for (let key = addDays(todayKey, -1); ; key = addDays(key, -1)) {
    const day = byDate.get(key);
    if (!day) break;
    if (day.total === 0) continue;
    if (!isComplete(day)) break;
    streak++;
  }
  const today = byDate.get(todayKey);
  return today && isComplete(today) ? streak + 1 : streak;
}

export function bestStreak(projected) {
  let best = 0;
  let run = 0;
  let prev = null;
  for (const day of projected) {
    if (prev !== null && addDays(prev, 1) !== day.date) run = 0; // gap in dates breaks the run
    prev = day.date;
    if (day.total === 0) continue;
    run = isComplete(day) ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
}

export function monthPercent(projected, month, todayKey) {
  let done = 0;
  let total = 0;
  for (const d of projected) {
    if (monthOf(d.date) !== month || d.date >= todayKey) continue;
    done += d.done;
    total += d.total;
  }
  return total === 0 ? null : Math.round((100 * done) / total);
}

export function tagSummaries(days, tags, month, todayKey) {
  return tags
    .filter((tag) => !tag.deletedAt)
    .map((tag) => ({ tag, percent: monthPercent(projectDays(days, tag.id), month, todayKey) }))
    .filter((s) => s.percent !== null)
    .sort((a, b) => b.percent - a.percent || a.tag.name.localeCompare(b.tag.name));
}
