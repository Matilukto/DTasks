// Plan tab: Daily list (this file) and Custom days (Task 9).
import { repeatLabel } from '../plan.js';
import { h, tagChip } from './dom.js';
import { openTaskSheet } from './task-sheet.js';
import { renderDayEditor, formatDay } from './day-editor.js';

let segment = 'daily';
let lastParams = null; // params object last applied, so a store re-render never undoes the user's segment choice

function dailyList(store) {
  const tasks = store.state.tasks.filter((t) => !t.deletedAt).sort((a, b) => a.order - b.order);
  return [
    h('div', { class: 'lbl' }, 'Your original list'),
    tasks.length
      ? h('ul', { class: 'plan-list' }, tasks.map((t) => h('li', {},
        h('button', { type: 'button', class: 'plan-row', onclick: () => openTaskSheet(store, { task: t }) },
          h('span', { class: 'title' }, t.title),
          tagChip(t, store.state.tags),
          h('span', { class: 'days' }, repeatLabel(t.weekdays)),
          h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')))))
      : h('p', { class: 'empty' }, 'No daily tasks yet.'),
    h('button', { type: 'button', class: 'add-link', onclick: () => openTaskSheet(store, {}) }, '+ Add daily task'),
  ];
}

function customDays(store, nav) {
  const today = store.todayKey();
  const dates = store.customDates();
  const error = h('p', { class: 'form-error', role: 'alert' });
  // The native date input sits invisibly over a styled row, so tapping anywhere opens the iOS picker.
  const input = h('input', {
    class: 'date-input', type: 'date', min: today, 'aria-label': 'Choose a day to change',
    onchange: (e) => {
      const value = e.target.value;
      if (!value) return;
      if (value < today) { error.textContent = 'Pick today or a later date.'; return; }
      nav.go('plan', { day: value });
    },
  });
  return [
    h('label', { class: 'date-pick' },
      h('span', { class: 'date-pick-text' }, 'Choose a day to change'),
      h('span', { class: 'chev', 'aria-hidden': 'true' }, '›'),
      input),
    error,
    dates.length
      ? h('ul', { class: 'plan-list custom-list' }, dates.map((d) => h('li', {},
        h('button', { type: 'button', class: 'plan-row', onclick: () => nav.go('plan', { day: d.date }) },
          h('span', { class: 'title' }, formatDay(d.date)),
          h('span', { class: 'days' }, `${d.changes} ${d.changes === 1 ? 'change' : 'changes'}`),
          h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')))))
      : h('p', { class: 'empty' }, 'No custom days yet. Choose a day above to skip, rename or add tasks for it.'),
  ];
}

export function render(root, store, nav, params = {}) {
  if (params.day) {
    renderDayEditor(root, store, nav, params.day);
    return;
  }
  if (params !== lastParams) {
    lastParams = params;
    if (params.segment) segment = params.segment;
  }
  const seg = (id, label) => h('button', {
    type: 'button', class: segment === id ? 'on' : '',
    onclick: () => { segment = id; render(root, store, nav, params); },
  }, label);
  root.replaceChildren(h('section', { class: 'plan' },
    h('h1', {}, 'Plan'),
    h('div', { class: 'seg' }, seg('daily', 'Daily list'), seg('custom', 'Custom days')),
    segment === 'daily' ? dailyList(store) : customDays(store, nav)));
}
