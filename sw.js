// Offline-Speicher. Bei jeder Änderung die Versionsnummer erhöhen.
const C = 'bikefit-8';
// Die Posenerkennung (19 MB) liegt getrennt und bleibt bei Updates erhalten. Nur erhöhen, wenn sich diese Dateien ändern (auch in offline.js).
const M = 'bikefit-modell-1', MODEL = /\/(pose_full\.task|vision_wasm_(nosimd_)?internal\.(js|wasm))$/;
const F = ["./", "app.css", "app.js", "barlow-latin-400-normal.woff2", "barlow-latin-500-normal.woff2", "barlow-latin-600-normal.woff2", "barlow-semi-condensed-latin-500-normal.woff2", "barlow-semi-condensed-latin-600-normal.woff2", "barlow-semi-condensed-latin-700-normal.woff2", "compat.js", "data.js", "draw.js", "fit.js", "icon-1024.png", "icon-180.png", "icon-192.png", "icon-512.png", "index.html", "lock.js", "manifest.webmanifest", "offline.js", "pose.js", "scan.js", "video.js", "vision_bundle.js"];
// cache: 'reload' umgeht den Zwischenspeicher des Browsers, sonst landen alte Dateien in der neuen Version
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('bikefit-') && k !== C && k !== M) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || !q.url.startsWith(self.registration.scope)) return;
  if (MODEL.test(new URL(q.url).pathname)) return e.respondWith(caches.open(M).then(c => c.match(q.url)).then(r => r || fetch(q)));
  e.respondWith(caches.open(C).then(c => c.match(q, { ignoreSearch: true }).then(r => r || (q.mode === 'navigate' ? c.match('index.html') : null))).then(r => r || fetch(q)));
});
