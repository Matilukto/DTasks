import { sleep, until, mount } from './lib.js';
import { seedRich, LONG_TITLE } from './seed.js';

export const SIZES = [[320, 568], [360, 740], [375, 667], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900], [844, 390]];
export const CHECKS = {
  a: 'resp-a-no-hscroll',
  b: 'resp-b-tabbar',
  c: 'resp-c-tap-targets',
  d: 'resp-d-title-overlap',
  e: 'resp-e-reading-width',
  s: 'resp-screens',
};

// Returns findings [{check, level:'FAIL'|'WARN', msg}] for the screen currently shown.
export function measure(app, { sheet = false } = {}) {
  const win = app.win, doc = app.doc;
  const iw = win.innerWidth, ih = win.innerHeight;
  const out = [];
  const add = (check, level, msg) => out.push({ check, level, msg });
  const rect = (el) => el.getBoundingClientRect();
  const visible = (el) => {
    const r = rect(el);
    if (r.width <= 0 || r.height <= 0) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkVisibilityCSS: true })) return false;
    return win.getComputedStyle(el).visibility !== 'hidden';
  };
  const desc = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);
    return `${el.tagName.toLowerCase()}${cls}${t ? ` "${t}"` : ''}`;
  };
  const sig = (el) => {
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).join('.') : '';
    return `${el.tagName.toLowerCase()}${cls}`;
  };
  const inScroller = (el) => {
    for (let p = el.parentElement; p && p !== doc.documentElement; p = p.parentElement) {
      const oy = win.getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight) return true;
    }
    return false;
  };
  const f1 = (n) => Math.round(n * 10) / 10;

  // (a) sideways scrolling and elements past the right edge
  const de = doc.documentElement;
  if (de.scrollWidth > iw) add('a', 'FAIL', `documentElement.scrollWidth ${de.scrollWidth} > innerWidth ${iw}`);
  const view = doc.getElementById('view');
  if (view && view.scrollWidth > view.clientWidth + 1) add('a', 'FAIL', `#view.scrollWidth ${view.scrollWidth} > clientWidth ${view.clientWidth}`);
  const over = [];
  for (const el of doc.body.querySelectorAll('*')) {
    if (el.tagName === 'SCRIPT' || !visible(el)) continue;
    const r = rect(el);
    if (r.right <= iw + 1 && r.left >= -1) continue;
    if ((r.top >= ih || r.bottom <= 0) && inScroller(el)) continue;
    over.push(`${desc(el)} [${f1(r.left)}..${f1(r.right)}] vs ${iw}`);
  }
  over.slice(0, 4).forEach((m) => add('a', 'FAIL', `outside viewport: ${m}`));
  if (over.length > 4) add('a', 'FAIL', `...and ${over.length - 4} more elements outside the viewport`);

  // (b) tab bar
  const bar = doc.getElementById('tabbar');
  if (!bar || !visible(bar)) add('b', 'FAIL', '#tabbar not visible');
  else {
    const r = rect(bar);
    if (Math.abs(r.bottom - ih) > 1) add('b', 'FAIL', `#tabbar bottom ${f1(r.bottom)} vs viewport bottom ${ih}`);
    const btns = [...bar.querySelectorAll('button')];
    if (btns.length !== 4) add('b', 'FAIL', `${btns.length} tab buttons`);
    btns.forEach((b) => {
      const q = rect(b);
      if (q.width <= 0 || q.left < -1 || q.right > iw + 1 || q.top < -1 || q.bottom > ih + 1) {
        add('b', 'FAIL', `tab "${(b.textContent || '').trim()}" outside viewport [${f1(q.left)},${f1(q.top)},${f1(q.right)},${f1(q.bottom)}]`);
      }
    });
  }

  // (c) tap targets (.circle is judged by its .hit; with a sheet open only the sheet and tab bar count)
  const groups = new Map();
  for (const el of doc.body.querySelectorAll('button, [role=button], .hit')) {
    if (el.matches('.date-input, input[type=file]') || !visible(el)) continue;
    if (el.matches('.circle') && el.closest('.hit')) continue;
    if (sheet && !el.closest('.backdrop, #tabbar')) continue;
    const r = rect(el);
    const lo = Math.min(r.width, r.height);
    if (lo >= 44 - 0.01) continue;
    const key = sig(el);
    const g = groups.get(key) ?? { n: 0, w: Infinity, h: Infinity, label: desc(el), fail: false };
    g.n++; g.w = Math.min(g.w, r.width); g.h = Math.min(g.h, r.height);
    if (r.width < 36 - 0.01 || r.height < 36 - 0.01) g.fail = true;
    groups.set(key, g);
  }
  for (const g of groups.values()) {
    add('c', g.fail ? 'FAIL' : 'WARN', `${g.label}${g.n > 1 ? ` x${g.n}` : ''} min ${f1(g.w)}x${f1(g.h)}`);
  }

  // (d) title vs sibling overlap
  for (const t of doc.body.querySelectorAll('.title')) {
    if (!visible(t)) continue;
    const a = rect(t);
    for (const s of t.parentElement.children) {
      if (s === t || !visible(s)) continue;
      const b = rect(s);
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 1 && oy > 1) add('d', 'FAIL', `.title "${(t.textContent || '').trim().slice(0, 20)}" overlaps ${desc(s)} by ${f1(ox)}x${f1(oy)}`);
    }
  }

  // (e) reading width from 768 up
  if (iw >= 768) {
    const sec = doc.querySelector('#view > section');
    if (!sec) add('e', 'FAIL', 'no #view > section');
    else {
      const r = rect(sec);
      if (r.width > 720.5) add('e', 'FAIL', `section width ${f1(r.width)} > 720`);
      // Centre relative to #view's content box (so a scrollbar doesn't count against it).
      const v = rect(view), cs = win.getComputedStyle(view);
      const pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0;
      const centre = v.left + pl + (view.clientWidth - pl - pr) / 2;
      const secCentre = (r.left + r.right) / 2;
      if (Math.abs(secCentre - centre) > 2) add('e', 'FAIL', `section centre ${f1(secCentre)} vs content centre ${f1(centre)}`);
    }
  }
  return out;
}

async function settle(app) {
  await sleep(180);
  app.doc.body.getBoundingClientRect();
}

// Visit every screen at this size, calling record(screen, findings) for each.
export async function runSize(w, h, record) {
  const app = await mount(w, h);
  const size = `${w}x${h}`;
  const fails = [];
  try {
    await seedRich(app);
    const screen = async (name, nav, opts = {}) => {
      try {
        await nav();
        await settle(app);
        record(name, measure(app, opts));
      } catch (e) {
        fails.push(`${name}: ${e.message}`);
        record(name, [{ check: 's', level: 'FAIL', msg: `could not reach screen: ${e.message}` }]);
      }
    };
    const closeSheet = async () => {
      const cancel = app.byText('.backdrop .btn-quiet', 'Cancel');
      if (cancel) cancel.click();
      await until(() => !app.$('.backdrop'), { what: 'sheet to close' });
    };
    await screen('today', async () => { app.tab('today'); await until(() => app.$('ul.tasks li.task')); });
    await screen('plan-daily', async () => {
      app.tab('plan');
      app.byText('.seg button', 'Daily list')?.click();
      await until(() => app.$('.plan-list'));
    });
    await screen('task-sheet', async () => {
      const row = app.$$('.plan-row').filter((r) => app.text(app.$('.title', r)) === LONG_TITLE).pop();
      app.click(row, 'long task row');
      await until(() => app.$('.backdrop .sheet'));
    }, { sheet: true });
    await closeSheet().catch(() => {});
    await screen('plan-custom', async () => {
      app.byText('.seg button', 'Custom days').click();
      await until(() => app.$('.custom-list .plan-row'));
    });
    await screen('day-editor', async () => {
      app.click(app.$('.custom-list .plan-row'));
      await until(() => app.$('.back-link') && app.$('.plan-row'));
    });
    await screen('day-task-sheet', async () => {
      app.click(app.byText('button.add-link', '+ Add task for this day'));
      await until(() => app.$('.backdrop .sheet'));
    }, { sheet: true });
    await closeSheet().catch(() => {});
    await screen('history', async () => { app.tab('history'); await until(() => app.$('.stats') && app.$('.cal')); });
    await screen('settings', async () => { app.tab('settings'); await until(() => app.$('.settings .backup-card')); });
    if (app.errors.length) fails.push(`uncaught: ${app.errors.join(' | ')}`);
    return { size, fails, errors: app.errors };
  } finally {
    await app.dispose();
  }
}
