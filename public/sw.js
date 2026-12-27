/* Malosha Forums Production Service Worker — Self-contained for direct WebAPK install & push */
importScripts('/sw-notifications.js');

var SHELL_CACHE = 'malosha-shell-v3';
var STATIC_CACHE = 'malosha-static-v3';

self.addEventListener('install', function (event) {
  event.waitUntil(
    Promise.all([
      caches
        .open(SHELL_CACHE)
        .then(function (cache) {
          return fetch('/', { cache: 'reload' })
            .then(function (res) {
              if (res && res.ok) {
                return cache.put('/', res);
              }
              return cache.add('/');
            })
            .catch(function () {
              return cache.add('/').catch(function () {});
            });
        })
        .catch(function () {}),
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
        .catch(function () {}),
    ]).then(function () {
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
              key !== 'malosha-badge-state-v1'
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

  // Only handle same-origin GET requests; skip API, share-target, and SW scripts
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/api/') === 0) return;
  if (url.pathname === '/share-target') return;
  if (url.pathname === '/sw.js' || url.pathname === '/sw-notifications.js') return;

  // Network-first for HTML navigations so WebAPK offline probe & fresh builds always succeed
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
            if (cached) return cached;
            return caches.match('/').then(function (rootCached) {
              return (
                rootCached ||
                new Response(
                  '<!doctype html><html lang="sw"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Malosha Forums</title></head><body style="font-family:sans-serif;padding:24px;text-align:center;"><h2>Malosha Forums</h2><p>Hakuna mtandao kwa sasa. Tafadhali unganisha intaneti na ufungue tena.</p></body></html>',
                  {
                    status: 200,
                    headers: { 'Content-Type': 'text/html; charset=utf-8' },
                  }
                )
              );
            });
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
