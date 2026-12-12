// History tab: overview (stats, tags, calendar), one tag's detail, and a day view.
import { sortForToday } from '../plan.js';
import { projectDays, shadeLevel, currentStreak, bestStreak, monthPercent, tagSummaries } from '../stats.js';
import { monthDays, addMonths, monthOf, weekdayOf } from '../dates.js';
import { h, tagChip } from './dom.js';
import { onDoubleTap } from './doubletap.js';
import { formatDay } from './day-editor.js';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Theme colours from styles.css, so the calendar follows dark and light mode.
const NEUTRAL = 'var(--cell)';
const GREEN = ['var(--cell-0)', 'var(--g1)', 'var(--g2)', 'var(--g3)'];

function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

function hexRgba(color, alpha) {
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

// Cell paint for a level. `color` is the tag colour in tag detail, null in the overview.
function cellStyle(level, color) {
  if (level === null) return { background: NEUTRAL };
  if (color) {
    if (level === 0) return { background: 'var(--cell-0)', border: `1px solid ${color}` };
    return { background: level === 3 ? color : hexRgba(color, level === 1 ? 0.35 : 0.6) };
  }
  if (level === 0) return { background: GREEN[0], border: '1px solid var(--red)' };
  return { background: GREEN[level] };
}

function stats(projected, today) {
  const pct = monthPercent(projected, monthOf(today), today);
  const tile = (value, label) => h('div', { class: 'st' }, h('b', {}, value), h('small', {}, label));
  return h('div', { class: 'stats' },
    tile(`🔥 ${currentStreak(projected, today)}`, 'day streak'),
    tile(String(bestStreak(projected)), 'best streak'),
    tile(pct === null ? '—' : `${pct}%`, 'this month'));
}

function calendar(projected, month, today, { color = null, onMonth, onDay }) {
  const byDate = new Map(projected.map((d) => [d.date, d]));
  const dates = monthDays(month);
  const cells = [
    ...Array.from({ length: weekdayOf(dates[0]) }, () => h('span')),
    ...dates.map((date) => {
      const d = byDate.get(date);
      const shown = d && date <= today;
      const level = shown ? shadeLevel(d.done, d.total) : null;
      const cls = `sq${date === today ? ' today' : ''}`;
      const style = cellStyle(level, color);
      const num = String(Number(date.slice(8)));
      if (!shown) return h('div', { class: cls, style }, num);
      return h('button', { type: 'button', class: cls, style, 'aria-label': formatDay(date), onclick: () => onDay(date) }, num);
    }),
  ];
  return h('div', { class: 'cal-wrap' },
    h('div', { class: 'cal-head' },
      h('button', { type: 'button', class: 'sq-btn', 'aria-label': 'Previous month', onclick: () => onMonth(addMonths(month, -1)) }, '‹'),
      h('span', { class: 'lbl cal-title' }, monthLabel(month)),
      h('button', { type: 'button', class: 'sq-btn', 'aria-label': 'Next month', onclick: () => onMonth(addMonths(month, 1)) }, '›')),
    h('div', { class: 'cal' },
      ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w) => h('span', { class: 'wk' }, w)),
      cells));
}

function overview(root, store, nav, params) {
  const today = store.todayKey();
  const month = params.month ?? monthOf(today);
  const days = [...store.state.days.values()];
  const projected = projectDays(days);
  const summaries = tagSummaries(days, store.state.tags, monthOf(today), today);

  root.replaceChildren(h('section', { class: 'history' },
    h('h1', {}, 'History'),
    stats(projected, today),
    h('div', { class: 'lbl' }, 'This month by tag'),
    summaries.length
      ? summaries.map(({ tag, percent }) => h('button', {
        type: 'button', class: 'tag-row', onclick: () => nav.go('history', { tagId: tag.id }),
      },
      tagChip({ tagId: tag.id }, store.state.tags),
      h('span', { class: 'bar' }, h('i', { style: { width: `${percent}%`, background: tag.color } })),
      h('span', { class: 'pct' }, `${percent}%`)))
      : h('p', { class: 'empty small' }, 'No tagged tasks finished this month yet.'),
    calendar(projected, month, today, {
      onMonth: (m) => nav.go('history', { month: m }),
      onDay: (day) => nav.go('history', { day }),
    }),
    h('div', { class: 'lbl' }, 'Tap a day to see what you did')));
}

function tagDetail(root, store, nav, params) {
  const tag = store.state.tags.find((t) => t.id === params.tagId && !t.deletedAt);
  const back = h('button', { type: 'button', class: 'back-link', onclick: () => nav.back() }, `‹ ${tag ? tag.name : 'History'}`);
  if (!tag) {
    root.replaceChildren(h('section', { class: 'history' }, back, h('p', { class: 'empty' }, 'This tag no longer exists.')));
    return;
  }
  const today = store.todayKey();
  const month = params.month ?? monthOf(today);
  const projected = projectDays([...store.state.days.values()], tag.id);
  root.replaceChildren(h('section', { class: 'history' },
    back,
    stats(projected, today),
    calendar(projected, month, today, {
      color: tag.color,
      onMonth: (m) => nav.go('history', { tagId: tag.id, month: m }),
      onDay: (day) => nav.go('history', { day }),
    }),
    h('p', { class: 'note' }, `Only days with a ${tag.name} task count.`)));
}

function dayView(root, store, nav, dateKey) {
  const today = store.todayKey();
  const isToday = dateKey === today;
  const items = sortForToday(store.itemsFor(dateKey));
  const done = items.filter((i) => i.done).length;
  const errorEl = h('p', { class: 'form-error', role: 'alert' });

  // Run a store action; show any error inline instead of leaving a rejected promise.
  async function run(action) {
    errorEl.textContent = '';
    try { await action(); } catch (err) { errorEl.textContent = String(err?.message ?? err); }
  }

  function rename(item) {
    const next = prompt('Rename for this day', item.title);
    if (next == null || next.trim() === '' || next === item.title) return;
    run(() => store.renamePastItem(dateKey, item.id, next));
  }

  const row = (item) => {
    const circle = h('button', {
      class: `circle${item.done ? ' on' : ''}`, type: 'button',
      'aria-label': `${item.done ? 'Untick' : 'Tick'} ${item.title} (double-tap)`,
    }, item.done ? '✓' : '');
    const hit = h('span', { class: 'hit' }, circle);
    onDoubleTap(hit, () => {
      circle.classList.add('pop');
      run(() => store.toggleDone(dateKey, item.id));
    });
    const titleCls = `title${item.done ? ' done' : ''}`;
    return h('li', { class: 'task' },
      hit,
      isToday
        ? h('span', { class: titleCls }, item.title)
        : h('button', { type: 'button', class: `${titleCls} title-btn`, onclick: () => rename(item) }, item.title),
      tagChip(item, store.state.tags),
      item.source === 'added' && h('span', { class: 'chip only' }, isToday ? 'Today only' : 'Added'));
  };

  root.replaceChildren(h('section', { class: 'history' },
    h('button', { type: 'button', class: 'back-link', onclick: () => nav.back() }, '‹ History'),
    h('header', { class: 'day-head' },
      h('h1', {}, formatDay(dateKey)),
      h('span', { class: 'day-count' }, `${done}/${items.length}`)),
    isToday && h('button', { type: 'button', class: 'add-link', onclick: () => nav.go('plan', { day: today }) }, 'Edit today'),
    items.length
      ? h('ul', { class: 'tasks' }, items.map(row))
      : h('p', { class: 'empty' }, 'No tasks on this day.'),
    errorEl,
    !isToday && items.length > 0 && h('p', { class: 'note' }, 'Double-tap a circle to tick it. Tap a title to rename it for this day.')));
}

export function render(root, store, nav, params = {}) {
  if (params.day) dayView(root, store, nav, params.day);
  else if (params.tagId) tagDetail(root, store, nav, params);
  else overview(root, store, nav, params);
}
