import {
  deleteToken,
  getToken,
  onMessage,
  type MessagePayload,
} from 'firebase/messaging';
import {
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  FIREBASE_VAPID_PUBLIC_KEY,
  OperationType,
  db,
  getFirebaseMessaging,
  handleFirestoreError,
} from '../firebase';
import {
  getNotificationPermission,
  isMobileDeviceContext,
  isNotificationSupported,
  isPhoneAlertsEnabled,
  isStandalonePWA,
  requestPhoneNotificationPermission,
} from './notificationService';

const FCM_TOKEN_STORAGE_KEY = 'malosha_fcm_token_v1';
const FCM_TOKEN_UID_STORAGE_KEY = 'malosha_fcm_token_uid_v1';

export type FcmPlatformType = 'android_pwa' | 'web_mobile' | 'web_desktop' | 'ios_pwa';

export interface ParsedPushPayload {
  title: string;
  body: string;
  icon: string;
  image?: string;
  url: string;
  tag: string;
  topicId?: string;
  pollId?: string;
  chatId?: string;
  videoId?: string;
  tab?: string;
  view?: string;
  badgeCount?: number;
  messageId?: string;
}

export interface ParsedPushClickData {
  url: string;
  topicId?: string;
  pollId?: string;
  chatId?: string;
  videoId?: string;
  tab?: string;
  view?: string;
}

export function detectFcmPlatform(): FcmPlatformType {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'web_desktop';
  }
  const ua = navigator.userAgent || '';
  const standalone = isStandalonePWA();
  const isIOS = /iphone|ipad|ipod/i.test(ua);
  const isAndroid = /android/i.test(ua);

  if (isIOS && standalone) return 'ios_pwa';
  if (isAndroid && standalone) return 'android_pwa';
  if (standalone && isMobileDeviceContext()) return 'android_pwa';
  if (isMobileDeviceContext()) return 'web_mobile';
  return 'web_desktop';
}

export function getCachedFcmToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem(FCM_TOKEN_STORAGE_KEY);
    return token && token.trim() ? token.trim() : null;
  } catch {
    return null;
  }
}

function saveCachedFcmToken(token: string | null, uid?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
      if (uid) {
        window.localStorage.setItem(FCM_TOKEN_UID_STORAGE_KEY, uid);
      }
    } else {
      window.localStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(FCM_TOKEN_UID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function computeTokenDocId(token: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const encoded = new TextEncoder().encode(token);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      const bytes = Array.from(new Uint8Array(digest));
      const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
      return `fcm_${hex.slice(0, 40)}`;
    } catch {
      // Fallback hash below
    }
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `fcm_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export async function getPushServiceWorkerRegistration(
  timeoutMs = 3500
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (existing) {
      if (existing.active) return existing;
      const readyReg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
      ]);
      return readyReg || existing;
    }
  } catch {
    // Continue to fallback registration below
  }

  try {
    const reg = await navigator.serviceWorker.register('/sw-notifications.js', { scope: '/' });
    const readyReg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
    ]);
    return readyReg || reg;
  } catch {
    return null;
  }
}

let inFlightTokenSync: Promise<string | null> | null = null;

export async function registerFcmDeviceToken(
  uid?: string | null,
  options?: { requestPermissionIfNeeded?: boolean }
): Promise<string | null> {
  if (inFlightTokenSync) {
    return inFlightTokenSync;
  }

  inFlightTokenSync = (async () => {
    if (typeof window === 'undefined' || !isNotificationSupported()) return null;

    let perm = getNotificationPermission();
    if (perm === 'default' && options?.requestPermissionIfNeeded) {
      perm = await requestPhoneNotificationPermission();
    }
    if (perm !== 'granted') return null;

    const messaging = await getFirebaseMessaging();
    if (!messaging) return null;

    const swRegistration = await getPushServiceWorkerRegistration();
    if (!swRegistration) return null;

    let token = '';
    try {
      token = await getToken(messaging, {
        vapidKey: FIREBASE_VAPID_PUBLIC_KEY,
        serviceWorkerRegistration: swRegistration,
      });
    } catch (err) {
      console.warn('FCM getToken warning:', err);
      return null;
    }

    if (!token || !token.trim()) return null;
    const cleanToken = token.trim();
    saveCachedFcmToken(cleanToken, uid);

    if (uid) {
      await persistFcmTokenToFirestore(uid, cleanToken, isPhoneAlertsEnabled());
    }

    return cleanToken;
  })().finally(() => {
    inFlightTokenSync = null;
  });

  return inFlightTokenSync;
}

async function persistFcmTokenToFirestore(
  uid: string,
  token: string,
  enabled: boolean
): Promise<void> {
  if (!uid || !token) return;
  const tokenDocId = await computeTokenDocId(token);
  const path = `users/${uid}/fcm_tokens/${tokenDocId}`;
  const docRef = doc(db, 'users', uid, 'fcm_tokens', tokenDocId);

  const payloadBase = {
    token: token.slice(0, 512),
    platform: detectFcmPlatform(),
    isStandalone: isStandalonePWA(),
    permission: (getNotificationPermission() === 'unsupported'
      ? 'default'
      : getNotificationPermission()) as 'granted' | 'default' | 'denied',
    userAgent: (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '').slice(0, 280),
    language: (typeof navigator !== 'undefined' ? navigator.language || 'sw' : 'sw').slice(0, 16),
    enabled: Boolean(enabled),
  };

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        ...payloadBase,
        updatedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...payloadBase,
        userId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch (wrappedErr) {
      console.warn('Could not save FCM device token to Firestore:', wrappedErr);
    }
  }
}

export async function syncFcmTokenEnabledState(
  uid: string | null | undefined,
  enabled: boolean
): Promise<void> {
  if (!uid) return;
  const token = getCachedFcmToken();
  if (!token) {
    if (enabled && getNotificationPermission() === 'granted') {
      await registerFcmDeviceToken(uid);
    }
    return;
  }
  await persistFcmTokenToFirestore(uid, token, enabled);
}

export async function unregisterFcmDeviceToken(uid?: string | null): Promise<void> {
  const token = getCachedFcmToken();
  const targetUid =
    uid ||
    (typeof window !== 'undefined'
      ? (() => {
          try {
            return window.localStorage.getItem(FCM_TOKEN_UID_STORAGE_KEY);
          } catch {
            return null;
          }
        })()
      : null);

  if (token && targetUid) {
    try {
      const tokenDocId = await computeTokenDocId(token);
      const docRef = doc(db, 'users', targetUid, 'fcm_tokens', tokenDocId);
      await deleteDoc(docRef);
    } catch {
      // Ignore cleanup errors during sign-out
    }
  }

  try {
    const messaging = await getFirebaseMessaging();
    if (messaging && token) {
      await deleteToken(messaging);
    }
  } catch {
    // Ignore deleteToken errors
  }

  saveCachedFcmToken(null, null);
}

function normalizePushPayload(raw: unknown): ParsedPushPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const payload = raw as MessagePayload & {
    resolvedTitle?: string;
    resolvedBody?: string;
    resolvedUrl?: string;
    resolvedTag?: string;
    fcmOptions?: { link?: string };
  };

  const notif = payload.notification || {};
  const data = (payload.data || {}) as Record<string, string | undefined>;
  const title = String(payload.resolvedTitle || notif.title || data.title || 'Malosha Forums').trim();
  const body = String(
    payload.resolvedBody || notif.body || data.body || 'Una taarifa mpya kwenye Malosha Forums.'
  ).trim();

  const topicId = data.topicId ? String(data.topicId).trim() : undefined;
  const pollId = data.pollId ? String(data.pollId).trim() : undefined;
  const chatId = data.chatId ? String(data.chatId).trim() : undefined;
  const videoId = data.videoId ? String(data.videoId).trim() : undefined;
  const tab = data.tab ? String(data.tab).trim() : undefined;
  const view = data.view ? String(data.view).trim() : undefined;

  let url = String(
    payload.resolvedUrl ||
      payload.fcmOptions?.link ||
      data.url ||
      ''
  ).trim();
  if (!url) {
    if (topicId) url = `/?mada=${encodeURIComponent(topicId)}`;
    else if (pollId) url = `/?p=${encodeURIComponent(pollId)}`;
    else if (chatId) url = `/?tab=mchart&chat=${encodeURIComponent(chatId)}`;
    else if (videoId) url = `/?tab=video&v=${encodeURIComponent(videoId)}`;
    else if (tab) url = `/?tab=${encodeURIComponent(tab)}${view ? `&view=${encodeURIComponent(view)}` : ''}`;
    else url = '/';
  }

  const tag = String(
    payload.resolvedTag ||
      data.tag ||
      (topicId
        ? `malosha-topic-${topicId}`
        : chatId
          ? `malosha-dm-${chatId}`
          : pollId
            ? `malosha-poll-${pollId}`
            : 'malosha-fcm-push')
  );

  const badgeCountNum = data.badgeCount ? Number(data.badgeCount) : undefined;

  return {
    title,
    body,
    icon: String(notif.icon || data.icon || '/pwa-192x192.png'),
    image: notif.image || data.image || undefined,
    url,
    tag,
    topicId,
    pollId,
    chatId,
    videoId,
    tab,
    view,
    badgeCount: Number.isFinite(badgeCountNum) ? badgeCountNum : undefined,
    messageId: payload.messageId || data.messageId || undefined,
  };
}

export function subscribeForegroundPushMessages(
  onPush: (payload: ParsedPushPayload) => void,
  onSubscriptionChanged?: () => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const seenSignatures = new Map<string, number>();
  let unsubFcm: (() => void) | null = null;
  let disposed = false;

  const emitDeduped = (raw: unknown) => {
    const parsed = normalizePushPayload(raw);
    if (!parsed) return;
    const sig = parsed.messageId || `${parsed.tag}:${parsed.title}:${parsed.body}`;
    const now = Date.now();
    const prev = seenSignatures.get(sig);
    if (prev && now - prev < 6000) {
      return;
    }
    seenSignatures.set(sig, now);
    if (seenSignatures.size > 60) {
      for (const [k, ts] of seenSignatures.entries()) {
        if (now - ts > 15000) seenSignatures.delete(k);
      }
    }
    onPush(parsed);
  };

  void getFirebaseMessaging().then((messaging) => {
    if (disposed || !messaging) return;
    try {
      unsubFcm = onMessage(messaging, (payload) => {
        emitDeduped(payload);
      });
    } catch {
      // Ignore unsupported foreground listener setup
    }
  });

  const handleSwMessage = (event: MessageEvent) => {
    const msg = event.data as { type?: string; payload?: unknown } | null;
    if (!msg) return;
    if (msg.type === 'MALOSHA_FOREGROUND_PUSH') {
      emitDeduped(msg.payload);
    } else if (msg.type === 'MALOSHA_PUSH_SUBSCRIPTION_CHANGED') {
      onSubscriptionChanged?.();
    }
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
  }

  return () => {
    disposed = true;
    if (unsubFcm) {
      try {
        unsubFcm();
      } catch {
        // Ignore
      }
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    }
  };
}

export function subscribeNotificationClicks(
  onClickPayload: (data: ParsedPushClickData) => void
): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  const handleSwMessage = (event: MessageEvent) => {
    const msg = event.data as {
      type?: string;
      data?: Record<string, unknown>;
      url?: string;
    } | null;
    if (!msg || msg.type !== 'MALOSHA_NOTIFICATION_CLICK') return;

    const d = msg.data || {};
    const urlStr = typeof msg.url === 'string' && msg.url ? msg.url : String(d.url || '/');

    let topicId = typeof d.topicId === 'string' && d.topicId ? d.topicId : undefined;
    let pollId = typeof d.pollId === 'string' && d.pollId ? d.pollId : undefined;
    let chatId = typeof d.chatId === 'string' && d.chatId ? d.chatId : undefined;
    let videoId = typeof d.videoId === 'string' && d.videoId ? d.videoId : undefined;
    let tab = typeof d.tab === 'string' && d.tab ? d.tab : undefined;
    let view = typeof d.view === 'string' && d.view ? d.view : undefined;

    try {
      const parsed = new URL(urlStr, window.location.origin);
      topicId = topicId || parsed.searchParams.get('mada') || parsed.searchParams.get('m') || undefined;
      pollId = pollId || parsed.searchParams.get('p') || parsed.searchParams.get('poll') || undefined;
      chatId = chatId || parsed.searchParams.get('chat') || undefined;
      videoId = videoId || parsed.searchParams.get('v') || undefined;
      tab = tab || parsed.searchParams.get('tab') || undefined;
      view = view || parsed.searchParams.get('view') || undefined;
    } catch {
      // Ignore invalid URL strings
    }

    onClickPayload({
      url: urlStr,
      topicId,
      pollId,
      chatId,
      videoId,
      tab,
      view,
    });
  };

  navigator.serviceWorker.addEventListener('message', handleSwMessage);
  return () => {
    navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  };
}
