// Service worker: makes the app work offline. Bump VERSION to ship a new release.
const VERSION = 'v2';
const CACHE = 'daily-tasks-' + VERSION;

// Every file the app loads at runtime (keep in step with js/; tests/sw-files.test.mjs checks it).
const FILES = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/backup.js',
  './js/dates.js',
  './js/db.js',
  './js/palette.js',
  './js/plan.js',
  './js/stats.js',
  './js/store.js',
  './js/ui/day-editor.js',
  './js/ui/dom.js',
  './js/ui/doubletap.js',
  './js/ui/history.js',
  './js/ui/plan.js',
  './js/ui/settings.js',
  './js/ui/sheet.js',
  './js/ui/task-sheet.js',
  './js/ui/toast.js',
  './js/ui/theme.js',
  './js/ui/today.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith('daily-tasks-') && n !== CACHE)
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      return await fetch(req);
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
