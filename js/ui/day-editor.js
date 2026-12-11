// Day editor: change the list for one day (today or later) without touching the daily list.
import { planForDate, countChanges } from '../plan.js';
import { h, tagChip } from './dom.js';
import { openSheet } from './sheet.js';
import { openTaskSheet } from './task-sheet.js';

const fmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

// 'Thu, 17 Dec' for a 'YYYY-MM-DD' key.
export function formatDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  const part = Object.fromEntries(fmt.formatToParts(new Date(y, m - 1, d)).map((p) => [p.type, p.value]));
  return `${part.weekday}, ${part.day} ${part.month}`;
}

export function renderDayEditor(root, store, nav, dateKey) {
  const back = h('button', { type: 'button', class: 'back-link', onclick: () => nav.back() }, '‹ Back');
  if (dateKey < store.todayKey()) {
    root.replaceChildren(h('section', { class: 'plan' }, back,
      h('p', { class: 'empty' }, 'Past days can be fixed in History.')));
    return;
  }

  const tagsById = new Map(store.state.tags.filter((t) => !t.deletedAt).map((t) => [t.id, t]));
  const override = store.state.overrides.get(dateKey) ?? null;
  const skipped = new Set(override?.skipped ?? []);
  const renamed = override?.renamed ?? {};
  const originals = planForDate(dateKey, store.state.tasks, null, tagsById);
  const added = planForDate(dateKey, [], override, tagsById);
  const errorEl = h('p', { class: 'form-error', role: 'alert' });

  // Run a store action; show any error inline instead of leaving a rejected promise.
  async function run(action) {
    errorEl.textContent = '';
    try { await action(); } catch (err) { errorEl.textContent = String(err?.message ?? err); }
  }

  function actionSheet(title, buttons) {
    const close = openSheet(h('div', { class: 'task-sheet' },
      h('div', { class: 'grab' }),
      h('div', { class: 'sheet-head' }, h('h2', {}, title)),
      buttons.map(([label, fn, cls]) => h('button', {
        type: 'button', class: cls ?? 'sheet-action', onclick: () => { close(); fn(); },
      }, label)),
      h('button', { type: 'button', class: 'btn-quiet', onclick: () => close() }, 'Cancel')));
  }

  function rename(item) {
    const next = prompt('Rename for this day', item.title);
    if (next == null) return;
    run(() => store.renameForDay(dateKey, item.id, next));
  }

  const openOriginal = (item) => actionSheet(item.title, [
    skipped.has(item.id)
      ? ["Don't skip", () => run(() => store.skipForDay(dateKey, item.id, false))]
      : ['Skip for this day', () => run(() => store.skipForDay(dateKey, item.id, true))],
    ['Rename for this day', () => rename(item)],
  ]);

  const openAdded = (item) => actionSheet(item.title, [
    ['Remove', () => run(() => store.removeAdded(dateKey, item.id)), 'sheet-action danger'],
  ]);

  const row = (item, { isSkipped = false, isAdded = false }) => h('li', {},
    h('button', { type: 'button', class: 'plan-row', onclick: () => (isAdded ? openAdded(item) : openOriginal(item)) },
      h('span', { class: `title${isSkipped ? ' struck' : ''}` }, item.title),
      tagChip(item, store.state.tags),
      isSkipped && h('span', { class: 'chip skip' }, 'Skipped'),
      isAdded && h('span', { class: 'chip only' }, 'Added')));

  // planForDate with no override lists every original, skipped ones included.
  const rows = [
    ...originals.map((t) => row({ ...t, title: renamed[t.id] ?? t.title }, { isSkipped: skipped.has(t.id) })),
    ...added.map((a) => row(a, { isAdded: true })),
  ];

  root.replaceChildren(h('section', { class: 'plan' },
    back,
    h('h1', {}, formatDay(dateKey)),
    rows.length ? h('ul', { class: 'plan-list' }, rows) : h('p', { class: 'empty' }, 'Nothing planned for this day.'),
    errorEl,
    h('button', { type: 'button', class: 'add-link', onclick: () => openTaskSheet(store, { dateKey }) }, '+ Add task for this day'),
    countChanges(override) > 0 && h('button', {
      type: 'button', class: 'add-link muted',
      onclick: () => { if (confirm('Discard all changes for this day?')) run(() => store.clearOverride(dateKey)); },
    }, '↺ Back to original')));
}
