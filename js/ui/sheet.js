// Bottom sheet over a dimmed backdrop. Returns a close function.
import { h } from './dom.js';

export function openSheet(content) {
  const close = () => backdrop.remove();
  const sheet = h('div', { class: 'sheet', role: 'dialog' }, content);
  const backdrop = h('div', { class: 'backdrop', onclick: (e) => e.target === backdrop && close() }, sheet);
  document.body.append(backdrop);
  return close;
}
