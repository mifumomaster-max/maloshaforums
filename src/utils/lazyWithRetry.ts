import { ComponentType, lazy } from 'react';

export const CHUNK_RELOAD_GUARD_KEY = 'malosha_chunk_reload_at_v1';

export function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  const low = msg.toLowerCase();
  return (
    low.includes('failed to fetch dynamically imported module') ||
    low.includes('importing a module script failed') ||
    low.includes('error loading dynamically imported module') ||
    low.includes('loading chunk') ||
    low.includes('loading css chunk')
  );
}

export function triggerGuardedChunkReload(cooldownMs = 15000): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastReload = Number(window.sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || '0');
    if (!Number.isFinite(lastReload) || Date.now() - lastReload > cooldownMs) {
      window.sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(Date.now()));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return false;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    let lastError: unknown;
    const retryDelays = [350, 900];
    for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
      try {
        return await loader();
      } catch (err) {
        lastError = err;
        if (!isChunkLoadError(err) || attempt === retryDelays.length) break;
        await new Promise((r) => setTimeout(r, retryDelays[attempt]));
      }
    }
    if (isChunkLoadError(lastError) && triggerGuardedChunkReload()) {
      // Keep promise pending briefly so ErrorBoundary doesn't flash during reload
      await new Promise((r) => setTimeout(r, 4000));
    }
    throw lastError;
  });
}
