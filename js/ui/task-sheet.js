// Task edit sheet. {task} edits a daily task; {dateKey} adds a one-off task for that day.
import { h } from './dom.js';
import { openSheet } from './sheet.js';
import { tagBg } from '../palette.js';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const DAY_LABELS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function openTaskSheet(store, { task = null, dateKey = null } = {}) {
  const oneOff = dateKey != null;
  const existing = !oneOff && task ? task : null;
  const st = {
    name: existing?.title ?? '',
    days: new Set(existing?.weekdays ?? [0, 1, 2, 3, 4, 5, 6]),
    tagId: existing?.tagId ?? null,
    error: '',
    busy: false,
  };
  const content = h('div', { class: 'task-sheet' });
  const close = openSheet(content);

  // Run a store action, show any error under the input, close on success when asked.
  async function run(action, { closeAfter = false } = {}) {
    if (st.busy) return;
    st.busy = true;
    st.error = '';
    try {
      await action();
      if (closeAfter) { close(); return; }
    } catch (err) {
      st.error = String(err?.message ?? err);
    }
    st.busy = false;
    draw();
  }

  const canSave = () => st.name.trim() !== '' && (oneOff || st.days.size > 0);

  const save = () => run(async () => {
    if (oneOff) await store.addForDay(dateKey, { title: st.name, tagId: st.tagId });
    else await store.saveTask({ id: existing?.id, title: st.name, weekdays: [...st.days], tagId: st.tagId });
  }, { closeAfter: true });

  const newTag = () => {
    const name = prompt('Tag name');
    if (name == null || name.trim() === '') return;
    run(async () => { st.tagId = (await store.saveTag({ name })).id; });
  };

  const remove = () => {
    if (!confirm('Delete this task? Past days keep it.')) return;
    run(() => store.deleteTask(existing.id), { closeAfter: true });
  };

  function draw() {
    const input = h('input', {
      class: 'field', type: 'text', placeholder: oneOff ? 'Task for this day' : 'Task name',
      value: st.name, maxlength: 120, 'aria-label': 'Task name',
      oninput: (e) => { st.name = e.target.value; saveBtn.disabled = !canSave(); },
    });
    const saveBtn = h('button', { type: 'button', class: 'btn-primary', disabled: !canSave() || st.busy, onclick: save }, 'Save');

    const tags = store.state.tags.filter((t) => !t.deletedAt);
    const chips = [
      h('button', { type: 'button', class: `pick${st.tagId == null ? ' on' : ''}`, onclick: () => { st.tagId = null; draw(); } }, 'None'),
      ...tags.map((t) => h('button', {
        type: 'button',
        class: `pick${st.tagId === t.id ? ' on' : ''}`,
        style: { color: t.color, background: tagBg(t.color), borderColor: st.tagId === t.id ? t.color : 'transparent' },
        onclick: () => { st.tagId = t.id; draw(); },
      }, t.name)),
      h('button', { type: 'button', class: 'pick new', onclick: newTag }, '+ New tag'),
    ];

    content.replaceChildren(...[
      h('div', { class: 'grab' }),
      h('div', { class: 'sheet-head' },
        h('h2', {}, oneOff ? 'Add task for this day' : existing ? 'Edit daily task' : 'New daily task'),
        existing && h('div', { class: 'reorder' },
          h('button', { type: 'button', class: 'sq-btn', 'aria-label': 'Move up', onclick: () => run(() => store.moveTask(existing.id, -1)) }, '↑'),
          h('button', { type: 'button', class: 'sq-btn', 'aria-label': 'Move down', onclick: () => run(() => store.moveTask(existing.id, 1)) }, '↓'))),
      input,
      st.error && h('p', { class: 'form-error', role: 'alert' }, st.error),
      !oneOff && h('div', { class: 'lbl' }, 'Repeats on'),
      !oneOff && h('div', { class: 'weekdays' }, LETTERS.map((l, i) => h('button', {
        type: 'button',
        class: `wd${st.days.has(i) ? ' on' : ''}`,
        'aria-label': DAY_LABELS[i],
        'aria-pressed': String(st.days.has(i)),
        onclick: () => { if (st.days.has(i)) st.days.delete(i); else st.days.add(i); draw(); },
      }, l))),
      h('div', { class: 'lbl' }, 'Tag'),
      h('div', { class: 'picks' }, chips),
      saveBtn,
      existing && h('button', { type: 'button', class: 'btn-danger', onclick: remove }, 'Delete task'),
      h('button', { type: 'button', class: 'btn-quiet', onclick: close }, 'Cancel')].filter(Boolean));
  }
  draw();
}
