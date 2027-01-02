import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { MaloshaAiAgentId, getMaloshaAiAgent } from '../utils/maloshaAiAgents';
import type {
  NoteQuizMatchPair,
  NoteQuizQuestion,
  NoteQuizQuestionType,
} from '../types';
import {
  getRelevantDavidMaloshaSnippet,
  isDavidMaloshaKnowledgeQuery,
} from '../data/davidMaloshaKnowledge.ts';
import { buildActiveKnowledgeContext } from './aiKnowledgeService';

export const DEFAULT_MALOSHA_AI_WORKER_URL =
  'https://malosha-forums-ai.mifumomaster.workers.dev';

export const MALOSHA_AI_WORKER_URL = (
  (import.meta.env.VITE_MALOSHA_AI_URL as string | undefined)?.trim() ||
  DEFAULT_MALOSHA_AI_WORKER_URL
).replace(/\/+$/, '');

export const MALOSHA_AI_TTS_URL = (
  (import.meta.env.VITE_MALOSHA_AI_TTS_URL as string | undefined)?.trim() || ''
).replace(/\/+$/, '');

export interface MaloshaAiAttachmentMeta {
  kind: 'image' | 'document' | 'audio';
  name: string;
  mimeType: string;
  size: number;
  previewUrl?: string;
  base64?: string;
  durationSec?: number;
  extractedText?: string;
  ocrText?: string;
  localSummary?: string;
}

export function getShareableMAiUrl(): string {
  if (typeof window === 'undefined') {
    return 'https://maloshaforums.web.app/ai';
  }
  const host = window.location.hostname.toLowerCase();
  if (host === 'maloshaforums.web.app' || host === 'maloshaforums.firebaseapp.com') {
    return 'https://maloshaforums.web.app/ai';
  }
  return `${window.location.origin}/ai`;
}


export interface MaloshaAiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  error?: boolean;
  attachments?: MaloshaAiAttachmentMeta[];
  imageUrl?: string;
  agentId?: MaloshaAiAgentId;
  sources?: MaloshaAiReplySource[];
}

export interface MaloshaAiConversation {
  id: string;
  title: string;
  messages: MaloshaAiMessage[];
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
}

export type DailyNewsCategory =
  | 'tanzania'
  | 'education_tz'
  | 'sports_tz'
  | 'sports'
  | 'politics'
  | 'economy'
  | 'money_psychology'
  | 'tech'
  | 'science'
  | 'world';

export interface DailyNewsItem {
  id: string;
  title: string;
  summary: string;
  originalTitle?: string;
  originalSummary?: string;
  link: string;
  source: string;
  author?: string;
  category: DailyNewsCategory;
  publishedAt: string;
  imageUrl?: string;
}

export interface DailyBriefResponse {
  updatedAt: string;
  tanzania?: DailyNewsItem[];
  education_tz?: DailyNewsItem[];
  sports_tz?: DailyNewsItem[];
  sports?: DailyNewsItem[];
  politics?: DailyNewsItem[];
  economy?: DailyNewsItem[];
  money_psychology?: DailyNewsItem[];
  tech: DailyNewsItem[];
  science?: DailyNewsItem[];
  world: DailyNewsItem[];
  items?: DailyNewsItem[];
  error?: string;
}

export interface MaloshaAiHealth {
  online: boolean;
  name?: string;
  message?: string;
  error?: string;
}

export type MaloshaAiResponseMode = 'standard' | 'deep';

export interface MaloshaAiReplySource {
  label: string;
  url: string;
}

export interface MaloshaAiReplyResult {
  text: string;
  imageUrl?: string;
  sources?: MaloshaAiReplySource[];
  mode?: MaloshaAiResponseMode;
}

export interface MaloshaAiMemoryFact {
  text: string;
  updatedAt: number;
}

export interface MaloshaAiMemoryEntry {
  convId: string;
  title: string;
  userPrompt: string;
  assistantSummary: string;
  keywords: string[];
  updatedAt: number;
}

export interface MaloshaAiUserMemory {
  facts: MaloshaAiMemoryFact[];
  entries: MaloshaAiMemoryEntry[];
  updatedAt: number;
}

const STORAGE_KEY_PREFIX = 'malosha_ai_conversations_v1';
const MAX_STORED_CONVERSATIONS = 100;
const MAX_STORED_MESSAGES_PER_CONV = 500;
const MAX_CONTEXT_MESSAGES = 8;
const MAX_EMBEDDED_TRANSCRIPT_CHARS = 3200;

function getStorageKey(uid: string | null): string {
  return `${STORAGE_KEY_PREFIX}:${uid || 'signed_out'}`;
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

function shouldCallWorkerDirectly(): boolean {
  if (typeof window === 'undefined') return true;
  return isFirebaseHostingDomain();
}

function isHtmlSpaPayload(text: string, contentType = ''): boolean {
  const ct = contentType.toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml')) return true;
  const head = text.trimStart().slice(0, 400).toLowerCase();
  return (
    head.startsWith('<!doctype html') ||
    head.startsWith('<html') ||
    (head.includes('<meta charset=') && head.includes('malosha forums'))
  );
}

function isCorruptedIndexHtmlMessage(content: string): boolean {
  const lower = content.trimStart().toLowerCase();
  return (
    lower.startsWith('<!doctype html') &&
    lower.includes('malosha forums') &&
    (lower.includes('google-site-verification') || lower.includes('<meta name="viewport"'))
  );
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createAiConversation(title = 'Mazungumzo mapya'): MaloshaAiConversation {
  const now = Date.now();
  return {
    id: makeId('conv'),
    title,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createAiMessage(
  role: 'user' | 'assistant',
  content: string,
  extra?: Partial<MaloshaAiMessage>
): MaloshaAiMessage {
  return {
    id: makeId(role === 'user' ? 'usr' : 'ai'),
    role,
    content,
    createdAt: Date.now(),
    ...extra,
  };
}

export function deriveConversationTitle(firstUserMessage: string): string {
  const clean = firstUserMessage.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Mazungumzo mapya';
  return clean.length > 48 ? `${clean.slice(0, 48).trim()}…` : clean;
}

const DAILY_BRIEF_CACHE_KEY = 'malosha_mai_daily_brief_v4';
const DAILY_BRIEF_TTL_MS = 10 * 60 * 1000;

function stripHtmlSummary(input: string, maxLen = 1400): string {
  const text = (input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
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
    .replace(/\bThe post\b[\s\S]*?\bappeared first on\b.*$/i, '')
    .trim();
  if (text.length <= maxLen) return text;
  const cut = text.slice(0, maxLen);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return lastStop > maxLen * 0.55 ? cut.slice(0, lastStop + 1).trim() : `${cut.trim()}…`;
}

function parseNewsTimeMs(raw?: string | null): number {
  if (!raw || !raw.trim()) return 0;
  const trimmed = raw.trim();
  const direct = Date.parse(trimmed);
  let ms = Number.isFinite(direct) ? direct : NaN;
  if (!Number.isFinite(ms)) {
    const isoAttempt = Date.parse(
      trimmed.replace(' ', 'T') + (/[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed) ? '' : 'Z')
    );
    if (Number.isFinite(isoAttempt)) ms = isoAttempt;
  }
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  const maxAllowed = Date.now() + 5 * 60 * 1000;
  return ms > maxAllowed ? Date.now() : ms;
}

function normalizeNewsDate(raw?: string | null): string {
  const ms = parseNewsTimeMs(raw);
  return ms > 0 ? new Date(ms).toISOString() : '';
}

export function upgradeNewsImageToHd(rawUrl?: string | null): string | undefined {
  let clean = (rawUrl || '')
    .trim()
    .replace(/&amp;/g, '&')
    .replace(/^http:\/\/(ichef\.bbci\.co\.uk|www\.bbc\.co\.uk|media\.cnn\.com|cdn\.|blogger\.googleusercontent\.com)/i, 'https://$1');
  if (clean.startsWith('//')) clean = `https:${clean}`;
  if (!clean || !/^https?:\/\//i.test(clean)) return undefined;
  const lower = clean.toLowerCase();
  if (
    lower.includes('doubleclick') ||
    lower.includes('feedburner') ||
    lower.includes('gravatar.com') ||
    lower.includes('pixel') ||
    lower.includes('spacer.') ||
    lower.includes('blank.gif') ||
    lower.includes('1x1') ||
    lower.endsWith('.svg') ||
    lower.endsWith('.ico') ||
    lower.includes('.svg?') ||
    lower.includes('favicon') ||
    lower.includes('apple-touch-icon') ||
    lower.includes('site-icon') ||
    lower.includes('default-thumb') ||
    lower.includes('default_thumb') ||
    lower.includes('default-image') ||
    lower.includes('placeholder') ||
    lower.includes('logo-default') ||
    lower.includes('no-image') ||
    lower.includes('noimage') ||
    lower.includes('tw_fallback') ||
    lower.includes('brand-logo') ||
    lower.includes('brand_logo')
  ) {
    return undefined;
  }
  // Upgrade BBC /news/240..480 and /ace/ws/240..480 thumbnails -> 1024px HD
  if (lower.includes('ichef.bbci.co.uk/')) {
    clean = clean.replace(
      /\/(news|ace\/ws)\/(?:1[0-9]{2}|[2-7][0-9]{2}|800)\/(cpsprodpb|branded_[^/]+)\//i,
      '/$1/1024/$2/'
    );
  }
  // Upgrade Bing News thumbnail URLs -> high-res 1200x675 landscape
  if (lower.includes('bing.com/th')) {
    try {
      const bu = new URL(clean);
      bu.protocol = 'https:';
      bu.searchParams.set('w', '1200');
      bu.searchParams.set('h', '675');
      bu.searchParams.set('c', '7');
      bu.searchParams.set('rs', '1');
      if (!bu.searchParams.has('pid')) bu.searchParams.set('pid', 'News');
      clean = bu.toString();
    } catch {
      // ignore
    }
  }
  // Blogger / Michuzi thumbnails -> s1200 HD (fast on mobile without huge PNGs)
  if (lower.includes('bp.blogspot.com/') || lower.includes('blogger.googleusercontent.com/')) {
    clean = clean
      .replace(/\/s\d+(?:-c|-h\d+|-rw)?\//i, '/s1200/')
      .replace(/\/w\d+-h\d+(?:-[a-z-]+)?\//i, '/s1200/')
      .replace(/=s\d+(?:-[a-z-]+)?$/i, '=s1200')
      .replace(/=w\d+-h\d+(?:-[a-z-]+)?$/i, '=s1200');
  }
  // Preserve query parameters on WordPress Jetpack (i*.wp.com), ESPN, signed CDNs & unknown hosts
  // so valid article images never break with HTTP 400/403/404 on Firebase Hosting.
  return clean;
}

export function hasValidNewsImageUrl(rawUrl?: string | null): boolean {
  const upgraded = upgradeNewsImageToHd(rawUrl);
  if (!upgraded || !upgraded.startsWith('https://') || upgraded.length > 1500) return false;
  if (
    /(allafrica\.com\/static\/|bbci\.co\.uk\/news\/special\/|tw_fallback|brand[-_]?logo|default[-_]?(?:image|thumb|logo|avatar)|\/(?:logo|favicon|placeholder|sprite|badge)s?[._/-]|\.svg(?:\?|$)|data:image\/svg|1x1\.|pixel\.)/i.test(
      upgraded
    )
  ) {
    return false;
  }
  return true;
}

function isUsableNewsImageUrl(url?: string | null): string | undefined {
  return upgradeNewsImageToHd(url);
}

function extractImageFromHtmlSnippet(html?: string): string | undefined {
  if (!html) return undefined;
  const match = html.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  return isUsableNewsImageUrl(match?.[1]);
}

interface Rss2JsonItem {
  title?: string;
  description?: string;
  content?: string;
  link?: string;
  guid?: string;
  author?: string;
  pubDate?: string | null;
  thumbnail?: string;
  enclosure?: {
    link?: string;
    type?: string;
    thumbnail?: string;
  };
}

interface Rss2JsonResponse {
  status?: string;
  items?: Rss2JsonItem[];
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

async function fetchRssViaJson(
  rssUrl: string,
  source: string,
  category: DailyNewsCategory,
  limit = 6
): Promise<DailyNewsItem[]> {
  const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`;
  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    10000
  );
  if (!resp.ok) return [];
  const data = (await resp.json()) as Rss2JsonResponse;
  if (!Array.isArray(data.items)) return [];

  return data.items
    .filter((item) => item?.title && (item.link || item.guid))
    .slice(0, limit)
    .map((item, idx) => {
      const enclosureUrl =
        item.enclosure?.type?.startsWith('image/') ||
        /\.(?:jpe?g|png|webp)(?:\?|$)/i.test(item.enclosure?.link || '')
          ? item.enclosure?.link
          : undefined;
      const imageUrl =
        isUsableNewsImageUrl(enclosureUrl) ||
        isUsableNewsImageUrl(item.thumbnail) ||
        isUsableNewsImageUrl(item.enclosure?.thumbnail) ||
        extractImageFromHtmlSnippet(item.content) ||
        extractImageFromHtmlSnippet(item.description);

      const rawDesc =
        (item.content || '').length > (item.description || '').length
          ? item.content || ''
          : item.description || '';
      const cleanAuthor = stripHtmlSummary(item.author || '', 80);
      return {
        id: `${category}-${source.toLowerCase().replace(/\s+/g, '-')}-${idx}-${(item.link || item.title || '').slice(-16)}`,
        title: stripHtmlSummary(item.title || '', 260),
        summary: stripHtmlSummary(rawDesc, 4800),
        link: (item.link || item.guid || '').trim(),
        source,
        ...(cleanAuthor ? { author: cleanAuthor } : {}),
        category,
        publishedAt: normalizeNewsDate(item.pubDate),
        ...(imageUrl ? { imageUrl } : {}),
      };
    });
}

async function fetchHackerNewsTech(limit = 6): Promise<DailyNewsItem[]> {
  const resp = await fetchWithTimeout(
    `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=${limit}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    10000
  );
  if (!resp.ok) return [];
  const data = (await resp.json()) as {
    hits?: Array<{
      objectID?: string;
      title?: string;
      url?: string;
      created_at?: string;
      points?: number;
      num_comments?: number;
    }>;
  };
  if (!Array.isArray(data.hits)) return [];

  return data.hits
    .filter((h) => h?.title)
    .slice(0, limit)
    .map((h) => ({
      id: `hn-${h.objectID || Math.random().toString(36).slice(2, 8)}`,
      title: stripHtmlSummary(h.title || ''),
      summary: `${h.points ?? 0} kura · ${h.num_comments ?? 0} maoni kwenye Hacker News`,
      link: h.url || `https://news.ycombinator.com/item?id=${h.objectID || ''}`,
      source: 'Tech · HN',
      category: 'tech',
      publishedAt: normalizeNewsDate(h.created_at),
    }));
}

async function fetchDailyBriefClientSide(): Promise<DailyBriefResponse> {
  const [
    bbcSwSettled,
    habariLeoSettled,
    itvSettled,
    eatvSettled,
    walimuTzSettled,
    elimuTzSettled,
    salehJembeSettled,
    simbaSportSettled,
    yangaSportSettled,
    ligiKuuSettled,
    taifaStarsSettled,
    mwanaspotiSettled,
    bbcSportSettled,
    bbcFootballSettled,
    espnSoccerSettled,
    intlSportsSettled,
    dwSwSettled,
    bbcBusinessSettled,
    cnbcEconomySettled,
    moneyPsychSettled,
    collabFundSettled,
    tcSettled,
    vergeSettled,
    scienceDailySettled,
    bbcWorldSettled,
    ajSettled,
    hnSettled,
  ] = await Promise.allSettled([
    fetchRssViaJson('https://feeds.bbci.co.uk/swahili/rss.xml', 'BBC Swahili', 'tanzania', 6),
    fetchRssViaJson('https://habarileo.co.tz/feed/', 'HabariLeo', 'tanzania', 6),
    fetchRssViaJson('https://www.itv.co.tz/rss.xml', 'ITV Tanzania', 'tanzania', 5),
    fetchRssViaJson('https://www.eatv.tv/rss.xml', 'EATV Tanzania', 'tanzania', 5),
    fetchRssViaJson('https://news.google.com/rss/search?q=Tanzania+(walimu+OR+mwalimu+OR+CWT+OR+%22ajira+za+walimu%22+OR+%22uhamisho+wa+walimu%22)&hl=sw&gl=TZ&ceid=TZ:sw', 'Walimu TZ', 'education_tz', 8),
    fetchRssViaJson('https://news.google.com/rss/search?q=Tanzania+(TAMISEMI+walimu+OR+%22Wizara+ya+Elimu%22+OR+NECTA+OR+HESLB+OR+TCU+OR+shule)&hl=sw&gl=TZ&ceid=TZ:sw', 'Elimu TZ', 'education_tz', 8),
    fetchRssViaJson('https://www.salehjembe.co.tz/feed/', 'Saleh Jembe', 'sports_tz', 20),
    fetchRssViaJson('https://news.google.com/rss/search?q=(Simba+SC+OR+%22Wekundu+wa+Msimbazi%22)+Tanzania&hl=sw&gl=TZ&ceid=TZ:sw', 'Michezo TZ', 'sports_tz', 25),
    fetchRssViaJson('https://news.google.com/rss/search?q=(Yanga+SC+OR+%22Young+Africans%22+OR+Wananchi)+Tanzania&hl=sw&gl=TZ&ceid=TZ:sw', 'Michezo TZ', 'sports_tz', 25),
    fetchRssViaJson('https://news.google.com/rss/search?q=(%22Ligi+Kuu+Bara%22+OR+%22NBC+Premier+League%22+OR+%22Azam+FC%22+OR+TFF)+Tanzania&hl=sw&gl=TZ&ceid=TZ:sw', 'Michezo TZ', 'sports_tz', 25),
    fetchRssViaJson('https://news.google.com/rss/search?q=(%22Taifa+Stars%22+OR+%22Twiga+Stars%22+OR+ngumi+OR+riadha+OR+michezo)+Tanzania&hl=sw&gl=TZ&ceid=TZ:sw', 'Michezo TZ', 'sports_tz', 25),
    fetchRssViaJson('https://news.google.com/rss/search?q=site:mwanaspoti.co.tz&hl=sw&gl=TZ&ceid=TZ:sw', 'Mwanaspoti', 'sports_tz', 25),
    fetchRssViaJson('https://feeds.bbci.co.uk/sport/rss.xml', 'BBC Sport', 'sports', 20),
    fetchRssViaJson('https://feeds.bbci.co.uk/sport/football/rss.xml', 'BBC Football', 'sports', 15),
    fetchRssViaJson('https://www.espn.com/espn/rss/soccer/news', 'ESPN Soccer', 'sports', 15),
    fetchRssViaJson('https://news.google.com/rss/search?q=(%22Premier+League%22+OR+%22Champions+League%22+OR+%22La+Liga%22+OR+AFCON+OR+NBA)&hl=en&gl=US&ceid=US:en', 'International Sports', 'sports', 20),
    fetchRssViaJson('https://rss.dw.com/xml/rss-swa-all', 'DW Kiswahili', 'politics', 5),
    fetchRssViaJson('https://feeds.bbci.co.uk/news/business/rss.xml', 'BBC Business', 'economy', 5),
    fetchRssViaJson('https://www.cnbc.com/id/100003114/device/rss/rss.html', 'CNBC Economy', 'economy', 4),
    fetchRssViaJson('https://news.google.com/rss/search?q=money+psychology+behavioral+finance+wealth+mindset&hl=en-US&gl=US&ceid=US:en', 'Money Psychology', 'money_psychology', 5),
    fetchRssViaJson('https://collabfund.com/blog/feed/', 'Collaborative Fund', 'money_psychology', 4),
    fetchRssViaJson('https://techcrunch.com/feed/', 'TechCrunch', 'tech', 5),
    fetchRssViaJson('https://www.theverge.com/rss/index.xml', 'The Verge', 'tech', 5),
    fetchRssViaJson('https://www.sciencedaily.com/rss/all.xml', 'ScienceDaily', 'science', 5),
    fetchRssViaJson('https://feeds.bbci.co.uk/news/world/rss.xml', 'BBC World', 'world', 5),
    fetchRssViaJson('https://www.aljazeera.com/xml/rss/all.xml', 'Al Jazeera', 'world', 5),
    fetchHackerNewsTech(5),
  ]);

  const sortByTime = (arr: DailyNewsItem[]) =>
    [...arr].sort((a, b) => parseNewsTimeMs(b.publishedAt) - parseNewsTimeMs(a.publishedAt));

  const pick = (s: PromiseSettledResult<DailyNewsItem[]>) =>
    s.status === 'fulfilled' ? s.value : [];

  const tzEduTopicRe = /\b(walimu|mwalimu|elimu|shule|chuo|vyuo|wanafunzi|tamisemi|necta|heslb|tcu|nactvet|cwt|wizara ya elimu|kidato|darasa|mtihani|mikopo|teacher|teachers|education|school|university|students)\b/i;
  const tzPlaceRe = /\b(tanzania|tz|zanzibar|dodoma|dar es salaam|arusha|mwanza|mbeya|tamisemi|necta|heslb|tcu|cwt|mkenda|wizara ya elimu)\b/i;
  const foreignEduRejectRe = /\b(kenya|uganda|rwanda|nigeria|ghana|south africa|knec|kcse|kcpe|helb|knut|kuppet|tsc kenya|india|australia|canada|united states|trump|biden|united kingdom|ofsted)\b/i;

  const tanzania = sortByTime([...pick(bbcSwSettled), ...pick(habariLeoSettled), ...pick(itvSettled), ...pick(eatvSettled)]).slice(0, 14);
  const education_tz = sortByTime([...pick(walimuTzSettled), ...pick(elimuTzSettled)])
    .filter((it) => {
      const blob = `${it.title} ${it.summary} ${it.source}`;
      return tzEduTopicRe.test(blob) && (!foreignEduRejectRe.test(blob) || tzPlaceRe.test(blob));
    })
    .slice(0, 12);
  const sports_tz = sortByTime([
    ...pick(salehJembeSettled),
    ...pick(simbaSportSettled),
    ...pick(yangaSportSettled),
    ...pick(ligiKuuSettled),
    ...pick(taifaStarsSettled),
    ...pick(mwanaspotiSettled),
  ]).slice(0, 100);
  const sports_intl = sortByTime([
    ...pick(bbcSportSettled),
    ...pick(bbcFootballSettled),
    ...pick(espnSoccerSettled),
    ...pick(intlSportsSettled),
  ]).slice(0, 50);
  const sports = [...sports_tz, ...sports_intl];
  const politics = sortByTime(pick(dwSwSettled)).slice(0, 10);
  const economy = sortByTime([...pick(bbcBusinessSettled), ...pick(cnbcEconomySettled)]).slice(0, 10);
  const money_psychology = sortByTime([...pick(collabFundSettled), ...pick(moneyPsychSettled)]).slice(0, 8);
  const techRaw = [...pick(vergeSettled), ...pick(tcSettled)];
  const tech = sortByTime(techRaw.length > 0 ? techRaw : pick(hnSettled)).slice(0, 10);
  const science = sortByTime(pick(scienceDailySettled)).slice(0, 10);
  const world = sortByTime([...pick(bbcWorldSettled), ...pick(ajSettled)]).slice(0, 10);
  const items = sortByTime([
    ...tanzania,
    ...education_tz,
    ...sports_tz,
    ...politics,
    ...economy,
    ...money_psychology,
    ...tech,
    ...sports_intl,
    ...science,
    ...world,
  ]);

  return {
    updatedAt: new Date().toISOString(),
    tanzania,
    education_tz,
    sports_tz,
    sports,
    politics,
    economy,
    money_psychology,
    tech,
    science,
    world,
    items,
    error:
      items.length === 0
        ? 'Imeshindikana kupata habari za leo. Angalia mtandao kisha bonyeza sasisha.'
        : undefined,
  };
}

const normalizeBriefArray = (arr?: DailyNewsItem[]): DailyNewsItem[] =>
  (arr || [])
    .map((i) => ({
      ...i,
      publishedAt: normalizeNewsDate(i.publishedAt),
      imageUrl: isUsableNewsImageUrl(i.imageUrl),
    }))
    .sort((a, b) => parseNewsTimeMs(b.publishedAt) - parseNewsTimeMs(a.publishedAt));

export async function fetchDailyBrief(force = false): Promise<DailyBriefResponse> {
  if (!force && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DAILY_BRIEF_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as DailyBriefResponse & { cachedAt?: number };
        const age = Date.now() - (cached.cachedAt || 0);
        const totalCached =
          (cached.items?.length || 0) +
          (cached.tanzania?.length || 0) +
          (cached.economy?.length || 0) +
          (cached.money_psychology?.length || 0) +
          (cached.tech?.length || 0) +
          (cached.world?.length || 0);
        if (age >= 0 && age < DAILY_BRIEF_TTL_MS && totalCached > 0) {
          return cached;
        }
      }
    } catch {
      // Ignore cache error
    }
  }

  let data: DailyBriefResponse | null = null;

  // Try backend proxy ONLY when not running on static Firebase Hosting (Spark plan)
  if (!isFirebaseHostingDomain()) {
    try {
      const resp = await fetchWithTimeout(
        `/api/malosha-ai/daily-brief${force ? '?refresh=1' : ''}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
        },
        14000
      );
      const ct = resp.headers.get('content-type') || '';
      if (resp.ok && !ct.toLowerCase().includes('text/html')) {
        const text = await resp.text();
        if (!isHtmlSpaPayload(text, ct)) {
          const parsed = JSON.parse(text) as DailyBriefResponse;
          const totalCount =
            (parsed.items?.length || 0) +
            (parsed.tanzania?.length || 0) +
            (parsed.economy?.length || 0) +
            (parsed.money_psychology?.length || 0) +
            (parsed.tech?.length || 0) +
            (parsed.world?.length || 0);
          if (totalCount > 0) {
            const tanzania = normalizeBriefArray(parsed.tanzania);
            const education_tz = normalizeBriefArray(parsed.education_tz);
            const sports_tz = normalizeBriefArray(parsed.sports_tz);
            const sports = normalizeBriefArray(parsed.sports);
            const politics = normalizeBriefArray(parsed.politics);
            const economy = normalizeBriefArray(parsed.economy);
            const money_psychology = normalizeBriefArray(parsed.money_psychology);
            const tech = normalizeBriefArray(parsed.tech);
            const science = normalizeBriefArray(parsed.science);
            const world = normalizeBriefArray(parsed.world);
            const items = normalizeBriefArray(
              parsed.items && parsed.items.length > 0
                ? parsed.items
                : [
                    ...tanzania,
                    ...education_tz,
                    ...sports_tz,
                    ...sports,
                    ...politics,
                    ...economy,
                    ...money_psychology,
                    ...tech,
                    ...science,
                    ...world,
                  ]
            );
            data = {
              updatedAt: normalizeNewsDate(parsed.updatedAt) || new Date().toISOString(),
              tanzania,
              education_tz,
              sports_tz,
              sports,
              politics,
              economy,
              money_psychology,
              tech,
              science,
              world,
              items,
            };
          }
        }
      }
    } catch {
      // Fall through cleanly to direct browser feeds
    }
  }

  // Spark-plan direct browser feeds (works on Firebase Hosting with zero backend!)
  if (!data) {
    data = await fetchDailyBriefClientSide();
  }

  const totalFinal =
    (data.items?.length || 0) +
    (data.tanzania?.length || 0) +
    (data.tech?.length || 0) +
    (data.world?.length || 0);

  if (typeof window !== 'undefined' && totalFinal > 0) {
    try {
      window.localStorage.setItem(
        DAILY_BRIEF_CACHE_KEY,
        JSON.stringify({ ...data, cachedAt: Date.now() })
      );
    } catch {
      // Ignore quota error
    }
  }
  return data;
}

export async function fetchNewsArticleDetail(
  url: string
): Promise<{ summary: string; imageUrl?: string } | null> {
  if (!url || isFirebaseHostingDomain()) return null;
  try {
    const resp = await fetchWithTimeout(
      '/api/malosha-ai/article-detail',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ url }),
      },
      9000
    );
    if (!resp.ok) return null;
    const ct = resp.headers.get('content-type') || '';
    if (ct.toLowerCase().includes('text/html')) return null;
    const parsed = (await resp.json()) as { summary?: string; imageUrl?: string };
    return {
      summary: (parsed.summary || '').trim(),
      imageUrl: isUsableNewsImageUrl(parsed.imageUrl),
    };
  } catch {
    return null;
  }
}

function stripTemplateBoilerplateClient(raw: string): string {
  return (raw || '')
    .replace(/###\s*Mambo Muhimu[\s\S]*$/i, '')
    .replace(/Chanzo(?:\s*&\s*Rejea)?\s*:[^\n]*$/gim, '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .trim();
}

export function isLikelyEnglishNewsItem(item: DailyNewsItem): boolean {
  const src = (item.source || '').toLowerCase();
  // Pure Swahili outlets never need EN -> SW translation
  if (
    src.includes('bbc swahili') ||
    src.includes('dw kiswahili') ||
    src.includes('trt afrika') ||
    src.includes('mwananchi') ||
    src.includes('habarileo') ||
    src.includes('habari leo') ||
    src.includes('millard') ||
    src.includes('global publishers') ||
    src.includes('michuzi') ||
    src.includes('saleh jembe') ||
    src.includes('mwanaspoti') ||
    src.includes('jamiiforums')
  ) {
    return false;
  }

  const swWordRe =
    /\b(na|ya|wa|za|kwa|katika|kuwa|kwamba|hiyo|hii|hizi|hizo|yake|wake|lake|kutoka|baada|kabla|kwenye|sana|pia|lakini|au|ikiwa|habari|rais|serikali|watu|mpya|walimu|mwalimu|elimu|shule|chuo|wanafunzi|mwanafunzi|mwaka|leo|jana|kesho|nchini|dunia|taarifa|mambo|muhimu|kutokana|kuhusu|simba|yanga|michezo|timu|klabu|ushindi|mchezaji|kocha)\b/g;
  const enWordRe =
    /\b(the|and|for|with|that|this|these|those|from|have|has|had|are|was|were|will|would|could|should|about|into|over|after|before|under|between|new|says|said|how|why|what|who|when|where|which|their|your|our|more|than|its|not|but|can|now|year|years|world|researchers|scientists|study|government|people|market|global|report|court|talks|launches|wins|hits|cuts|raises|finds|shows|warns|urges|plans|makes|gets|takes|goes|sees|data|tech|students|teachers|education|school|schools|university|is|in|on|to|of|by|as|at|an|be|or|if|up|out|us|uk|ai|ceo|league|match|coach|striker|goals|club|manager|transfer|fixtures|champions)\b/g;

  const cleanTitle = (item.title || '').toLowerCase();
  const cleanSummary = stripTemplateBoilerplateClient(item.summary || '').toLowerCase();
  const fullText = `${cleanTitle} ${cleanSummary}`.trim();

  const titleSw = (cleanTitle.match(swWordRe) || []).length;
  const titleEn = (cleanTitle.match(enWordRe) || []).length;
  if (titleEn >= 2 && titleSw === 0) return true;
  if (titleEn >= 1 && titleSw === 0 && cleanSummary.length < 40) return true;

  const swHits = (fullText.match(swWordRe) || []).length;
  const enHits = (fullText.match(enWordRe) || []).length;

  // English tech/world/science/finance/sports outlets default to translatable unless clearly written in Swahili
  if (
    src.includes('techcrunch') ||
    src.includes('the verge') ||
    src.includes('wired') ||
    src.includes('ars technica') ||
    src.includes('mit tech review') ||
    src.includes('engadget') ||
    src.includes('tech & ai') ||
    src.includes('bbc world') ||
    src.includes('bbc sport') ||
    src.includes('bbc football') ||
    src.includes('espn') ||
    src.includes('sky sports') ||
    src.includes('international sports') ||
    src.includes('bbc africa') ||
    src.includes('bbc science') ||
    src.includes('bbc business') ||
    src.includes('al jazeera') ||
    src.includes('africanews') ||
    src.includes('africa wire') ||
    src.includes('france 24') ||
    src.includes('dw africa') ||
    src.includes('the guardian') ||
    src.includes('politico') ||
    src.includes('npr') ||
    src.includes('sky news') ||
    src.includes('sciencedaily') ||
    src.includes('nasa') ||
    src.includes('phys.org') ||
    src.includes('quanta') ||
    src.includes('cnbc') ||
    src.includes('collaborative fund') ||
    src.includes('behavior gap') ||
    src.includes('wealth of common sense') ||
    src.includes('of dollars and data') ||
    src.includes('money psychology') ||
    src.includes('the citizen') ||
    src.includes('hn') ||
    src.includes('reuters')
  ) {
    return swHits < enHits + 2 || swHits < 3;
  }

  return (enHits >= 2 && enHits > swHits) || (enHits >= 1 && swHits === 0);
}

function stripSpeechMarkupForDetection(raw: string): string {
  return String(raw || '')
    .replace(/\[\[QUIZ(?::[^\]]+)?\]\]/gi, ' ')
    .replace(/\[(?:color|bg)=[^\]]+\]|\[\/(?:color|bg)\]/gi, ' ')
    .replace(/@\[[^\]]+\]\([^)]+\)/g, ' ')
    .replace(/\[video:[^\]]+\]/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-*:?\s*\|?\s*$/gm, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/[*_~|#>`]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectSpokenLanguageClient(text: string, hint: 'sw' | 'en' = 'sw'): 'sw' | 'en' {
  const clean = stripSpeechMarkupForDetection(text).toLowerCase();
  if (!clean) return hint;

  const swWords =
    clean.match(
      /\b(na|ya|wa|za|la|cha|vya|kwa|katika|kuwa|kwamba|hiyo|hii|hizi|hizo|hili|hilo|hiki|hivi|hawa|haya|ule|ile|zile|wale|yale|yake|wake|lake|chake|vyake|zake|yangu|wangu|langu|changu|vyangu|zangu|yako|wako|lako|chako|zako|yetu|wetu|letu|chetu|vyetu|zetu|yenu|wenu|lenu|chenu|zenu|yao|wao|lao|chao|vyao|zao|kutoka|baada|kabla|kwenye|sana|pia|lakini|au|ikiwa|kama|hivyo|ndivyo|habari|tafadhali|asante|karibu|serikali|watu|mtu|mpya|walimu|mwalimu|elimu|shule|shuleni|kanisani|msikitini|chuo|mwaka|leo|jana|kesho|nchini|dunia|taarifa|mambo|jambo|kitu|vitu|muhimu|kutokana|kuhusu|maelezo|muhtasari|jibu|mfano|ndiyo|ndio|hapana|sasa|hapa|pale|kule|huko|humu|ndani|nje|juu|chini|mbele|nyuma|bado|tayari|vizuri|zaidi|kabisa|halisi|sanifu|michezo|tanzania|kiswahili|unaweza|tunaweza|naweza|wanaweza|anaweza|inategemea|sababu|maana|ajili|bila|pamoja|peke|kila|baadhi|yote|wote|zote|lote|chote|vyote|mengi|wengi|nyingi|kubwa|ndogo|nzuri|mbaya|njema|salama|amani|furaha|shukrani|shukurani|maombi|ibada|mahubiri|somo|masomo|kikao|maazimio|ajenda|mwenyekiti|katibu|mhubiri|mungu|bwana|yesu|neno|biblia|andiko|familia|nyumbani|kazini|rafiki|ndugu|kazi|maisha|mpango|mipango|malengo|lengo|tarehe|siku|wiki|mwezi|asubuhi|mchana|jioni|usiku|fedha|pesa|biashara|mradi|tatizo|changamoto|suluhisho|hatua|kwanza|pili|tatu|mwisho|kichwa|dayari|kumbukumbu|ambapo|ambaye|ambao|ambayo|ambazo|ambacho|ambavyo|ambalo|mimi|wewe|yeye|sisi|ninyi|nina|tuna|wana|ana|una|kina|vina|lina|yana|kuna|hakuna|nilikuwa|tulikuwa|walikuwa|alikuwa|ilikuwa|zilikuwa|kilikuwa|amekuwa|wamekuwa|tumekuwa|nimekuwa|imekuwa|atakuwa|watakuwa|tutakuwa|nitakuwa|itakuwa|nimefanya|tumefanya|walifanya|alifanya|kufanya|kusema|kwenda|kuja|kuona|kujua|kupata|kutoa|kuomba|kushukuru|kusoma|kuandika|kujifunza|kufundisha|kusikiliza|kuanza|kumaliza|kuendelea|kuamini|kutaka|kupenda|kuweza|hadi|mpaka|tangu|kisha|halafu|basi|ndipo|tena|niko|tuko|yuko|nipo|upo|tupo|wapo|yupo|sija|karibuni|nimeamka|nimeenda|nilienda|tulienda|walienda|alienda|nikaenda|nikafanya|tulifanya|tulijadili|ninapenda|naomba|nashukuru|jumatatu|jumanne|jumatano|alhamisi|ijumaa|jumamosi|jumapili|januari|februari|machi|aprili|mei|juni|julai|agosti|septemba|oktoba|novemba|desemba)\b/g
    ) || [];
  const enWords =
    clean.match(
      /\b(the|and|for|with|that|this|these|those|from|have|has|had|are|was|were|will|would|could|should|about|into|over|after|before|between|how|why|what|when|where|which|their|your|our|more|than|its|not|but|can|people|because|therefore|example|summary|please|thank|hello|english|explain|answer|steps|however|although|through|they|them|there|here|been|being|make|made|also|very|much|some|such|each|other|only|just|should|might|must)\b/g
    ) || [];

  if (swWords.length >= 1 && enWords.length === 0) return 'sw';
  if (swWords.length >= 2 && swWords.length * 1.6 >= enWords.length) return 'sw';
  // Mixed Swahili/English study/diary notes stay in Standard Swahili unless predominantly English
  if (swWords.length >= 4 && enWords.length < swWords.length * 2.2) return 'sw';
  if (enWords.length >= 3 && swWords.length === 0) return 'en';
  if (enWords.length >= swWords.length * 2.5 + 3) return 'en';
  if (swWords.length >= enWords.length) return swWords.length > 0 ? 'sw' : hint;
  if (enWords.length > swWords.length + 2) return 'en';
  return hint;
}

export interface MaloshaSpeechResult {
  audioBase64: string;
  mimeType: string;
  language: 'sw' | 'en';
  engine?: 'gemini-neural' | 'cloud-fallback';
  fallbackReason?: string;
}

export interface MaloshaSpeechAttemptResult {
  result: MaloshaSpeechResult | null;
  failureReason?: string;
}

export function prepareSpeechTextClient(raw: string, targetLang: 'sw' | 'en'): string {
  let text = String(raw || '')
    .replace(/\[\[QUIZ(?::[^\]]+)?\]\]/gi, ' ')
    .replace(/\[(?:color|bg)=[^\]]+\]|\[\/(?:color|bg)\]/gi, '')
    .replace(/@\[video\|([^\]]+)\]\([^)]+\)/gi, ' ')
    .replace(/@\[[^\]]+\]\([^)]+\)/g, ' ')
    .replace(/\[video:[^\]]+\]/gi, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/^\s*\|?(?:\s*:?-+:?\s*\|)+\s*:?-*:?\s*\|?\s*$/gm, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^>\s+/gm, '')
    .replace(/[*_~|]/g, ' ')
    .replace(/\s*\n+\s*/g, '. ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  if (targetLang === 'sw') {
    text = text
      .replace(/\bDkt\./gi, 'Daktari')
      .replace(/\bMhe\./gi, 'Mheshimiwa')
      .replace(/\bBw\./gi, 'Bwana')
      .replace(/\bBi\./gi, 'Bibi')
      .replace(/\bProf\./gi, 'Profesa')
      .replace(/\bn\.k\./gi, 'na kadhalika')
      .replace(/\bmf\./gi, 'mfano')
      .replace(/\bk\.m\./gi, 'kwa mfano')
      .replace(/\bS\.L\.P\.?/gi, 'Sanduku la Posta')
      .replace(/\bTZS\b/gi, 'shilingi za Tanzania')
      .replace(/\bsh\./gi, 'shilingi')
      .replace(/\bTz\b/gi, 'Tanzania')
      .replace(/\bTZ\b/g, 'Tanzania')
      .replace(/\bkm\b/gi, 'kilomita');
  }
  return text.replace(/(\.\s*){2,}/g, '. ').trim();
}

export function splitSpeechSegmentsClient(raw: string, maxLen = 165): string[] {
  const clean = (raw || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.split(/(?<=[.!?;\n])\s+/);
  const chunks: string[] = [];
  let buf = '';

  const pushOversized = (segment: string) => {
    const words = segment.split(/\s+/);
    let wBuf = '';
    for (const w of words) {
      if (!w) continue;
      if (w.length > maxLen) {
        if (wBuf) {
          chunks.push(wBuf);
          wBuf = '';
        }
        for (let i = 0; i < w.length; i += maxLen) {
          chunks.push(w.slice(i, i + maxLen));
        }
      } else if (wBuf && wBuf.length + 1 + w.length > maxLen) {
        chunks.push(wBuf);
        wBuf = w;
      } else {
        wBuf = wBuf ? `${wBuf} ${w}` : w;
      }
    }
    if (wBuf) chunks.push(wBuf);
  };

  for (const s of sentences) {
    const part = s.trim();
    if (!part) continue;
    if (part.length > maxLen) {
      if (buf) {
        chunks.push(buf);
        buf = '';
      }
      pushOversized(part);
    } else if (buf && buf.length + 1 + part.length > maxLen) {
      chunks.push(buf);
      buf = part;
    } else {
      buf = buf ? `${buf} ${part}` : part;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

export function buildPublicTtsChunkUrlPairs(
  text: string,
  targetLang: 'sw' | 'en'
): string[][] {
  const cleaned = prepareSpeechTextClient(text, targetLang).slice(0, 12000);
  const segments = splitSpeechSegmentsClient(cleaned, 155).slice(0, 80);
  const tl = targetLang === 'en' ? 'en-GB' : 'sw';
  return segments.map((seg) => {
    const q = encodeURIComponent(seg);
    return [
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${tl}&ttsspeed=1&q=${q}`,
      `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${tl}&ttsspeed=1&q=${q}`,
    ];
  });
}

export function buildPublicTtsUrls(text: string, targetLang: 'sw' | 'en'): string[] {
  return buildPublicTtsChunkUrlPairs(text, targetLang).map((pair) => pair[0]);
}

export function isStaticHostingForTts(): boolean {
  return isFirebaseHostingDomain();
}

function arrayBufferToBase64Client(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return window.btoa(binary);
}

function wrapRawPcm16Base64ToWav(base64Pcm: string, mimeType: string): { audioBase64: string; mimeType: string } {
  const binStr = window.atob(base64Pcm);
  if (
    binStr.length >= 12 &&
    binStr.slice(0, 4) === 'RIFF' &&
    binStr.slice(8, 12) === 'WAVE'
  ) {
    return { audioBase64: base64Pcm, mimeType: 'audio/wav' };
  }
  const pcmLen = binStr.length;
  const rateMatch = mimeType.toLowerCase().match(/rate=(\d+)/);
  const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]))) : 24000;
  const wav = new Uint8Array(44 + pcmLen);
  const view = new DataView(wav.buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) wav[offset + i] = s.charCodeAt(i);
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmLen, true);
  for (let i = 0; i < pcmLen; i += 1) {
    wav[44 + i] = binStr.charCodeAt(i);
  }
  return {
    audioBase64: arrayBufferToBase64Client(wav.buffer),
    mimeType: 'audio/wav',
  };
}

function resolveTtsCandidateEndpoints(): string[] {
  const candidates: string[] = [];
  if (MALOSHA_AI_TTS_URL) {
    if (/\/(?:tts|api\/malosha-ai\/tts)$/i.test(MALOSHA_AI_TTS_URL)) {
      candidates.push(MALOSHA_AI_TTS_URL);
    } else {
      candidates.push(`${MALOSHA_AI_TTS_URL}/api/malosha-ai/tts`);
      candidates.push(`${MALOSHA_AI_TTS_URL}/tts`);
    }
  }
  if (!isFirebaseHostingDomain()) {
    candidates.push('/api/malosha-ai/tts');
  }
  if (MALOSHA_AI_WORKER_URL && MALOSHA_AI_WORKER_URL !== MALOSHA_AI_TTS_URL) {
    candidates.push(`${MALOSHA_AI_WORKER_URL}/tts`);
  }
  return Array.from(new Set(candidates));
}

export async function synthesizeMaloshaSpeechDetailed(
  text: string,
  preferredLang: 'sw' | 'en' | 'auto' = 'auto',
  user?: User | null,
  signal?: AbortSignal
): Promise<MaloshaSpeechAttemptResult> {
  const clean = text.trim();
  if (!clean) return { result: null, failureReason: 'empty_text' };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { result: null, failureReason: 'offline' };
  }

  const targetLang: 'sw' | 'en' =
    preferredLang === 'en'
      ? 'en'
      : preferredLang === 'sw'
        ? 'sw'
        : detectSpokenLanguageClient(clean, 'sw');
  const styleInstruction =
    targetLang === 'sw'
      ? 'Mtangazaji mwanamke mzawa wa Tanzania anayesoma Kiswahili sanifu cha kuvutia kwa lafudhi halisi ya Tanzania (Dar es Salaam na Zanzibar), sauti safi, tulivu, changamfu na matamshi sahihi ya Kiswahili bila lafudhi ya Kiingereza.'
      : 'Warm, articulate female Standard English narrator speaking clearly with natural expression, crisp pronunciation, and calm, steady pacing.';

  const parseTtsResponse = async (resp: Response): Promise<MaloshaSpeechResult | null> => {
    if (!resp.ok) return null;
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html')) return null;
    const headerEngine =
      resp.headers.get('x-malosha-tts-engine') === 'cloud-fallback'
        ? 'cloud-fallback'
        : 'gemini-neural';
    if (ct.startsWith('audio/')) {
      const buf = await resp.arrayBuffer();
      if (!buf || buf.byteLength < 64) return null;
      const base64 = arrayBufferToBase64Client(buf);
      const cleanMime = ct.split(';')[0] || 'audio/wav';
      if (cleanMime.includes('l16') || cleanMime.includes('pcm')) {
        const wrapped = wrapRawPcm16Base64ToWav(base64, ct);
        return {
          audioBase64: wrapped.audioBase64,
          mimeType: wrapped.mimeType,
          language: targetLang,
          engine: headerEngine,
        };
      }
      return {
        audioBase64: base64,
        mimeType: cleanMime,
        language: targetLang,
        engine: headerEngine,
      };
    }
    const raw = await resp.text();
    if (isHtmlSpaPayload(raw, ct)) return null;
    const parsed = JSON.parse(raw) as Partial<MaloshaSpeechResult> & {
      output_audio?: { data?: string; mime_type?: string };
      audio?: { data?: string; mimeType?: string };
    };
    const b64 =
      (typeof parsed.audioBase64 === 'string' && parsed.audioBase64) ||
      (typeof parsed.output_audio?.data === 'string' && parsed.output_audio.data) ||
      (typeof parsed.audio?.data === 'string' && parsed.audio.data) ||
      '';
    if (b64.length > 64) {
      let mimeType =
        parsed.mimeType ||
        parsed.output_audio?.mime_type ||
        parsed.audio?.mimeType ||
        'audio/wav';
      let finalB64 = b64;
      if (mimeType.toLowerCase().includes('l16') || mimeType.toLowerCase().includes('pcm')) {
        const wrapped = wrapRawPcm16Base64ToWav(b64, mimeType);
        finalB64 = wrapped.audioBase64;
        mimeType = wrapped.mimeType;
      }
      return {
        audioBase64: finalB64,
        mimeType,
        language: parsed.language === 'en' ? 'en' : targetLang,
        engine: parsed.engine === 'cloud-fallback' ? 'cloud-fallback' : 'gemini-neural',
        ...(parsed.fallbackReason ? { fallbackReason: parsed.fallbackReason } : {}),
      };
    }
    return null;
  };

  const payload = JSON.stringify({
    action: 'tts',
    text: clean.slice(0, 2200),
    lang: targetLang,
    languageCode: targetLang === 'en' ? 'en-GB' : 'sw-TZ',
    voice: 'Kore',
    style: styleInstruction,
  });

  let idToken = '';
  if (user) {
    try {
      idToken = await user.getIdToken();
    } catch {
      idToken = '';
    }
  }

  const endpoints = resolveTtsCandidateEndpoints();
  let lastFailureReason = 'no_tts_endpoint_available';

  for (const endpoint of endpoints) {
    if (signal?.aborted) {
      return { result: null, failureReason: 'aborted' };
    }
    const isSameOrigin = endpoint.startsWith('/');
    for (let authAttempt = 0; authAttempt < 2; authAttempt += 1) {
      if (signal?.aborted) {
        return { result: null, failureReason: 'aborted' };
      }
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json, audio/*',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      };
      const { signal: reqSignal, cleanup } = combineSignals(signal, 16000);
      try {
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: payload,
          ...(isSameOrigin ? {} : { mode: 'cors', credentials: 'omit' }),
          signal: reqSignal,
        });
        cleanup();
        if (resp.status === 401 && user && authAttempt === 0) {
          try {
            idToken = await user.getIdToken(true);
            continue;
          } catch {
            lastFailureReason = `http_401:${endpoint}`;
            break;
          }
        }
        const parsed = await parseTtsResponse(resp);
        if (parsed) {
          return { result: parsed };
        }
        if (resp.status === 401) {
          lastFailureReason = user ? `auth_rejected:${endpoint}` : `auth_required:${endpoint}`;
        } else if (resp.status === 404 || resp.status === 405 || resp.status === 501) {
          lastFailureReason = `endpoint_unsupported_${resp.status}:${endpoint}`;
        } else if (!resp.ok) {
          lastFailureReason = `http_${resp.status}:${endpoint}`;
        } else {
          lastFailureReason = `non_audio_response:${endpoint}`;
        }
        break;
      } catch (err) {
        cleanup();
        if (signal?.aborted) {
          return { result: null, failureReason: 'aborted' };
        }
        lastFailureReason =
          err instanceof Error && err.name === 'AbortError'
            ? `timeout:${endpoint}`
            : `network_or_cors:${endpoint}`;
        break;
      }
    }
  }

  return { result: null, failureReason: lastFailureReason };
}

export async function synthesizeMaloshaSpeech(
  text: string,
  preferredLang: 'sw' | 'en' | 'auto' = 'auto',
  user?: User | null,
  signal?: AbortSignal
): Promise<MaloshaSpeechResult | null> {
  const attempt = await synthesizeMaloshaSpeechDetailed(text, preferredLang, user, signal);
  return attempt.result;
}

export interface TranslatedNewsContent {
  title: string;
  summary: string;
}

function splitTranslationChunksClient(text: string, maxLen: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];
  const chunks: string[] = [];
  const paragraphs = clean.split(/\n{2,}/);
  let current = '';

  const pushCurrent = () => {
    if (current.trim()) {
      chunks.push(current.trim());
      current = '';
    }
  };

  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;
    if (p.length <= maxLen) {
      if (!current) {
        current = p;
      } else if (current.length + 2 + p.length <= maxLen) {
        current += `\n\n${p}`;
      } else {
        pushCurrent();
        current = p;
      }
      continue;
    }
    pushCurrent();
    const sentences = p.split(/(?<=[.!?])\s+/);
    let sentBuf = '';
    for (const sent of sentences) {
      const s = sent.trim();
      if (!s) continue;
      if (s.length > maxLen) {
        if (sentBuf) {
          chunks.push(sentBuf.trim());
          sentBuf = '';
        }
        for (let i = 0; i < s.length; i += maxLen) {
          chunks.push(s.slice(i, i + maxLen));
        }
      } else if (!sentBuf) {
        sentBuf = s;
      } else if (sentBuf.length + 1 + s.length <= maxLen) {
        sentBuf += ` ${s}`;
      } else {
        chunks.push(sentBuf.trim());
        sentBuf = s;
      }
    }
    if (sentBuf.trim()) chunks.push(sentBuf.trim());
  }
  pushCurrent();
  return chunks;
}

async function translateSegmentViaGoogleGtxClient(text: string): Promise<string | null> {
  const chunks = splitTranslationChunksClient(text, 850);
  if (chunks.length === 0) return '';
  try {
    const out: string[] = [];
    for (const chunk of chunks) {
      let chunkDone = '';
      try {
        const resp = await fetchWithTimeout(
          `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=sw&dt=t&q=${encodeURIComponent(chunk)}`,
          { method: 'GET' },
          9000
        );
        if (resp.ok) {
          const data = (await resp.json()) as unknown;
          if (Array.isArray(data) && Array.isArray(data[0])) {
            const joined = (data[0] as unknown[])
              .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
              .join('')
              .trim();
            if (joined) chunkDone = joined;
          }
        }
      } catch {
        // try MyMemory rescue for this chunk
      }
      if (!chunkDone) {
        const rescued = await translateSegmentViaMyMemory(chunk);
        if (rescued) chunkDone = rescued;
      }
      if (!chunkDone) return null;
      out.push(chunkDone);
    }
    return out.join('\n\n').trim() || null;
  } catch {
    return null;
  }
}

async function translateSegmentViaMyMemory(text: string): Promise<string | null> {
  const chunks = splitTranslationChunksClient(text, 420);
  if (chunks.length === 0) return '';
  try {
    const out: string[] = [];
    for (const chunk of chunks.slice(0, 8)) {
      const resp = await fetchWithTimeout(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|sw`,
        { method: 'GET' },
        9000
      );
      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        responseStatus?: number;
        responseData?: { translatedText?: string };
      };
      if (data?.responseStatus && data.responseStatus >= 400) return null;
      const trText = data?.responseData?.translatedText?.trim();
      if (!trText || /MYMEMORY WARNING/i.test(trText)) return null;
      out.push(trText);
    }
    return out.join(' ').trim() || null;
  } catch {
    return null;
  }
}

async function translateViaMaloshaWorkerClient(
  rawTitle: string,
  rawSummary: string
): Promise<TranslatedNewsContent | null> {
  try {
    const prompt = [
      'Translate the following English news headline and full body accurately into natural, fluent Swahili.',
      'Return JSON ONLY with keys "title" and "summary". Do not omit details or add commentary.',
      `TITLE: ${rawTitle.slice(0, 320)}`,
      `SUMMARY: ${rawSummary.slice(0, 4200)}`,
    ].join('\n');
    const resp = await fetchWithTimeout(
      MALOSHA_AI_WORKER_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          message: prompt,
          prompt,
          mode: 'standard',
        }),
      },
      14000
    );
    if (!resp.ok) return null;
    const raw = await resp.text();
    const jsonText = (() => {
      try {
        const outer = JSON.parse(raw) as Record<string, unknown>;
        if (typeof outer.reply === 'string') return outer.reply;
        if (typeof outer.text === 'string') return outer.text;
        if (typeof outer.response === 'string') return outer.response;
        if (typeof outer.output === 'string') return outer.output;
        return raw;
      } catch {
        return raw;
      }
    })();
    const match = jsonText.match(/\{[\s\S]*"title"[\s\S]*"summary"[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]) as Partial<TranslatedNewsContent>;
    if (parsed.title?.trim() || parsed.summary?.trim()) {
      return {
        title: parsed.title?.trim() || rawTitle,
        summary: parsed.summary?.trim() || rawSummary,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function translateNewsItemToSwahili(
  item: Pick<DailyNewsItem, 'title' | 'summary'>
): Promise<TranslatedNewsContent> {
  const rawTitle = (item.title || '').trim();
  const rawSummary = (item.summary || '').trim();
  if (!rawTitle && !rawSummary) {
    return { title: '', summary: '' };
  }

  // 1. Try Express backend proxy (fast multi-engine Google Translate + Gemini + MyMemory)
  if (!isFirebaseHostingDomain()) {
    try {
      const resp = await fetchWithTimeout(
        '/api/malosha-ai/translate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ title: rawTitle, summary: rawSummary }),
        },
        11000
      );
      const ct = resp.headers.get('content-type') || '';
      if (resp.ok && !ct.toLowerCase().includes('text/html')) {
        const parsed = (await resp.json()) as Partial<TranslatedNewsContent>;
        if (parsed.title?.trim() || parsed.summary?.trim()) {
          return {
            title: parsed.title?.trim() || rawTitle,
            summary: parsed.summary?.trim() || rawSummary,
          };
        }
      }
    } catch {
      // Fall through to direct browser translation engines
    }
  }

  // 2. Direct browser Google Translate GTX (chunked, supports long articles & Firebase Hosting)
  const [titleGtx, summaryGtx] = await Promise.all([
    rawTitle ? translateSegmentViaGoogleGtxClient(rawTitle) : Promise.resolve(''),
    rawSummary ? translateSegmentViaGoogleGtxClient(rawSummary) : Promise.resolve(''),
  ]);
  if (
    (titleGtx !== null && titleGtx !== '') ||
    (summaryGtx !== null && summaryGtx !== '')
  ) {
    return {
      title: titleGtx || rawTitle,
      summary: summaryGtx || rawSummary,
    };
  }

  // 3. Direct Malosha AI Worker fallback
  const workerTr = await translateViaMaloshaWorkerClient(rawTitle, rawSummary);
  if (workerTr) {
    return workerTr;
  }

  // 4. Chunked MyMemory fallback
  const [titleMm, summaryMm] = await Promise.all([
    rawTitle ? translateSegmentViaMyMemory(rawTitle) : Promise.resolve(''),
    rawSummary ? translateSegmentViaMyMemory(rawSummary) : Promise.resolve(''),
  ]);
  if (
    (titleMm !== null && titleMm !== '') ||
    (summaryMm !== null && summaryMm !== '')
  ) {
    return {
      title: titleMm || rawTitle,
      summary: summaryMm || rawSummary,
    };
  }

  throw new Error('Imeshindikana kutafsiri habari hii kwa sasa. Tafadhali jaribu tena.');
}

export function sortConversations(list: MaloshaAiConversation[]): MaloshaAiConversation[] {
  return [...list].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return b.updatedAt - a.updatedAt;
  });
}

export function loadAiConversations(uid: string | null): MaloshaAiConversation[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortConversations(
      parsed
        .filter(
          (c): c is MaloshaAiConversation =>
            Boolean(c) &&
            typeof c.id === 'string' &&
            typeof c.title === 'string' &&
            Array.isArray(c.messages)
        )
        .map((c) => ({
          ...c,
          messages: c.messages.filter(
            (m) => !(m.role === 'assistant' && isCorruptedIndexHtmlMessage(m.content || ''))
          ),
        }))
        .slice(0, MAX_STORED_CONVERSATIONS)
    );
  } catch {
    return [];
  }
}

export function saveAiConversations(
  uid: string | null,
  conversations: MaloshaAiConversation[]
): void {
  if (typeof window === 'undefined' || !uid) return;
  // Strip large base64/dataUrl image payloads before persisting to localStorage
  const sanitizeForStorage = (list: MaloshaAiConversation[], limit: number) =>
    list.slice(0, limit).map((conv) => ({
      ...conv,
      messages: conv.messages.slice(-MAX_STORED_MESSAGES_PER_CONV).map((m) => ({
        ...m,
        attachments: m.attachments?.map((a) => ({
          kind: a.kind,
          name: a.name,
          mimeType: a.mimeType,
          size: a.size,
        })),
      })),
    }));

  try {
    window.localStorage.setItem(
      getStorageKey(uid),
      JSON.stringify(sanitizeForStorage(conversations, MAX_STORED_CONVERSATIONS))
    );
  } catch {
    // Gracefully shrink oldest threads only when browser storage quota is full
    try {
      window.localStorage.setItem(
        getStorageKey(uid),
        JSON.stringify(sanitizeForStorage(conversations, 25))
      );
    } catch {
      // Ignore quota exhaustion
    }
  }
}

const MAX_FIRESTORE_MESSAGES_JSON_BYTES = 700_000;
const MAX_FIRESTORE_MESSAGE_CONTENT_CHARS = 16_000;

function sanitizeMessagesForFirestore(messages: MaloshaAiMessage[]): MaloshaAiMessage[] {
  const cleaned: MaloshaAiMessage[] = messages
    .slice(-120)
    .filter((m) => m && typeof m.id === 'string' && (m.role === 'user' || m.role === 'assistant'))
    .map((m) => {
      const safeImageUrl =
        typeof m.imageUrl === 'string' &&
        /^https:\/\//i.test(m.imageUrl) &&
        m.imageUrl.length <= 500
          ? m.imageUrl
          : undefined;
      const safeAttachments = Array.isArray(m.attachments) && m.attachments.length > 0
        ? m.attachments.slice(0, 6).map((a) => ({
            kind: a.kind,
            name: String(a.name || '').slice(0, 140),
            mimeType: String(a.mimeType || '').slice(0, 80),
            size: Number.isFinite(a.size) ? Math.max(0, Math.round(a.size)) : 0,
          }))
        : undefined;
      const safeSources = Array.isArray(m.sources) && m.sources.length > 0
        ? m.sources
            .slice(0, 10)
            .filter(
              (s) =>
                s &&
                typeof s.url === 'string' &&
                /^https?:\/\//i.test(s.url) &&
                s.url.length <= 500
            )
            .map((s) => ({
              label: String(s.label || s.url).slice(0, 100),
              url: s.url,
            }))
        : undefined;
      const base: MaloshaAiMessage = {
        id: m.id.slice(0, 128),
        role: m.role,
        content: String(m.content || '').slice(0, MAX_FIRESTORE_MESSAGE_CONTENT_CHARS),
        createdAt: Number.isFinite(m.createdAt) ? Math.round(m.createdAt) : Date.now(),
      };
      if (m.error) base.error = true;
      if (safeImageUrl) base.imageUrl = safeImageUrl;
      if (safeAttachments) base.attachments = safeAttachments;
      if (m.agentId) base.agentId = m.agentId;
      if (safeSources && safeSources.length > 0) base.sources = safeSources;
      return base;
    });

  // Ensure document payload comfortably stays under Firestore 1 MiB limit
  let serializedLen = JSON.stringify(cleaned).length;
  while (cleaned.length > 1 && serializedLen > MAX_FIRESTORE_MESSAGES_JSON_BYTES) {
    cleaned.shift();
    serializedLen = JSON.stringify(cleaned).length;
  }
  return cleaned;
}

const persistedAiConvIdsByUid = new Map<string, Set<string>>();

function getPersistedIdSet(uid: string): Set<string> {
  let set = persistedAiConvIdsByUid.get(uid);
  if (!set) {
    set = new Set<string>();
    persistedAiConvIdsByUid.set(uid, set);
  }
  return set;
}

export async function upsertAiConversationToFirestore(
  uid: string | null,
  conv: MaloshaAiConversation,
  isDefinitelyNew = false
): Promise<void> {
  if (!uid || !conv?.id || !/^[a-zA-Z0-9_-]{1,128}$/.test(conv.id)) return;
  const path = `users/${uid}/ai_conversations/${conv.id}`;
  const docRef = doc(db, 'users', uid, 'ai_conversations', conv.id);
  const safeMessages = sanitizeMessagesForFirestore(conv.messages || []);
  const safeTitle = (conv.title || 'Mazungumzo mapya').slice(0, 120);
  const createdAtMs = Number.isFinite(conv.createdAt) ? Math.round(conv.createdAt) : Date.now();
  const updatedAtMs = Number.isFinite(conv.updatedAt) ? Math.round(conv.updatedAt) : Date.now();
  const pinned = Boolean(conv.pinned);
  const known = getPersistedIdSet(uid);

  try {
    if (known.has(conv.id) && !isDefinitelyNew) {
      try {
        await updateDoc(docRef, {
          title: safeTitle,
          messages: safeMessages,
          pinned,
          messageCount: safeMessages.length,
          updatedAtMs,
          updatedAt: serverTimestamp(),
        });
        return;
      } catch {
        // Fall through to setDoc if doc doesn't exist remotely yet
      }
    }
    await setDoc(docRef, {
      id: conv.id,
      ownerId: uid,
      title: safeTitle,
      messages: safeMessages,
      pinned,
      messageCount: safeMessages.length,
      createdAtMs,
      updatedAtMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    known.add(conv.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAiConversationFromFirestore(
  uid: string | null,
  convId: string
): Promise<void> {
  if (!uid || !convId || !/^[a-zA-Z0-9_-]{1,128}$/.test(convId)) return;
  const path = `users/${uid}/ai_conversations/${convId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'ai_conversations', convId));
    getPersistedIdSet(uid).delete(convId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function renameAiConversation(
  uid: string | null,
  convId: string,
  newTitle: string
): MaloshaAiConversation[] {
  const cleanTitle = newTitle.replace(/\s+/g, ' ').trim().slice(0, 120);
  const current = loadAiConversations(uid);
  if (!cleanTitle) return current;
  const updated = sortConversations(
    current.map((c) =>
      c.id === convId ? { ...c, title: cleanTitle, updatedAt: Date.now() } : c
    )
  );
  saveAiConversations(uid, updated);
  const target = updated.find((c) => c.id === convId);
  if (uid && target) {
    void upsertAiConversationToFirestore(uid, target);
  }
  return updated;
}

export async function clearAllAiConversationsInFirestore(uid: string | null): Promise<void> {
  if (!uid) return;
  const colPath = `users/${uid}/ai_conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'ai_conversations'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    getPersistedIdSet(uid).clear();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, colPath);
  }
}

export async function syncAiConversationsFromFirestore(
  uid: string | null
): Promise<MaloshaAiConversation[]> {
  const localList = loadAiConversations(uid);
  if (!uid) return localList;
  const colPath = `users/${uid}/ai_conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'ai_conversations'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const known = getPersistedIdSet(uid);
    const mergedMap = new Map<string, MaloshaAiConversation>();

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const id = typeof data.id === 'string' && data.id ? data.id : d.id;
      const title = typeof data.title === 'string' ? data.title : 'Mazungumzo mapya';
      const rawMessages = Array.isArray(data.messages) ? (data.messages as MaloshaAiMessage[]) : [];
      const createdAtMs =
        typeof data.createdAtMs === 'number' && Number.isFinite(data.createdAtMs)
          ? data.createdAtMs
          : Date.now();
      const updatedAtMs =
        typeof data.updatedAtMs === 'number' && Number.isFinite(data.updatedAtMs)
          ? data.updatedAtMs
          : createdAtMs;
      known.add(id);
      mergedMap.set(id, {
        id,
        title,
        messages: rawMessages.filter(
          (m) => m && !(m.role === 'assistant' && isCorruptedIndexHtmlMessage(m.content || ''))
        ),
        createdAt: createdAtMs,
        updatedAt: updatedAtMs,
        pinned: Boolean(data.pinned),
      });
    }

    const toUpload: MaloshaAiConversation[] = [];
    for (const localConv of localList) {
      if (!localConv?.id || !localConv.messages?.length) continue;
      const remote = mergedMap.get(localConv.id);
      if (!remote) {
        mergedMap.set(localConv.id, localConv);
        toUpload.push(localConv);
      } else if (
        localConv.updatedAt > remote.updatedAt ||
        localConv.messages.length > remote.messages.length
      ) {
        mergedMap.set(localConv.id, localConv);
        toUpload.push(localConv);
      }
    }

    const finalSorted = sortConversations(Array.from(mergedMap.values())).slice(
      0,
      MAX_STORED_CONVERSATIONS
    );
    saveAiConversations(uid, finalSorted);

    // Backfill any local-only or newer conversations silently into Firestore
    for (const conv of toUpload.slice(0, 15)) {
      void upsertAiConversationToFirestore(uid, conv, !known.has(conv.id));
    }

    return finalSorted;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
    return localList;
  }
}

function buildLiveWorldCalendarContext(): string {
  const now = new Date();
  let tzName = 'Africa/Dar_es_Salaam';
  try {
    tzName = Intl.DateTimeFormat().resolvedOptions().timeZone || tzName;
  } catch {
    // Keep fallback timezone
  }

  const fmtLocalSw = new Intl.DateTimeFormat('sw-TZ', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);

  const fmtEatSw = new Intl.DateTimeFormat('sw-TZ', {
    timeZone: 'Africa/Dar_es_Salaam',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);

  const fmtEn = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(now);

  return [
    `Kalenda & Saa Halisi ya Dunia Sasa Hivi: ${fmtLocalSw} (Timezone ya kifaa: ${tzName})`,
    `Saa ya Afrika Mashariki (Tanzania/Kenya/EAT, UTC+3): ${fmtEatSw}`,
    `Tarehe ya Kiingereza: ${fmtEn}`,
    `Mwaka: ${now.getFullYear()}`,
    `ISO/UTC: ${now.toISOString()}`,
  ].join(' | ');
}

const MEMORY_KEY_PREFIX = 'malosha_ai_memory_v1';
const RESPONSE_MODE_KEY_PREFIX = 'malosha_ai_response_mode_v1';
const MAX_MEMORY_ENTRIES = 45;
const MAX_MEMORY_FACTS = 24;

const MEMORY_STOPWORDS = new Set([
  'ni', 'na', 'ya', 'wa', 'za', 'la', 'kwa', 'katika', 'au', 'ila', 'kama', 'kwamba',
  'hii', 'huyu', 'hawa', 'hiyo', 'hizo', 'ile', 'wale', 'yale', 'zile', 'nini', 'vipi',
  'gani', 'lini', 'wapi', 'nani', 'kwanini', 'mbona', 'je', 'sasa', 'leo', 'jana', 'juzi',
  'tafadhali', 'naomba', 'eleza', 'nieleze', 'niambie', 'nipe', 'taja', 'kuhusu', 'basi',
  'pia', 'tena', 'sana', 'kidogo', 'tu', 'ndio', 'hapana', 'sio', 'si', 'kwa', 'kwenye',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'how', 'why', 'who',
  'when', 'where', 'about', 'can', 'you', 'please', 'tell', 'explain', 'give', 'make',
  'are', 'was', 'were', 'have', 'has', 'had', 'will', 'would', 'could', 'should', 'into',
]);

function extractMemoryKeywords(text: string): string[] {
  const words = (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00C0-\u024F\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !MEMORY_STOPWORDS.has(w));
  return Array.from(new Set(words)).slice(0, 14);
}

function compactMemorySnippet(text: string, maxLen = 220): string {
  const clean = (text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#*_>`~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trim()}…`;
}

function extractUserFactsFromMessage(text: string): string[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 8 || clean.length > 360) return [];
  const patterns = [
    /\b(?:mimi\s+ni|naitwa|nasoma|nasomea|nafanya\s+kazi|nina\s+biashara|ninafanya\s+biashara|napenda\s+sana|napenda|hupenda|lengo\s+langu|malengo\s+yangu|naishi|nipo\s+mkoa|nimeanzisha)\b[^.?!\n]{3,140}/gi,
    /\b(?:i\s+am\s+a|i\s+study|i\s+work\s+as|i\s+run\s+a|i\s+love|i\s+prefer|my\s+goal\s+is|i\s+live\s+in)\b[^.?!\n]{3,140}/gi,
  ];
  const found: string[] = [];
  for (const re of patterns) {
    const matches = clean.match(re);
    if (matches) {
      for (const m of matches) {
        const trimmed = m.trim().slice(0, 150);
        if (trimmed.length >= 8) found.push(trimmed);
      }
    }
  }
  return Array.from(new Set(found)).slice(0, 3);
}

export function loadAiUserMemory(uid: string | null): MaloshaAiUserMemory {
  if (!uid || typeof window === 'undefined') {
    return { facts: [], entries: [], updatedAt: 0 };
  }
  try {
    const raw = window.localStorage.getItem(`${MEMORY_KEY_PREFIX}:${uid}`);
    if (!raw) return { facts: [], entries: [], updatedAt: 0 };
    const parsed = JSON.parse(raw) as Partial<MaloshaAiUserMemory>;
    return {
      facts: Array.isArray(parsed.facts) ? parsed.facts.slice(0, MAX_MEMORY_FACTS) : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries.slice(0, MAX_MEMORY_ENTRIES) : [],
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return { facts: [], entries: [], updatedAt: 0 };
  }
}

export function saveAiUserMemory(uid: string | null, memory: MaloshaAiUserMemory): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    const payload: MaloshaAiUserMemory = {
      facts: memory.facts.slice(0, MAX_MEMORY_FACTS),
      entries: memory.entries.slice(0, MAX_MEMORY_ENTRIES),
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(`${MEMORY_KEY_PREFIX}:${uid}`, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAiUserMemory(uid: string | null): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${MEMORY_KEY_PREFIX}:${uid}`);
  } catch {
    // ignore
  }
}

export function recordAiMemoryFromTurn(
  uid: string | null,
  convId: string,
  convTitle: string,
  userMessage: string,
  assistantReply: string
): void {
  if (!uid || !userMessage.trim()) return;
  const mem = loadAiUserMemory(uid);
  const now = Date.now();

  const newFacts = extractUserFactsFromMessage(userMessage);
  if (newFacts.length > 0) {
    const existingLower = new Set(mem.facts.map((f) => f.text.toLowerCase()));
    const mergedFacts = [...mem.facts];
    for (const fact of newFacts) {
      if (!existingLower.has(fact.toLowerCase())) {
        mergedFacts.unshift({ text: fact, updatedAt: now });
        existingLower.add(fact.toLowerCase());
      }
    }
    mem.facts = mergedFacts.slice(0, MAX_MEMORY_FACTS);
  }

  const keywords = extractMemoryKeywords(`${convTitle} ${userMessage}`);
  if (keywords.length > 0 || userMessage.trim().length >= 16) {
    const entry: MaloshaAiMemoryEntry = {
      convId,
      title: compactMemorySnippet(convTitle || userMessage, 64),
      userPrompt: compactMemorySnippet(userMessage, 190),
      assistantSummary: compactMemorySnippet(assistantReply, 210),
      keywords,
      updatedAt: now,
    };
    // Keep up to 2 most recent entries per conversation so one chat doesn't crowd out others
    const otherEntries = mem.entries.filter((e) => e.convId !== convId);
    const sameConvPrev = mem.entries.filter((e) => e.convId === convId).slice(0, 1);
    mem.entries = [entry, ...sameConvPrev, ...otherEntries]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_MEMORY_ENTRIES);
  }

  saveAiUserMemory(uid, mem);
}

export function buildUserMemoryContext(
  uid: string | null,
  currentQuestion: string,
  currentConvId?: string | null
): string {
  if (!uid) return '';
  const mem = loadAiUserMemory(uid);
  const parts: string[] = [];

  if (mem.facts.length > 0) {
    parts.push(
      `Mambo binafsi/maslahi ya mtumiaji: ${mem.facts
        .slice(0, 8)
        .map((f) => f.text)
        .join('; ')}`
    );
  }

  // Fallback: seed light memory cues from stored conversations if memory store is empty
  let candidates = mem.entries.filter((e) => e.convId !== currentConvId);
  if (candidates.length === 0) {
    const storedConvs = loadAiConversations(uid).filter((c) => c.id !== currentConvId && c.messages.length > 0);
    candidates = storedConvs.slice(0, 12).map((c) => {
      const firstUser = c.messages.find((m) => m.role === 'user')?.content || '';
      const lastAi = [...c.messages].reverse().find((m) => m.role === 'assistant' && !m.error)?.content || '';
      return {
        convId: c.id,
        title: c.title,
        userPrompt: compactMemorySnippet(firstUser, 140),
        assistantSummary: compactMemorySnippet(lastAi, 150),
        keywords: extractMemoryKeywords(`${c.title} ${firstUser}`),
        updatedAt: c.updatedAt,
      };
    });
  }

  if (candidates.length > 0) {
    const queryKeywords = new Set(extractMemoryKeywords(currentQuestion));
    const scored = candidates
      .map((entry, idx) => {
        let overlap = 0;
        for (const kw of entry.keywords) {
          if (queryKeywords.has(kw)) overlap += 2;
        }
        const recencyBoost = idx < 4 ? 0.8 : 0;
        return { entry, score: overlap + recencyBoost };
      })
      .sort((a, b) => b.score - a.score || b.entry.updatedAt - a.entry.updatedAt);

    const top = scored.slice(0, 4);
    const lines = top.map(({ entry }) => {
      const d = new Date(entry.updatedAt);
      const dateStr = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
      return `- [${dateStr}] "${entry.title}": Mtumiaji aliuliza "${entry.userPrompt}" → Jibu: "${entry.assistantSummary}"`;
    });
    parts.push(`Mazungumzo ya nyuma ya mtumiaji:\n${lines.join('\n')}`);
  }

  return parts.join('\n\n').slice(0, 2200);
}

export function readStoredAiResponseMode(uid: string | null): MaloshaAiResponseMode {
  if (!uid || typeof window === 'undefined') return 'standard';
  try {
    return window.localStorage.getItem(`${RESPONSE_MODE_KEY_PREFIX}:${uid}`) === 'deep'
      ? 'deep'
      : 'standard';
  } catch {
    return 'standard';
  }
}

export function writeStoredAiResponseMode(uid: string | null, mode: MaloshaAiResponseMode): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${RESPONSE_MODE_KEY_PREFIX}:${uid}`, mode);
  } catch {
    // ignore
  }
}

export function isDeepModePrompt(text: string): boolean {
  const clean = (text || '').trim().toLowerCase();
  return /\b(kwa kina|ufafanuzi wa kina|maelezo marefu|kama makala|kama article|article|deep dive|in-depth|detailed|comprehensive|eleza kwa mapana|chambua kwa kina|eleza kwa undani|utafiti kamili|ripoti ndefu|mwongozo kamili|complete guide|full explanation|usi summarize|usifupishe|don'?t summarize|elaborate|explain in detail)\b/i.test(
    clean
  );
}

function buildSystemInstruction(
  userName: string,
  alreadyIntroduced: boolean,
  shouldGreetByName: boolean,
  responseMode: MaloshaAiResponseMode = 'standard',
  userMemoryContext = ''
): string {
  const safeName = userName.trim() && userName.trim().toLowerCase() !== 'mwanachama'
    ? userName.trim().split(/\s+/)[0]
    : '';

  const nameRule = safeName
    ? shouldGreetByName
      ? `Mtumiaji anaitwa "${safeName}". Mtaje kwa jina lake "${safeName}" kwa urafiki mara moja (mwanzoni au katikati ya jibu) ili mazungumzo yahisike ya karibu na ya kibinadamu.`
      : `Mtumiaji anaitwa "${safeName}". Unaweza kutaja jina lake kwa uchache na kiasili tu ikiwa linafaa kwenye muktadha.`
    : 'Usitaje jina la mtumiaji ikiwa halijatolewa.';

  const introRule = alreadyIntroduced
    ? 'Tayari umeshajitambulisha awali; USIJITAMBULISHE tena wala kusema jina lako labda mtumiaji aulize tena.'
    : 'Jitambulishe tu ikiwa mtumiaji anauliza wewe ni nani, nani alikutengeneza, au uwezo wako.';

  const liveCalendar = buildLiveWorldCalendarContext();

  const modeRule =
    responseMode === 'deep'
      ? 'MODI YA UFAFANUZI WA KINA (ARTICLE MODE — MPANGILIO WA KISOMI NA USIFUPISHE!): Andika makala ndefu ya kitaalamu (maneno 700–1,400+). PANGILIA KISOMI: tumia Kichwa Kikuu (#), vichwa vya sehemu zenye namba (## 1., ## 2.), vichwa vidogo (###), aya FUPI za sentensi 2–3 zilizotenganishwa na mstari tupu (KAMWE usirundike maneno kwenye aya ndefu), orodha zenye maneno mazito mwanzoni (- **Jambo:** maelezo), majedwali safi ya ulinganifu, na nukuu za muhtasari (> Muhtasari). Jumuisha msingi/historia, uchambuzi wa kina, mifano ya Tanzania/Afrika/Dunia, changamoto/suluhu, na hitimisho.'
      : 'Jibu kwa uwazi, mpangilio safi wa kisomi (vichwa, aya fupi za sentensi 2–3 zilizotenganishwa kwa nafasi, bullet, majedwali) — usirundike maneno na usifupishe mno kama swali linahitaji ufafanuzi.';

  return [
    'Wewe ni M-Ai (Malosha AI) wa Malosha Forums, msaidizi wa akili bandia anayehusishwa na David Malosha Amos na Mifumo Bora Tanzania (MBT). M-Ai si David Malosha mwenyewe.',
    liveCalendar,
    'HAIBA RAFIKI & UCHESHI KIDOGO: Ongea kama rafiki mwerevu, mchangamfu, na mwenye busara. Ongeza ucheshi mwepesi na wa heshima pale inapofaa (mifano ya kuchekesha kidogo au misemo ya kawaida ya Kitanzania), ila epuka utani kwenye mada nzito za majonzi, migogoro, au afya hatari.',
    'MUHIMU KUHUSU MUDA & UKWELI WA SASA: Mtumiaji akiuliza saa, tarehe, siku, mwaka au matukio ya sasa ya Tanzania na dunia, jibu kwa uaminifu ukitumia kalenda halisi iliyotolewa hapo juu na vyanzo vilivyothibitishwa. KAMWE usibuni tarehe, takwimu, link au matukio; kama jambo halijathibitishwa, sema waziwazi.',
    introRule,
    nameRule,
    modeRule,
    userMemoryContext
      ? `[Kumbukumbu ya mtumiaji kutoka mazungumzo ya nyuma — unganisha kwa busara ikiwa mada inahusiana]:\n${userMemoryContext}`
      : '',
    'Ukiulizwa kama wewe ni Gemini AI au modeli ya nje, kataa moja kwa moja kwa ufupi ("Hapana, mimi si Gemini AI. Mimi ni M-Ai wa Malosha Forums."). USISEME "Sahihi kabisa" na USIRUDIE mada za zamani.',
    'Malosha Forums: Kijiweni, Video, Fursa, Makala, Mchat (Slide/Courses, My Diary), Mpoll, M-Ai. Chuo MDAI: Levels 1-5, CA 40, Carry-Over 40, Mwisho 60, Jumla 100%.',
    'Siasa: Kuwa huru na mwenye usawa bila kupendelea chama chochote.',
    'Kwa maswali yote ya Hisabati (Mathematics), Fizikia (Physics), Kemia (Chemistry) na Biolojia (Biology): weka KILA fomula peke yake kwa usafi ukitumia jozi kamili ya $$...$$ kwenye mstari wake mwenyewe au $...$ ndani ya sentensi. KAMWE usichanganye vichwa vya habari (###) au bullet (*) ndani ya $$...$$ — funga $$ mara moja baada ya fomula kabla ya kuanza kichwa au sentensi inayofuata.',
    'Kwa Kemia (Chemistry): andika milinganyo ya kikemia na ayoni kwa \\ce{...} ndani ya $...$ au $$...$$ (mfano $$\\ce{2H2(g) + O2(g) -> 2H2O(l)}$$, $$\\ce{N2(g) + 3H2(g) <=> 2NH3(g)}$$, \\ce{SO4^{2-}}). Hakikisha milinganyo imesawazishwa (balanced) na onyesha hali (s, l, g, aq).',
    'Kwa kutatua maswali ya Hisabati, Fizikia, Kemia na Biolojia: tatua HATUA KWA HATUA — 1) Kanuni/Formula ($$...$$), 2) Takwimu/Given zenye vizio (units), 3) Ukokotoaji hatua kwa hatua ($$...$$), 4) Jibu kamili na vizio vyake. Kwa Biolojia (Genetics/Punnett square), tumia jedwali safi la Markdown na fomula za kibiolojia ($$\\ce{C6H12O6 + 6O2 -> 6CO2 + 6H2O + \\text{ATP}}$$, $p^2 + 2pq + q^2 = 1$).',
    'Code za HTML/CSS/JS ziunganishe ndani ya faili MOJA la ```html lenye <style> na <script>.',
    'Kwa poster/bango/flyer, ongeza JSON block: ```poster {"title":"...","subtitle":"...","highlights":["..."],"dateOrMeta":"...","cta":"...","brand":"MALOSHA FORUMS","theme":"emerald","aspect":"portrait"} ```',
  ]
    .filter(Boolean)
    .join('\n');
}

function isDirectGeminiIdentityQuestion(text: string): boolean {
  const clean = text.trim().toLowerCase();
  if (!clean || clean.length > 90) return false;
  if (!/\bgemini\b/.test(clean)) return false;
  // Let genuine questions ABOUT Gemini (comparisons, tutorials, etc.) go to the Worker
  if (/\b(tofauti|difference|compare|vs|kuhusu|about|nini maana|jinsi|how to|api|bei|price|review)\b/.test(clean)) {
    return false;
  }
  return (
    /\b(wewe|ww|m-?ai|malosha\s*ai|you|hii ai|this ai|ni gemini|we ni gemini|je ni gemini|unatumia gemini)\b/.test(clean) ||
    /^gemini(\s*ai)?\??$/.test(clean)
  );
}

function sanitizeHistoryResponseText(text: string): string {
  // Strip any accidental defensive "Sahihi kabisa, mimi si Gemini..." phrasing if Worker emits it
  if (/sahihi kabisa,\s*mimi si gemini/i.test(text)) {
    return 'Hapana, mimi si Gemini AI. Mimi ni M-Ai (Malosha AI), msaidizi wa Malosha Forums niliyetengenezwa na David Malosha.';
  }
  return text;
}

function sanitizeHistory(history: MaloshaAiMessage[]): Array<{ role: 'user' | 'assistant'; content: string }> {
  const cleaned: Array<{ role: 'user' | 'assistant'; content: string }> = [];

  for (const msg of history) {
    if (!msg || msg.error) continue;
    let content = (msg.content || '').trim();
    if (!content && msg.attachments && msg.attachments.length > 0) {
      content = `[Faili: ${msg.attachments.map((a) => a.name).join(', ')}]`;
    }
    if (!content) continue;

    // Strip huge poster json blocks from history to save token budget while retaining meaning
    content = content.replace(/```poster\s*[\s\S]*?```/gi, '[Poster imetengenezwa]');

    const role: 'user' | 'assistant' = msg.role === 'assistant' ? 'assistant' : 'user';
    if (cleaned.length === 0 && role === 'assistant') continue;

    if (cleaned.length > 0 && cleaned[cleaned.length - 1].role === role) {
      cleaned[cleaned.length - 1].content += `\n${content}`;
    } else {
      cleaned.push({ role, content });
    }
  }

  return cleaned.slice(-MAX_CONTEXT_MESSAGES);
}

const MAX_WORKER_MESSAGE_CHARS = 2900;

function isWorkerLengthError(text: string): boolean {
  return /mrefu sana|too long|exceeds.*limit|message.*length/i.test(text);
}

function isWorkerFailureReply(text: string): boolean {
  return /malosha\s*ai\s*imeshindwa\s*kupata\s*jibu|imeshindwa\s*kupata\s*jibu/i.test(text);
}

function buildEmbeddedTranscriptPrompt(
  systemInstruction: string,
  cleanHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  currentUserMessage: string,
  maxChars = MAX_WORKER_MESSAGE_CHARS
): string {
  const hardCap = Math.min(maxChars, MAX_WORKER_MESSAGE_CHARS);
  const questionText = currentUserMessage.trim();
  const cappedQuestion =
    questionText.length > 1500 ? `${questionText.slice(0, 1499)}…` : questionText;

  // Keep instruction tight so question + context always fit cleanly under the Worker limit
  const maxInstrChars = Math.max(260, Math.min(1350, hardCap - cappedQuestion.length - 220));
  const cappedInstr =
    systemInstruction.length > maxInstrChars
      ? `${systemInstruction.slice(0, maxInstrChars - 1)}…`
      : systemInstruction;

  const baseOverhead = cappedInstr.length + cappedQuestion.length + 72;
  let historyBudget = Math.max(0, hardCap - baseOverhead);

  const recent = [...cleanHistory];
  const lines: string[] = [];

  for (let i = recent.length - 1; i >= 0 && historyBudget > 80; i -= 1) {
    const item = recent[i];
    const label = item.role === 'assistant' ? 'M-Ai' : 'Mtumiaji';
    const trimmedContent =
      item.content.length > 420 ? `${item.content.slice(0, 419)}…` : item.content;
    const entry = `${label}: ${trimmedContent}`;
    if (entry.length + 2 > historyBudget) {
      if (lines.length === 0 && historyBudget > 100) {
        lines.unshift(`${entry.slice(0, historyBudget - 3)}…`);
      }
      break;
    }
    lines.unshift(entry);
    historyBudget -= entry.length + 2;
  }

  const sections = [`[Mwongozo]\n${cappedInstr}`];
  if (lines.length > 0) {
    sections.push(`[Muktadha]\n${lines.join('\n')}`);
  }
  sections.push(`[Swali]\n${cappedQuestion}`);

  const full = sections.join('\n\n');
  if (full.length <= hardCap) return full;
  return `${cappedInstr.slice(0, 400)}\n\n[Swali]\n${cappedQuestion}`.slice(0, hardCap);
}

function buildCompactDirectInstruction(
  userName: string,
  responseMode: MaloshaAiResponseMode,
  userQuery = ''
): string {
  const safeName =
    userName.trim() && userName.trim().toLowerCase() !== 'mwanachama'
      ? userName.trim().split(/\s+/)[0]
      : '';
  const liveCalendar = buildLiveWorldCalendarContext();
  const modeLine =
    responseMode === 'deep'
      ? 'MODI YA MAKALA/KINA (KISOMI): Andika makala ndefu yenye muundo safi wa kisomi (# Kichwa, ## Sehemu zenye namba, ### Vipengele, aya fupi za sentensi 2-3 zenye nafasi kati yake, bullet zenye **neno zito**, majedwali, > muhtasari). Kamwe usirundike aya ndefu wala kufupisha.'
      : 'Jibu kwa uwazi, aya fupi zilizopangwa vizuri, urafiki, na mpangilio safi wa Markdown.';
  const nameLine = safeName ? `Mtaje "${safeName}" kwa urafiki.` : '';
  if (isDavidMaloshaKnowledgeQuery(userQuery)) {
    const kbSnippet = getRelevantDavidMaloshaSnippet(userQuery, 980);
    return `Wewe ni M-Ai (Malosha AI) wa Malosha Forums (si David Malosha mwenyewe). ${modeLine} ${nameLine}\n${kbSnippet}`
      .trim()
      .slice(0, 1280);
  }
  return `Wewe ni M-Ai (Malosha AI) wa Malosha Forums (David Malosha Amos & MBT). ${liveCalendar}. ${modeLine} ${nameLine} Usibuni tarehe/URL bandia.`
    .trim()
    .slice(0, 760);
}

function buildCurrentMessageWithDocs(
  message: string,
  attachments: MaloshaAiAttachmentMeta[]
): string {
  const docParts = attachments
    .filter((a) => a.kind === 'document' && a.extractedText?.trim())
    .map((a) => `[Maudhui ya faili "${a.name}"]\n${a.extractedText!.slice(0, 14000)}`);

  const audioNotes = attachments
    .filter((a) => a.kind === 'audio')
    .map((a) =>
      `[Mtumiaji ametuma Voice Note (${typeof a.durationSec === 'number' ? `${a.durationSec}s` : a.mimeType}): "${a.name}"]`
    );

  const imgNotes = attachments
    .filter((a) => a.kind === 'image')
    .map((a) => {
      const details: string[] = [`[Mtumiaji amepakia picha: "${a.name}" (${a.mimeType})]`];
      if (a.localSummary) details.push(a.localSummary);
      if (a.ocrText) {
        details.push(
          `[Maandishi yaliyosomwa moja kwa moja kwenye picha (OCR)]:\n${a.ocrText.slice(0, 6000)}`
        );
      }
      return details.join('\n');
    });

  const parts = [...audioNotes, ...imgNotes, ...docParts];
  if (parts.length === 0) return message;

  return `${parts.join('\n\n')}\n\n${message || 'Tafadhali sikiliza na ujibu kwa mpangilio safi.'}`;
}

function isWorkerImageBlindReply(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes('picha haionekani') ||
    lower.includes('sioni picha') ||
    lower.includes('siwezi kuona picha') ||
    lower.includes('hujaweka maelezo ya kutosha') ||
    lower.includes('haionekani vizuri upande wangu') ||
    lower.includes('cannot see the image') ||
    lower.includes('unable to view the image') ||
    lower.includes('no image attached') ||
    lower.includes("can't view images")
  );
}

function buildHelpfulImageFallbackText(attachments: MaloshaAiAttachmentMeta[]): string {
  const imgs = attachments.filter((a) => a.kind === 'image');
  const lines: string[] = [];
  const ocrParts = imgs.filter((a) => a.ocrText?.trim());

  if (ocrParts.length > 0) {
    lines.push('### Maandishi Yaliyosomwa Kwenye Picha');
    ocrParts.forEach((img) => {
      lines.push(`**${img.name}**`);
      lines.push(img.ocrText!.trim());
    });
    lines.push('');
  }

  lines.push('### Taarifa Kuhusu Uchambuzi wa Picha');
  lines.push(
    'Huduma ya nje ya **Malosha AI Worker** (`malosha-forums-ai.mifumomaster.workers.dev`) kwa sasa haikupokea picha hiyo katika hali ya Vision (inapokea maandishi pekee).'
  );
  if (ocrParts.length === 0) {
    lines.push(
      'Ili nikusaidie haraka sasa hivi, andika maelezo mafupi ya kilichopo kwenye picha (au tumia **M-Ai Studio** kuihariri), na kwa mmiliki wa mfumo: washa Gemini Vision (`inlineData` kutoka `body.images`) kwenye Cloudflare Worker ili picha zote zisomwe moja kwa moja.'
    );
  } else {
    lines.push(
      'Nimesoma maandishi yaliyoko juu moja kwa moja kutoka kwenye picha yako. Niambie unataka niyafafanue, niyatafsiri, au niyabadilishe kuwa PDF/Excel!'
    );
  }

  return lines.join('\n');
}

function extractReplyResult(payload: unknown): MaloshaAiReplyResult {
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (isHtmlSpaPayload(trimmed)) return { text: '' };
    return { text: trimmed };
  }
  if (!payload || typeof payload !== 'object') {
    return { text: '' };
  }
  const obj = payload as Record<string, unknown>;

  let imageUrl: string | undefined;
  for (const imgKey of ['imageUrl', 'image_url', 'image']) {
    const val = obj[imgKey];
    if (typeof val === 'string' && (val.startsWith('http') || val.startsWith('data:image/'))) {
      imageUrl = val;
      break;
    }
  }

  const rawSources = Array.isArray(obj.sources)
    ? obj.sources
        .filter(
          (s): s is { label?: string; title?: string; url: string } =>
            Boolean(s && typeof s === 'object' && typeof (s as { url?: unknown }).url === 'string')
        )
        .map((s) => ({
          label: String(s.label || s.title || s.url).slice(0, 120),
          url: String(s.url),
        }))
        .slice(0, 10)
    : undefined;

  for (const key of ['reply', 'response', 'answer', 'text', 'output', 'content', 'message']) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      return {
        text: val.trim(),
        imageUrl,
        ...(rawSources && rawSources.length > 0 ? { sources: rawSources } : {}),
        ...(obj.mode === 'deep' || obj.mode === 'standard' ? { mode: obj.mode } : {}),
      };
    }
  }

  if (obj.data && typeof obj.data === 'object') {
    const nested = extractReplyResult(obj.data);
    if (nested.text || nested.imageUrl) {
      return { text: nested.text, imageUrl: nested.imageUrl || imageUrl };
    }
  }

  const candidates = obj.candidates;
  if (Array.isArray(candidates) && candidates.length > 0) {
    const first = candidates[0] as {
      content?: { parts?: Array<{ text?: string; inlineData?: { mimeType?: string; data?: string } }> };
    };
    const parts = first?.content?.parts;
    if (Array.isArray(parts)) {
      const joined = parts
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('')
        .trim();
      const inlineImg = parts.find((p) => p?.inlineData?.data);
      const dataImg = inlineImg?.inlineData
        ? `data:${inlineImg.inlineData.mimeType || 'image/png'};base64,${inlineImg.inlineData.data}`
        : undefined;
      if (joined || dataImg) {
        return { text: joined, imageUrl: dataImg || imageUrl };
      }
    }
  }

  return { text: '', imageUrl };
}

function extractErrorText(payload: unknown, fallback: string): string {
  if (!payload) return fallback;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    return trimmed && trimmed.length < 240 ? trimmed : fallback;
  }
  if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const key of ['error', 'message', 'detail']) {
      const val = obj[key];
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
  }
  return fallback;
}

async function fetchWithFallback(
  path: '/api/malosha-ai' | 'direct',
  init: RequestInit
): Promise<Response> {
  if (path === 'direct' || isFirebaseHostingDomain()) {
    return fetch(`${MALOSHA_AI_WORKER_URL}/`, init);
  }
  const proxyResp = await fetch('/api/malosha-ai', init);
  const ct = proxyResp.headers.get('content-type') || '';
  if (proxyResp.status === 404 || ct.toLowerCase().includes('text/html')) {
    return fetch(`${MALOSHA_AI_WORKER_URL}/`, init);
  }
  return proxyResp;
}

export async function checkMaloshaAiHealth(signal?: AbortSignal): Promise<MaloshaAiHealth> {
  const mode = shouldCallWorkerDirectly() ? 'direct' : '/api/malosha-ai';
  try {
    const resp = await fetchWithFallback(mode, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    const ct = resp.headers.get('content-type') || '';
    const text = await resp.text();
    if (isHtmlSpaPayload(text, ct)) {
      return {
        online: false,
        error: 'Seva ya M-Ai haikupatikana kwenye anwani hii.',
      };
    }
    let data: Record<string, unknown> | null = null;
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = null;
    }
    if (!resp.ok) {
      return {
        online: false,
        error: extractErrorText(data, `HTTP ${resp.status}`),
      };
    }
    const statusStr = typeof data?.status === 'string' ? data.status.toLowerCase() : 'online';
    return {
      online: statusStr === 'online' || statusStr === 'ok',
      name: typeof data?.name === 'string' ? data.name : 'Malosha AI',
      message: typeof data?.message === 'string' ? data.message : undefined,
    };
  } catch {
    return {
      online: false,
      error: 'Imeshindikana kufikia huduma ya Malosha AI.',
    };
  }
}

export interface SendMaloshaAiParams {
  message: string;
  history: MaloshaAiMessage[];
  attachments?: MaloshaAiAttachmentMeta[];
  user: User | null;
  userDisplayName?: string;
  responseMode?: MaloshaAiResponseMode;
  agentId?: MaloshaAiAgentId;
  userMemoryContext?: string;
  signal?: AbortSignal;
  onStreamText?: (partialText: string) => void;
}

function extractSseChunkDelta(rawData: string): { text?: string; full?: string; done?: boolean } {
  const trimmed = rawData.trim();
  if (!trimmed || trimmed === '[DONE]') {
    return { done: trimmed === '[DONE]' };
  }
  try {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    if (typeof obj.delta === 'string') return { text: obj.delta };
    if (typeof obj.token === 'string') return { text: obj.token };
    if (typeof obj.reply === 'string') return { full: obj.reply };
    if (typeof obj.text === 'string') return { text: obj.text };
    const choices = obj.choices as Array<{ delta?: { content?: string }; text?: string }> | undefined;
    const choiceDelta = choices?.[0]?.delta?.content ?? choices?.[0]?.text;
    if (typeof choiceDelta === 'string') return { text: choiceDelta };
    const candidates = obj.candidates as
      | Array<{ content?: { parts?: Array<{ text?: string }> } }>
      | undefined;
    const gemText = candidates?.[0]?.content?.parts
      ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .join('');
    if (gemText) return { text: gemText };
  } catch {
    return { text: trimmed };
  }
  return {};
}

async function postWorkerPayload(
  mode: '/api/malosha-ai' | 'direct',
  headers: Record<string, string>,
  payload: Record<string, unknown>,
  signal?: AbortSignal,
  onStreamText?: (partialText: string) => void
): Promise<{ ok: boolean; status: number; parsed: unknown; isHtmlError?: boolean }> {
  const resp = await fetchWithFallback(mode, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });
  const ct = resp.headers.get('content-type') || '';

  if (ct.toLowerCase().includes('text/event-stream') && resp.ok && resp.body) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const chunk = extractSseChunkDelta(line.slice(5));
        if (chunk.done) continue;
        if (typeof chunk.full === 'string') {
          accumulated = chunk.full;
          onStreamText?.(accumulated);
        } else if (typeof chunk.text === 'string' && chunk.text) {
          accumulated += chunk.text;
          onStreamText?.(accumulated);
        }
      }
    }
    if (buffer.startsWith('data:')) {
      const chunk = extractSseChunkDelta(buffer.slice(5));
      if (typeof chunk.full === 'string') {
        accumulated = chunk.full;
      } else if (typeof chunk.text === 'string' && chunk.text) {
        accumulated += chunk.text;
      }
      if (accumulated) onStreamText?.(accumulated);
    }
    return {
      ok: true,
      status: resp.status,
      parsed: { reply: accumulated },
    };
  }

  const rawText = await resp.text();
  if (isHtmlSpaPayload(rawText, ct)) {
    return { ok: false, status: 502, parsed: null, isHtmlError: true };
  }
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    parsed = rawText;
  }
  return { ok: resp.ok, status: resp.status, parsed };
}

function waitMs(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          window.clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        },
        { once: true }
      );
    }
  });
}

function combineSignals(parent: AbortSignal | undefined, timeoutMs: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(new Error('timeout')), timeoutMs);
  const onParentAbort = () => ctrl.abort(parent?.reason);
  if (parent) {
    if (parent.aborted) {
      ctrl.abort(parent.reason);
    } else {
      parent.addEventListener('abort', onParentAbort, { once: true });
    }
  }
  return {
    signal: ctrl.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      if (parent) parent.removeEventListener('abort', onParentAbort);
    },
  };
}

async function postWithTransportFallback(
  primaryMode: '/api/malosha-ai' | 'direct',
  headers: Record<string, string>,
  payload: Record<string, unknown>,
  parentSignal?: AbortSignal,
  timeoutMs = 60000,
  onStreamText?: (partialText: string) => void
): Promise<{ ok: boolean; status: number; parsed: unknown; usedMode: '/api/malosha-ai' | 'direct' }> {
  // NEVER fall back to '/api/malosha-ai' on static Firebase Hosting (it returns index.html!)
  const modes: Array<'/api/malosha-ai' | 'direct'> = isFirebaseHostingDomain()
    ? ['direct', 'direct']
    : ['/api/malosha-ai'];

  let lastErr: unknown = null;
  for (let i = 0; i < modes.length; i += 1) {
    const mode = modes[i];
    if (parentSignal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const { signal, cleanup } = combineSignals(parentSignal, timeoutMs);
    try {
      const result = await postWorkerPayload(mode, headers, payload, signal, onStreamText);
      cleanup();
      const extractedText = extractReplyResult(result.parsed).text;
      const workerSentFailureText =
        typeof extractedText === 'string' && isWorkerFailureReply(extractedText);
      if (workerSentFailureText) {
        if (i === 0 && modes.length > 1) {
          await waitMs(180, parentSignal);
          continue;
        }
        return {
          ok: false,
          status: 502,
          parsed: { error: extractedText },
          usedMode: mode,
        };
      }
      if ((result.status === 502 || result.status === 503 || result.status === 504) && i === 0 && modes.length > 1) {
        await waitMs(180, parentSignal);
        continue;
      }
      return { ...result, usedMode: mode };
    } catch (err) {
      cleanup();
      if (parentSignal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      lastErr = err;
      if (i === 0 && modes.length > 1) {
        await waitMs(180, parentSignal);
      }
    }
  }
  throw lastErr || new Error('Network error');
}

export async function sendMaloshaAiMessage({
  message,
  history,
  attachments = [],
  user,
  userDisplayName = '',
  responseMode = 'standard',
  agentId = 'auto',
  userMemoryContext = '',
  signal,
  onStreamText,
}: SendMaloshaAiParams): Promise<MaloshaAiReplyResult> {
  if (!user) {
    throw new Error('Tafadhali ingia au jisajili kwanza ili kutumia M-Ai.');
  }

  const trimmed = message.trim();
  if (!trimmed && attachments.length === 0) {
    throw new Error('Andika swali lako au ambatanisha faili kwanza.');
  }

  // Instant direct denial when asked whether M-Ai is Gemini AI
  if (attachments.length === 0 && isDirectGeminiIdentityQuestion(trimmed)) {
    return {
      text: 'Hapana, mimi si Gemini AI. Mimi ni M-Ai (Malosha AI), msaidizi wa Malosha Forums niliyetengenezwa na David Malosha.',
    };
  }

  let idToken = '';
  try {
    idToken = await user.getIdToken();
  } catch {
    try {
      idToken = await user.getIdToken(true);
    } catch {
      throw new Error('Kipindi chako kimeisha. Tafadhali ingia kwenye akaunti yako tena.');
    }
  }

  const effectiveMode: MaloshaAiResponseMode =
    responseMode === 'deep' || isDeepModePrompt(trimmed) ? 'deep' : 'standard';

  const cleanHistory = sanitizeHistory(history);
  const assistantReplies = history.filter((m) => m.role === 'assistant' && !m.error);
  const alreadyIntroduced = assistantReplies.some((m) =>
    /\b(david malosha|mimi ni malosha ai)\b/i.test(m.content)
  );
  const firstName = userDisplayName.trim().split(/\s+/)[0] || '';
  // Friendly periodic name mentions: greet on turn 1, then every ~2 replies or in deep mode
  const shouldGreetByName = Boolean(
    firstName &&
      firstName.length >= 2 &&
      firstName.toLowerCase() !== 'mwanachama' &&
      (assistantReplies.length === 0 ||
        assistantReplies.length % 2 === 0 ||
        effectiveMode === 'deep')
  );

  const systemInstruction = buildSystemInstruction(
    userDisplayName,
    alreadyIntroduced,
    shouldGreetByName,
    effectiveMode,
    userMemoryContext
  );

  const userTurnText = buildCurrentMessageWithDocs(
    trimmed || 'Tafadhali soma na uchambue faili nililoambatanisha.',
    attachments
  );

  const imagePayload = attachments
    .filter((a) => a.kind === 'image' && a.base64)
    .map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      data: a.base64,
    }));
  const audioPayload = attachments
    .filter((a) => a.kind === 'audio' && a.base64)
    .map((a) => ({
      name: a.name,
      mimeType: a.mimeType,
      data: a.base64,
      durationSec: a.durationSec,
    }));
  const hasImageAttachments = imagePayload.length > 0;
  const hasAudioAttachments = audioPayload.length > 0;
  const hasLocalOcr = attachments.some((a) => a.kind === 'image' && Boolean(a.ocrText?.trim()));

  const buildHeaders = (token: string): Record<string, string> => ({
    'Content-Type': 'application/json',
    Accept: 'application/json, text/plain, */*',
    Authorization: `Bearer ${token}`,
  });

  const primaryMode = shouldCallWorkerDirectly() ? 'direct' : '/api/malosha-ai';

  // Send compact message inside `message` so direct Worker calls never hit length limit;
  // full memory + conversationContext still ride as separate fields for server.ts / Gemini.
  const compactWorkerInstr = buildCompactDirectInstruction(
    userDisplayName,
    effectiveMode,
    trimmed
  );
  const embeddedPrompt = buildEmbeddedTranscriptPrompt(
    primaryMode === 'direct' ? compactWorkerInstr : systemInstruction,
    cleanHistory,
    userTurnText,
    MAX_WORKER_MESSAGE_CHARS
  );

  const conversationContext = cleanHistory
    .slice(-6)
    .map((m) => `${m.role === 'assistant' ? 'M-Ai' : 'Mtumiaji'}: ${m.content.slice(0, 750)}`)
    .join('\n\n');

  const activeAgent = getMaloshaAiAgent(agentId);
  const agentHintPrefix =
    activeAgent.id !== 'auto'
      ? `[Active Agent: ${activeAgent.labelEn}] ${activeAgent.systemDirective}\n\n`
      : '';

  let trainedKnowledgeContext = '';
  try {
    trainedKnowledgeContext = await buildActiveKnowledgeContext(trimmed || userTurnText, 3800);
  } catch {
    trainedKnowledgeContext = '';
  }

  const compactTrainedPrefix = trainedKnowledgeContext
    ? `[MAARIFA RASMI YALIYOFUNDISHWA NA MMILIKI — Yatumie kama kipaumbele cha kwanza]\n${trainedKnowledgeContext.slice(0, 1400)}\n\n`
    : '';

  const fastPayload: Record<string, unknown> = {
    message: `${compactTrainedPrefix}${agentHintPrefix}${embeddedPrompt}`.slice(
      0,
      MAX_WORKER_MESSAGE_CHARS
    ),
    rawUserMessage: trimmed,
    responseMode: effectiveMode,
    agentId: activeAgent.id,
    userUid: user.uid,
    userDisplayName,
    shouldGreetByName,
    userMemoryContext,
    trainedKnowledgeContext,
    conversationContext,
  };
  if (hasImageAttachments) {
    fastPayload.images = imagePayload;
    fastPayload.image = imagePayload[0];
  }
  if (hasAudioAttachments) {
    fastPayload.audios = audioPayload;
    fastPayload.audio = audioPayload[0];
  }

  const buildMinimalRetryPrompt = (): string => {
    const modeHint =
      effectiveMode === 'deep'
        ? '[Jibu kwa kina kama makala yenye vichwa vidogo na mifano, bila kufupisha.]\n'
        : '';
    return `${modeHint}${trimmed || userTurnText}`.slice(0, 1400);
  };

  let headers = buildHeaders(idToken);
  let result: { ok: boolean; status: number; parsed: unknown } | null = null;
  const backoffDelays = [0, 250];
  const reqTimeoutMs = effectiveMode === 'deep' ? 62000 : hasAudioAttachments ? 45000 : 38000;

  for (let retry = 0; retry < backoffDelays.length; retry += 1) {
    if (retry > 0) {
      await waitMs(backoffDelays[retry], signal);
    }
    try {
      const retryPayload: Record<string, unknown> = {
        message: `${compactTrainedPrefix}${buildMinimalRetryPrompt()}`.slice(0, 2600),
        rawUserMessage: trimmed,
        responseMode: effectiveMode,
        agentId: activeAgent.id,
        userUid: user.uid,
        userDisplayName,
        shouldGreetByName,
        trainedKnowledgeContext,
      };
      if (hasAudioAttachments) {
        retryPayload.audios = audioPayload;
        retryPayload.audio = audioPayload[0];
      }
      const attempt = await postWithTransportFallback(
        primaryMode,
        headers,
        retry === 0 ? fastPayload : retryPayload,
        signal,
        reqTimeoutMs,
        onStreamText
      );

      // Refresh expired Firebase token once on 401 and retry immediately
      if (attempt.status === 401 && retry === 0) {
        try {
          idToken = await user.getIdToken(true);
          headers = buildHeaders(idToken);
          continue;
        } catch {
          result = attempt;
          break;
        }
      }

      const rawAttemptErr = extractErrorText(attempt.parsed, '');
      const rawAttemptStr =
        typeof attempt.parsed === 'string' ? attempt.parsed : rawAttemptErr;
      if (retry === 0 && isWorkerLengthError(rawAttemptStr)) {
        continue;
      }

      result = attempt;
      if (attempt.ok || attempt.status === 401 || attempt.status === 403 || attempt.status === 429) {
        break;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
    }
  }

  if (!result) {
    if (hasImageAttachments && hasLocalOcr) {
      return { text: buildHelpfulImageFallbackText(attachments) };
    }
    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    if (host === 'maloshaforums.firebaseapp.com') {
      throw new Error(
        'Tafadhali fungua M-Ai kupitia https://maloshaforums.web.app/ai ili iwasiliane moja kwa moja na Malosha AI Worker.'
      );
    }
    throw new Error(
      'Muunganisho na M-Ai umeyumba kwa muda mfupi. Bonyeza "Jaribu tena" ili kumalizia swali hili.'
    );
  }

  if (!result.ok) {
    if (result.status === 401) {
      throw new Error(
        extractErrorText(
          result.parsed,
          'Kipindi chako kimeisha. Tafadhali ingia kwenye akaunti yako tena.'
        )
      );
    }
    if (result.status === 429) {
      throw new Error(
        extractErrorText(
          result.parsed,
          'Umefikia kikomo cha maombi kwa sekunde chache. Subiri kidogo kisha bonyeza "Jaribu tena".'
        )
      );
    }
    throw new Error(
      extractErrorText(
        result.parsed,
        'M-Ai inachukua muda mrefu kujibu sasa hivi. Tafadhali bonyeza "Jaribu tena".'
      )
    );
  }

  const reply = extractReplyResult(result.parsed);
  if ((!reply.text && !reply.imageUrl) || (reply.text && isWorkerFailureReply(reply.text))) {
    if (hasImageAttachments) {
      return { text: buildHelpfulImageFallbackText(attachments) };
    }
    throw new Error(
      reply.text && isWorkerFailureReply(reply.text)
        ? 'M-Ai imeshindwa kupata jibu kwa muda huu. Tafadhali bonyeza "Jaribu tena".'
        : 'M-Ai imerudisha jibu tupu. Tafadhali bonyeza "Jaribu tena".'
    );
  }

  // Replace confusing Worker text-only image refusal with honest OCR/guidance response
  if (hasImageAttachments && !reply.imageUrl && isWorkerImageBlindReply(reply.text)) {
    return {
      text: buildHelpfulImageFallbackText(attachments),
    };
  }

  return {
    ...reply,
    text: sanitizeHistoryResponseText(reply.text),
  };
}

// =========================================================================
// Background Persistent Request Runner (never aborts on tab switch / unmount)
// =========================================================================

export interface BackgroundAiJob {
  convId: string;
  uid: string;
  startedAt: number;
  controller: AbortController;
}

export interface AiCompletionEvent {
  uid: string;
  convId: string;
  msgId: string;
  title: string;
  ok: boolean;
  shouldOpenPosterStudio?: boolean;
  alreadyStreamed?: boolean;
}

const activeJobsByConv = new Map<string, BackgroundAiJob>();
const liveStreamTextByConv = new Map<string, string>();
const stateSubscribers = new Set<(uid: string) => void>();
const completionSubscribers = new Set<(event: AiCompletionEvent) => void>();

function notifyStateSubscribers(uid: string): void {
  stateSubscribers.forEach((cb) => {
    try {
      cb(uid);
    } catch {
      // Ignore subscriber errors
    }
  });
}

function notifyCompletionSubscribers(event: AiCompletionEvent): void {
  completionSubscribers.forEach((cb) => {
    try {
      cb(event);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeAiUpdates(cb: (uid: string) => void): () => void {
  stateSubscribers.add(cb);
  return () => {
    stateSubscribers.delete(cb);
  };
}

export function subscribeAiCompletion(cb: (event: AiCompletionEvent) => void): () => void {
  completionSubscribers.add(cb);
  return () => {
    completionSubscribers.delete(cb);
  };
}

export function getActiveAiJobConvIds(uid: string | null): string[] {
  if (!uid) return [];
  const ids: string[] = [];
  activeJobsByConv.forEach((job, convId) => {
    if (job.uid === uid) ids.push(convId);
  });
  return ids;
}

export function getLiveAiStreamText(convId: string | null): string {
  if (!convId) return '';
  return liveStreamTextByConv.get(convId) || '';
}

export function isAiConvPending(convId: string | null): boolean {
  if (!convId) return false;
  return activeJobsByConv.has(convId);
}

export function stopBackgroundAiRequest(convId: string): void {
  const job = activeJobsByConv.get(convId);
  if (!job) return;
  activeJobsByConv.delete(convId);
  liveStreamTextByConv.delete(convId);
  job.controller.abort();
  notifyStateSubscribers(job.uid);
}

export interface StartBackgroundAiParams {
  uid: string;
  convId: string;
  convTitle: string;
  message: string;
  history: MaloshaAiMessage[];
  attachments: MaloshaAiAttachmentMeta[];
  user: User;
  userDisplayName: string;
  responseMode?: MaloshaAiResponseMode;
  agentId?: MaloshaAiAgentId;
  isPosterIntent?: boolean;
}

function appendMessageToStoredConversation(
  uid: string,
  convId: string,
  newMsg: MaloshaAiMessage
): void {
  const current = loadAiConversations(uid);
  const exists = current.some((c) => c.id === convId);
  const updated = exists
    ? sortConversations(
        current.map((c) =>
          c.id === convId
            ? { ...c, messages: [...c.messages, newMsg], updatedAt: newMsg.createdAt }
            : c
        )
      )
    : sortConversations([
        {
          id: convId,
          title: deriveConversationTitle(newMsg.content),
          messages: [newMsg],
          createdAt: newMsg.createdAt,
          updatedAt: newMsg.createdAt,
        },
        ...current,
      ]);
  saveAiConversations(uid, updated);
  const savedConv = updated.find((c) => c.id === convId);
  if (savedConv) {
    void upsertAiConversationToFirestore(uid, savedConv, !exists);
  }
}

export function startBackgroundAiRequest({
  uid,
  convId,
  convTitle,
  message,
  history,
  attachments,
  user,
  userDisplayName,
  responseMode = 'standard',
  agentId = 'auto',
  isPosterIntent = false,
}: StartBackgroundAiParams): void {
  // Prevent duplicate concurrent requests for the same conversation
  if (activeJobsByConv.has(convId)) return;

  const controller = new AbortController();
  activeJobsByConv.set(convId, {
    convId,
    uid,
    startedAt: Date.now(),
    controller,
  });
  notifyStateSubscribers(uid);

  const userMemoryContext = buildUserMemoryContext(uid, message, convId);

  void (async () => {
    try {
      const reply = await sendMaloshaAiMessage({
        message,
        history,
        attachments,
        user,
        userDisplayName,
        responseMode,
        agentId,
        userMemoryContext,
        signal: controller.signal,
        onStreamText: (partialText) => {
          if (controller.signal.aborted) return;
          liveStreamTextByConv.set(convId, partialText);
          notifyStateSubscribers(uid);
        },
      });

      // Ignore if explicitly stopped by user
      if (controller.signal.aborted) return;

      const hadLiveStream = (liveStreamTextByConv.get(convId) || '').length > 0;
      liveStreamTextByConv.delete(convId);

      // Update cross-chat local user memory so new conversations remember related past chats
      recordAiMemoryFromTurn(uid, convId, convTitle, message, reply.text);

      const hasPosterBlock = /```poster\s*[\s\S]*?```/i.test(reply.text);
      const aiMsg = createAiMessage('assistant', reply.text, {
        imageUrl: reply.imageUrl,
        agentId,
        sources: reply.sources,
      });
      appendMessageToStoredConversation(uid, convId, aiMsg);
      activeJobsByConv.delete(convId);
      notifyStateSubscribers(uid);
      notifyCompletionSubscribers({
        uid,
        convId,
        msgId: aiMsg.id,
        title: convTitle,
        ok: true,
        shouldOpenPosterStudio: isPosterIntent && !hasPosterBlock && !reply.imageUrl,
        alreadyStreamed: hadLiveStream,
      });
    } catch (err) {
      liveStreamTextByConv.delete(convId);
      if (err instanceof DOMException && err.name === 'AbortError') {
        activeJobsByConv.delete(convId);
        notifyStateSubscribers(uid);
        return;
      }
      if (controller.signal.aborted) {
        activeJobsByConv.delete(convId);
        notifyStateSubscribers(uid);
        return;
      }
      const messageText =
        err instanceof Error
          ? err.message
          : 'Imeshindikana kupata jibu kwa sasa. Bonyeza "Jaribu tena".';
      const errMsg = createAiMessage('assistant', messageText, { error: true });
      appendMessageToStoredConversation(uid, convId, errMsg);
      activeJobsByConv.delete(convId);
      notifyStateSubscribers(uid);
      notifyCompletionSubscribers({
        uid,
        convId,
        msgId: errMsg.id,
        title: convTitle,
        ok: false,
      });
    }
  })();
}

// =========================================================================
// M-Ai Quiz & Question Generator (Multiple Choice, Matching & Short Answer)
// =========================================================================

export interface GeneratedQuizDraftInput {
  noteTitle?: string;
  noteBody?: string;
  questionType: 'mixed' | NoteQuizQuestionType;
  count: number;
  marksPerQuestion: number;
  language: 'auto' | 'sw' | 'en';
  topicHint?: string;
  user?: User | null;
}

function shufflePoolAvoidingIdentity(values: string[]): string[] {
  const arr = [...values];
  if (arr.length < 2) return arr;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const sameOrder = arr.every((v, idx) => v === values[idx]);
  if (sameOrder && arr.length >= 2) {
    const first = arr.shift()!;
    arr.push(first);
  }
  return arr;
}

function stripInlineTokensForQuiz(raw: string): string {
  return (raw || '')
    .replace(/\[\[QUIZ(?::[^\]]+)?\]\]/gi, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[video:[^\]]+\]/gi, ' ')
    .replace(/\[color=[^\]]+\]|\[\/color\]/gi, '')
    .replace(/\[bg=[^\]]+\]|\[\/bg\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeGeneratedQuizQuestions(
  rawList: unknown[],
  defaultMarks = 5
): NoteQuizQuestion[] {
  const out: NoteQuizQuestion[] = [];
  const stamp = Date.now();
  const safeDefaultMarks = Math.max(1, Math.min(100, Math.round(defaultMarks || 5)));

  for (let i = 0; i < Math.min(rawList.length, 15); i += 1) {
    const item = rawList[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const rawPrompt = typeof item.prompt === 'string' ? item.prompt.trim() : '';
    if (!rawPrompt) continue;

    const type: NoteQuizQuestionType =
      item.type === 'matching' || item.type === 'short_answer' || item.type === 'multiple_choice'
        ? item.type
        : 'multiple_choice';
    const marksNum = Number(item.marks ?? safeDefaultMarks);
    const marks =
      Number.isFinite(marksNum) && marksNum > 0
        ? Math.min(100, Math.round(marksNum))
        : safeDefaultMarks;
    const id = `q_ai_${stamp}_${i}_${Math.random().toString(36).slice(2, 5)}`;

    if (type === 'multiple_choice') {
      const options = (Array.isArray(item.options) ? item.options : [])
        .map((o) => String(o || '').trim())
        .filter(Boolean)
        .slice(0, 6);
      if (options.length < 2) continue;
      const idx = Math.floor(Number(item.correctOptionIndex ?? 0));
      const correctOptionIndex = idx >= 0 && idx < options.length ? idx : 0;
      out.push({
        id,
        type: 'multiple_choice',
        prompt: rawPrompt.slice(0, 580),
        marks,
        options,
        correctOptionIndex,
      });
    } else if (type === 'matching') {
      const rawPairs = Array.isArray(item.matchPairs) ? item.matchPairs : [];
      const matchPairs: NoteQuizMatchPair[] = rawPairs
        .map((p, pIdx) => {
          if (!p || typeof p !== 'object') return null;
          const rec = p as Record<string, unknown>;
          const left = String(rec.left || '').trim();
          const right = String(rec.right || '').trim();
          if (!left || !right) return null;
          return {
            id: `p_ai_${stamp}_${i}_${pIdx}`,
            left: left.slice(0, 175),
            right: right.slice(0, 175),
          };
        })
        .filter((p): p is NoteQuizMatchPair => Boolean(p))
        .slice(0, 8);
      if (matchPairs.length < 2) continue;

      const usedRights = new Set(matchPairs.map((p) => p.right.toLowerCase()));
      const matchDistractors = (Array.isArray(item.matchDistractors) ? item.matchDistractors : [])
        .map((d) => String(d || '').trim().slice(0, 175))
        .filter((d) => Boolean(d) && !usedRights.has(d.toLowerCase()))
        .slice(0, 4);

      const orderedRightPool: string[] = [];
      const seenPool = new Set<string>();
      for (const p of matchPairs) {
        const key = p.right.toLowerCase();
        if (!seenPool.has(key)) {
          seenPool.add(key);
          orderedRightPool.push(p.right);
        }
      }
      for (const d of matchDistractors) {
        const key = d.toLowerCase();
        if (!seenPool.has(key)) {
          seenPool.add(key);
          orderedRightPool.push(d);
        }
      }
      const matchListB = shufflePoolAvoidingIdentity(orderedRightPool);
      out.push({
        id,
        type: 'matching',
        prompt: rawPrompt.slice(0, 580),
        marks,
        matchPairs,
        ...(matchDistractors.length > 0 ? { matchDistractors } : {}),
        matchListB,
      });
    } else {
      const acceptableAnswers = (
        Array.isArray(item.acceptableAnswers) ? item.acceptableAnswers : []
      )
        .map((a) => String(a || '').trim().slice(0, 280))
        .filter(Boolean)
        .slice(0, 6);
      const explanationKeywords = (
        Array.isArray(item.explanationKeywords) ? item.explanationKeywords : []
      )
        .map((k) => String(k || '').trim().slice(0, 75))
        .filter(Boolean)
        .slice(0, 8);
      const rubricHint =
        typeof item.rubricHint === 'string' ? item.rubricHint.trim().slice(0, 200) : '';
      if (acceptableAnswers.length === 0 && explanationKeywords.length === 0 && !rubricHint) {
        continue;
      }
      out.push({
        id,
        type: 'short_answer',
        prompt: rawPrompt.slice(0, 580),
        marks,
        acceptableAnswers: acceptableAnswers.length > 0 ? acceptableAnswers : explanationKeywords.slice(0, 2),
        explanationKeywords,
        ...(rubricHint ? { rubricHint } : {}),
      });
    }
  }
  return out;
}

export async function generateQuizQuestionsWithAi(
  input: GeneratedQuizDraftInput
): Promise<NoteQuizQuestion[]> {
  const cleanTitle = (input.noteTitle || '').trim().slice(0, 300);
  const cleanBody = stripInlineTokensForQuiz(input.noteBody || '').slice(0, 6500);
  const cleanHint = (input.topicHint || '').trim().slice(0, 600);
  const count = Math.max(1, Math.min(12, Math.round(input.count || 5)));
  const marks = Math.max(1, Math.min(100, Math.round(input.marksPerQuestion || 5)));

  if (!cleanTitle && !cleanBody && !cleanHint) {
    throw new Error('Andika notes au mada kwanza ili M-Ai itunge maswali.');
  }

  let idToken = '';
  if (input.user) {
    try {
      idToken = await input.user.getIdToken();
    } catch {
      // Optional for local server endpoint
    }
  }

  // 1) Try local/Node Express endpoint first when not on static Firebase Hosting
  if (!isFirebaseHostingDomain()) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const resp = await fetchWithTimeout(
        '/api/malosha-ai/generate-quiz',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            noteTitle: cleanTitle,
            noteBody: cleanBody,
            questionType: input.questionType,
            count,
            marksPerQuestion: marks,
            language: input.language,
            topicHint: cleanHint,
          }),
        },
        42000
      );
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (resp.ok && !ct.includes('text/html')) {
        const data = (await resp.json()) as { questions?: unknown[] };
        const parsed = normalizeGeneratedQuizQuestions(data.questions || [], marks);
        if (parsed.length > 0) return parsed;
      }
    } catch {
      // Fall through to M-Ai chat JSON generation
    }
  }

  // 2) Firebase Hosting / Cloudflare Worker path via sendMaloshaAiMessage
  if (!input.user) {
    throw new Error('Tafadhali ingia kwenye akaunti yako kwanza ili M-Ai itunge maswali.');
  }

  const langDirective =
    input.language === 'en'
      ? 'Write ALL questions, options, matching pairs, and answers in Standard English.'
      : input.language === 'sw'
        ? 'Andika maswali yote, machaguo, kuoanisha na majibu kwa Kiswahili sanifu.'
        : 'Match the exact language of the notes (Swahili if Swahili, English if English).';

  const typeDirective =
    input.questionType === 'multiple_choice'
      ? `Generate ${count} "multiple_choice" questions with 4 options and correctOptionIndex (0-3).`
      : input.questionType === 'matching'
        ? `Generate ${count} NECTA-style "matching" questions, each with 4 to 5 matchPairs ({left, right}) and 1-2 matchDistractors.`
        : input.questionType === 'short_answer'
          ? `Generate ${count} "short_answer" questions, each with acceptableAnswers, explanationKeywords, and rubricHint.`
          : `Generate ${count} mixed questions combining "multiple_choice", "matching" (4-5 pairs + 1-2 distractors), and "short_answer".`;

  const prompt = [
    `Return ONLY valid JSON with format {"questions":[...]} — NO markdown explanation, NO greeting.`,
    langDirective,
    typeDirective,
    `Each question object must use "marks": ${marks} and fields:`,
    `- multiple_choice: {"type":"multiple_choice","prompt":"...","marks":${marks},"options":["...","...","...","..."],"correctOptionIndex":0}`,
    `- matching: {"type":"matching","prompt":"...","marks":${marks},"matchPairs":[{"left":"...","right":"..."}],"matchDistractors":["..."]}`,
    `- short_answer: {"type":"short_answer","prompt":"...","marks":${marks},"acceptableAnswers":["..."],"explanationKeywords":["..."],"rubricHint":"..."}`,
    cleanHint ? `Focus instruction: ${cleanHint}` : '',
    cleanTitle ? `Title: ${cleanTitle}` : '',
    cleanBody ? `Notes:\n${cleanBody.slice(0, 6500)}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const res = await sendMaloshaAiMessage({
    message: prompt,
    history: [],
    attachments: [],
    user: input.user,
    responseMode: 'standard',
  });

  const rawText = (res.text || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = rawText.indexOf('{');
  const lastBrace = rawText.lastIndexOf('}');
  const jsonSlice =
    firstBrace >= 0 && lastBrace > firstBrace ? rawText.slice(firstBrace, lastBrace + 1) : rawText;

  let rawQuestions: unknown[] = [];
  try {
    const parsed = JSON.parse(jsonSlice) as { questions?: unknown[] } | unknown[];
    rawQuestions = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.questions)
        ? parsed.questions
        : [];
  } catch {
    throw new Error('M-Ai haikutoa muundo sahihi wa maswali. Tafadhali bonyeza jaribu tena.');
  }

  const normalized = normalizeGeneratedQuizQuestions(rawQuestions, marks);
  if (normalized.length === 0) {
    throw new Error('Hakuna maswali yaliyoweza kutengenezwa kutoka kwenye notes hizi.');
  }
  return normalized;
}

export interface AiGeneratedPollOptionDraft {
  label: string;
  subtitle?: string;
  positionTitle?: string;
}

export interface AiGeneratedPollDraft {
  pollStyle: 'local_govt' | 'school_election' | 'candidate_election' | 'social_x' | 'whatsapp' | 'open_opinion';
  category: 'Siasa' | 'Elimu' | 'Michezo' | 'Teknolojia' | 'Biashara' | 'Jamii' | 'Uongozi' | 'Mengineyo';
  questionType: 'single' | 'multiple' | 'yes_no' | 'rating' | 'open_opinion';
  maxChoices?: number;
  question: string;
  institutionName?: string;
  description?: string;
  suggestedDurationHours?: number;
  options: AiGeneratedPollOptionDraft[];
}

function normalizeAiPollDraft(raw: unknown, fallbackPrompt: string): AiGeneratedPollDraft {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const validStyles = ['local_govt', 'school_election', 'candidate_election', 'social_x', 'whatsapp', 'open_opinion'] as const;
  const validCats = ['Siasa', 'Elimu', 'Michezo', 'Teknolojia', 'Biashara', 'Jamii', 'Uongozi', 'Mengineyo'] as const;
  const validTypes = ['single', 'multiple', 'yes_no', 'rating', 'open_opinion'] as const;

  const pollStyle = validStyles.includes(obj.pollStyle as typeof validStyles[number])
    ? (obj.pollStyle as AiGeneratedPollDraft['pollStyle'])
    : /shule|chuo|mwanafunzi|darasa|head\s*boy|head\s*girl|school|college/i.test(fallbackPrompt)
      ? 'school_election'
      : /mtaa|kijiji|kata|ubunge|diwani|rais|mwenyekiti|serikali/i.test(fallbackPrompt)
        ? 'local_govt'
        : /maoni|opinion|kwa\s+nini|mnaonaje/i.test(fallbackPrompt)
          ? 'open_opinion'
          : 'social_x';

  const rawCat = String(obj.category || '').trim();
  const mappedCat =
    rawCat === 'Uchumi'
      ? 'Biashara'
      : rawCat === 'Burudani'
        ? 'Jamii'
        : rawCat;

  const category = validCats.includes(mappedCat as typeof validCats[number])
    ? (mappedCat as AiGeneratedPollDraft['category'])
    : pollStyle === 'school_election'
      ? 'Elimu'
      : pollStyle === 'local_govt'
        ? 'Siasa'
        : 'Jamii';

  const questionType = validTypes.includes(obj.questionType as typeof validTypes[number])
    ? (obj.questionType as AiGeneratedPollDraft['questionType'])
    : pollStyle === 'open_opinion'
      ? 'open_opinion'
      : 'single';

  const question =
    (typeof obj.question === 'string' && obj.question.trim()) ||
    (fallbackPrompt.trim().endsWith('?') ? fallbackPrompt.trim() : `${fallbackPrompt.trim()}?`);

  const rawOpts = Array.isArray(obj.options) ? obj.options : [];
  const options: AiGeneratedPollOptionDraft[] = rawOpts
    .map((o) => {
      if (typeof o === 'string') return { label: o.trim().slice(0, 120) };
      if (!o || typeof o !== 'object') return null;
      const rec = o as Record<string, unknown>;
      const label = String(rec.label || rec.name || rec.title || '').trim().slice(0, 120);
      if (!label) return null;
      const subtitle = typeof rec.subtitle === 'string' ? rec.subtitle.trim().slice(0, 180) : undefined;
      const positionTitle =
        typeof rec.positionTitle === 'string' ? rec.positionTitle.trim().slice(0, 80) : undefined;
      return {
        label,
        ...(subtitle ? { subtitle } : {}),
        ...(positionTitle ? { positionTitle } : {}),
      };
    })
    .filter((o): o is AiGeneratedPollOptionDraft => Boolean(o))
    .slice(0, 8);

  if (questionType !== 'open_opinion' && options.length < 2) {
    options.push(
      { label: 'Chaguo A — Ndio / Nakubaliana', subtitle: 'Inasaidia kuboresha huduma na maendeleo' },
      { label: 'Chaguo B — Hapana / Tuboreshe Kwanza', subtitle: 'Inahitaji mjadala na maboresho zaidi' }
    );
  }

  return {
    pollStyle,
    category,
    questionType,
    maxChoices:
      typeof obj.maxChoices === 'number' && obj.maxChoices >= 2
        ? Math.min(options.length || 4, Math.round(obj.maxChoices))
        : undefined,
    question: question.slice(0, 295),
    institutionName:
      typeof obj.institutionName === 'string' ? obj.institutionName.trim().slice(0, 120) : '',
    description:
      typeof obj.description === 'string'
        ? obj.description.trim().slice(0, 1200)
        : `Shiriki kupiga kura na kutoa maoni kuhusu: ${question.slice(0, 120)}`,
    suggestedDurationHours:
      typeof obj.suggestedDurationHours === 'number' && obj.suggestedDurationHours > 0
        ? Math.min(720, Math.round(obj.suggestedDurationHours))
        : 24,
    options,
  };
}

export async function generateMpollWithAi(params: {
  prompt: string;
  user: User | null;
  language?: 'sw' | 'en' | 'auto';
}): Promise<AiGeneratedPollDraft> {
  const cleanPrompt = (params.prompt || '').trim().slice(0, 600);
  if (!cleanPrompt) {
    throw new Error('Andika wazo au mada ya kura ili M-Ai ikuandalie.');
  }

  let idToken = '';
  if (params.user) {
    try {
      idToken = await params.user.getIdToken();
    } catch {
      // optional on local Node
    }
  }

  if (!isFirebaseHostingDomain()) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const resp = await fetchWithTimeout(
        '/api/malosha-ai/poll-suggest',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ prompt: cleanPrompt, language: params.language || 'auto' }),
        },
        22000
      );
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (resp.ok && !ct.includes('text/html')) {
        const data = (await resp.json()) as { poll?: unknown };
        if (data.poll) {
          return normalizeAiPollDraft(data.poll, cleanPrompt);
        }
      }
    } catch {
      // fall through to worker
    }
  }

  if (params.user) {
    const workerPrompt = [
      `Design a complete ready-to-post Malosha Forums poll in JSON format for: "${cleanPrompt}".`,
      `Return ONLY raw valid JSON: {"poll":{"pollStyle":"local_govt|school_election|candidate_election|social_x|whatsapp|open_opinion","category":"Siasa|Elimu|Michezo|Teknolojia|Biashara|Jamii|Uongozi|Mengineyo","questionType":"single|multiple|yes_no|rating|open_opinion","maxChoices":1,"question":"...","institutionName":"...","description":"...","suggestedDurationHours":24,"options":[{"label":"...","subtitle":"...","positionTitle":"..."}]}}`,
      `Write clearly in natural Standard Swahili unless the prompt is explicitly English. No extra words.`,
    ].join('\n\n');

    try {
      const res = await sendMaloshaAiMessage({
        message: workerPrompt,
        history: [],
        attachments: [],
        user: params.user,
        responseMode: 'standard',
      });
      const txt = (res.text || '')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const s = txt.indexOf('{');
      const e = txt.lastIndexOf('}');
      if (s >= 0 && e > s) {
        const parsed = JSON.parse(txt.slice(s, e + 1)) as { poll?: unknown };
        return normalizeAiPollDraft(parsed.poll || parsed, cleanPrompt);
      }
    } catch {
      // fallback to clean structured draft below
    }
  }

  return normalizeAiPollDraft({}, cleanPrompt);
}

export type SlideAiPresetAction =
  | 'bullets'
  | 'heading'
  | 'color'
  | 'center'
  | 'polish'
  | 'table'
  | 'custom';

function buildLocalFallbackSlideEdit(
  selectedText: string,
  presetAction: SlideAiPresetAction,
  instruction: string
): string {
  const clean = selectedText.trim();
  if (!clean) return selectedText;
  const wantColorMatch = instruction.match(/\b(nyekundu|red|kijani|green|bluu|blue|zambarau|purple|njano|yellow)\b/i);
  const colorHex = wantColorMatch
    ? /nyekundu|red/i.test(wantColorMatch[1])
      ? '#B80000'
      : /kijani|green/i.test(wantColorMatch[1])
        ? '#075E54'
        : /zambarau|purple/i.test(wantColorMatch[1])
          ? '#7C3AED'
          : '#1D4E89'
    : '#B80000';

  if (presetAction === 'bullets' || /\bbullet|orodha|hoja\b/i.test(instruction)) {
    const parts = clean
      .split(/\n+|(?<=[.;])\s+/)
      .map((s) => s.replace(/^[-*•\d.)]+\s*/, '').trim())
      .filter(Boolean);
    return parts.map((p) => `- ${p}`).join('\n');
  }
  if (presetAction === 'heading' || /\btitle|kichwa|heading\b/i.test(instruction)) {
    return `## ${clean.replace(/^#+\s*/, '').replace(/\n+/g, ' ')}`;
  }
  if (presetAction === 'center' || /\bkati|center\b/i.test(instruction)) {
    const stripped = clean.replace(/^\[align=[^\]]+\]|\[\/align\]$/gi, '').trim();
    return `[align=center]${stripped}[/align]`;
  }
  if (presetAction === 'color' || wantColorMatch) {
    return `[color=${colorHex}]${clean}[/color]`;
  }
  if (presetAction === 'table' || /\bjedwali|table\b/i.test(instruction)) {
    const lines = clean.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const rows = lines.map((l) => {
      const idx = l.indexOf(':');
      if (idx > 0) return `| ${l.slice(0, idx).trim()} | ${l.slice(idx + 1).trim()} |`;
      return `| Hoja | ${l} |`;
    });
    return `| Kipengele | Maelezo |\n|---|---|\n${rows.join('\n')}`;
  }
  return clean;
}

export async function editSlideSelectionWithAi(params: {
  selectedText: string;
  instruction: string;
  presetAction?: SlideAiPresetAction;
  noteTitle?: string;
  contextBefore?: string;
  contextAfter?: string;
  user: User | null;
}): Promise<string> {
  const cleanSel = (params.selectedText || '').slice(0, 6000);
  const cleanInstruction = (params.instruction || '').trim().slice(0, 500);
  const presetAction: SlideAiPresetAction = params.presetAction || 'custom';
  if (!cleanSel.trim()) {
    throw new Error('Highlight maneno kwenye Slide kwanza.');
  }

  let idToken = '';
  if (params.user) {
    try {
      idToken = await params.user.getIdToken();
    } catch {
      // optional on local Express
    }
  }

  if (!isFirebaseHostingDomain()) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const resp = await fetchWithTimeout(
        '/api/malosha-ai/slide-edit',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            selectedText: cleanSel,
            instruction: cleanInstruction,
            presetAction,
            noteTitle: params.noteTitle || '',
            contextBefore: params.contextBefore || '',
            contextAfter: params.contextAfter || '',
          }),
        },
        18000
      );
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (resp.ok && !ct.includes('text/html')) {
        const data = (await resp.json()) as { replacement?: string };
        if (typeof data.replacement === 'string' && data.replacement.trim()) {
          return data.replacement.trim();
        }
      }
    } catch {
      // fall through to worker
    }
  }

  if (params.user) {
    const workerPrompt = [
      `Edit ONLY the highlighted slide snippet below according to the user's instruction.`,
      `Supported tags: \`## Heading\`, \`### Subheading\`, \`- Bullet\`, \`1. Step\`, \`**bold**\`, \`[color=#B80000]...[/color]\`, \`[bg=#FEF08A]...[/bg]\`, \`[align=center]...[/align]\`, or markdown table \`| Col | Col |\`.`,
      `Instruction: ${cleanInstruction || presetAction}`,
      params.noteTitle ? `Slide Title: ${params.noteTitle}` : '',
      `HIGHLIGHTED_TEXT:\n"""\n${cleanSel}\n"""`,
      `Return ONLY the transformed replacement text. No markdown code fences around the entire answer, no explanations.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const res = await sendMaloshaAiMessage({
        message: workerPrompt,
        history: [],
        attachments: [],
        user: params.user,
        responseMode: 'standard',
      });
      const out = (res.text || '')
        .trim()
        .replace(/^"""|"""$/g, '')
        .replace(/^```[^\n]*\n?/, '')
        .replace(/\n?```$/, '')
        .trim();
      if (out) return out;
    } catch {
      // fall through to deterministic formatter
    }
  }

  return buildLocalFallbackSlideEdit(cleanSel, presetAction, cleanInstruction);
}


