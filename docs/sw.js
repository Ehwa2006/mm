/* Service worker Hitung Gaji Korea (dibuat oleh build.py).
   Halaman: jaringan dulu, salinan tersimpan saat offline. Aset: dari cache, diperbarui di belakang layar. */
const CACHE = 'hgk-96d0f7b782';
const CORE = ["/", "/offline.html", "/assets/style.css?v=ba2f8cf1", "/assets/calc.js?v=99a7a387", "/assets/ui.js?v=d1f705ff", "/assets/favicon.svg", "/kalkulator-gaji/", "/catatan-jam-kerja/"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('hgk-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    const key = url.origin + url.pathname;
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
      return res;
    }).catch(() => caches.match(key).then(r => r || caches.match('/offline.html'))));
    return;
  }
  if (/\.(css|js|svg|png|jpg|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(cached => {
      const net = fetch(req).then(res => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => cached);
      return cached || net;
    }));
  }
});
