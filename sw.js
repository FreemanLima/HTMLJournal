// Keeps the site fresh, and open without internet.
// GitHub Pages lets browsers reuse files for ten minutes, which can mix old and new
// code right after an update, so this always asks the server "has it changed?" first.
// A copy of the site's own files is kept for when there is no connection.
// Her journals are not here: they live in IndexedDB.

const CACHE = 'htmljournal-site';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const keep = !url.pathname.endsWith('/present.json');
  e.respondWith((async () => {
    try {
      const res = await fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' });
      if (keep && res.status === 200) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then((c) => c.put(req.url, copy)).catch(() => {}));
      }
      return res;
    } catch (err) {
      const saved = keep && await caches.match(req.url);
      if (saved) return saved;
      throw err;
    }
  })());
});
