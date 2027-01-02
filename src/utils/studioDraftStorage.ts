const DB_NAME = 'malosha_studio_drafts_v1';
const DB_VERSION = 2;
const STORE_NAME = 'drafts';
const MEDIA_STORE_NAME = 'media_blobs';

let persistentStorageRequested = false;

/**
 * Ask the browser / Android Chrome / PWA runtime to mark IndexedDB as persistent
 * so edited Studio photos are never evicted on phone restart or low memory.
 */
export async function requestPersistentStudioStorage(): Promise<boolean> {
  if (persistentStorageRequested) return true;
  persistentStorageRequested = true;
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.persist === 'function'
    ) {
      const already =
        typeof navigator.storage.persisted === 'function'
          ? await navigator.storage.persisted().catch(() => false)
          : false;
      if (already) return true;
      return await navigator.storage.persist().catch(() => false);
    }
  } catch {
    // Ignore unsupported storage persist API
  }
  return false;
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        db.createObjectStore(MEDIA_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

/**
 * Checks whether a value is a real, non-empty Blob/File (never an empty `{}` left by JSON.stringify).
 */
export function isReadableBlob(value: unknown): value is Blob {
  if (!value || typeof value !== 'object') return false;
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return value.size > 0;
  }
  return false;
}

/**
 * Detaches a live `<input type="file">` File handle into an immutable in-memory Blob copy.
 * Prevents Android Chrome / WebView `NotReadableError` and silent 0-byte loss after phone shutdown.
 */
export async function materializeToStableBlob(
  input: Blob | File | null | undefined,
  fallbackMime = 'image/jpeg'
): Promise<Blob | null> {
  if (!input || !isReadableBlob(input)) return null;
  try {
    const buffer = await input.arrayBuffer();
    if (!buffer || buffer.byteLength === 0) return null;
    const cleanType = (input.type || fallbackMime).split(';')[0].trim() || fallbackMime;
    return new Blob([buffer], { type: cleanType });
  } catch {
    return input;
  }
}

/**
 * Strips binary Blob/File instances before writing emergency metadata fallback to localStorage
 * so JSON.stringify NEVER turns saved photos into empty `{}` objects.
 */
function stripBlobsForLocalFallback(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return null;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripBlobsForLocalFallback(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof Blob !== 'undefined' && v instanceof Blob) {
      out[k] = null;
    } else {
      out[k] = stripBlobsForLocalFallback(v, depth + 1);
    }
  }
  return out;
}

/**
 * Recursively detaches any live File handles inside a draft payload into stable Blobs
 * so IndexedDB writes never fail after a phone reboot.
 */
async function stabilizeBlobsDeep<T>(value: T, depth = 0): Promise<T> {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof File !== 'undefined' && value instanceof File) {
    const stable = await materializeToStableBlob(value, value.type || 'application/octet-stream');
    return (stable || value) as unknown as T;
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return value;
  }
  if (Array.isArray(value)) {
    const arr = await Promise.all(value.map((item) => stabilizeBlobsDeep(item, depth + 1)));
    return arr as unknown as T;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = await stabilizeBlobsDeep(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

export async function saveStudioMediaBlob(key: string, blob: Blob | File | null | undefined): Promise<boolean> {
  if (!key) return false;
  if (!blob) {
    await deleteStudioMediaBlob(key);
    return true;
  }
  const stable = await materializeToStableBlob(blob, blob.type || 'image/jpeg');
  if (!stable) return false;
  void requestPersistentStudioStorage();
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      store.put(stable, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save media blob'));
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadStudioMediaBlob(key: string): Promise<Blob | null> {
  if (!key) return null;
  try {
    const db = await openDraftDb();
    const res = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const val = req.result;
        resolve(isReadableBlob(val) ? val : null);
      };
      req.onerror = () => reject(req.error || new Error('Failed to load media blob'));
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function deleteStudioMediaBlob(key: string): Promise<void> {
  if (!key) return;
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      const store = tx.objectStore(MEDIA_STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete media blob'));
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function saveStudioDraft<T>(key: string, value: T): Promise<void> {
  void requestPersistentStudioStorage();
  const stabilized = await stabilizeBlobsDeep(value);
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(stabilized, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save draft'));
    });
    db.close();
    // Clean any stale blob-less fallback entry once IDB succeeds
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(`malosha_fallback_${key}`);
      }
    } catch {
      // Ignore
    }
  } catch {
    try {
      if (typeof localStorage !== 'undefined') {
        // Save text/layout settings only; never corrupt binary photo Blobs into `{}`
        const safeMeta = stripBlobsForLocalFallback(stabilized);
        localStorage.setItem(`malosha_fallback_${key}`, JSON.stringify(safeMeta));
      }
    } catch {
      // Ignore quota fallback error
    }
  }
}

export async function loadStudioDraft<T>(key: string): Promise<T | null> {
  try {
    const db = await openDraftDb();
    const res = await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error || new Error('Failed to load draft'));
    });
    db.close();
    if (res !== null) return res;
  } catch {
    // Fallback below
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`malosha_fallback_${key}`);
      if (raw) return JSON.parse(raw) as T;
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

export async function clearStudioDraft(key: string): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete draft'));
    });
    db.close();
  } catch {
    // Ignore
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`malosha_fallback_${key}`);
    }
  } catch {
    // Ignore
  }
}

export async function canvasToPngBlob(canvas: HTMLCanvasElement | null): Promise<Blob | null> {
  if (!canvas) return null;
  return new Promise<Blob | null>((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

export async function blobToImageElement(
  blob: Blob | null | undefined
): Promise<{ objectUrl: string; img: HTMLImageElement } | null> {
  if (!isReadableBlob(blob)) return null;
  const objectUrl = URL.createObjectURL(blob);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ objectUrl, img });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

export async function drawBlobOntoCanvas(
  blob: Blob | null | undefined,
  canvas: HTMLCanvasElement | null
): Promise<boolean> {
  if (!isReadableBlob(blob) || !canvas) return false;
  const loaded = await blobToImageElement(blob);
  if (!loaded) return false;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(loaded.img, 0, 0, canvas.width, canvas.height);
  }
  URL.revokeObjectURL(loaded.objectUrl);
  return Boolean(ctx);
}
