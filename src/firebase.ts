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
  const settings: FirestoreSettings = {
    localCache: memoryLocalCache(),
    experimentalAutoDetectLongPolling: true,
  };

  try {
    return initializeFirestore(app, settings, firebaseConfig.firestoreDatabaseId);
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreInstance();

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
    errMsg.includes('unexpected state (id:') ||
    errMsg.includes("reading 'mutations'")
  );
}

export function isQuotaExceededError(error: unknown): boolean {
  const errMsg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    errMsg.includes('quota exceeded') ||
    errMsg.includes('free daily') ||
    errMsg.includes('daily read units') ||
    errMsg.includes('daily write units')
  );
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
    console.error('Firestore Daily Quota Exceeded:', errMsg);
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

let resolveFirestoreConnected: (() => void) | null = null;
export const whenFirestoreConnected: Promise<void> = new Promise((resolve) => {
  resolveFirestoreConnected = resolve;
  if (typeof window !== 'undefined') {
    window.setTimeout(resolve, 2000);
  } else {
    resolve();
  }
});

let wasBrowserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => {
    wasBrowserOffline = true;
  });
  window.addEventListener('online', () => {
    if (wasBrowserOffline) {
      wasBrowserOffline = false;
    }
  });
}

async function verifyFirestoreEndpointReachable(): Promise<boolean> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/test/connection?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const ctrl = new AbortController();
    const timer =
      typeof window !== 'undefined' ? window.setTimeout(() => ctrl.abort(), 5000) : null;
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: ctrl.signal,
      });
      if (res.ok) return true;
      if (res.status === 404) {
        const text = await res.text().catch(() => '');
        return text.includes('/documents/test/connection') || text.includes('NOT_FOUND');
      }
      return false;
    } finally {
      if (timer !== null && typeof window !== 'undefined') window.clearTimeout(timer);
    }
  } catch {
    return false;
  }
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    wasBrowserOffline = true;
    resolveFirestoreConnected?.();
    return;
  }

  // Wait briefly for Firebase Auth to finish hydrating stored credentials before starting Watch streams
  await Promise.race([
    auth.authStateReady().catch(() => {}),
    new Promise<void>((resolve) => {
      setTimeout(resolve, 1500);
    }),
  ]);

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isTransientFirestoreError(error)) {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        wasBrowserOffline = true;
        resolveFirestoreConnected?.();
        return;
      }
      const endpointOk = await verifyFirestoreEndpointReachable();
      if (endpointOk) {
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 1500));
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (retryError) {
        if (isTransientFirestoreError(retryError)) {
          const retryEndpointOk = await verifyFirestoreEndpointReachable();
          if (!retryEndpointOk) {
            console.error('Please check your Firebase configuration.');
          }
        }
      }
    }
  } finally {
    resolveFirestoreConnected?.();
  }
}

void testConnection();
