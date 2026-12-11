// One shared error surface: a small toast above the tab bar.
import { h } from './dom.js';

const SAVE_FAILED = "Couldn't save. Close and reopen the app.";
let timer = null;

export function showToast(message) {
  document.querySelector('.toast')?.remove();
  clearTimeout(timer);
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  timer = setTimeout(() => el.remove(), 3000);
}

// Storage failures (IndexedDB DOMExceptions) get the fixed message; other errors speak for themselves.
export function errorMessage(err) {
  const storage = (typeof DOMException !== 'undefined' && err instanceof DOMException) || err?.name === 'InvalidStateError';
  return storage ? SAVE_FAILED : String(err?.message ?? err);
}

export const reportError = (err) => showToast(errorMessage(err));
