// The service worker's pre-cache list must match what the app actually loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));

function listedFiles() {
  const src = readFileSync(join(root, 'sw.js'), 'utf8');
  const m = src.match(/const FILES = \[([\s\S]*?)\];/);
  assert.ok(m, 'sw.js must define const FILES = [...]');
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
}

// Walks static `from '...'`, bare `import '...'` and dynamic `import('...')` specifiers.
function reachable(entry) {
  const seen = new Set();
  const queue = [entry];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const src = readFileSync(file, 'utf8');
    const re = /(?:from\s+|import\s*\(\s*|import\s+)'(\.[^']+)'/g;
    for (const m of src.matchAll(re)) queue.push(resolve(dirname(file), m[1]));
  }
  return [...seen].map((f) => './' + relative(root, f).split('\\').join('/'));
}

test('every file listed in FILES exists on disk', () => {
  for (const f of listedFiles()) {
    const p = f === './' ? 'index.html' : f.slice(2);
    assert.ok(existsSync(join(root, p)), `missing: ${f}`);
  }
});

test('every module reachable from js/app.js is listed in FILES', () => {
  const listed = new Set(listedFiles());
  for (const f of reachable(join(root, 'js/app.js'))) assert.ok(listed.has(f), `not pre-cached: ${f}`);
});

test('FILES uses relative paths and includes the shell', () => {
  const listed = listedFiles();
  for (const f of listed) assert.ok(f.startsWith('./'), `not relative: ${f}`);
  for (const f of ['./', './index.html', './styles.css', './manifest.webmanifest'])
    assert.ok(listed.includes(f), `missing shell file: ${f}`);
});
