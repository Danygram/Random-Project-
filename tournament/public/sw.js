/* Tournament Live — offline support.
 * Network first for everything (so new versions and live scores always win when there is
 * signal); if the network fails, fall back to the last copy we saw. Only GET requests. */
const CACHE = 'tl-v4';
const SHELL = ['/', '/u16', '/index.html', '/style.css', '/app.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (sameOrigin && (url.pathname.startsWith('/socket.io') || url.pathname.startsWith('/api/'))) return; // live data: the app keeps its own latest copy
  if (!sameOrigin && !url.hostname.endsWith('jsdelivr.net') && !url.hostname.endsWith('gstatic.com') && !url.hostname.endsWith('googleapis.com')) return;
  const key = req;
  e.respondWith(fetch(req, sameOrigin ? { cache: 'no-cache' } : undefined).then(res => {
    if (res.ok && (sameOrigin || res.type === 'cors' || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(key).then(hit => hit || (req.mode === 'navigate' ? caches.match('/index.html') : Response.error()))));
});
