// Keeps the site fresh. GitHub Pages lets browsers reuse files for ten minutes,
// which can mix old and new code right after an update. This asks the server
// "has it changed?" every time instead. Nothing is stored here.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }));
});
