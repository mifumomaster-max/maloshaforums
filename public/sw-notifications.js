var SHARE_CACHE_NAME = 'malosha-share-target-v1';
var SHARE_IMAGE_KEY = '/_malosha_shared_image';
var SHARE_META_KEY = '/_malosha_shared_meta';
var BADGE_CACHE_NAME = 'malosha-badge-state-v1';
var BADGE_STATE_KEY = '/_malosha_badge_state';

function startOfTodayLocalMs() {
  var d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

async function loadBadgeState() {
  try {
    var cache = await caches.open(BADGE_CACHE_NAME);
    var res = await cache.match(BADGE_STATE_KEY);
    if (res) {
      var parsed = await res.json();
      if (parsed && typeof parsed === 'object') {
        return {
          count: Math.max(0, Math.min(999, Number(parsed.count || 0))),
          updatedAt: Number(parsed.updatedAt || 0),
          recentEventIds:
            parsed.recentEventIds && typeof parsed.recentEventIds === 'object'
              ? parsed.recentEventIds
              : {},
        };
      }
    }
  } catch (err) {
    // Fallback to clean state
  }
  return { count: 0, updatedAt: 0, recentEventIds: {} };
}

async function saveBadgeState(state) {
  try {
    var now = Date.now();
    var pruned = {};
    var entries = Object.entries(state.recentEventIds || {})
      .filter(function (pair) {
        return now - Number(pair[1] || 0) < 12 * 60 * 60 * 1000;
      })
      .sort(function (a, b) {
        return Number(b[1] || 0) - Number(a[1] || 0);
      })
      .slice(0, 250);
    for (var i = 0; i < entries.length; i++) {
      pruned[entries[i][0]] = entries[i][1];
    }
    var payload = {
      count: Math.max(0, Math.min(999, Math.round(Number(state.count || 0)))),
      updatedAt: Number(state.updatedAt || now),
      recentEventIds: pruned,
    };
    var cache = await caches.open(BADGE_CACHE_NAME);
    await cache.put(
      BADGE_STATE_KEY,
      new Response(JSON.stringify(payload), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch (err) {
    // Ignore CacheStorage write errors
  }
}

async function applyNumericBadge(rawCount) {
  var count = Number.isFinite(Number(rawCount))
    ? Math.max(0, Math.min(999, Math.round(Number(rawCount))))
    : 0;
  try {
    if (self.navigator && typeof self.navigator.setAppBadge === 'function') {
      if (count >= 1) {
        // Always pass an explicit positive integer so Android/desktop renders a count instead of a dot
        await Promise.resolve(self.navigator.setAppBadge(count));
      } else if (typeof self.navigator.clearAppBadge === 'function') {
        await Promise.resolve(self.navigator.clearAppBadge());
      } else {
        await Promise.resolve(self.navigator.setAppBadge(0));
      }
    }
  } catch (err) {
    // Ignore unsupported badge API calls
  }
  return count;
}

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

          var title = String(formData.get('title') || '').slice(0, 200);
          var text = String(formData.get('text') || '').slice(0, 6000);
          var sharedUrl = String(formData.get('url') || '').slice(0, 1500);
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
    var redirectUrl = new URL('/?tab=kijiweni&share_target=1', self.location.origin);
    ['title', 'text', 'url'].forEach(function (key) {
      var val = url.searchParams.get(key);
      if (val && val.trim()) {
        redirectUrl.searchParams.set(key, val.slice(0, key === 'title' ? 200 : 2000));
      }
    });
    event.respondWith(Response.redirect(redirectUrl.toString(), 303));
  }
});

self.addEventListener('message', function (event) {
  var payload = event && event.data;
  if (!payload) return;

  if (payload.type === 'SET_BADGE') {
    event.waitUntil(
      (async function () {
        var count = Number(payload.count || 0);
        var state = await loadBadgeState();
        state.count = Number.isFinite(count) ? Math.max(0, Math.min(999, Math.round(count))) : 0;
        state.updatedAt = Date.now();
        await saveBadgeState(state);
        await applyNumericBadge(state.count);
      })()
    );
    return;
  }

  if (payload.type === 'DISMISS_TAG' && payload.tag) {
    event.waitUntil(
      (async function () {
        try {
          if (self.registration && typeof self.registration.getNotifications === 'function') {
            var matching = await self.registration.getNotifications({ tag: String(payload.tag) });
            matching.forEach(function (n) {
              n.close();
            });
          }
        } catch (err) {
          // Ignore getNotifications failures
        }
      })()
    );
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
        if (payload.clearBadge === true) {
          var state = await loadBadgeState();
          state.count = 0;
          state.updatedAt = Date.now();
          await saveBadgeState(state);
          await applyNumericBadge(0);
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
  var incomingBadgeCount = data.badgeCount ? Number(data.badgeCount) : 0;
  var eventId = String(data.eventId || data.messageId || '');
  var timestampMs = Number(data.timestampMs || 0);

  event.waitUntil(
    (async function () {
      var todayStart = startOfTodayLocalMs();
      if (timestampMs > 0 && timestampMs < todayStart - 60000 && data.allowOld !== 'true') {
        return;
      }

      var state = await loadBadgeState();
      if (eventId && state.recentEventIds[eventId]) {
        return;
      }
      if (eventId) {
        state.recentEventIds[eventId] = Date.now();
      }

      var effectiveBadgeCount =
        Number.isFinite(incomingBadgeCount) && incomingBadgeCount >= 1
          ? Math.max(1, Math.min(999, Math.round(incomingBadgeCount)))
          : Math.max(1, Math.min(999, (state.count || 0) + 1));

      state.count = effectiveBadgeCount;
      state.updatedAt = Date.now();
      await saveBadgeState(state);
      await applyNumericBadge(effectiveBadgeCount);

      var clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      var hasFocusedClient = false;
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        var isFocusedAndVisible =
          client.visibilityState === 'visible' && client.focused === true;
        if (isFocusedAndVisible) {
          hasFocusedClient = true;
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

      var forceSystem =
        data.forceSystemNotification === 'true' || data.forceSystemNotification === true;
      if (hasFocusedClient && !forceSystem) {
        return;
      }

      var notifOptions = {
        body: body,
        icon: icon,
        badge: badge,
        tag: tag,
        renotify: true,
        timestamp: timestampMs > 0 ? timestampMs : Date.now(),
        vibrate: [200, 90, 200],
        requireInteraction: false,
        data: Object.assign({}, data, {
          url: targetUrl,
          title: title,
          body: body,
          tag: tag,
          badgeCount: effectiveBadgeCount,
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
  var clickedTag = event.notification && event.notification.tag;
  var targetUrl = resolvePushTargetUrl({ data: data });

  event.waitUntil(
    (async function () {
      var remainingCount = 0;
      try {
        if (self.registration && typeof self.registration.getNotifications === 'function') {
          var remaining = await self.registration.getNotifications();
          for (var i = 0; i < remaining.length; i++) {
            var n = remaining[i];
            if (clickedTag && n.tag === clickedTag) {
              n.close();
            } else {
              remainingCount++;
            }
          }
        }
      } catch (err) {
        // Ignore getNotifications failures
      }

      var state = await loadBadgeState();
      var nextCount = remainingCount > 0 ? Math.max(remainingCount, Math.max(1, (state.count || 1) - 1)) : 0;
      state.count = nextCount;
      state.updatedAt = Date.now();
      await saveBadgeState(state);
      await applyNumericBadge(nextCount);

      var clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (var j = 0; j < clientList.length; j++) {
        var client = clientList[j];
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
