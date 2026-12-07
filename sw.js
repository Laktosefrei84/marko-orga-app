/* Marko Orga – Offline-Speicher. Bei Änderungen VERSION erhöhen. */
const VERSION = 'marko-orga-v17';
const FILES = ['./', 'index.html', 'parser.js', 'mailtools.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'pdf/pdf.min.mjs', 'pdf/pdf.worker.min.mjs', 'pdf/pdf-lib.min.js', 'ocr/tesseract.min.js', 'ocr/worker.min.js', 'ocr/tesseract-core-simd-lstm.wasm.js', 'ocr/deu.traineddata.gz'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERSION).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  const big = e.request.url.includes('/ocr/') || e.request.url.includes('/pdf/');
  // Texterkennung: zuerst aus dem Speicher (groß, ändert sich nie). App-Dateien: zuerst aus dem Netz (für Updates).
  if (big) { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return res; }))); return; }
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(VERSION).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./'))); });
