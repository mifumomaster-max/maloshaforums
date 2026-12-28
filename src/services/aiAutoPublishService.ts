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
import { publishAutopilotTopicAtomic } from './forumService';
import { getAiNewsCycleDayKey, getAiNewsCycleStartMs } from '../utils/kijiweniNewsPrefs';

export type NewsRegion = 'tanzania' | 'africa' | 'world';
export type NewsBeat =
  | 'Tanzania'
  | 'Elimu TZ'
  | 'Teknolojia'
  | 'Siasa'
  | 'Uchumi'
  | 'Money Psychology'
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

const NEWS_CACHE_KEY = 'malosha_ai_autonews_cache_v7';
const DAILY_POOL_STORAGE_PREFIX = 'malosha_daily_news_pool_v3:';
const URL_SW_TR_CACHE_KEY = 'malosha_ai_url_sw_tr_cache_v1';
const LOCAL_COOLDOWN_KEY = 'malosha_ai_autorun_cooldown_v2';

function isItemInActiveCycle(
  item: Pick<AutopublishNewsItem, 'publishedAt'>,
  cycleStartMs = getAiNewsCycleStartMs()
): boolean {
  if (!item?.publishedAt) return true;
  const pubMs = Date.parse(item.publishedAt);
  if (!Number.isFinite(pubMs) || pubMs <= 0) return true;
  return pubMs >= cycleStartMs;
}
const LOCAL_LEDGER_KEY = 'malosha_ai_local_ledger_v1';
const LOCAL_TITLE_HISTORY_KEY = 'malosha_ai_posted_titles_v1';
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
  const cache = readUrlSwCache();
  const working = applyCachedTranslationsToFeedItems(items);
  const targets = working
    .map((item, idx) => ({ item, idx }))
    .filter(({ item }) => {
      if (item.originalTitle) return false;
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
    .slice(0, 18);

  if (targets.length === 0) return working;

  const out = [...working];
  let cacheChanged = false;
  const batchSize = 6;
  for (let i = 0; i < targets.length; i += batchSize) {
    const batch = targets.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async ({ item, idx }) => {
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
            const canon = canonicalizeUrl(item.link || item.id);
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
          }
        } catch {
          // keep original item if translation engine temporarily unavailable
        }
      })
    );
  }
  if (cacheChanged) writeUrlSwCache(cache);
  return out;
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

function stripHtmlSummary(input: string, maxLen = 4800): string {
  const text = (input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<\/(?:p|div|li|br|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return lastStop > maxLen * 0.55 ? cut.slice(0, lastStop + 1).trim() : `${cut.trim()}…`;
}

function normalizeImageCandidate(raw?: string): string {
  const upgraded = upgradeNewsImageToHd(raw);
  if (!upgraded || !upgraded.startsWith('https://') || upgraded.length > 1500) return '';
  if (/(bbci\.co\.uk\/news\/special\/|tw_fallback|brand[-_]?logo)/i.test(upgraded)) {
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
      .filter((it) => it.title.length >= 10 && it.link.startsWith('http') && isItemInActiveCycle(it));
  } catch {
    return [];
  }
}

export function readCachedLiveAutopublishNews(): AutopublishNewsItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(NEWS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as { expiresAt?: number; items?: AutopublishNewsItem[] };
    const cycleStartMs = getAiNewsCycleStartMs();
    if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
      const freshOnly = parsed.items.filter((it) => isItemInActiveCycle(it, cycleStartMs));
      return applyCachedTranslationsToFeedItems(freshOnly);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export async function fetchLiveAutopublishNews(forceRefresh = false): Promise<AutopublishNewsItem[]> {
  const cycleStartMs = getAiNewsCycleStartMs();
  if (!forceRefresh && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(NEWS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { expiresAt: number; items: AutopublishNewsItem[] };
        const freshCached = Array.isArray(parsed?.items)
          ? parsed.items.filter((it) => isItemInActiveCycle(it, cycleStartMs))
          : [];
        if (parsed && Date.now() < parsed.expiresAt && freshCached.length > 0) {
          const applied = applyCachedTranslationsToFeedItems(freshCached);
          const hasUntranslated = applied.some(
            (it) =>
              !it.originalTitle &&
              isLikelyEnglishNewsItem({
                id: it.id,
                title: it.title,
                summary: it.summary,
                link: it.link,
                source: it.source,
                category: 'world',
                publishedAt: it.publishedAt,
              })
          );
          if (!hasUntranslated) {
            return applied;
          }
          const translatedCached = await preTranslateEnglishFeedItemsClient(applied);
          window.localStorage.setItem(
            NEWS_CACHE_KEY,
            JSON.stringify({ expiresAt: parsed.expiresAt, items: translatedCached })
          );
          return translatedCached;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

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
          items = parsed.items;
        }
      }
    } catch {
      // fall through to browser RSS fallback immediately
    }
  }

  if (items.length === 0) {
    const specs: Array<{ url: string; source: string; region: NewsRegion; beat: NewsBeat; limit: number }> = [
      // Tanzania & East Africa (Local TV, Newspapers, Swahili Global Desks + Bing News TZ)
      { url: 'https://feeds.bbci.co.uk/swahili/rss.xml', source: 'BBC Swahili', region: 'tanzania', beat: 'Tanzania', limit: 30 },
      { url: 'https://www.voaswahili.com/api/', source: 'VOA Swahili', region: 'tanzania', beat: 'Tanzania', limit: 20 },
      { url: 'https://www.rfi.fr/sw/rss', source: 'RFI Kiswahili', region: 'tanzania', beat: 'Tanzania', limit: 20 },
      { url: 'https://www.itv.co.tz/rss.xml', source: 'ITV Tanzania', region: 'tanzania', beat: 'Tanzania', limit: 18 },
      { url: 'https://habarileo.co.tz/feed/', source: 'HabariLeo', region: 'tanzania', beat: 'Siasa', limit: 18 },
      { url: 'https://www.eatv.tv/rss.xml', source: 'EATV Tanzania', region: 'tanzania', beat: 'Jamii', limit: 18 },
      { url: 'https://globalpublishers.co.tz/feed/', source: 'Global Publishers', region: 'tanzania', beat: 'Tanzania', limit: 18 },
      { url: 'https://issamichuzi.blogspot.com/feeds/posts/default?alt=rss', source: 'Michuzi Blog', region: 'tanzania', beat: 'Tanzania', limit: 20 },
      { url: 'https://dailynews.co.tz/feed/', source: 'Daily News TZ', region: 'tanzania', beat: 'Tanzania', limit: 18 },
      { url: 'https://allafrica.com/tools/headlines/rdf/tanzania/headlines.rdf', source: 'AllAfrica TZ', region: 'tanzania', beat: 'Tanzania', limit: 25 },
      { url: 'https://www.bing.com/news/search?q=Tanzania+habari+leo&format=rss&qft=interval%3d%227%22', source: 'Habari Tanzania', region: 'tanzania', beat: 'Tanzania', limit: 20 },
      { url: 'https://www.bing.com/news/search?q=Tanzania+walimu+OR+elimu+OR+NECTA+OR+TAMISEMI&format=rss&qft=interval%3d%227%22', source: 'Elimu TZ', region: 'tanzania', beat: 'Elimu TZ', limit: 20 },
      // Michezo Tanzania Kwanza & Kimataifa
      { url: 'https://www.salehjembe.co.tz/feed/', source: 'Saleh Jembe', region: 'tanzania', beat: 'Michezo', limit: 25 },
      { url: 'https://allafrica.com/tools/headlines/rdf/sport/headlines.rdf', source: 'AllAfrica Sport', region: 'africa', beat: 'Michezo', limit: 25 },
      { url: 'https://www.bing.com/news/search?q=Simba+Yanga+Taifa+Stars+Tanzania&format=rss&qft=interval%3d%227%22', source: 'Michezo TZ', region: 'tanzania', beat: 'Michezo', limit: 20 },
      { url: 'https://feeds.bbci.co.uk/sport/rss.xml', source: 'BBC Sport', region: 'world', beat: 'Michezo', limit: 40 },
      { url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', source: 'BBC Football', region: 'world', beat: 'Michezo', limit: 40 },
      { url: 'https://www.skysports.com/rss/12040', source: 'Sky Sports', region: 'world', beat: 'Michezo', limit: 20 },
      { url: 'https://sports.yahoo.com/rss/', source: 'Yahoo Sports', region: 'world', beat: 'Michezo', limit: 35 },
      // Afrika & Siasa Pote Duniani
      { url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', source: 'BBC Africa', region: 'africa', beat: 'Siasa', limit: 25 },
      { url: 'https://www.africanews.com/feed/', source: 'Africanews', region: 'africa', beat: 'Dunia', limit: 30 },
      { url: 'https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf', source: 'AllAfrica', region: 'africa', beat: 'Siasa', limit: 25 },
      { url: 'https://www.france24.com/en/africa/rss', source: 'France 24 Africa', region: 'africa', beat: 'Siasa', limit: 20 },
      { url: 'https://www.france24.com/en/rss', source: 'France 24', region: 'world', beat: 'Siasa', limit: 20 },
      // Teknolojia & AI
      { url: 'https://techcrunch.com/feed/', source: 'TechCrunch', region: 'world', beat: 'Teknolojia', limit: 20 },
      { url: 'https://www.theverge.com/rss/index.xml', source: 'The Verge', region: 'world', beat: 'Teknolojia', limit: 20 },
      { url: 'https://www.wired.com/feed/rss', source: 'WIRED', region: 'world', beat: 'Teknolojia', limit: 30 },
      { url: 'https://9to5mac.com/feed/', source: '9to5Mac', region: 'world', beat: 'Teknolojia', limit: 40 },
      { url: 'https://www.androidauthority.com/feed/', source: 'Android Authority', region: 'world', beat: 'Teknolojia', limit: 40 },
      { url: 'https://www.techradar.com/feeds/articletype/news', source: 'TechRadar', region: 'world', beat: 'Teknolojia', limit: 30 },
      { url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', source: 'BBC Tech', region: 'world', beat: 'Teknolojia', limit: 20 },
      // Money Psychology & Behavioral Finance
      { url: 'https://collabfund.com/blog/feed/', source: 'Collaborative Fund', region: 'world', beat: 'Money Psychology', limit: 12 },
      { url: 'https://awealthofcommonsense.com/feed/', source: 'A Wealth of Common Sense', region: 'world', beat: 'Money Psychology', limit: 12 },
      // Ugunduzi & Sayansi
      { url: 'https://www.sciencedaily.com/rss/all.xml', source: 'ScienceDaily', region: 'world', beat: 'Ugunduzi', limit: 35 },
      { url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', source: 'BBC Science', region: 'world', beat: 'Ugunduzi', limit: 30 },
      { url: 'https://www.space.com/feeds/all', source: 'Space.com', region: 'world', beat: 'Ugunduzi', limit: 30 },
      { url: 'https://www.livescience.com/feeds/all', source: 'LiveScience', region: 'world', beat: 'Ugunduzi', limit: 30 },
      // Uchumi & Dunia
      { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business', region: 'world', beat: 'Uchumi', limit: 30 },
      { url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', source: 'CNBC Economy', region: 'world', beat: 'Uchumi', limit: 25 },
      { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World', region: 'world', beat: 'Dunia', limit: 25 },
      { url: 'https://www.aljazeera.com/xml/rss/all.xml', source: 'Al Jazeera', region: 'world', beat: 'Dunia', limit: 25 },
      { url: 'https://www.cbsnews.com/latest/rss/world', source: 'CBS World', region: 'world', beat: 'Dunia', limit: 25 },
    ];

    // Faster concurrent batches (6 feeds per batch, 80ms stagger)
    const settled: AutopublishNewsItem[][] = [];
    for (let i = 0; i < specs.length; i += 6) {
      if (i > 0) {
        await new Promise((r) => setTimeout(r, 80));
      }
      const chunk = specs.slice(i, i + 6);
      const batchRes = await Promise.all(
        chunk.map((s) => fetchRssFeedBrowserFallback(s.url, s.source, s.region, s.beat, s.limit))
      );
      settled.push(...batchRes);
    }

    const tzEduTopicRe =
      /\b(walimu|mwalimu|ufundishaji|elimu|shule|chuo\s+kikuu|vyuo\s+vikuu|wanafunzi|mwanafunzi|tamisemi|necta|heslb|tcu|nactvet|cwt|tume\s+ya\s+utumishi\s+wa\s+walimu|wizara\s+ya\s+elimu|matokeo\s+ya\s+kidato|kidato\s+cha|darasa\s+la|mtihani\s+wa\s+taifa|mikopo\s+ya\s+wanafunzi|ajira\s+za\s+walimu|uhamisho\s+wa\s+walimu|maslahi\s+ya\s+walimu|posho\s+za\s+walimu|bodi\s+ya\s+mikopo|teacher|teachers|education|school|schools|university|universities|students|syllabus|curriculum|exam\s+results)\b/i;
    const tzPlaceRe =
      /\b(tanzania|tanzanian|tz|zanzibar|pemba|unguja|dodoma|dar\s+es\s+salaam|arusha|mwanza|mbeya|tanga|morogoro|iringa|kilimanjaro|kagera|mara|pwani|ruvuma|shinyanga|singida|tabora|katavi|kigoma|lindi|manyara|mtwara|njombe|rukwa|simiyu|songwe|geita|tamisemi|necta|heslb|tcu|nactvet|cwt|mkenda|mchengerwa|wizara\s+ya\s+elimu|ajira\s+portal)\b/i;
    const foreignEduRejectRe =
      /\b(kenya|kenyan|uganda|ugandan|rwanda|rwandan|burundi|nigeria|nigerian|ghana|ghanaian|south\s+africa|zimbabwe|zambia|malawi|ethiopia|somalia|knec|kcse|kcpe|helb|knut|kuppet|tsc\s+kenya|india|indian|pakistan|australia|canada|united\s+states|u\.s\.|trump|biden|united\s+kingdom|uk\s+schools|ofsted|england|scotland|wales)\b/i;

    const isTzEduMatch = (it: AutopublishNewsItem): boolean => {
      const blob = `${it.title} ${it.summary} ${it.source}`;
      if (!tzEduTopicRe.test(blob)) return false;
      const hasTzMention = tzPlaceRe.test(blob);
      if (foreignEduRejectRe.test(blob) && !hasTzMention) return false;
      return hasTzMention || it.region === 'tanzania';
    };

    const seen = new Set<string>();
    const seenHeadlines: string[] = [];
    const maxLen = Math.max(...settled.map((b) => b.length), 0);
    for (let i = 0; i < maxLen; i += 1) {
      for (const batch of settled) {
        let it = batch[i];
        if (!it) continue;
        if (it.beat === 'Elimu TZ' && !isTzEduMatch(it)) continue;
        if (it.beat === 'Tanzania' && isTzEduMatch(it)) {
          it = { ...it, beat: 'Elimu TZ', region: 'tanzania' };
        }
        const canon = canonicalizeUrl(it.link);
        if (seen.has(canon)) continue;
        if (seenHeadlines.some((t) => areHeadlinesDuplicate(t, it.title))) continue;
        seen.add(canon);
        seenHeadlines.push(it.title);
        items.push(it);
      }
    }
  }

  if (items.length > 0) {
    items = items
      .filter((it) => isItemInActiveCycle(it, cycleStartMs))
      .sort((a, b) => {
        const ta = Date.parse(a.publishedAt || '') || 0;
        const tb = Date.parse(b.publishedAt || '') || 0;
        return tb - ta;
      });
    items = await preTranslateEnglishFeedItemsClient(items);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          NEWS_CACHE_KEY,
          JSON.stringify({ expiresAt: Date.now() + 25 * 1000, items })
        );
      } catch {
        // ignore storage quota
      }
    }
  }

  return items;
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
          k === 'malosha_ai_autonews_cache_v6')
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
    return applyCachedTranslationsToFeedItems(parsed.filter((it) => isItemInActiveCycle(it, cycleStartMs)));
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
  const existingTitles: string[] = [];
  for (const ex of existingPool) {
    if (!isItemInActiveCycle(ex, cycleStartMs)) continue;
    const canon = canonicalizeUrl(ex.link || ex.id);
    if (canon) existingUrls.add(canon);
    if (ex.title) existingTitles.push(ex.title);
    if (ex.originalTitle) existingTitles.push(ex.originalTitle);
  }

  const existingByUrl = new Map<string, AutopublishNewsItem>();
  for (const ex of existingPool) {
    if (!isItemInActiveCycle(ex, cycleStartMs)) continue;
    const canon = canonicalizeUrl(ex.link || ex.id);
    if (canon) existingByUrl.set(canon, ex);
  }

  const addedItems: AutopublishNewsItem[] = [];
  for (const item of incomingItems || []) {
    if (!item?.title || !item?.link) continue;
    if (!isItemInActiveCycle(item, cycleStartMs)) continue;
    const canon = canonicalizeUrl(item.link || item.id);
    if (canon && existingByUrl.has(canon)) {
      const prev = existingByUrl.get(canon)!;
      if ((!prev.imageUrl && item.imageUrl) || (item.originalTitle && !prev.originalTitle)) {
        existingByUrl.set(canon, {
          ...prev,
          ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
          ...(item.originalTitle
            ? {
                title: item.title,
                summary: item.summary || prev.summary,
                originalTitle: item.originalTitle,
                originalSummary: item.originalSummary || prev.originalSummary,
              }
            : {}),
        });
      }
      continue;
    }
    if (canon && existingUrls.has(canon)) continue;
    const candidateTitle = item.originalTitle || item.title;
    if (
      existingTitles.some(
        (et) => areHeadlinesDuplicate(et, item.title) || areHeadlinesDuplicate(et, candidateTitle)
      )
    ) {
      continue;
    }
    if (canon) {
      existingUrls.add(canon);
      existingByUrl.set(canon, item);
    }
    existingTitles.push(item.title);
    if (item.originalTitle) existingTitles.push(item.originalTitle);
    addedItems.push(item);
  }

  const mergedPool = Array.from(existingByUrl.values())
    .sort((a, b) => {
      const ta = Date.parse(a.publishedAt || '') || 0;
      const tb = Date.parse(b.publishedAt || '') || 0;
      return tb - ta;
    })
    .slice(0, maxPoolSize);

  if (typeof window !== 'undefined') {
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
    window.localStorage.setItem(LOCAL_LEDGER_KEY, JSON.stringify(current.slice(-500)));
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
    window.localStorage.setItem(LOCAL_TITLE_HISTORY_KEY, JSON.stringify(current.slice(-500)));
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
    6500
  );
  let ct = resp.headers.get('content-type') || '';
  let raw = await resp.text();
  if (!isFirebaseHostingDomain() && (resp.status === 404 || isHtmlSpaPayload(raw, ct))) {
    resp = await fetchWithTimeout(
      `${MALOSHA_AI_WORKER_URL}/`,
      { method: 'POST', headers, body: JSON.stringify(payload) },
      6500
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
      return 'Jamii';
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
  const promptQuestionByBeat: Record<NewsBeat, string> = {
    Tanzania: 'Je, una mtazamo gani juu ya tukio hili la ndani na hatua zinazofaa?',
    'Elimu TZ': 'Walimu, wazazi na wadau wa elimu Tanzania mnaonaje hatua au taarifa hii?',
    Siasa: 'Wadau wanaona hatua hii itabadilisha nini katika mwelekeo wa kisiasa?',
    Uchumi: 'Kwa wafanyabiashara na wananchi, fursa au changamoto gani unaiona kwenye uchumi?',
    'Money Psychology':
      'Ni somo gani la saikolojia ya fedha na tabia za uwekezaji tunalopaswa kulizingatia hapa?',
    Teknolojia: 'Je, maendeleo haya mapya ya teknolojia yanakuja kurahisisha maisha yetu vipi?',
    Michezo: 'Mashabiki mnaonaje matokeo na mwelekeo huu wa michezo?',
    Ugunduzi: 'Ugunduzi huu wa kisayansi unaleta matumaini gani kwa maisha ya baadaye?',
    Dunia: 'Tukio hili la kimataifa lina athari au funzo gani kwetu?',
    Jamii: 'Jamii inaweza kujifunza nini au kuchangia vipi katika suala hili?',
  };
  const authorNote = item.author && item.author !== item.source ? ` · Mwandishi: ${item.author}` : '';
  const body = [
    summaryText,
    '',
    '### Mambo Muhimu ya Kuzingatia',
    `- **Sekta:** ${item.beat} (${regionLabel})`,
    `- **Chanzo Rasmi:** ${item.source}${authorNote}`,
    `- **Mjadala:** ${promptQuestionByBeat[item.beat]}`,
    '',
    `Chanzo: ${item.source}${authorNote} — ${item.link}`,
  ].join('\n');
  const tagMap: Record<NewsBeat, string[]> = {
    Tanzania: ['tanzania', 'habari'],
    'Elimu TZ': ['elimutz', 'walimu', 'tanzania'],
    Siasa: ['siasa', 'habari'],
    Uchumi: ['uchumi', 'biashara'],
    'Money Psychology': ['moneypsychology', 'uchumi'],
    Teknolojia: ['teknolojia', 'ubunifu'],
    Michezo: ['michezo', 'habari'],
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

  let workingItem = item;
  if (isEnglishSource) {
    try {
      const preTranslated = await translateNewsItemToSwahili({
        title: item.title,
        summary: origSummary,
      });
      workingItem = {
        ...item,
        title: preTranslated.title || item.title,
        summary: preTranslated.summary || origSummary,
      };
    } catch {
      // Proceed with AI composition prompt below
    }
  }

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
  excludeBeats?: Set<string>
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
      const localTzBonus =
        n.beat === 'Michezo' && n.region === 'tanzania'
          ? 14
          : n.beat === 'Michezo'
            ? 3
            : n.beat === 'Elimu TZ'
              ? 7
              : n.region === 'tanzania' && isLocalTanzanianOutlet(n.source)
                ? 4
                : 0;
      const africaBonus = n.region === 'africa' ? 3 : 0;
      const freshBeatBonus = excludeBeats && !excludeBeats.has(n.beat) ? 5 : 0;
      const richSummaryBonus = (n.summary || '').length > 400 ? 5 : (n.summary || '').length > 160 ? 2 : 0;
      const hasPhotoScore = n.imageUrl ? 28 : -40;
      return (
        recencyScore +
        hasPhotoScore +
        (n.region === 'tanzania' ? 4 : n.region === 'africa' ? 3 : 1) +
        localTzBonus +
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
    const canon = canonicalizeUrl(candidate.link);
    if (excludeUrls.has(canon)) return false;
    const ledgerId = buildArticleLedgerId(candidate, targetBoard);
    if (localLedger.has(ledgerId)) return false;
    if (excludeTitles.some((existing) => areHeadlinesDuplicate(existing, candidate.title))) {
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

  // Final fallback across any fresh candidate so Kijiweni never stalls when RSS images are unavailable
  for (const candidate of rankedCandidates) {
    if (!isFreshItem(candidate)) continue;
    return { item: candidate, articleLedgerId: buildArticleLedgerId(candidate, targetBoard) };
  }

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
      const [verifiedPhotoUrl, draft] = await Promise.all([
        chosenItem.imageUrl ? verifyRealNewsImageInBrowser(chosenItem.imageUrl) : Promise.resolve(''),
        composeKijiweniNewsDraft(user, chosenItem),
      ]);

      const topicId = await publishAutopilotTopicAtomic({
        user,
        displayName: authorDisplayName,
        input: {
          title: draft.title,
          body: draft.body,
          category: 'Kijiweni',
          tags: draft.tags,
          ...(verifiedPhotoUrl
            ? {
                coverImage: verifiedPhotoUrl,
                images: [verifiedPhotoUrl],
              }
            : {}),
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
        articleLedgerId,
        slotLedgerId,
        dayKey,
        sourceUrl: chosenItem.link,
        suppressErrorLog: !isManual,
        ignoreQuotaCooldown: isManual,
      });

      markLocalLedgerEntries([articleLedgerId, slotLedgerId]);
      markLocalTitleHistory([chosenItem.title, draft.title, draft.newsOriginalTitle]);
      incrementLocalDailyBoardCount(dayKey, 'Kijiweni');
      setLastPublishedSource(chosenItem.source);

      return {
        status: 'published',
        board: 'Kijiweni',
        topicId,
        title: draft.title,
        hasImage: Boolean(verifiedPhotoUrl),
      };
    }

    const [verifiedPhotoUrl, makalaDraft] = await Promise.all([
      chosenItem.imageUrl ? verifyRealNewsImageInBrowser(chosenItem.imageUrl) : Promise.resolve(''),
      composeMakalaArticleDraft(user, chosenItem),
    ]);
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

export async function runAutopublishCycle(params: {
  user: User;
  authorDisplayName: string;
  settings: AiAutopilotSettings;
  existingTopics?: Topic[];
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
    isSuspended = false,
    isBanned = false,
    manualBoard,
    batchCount,
  } = params;

  const isManual = Boolean(manualBoard);
  if (!user || isSuspended || isBanned) {
    return { status: 'skipped', reason: 'Akaunti hairuhusiwi kuchapisha sasa.' };
  }

  // STRICT RULE: Automated AI Habari za Leo publishing runs ONLY on maloshadavid92@gmail.com
  if (!isAiNewsAssistantEmail(user.email)) {
    return {
      status: 'skipped',
      reason: 'Kipengele cha AI auto-publish kinatumia akaunti ya maloshadavid92@gmail.com pekee.',
    };
  }

  if (!isManual) {
    if (isFirestoreQuotaCooldownActive()) {
      return { status: 'skipped', reason: 'Kikomo cha hifadhidata kinapumzika kwa muda.' };
    }
    // Only skip if admin explicitly paused/disabled in Firestore or blocked this UID
    const adminExplicitlyPaused =
      Boolean(settings.updatedBy) && (!settings.enabled || !settings.kijiweniEnabled);
    if (adminExplicitlyPaused && !settings.makalaEnabled) {
      return { status: 'skipped', reason: 'Auto-post imezimwa na mmiliki.' };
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
      count: Math.max(1, Math.min(12, batchCount ?? (manualBoard === 'Kijiweni' ? 8 : 1))),
    });
  } else {
    const kijiweniIntervalMin = Math.max(1, Math.min(60, settings.intervalMinutes || 1));
    const kijiweniMaxPerDay = Math.max(20, Math.min(600, settings.maxKijiweniPerDay || 600));
    const kijiweniAdminOff = Boolean(settings.updatedBy) && (!settings.enabled || !settings.kijiweniEnabled);

    if (!kijiweniAdminOff) {
      const elapsed = Date.now() - getLocalLastAttemptMs('Kijiweni');
      const todayCount = getLocalDailyBoardCount(cycleDayKey, 'Kijiweni');
      const slotIndex = Math.floor(minuteOfDay / kijiweniIntervalMin);
      const candidateSlotId = `slot_kj_${cycleDayKey}_${slotIndex}`;
      if (
        elapsed >= kijiweniIntervalMin * 60 * 1000 &&
        todayCount < kijiweniMaxPerDay &&
        !localLedger.has(candidateSlotId)
      ) {
        const remaining = kijiweniMaxPerDay - todayCount;
        const defaultBatch = kijiweniMaxPerDay >= 200 ? 10 : 5;
        const desired = Math.min(remaining, Math.max(1, batchCount ?? defaultBatch));
        dueBoards.push({ board: 'Kijiweni', slotLedgerId: candidateSlotId, count: desired });
      }
    }

    if (settings.enabled && settings.makalaEnabled && settings.maxMakalaPerDay > 0) {
      const makalaIntervalMin = Math.max(15, settings.makalaIntervalMinutes || 360);
      const elapsed = Date.now() - getLocalLastAttemptMs('Makala');
      const todayCount = getLocalDailyBoardCount(cycleDayKey, 'Makala');
      const slotIndex = Math.floor(minuteOfDay / makalaIntervalMin);
      const candidateSlotId = `slot_mk_${cycleDayKey}_${slotIndex}`;
      if (
        elapsed >= makalaIntervalMin * 60 * 1000 &&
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

  const newsItems = await fetchLiveAutopublishNews(isManual);
  if (newsItems.length === 0) {
    return { status: 'error', reason: 'Habari mpya hazikupatikana kwa sasa.' };
  }

  // Deduplicate strictly against loaded Firestore topics + persistent local title/URL history
  const usedUrlsThisCycle = new Set<string>();
  const usedTitlesThisCycle: string[] = [...readLocalTitleHistory()];
  for (const t of existingTopics) {
    if (!t.isAiNews && !t.newsSource) continue;
    for (const u of extractUrlsFromText(t.body || '')) {
      usedUrlsThisCycle.add(u);
    }
    for (const ref of t.references || []) {
      if (ref.url) usedUrlsThisCycle.add(canonicalizeUrl(ref.url));
    }
    if (t.title) usedTitlesThisCycle.push(t.title);
    if (t.newsOriginalTitle) usedTitlesThisCycle.push(t.newsOriginalTitle);
  }

  const runResults: AutopublishRunResult[] = [];
  const usedBeatsThisCycle = new Set<string>();

  for (const target of dueBoards) {
    let publishedForTarget = 0;
    let attempts = 0;
    const maxAttempts = target.count * 2 + 2;
    while (publishedForTarget < target.count && attempts < maxAttempts) {
      attempts += 1;
      const picked = pickFreshCandidate(
        newsItems,
        target.board,
        localLedger,
        usedUrlsThisCycle,
        usedTitlesThisCycle,
        target.board === 'Kijiweni' ? usedBeatsThisCycle : undefined
      );
      if (!picked) {
        if (publishedForTarget === 0 && runResults.length === 0) {
          runResults.push({
            status: 'skipped',
            board: target.board,
            reason: 'Habari zote za sasa tayari zimeshachapishwa.',
          });
        }
        break;
      }

      usedUrlsThisCycle.add(canonicalizeUrl(picked.item.link));
      usedTitlesThisCycle.push(picked.item.title);
      usedBeatsThisCycle.add(picked.item.beat);
      const res = await publishBoardItem({
        user,
        authorDisplayName,
        targetBoard: target.board,
        chosenItem: picked.item,
        articleLedgerId: picked.articleLedgerId,
        slotLedgerId: publishedForTarget === target.count - 1 ? target.slotLedgerId : undefined,
        dayKey: cycleDayKey,
        isManual,
      });
      if (res.status === 'published') {
        publishedForTarget += 1;
        if (res.title) usedTitlesThisCycle.push(res.title);
        runResults.push(res);
      } else if (res.status === 'error') {
        runResults.push(res);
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
  maxItems = 600,
  _viewerUid?: string | null
): Topic[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const existingUrls = new Set<string>();
  const existingTitlesList: string[] = [];

  for (const t of existingFirestoreTopics) {
    if (!t.isAiNews && !t.newsSource) continue;
    for (const u of extractUrlsFromText(t.body || '')) {
      existingUrls.add(u);
    }
    for (const ref of t.references || []) {
      if (ref.url) existingUrls.add(canonicalizeUrl(ref.url));
    }
    if (t.title && t.title.trim().length >= 10) existingTitlesList.push(t.title.trim());
    if (t.newsOriginalTitle && t.newsOriginalTitle.trim().length >= 10) {
      existingTitlesList.push(t.newsOriginalTitle.trim());
    }
  }

  const nowMs = Date.now();
  const cycleDayKey = getAiNewsCycleDayKey(nowMs);
  const cycleStartMs = getAiNewsCycleStartMs(nowMs);
  const seenUrls = new Set<string>();
  const seenTitlesList: string[] = [];
  const result: Topic[] = [];

  // Prioritize newest items first across all beats (Tanzania sports first within ties)
  const ranked = [...items]
    .filter((it) => isItemInActiveCycle(it, cycleStartMs))
    .sort((a, b) => {
      const ta = Date.parse(a.publishedAt || '') || 0;
      const tb = Date.parse(b.publishedAt || '') || 0;
      if (tb !== ta) return tb - ta;
      const aTzSports = a.beat === 'Michezo' && a.region === 'tanzania' ? 1 : 0;
      const bTzSports = b.beat === 'Michezo' && b.region === 'tanzania' ? 1 : 0;
      return bTzSports - aTzSports;
    });

  let tzSportsCount = 0;
  let intlSportsCount = 0;

  for (const item of ranked) {
    if (!item?.title || !item?.link) continue;
    if (item.beat === 'Michezo') {
      if (item.region === 'tanzania') {
        if (tzSportsCount >= 160) continue;
      } else {
        if (intlSportsCount >= 100) continue;
      }
    }
    const canonUrl = canonicalizeUrl(item.link);
    if (existingUrls.has(canonUrl) || seenUrls.has(canonUrl)) continue;
    if (
      existingTitlesList.some((et) => areHeadlinesDuplicate(et, item.title)) ||
      seenTitlesList.some((st) => areHeadlinesDuplicate(st, item.title))
    ) {
      continue;
    }

    const rawPubMs = Date.parse(item.publishedAt || '');
    const pubMs =
      Number.isFinite(rawPubMs) && rawPubMs > 0
        ? Math.min(rawPubMs, nowMs)
        : nowMs;
    if (pubMs < cycleStartMs) continue;

    seenUrls.add(canonUrl);
    seenTitlesList.push(item.title);
    if (item.beat === 'Michezo') {
      if (item.region === 'tanzania') tzSportsCount += 1;
      else intlSportsCount += 1;
    }

    const safeImg = normalizeImageCandidate(item.imageUrl);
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

