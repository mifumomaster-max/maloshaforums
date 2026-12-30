import type { User } from 'firebase/auth';
import {
  AiAutopilotSettings,
  MAKALA_COVERS,
  MakalaSection,
  Topic,
  isAiNewsAssistantEmail,
} from '../types';
import { isFirestoreQuotaCooldownActive } from '../firebase';
import {
  MALOSHA_AI_WORKER_URL,
  isLikelyEnglishNewsItem,
  translateNewsItemToSwahili,
  upgradeNewsImageToHd,
} from './maloshaAiService';
import { Timestamp } from 'firebase/firestore';
import {
  fetchActiveKijiweniTopicsMetaForDedupe,
  publishAutopilotTopicAtomic,
} from './forumService';
import { mirrorRemoteNewsImageToCloudinary } from './cloudinaryService';
import { getAiNewsCycleDayKey, getAiNewsCycleStartMs } from '../utils/kijiweniNewsPrefs';

export type NewsRegion = 'tanzania' | 'africa' | 'world';
export type NewsBeat =
  | 'Tanzania'
  | 'Magazeti'
  | 'Elimu TZ'
  | 'Teknolojia'
  | 'Siasa'
  | 'Uchumi'
  | 'Money Psychology'
  | 'Motivation'
  | 'Michezo'
  | 'Ugunduzi'
  | 'Dunia'
  | 'Jamii';

export interface AutopublishNewsItem {
  id: string;
  title: string;
  summary: string;
  originalTitle?: string;
  originalSummary?: string;
  link: string;
  source: string;
  author?: string;
  region: NewsRegion;
  beat: NewsBeat;
  imageUrl: string;
  publishedAt: string;
}

export interface AutopublishRunResult {
  status: 'published' | 'skipped' | 'error';
  board?: 'Kijiweni' | 'Makala';
  topicId?: string;
  title?: string;
  hasImage?: boolean;
  reason?: string;
  results?: AutopublishRunResult[];
}

const NEWS_CACHE_KEY = 'malosha_ai_autonews_cache_v10';
const DAILY_POOL_STORAGE_PREFIX = 'malosha_daily_news_pool_v5:';
const URL_SW_TR_CACHE_KEY = 'malosha_ai_url_sw_tr_cache_v1';
const LOCAL_COOLDOWN_KEY = 'malosha_ai_autorun_cooldown_v2';
const RSS2JSON_ROTATION_KEY = 'malosha_ai_rss2json_rot_v1';
const API_PAGE_ROTATION_KEY = 'malosha_ai_api_page_rot_v1';
const failedTranslateUrls = new Set<string>();
const failedCloudinaryAttempts = new Map<string, number>();
let activeLiveNewsFetchPromise: Promise<AutopublishNewsItem[]> | null = null;

function getAndAdvancePageRotation(advance = true): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(API_PAGE_ROTATION_KEY);
    const current = raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    if (advance) {
      window.localStorage.setItem(API_PAGE_ROTATION_KEY, String((current + 1) % 36));
    }
    return current;
  } catch {
    return 0;
  }
}

function isItemInActiveCycle(
  item: Pick<AutopublishNewsItem, 'publishedAt'>,
  cycleStartMs = getAiNewsCycleStartMs()
): boolean {
  if (!item?.publishedAt) return true;
  const pubMs = Date.parse(item.publishedAt);
  if (!Number.isFinite(pubMs) || pubMs <= 0) return true;
  // Allow fresh global/local articles up to 48h old so 00:30 AM EAT rollover never starves for candidates;
  // Firestore posts still belong strictly to today's aiCycleDayKey and wipe cleanly at 00:30 AM EAT.
  const rollingSourceWindowStartMs = Math.min(
    cycleStartMs - 36 * 3600 * 1000,
    Date.now() - 48 * 3600 * 1000
  );
  return pubMs >= rollingSourceWindowStartMs;
}

export function resetKijiweniPublishCooldown(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${LOCAL_COOLDOWN_KEY}:Kijiweni`);
  } catch {
    // ignore storage errors
  }
}

export function resetAutopublishCycleCooldowns(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${LOCAL_COOLDOWN_KEY}:Kijiweni`);
    window.localStorage.removeItem(`${LOCAL_COOLDOWN_KEY}:Makala`);
    window.localStorage.removeItem(NEWS_CACHE_KEY);
    window.localStorage.removeItem(LOCAL_DAILY_COUNTS_KEY);
    window.localStorage.removeItem(LOCAL_IMAGE_HISTORY_KEY);
  } catch {
    // ignore storage errors
  }
}
const LOCAL_LEDGER_KEY = 'malosha_ai_local_ledger_v1';
const LOCAL_TITLE_HISTORY_KEY = 'malosha_ai_posted_titles_v1';
const LOCAL_IMAGE_HISTORY_KEY = 'malosha_ai_posted_images_v1';
const LOCAL_DAILY_COUNTS_KEY = 'malosha_ai_daily_counts_v1';
const LAST_SOURCE_STORAGE_KEY = 'malosha_ai_last_source_v1';

interface CachedSwUrlEntry {
  title: string;
  summary: string;
  originalTitle: string;
  originalSummary: string;
  at: number;
}

function readUrlSwCache(): Record<string, CachedSwUrlEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(URL_SW_TR_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedSwUrlEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeUrlSwCache(map: Record<string, CachedSwUrlEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map)
      .sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0))
      .slice(0, 260);
    window.localStorage.setItem(URL_SW_TR_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // ignore quota errors
  }
}

function applyCachedTranslationsToFeedItems(items: AutopublishNewsItem[]): AutopublishNewsItem[] {
  if (!Array.isArray(items) || items.length === 0) return items;
  const cache = readUrlSwCache();
  let cacheUpdated = false;
  const mapped = items.map((item) => {
    const canon = canonicalizeUrl(item.link || item.id);
    if (!canon) return item;
    if (item.originalTitle) {
      if (!cache[canon]) {
        cache[canon] = {
          title: item.title,
          summary: item.summary,
          originalTitle: item.originalTitle,
          originalSummary: item.originalSummary || item.summary,
          at: Date.now(),
        };
        cacheUpdated = true;
      }
      return item;
    }
    const cached = cache[canon];
    if (cached && cached.title && cached.originalTitle) {
      return {
        ...item,
        originalTitle: cached.originalTitle,
        originalSummary: cached.originalSummary || item.summary,
        title: cached.title,
        summary: cached.summary || item.summary,
      };
    }
    return item;
  });
  if (cacheUpdated) writeUrlSwCache(cache);
  return mapped;
}

async function preTranslateEnglishFeedItemsClient(
  items: AutopublishNewsItem[]
): Promise<AutopublishNewsItem[]> {
  if (!Array.isArray(items) || items.length === 0) return items;
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return applyCachedTranslationsToFeedItems(items);
  }
  const cache = readUrlSwCache();
  const working = applyCachedTranslationsToFeedItems(items);
  const targets = working
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => {
      if (item.originalTitle) return false;
      const canon = canonicalizeUrl(item.link || item.id);
      if (canon && (cache[canon]?.title || failedTranslateUrls.has(canon))) return false;
      return isLikelyEnglishNewsItem({
        id: item.id,
        title: item.title,
        summary: item.summary,
        link: item.link,
        source: item.source,
        category: 'world',
        publishedAt: item.publishedAt,
      });
    })
    .slice(0, 6);

  if (targets.length === 0) return working;

  const out = [...working];
  let cacheChanged = false;
  const batchSize = 2;
  for (let i = 0; i < targets.length; i += batchSize) {
    const batch = targets.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async ({ item, idx }) => {
        const canon = canonicalizeUrl(item.link || item.id);
        try {
          const origTitle = item.title;
          const origSummary = item.summary;
          const tr = await translateNewsItemToSwahili({
            title: origTitle,
            summary: origSummary,
          });
          const nextTitle = (tr.title || '').trim() || origTitle;
          const nextSummary = (tr.summary || '').trim() || origSummary;
          if (nextTitle !== origTitle || nextSummary !== origSummary) {
            out[idx] = {
              ...item,
              originalTitle: origTitle,
              originalSummary: origSummary,
              title: nextTitle,
              summary: nextSummary,
            };
            if (canon) {
              cache[canon] = {
                title: nextTitle,
                summary: nextSummary,
                originalTitle: origTitle,
                originalSummary: origSummary,
                at: Date.now(),
              };
              cacheChanged = true;
            }
          } else if (canon) {
            failedTranslateUrls.add(canon);
          }
        } catch {
          if (canon) failedTranslateUrls.add(canon);
        }
      })
    );
  }
  if (cacheChanged) writeUrlSwCache(cache);
  return out;
}

let bgTranslateRunning = false;
function scheduleBgTranslateEnglishFeedItems(items: AutopublishNewsItem[]): void {
  if (
    typeof window === 'undefined' ||
    bgTranslateRunning ||
    !Array.isArray(items) ||
    items.length === 0 ||
    (typeof document !== 'undefined' && document.visibilityState === 'hidden')
  ) {
    return;
  }
  bgTranslateRunning = true;
  window.setTimeout(() => {
    void (async () => {
      try {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        const cache = readUrlSwCache();
        const targets = items
          .filter((item) => {
            if (item.originalTitle) return false;
            const canon = canonicalizeUrl(item.link || item.id);
            if (canon && (cache[canon]?.title || failedTranslateUrls.has(canon))) return false;
            return isLikelyEnglishNewsItem({
              id: item.id,
              title: item.title,
              summary: item.summary,
              link: item.link,
              source: item.source,
              category: 'world',
              publishedAt: item.publishedAt,
            });
          })
          .slice(0, 6);
        if (targets.length === 0) return;

        let changed = false;
        for (let i = 0; i < targets.length; i += 2) {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') break;
          const batch = targets.slice(i, i + 2);
          await Promise.all(
            batch.map(async (item) => {
              const canon = canonicalizeUrl(item.link || item.id);
              try {
                const origTitle = item.title;
                const origSummary = item.summary;
                const tr = await translateNewsItemToSwahili({
                  title: origTitle,
                  summary: origSummary,
                });
                const nextTitle = (tr.title || '').trim() || origTitle;
                const nextSummary = (tr.summary || '').trim() || origSummary;
                if (nextTitle !== origTitle || nextSummary !== origSummary) {
                  if (canon) {
                    cache[canon] = {
                      title: nextTitle,
                      summary: nextSummary,
                      originalTitle: origTitle,
                      originalSummary: origSummary,
                      at: Date.now(),
                    };
                    changed = true;
                  }
                } else if (canon) {
                  failedTranslateUrls.add(canon);
                }
              } catch {
                if (canon) failedTranslateUrls.add(canon);
              }
            })
          );
        }
        if (changed) writeUrlSwCache(cache);
      } finally {
        bgTranslateRunning = false;
      }
    })();
  }, 4000);
}

function isFirebaseHostingDomain(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'maloshaforums.web.app' ||
    host === 'maloshaforums.firebaseapp.com' ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com')
  );
}

function isHtmlSpaPayload(text: string, contentType = ''): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml')) return true;
  const head = text.trimStart().slice(0, 320).toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const ctrl = new AbortController();
  const timer =
    typeof window !== 'undefined' ? window.setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    if (timer !== null && typeof window !== 'undefined') window.clearTimeout(timer);
  }
}

function decodeHtmlEntities(input: string): string {
  return (input || '')
    .replace(/&#(\d+);/g, (_m, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;|&mdash;/g, '–')
    .replace(/&hellip;/g, '…')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

function stripHtmlSummary(input: string, maxLen = 4800): string {
  const text = decodeHtmlEntities(
    (input || '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<\/(?:p|div|li|br|h[1-6])\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .replace(/\bThe post\b[\s\S]*?\bappeared first on\b.*$/i, '')
    .replace(/\[\.\.\.\]|\[…\]/g, '…')
    .trim();
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return lastStop > maxLen * 0.55 ? cut.slice(0, lastStop + 1).trim() : `${cut.trim()}…`;
}

function normalizeImageCandidate(raw?: string): string {
  const upgraded = upgradeNewsImageToHd(raw);
  if (!upgraded || !upgraded.startsWith('https://') || upgraded.length > 1500) return '';
  if (
    /(allafrica\.com\/static\/|bbci\.co\.uk\/news\/special\/|tw_fallback|brand[-_]?logo|default[-_]?(?:image|thumb|logo|avatar)|\/(?:logo|favicon|placeholder|sprite|badge)s?[._/-]|\.svg(?:\?|$)|data:image\/svg|1x1\.|pixel\.)/i.test(
      upgraded
    )
  ) {
    return '';
  }
  return upgraded;
}

function extractInlineImgFromHtml(html?: string): string {
  if (!html) return '';
  const match = html.match(/<img[^>]+src=["'](https?:\/\/[^"']+|\/\/[^"']+)["']/i);
  return match?.[1] ? normalizeImageCandidate(match[1]) : '';
}

interface Rss2JsonEntry {
  title?: string;
  description?: string;
  content?: string;
  link?: string;
  guid?: string;
  author?: string;
  pubDate?: string;
  thumbnail?: string;
  enclosure?: { link?: string; type?: string };
}

function extractGoogleNewsTitleAndSource(
  rawTitle: string,
  fallbackSource: string
): { title: string; source: string } {
  const cleanTitle = stripHtmlSummary(rawTitle, 180).replace(/\n+/g, ' ');
  if (
    fallbackSource.startsWith('Google') ||
    fallbackSource.startsWith('Habari Tanzania') ||
    fallbackSource.startsWith('Elimu TZ') ||
    fallbackSource.startsWith('Walimu TZ') ||
    fallbackSource.startsWith('Michezo TZ') ||
    fallbackSource.startsWith('International Sports') ||
    fallbackSource.startsWith('Mwanaspoti') ||
    fallbackSource.startsWith('Millard Ayo') ||
    fallbackSource.startsWith('Mitandao') ||
    fallbackSource.startsWith('Uchumi') ||
    fallbackSource.startsWith('Money Psychology')
  ) {
    const idx = cleanTitle.lastIndexOf(' - ');
    if (idx > 16 && idx < cleanTitle.length - 2) {
      const parsedSource = cleanTitle.slice(idx + 3).trim();
      const headline = cleanTitle.slice(0, idx).trim();
      if (parsedSource.length >= 2 && parsedSource.length <= 48 && headline.length >= 10) {
        return { title: headline.slice(0, 160), source: parsedSource };
      }
    }
  }
  return { title: cleanTitle.slice(0, 160), source: fallbackSource };
}

async function fetchRssFeedBrowserFallback(
  rssUrl: string,
  source: string,
  region: NewsRegion,
  beat: NewsBeat,
  limit = 6
): Promise<AutopublishNewsItem[]> {
  try {
    const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`;
    const resp = await fetchWithTimeout(
      endpoint,
      { method: 'GET', headers: { Accept: 'application/json' } },
      5800
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as { status?: string; items?: Rss2JsonEntry[] };
    if (data.status === 'error' || !Array.isArray(data.items)) return [];

    return data.items
      .filter((it) => it?.title && (it.link || it.guid))
      .slice(0, limit)
      .map((it, idx) => {
        const img =
          normalizeImageCandidate(it.enclosure?.link) ||
          normalizeImageCandidate(it.thumbnail) ||
          extractInlineImgFromHtml(it.content || it.description);
        const resolved = extractGoogleNewsTitleAndSource(it.title || '', source);
        const rawSummary = stripHtmlSummary(it.content || it.description || '', 4800);
        const cleanAuthor = stripHtmlSummary(it.author || '', 80).replace(/\n+/g, ' ');
        let link = (it.link || it.guid || '').trim();
        if (/bing\.com\/news\/apiclick\.aspx/i.test(link)) {
          try {
            const unwrapped = new URL(link).searchParams.get('url');
            if (unwrapped && /^https?:\/\//i.test(unwrapped)) link = unwrapped;
          } catch {
            // keep link
          }
        }
        return {
          id: `${region}-${beat.toLowerCase().replace(/\s+/g, '-')}-${resolved.source.toLowerCase().replace(/\s+/g, '-')}-${idx}`,
          title: resolved.title,
          summary: rawSummary.length >= 20 ? rawSummary : resolved.title,
          link,
          source: resolved.source,
          ...(cleanAuthor ? { author: cleanAuthor } : {}),
          region,
          beat,
          imageUrl: img,
          publishedAt: it.pubDate || new Date().toISOString(),
        };
      })
      .filter(
        (it) =>
          it.title.length >= 10 &&
          it.link.startsWith('http') &&
          Boolean(it.imageUrl) &&
          isItemInActiveCycle(it)
      );
  } catch {
    return [];
  }
}

const FOOTBALL_ONLY_RE =
  /\b(football|soccer|soka|mpira\s+wa\s+miguu|simba\s*sc|simba|yanga\s*sc|yanga|young\s+africans|azam\s*fc|taifa\s+stars|twiga\s+stars|ngorongoro\s+heroes|serengeti\s+boys|singida\s+black\s+stars|ligi\s+kuu(\s+bara)?|nbc\s+premier|tff|saleh\s+jembe|mwanaspoti|wekundu\s+wa\s+msimbazi|msimbazi|jangwani|premier\s+league|champions\s+league|europa\s+league|la\s+liga|serie\s+a|bundesliga|ligue\s+1|afcon|caf|fifa|world\s+cup|kombe\s+la\s+(?:dunia|shirikisho)|striker|goalkeeper|mlinda\s+mlango|mshambuliaji|penalty|offside|referee|mwamuzi|arsenal|chelsea|liverpool|man\s*(?:city|united|utd)|manchester|real\s+madrid|barcelona|bayern|psg|inter\s+milan|juventus|tottenham|aston\s+villa|newcastle)\b/i;

const NON_FOOTBALL_SPORT_RE =
  /\b(nba|wnba|basketball|mpira\s+wa\s+kikapu|formula\s+1|\bf1\b|nascar|motogp|grand\s+prix|motorsport|tennis|\batp\b|\bwta\b|wimbledon|french\s+open|australian\s+open|golf|\bpga\b|lpga|ryder\s+cup|rugby|six\s+nations|cricket|\bipl\b|ashes|boxing|ndondi|ngumi|\bufc\b|\bmma\b|\bwwe\b|heavyweight|\bnfl\b|super\s+bowl|quarterback|baseball|\bmlb\b|\bnhl\b|ice\s+hockey|stanley\s+cup|athletics|riadha|marathon|swimming|tour\s+de\s+france|snooker|darts|badminton|volleyball|netball|handball)\b/i;

function isDisallowedNonFootballSport(title: string, summary: string, source = ''): boolean {
  const blob = `${title} ${summary} ${source}`;
  return NON_FOOTBALL_SPORT_RE.test(blob) && !FOOTBALL_ONLY_RE.test(title);
}

function classifySmartBeat(
  title: string,
  summary: string,
  defaultBeat: NewsBeat,
  region: NewsRegion
): NewsBeat {
  const blob = `${title} ${summary}`.toLowerCase();
  if (
    /\b(walimu|mwalimu|elimu|shule|chuo\s+kikuu|vyuo\s+vikuu|wanafunzi|mwanafunzi|tamisemi|necta|heslb|tcu|nactvet|cwt|wizara\s+ya\s+elimu|kidato\s+cha|darasa\s+la|mtihani\s+wa\s+taifa|mikopo\s+ya\s+wanafunzi|ajira\s+za\s+walimu|uhamisho\s+wa\s+walimu|bodi\s+ya\s+mikopo)\b/i.test(
      blob
    ) &&
    (region === 'tanzania' || /\b(tanzania|zanzibar|dodoma|dar\s+es\s+salaam|tamisemi|necta|heslb|tcu|cwt)\b/i.test(blob))
  ) {
    return 'Elimu TZ';
  }
  if (defaultBeat !== 'Tanzania' && defaultBeat !== 'Dunia') return defaultBeat;
  if (/\b(magazeti|gazeti|mwananchi|nipashe|habarileo|mwanaspoti|the citizen|daily news|vichwa vya habari)\b/i.test(blob)) {
    return 'Magazeti';
  }
  if (
    /\b(motivational\s+speaker|motivation\s+speaker|inspirational|hamasa|mafanikio|self[- ]improvement|personal\s+growth|mindset|discipline|nidhamu|malengo|maendeleo\s+binafsi|ustahimilivu)\b/i.test(
      blob
    )
  ) {
    return 'Motivation';
  }
  if (
    /\b(psychology\s+of\s+money|saikolojia\s+ya\s+fedha|behavioral\s+finance|wealth\s+mindset|financial\s+habits|saving\s+habits|uwekezaji\s+binafsi|bajeti\s+binafsi)\b/i.test(
      blob
    )
  ) {
    return 'Money Psychology';
  }
  if (!NON_FOOTBALL_SPORT_RE.test(blob) && FOOTBALL_ONLY_RE.test(blob)) {
    return 'Michezo';
  }
  if (
    /\b(rais|samia|bunge|mbunge|serikali|waziri|ccm|chadema|act|uchaguzi|katiba|siasa|tume\s+ya\s+uchaguzi|diplomasia|ikulu|mahakama|president|parliament|minister|election|government|policy)\b/i.test(
      blob
    )
  ) {
    return 'Siasa';
  }
  if (
    /\b(uchumi|biashara|benki|bot|shilingi|dola|mfumuko\s+wa\s+bei|bajeti|kodi|tra|uwekezaji|soko\s+la\s+hisa|dse|bandari|sgr|kilimo|dhahabu|gesi|economy|business|trade|investment|gdp|inflation|tax|bank|market|export|import)\b/i.test(
      blob
    )
  ) {
    return 'Uchumi';
  }
  if (
    /\b(ugunduzi|sayansi|utafiti|nasa|angani|space|astronomy|physics|biology|vaccine|medical\s+breakthrough|scientific\s+discovery|researchers\s+discover)\b/i.test(
      blob
    )
  ) {
    return 'Ugunduzi';
  }
  if (
    /\b(teknolojia|ai|akili\s+mnemba|simu|intaneti|mtandao|programu|software|data|robot|satellite|smartphone|cyber|digital|tech|fintech|startup)\b/i.test(
      blob
    )
  ) {
    return 'Teknolojia';
  }
  if (
    /\b(afya|hospitali|ugonjwa|jamii|mazingira|maji|ajali|polisi|usalama|wanawake|watoto|vijana|utamaduni|sanaa|muziki|health|community|water|climate|police|youth|women|hospital)\b/i.test(
      blob
    )
  ) {
    return 'Jamii';
  }
  return defaultBeat;
}

interface WpPostEntry {
  id?: number;
  date?: string;
  date_gmt?: string;
  link?: string;
  title?: { rendered?: string };
  excerpt?: { rendered?: string };
  content?: { rendered?: string };
  _embedded?: {
    author?: Array<{ name?: string }>;
    'wp:featuredmedia'?: Array<{
      source_url?: string;
      media_details?: {
        sizes?: {
          full?: { source_url?: string };
          large?: { source_url?: string };
          medium_large?: { source_url?: string };
        };
      };
    }>;
  };
}

function parseWpDateIso(dateGmt?: string, dateLocal?: string): string {
  const gmt = (dateGmt || '').trim();
  if (gmt) {
    const normalized = /(?:Z|[+-]\d{2}:\d{2})$/i.test(gmt) ? gmt : `${gmt}Z`;
    const ms = Date.parse(normalized);
    if (Number.isFinite(ms) && ms > 0) return new Date(ms).toISOString();
  }
  const loc = (dateLocal || '').trim();
  if (loc) {
    const ms = Date.parse(loc);
    if (Number.isFinite(ms) && ms > 0) return new Date(ms).toISOString();
  }
  return '';
}

async function fetchWpJsonFeed(
  apiUrl: string,
  source: string,
  region: NewsRegion,
  defaultBeat: NewsBeat,
  limit = 40,
  page = 1
): Promise<AutopublishNewsItem[]> {
  try {
    const sep = apiUrl.includes('?') ? '&' : '?';
    const url = `${apiUrl}${sep}per_page=${Math.min(limit, 50)}&page=${page}&_embed=wp:featuredmedia`;
    const resp = await fetchWithTimeout(
      url,
      { method: 'GET', headers: { Accept: 'application/json' } },
      7500
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as unknown;
    if (!Array.isArray(data)) return [];
    const cycleStartMs = getAiNewsCycleStartMs();
    const out: AutopublishNewsItem[] = [];
    for (const raw of data as WpPostEntry[]) {
      const title = stripHtmlSummary(raw.title?.rendered || '', 180).replace(/\n+/g, ' ');
      const link = (raw.link || '').trim();
      if (title.length < 10 || !link.startsWith('http')) continue;
      const publishedAt = parseWpDateIso(raw.date_gmt, raw.date);
      if (publishedAt && !isItemInActiveCycle({ publishedAt }, cycleStartMs)) continue;
      const rawContent = raw.content?.rendered || '';
      const rawExcerpt = raw.excerpt?.rendered || '';
      const preferredHtml =
        rawContent.length > rawExcerpt.length + 80 ? rawContent : rawExcerpt || rawContent;
      const summary = stripHtmlSummary(preferredHtml, 3800);
      if (isDisallowedNonFootballSport(title, summary, source)) continue;
      const media = raw._embedded?.['wp:featuredmedia']?.[0];
      const mediaUrl =
        media?.media_details?.sizes?.large?.source_url ||
        media?.media_details?.sizes?.medium_large?.source_url ||
        media?.media_details?.sizes?.full?.source_url ||
        media?.source_url ||
        '';
      const imageUrl =
        normalizeImageCandidate(mediaUrl) ||
        extractInlineImgFromHtml(rawContent) ||
        extractInlineImgFromHtml(rawExcerpt);
      if (!imageUrl) continue;
      const author = stripHtmlSummary(raw._embedded?.author?.[0]?.name || '', 60).replace(/\n+/g, ' ');
      const beat = classifySmartBeat(title, summary, defaultBeat, region);
      if (beat === 'Michezo' && (!FOOTBALL_ONLY_RE.test(`${title} ${summary} ${source}`) || NON_FOOTBALL_SPORT_RE.test(`${title} ${summary}`))) {
        continue;
      }
      out.push({
        id: `wp-${source.toLowerCase().replace(/\s+/g, '-')}-${raw.id || out.length}`,
        title,
        summary: summary.length >= 20 ? summary : title,
        link,
        source,
        ...(author ? { author } : {}),
        region,
        beat,
        imageUrl,
        publishedAt: publishedAt || new Date().toISOString(),
      });
    }
    return out;
  } catch {
    return [];
  }
}

interface EspnArticle {
  id?: number | string;
  headline?: string;
  description?: string;
  published?: string;
  byline?: string;
  links?: { web?: { href?: string } };
  images?: Array<{ url?: string; width?: number }>;
}

async function fetchEspnNewsFeed(
  apiUrl: string,
  source: string,
  limit = 40
): Promise<AutopublishNewsItem[]> {
  try {
    const resp = await fetchWithTimeout(
      `${apiUrl}${apiUrl.includes('?') ? '&' : '?'}limit=${Math.min(limit, 50)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      6500
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as { articles?: EspnArticle[] };
    if (!Array.isArray(data.articles)) return [];
    const cycleStartMs = getAiNewsCycleStartMs();
    const out: AutopublishNewsItem[] = [];
    for (const a of data.articles) {
      const title = stripHtmlSummary(a.headline || '', 180).replace(/\n+/g, ' ');
      const link = (a.links?.web?.href || '').trim();
      if (title.length < 10 || !link.startsWith('http')) continue;
      const summary = stripHtmlSummary(a.description || '', 2400);
      if (NON_FOOTBALL_SPORT_RE.test(`${title} ${summary}`)) continue;
      const publishedAt = a.published || '';
      if (publishedAt && !isItemInActiveCycle({ publishedAt }, cycleStartMs)) continue;
      const bestImg = (a.images || [])
        .filter((im) => typeof im?.url === 'string' && im.url.startsWith('http'))
        .sort((x, y) => (y.width || 0) - (x.width || 0))[0]?.url;
      const imageUrl = normalizeImageCandidate(bestImg);
      if (!imageUrl) continue;
      out.push({
        id: `espn-${source.toLowerCase().replace(/\s+/g, '-')}-${a.id || out.length}`,
        title,
        summary: summary.length >= 20 ? summary : title,
        link,
        source,
        ...(a.byline ? { author: stripHtmlSummary(a.byline, 60) } : {}),
        region: 'world',
        beat: 'Michezo',
        imageUrl,
        publishedAt: publishedAt || new Date().toISOString(),
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchDirectXmlRssFeed(
  rssUrl: string,
  source: string,
  region: NewsRegion,
  beat: NewsBeat,
  limit = 35
): Promise<AutopublishNewsItem[]> {
  if (typeof DOMParser === 'undefined') return [];
  try {
    const resp = await fetchWithTimeout(
      rssUrl,
      { method: 'GET', headers: { Accept: 'application/rss+xml, application/xml, text/xml, */*' } },
      6500
    );
    if (!resp.ok) return [];
    const xmlText = await resp.text();
    if (!xmlText || xmlText.length < 120) return [];
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    if (doc.querySelector('parsererror')) return [];
    const nodes = Array.from(doc.querySelectorAll('item, entry')).slice(0, limit);
    const cycleStartMs = getAiNewsCycleStartMs();
    const out: AutopublishNewsItem[] = [];
    for (let idx = 0; idx < nodes.length; idx += 1) {
      const node = nodes[idx];
      const titleRaw = node.querySelector('title')?.textContent || '';
      const title = stripHtmlSummary(titleRaw, 180).replace(/\n+/g, ' ');
      let link = (node.querySelector('link')?.textContent || '').trim();
      if (!link) {
        const linkEl = node.querySelector('link[href]');
        link = (linkEl?.getAttribute('href') || '').trim();
      }
      if (!link) link = (node.querySelector('guid')?.textContent || '').trim();
      if (title.length < 10 || !link.startsWith('http')) continue;
      const pubRaw =
        node.querySelector('pubDate, published, updated')?.textContent?.trim() ||
        node.getElementsByTagName('dc:date')[0]?.textContent?.trim() ||
        '';
      if (pubRaw && !isItemInActiveCycle({ publishedAt: pubRaw }, cycleStartMs)) continue;
      const descRaw =
        node.getElementsByTagName('content:encoded')[0]?.textContent ||
        node.querySelector('description, summary, content')?.textContent ||
        '';
      const summary = stripHtmlSummary(descRaw, 3600);
      if (isDisallowedNonFootballSport(title, summary, source)) continue;
      let imgRaw = '';
      const mediaContent =
        node.getElementsByTagName('media:content')[0] ||
        node.getElementsByTagName('media:thumbnail')[0];
      if (mediaContent) {
        imgRaw = mediaContent.getAttribute('url') || '';
      }
      if (!imgRaw) {
        const enc = node.querySelector('enclosure[url]');
        if (enc) {
          const encType = enc.getAttribute('type') || '';
          const encUrl = enc.getAttribute('url') || '';
          if (encType.startsWith('image/') || /\.(jpe?g|png|webp)(\?|$)/i.test(encUrl)) {
            imgRaw = encUrl;
          }
        }
      }
      const imageUrl = normalizeImageCandidate(imgRaw) || extractInlineImgFromHtml(descRaw);
      if (!imageUrl) continue;
      const resolvedBeat = classifySmartBeat(title, summary, beat, region);
      if (resolvedBeat === 'Michezo' && (!FOOTBALL_ONLY_RE.test(`${title} ${summary} ${source}`) || NON_FOOTBALL_SPORT_RE.test(`${title} ${summary}`))) {
        continue;
      }
      const author = stripHtmlSummary(
        node.getElementsByTagName('dc:creator')[0]?.textContent ||
          node.querySelector('author name, author')?.textContent ||
          '',
        60
      );
      out.push({
        id: `xml-${source.toLowerCase().replace(/\s+/g, '-')}-${idx}`,
        title,
        summary: summary.length >= 20 ? summary : title,
        link,
        source,
        ...(author ? { author } : {}),
        region,
        beat: resolvedBeat,
        imageUrl,
        publishedAt: pubRaw ? new Date(Date.parse(pubRaw) || Date.now()).toISOString() : new Date().toISOString(),
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchSpaceflightNewsApi(
  apiUrl: string,
  limit = 50,
  offset = 0
): Promise<AutopublishNewsItem[]> {
  try {
    const sep = apiUrl.includes('?') ? '&' : '?';
    const resp = await fetchWithTimeout(
      `${apiUrl}${sep}limit=${limit}&offset=${Math.max(0, offset)}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      6500
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as {
      results?: Array<{
        id?: number;
        title?: string;
        summary?: string;
        url?: string;
        image_url?: string;
        news_site?: string;
        published_at?: string;
      }>;
    };
    if (!Array.isArray(data.results)) return [];
    const cycleStartMs = getAiNewsCycleStartMs();
    return data.results
      .filter((r) => r?.title && r?.url && r.url.startsWith('http'))
      .filter((r) => !r.published_at || isItemInActiveCycle({ publishedAt: r.published_at }, cycleStartMs))
      .map((r) => ({
        id: `sf-${r.id || Math.random().toString(36).slice(2, 8)}`,
        title: stripHtmlSummary(r.title || '', 180).replace(/\n+/g, ' '),
        summary: stripHtmlSummary(r.summary || r.title || '', 2400),
        link: (r.url || '').trim(),
        source: (r.news_site || 'Spaceflight News').trim(),
        region: 'world' as NewsRegion,
        beat: 'Ugunduzi' as NewsBeat,
        imageUrl: normalizeImageCandidate(r.image_url),
        publishedAt: r.published_at || new Date().toISOString(),
      }))
      .filter((it) => Boolean(it.imageUrl));
  } catch {
    return [];
  }
}

async function fetchGuardianOpenApi(
  page = 1,
  section?: 'world' | 'politics' | 'technology' | 'business' | 'money' | 'lifeandstyle' | 'education' | 'science' | 'football'
): Promise<AutopublishNewsItem[]> {
  try {
    const params = new URLSearchParams({
      'api-key': 'test',
      'show-fields': 'thumbnail,trailText,bodyText,byline',
      'page-size': '50',
      page: String(Math.max(1, page)),
      'order-by': 'newest',
    });
    if (section) params.set('section', section);
    const resp = await fetchWithTimeout(
      `https://content.guardianapis.com/search?${params.toString()}`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      7000
    );
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      response?: {
        results?: Array<{
          id?: string;
          sectionId?: string;
          sectionName?: string;
          webPublicationDate?: string;
          webTitle?: string;
          webUrl?: string;
          fields?: {
            thumbnail?: string;
            trailText?: string;
            bodyText?: string;
            byline?: string;
          };
        }>;
      };
    };
    const results = json.response?.results;
    if (!Array.isArray(results)) return [];
    const cycleStartMs = getAiNewsCycleStartMs();
    const out: AutopublishNewsItem[] = [];
    for (const r of results) {
      const title = stripHtmlSummary(r.webTitle || '', 180).replace(/\n+/g, ' ');
      const link = (r.webUrl || '').trim();
      if (title.length < 10 || !link.startsWith('http')) continue;
      const publishedAt = r.webPublicationDate || '';
      if (publishedAt && !isItemInActiveCycle({ publishedAt }, cycleStartMs)) continue;
      const imageUrl = normalizeImageCandidate(r.fields?.thumbnail);
      if (!imageUrl) continue;
      const rawBody = (r.fields?.bodyText || '').trim();
      const rawTrail = (r.fields?.trailText || '').trim();
      const summary = stripHtmlSummary(rawBody.length >= 120 ? rawBody : rawTrail || title, 3600);
      if (isDisallowedNonFootballSport(title, summary, 'The Guardian')) continue;
      const sec = (r.sectionId || section || '').toLowerCase();
      if (sec === 'sport' || (sec !== 'football' && /\bsport\b/.test(sec))) {
        if (NON_FOOTBALL_SPORT_RE.test(`${title} ${summary}`) || !FOOTBALL_ONLY_RE.test(`${title} ${summary}`)) {
          continue;
        }
      }
      const defaultBeat: NewsBeat =
        sec === 'football'
          ? 'Michezo'
          : sec === 'politics'
            ? 'Siasa'
            : sec === 'technology'
              ? 'Teknolojia'
              : sec === 'money'
                ? 'Money Psychology'
                : sec === 'lifeandstyle'
                  ? 'Motivation'
                  : sec === 'business'
                    ? 'Uchumi'
                    : sec === 'science'
                      ? 'Ugunduzi'
                      : 'Dunia';
      const region: NewsRegion = /\b(tanzania|dar es salaam|zanzibar|dodoma|arusha|simba|yanga|samia)\b/i.test(
        `${title} ${summary}`
      )
        ? 'tanzania'
        : /\b(africa|kenya|uganda|rwanda|nigeria|south africa|ethiopia|congo|ghana|auc|caf)\b/i.test(
              `${title} ${summary}`
            )
          ? 'africa'
          : 'world';
      const beat = classifySmartBeat(title, summary, defaultBeat, region);
      if (beat === 'Michezo' && (!FOOTBALL_ONLY_RE.test(`${title} ${summary}`) || NON_FOOTBALL_SPORT_RE.test(`${title} ${summary}`))) {
        continue;
      }
      out.push({
        id: `guardian-${(r.id || out.length).toString().slice(-40)}`,
        title,
        summary: summary.length >= 20 ? summary : title,
        link,
        source: 'The Guardian',
        ...(r.fields?.byline ? { author: stripHtmlSummary(r.fields.byline, 55) } : {}),
        region,
        beat,
        imageUrl,
        publishedAt: publishedAt || new Date().toISOString(),
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchDevToTechApi(limit = 50, page = 1): Promise<AutopublishNewsItem[]> {
  try {
    const resp = await fetchWithTimeout(
      `https://dev.to/api/articles?per_page=${Math.min(limit, 50)}&page=${page}&top=2`,
      { method: 'GET', headers: { Accept: 'application/json' } },
      6000
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as Array<{
      id?: number;
      title?: string;
      description?: string;
      url?: string;
      cover_image?: string;
      social_image?: string;
      published_at?: string;
      user?: { name?: string };
      tag_list?: string[];
    }>;
    if (!Array.isArray(data)) return [];
    const cycleStartMs = getAiNewsCycleStartMs();
    const noiseRe = /\b(pet corner|welcome thread|meme monday|discuss:|open thread|weekend|what was your win|sunday)\b/i;
    return data
      .filter((a) => a?.title && a?.url && !noiseRe.test(a.title))
      .filter((a) => !a.published_at || isItemInActiveCycle({ publishedAt: a.published_at }, cycleStartMs))
      .map((a) => ({
        id: `devto-${a.id || Math.random().toString(36).slice(2, 8)}`,
        title: stripHtmlSummary(a.title || '', 180).replace(/\n+/g, ' '),
        summary: stripHtmlSummary(a.description || a.title || '', 2000),
        link: (a.url || '').trim(),
        source: 'DEV Tech',
        ...(a.user?.name ? { author: stripHtmlSummary(a.user.name, 50) } : {}),
        region: 'world' as NewsRegion,
        beat: 'Teknolojia' as NewsBeat,
        imageUrl: normalizeImageCandidate(a.cover_image || a.social_image),
        publishedAt: a.published_at || new Date().toISOString(),
      }))
      .filter((it) => Boolean(it.imageUrl));
  } catch {
    return [];
  }
}

const ROTATING_RSS2JSON_SPECS: Array<{
  url: string;
  source: string;
  region: NewsRegion;
  beat: NewsBeat;
  limit: number;
}> = [
  { url: 'https://feeds.bbci.co.uk/swahili/rss.xml', source: 'BBC Swahili', region: 'tanzania', beat: 'Tanzania', limit: 15 },
  { url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', source: 'BBC Africa', region: 'africa', beat: 'Siasa', limit: 15 },
  { url: 'https://feeds.bbci.co.uk/news/politics/rss.xml', source: 'BBC Politics', region: 'world', beat: 'Siasa', limit: 15 },
  { url: 'https://www.aljazeera.com/xml/rss/all.xml', source: 'Al Jazeera', region: 'world', beat: 'Dunia', limit: 15 },
  { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World', region: 'world', beat: 'Dunia', limit: 15 },
  { url: 'https://www.africanews.com/feed/', source: 'Africanews', region: 'africa', beat: 'Dunia', limit: 15 },
  { url: 'https://www.itv.co.tz/rss.xml', source: 'ITV Tanzania', region: 'tanzania', beat: 'Tanzania', limit: 15 },
  { url: 'https://www.eatv.tv/rss.xml', source: 'EATV Tanzania', region: 'tanzania', beat: 'Jamii', limit: 15 },
  { url: 'https://techcrunch.com/feed/', source: 'TechCrunch', region: 'world', beat: 'Teknolojia', limit: 15 },
  { url: 'https://www.theverge.com/rss/index.xml', source: 'The Verge', region: 'world', beat: 'Teknolojia', limit: 15 },
  { url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', source: 'BBC Football', region: 'world', beat: 'Michezo', limit: 10 },
  { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business', region: 'world', beat: 'Uchumi', limit: 15 },
  { url: 'https://www.sciencedaily.com/rss/all.xml', source: 'ScienceDaily', region: 'world', beat: 'Ugunduzi', limit: 15 },
  { url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', source: 'BBC Science', region: 'world', beat: 'Ugunduzi', limit: 15 },
  { url: 'https://phys.org/rss-feed/', source: 'Phys.org', region: 'world', beat: 'Ugunduzi', limit: 15 },
  { url: 'https://www.france24.com/en/africa/rss', source: 'France 24 Africa', region: 'africa', beat: 'Siasa', limit: 15 },
  { url: 'https://www.rfi.fr/sw/rss', source: 'RFI Kiswahili', region: 'tanzania', beat: 'Tanzania', limit: 15 },
  { url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', source: 'BBC Tech', region: 'world', beat: 'Teknolojia', limit: 15 },
  { url: 'https://fs.blog/feed/', source: 'Farnam Street', region: 'world', beat: 'Money Psychology', limit: 15 },
  { url: 'https://zenhabits.net/feed/', source: 'Zen Habits', region: 'world', beat: 'Motivation', limit: 15 },
  { url: 'https://tinybuddha.com/feed/', source: 'Tiny Buddha', region: 'world', beat: 'Motivation', limit: 15 },
  { url: 'https://www.bing.com/news/search?q=Mwananchi+OR+Nipashe+OR+HabariLeo+magazeti+Tanzania&format=rss', source: 'Magazeti TZ', region: 'tanzania', beat: 'Magazeti', limit: 15 },
  { url: 'https://www.bing.com/news/search?q=Tanzania+walimu+elimu+NECTA+TAMISEMI+HESLB&format=rss', source: 'Elimu TZ', region: 'tanzania', beat: 'Elimu TZ', limit: 15 },
];

function getNextRotatingRss2JsonSpecs(count = 4): typeof ROTATING_RSS2JSON_SPECS {
  if (typeof window === 'undefined') return ROTATING_RSS2JSON_SPECS.slice(0, count);
  try {
    const raw = window.localStorage.getItem(RSS2JSON_ROTATION_KEY);
    const cursor = raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    const picked: typeof ROTATING_RSS2JSON_SPECS = [];
    for (let i = 0; i < count; i += 1) {
      picked.push(ROTATING_RSS2JSON_SPECS[(cursor + i) % ROTATING_RSS2JSON_SPECS.length]);
    }
    window.localStorage.setItem(
      RSS2JSON_ROTATION_KEY,
      String((cursor + count) % ROTATING_RSS2JSON_SPECS.length)
    );
    return picked;
  } catch {
    return ROTATING_RSS2JSON_SPECS.slice(0, count);
  }
}

async function fetchDirectCorsHostedNews(): Promise<AutopublishNewsItem[]> {
  const wpSpecs: Array<{
    url: string;
    source: string;
    region: NewsRegion;
    beat: NewsBeat;
    limit: number;
  }> = [
    // Tanzania, Magazeti & Kiswahili (Direct WP REST API with native CORS + HD featured media!)
    { url: 'https://dailynews.co.tz/wp-json/wp/v2/posts', source: 'Daily News TZ', region: 'tanzania', beat: 'Magazeti', limit: 50 },
    { url: 'https://globalpublishers.co.tz/wp-json/wp/v2/posts', source: 'Global Publishers', region: 'tanzania', beat: 'Magazeti', limit: 50 },
    { url: 'https://habarileo.co.tz/wp-json/wp/v2/posts', source: 'HabariLeo', region: 'tanzania', beat: 'Magazeti', limit: 45 },
    { url: 'https://tanzaniatimes.net/wp-json/wp/v2/posts', source: 'Tanzania Times', region: 'tanzania', beat: 'Tanzania', limit: 45 },
    { url: 'https://wasafimedia.co.tz/wp-json/wp/v2/posts', source: 'Wasafi Media', region: 'tanzania', beat: 'Jamii', limit: 35 },
    { url: 'https://sw.globalvoices.org/wp-json/wp/v2/posts', source: 'Global Voices SW', region: 'africa', beat: 'Siasa', limit: 30 },
    { url: 'https://www.salehjembe.co.tz/wp-json/wp/v2/posts', source: 'Saleh Jembe', region: 'tanzania', beat: 'Michezo', limit: 20 },
    // Africa Politics, Economy, Tech & World
    { url: 'https://furtherafrica.com/wp-json/wp/v2/posts', source: 'Further Africa', region: 'africa', beat: 'Uchumi', limit: 40 },
    { url: 'https://theexchange.africa/wp-json/wp/v2/posts', source: 'The Exchange Africa', region: 'africa', beat: 'Uchumi', limit: 40 },
    { url: 'https://nairametrics.com/wp-json/wp/v2/posts', source: 'Nairametrics', region: 'africa', beat: 'Uchumi', limit: 40 },
    { url: 'https://techpoint.africa/wp-json/wp/v2/posts', source: 'TechPoint Africa', region: 'africa', beat: 'Teknolojia', limit: 40 },
    { url: 'https://techtrendske.co.ke/wp-json/wp/v2/posts', source: 'TechTrendsKE', region: 'africa', beat: 'Teknolojia', limit: 40 },
    { url: 'https://9to5mac.com/wp-json/wp/v2/posts', source: '9to5Mac', region: 'world', beat: 'Teknolojia', limit: 45 },
    { url: 'https://awealthofcommonsense.com/wp-json/wp/v2/posts', source: 'A Wealth of Common Sense', region: 'world', beat: 'Money Psychology', limit: 25 },
    { url: 'https://ofdollarsanddata.com/wp-json/wp/v2/posts', source: 'Of Dollars And Data', region: 'world', beat: 'Money Psychology', limit: 25 },
    { url: 'https://zenhabits.net/wp-json/wp/v2/posts', source: 'Zen Habits', region: 'world', beat: 'Motivation', limit: 25 },
    { url: 'https://tinybuddha.com/wp-json/wp/v2/posts', source: 'Tiny Buddha', region: 'world', beat: 'Motivation', limit: 25 },
    { url: 'https://www.addicted2success.com/wp-json/wp/v2/posts', source: 'Addicted2Success', region: 'world', beat: 'Motivation', limit: 25 },
    { url: 'https://www.nasa.gov/wp-json/wp/v2/posts', source: 'NASA', region: 'world', beat: 'Ugunduzi', limit: 35 },
    { url: 'https://globalvoices.org/wp-json/wp/v2/posts', source: 'Global Voices', region: 'world', beat: 'Siasa', limit: 35 },
  ];

  // Football ONLY ESPN feeds (reduced volume, non-football sports removed)
  const espnSpecs: Array<{ url: string; source: string; limit: number }> = [
    { url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/all/news', source: 'ESPN Soccer', limit: 20 },
    { url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/news', source: 'ESPN Premier League', limit: 15 },
    { url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/news', source: 'ESPN Champions League', limit: 15 },
    { url: 'https://site.api.espn.com/apis/site/v2/sports/soccer/caf.nations/news', source: 'ESPN Africa Soccer', limit: 15 },
  ];

  const xmlSpecs: Array<{
    url: string;
    source: string;
    region: NewsRegion;
    beat: NewsBeat;
    limit: number;
  }> = [
    { url: 'https://www.wired.com/feed/rss', source: 'WIRED', region: 'world', beat: 'Teknolojia', limit: 40 },
    { url: 'https://www.androidauthority.com/feed/', source: 'Android Authority', region: 'world', beat: 'Teknolojia', limit: 45 },
    { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', source: 'CNBC Economy', region: 'world', beat: 'Uchumi', limit: 30 },
    { url: 'https://rss.dw.com/xml/rss-en-world', source: 'DW World', region: 'world', beat: 'Siasa', limit: 35 },
    { url: 'https://www.nasa.gov/news-release/feed/', source: 'NASA Science', region: 'world', beat: 'Ugunduzi', limit: 30 },
    { url: 'https://phys.org/rss-feed/', source: 'Phys.org', region: 'world', beat: 'Ugunduzi', limit: 35 },
  ];

  // Rotating rss2json supplement: fetch 5 rotating priority feeds smoothly per cycle
  const rotatingRssSpecs = getNextRotatingRss2JsonSpecs(5);
  const rss2JsonTask = (async (): Promise<AutopublishNewsItem[]> => {
    const collected: AutopublishNewsItem[] = [];
    for (let i = 0; i < rotatingRssSpecs.length; i += 1) {
      if (i > 0) await new Promise((r) => setTimeout(r, 320));
      const spec = rotatingRssSpecs[i];
      const batch = await fetchRssFeedBrowserFallback(spec.url, spec.source, spec.region, spec.beat, spec.limit);
      collected.push(...batch);
    }
    return collected;
  })();

  const rot = getAndAdvancePageRotation(true);
  const wpRotatingPage = (rot % 16) + 2;
  const guardianPageA = (rot % 18) + 1;
  const guardianPageB = ((rot + 5) % 18) + 1;
  const guardianSections: Array<
    'politics' | 'technology' | 'science' | 'money' | 'lifeandstyle' | 'education' | 'world' | 'business' | 'football'
  > = [
    'politics',
    'technology',
    'science',
    'money',
    'lifeandstyle',
    'education',
    'world',
    'business',
    'politics',
    'technology',
    'science',
    'football',
  ];
  const guardianSectionA = guardianSections[rot % guardianSections.length];
  const guardianSectionB = guardianSections[(rot + 3) % guardianSections.length];
  const sfOffset = (rot % 12) * 45;
  const devToRotPage = (rot % 12) + 2;

  const tasks: Array<() => Promise<AutopublishNewsItem[]>> = [
    ...wpSpecs.map((s) => () => fetchWpJsonFeed(s.url, s.source, s.region, s.beat, s.limit, 1)),
    ...wpSpecs.map((s) => () => fetchWpJsonFeed(s.url, s.source, s.region, s.beat, s.limit, wpRotatingPage)),
    () => fetchGuardianOpenApi(guardianPageA, guardianSectionA),
    () => fetchGuardianOpenApi(guardianPageB, guardianSectionB),
    ...espnSpecs.map((s) => () => fetchEspnNewsFeed(s.url, s.source, s.limit)),
    ...xmlSpecs.map((s) => () => fetchDirectXmlRssFeed(s.url, s.source, s.region, s.beat, s.limit)),
    () => fetchSpaceflightNewsApi('https://api.spaceflightnewsapi.net/v4/articles/', 50, sfOffset),
    () => fetchSpaceflightNewsApi('https://api.spaceflightnewsapi.net/v4/blogs/', 40, (rot % 6) * 25),
    () => fetchSpaceflightNewsApi('https://api.spaceflightnewsapi.net/v4/reports/', 30, 0),
    () => fetchDevToTechApi(50, 1),
    () => fetchDevToTechApi(50, devToRotPage),
    () => rss2JsonTask,
  ];

  const allBatches: AutopublishNewsItem[][] = [];
  const concurrency = 5;
  for (let i = 0; i < tasks.length; i += concurrency) {
    const chunk = tasks.slice(i, i + concurrency);
    const settled = await Promise.all(chunk.map((fn) => fn()));
    allBatches.push(...settled);
  }

  const seen = new Set<string>();
  const seenImages = new Set<string>();
  const dedupeIndex = createHeadlineDedupeIndex();
  const merged: AutopublishNewsItem[] = [];
  const maxLen = Math.max(...allBatches.map((b) => b.length), 0);
  for (let i = 0; i < maxLen; i += 1) {
    for (const batch of allBatches) {
      const it = batch[i];
      if (!it || !it.title || !it.link) continue;
      if (isDisallowedNonFootballSport(it.title, it.summary || '', it.source)) continue;
      if (it.beat === 'Michezo' && (!FOOTBALL_ONLY_RE.test(`${it.title} ${it.summary} ${it.source}`) || NON_FOOTBALL_SPORT_RE.test(`${it.title} ${it.summary}`))) {
        continue;
      }
      const validImg = normalizeImageCandidate(it.imageUrl);
      if (!validImg) continue;
      const imgKey = canonicalizeImageUrl(validImg);
      if (imgKey && seenImages.has(imgKey)) continue;
      const canon = canonicalizeUrl(it.link);
      if (!canon || seen.has(canon)) continue;
      if (dedupeIndex.isDuplicate(it.title)) continue;
      seen.add(canon);
      if (imgKey) seenImages.add(imgKey);
      dedupeIndex.add(it.title);
      merged.push(validImg === it.imageUrl ? it : { ...it, imageUrl: validImg });
    }
  }
  return merged;
}

export function readCachedLiveAutopublishNews(): AutopublishNewsItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(NEWS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { expiresAt?: number; items?: AutopublishNewsItem[] };
    const cycleStartMs = getAiNewsCycleStartMs();
    if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
      const freshWithPhotos: AutopublishNewsItem[] = [];
      for (const it of parsed.items) {
        if (!isItemInActiveCycle(it, cycleStartMs)) continue;
        const img = normalizeImageCandidate(it.imageUrl);
        if (!img) continue;
        freshWithPhotos.push(img === it.imageUrl ? it : { ...it, imageUrl: img });
      }
      return applyCachedTranslationsToFeedItems(freshWithPhotos);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function compactItemForPool(item: AutopublishNewsItem): AutopublishNewsItem {
  const maxSummary = 2400;
  const maxOrigSummary = 1600;
  return {
    ...item,
    summary:
      item.summary && item.summary.length > maxSummary
        ? `${item.summary.slice(0, maxSummary).trim()}…`
        : item.summary,
    ...(item.originalSummary
      ? {
          originalSummary:
            item.originalSummary.length > maxOrigSummary
              ? `${item.originalSummary.slice(0, maxOrigSummary).trim()}…`
              : item.originalSummary,
        }
      : {}),
  };
}

export async function fetchLiveAutopublishNews(
  forceRefresh = false,
  includeDirectPaginated = false
): Promise<AutopublishNewsItem[]> {
  const cycleStartMs = getAiNewsCycleStartMs();
  if (!forceRefresh && !includeDirectPaginated && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(NEWS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { expiresAt: number; items: AutopublishNewsItem[] };
        const freshCached = Array.isArray(parsed?.items)
          ? parsed.items.filter(
              (it) => isItemInActiveCycle(it, cycleStartMs) && Boolean(normalizeImageCandidate(it.imageUrl))
            )
          : [];
        if (parsed && Date.now() < parsed.expiresAt && freshCached.length >= 40) {
          const applied = applyCachedTranslationsToFeedItems(freshCached);
          scheduleBgTranslateEnglishFeedItems(applied);
          return applied;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  // Reuse any in-flight request so concurrent callers never double-hammer external feeds on mobile
  if (activeLiveNewsFetchPromise) {
    return activeLiveNewsFetchPromise;
  }

  activeLiveNewsFetchPromise = (async () => {
    try {
      let items: AutopublishNewsItem[] = [];

      if (!isFirebaseHostingDomain()) {
        try {
          const resp = await fetchWithTimeout(
            `/api/malosha-ai/news-feed${forceRefresh ? '?refresh=1' : ''}`,
            { method: 'GET', headers: { Accept: 'application/json' } },
            12000
          );
          const ct = resp.headers.get('content-type') || '';
          const raw = await resp.text();
          if (resp.ok && !isHtmlSpaPayload(raw, ct)) {
            const parsed = JSON.parse(raw) as { items?: AutopublishNewsItem[] };
            if (Array.isArray(parsed.items) && parsed.items.length > 0) {
              items = parsed.items.filter(
                (it) =>
                  Boolean(normalizeImageCandidate(it.imageUrl)) &&
                  !isDisallowedNonFootballSport(it.title, it.summary || '', it.source)
              );
            }
          }
        } catch {
          // fall through to direct CORS news aggregator immediately
        }
      }

      if (includeDirectPaginated || forceRefresh || items.length < 350) {
        const directItems = await fetchDirectCorsHostedNews();
        if (items.length === 0) {
          items = directItems;
        } else if (directItems.length > 0) {
          const seen = new Set(items.map((x) => canonicalizeUrl(x.link)));
          const seenImg = new Set(items.map((x) => canonicalizeImageUrl(x.imageUrl)).filter(Boolean));
          for (const d of directItems) {
            const canon = canonicalizeUrl(d.link);
            const imgKey = canonicalizeImageUrl(d.imageUrl);
            if (canon && !seen.has(canon) && (!imgKey || !seenImg.has(imgKey))) {
              seen.add(canon);
              if (imgKey) seenImg.add(imgKey);
              items.push(d);
            }
          }
        }
      }

      if (items.length > 0) {
        const cleanItems: AutopublishNewsItem[] = [];
        const seenImages = new Set<string>();
        for (const it of items) {
          if (!isItemInActiveCycle(it, cycleStartMs)) continue;
          if (isDisallowedNonFootballSport(it.title, it.summary || '', it.source)) continue;
          const img = normalizeImageCandidate(it.imageUrl);
          if (!img) continue;
          const imgKey = canonicalizeImageUrl(img);
          if (imgKey && seenImages.has(imgKey)) continue;
          if (imgKey) seenImages.add(imgKey);
          cleanItems.push(img === it.imageUrl ? it : { ...it, imageUrl: img });
        }
        items = cleanItems.sort((a, b) => {
          const ta = Date.parse(a.publishedAt || '') || 0;
          const tb = Date.parse(b.publishedAt || '') || 0;
          return tb - ta;
        });
        items = await preTranslateEnglishFeedItemsClient(items);
        scheduleBgTranslateEnglishFeedItems(items);
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(
              NEWS_CACHE_KEY,
              JSON.stringify({
                expiresAt: Date.now() + 28 * 1000,
                items: items.slice(0, 1100).map(compactItemForPool),
              })
            );
          } catch {
            // ignore storage quota
          }
        }
      }

      return items;
    } finally {
      activeLiveNewsFetchPromise = null;
    }
  })();

  return activeLiveNewsFetchPromise;
}

export function clearStaleDailyNewsPools(activeCycleKey = getAiNewsCycleDayKey()): void {
  if (typeof window === 'undefined') return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (
        k &&
        ((k.startsWith(DAILY_POOL_STORAGE_PREFIX) && !k.endsWith(`:${activeCycleKey}`)) ||
          k.startsWith('malosha_daily_news_pool_v2:') ||
          k.startsWith('malosha_daily_news_pool_v3:') ||
          k.startsWith('malosha_daily_news_pool_v4:') ||
          k === 'malosha_ai_autonews_cache_v6' ||
          k === 'malosha_ai_autonews_cache_v7' ||
          k === 'malosha_ai_autonews_cache_v8' ||
          k === 'malosha_ai_autonews_cache_v9')
      ) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

export function readDailyNewsPool(cycleDayKey = getAiNewsCycleDayKey()): AutopublishNewsItem[] {
  if (typeof window === 'undefined') return [];
  try {
    clearStaleDailyNewsPools(cycleDayKey);
    const raw = window.localStorage.getItem(`${DAILY_POOL_STORAGE_PREFIX}${cycleDayKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AutopublishNewsItem[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [];
    const cycleStartMs = getAiNewsCycleStartMs();
    const valid: AutopublishNewsItem[] = [];
    for (const it of parsed) {
      if (!isItemInActiveCycle(it, cycleStartMs)) continue;
      const img = normalizeImageCandidate(it.imageUrl);
      if (!img) continue;
      valid.push(img === it.imageUrl ? it : { ...it, imageUrl: img });
    }
    return applyCachedTranslationsToFeedItems(valid);
  } catch {
    return [];
  }
}

export function mergeIntoDailyNewsPool(
  incomingItems: AutopublishNewsItem[],
  cycleDayKey = getAiNewsCycleDayKey(),
  maxPoolSize = 620
): { mergedPool: AutopublishNewsItem[]; addedItems: AutopublishNewsItem[] } {
  clearStaleDailyNewsPools(cycleDayKey);
  const cycleStartMs = getAiNewsCycleStartMs();
  const existingPool = readDailyNewsPool(cycleDayKey);
  const existingUrls = new Set<string>();
  const existingImages = new Set<string>();
  const dedupeIndex = createHeadlineDedupeIndex();
  const existingByUrl = new Map<string, AutopublishNewsItem>();
  for (const ex of existingPool) {
    if (!isItemInActiveCycle(ex, cycleStartMs)) continue;
    const validImg = normalizeImageCandidate(ex.imageUrl);
    if (!validImg) continue;
    const normalizedEx = validImg === ex.imageUrl ? ex : { ...ex, imageUrl: validImg };
    const canon = canonicalizeUrl(normalizedEx.link || normalizedEx.id);
    if (canon) {
      existingUrls.add(canon);
      existingByUrl.set(canon, normalizedEx);
    }
    const imgKey = canonicalizeImageUrl(validImg);
    if (imgKey) existingImages.add(imgKey);
    if (normalizedEx.title) dedupeIndex.add(normalizedEx.title);
    if (normalizedEx.originalTitle) dedupeIndex.add(normalizedEx.originalTitle);
  }

  let metaUpdated = false;
  const addedItems: AutopublishNewsItem[] = [];
  for (const item of incomingItems || []) {
    if (!item?.title || !item?.link) continue;
    if (!isItemInActiveCycle(item, cycleStartMs)) continue;
    if (isDisallowedNonFootballSport(item.title, item.summary || '', item.source)) continue;
    const validImg = normalizeImageCandidate(item.imageUrl);
    if (!validImg) continue;
    const imgKey = canonicalizeImageUrl(validImg);
    const compact = compactItemForPool(validImg === item.imageUrl ? item : { ...item, imageUrl: validImg });
    const canon = canonicalizeUrl(compact.link || compact.id);
    if (canon && existingByUrl.has(canon)) {
      const prev = existingByUrl.get(canon)!;
      if (compact.originalTitle && !prev.originalTitle) {
        existingByUrl.set(canon, {
          ...prev,
          title: compact.title,
          summary: compact.summary || prev.summary,
          originalTitle: compact.originalTitle,
          originalSummary: compact.originalSummary || prev.originalSummary,
        });
        metaUpdated = true;
      }
      continue;
    }
    if (canon && existingUrls.has(canon)) continue;
    if (imgKey && existingImages.has(imgKey)) continue;
    const candidateTitle = compact.originalTitle || compact.title;
    if (dedupeIndex.isDuplicate(compact.title) || (candidateTitle !== compact.title && dedupeIndex.isDuplicate(candidateTitle))) {
      continue;
    }
    if (canon) {
      existingUrls.add(canon);
      existingByUrl.set(canon, compact);
    }
    if (imgKey) existingImages.add(imgKey);
    dedupeIndex.add(compact.title);
    if (compact.originalTitle) dedupeIndex.add(compact.originalTitle);
    addedItems.push(compact);
  }

  const mergedPool = Array.from(existingByUrl.values())
    .sort((a, b) => {
      const ta = Date.parse(a.publishedAt || '') || 0;
      const tb = Date.parse(b.publishedAt || '') || 0;
      return tb - ta;
    })
    .slice(0, maxPoolSize);

  // Skip expensive JSON.stringify + localStorage write when nothing changed
  if ((addedItems.length > 0 || metaUpdated) && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        `${DAILY_POOL_STORAGE_PREFIX}${cycleDayKey}`,
        JSON.stringify(mergedPool)
      );
    } catch {
      try {
        window.localStorage.setItem(
          `${DAILY_POOL_STORAGE_PREFIX}${cycleDayKey}`,
          JSON.stringify(mergedPool.slice(0, 420))
        );
      } catch {
        // ignore storage quota errors
      }
    }
  }

  return { mergedPool, addedItems };
}

function canonicalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'at_medium', 'at_campaign'].forEach(
      (p) => u.searchParams.delete(p)
    );
    u.hash = '';
    return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase();
  } catch {
    return rawUrl.trim().split('#')[0].replace(/\/+$/, '').toLowerCase();
  }
}

function canonicalizeImageUrl(rawUrl?: string): string {
  const clean = (rawUrl || '').trim();
  if (!clean) return '';
  try {
    const u = new URL(clean);
    const host = u.hostname.replace(/^www\./, '').toLowerCase();
    if (host.includes('bing.com') && u.pathname.startsWith('/th')) {
      const bingId = u.searchParams.get('id');
      if (bingId) return `bing:${bingId.toLowerCase()}`;
    }
    [
      'w', 'width', 'h', 'height', 'resize', 'fit', 'quality', 'q', 'crop', 'auto', 'strip', 'ssl',
      'v', 'ver', 'utm_source', 'utm_medium', 'utm_campaign', 'cb', 'ts', 'dpr',
    ].forEach((p) => u.searchParams.delete(p));
    u.hash = '';
    const cleanPath = u.pathname
      .replace(/\/+$/, '')
      .replace(/-\d{2,4}x\d{2,4}(?=\.[a-z0-9]+$)/i, '')
      .replace(/\/s\d{2,4}(?:-c)?\//i, '/');
    return `${host}${cleanPath}${u.search}`.toLowerCase();
  } catch {
    return clean.split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase();
  }
}

function extractUrlsFromText(text: string): string[] {
  const matches = text.match(/https?:\/\/[^\s)>\]]+/gi) || [];
  return matches.map((u) => canonicalizeUrl(u));
}

const HEADLINE_STOP_WORDS = new Set([
  'about', 'after', 'again', 'against', 'amid', 'among', 'baada', 'bila', 'chake', 'chini',
  'could', 'first', 'from', 'habari', 'hadi', 'hapa', 'have', 'hii', 'hivi', 'huko', 'into',
  'jamaa', 'jana', 'juu', 'kabla', 'kama', 'katika', 'kati', 'kuhusu', 'kuna', 'kutoka',
  'kuwa', 'kwa', 'kwamba', 'kwenye', 'lakini', 'more', 'most', 'mpya', 'muda', 'nchini', 'ndani',
  'news', 'nini', 'nyingine', 'over', 'pamoja', 'pia', 'pote', 'rais', 'sana', 'sasa',
  'says', 'said', 'serikali', 'should', 'since', 'taarifa', 'tanzania', 'than', 'that', 'their',
  'them', 'then', 'there', 'these', 'they', 'this', 'under', 'wake', 'wale', 'wali', 'watu',
  'were', 'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'yake', 'yako',
  'yale', 'yote', 'zaidi', 'zake', 'zote',
]);

function normalizeHeadlineForDedupe(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 96);
}

function tokenizeHeadline(text: string): Set<string> {
  const words = (text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !HEADLINE_STOP_WORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  a.forEach((w) => {
    if (b.has(w)) intersection += 1;
  });
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function createHeadlineDedupeIndex(maxTokenHistory = 1200) {
  const exactSet = new Set<string>();
  const tokenHistory: Array<Set<string>> = [];
  return {
    add(title: string) {
      const norm = normalizeHeadlineForDedupe(title);
      if (norm.length >= 14) exactSet.add(norm);
      const tok = tokenizeHeadline(title);
      if (tok.size >= 3) {
        if (tokenHistory.length >= maxTokenHistory) tokenHistory.shift();
        tokenHistory.push(tok);
      }
    },
    isDuplicate(title: string): boolean {
      const norm = normalizeHeadlineForDedupe(title);
      if (norm.length >= 14 && exactSet.has(norm)) return true;
      const tok = tokenizeHeadline(title);
      if (tok.size < 3) return false;
      for (let i = tokenHistory.length - 1; i >= 0; i -= 1) {
        const other = tokenHistory[i];
        if (jaccardSimilarity(tok, other) >= 0.44) return true;
        const minSize = Math.min(tok.size, other.size);
        if (minSize >= 4) {
          let overlap = 0;
          tok.forEach((w) => {
            if (other.has(w)) overlap += 1;
          });
          if (overlap / minSize >= 0.65) return true;
        }
      }
      return false;
    },
  };
}

function areHeadlinesDuplicate(titleA: string, titleB: string): boolean {
  const normA = normalizeHeadlineForDedupe(titleA);
  const normB = normalizeHeadlineForDedupe(titleB);
  if (normA.length >= 14 && normB.length >= 14 && normA === normB) return true;
  const tokA = tokenizeHeadline(titleA);
  const tokB = tokenizeHeadline(titleB);
  if (tokA.size < 3 || tokB.size < 3) return false;
  if (jaccardSimilarity(tokA, tokB) >= 0.44) return true;
  let overlap = 0;
  tokA.forEach((w) => {
    if (tokB.has(w)) overlap += 1;
  });
  const minSize = Math.min(tokA.size, tokB.size);
  return minSize >= 4 && overlap / minSize >= 0.65;
}

function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 7);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildLiveNewsTopicId(link: string, title: string): string {
  const canon = canonicalizeUrl(link) || title.trim().toLowerCase();
  return `live_news_${fnv1aHex(canon || title)}`;
}

export function buildArticleLedgerId(item: AutopublishNewsItem, board: 'Kijiweni' | 'Makala'): string {
  const canon = canonicalizeUrl(item.link) || item.title.trim().toLowerCase();
  return `art_${board === 'Makala' ? 'mk' : 'kj'}_${fnv1aHex(canon)}`;
}

export function getEatDayKey(nowMs = Date.now()): { dayKey: string; minuteOfDay: number } {
  const eatDate = new Date(nowMs + 3 * 60 * 60 * 1000);
  const year = eatDate.getUTCFullYear();
  const month = String(eatDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(eatDate.getUTCDate()).padStart(2, '0');
  const minuteOfDay = eatDate.getUTCHours() * 60 + eatDate.getUTCMinutes();
  return { dayKey: `${year}-${month}-${day}`, minuteOfDay };
}

function readLocalLedgerSet(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(LOCAL_LEDGER_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function markLocalLedgerEntries(ids: Array<string | undefined>): void {
  if (typeof window === 'undefined') return;
  try {
    const current = Array.from(readLocalLedgerSet());
    let changed = false;
    for (const id of ids) {
      if (id && !current.includes(id)) {
        current.push(id);
        changed = true;
      }
    }
    if (!changed) return;
    window.localStorage.setItem(LOCAL_LEDGER_KEY, JSON.stringify(current.slice(-1500)));
  } catch {
    // ignore storage errors
  }
}

function readLocalTitleHistory(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_TITLE_HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((v): v is string => typeof v === 'string' && v.length >= 10) : [];
  } catch {
    return [];
  }
}

function markLocalTitleHistory(titles: Array<string | undefined>): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readLocalTitleHistory();
    let changed = false;
    for (const t of titles) {
      const clean = (t || '').trim();
      if (clean.length < 12) continue;
      if (!current.some((existing) => areHeadlinesDuplicate(existing, clean))) {
        current.push(clean);
        changed = true;
      }
    }
    if (!changed) return;
    window.localStorage.setItem(LOCAL_TITLE_HISTORY_KEY, JSON.stringify(current.slice(-1800)));
  } catch {
    // ignore storage errors
  }
}

function readLocalImageHistory(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(LOCAL_IMAGE_HISTORY_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string' && v.length > 0)) : new Set();
  } catch {
    return new Set();
  }
}

function markLocalImageHistory(imageUrls: Array<string | undefined>): void {
  if (typeof window === 'undefined') return;
  try {
    const current = Array.from(readLocalImageHistory());
    let changed = false;
    for (const rawImg of imageUrls) {
      const key = canonicalizeImageUrl(rawImg);
      if (key && !current.includes(key)) {
        current.push(key);
        changed = true;
      }
    }
    if (!changed) return;
    window.localStorage.setItem(LOCAL_IMAGE_HISTORY_KEY, JSON.stringify(current.slice(-1800)));
  } catch {
    // ignore storage errors
  }
}

function getLocalDailyBoardCount(dayKey: string, board: 'Kijiweni' | 'Makala'): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(LOCAL_DAILY_COUNTS_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as Record<string, number>;
    return Number(parsed?.[`${dayKey}:${board}`] || 0) || 0;
  } catch {
    return 0;
  }
}

function incrementLocalDailyBoardCount(dayKey: string, board: 'Kijiweni' | 'Makala'): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(LOCAL_DAILY_COUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const next: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      if (k.startsWith(`${dayKey}:`)) next[k] = Number(v) || 0;
    }
    const key = `${dayKey}:${board}`;
    next[key] = (next[key] || 0) + 1;
    window.localStorage.setItem(LOCAL_DAILY_COUNTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export async function verifyRealNewsImageInBrowser(url: string): Promise<string> {
  const clean = normalizeImageCandidate(url);
  if (!clean) return '';
  if (typeof window === 'undefined' || typeof Image === 'undefined') return clean;

  // When running with Express backend, warm & verify via backend image proxy first for instant display
  if (!isFirebaseHostingDomain() && !clean.includes('res.cloudinary.com')) {
    try {
      const resp = await fetchWithTimeout(
        `/api/news-image-proxy?url=${encodeURIComponent(clean)}`,
        { method: 'GET' },
        3500
      );
      if (resp.ok) return clean;
      if (resp.status === 400 || resp.status === 422 || resp.status === 404 || resp.status === 415) {
        return '';
      }
    } catch {
      // Fall through to direct browser verification
    }
  }

  const directOk = await new Promise<boolean>((resolve) => {
    let settled = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };
    const timer = window.setTimeout(() => done(false), 2800);
    img.onload = () => {
      const validDims = img.naturalWidth >= 140 && img.naturalHeight >= 90;
      done(validDims);
    };
    img.onerror = () => done(false);
    img.src = clean;
  });

  return directOk ? clean : '';
}

function stripAiSelfReferences(text: string): string {
  return text
    .replace(/\b(mimi ni m-ai|mimi ni malosha ai|kama ai|as an ai|gemini ai)\b[^.!?\n]*[.!?]?/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseAiJsonBlock<T>(rawText: string): T | null {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callMaloshaWorkerForComposition(user: User, prompt: string): Promise<string> {
  const idToken = await user.getIdToken();
  const payload = {
    message: prompt,
    prompt,
    query: prompt,
    text: prompt,
    history: [],
    messages: [{ role: 'user', content: prompt }],
    user: { uid: user.uid, name: user.displayName || 'Mwanachama' },
  };
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/plain, */*',
    Authorization: `Bearer ${idToken}`,
  };

  const targetUrl = isFirebaseHostingDomain() ? `${MALOSHA_AI_WORKER_URL}/` : '/api/malosha-ai';
  let resp = await fetchWithTimeout(
    targetUrl,
    { method: 'POST', headers, body: JSON.stringify(payload) },
    8500
  );
  let ct = resp.headers.get('content-type') || '';
  let raw = await resp.text();
  if (!isFirebaseHostingDomain() && (resp.status === 404 || isHtmlSpaPayload(raw, ct))) {
    resp = await fetchWithTimeout(
      `${MALOSHA_AI_WORKER_URL}/`,
      { method: 'POST', headers, body: JSON.stringify(payload) },
      8500
    );
    ct = resp.headers.get('content-type') || '';
    raw = await resp.text();
  }
  if (!resp.ok || isHtmlSpaPayload(raw, ct)) {
    throw new Error('Imeshindwa kupata maudhui kutoka huduma ya uandishi.');
  }

  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    for (const k of ['reply', 'response', 'answer', 'text', 'output', 'content', 'message']) {
      if (typeof obj[k] === 'string' && String(obj[k]).trim()) {
        return String(obj[k]).trim();
      }
    }
    if (obj.data && typeof obj.data === 'object') {
      const inner = obj.data as Record<string, unknown>;
      for (const k of ['reply', 'response', 'text', 'content']) {
        if (typeof inner[k] === 'string' && String(inner[k]).trim()) {
          return String(inner[k]).trim();
        }
      }
    }
  } catch {
    return raw.trim();
  }
  return '';
}

function mapBeatToMakalaSection(beat: NewsBeat): MakalaSection {
  switch (beat) {
    case 'Elimu TZ':
      return 'Elimu';
    case 'Uchumi':
    case 'Money Psychology':
      return 'Uchumi';
    case 'Teknolojia':
    case 'Ugunduzi':
      return 'Teknolojia';
    case 'Michezo':
      return 'Michezo';
    case 'Jamii':
    case 'Motivation':
      return 'Jamii';
    case 'Magazeti':
    case 'Siasa':
    case 'Tanzania':
    case 'Dunia':
    default:
      return 'Habari';
  }
}

function buildFallbackKijiweniPost(item: AutopublishNewsItem): {
  title: string;
  body: string;
  tags: string[];
} {
  const regionLabel =
    item.beat === 'Elimu TZ'
      ? 'Tanzania (Elimu & Walimu)'
      : item.region === 'tanzania'
        ? 'Tanzania & Afrika Mashariki'
        : item.region === 'africa'
          ? 'Afrika'
          : 'Duniani';
  const title = item.title.trim().slice(0, 260);
  const summaryText = (item.summary || item.title)
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const detailExpanded =
    summaryText.length >= 260
      ? summaryText
      : `${summaryText}\n\nTaarifa kamili kutoka ${item.source} inaangazia muktadha mpana wa sekta ya ${item.beat} (${regionLabel}), hatua zinazochukuliwa na wahusika wakuu, pamoja na matokeo yake kwa wananchi, wataalamu na jamii kwa ujumla.`;
  const promptQuestionByBeat: Record<NewsBeat, string> = {
    Tanzania: 'Je, una mtazamo gani juu ya tukio hili la ndani na hatua zinazofaa?',
    Magazeti: 'Vichwa hivi vya magazeti na taarifa za leo vinakuambia nini kuhusu mwelekeo wa nchi?',
    'Elimu TZ': 'Walimu, wazazi na wadau wa elimu Tanzania mnaonaje hatua au taarifa hii?',
    Siasa: 'Wadau wanaona hatua hii itabadilisha nini katika mwelekeo wa kisiasa?',
    Uchumi: 'Kwa wafanyabiashara na wananchi, fursa au changamoto gani unaiona kwenye uchumi?',
    'Money Psychology':
      'Ni somo gani la saikolojia ya fedha na tabia za uwekezaji tunalopaswa kulizingatia hapa?',
    Motivation:
      'Mbinu au kanuni ipi ya mafanikio na nidhamu kutoka kwa ujumbe huu utaanza kuitumia leo?',
    Teknolojia: 'Je, maendeleo haya mapya ya teknolojia yanakuja kurahisisha maisha yetu vipi?',
    Michezo: 'Mashabiki wa soka mnaonaje kiwango, mbinu na matokeo haya ya mpira wa miguu?',
    Ugunduzi: 'Ugunduzi huu wa kisayansi unaleta matumaini gani kwa maisha ya baadaye?',
    Dunia: 'Tukio hili la kimataifa lina athari au funzo gani kwetu?',
    Jamii: 'Jamii inaweza kujifunza nini au kuchangia vipi katika suala hili?',
  };
  const authorNote = item.author && item.author !== item.source ? ` · Mwandishi: ${item.author}` : '';
  const body = [
    detailExpanded,
    '',
    '### Mambo Muhimu ya Kuzingatia',
    `- **Sekta & Muktadha:** ${item.beat} (${regionLabel}) — taarifa kamili imetolewa na ${item.source}${authorNote}.`,
    `- **Kinachofuatiliwa:** Wadau na wachambuzi wanaendelea kufuatilia utekelezaji, athari za moja kwa moja na maamuzi yanayofuata.`,
    `- **Mjadala Kwa Wasomaji:** ${promptQuestionByBeat[item.beat]}`,
    '',
    `Chanzo: ${item.source}${authorNote} — ${item.link}`,
  ].join('\n');
  const tagMap: Record<NewsBeat, string[]> = {
    Tanzania: ['tanzania', 'habari'],
    Magazeti: ['magazeti', 'tanzania', 'habari'],
    'Elimu TZ': ['elimutz', 'walimu', 'tanzania'],
    Siasa: ['siasa', 'habari'],
    Uchumi: ['uchumi', 'biashara'],
    'Money Psychology': ['moneypsychology', 'uchumi'],
    Motivation: ['motivation', 'hamasa', 'mafanikio'],
    Teknolojia: ['teknolojia', 'ubunifu'],
    Michezo: ['soka', 'michezo'],
    Ugunduzi: ['ugunduzi', 'sayansi'],
    Dunia: ['dunia', 'habari'],
    Jamii: ['jamii', 'afrika'],
  };
  return { title, body, tags: tagMap[item.beat] || ['habari'] };
}

function buildFallbackMakalaPost(item: AutopublishNewsItem): {
  title: string;
  section: MakalaSection;
  body: string;
  tags: string[];
} {
  const section = mapBeatToMakalaSection(item.beat);
  const title = item.title.trim().slice(0, 260);
  const regionName =
    item.region === 'tanzania'
      ? 'Tanzania na Ukanda wa Afrika Mashariki'
      : item.region === 'africa'
        ? 'Bara la Afrika'
        : 'Ulimwengu';
  const body = [
    item.summary || item.title,
    '',
    '## Muktadha na Kinachoendelea Sasa',
    `Katika tukio hili linalofuatiliwa kwa karibu katika ${regionName}, wadau mbalimbali wanaangazia namna mabadiliko haya yanavyogusa maisha ya kila siku, uchumi, na maamuzi ya kisera au kijamii.`,
    '',
    '### Mambo Muhimu ya Kuzingatia',
    `- **Chanzo Kikuu:** Taarifa hii imeripotiwa rasmi na ${item.source}.`,
    `- **Sekta Inayohusika:** ${section} na maslahi mapana ya jamii.`,
    '- **Ufuatiliaji:** Jamii na wachambuzi wanaendelea kufuatilia hatua zinazofuata kwa uwazi.',
    '',
    '> "Taarifa sahihi na uchambuzi wa kina husaidia jamii kufanya maamuzi bora na yenye tija."',
    '',
    '## Mtazamo wa Mbele',
    'Washiriki wa jukwaa wanaweza kujadili fursa, changamoto, na masomo yanayojitokeza kutokana na taarifa hii kupitia maoni hapa chini.',
    '',
    `Chanzo & Rejea: [${item.source}](${item.link})`,
  ].join('\n');

  return {
    title,
    section,
    body,
    tags: ['makala', section.toLowerCase(), item.region],
  };
}

async function composeKijiweniNewsDraft(
  user: User,
  item: AutopublishNewsItem
): Promise<{
  title: string;
  body: string;
  tags: string[];
  newsOriginalTitle?: string;
  newsOriginalBody?: string;
}> {
  const isEnglishSource = isLikelyEnglishNewsItem({
    id: item.id,
    title: item.title,
    summary: item.summary,
    link: item.link,
    source: item.source,
    publishedAt: item.publishedAt,
    category: 'world',
  });

  const origTitle = item.title.trim().slice(0, 260);
  const origSummary = (item.summary || item.title).trim();
  const origAuthorNote = item.author ? ` · Author: ${item.author}` : '';
  const origBody = [
    origSummary,
    '',
    `Source: ${item.source}${origAuthorNote} — ${item.link}`,
  ].join('\n');

  // Use cached Swahili translation if already warm, otherwise let the Swahili composition call handle it in a single pass
  const workingItem = item;

  const regionText =
    workingItem.region === 'tanzania'
      ? 'Tanzania / Afrika Mashariki'
      : workingItem.region === 'africa'
        ? 'Afrika'
        : 'Duniani';
  const prompt = [
    'Andika habari KAMILI, ya kina na iliyopangwa vizuri sana kwa ajili ya Kijiweni (mtindo wa mwandishi mkuu wa habari anayetoa taarifa zote muhimu ili msomaji aelewe kila kitu hata ASIPOFUNGUA kiungo cha chanzo).',
    'MASHARTI MUHIMU:',
    '1. USITAJE kamwe AI, M-Ai, Gemini, roboti, au "mimi ni msaidizi". Ionekane kama ripoti safi ya mwandishi wa habari.',
    '2. Tumia KISWAHILI pekee kilicho safi, fasaha na chenye mpangilio mzuri. Usibuni takwimu, nukuu wala majina ambayo hayapo kwenye taarifa hapa chini.',
    '3. USIFUPISHE habari wala kuacha maelezo nusu! Hakikisha maelezo yote muhimu yaliyo kwenye taarifa ya chanzo (nani, nini, wapi, lini, kwa nini, athari na hatua zinazofuata) yameelezwa kwa ukamilifu.',
    '4. Kichwa kiwe wazi na cha kuvutia kwa Kiswahili (herufi 20-120).',
    `5. Muundo wa maelezo (body) — maneno 260 hadi 480:`,
    '   - Anza kwa aya ya utangulizi inayoeleza tukio zima kwa uwazi.',
    '   - Endelea na aya 3 hadi 5 zilizotenganishwa kwa mstari mtupu (\\n\\n) zikichambua undani wote wa taarifa kwa mtiririko mzuri na rahisi kusoma.',
    '   - Weka kichwa kidogo `### Mambo Muhimu` kikifuatiwa na nukta 3-5 (`- **Kichwa:** maelezo kamili`) zinazofafanua pointi kuu za habari.',
    '   - Malizia kwa aya fupi ya muktadha/hitimisho na swali zuri la mjadala kwa wasomaji.',
    `   - Mwisho kabisa weka mstari wa rejea: "Chanzo: ${workingItem.source} — ${workingItem.link}"`,
    '6. Rudisha JSON PEKEE bila maelezo mengine: {"title":"...","body":"...","tags":["tag1","tag2","tag3"]}',
    '',
    `KANDA: ${regionText}`,
    `SEKTA: ${workingItem.beat}`,
    `CHANZO: ${workingItem.source}`,
    workingItem.author ? `MWANDISHI: ${workingItem.author}` : '',
    `KICHWA CHA HABARI: ${workingItem.title}`,
    `MAELEZO KAMILI YA CHANZO: ${workingItem.summary}`,
    `KIUNGO: ${workingItem.link}`,
  ]
    .filter(Boolean)
    .join('\n');

  let finalTitle = '';
  let finalBody = '';
  let finalTags: string[] = [];

  try {
    const raw = await callMaloshaWorkerForComposition(user, prompt);
    const parsed = parseAiJsonBlock<{ title?: string; body?: string; tags?: string[] }>(raw);
    if (parsed && typeof parsed.body === 'string' && parsed.body.trim().length >= 50) {
      let cleanBody = stripAiSelfReferences(parsed.body.trim());
      if (!cleanBody.includes(workingItem.link)) {
        cleanBody = `${cleanBody}\n\nChanzo: ${workingItem.source} — ${workingItem.link}`;
      }
      const cleanTitle = stripAiSelfReferences(
        (parsed.title || workingItem.title).replace(/^#+\s*/, '').trim()
      ).slice(0, 125);
      const fallbackTag = workingItem.beat.toLowerCase().replace(/\s+/g, '');
      const cleanTags = Array.isArray(parsed.tags)
        ? parsed.tags
            .map((t) => String(t || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24))
            .filter(Boolean)
            .slice(0, 4)
        : [fallbackTag];

      finalTitle = cleanTitle || workingItem.title.slice(0, 120);
      finalBody = cleanBody;
      finalTags = cleanTags.length > 0 ? cleanTags : [fallbackTag];
    }
  } catch {
    // instant journalistic fallback below
  }

  if (!finalBody) {
    const fallback = buildFallbackKijiweniPost(workingItem);
    finalTitle = fallback.title;
    finalBody = fallback.body;
    finalTags = fallback.tags;
  }

  // Final safeguard: ensure composed title & body are strictly Swahili-first
  if (
    isLikelyEnglishNewsItem({
      id: workingItem.id,
      title: finalTitle,
      summary: finalBody,
      link: workingItem.link,
      source: workingItem.source,
      publishedAt: workingItem.publishedAt,
      category: 'world',
    })
  ) {
    try {
      const trRes = await translateNewsItemToSwahili({
        title: finalTitle,
        summary: finalBody,
      });
      finalTitle = (trRes.title || finalTitle).slice(0, 125);
      finalBody = trRes.summary || finalBody;
    } catch {
      // keep workingItem fallback
    }
  }

  const wasTranslatedToSw =
    isEnglishSource &&
    !isLikelyEnglishNewsItem({
      id: workingItem.id,
      title: finalTitle,
      summary: finalBody,
      link: workingItem.link,
      source: workingItem.source,
      publishedAt: workingItem.publishedAt,
      category: 'world',
    });

  return {
    title: finalTitle,
    body: finalBody,
    tags: finalTags,
    ...(wasTranslatedToSw
      ? {
          newsOriginalTitle: origTitle,
          newsOriginalBody: origBody,
        }
      : {}),
  };
}

async function composeMakalaArticleDraft(
  user: User,
  item: AutopublishNewsItem
): Promise<{ title: string; section: MakalaSection; body: string; tags: string[] }> {
  const defaultSection = mapBeatToMakalaSection(item.beat);
  let workingItem = item;
  if (
    isLikelyEnglishNewsItem({
      id: item.id,
      title: item.title,
      summary: item.summary,
      link: item.link,
      source: item.source,
      publishedAt: item.publishedAt,
      category: 'world',
    })
  ) {
    try {
      const trRes = await translateNewsItemToSwahili({
        title: item.title,
        summary: item.summary || item.title,
      });
      workingItem = {
        ...item,
        title: trRes.title || item.title,
        summary: trRes.summary || item.summary,
      };
    } catch {
      // keep original
    }
  }
  item = workingItem;
  const prompt = [
    'Andika MAKALA kamili ya habari na uchambuzi kwa mtindo wa mwandishi/mhariri mahiri wa Tanzania (kama BBC Swahili / Malosha Makala).',
    'MASHARTI MUHIMU:',
    '1. USITAJE kamwe AI, M-Ai, Gemini, au roboti. Ionekane imeandikwa na mwandishi wa jukwaa.',
    '2. Zingatia ukweli pekee wa tukio lililo hapa chini (usibuni majina au namba zisizo kwenye taarifa).',
    '3. Panga makala kwa Markdown safi:',
    '   - Aya ya utangulizi yenye nguvu (bila heading)',
    '   - ## Muktadha na Kinachoendelea',
    '   - Orodha fupi yenye nukta muhimu (`- **Jambo:** ...`)',
    '   - Nukuu fupi ya msisitizo (`> ...`)',
    '   - ## Athari na Mtazamo kwa Jamii',
    `   - Mwishoni kabisa weka: Chanzo & Rejea: [${item.source}](${item.link})`,
    '4. Rudisha JSON PEKEE: {"title":"...","section":"Habari|Uchumi|Teknolojia|Jamii|Kilimo|Michezo|Elimu|Afya","body":"...","tags":["makala","..."]}',
    '',
    `KANDA: ${item.region}`,
    `SEKTA: ${item.beat}`,
    `CHANZO: ${item.source}`,
    `KICHWA: ${item.title}`,
    `MUHTASARI: ${item.summary}`,
    `KIUNGO: ${item.link}`,
  ].join('\n');

  try {
    const raw = await callMaloshaWorkerForComposition(user, prompt);
    const parsed = parseAiJsonBlock<{
      title?: string;
      section?: string;
      body?: string;
      tags?: string[];
    }>(raw);

    if (parsed && typeof parsed.body === 'string' && parsed.body.trim().length >= 120) {
      let cleanBody = stripAiSelfReferences(parsed.body.trim());
      if (!cleanBody.includes(item.link)) {
        cleanBody = `${cleanBody}\n\nChanzo & Rejea: [${item.source}](${item.link})`;
      }
      const cleanTitle = stripAiSelfReferences(
        (parsed.title || item.title).replace(/^#+\s*/, '').trim()
      ).slice(0, 130);
      const validSections: MakalaSection[] = [
        'Habari',
        'Uchumi',
        'Teknolojia',
        'Jamii',
        'Kilimo',
        'Michezo',
        'Elimu',
        'Afya',
      ];
      const matchedSection =
        validSections.find((s) => s.toLowerCase() === String(parsed.section || '').toLowerCase()) ||
        defaultSection;
      const rawTags = Array.isArray(parsed.tags)
        ? parsed.tags
            .map((t) => String(t || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24))
            .filter(Boolean)
        : [];
      const mergedTags = Array.from(
        new Set(['makala', matchedSection.toLowerCase(), ...rawTags])
      ).slice(0, 4);

      return {
        title: cleanTitle.length >= 5 ? cleanTitle : item.title.slice(0, 130),
        section: matchedSection,
        body: cleanBody,
        tags: mergedTags,
      };
    }
  } catch {
    // instant journalistic fallback below
  }

  return buildFallbackMakalaPost(item);
}

function pickMakalaCoverForSection(section: MakalaSection, realPhoto: string): string {
  if (realPhoto) return realPhoto;
  if (section === 'Teknolojia') return MAKALA_COVERS[0].path;
  if (section === 'Kilimo') return MAKALA_COVERS[1].path;
  if (section === 'Uchumi') return MAKALA_COVERS[2].path;
  return MAKALA_COVERS[3].path;
}

function getLocalLastAttemptMs(board: 'Kijiweni' | 'Makala'): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_COOLDOWN_KEY}:${board}`);
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

function setLocalLastAttemptMs(board: 'Kijiweni' | 'Makala', ts = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_COOLDOWN_KEY}:${board}`, String(ts));
  } catch {
    // ignore storage quota
  }
}

function getLastPublishedSource(): string {
  if (typeof window === 'undefined') return '';
  try {
    return (window.localStorage.getItem(LAST_SOURCE_STORAGE_KEY) || '').toLowerCase();
  } catch {
    return '';
  }
}

function setLastPublishedSource(source: string): void {
  if (typeof window === 'undefined' || !source) return;
  try {
    window.localStorage.setItem(LAST_SOURCE_STORAGE_KEY, source);
  } catch {
    // ignore storage errors
  }
}

function isLocalTanzanianOutlet(source: string): boolean {
  const s = source.toLowerCase();
  return !s.includes('bbc') && !s.includes('al jazeera') && !s.includes('techcrunch') && !s.includes('the verge') && !s.includes('dw ') && !s.includes('trt ');
}

function pickFreshCandidate(
  newsItems: AutopublishNewsItem[],
  targetBoard: 'Kijiweni' | 'Makala',
  localLedger: Set<string>,
  excludeUrls: Set<string>,
  excludeTitles: string[],
  excludeBeats?: Set<string>,
  dedupeIndex?: ReturnType<typeof createHeadlineDedupeIndex>,
  excludeImageUrls?: Set<string>,
  footballQuotaRemaining = 1
): { item: AutopublishNewsItem; articleLedgerId: string } | null {
  const lastSrc = getLastPublishedSource();
  const nowMs = Date.now();
  const rankedCandidates = [...newsItems].sort((a, b) => {
    const score = (n: AutopublishNewsItem) => {
      const srcLower = n.source.toLowerCase();
      const pubMs = Date.parse(n.publishedAt || '');
      const todayKey = getEatDayKey(nowMs).dayKey;
      let recencyScore = -18;
      if (Number.isFinite(pubMs) && pubMs > 0) {
        const clampedMs = Math.min(pubMs, nowMs);
        const ageHours = Math.max(0, (nowMs - clampedMs) / 3600000);
        const isTodayEat = getEatDayKey(clampedMs).dayKey === todayKey;
        const todayBonus = isTodayEat ? 35 : -20;
        if (ageHours <= 1) recencyScore = 44 + todayBonus;
        else if (ageHours <= 3) recencyScore = 36 + todayBonus;
        else if (ageHours <= 6) recencyScore = 28 + todayBonus;
        else if (ageHours <= 12) recencyScore = 20 + todayBonus;
        else if (ageHours <= 24) recencyScore = 10 + todayBonus;
        else recencyScore = -25;
      }
      const sameSourcePenalty = lastSrc && srcLower === lastSrc ? -8 : 0;
      const bbcPenalty = lastSrc.includes('bbc') && srcLower.includes('bbc') ? -6 : 0;
      const beatPriorityBonus =
        n.beat === 'Michezo'
          ? -22
          : n.beat === 'Siasa' ||
              n.beat === 'Teknolojia' ||
              n.beat === 'Ugunduzi' ||
              n.beat === 'Motivation' ||
              n.beat === 'Money Psychology' ||
              n.beat === 'Elimu TZ' ||
              n.beat === 'Magazeti'
            ? 16
            : n.region === 'tanzania' && isLocalTanzanianOutlet(n.source)
              ? 6
              : 0;
      const africaBonus = n.region === 'africa' ? 3 : 0;
      const freshBeatBonus = excludeBeats && !excludeBeats.has(n.beat) ? 20 : 0;
      const richSummaryBonus = (n.summary || '').length > 400 ? 6 : (n.summary || '').length > 160 ? 3 : 0;
      const hasPhotoScore = n.imageUrl ? 28 : -40;
      return (
        recencyScore +
        hasPhotoScore +
        (n.region === 'tanzania' ? 4 : n.region === 'africa' ? 3 : 1) +
        beatPriorityBonus +
        africaBonus +
        freshBeatBonus +
        richSummaryBonus +
        sameSourcePenalty +
        bbcPenalty
      );
    };
    return score(b) - score(a);
  });

  const cycleStartMs = getAiNewsCycleStartMs(nowMs);
  const isFreshItem = (candidate: AutopublishNewsItem) => {
    if (!isItemInActiveCycle(candidate, cycleStartMs)) return false;
    if (isDisallowedNonFootballSport(candidate.title, candidate.summary || '', candidate.source)) {
      return false;
    }
    if (candidate.beat === 'Michezo') {
      if (footballQuotaRemaining <= 0) return false;
      if (
        NON_FOOTBALL_SPORT_RE.test(`${candidate.title} ${candidate.summary}`) ||
        !FOOTBALL_ONLY_RE.test(`${candidate.title} ${candidate.summary} ${candidate.source}`)
      ) {
        return false;
      }
    }
    const canon = canonicalizeUrl(candidate.link);
    if (excludeUrls.has(canon)) return false;
    const imgKey = canonicalizeImageUrl(candidate.imageUrl);
    if (imgKey && excludeImageUrls?.has(imgKey)) return false;
    const ledgerId = buildArticleLedgerId(candidate, targetBoard);
    if (localLedger.has(ledgerId)) return false;
    if (dedupeIndex) {
      if (dedupeIndex.isDuplicate(candidate.title)) return false;
    } else if (excludeTitles.some((existing) => areHeadlinesDuplicate(existing, candidate.title))) {
      return false;
    }
    return true;
  };

  // Prefer fresh items WITH a real event photo and an unused beat first
  for (const candidate of rankedCandidates) {
    if (!candidate.imageUrl) continue;
    if (excludeBeats && excludeBeats.has(candidate.beat)) continue;
    if (!isFreshItem(candidate)) continue;
    return { item: candidate, articleLedgerId: buildArticleLedgerId(candidate, targetBoard) };
  }

  // Fallback: fresh items WITH a real photo across any beat
  for (const candidate of rankedCandidates) {
    if (!candidate.imageUrl) continue;
    if (!isFreshItem(candidate)) continue;
    return { item: candidate, articleLedgerId: buildArticleLedgerId(candidate, targetBoard) };
  }

  // Strictly require a real photo so AI never writes image-less Kijiweni/Makala posts into Firestore
  return null;
}

async function publishBoardItem(params: {
  user: User;
  authorDisplayName: string;
  targetBoard: 'Kijiweni' | 'Makala';
  chosenItem: AutopublishNewsItem;
  articleLedgerId: string;
  slotLedgerId?: string;
  dayKey: string;
  isManual: boolean;
}): Promise<AutopublishRunResult> {
  const {
    user,
    authorDisplayName,
    targetBoard,
    chosenItem,
    articleLedgerId,
    slotLedgerId,
    dayKey,
    isManual,
  } = params;

  const publishedAtMsRaw = Date.parse(chosenItem.publishedAt || '');
  const newsPublishedAtMs =
    Number.isFinite(publishedAtMsRaw) && publishedAtMsRaw > 0
      ? Math.min(publishedAtMsRaw, Date.now())
      : Date.now();
  const cycleDayKey = getAiNewsCycleDayKey();
  const resolvedAuthor = (chosenItem.author || chosenItem.source || 'Mhariri wa Habari').trim();

  try {
    if (targetBoard === 'Kijiweni') {
      if (!chosenItem.imageUrl) {
        markLocalLedgerEntries([articleLedgerId]);
        return {
          status: 'skipped',
          board: 'Kijiweni',
          reason: 'Habari hii haina picha halali.',
        };
      }
      const [cloudinaryPhotoUrl, draft] = await Promise.all([
        mirrorRemoteNewsImageToCloudinary(chosenItem.imageUrl),
        composeKijiweniNewsDraft(user, chosenItem),
      ]);
      if (!cloudinaryPhotoUrl) {
        const prevFails = failedCloudinaryAttempts.get(articleLedgerId) || 0;
        failedCloudinaryAttempts.set(articleLedgerId, prevFails + 1);
        if (prevFails >= 1) {
          markLocalLedgerEntries([articleLedgerId]);
        }
        return {
          status: 'skipped',
          board: 'Kijiweni',
          reason: 'Picha imeshindwa kuhifadhiwa Cloudinary.',
        };
      }

      const topicId = await publishAutopilotTopicAtomic({
        user,
        displayName: authorDisplayName,
        input: {
          title: draft.title,
          body: draft.body,
          category: 'Kijiweni',
          tags: draft.tags,
          coverImage: cloudinaryPhotoUrl,
          images: [cloudinaryPhotoUrl],
          isAiNews: true,
          newsCategory: chosenItem.beat,
          newsSource: chosenItem.source,
          newsAuthor: resolvedAuthor,
          newsPublishedAtMs,
          ...(draft.newsOriginalTitle ? { newsOriginalTitle: draft.newsOriginalTitle } : {}),
          ...(draft.newsOriginalBody ? { newsOriginalBody: draft.newsOriginalBody } : {}),
          aiCycleDayKey: cycleDayKey,
          references: [{ label: chosenItem.source, url: chosenItem.link }],
        },
        deterministicId: `${articleLedgerId}_${dayKey.replace(/-/g, '')}`,
        articleLedgerId,
        slotLedgerId,
        dayKey,
        sourceUrl: chosenItem.link,
        suppressErrorLog: !isManual,
        ignoreQuotaCooldown: isManual,
      });

      markLocalLedgerEntries([articleLedgerId, slotLedgerId]);
      markLocalTitleHistory([chosenItem.title, draft.title, draft.newsOriginalTitle]);
      markLocalImageHistory([chosenItem.imageUrl, cloudinaryPhotoUrl]);
      incrementLocalDailyBoardCount(dayKey, 'Kijiweni');
      setLastPublishedSource(chosenItem.source);

      return {
        status: 'published',
        board: 'Kijiweni',
        topicId,
        title: draft.title,
        hasImage: true,
      };
    }

    const [cloudinaryPhotoUrl, makalaDraft] = await Promise.all([
      chosenItem.imageUrl
        ? mirrorRemoteNewsImageToCloudinary(chosenItem.imageUrl)
        : Promise.resolve(''),
      composeMakalaArticleDraft(user, chosenItem),
    ]);
    const verifiedPhotoUrl = cloudinaryPhotoUrl;
    const makalaCover = pickMakalaCoverForSection(makalaDraft.section, verifiedPhotoUrl);

    const topicId = await publishAutopilotTopicAtomic({
      user,
      displayName: authorDisplayName,
      input: {
        title: makalaDraft.title,
        body: makalaDraft.body,
        category: 'Makala',
        tags: makalaDraft.tags,
        coverImage: makalaCover,
        isAiNews: true,
        newsCategory: chosenItem.beat,
        newsSource: chosenItem.source,
        newsAuthor: resolvedAuthor,
        newsPublishedAtMs,
        aiCycleDayKey: cycleDayKey,
        references: [{ label: chosenItem.source, url: chosenItem.link }],
      },
      deterministicId: `${articleLedgerId}_${dayKey.replace(/-/g, '')}`,
      articleLedgerId,
      slotLedgerId,
      dayKey,
      sourceUrl: chosenItem.link,
      suppressErrorLog: !isManual,
      ignoreQuotaCooldown: isManual,
    });

    markLocalLedgerEntries([articleLedgerId, slotLedgerId]);
    markLocalTitleHistory([chosenItem.title, makalaDraft.title]);
    incrementLocalDailyBoardCount(dayKey, 'Makala');
    setLastPublishedSource(chosenItem.source);

    return {
      status: 'published',
      board: 'Makala',
      topicId,
      title: makalaDraft.title,
      hasImage: Boolean(verifiedPhotoUrl),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg === 'AUTOPUBLISH_ALREADY_EXISTS' ||
      msg === 'AUTOPUBLISH_SLOT_CLAIMED' ||
      msg === 'AUTOPUBLISH_QUOTA_COOLDOWN'
    ) {
      if (msg === 'AUTOPUBLISH_ALREADY_EXISTS') {
        markLocalLedgerEntries([articleLedgerId]);
        markLocalTitleHistory([chosenItem.title]);
      } else if (msg === 'AUTOPUBLISH_SLOT_CLAIMED') {
        markLocalLedgerEntries([slotLedgerId]);
      }
      return {
        status: 'skipped',
        board: targetBoard,
        reason: 'Habari au ratiba ya kipindi hiki tayari imeshachapishwa.',
      };
    }
    if (!isManual) {
      return { status: 'skipped', board: targetBoard, reason: msg };
    }
    return { status: 'error', board: targetBoard, reason: msg };
  }
}

const SHARED_DEDUPE_META_TTL_MS = 3 * 60 * 1000;
let sharedDedupeMetaCache: {
  dayKey: string;
  ts: number;
  items: Awaited<ReturnType<typeof fetchActiveKijiweniTopicsMetaForDedupe>>;
} | null = null;

export async function runAutopublishCycle(params: {
  user: User;
  authorDisplayName: string;
  settings: AiAutopilotSettings;
  existingTopics?: Topic[];
  isAdmin?: boolean;
  isSuspended?: boolean;
  isBanned?: boolean;
  manualBoard?: 'Kijiweni' | 'Makala';
  batchCount?: number;
}): Promise<AutopublishRunResult> {
  const {
    user,
    authorDisplayName,
    settings,
    existingTopics = [],
    isAdmin = false,
    isSuspended = false,
    isBanned = false,
    manualBoard,
    batchCount,
  } = params;

  const isManual = Boolean(manualBoard);
  if (!user || isSuspended || isBanned) {
    return { status: 'skipped', reason: 'Akaunti hairuhusiwi kuchapisha sasa.' };
  }

  // Only Platform Owner (Admin) or dedicated AI News Assistant can publish to Firestore + Cloudinary
  if (!isAdmin && !isAiNewsAssistantEmail(user.email)) {
    return {
      status: 'skipped',
      reason: 'Kipengele cha AI auto-publish kinatumika na mmiliki au msaidizi rasmi pekee.',
    };
  }

  if (!isManual) {
    const spinActive = settings.alwaysSpinningRefresh !== false;
    if (!spinActive && typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return { status: 'skipped', reason: 'Programu imefichwa kwa sasa.' };
    }
    if (isFirestoreQuotaCooldownActive()) {
      return { status: 'skipped', reason: 'Kikomo cha hifadhidata kinapumzika kwa muda.' };
    }
    // alwaysSpinningRefresh === false is the authoritative stop switch; also respect blocked UIDs
    if (!spinActive) {
      return { status: 'skipped', reason: 'Mzunguko wa 24/7 umesimamishwa na mmiliki.' };
    }
    if (settings.blockedUids.includes(user.uid)) {
      return { status: 'skipped', reason: 'Akaunti hii imezuiwa kwenye auto-post.' };
    }
  }

  const cycleDayKey = getAiNewsCycleDayKey();
  const { minuteOfDay } = getEatDayKey();
  const localLedger = readLocalLedgerSet();
  const dueBoards: Array<{ board: 'Kijiweni' | 'Makala'; slotLedgerId?: string; count: number }> = [];

  if (manualBoard) {
    dueBoards.push({
      board: manualBoard,
      slotLedgerId: undefined,
      count: Math.max(1, Math.min(20, batchCount ?? (manualBoard === 'Kijiweni' ? 15 : 1))),
    });
  } else {
    const isHiddenBg = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const rawCap = Number(settings.maxKijiweniPerDay || 1200);
    const kijiweniMaxPerDay =
      settings.alwaysSpinningRefresh !== false && rawCap <= 800
        ? 1200
        : Math.max(20, Math.min(2000, rawCap));
    const kijiweniPausedBySpin = settings.alwaysSpinningRefresh === false;

    if (!kijiweniPausedBySpin) {
      const elapsed = Date.now() - getLocalLastAttemptMs('Kijiweni');
      const existingKijiweniToday = existingTopics.filter(
        (t) =>
          (t.isAiNews || Boolean(t.newsSource)) &&
          t.category === 'Kijiweni' &&
          t.aiCycleDayKey === cycleDayKey
      ).length;
      const todayCount = Math.max(
        getLocalDailyBoardCount(cycleDayKey, 'Kijiweni'),
        existingKijiweniToday
      );
      const configuredSec =
        typeof settings.intervalSeconds === 'number' &&
        Number.isFinite(settings.intervalSeconds) &&
        settings.intervalSeconds > 0
          ? Math.max(8, settings.intervalSeconds)
          : (settings.intervalMinutes || 1) <= 1
            ? 10
            : settings.intervalMinutes * 60;
      const minGapMs = isHiddenBg
        ? Math.max(35 * 1000, configuredSec * 1000)
        : Math.max(8 * 1000, configuredSec * 1000 - 1500);
      if (elapsed >= minGapMs && todayCount < kijiweniMaxPerDay) {
        const remaining = kijiweniMaxPerDay - todayCount;
        const configuredBatch = Math.max(1, Math.min(20, settings.kijiweniBatchSize ?? 15));
        const defaultBatch = isHiddenBg ? Math.min(5, configuredBatch) : configuredBatch;
        const desired = Math.min(remaining, Math.max(1, Math.min(20, batchCount ?? defaultBatch)));
        dueBoards.push({ board: 'Kijiweni', slotLedgerId: undefined, count: desired });
      }
    }

    if (settings.enabled && settings.makalaEnabled && settings.maxMakalaPerDay > 0) {
      const makalaIntervalMin = Math.max(15, settings.makalaIntervalMinutes || 360);
      const elapsed = Date.now() - getLocalLastAttemptMs('Makala');
      const todayCount = getLocalDailyBoardCount(cycleDayKey, 'Makala');
      const slotIndex = Math.floor(minuteOfDay / makalaIntervalMin);
      const candidateSlotId = `slot_mk_${cycleDayKey}_${slotIndex}`;
      if (
        elapsed >= Math.max(0, makalaIntervalMin * 60 * 1000 - 3000) &&
        todayCount < settings.maxMakalaPerDay &&
        !localLedger.has(candidateSlotId)
      ) {
        dueBoards.push({ board: 'Makala', slotLedgerId: candidateSlotId, count: 1 });
      }
    }
  }

  if (dueBoards.length === 0) {
    return { status: 'skipped', reason: 'Hakuna ratiba iliyofika bado.' };
  }

  dueBoards.forEach((b) => setLocalLastAttemptMs(b.board));

  let didForcePaginatedFeed = isManual;
  let newsItems = await fetchLiveAutopublishNews(isManual, isManual);
  if (newsItems.length === 0 && !didForcePaginatedFeed) {
    didForcePaginatedFeed = true;
    newsItems = await fetchLiveAutopublishNews(true, true);
  }
  if (newsItems.length === 0) {
    setLocalLastAttemptMs('Kijiweni', Date.now() - 45_000);
    return { status: 'error', reason: 'Habari mpya hazikupatikana kwa sasa.' };
  }

  // Deduplicate strictly against loaded Firestore topics + shared Firestore active metadata + persistent local title/URL/image history
  const usedUrlsThisCycle = new Set<string>();
  const usedImagesThisCycle = new Set<string>(readLocalImageHistory());
  const usedTitlesThisCycle: string[] = [...readLocalTitleHistory()];
  const dedupeIndex = createHeadlineDedupeIndex(1800);
  for (const existingTitle of usedTitlesThisCycle) {
    dedupeIndex.add(existingTitle);
  }
  const absorbDedupeTopic = (t: {
    id: string;
    title?: string;
    newsOriginalTitle?: string;
    body?: string;
    coverImage?: string;
    images?: string[];
    references?: Array<{ url?: string }>;
    isAiNews?: boolean;
    newsSource?: string;
  }) => {
    const recoveredLedgerId = t.id.replace(/_\d{8}$/, '');
    if (recoveredLedgerId.startsWith('ap_') || recoveredLedgerId.startsWith('art_')) {
      localLedger.add(recoveredLedgerId);
    }
    if (!t.isAiNews && !t.newsSource) return;
    for (const u of extractUrlsFromText(t.body || '')) {
      usedUrlsThisCycle.add(u);
    }
    for (const ref of t.references || []) {
      if (ref?.url) usedUrlsThisCycle.add(canonicalizeUrl(ref.url));
    }
    const coverKey = canonicalizeImageUrl(t.coverImage);
    if (coverKey) usedImagesThisCycle.add(coverKey);
    for (const img of t.images || []) {
      const k = canonicalizeImageUrl(img);
      if (k) usedImagesThisCycle.add(k);
    }
    if (t.title) {
      usedTitlesThisCycle.push(t.title);
      dedupeIndex.add(t.title);
    }
    if (t.newsOriginalTitle) {
      usedTitlesThisCycle.push(t.newsOriginalTitle);
      dedupeIndex.add(t.newsOriginalTitle);
    }
  };

  for (const t of existingTopics) {
    absorbDedupeTopic(t);
  }
  const nowDedupeMs = Date.now();
  const needsSharedDbRefresh =
    !sharedDedupeMetaCache ||
    sharedDedupeMetaCache.dayKey !== cycleDayKey ||
    nowDedupeMs - sharedDedupeMetaCache.ts >= SHARED_DEDUPE_META_TTL_MS;
  if (needsSharedDbRefresh) {
    const sharedDbMeta = await fetchActiveKijiweniTopicsMetaForDedupe(1350);
    if (sharedDbMeta.length > 0) {
      sharedDedupeMetaCache = { dayKey: cycleDayKey, ts: nowDedupeMs, items: sharedDbMeta };
    }
  }
  if (sharedDedupeMetaCache && sharedDedupeMetaCache.dayKey === cycleDayKey) {
    for (const meta of sharedDedupeMetaCache.items) {
      absorbDedupeTopic(meta);
    }
  }

  const runResults: AutopublishRunResult[] = [];
  const usedBeatsThisCycle = new Set<string>();
  const PUBLISH_WAVE_CONCURRENCY = 5;
  let footballPickedThisRun = 0;

  for (const target of dueBoards) {
    let publishedForTarget = 0;
    let attempts = 0;
    const maxAttempts = target.count * 4 + 12;
    while (publishedForTarget < target.count && attempts < maxAttempts) {
      const waveSize = Math.min(
        PUBLISH_WAVE_CONCURRENCY,
        target.count - publishedForTarget,
        maxAttempts - attempts
      );
      const wave: Array<{ item: AutopublishNewsItem; articleLedgerId: string }> = [];
      for (let w = 0; w < waveSize; w += 1) {
        attempts += 1;
        // Max 1 football post per wave so Sports never crowds out priority beats
        const picked = pickFreshCandidate(
          newsItems,
          target.board,
          localLedger,
          usedUrlsThisCycle,
          usedTitlesThisCycle,
          target.board === 'Kijiweni' ? usedBeatsThisCycle : undefined,
          dedupeIndex,
          usedImagesThisCycle,
          footballPickedThisRun < 1 ? 1 : 0
        );
        if (!picked) break;
        usedUrlsThisCycle.add(canonicalizeUrl(picked.item.link));
        const pickedImgKey = canonicalizeImageUrl(picked.item.imageUrl);
        if (pickedImgKey) usedImagesThisCycle.add(pickedImgKey);
        usedTitlesThisCycle.push(picked.item.title);
        dedupeIndex.add(picked.item.title);
        usedBeatsThisCycle.add(picked.item.beat);
        if (picked.item.beat === 'Michezo') footballPickedThisRun += 1;
        wave.push(picked);
      }

      if (wave.length === 0) {
        if (!didForcePaginatedFeed) {
          didForcePaginatedFeed = true;
          const refreshedItems = await fetchLiveAutopublishNews(true, true);
          if (refreshedItems.length > 0) {
            newsItems = refreshedItems;
            continue;
          }
        }
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.removeItem(NEWS_CACHE_KEY);
          } catch {
            // ignore storage errors
          }
        }
        if (publishedForTarget === 0 && runResults.length === 0) {
          setLocalLastAttemptMs(target.board, Date.now() - 4_000);
          runResults.push({
            status: 'skipped',
            board: target.board,
            reason: 'Habari zote za sasa tayari zimeshachapishwa.',
          });
        }
        break;
      }

      const settled = await Promise.all(
        wave.map((picked, idx) =>
          publishBoardItem({
            user,
            authorDisplayName,
            targetBoard: target.board,
            chosenItem: picked.item,
            articleLedgerId: picked.articleLedgerId,
            slotLedgerId:
              idx === wave.length - 1 && publishedForTarget + wave.length >= target.count
                ? target.slotLedgerId
                : undefined,
            dayKey: cycleDayKey,
            isManual,
          })
        )
      );

      for (const res of settled) {
        if (res.status === 'published') {
          publishedForTarget += 1;
          if (res.title) {
            usedTitlesThisCycle.push(res.title);
            dedupeIndex.add(res.title);
          }
          runResults.push(res);
        } else if (res.status === 'error') {
          runResults.push(res);
        }
      }
      if (publishedForTarget > 0 && target.slotLedgerId) {
        markLocalLedgerEntries([target.slotLedgerId]);
      }
    }
  }

  const publishedResult = runResults.find((r) => r.status === 'published');
  if (publishedResult) {
    return { ...publishedResult, results: runResults };
  }
  const errResult = runResults.find((r) => r.status === 'error');
  if (errResult) {
    return { ...errResult, results: runResults };
  }
  return runResults[0] || { status: 'skipped', reason: 'Hakuna chapisho jipya kwa sasa.' };
}

/**
 * Converts live server/RSS news items into virtual Kijiweni Topic objects so readers
 * immediately see fresh Technology, Money Psychology, Ugunduzi, Siasa & Tanzania news
 * EVEN WHEN LOGGED OUT — with zero Firestore reads/writes and zero duplicates against Firestore topics.
 */
export function buildLiveNewsTopicsFromFeed(
  items: AutopublishNewsItem[],
  existingFirestoreTopics: Topic[] = [],
  maxItems = 1050,
  _viewerUid?: string | null
): Topic[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const existingUrls = new Set<string>();
  const existingImages = new Set<string>();
  const dedupeIndex = createHeadlineDedupeIndex();

  for (const t of existingFirestoreTopics) {
    if (!t.isAiNews && !t.newsSource) continue;
    for (const u of extractUrlsFromText(t.body || '')) {
      existingUrls.add(u);
    }
    for (const ref of t.references || []) {
      if (ref.url) existingUrls.add(canonicalizeUrl(ref.url));
    }
    const covKey = canonicalizeImageUrl(t.coverImage);
    if (covKey) existingImages.add(covKey);
    for (const im of t.images || []) {
      const k = canonicalizeImageUrl(im);
      if (k) existingImages.add(k);
    }
    if (t.title && t.title.trim().length >= 10) dedupeIndex.add(t.title.trim());
    if (t.newsOriginalTitle && t.newsOriginalTitle.trim().length >= 10) {
      dedupeIndex.add(t.newsOriginalTitle.trim());
    }
  }

  const nowMs = Date.now();
  const cycleDayKey = getAiNewsCycleDayKey(nowMs);
  const cycleStartMs = getAiNewsCycleStartMs(nowMs);
  const seenUrls = new Set<string>();
  const seenImages = new Set<string>();
  const result: Topic[] = [];

  // Prioritize newest items with real valid photos first across all priority beats
  const ranked = [...items]
    .filter(
      (it) =>
        isItemInActiveCycle(it, cycleStartMs) &&
        Boolean(normalizeImageCandidate(it.imageUrl)) &&
        !isDisallowedNonFootballSport(it.title, it.summary || '', it.source)
    )
    .sort((a, b) => {
      const ta = Date.parse(a.publishedAt || '') || 0;
      const tb = Date.parse(b.publishedAt || '') || 0;
      if (tb !== ta) return tb - ta;
      const aSports = a.beat === 'Michezo' ? 1 : 0;
      const bSports = b.beat === 'Michezo' ? 1 : 0;
      return aSports - bSports;
    });

  let tzSportsCount = 0;
  let intlSportsCount = 0;

  for (const item of ranked) {
    if (!item?.title || !item?.link) continue;
    const safeImg = normalizeImageCandidate(item.imageUrl);
    if (!safeImg) continue;
    const imgKey = canonicalizeImageUrl(safeImg);
    if (imgKey && (existingImages.has(imgKey) || seenImages.has(imgKey))) continue;
    if (item.beat === 'Michezo') {
      if (
        NON_FOOTBALL_SPORT_RE.test(`${item.title} ${item.summary || ''}`) ||
        !FOOTBALL_ONLY_RE.test(`${item.title} ${item.summary || ''} ${item.source}`)
      ) {
        continue;
      }
      if (item.region === 'tanzania') {
        if (tzSportsCount >= 16) continue;
      } else {
        if (intlSportsCount >= 16) continue;
      }
    }
    const canonUrl = canonicalizeUrl(item.link);
    if (existingUrls.has(canonUrl) || seenUrls.has(canonUrl)) continue;
    if (dedupeIndex.isDuplicate(item.title)) {
      continue;
    }

    const rawPubMs = Date.parse(item.publishedAt || '');
    const pubMs =
      Number.isFinite(rawPubMs) && rawPubMs > 0
        ? Math.min(rawPubMs, nowMs)
        : nowMs;
    if (pubMs < cycleStartMs) continue;

    seenUrls.add(canonUrl);
    if (imgKey) seenImages.add(imgKey);
    dedupeIndex.add(item.title);
    if (item.beat === 'Michezo') {
      if (item.region === 'tanzania') tzSportsCount += 1;
      else intlSportsCount += 1;
    }

    const cleanSummary = (item.summary || item.title)
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const bodyParts = [cleanSummary];
    if (!cleanSummary.includes(item.link)) {
      bodyParts.push('');
      bodyParts.push(`Chanzo: ${item.source} — ${item.link}`);
    }

    const topicId = buildLiveNewsTopicId(item.link || canonUrl, item.originalTitle || item.title);
    const tagSlug = item.beat.toLowerCase().replace(/\s+/g, '');

    const origBodyParts = item.originalTitle
      ? [
          (item.originalSummary || item.originalTitle)
            .replace(/\r\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim(),
          '',
          `Source: ${item.source} — ${item.link}`,
        ]
      : null;

    result.push({
      id: topicId,
      title: item.title.trim().slice(0, 260),
      body: bodyParts.join('\n'),
      ...(item.originalTitle
        ? {
            newsOriginalTitle: item.originalTitle.trim().slice(0, 260),
            newsOriginalBody: origBodyParts!.join('\n'),
          }
        : {}),
      category: 'Kijiweni',
      tags: Array.from(new Set([tagSlug, item.region])).slice(0, 4),
      authorId: 'malosha_live_wire',
      authorName: item.source || 'Malosha Wire',
      authorPhoto: '',
      status: 'open',
      acceptedReplyId: '',
      isPinned: false,
      isAiNews: true,
      newsCategory: item.beat,
      newsSource: item.source,
      newsAuthor: (item.author || item.source || '').trim(),
      newsPublishedAtMs: pubMs,
      aiCycleDayKey: cycleDayKey,
      references: [{ label: item.source, url: item.link }],
      ...(safeImg ? { coverImage: safeImg, images: [safeImg] } : {}),
      repliesCount: 0,
      upvotesCount: 0,
      sharesCount: 0,
      viewsCount: 0,
      createdAt: Timestamp.fromMillis(pubMs),
      updatedAt: Timestamp.fromMillis(pubMs),
      lastActivityAt: Timestamp.fromMillis(pubMs),
    });

    if (result.length >= maxItems) break;
  }

  return result;
}

