import { Topic, normalizeBoardCategory } from '../types';

const PREFS_STORAGE_PREFIX = 'malosha_kijiweni_prefs_v1:';
const FOLLOWED_MEMBERS_PREFIX = 'malosha_followed_members_v1:';
const PURGED_CYCLE_KEY = 'malosha_ai_news_purged_cycle_v2';
const TRANSLATION_CACHE_PREFIX = 'malosha_kijiweni_news_tr_v1:';

export type KijiweniEngagementKind = 'view' | 'expand' | 'like' | 'unlike' | 'comment';

interface CategoryAffinityRecord {
  score: number;
  updatedAt: number;
}

const PREFS_CHANGE_EVENT = 'malosha-kijiweni-prefs-changed';

interface StoredPrefs {
  categories: Record<string, CategoryAffinityRecord>;
  sources?: Record<string, CategoryAffinityRecord>;
  keywords?: Record<string, CategoryAffinityRecord>;
  followedSources: string[];
  totalSignals: number;
}

const PREF_STOPWORDS = new Set([
  'kwa', 'katika', 'kwenye', 'hii', 'hiyo', 'hizo', 'huu', 'hawa', 'wale', 'yake', 'zake',
  'wake', 'wote', 'zote', 'lote', 'sana', 'zaidi', 'kuwa', 'kama', 'lakini', 'baada', 'kabla',
  'kutoka', 'kwenda', 'nchini', 'mkuu', 'mpya', 'mambo', 'habari', 'taarifa', 'leo', 'jana',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'has', 'been', 'will', 'about',
  'what', 'when', 'where', 'which', 'into', 'over', 'after', 'more', 'most', 'news', 'says',
]);

function extractTopicPreferenceKeywords(text?: string): string[] {
  if (!text) return [];
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !PREF_STOPWORDS.has(w) && !/^\d+$/.test(w));
  return Array.from(new Set(words)).slice(0, 12);
}

/**
 * News Cycle Day Key (rolls over at exact 00:30 AM East Africa Time / UTC+3 — "saa sita na nusu usiku").
 * Example: 2026-12-23 00:29 EAT -> "2026-12-22"
 *          2026-12-23 00:30 EAT -> "2026-12-23"
 */
export function getAiNewsCycleDayKey(nowMs = Date.now()): string {
  // EAT is UTC+3h (180m). Subtracting 30m (= +150m from UTC) aligns UTC midnight with 00:30 AM EAT.
  const shifted = new Date(nowMs + 150 * 60 * 1000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Exact UTC epoch millisecond timestamp for the start of the active 00:30 AM EAT daily cycle.
 */
export function getAiNewsCycleStartMs(nowMs = Date.now()): number {
  const shifted = new Date(nowMs + 150 * 60 * 1000);
  return (
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0, 0) -
    150 * 60 * 1000
  );
}

/**
 * Returns true for ALL Kijiweni posts (both member posts and AI Habari za Leo)
 * plus any AI-tagged cycle news whose cycle day key or timestamps precede today's 00:30 AM EAT rollover
 * ("saa sita na nusu usiku"). Non-AI Makala articles and Fursa listings are never expired.
 */
export function isTopicExpiredAtMidnight30(topic: Topic, nowMs = Date.now()): boolean {
  const board = normalizeBoardCategory(topic.category);
  const isKijiweniBoard = board === 'Kijiweni';
  const isAiTopic = Boolean(topic.isAiNews || topic.aiCycleDayKey);
  if (!isKijiweniBoard && !isAiTopic) return false;

  const currentCycle = getAiNewsCycleDayKey(nowMs);
  const cycleStartMs = getAiNewsCycleStartMs(nowMs);

  // Check Kijiweni cycle key first, then Firestore creation timestamp.
  // Never expire an active today post just because the source article newsPublishedAtMs predates 00:30 EAT.
  if (topic.aiCycleDayKey) {
    if (topic.aiCycleDayKey < currentCycle) return true;
    if (topic.aiCycleDayKey >= currentCycle) return false;
  }
  if (topic.createdAt && typeof topic.createdAt.toMillis === 'function') {
    return topic.createdAt.toMillis() < cycleStartMs;
  }
  if (typeof topic.newsPublishedAtMs === 'number' && topic.newsPublishedAtMs > 0) {
    return topic.newsPublishedAtMs < cycleStartMs;
  }
  return false;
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
  if (
    s === 'education_tz' ||
    s === 'elimu tz' ||
    s === 'elimutz' ||
    s.includes('elimu') ||
    s.includes('walimu') ||
    s.includes('mwalimu') ||
    s.includes('tamisemi') ||
    s.includes('necta') ||
    s.includes('heslb')
  ) {
    return 'Elimu TZ';
  }
  if (s === 'tanzania' || s.includes('habari za ndani') || s === 'habari') return 'Tanzania';
  if (
    s === 'magazeti' ||
    s.includes('magazeti') ||
    s.includes('gazeti') ||
    s.includes('newspaper') ||
    s.includes('vichwa vya habari') ||
    s.includes('front page')
  ) {
    return 'Magazeti';
  }
  if (
    s === 'motivation' ||
    s.includes('motivation') ||
    s.includes('motivational') ||
    s.includes('hamasa') ||
    s.includes('maendeleo binafsi') ||
    s.includes('personal growth') ||
    s.includes('mindset')
  ) {
    return 'Motivation';
  }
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

export function normalizeNewsSourceKey(sourceName?: string): string {
  return String(sourceName || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildNewsSourceVirtualUid(sourceName?: string): string {
  const slug = normalizeNewsSourceKey(sourceName).replace(/\s+/g, '_').slice(0, 64);
  return slug ? `news_source_${slug}` : 'malosha_live_wire';
}

export function isNewsSourceVirtualUid(uid?: string | null): boolean {
  return Boolean(uid && (uid === 'malosha_live_wire' || uid.startsWith('news_source_')));
}

function readStoredPrefs(uid?: string | null): StoredPrefs {
  if (typeof window === 'undefined') {
    return { categories: {}, sources: {}, keywords: {}, followedSources: [], totalSignals: 0 };
  }
  try {
    const raw = window.localStorage.getItem(prefsKey(uid));
    if (!raw) {
      return { categories: {}, sources: {}, keywords: {}, followedSources: [], totalSignals: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    const followedSources = Array.isArray(parsed?.followedSources)
      ? Array.from(
          new Set(
            parsed.followedSources
              .map((s) => normalizeNewsSourceKey(String(s)))
              .filter(Boolean)
          )
        ).slice(0, 120)
      : [];
    return {
      categories:
        parsed?.categories && typeof parsed.categories === 'object' ? parsed.categories : {},
      sources: parsed?.sources && typeof parsed.sources === 'object' ? parsed.sources : {},
      keywords: parsed?.keywords && typeof parsed.keywords === 'object' ? parsed.keywords : {},
      followedSources,
      totalSignals: Number(parsed?.totalSignals || 0),
    };
  } catch {
    return { categories: {}, sources: {}, keywords: {}, followedSources: [], totalSignals: 0 };
  }
}

function emitPrefsChanged(): void {
  if (typeof window === 'undefined') return;
  const dispatch = () => {
    try {
      window.dispatchEvent(new CustomEvent(PREFS_CHANGE_EVENT));
    } catch {
      // ignore event errors
    }
  };
  if (typeof queueMicrotask === 'function') {
    queueMicrotask(dispatch);
  } else {
    window.setTimeout(dispatch, 0);
  }
}

export function subscribeKijiweniPrefsChange(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange();
  window.addEventListener(PREFS_CHANGE_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(PREFS_CHANGE_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}

function writeStoredPrefs(uid: string | null | undefined, prefs: StoredPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(prefsKey(uid), JSON.stringify(prefs));
    emitPrefsChanged();
  } catch {
    // ignore quota errors
  }
}

export function getFollowedNewsSources(uid?: string | null): string[] {
  return readStoredPrefs(uid).followedSources;
}

export function isFollowingNewsSource(
  uid: string | null | undefined,
  sourceName?: string
): boolean {
  const key = normalizeNewsSourceKey(sourceName);
  if (!key) return false;
  return readStoredPrefs(uid).followedSources.includes(key);
}

/**
 * 100% localStorage cache for followed Firestore member UIDs so post cards never run extra getDoc reads.
 */
export function getFollowedMemberUids(viewerUid?: string | null): Set<string> {
  if (typeof window === 'undefined' || !viewerUid) return new Set();
  try {
    const raw = window.localStorage.getItem(`${FOLLOWED_MEMBERS_PREFIX}${viewerUid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === 'string' && v.length > 0))
      : new Set();
  } catch {
    return new Set();
  }
}

export function isFollowingMemberUid(
  viewerUid: string | null | undefined,
  targetUid?: string | null
): boolean {
  if (!viewerUid || !targetUid || viewerUid === targetUid) return false;
  return getFollowedMemberUids(viewerUid).has(targetUid);
}

export function setFollowingMemberUid(
  viewerUid: string | null | undefined,
  targetUid: string | null | undefined,
  following: boolean
): void {
  if (typeof window === 'undefined' || !viewerUid || !targetUid || viewerUid === targetUid) {
    return;
  }
  try {
    const current = getFollowedMemberUids(viewerUid);
    if (following) {
      if (current.has(targetUid)) return;
      current.add(targetUid);
    } else {
      if (!current.has(targetUid)) return;
      current.delete(targetUid);
    }
    window.localStorage.setItem(
      `${FOLLOWED_MEMBERS_PREFIX}${viewerUid}`,
      JSON.stringify(Array.from(current).slice(-300))
    );
    emitPrefsChanged();
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Toggles following a news source/account (e.g. "BBC Swahili", "ITV Tanzania", "The Verge")
 * and boosts/decays related category affinity so future stories from followed sources & topics rise.
 */
export function toggleFollowedNewsSource(
  uid: string | null | undefined,
  sourceName: string,
  relatedCategory?: string
): boolean {
  const key = normalizeNewsSourceKey(sourceName);
  if (!key) return false;
  const prefs = readStoredPrefs(uid);
  const exists = prefs.followedSources.includes(key);
  const nextFollowing = !exists;
  prefs.followedSources = nextFollowing
    ? Array.from(new Set([...prefs.followedSources, key])).slice(0, 120)
    : prefs.followedSources.filter((s) => s !== key);

  if (relatedCategory) {
    const catKey = normalizeNewsCategoryLabel(relatedCategory).toLowerCase();
    if (catKey) {
      const now = Date.now();
      const existing = prefs.categories[catKey] || { score: 0, updatedAt: now };
      const daysSince = Math.max(0, (now - (existing.updatedAt || now)) / (24 * 3600 * 1000));
      const decayed = existing.score * Math.pow(0.92, daysSince);
      const delta = nextFollowing ? 10 : -4;
      prefs.categories[catKey] = {
        score: Math.max(0, Math.min(250, Number((decayed + delta).toFixed(2)))),
        updatedAt: now,
      };
    }
  }

  prefs.totalSignals = Math.min(10000, prefs.totalSignals + 1);
  writeStoredPrefs(uid, prefs);
  return nextFollowing;
}

const ENGAGEMENT_DELTA: Record<KijiweniEngagementKind, number> = {
  view: 1,
  expand: 4,
  like: 14,
  unlike: -10,
  comment: 6,
};

function applyAffinityDelta(
  bucket: Record<string, CategoryAffinityRecord>,
  key: string,
  delta: number,
  now: number,
  maxScore = 250
): void {
  const existing = bucket[key] || { score: 0, updatedAt: now };
  const daysSince = Math.max(0, (now - (existing.updatedAt || now)) / (24 * 3600 * 1000));
  const decayed = existing.score * Math.pow(0.92, daysSince);
  const nextScore = Math.max(0, Math.min(maxScore, Number((decayed + delta).toFixed(2))));
  if (nextScore <= 0) {
    delete bucket[key];
  } else {
    bucket[key] = { score: nextScore, updatedAt: now };
  }
}

/**
 * 100% localStorage engagement tracking (0 Firestore reads/writes)
 * Tracks categories, sources, tags, and headline keywords the user likes, expands, comments on, or views.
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

  const sourceKey = normalizeNewsSourceKey(topic.newsSource || (topic.isAiNews ? topic.authorName : ''));
  const titleWords =
    kind === 'like' || kind === 'unlike' || kind === 'comment'
      ? extractTopicPreferenceKeywords(`${topic.title || ''} ${topic.newsOriginalTitle || ''}`)
      : [];

  if (keys.size === 0 && !sourceKey && titleWords.length === 0) return;

  const now = Date.now();
  const prefs = readStoredPrefs(uid);
  const delta = ENGAGEMENT_DELTA[kind] || 1;
  prefs.sources = prefs.sources || {};
  prefs.keywords = prefs.keywords || {};

  for (const key of keys) {
    applyAffinityDelta(prefs.categories, key, delta, now, 250);
  }

  if (sourceKey && (kind === 'like' || kind === 'unlike' || kind === 'comment' || kind === 'expand')) {
    const srcDelta = kind === 'like' ? 10 : kind === 'unlike' ? -7 : kind === 'comment' ? 4 : 2;
    applyAffinityDelta(prefs.sources, sourceKey, srcDelta, now, 180);
  }

  if (titleWords.length > 0) {
    const kwDelta = kind === 'like' ? 6 : kind === 'unlike' ? -4 : 3;
    for (const kw of titleWords) {
      applyAffinityDelta(prefs.keywords, kw, kwDelta, now, 90);
    }
    // Trim keyword dictionary to top 160 strongest entries
    const kwEntries = Object.entries(prefs.keywords);
    if (kwEntries.length > 160) {
      kwEntries.sort((a, b) => b[1].score - a[1].score);
      prefs.keywords = Object.fromEntries(kwEntries.slice(0, 160));
    }
  }

  prefs.totalSignals = Math.min(10000, prefs.totalSignals + 1);
  writeStoredPrefs(uid, prefs);
}

/**
 * Returns an affinity score in 0..45 indicating how strongly this post matches the user's likes, followed sources & views.
 */
export function getKijiweniAffinityScore(uid: string | null | undefined, topic: Topic): number {
  const prefs = readStoredPrefs(uid);
  const sourceKey = normalizeNewsSourceKey(topic.newsSource || (topic.isAiNews ? topic.authorName : ''));
  const isFollowedSource = Boolean(sourceKey && prefs.followedSources.includes(sourceKey));
  if (prefs.totalSignals <= 0 && !isFollowedSource) return 0;

  const now = Date.now();
  let bestCat = 0;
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
    if (effective > bestCat) bestCat = effective;
  }

  // Direct liked source bonus
  let sourceBonus = 0;
  if (sourceKey && prefs.sources?.[sourceKey]) {
    const rec = prefs.sources[sourceKey];
    const daysSince = Math.max(0, (now - (rec.updatedAt || now)) / (24 * 3600 * 1000));
    const effectiveSrc = rec.score * Math.pow(0.92, daysSince);
    sourceBonus = Math.min(10, effectiveSrc / 4);
  }

  // Matched liked headline keywords bonus
  let keywordBonus = 0;
  if (prefs.keywords && Object.keys(prefs.keywords).length > 0) {
    const words = extractTopicPreferenceKeywords(`${topic.title || ''} ${topic.newsOriginalTitle || ''}`);
    let kwSum = 0;
    for (const w of words) {
      const rec = prefs.keywords[w];
      if (!rec || rec.score <= 0) continue;
      const daysSince = Math.max(0, (now - (rec.updatedAt || now)) / (24 * 3600 * 1000));
      kwSum += rec.score * Math.pow(0.92, daysSince);
    }
    keywordBonus = Math.min(12, kwSum / 5);
  }

  const categoryBonus = bestCat >= 2 ? Math.min(24, bestCat * 0.65) : 0;
  const followBonus = isFollowedSource ? 12 : 0;
  const total = categoryBonus + keywordBonus + sourceBonus + followBonus;
  if (total <= 0) return 0;
  return Math.min(45, Number(total.toFixed(2)));
}

export function scoreRawNewsItemForUser(
  uid: string | null | undefined,
  item: { beat?: string; source?: string; title?: string }
): number {
  const prefs = readStoredPrefs(uid);
  const sourceKey = normalizeNewsSourceKey(item.source);
  const isFollowed = Boolean(sourceKey && prefs.followedSources.includes(sourceKey));
  if (prefs.totalSignals <= 0 && !isFollowed) return 0;
  const now = Date.now();
  let score = isFollowed ? 12 : 0;
  const catKey = normalizeNewsCategoryLabel(item.beat).toLowerCase();
  if (catKey && prefs.categories[catKey]) {
    const rec = prefs.categories[catKey];
    const daysSince = Math.max(0, (now - (rec.updatedAt || now)) / (24 * 3600 * 1000));
    score += Math.min(24, rec.score * Math.pow(0.92, daysSince) * 0.65);
  }
  if (sourceKey && prefs.sources?.[sourceKey]) {
    const rec = prefs.sources[sourceKey];
    const daysSince = Math.max(0, (now - (rec.updatedAt || now)) / (24 * 3600 * 1000));
    score += Math.min(10, (rec.score * Math.pow(0.92, daysSince)) / 4);
  }
  if (item.title && prefs.keywords) {
    let kwSum = 0;
    for (const w of extractTopicPreferenceKeywords(item.title)) {
      const rec = prefs.keywords[w];
      if (!rec || rec.score <= 0) continue;
      const daysSince = Math.max(0, (now - (rec.updatedAt || now)) / (24 * 3600 * 1000));
      kwSum += rec.score * Math.pow(0.92, daysSince);
    }
    score += Math.min(12, kwSum / 5);
  }
  return Math.min(45, Number(score.toFixed(2)));
}

export function hasKijiweniPersonalization(uid?: string | null): boolean {
  const prefs = readStoredPrefs(uid);
  return prefs.totalSignals >= 2 || prefs.followedSources.length > 0;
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
