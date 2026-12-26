import { Topic, normalizeBoardCategory, resolveMakalaCover } from '../types';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';

export interface LikedKijiweniStudioPost {
  id: string;
  title: string;
  imageUrl: string;
  sourceName: string;
  savedAt: number;
}

const LIKED_STUDIO_STORAGE_PREFIX = 'malosha_kijiweni_liked_studio_v1';
const PENDING_IMPORT_STORAGE_PREFIX = 'malosha_kijiweni_pending_studio_import_v1';
const HIDDEN_AI_TOPICS_STORAGE_PREFIX = 'malosha_hidden_ai_topics_v1';
const HIDDEN_AI_SIGS_STORAGE_PREFIX = 'malosha_hidden_ai_sigs_v1';
const DELETED_AI_GLOBAL_SIGS_KEY = 'malosha_deleted_ai_global_sigs_v1';
const BRIDGE_EVENT_NAME = 'malosha:kijiweni-studio-change';
const MAX_SAVED_LIKED_POSTS = 60;
const MAX_HIDDEN_AI_IDS = 500;
const MAX_DELETED_AI_SIGS = 600;

export interface DeletedAiSignatureEntry {
  id: string;
  urls: string[];
  titles: string[];
  at: number;
}

export interface DeletedAiRegistry {
  ids: Set<string>;
  urls: Set<string>;
  titles: Set<string>;
}

function canonicalizeAiRefUrl(rawUrl?: string): string {
  const clean = (rawUrl || '').trim();
  if (!clean) return '';
  try {
    const u = new URL(clean);
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'at_medium', 'at_campaign'].forEach(
      (p) => u.searchParams.delete(p)
    );
    u.hash = '';
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase();
  } catch {
    return clean.split('#')[0].replace(/\/+$/, '').toLowerCase();
  }
}

function normalizeAiTitleSig(rawTitle?: string): string {
  return (rawTitle || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110);
}

function extractUrlsFromAiBody(body?: string): string[] {
  if (!body) return [];
  const matches = body.match(/https?:\/\/[^\s)>\]]+/gi) || [];
  return matches.map((m) => canonicalizeAiRefUrl(m)).filter(Boolean);
}

function scopedKey(prefix: string, uid?: string | null): string {
  const scope = (uid || '').trim() || 'guest';
  return `${prefix}:${scope}`;
}

function emitBridgeChange(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(BRIDGE_EVENT_NAME));
}

export function subscribeKijiweniStudioChange(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onChange = () => cb();
  const onStorage = (e: StorageEvent) => {
    if (
      !e.key ||
      e.key.startsWith(LIKED_STUDIO_STORAGE_PREFIX) ||
      e.key.startsWith(PENDING_IMPORT_STORAGE_PREFIX) ||
      e.key.startsWith(HIDDEN_AI_TOPICS_STORAGE_PREFIX) ||
      e.key.startsWith(HIDDEN_AI_SIGS_STORAGE_PREFIX) ||
      e.key === DELETED_AI_GLOBAL_SIGS_KEY
    ) {
      cb();
    }
  };
  window.addEventListener(BRIDGE_EVENT_NAME, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(BRIDGE_EVENT_NAME, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

function unwrapProxyImageUrl(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('/api/news-image-proxy?')) {
    try {
      const idx = trimmed.indexOf('?');
      const params = new URLSearchParams(trimmed.slice(idx + 1));
      const inner = params.get('url');
      if (inner && /^https?:\/\//i.test(inner)) return inner.trim();
    } catch {
      // ignore parse failure
    }
  }
  return trimmed;
}

export function extractKijiweniPostImageUrl(topic: Topic): string {
  const body = typeof topic.body === 'string' ? topic.body : '';
  const bodyMarkdownMatch = body.match(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/i);
  const bodyHtmlImgMatch = body.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  const bodyDirectImgMatch = body.match(/https?:\/\/[^\s"'<>)]+\.(?:jpg|jpeg|png|webp)(?:\?[^\s"'<>)]*)?/i);

  const rawCandidate =
    (Array.isArray(topic.images) && topic.images.find((u) => typeof u === 'string' && u.trim())) ||
    (typeof topic.coverImage === 'string' ? topic.coverImage.trim() : '') ||
    bodyMarkdownMatch?.[1] ||
    bodyHtmlImgMatch?.[1] ||
    bodyDirectImgMatch?.[0] ||
    '';
  const candidate = unwrapProxyImageUrl(rawCandidate);
  if (!candidate) return '';
  const resolved = resolveMakalaCover(candidate);
  if (!resolved) return '';
  return optimizeCloudinaryUrl(resolved, 1600, { quality: 'ultra' }) || resolved;
}

export function extractKijiweniPostHeadline(topic: Topic, overrideTitle?: string): string {
  const direct = (overrideTitle ?? topic.title ?? '').trim().replace(/\s*\n+\s*/g, ' ');
  if (direct) return direct;
  const bodyPlain = (topic.body || '')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[video:[^\]]*\]\([^)]+\)/gi, ' ')
    .replace(/[*_`>#-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return bodyPlain.slice(0, 180);
}

export function buildStudioSnapshotFromKijiweniTopic(
  topic: Topic,
  overrideTitle?: string
): LikedKijiweniStudioPost {
  return {
    id: topic.id,
    title: extractKijiweniPostHeadline(topic, overrideTitle),
    imageUrl: extractKijiweniPostImageUrl(topic),
    sourceName: (topic.newsSource || topic.authorName || 'Kijiweni').trim(),
    savedAt: Date.now(),
  };
}

export function listLikedKijiweniPostsForStudio(uid?: string | null): LikedKijiweniStudioPost[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(scopedKey(LIKED_STUDIO_STORAGE_PREFIX, uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is LikedKijiweniStudioPost =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              item.id.trim() &&
              (typeof item.title === 'string' || typeof item.imageUrl === 'string')
          )
      )
      .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  } catch {
    return [];
  }
}

export function saveLikedKijiweniPostForStudio(
  uid: string | null | undefined,
  topic: Topic,
  overrideTitle?: string
): void {
  if (typeof window === 'undefined') return;
  if (normalizeBoardCategory(topic.category) !== 'Kijiweni') return;
  const entry = buildStudioSnapshotFromKijiweniTopic(topic, overrideTitle);
  if (!entry.title && !entry.imageUrl) return;
  try {
    const existing = listLikedKijiweniPostsForStudio(uid).filter((item) => item.id !== entry.id);
    const next = [entry, ...existing].slice(0, MAX_SAVED_LIKED_POSTS);
    window.localStorage.setItem(scopedKey(LIKED_STUDIO_STORAGE_PREFIX, uid), JSON.stringify(next));
    emitBridgeChange();
  } catch {
    // ignore storage quota errors
  }
}

export function removeLikedKijiweniPostForStudio(
  uid: string | null | undefined,
  topicId: string
): void {
  if (typeof window === 'undefined' || !topicId) return;
  try {
    const next = listLikedKijiweniPostsForStudio(uid).filter((item) => item.id !== topicId);
    window.localStorage.setItem(scopedKey(LIKED_STUDIO_STORAGE_PREFIX, uid), JSON.stringify(next));
    emitBridgeChange();
  } catch {
    // ignore storage quota errors
  }
}

export function setPendingStudioKijiweniImport(
  uid: string | null | undefined,
  topic: Topic,
  overrideTitle?: string
): void {
  if (typeof window === 'undefined') return;
  const entry = buildStudioSnapshotFromKijiweniTopic(topic, overrideTitle);
  try {
    window.localStorage.setItem(scopedKey(PENDING_IMPORT_STORAGE_PREFIX, uid), JSON.stringify(entry));
    emitBridgeChange();
  } catch {
    // ignore storage quota errors
  }
}

export function consumePendingStudioKijiweniImport(
  uid?: string | null
): LikedKijiweniStudioPost | null {
  if (typeof window === 'undefined') return null;
  const key = scopedKey(PENDING_IMPORT_STORAGE_PREFIX, uid);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    window.localStorage.removeItem(key);
    const parsed = JSON.parse(raw) as LikedKijiweniStudioPost | null;
    if (!parsed || typeof parsed.id !== 'string') return null;
    return parsed;
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
    return null;
  }
}

export function isAiKijiweniPost(topic: Topic): boolean {
  return Boolean(
    topic.isAiNews ||
      topic.id.startsWith('live_news_') ||
      topic.authorId === 'malosha_live_wire' ||
      (typeof topic.newsSource === 'string' && topic.newsSource.trim().length > 0) ||
      (typeof topic.authorName === 'string' &&
        /malosha\s*ai|m-ai|news\s*assistant|live\s*wire/i.test(topic.authorName))
  );
}

function readRawSigEntries(storageKey: string): DeletedAiSignatureEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is DeletedAiSignatureEntry =>
        Boolean(entry && typeof entry === 'object' && typeof (entry as DeletedAiSignatureEntry).id === 'string')
    );
  } catch {
    return [];
  }
}

function writeRawSigEntry(
  storageKey: string,
  entry: DeletedAiSignatureEntry
): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readRawSigEntries(storageKey).filter((item) => item.id !== entry.id);
    const next = [...existing, entry].slice(-MAX_DELETED_AI_SIGS);
    window.localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
}

export function readHiddenAiTopicIds(uid?: string | null): Set<string> {
  if (typeof window === 'undefined') return new Set();
  const merged = new Set<string>();
  try {
    const raw = window.localStorage.getItem(scopedKey(HIDDEN_AI_TOPICS_STORAGE_PREFIX, uid));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach((id) => {
          if (typeof id === 'string' && id.trim()) merged.add(id.trim());
        });
      }
    }
  } catch {
    // ignore parse error
  }
  readRawSigEntries(scopedKey(HIDDEN_AI_SIGS_STORAGE_PREFIX, uid)).forEach((e) => {
    if (e.id) merged.add(e.id);
  });
  readRawSigEntries(DELETED_AI_GLOBAL_SIGS_KEY).forEach((e) => {
    if (e.id) merged.add(e.id);
  });
  return merged;
}

export function readDeletedAiRegistry(uid?: string | null): DeletedAiRegistry {
  const ids = readHiddenAiTopicIds(uid);
  const urls = new Set<string>();
  const titles = new Set<string>();
  const absorb = (entries: DeletedAiSignatureEntry[]) => {
    for (const e of entries) {
      if (e.id) ids.add(e.id);
      if (Array.isArray(e.urls)) {
        for (const u of e.urls) {
          const clean = canonicalizeAiRefUrl(u);
          if (clean) urls.add(clean);
        }
      }
      if (Array.isArray(e.titles)) {
        for (const t of e.titles) {
          const clean = normalizeAiTitleSig(t);
          if (clean.length >= 12) titles.add(clean);
        }
      }
    }
  };
  absorb(readRawSigEntries(scopedKey(HIDDEN_AI_SIGS_STORAGE_PREFIX, uid)));
  absorb(readRawSigEntries(DELETED_AI_GLOBAL_SIGS_KEY));
  return { ids, urls, titles };
}

export function buildAiSignatureFromTopic(
  topic: Partial<Pick<Topic, 'id' | 'title' | 'newsOriginalTitle' | 'references' | 'body'>> & { id: string }
): DeletedAiSignatureEntry {
  const urls = new Set<string>();
  for (const ref of topic.references || []) {
    const clean = canonicalizeAiRefUrl(ref?.url);
    if (clean) urls.add(clean);
  }
  for (const bodyUrl of extractUrlsFromAiBody(topic.body)) {
    urls.add(bodyUrl);
  }
  const titles = new Set<string>();
  const normMain = normalizeAiTitleSig(topic.title);
  if (normMain.length >= 12) titles.add(normMain);
  const normOrig = normalizeAiTitleSig(topic.newsOriginalTitle);
  if (normOrig.length >= 12) titles.add(normOrig);
  return {
    id: topic.id,
    urls: Array.from(urls).slice(0, 6),
    titles: Array.from(titles).slice(0, 4),
    at: Date.now(),
  };
}

export function hideAiTopicForAccount(
  uid: string | null | undefined,
  topicId: string,
  topicMeta?: Partial<Pick<Topic, 'title' | 'newsOriginalTitle' | 'references' | 'body'>>,
  globalDelete = false
): Set<string> {
  const next = readHiddenAiTopicIds(uid);
  if (!topicId) return next;
  next.add(topicId);
  if (typeof window !== 'undefined') {
    try {
      const trimmed = Array.from(next).slice(-MAX_HIDDEN_AI_IDS);
      window.localStorage.setItem(
        scopedKey(HIDDEN_AI_TOPICS_STORAGE_PREFIX, uid),
        JSON.stringify(trimmed)
      );
      if (topicMeta) {
        const sigEntry = buildAiSignatureFromTopic({ id: topicId, ...topicMeta });
        writeRawSigEntry(scopedKey(HIDDEN_AI_SIGS_STORAGE_PREFIX, uid), sigEntry);
        if (globalDelete) {
          writeRawSigEntry(DELETED_AI_GLOBAL_SIGS_KEY, sigEntry);
        }
      } else if (globalDelete) {
        writeRawSigEntry(DELETED_AI_GLOBAL_SIGS_KEY, {
          id: topicId,
          urls: [],
          titles: [],
          at: Date.now(),
        });
      }
      emitBridgeChange();
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function isAiTopicDeletedOrHidden(
  topic: Topic,
  registry: DeletedAiRegistry
): boolean {
  if (!topic?.id) return false;
  if (registry.ids.has(topic.id)) return true;
  if (!isAiKijiweniPost(topic)) return false;
  if (registry.titles.size > 0) {
    const t1 = normalizeAiTitleSig(topic.title);
    if (t1.length >= 12 && registry.titles.has(t1)) return true;
    const t2 = normalizeAiTitleSig(topic.newsOriginalTitle);
    if (t2.length >= 12 && registry.titles.has(t2)) return true;
  }
  if (registry.urls.size > 0) {
    for (const ref of topic.references || []) {
      const c = canonicalizeAiRefUrl(ref?.url);
      if (c && registry.urls.has(c)) return true;
    }
    for (const u of extractUrlsFromAiBody(topic.body)) {
      if (u && registry.urls.has(u)) return true;
    }
  }
  return false;
}

export function isRawAiNewsItemDeletedOrHidden(
  item: { link?: string; title?: string; originalTitle?: string },
  computedTopicId: string,
  registry: DeletedAiRegistry
): boolean {
  if (computedTopicId && registry.ids.has(computedTopicId)) return true;
  const canon = canonicalizeAiRefUrl(item.link);
  if (canon && registry.urls.has(canon)) return true;
  const t1 = normalizeAiTitleSig(item.title);
  if (t1.length >= 12 && registry.titles.has(t1)) return true;
  const t2 = normalizeAiTitleSig(item.originalTitle);
  if (t2.length >= 12 && registry.titles.has(t2)) return true;
  return false;
}

async function validateDecodableImageBlob(blob: Blob): Promise<boolean> {
  if (!blob || blob.size < 64) return false;
  if (blob.type && blob.type.includes('svg')) return false;
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      const valid = bmp.width > 0 && bmp.height > 0;
      bmp.close();
      return valid;
    } catch {
      return false;
    }
  }
  if (typeof window === 'undefined' || typeof Image === 'undefined') return true;
  return await new Promise<boolean>((resolve) => {
    const objUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      resolve(img.naturalWidth > 0 && img.naturalHeight > 0);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(false);
    };
    img.src = objUrl;
  });
}

async function captureCorsImageViaCanvas(url: string): Promise<Blob | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  return await new Promise<Blob | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    const timer = window.setTimeout(() => resolve(null), 9000);
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = img.naturalWidth || 0;
        const h = img.naturalHeight || 0;
        if (!w || !h) {
          resolve(null);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            resolve(blob && blob.size > 64 ? blob : null);
          },
          'image/jpeg',
          0.95
        );
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export async function fetchImageBlobForCanvas(imageUrl: string): Promise<Blob | null> {
  const clean = unwrapProxyImageUrl(imageUrl);
  if (!clean) return null;

  const tryFetchBlob = async (url: string, withCors = true): Promise<Blob | null> => {
    try {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer =
        ctrl && typeof window !== 'undefined'
          ? window.setTimeout(() => ctrl.abort(), 9000)
          : null;
      let res: Response;
      try {
        res = await fetch(url, {
          ...(withCors ? { mode: 'cors' } : {}),
          ...(ctrl ? { signal: ctrl.signal } : {}),
        });
      } finally {
        if (timer !== null && typeof window !== 'undefined') window.clearTimeout(timer);
      }
      if (!res.ok) return null;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (
        contentType.includes('text/html') ||
        contentType.includes('application/json') ||
        contentType.includes('svg')
      ) {
        return null;
      }
      const blob = await res.blob();
      if (!(await validateDecodableImageBlob(blob))) {
        return null;
      }
      return blob;
    } catch {
      return null;
    }
  };

  const isLocalOrSameOrigin =
    typeof window !== 'undefined' &&
    (clean.startsWith('/') ||
      clean.startsWith('data:') ||
      clean.startsWith('blob:') ||
      clean.startsWith(window.location.origin));

  if (isLocalOrSameOrigin || clean.startsWith('https://res.cloudinary.com/')) {
    const direct = await tryFetchBlob(clean, true);
    if (direct) return direct;
  }

  if (clean.startsWith('https://') || clean.startsWith('http://')) {
    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const isStaticFirebaseHost =
      host.endsWith('.web.app') || host.endsWith('.firebaseapp.com');

    // 1. Try backend proxy first on Cloud Run / local server (best speed & zero CORS taint)
    if (!isStaticFirebaseHost) {
      const proxyUrl = `/api/news-image-proxy?url=${encodeURIComponent(clean)}`;
      const proxied = await tryFetchBlob(proxyUrl, false);
      if (proxied) return proxied;
    }

    // 2. Try direct CORS fetch (works on Cloudinary, CDNs with ACAO: *)
    const directFallback = await tryFetchBlob(clean, true);
    if (directFallback) return directFallback;

    // 3. Try CORS-enabled public image mirror (works on static Firebase Hosting when publisher blocks CORS)
    const cleanNoProto = clean.replace(/^https?:\/\//i, '');
    const mirrorUrl = `https://images.weserv.nl/?url=${encodeURIComponent(cleanNoProto)}&output=jpg&q=95`;
    const mirrored = await tryFetchBlob(mirrorUrl, true);
    if (mirrored) return mirrored;

    // 4. Final attempt via crossOrigin="anonymous" <img> canvas capture
    const canvasCaptured = await captureCorsImageViaCanvas(clean);
    if (canvasCaptured) return canvasCaptured;
  }

  return null;
}
