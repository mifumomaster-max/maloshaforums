import { Topic, normalizeBoardCategory } from '../types';

const PREFS_STORAGE_PREFIX = 'malosha_kijiweni_prefs_v1:';
const PURGED_CYCLE_KEY = 'malosha_ai_news_purged_cycle_v1';
const TRANSLATION_CACHE_PREFIX = 'malosha_kijiweni_news_tr_v1:';

export type KijiweniEngagementKind = 'view' | 'expand' | 'like' | 'unlike' | 'comment';

interface CategoryAffinityRecord {
  score: number;
  updatedAt: number;
}

interface StoredPrefs {
  categories: Record<string, CategoryAffinityRecord>;
  totalSignals: number;
}

/**
 * News Cycle Day Key (rolls over at 00:30 AM East Africa Time / UTC+3 — "saa sita na nusu usiku").
 * Example: 2026-12-23 00:29 EAT -> "2026-12-22"
 *          2026-12-23 00:30 EAT -> "2026-12-23"
 */
export function getAiNewsCycleDayKey(nowMs = Date.now()): string {
  // EAT is UTC+3h (180m). Shift by 180m - 30m = 150m so UTC midnight aligns with 00:30 AM EAT.
  const shifted = new Date(nowMs + 150 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns true for ALL Kijiweni posts (both member posts and AI Habari za Leo)
 * plus any AI-tagged cycle news whose cycle day key has passed 00:30 AM EAT ("saa sita na nusu usiku").
 * Non-AI Makala articles and Fursa listings are never expired by this midnight cycle.
 */
export function isTopicExpiredAtMidnight30(topic: Topic, nowMs = Date.now()): boolean {
  const board = normalizeBoardCategory(topic.category);
  const isKijiweniBoard = board === 'Kijiweni';
  const isAiTopic = Boolean(topic.isAiNews || topic.aiCycleDayKey);
  if (!isKijiweniBoard && !isAiTopic) return false;

  const currentCycle = getAiNewsCycleDayKey(nowMs);
  if (topic.aiCycleDayKey) {
    return topic.aiCycleDayKey < currentCycle;
  }
  const createdMs = topic.createdAt ? topic.createdAt.toMillis() : nowMs;
  return getAiNewsCycleDayKey(createdMs) < currentCycle;
}

/**
 * Extracts all unique Cloudinary HTTPS asset URLs referenced by a topic (coverImage, images[], body).
 */
export function extractCloudinaryUrlsFromTopic(
  topic: Partial<Pick<Topic, 'coverImage' | 'images' | 'body'>>
): string[] {
  const urls = new Set<string>();
  const addIfCloudinary = (raw?: string) => {
    const clean = String(raw || '').trim();
    if (/^https:\/\/res\.cloudinary\.com\//i.test(clean)) {
      urls.add(clean);
    }
  };
  addIfCloudinary(topic.coverImage);
  if (Array.isArray(topic.images)) {
    for (const img of topic.images) {
      addIfCloudinary(img);
    }
  }
  if (typeof topic.body === 'string' && topic.body.includes('res.cloudinary.com')) {
    const matches = topic.body.match(/https:\/\/res\.cloudinary\.com\/[^\s)\]"'<>]+/gi) || [];
    for (const m of matches) {
      addIfCloudinary(m);
    }
  }
  return Array.from(urls);
}

export function getLastPurgedAiNewsCycle(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(PURGED_CYCLE_KEY) || '';
  } catch {
    return '';
  }
}

export function markAiNewsCyclePurged(cycleDayKey: string): void {
  if (typeof window === 'undefined' || !cycleDayKey) return;
  try {
    window.localStorage.setItem(PURGED_CYCLE_KEY, cycleDayKey);
  } catch {
    // ignore quota errors
  }
}

export function normalizeNewsCategoryLabel(raw?: string): string {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'tanzania' || s.includes('habari za ndani') || s === 'habari') return 'Tanzania';
  if (s === 'tech' || s.includes('teknolojia')) return 'Teknolojia';
  if (s === 'politics' || s.includes('siasa')) return 'Siasa';
  if (s === 'economy' || s.includes('uchumi') || s.includes('biashara')) return 'Uchumi';
  if (s.includes('money') || s.includes('psychology') || s.includes('saikolojia')) {
    return 'Money Psychology';
  }
  if (s === 'sports' || s.includes('michezo')) return 'Michezo';
  if (s === 'science' || s.includes('ugunduzi') || s.includes('sayansi')) return 'Ugunduzi';
  if (s === 'world' || s.includes('dunia')) return 'Dunia';
  if (s.includes('jamii')) return 'Jamii';
  return (raw || '').trim();
}

export function resolveTopicNewsCategory(topic: Topic): string {
  if (topic.newsCategory) return normalizeNewsCategoryLabel(topic.newsCategory);
  for (const tag of topic.tags || []) {
    const normalized = normalizeNewsCategoryLabel(tag);
    if (normalized) return normalized;
  }
  return '';
}

function prefsKey(uid?: string | null): string {
  return `${PREFS_STORAGE_PREFIX}${uid || 'anon'}`;
}

function readStoredPrefs(uid?: string | null): StoredPrefs {
  if (typeof window === 'undefined') return { categories: {}, totalSignals: 0 };
  try {
    const raw = window.localStorage.getItem(prefsKey(uid));
    if (!raw) return { categories: {}, totalSignals: 0 };
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    return {
      categories:
        parsed?.categories && typeof parsed.categories === 'object' ? parsed.categories : {},
      totalSignals: Number(parsed?.totalSignals || 0),
    };
  } catch {
    return { categories: {}, totalSignals: 0 };
  }
}

function writeStoredPrefs(uid: string | null | undefined, prefs: StoredPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(prefsKey(uid), JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

const ENGAGEMENT_DELTA: Record<KijiweniEngagementKind, number> = {
  view: 1,
  expand: 3,
  like: 5,
  unlike: -3,
  comment: 4,
};

/**
 * 100% localStorage engagement tracking (0 Firestore reads/writes)
 * Tracks categories and tags the user views, expands ("Soma Zaidi"), likes, or comments on.
 */
export function recordKijiweniEngagement(
  uid: string | null | undefined,
  topic: Topic,
  kind: KijiweniEngagementKind
): void {
  if (typeof window === 'undefined') return;
  const keys = new Set<string>();
  const resolvedCat = resolveTopicNewsCategory(topic);
  if (resolvedCat) keys.add(resolvedCat.toLowerCase());
  for (const t of topic.tags || []) {
    const clean = String(t || '').trim().toLowerCase();
    if (clean.length >= 3 && clean !== 'kijiweni') {
      keys.add(clean);
    }
  }
  if (keys.size === 0) return;

  const now = Date.now();
  const prefs = readStoredPrefs(uid);
  const delta = ENGAGEMENT_DELTA[kind] || 1;

  for (const key of keys) {
    const existing = prefs.categories[key] || { score: 0, updatedAt: now };
    const daysSince = Math.max(0, (now - (existing.updatedAt || now)) / (24 * 3600 * 1000));
    const decayed = existing.score * Math.pow(0.92, daysSince);
    const nextScore = Math.max(0, Math.min(120, Number((decayed + delta).toFixed(2))));
    prefs.categories[key] = { score: nextScore, updatedAt: now };
  }

  prefs.totalSignals = Math.min(10000, prefs.totalSignals + 1);
  writeStoredPrefs(uid, prefs);
}

/**
 * Returns an affinity score in 0..10 indicating how strongly this post matches the user's likes & views.
 */
export function getKijiweniAffinityScore(uid: string | null | undefined, topic: Topic): number {
  const prefs = readStoredPrefs(uid);
  if (prefs.totalSignals <= 0) return 0;

  let best = 0;
  const now = Date.now();
  const candidates = new Set<string>();
  const resolvedCat = resolveTopicNewsCategory(topic);
  if (resolvedCat) candidates.add(resolvedCat.toLowerCase());
  for (const t of topic.tags || []) {
    const clean = String(t || '').trim().toLowerCase();
    if (clean) candidates.add(clean);
  }

  for (const key of candidates) {
    const rec = prefs.categories[key];
    if (!rec || rec.score <= 0) continue;
    const daysSince = Math.max(0, (now - (rec.updatedAt || now)) / (24 * 3600 * 1000));
    const effective = rec.score * Math.pow(0.92, daysSince);
    if (effective > best) best = effective;
  }

  if (best < 2) return 0;
  return Math.min(10, Number((best / 4).toFixed(2)));
}

export function hasKijiweniPersonalization(uid?: string | null): boolean {
  const prefs = readStoredPrefs(uid);
  return prefs.totalSignals >= 2;
}

export interface CachedSwahiliNewsTranslation {
  title: string;
  summary: string;
  showingSw: boolean;
  translatedAt: number;
}

export function readCachedKijiweniNewsTranslation(
  uid: string | null | undefined,
  topicId: string
): CachedSwahiliNewsTranslation | null {
  if (typeof window === 'undefined' || !topicId) return null;
  try {
    const raw = window.localStorage.getItem(`${TRANSLATION_CACHE_PREFIX}${uid || 'anon'}`);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CachedSwahiliNewsTranslation>;
    return map?.[topicId] || null;
  } catch {
    return null;
  }
}

export function writeCachedKijiweniNewsTranslation(
  uid: string | null | undefined,
  topicId: string,
  entry: CachedSwahiliNewsTranslation
): void {
  if (typeof window === 'undefined' || !topicId) return;
  try {
    const storageKey = `${TRANSLATION_CACHE_PREFIX}${uid || 'anon'}`;
    const raw = window.localStorage.getItem(storageKey);
    const map = raw ? (JSON.parse(raw) as Record<string, CachedSwahiliNewsTranslation>) : {};
    map[topicId] = entry;
    const trimmed = Object.entries(map)
      .sort((a, b) => (b[1].translatedAt || 0) - (a[1].translatedAt || 0))
      .slice(0, 120);
    window.localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(trimmed)));
  } catch {
    // ignore quota errors
  }
}
