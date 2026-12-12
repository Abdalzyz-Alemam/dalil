/* دليلي — Service Worker
   - واجهة التطبيق (HTML/CSS/JS/أيقونات): Cache First عشان تشتغل أوفلاين
   - بلاطات الخريطة والخطوط وLeaflet: Stale While Revalidate
   - أي طلبات API مستقبلية (Supabase): Network Only، ما تتخزن
*/
'use strict';

const CACHE_VERSION = 'daleeli-v1';
const APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/data.js',
  './js/map.js',
  './js/app.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  /* طلبات Supabase المستقبلية: شبكة فقط، الحالات لازم تكون حية */
  if (url.hostname.endsWith('.supabase.co')) return;

  const isTile = url.hostname.endsWith('tile.openstreetmap.org');
  const isCDN = url.hostname === 'unpkg.com' ||
                url.hostname === 'fonts.googleapis.com' ||
                url.hostname === 'fonts.gstatic.com';

  if (isTile || isCDN) {
    /* Stale While Revalidate: اعرض المخزن وحدّث في الخلفية */
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const network = fetch(request)
          .then((res) => {
            if (res.ok || res.type === 'opaque') cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || network;
      })
    );
    return;
  }

  /* واجهة التطبيق: Cache First مع تحديث في الخلفية */
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, clone));
          }
          return res;
        })
        .catch(() => cached || caches.match('./index.html'));
      return cached || network;
    })
  );
});
