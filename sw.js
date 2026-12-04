// Offline support: serve the app shell from cache, refresh it in the background.
const VERSION = 'overload-v1.2.0';
const SHELL = ['./', './index.html', './css/app.css', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/mark.svg',
  './js/app.js', './js/store.js', './js/data.js', './js/food.js', './js/ui.js', './js/workout.js', './js/picker.js', './js/body.js', './js/routines.js',
  './js/progress.js', './js/foodview.js', './js/charts.js', './js/progression.js', './js/splits.js', './js/nutrition.js', './js/voice.js', './js/bdximport.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  }));
});
