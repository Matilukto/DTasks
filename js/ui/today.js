// Today tab: progress ring, streak and today's list.
import { sortForToday } from '../plan.js';
import { projectDays, currentStreak } from '../stats.js';
import { needsBackupReminder, bannerText } from '../backup.js';
import { h, svg, tagChip } from './dom.js';
import { onDoubleTap } from './doubletap.js';
import { runBackup } from './settings.js';
import { reportError } from './toast.js';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function dateParts(key) {
  const [y, m, d] = key.split('-').map(Number);
  return { weekday: WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()], date: `${d} ${MONTHS[m - 1]}` };
}

// Progress ring: a track and, once something is done, a round-capped arc.
const R = 74;
const C = 2 * Math.PI * R;
function ring(done, total) {
  const allDone = total > 0 && done === total;
  return h('div', { class: `ring${allDone ? ' full' : ''}`, role: 'img', 'aria-label': `${done} of ${total} done` },
    svg('svg', { viewBox: '0 0 180 180', 'aria-hidden': 'true' },
      svg('circle', { class: 'ring-track', cx: 90, cy: 90, r: R }),
      done > 0 && svg('circle', {
        class: 'ring-arc', cx: 90, cy: 90, r: R,
        'stroke-dasharray': `${(done / total) * C} ${C}`, transform: 'rotate(-90 90 90)',
      })),
    h('div', { class: 'ring-in' },
      allDone
        ? h('b', { class: 'ring-done' }, 'All done')
        : [h('b', {}, String(done)), h('small', {}, `of ${total} done`)]));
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
  // The whole row is the double-tap target, so a tick doesn't depend on hitting the circle.
  const li = h('li', { class: 'task tappable' },
    h('span', { class: 'hit' }, circle),
    h('span', { class: `title${item.done ? ' done' : ''}` }, item.title),
    tagChip(item, store.state.tags),
    item.source === 'added' && h('span', { class: 'chip only' }, 'Today only'));
  onDoubleTap(li, () => {
    circle.classList.add('pop');
    store.toggleDone(today, item.id)
      .then(() => { ignoreTapsUntil = Date.now() + TICK_GUARD_MS; })
      .catch(reportError);
  });
  return li;
}

export function render(root, store, nav) {
  const today = store.todayKey();
  const now = new Date();
  const items = sortForToday(store.itemsFor(today));
  const done = items.filter((i) => i.done).length;
  const streak = currentStreak(projectDays([...store.state.days.values()]), today);
  const { weekday, date } = dateParts(today);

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
      h('div', { class: 'today-top' },
        h('div', {},
          h('h1', { class: 'big' }, weekday),
          h('div', { class: 'date' }, date)),
        h('div', { class: `streak${streak > 0 ? ' on' : ''}` },
          h('span', { 'aria-hidden': 'true' }, '🔥'),
          h('b', {}, String(streak)),
          h('span', {}, 'day streak'))),
      items.length > 0 && ring(done, items.length),
      h('button', { type: 'button', class: 'btn', onclick: () => nav.go('plan', { day: today }) }, 'Edit today')),
    items.length
      ? list
      : h('p', { class: 'empty' }, 'No tasks today. Add your daily list in Plan.')));
}
