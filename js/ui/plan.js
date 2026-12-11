// Plan tab: Daily list (this file) and Custom days (Task 9).
import { repeatLabel } from '../plan.js';
import { h, tagChip } from './dom.js';
import { openTaskSheet } from './task-sheet.js';

let segment = 'daily';

function dailyList(store) {
  const tasks = store.state.tasks.filter((t) => !t.deletedAt).sort((a, b) => a.order - b.order);
  return [
    h('div', { class: 'lbl' }, 'Your original list'),
    tasks.length
      ? h('ul', { class: 'plan-list' }, tasks.map((t) => h('li', {},
        h('button', { type: 'button', class: 'plan-row', onclick: () => openTaskSheet(store, { task: t }) },
          h('span', { class: 'title' }, t.title),
          tagChip(t, store.state.tags),
          h('span', { class: 'days' }, repeatLabel(t.weekdays))))))
      : h('p', { class: 'empty' }, 'No daily tasks yet.'),
    h('button', { type: 'button', class: 'add-link', onclick: () => openTaskSheet(store, {}) }, '+ Add daily task'),
  ];
}

export function render(root, store, nav, params = {}) {
  if (params.day) {
    // Task 9 replaces this with the day editor.
    root.replaceChildren(h('section', { class: 'placeholder' },
      h('button', { type: 'button', class: 'btn', onclick: () => nav.back() }, '← Back'),
      h('p', { class: 'empty' }, 'Day editor coming soon')));
    return;
  }
  if (params.segment) segment = params.segment;
  const seg = (id, label) => h('button', {
    type: 'button', class: segment === id ? 'on' : '',
    onclick: () => { segment = id; render(root, store, nav, {}); },
  }, label);
  root.replaceChildren(h('section', { class: 'plan' },
    h('h1', {}, 'Plan'),
    h('div', { class: 'seg' }, seg('daily', 'Daily list'), seg('custom', 'Custom days')),
    segment === 'daily' ? dailyList(store) : h('p', { class: 'empty' }, 'Custom days coming soon')));
}
