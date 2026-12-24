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
const BRIDGE_EVENT_NAME = 'malosha:kijiweni-studio-change';
const MAX_SAVED_LIKED_POSTS = 60;
const MAX_HIDDEN_AI_IDS = 450;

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
      e.key.startsWith(HIDDEN_AI_TOPICS_STORAGE_PREFIX)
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

export function extractKijiweniPostImageUrl(topic: Topic): string {
  const candidate =
    (Array.isArray(topic.images) && topic.images.find((u) => typeof u === 'string' && u.trim())) ||
    (typeof topic.coverImage === 'string' ? topic.coverImage.trim() : '');
  if (!candidate) return '';
  const resolved = resolveMakalaCover(candidate);
  if (!resolved) return '';
  return optimizeCloudinaryUrl(resolved, 1280, { quality: 'ultra' }) || resolved;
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

export function readHiddenAiTopicIds(uid?: string | null): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(scopedKey(HIDDEN_AI_TOPICS_STORAGE_PREFIX, uid));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string' && id.trim().length > 0));
  } catch {
    return new Set();
  }
}

export function hideAiTopicForAccount(
  uid: string | null | undefined,
  topicId: string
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
      emitBridgeChange();
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export async function fetchImageBlobForCanvas(imageUrl: string): Promise<Blob | null> {
  const clean = (imageUrl || '').trim();
  if (!clean) return null;

  const tryFetchBlob = async (url: string, withCors = true): Promise<Blob | null> => {
    try {
      const res = await fetch(url, withCors ? { mode: 'cors' } : undefined);
      if (!res.ok) return null;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('application/json')) {
        return null;
      }
      const blob = await res.blob();
      if (!blob || blob.size < 64) return null;
      if (blob.type && !blob.type.startsWith('image/')) {
        // Accept octet-stream if URL is a proxied image
        if (blob.type !== 'application/octet-stream') return null;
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

  // Try backend image proxy first for external RSS / hotlink-protected publishers to avoid CORS canvas taint
  if (clean.startsWith('https://') || clean.startsWith('http://')) {
    const proxyUrl = `/api/news-image-proxy?url=${encodeURIComponent(clean)}`;
    const proxied = await tryFetchBlob(proxyUrl, false);
    if (proxied) return proxied;

    // Direct CORS fallback for hosts that allow CORS
    const directFallback = await tryFetchBlob(clean, true);
    if (directFallback) return directFallback;
  }

  return null;
}
