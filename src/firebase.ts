import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  UserCredential,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  getAuth,
  indexedDBLocalPersistence,
  initializeAuth,
  reauthenticateWithPopup,
  signInWithPopup,
} from 'firebase/auth';
import {
  Firestore,
  FirestoreSettings,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
} from 'firebase/firestore';
import {
  Messaging,
  getMessaging,
  isSupported as isMessagingSupported,
} from 'firebase/messaging';
import firebaseConfig from '../firebase-applet-config.json';

export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const FIREBASE_VAPID_PUBLIC_KEY = (
  import.meta.env.VITE_FIREBASE_VAPID_KEY ||
  'BJx3-YfLJppnJddN7b1Fi5WJfJjeNxB0pvISsVtd-JZzHPvvGzqaV_7LoDVblHSSk0IUiVnwTPTuhz02P3KEQ2M'
).trim();

let messagingPromise: Promise<Messaging | null> | null = null;

export function getFirebaseMessaging(): Promise<Messaging | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!messagingPromise) {
    messagingPromise = isMessagingSupported()
      .then((supported) => (supported ? getMessaging(app) : null))
      .catch(() => null);
  }
  return messagingPromise;
}

async function clearStaleFirestoreIndexedDb(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      await Promise.all(
        dbs
          .filter((entry) => typeof entry.name === 'string' && entry.name.toLowerCase().includes('firestore'))
          .map(
            (entry) =>
              new Promise<void>((resolve) => {
                try {
                  const req = indexedDB.deleteDatabase(entry.name!);
                  req.onsuccess = () => resolve();
                  req.onerror = () => resolve();
                  req.onblocked = () => resolve();
                } catch {
                  resolve();
                }
              })
          )
      );
    }
  } catch {
    // Ignore IndexedDB enumeration/deletion restrictions
  }
}

function createFirestoreInstance(): Firestore {
  const settings = {
    localCache: memoryLocalCache(),
    experimentalAutoDetectLongPolling: true,
    useFetchStreams: false,
  } as FirestoreSettings;

  try {
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void enableNetwork(db).catch(() => {});
  });
}

let recoveryPromise: Promise<void> | null = null;

export async function recoverFromFirestoreAssertion(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (recoveryPromise) return recoveryPromise;

  recoveryPromise = clearStaleFirestoreIndexedDb().finally(() => {
    recoveryPromise = null;
  });
  return recoveryPromise;
}

function createPersistentAuth(): Auth {
  try {
    return initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const auth = createPersistentAuth();
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let activeGooglePopupPromise: Promise<UserCredential> | null = null;

export function signInWithGooglePopup(): Promise<UserCredential> {
  if (activeGooglePopupPromise) {
    return activeGooglePopupPromise;
  }
  const promise = signInWithPopup(auth, googleProvider, browserPopupRedirectResolver).finally(() => {
    if (activeGooglePopupPromise === promise) {
      activeGooglePopupPromise = null;
    }
  });
  activeGooglePopupPromise = promise;
  return promise;
}

export function reauthenticateWithGooglePopup(user: User): Promise<UserCredential> {
  if (activeGooglePopupPromise) {
    return activeGooglePopupPromise;
  }
  const promise = reauthenticateWithPopup(user, googleProvider, browserPopupRedirectResolver).finally(
    () => {
      if (activeGooglePopupPromise === promise) {
        activeGooglePopupPromise = null;
      }
    }
  );
  activeGooglePopupPromise = promise;
  return promise;
}

export const ADMIN_EMAIL = 'mifumomaster@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isFirestoreInternalAssertionError(error: unknown): boolean {
  const errMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    errMsg.includes('internal assertion failed') ||
    errMsg.includes('internal unhandled error') ||
    errMsg.includes('unexpected state (id:') ||
    errMsg.includes("reading 'mutations'")
  );
}

export function isQuotaExceededError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const errMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    errMsg.includes('resource-exhausted') ||
    errMsg.includes('quota exceeded') ||
    errMsg.includes('free daily') ||
    errMsg.includes('daily read units') ||
    errMsg.includes('daily write units')
  );
}

const QUOTA_COOLDOWN_KEY = 'malosha_firestore_quota_until_v1';
const QUOTA_COOLDOWN_MS = 10 * 60 * 1000;
let memoryQuotaCooldownUntil = 0;
let quotaWarnedThisSession = false;
const quotaStatusListeners = new Set<(active: boolean) => void>();

export function isFirestoreQuotaCooldownActive(): boolean {
  const now = Date.now();
  if (memoryQuotaCooldownUntil > now) return true;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.sessionStorage.getItem(QUOTA_COOLDOWN_KEY);
      const ts = raw ? Number(raw) : 0;
      if (ts > now) {
        memoryQuotaCooldownUntil = ts;
        return true;
      }
    } catch {
      // ignore storage restriction
    }
  }
  return false;
}

export function markFirestoreQuotaExceeded(error?: unknown): void {
  const until = Date.now() + QUOTA_COOLDOWN_MS;
  const wasActive = memoryQuotaCooldownUntil > Date.now();
  memoryQuotaCooldownUntil = until;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(QUOTA_COOLDOWN_KEY, String(until));
    } catch {
      // ignore storage restriction
    }
  }
  if (!quotaWarnedThisSession) {
    quotaWarnedThisSession = true;
    const msg = error instanceof Error ? error.message : String(error || 'Quota exceeded');
    console.warn('Firestore Spark daily quota reached; entering cache-friendly cooldown:', msg);
  }
  if (!wasActive) {
    quotaStatusListeners.forEach((cb) => {
      try {
        cb(true);
      } catch {
        // ignore subscriber errors
      }
    });
  }
}

export function clearFirestoreQuotaCooldown(): void {
  memoryQuotaCooldownUntil = 0;
  quotaWarnedThisSession = false;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(QUOTA_COOLDOWN_KEY);
    } catch {
      // ignore
    }
  }
  quotaStatusListeners.forEach((cb) => {
    try {
      cb(false);
    } catch {
      // ignore
    }
  });
}

export function subscribeFirestoreQuotaStatus(listener: (active: boolean) => void): () => void {
  quotaStatusListeners.add(listener);
  return () => {
    quotaStatusListeners.delete(listener);
  };
}

export function isTransientFirestoreError(error: unknown): boolean {
  if (isQuotaExceededError(error)) {
    return false;
  }
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const errMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    isFirestoreInternalAssertionError(error) ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    code === 'cancelled' ||
    errMsg.includes('offline') ||
    errMsg.includes('unavailable') ||
    errMsg.includes('deadline-exceeded') ||
    errMsg.includes('could not reach cloud firestore') ||
    errMsg.includes('failed to get document because the client is offline') ||
    errMsg.includes('network') ||
    errMsg.includes('timeout') ||
    errMsg.includes('transport errored')
  );
}

export async function runFirestoreWithRetry<T>(
  task: () => Promise<T>,
  maxRetries = 3
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await task();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries && isTransientFirestoreError(err)) {
        if (isFirestoreInternalAssertionError(err)) {
          await recoverFromFirestoreAssertion().catch(() => {});
        }
        const delay = 250 * Math.pow(2, attempt);
        await new Promise<void>((resolve) => setTimeout(resolve, delay));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errMsg = error instanceof Error ? error.message : String(error);
  if (isQuotaExceededError(error)) {
    markFirestoreQuotaExceeded(error);
    throw new Error(
      `Kikomo cha matumizi ya bure ya hifadhidata (Firestore Free Quota) kimefikiwa kwa leo. Angalia au ongeza mpango kwenye: https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/usage`
    );
  }
  if (isTransientFirestoreError(error)) {
    console.warn(`Firestore transient warning (${operationType} ${path || ''}):`, errMsg);
    throw new Error('Mawasiliano ya mtandao yalisuasua kwa muda. Tafadhali jaribu tena.');
  }

  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function handleSnapshotObserverError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  onError?: (err: unknown) => void
): void {
  if (isQuotaExceededError(error)) {
    markFirestoreQuotaExceeded(error);
    onError?.(error);
    return;
  }
  if (isTransientFirestoreError(error)) {
    const errMsg = error instanceof Error ? error.message : String(error);
    console.warn(`Firestore listener warning (${operationType} ${path || ''}):`, errMsg);
    onError?.(error);
    return;
  }
  onError?.(error);
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  if (code === 'permission-denied') {
    handleFirestoreError(error, operationType, path);
  }
}

let resolveFirestoreConnected: (() => void) | null = null;
export const whenFirestoreConnected: Promise<void> = new Promise((resolve) => {
  resolveFirestoreConnected = resolve;
  if (typeof window !== 'undefined') {
    window.setTimeout(resolve, 3500);
  } else {
    resolve();
  }
});

async function verifyFirestoreEndpointReachable(): Promise<'ok' | 'config_error' | 'network_error'> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const ctrl = new AbortController();
    const timer =
      typeof window !== 'undefined' ? window.setTimeout(() => ctrl.abort(), 8000) : null;
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: ctrl.signal,
      });
      if (res.ok || res.status === 404 || res.status === 403) {
        return 'ok';
      }
      if (res.status === 400 || res.status === 401) {
        return 'config_error';
      }
      return 'network_error';
    } finally {
      if (timer !== null && typeof window !== 'undefined') window.clearTimeout(timer);
    }
  } catch {
    return 'network_error';
  }
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    resolveFirestoreConnected?.();
    return;
  }

  try {
    // Wait briefly for Firebase Auth persistence to settle so Firestore doesn't open
    // an anonymous Listen stream at t=0 only to tear it down milliseconds later on login restore.
    await Promise.race([
      auth.authStateReady(),
      new Promise<void>((resolve) => {
        if (typeof window !== 'undefined') {
          window.setTimeout(resolve, 1500);
        } else {
          resolve();
        }
      }),
    ]).catch(() => {});

    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const errMsg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (errMsg.includes('the client is offline') || isTransientFirestoreError(error)) {
      // Allow auto-detect long polling a brief moment to negotiate, then retry once
      if (typeof window !== 'undefined') {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 1200));
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return;
      }
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        return;
      } catch {
        const check = await verifyFirestoreEndpointReachable();
        if (check === 'config_error') {
          console.error('Please check your Firebase configuration.');
        }
      }
    }
  } finally {
    resolveFirestoreConnected?.();
  }
}

void testConnection();
