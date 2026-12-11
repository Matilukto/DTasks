# Daily Tasks PWA Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline iPhone Home Screen to-do app. A daily list repeats on chosen weekdays, a custom day can change any date from today onward, tasks can have tags, and history shows streaks and per-tag consistency. Backup works through the share sheet.

**Architecture:** Plain ES modules, no build step. The rules live in pure modules (`dates`, `plan`, `stats`, `backup`, `palette`) that are unit-tested in Node. `store.js` holds app state and every change. It talks to a small async *repo* interface: an in-memory repo for tests, IndexedDB in the app. UI modules draw each tab with plain DOM and re-render when the store changes. A service worker caches every file for offline use.

**Tech Stack:** HTML, CSS, JavaScript (ES2022 modules), IndexedDB, Service Worker, Web App Manifest, Web Share API. Tests use Node 24 `node:test` and `node:assert`. There are no dependencies.

**Spec:** `docs/superpowers/specs/2026-12-12-daily-tasks-pwa-design.md`

## Global Constraints

- No third-party runtime code, no CDNs, no web fonts. Every file is in the repo. Dev tooling is Node built-ins only (no `npm install`).
- Target iPhone Safari on iOS 17+, standalone mode (Add to Home Screen). Hosted on GitHub Pages, and it must work from a sub-path (`https://<user>.github.io/<repo>/`), so all URLs are relative.
- Fully offline after the first load. Data is in IndexedDB only.
- Theme: dark (`#141416` background, `#f2f2f2` text, `#8a8a8e` muted text), accent green `#34a26b`, custom/added orange `#f0b050` on `#3a2a10`, skipped red `#f07070` on `#3a1515`, iOS system font stack.
- The day changes at **3:00 local time**: `dayKey(now)` = `YYYY-MM-DD` of `now − 3h`. Every "what day is it" goes through `dayKey`.
- Weekdays: `0 = Monday … 6 = Sunday`.
- Double-tap window: **350 ms**. `touch-action: manipulation` on interactive elements, and the viewport sets no zoom.
- Backup reminder after **7 days** (or never backed up). Backup file name `daily-tasks-backup-YYYY-MM-DD.json` (calendar date, no cutoff). Backup `app` id `"daily-tasks"`, `SCHEMA_VERSION = 1`.
- Tabs and copy: `Today · Plan · History · Settings`. Labels `Today only`, `Added`, `Skipped`. Buttons `+ Add daily task`, `+ Add task for this day`, `↺ Back to original`, `Edit today`, `Back up now`, `Restore from backup`. Headings `By tag · this month`, `Daily list` / `Custom days`. Banner `Back up your tasks · last backup N days ago` (or `Back up your tasks · never backed up`).
- One tag per task at most. Tag palette has exactly 8 colors (Task 2).

## Review Focus

1. **Coming back after days away, including across a month or year end.** Every missing day is filled exactly once with nothing done, the streak breaks, and there are no duplicate or skipped dates. Test in Task 5: `fills every missing day once after a gap across new year`.
2. **Using the app between midnight and 3 am, or leaving it open past 3 am.** At 01:30 a tick still lands on the previous date. After 03:00, the next `ensureDays()` (on visibility) creates the new day. Tests in Task 1 (`dayKey`) and Task 5: `rolls over when clock passes 3am`.
3. **Restoring a bad file** (not JSON, another app's JSON, a newer schema, or missing arrays). It is rejected with a clear message and existing data is untouched. Tests in Task 4 (`parseBackup` cases) and Task 5: `importBackup rejects invalid data without touching state`.
4. **Editing the daily list in the middle of the day.** Adding, renaming, deleting or re-tagging a daily task, or deleting or recoloring a tag, updates today's list and keeps the ticks on the other tasks. Past days don't change. Test in Task 5: `editing daily list midday keeps ticks and leaves past days alone`.
5. **Blank names or no weekdays.** An empty or whitespace title or tag name, or a daily task with no weekday, is rejected by the store and the Save button is disabled. Long titles wrap rather than overflow. Tests in Task 5: `rejects blank titles, blank tag names and empty weekdays`. Visual check in Task 8.

---

### Task 1: Project setup and date helpers

**Files:**
- Create: `package.json`, `.gitignore`, `tools/serve.mjs`, `js/dates.js`
- Test: `tests/dates.test.mjs`

**Interfaces:**
- Produces (`js/dates.js`):
  - `CUTOFF_HOUR = 3`
  - `dayKey(now: Date, cutoffHour = CUTOFF_HOUR): string` gives the `YYYY-MM-DD` local date of `now − cutoffHour h`
  - `weekdayOf(key: string): number` (0 = Mon … 6 = Sun)
  - `addDays(key: string, n: number): string`, using UTC arithmetic on the key so DST can't shift it
  - `daysBetween(a: string, b: string): number` (b − a, in whole days)
  - `monthOf(key: string): string` (`YYYY-MM`)
  - `monthDays(month: string): string[]` (every key in the month)
  - `addMonths(month: string, n: number): string`
- `tools/serve.mjs`: `node tools/serve.mjs [port=8080]` is a static file server for the repo root, built with `node:http` and `node:fs`. It sets correct MIME types for `.html .js .mjs .css .json .webmanifest .png .svg`, and `/` serves `index.html`.

- [ ] **Step 1: Set up the repo**

`git init`. `.gitignore` contains `.superpowers/` and `node_modules/`. `package.json` is `{"name":"daily-tasks","private":true,"type":"module","scripts":{"test":"node --test","serve":"node tools/serve.mjs"}}`.

- [ ] **Step 2: Write the failing test** `tests/dates.test.mjs`

```js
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
```

- [ ] **Step 3: Run it.** `node --test tests/dates.test.mjs` should FAIL (module not found).
- [ ] **Step 4: Implement `js/dates.js`** with the signatures above. Write `tools/serve.mjs`.
- [ ] **Step 5: Run it.** `npm test` should PASS. `node tools/serve.mjs` should print a URL and serve a 404 for `/` (no `index.html` yet).
- [ ] **Step 6: Commit.** `git add -A && git commit -m "chore: project setup and date helpers"`

---

### Task 2: Day-list rules, repeat labels, tag palette

**Files:**
- Create: `js/plan.js`, `js/palette.js`
- Test: `tests/plan.test.mjs`, `tests/palette.test.mjs`

**Interfaces:**
- Consumes: `weekdayOf` (Task 1).
- Data shapes, used by every later task:
  - `Tag = {id, name, color, deletedAt?: string}`
  - `Task = {id, title, weekdays: number[], tagId?: string|null, order: number, createdAt: string, deletedAt?: string}`
  - `Override = {date, skipped: string[], renamed: {[taskId]: string}, added: {id, title, tagId?: string|null}[]}`
  - `Item = {id, title, tagId: string|null, tagName: string|null, tagColor: string|null, source: 'original'|'added', done: boolean}`
  - `Day = {date, items: Item[]}`
- Produces (`js/plan.js`):
  - `planForDate(dateKey: string, tasks: Task[], override: Override|null, tagsById: Map<string, Tag>): Item[]`. Rules: leave out deleted tasks and tasks whose `weekdays` lack `weekdayOf(dateKey)`. Remove `skipped`. Apply `renamed`. Order by `order` ascending, then append `added` in array order. A `tagId` that isn't in `tagsById` (deleted tag) becomes `null`. `done: false`.
  - `mergeSnapshot(oldItems: Item[], newItems: Item[]): Item[]` returns `newItems` with `done` copied from the old item that has the same `id`.
  - `sortForToday(items: Item[]): Item[]` puts not-done items first. It is stable and doesn't change its input.
  - `countChanges(override: Override|null): number` = skipped + renamed keys + added.
  - `repeatLabel(weekdays: number[]): string`
- Produces (`js/palette.js`): `PALETTE: string[]` holds exactly these 8: `['#7fb0ff','#ff8a80','#6fd6d0','#c49bff','#8fd16a','#ffd166','#ff9ecf','#a0a4ff']`. `nextColor(tags: Tag[]): string` returns the first palette color no live tag uses. When all are used it cycles by live-tag count. `tagBg(color: string): string` returns the same color at 18% alpha (`rgba(r,g,b,0.18)`).

- [ ] **Step 1: Write the failing tests**

```js
// tests/plan.test.mjs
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
```

```js
// tests/palette.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE, nextColor, tagBg } from '../js/palette.js';
test('palette and nextColor', () => {
  assert.equal(PALETTE.length, 8);
  assert.equal(nextColor([]), '#7fb0ff');
  assert.equal(nextColor([{ color: '#7fb0ff' }, { color: '#ff8a80', deletedAt: 'x' }]), '#ff8a80');
  assert.equal(nextColor(PALETTE.map(color => ({ color }))), PALETTE[0]);
  assert.equal(tagBg('#34a26b'), 'rgba(52,162,107,0.18)');
});
```

- [ ] **Step 2: Run them.** `node --test tests/plan.test.mjs tests/palette.test.mjs` should FAIL.
- [ ] **Step 3: Implement `js/plan.js` and `js/palette.js`** with the signatures above. `repeatLabel` gives `Every day` for all 7, `Mon–Fri` for exactly 0–4, and otherwise sorted short names joined by spaces (`Mon Tue Wed Thu Fri Sat Sun`).
- [ ] **Step 4: Run them.** `npm test` should PASS.
- [ ] **Step 5: Commit.** `git add js tests && git commit -m "feat: day-list rules and tag palette"`

---

### Task 3: Streaks, percentages, calendar shading

**Files:**
- Create: `js/stats.js`
- Test: `tests/stats.test.mjs`

**Interfaces:**
- Consumes: `Day`, `Tag` shapes (Task 2), `monthOf` (Task 1).
- Produces (`js/stats.js`):
  - `projectDays(days: Day[], tagId: string|null = null): {date, done, total}[]` is sorted by date. When `tagId` is given, only items with that `tagId` count.
  - `shadeLevel(done: number, total: number): null|0|1|2|3`. `total 0` gives `null` (neutral). `done 0` gives 0. A ratio `< 0.5` gives 1, `< 1` gives 2, and `1` gives 3.
  - `currentStreak(projected, todayKey: string): number` walks back from yesterday counting complete days (`done === total`, `total > 0`). It steps over neutral days (`total 0`) and stops at the first incomplete day or a missing date. It adds 1 if today is complete.
  - `bestStreak(projected): number` is the longest run of complete days. Neutral days don't break it, and today is included if complete.
  - `monthPercent(projected, month: string, todayKey: string): number|null` = `round(100 × Σdone / Σtotal)` over days in `month` with `date < todayKey`. It is `null` if Σtotal is 0.
  - `tagSummaries(days: Day[], tags: Tag[], month, todayKey): {tag, percent}[]` covers live tags only. It leaves out tags whose percent is `null`, and sorts by percent descending, then name.

- [ ] **Step 1: Write the failing test** `tests/stats.test.mjs`

```js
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
```

- [ ] **Step 2: Run it.** `node --test tests/stats.test.mjs` should FAIL.
- [ ] **Step 3: Implement `js/stats.js`.** A "missing date" in `currentStreak` means the previous entry in `projected` isn't the calendar day before. Use `addDays` from Task 1.
- [ ] **Step 4: Run it.** `npm test` should PASS.
- [ ] **Step 5: Commit.** `git add js tests && git commit -m "feat: streaks, percentages and shading"`

---

### Task 4: Backup file and reminder rules

**Files:**
- Create: `js/backup.js`
- Test: `tests/backup.test.mjs`

**Interfaces:**
- Consumes: `dayKey` (Task 1).
- Produces (`js/backup.js`):
  - `APP_ID = 'daily-tasks'`, `SCHEMA_VERSION = 1`, `REMIND_AFTER_DAYS = 7`
  - `Meta = {key: 'meta', lastBackupAt: string|null, bannerDismissedOn: string|null, schemaVersion: number}`, and `defaultMeta(): Meta`
  - `buildBackup({tags, tasks, overrides, days, meta}, now: Date): object` gives `{app, schemaVersion, exportedAt: now.toISOString(), tags, tasks, overrides, days, meta}`
  - `backupFileName(now: Date): string` gives `daily-tasks-backup-${dayKey(now, 0)}.json`
  - `parseBackup(text: string)` gives `{ok: true, data: {tags, tasks, overrides, days, meta}, summary: {exportedAt, taskCount, dayCount}}` or `{ok: false, error}`. `taskCount` counts tasks that aren't deleted. Errors are exactly `'Not a valid backup file'` (bad JSON, wrong `app`, any of the four arrays missing or not arrays) and `'This backup is from a newer version of the app'` (`schemaVersion > SCHEMA_VERSION`). A missing `meta` becomes `defaultMeta()`.
  - `daysSince(iso: string|null, now: Date): number|null` (whole days, floored)
  - `needsBackupReminder(meta: Meta, now: Date, todayKey: string): boolean` is true when `bannerDismissedOn !== todayKey` and the last backup is null or `daysSince > 7`
  - `bannerText(meta: Meta, now: Date): string` gives `Back up your tasks · last backup N days ago` or `Back up your tasks · never backed up`

- [ ] **Step 1: Write the failing test** `tests/backup.test.mjs`

```js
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
```

- [ ] **Step 2: Run it.** `node --test tests/backup.test.mjs` should FAIL.
- [ ] **Step 3: Implement `js/backup.js`.**
- [ ] **Step 4: Run it.** `npm test` should PASS.
- [ ] **Step 5: Commit.** `git add js tests && git commit -m "feat: backup format and reminder rules"`

---

### Task 5: App store (state and every change)

**Files:**
- Create: `js/repo-memory.js`, `js/store.js`
- Test: `tests/store.test.mjs`

**Interfaces:**
- Consumes: Tasks 1–4.
- Repo interface (implemented here in memory, and in Task 6 with IndexedDB). Stores and keys: `tags`/`tasks` by `id`, `overrides`/`days` by `date`, `meta` by `key`.
  - `getAll(store): Promise<object[]>`, `put(store, value): Promise<void>`, `remove(store, key): Promise<void>`, `replaceAll({tags, tasks, overrides, days, meta}): Promise<void>` (clears every store, then writes, all in one go)
- `createMemoryRepo(initial = {}): Repo` in `js/repo-memory.js`, which deep-copies on read and write.
- Produces `createStore(repo, clock = () => new Date())` in `js/store.js`, which returns:
  - `state: {tags, tasks, overrides: Map<date, Override>, days: Map<date, Day>, meta}`, read-only for the UI
  - `load(): Promise<void>` loads everything, then `ensureDays()`
  - `todayKey(): string` is `dayKey(clock())`
  - `ensureDays(): Promise<void>`. With no days, it creates today only. Otherwise, for every date after the latest stored day up to yesterday, it stores `planForDate` with nothing done. Then it creates or refreshes today with `mergeSnapshot`. It emits only if something changed.
  - `itemsFor(dateKey): Item[]` gives the snapshot for past and today, and live `planForDate` for future dates
  - `toggleDone(dateKey, itemId)` works on today or a past date (it throws `'Cannot tick a future day'`)
  - `renamePastItem(dateKey, itemId, title)` works for `dateKey < today` only, and changes only that snapshot
  - `saveTask({id?, title, weekdays, tagId?}): Promise<Task>`. A new task gets `order = max + 1`. It throws `'Title is required'` and `'Pick at least one day'`.
  - `deleteTask(id)` (soft delete), `moveTask(id, dir: -1|1)` (swaps `order` with the neighbour among live tasks)
  - `skipForDay(dateKey, taskId, skipped: boolean)`, `renameForDay(dateKey, taskId, title)` (a blank title removes the rename), `addForDay(dateKey, {title, tagId?}): Promise<string>` (returns the new id), `removeAdded(dateKey, addedId)`, `clearOverride(dateKey)`. All need `dateKey >= today` (they throw `'Past days cannot be planned'`). An override with zero changes is deleted.
  - `customDates(): {date, changes}[]` covers overrides with `date >= today`, sorted
  - `saveTag({id?, name, color?}): Promise<Tag>` defaults `color` to `nextColor`. It throws `'Name is required'`.
  - `deleteTag(id)` does a soft delete. It clears `tagId` on tasks and on `added` items of overrides dated today or later.
  - `markBackedUp()` sets `meta.lastBackupAt = clock().toISOString()`. `dismissBanner()` sets `meta.bannerDismissedOn = todayKey()`.
  - `exportData(): {tags, tasks, overrides: Override[], days: Day[], meta}`
  - `importBackup(data): Promise<void>` calls `repo.replaceAll(data)`, then `load()`. The caller has already validated `data` with `parseBackup`. If it is missing an array, `importBackup` throws `'Not a valid backup file'` before calling the repo.
  - `subscribe(fn): () => void`. `fn()` is called after every change has been saved.
  - Every change that touches the daily list, tags, or today's override then refreshes today's snapshot with `mergeSnapshot`. Ids come from `crypto.randomUUID()`.

- [ ] **Step 1: Write the failing test** `tests/store.test.mjs`. It uses a mutable fake clock: `let now = new Date(2026, 11, 14, 9); const clock = () => now;`. Each test builds a fresh `createStore(createMemoryRepo(), clock)` and calls `load()`. The tests, with their key assertions:
  - `first open creates only today`: after `load()`, `[...state.days.keys()]` deep-equals `['2026-12-14']`.
  - `fills every missing day once after a gap across new year`: create a task (all weekdays) on 2026-12-30, tick it. Set `now = new Date(2027, 0, 3, 10)` and call `ensureDays()`. The days keys are exactly `['2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03']`. The 31st through the 2nd each have 1 item with `done === false`. Calling `ensureDays()` again leaves the key count at 5.
  - `rolls over when clock passes 3am`: with `now = 2026-12-15 02:30`, `todayKey()` is `'2026-12-14'`. With `now = 03:05` and `ensureDays()`, `state.days.has('2026-12-15')` is true.
  - `editing daily list midday keeps ticks and leaves past days alone`: tasks A and B on all days. Open yesterday (stored), then today. Tick A today. `saveTask` a new C, rename B, `deleteTask(A)`. Today's items are `[B(renamed), C]`, and tick states hold for the remaining items (tick B before deleting A: B stays done). Yesterday's items are still `[A, B]` with the old titles.
  - `custom day: skip, rename, add, back to original`: on `2026-12-17`, `skipForDay` A, `renameForDay` B to `'B*'`, `addForDay` `{title:'Doctor 10am'}`. `itemsFor('2026-12-17')` gives titles `['B*','Doctor 10am']`, and `customDates()` gives `[{date:'2026-12-17', changes:3}]`. Then `clearOverride`: `itemsFor` gives `['A','B']` and `customDates()` gives `[]`.
  - `custom changes for today update today and keep ticks`: tick A, `addForDay(today, {title:'Meeting 2pm'})`. Today has 3 items and A is still done.
  - `daily task added later appears on a planned custom day`: create an override for 2026-12-17, then `saveTask` D. `itemsFor('2026-12-17')` includes D.
  - `past days: tick and rename, but not plan`: on a stored past day, `toggleDone` and `renamePastItem` work. `skipForDay(past, …)` rejects with `'Past days cannot be planned'`. `toggleDone('2026-12-20', …)` rejects with `'Cannot tick a future day'`.
  - `tags: rename shows on today, delete clears tasks but not past`: tag T on task A, yesterday stored with T. `saveTag({id:T, name:'Gym'})` changes today's item to `tagName === 'Gym'`. `deleteTag(T)` makes task A's `tagId` null and today's item `tagId` null, while yesterday's item keeps `tagId === T`.
  - `rejects blank titles, blank tag names and empty weekdays`: `saveTask({title:'  ', weekdays:[0]})` rejects with `'Title is required'`. `saveTask({title:'x', weekdays:[]})` rejects with `'Pick at least one day'`. `saveTag({name:' '})` rejects with `'Name is required'`.
  - `moveTask swaps order`: tasks A(0), B(1). `moveTask(B, -1)` puts the live tasks sorted by order as `[B, A]`.
  - `backup round trip through store`: `exportData()`, then `importBackup` into a new store on a new repo gives the same days, tasks and tags.
  - `importBackup rejects invalid data without touching state`: `importBackup({tags:[]})` rejects with `'Not a valid backup file'`, and the task count is unchanged.
  - `persists to repo`: after `saveTask`, a second `createStore(sameRepo, clock).load()` sees the task.
  - `subscribe fires after changes`: a counter goes up on `toggleDone`.
- [ ] **Step 2: Run it.** `node --test tests/store.test.mjs` should FAIL.
- [ ] **Step 3: Implement `js/repo-memory.js` and `js/store.js`** with the interfaces above.
- [ ] **Step 4: Run it.** `npm test` should PASS, and every earlier test should still pass.
- [ ] **Step 5: Commit.** `git add js tests && git commit -m "feat: app store with day snapshots, custom days and tags"`

---

### Task 6: IndexedDB repo

**Files:**
- Create: `js/db.js`, `tests/browser/db.html`

**Interfaces:**
- Produces: `openIdbRepo(name = 'daily-tasks'): Promise<Repo>`. It implements the Task 5 repo interface on IndexedDB version 1, with object stores `tags`(`id`), `tasks`(`id`), `overrides`(`date`), `days`(`date`), `meta`(`key`). `replaceAll` uses one `readwrite` transaction over all five stores.

- [ ] **Step 1: Write the browser test page `tests/browser/db.html`.** It is a module script that opens `openIdbRepo('daily-tasks-test')` and checks the following, writing `PASS` or `FAIL: <reason>` into `<pre id="out">`:
  - `put`/`getAll` round trip on each store
  - `remove`
  - `replaceAll` clears and refills
  - running the Task 5 scenario `createStore(repo).load(); saveTask(...)`, then a fresh store on a fresh `openIdbRepo('daily-tasks-test')` sees the task

  It deletes the test database at the start.
- [ ] **Step 2: Check that it fails.** Run `node tools/serve.mjs` and open `http://localhost:8080/tests/browser/db.html` in the browser pane. It should show `FAIL` (module missing).
- [ ] **Step 3: Implement `js/db.js`.**
- [ ] **Step 4: Check that it passes.** Reload the page. `#out` should read `PASS`.
- [ ] **Step 5: Commit.** `git add js tests && git commit -m "feat: IndexedDB repo"`

---

### Task 7: App shell and Today tab

**Files:**
- Create: `index.html`, `styles.css`, `js/app.js`, `js/ui/dom.js`, `js/ui/doubletap.js`, `js/ui/sheet.js`, `js/ui/today.js`
- Test: `tests/doubletap.test.mjs`

**Interfaces:**
- Consumes: `createStore`, `openIdbRepo`, `sortForToday`, `currentStreak`, `projectDays`, `needsBackupReminder`, `bannerText`, `tagBg`.
- Produces:
  - `js/ui/dom.js`: `h(tag: string, props?: object, ...children): HTMLElement`. `props` keys `class`, `style`, `on<Event>`, `dataset`, and attributes. Children can be strings, nodes, arrays or falsy.
  - `js/ui/dom.js`: `tagChip(item: Item, tags: Tag[]): HTMLElement|null` uses the live tag's current name and color when `item.tagId` matches a tag that isn't deleted. Otherwise it uses the snapshot's `tagName`/`tagColor`, and returns `null` when there is no tag. Every list in Tasks 7–10 uses it.
  - `js/ui/doubletap.js`: `createDoubleTap(windowMs = 350): (t: number) => boolean` returns true on the second tap within the window, then resets. `onDoubleTap(el, fn)` wires it to `pointerup` on an element.
  - `js/ui/sheet.js`: `openSheet(content: HTMLElement): () => void` is a bottom sheet over a dimmed backdrop. Tapping the backdrop closes it.
  - `js/app.js`: `nav = {go(tab: 'today'|'plan'|'history'|'settings', params?), back()}`. Each tab module exports `render(root: HTMLElement, store, nav, params)`. app.js re-renders the current view on `store.subscribe`. It calls `store.ensureDays()` on `visibilitychange` to visible. It calls `navigator.storage.persist?.()` once. It registers `sw.js` if present (Task 12).
  - `js/ui/today.js`: `render` for the Today tab. The `runBackup` function used by the banner is imported from `js/ui/settings.js` in Task 11. Until then, the banner button navigates to Settings.

- [ ] **Step 1: Write the failing test** `tests/doubletap.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDoubleTap } from '../js/ui/doubletap.js';
test('double tap within 350ms, resets after', () => {
  const tap = createDoubleTap(350);
  assert.equal(tap(1000), false);
  assert.equal(tap(1300), true);
  assert.equal(tap(1400), false);
  assert.equal(tap(1800), false);
  assert.equal(tap(2100), true);
});
```

- [ ] **Step 2: Run it.** `node --test tests/doubletap.test.mjs` should FAIL.
- [ ] **Step 3: Implement `doubletap.js`, `dom.js`, `sheet.js`.**
- [ ] **Step 4: Run it.** `npm test` should PASS.
- [ ] **Step 5: Build the shell.**
  - `index.html`: viewport `width=device-width, initial-scale=1, viewport-fit=cover`. `apple-mobile-web-app-capable=yes`, status bar style `black-translucent`, `theme-color #141416`.
  - Layout: a `<main id="view">` and a bottom tab bar with the four tabs. The bar's bottom padding uses `env(safe-area-inset-bottom)`, and the top uses `env(safe-area-inset-top)`.
  - `styles.css`: the Global Constraints theme, `touch-action: manipulation` on buttons and circles, and `overflow-wrap: anywhere` on task titles.
- [ ] **Step 6: Build the Today tab** (mockup C, `today-layout.html`).
  - **Header:** the date (e.g. `Tuesday, 15 Dec`), then a 110 px progress ring (`conic-gradient`, green for done ÷ total) showing `done/total`, then `🔥 N-day streak` from `currentStreak(projectDays(days), today)`.
  - **Header buttons:** an `Edit today` button that calls `nav.go('plan', {day: today})`. Task 9 makes this open the day editor.
  - **List:** `sortForToday(itemsFor(today))`. Each row has a 20 px circle (double-tap calls `toggleDone`, with a short scale animation), the title (strikethrough and muted when done), the tag chip (`tagBg(color)` background, `color` text), and `Today only` (orange) when `source === 'added'`.
  - **Backup banner** (if `needsBackupReminder`): `bannerText`, a `Back up now` button, and `×` to call `dismissBanner()`.
  - **Empty state:** `No tasks today. Add your daily list in Plan.`
  - Plan, History and Settings tabs show placeholders for now.
- [ ] **Step 7: Check it in the browser pane** at `http://localhost:8080/`, set to the `mobile` viewport. app.js sets `window.__store = store` when `location.hostname === 'localhost'`. Add tasks through the console with `await __store.saveTask({title:'…', weekdays:[0,1,2,3,4,5,6]})`. Check:
  - one tap does not tick, and a double tap ticks and moves the task to the bottom
  - the ring and the count update
  - after a reload the tick is still there
  - a 200-character title wraps
- [ ] **Step 8: Commit.** `git add -A && git commit -m "feat: app shell and Today tab"`

---

### Task 8: Plan tab, Daily list and edit sheet

**Files:**
- Create: `js/ui/plan.js`, `js/ui/task-sheet.js`

**Interfaces:**
- Consumes: `store.saveTask/deleteTask/moveTask/saveTag`, `repeatLabel`, `PALETTE`, `tagBg`, `openSheet`.
- Produces:
  - `js/ui/plan.js` `render(root, store, nav, params)`. It has a segmented control `Daily list | Custom days`. `params.segment` picks one, and `params.day` opens the day editor (Task 9).
  - `js/ui/task-sheet.js` `openTaskSheet(store, {task?, dateKey?})`. With `dateKey` it makes a one-off task for that day: no weekday row, saved through `addForDay`. Task 9 reuses it.

- [ ] **Step 1: Build the Daily list** (mockup `plan-history.html` screen 1). It shows live tasks by `order`. Each row has the title, the tag chip, and `repeatLabel` on the right. Tapping a row calls `openTaskSheet(store, {task})`. `+ Add daily task` calls `openTaskSheet(store, {})`.
- [ ] **Step 2: Build the edit sheet** (mockup `tags.html` screen 2).
  - **Fields:** a name input, then `Repeats on` with 7 round M T W T F S S buttons (all on by default for a new task), then `Tag` chips (`None`, the live tags, `+ New tag`).
  - **New tag:** `+ New tag` uses `prompt('Tag name')`, then `saveTag({name})`, and selects the new tag.
  - **Reorder:** `↑` / `↓` buttons, shown for an existing task, call `moveTask`.
  - **Buttons:** `Save` is disabled while the trimmed name is empty or no day is selected. `Delete task` (existing only) asks `confirm('Delete this task? Past days keep it.')`.
  - **Errors:** a store error is shown under the input.
- [ ] **Step 3: Check it in the browser pane** (mobile viewport):
  - add three tasks with different weekdays and tags, and check that the labels read `Every day` / `Mon Wed Fri` / `Mon–Fri`
  - Save is disabled when the name is blank or no days are selected
  - reorder works
  - deleting removes the task from Today while ticks on the other tasks stay
  - a new tag gets the next palette color
- [ ] **Step 4: Commit.** `git add js && git commit -m "feat: Plan tab daily list and task sheet"`

---

### Task 9: Custom days and Edit today

**Files:**
- Create: `js/ui/day-editor.js`
- Modify: `js/ui/plan.js` (Custom days segment, and routing `params.day`)

**Interfaces:**
- Consumes: `store.customDates/itemsFor/skipForDay/renameForDay/addForDay/removeAdded/clearOverride`, `store.state.overrides`, `openTaskSheet(store, {dateKey})`.
- Produces: `renderDayEditor(root, store, nav, dateKey)` for `dateKey >= today`.

- [ ] **Step 1: Build the Custom days segment** (mockup `plan-history.html` screen 2).
  - A date input (`type=date`, `min = today`). Picking a date navigates to `nav.go('plan', {day})`.
  - Below it, `customDates()` rows (`Thu, 17 Dec` and `N changes ›`).
  - When there are no custom dates: `No custom days yet. Pick a date to change its list.`
- [ ] **Step 2: Build the day editor.**
  - **Header:** `‹ Plan` back, then the date title.
  - **Rows:** every original task for that weekday. That includes skipped ones, shown struck through with the red `Skipped` tag. Use `planForDate(dateKey, tasks, null, tags)` for the full list, and the override for state.
  - **Row actions:** tap a row for a small action sheet with `Skip for this day` / `Don't skip`, `Rename for this day` (via `prompt`, prefilled), and `Cancel`.
  - **Added items:** shown with the orange `Added` tag, and tapping one offers `Remove`.
  - **Bottom buttons:** `+ Add task for this day` calls `openTaskSheet(store, {dateKey})`. `↺ Back to original` (shown only when the override exists) asks `confirm`, then calls `clearOverride`.
  - `Edit today` from Today lands here with today's date.
- [ ] **Step 3: Check it in the browser pane:**
  - plan a date 3 days ahead with a skip, a rename and an added tagged task
  - the Custom days list shows `3 changes`
  - `Back to original` restores it
  - `Edit today` → add `Meeting 2pm` → Today shows it with `Today only` and keeps existing ticks
- [ ] **Step 4: Commit.** `git add js && git commit -m "feat: custom days and edit today"`

---

### Task 10: History tab

**Files:**
- Create: `js/ui/history.js`

**Interfaces:**
- Consumes: `projectDays`, `shadeLevel`, `currentStreak`, `bestStreak`, `monthPercent`, `tagSummaries`, `monthDays`, `addMonths`, `monthOf`, `weekdayOf`, `store.toggleDone/renamePastItem/itemsFor`, `onDoubleTap`.
- Produces: `render(root, store, nav, params)`. `params = {month?, tagId?, day?}` picks the overview, a tag's detail, or a past day's view.

- [ ] **Step 1: Build the overview** (mockups `plan-history.html` screen 4 and `tags.html` screen 3).
  - **Stats:** three tiles: `🔥 current` streak, `best` streak, and `this month` % (`—` when null).
  - **By tag · this month:** rows from `tagSummaries`, each with a tag chip, a bar in the tag color, and the %. Tapping a row goes to `{tagId}`.
  - **Calendar:** a month calendar with `‹ ›` month arrows, a Monday-first grid with leading blanks from `weekdayOf(first)`. Each cell is shaded by `shadeLevel`:
    - `null` or no data: `#26262a`
    - level 0: `#2a2a2e` with a thin red border
    - levels 1/2/3: `#1d4a33` / `#257a4f` / `#34a26b`
  - Today is outlined in white. Tapping a cell for a date up to today goes to `{day}`.
- [ ] **Step 2: Build the tag detail** (`tags.html` screen 4). It shows `‹ <Tag name>` and the same three stats computed on `projectDays(days, tagId)`. The calendar is shaded in the tag color: level 3 is the full color, levels 1/2 use `tagBg` at increasing alpha, and neutral days are grey. The note reads `Only days with a <Tag> task count.`
- [ ] **Step 3: Build the day view.**
  - **Header:** the date and `done/total`.
  - **Rows:** the same rows as Today. Double-tapping the circle calls `toggleDone`.
  - **Past days only:** tapping the title offers `Rename for this day` via `renamePastItem`.
  - **Today:** the day view for today links to `Edit today`.
- [ ] **Step 4: Check it in the browser pane.** Seed 40 days of history through `window.__store` with `exportData`/`importBackup`, using mixed completion and two tags, then check:
  - the streak numbers match a hand count
  - month arrows cross the year end
  - ticking a forgotten task on a past day repairs the streak at once
  - the Workout tag calendar shows rest days as grey and the streak is unbroken
- [ ] **Step 5: Commit.** `git add js && git commit -m "feat: history with per-tag stats and fixable past days"`

---

### Task 11: Settings: backup, restore, tags

**Files:**
- Create: `js/ui/settings.js`
- Modify: `js/ui/today.js` (banner button calls `runBackup`)

**Interfaces:**
- Consumes: `buildBackup`, `backupFileName`, `parseBackup`, `daysSince`, `store.exportData/importBackup/markBackedUp/saveTag/deleteTag`, `PALETTE`.
- Produces: `render(root, store, nav)`, and `runBackup(store): Promise<boolean>`.
  - `runBackup` builds a `File` (`application/json`). If `navigator.canShare?.({files:[file]})`, it calls `navigator.share({files:[file], title:'Daily Tasks backup'})`. Otherwise it falls back to an `<a download>` with an object URL.
  - On success it calls `markBackedUp()` and returns true. A user cancel (`AbortError`) returns false and records nothing.

- [ ] **Step 1: Build the Backup section.**
  - `Back up now` calls `runBackup`.
  - The status line reads `Last backup: N days ago` (`today` when 0), or `Never backed up`.
  - `Restore from backup` uses a hidden `<input type=file accept="application/json,.json">`, reads it as text, and runs `parseBackup`.
  - On error, show the message and change nothing.
  - On success, `confirm('Replace everything with the backup from <exportedAt local date>? It has <taskCount> tasks and <dayCount> days. This cannot be undone.')`, then `importBackup`.
- [ ] **Step 2: Build the Tags section.**
  - Each live tag row has its chip and name. Tapping it opens a sheet with a name input, the 8 palette swatches, `Save`, and `Delete tag` (`confirm('Delete this tag? Past days keep it.')`).
  - `+ New tag` uses the same sheet.
- [ ] **Step 3: Wire the Today banner's** `Back up now` to `runBackup`.
- [ ] **Step 4: Check it in the browser pane:**
  - a backup downloads `daily-tasks-backup-YYYY-MM-DD.json`, and the banner disappears
  - change data, restore the file, and the data comes back
  - restoring a `.json` with `{"app":"other"}` shows `Not a valid backup file` and the data is unchanged
  - renaming or recoloring a tag shows on Today, and deleting a tag removes the chips from Today but not from History's past days
- [ ] **Step 5: Commit.** `git add js && git commit -m "feat: settings with backup, restore and tag management"`

---

### Task 12: Offline install, icons, README

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `tools/make-icons.mjs`, `icons/icon-180.png`, `icons/icon-192.png`, `icons/icon-512.png`, `README.md`
- Modify: `index.html` (manifest and `apple-touch-icon` links), `js/app.js` (SW registration)

**Interfaces:**
- `sw.js`: `const VERSION = 'v1'`. `CACHE = 'daily-tasks-' + VERSION`.
  - **Install:** pre-cache an explicit `FILES` list of every app file, all relative paths including `./`.
  - **Activate:** delete the other `daily-tasks-*` caches and call `clients.claim()`.
  - **Fetch:** cache-first for same-origin GET, falling back to the network.
  - Bumping `VERSION` is how a release ships, which the README documents.
- `tools/make-icons.mjs`: `node tools/make-icons.mjs` writes the 3 PNGs using only `node:zlib`. The design is a dark `#141416` square with a green `#34a26b` ring and a white check, and it uses no outside assets.
- `manifest.webmanifest`: `name "Daily Tasks"`, `short_name "Tasks"`, `start_url "./"`, `scope "./"`, `display "standalone"`, `background_color`/`theme_color "#141416"`, and the icons.

- [ ] **Step 1: Generate the icons.** Run `node tools/make-icons.mjs`. Expected: three PNG files that open correctly (view `icons/icon-512.png`).
- [ ] **Step 2: Write `sw.js`, the manifest and the links, and register the SW** in app.js with `navigator.serviceWorker?.register('./sw.js')`.
- [ ] **Step 3: Check offline in the browser pane.**
  - Load `http://localhost:8080/` and confirm `navigator.serviceWorker.controller` is set after one reload.
  - Stop `tools/serve.mjs` and reload. The app still loads and shows its data.
  - Check that every file in the repo's `js/` is in `FILES`: run `node -e` with a glob comparison, or check by hand.
- [ ] **Step 4: Write `README.md`.** In plain words, it covers:
  - creating a GitHub repo
  - uploading the files
  - Settings → Pages → Deploy from branch `main` / root
  - opening the `https://<user>.github.io/<repo>/` link in **Safari** on the iPhone
  - Share → **Add to Home Screen**
  - opening it once from the icon while online
  - after that it works offline
  - backups: use **Back up now** weekly, and save to Files/iCloud Drive
  - updating: bump `VERSION` in `sw.js`, push, then open the app twice
  - warning: deleting the Home Screen icon deletes the data, so back up first
- [ ] **Step 5: Run every test.** `npm test` should PASS, and `tests/browser/db.html` should show `PASS`.
- [ ] **Step 6: Commit.** `git add -A && git commit -m "feat: offline install, icons and README"`
