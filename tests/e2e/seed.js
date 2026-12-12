// Setup that the UI can't easily reach, done through __store.
import { addDays } from './lib.js';

export async function seedTasks(app, titles, tagId = null) {
  const out = [];
  for (const title of titles) out.push(await app.store.saveTask({ title, weekdays: [0, 1, 2, 3, 4, 5, 6], tagId }));
  return out;
}

// Add past days (copies of today's list) by restoring a backup through the store.
export async function seedPastDays(app, specs) {
  const s = app.store;
  const today = s.todayKey();
  const base = s.itemsFor(today);
  const data = s.exportData();
  for (const { back, doneCount } of specs) {
    data.days.push({ date: addDays(today, -back), items: base.map((i, n) => ({ ...i, done: n < doneCount })) });
  }
  await s.importBackup(data);
}

export const LONG_TITLE = ('Review the quarterly planning document and send detailed written feedback to every member of the team before Friday afternoon. ').repeat(2).slice(0, 119) + '.';
export const LONG_TAG = 'Extremely long tag name for layout tests';

export async function seedRich(app) {
  const s = app.store;
  const health = await s.saveTag({ name: 'Health', color: '#34a26b' });
  const work = await s.saveTag({ name: 'Work' });
  const long = await s.saveTag({ name: LONG_TAG });
  const all = [0, 1, 2, 3, 4, 5, 6];
  const mk = (title, tagId = null) => s.saveTask({ title, weekdays: all, tagId });
  const t1 = await mk('Morning run', health.id);
  const t2 = await mk('Read for twenty minutes');
  await mk(LONG_TITLE, work.id);
  await mk('Water the plants', long.id);
  await mk(LONG_TITLE + '', long.id);
  await mk('Stretch');
  await s.toggleDone(s.todayKey(), t2.id);
  await seedPastDays(app, [{ back: 1, doneCount: 4 }, { back: 2, doneCount: 6 }, { back: 3, doneCount: 0 }]);
  const future = addDays(s.todayKey(), 2);
  await s.addForDay(future, { title: 'One-off errand with a rather long name to test wrapping', tagId: long.id });
  await s.skipForDay(future, t1.id);
  return { future };
}
