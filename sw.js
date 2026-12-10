// Service Worker — שמירת מעטפת האפליקציה לעבודה גם בקליטה חלשה ברצפת הייצור
const CACHE = 'yago-panels-v6';
const SHELL = [
  './', './index.html', './css/app.css',
  './js/config.js', './js/templates.js', './js/api-local.js', './js/media.js', './js/api-gas.js', './js/app.js', './js/app2.js',
  './vendor/qrcode.js', './vendor/signature_pad.umd.min.js', './vendor/jszip.min.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/logo.png', './icons/apple-touch-icon.png', './icons/favicon-64.png', './icons/maskable-192.png', './icons/maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('yago-panels-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// קבצי האפליקציה: רשת קודם, ואם אין — מהמטמון. בקשות לשרת (Apps Script) לא נשמרות.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});
