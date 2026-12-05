// Keeps the site fresh, and open without internet.
// GitHub Pages lets browsers reuse files for ten minutes, which can mix old and new
// code right after an update, so this always asks the server "has it changed?" first.
// A copy of the site's own files is kept for when there is no connection.
// Her journals are not here: they live in IndexedDB.

const CACHE = 'htmljournal-site';
const FONT_HOSTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method === 'GET' && FONT_HOSTS.includes(url.origin)) { e.respondWith(font(e)); return; }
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

// The web fonts: use the kept copy at once (they don't change), fetch it the first time.
async function font(e) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(e.request.url);
  if (saved) return saved;
  const res = await fetch(e.request.url, { mode: 'cors', credentials: 'omit' });
  if (res.status === 200) e.waitUntil(cache.put(e.request.url, res.clone()).catch(() => {}));
  return res;
}
