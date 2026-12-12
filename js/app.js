// App shell: tab bar, routing, store wiring.
import { createStore } from './store.js';
import { openIdbRepo } from './db.js';
import { h, icon } from './ui/dom.js';
import { reportError } from './ui/toast.js';
import { applyTheme } from './ui/theme.js';
import * as today from './ui/today.js';
import * as plan from './ui/plan.js';
import * as history from './ui/history.js';
import * as settings from './ui/settings.js';

const TABS = [
  { id: 'today', label: 'Today', icon: [['circle', { cx: 12, cy: 12, r: 9 }], ['path', { d: 'M8 12.5l2.7 2.7L16.2 9.6' }]] },
  { id: 'plan', label: 'Plan', icon: [['path', { d: 'M9.5 6.5H20M9.5 12H20M9.5 17.5H20' }], ['circle', { cx: 5, cy: 6.5, r: 1.2 }], ['circle', { cx: 5, cy: 12, r: 1.2 }], ['circle', { cx: 5, cy: 17.5, r: 1.2 }]] },
  { id: 'history', label: 'History', icon: [['rect', { x: 3.5, y: 5, width: 17, height: 15.5, rx: 3.5 }], ['path', { d: 'M3.5 10h17M8 3v3.5M16 3v3.5' }]] },
  { id: 'settings', label: 'Settings', icon: [['path', { d: 'M4 7.5h9M18.5 7.5H20M4 16.5h2.5M11.5 16.5H20' }], ['circle', { cx: 15.8, cy: 7.5, r: 2.4 }], ['circle', { cx: 9, cy: 16.5, r: 2.4 }]] },
];

const modules = { today, plan, history, settings };

function showError(err) {
  document.body.replaceChildren(h('main', { class: 'fatal' },
    h('h1', {}, 'Could not start'),
    h('p', {}, String(err?.message ?? err))));
}

async function main() {
  applyTheme();
  // On a local dev server only, ?db=<name> opens a separate database (used by tests/e2e).
  const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
  const testDb = isLocal ? new URLSearchParams(location.search).get('db') : null;
  const store = createStore(await openIdbRepo(testDb || undefined));
  await store.load();
  if (isLocal) window.__store = store;

  const view = document.getElementById('view');
  const bar = document.getElementById('tabbar');
  const stack = [];
  let current = { tab: 'today', params: {} };

  const nav = {
    go(tab, params = {}) {
      stack.push(current);
      current = { tab, params };
      redraw();
    },
    back() {
      current = stack.pop() ?? { tab: 'today', params: {} };
      redraw();
    },
  };

  bar.replaceChildren(...TABS.map((t) => h('button', {
    type: 'button',
    dataset: { tab: t.id },
    onclick: () => { stack.length = 0; current = { tab: t.id, params: {} }; redraw(); },
  }, icon(t.icon), h('span', {}, t.label))));

  async function draw() {
    const { tab, params } = current;
    for (const b of bar.children) {
      const active = b.dataset.tab === tab;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    if (current.tab === tab) modules[tab].render(view, store, nav, params);
  }
  const redraw = () => draw().catch(reportError);

  store.subscribe(redraw);
  const refreshDays = () => store.ensureDays().catch(reportError);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshDays();
  });
  window.addEventListener('pageshow', refreshDays);
  window.addEventListener('focus', refreshDays);
  navigator.storage?.persist?.();
  await draw().catch(reportError);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
main().catch(showError);
