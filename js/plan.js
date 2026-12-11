// Pure day-list rules: what a given date's list looks like.
import { weekdayOf } from './dates.js';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function makeItem(id, title, tagId, source, tagsById) {
  const tag = tagId ? tagsById.get(tagId) : null;
  return {
    id,
    title,
    tagId: tag ? tag.id : null,
    tagName: tag ? tag.name : null,
    tagColor: tag ? tag.color : null,
    source,
    done: false,
  };
}

export function planForDate(dateKey, tasks, override, tagsById) {
  const wd = weekdayOf(dateKey);
  const skipped = new Set(override?.skipped ?? []);
  const renamed = override?.renamed ?? {};
  const items = tasks
    .filter((t) => !t.deletedAt && t.weekdays.includes(wd) && !skipped.has(t.id))
    .sort((a, b) => a.order - b.order)
    .map((t) => makeItem(t.id, renamed[t.id] ?? t.title, t.tagId, 'original', tagsById));
  for (const a of override?.added ?? []) {
    items.push(makeItem(a.id, a.title, a.tagId, 'added', tagsById));
  }
  return items;
}

export function mergeSnapshot(oldItems, newItems) {
  const doneById = new Map(oldItems.map((i) => [i.id, i.done]));
  return newItems.map((i) => ({ ...i, done: doneById.get(i.id) ?? i.done }));
}

export function sortForToday(items) {
  return [...items.filter((i) => !i.done), ...items.filter((i) => i.done)];
}

export function countChanges(override) {
  if (!override) return 0;
  return override.skipped.length + Object.keys(override.renamed).length + override.added.length;
}

export function repeatLabel(weekdays) {
  const days = [...new Set(weekdays)].sort((a, b) => a - b);
  if (days.length === 7) return 'Every day';
  if (days.length === 5 && days.every((d, i) => d === i)) return 'Mon–Fri';
  return days.map((d) => DAY_NAMES[d]).join(' ');
}
