// Harness: mounts the app in an iframe with its own IndexedDB and gives flows DOM helpers.
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function until(fn, { timeout = 4000, what = 'condition' } = {}) {
  const t0 = Date.now();
  for (;;) {
    let v = null;
    try { v = fn(); } catch { v = null; }
    if (v) return v;
    if (Date.now() - t0 > timeout) throw new Error(`Timed out waiting for ${what}`);
    await sleep(25);
  }
}

export const ok = (cond, msg) => { if (!cond) throw new Error(msg); };
export const eq = (a, b, msg) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg}: got ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
};

let counter = 0;
const text = (el) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

export async function mount(width, height) {
  const name = `e2e-${Date.now()}-${++counter}`;
  const iframe = document.createElement('iframe');
  iframe.style.cssText = `width:${width}px;height:${height}px;border:0;display:block;background:#888`;
  document.getElementById('stage').append(iframe);
  const errors = [];

  iframe.addEventListener('load', () => {
    const w = iframe.contentWindow;
    try {
      w.addEventListener('error', (e) => errors.push(`error: ${e.message}`));
      w.addEventListener('unhandledrejection', (e) => errors.push(`unhandledrejection: ${e.reason?.message ?? e.reason}`));
      new w.MutationObserver((muts) => {
        for (const m of muts) for (const n of m.addedNodes) {
          if (n.classList?.contains('toast')) errors.push(`toast: ${text(n)}`);
          if (n.classList?.contains('fatal')) errors.push(`fatal screen: ${text(n)}`);
        }
      }).observe(w.document.documentElement, { childList: true, subtree: true });
    } catch (e) { errors.push(`hook failed: ${e.message}`); }
  });

  const app = {
    name, iframe, errors, width, height,
    get win() { return iframe.contentWindow; },
    get doc() { return iframe.contentDocument; },
    get store() { return iframe.contentWindow.__store; },
    $: (sel, root) => (root ?? iframe.contentDocument).querySelector(sel),
    $$: (sel, root) => [...(root ?? iframe.contentDocument).querySelectorAll(sel)],
    text,
    byText: (sel, t, root) => app.$$(sel, root).find((e) => text(e) === t) ?? null,
    hasText: (sel, t, root) => app.$$(sel, root).find((e) => text(e).includes(t)) ?? null,
    until,
    click(el, what = 'element') { ok(el, `Cannot click: ${what} not found`); el.click(); },
    type(el, value) {
      ok(el, 'Cannot type: input not found');
      el.value = value;
      el.dispatchEvent(new app.win.Event('input', { bubbles: true }));
    },
    // Two real pointerup events in a row = a double tap.
    tap(el, times = 1) {
      ok(el, 'Cannot tap: element not found');
      for (let i = 0; i < times; i++) el.dispatchEvent(new app.win.PointerEvent('pointerup', { bubbles: true }));
    },
    tab(id) { app.click(app.$(`#tabbar button[data-tab="${id}"]`), `tab ${id}`); },
    todayKey: () => app.store.todayKey(),
    async ready() {
      await until(() => app.win.__store && app.$('#view section') && app.$('#tabbar button'), { timeout: 8000, what: 'app to load' });
      await sleep(60);
    },
    async reload() {
      const loaded = new Promise((r) => iframe.addEventListener('load', r, { once: true }));
      app.win.location.reload();
      await loaded;
      await app.ready();
    },
    async dispose() {
      iframe.remove();
      await new Promise((resolve) => {
        const req = indexedDB.deleteDatabase(name);
        req.onsuccess = req.onerror = req.onblocked = () => resolve();
        setTimeout(resolve, 2000);
      });
    },
  };
  iframe.src = `../../index.html?db=${name}`;
  await app.ready();
  return app;
}

export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
