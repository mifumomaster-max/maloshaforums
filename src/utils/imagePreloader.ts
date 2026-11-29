const preloadedUrls = new Set<string>();
const pendingUrls = new Set<string>();
const queue: string[] = [];
let activeWorkers = 0;
const MAX_CONCURRENCY = 4;

export function isImagePreloaded(url: string): boolean {
  return Boolean(url && preloadedUrls.has(url));
}

function pumpQueue() {
  if (typeof window === 'undefined') return;
  while (activeWorkers < MAX_CONCURRENCY && queue.length > 0) {
    const nextUrl = queue.shift();
    if (!nextUrl || preloadedUrls.has(nextUrl) || pendingUrls.has(nextUrl)) {
      continue;
    }
    pendingUrls.add(nextUrl);
    activeWorkers += 1;

    const img = new window.Image();
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';

    const finish = (ok: boolean) => {
      pendingUrls.delete(nextUrl);
      if (ok) {
        preloadedUrls.add(nextUrl);
      }
      activeWorkers = Math.max(0, activeWorkers - 1);
      window.setTimeout(pumpQueue, 24);
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        void img.decode().catch(() => {}).finally(() => finish(true));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = nextUrl;
  }
}

export function enqueueBackgroundImagePreload(urls: string[]): void {
  if (typeof window === 'undefined' || urls.length === 0) return;
  for (const raw of urls) {
    const url = raw.trim();
    if (!url || preloadedUrls.has(url) || pendingUrls.has(url)) continue;
    if (!queue.includes(url)) {
      queue.push(url);
    }
  }
  pumpQueue();
}
