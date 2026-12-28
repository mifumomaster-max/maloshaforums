const preloadedUrls = new Set<string>();
const pendingUrls = new Set<string>();
const queue: string[] = [];
let activeWorkers = 0;
const MAX_CONCURRENCY = 4;
const MAX_QUEUE_SIZE = 18;

export function isImagePreloaded(url: string): boolean {
  return Boolean(url && preloadedUrls.has(url));
}

function pumpQueue() {
  if (typeof window === 'undefined') return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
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

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      pendingUrls.delete(nextUrl);
      if (ok) {
        if (preloadedUrls.size > 160) preloadedUrls.clear();
        preloadedUrls.add(nextUrl);
      }
      activeWorkers = Math.max(0, activeWorkers - 1);
      window.setTimeout(pumpQueue, 15);
    };

    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = nextUrl;
  }
}

export function enqueueBackgroundImagePreload(urls: string[]): void {
  if (typeof window === 'undefined' || urls.length === 0) return;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  for (const raw of urls) {
    if (queue.length >= MAX_QUEUE_SIZE) break;
    const url = raw.trim();
    if (!url || preloadedUrls.has(url) || pendingUrls.has(url)) continue;
    if (!queue.includes(url)) {
      queue.push(url);
    }
  }
  pumpQueue();
}
