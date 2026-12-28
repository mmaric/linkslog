// Keeps the app working with no signal. Loads the newest version when there is a connection,
// and the saved copy when there is none or it is slow.
const CACHE = 'linkslog-10';
const FILES = ['./', 'index.html', 'style.css', 'archivo.woff2', 'courses.js', 'greens.js', 'engine.js', 'geo.js', 'store.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith('linkslog-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const fresh = fetch(e.request.url, { cache: 'no-cache' });
  e.waitUntil(fresh.then(async r => { if (r.ok) { const copy = r.clone(); await (await caches.open(CACHE)).put(e.request, copy); } }).catch(() => {}));
  e.respondWith((async () => {
    const saved = await caches.match(e.request, { ignoreSearch: true });
    if (!saved) return fresh.then(r => r.clone());
    const slow = new Promise(r => setTimeout(r, 2500, saved));
    return Promise.race([fresh.then(r => r.ok ? r.clone() : saved).catch(() => saved), slow]);
  })());
});
