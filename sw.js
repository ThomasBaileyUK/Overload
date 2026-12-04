// Offline support. Network-first: always try the latest files (bypassing the browser cache) so an
// update never mixes old and new files; fall back to the cached copy when offline or the signal is slow.
const VERSION = 'overload-v1.8.0';
const SHELL = ['./', './index.html', './css/app.css', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/mark.svg',
  './js/app.js', './js/store.js', './js/data.js', './js/food.js', './js/ui.js', './js/workout.js', './js/picker.js', './js/body.js', './js/routines.js',
  './js/progress.js', './js/foodview.js', './js/charts.js', './js/progression.js', './js/splits.js', './js/nutrition.js', './js/voice.js', './js/bdximport.js', './js/onboard.js', './js/settings.js', './js/figure.js', './js/ocr.js', './js/foodlog.js', './js/fooddb.js', './js/labelparse.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== READER).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
const READER = 'overload-ocr-v1';
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // the screenshot text reader (Tesseract) from jsDelivr: cache once, reuse offline
  if (url.hostname === 'cdn.jsdelivr.net' && /tesseract/.test(url.pathname)) {
    e.respondWith(caches.open(READER).then(async (c) => (await c.match(e.request)) || fetch(e.request).then((res) => { if (res.ok) c.put(e.request, res.clone()); return res; })));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const network = fetch(e.request, { cache: 'no-cache' }).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; });
    const cached = await cache.match(e.request, { ignoreSearch: true });
    if (!cached) return network.catch(() => Response.error());
    // slow or no signal (e.g. a gym basement): use the cached copy after 2.5 s
    const timeout = new Promise((r) => setTimeout(() => r(cached), 2500));
    try { return await Promise.race([network, timeout]); } catch { return cached; }
  })());
});
