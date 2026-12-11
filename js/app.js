// App shell: tab bar, routing, store wiring.
import { createStore } from './store.js';
import { openIdbRepo } from './db.js';
import { h } from './ui/dom.js';

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'plan', label: 'Plan' },
  { id: 'history', label: 'History' },
  { id: 'settings', label: 'Settings' },
];

const loaders = {
  today: () => import('./ui/today.js'),
  // Later tasks replace these with ./ui/plan.js, history.js and settings.js.
  plan: async () => placeholder('Plan'),
  history: async () => placeholder('History'),
  settings: async () => placeholder('Settings'),
};

function placeholder(title) {
  return {
    render(root) {
      root.replaceChildren(h('section', { class: 'placeholder' }, h('h1', {}, title), h('p', { class: 'empty' }, 'Coming soon')));
    },
  };
}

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
  const history = [];
  let current = { tab: 'today', params: {} };

  const nav = {
    go(tab, params = {}) {
      history.push(current);
      current = { tab, params };
      draw();
    },
    back() {
      current = history.pop() ?? { tab: 'today', params: {} };
      draw();
    },
  };

  bar.replaceChildren(...TABS.map((t) => h('button', {
    type: 'button',
    dataset: { tab: t.id },
    onclick: () => { history.length = 0; current = { tab: t.id, params: {} }; draw(); },
  }, t.label)));

  async function draw() {
    const { tab, params } = current;
    for (const b of bar.children) {
      const active = b.dataset.tab === tab;
      b.classList.toggle('active', active);
      if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
    const mod = await loaders[tab]();
    if (current.tab === tab) mod.render(view, store, nav, params);
  }

  store.subscribe(draw);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') store.ensureDays();
  });
  navigator.storage?.persist?.();
  // Service worker registration is added in Task 12.
  await draw();
}

main().catch(showError);
