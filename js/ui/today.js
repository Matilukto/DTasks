// Today tab: progress ring, streak and today's list.
import { sortForToday } from '../plan.js';
import { projectDays, currentStreak } from '../stats.js';
import { needsBackupReminder, bannerText } from '../backup.js';
import { h, tagChip } from './dom.js';
import { onDoubleTap } from './doubletap.js';
import { runBackup } from './settings.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dateLabel(key) {
  const [y, m, d] = key.split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${MONTHS[m - 1]}`;
}

function row(item, today, store) {
  const circle = h('button', {
    class: `circle${item.done ? ' on' : ''}`,
    type: 'button',
    'aria-label': `${item.done ? 'Untick' : 'Tick'} ${item.title} (double-tap)`,
  }, item.done ? '✓' : '');
  onDoubleTap(circle, () => {
    circle.classList.add('pop');
    store.toggleDone(today, item.id);
  });
  return h('li', { class: 'task' },
    circle,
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
    h('button', { type: 'button', class: 'x', 'aria-label': 'Dismiss', onclick: () => store.dismissBanner() }, '×'));

  root.replaceChildren(h('section', { class: 'today' },
    banner,
    h('header', { class: 'today-head' },
      h('div', { class: 'date' }, dateLabel(today)),
      h('div', { class: 'ring', style: `--pct:${pct}%` },
        h('div', { class: 'ring-in' }, `${done}/${items.length}`)),
      h('div', { class: 'streak' }, `🔥 ${streak}-day streak`),
      h('button', { type: 'button', class: 'btn', onclick: () => nav.go('plan', { day: today }) }, 'Edit today')),
    items.length
      ? h('ul', { class: 'tasks' }, items.map((i) => row(i, today, store)))
      : h('p', { class: 'empty' }, 'No tasks today. Add your daily list in Plan.')));
}
