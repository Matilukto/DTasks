import { mount, sleep } from './lib.js';
import { flows } from './flows.js';
import { SIZES, CHECKS, runSize } from './responsive.js';

const params = new URLSearchParams(location.search);
const only = params.get('only');
const sizeFilter = params.get('sizes')?.split(',');
const THEME_KEY = 'dtasks-theme';
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const sizesToRun = SIZES.filter(([w, h]) => !sizeFilter || sizeFilter.includes(`${w}x${h}`));
const wanted = (name) => !only || name.includes(only) || (only === 'resp' || only === 'responsive' ? name.startsWith('resp') : false);

async function resetServiceWorker() {
  // The app's service worker is cache-first; drop it so the run sees the files on disk.
  try {
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    for (const k of await caches.keys()) if (k.startsWith('daily-tasks-')) await caches.delete(k);
  } catch { /* no service worker support */ }
}

export async function run() {
  const e2e = window.__e2e = { done: false, summary: '', results: [] };
  const btn = document.getElementById('run');
  btn.disabled = true;
  const status = document.getElementById('status');
  const savedTheme = localStorage.getItem(THEME_KEY);
  const results = e2e.results;
  const allErrors = [];
  try {
    await resetServiceWorker();
    localStorage.setItem(THEME_KEY, 'dark');

    // Flows
    for (const f of flows.filter((f) => wanted(`flow:${f.name}`))) {
      status.textContent = `flow ${f.name}...`;
      const r = { name: `flow:${f.name}`, size: '390x844', status: 'PASS', messages: [] };
      let app;
      try {
        app = await mount(390, 844);
        await f.run(app);
      } catch (e) {
        r.status = 'FAIL';
        r.messages.push(e.message);
      }
      if (app) {
        if (app.errors.length) allErrors.push(...app.errors.map((m) => `${f.name}: ${m}`));
        await app.dispose();
      }
      results.push(r);
    }
    if (wanted('flow:errors')) {
      results.push({
        name: 'flow:no-uncaught-errors', size: '390x844', status: allErrors.length ? 'FAIL' : 'PASS',
        messages: [...new Set(allErrors)],
      });
    }

    // Responsive
    if (wanted('resp')) {
      localStorage.setItem(THEME_KEY, 'dark');
      for (const [w, h] of sizesToRun) {
        status.textContent = `responsive ${w}x${h}...`;
        const size = `${w}x${h}`;
        const byCheck = Object.fromEntries(Object.entries(CHECKS).map(([k, name]) => [k, { name, size, status: 'PASS', messages: [] }]));
        const record = (screen, findings) => {
          for (const f of findings) {
            const r = byCheck[f.check];
            r.messages.push(`[${screen}] ${f.level === 'WARN' ? 'WARN ' : ''}${f.msg}`);
            if (f.level === 'FAIL') r.status = 'FAIL';
            else if (r.status === 'PASS') r.status = 'WARN';
          }
        };
        try {
          const res = await runSize(w, h, record);
          if (res.errors.length) {
            results.push({ name: 'resp-uncaught-errors', size, status: 'FAIL', messages: res.errors });
          }
        } catch (e) {
          byCheck.s.status = 'FAIL';
          byCheck.s.messages.push(`size run crashed: ${e.message}`);
        }
        results.push(...Object.values(byCheck));
      }
    }
  } finally {
    if (savedTheme === null) localStorage.removeItem(THEME_KEY); else localStorage.setItem(THEME_KEY, savedTheme);
    const n = (s) => results.filter((r) => r.status === s).length;
    e2e.summary = `E2E: ${n('PASS')} passed, ${n('FAIL')} failed, ${n('WARN')} warnings`;
    render(results, e2e.summary);
    status.textContent = 'finished';
    e2e.done = true;
    btn.disabled = false;
  }
}

function render(results, summary) {
  document.getElementById('summary').textContent = summary;
  const cls = (s) => `st-${s}`;
  const flowRows = results.filter((r) => r.name.startsWith('flow:'));
  let html = '<h2>Flows</h2><table><tr><th>test</th><th>result</th><th>message</th></tr>';
  for (const r of flowRows) html += `<tr><td>${esc(r.name)}</td><td class="${cls(r.status)}">${r.status}</td><td>${esc(r.messages.join('; '))}</td></tr>`;
  html += '</table>';
  const resp = results.filter((r) => r.name.startsWith('resp'));
  if (resp.length) {
    const sizes = [...new Set(resp.map((r) => r.size))];
    const names = [...new Set(resp.map((r) => r.name))];
    html += '<h2>Responsive</h2><table><tr><th>check</th>' + sizes.map((s) => `<th>${s}</th>`).join('') + '</tr>';
    for (const n of names) {
      html += `<tr><td>${n}</td>` + sizes.map((s) => {
        const r = resp.find((x) => x.name === n && x.size === s);
        return r ? `<td class="${cls(r.status)}">${r.status}</td>` : '<td></td>';
      }).join('') + '</tr>';
    }
    html += '</table>';
  }
  const bad = results.filter((r) => r.status !== 'PASS');
  html += '<h2>Details</h2>';
  for (const r of bad) {
    html += `<h3 class="${cls(r.status)}">${r.status} ${esc(r.name)} @ ${r.size}</h3><ul>${r.messages.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>`;
  }
  document.getElementById('report').innerHTML = html;
}

document.getElementById('run').addEventListener('click', () => run());
if (params.has('run')) run();
