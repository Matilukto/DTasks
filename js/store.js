// App store: all state and every change. UI code calls only this.
import { dayKey, addDays, daysBetween } from './dates.js';
import { planForDate, mergeSnapshot, countChanges } from './plan.js';
import { nextColor } from './palette.js';
import { defaultMeta } from './backup.js';

const NOT_VALID = 'Not a valid backup file';

export function createStore(repo, clock = () => new Date()) {
  const state = {
    tags: [],
    tasks: [],
    overrides: new Map(),
    days: new Map(),
    meta: defaultMeta(),
  };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());

  // Every mutator runs one at a time, so overlapping calls never build on stale state.
  // A rejected call rejects for its caller but does not block later calls.
  let queue = Promise.resolve();
  // Before each mutation (unless prep is false) the day is brought up to date, so a tick after 3 am
  // never lands in a missing day and a new task never leaks into the days that get filled.
  const serial = (fn, { prep = true } = {}) => (...args) => {
    const exec = async () => {
      if (prep) await refreshToday();
      return fn(...args);
    };
    const run = queue.then(exec, exec);
    queue = run.catch(() => {});
    return run;
  };

  const todayKey = () => dayKey(clock());
  const liveTagsById = () => new Map(state.tags.filter((t) => !t.deletedAt).map((t) => [t.id, t]));
  const plan = (date) => planForDate(date, state.tasks, state.overrides.get(date) ?? null, liveTagsById());

  async function saveDay(day) {
    await repo.put('days', day);
    state.days.set(day.date, day);
  }

  // Store a nothing-done snapshot for every day after the latest stored day, up to yesterday.
  async function fillGap() {
    if (state.days.size === 0) return false;
    const today = todayKey();
    const latest = [...state.days.keys()].sort().at(-1);
    if (latest >= today) return false;
    for (let n = 1; n < daysBetween(latest, today); n++) {
      const date = addDays(latest, n);
      await saveDay({ date, items: plan(date) });
    }
    return daysBetween(latest, today) > 1;
  }

  // Rebuild today's snapshot from the current plan, keeping ticks. Returns true if anything changed.
  async function refreshToday() {
    const filled = await fillGap();
    const date = todayKey();
    const old = state.days.get(date);
    const items = mergeSnapshot(old?.items ?? [], plan(date));
    if (old && JSON.stringify(old.items) === JSON.stringify(items)) return filled;
    await saveDay({ date, items });
    return true;
  }

  async function finish(refresh = true) {
    if (refresh) await refreshToday();
    emit();
  }

  function requirePlannable(dateKey) {
    if (dateKey < todayKey()) throw new Error('Past days cannot be planned');
  }

  async function saveOverride(date, override) {
    if (countChanges(override) === 0) {
      await repo.remove('overrides', date);
      state.overrides.delete(date);
    } else {
      await repo.put('overrides', override);
      state.overrides.set(date, override);
    }
  }

  const emptyOverride = (date) => ({ date, skipped: [], renamed: {}, added: [] });
  const cloneOverride = (date) => structuredClone(state.overrides.get(date) ?? emptyOverride(date));

  async function loadInner() {
    const [tags, tasks, overrides, days, metas] = await Promise.all(
      ['tags', 'tasks', 'overrides', 'days', 'meta'].map((s) => repo.getAll(s)),
    );
    state.tags = tags;
    state.tasks = tasks;
    state.overrides = new Map(overrides.map((o) => [o.date, o]));
    state.days = new Map(days.map((d) => [d.date, d]));
    state.meta = metas.find((m) => m.key === 'meta') ?? defaultMeta();
    await ensureDays();
  }

  async function ensureDays() {
    if (await refreshToday()) emit();
  }

  function itemsFor(dateKey) {
    const stored = state.days.get(dateKey);
    if (dateKey <= todayKey()) return stored ? stored.items : dateKey === todayKey() ? plan(dateKey) : [];
    return plan(dateKey);
  }

  async function toggleDone(dateKey, itemId) {
    if (dateKey > todayKey()) throw new Error('Cannot tick a future day');
    const day = state.days.get(dateKey);
    const item = day?.items.find((i) => i.id === itemId);
    if (!item) throw new Error('No such item');
    await saveDay({ ...day, items: day.items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)) });
    emit();
  }

  async function renamePastItem(dateKey, itemId, title) {
    if (dateKey >= todayKey()) throw new Error('Only past days can be renamed here');
    const day = state.days.get(dateKey);
    if (!day?.items.some((i) => i.id === itemId)) throw new Error('No such item');
    const clean = title.trim();
    if (!clean) throw new Error('Title is required');
    await saveDay({ ...day, items: day.items.map((i) => (i.id === itemId ? { ...i, title: clean } : i)) });
    emit();
  }

  async function saveTask({ id, title, weekdays, tagId = null }) {
    const clean = (title ?? '').trim();
    if (!clean) throw new Error('Title is required');
    const days = [...new Set(weekdays ?? [])].sort((a, b) => a - b);
    if (days.length === 0) throw new Error('Pick at least one day');
    let task = id ? state.tasks.find((t) => t.id === id) : null;
    const editing = Boolean(task);
    if (editing) {
      task = { ...task, title: clean, weekdays: days, tagId: tagId ?? null };
    } else {
      const order = state.tasks.reduce((m, t) => Math.max(m, t.order), -1) + 1;
      task = {
        id: id ?? crypto.randomUUID(),
        title: clean,
        weekdays: days,
        tagId: tagId ?? null,
        order,
        createdAt: clock().toISOString(),
      };
    }
    await repo.put('tasks', task);
    state.tasks = editing ? state.tasks.map((t) => (t.id === id ? task : t)) : [...state.tasks, task];
    await finish();
    return task;
  }

  async function deleteTask(id) {
    const task = state.tasks.find((t) => t.id === id);
    if (!task) return;
    const next = { ...task, deletedAt: clock().toISOString() };
    await repo.put('tasks', next);
    state.tasks = state.tasks.map((t) => (t.id === id ? next : t));
    await finish();
  }

  async function moveTask(id, dir) {
    const live = state.tasks.filter((t) => !t.deletedAt).sort((a, b) => a.order - b.order);
    const i = live.findIndex((t) => t.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= live.length) return;
    const a = { ...live[i], order: live[j].order };
    const b = { ...live[j], order: live[i].order };
    await repo.put('tasks', a);
    await repo.put('tasks', b);
    state.tasks = state.tasks.map((t) => (t.id === a.id ? a : t.id === b.id ? b : t));
    await finish();
  }

  async function skipForDay(dateKey, taskId, skipped) {
    requirePlannable(dateKey);
    const o = cloneOverride(dateKey);
    o.skipped = o.skipped.filter((id) => id !== taskId);
    if (skipped) o.skipped.push(taskId);
    await saveOverride(dateKey, o);
    await finish();
  }

  async function renameForDay(dateKey, taskId, title) {
    requirePlannable(dateKey);
    const o = cloneOverride(dateKey);
    const clean = (title ?? '').trim();
    const original = state.tasks.find((t) => t.id === taskId)?.title;
    if (clean && clean !== original) o.renamed[taskId] = clean;
    else delete o.renamed[taskId];
    await saveOverride(dateKey, o);
    await finish();
  }

  async function addForDay(dateKey, { title, tagId = null }) {
    requirePlannable(dateKey);
    const clean = (title ?? '').trim();
    if (!clean) throw new Error('Title is required');
    const o = cloneOverride(dateKey);
    const id = crypto.randomUUID();
    o.added.push({ id, title: clean, tagId: tagId ?? null });
    await saveOverride(dateKey, o);
    await finish();
    return id;
  }

  async function removeAdded(dateKey, addedId) {
    requirePlannable(dateKey);
    const o = cloneOverride(dateKey);
    o.added = o.added.filter((a) => a.id !== addedId);
    await saveOverride(dateKey, o);
    await finish();
  }

  async function clearOverride(dateKey) {
    requirePlannable(dateKey);
    await saveOverride(dateKey, emptyOverride(dateKey));
    await finish();
  }

  function customDates() {
    const today = todayKey();
    return [...state.overrides.values()]
      .filter((o) => o.date >= today)
      .map((o) => ({ date: o.date, changes: countChanges(o) }))
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  }

  async function saveTag({ id, name, color }) {
    const clean = (name ?? '').trim();
    if (!clean) throw new Error('Name is required');
    const existing = id ? state.tags.find((t) => t.id === id) : null;
    let tag;
    if (existing) tag = { ...existing, name: clean, color: color ?? existing.color };
    else tag = { id: id ?? crypto.randomUUID(), name: clean, color: color ?? nextColor(state.tags) };
    await repo.put('tags', tag);
    state.tags = existing ? state.tags.map((t) => (t.id === id ? tag : t)) : [...state.tags, tag];
    await finish();
    return tag;
  }

  async function deleteTag(id) {
    const tag = state.tags.find((t) => t.id === id);
    if (!tag) return;
    const next = { ...tag, deletedAt: clock().toISOString() };
    await repo.put('tags', next);
    state.tags = state.tags.map((t) => (t.id === id ? next : t));
    for (const task of state.tasks.filter((t) => t.tagId === id)) {
      const cleared = { ...task, tagId: null };
      await repo.put('tasks', cleared);
      state.tasks = state.tasks.map((t) => (t.id === task.id ? cleared : t));
    }
    const today = todayKey();
    for (const o of [...state.overrides.values()]) {
      if (o.date < today || !o.added.some((a) => a.tagId === id)) continue;
      await saveOverride(o.date, { ...o, added: o.added.map((a) => (a.tagId === id ? { ...a, tagId: null } : a)) });
    }
    await finish();
  }

  async function saveMeta(patch) {
    const next = { ...state.meta, ...patch };
    await repo.put('meta', next);
    state.meta = next;
    emit();
  }

  const markBackedUp = () => saveMeta({ lastBackupAt: clock().toISOString() });
  const dismissBanner = () => saveMeta({ bannerDismissedOn: todayKey() });

  function exportData() {
    return structuredClone({
      tags: state.tags,
      tasks: state.tasks,
      overrides: [...state.overrides.values()],
      days: [...state.days.values()],
      meta: state.meta,
    });
  }

  async function importBackup(data) {
    const ok = data && ['tags', 'tasks', 'overrides', 'days'].every((k) => Array.isArray(data[k]));
    if (!ok) throw new Error(NOT_VALID);
    await repo.replaceAll({ ...data, meta: { ...defaultMeta(), ...data.meta, key: 'meta' } });
    await loadInner();
    emit();
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return {
    state, todayKey, itemsFor, customDates, exportData, subscribe,
    load: serial(loadInner, { prep: false }),
    ensureDays: serial(ensureDays, { prep: false }),
    toggleDone: serial(toggleDone),
    renamePastItem: serial(renamePastItem),
    saveTask: serial(saveTask),
    deleteTask: serial(deleteTask),
    moveTask: serial(moveTask),
    skipForDay: serial(skipForDay),
    renameForDay: serial(renameForDay),
    addForDay: serial(addForDay),
    removeAdded: serial(removeAdded),
    clearOverride: serial(clearOverride),
    saveTag: serial(saveTag),
    deleteTag: serial(deleteTag),
    markBackedUp: serial(markBackedUp),
    dismissBanner: serial(dismissBanner),
    importBackup: serial(importBackup, { prep: false }),
  };
}
