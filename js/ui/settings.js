// Settings tab: backup, restore and tag management.
import { buildBackup, backupFileName, parseBackup, daysSince } from '../backup.js';
import { PALETTE, nextColor } from '../palette.js';
import { dayKey, daysBetween } from '../dates.js';
import { h, tagChip } from './dom.js';
import { openSheet } from './sheet.js';
import { getThemeChoice, setThemeChoice } from './theme.js';

let backupInFlight = false;

// Share (or download) a backup file. Returns true once it is saved, false if the user cancelled
// or a backup is already in progress.
export async function runBackup(store) {
  if (backupInFlight) return false;
  backupInFlight = true;
  try {
    return await doBackup(store);
  } finally {
    backupInFlight = false;
  }
}

async function doBackup(store) {
  const now = new Date();
  const json = JSON.stringify(buildBackup(store.exportData(), now), null, 2);
  const name = backupFileName(now);
  const file = new File([json], name, { type: 'application/json' });

  let saved = false;
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'DTasks backup' });
      saved = true;
    } catch (err) {
      if (err?.name === 'AbortError' || err?.name === 'InvalidStateError') return false;
      // Any other share failure: fall through to a plain download so the backup is not lost.
    }
  }
  if (!saved) {
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  await store.markBackedUp();
  return true;
}

function lastBackupText(meta) {
  if (daysSince(meta.lastBackupAt, new Date()) === null) return 'Never backed up';
  const days = daysBetween(dayKey(new Date(meta.lastBackupAt), 0), dayKey(new Date(), 0));
  if (days <= 0) return 'Last backup: today';
  return days === 1 ? 'Last backup: 1 day ago' : `Last backup: ${days} days ago`;
}

function openTagSheet(store, tag = null) {
  const st = {
    name: tag?.name ?? '',
    color: tag?.color ?? nextColor(store.state.tags),
    error: '',
    busy: false,
  };
  const content = h('div', { class: 'task-sheet' });
  const close = openSheet(content);

  async function run(action) {
    if (st.busy) return;
    st.busy = true;
    st.error = '';
    try {
      await action();
      close();
      return;
    } catch (err) {
      st.error = String(err?.message ?? err);
    }
    st.busy = false;
    draw();
  }

  const save = () => run(() => store.saveTag({ id: tag?.id, name: st.name, color: st.color }));
  const remove = () => {
    if (!confirm('Delete this tag? Past days keep it.')) return;
    run(() => store.deleteTag(tag.id));
  };

  function draw() {
    const saveBtn = h('button', { type: 'button', class: 'btn-primary', disabled: st.name.trim() === '' || st.busy, onclick: save }, 'Save');
    content.replaceChildren(...[
      h('div', { class: 'grab' }),
      h('div', { class: 'sheet-head' }, h('h2', {}, tag ? 'Edit tag' : 'New tag')),
      h('input', {
        class: 'field', type: 'text', placeholder: 'Tag name', value: st.name, maxlength: 40, 'aria-label': 'Tag name',
        oninput: (e) => { st.name = e.target.value; saveBtn.disabled = st.name.trim() === '' || st.busy; },
      }),
      st.error && h('p', { class: 'form-error', role: 'alert' }, st.error),
      h('div', { class: 'lbl' }, 'Colour'),
      h('div', { class: 'swatches' }, PALETTE.map((c) => h('button', {
        type: 'button',
        class: `swatch${st.color === c ? ' on' : ''}`,
        style: { background: c },
        'aria-label': `Colour ${c}`,
        'aria-pressed': String(st.color === c),
        onclick: () => { st.color = c; draw(); },
      }, st.color === c ? '✓' : ''))),
      saveBtn,
      tag && h('button', { type: 'button', class: 'btn-danger', onclick: remove }, 'Delete tag'),
      h('button', { type: 'button', class: 'btn-quiet', onclick: close }, 'Cancel')].filter(Boolean));
  }
  draw();
}

export function render(root, store) {
  const errorEl = h('p', { class: 'form-error', role: 'alert' });
  let busy = false;

  async function run(action) {
    if (busy) return;
    busy = true;
    errorEl.textContent = '';
    try { await action(); } catch (err) { errorEl.textContent = String(err?.message ?? err); }
    busy = false;
  }

  const fileInput = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true,
    onchange: () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      run(async () => {
        const parsed = parseBackup(await file.text());
        if (!parsed.ok) throw new Error(parsed.error);
        const { exportedAt, taskCount, dayCount } = parsed.summary;
        const when = new Date(exportedAt).toLocaleDateString();
        if (!confirm(`Replace everything with the backup from ${when}? It has ${taskCount} tasks and ${dayCount} days. This cannot be undone.`)) return;
        await store.importBackup(parsed.data);
      });
    },
  });

  const tags = store.state.tags.filter((t) => !t.deletedAt);

  const themeChoice = getThemeChoice();
  const themeBtn = (id, label) => h('button', {
    type: 'button', class: themeChoice === id ? 'on' : '', 'aria-pressed': String(themeChoice === id),
    onclick: () => { setThemeChoice(id); render(root, store); },
  }, label);

  root.replaceChildren(h('section', { class: 'settings' },
    h('h1', {}, 'Settings'),
    h('div', { class: 'lbl' }, 'Appearance'),
    h('div', { class: 'seg', role: 'group', 'aria-label': 'Appearance' },
      themeBtn('dark', 'Dark'), themeBtn('light', 'Light'), themeBtn('system', 'Match iPhone')),
    h('div', { class: 'lbl' }, 'Backup'),
    h('div', { class: 'card backup-card' },
      h('p', { class: `backup-status${store.state.meta.lastBackupAt ? '' : ' warn'}` }, lastBackupText(store.state.meta)),
      h('p', { class: 'backup-hint' }, 'Your tasks live only on this phone. Save a backup to Files or iCloud now and then.'),
      h('button', { type: 'button', class: 'btn-primary', onclick: () => run(() => runBackup(store)) }, 'Back up now'),
      h('button', { type: 'button', class: 'btn-quiet', onclick: () => fileInput.click() }, 'Restore from backup')),
    fileInput,
    errorEl,
    h('div', { class: 'lbl' }, 'Tags'),
    tags.length
      ? h('ul', { class: 'plan-list' }, tags.map((t) => h('li', {},
        h('button', { type: 'button', class: 'plan-row', 'aria-label': `Edit tag ${t.name}`, onclick: () => openTagSheet(store, t) },
          h('span', { class: 'title' }, tagChip({ tagId: t.id }, store.state.tags)),
          h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')))))
      : h('p', { class: 'empty small' }, 'No tags yet'),
    h('button', { type: 'button', class: 'add-link', onclick: () => openTagSheet(store) }, '+ New tag')));
}
