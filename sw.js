// Service Worker — שמירת מעטפת האפליקציה לעבודה גם בקליטה חלשה ברצפת הייצור
const CACHE = 'yago-panels-v8';
const SHELL = [
  './', './index.html', './css/app.css',
  './js/config.js', './js/templates.js', './js/api-local.js', './js/media.js', './js/api-gas.js', './js/app.js', './js/app2.js',
  './vendor/qrcode.js', './vendor/signature_pad.umd.min.js', './vendor/jszip.min.js',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/logo.png', './icons/logo-mark.png', './icons/apple-touch-icon.png', './icons/favicon-64.png', './icons/maskable-192.png', './icons/maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('yago-panels-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// קבצי האפליקציה: נפתחים מיד מהמטמון ומתעדכנים ברקע (הגרסה החדשה נטענת בפתיחה הבאה).
// בקשות לשרת (Apps Script) לא עוברות כאן ולא נשמרות.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: e.request.mode === 'navigate' }).then((hit) => {
    const net = fetch(e.request).then((res) => { if (res && res.ok) c.put(e.request, res.clone()); return res; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net.catch(() => c.match('./index.html'));
  })));
});
