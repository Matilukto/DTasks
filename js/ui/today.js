// Today tab: progress ring, streak and today's list.
import { sortForToday } from '../plan.js';
import { projectDays, currentStreak } from '../stats.js';
import { needsBackupReminder, bannerText } from '../backup.js';
import { h, tagChip } from './dom.js';
import { onDoubleTap } from './doubletap.js';
import { runBackup } from './settings.js';
import { reportError } from './toast.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateLabel(key) {
  const [y, m, d] = key.split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${MONTHS[m - 1]}`;
}

// After a tick the row jumps to the bottom and the next one slides under the finger, so
// taps on the list are ignored briefly. Module-level because every tick redraws the list.
const TICK_GUARD_MS = 400;
let ignoreTapsUntil = 0;

function row(item, today, store) {
  const circle = h('button', {
    class: `circle${item.done ? ' on' : ''}`,
    type: 'button',
    'aria-label': `${item.done ? 'Untick' : 'Tick'} ${item.title} (double-tap)`,
  }, item.done ? '✓' : '');
  const hit = h('span', { class: 'hit' }, circle);
  onDoubleTap(hit, () => {
    circle.classList.add('pop');
    store.toggleDone(today, item.id)
      .then(() => { ignoreTapsUntil = Date.now() + TICK_GUARD_MS; })
      .catch(reportError);
  });
  return h('li', { class: 'task' },
    hit,
    h('span', { class: `title${item.done ? ' done' : ''}` }, item.title),
    tagChip(item, store.state.tags),
    item.source === 'added' && h('span', { class: 'chip only' }, 'Today only'));
}

export function render(root, store, nav) {
  const today = store.todayKey();
  const now = new Date();
  const items = sortForToday(store.itemsFor(today));
  const done = items.filter((i) => i.done).length;
  const streak = currentStreak(projectDays([...store.state.days.values()]), today);
  const pct = items.length ? (done / items.length) * 100 : 0;

  const banner = needsBackupReminder(store.state.meta, now, today) && h('div', { class: 'banner' },
    h('span', {}, bannerText(store.state.meta, now)),
    h('button', {
      type: 'button', class: 'btn',
      onclick: async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try { await runBackup(store); } catch (err) { alert(String(err?.message ?? err)); }
        btn.disabled = false;
      },
    }, 'Back up now'),
    h('button', { type: 'button', class: 'x', 'aria-label': 'Dismiss', onclick: () => store.dismissBanner().catch(reportError) }, '×'));

  const list = h('ul', { class: 'tasks' }, items.map((i) => row(i, today, store)));
  // Capture phase: runs before any row's own tap handling.
  list.addEventListener('pointerup', (e) => {
    if (Date.now() < ignoreTapsUntil) e.stopPropagation();
  }, true);

  root.replaceChildren(h('section', { class: 'today' },
    banner,
    h('header', { class: 'today-head' },
      h('div', { class: 'date' }, dateLabel(today)),
      h('div', { class: 'ring', style: `--pct:${pct}%` },
        h('div', { class: 'ring-in' }, `${done}/${items.length}`)),
      h('div', { class: 'streak' }, `🔥 ${streak}-day streak`),
      h('button', { type: 'button', class: 'btn', onclick: () => nav.go('plan', { day: today }) }, 'Edit today')),
    items.length
      ? list
      : h('p', { class: 'empty' }, 'No tasks today. Add your daily list in Plan.')));
}
