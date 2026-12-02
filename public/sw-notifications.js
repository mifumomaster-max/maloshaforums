var SHARE_CACHE_NAME = 'malosha-share-target-v1';
var SHARE_IMAGE_KEY = '/_malosha_shared_image';
var SHARE_META_KEY = '/_malosha_shared_meta';

self.addEventListener('fetch', function (event) {
  var request = event.request;
  var url;
  try {
    url = new URL(request.url);
  } catch (err) {
    return;
  }

  if (url.pathname !== '/share-target') {
    return;
  }

  if (request.method === 'POST') {
    event.respondWith(
      (async function () {
        try {
          var formData = await request.formData();
          var files = formData.getAll('media');
          if (!files || !files.length) {
            var entries = Array.from(formData.values());
            files = entries.filter(function (v) {
              return v && typeof v === 'object' && 'size' in v && 'type' in v;
            });
          }

          var imageFile = null;
          for (var i = 0; i < files.length; i++) {
            var f = files[i];
            if (f && typeof f === 'object' && 'size' in f && f.size > 0) {
              imageFile = f;
              break;
            }
          }

          var cache = await caches.open(SHARE_CACHE_NAME);
          await cache.delete(SHARE_IMAGE_KEY);
          await cache.delete(SHARE_META_KEY);

          if (imageFile) {
            var fileName = imageFile.name || 'picha-ya-simu.jpg';
            var fileType = imageFile.type || 'image/jpeg';
            var headers = new Headers({
              'Content-Type': fileType,
              'X-Malosha-Filename': encodeURIComponent(fileName),
            });
            var buf = await imageFile.arrayBuffer();
            await cache.put(SHARE_IMAGE_KEY, new Response(buf, { headers: headers }));
          }

          var title = String(formData.get('title') || '').slice(0, 140);
          var text = String(formData.get('text') || '').slice(0, 2000);
          var sharedUrl = String(formData.get('url') || '').slice(0, 500);
          await cache.put(
            SHARE_META_KEY,
            new Response(JSON.stringify({ title: title, text: text, url: sharedUrl }), {
              headers: { 'Content-Type': 'application/json' },
            })
          );
        } catch (err) {
          // Proceed to Kijiweni even if payload read fails
        }

        return Response.redirect('/?tab=kijiweni&share_target=1', 303);
      })()
    );
    return;
  }

  if (request.method === 'GET') {
    event.respondWith(Response.redirect('/?tab=kijiweni&share_target=1', 303));
  }
});

self.addEventListener('message', function (event) {
  var payload = event && event.data;
  if (!payload) return;

  if (payload.type === 'SET_BADGE') {
    var count = Number(payload.count || 0);
    try {
      if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
        if (count > 0) {
          Promise.resolve(self.navigator.setAppBadge(count)).catch(function () {});
        } else if (typeof self.navigator.clearAppBadge === 'function') {
          Promise.resolve(self.navigator.clearAppBadge()).catch(function () {});
        } else {
          Promise.resolve(self.navigator.setAppBadge(0)).catch(function () {});
        }
      }
    } catch (err) {
      // Ignore unsupported badge calls in SW
    }
    return;
  }

  if (payload.type === 'DISMISS_ALL_NOTIFICATIONS') {
    event.waitUntil(
      (async function () {
        try {
          if (self.registration && typeof self.registration.getNotifications === 'function') {
            var list = await self.registration.getNotifications();
            list.forEach(function (n) {
              n.close();
            });
          }
        } catch (err) {
          // Ignore getNotifications failures
        }
        try {
          if (self.navigator && typeof self.navigator.clearAppBadge === 'function') {
            await Promise.resolve(self.navigator.clearAppBadge());
          } else if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
            await Promise.resolve(self.navigator.setAppBadge(0));
          }
        } catch (err) {
          // Ignore unsupported clearAppBadge calls
        }
      })()
    );
  }
});

function resolvePushTargetUrl(payload) {
  var data = (payload && payload.data) || payload || {};
  var notif = (payload && payload.notification) || {};
  var fcmOpts = (payload && payload.fcmOptions) || {};

  var rawUrl =
    fcmOpts.link ||
    data.url ||
    notif.click_action ||
    data.click_action ||
    '';

  if (typeof rawUrl === 'string' && rawUrl.trim()) {
    try {
      var parsed = new URL(rawUrl.trim(), self.location.origin);
      if (parsed.origin === self.location.origin) {
        return parsed.pathname + parsed.search + parsed.hash;
      }
      return parsed.toString();
    } catch (err) {
      if (rawUrl.trim().startsWith('/')) return rawUrl.trim();
    }
  }

  if (data.topicId) {
    return '/?mada=' + encodeURIComponent(String(data.topicId));
  }
  if (data.pollId) {
    return '/?p=' + encodeURIComponent(String(data.pollId));
  }
  if (data.chatId) {
    return '/?tab=mchart&chat=' + encodeURIComponent(String(data.chatId));
  }
  if (data.videoId) {
    return '/?tab=video&v=' + encodeURIComponent(String(data.videoId));
  }
  if (data.tab) {
    var tabUrl = '/?tab=' + encodeURIComponent(String(data.tab));
    if (data.view) tabUrl += '&view=' + encodeURIComponent(String(data.view));
    return tabUrl;
  }

  return '/';
}

self.addEventListener('push', function (event) {
  var payload = {};
  if (event && event.data) {
    try {
      payload = event.data.json() || {};
    } catch (err) {
      try {
        var textBody = event.data.text();
        payload = { notification: { title: 'Malosha Forums', body: textBody } };
      } catch (textErr) {
        payload = {};
      }
    }
  }

  var notif = (payload && payload.notification) || {};
  var data = (payload && payload.data) || {};

  var title = String(notif.title || data.title || 'Malosha Forums');
  var body = String(
    notif.body || data.body || 'Una taarifa mpya kwenye Malosha Forums.'
  );
  var icon = String(notif.icon || data.icon || '/pwa-192x192.png');
  var badge = String(notif.badge || data.badge || '/pwa-192x192.png');
  var image = notif.image || data.image || undefined;
  var tag = String(
    notif.tag ||
      data.tag ||
      (data.topicId
        ? 'malosha-topic-' + data.topicId
        : data.chatId
          ? 'malosha-dm-' + data.chatId
          : data.pollId
            ? 'malosha-poll-' + data.pollId
            : 'malosha-fcm-push')
  );
  var targetUrl = resolvePushTargetUrl(payload);
  var badgeCount = data.badgeCount ? Number(data.badgeCount) : 0;

  event.waitUntil(
    (async function () {
      if (badgeCount > 0 && self.navigator && typeof self.navigator.setAppBadge === 'function') {
        try {
          await Promise.resolve(self.navigator.setAppBadge(badgeCount));
        } catch (err) {
          // Ignore unsupported badge API
        }
      }

      var clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      var hasVisibleClient = false;
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        var isVisible = client.visibilityState === 'visible' || client.focused === true;
        if (isVisible) {
          hasVisibleClient = true;
        }
        try {
          client.postMessage({
            type: 'MALOSHA_FOREGROUND_PUSH',
            payload: Object.assign({}, payload, {
              resolvedTitle: title,
              resolvedBody: body,
              resolvedUrl: targetUrl,
              resolvedTag: tag,
            }),
          });
        } catch (err) {
          // Ignore postMessage failure
        }
      }

      var forceSystem = data.forceSystemNotification === 'true' || data.forceSystemNotification === true;
      if (hasVisibleClient && !forceSystem) {
        return;
      }

      var notifOptions = {
        body: body,
        icon: icon,
        badge: badge,
        tag: tag,
        renotify: true,
        vibrate: [180, 90, 180],
        requireInteraction: false,
        data: Object.assign({}, data, {
          url: targetUrl,
          title: title,
          body: body,
        }),
      };

      if (image) {
        notifOptions.image = String(image);
      }

      await self.registration.showNotification(title, notifOptions);
    })()
  );
});

self.addEventListener('pushsubscriptionchange', function (event) {
  event.waitUntil(
    (async function () {
      try {
        var clientList = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
        for (var i = 0; i < clientList.length; i++) {
          clientList[i].postMessage({ type: 'MALOSHA_PUSH_SUBSCRIPTION_CHANGED' });
        }
      } catch (err) {
        // Ignore broadcast errors
      }
    })()
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var data = (event.notification && event.notification.data) || {};
  var targetUrl = resolvePushTargetUrl({ data: data });

  event.waitUntil(
    (async function () {
      try {
        if (self.registration && typeof self.registration.getNotifications === 'function') {
          var remaining = await self.registration.getNotifications();
          remaining.forEach(function (n) {
            n.close();
          });
        }
      } catch (err) {
        // Ignore getNotifications failures
      }
      try {
        if (self.navigator && typeof self.navigator.clearAppBadge === 'function') {
          await Promise.resolve(self.navigator.clearAppBadge());
        } else if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
          await Promise.resolve(self.navigator.setAppBadge(0));
        }
      } catch (err) {
        // Ignore clearAppBadge failures
      }

      var clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if ('focus' in client) {
          try {
            client.postMessage({
              type: 'MALOSHA_NOTIFICATION_CLICK',
              data: data,
              url: targetUrl,
            });
          } catch (err) {
            if ('navigate' in client && targetUrl) {
              try {
                client.navigate(targetUrl);
              } catch (navErr) {
                // Ignore cross-navigation error
              }
            }
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })()
  );
});
