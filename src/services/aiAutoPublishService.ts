import type { User } from 'firebase/auth';
import {
  AiAutopilotSettings,
  MAKALA_COVERS,
  MakalaSection,
  Topic,
  normalizeBoardCategory,
} from '../types';
import { MALOSHA_AI_WORKER_URL } from './maloshaAiService';
import {
  hasAiAutopublishLedgerEntry,
  publishAutopilotTopicAtomic,
} from './forumService';

export type NewsRegion = 'tanzania' | 'africa' | 'world';
export type NewsBeat = 'Habari' | 'Siasa' | 'Biashara' | 'Teknolojia' | 'Michezo' | 'Jamii';

export interface AutopublishNewsItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  source: string;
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
}

const NEWS_CACHE_KEY = 'malosha_ai_autonews_cache_v1';
const LOCAL_COOLDOWN_KEY = 'malosha_ai_autorun_cooldown_v1';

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

function stripHtmlSummary(input: string, maxLen = 400): string {
  return (input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function normalizeImageCandidate(raw?: string): string {
  let clean = (raw || '')
    .trim()
    .replace(/&amp;/g, '&')
    .replace(/^http:\/\/(ichef\.bbci\.co\.uk|www\.bbc\.co\.uk|media\.cnn\.com|cdn\.)/i, 'https://$1');
  if (clean.startsWith('//')) clean = `https:${clean}`;
  if (clean.includes('ichef.bbci.co.uk/') && /\/news\/(?:144|240|320|480)\//i.test(clean)) {
    clean = clean.replace(/\/news\/(?:144|240|320|480)\//i, '/news/976/');
  }
  if (!clean.startsWith('https://') || clean.length > 1500) return '';
  if (
    /\.(svg|ico)(\?|$)/i.test(clean) ||
    /(1x1|pixel|spacer|blank|favicon|sprite|apple-touch-icon|default[-_]?thumb|placeholder|bbci\.co\.uk\/news\/special\/|tw_fallback|brand[-_]?logo)/i.test(
      clean
    )
  ) {
    return '';
  }
  return clean;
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
  pubDate?: string;
  thumbnail?: string;
  enclosure?: { link?: string; type?: string };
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
      8500
    );
    if (!resp.ok) return [];
    const data = (await resp.json()) as { items?: Rss2JsonEntry[] };
    if (!Array.isArray(data.items)) return [];

    return data.items
      .filter((it) => it?.title && (it.link || it.guid))
      .slice(0, limit)
      .map((it, idx) => {
        const img =
          normalizeImageCandidate(it.enclosure?.link) ||
          normalizeImageCandidate(it.thumbnail) ||
          extractInlineImgFromHtml(it.content || it.description);
        return {
          id: `${region}-${beat.toLowerCase()}-${source.toLowerCase().replace(/\s+/g, '-')}-${idx}`,
          title: stripHtmlSummary(it.title || '', 160),
          summary: stripHtmlSummary(it.content || it.description || '', 420),
          link: (it.link || it.guid || '').trim(),
          source,
          region,
          beat,
          imageUrl: img,
          publishedAt: it.pubDate || new Date().toISOString(),
        };
      })
      .filter((it) => it.title.length >= 12 && it.link.startsWith('http'));
  } catch {
    return [];
  }
}

export async function fetchLiveAutopublishNews(forceRefresh = false): Promise<AutopublishNewsItem[]> {
  if (!forceRefresh && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(NEWS_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { expiresAt: number; items: AutopublishNewsItem[] };
        if (parsed && Date.now() < parsed.expiresAt && Array.isArray(parsed.items) && parsed.items.length > 0) {
          return parsed.items;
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
        14000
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
      // fall through to browser fallback
    }
  }

  if (items.length === 0) {
    const specs: Array<{ url: string; source: string; region: NewsRegion; beat: NewsBeat; limit: number }> = [
      { url: 'https://feeds.bbci.co.uk/swahili/rss.xml', source: 'BBC Swahili', region: 'tanzania', beat: 'Habari', limit: 7 },
      { url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', source: 'BBC Africa', region: 'africa', beat: 'Siasa', limit: 5 },
      { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business', region: 'world', beat: 'Biashara', limit: 5 },
      { url: 'https://techcrunch.com/feed/', source: 'TechCrunch', region: 'world', beat: 'Teknolojia', limit: 5 },
      { url: 'https://feeds.bbci.co.uk/sport/rss.xml', source: 'BBC Sport', region: 'world', beat: 'Michezo', limit: 5 },
      { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World', region: 'world', beat: 'Siasa', limit: 5 },
    ];
    const settled = await Promise.all(
      specs.map((s) => fetchRssFeedBrowserFallback(s.url, s.source, s.region, s.beat, s.limit))
    );
    const seen = new Set<string>();
    const maxLen = Math.max(...settled.map((b) => b.length), 0);
    for (let i = 0; i < maxLen; i += 1) {
      for (const batch of settled) {
        const it = batch[i];
        if (!it) continue;
        const canon = canonicalizeUrl(it.link);
        if (seen.has(canon)) continue;
        seen.add(canon);
        items.push(it);
      }
    }
  }

  if (items.length > 0 && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        NEWS_CACHE_KEY,
        JSON.stringify({ expiresAt: Date.now() + 20 * 60 * 1000, items })
      );
    } catch {
      // ignore storage quota
    }
  }

  return items;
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

function tokenizeHeadline(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4);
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

export function buildArticleLedgerId(item: AutopublishNewsItem, board: 'Kijiweni' | 'Makala'): string {
  const canon = canonicalizeUrl(item.link) || item.title.trim().toLowerCase();
  return `art_${board === 'Makala' ? 'mk' : 'kj'}_${fnv1aHex(canon)}`;
}

export function getEatDayKey(nowMs = Date.now()): { dayKey: string; minuteOfDay: number } {
  // Africa/Dar_es_Salaam is permanently UTC+3 (no DST)
  const eatDate = new Date(nowMs + 3 * 60 * 60 * 1000);
  const year = eatDate.getUTCFullYear();
  const month = String(eatDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(eatDate.getUTCDate()).padStart(2, '0');
  const minuteOfDay = eatDate.getUTCHours() * 60 + eatDate.getUTCMinutes();
  return { dayKey: `${year}-${month}-${day}`, minuteOfDay };
}

export function isNewsDuplicateOfExistingTopics(
  item: AutopublishNewsItem,
  topics: Topic[]
): boolean {
  const candCanon = canonicalizeUrl(item.link);
  const candTokens = tokenizeHeadline(item.title);
  const recentTopics = topics.slice(0, 180);

  for (const t of recentTopics) {
    const bodyUrls = extractUrlsFromText(t.body || '');
    if (candCanon && bodyUrls.some((u) => u === candCanon || u.includes(candCanon) || candCanon.includes(u))) {
      return true;
    }
    const topicTokens = tokenizeHeadline(`${t.title || ''} ${(t.body || '').slice(0, 220)}`);
    if (candTokens.size >= 3 && jaccardSimilarity(candTokens, topicTokens) >= 0.44) {
      return true;
    }
  }
  return false;
}

export async function verifyRealNewsImageInBrowser(url: string): Promise<string> {
  const clean = normalizeImageCandidate(url);
  if (!clean || typeof window === 'undefined' || typeof Image === 'undefined') return '';

  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok ? clean : '');
    };
    const timer = window.setTimeout(() => done(false), 4500);
    img.onload = () => {
      const validDims = img.naturalWidth >= 180 && img.naturalHeight >= 100;
      done(validDims);
    };
    img.onerror = () => done(false);
    img.src = clean;
  });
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
    26000
  );
  let ct = resp.headers.get('content-type') || '';
  let raw = await resp.text();
  if (!isFirebaseHostingDomain() && (resp.status === 404 || isHtmlSpaPayload(raw, ct))) {
    resp = await fetchWithTimeout(
      `${MALOSHA_AI_WORKER_URL}/`,
      { method: 'POST', headers, body: JSON.stringify(payload) },
      26000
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
    case 'Biashara':
      return 'Uchumi';
    case 'Teknolojia':
      return 'Teknolojia';
    case 'Michezo':
      return 'Michezo';
    case 'Jamii':
      return 'Jamii';
    case 'Siasa':
    case 'Habari':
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
    item.region === 'tanzania'
      ? 'Tanzania & Afrika Mashariki'
      : item.region === 'africa'
        ? 'Afrika'
        : 'Duniani';
  const title = item.title.slice(0, 120);
  const body = [
    `${item.summary || item.title}`,
    '',
    `Hii ni taarifa mpya kutoka ${regionLabel} katika sekta ya ${item.beat.toLowerCase()}. Je, una maoni gani kuhusu hatua hii na athari zake kwa wananchi?`,
    '',
    `Chanzo: ${item.source} — ${item.link}`,
  ].join('\n');
  const tagMap: Record<NewsBeat, string[]> = {
    Habari: ['habari', 'taifa'],
    Siasa: ['siasa', 'habari'],
    Biashara: ['biashara', 'uchumi'],
    Teknolojia: ['teknolojia', 'ubunifu'],
    Michezo: ['michezo', 'habari'],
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
  const title = item.title.slice(0, 130);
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
): Promise<{ title: string; body: string; tags: string[] }> {
  const regionText =
    item.region === 'tanzania'
      ? 'Tanzania / Afrika Mashariki'
      : item.region === 'africa'
        ? 'Afrika'
        : 'Duniani';
  const prompt = [
    'Andika chapisho fupi la Kijiweni (mtindo wa mwanachama wa kawaida wa Tanzania anayeshiriki habari moto jukwaani).',
    'MASHARTI MUHIMU:',
    '1. USITAJE kamwe AI, M-Ai, Gemini, roboti, au "mimi ni msaidizi". Ionekane imeandikwa na mtu wa kawaida.',
    '2. Tumia Kiswahili safi, cha kuvutia, chenye ukweli pekee kulingana na taarifa hapa chini (usibuni takwimu).',
    `3. Kichwa kiwe kifupi na cha kuvutia (herufi 20-100).`,
    `4. Maelezo (body): aya 2 fupi zinazoeleza tukio kwa uwazi + swali zuri la kuamsha mjadala, na mwishoni weka rejea haswa: "Chanzo: ${item.source} — ${item.link}"`,
    '5. Rudisha JSON PEKEE bila maelezo mengine: {"title":"...","body":"...","tags":["tag1","tag2"]}',
    '',
    `KANDA: ${regionText}`,
    `SEKTA: ${item.beat}`,
    `CHANZO: ${item.source}`,
    `KICHWA CHA HABARI: ${item.title}`,
    `MUHTASARI: ${item.summary}`,
    `KIUNGO: ${item.link}`,
  ].join('\n');

  try {
    const raw = await callMaloshaWorkerForComposition(user, prompt);
    const parsed = parseAiJsonBlock<{ title?: string; body?: string; tags?: string[] }>(raw);
    if (parsed && typeof parsed.body === 'string' && parsed.body.trim().length >= 30) {
      let cleanBody = stripAiSelfReferences(parsed.body.trim());
      if (!cleanBody.includes(item.link)) {
        cleanBody = `${cleanBody}\n\nChanzo: ${item.source} — ${item.link}`;
      }
      const cleanTitle = stripAiSelfReferences(
        (parsed.title || item.title).replace(/^#+\s*/, '').trim()
      ).slice(0, 125);
      const cleanTags = Array.isArray(parsed.tags)
        ? parsed.tags
            .map((t) => String(t || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24))
            .filter(Boolean)
            .slice(0, 4)
        : [item.beat.toLowerCase()];
      return {
        title: cleanTitle || item.title.slice(0, 120),
        body: cleanBody,
        tags: cleanTags.length > 0 ? cleanTags : [item.beat.toLowerCase()],
      };
    }
  } catch {
    // fallback below
  }

  return buildFallbackKijiweniPost(item);
}

async function composeMakalaArticleDraft(
  user: User,
  item: AutopublishNewsItem
): Promise<{ title: string; section: MakalaSection; body: string; tags: string[] }> {
  const defaultSection = mapBeatToMakalaSection(item.beat);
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
    // fallback below
  }

  return buildFallbackMakalaPost(item);
}

function getLatestTopicTimeForBoard(topics: Topic[], board: 'Kijiweni' | 'Makala'): number {
  let latest = 0;
  for (const t of topics) {
    if (normalizeBoardCategory(t.category) !== board) continue;
    const ms = t.createdAt ? t.createdAt.toMillis() : 0;
    if (ms > latest) latest = ms;
  }
  return latest;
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

export async function runAutopublishCycle(params: {
  user: User;
  authorDisplayName: string;
  settings: AiAutopilotSettings;
  existingTopics: Topic[];
  isSuspended?: boolean;
  isBanned?: boolean;
  manualBoard?: 'Kijiweni' | 'Makala';
}): Promise<AutopublishRunResult> {
  const {
    user,
    authorDisplayName,
    settings,
    existingTopics,
    isSuspended = false,
    isBanned = false,
    manualBoard,
  } = params;

  const isManual = Boolean(manualBoard);
  if (!user || isSuspended || isBanned) {
    return { status: 'skipped', reason: 'Akaunti hairuhusiwi kuchapisha sasa.' };
  }

  if (!isManual) {
    if (!settings.enabled) {
      return { status: 'skipped', reason: 'Auto-post imezimwa na mmiliki.' };
    }
    if (settings.blockedUids.includes(user.uid)) {
      return { status: 'skipped', reason: 'Akaunti hii imezuiwa kwenye auto-post.' };
    }
  }

  const { dayKey, minuteOfDay } = getEatDayKey();

  // Decide target board: Makala or Kijiweni
  let targetBoard: 'Kijiweni' | 'Makala' | null = manualBoard || null;
  let slotLedgerId: string | undefined;

  if (!targetBoard) {
    const boardsToCheck: Array<{
      board: 'Kijiweni' | 'Makala';
      enabled: boolean;
      intervalMin: number;
      maxPerDay: number;
    }> = [
      {
        board: 'Kijiweni',
        enabled: settings.kijiweniEnabled && settings.maxKijiweniPerDay > 0,
        intervalMin: Math.max(15, settings.intervalMinutes || 90),
        maxPerDay: settings.maxKijiweniPerDay,
      },
      {
        board: 'Makala',
        enabled: settings.makalaEnabled && settings.maxMakalaPerDay > 0,
        intervalMin: Math.max(60, settings.makalaIntervalMinutes || 360),
        maxPerDay: settings.maxMakalaPerDay,
      },
    ];

    for (const cfg of boardsToCheck) {
      if (!cfg.enabled) continue;
      if (Date.now() - getLocalLastAttemptMs(cfg.board) < 3 * 60 * 1000) continue;

      const latestTopicMs = getLatestTopicTimeForBoard(existingTopics, cfg.board);
      const minQuietMs = Math.min(cfg.intervalMin * 60 * 1000, 20 * 60 * 1000);
      if (latestTopicMs > 0 && Date.now() - latestTopicMs < minQuietMs) {
        continue;
      }

      const todayBoardCount = existingTopics.filter((t) => {
        if (normalizeBoardCategory(t.category) !== cfg.board) return false;
        const ms = t.createdAt ? t.createdAt.toMillis() : 0;
        return ms > 0 && getEatDayKey(ms).dayKey === dayKey;
      }).length;
      if (todayBoardCount >= cfg.maxPerDay) {
        continue;
      }

      const slotIndex = Math.floor(minuteOfDay / cfg.intervalMin);
      const candidateSlotId = `slot_${cfg.board === 'Makala' ? 'mk' : 'kj'}_${dayKey}_${slotIndex}`;
      const alreadyClaimed = await hasAiAutopublishLedgerEntry(candidateSlotId);
      if (alreadyClaimed) {
        setLocalLastAttemptMs(cfg.board);
        continue;
      }

      targetBoard = cfg.board;
      slotLedgerId = candidateSlotId;
      break;
    }
  }

  if (!targetBoard) {
    return { status: 'skipped', reason: 'Hakuna ratiba iliyofika bado.' };
  }

  setLocalLastAttemptMs(targetBoard);

  // Fetch live multi-region news & filter out anything similar to existing posts or ledger
  const newsItems = await fetchLiveAutopublishNews(isManual);
  if (newsItems.length === 0) {
    return { status: 'error', reason: 'Habari mpya hazikupatikana kwa sasa.' };
  }

  // Prefer Tanzania/Africa + items that carry a real photo first while preserving category variety
  const rankedCandidates = [...newsItems].sort((a, b) => {
    const score = (n: AutopublishNewsItem) =>
      (n.imageUrl ? 4 : 0) +
      (n.region === 'tanzania' ? 3 : n.region === 'africa' ? 2 : 1) +
      (targetBoard === 'Makala' && (n.summary || '').length > 140 ? 2 : 0);
    return score(b) - score(a);
  });

  let chosenItem: AutopublishNewsItem | null = null;
  let articleLedgerId = '';

  for (const candidate of rankedCandidates.slice(0, 24)) {
    if (isNewsDuplicateOfExistingTopics(candidate, existingTopics)) continue;
    const ledgerId = buildArticleLedgerId(candidate, targetBoard);
    const existsInLedger = await hasAiAutopublishLedgerEntry(ledgerId);
    if (existsInLedger) continue;
    chosenItem = candidate;
    articleLedgerId = ledgerId;
    break;
  }

  if (!chosenItem || !articleLedgerId) {
    return { status: 'skipped', reason: 'Habari zote za sasa tayari zimeshachapishwa.' };
  }

  // Verify real event photo loads cleanly in browser; otherwise Kijiweni posts text-only!
  const verifiedPhotoUrl = chosenItem.imageUrl
    ? await verifyRealNewsImageInBrowser(chosenItem.imageUrl)
    : '';

  if (targetBoard === 'Kijiweni') {
    const draft = await composeKijiweniNewsDraft(user, chosenItem);
    const topicId = await publishAutopilotTopicAtomic({
      user,
      displayName: authorDisplayName,
      input: {
        title: draft.title,
        body: draft.body,
        category: 'Kijiweni',
        tags: draft.tags,
        ...(verifiedPhotoUrl
          ? { coverImage: verifiedPhotoUrl, images: [verifiedPhotoUrl] }
          : {}),
      },
      articleLedgerId,
      slotLedgerId,
      dayKey,
      sourceUrl: chosenItem.link,
    });

    return {
      status: 'published',
      board: 'Kijiweni',
      topicId,
      title: draft.title,
      hasImage: Boolean(verifiedPhotoUrl),
    };
  }

  const makalaDraft = await composeMakalaArticleDraft(user, chosenItem);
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
    },
    articleLedgerId,
    slotLedgerId,
    dayKey,
    sourceUrl: chosenItem.link,
  });

  return {
    status: 'published',
    board: 'Makala',
    topicId,
    title: makalaDraft.title,
    hasImage: Boolean(verifiedPhotoUrl),
  };
}
