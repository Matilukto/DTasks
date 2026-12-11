// App shell: tab bar, routing, store wiring.
import { createStore } from './store.js';
import { openIdbRepo } from './db.js';
import { h } from './ui/dom.js';
import { reportError } from './ui/toast.js';
import * as today from './ui/today.js';
import * as plan from './ui/plan.js';
import * as history from './ui/history.js';
import * as settings from './ui/settings.js';

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'plan', label: 'Plan' },
  { id: 'history', label: 'History' },
  { id: 'settings', label: 'Settings' },
];

const modules = { today, plan, history, settings };

function showError(err) {
  document.body.replaceChildren(h('main', { class: 'fatal' },
    h('h1', {}, 'Could not start'),
    h('p', {}, String(err?.message ?? err))));
}

async function main() {
  const store = createStore(await openIdbRepo());
  await store.load();
  if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__store = store;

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
  }, t.label)));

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
