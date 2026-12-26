/* Malosha Forums Production Service Worker — Self-contained (no external workbox chunk required) */
importScripts('/sw-notifications.js');

var SHELL_CACHE = 'malosha-shell-v2';
var STATIC_CACHE = 'malosha-static-v2';

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then(function (cache) {
        return cache.addAll([
          '/manifest.webmanifest',
          '/pwa-192x192.png',
          '/pwa-512x512.png',
          '/pwa-maskable-512x512.png',
          '/apple-touch-icon.png',
          '/icon.svg',
        ]);
      })
      .catch(function () {
        // Keep install resilient even if an asset temporarily fails
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys.map(function (key) {
            if (
              key !== SHELL_CACHE &&
              key !== STATIC_CACHE &&
              key !== 'malosha-share-target-v1' &&
              key !== 'malosha-badge-state-v1' &&
              key.indexOf('workbox-') === 0
            ) {
              return caches.delete(key);
            }
            return Promise.resolve(false);
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (!request || request.method !== 'GET') return;

  var url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }

  // Only handle same-origin GET requests; skip API, share-target, and third-party origins
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0) return;
  if (url.pathname === '/share-target') return;
  if (url.pathname === '/sw.js' || url.pathname === '/sw-notifications.js') return;

  // Network-first for HTML navigations so users always get the freshest build
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(function (response) {
          if (response && response.ok && response.status === 200) {
            var copy = response.clone();
            caches
              .open(SHELL_CACHE)
              .then(function (cache) {
                return cache.put('/', copy);
              })
              .catch(function () {});
          }
          return response;
        })
        .catch(function () {
          return caches.match(request).then(function (cached) {
            return cached || caches.match('/') || Response.error();
          });
        })
    );
    return;
  }

  // Cache-first with background refresh for PWA icons & manifest
  if (
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/icon.svg' ||
    url.pathname === '/apple-touch-icon.png' ||
    url.pathname.indexOf('/pwa-') === 0
  ) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(function (cache) {
        return cache.match(request).then(function (cached) {
          var networkFetch = fetch(request)
            .then(function (response) {
              if (response && response.ok && response.status === 200) {
                cache.put(request, response.clone()).catch(function () {});
              }
              return response;
            })
            .catch(function () {
              return cached;
            });
          return cached || networkFetch;
        });
      })
    );
  }
});
