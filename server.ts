import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ViteDevServer } from 'vite';
import nodemailer from 'nodemailer';
import * as webpush from 'web-push';
import { GoogleGenAI } from '@google/genai';
import {
  DAVID_MALOSHA_MASTER_KNOWLEDGE,
  getRelevantDavidMaloshaSnippet,
  isDavidMaloshaKnowledgeQuery,
} from './src/data/davidMaloshaKnowledge.ts';
import {
  MNEWS_CONTINENTS,
  type MNewsCategoryKey,
  type MNewsContinent,
  type MNewsCustomSourceInput,
  type MNewsRegion,
  type MNewsSourceConfig,
  type MNewsSourceHealth,
  type MNewsSourceStatus,
  type MNewsTransport,
  mergeMNewsSources,
} from './src/data/mnewsSourcesRegistry.ts';

const OWNER_ADMIN_EMAIL = 'mifumomaster@gmail.com';
const AI_NEWS_ASSISTANT_EMAIL = 'maloshadavid92@gmail.com';
const PUSH_STORE_DIR_NAME = '.malosha-push';
const MNEWS_STORE_DIR_NAME = '.malosha-mnews';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

interface PublicTopicRecord {
  id: string;
  title: string;
  body: string;
  category: string;
  authorName: string;
  coverImage: string;
  images: string[];
  tags: string[];
  status: string;
  createdAtIso: string;
}

const PORT = Number(process.env.PORT) || 3000;
const distDir = path.join(__dirname, 'dist');
const distIndexHtmlPath = path.join(distDir, 'index.html');
const isTsxRuntime = process.execArgv.some((arg) => arg.includes('tsx'));
const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' ||
  process.env.npm_lifecycle_event === 'start' ||
  (!isTsxRuntime && fs.existsSync(distIndexHtmlPath));

const BUILTIN_COVER_FILES = [
  'makala_tech_africa_1794671923666.jpg',
  'makala_kilimo_kisasa_1794671924292.jpg',
  'makala_nishati_jua_1794671924767.jpg',
  'makala_elimu_vijana_1794671924801.jpg',
];

const TOPIC_CACHE_TTL_MS = 45_000;
const topicCache = new Map<string, { expiresAt: number; data: PublicTopicRecord | null }>();

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = fs.readFileSync(cfgPath, 'utf8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch (err) {
    console.warn('Could not load firebase-applet-config.json:', err);
    return null;
  }
}

const firebaseCfg = loadFirebaseConfig();

function decodeFirestoreValue(val: unknown): unknown {
  if (!val || typeof val !== 'object') return undefined;
  const v = val as Record<string, unknown>;
  if ('stringValue' in v) return String(v.stringValue ?? '');
  if ('integerValue' in v) return Number(v.integerValue ?? 0);
  if ('doubleValue' in v) return Number(v.doubleValue ?? 0);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('timestampValue' in v) return String(v.timestampValue ?? '');
  if ('nullValue' in v) return null;
  if ('arrayValue' in v && v.arrayValue && typeof v.arrayValue === 'object') {
    const arr = (v.arrayValue as { values?: unknown[] }).values;
    return Array.isArray(arr) ? arr.map(decodeFirestoreValue) : [];
  }
  if ('mapValue' in v && v.mapValue && typeof v.mapValue === 'object') {
    const fields = (v.mapValue as { fields?: Record<string, unknown> }).fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, fv] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(fv);
    }
    return out;
  }
  return undefined;
}

async function fetchPublicTopicById(topicId: string): Promise<PublicTopicRecord | null> {
  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(topicId)) return null;
  if (!firebaseCfg?.projectId || !firebaseCfg?.firestoreDatabaseId || !firebaseCfg?.apiKey) {
    return null;
  }

  const cached = topicCache.get(topicId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseCfg.projectId
    )}/databases/${encodeURIComponent(
      firebaseCfg.firestoreDatabaseId
    )}/documents/topics/${encodeURIComponent(topicId)}?key=${encodeURIComponent(
      firebaseCfg.apiKey
    )}`;

    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok) {
      topicCache.set(topicId, { expiresAt: Date.now() + 10_000, data: null });
      return null;
    }

    const doc = (await res.json()) as { fields?: Record<string, unknown> };
    const f = doc.fields || {};
    const status = String(decodeFirestoreValue(f.status) || 'open');

    if (status !== 'open' && status !== 'locked') {
      topicCache.set(topicId, { expiresAt: Date.now() + TOPIC_CACHE_TTL_MS, data: null });
      return null;
    }

    const imagesRaw = decodeFirestoreValue(f.images);
    const tagsRaw = decodeFirestoreValue(f.tags);

    const record: PublicTopicRecord = {
      id: topicId,
      title: String(decodeFirestoreValue(f.title) || '').trim(),
      body: String(decodeFirestoreValue(f.body) || ''),
      category: String(decodeFirestoreValue(f.category) || 'Kijiweni'),
      authorName: String(decodeFirestoreValue(f.authorName) || 'Mwandishi').trim(),
      coverImage: String(decodeFirestoreValue(f.coverImage) || '').trim(),
      images: Array.isArray(imagesRaw)
        ? imagesRaw.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        : [],
      tags: Array.isArray(tagsRaw)
        ? tagsRaw.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        : [],
      status,
      createdAtIso: String(decodeFirestoreValue(f.createdAt) || ''),
    };

    topicCache.set(topicId, { expiresAt: Date.now() + TOPIC_CACHE_TTL_MS, data: record });
    return record;
  } catch {
    return null;
  }
}

function getRequestOrigin(req: Request): string {
  const envOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (rawHost) {
    const isLocal =
      rawHost.startsWith('localhost') ||
      rawHost.startsWith('127.0.0.1') ||
      rawHost.startsWith('0.0.0.0');
    const proto = isLocal ? rawProto || 'http' : 'https';
    return `${proto}://${rawHost}`;
  }

  return envOrigin || `http://localhost:${PORT}`;
}

function toSocialJpgUrl(rawUrl: string, origin: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  for (const file of BUILTIN_COVER_FILES) {
    const stem = file.replace(/\.jpg$/i, '');
    if (trimmed.includes(stem)) {
      return `${origin}/makala-covers/${file}`;
    }
  }

  const marker = '/image/upload/';
  if (trimmed.startsWith('https://res.cloudinary.com/') && trimmed.includes(marker)) {
    const idx = trimmed.indexOf(marker);
    const after = trimmed.slice(idx + marker.length);
    if (/^(?:[a-z_]+:[^/]+,?)+(\/|$)/i.test(after)) {
      return trimmed;
    }
    return `${trimmed.slice(0, idx + marker.length)}f_jpg,q_auto:good,w_1200,h_1200,c_limit/${after}`;
  }

  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return `${origin}${trimmed}`;
  }

  return '';
}

function resolveTopicSocialImage(topic: PublicTopicRecord, origin: string): string {
  const candidates: string[] = [];
  if (topic.coverImage) candidates.push(topic.coverImage);
  if (topic.images.length > 0) candidates.push(topic.images[0]);

  const inlineMatch = topic.body.match(/!\[[^\]]*\]\((https:\/\/[^\s)]+)\)/i);
  if (inlineMatch?.[1]) {
    candidates.push(inlineMatch[1]);
  }

  for (const candidate of candidates) {
    const resolved = toSocialJpgUrl(candidate, origin);
    if (resolved) return resolved;
  }

  return `${origin}/pwa-512x512.png`;
}

function extractSocialDescription(body: string, authorName: string, isMakala: boolean): string {
  const clean = body
    .replace(/\r\n/g, '\n')
    .replace(/!\[[^\]]*\]\(https?:\/\/[^\s)]+\)/gi, ' ')
    .replace(/@\[video(?:\|[^\]]*)?\]\(https?:\/\/[^\s)]+\)/gi, ' ')
    .replace(/\[(?:color|bg)=#[0-9a-fA-F]{3,6}\]/gi, '')
    .replace(/\[\/(?:color|bg|u)\]/gi, '')
    .replace(/\[u\]/gi, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/^[-*_]{3,}$/gm, ' ')
    .replace(/[*`_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!clean) {
    return isMakala
      ? `Soma makala kamili iliyoandikwa na ${authorName} kwenye Malosha Forums.`
      : `Shiriki na soma mjadala huu na ${authorName} kwenye Malosha Forums.`;
  }

  if (clean.length <= 185) return clean;
  const sliced = clean.slice(0, 182);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 100 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function isMakalaCategory(category: string, tags: string[]): boolean {
  const cat = category.trim().toLowerCase();
  if (
    cat === 'makala' ||
    cat === 'jamii intelligence' ||
    cat === 'teknolojia & sayansi' ||
    cat === 'teknolojia' ||
    cat === 'sayansi'
  ) {
    return true;
  }
  return tags.some((t) => t.trim().toLowerCase() === 'makala');
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(value: string): string {
  return escapeHtmlAttr(value);
}

function escapeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function applySocialMetaToHtml(
  html: string,
  opts: {
    origin: string;
    canonicalUrl: string;
    title: string;
    description: string;
    imageUrl: string;
    imageAlt: string;
    ogType: 'website' | 'article';
    authorName?: string;
    section?: string;
    publishedIso?: string;
    topic?: PublicTopicRecord | null;
  }
): string {
  const safeTitle = escapeHtmlAttr(opts.title);
  const safeDesc = escapeHtmlAttr(opts.description);
  const safeUrl = escapeHtmlAttr(opts.canonicalUrl);
  const safeImg = escapeHtmlAttr(opts.imageUrl);
  const safeImgAlt = escapeHtmlAttr(opts.imageAlt);

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${opts.ogType}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:card" content="summary_large_image" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeImg}" />`
    );

  const extraTags: string[] = [
    `<link rel="canonical" href="${safeUrl}" />`,
    `<meta property="og:url" content="${safeUrl}" />`,
    `<meta property="og:image:secure_url" content="${safeImg}" />`,
    `<meta property="og:image:alt" content="${safeImgAlt}" />`,
    `<meta name="twitter:image:alt" content="${safeImgAlt}" />`,
    `<meta property="og:locale" content="sw_TZ" />`,
  ];

  if (/\.(jpe?g)(\?|$)/i.test(opts.imageUrl) || opts.imageUrl.includes('f_jpg')) {
    extraTags.push(`<meta property="og:image:type" content="image/jpeg" />`);
  } else if (/\.png(\?|$)/i.test(opts.imageUrl)) {
    extraTags.push(`<meta property="og:image:type" content="image/png" />`);
  }

  if (opts.ogType === 'article' && opts.topic) {
    if (opts.authorName) {
      extraTags.push(`<meta property="article:author" content="${escapeHtmlAttr(opts.authorName)}" />`);
    }
    if (opts.section) {
      extraTags.push(`<meta property="article:section" content="${escapeHtmlAttr(opts.section)}" />`);
    }
    if (opts.publishedIso) {
      extraTags.push(
        `<meta property="article:published_time" content="${escapeHtmlAttr(opts.publishedIso)}" />`
      );
    }

    const articleLd = {
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      headline: opts.topic.title || opts.title,
      description: opts.description,
      image: [opts.imageUrl],
      datePublished: opts.publishedIso || undefined,
      author: {
        '@type': 'Person',
        name: opts.topic.authorName,
      },
      publisher: {
        '@type': 'Organization',
        name: 'Malosha Forums',
        logo: {
          '@type': 'ImageObject',
          url: `${opts.origin}/pwa-512x512.png`,
        },
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': opts.canonicalUrl,
      },
    };
    extraTags.push(`<script type="application/ld+json">${escapeJsonLd(articleLd)}</script>`);
  }

  out = out.replace('</head>', `    ${extraTags.join('\n    ')}\n  </head>`);
  return out;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  const httpServer = http.createServer(app);

  let vite: ViteDevServer | null = null;
  if (!IS_PRODUCTION) {
    try {
      const { createServer } = await import('vite');
      vite = await createServer({
        server: {
          middlewareMode: { server: httpServer },
          ws: { server: httpServer },
          hmr: false,
          watch: null,
          allowedHosts: true,
        },
        appType: 'custom',
      });
    } catch (err) {
      console.warn('Vite dev server unavailable, falling back to static dist:', err);
    }
  }

  async function renderHtmlWithSocialMeta(
    req: Request,
    res: Response,
    topicId: string | null
  ) {
    try {
      const origin = getRequestOrigin(req);
      const useDist = (IS_PRODUCTION || !vite) && fs.existsSync(distIndexHtmlPath);
      const htmlFilePath = useDist
        ? distIndexHtmlPath
        : path.join(__dirname, 'index.html');

      if (!fs.existsSync(htmlFilePath)) {
        res.status(503).send('Application build not found');
        return;
      }

      let rawHtml = fs.readFileSync(htmlFilePath, 'utf8');
      if (!useDist && vite) {
        rawHtml = await vite.transformIndexHtml(req.originalUrl, rawHtml);
      }

      if (topicId) {
        const topic = await fetchPublicTopicById(topicId);
        if (topic) {
          const makala = isMakalaCategory(topic.category, topic.tags);
          const canonicalUrl = makala
            ? `${origin}/m/${encodeURIComponent(topic.id)}`
            : `${origin}/?mada=${encodeURIComponent(topic.id)}`;
          const imageUrl = resolveTopicSocialImage(topic, origin);
          const cleanTitle = topic.title || (makala ? 'Makala — Malosha Forums' : 'Mjadala — Malosha Forums');
          const fullTitle = `${cleanTitle} | Malosha Forums`;
          const description = extractSocialDescription(topic.body, topic.authorName, makala);

          const finalHtml = applySocialMetaToHtml(rawHtml, {
            origin,
            canonicalUrl,
            title: fullTitle,
            description,
            imageUrl,
            imageAlt: cleanTitle,
            ogType: 'article',
            authorName: topic.authorName,
            section: makala ? 'Makala' : topic.category,
            publishedIso: topic.createdAtIso,
            topic,
          });

          res
            .status(200)
            .set({
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'public, max-age=30, stale-while-revalidate=120',
            })
            .end(finalHtml);
          return;
        }
      }

      const defaultTitle = 'Malosha Forums — Jukwaa la Mijadala';
      const defaultDesc =
        'Mfumo wa kisasa wa mijadala, makala, fursa, video fupi, na Mchart kwa usalama na ufanisi.';
      const cleanPath = req.path === '/' ? '/' : req.path;
      const finalHtml = applySocialMetaToHtml(rawHtml, {
        origin,
        canonicalUrl: `${origin}${cleanPath}`,
        title: defaultTitle,
        description: defaultDesc,
        imageUrl: `${origin}/pwa-512x512.png`,
        imageAlt: 'Malosha Forums',
        ogType: 'website',
      });

      res
        .status(200)
        .set({ 'Content-Type': 'text/html; charset=utf-8' })
        .end(finalHtml);
    } catch (err) {
      if (!IS_PRODUCTION && vite && err instanceof Error) {
        vite.ssrFixStacktrace(err);
      }
      res.status(500).send('Server error');
    }
  }

  // Dedicated dynamic OpenGraph routes for Makala & Topic links (before Vite/static fallback)
  app.get(['/ai', '/ai/', '/m-ai', '/m-ai/', '/malosha-ai', '/malosha-ai/'], async (req, res) => {
    try {
      const origin = getRequestOrigin(req);
      const useDist = (IS_PRODUCTION || !vite) && fs.existsSync(distIndexHtmlPath);
      const htmlFilePath = useDist
        ? distIndexHtmlPath
        : path.join(__dirname, 'index.html');

      if (!fs.existsSync(htmlFilePath)) {
        res.status(503).send('Application build not found');
        return;
      }

      let rawHtml = fs.readFileSync(htmlFilePath, 'utf8');
      if (!useDist && vite) {
        rawHtml = await vite.transformIndexHtml(req.originalUrl, rawHtml);
      }

      const finalHtml = applySocialMetaToHtml(rawHtml, {
        origin,
        canonicalUrl: `${origin}/ai`,
        title: 'M-Ai · Msaidizi wa Malosha Forums',
        description:
          'Uliza maswali, soma PDF, andika na ku-preview code, tengeneza poster na pata habari za teknolojia na dunia kupitia M-Ai. Jisajili au ingia kuanza.',
        imageUrl: `${origin}/pwa-512x512.png`,
        imageAlt: 'M-Ai — Malosha Forums',
        ogType: 'website',
      });

      res
        .status(200)
        .set({ 'Content-Type': 'text/html; charset=utf-8' })
        .end(finalHtml);
    } catch (err) {
      if (!IS_PRODUCTION && vite && err instanceof Error) {
        vite.ssrFixStacktrace(err);
      }
      res.status(500).send('Server error');
    }
  });

  app.get(['/m/:topicId', '/m/:topicId/'], async (req, res) => {
    const topicId = String(req.params.topicId || '').trim();
    await renderHtmlWithSocialMeta(req, res, topicId || null);
  });

  app.get('/', async (req, res) => {
    const queryTopicId =
      typeof req.query.m === 'string' && req.query.m.trim()
        ? req.query.m.trim()
        : typeof req.query.mada === 'string' && req.query.mada.trim()
          ? req.query.mada.trim()
          : null;
    await renderHtmlWithSocialMeta(req, res, queryTopicId);
  });

  const MALOSHA_AI_WORKER_URL = (
    process.env.MALOSHA_AI_WORKER_URL || 'https://malosha-forums-ai.mifumomaster.workers.dev'
  )
    .trim()
    .replace(/\/+$/, '');

  const geminiAi = process.env.GEMINI_API_KEY
    ? new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;
  const audioAi = process.env.GEMINI_API_KEY
    ? new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        apiVersion: 'v1beta',
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;

  let geminiHeliumCooldownUntil = 0;
  let geminiSearchCooldownUntil = 0;
  const getFastTextModels = (): ReadonlyArray<'gemini-helium' | 'gemini-3.5-flash-lite'> =>
    Date.now() < geminiHeliumCooldownUntil
      ? ['gemini-3.5-flash-lite']
      : ['gemini-helium', 'gemini-3.5-flash-lite'];
  const markGeminiModelFailure = (modelName: string, err: unknown): void => {
    if (modelName !== 'gemini-helium') return;
    const msg = err instanceof Error ? err.message : String(err);
    if (/429|quota|RESOURCE_EXHAUSTED|rate/i.test(msg)) {
      geminiHeliumCooldownUntil = Date.now() + 20 * 60 * 1000;
    } else if (/timeout|abort/i.test(msg)) {
      geminiHeliumCooldownUntil = Date.now() + 5 * 60 * 1000;
    }
  };

  // --- M-Ai / Kijiweni Multi-Category Daily News Briefing (cached 10 min) ---
  type DailyNewsCategory =
    | 'tanzania'
    | 'magazeti'
    | 'education_tz'
    | 'tech'
    | 'politics'
    | 'economy'
    | 'money_psychology'
    | 'motivation'
    | 'sports_tz'
    | 'sports'
    | 'science'
    | 'world';

  interface DailyNewsItem {
    id: string;
    title: string;
    summary: string;
    originalTitle?: string;
    originalSummary?: string;
    link: string;
    source: string;
    sourceId?: string;
    mnewsRegion?: MNewsRegion;
    continent?: MNewsContinent;
    country?: string;
    author?: string;
    category: DailyNewsCategory;
    publishedAt: string;
    imageUrl?: string;
  }

  interface DailyBriefSnapshot {
    expiresAt: number;
    updatedAt: string;
    tanzania: DailyNewsItem[];
    magazeti: DailyNewsItem[];
    education_tz: DailyNewsItem[];
    tech: DailyNewsItem[];
    politics: DailyNewsItem[];
    economy: DailyNewsItem[];
    money_psychology: DailyNewsItem[];
    motivation: DailyNewsItem[];
    sports_tz: DailyNewsItem[];
    sports: DailyNewsItem[];
    science: DailyNewsItem[];
    world: DailyNewsItem[];
    items: DailyNewsItem[];
  }

  let dailyBriefCache: DailyBriefSnapshot | null = null;
  let dailyBriefInFlight: Promise<DailyBriefSnapshot> | null = null;
  let dailyBriefBgRunning = false;

  // --- M-NEWS Persistent Source Configuration, Health Telemetry & SSRF Protection ---
  const mnewsStoreDir = path.join(__dirname, MNEWS_STORE_DIR_NAME);
  const mnewsConfigPath = path.join(mnewsStoreDir, 'sources-config.json');

  interface StoredMNewsConfig {
    disabledIds: string[];
    customSources: MNewsCustomSourceInput[];
    updatedAt?: string;
  }

  const isSafePublicHttpUrl = (rawUrl: string): boolean => {
    try {
      const u = new URL(rawUrl.trim());
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      if (u.username || u.password) return false;
      const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
      if (!host) return false;
      if (
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host === '::'
      ) {
        return false;
      }
      // Block IPv4 loopback, private, link-local / cloud metadata, and CGNAT ranges
      const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
      if (ipv4Match) {
        const a = Number(ipv4Match[1]);
        const b = Number(ipv4Match[2]);
        if (
          a === 0 ||
          a === 10 ||
          a === 127 ||
          (a === 169 && b === 254) ||
          (a === 172 && b >= 16 && b <= 31) ||
          (a === 192 && b === 168) ||
          (a === 100 && b >= 64 && b <= 127)
        ) {
          return false;
        }
      }
      // Block IPv6 private/link-local/loopback literals
      if (
        host.includes(':') &&
        (/^(fc|fd|fe8|fe9|fea|feb|::ffff:127\.|::ffff:10\.|::ffff:169\.254\.|::ffff:192\.168\.)/i.test(host) ||
          host === '::1')
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const readStoredMNewsConfig = (): StoredMNewsConfig => {
    try {
      if (fs.existsSync(mnewsConfigPath)) {
        const parsed = JSON.parse(fs.readFileSync(mnewsConfigPath, 'utf8')) as Partial<StoredMNewsConfig>;
        return {
          disabledIds: Array.isArray(parsed.disabledIds) ? parsed.disabledIds.map(String) : [],
          customSources: Array.isArray(parsed.customSources)
            ? (parsed.customSources as MNewsCustomSourceInput[]).filter((s) =>
                s && typeof s.feedUrl === 'string' && isSafePublicHttpUrl(s.feedUrl)
              )
            : [],
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
        };
      }
    } catch {
      // ignore read failure
    }
    return { disabledIds: [], customSources: [] };
  };

  const writeStoredMNewsConfig = (cfg: StoredMNewsConfig): void => {
    try {
      if (!fs.existsSync(mnewsStoreDir)) {
        fs.mkdirSync(mnewsStoreDir, { recursive: true, mode: 0o700 });
      }
      fs.writeFileSync(
        mnewsConfigPath,
        JSON.stringify({ ...cfg, updatedAt: new Date().toISOString() }, null, 2),
        { mode: 0o600 }
      );
    } catch {
      // ignore write failure on read-only hosts
    }
  };

  let activeMNewsConfig: StoredMNewsConfig = readStoredMNewsConfig();
  const mnewsSourceHealthMap = new Map<string, MNewsSourceHealth>();

  const getActiveMergedMNewsSources = (): MNewsSourceConfig[] =>
    mergeMNewsSources(activeMNewsConfig.disabledIds, activeMNewsConfig.customSources);

  const seedInitialMNewsHealth = (src: MNewsSourceConfig): MNewsSourceHealth => {
    const existing = mnewsSourceHealthMap.get(src.id);
    if (existing) {
      return {
        ...existing,
        ...src,
        status: !src.enabled ? 'disabled' : existing.status === 'disabled' ? 'working' : existing.status,
        statusMessage: !src.enabled ? 'Kimezimwa na msimamizi.' : existing.statusMessage,
      };
    }
    if (!src.enabled) {
      return {
        ...src,
        status: 'disabled',
        statusMessage: 'Kimezimwa na msimamizi.',
        collectedCount: 0,
        withPhotoCount: 0,
      };
    }
    if (src.knownUnavailableReason) {
      return {
        ...src,
        status: 'no_public_feed',
        statusMessage: src.knownUnavailableReason,
        collectedCount: 0,
        withPhotoCount: 0,
      };
    }
    return {
      ...src,
      status: 'working',
      statusMessage: 'Inasubiri ukaguzi wa kwanza…',
      collectedCount: 0,
      withPhotoCount: 0,
    };
  };
  const articleDetailCache = new Map<
    string,
    { summary: string; imageUrl?: string; at: number }
  >();

  const decodeXmlEntities = (str: string): string =>
    str
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : '';
      })
      .replace(/&#(\d+);/g, (_m, n) => {
        const code = Number(n);
        return Number.isFinite(code) ? String.fromCodePoint(code) : '';
      })
      .replace(/<\/(?:p|div|li|br|h[1-6])\s*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/\n\s*\n+/g, '\n\n')
      .trim();

  const cleanNewsSummary = (raw: string, maxLen = 4800): string => {
    let text = raw
      .replace(/\bThe post\b[\s\S]*?\bappeared first on\b.*$/i, '')
      .replace(/\bRead more\s*\.{0,3}\s*$/i, '')
      .replace(/\bContinue reading\s*\.{0,3}\s*$/i, '')
      .replace(/\bSoma zaidi\s*\.{0,3}\s*$/i, '')
      .replace(/\b\[(?:…|\.\.\.)\]\s*$/g, '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (text.length > maxLen) {
      const cut = text.slice(0, maxLen);
      const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
      text = lastStop > maxLen * 0.55 ? cut.slice(0, lastStop + 1).trim() : `${cut.trim()}…`;
    }
    return text;
  };

  const extractTag = (block: string, tag: string): string => {
    const safeTag = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = block.match(new RegExp(`<${safeTag}(?:\\s[^>]*)?>([\\s\\S]*?)</${safeTag}>`, 'i'));
    return match ? decodeXmlEntities(match[1]) : '';
  };

  const extractLink = (block: string): string => {
    const rawRssLink = extractTag(block, 'link');
    const atomHref = block.match(/<link[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>/i)?.[1] || '';
    const candidate = rawRssLink && /^https?:\/\//i.test(rawRssLink) ? rawRssLink : atomHref;
    if (!candidate) return '';
    if (/bing\.com\/news\/apiclick\.aspx/i.test(candidate)) {
      try {
        const u = new URL(candidate);
        const unwrapped = u.searchParams.get('url');
        if (unwrapped && /^https?:\/\//i.test(unwrapped)) {
          return unwrapped;
        }
      } catch {
        // fallback to candidate
      }
    }
    return candidate;
  };

  const extractNewsAuthor = (block: string, fallbackSource: string): string => {
    const raw =
      extractTag(block, 'dc:creator') ||
      extractTag(block, 'author') ||
      extractTag(block, 'itunes:author');
    const clean = raw.replace(/\s+/g, ' ').trim().slice(0, 64);
    if (clean && clean.length >= 2 && !/^unknown$/i.test(clean) && !clean.includes('@')) {
      return clean;
    }
    return fallbackSource;
  };

  const sanitizeNewsImageUrl = (raw?: string): string | undefined => {
    let clean = (raw || '')
      .trim()
      .replace(/&amp;/g, '&')
      .replace(/^http:\/\/(ichef\.bbci\.co\.uk|www\.bbc\.co\.uk|media\.cnn\.com|cdn\.|www\.bing\.com|bing\.com)/i, 'https://$1');
    if (clean.startsWith('//')) clean = `https:${clean}`;
    if (!clean || !/^https?:\/\//i.test(clean)) return undefined;
    const lower = clean.toLowerCase();
    if (
      lower.includes('doubleclick') ||
      lower.includes('feedburner') ||
      lower.includes('gravatar.com') ||
      lower.includes('pixel') ||
      lower.includes('1x1') ||
      lower.includes('spacer') ||
      lower.includes('blank.') ||
      lower.includes('placeholder') ||
      lower.includes('default-thumb') ||
      lower.includes('default_thumb') ||
      lower.includes('brand-logo') ||
      lower.includes('brand_logo') ||
      lower.includes('site-icon') ||
      lower.includes('apple-touch-icon') ||
      lower.includes('sprite') ||
      lower.includes('rsslogo') ||
      lower.includes('lh3.googleusercontent.com/j6_cof') ||
      lower.endsWith('.svg') ||
      lower.endsWith('.ico') ||
      lower.includes('favicon')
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
        // Keep clean
      }
    }
    if (lower.includes('bp.blogspot.com/') || lower.includes('blogger.googleusercontent.com/')) {
      clean = clean
        .replace(/\/s\d{2,4}(?:-c)?\//i, '/s1600/')
        .replace(/\/w\d{2,4}-h\d{2,4}[^/]*\//i, '/s1600/')
        .replace(/=w\d{2,4}-h\d{2,4}[^&\s]*/i, '=s1600')
        .replace(/=s\d{2,3}(?:-c)?$/i, '=s1600');
    }
    // Upgrade small ?w=... / ?width=... query params safely without corrupting path-based crops
    try {
      const parsed = new URL(clean);
      const smallW = Number(parsed.searchParams.get('w') || parsed.searchParams.get('width') || '0');
      if (smallW > 0 && smallW < 1000) {
        if (parsed.searchParams.has('w')) parsed.searchParams.set('w', '1400');
        if (parsed.searchParams.has('width')) parsed.searchParams.set('width', '1400');
      }
      if (parsed.searchParams.has('h') && Number(parsed.searchParams.get('h') || '0') < 600 && !lower.includes('bing.com/th')) {
        parsed.searchParams.delete('h');
      }
      if (parsed.searchParams.has('resize')) {
        parsed.searchParams.delete('resize');
      }
      if (parsed.searchParams.has('fit')) {
        parsed.searchParams.delete('fit');
      }
      clean = parsed.toString();
    } catch {
      // Keep sanitized URL as-is
    }

    return clean;
  };

  const extractImageUrl = (block: string): string | undefined => {
    // Pick highest-width <media:content> or <media:thumbnail> if multiple exist
    const mediaTagMatches = [
      ...(block.match(/<media:(?:content|thumbnail)\b[^>]*>/gi) || []),
    ];
    let bestMediaUrl: string | undefined;
    let bestMediaWidth = -1;
    for (const tag of mediaTagMatches) {
      const urlM = tag.match(/\burl=["']([^"']+)["']/i);
      const valid = sanitizeNewsImageUrl(urlM?.[1]);
      if (!valid) continue;
      const wM = tag.match(/\bwidth=["']?(\d+)/i);
      const w = wM ? Number(wM[1]) : 0;
      if (w > bestMediaWidth) {
        bestMediaWidth = w;
        bestMediaUrl = valid;
      }
    }
    if (bestMediaUrl) return bestMediaUrl;

    const bingImgM = block.match(/<News:Image[^>]*>([^<]+)<\/News:Image>/i);
    const validBingImg = sanitizeNewsImageUrl(bingImgM?.[1]);
    if (validBingImg) return validBingImg;

    const patterns = [
      /<enclosure[^>]+url=["'](https?:\/\/[^"']+|\/\/[^"']+)["']/i,
      /&lt;img[^&]*src=["']?(https?:\/\/[^"'\s&]+)/i,
      /<img[^>]+src=["'](https?:\/\/[^"']+|\/\/[^"']+)["']/i,
    ];
    for (const pat of patterns) {
      const m = block.match(pat);
      const valid = sanitizeNewsImageUrl(m?.[1]);
      if (valid) return valid;
    }
    return undefined;
  };

  const parseBriefTime = (raw?: string): number => {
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
    // Clamp broken future timestamps so stale items never pin themselves above real breaking news
    const maxAllowed = Date.now() + 5 * 60 * 1000;
    return ms > maxAllowed ? Date.now() : ms;
  };

  const normalizeIsoOrEmpty = (raw?: string): string => {
    const ms = parseBriefTime(raw);
    return ms > 0 ? new Date(ms).toISOString() : '';
  };

  const sortNewestFirst = (items: DailyNewsItem[]): DailyNewsItem[] =>
    [...items].sort((a, b) => parseBriefTime(b.publishedAt) - parseBriefTime(a.publishedAt));

  const stripSourceSuffixFromTitle = (title: string, fallbackSource: string) => {
    if (
      fallbackSource.startsWith('Habari Tanzania') ||
      fallbackSource.startsWith('Magazeti') ||
      fallbackSource.startsWith('Elimu TZ') ||
      fallbackSource.startsWith('Walimu TZ') ||
      fallbackSource.startsWith('Michezo TZ') ||
      fallbackSource.startsWith('International Sports') ||
      fallbackSource.startsWith('Mwanaspoti') ||
      fallbackSource.startsWith('Millard Ayo') ||
      fallbackSource.startsWith('Siasa') ||
      fallbackSource.startsWith('Africa Wire') ||
      fallbackSource.startsWith('Teknolojia') ||
      fallbackSource.startsWith('Tech & AI') ||
      fallbackSource.startsWith('Ugunduzi') ||
      fallbackSource.startsWith('Uchumi TZ') ||
      fallbackSource.startsWith('Money Psychology') ||
      fallbackSource.startsWith('Motivation') ||
      fallbackSource.startsWith('Mitandao TZ')
    ) {
      const sep = title.lastIndexOf(' - ');
      if (sep > 16 && sep < title.length - 2) {
        const maybeSrc = title.slice(sep + 3).trim();
        const maybeHead = title.slice(0, sep).trim();
        if (maybeSrc.length >= 2 && maybeSrc.length <= 48 && maybeHead.length >= 10) {
          return { title: maybeHead, source: maybeSrc };
        }
      }
    }
    return { title, source: fallbackSource };
  };

  const enrichArticleMeta = async (
    articleUrl: string,
    wantImage: boolean,
    wantSummary: boolean
  ): Promise<{ imageUrl?: string; summary?: string }> => {
    if (!articleUrl || !/^https?:\/\//i.test(articleUrl)) return {};
    const isGoogleWrapper = articleUrl.includes('news.google.com/');
    const cacheKey = canonicalizeBriefUrl(articleUrl);
    const cached = articleDetailCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 6 * 60 * 60 * 1000) {
      const hasNeededImg = !wantImage || Boolean(cached.imageUrl);
      const hasNeededSum = !wantSummary || Boolean(cached.summary);
      if (hasNeededImg && hasNeededSum) {
        return {
          ...(cached.imageUrl ? { imageUrl: cached.imageUrl } : {}),
          ...(cached.summary ? { summary: cached.summary } : {}),
        };
      }
    }

    try {
      const resp = await fetch(articleUrl, {
        method: 'GET',
        redirect: 'follow',
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
        },
        signal: AbortSignal.timeout(2600),
      });
      if (!resp.ok) return {};
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html') && !ct.includes('xhtml')) return {};
      const html = (await resp.text()).slice(0, 320000);

      let imageUrl: string | undefined;
      if (wantImage) {
        const metaImgPatterns = [
          /<meta[^>]+(?:property|name)=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i,
          /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image:secure_url["']/i,
          /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i,
          /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i,
          /<meta[^>]+(?:property|name)=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
          /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']twitter:image(?::src)?["']/i,
          /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
        ];
        for (const re of metaImgPatterns) {
          const m = html.match(re);
          const candidate = sanitizeNewsImageUrl(m?.[1]);
          if (candidate && !candidate.toLowerCase().includes('lh3.googleusercontent.com/j6_cof')) {
            imageUrl = candidate;
            break;
          }
        }
        if (!imageUrl && !isGoogleWrapper) {
          const articleChunk =
            html.match(/<article\b[\s\S]*?<\/article>/i)?.[0] ||
            html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ||
            '';
          const imgMatch = articleChunk.match(
            /<img[^>]+(?:src|data-src|data-lazy-src)=["'](https?:\/\/[^"']+)["'][^>]*>/i
          );
          const inlineImg = sanitizeNewsImageUrl(imgMatch?.[1]);
          if (inlineImg) imageUrl = inlineImg;
        }
      }

      let summary: string | undefined;
      if (wantSummary && !isGoogleWrapper) {
        const mainScope =
          html.match(/<article\b[\s\S]*?<\/article>/i)?.[0] ||
          html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ||
          html;
        const cleanedScope = mainScope
          .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
          .replace(/<nav\b[\s\S]*?<\/nav>/gi, ' ')
          .replace(/<footer\b[\s\S]*?<\/footer>/gi, ' ')
          .replace(/<aside\b[\s\S]*?<\/aside>/gi, ' ');

        const pMatches = cleanedScope.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || [];
        const paragraphs: string[] = [];
        let totalLen = 0;
        for (const pHtml of pMatches) {
          const pText = decodeXmlEntities(pHtml).replace(/\s+/g, ' ').trim();
          if (pText.length < 40) continue;
          if (
            /(cookies?|privacy policy|terms of service|all rights reserved|subscribe now|sign up for|javascript|haki zote zimehifadhiwa|matangazo|share this|follow us|tufuate kwenye|jisajili sasa)/i.test(
              pText
            )
          ) {
            continue;
          }
          if (paragraphs.some((existing) => existing === pText)) continue;
          paragraphs.push(pText);
          totalLen += pText.length;
          if (paragraphs.length >= 14 || totalLen >= 4200) break;
        }
        if (paragraphs.length > 0) {
          summary = cleanNewsSummary(paragraphs.join('\n\n'), 4500);
        }

        if (!summary || summary.length < 180) {
          const descPatterns = [
            /<meta[^>]+(?:property|name)=["']og:description["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:description["']/i,
            /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i,
          ];
          for (const re of descPatterns) {
            const m = html.match(re);
            if (m?.[1]) {
              const desc = cleanNewsSummary(decodeXmlEntities(m[1]), 2200);
              if (desc.length > (summary?.length || 0)) {
                summary = desc;
              }
            }
          }
        }
      }

      if (articleDetailCache.size > 2000) {
        const firstKey = articleDetailCache.keys().next().value;
        if (firstKey) articleDetailCache.delete(firstKey);
      }
      articleDetailCache.set(cacheKey, {
        summary: summary || cached?.summary || '',
        imageUrl: imageUrl || cached?.imageUrl,
        at: Date.now(),
      });

      return { imageUrl: imageUrl || cached?.imageUrl, summary: summary || cached?.summary };
    } catch {
      return {};
    }
  };

  const classifyMNewsCategoryServer = (
    title: string,
    summary: string,
    src: MNewsSourceConfig
  ): DailyNewsCategory => {
    const fallback = src.defaultCategory;
    const blob = `${title} ${summary}`.toLowerCase();
    const tzEduRe =
      /\b(walimu|mwalimu|elimu|shule|chuo\s+kikuu|vyuo\s+vikuu|wanafunzi|mwanafunzi|tamisemi|necta|heslb|tcu|nactvet|cwt|wizara\s+ya\s+elimu|kidato\s+cha|darasa\s+la|mtihani\s+wa\s+taifa|mikopo\s+ya\s+wanafunzi|ajira\s+za\s+walimu)\b/i;
    const tzPlaceRe =
      /\b(tanzania|zanzibar|pemba|dodoma|dar\s+es\s+salaam|arusha|mwanza|mbeya|tanga|morogoro|tamisemi|necta|heslb|tcu|cwt)\b/i;
    const footballRe =
      /\b(football|soccer|soka|mpira\s+wa\s+miguu|simba|yanga|young\s+africans|azam\s*fc|taifa\s+stars|ligi\s+kuu|nbc\s+premier|tff|mwanaspoti|premier\s+league|champions\s+league|europa\s+league|la\s+liga|serie\s+a|bundesliga|afcon|caf|fifa|world\s+cup|striker|goalkeeper|penalty|arsenal|chelsea|liverpool|man\s*(?:city|united)|real\s+madrid|barcelona|bayern|psg|inter\s+milan|juventus)\b/i;
    const nonFootballRe =
      /\b(nba|wnba|basketball|formula\s+1|\bf1\b|nascar|motogp|tennis|\batp\b|\bwta\b|wimbledon|golf|\bpga\b|rugby|cricket|boxing|ndondi|\bufc\b|\bmma\b|\bwwe\b|\bnfl\b|baseball|\bmlb\b|\bnhl\b|athletics|marathon|badminton|volleyball|netball|handball)\b/i;

    if (tzEduRe.test(blob) && (src.region === 'tanzania' || tzPlaceRe.test(blob))) {
      return 'education_tz';
    }
    if (!nonFootballRe.test(blob) && footballRe.test(blob)) {
      return src.region === 'tanzania' || tzPlaceRe.test(blob) ? 'sports_tz' : 'sports';
    }
    if (
      /\b(psychology\s+of\s+money|saikolojia\s+ya\s+fedha|behavioral\s+finance|wealth\s+mindset|financial\s+habits|saving\s+habits)\b/i.test(
        blob
      )
    ) {
      return 'money_psychology';
    }
    if (
      /\b(motivational\s+speaker|motivation\s+speaker|inspirational|hamasa|mafanikio|self[- ]improvement|personal\s+growth|mindset|leadership\s+lessons)\b/i.test(
        blob
      )
    ) {
      return 'motivation';
    }
    if (
      src.region === 'tech_ai' ||
      /\b(artificial\s+intelligence|\bai\b|llm|openai|anthropic|gemini|deepmind|cybersecurity|ransomware|malware|zero-day|vulnerability|semiconductor|nvidia|apple|microsoft|google|startup|software|smartphone|fintech|teknolojia|akili\s+mnemba)\b/i.test(
        blob
      )
    ) {
      return /\b(nasa|space|quantum|physics|biology|vaccine|medical|scientific|discovery|ugunduzi|sayansi)\b/i.test(
        blob
      )
        ? 'science'
        : 'tech';
    }
    if (
      /\b(ugunduzi|sayansi|utafiti|nasa|space|astronomy|physics|biology|climate\s+study|medical\s+breakthrough|scientific\s+discovery|researchers\s+discover)\b/i.test(
        blob
      )
    ) {
      return 'science';
    }
    if (
      /\b(gazeti|magazeti|mwananchi|habarileo|nipashe|the\s+citizen|daily\s+news|jamhuri|vichwa\s+vya\s+habari)\b/i.test(
        blob
      )
    ) {
      return 'magazeti';
    }
    if (
      /\b(rais|samia|bunge|mbunge|serikali|waziri|uchaguzi|katiba|siasa|ikulu|mahakama|president|parliament|minister|election|government|senate|congress|summit|diplomacy|sanctions|ceasefire)\b/i.test(
        blob
      )
    ) {
      return 'politics';
    }
    if (
      /\b(uchumi|biashara|benki|bot|shilingi|dola|mfumuko|bajeti|kodi|tra|uwekezaji|hisa|economy|business|trade|investment|gdp|inflation|markets|stock|stocks|oil\s+price|central\s+bank)\b/i.test(
        blob
      )
    ) {
      return 'economy';
    }
    return fallback;
  };

  const fetchMNewsSource = async (
    src: MNewsSourceConfig
  ): Promise<{ items: DailyNewsItem[]; health: MNewsSourceHealth }> => {
    const checkedAt = new Date().toISOString();
    if (!src.enabled) {
      const health: MNewsSourceHealth = {
        ...src,
        status: 'disabled',
        statusMessage: 'Kimezimwa na msimamizi.',
        lastCheckedAt: checkedAt,
        collectedCount: 0,
        withPhotoCount: 0,
      };
      mnewsSourceHealthMap.set(src.id, health);
      return { items: [], health };
    }

    if (!isSafePublicHttpUrl(src.feedUrl)) {
      const health: MNewsSourceHealth = {
        ...src,
        status: 'error',
        statusMessage: 'Kiungo cha chanzo hakijakubalika (lazima kiwe HTTP/HTTPS cha umma).',
        lastCheckedAt: checkedAt,
        collectedCount: 0,
        withPhotoCount: 0,
      };
      mnewsSourceHealthMap.set(src.id, health);
      return { items: [], health };
    }

    const t0 = Date.now();
    try {
      const targetUrl =
        src.transport === 'wp_json'
          ? `${src.feedUrl}${src.feedUrl.includes('?') ? '&' : '?'}per_page=${Math.min(50, src.limit)}&_embed=wp:featuredmedia`
          : src.feedUrl;
      const resp = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          Accept:
            src.transport === 'wp_json' || src.transport === 'json_api'
              ? 'application/json'
              : 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
          'User-Agent': 'Mozilla/5.0 (compatible; MaloshaForums-MNEWS/2.0)',
        },
        signal: AbortSignal.timeout(6000),
        redirect: 'follow',
      });
      const latencyMs = Date.now() - t0;

      if (!resp.ok) {
        const statusType: MNewsSourceStatus =
          resp.status === 404 || resp.status === 410
            ? 'no_public_feed'
            : resp.status === 401 || resp.status === 403 || resp.status === 429 || resp.status >= 500
              ? 'unavailable'
              : 'error';
        const reason =
          src.knownUnavailableReason ||
          (resp.status === 403
            ? 'Seva inazuia ufikiaji wa kiotomatiki (HTTP 403 Forbidden).'
            : resp.status === 429
              ? 'Kikomo cha maombi kimefikiwa (HTTP 429 Too Many Requests).'
              : resp.status === 404
                ? 'RSS Feed / API haikupatikana (HTTP 404 Not Found).'
                : `Seva imejibu kwa hitilafu HTTP ${resp.status}.`);
        const health: MNewsSourceHealth = {
          ...src,
          status: statusType,
          httpStatus: resp.status,
          statusMessage: reason,
          lastCheckedAt: checkedAt,
          latencyMs,
          collectedCount: 0,
          withPhotoCount: 0,
        };
        mnewsSourceHealthMap.set(src.id, health);
        return { items: [], health };
      }

      const rawText = await resp.text();
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      let items: DailyNewsItem[] = [];

      if (src.transport === 'wp_json' || ct.includes('application/json') || rawText.trimStart().startsWith('[')) {
        try {
          const parsed = JSON.parse(rawText) as unknown;
          if (Array.isArray(parsed)) {
            items = parsed
              .slice(0, src.limit)
              .map((entry, idx) => {
                const wp = entry as {
                  id?: number;
                  date_gmt?: string;
                  date?: string;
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
                          large?: { source_url?: string };
                          medium_large?: { source_url?: string };
                          full?: { source_url?: string };
                        };
                      };
                    }>;
                  };
                };
                const title = decodeXmlEntities(wp.title?.rendered || '').slice(0, 180).trim();
                const link = String(wp.link || '').trim();
                const rawHtml =
                  (wp.content?.rendered || '').length > (wp.excerpt?.rendered || '').length
                    ? wp.content?.rendered || ''
                    : wp.excerpt?.rendered || '';
                const summary = cleanNewsSummary(decodeXmlEntities(rawHtml), 1800);
                const media = wp._embedded?.['wp:featuredmedia']?.[0];
                const mediaUrl =
                  media?.media_details?.sizes?.large?.source_url ||
                  media?.media_details?.sizes?.medium_large?.source_url ||
                  media?.media_details?.sizes?.full?.source_url ||
                  media?.source_url ||
                  '';
                const imageUrl = sanitizeNewsImageUrl(mediaUrl) || extractImageUrl(rawHtml);
                const pubIso = normalizeIsoOrEmpty(wp.date_gmt ? `${wp.date_gmt}Z` : wp.date);
                const category = classifyMNewsCategoryServer(title, summary, src);
                return {
                  id: `${src.id}-${wp.id || idx}`,
                  title,
                  summary: summary && summary.toLowerCase() !== title.toLowerCase() ? summary : '',
                  link,
                  source: src.name,
                  sourceId: src.id,
                  mnewsRegion: src.region,
                  continent: src.continent,
                  country: src.country,
                  author: wp._embedded?.author?.[0]?.name || src.name,
                  category,
                  publishedAt: pubIso,
                  ...(imageUrl ? { imageUrl } : {}),
                } as DailyNewsItem;
              })
              .filter((it) => Boolean(it.title && it.link && it.title.length >= 10));
          }
        } catch {
          items = [];
        }
      } else {
        const blocks = [
          ...(rawText.match(/<item\b[\s\S]*?<\/item>/gi) || []),
          ...(rawText.match(/<entry\b[\s\S]*?<\/entry>/gi) || []),
        ].slice(0, src.limit);

        items = blocks
          .map((blk, idx) => {
            const rawTitle = extractTag(blk, 'title');
            const title = rawTitle.replace(/\s+/g, ' ').trim().slice(0, 180);
            const author = extractNewsAuthor(blk, src.name);
            const contentRaw = extractTag(blk, 'content:encoded');
            const descRaw =
              extractTag(blk, 'description') ||
              extractTag(blk, 'summary') ||
              extractTag(blk, 'content');
            const bestRaw = contentRaw.length > descRaw.length ? contentRaw : descRaw;
            const cleaned = cleanNewsSummary(bestRaw, 2200);
            const summary =
              cleaned && cleaned.toLowerCase() !== title.toLowerCase() ? cleaned : '';
            let link = extractLink(blk);
            if (!link) {
              const guidVal = extractTag(blk, 'guid').trim();
              if (/^https?:\/\//i.test(guidVal)) link = guidVal;
            }
            const pubRaw =
              extractTag(blk, 'pubDate') ||
              extractTag(blk, 'dc:date') ||
              extractTag(blk, 'published') ||
              extractTag(blk, 'updated');
            const imageUrl = extractImageUrl(blk);
            const category = classifyMNewsCategoryServer(title, summary, src);
            return {
              id: `${src.id}-${idx}-${link.slice(-14)}`,
              title,
              summary,
              link,
              source: src.name,
              sourceId: src.id,
              mnewsRegion: src.region,
              continent: src.continent,
              country: src.country,
              author,
              category,
              publishedAt: normalizeIsoOrEmpty(pubRaw),
              ...(imageUrl ? { imageUrl } : {}),
            } as DailyNewsItem;
          })
          .filter((it) => Boolean(it.title && it.link && it.title.length >= 10));
      }

      if (items.length === 0) {
        const looksHtml = /<html|<body|<!doctype html/i.test(rawText.slice(0, 800));
        const health: MNewsSourceHealth = {
          ...src,
          status: looksHtml ? 'no_public_feed' : 'unavailable',
          httpStatus: resp.status,
          statusMessage:
            src.knownUnavailableReason ||
            (looksHtml
              ? 'Tovuti imerudisha ukurasa wa HTML badala ya RSS/API feed ya habari.'
              : 'Chanzo hakikutoa makala yoyote kwa sasa.'),
          lastCheckedAt: checkedAt,
          latencyMs,
          collectedCount: 0,
          withPhotoCount: 0,
        };
        mnewsSourceHealthMap.set(src.id, health);
        return { items: [], health };
      }

      const sortedItems = sortNewestFirst(items);
      const withPhotos = sortedItems.filter((it) => Boolean(it.imageUrl)).length;
      const health: MNewsSourceHealth = {
        ...src,
        status: 'working',
        httpStatus: resp.status,
        statusMessage: `Kinafanya kazi (${sortedItems.length} habari, ${withPhotos} na picha)`,
        lastCheckedAt: checkedAt,
        lastSuccessAt: checkedAt,
        latencyMs,
        collectedCount: sortedItems.length,
        withPhotoCount: withPhotos,
        latestHeadline: sortedItems[0]?.title,
        latestPublishedAt: sortedItems[0]?.publishedAt || checkedAt,
      };
      mnewsSourceHealthMap.set(src.id, health);
      return { items: sortedItems, health };
    } catch (err) {
      const latencyMs = Date.now() - t0;
      const msg = err instanceof Error ? err.message : 'Hitilafu ya mtandao';
      const health: MNewsSourceHealth = {
        ...src,
        status: src.knownUnavailableReason ? 'no_public_feed' : 'unavailable',
        statusMessage:
          src.knownUnavailableReason ||
          (msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort')
            ? 'Muda wa kuunganisha chanzo umeisha (Timeout).'
            : `Imeshindwa kufikia chanzo (${msg.slice(0, 90)}).`),
        lastCheckedAt: checkedAt,
        latencyMs,
        collectedCount: 0,
        withPhotoCount: 0,
      };
      mnewsSourceHealthMap.set(src.id, health);
      return { items: [], health };
    }
  };

  const probeCustomMNewsEndpoint = async (
    rawUrl: string,
    transportHint?: MNewsTransport
  ): Promise<{
    reachable: boolean;
    detectedTransport: MNewsTransport;
    status: MNewsSourceStatus;
    httpStatus?: number;
    itemCount: number;
    withPhotoCount: number;
    sampleHeadline?: string;
    message: string;
  }> => {
    const url = rawUrl.trim();
    if (!isSafePublicHttpUrl(url)) {
      return {
        reachable: false,
        detectedTransport: transportHint || 'rss',
        status: 'error',
        itemCount: 0,
        withPhotoCount: 0,
        message: 'Kiungo lazima kiwe https:// au http:// cha umma (sio localhost/IP ya ndani).',
      };
    }

    const tempSrc: MNewsSourceConfig = {
      id: 'probe_temp',
      name: 'Probe',
      siteUrl: url,
      feedUrl: url,
      region: 'international',
      continent: 'Afrika',
      country: 'Global',
      defaultCategory: 'world',
      transport: transportHint || (url.includes('wp-json') ? 'wp_json' : 'rss'),
      language: 'en',
      isBuiltIn: false,
      enabled: true,
      limit: 12,
    };

    try {
      const resp = await fetch(
        tempSrc.transport === 'wp_json'
          ? `${url}${url.includes('?') ? '&' : '?'}per_page=10&_embed=wp:featuredmedia`
          : url,
        {
          method: 'GET',
          headers: {
            Accept: 'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml, text/html',
            'User-Agent': 'Mozilla/5.0 (compatible; MaloshaForums-MNEWS/2.0)',
          },
          signal: AbortSignal.timeout(6500),
          redirect: 'follow',
        }
      );
      if (!resp.ok) {
        return {
          reachable: false,
          detectedTransport: tempSrc.transport,
          status: resp.status === 404 ? 'no_public_feed' : 'unavailable',
          httpStatus: resp.status,
          itemCount: 0,
          withPhotoCount: 0,
          message: `Chanzo hakikupatikana (HTTP ${resp.status}).`,
        };
      }
      const txt = await resp.text();
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('json') || txt.trimStart().startsWith('[')) {
        tempSrc.transport = 'wp_json';
      } else if (/<feed\b/i.test(txt.slice(0, 600))) {
        tempSrc.transport = 'atom';
      } else {
        tempSrc.transport = 'rss';
      }
      const res = await fetchMNewsSource(tempSrc);
      mnewsSourceHealthMap.delete('probe_temp');
      const ok = res.items.length > 0;
      return {
        reachable: ok,
        detectedTransport: tempSrc.transport,
        status: ok ? 'working' : res.health.status,
        httpStatus: resp.status,
        itemCount: res.items.length,
        withPhotoCount: res.items.filter((x) => Boolean(x.imageUrl)).length,
        sampleHeadline: res.items[0]?.title,
        message: ok
          ? `Imepatikana! (${res.items.length} habari, ${res.items.filter((x) => Boolean(x.imageUrl)).length} zina picha)`
          : res.health.statusMessage,
      };
    } catch (err) {
      return {
        reachable: false,
        detectedTransport: tempSrc.transport,
        status: 'unavailable',
        itemCount: 0,
        withPhotoCount: 0,
        message: err instanceof Error ? err.message : 'Imeshindwa kuunganisha na chanzo.',
      };
    }
  };

  const canonicalizeBriefUrl = (rawUrl: string): string => {
    try {
      const u = new URL(rawUrl.trim());
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'at_medium', 'at_campaign', 'ocid', 'guccounter', 'ref'].forEach(
        (p) => u.searchParams.delete(p)
      );
      u.hash = '';
      return `${u.hostname.replace(/^www\./, '').toLowerCase()}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase();
    } catch {
      return rawUrl.trim().split('#')[0].replace(/\/+$/, '').toLowerCase();
    }
  };

  const canonicalizeImageUrlForDedupe = (rawUrl?: string): string => {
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
  };

  const BRIEF_STOP_WORDS = new Set([
    'about', 'after', 'again', 'against', 'amid', 'among', 'baada', 'bila', 'chake', 'chini',
    'could', 'first', 'from', 'habari', 'hadi', 'hapa', 'have', 'hii', 'hivi', 'huko', 'into',
    'jamaa', 'jana', 'jeuri', 'juu', 'kabla', 'kama', 'katika', 'kati', 'kuhusu', 'kuna', 'kutoka',
    'kuwa', 'kwa', 'kwamba', 'kwenye', 'lakini', 'more', 'most', 'mpya', 'muda', 'nchini', 'ndani',
    'news', 'nhasi', 'nini', 'nyingine', 'over', 'pamoja', 'pia', 'pote', 'rais', 'sana', 'sasa',
    'says', 'said', 'serikali', 'should', 'since', 'taarifa', 'tanzania', 'than', 'that', 'their',
    'them', 'then', 'there', 'these', 'they', 'this', 'under', 'wake', 'wale', 'wali', 'watu',
    'were', 'what', 'when', 'where', 'which', 'while', 'will', 'with', 'would', 'yake', 'yako',
    'yale', 'yote', 'zaidi', 'zake', 'zote',
  ]);

  const extractBriefHeadlineTokens = (title: string): Set<string> => {
    const words = (title || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !BRIEF_STOP_WORDS.has(w));
    return new Set(words);
  };

  const areBriefTitlesDuplicate = (
    titleA: string,
    tokensA: Set<string>,
    titleB: string,
    tokensB: Set<string>
  ): boolean => {
    if (titleA.length >= 16 && titleB.length >= 16 && titleA === titleB) return true;
    if (tokensA.size < 3 || tokensB.size < 3) return false;
    let overlap = 0;
    tokensA.forEach((w) => {
      if (tokensB.has(w)) overlap += 1;
    });
    const union = tokensA.size + tokensB.size - overlap;
    const jaccard = union > 0 ? overlap / union : 0;
    if (jaccard >= 0.45) return true;
    const minSize = Math.min(tokensA.size, tokensB.size);
    return minSize >= 4 && overlap / minSize >= 0.65;
  };

  const dedupeNewsItems = (items: DailyNewsItem[]): DailyNewsItem[] => {
    const seenUrls = new Set<string>();
    const seenImages = new Set<string>();
    const seenRecords: Array<{ normTitle: string; tokens: Set<string> }> = [];
    const out: DailyNewsItem[] = [];
    for (const item of items) {
      const urlKey = canonicalizeBriefUrl(item.link);
      const imgKey = canonicalizeImageUrlForDedupe(item.imageUrl);
      const titleKey = item.title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
      if (seenUrls.has(urlKey)) continue;
      if (imgKey && seenImages.has(imgKey)) continue;
      const tokens = extractBriefHeadlineTokens(item.title);
      const dupTitle = seenRecords.some((rec) =>
        areBriefTitlesDuplicate(titleKey, tokens, rec.normTitle, rec.tokens)
      );
      if (dupTitle) continue;
      seenUrls.add(urlKey);
      if (imgKey) seenImages.add(imgKey);
      if (titleKey.length >= 12) {
        seenRecords.push({ normTitle: titleKey, tokens });
      }
      out.push(item);
    }
    return out;
  };

  // --- Reliable Chunked En -> Sw Translator & Pre-Translation Cache ---
  const serverNewsTranslationMap = new Map<
    string,
    { titleSw: string; summarySw: string; origTitle: string; origSummary: string; at: number }
  >();

  const stripTemplateBoilerplateForLangCheck = (raw: string): string =>
    (raw || '')
      .replace(/###\s*Mambo Muhimu[\s\S]*$/i, '')
      .replace(/Chanzo(?:\s*&\s*Rejea)?\s*:[^\n]*$/gim, '')
      .replace(/https?:\/\/\S+/gi, ' ')
      .trim();

  const isNewsItemLikelyEnglishServer = (item: Pick<DailyNewsItem, 'title' | 'summary' | 'source'>): boolean => {
    const src = (item.source || '').toLowerCase();
    // Strictly Swahili-only outlets never need English->Swahili translation
    if (
      src.includes('bbc swahili') ||
      src.includes('dw kiswahili') ||
      src.includes('rfi kiswahili') ||
      src.includes('voa swahili') ||
      src.includes('trt afrika') ||
      src.includes('habarileo') ||
      src.includes('global publishers') ||
      src.includes('mwananchi') ||
      src.includes('mwanaspoti') ||
      src.includes('itv tanzania') ||
      src.includes('wasafi') ||
      src.includes('eatv') ||
      src.includes('jamhuri')
    ) {
      return false;
    }

    const swWordRe =
      /\b(na|ya|wa|za|kwa|katika|kuwa|kwamba|hiyo|hii|hizi|hizo|yake|wake|lake|kutoka|baada|kabla|kwenye|sana|pia|lakini|au|ikiwa|habari|rais|serikali|watu|mpya|walimu|mwalimu|elimu|shule|chuo|wanafunzi|mwanafunzi|mwaka|leo|jana|kesho|nchini|dunia|taarifa|mambo|muhimu|kutokana|kuhusu|katikati|baadhi|wengi|zaidi|michezo|timu|klabu|ushindi|mchezaji|kocha)\b/g;
    const enWordRe =
      /\b(the|and|for|with|that|this|these|those|from|have|has|had|are|was|were|will|would|could|should|about|into|over|after|before|under|between|new|says|said|how|why|what|who|when|where|which|their|your|our|more|than|its|not|but|can|now|year|years|world|researchers|scientists|study|government|people|market|global|report|court|talks|launches|wins|hits|cuts|raises|finds|shows|warns|urges|plans|makes|gets|takes|goes|sees|data|tech|students|teachers|education|school|schools|university|is|in|on|to|of|by|as|at|an|be|or|if|up|out|us|uk|ai|ceo|league|match|coach|striker|goals|club|manager|transfer|fixtures|champions)\b/g;

    const cleanTitle = (item.title || '').toLowerCase();
    const cleanSummary = stripTemplateBoilerplateForLangCheck(item.summary || '').toLowerCase();
    const fullText = `${cleanTitle} ${cleanSummary}`.trim();

    const titleSw = (cleanTitle.match(swWordRe) || []).length;
    const titleEn = (cleanTitle.match(enWordRe) || []).length;
    if (titleEn >= 2 && titleSw === 0) return true;
    if (titleEn >= 1 && titleSw === 0 && cleanSummary.length < 40) return true;

    const swHits = (fullText.match(swWordRe) || []).length;
    const enHits = (fullText.match(enWordRe) || []).length;

    const isKnownEnglishOutlet =
      src.includes('techcrunch') ||
      src.includes('the verge') ||
      src.includes('wired') ||
      src.includes('ars technica') ||
      src.includes('mit tech') ||
      src.includes('the hacker news') ||
      src.includes('bleepingcomputer') ||
      src.includes('venturebeat') ||
      src.includes('google ai') ||
      src.includes('bbc world') ||
      src.includes('bbc sport') ||
      src.includes('bbc football') ||
      src.includes('bbc africa') ||
      src.includes('bbc science') ||
      src.includes('bbc business') ||
      src.includes('bbc asia') ||
      src.includes('bbc latin') ||
      src.includes('bbc us') ||
      src.includes('bbc politics') ||
      src.includes('cnn') ||
      src.includes('reuters') ||
      src.includes('associated press') ||
      src.includes('al jazeera') ||
      src.includes('france 24') ||
      src.includes('dw ') ||
      src.includes('sky news') ||
      src.includes('euronews') ||
      src.includes('afp') ||
      src.includes('bloomberg') ||
      src.includes('cnbc') ||
      src.includes('nbc news') ||
      src.includes('cna asia') ||
      src.includes('japan times') ||
      src.includes('abc news') ||
      src.includes('rnz') ||
      src.includes('mercopress') ||
      src.includes('buenos aires') ||
      src.includes('the citizen') ||
      src.includes('citizen digital') ||
      src.includes('daily nation') ||
      src.includes('ntv kenya') ||
      src.includes('daily monitor') ||
      src.includes('new times') ||
      src.includes('capital fm') ||
      src.includes('africanews') ||
      src.includes('news24') ||
      src.includes('enca') ||
      src.includes('channels tv') ||
      src.includes('channels television') ||
      src.includes('premium times') ||
      src.includes('punch') ||
      src.includes('joy online') ||
      src.includes('daily maverick') ||
      src.includes('vanguard');

    if (isKnownEnglishOutlet) {
      return swHits < enHits + 2 || swHits < 3;
    }

    return (enHits >= 2 && enHits > swHits) || (enHits >= 1 && swHits === 0);
  };

  const splitTranslationChunks = (text: string, maxChunkLen: number): string[] => {
    const clean = text.trim();
    if (!clean) return [];
    if (clean.length <= maxChunkLen) return [clean];
    const paragraphs = clean.split(/\n{2,}/);
    const chunks: string[] = [];
    let current = '';
    for (const para of paragraphs) {
      const p = para.trim();
      if (!p) continue;
      if (p.length > maxChunkLen) {
        if (current) {
          chunks.push(current);
          current = '';
        }
        const sentences = p.split(/(?<=[.!?])\s+/);
        let sBuf = '';
        for (const s of sentences) {
          if (s.length > maxChunkLen) {
            if (sBuf) {
              chunks.push(sBuf);
              sBuf = '';
            }
            for (let i = 0; i < s.length; i += maxChunkLen) {
              chunks.push(s.slice(i, i + maxChunkLen));
            }
          } else if (sBuf && sBuf.length + 1 + s.length > maxChunkLen) {
            chunks.push(sBuf);
            sBuf = s;
          } else {
            sBuf = sBuf ? `${sBuf} ${s}` : s;
          }
        }
        if (sBuf) chunks.push(sBuf);
      } else if (current && current.length + 2 + p.length > maxChunkLen) {
        chunks.push(current);
        current = p;
      } else {
        current = current ? `${current}\n\n${p}` : p;
      }
    }
    if (current) chunks.push(current);
    return chunks;
  };

  const translateSingleGtxChunk = async (chunk: string): Promise<string> => {
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=sw&dt=t&q=${encodeURIComponent(chunk)}`;
      const upstream = await fetch(url, {
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0 MaloshaForums/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      if (upstream.ok) {
        const data = (await upstream.json()) as unknown;
        if (Array.isArray(data) && Array.isArray(data[0])) {
          const joined = data[0]
            .map((part) => (Array.isArray(part) && typeof part[0] === 'string' ? part[0] : ''))
            .join('')
            .trim();
          if (joined) return joined;
        }
      }
    } catch {
      // ignore
    }
    return '';
  };

  const translateSingleMyMemoryChunk = async (chunk: string): Promise<string> => {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk.slice(0, 460))}&langpair=en|sw`;
      const upstream = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(7000),
      });
      if (upstream.ok) {
        const data = (await upstream.json()) as {
          responseData?: { translatedText?: string };
          responseStatus?: number;
        };
        const translated = data?.responseData?.translatedText?.trim();
        if (translated && !/MYMEMORY WARNING/i.test(translated)) {
          return translated;
        }
      }
    } catch {
      // ignore
    }
    return '';
  };

  const translateSingleGeminiText = async (text: string): Promise<string> => {
    if (!geminiAi) return '';
    for (const modelName of getFastTextModels()) {
      try {
        const interaction = await Promise.race([
          geminiAi.interactions.create({
            model: modelName,
            input: `Tafsiri maandishi yafuatayo kwenda Kiswahili fasaha na sahihi bila kubadilisha majina ya watu, taasisi wala maana, na bila maelezo ya ziada:\n\n${text.slice(0, 4500)}`,
            system_instruction: 'Wewe ni mtafsiri bingwa wa Kiingereza kwenda Kiswahili. Rudisha tafsiri pekee.',
            ...(modelName === 'gemini-helium'
              ? { generation_config: { thinking_level: 'minimal' } }
              : {}),
            store: false,
          }),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 9500)),
        ]);
        const outputs = (interaction as { outputs?: Array<{ type?: string; text?: string }> })?.outputs;
        const outText =
          (interaction.output_text || '').trim() ||
          (Array.isArray(outputs)
            ? outputs
                .filter((o) => o?.type === 'text' && typeof o.text === 'string')
                .map((o) => o.text || '')
                .join('\n')
                .trim()
            : '');
        if (outText) return outText;
      } catch (err) {
        markGeminiModelFailure(modelName, err);
      }
    }
    return '';
  };

  const translateTextEnToSw = async (text: string, allowGemini = true): Promise<string> => {
    const clean = text.trim();
    if (!clean) return '';

    // 1. Primary: chunked Google Translate lightweight endpoint with per-chunk MyMemory rescue
    const gtxChunks = splitTranslationChunks(clean, 880);
    if (gtxChunks.length > 0) {
      const resolvedParts = await Promise.all(
        gtxChunks.map(async (chunk) => {
          const gtx = await translateSingleGtxChunk(chunk);
          if (gtx) return gtx;
          const mmSub = splitTranslationChunks(chunk, 420);
          const mmParts = await Promise.all(mmSub.map((sub) => translateSingleMyMemoryChunk(sub)));
          const rescued = mmParts.filter(Boolean).join(' ').trim();
          return rescued;
        })
      );
      if (resolvedParts.some((p) => p.length > 0)) {
        const merged = resolvedParts
          .map((p, idx) => p || gtxChunks[idx])
          .join(clean.includes('\n\n') ? '\n\n' : ' ')
          .trim();
        if (merged && merged !== clean) return merged;
      }
    }

    // 2. Fallback: Gemini translation (skip during fast batch feed warmup)
    if (allowGemini) {
      const geminiResult = await translateSingleGeminiText(clean);
      if (geminiResult) return geminiResult;
    }

    return clean;
  };

  const translateBriefSlice = async (slice: DailyNewsItem[], allowGemini = false): Promise<void> => {
    await Promise.all(
      slice.map(async (item) => {
        const origTitle = item.title.trim();
        const origSummary = (item.summary || item.title).trim();
        try {
          const [swTitleRaw, swSummaryRaw] = await Promise.all([
            translateTextEnToSw(origTitle, allowGemini),
            translateTextEnToSw(origSummary, allowGemini),
          ]);
          const swTitle = (swTitleRaw || origTitle).trim();
          const swSummary = (swSummaryRaw || origSummary).trim();
          if (swTitle !== origTitle || swSummary !== origSummary) {
            item.originalTitle = origTitle;
            item.originalSummary = origSummary;
            item.title = swTitle;
            item.summary = swSummary;
            const key = canonicalizeBriefUrl(item.link || item.id);
            if (serverNewsTranslationMap.size > 1600) {
              const firstKey = serverNewsTranslationMap.keys().next().value;
              if (firstKey) serverNewsTranslationMap.delete(firstKey);
            }
            serverNewsTranslationMap.set(key, {
              titleSw: swTitle,
              summarySw: swSummary,
              origTitle,
              origSummary,
              at: Date.now(),
            });
          }
        } catch {
          // Keep original if transient failure occurs
        }
      })
    );
  };

  const preTranslateEnglishBriefItems = async (
    items: DailyNewsItem[],
    maxSync = 32
  ): Promise<DailyNewsItem[]> => {
    const now = Date.now();
    const candidates: DailyNewsItem[] = [];
    for (const item of items) {
      const key = canonicalizeBriefUrl(item.link || item.id);
      const cached = serverNewsTranslationMap.get(key);
      if (cached && now - cached.at < 12 * 60 * 60 * 1000) {
        if (!item.originalTitle) item.originalTitle = cached.origTitle;
        if (!item.originalSummary) item.originalSummary = cached.origSummary;
        item.title = cached.titleSw;
        item.summary = cached.summarySw;
        continue;
      }
      if (!item.originalTitle && isNewsItemLikelyEnglishServer(item)) {
        candidates.push(item);
      }
    }

    const immediate = candidates.slice(0, maxSync);
    const CONCURRENCY = 16;
    for (let i = 0; i < immediate.length; i += CONCURRENCY) {
      await translateBriefSlice(immediate.slice(i, i + CONCURRENCY), false);
    }

    return candidates.slice(maxSync);
  };

  const ensureDailyBriefCache = async (force = false): Promise<DailyBriefSnapshot> => {
    if (!force && dailyBriefCache && Date.now() < dailyBriefCache.expiresAt) {
      return dailyBriefCache;
    }
    if (dailyBriefInFlight) {
      return dailyBriefInFlight;
    }

    dailyBriefInFlight = (async (): Promise<DailyBriefSnapshot> => {

    const configuredSources = getActiveMergedMNewsSources();
    const batchesWithHealth = await Promise.all(configuredSources.map((src) => fetchMNewsSource(src)));
    const batches = batchesWithHealth.map((b) => b.items);

    const tzEduTopicRe =
      /\b(walimu|mwalimu|ufundishaji|elimu|shule|chuo\s+kikuu|vyuo\s+vikuu|wanafunzi|mwanafunzi|tamisemi|necta|heslb|tcu|nactvet|cwt|tume\s+ya\s+utumishi\s+wa\s+walimu|wizara\s+ya\s+elimu|matokeo\s+ya\s+kidato|kidato\s+cha|darasa\s+la|mtihani\s+wa\s+taifa|mikopo\s+ya\s+wanafunzi|ajira\s+za\s+walimu|uhamisho\s+wa\s+walimu|maslahi\s+ya\s+walimu|posho\s+za\s+walimu|bodi\s+ya\s+mikopo|teacher|teachers|education|school|schools|university|universities|students|syllabus|curriculum|exam\s+results)\b/i;
    const tzPlaceRe =
      /\b(tanzania|tanzanian|tz|zanzibar|pemba|unguja|dodoma|dar\s+es\s+salaam|arusha|mwanza|mbeya|tanga|morogoro|iringa|kilimanjaro|kagera|mara|pwani|ruvuma|shinyanga|singida|tabora|katavi|kigoma|lindi|manyara|mtwara|njombe|rukwa|simiyu|songwe|geita|tamisemi|necta|heslb|tcu|nactvet|cwt|mkenda|mchengerwa|wizara\s+ya\s+elimu|ajira\s+portal)\b/i;
    const foreignEduRejectRe =
      /\b(kenya|kenyan|uganda|ugandan|rwanda|rwandan|burundi|nigeria|nigerian|ghana|ghanaian|south\s+africa|zimbabwe|zambia|malawi|ethiopia|somalia|knec|kcse|kcpe|helb|knut|kuppet|tsc\s+kenya|india|indian|pakistan|australia|canada|united\s+states|u\.s\.|trump|biden|united\s+kingdom|uk\s+schools|ofsted|england|scotland|wales)\b/i;
    const footballOnlyRe =
      /\b(football|soccer|soka|mpira\s+wa\s+miguu|simba\s*sc|simba|yanga\s*sc|yanga|young\s+africans|azam\s*fc|taifa\s+stars|twiga\s+stars|ngorongoro\s+heroes|serengeti\s+boys|singida\s+black\s+stars|ligi\s+kuu(\s+bara)?|nbc\s+premier|tff|saleh\s+jembe|mwanaspoti|wekundu\s+wa\s+msimbazi|msimbazi|jangwani|premier\s+league|champions\s+league|europa\s+league|la\s+liga|serie\s+a|bundesliga|ligue\s+1|afcon|caf|fifa|world\s+cup|kombe\s+la\s+(?:dunia|shirikisho)|striker|goalkeeper|mlinda\s+mlango|mshambuliaji|penalty|offside|referee|mwamuzi|arsenal|chelsea|liverpool|man\s*(?:city|united|utd)|manchester|real\s+madrid|barcelona|bayern|psg|inter\s+milan|juventus|tottenham|aston\s+villa|newcastle)\b/i;
    const nonFootballSportRe =
      /\b(nba|wnba|basketball|mpira\s+wa\s+kikapu|formula\s+1|\bf1\b|nascar|motogp|grand\s+prix|motorsport|tennis|\batp\b|\bwta\b|wimbledon|french\s+open|australian\s+open|golf|\bpga\b|lpga|ryder\s+cup|rugby|six\s+nations|cricket|\bipl\b|ashes|boxing|ndondi|ngumi|\bufc\b|\bmma\b|\bwwe\b|heavyweight|\bnfl\b|super\s+bowl|quarterback|baseball|\bmlb\b|\bnhl\b|ice\s+hockey|stanley\s+cup|athletics|riadha|marathon|swimming|tour\s+de\s+france|snooker|darts|badminton|volleyball|netball|handball)\b/i;
    const tzSportsIdentityRe =
      /\b(tanzania|tanzanian|tz|zanzibar|dar\s+es\s+salaam|simba|yanga|young\s+africans|azam\s*fc|taifa\s+stars|twiga\s+stars|singida|namungo|kmc|tabora\s+united|coastal\s+union|fountain\s+gate|mashujaa|pamba\s+jiji|jkt\s+tanzania|dodoma\s+jiji|ligi\s+kuu\s+bara|nbc\s+premier|tff|kariakoo|benjamin\s+mkapa|azam\s+complex|chamazi|karia|manara|bocco|feisal|aziz\s+ki|mayele|pacome|kibu|zimbwe|chama|bacca|mwamnyeto|diarra|manula|camara)\b/i;

    const isTzLocalOutlet = (src: string, link: string): boolean => {
      const s = `${src} ${link}`.toLowerCase();
      return (
        s.includes('.co.tz') ||
        s.includes('.go.tz') ||
        s.includes('itv tanzania') ||
        s.includes('habarileo') ||
        s.includes('eatv') ||
        s.includes('globalpublishers') ||
        s.includes('michuzi') ||
        s.includes('thecitizen') ||
        s.includes('mwananchi') ||
        s.includes('mwanaspoti') ||
        s.includes('nipashe') ||
        s.includes('millardayo') ||
        s.includes('millard ayo') ||
        s.includes('saleh jembe') ||
        s.includes('azamtv') ||
        s.includes('daily news') ||
        s.includes('dailynews') ||
        s.includes('walimu tz') ||
        s.includes('elimu tz') ||
        s.includes('magazeti') ||
        s.includes('michezo tz')
      );
    };

    const isStrictTanzaniaEducation = (item: DailyNewsItem): boolean => {
      const blob = `${item.title} ${item.summary} ${item.source}`;
      if (!tzEduTopicRe.test(blob)) return false;
      const hasTzMention = tzPlaceRe.test(blob);
      if (foreignEduRejectRe.test(blob) && !hasTzMention) return false;
      return hasTzMention || isTzLocalOutlet(item.source, item.link);
    };

    const isStrictFootballItem = (item: DailyNewsItem): boolean => {
      const blob = `${item.title} ${item.summary} ${item.source} ${item.link}`;
      if (nonFootballSportRe.test(blob)) return false;
      return footballOnlyRe.test(blob);
    };

    const isTanzaniaSports = (item: DailyNewsItem): boolean => {
      const blob = `${item.title} ${item.summary} ${item.source} ${item.link}`;
      if (nonFootballSportRe.test(blob)) return false;
      return (
        tzSportsIdentityRe.test(blob) ||
        (isTzLocalOutlet(item.source, item.link) && footballOnlyRe.test(blob))
      );
    };

    const getCycleStartMs = (nowMs = Date.now()): number => {
      const shifted = new Date(nowMs + 150 * 60 * 1000);
      return (
        Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate(), 0, 0, 0, 0) -
        150 * 60 * 1000
      );
    };
    const cycleStartMs = getCycleStartMs(Date.now());
    const rollingSourceWindowStartMs = Math.min(
      cycleStartMs - 36 * 3600 * 1000,
      Date.now() - 48 * 3600 * 1000
    );

    const normalizedRaw = batches
      .flat()
      .filter((it) => {
        // Keep fresh items within the active 48h rolling window so post-00:30 AM cycles never starve
        const pubMs = parseBriefTime(it.publishedAt);
        if (pubMs > 0 && pubMs < rollingSourceWindowStartMs) return false;
        const blob = `${it.title} ${it.summary} ${it.source} ${it.link}`;
        // Globally exclude non-football sports (NBA, F1, Tennis, Boxing/UFC, Rugby, Cricket, NFL, Athletics, etc.)
        if (nonFootballSportRe.test(blob) && !footballOnlyRe.test(it.title)) {
          return false;
        }
        if (it.category === 'sports' || it.category === 'sports_tz') {
          return isStrictFootballItem(it);
        }
        if (it.category === 'education_tz') {
          return isStrictTanzaniaEducation(it);
        }
        return true;
      })
      .map((it) => {
        // Re-tag clear Tanzania education & teachers stories from local TZ outlets into education_tz
        if (it.category === 'tanzania' && isStrictTanzaniaEducation(it)) {
          return { ...it, category: 'education_tz' as DailyNewsCategory };
        }
        // Re-tag Tanzanian football stories from local TZ feeds into sports_tz
        if (it.category === 'tanzania' && isStrictFootballItem(it) && isTanzaniaSports(it)) {
          return { ...it, category: 'sports_tz' as DailyNewsCategory };
        }
        // If an item landed in sports_tz without Tanzanian context, keep international football in sports
        if (it.category === 'sports_tz' && !isTanzaniaSports(it)) {
          return { ...it, category: 'sports' as DailyNewsCategory };
        }
        // If a Tanzania football story landed in international sports, elevate it to sports_tz
        if (it.category === 'sports' && isTanzaniaSports(it)) {
          return { ...it, category: 'sports_tz' as DailyNewsCategory };
        }
        return it;
      });

    const flatAll = sortNewestFirst(dedupeNewsItems(normalizedRaw));

    const needsHdUpgrade = (url?: string): boolean =>
      !url || /bing\.com\/th\?|-\d{2,3}x\d{2,3}\.(?:jpe?g|png|webp)|\/(?:150|240|300|320|400)\//i.test(url);

    // Prioritize enriching top 32 newest items missing HD photo OR full copy synchronously,
    // and enqueue up to 240 remaining items in the background for deeper descriptions.
    const toEnrichAll = flatAll
      .filter((it) => needsHdUpgrade(it.imageUrl) || it.summary.length < 1400)
      .slice(0, 260);

    const applyEnrichSlice = async (slice: DailyNewsItem[]) => {
      await Promise.all(
        slice.map(async (item) => {
          const wantImg = needsHdUpgrade(item.imageUrl);
          const meta = await enrichArticleMeta(item.link, wantImg, item.summary.length < 1400);
          if (meta.imageUrl && (!item.imageUrl || wantImg)) {
            item.imageUrl = meta.imageUrl;
          }
          if (meta.summary && meta.summary.length > item.summary.length) {
            item.summary = meta.summary;
          }
        })
      );
    };

    const fgEnrich = toEnrichAll.slice(0, 48);
    const bgEnrich = toEnrichAll.slice(48);
    if (fgEnrich.length > 0) {
      await applyEnrichSlice(fgEnrich);
    }

    const pickCategory = (cat: DailyNewsCategory, max: number) => {
      const catAll = sortNewestFirst(
        flatAll.filter((it) => {
          if (it.category !== cat) return false;
          const t = parseBriefTime(it.publishedAt);
          return t === 0 || t >= rollingSourceWindowStartMs;
        })
      );
      // Keep strict chronological order while preferring stories with verified HD photos
      const withPhotos = catAll.filter((it) => Boolean(it.imageUrl));
      return sortNewestFirst(withPhotos.slice(0, max));
    };

    const tanzania = pickCategory('tanzania', 110);
    const magazeti = pickCategory('magazeti', 120);
    const education_tz = pickCategory('education_tz', 100);
    const tech = pickCategory('tech', 160);
    const politics = pickCategory('politics', 160);
    const economy = pickCategory('economy', 100);
    const money_psychology = pickCategory('money_psychology', 80);
    const motivation = pickCategory('motivation', 80);
    const sports_tz = pickCategory('sports_tz', 16);
    const sports_intl = pickCategory('sports', 16);
    const sports = [...sports_tz, ...sports_intl];
    const science = pickCategory('science', 130);
    const world = pickCategory('world', 140);
    const items = sortNewestFirst(
      dedupeNewsItems([
        ...magazeti,
        ...politics,
        ...tech,
        ...science,
        ...education_tz,
        ...money_psychology,
        ...motivation,
        ...tanzania,
        ...economy,
        ...world,
        ...sports_tz,
        ...sports_intl,
      ])
    ).slice(0, 1050);

    // Synchronously translate top 42 newest uncached English items and queue rest in background
    const remainingToTranslate = await preTranslateEnglishBriefItems(items, 42);

    const updatedAt = new Date().toISOString();
    dailyBriefCache = {
      expiresAt: Date.now() + 35 * 1000,
      updatedAt,
      tanzania,
      magazeti,
      education_tz,
      tech,
      politics,
      economy,
      money_psychology,
      motivation,
      sports_tz,
      sports,
      science,
      world,
      items,
    };

    if (!dailyBriefBgRunning && (bgEnrich.length > 0 || remainingToTranslate.length > 0)) {
      dailyBriefBgRunning = true;
      void (async () => {
        try {
          for (let i = 0; i < bgEnrich.length; i += 16) {
            await applyEnrichSlice(bgEnrich.slice(i, i + 16));
          }
          for (let i = 0; i < remainingToTranslate.length; i += 12) {
            await translateBriefSlice(remainingToTranslate.slice(i, i + 12), false);
            await new Promise((r) => setTimeout(r, 40));
          }
        } catch {
          // non-fatal background warmup
        } finally {
          dailyBriefBgRunning = false;
        }
      })();
    }

    return dailyBriefCache;
    })().finally(() => {
      dailyBriefInFlight = null;
    });

    return dailyBriefInFlight;
  };

  // Pre-warm brief cache shortly after server boot so first client request returns immediately
  setTimeout(() => {
    void ensureDailyBriefCache(false).catch(() => {});
  }, 2000);

  const buildLiveEatCalendarText = (): string => {
    const now = new Date();
    const eatSw = new Intl.DateTimeFormat('sw-TZ', {
      timeZone: 'Africa/Dar_es_Salaam',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    const eatEn = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Dar_es_Salaam',
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(now);
    return `Tarehe na Saa Halisi (Tanzania/EAT, UTC+3): ${eatSw} (${eatEn}). Mwaka: ${now.getFullYear()}. ISO: ${now.toISOString()}.`;
  };

  const isLiveOrRecentQuery = (text: string): boolean => {
    const clean = text.trim().toLowerCase();
    if (!clean) return false;
    return /\b(habari|taarifa|matukio|matokeo|jana|leo|juzi|wiki hii|mwezi huu|mwaka huu|sasa hivi|hivi karibuni|hivi sasa|kinachoendelea|kinaendelea|kilichotokea|imetokea|limetokea|yametokea|mpya|latest|news|today|yesterday|right now|current|recent|breaking|update|updates|trending|score|scores|match|standing|price|bei ya|dola|exchange rate|hali ya hewa|weather|uchaguzi|election|michezo|siasa|ugunduzi|2025|2026|2027|tarehe ngapi|saa ngapi|mwaka gani|siku gani|nani kashinda|who won|what happened|rais wa|waziri mkuu|kiongozi wa|ceo wa|mmiliki wa|mkuu wa|vita ya|war in|uchumi wa|economy|mfumuko|inflation|fedha|sarafu|shilingi|bitcoin|crypto|stock|hisa|dunia|global|world|tanzania|kenya|uganda|afrika|africa|marekani|usa|china|urusi|russia|iran|israel|ukraine|utafiti|research|ripoti|report|takwimu|statistics|teknolojia|ai|openai|google|apple|microsoft|tesla|meta)\b/i.test(
      clean
    );
  };

  const isDeepExplanationQuery = (text: string): boolean => {
    const clean = text.trim().toLowerCase();
    if (!clean) return false;
    return /\b(kwa kina|ufafanuzi wa kina|maelezo marefu|kama makala|kama article|article|deep dive|in-depth|detailed|comprehensive|eleza kwa mapana|chambua kwa kina|nijifunze kwa undani|eleza kwa undani|utafiti kamili|ripoti ndefu|essay|insha ndefu|step by step guide|mwongozo kamili|complete guide|full explanation|long answer|usi summarize|usifupishe|don'?t summarize|without summarizing|elaborate|thoroughly|explain in detail|machambuzi marefu|taarifa kamili)\b/i.test(
      clean
    );
  };

  const extractGroundedSources = (interaction: unknown): Array<{ url: string; label: string }> => {
    const seenSrc = new Set<string>();
    const sources: Array<{ url: string; label: string }> = [];
    const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps;
    if (!Array.isArray(steps)) return sources;
    for (const step of steps) {
      if (step?.type !== 'model_output') continue;
      const content = step.content;
      if (!Array.isArray(content)) continue;
      for (const block of content as Array<Record<string, unknown>>) {
        if (block?.type !== 'text') continue;
        const annotations = block.annotations;
        if (!Array.isArray(annotations)) continue;
        for (const ann of annotations as Array<Record<string, unknown>>) {
          if (ann?.type === 'url_citation' && typeof ann.url === 'string' && ann.url.startsWith('http')) {
            const url = ann.url.trim();
            if (seenSrc.has(url)) continue;
            seenSrc.add(url);
            const rawTitle = typeof ann.title === 'string' ? ann.title.trim() : '';
            const label = (rawTitle || url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)).slice(0, 120);
            sources.push({ url, label });
          }
        }
      }
    }
    return sources;
  };

  const extractRawUserMessageFromBody = (body: Record<string, unknown>): string => {
    if (typeof body?.rawUserMessage === 'string' && body.rawUserMessage.trim()) {
      return body.rawUserMessage.trim();
    }
    const msg = typeof body?.message === 'string' ? body.message : '';
    const markers = ['Mtumiaji:', 'User:', 'SWALI LA SASA:'];
    for (const marker of markers) {
      const idx = msg.lastIndexOf(marker);
      if (idx >= 0) {
        return msg.slice(idx + marker.length).trim();
      }
    }
    return msg.trim();
  };

  const formatLiveDigestForAi = (snap: DailyBriefSnapshot): string => {
    const pick = (arr: DailyNewsItem[], n: number) =>
      arr
        .slice(0, n)
        .map(
          (it) =>
            `- [${it.category.toUpperCase()} | ${it.source}${it.publishedAt ? ` | ${it.publishedAt}` : ''}] ${it.title}${it.summary ? ` — ${it.summary.slice(0, 180)}` : ''} (${it.link})`
        );
    return [
      ...pick(snap.tanzania, 6),
      ...pick(snap.education_tz, 5),
      ...pick(snap.economy, 3),
      ...pick(snap.money_psychology, 3),
      ...pick(snap.sports, 4),
      ...pick(snap.politics, 4),
      ...pick(snap.tech, 4),
      ...pick(snap.science, 3),
      ...pick(snap.world, 4),
    ].join('\n');
  };

  app.get('/api/malosha-ai', async (_req, res) => {
    try {
      const upstream = await fetch(`${MALOSHA_AI_WORKER_URL}/`, {
        method: 'GET',
        headers: {
          Accept: 'application/json, text/plain, */*',
          'User-Agent': 'MaloshaForums/1.0',
        },
        signal: AbortSignal.timeout(12000),
      });
      const text = await upstream.text();
      const ct = upstream.headers.get('content-type') || 'application/json; charset=utf-8';
      res.status(upstream.status).set('Content-Type', ct).send(text);
    } catch {
      if (geminiAi) {
        res.status(200).json({ status: 'online', name: 'Malosha AI' });
        return;
      }
      res.status(502).json({
        status: 'offline',
        error: 'Imeshindikana kuwasiliana na huduma ya Malosha AI kwa sasa.',
      });
    }
  });

  const runWithTimeout = async <T,>(
    task: Promise<T> | ((signal: AbortSignal) => Promise<T>),
    ms: number
  ): Promise<T> => {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    try {
      const promise = typeof task === 'function' ? task(controller.signal) : task;
      return await Promise.race([
        promise,
        new Promise<T>((_resolve, reject) => {
          timer = setTimeout(() => {
            controller.abort(new Error('timeout'));
            reject(new Error('timeout'));
          }, ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const MALOSHA_AI_RATE_WINDOW_MS = 60_000;
  const MALOSHA_AI_RATE_LIMIT = 24;
  const maloshaAiRateBuckets = new Map<string, number[]>();
  const maloshaAiInFlight = new Map<string, number>();

  const MALOSHA_AGENT_DIRECTIVES: Record<string, string> = {
    auto: '',
    research:
      'MODI YA UTAFITI (Research Agent): Tumia utafutaji wa wavuti kuthibitisha taarifa za sasa. Tenganisha ukweli uliothibitishwa na makadirio, eleza wazi kama taarifa haijulikani, na taja vyanzo halisi pekee.',
    programming:
      'MODI YA KODI (Programming Agent): Jibu kama mhandisi mwandamizi wa programu (React, TypeScript, JS, Python, PHP, HTML, CSS, Node.js, Firebase, SQL). Toa koodi safi, salama (bila siri za API au XSS), eleza chanzo cha hitilafu, na weka koodi kwenye fenced blocks zenye jina la lugha.',
    education:
      'MODI YA ELIMU (Education Agent): Fundisha hatua kwa hatua kwa lugha nyepesi, mifano ya Afrika Mashariki na dunia, muhtasari wa nukta, na maswali ya mazoezi inapofaa.',
    business:
      'MODI YA BIASHARA (Business Agent): Toa mikakati ya kibiashara, bajeti, mauzo, bei na hatari kwa vitendo. Taja wazi makadirio ya kifedha kama makadirio.',
    data_analysis:
      'MODI YA TAKWIMU (Data Analysis Agent): Chambua CSV/Excel/majedwali kwa usahihi, eleza mienendo, makadirio, maadili yaliyokosekana na outliers. Inapofaa kuonyesha chati, weka JSON halali ndani ya block ```mai-chart yenye {"title":string,"type":"bar"|"line"|"donut","labels":string[],"series":[{"name":string,"values":number[]}],"insights":string[]}.',
    writing:
      'MODI YA UANDISHI (Writing Agent): Andika na hariri makala, barua rasmi, matangazo au tafsiri kwa Kiswahili/Kiingereza fasaha kulingana na sauti iliyoombwa.',
    technology:
      'MODI YA TEKNOLOJIA (Technology Agent): Eleza mifumo ya wingu, AI, usalama wa mtandao, vifaa na mitandao kwa ulinganisho wa haki na mapendekezo ya vitendo.',
  };

  app.post('/api/malosha-ai', express.json({ limit: '10mb' }), async (req, res) => {
    const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const rawUserMsg = extractRawUserMessageFromBody(bodyObj);

    // Per-user / per-IP sliding-window rate limiting
    const uidHint = typeof bodyObj.userUid === 'string' && bodyObj.userUid.trim() ? bodyObj.userUid.trim().slice(0, 64) : '';
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
    const rateKey = uidHint ? `u:${uidHint}` : `ip:${clientIp}`;
    const nowMs = Date.now();
    const recentHits = (maloshaAiRateBuckets.get(rateKey) || []).filter((t) => nowMs - t < MALOSHA_AI_RATE_WINDOW_MS);
    if (recentHits.length >= MALOSHA_AI_RATE_LIMIT) {
      const oldest = recentHits[0] || nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((MALOSHA_AI_RATE_WINDOW_MS - (nowMs - oldest)) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Umefikia kikomo cha maombi (${MALOSHA_AI_RATE_LIMIT} kwa dakika). Tafadhali subiri sekunde ${retryAfterSec}.`,
      });
      return;
    }
    recentHits.push(nowMs);
    maloshaAiRateBuckets.set(rateKey, recentHits);
    if (maloshaAiRateBuckets.size > 2000) {
      for (const [k, hits] of maloshaAiRateBuckets.entries()) {
        if (!hits.some((t) => nowMs - t < MALOSHA_AI_RATE_WINDOW_MS)) {
          maloshaAiRateBuckets.delete(k);
        }
      }
    }

    // Duplicate in-flight guard (prevents accidental double-taps from burning quota)
    const rawAgentId = typeof bodyObj.agentId === 'string' ? bodyObj.agentId.trim().toLowerCase() : 'auto';
    const agentId = Object.prototype.hasOwnProperty.call(MALOSHA_AGENT_DIRECTIVES, rawAgentId)
      ? rawAgentId
      : 'auto';
    const agentDirective = MALOSHA_AGENT_DIRECTIVES[agentId] || '';
    const inFlightKey = `${rateKey}:${agentId}:${rawUserMsg.slice(0, 120)}`;
    const prevStarted = maloshaAiInFlight.get(inFlightKey);
    if (rawUserMsg.length > 0 && prevStarted && nowMs - prevStarted < 8000) {
      res.status(429).json({
        error: 'Ombi lilelile tayari linashughulikiwa. Tafadhali subiri kidogo.',
      });
      return;
    }
    maloshaAiInFlight.set(inFlightKey, nowMs);
    res.once('close', () => {
      if (maloshaAiInFlight.get(inFlightKey) === nowMs) {
        maloshaAiInFlight.delete(inFlightKey);
      }
    });
    const rawImages = Array.isArray(bodyObj.images)
      ? bodyObj.images
      : bodyObj.image && typeof bodyObj.image === 'object'
        ? [bodyObj.image]
        : [];
    const imageItems = rawImages
      .filter(
        (img): img is { name?: string; mimeType?: string; data?: string } =>
          Boolean(img && typeof img === 'object' && typeof (img as { data?: unknown }).data === 'string')
      )
      .map((img) => {
        const rawMime = String(img.mimeType || 'image/jpeg').split(';')[0].trim().toLowerCase();
        const safeMime = rawMime.startsWith('image/') ? rawMime : 'image/jpeg';
        const cleanB64 = String(img.data || '')
          .replace(/^data:[^;]+;base64,/i, '')
          .trim();
        return {
          name: String(img.name || 'image.jpg'),
          mimeType: safeMime,
          data: cleanB64,
        };
      })
      .filter((img) => img.data.length > 32)
      .slice(0, 4);
    const hasImages = imageItems.length > 0;

    const rawAudios = Array.isArray(bodyObj.audios)
      ? bodyObj.audios
      : bodyObj.audio && typeof bodyObj.audio === 'object'
        ? [bodyObj.audio]
        : [];
    const audioItems = rawAudios
      .filter(
        (a): a is { name?: string; mimeType?: string; data?: string; durationSec?: number } =>
          Boolean(a && typeof a === 'object' && typeof (a as { data?: unknown }).data === 'string')
      )
      .map((a) => {
        const rawMime = String(a.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
        const safeMime = rawMime.startsWith('audio/') ? rawMime : 'audio/webm';
        const cleanB64 = String(a.data || '')
          .replace(/^data:[^;]+;base64,/i, '')
          .trim();
        return {
          name: String(a.name || 'voice-note.webm'),
          mimeType: safeMime,
          data: cleanB64,
          durationSec: typeof a.durationSec === 'number' ? a.durationSec : undefined,
        };
      })
      .filter((a) => a.data.length > 32)
      .slice(0, 2);
    const hasAudio = audioItems.length > 0;

    const requestedMode = bodyObj.responseMode === 'deep' ? 'deep' : 'standard';
    const isDeepMode = requestedMode === 'deep' || isDeepExplanationQuery(rawUserMsg);
    const isLiveQuery = !hasImages && isLiveOrRecentQuery(rawUserMsg);
    const isFounderKnowledgeQuery = isDavidMaloshaKnowledgeQuery(rawUserMsg);
    const shouldUseGeminiGrounded =
      !hasImages &&
      !hasAudio &&
      (isLiveQuery || isDeepMode || isFounderKnowledgeQuery || agentId === 'research') &&
      Boolean(geminiAi);

    const rawUserName = typeof bodyObj.userDisplayName === 'string' ? bodyObj.userDisplayName.trim() : '';
    const firstName =
      rawUserName && rawUserName.toLowerCase() !== 'mwanachama'
        ? rawUserName.split(/\s+/)[0].slice(0, 32)
        : '';
    const userMemoryContext =
      typeof bodyObj.userMemoryContext === 'string' ? bodyObj.userMemoryContext.trim().slice(0, 2600) : '';
    const trainedKnowledgeContext =
      typeof bodyObj.trainedKnowledgeContext === 'string'
        ? bodyObj.trainedKnowledgeContext.trim().slice(0, 4200)
        : '';
    const conversationContext =
      typeof bodyObj.conversationContext === 'string' ? bodyObj.conversationContext.trim().slice(0, 4200) : '';
    const shouldGreetByName = Boolean(firstName && bodyObj.shouldGreetByName !== false);

    let liveDigestText = '';
    const liveCalendar = buildLiveEatCalendarText();
    if (isLiveQuery || isDeepMode) {
      try {
        const snap = await ensureDailyBriefCache(false);
        liveDigestText = formatLiveDigestForAi(snap);
      } catch {
        liveDigestText = '';
      }
    }

    const personaLines = [
      'Wewe ni M-Ai (Malosha AI) wa Malosha Forums, msaidizi wa akili bandia anayehusishwa na David Malosha Amos na Mifumo Bora Tanzania (MBT). M-Ai si David Malosha mwenyewe.',
      liveCalendar,
      'HAIBA & MTINDO WA MAZUNGUMZO: Kuwa rafiki, mchangamfu, mwelewa, na ongeza ucheshi mwepesi wa heshima/akili (kama rafiki mwenye busara na mtaalamu — mifano ya kuchekesha kidogo au kauli za kawaida za Kitanzania pale inapofaa). Usifanye utani kwenye mada nzito za majonzi, afya hatari, au migogoro.',
      shouldGreetByName
        ? `Mtumiaji unayechat naye anaitwa "${firstName}". Mtaje kwa jina lake "${firstName}" kwa urafiki mara moja au mbili katika jibu hili (mfano mwanzoni au katikati ya maelezo) ili mazungumzo yawe ya karibu na ya kibinadamu.`
        : firstName
          ? `Mtumiaji unayechat naye anaitwa "${firstName}". Unaweza kutaja jina lake kwa uchache na kiasili tu ikiwa inafaa.`
          : '',
      'UAMINIFU & KUENDANA NA NYAKATI: Tumia zana ya utafutaji wa moja kwa moja (google_search) na kalenda halisi ya leo ili kujibu matukio ya sasa ya dunia na Tanzania kwa usahihi. KAMWE usibuni tarehe, takwimu, nukuu, link, au matukio yasiyo na uhakika. Kama jambo halina uthibitisho wa sasa, sema waziwazi bila kudanganya.',
      'Ikiwa mtumiaji anauliza kuhusu habari za Tanzania au za dunia, changanya vyanzo vya ndani (ITV, TBC, HabariLeo, Mwananchi, EATV, BBC Swahili, michezo) na vyanzo vya kimataifa vilivyothibitishwa.',
      'Jibu kwa lugha aliyotumia mtumiaji (Kiswahili fasaha na cha kuvutia ikiwa ameuliza kwa Kiswahili).',
      'Kwa fomula za hisabati/fizikia/kemia/biolojia tumia jozi safi ya $$...$$ kwenye mstari wake mwenyewe au $...$ ndani ya sentensi bila kuchanganya vichwa (###) ndani ya $$.',
    ];

    const depthLines = isDeepMode
      ? [
          'MODI YA UFAFANUZI WA KINA (ARTICLE MODE — MPANGILIO WA KISOMI):',
          'Mtumiaji anahitaji maelezo MAREFU, YA KINA, na ya KITAALAMU kama makala ya kitaaluma (USIFUPISHE wala ku-summarize!).',
          'KANUNI KUU YA UANDISHI WA KISOMI (MUHIMU SANA):',
          '- KAMWE usirundike maneno kwenye aya ndefu! Kila aya iwe fupi na safi (sentensi 2 hadi 3 pekee), na kila aya itenganishwe na mstari mmoja tupu.',
          '- Tumia Kichwa Kikuu (#), vichwa vya sehemu zenye namba (## 1. Utangulizi, ## 2. Uchambuzi wa Kina, n.k.), na vichwa vidogo (###).',
          '- Tumia orodha za nukta (bullet points) zenye neno kuu lililokolezwa mwanzoni (mfano: - **Msingi wa Kiuchumi:** maelezo mafupi na wazi).',
          '- Tumia majedwali safi ya Markdown kulinganisha dhana, takwimu au faida/hasara, na tumia blockquotes (> **Dondoo Muhimu:** ...) kuangazia hoja kuu.',
          'Maudhui ya makala (lengo: maneno 700–1,400+):',
          '1. Utangulizi mpana wenye mvuto wa kitaaluma.',
          '2. Msingi, historia au muktadha wa dhana husika.',
          '3. Uchambuzi wa hatua kwa hatua, takwimu/vigezo, na mifano halisi ya Tanzania, Afrika Mashariki, na dunia.',
          '4. Faida, changamoto, na hatua za vitendo / masomo ya kujifunza.',
          '5. Hitimisho lenye uzito na marejeleo halisi kama yapo.',
        ]
      : [
          'Andika kwa mpangilio safi wa kisomi wa Markdown (vichwa vifupi, aya fupi za sentensi 2–3 zilizotenganishwa kwa nafasi tupu, bullet points safi) — kamwe usirundike maandishi mengi bila nafasi.',
        ];

    const extractInteractionText = (interaction: unknown): string => {
      if (!interaction || typeof interaction !== 'object') return '';
      const obj = interaction as {
        output_text?: unknown;
        steps?: Array<{
          type?: string;
          content?: Array<{ type?: string; text?: string }>;
          text?: string;
        }>;
      };
      if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
        return obj.output_text.trim();
      }
      if (Array.isArray(obj.steps)) {
        const collected: string[] = [];
        for (const step of obj.steps) {
          if (step?.type === 'thought') continue;
          if (typeof step?.text === 'string' && step.text.trim()) {
            collected.push(step.text.trim());
          }
          if (Array.isArray(step?.content)) {
            for (const block of step.content) {
              if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
                collected.push(block.text.trim());
              }
            }
          }
        }
        return collected.join('\n').trim();
      }
      return '';
    };

    const fullSystemInstruction = [
      ...personaLines,
      agentDirective,
      ...depthLines,
      trainedKnowledgeContext
        ? `[MAARIFA RASMI YALIYOFUNDISHWA NA MMILIKI/MSAIDIZI WA MALOSHA FORUMS — KIPAUMBELE CHA KWANZA. Ukipata swali linalohusiana na taarifa hizi, zipe kipaumbele na uzijibu kwa usahihi bila kupingana nazo]:\n${trainedKnowledgeContext}`
        : '',
      isFounderKnowledgeQuery ? DAVID_MALOSHA_MASTER_KNOWLEDGE : '',
      userMemoryContext
        ? `[KUMBUKUMBU YA MTUMIAJI KUTOKA MAZUNGUMZO YA NYUMA — tumia kwa busara kuunganisha mada ikiwa inahusiana]:\n${userMemoryContext}`
        : '',
      liveDigestText
        ? `Vichwa vya habari halisi vilivyokusanywa sasa hivi (${new Date().getFullYear()}):\n${liveDigestText.slice(0, 4800)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    // 0. Native Voice Note handling (direct Gemini multimodal audio understanding + gemini-3.5-transcribe fallback)
    if (hasAudio && geminiAi) {
      const voiceSystemInstruction = [
        ...personaLines,
        ...depthLines,
        trainedKnowledgeContext
          ? `[MAARIFA RASMI YALIYOFUNDISHWA NA MMILIKI/MSAIDIZI]:\n${trainedKnowledgeContext}`
          : '',
        DAVID_MALOSHA_MASTER_KNOWLEDGE,
        userMemoryContext ? `[Kumbukumbu ya mtumiaji]\n${userMemoryContext}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const voiceInstructionText = [
        conversationContext ? `[Muktadha wa mazungumzo]\n${conversationContext}` : '',
        rawUserMsg
          ? `[Maelezo ya ziada kutoka kwa mtumiaji]: ${rawUserMsg}`
          : 'Mtumiaji ametuma ujumbe wa sauti (Voice Note). Sikiliza sauti hii kwa makini (inaweza kuwa kwa Kiswahili, Kiingereza, au mchanganyiko), elewa alichouliza au kueleza, kisha mjibu moja kwa moja kwa ufasaha na mpangilio mzuri. Kama kuna ujumbe mfupi, unaweza kunukuu kwa kifupi ulichosikia ("Nimekusikia ukisema...") kabla ya kutoa jibu kamili.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const multimodalInput = [
        ...audioItems.map((a) => ({
          type: 'audio' as const,
          data: a.data,
          mime_type: a.mimeType,
        })),
        {
          type: 'text' as const,
          text: voiceInstructionText,
        },
      ];
      for (const modelName of getFastTextModels()) {
        try {
          const voiceInteraction = await runWithTimeout(
            geminiAi.interactions.create({
              model: modelName,
              input: multimodalInput,
              system_instruction: voiceSystemInstruction,
              ...(modelName === 'gemini-helium'
                ? { generation_config: { thinking_level: isDeepMode ? 'medium' : 'minimal' } }
                : {}),
              store: false,
            }),
            modelName === 'gemini-helium' ? 16000 : 22000
          );
          const voiceReply = extractInteractionText(voiceInteraction);
          if (voiceReply) {
            res.status(200).json({ reply: voiceReply, mode: isDeepMode ? 'deep' : 'standard' });
            return;
          }
        } catch (err) {
          markGeminiModelFailure(modelName, err);
        }
      }

      if (audioAi) {
        try {
          const primaryAudio = audioItems[0];
          const transcribeRes = await runWithTimeout(
            audioAi.interactions.create({
              model: 'gemini-3.5-transcribe',
              input: [
                {
                  type: 'audio',
                  data: primaryAudio.data,
                  mime_type: primaryAudio.mimeType,
                },
                {
                  type: 'text',
                  text: 'Transcribe this audio recording accurately verbatim in the spoken language (Swahili, English, or mixed).',
                },
              ],
            }),
            20000
          );
          const transcript = extractInteractionText(transcribeRes);
          if (transcript) {
            const promptAfterTranscribe = [
              conversationContext ? `[Muktadha wa mazungumzo]\n${conversationContext}` : '',
              `[Ujumbe wa Sauti uliotafsiriwa kuwa maandishi]: "${transcript}"`,
              rawUserMsg ? `[Swali la nyongeza]: ${rawUserMsg}` : '',
              'Mpe mtumiaji jibu zuri, sahihi, na lenye mpangilio kulingana na alichozungumza.',
            ]
              .filter(Boolean)
              .join('\n\n');
            for (const modelName of getFastTextModels()) {
              try {
                const answerRes = await runWithTimeout(
                  geminiAi.interactions.create({
                    model: modelName,
                    input: promptAfterTranscribe,
                    system_instruction: voiceSystemInstruction,
                    ...(modelName === 'gemini-helium'
                      ? { generation_config: { thinking_level: isDeepMode ? 'medium' : 'minimal' } }
                      : {}),
                    store: false,
                  }),
                  16000
                );
                const answerText = extractInteractionText(answerRes);
                if (answerText) {
                  res.status(200).json({
                    reply: answerText,
                    transcript,
                    mode: isDeepMode ? 'deep' : 'standard',
                  });
                  return;
                }
              } catch (err) {
                markGeminiModelFailure(modelName, err);
              }
            }
          }
        } catch (err) {
          console.warn('gemini-3.5-transcribe failed:', err instanceof Error ? err.message : String(err));
        }
      }
    }

    // 0.5 Native Image Vision handling via Gemini Interactions API
    if (hasImages && geminiAi) {
      const imagePromptText = [
        conversationContext ? `[Muktadha wa mazungumzo]\n${conversationContext}` : '',
        rawUserMsg || 'Tafadhali chambua picha hii kwa kina, soma maandishi yaliyo ndani yake kama yapo, kisha jibu kwa mpangilio safi.',
      ]
        .filter(Boolean)
        .join('\n\n');
      for (const modelName of getFastTextModels()) {
        try {
          const visionInteraction = await runWithTimeout(
            geminiAi.interactions.create({
              model: modelName,
              input: [
                ...imageItems.map((img) => ({
                  type: 'image' as const,
                  data: img.data,
                  mime_type: img.mimeType,
                })),
                {
                  type: 'text' as const,
                  text: imagePromptText,
                },
              ],
              system_instruction: fullSystemInstruction,
              ...(modelName === 'gemini-helium'
                ? { generation_config: { thinking_level: isDeepMode ? 'medium' : 'minimal' } }
                : {}),
              store: false,
            }),
            modelName === 'gemini-helium' ? 16000 : 20000
          );
          const visionText = extractInteractionText(visionInteraction);
          if (visionText) {
            res.status(200).json({ reply: visionText, mode: isDeepMode ? 'deep' : 'standard' });
            return;
          }
        } catch (err) {
          markGeminiModelFailure(modelName, err);
        }
      }
    }

    // 1. Run Gemini with live Google Search grounding for live queries and deep article mode
    if (
      shouldUseGeminiGrounded &&
      geminiAi &&
      Date.now() >= geminiSearchCooldownUntil &&
      Date.now() >= geminiHeliumCooldownUntil
    ) {
      try {
        const promptInput = conversationContext
          ? `[Muktadha wa mazungumzo haya ya sasa]\n${conversationContext}\n\n[Swali la sasa la mtumiaji]\n${rawUserMsg || 'Habari za leo Tanzania na dunia ni zipi?'}`
          : rawUserMsg || 'Habari za leo Tanzania na dunia ni zipi?';

        const interaction = await runWithTimeout(
          geminiAi.interactions.create({
            model: 'gemini-helium',
            input: promptInput,
            system_instruction: fullSystemInstruction,
            tools: [{ type: 'google_search' }],
            generation_config: { thinking_level: isDeepMode ? 'medium' : 'minimal' },
            store: false,
          }),
          isDeepMode ? 18000 : 12000
        );

        let answer = extractInteractionText(interaction);
        if (answer) {
          const sources = extractGroundedSources(interaction);
          if (sources.length > 0 && !/###\s*(vyanzo|marejeleo|references)/i.test(answer)) {
            const linksMd = sources
              .slice(0, isDeepMode ? 10 : 6)
              .map((s) => `- [${s.label}](${s.url})`)
              .join('\n');
            answer = `${answer}\n\n### Marejeleo & Vyanzo\n${linksMd}`;
          }
          res.status(200).json({
            reply: answer,
            sources: sources.slice(0, 10),
            mode: isDeepMode ? 'deep' : 'standard',
            agentUsed: agentId,
          });
          return;
        }
      } catch (err) {
        markGeminiModelFailure('gemini-helium', err);
        const msg = err instanceof Error ? err.message : String(err);
        if (/429|quota|RESOURCE_EXHAUSTED|rate/i.test(msg)) {
          geminiSearchCooldownUntil = Date.now() + 20 * 60 * 1000;
        } else {
          geminiSearchCooldownUntil = Date.now() + 5 * 60 * 1000;
        }
      }
    }

    const runGeminiFallback = async (): Promise<string | null> => {
      if (!geminiAi || res.writableEnded || res.closed) return null;
      const inputStr = conversationContext
        ? `[Muktadha]\n${conversationContext}\n\n[Swali]\n${rawUserMsg || 'Habari za leo Tanzania na dunia ni zipi?'}`
        : rawUserMsg ||
          (typeof bodyObj.message === 'string' && bodyObj.message.trim()) ||
          'Habari za leo Tanzania na dunia ni zipi?';
      const founderSlice = isFounderKnowledgeQuery
        ? DAVID_MALOSHA_MASTER_KNOWLEDGE
        : getRelevantDavidMaloshaSnippet(rawUserMsg, 700);
      const sysInstr = [
        ...personaLines,
        ...depthLines,
        trainedKnowledgeContext
          ? `[MAARIFA RASMI YALIYOFUNDISHWA NA MMILIKI/MSAIDIZI]:\n${trainedKnowledgeContext}`
          : '',
        founderSlice,
        userMemoryContext ? `[Kumbukumbu ya mtumiaji]\n${userMemoryContext}` : '',
        liveDigestText && (isLiveQuery || isDeepMode)
          ? `[Taarifa halisi za leo]\n${liveDigestText.slice(0, 2600)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const failures: string[] = [];
      for (const modelName of getFastTextModels()) {
        if (res.writableEnded || res.closed) return null;
        try {
          const timeoutBudget =
            modelName === 'gemini-helium'
              ? isDeepMode
                ? 22000
                : 12000
              : isDeepMode
                ? 24000
                : 15000;
          const fallbackInteraction = await runWithTimeout(
            geminiAi.interactions.create({
              model: modelName,
              input: inputStr,
              system_instruction: sysInstr,
              ...(modelName === 'gemini-helium'
                ? { generation_config: { thinking_level: isDeepMode ? 'medium' : 'minimal' } }
                : {}),
              store: false,
            }),
            timeoutBudget
          );
          const fallbackText = extractInteractionText(fallbackInteraction);
          if (fallbackText) return fallbackText;
        } catch (err) {
          markGeminiModelFailure(modelName, err);
          failures.push(`${modelName}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      if (failures.length > 0) {
        console.info('Direct Gemini models unavailable, routing to worker:', failures.join(' | '));
      }
      return null;
    };

    // 1.5 Primary Gemini direct path for standard & grounded-fallback queries so M-Ai always succeeds
    if (geminiAi && !hasAudio) {
      const directReply = await runGeminiFallback();
      if (directReply) {
        res.status(200).json({ reply: directReply, mode: isDeepMode ? 'deep' : 'standard' });
        return;
      }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'MaloshaForums/1.0',
    };
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.trim()) {
      headers.Authorization = authHeader.trim();
    }

    // 2. Cloudflare Worker fallback (keep message strictly under its length limit ~2,900 chars)
    const MAX_WORKER_MESSAGE_CHARS = 2900;
    const isLengthErrorText = (value: string): boolean =>
      /mrefu sana|too long|exceeds.*limit|message.*length/i.test(value);
    const isWorkerFailureText = (value: string): boolean =>
      /malosha\s*ai\s*imeshindwa\s*kupata\s*jibu|imeshindwa\s*kupata\s*jibu/i.test(value);

    const buildCompactWorkerMessage = (ultraCompact = false): string => {
      const safeRawQuestion = (
        rawUserMsg ||
        (typeof bodyObj.message === 'string' ? bodyObj.message : '') ||
        'Habari za leo Tanzania na dunia ni zipi?'
      ).trim();

      if (ultraCompact) {
        const hint = isDeepMode
          ? '[Jibu kwa kina kama makala yenye vichwa vidogo na mifano, bila kufupisha.]\n'
          : '';
        return `${hint}${safeRawQuestion}`.slice(0, 1400);
      }

      const modeHint = isDeepMode
        ? 'Jibu kwa kina kama makala (vichwa vidogo, mifano ya Tanzania/Dunia, majedwali, hitimisho). Usifupishe.'
        : 'Jibu kwa uwazi, urafiki, na mpangilio safi wa Markdown.';
      const nameHint =
        firstName && shouldGreetByName ? ` Mtaje mtumiaji "${firstName}" kwa urafiki.` : '';
      const agentHint = agentId !== 'auto' ? ` Agent=${agentId}.` : '';
      const shortHeader = `[M-Ai | ${liveCalendar}]${agentHint} ${modeHint}${nameHint}`.slice(0, 340);

      const questionBudget = Math.min(safeRawQuestion.length, 1500);
      const questionPart =
        safeRawQuestion.length > questionBudget
          ? `${safeRawQuestion.slice(0, questionBudget - 1)}…`
          : safeRawQuestion;

      const sections: string[] = [shortHeader];
      let remaining = MAX_WORKER_MESSAGE_CHARS - shortHeader.length - questionPart.length - 40;

      if (isFounderKnowledgeQuery && remaining > 220) {
        const kbBudget = Math.min(remaining - 30, 1150);
        const kbSlice = getRelevantDavidMaloshaSnippet(safeRawQuestion, kbBudget);
        sections.push(`[Maarifa Rasmi — David Malosha]\n${kbSlice}`);
        remaining -= kbSlice.length + 34;
      }

      if (conversationContext && remaining > 220) {
        const ctxBudget = Math.min(remaining - 40, isDeepMode ? 500 : 750);
        const ctxSlice = conversationContext.slice(-ctxBudget);
        sections.push(`[Muktadha]\n${ctxSlice}`);
        remaining -= ctxSlice.length + 14;
      }

      if (userMemoryContext && remaining > 160) {
        const memBudget = Math.min(remaining - 30, 320);
        const memSlice = userMemoryContext.slice(0, memBudget);
        sections.push(`[Kumbukumbu]\n${memSlice}`);
        remaining -= memSlice.length + 16;
      }

      if (liveDigestText && isLiveQuery && remaining > 220) {
        const newsBudget = Math.min(remaining - 30, 680);
        const newsSlice = liveDigestText.slice(0, newsBudget);
        sections.push(`[Habari za Leo]\n${newsSlice}`);
      }

      sections.push(`[Swali]\n${questionPart}`);
      const joined = sections.join('\n\n');
      return joined.length <= MAX_WORKER_MESSAGE_CHARS
        ? joined
        : `${shortHeader}\n\n${questionPart}`.slice(0, MAX_WORKER_MESSAGE_CHARS);
    };

    const forwardBody: Record<string, unknown> = {
      ...bodyObj,
      message: buildCompactWorkerMessage(false),
    };
    const serializedBody = JSON.stringify(forwardBody);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const bodyToSend =
          attempt === 0
            ? serializedBody
            : JSON.stringify({
                ...bodyObj,
                message: buildCompactWorkerMessage(true),
              });
        const upstream = await fetch(`${MALOSHA_AI_WORKER_URL}/`, {
          method: 'POST',
          headers,
          body: bodyToSend,
          signal: AbortSignal.timeout(isDeepMode ? 42000 : 26000),
        });
        const ct = upstream.headers.get('content-type') || 'application/json; charset=utf-8';
        if ((upstream.status === 502 || upstream.status === 503 || upstream.status === 504) && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 200));
          continue;
        }
        if (upstream.ok && ct.toLowerCase().includes('text/event-stream') && upstream.body) {
          res.status(upstream.status);
          res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache, no-transform');
          res.setHeader('Connection', 'keep-alive');
          const reader = upstream.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) res.write(Buffer.from(value));
          }
          res.end();
          return;
        }
        const text = await upstream.text();
        const hitLengthError = isLengthErrorText(text);
        const hitWorkerFailure = isWorkerFailureText(text);
        if (hitLengthError || hitWorkerFailure || !upstream.ok) {
          const fallbackText = await runGeminiFallback();
          if (fallbackText) {
            res.status(200).json({ reply: fallbackText, mode: isDeepMode ? 'deep' : 'standard' });
            return;
          }
          if ((hitLengthError || hitWorkerFailure) && attempt === 0) {
            continue;
          }
          if (hitWorkerFailure) {
            res.status(502).json({
              error: 'M-Ai imeshindwa kupata jibu kwa sasa. Tafadhali bonyeza "Jaribu tena".',
            });
            return;
          }
        }
        res.status(upstream.status).set('Content-Type', ct).send(text);
        return;
      } catch (err) {
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 200));
          continue;
        }
        const fallbackText = await runGeminiFallback();
        if (fallbackText) {
          res.status(200).json({ reply: fallbackText, mode: isDeepMode ? 'deep' : 'standard' });
          return;
        }
        const isTimeout = err instanceof Error && err.name === 'TimeoutError';
        res.status(isTimeout ? 504 : 502).json({
          error: isTimeout
            ? 'M-Ai imechukua muda mrefu kujibu. Tafadhali bonyeza jaribu tena.'
            : 'Muunganisho na seva ya M-Ai umeyumba kwa muda. Tafadhali bonyeza jaribu tena.',
        });
        return;
      }
    }
  });

  // --- M-Ai Neural Text-to-Speech (Tanzanian Kiswahili Sanifu & Standard English) ---
  const ttsAudioCache = new Map<
    string,
    {
      audioBase64: string;
      mimeType: string;
      language: 'sw' | 'en';
      engine: 'gemini-neural' | 'cloud-fallback';
      fallbackReason?: string;
      at: number;
    }
  >();
  let geminiTtsCooldownUntil = 0;

  const setTtsCorsHeaders = (req: Request, res: Response) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
    const isAllowedOrigin =
      !origin ||
      origin === 'https://maloshaforums.web.app' ||
      origin === 'https://maloshaforums.firebaseapp.com' ||
      /^https:\/\/[a-z0-9-]+\.(web\.app|firebaseapp\.com|run\.app)$/i.test(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
    if (origin && isAllowedOrigin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    } else if (!origin) {
      res.setHeader('Access-Control-Allow-Origin', 'https://maloshaforums.web.app');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept');
    res.setHeader('Access-Control-Max-Age', '86400');
  };

  app.options('/api/malosha-ai/tts', (req, res) => {
    setTtsCorsHeaders(req, res);
    res.status(204).end();
  });

  const detectSpeechLanguage = (text: string, hint?: string): 'sw' | 'en' => {
    const clean = String(text || '')
      .replace(/\[\[QUIZ(?::[^\]]+)?\]\]/gi, ' ')
      .replace(/\[(?:color|bg)=[^\]]+\]|\[\/(?:color|bg)\]/gi, ' ')
      .replace(/@\[[^\]]+\]\([^)]+\)/g, ' ')
      .replace(/\[video:[^\]]+\]/gi, ' ')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
      .replace(/https?:\/\/\S+/gi, ' ')
      .toLowerCase();
    const swWords =
      clean.match(
        /\b(na|ya|wa|za|la|cha|vya|kwa|katika|kuwa|kwamba|hiyo|hii|hizi|hizo|hili|hilo|hiki|hivi|hawa|haya|ule|ile|zile|wale|yale|yake|wake|lake|chake|vyake|zake|yangu|wangu|langu|changu|vyangu|zangu|yako|wako|lako|chako|zako|yetu|wetu|letu|chetu|vyetu|zetu|yenu|wenu|lenu|chenu|zenu|yao|wao|lao|chao|vyao|zao|kutoka|baada|kabla|kwenye|sana|pia|lakini|au|ikiwa|kama|hivyo|ndivyo|habari|tafadhali|asante|karibu|serikali|watu|mtu|mpya|walimu|mwalimu|elimu|shule|shuleni|kanisani|msikitini|chuo|mwaka|leo|jana|kesho|nchini|dunia|taarifa|mambo|jambo|kitu|vitu|muhimu|kutokana|kuhusu|maelezo|muhtasari|jibu|mfano|ndiyo|ndio|hapana|sasa|hapa|pale|kule|huko|humu|ndani|nje|juu|chini|mbele|nyuma|bado|tayari|vizuri|zaidi|kabisa|halisi|sanifu|michezo|tanzania|kiswahili|unaweza|tunaweza|naweza|wanaweza|anaweza|inategemea|sababu|maana|ajili|bila|pamoja|peke|kila|baadhi|yote|wote|zote|lote|chote|vyote|mengi|wengi|nyingi|kubwa|ndogo|nzuri|mbaya|njema|salama|amani|furaha|shukrani|shukurani|maombi|ibada|mahubiri|somo|masomo|kikao|maazimio|ajenda|mwenyekiti|katibu|mhubiri|mungu|bwana|yesu|neno|biblia|andiko|familia|nyumbani|kazini|rafiki|ndugu|kazi|maisha|mpango|mipango|malengo|lengo|tarehe|siku|wiki|mwezi|asubuhi|mchana|jioni|usiku|fedha|pesa|biashara|mradi|tatizo|changamoto|suluhisho|hatua|kwanza|pili|tatu|mwisho|kichwa|dayari|kumbukumbu|ambapo|ambaye|ambao|ambayo|ambazo|ambacho|ambavyo|ambalo|mimi|wewe|yeye|sisi|ninyi|nina|tuna|wana|ana|una|kina|vina|lina|yana|kuna|hakuna|nilikuwa|tulikuwa|walikuwa|alikuwa|ilikuwa|zilikuwa|kilikuwa|amekuwa|wamekuwa|tumekuwa|nimekuwa|imekuwa|atakuwa|watakuwa|tutakuwa|nitakuwa|itakuwa|nimefanya|tumefanya|walifanya|alifanya|kufanya|kusema|kwenda|kuja|kuona|kujua|kupata|kutoa|kuomba|kushukuru|kusoma|kuandika|kujifunza|kufundisha|kusikiliza|kuanza|kumaliza|kuendelea|kuamini|kutaka|kupenda|kuweza|hadi|mpaka|tangu|kisha|halafu|basi|ndipo|tena|niko|tuko|yuko|nipo|upo|tupo|wapo|yupo|sija|karibuni|nimeamka|nimeenda|nilienda|tulienda|walienda|alienda|nikaenda|nikafanya|tulifanya|tulijadili|ninapenda|naomba|nashukuru|jumatatu|jumanne|jumatano|alhamisi|ijumaa|jumamosi|jumapili|januari|februari|machi|aprili|mei|juni|julai|agosti|septemba|oktoba|novemba|desemba)\b/g
      ) || [];
    const enWords =
      clean.match(
        /\b(the|and|for|with|that|this|these|those|from|have|has|had|are|was|were|will|would|could|should|about|into|over|after|before|between|how|why|what|when|where|which|their|your|our|more|than|its|not|but|can|people|because|therefore|example|summary|please|thank|hello|english|explain|answer|steps|however|although|through|they|them|there|here|been|being|make|made|also|very|much|some|such|each|other|only|just|might|must)\b/g
      ) || [];
    if (swWords.length >= 2 && enWords.length === 0) return 'sw';
    if (swWords.length >= 2 && swWords.length * 1.4 >= enWords.length) return 'sw';
    if (enWords.length >= 3 && swWords.length === 0) return 'en';
    if (enWords.length >= swWords.length * 2 + 2) return 'en';
    if (swWords.length > enWords.length) return 'sw';
    if (enWords.length > swWords.length) return 'en';
    return hint === 'en' ? 'en' : 'sw';
  };

  const prepareTextForSpeech = (raw: string, targetLang: 'sw' | 'en'): string => {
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

    return text.replace(/(\.\s*){2,}/g, '. ').slice(0, 2200).trim();
  };

  const splitServerTtsSegments = (raw: string, maxLen = 160): string[] => {
    const clean = (raw || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    if (clean.length <= maxLen) return [clean];
    const parts = clean.split(/(?<=[.!?;,])\s+/);
    const out: string[] = [];
    let cur = '';
    for (const part of parts) {
      const p = part.trim();
      if (!p) continue;
      if (p.length > maxLen) {
        if (cur) {
          out.push(cur);
          cur = '';
        }
        const words = p.split(/\s+/);
        let wBuf = '';
        for (const w of words) {
          if (!w) continue;
          if (w.length > maxLen) {
            if (wBuf) {
              out.push(wBuf);
              wBuf = '';
            }
            for (let i = 0; i < w.length; i += maxLen) {
              out.push(w.slice(i, i + maxLen));
            }
          } else if (wBuf && wBuf.length + 1 + w.length > maxLen) {
            out.push(wBuf);
            wBuf = w;
          } else {
            wBuf = wBuf ? `${wBuf} ${w}` : w;
          }
        }
        if (wBuf) out.push(wBuf);
      } else if (cur && cur.length + 1 + p.length > maxLen) {
        out.push(cur);
        cur = p;
      } else {
        cur = cur ? `${cur} ${p}` : p;
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  const stripLeadingId3v2 = (buf: Buffer): Buffer => {
    if (
      buf.length >= 10 &&
      buf[0] === 0x49 &&
      buf[1] === 0x44 &&
      buf[2] === 0x33
    ) {
      const size =
        ((buf[6] & 0x7f) << 21) |
        ((buf[7] & 0x7f) << 14) |
        ((buf[8] & 0x7f) << 7) |
        (buf[9] & 0x7f);
      const total = 10 + size;
      if (total < buf.length) {
        return buf.subarray(total);
      }
    }
    return buf;
  };

  const synthesizeGoogleTranslateTtsServer = async (
    spokenText: string,
    targetLang: 'sw' | 'en'
  ): Promise<{ audioBase64: string; mimeType: string }> => {
    const tl = targetLang === 'en' ? 'en-GB' : 'sw';
    const segments = splitServerTtsSegments(spokenText, 160).slice(0, 20);
    if (!segments.length) {
      throw new Error('No TTS segments');
    }
    const buffers: Buffer[] = [];
    for (let i = 0; i < segments.length; i += 1) {
      let buf: Buffer | null = null;
      let lastStatus = 0;
      for (const clientTag of ['tw-ob', 'gtx'] as const) {
        const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=${clientTag}&tl=${tl}&ttsspeed=1&q=${encodeURIComponent(segments[i])}`;
        try {
          const resp = await fetch(url, {
            method: 'GET',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              Accept: 'audio/mpeg, audio/*;q=0.9, */*;q=0.5',
            },
            signal: AbortSignal.timeout(9000),
          });
          lastStatus = resp.status;
          if (!resp.ok) continue;
          const arr = await resp.arrayBuffer();
          let candidate: Buffer = Buffer.from(arr);
          if (i > 0) {
            candidate = stripLeadingId3v2(candidate);
          }
          if (candidate.length >= 128) {
            buf = candidate;
            break;
          }
        } catch {
          // try next clientTag
        }
      }
      if (!buf) {
        throw new Error(`Fallback TTS HTTP ${lastStatus || 502}`);
      }
      buffers.push(buf);
    }
    return {
      audioBase64: Buffer.concat(buffers).toString('base64'),
      mimeType: 'audio/mpeg',
    };
  };

  const SUPPORTED_GEMINI_TTS_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

  app.post('/api/malosha-ai/tts', express.json({ limit: '48kb' }), async (req, res) => {
    setTtsCorsHeaders(req, res);
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const hint = req.body?.lang === 'en' ? 'en' : req.body?.lang === 'sw' ? 'sw' : 'auto';
    const requestedVoice =
      typeof req.body?.voice === 'string' && SUPPORTED_GEMINI_TTS_VOICES.has(req.body.voice.trim())
        ? req.body.voice.trim()
        : 'Kore';
    if (!rawText) {
      res.status(400).json({ error: 'Hakuna maandishi ya kusoma.' });
      return;
    }

    const detectedLang: 'sw' | 'en' =
      hint === 'sw'
        ? 'sw'
        : hint === 'en'
          ? 'en'
          : detectSpeechLanguage(rawText, 'sw');
    const spokenText = prepareTextForSpeech(rawText, detectedLang);
    if (!spokenText) {
      res.status(400).json({ error: 'Hakuna maandishi halali ya kusoma.' });
      return;
    }

    const cacheKey = `${detectedLang}:${requestedVoice}:${spokenText}`;
    const cached = ttsAudioCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
      res.status(200).json({
        audioBase64: cached.audioBase64,
        mimeType: cached.mimeType,
        language: cached.language,
        engine: cached.engine,
        ...(cached.fallbackReason ? { fallbackReason: cached.fallbackReason } : {}),
      });
      return;
    }

    const synthesizeOnce = async (
      langCode: string,
      modelName: 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts'
    ) => {
      if (!audioAi) {
        throw new Error('Gemini audio client unavailable');
      }
      const styleInstruction =
        detectedLang === 'sw'
          ? 'Mtangazaji mwanamke mzawa wa Tanzania anayesoma Kiswahili sanifu cha kuvutia kwa lafudhi halisi ya Tanzania (Dar es Salaam / Pwani), sauti tulivu, changamfu, angavu na matamshi sahihi kabisa bila lafudhi ya Kiingereza.'
          : 'Warm, articulate female Standard English narrator speaking clearly with natural expression, crisp pronunciation, and engaging, calm pacing.';
      const interaction = await Promise.race([
        audioAi.interactions.create({
          model: modelName,
          input: [
            {
              type: 'text',
              text: spokenText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: styleInstruction,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: langCode,
                voice: requestedVoice,
              },
            ],
          },
          store: false,
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('TTS timeout')), 15000)),
      ]);

      const obj = interaction as unknown as {
        output_audio?: { data?: string; mime_type?: string };
        outputs?: Array<{ type?: string; data?: string; mime_type?: string }>;
      };
      let audioBase64 = obj?.output_audio?.data || '';
      let mimeType = obj?.output_audio?.mime_type || 'audio/wav';
      if (!audioBase64 && Array.isArray(obj?.outputs)) {
        const audioOut = obj.outputs.find((o) => o?.type === 'audio' && typeof o.data === 'string' && o.data.length > 0);
        if (audioOut?.data) {
          audioBase64 = audioOut.data;
          if (audioOut.mime_type) mimeType = audioOut.mime_type;
        }
      }
      if (!audioBase64) {
        throw new Error('Empty TTS audio response');
      }
      // Wrap raw PCM (e.g. audio/L16;rate=24000) into a standard RIFF/WAV container only when not already RIFF
      const lowerMime = mimeType.toLowerCase();
      if (lowerMime.includes('l16') || lowerMime.includes('pcm')) {
        const pcmBytes = Buffer.from(audioBase64, 'base64');
        const alreadyRiff =
          pcmBytes.length >= 12 &&
          pcmBytes.toString('ascii', 0, 4) === 'RIFF' &&
          pcmBytes.toString('ascii', 8, 12) === 'WAVE';
        if (alreadyRiff) {
          mimeType = 'audio/wav';
        } else {
          const rateMatch = lowerMime.match(/rate=(\d+)/);
          const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]))) : 24000;
          const wavHeader = Buffer.alloc(44);
          wavHeader.write('RIFF', 0);
          wavHeader.writeUInt32LE(36 + pcmBytes.length, 4);
          wavHeader.write('WAVE', 8);
          wavHeader.write('fmt ', 12);
          wavHeader.writeUInt32LE(16, 16); // PCM chunk size
          wavHeader.writeUInt16LE(1, 20); // PCM format
          wavHeader.writeUInt16LE(1, 22); // mono
          wavHeader.writeUInt32LE(sampleRate, 24);
          wavHeader.writeUInt32LE(sampleRate * 2, 28); // byte rate (16-bit mono)
          wavHeader.writeUInt16LE(2, 32); // block align
          wavHeader.writeUInt16LE(16, 34); // bits per sample
          wavHeader.write('data', 36);
          wavHeader.writeUInt32LE(pcmBytes.length, 40);
          audioBase64 = Buffer.concat([wavHeader, pcmBytes]).toString('base64');
          mimeType = 'audio/wav';
        }
      }
      return { audioBase64, mimeType };
    };

    try {
      let generated: { audioBase64: string; mimeType: string } | null = null;
      let engine: 'gemini-neural' | 'cloud-fallback' = 'gemini-neural';
      let fallbackReason = '';
      const canTryGemini = Boolean(audioAi) && Date.now() >= geminiTtsCooldownUntil;
      const gemLang = detectedLang === 'sw' ? 'sw-TZ' : 'en-GB';

      if (canTryGemini) {
        for (const ttsModel of ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const) {
          for (let attempt = 0; attempt < 2; attempt += 1) {
            try {
              generated = await synthesizeOnce(gemLang, ttsModel);
              if (generated) break;
            } catch (gemErr) {
              const msg = gemErr instanceof Error ? gemErr.message : String(gemErr || '');
              const isQuota = /429|resource_exhausted|quota|rate.?limit/i.test(msg);
              if (isQuota) {
                geminiTtsCooldownUntil = Date.now() + 6 * 60 * 60 * 1000;
                fallbackReason = `gemini_quota:${msg.slice(0, 100)}`;
                console.warn(`M-Ai Gemini TTS quota cooldown 6h (${ttsModel}):`, msg.slice(0, 140));
                break;
              }
              fallbackReason = `${ttsModel}:${msg.slice(0, 100)}`;
              console.warn(`M-Ai Gemini TTS attempt ${attempt + 1} failed (${ttsModel}):`, msg.slice(0, 140));
              if (attempt === 0) {
                await new Promise((r) => setTimeout(r, 250));
              }
            }
          }
          if (generated || Date.now() < geminiTtsCooldownUntil) break;
        }
      } else if (!audioAi) {
        fallbackReason = 'gemini_key_not_configured';
      } else {
        fallbackReason = 'gemini_quota_cooldown';
      }

      if (!generated) {
        engine = 'cloud-fallback';
        generated = await synthesizeGoogleTranslateTtsServer(spokenText, detectedLang);
      } else {
        fallbackReason = '';
      }

      if (ttsAudioCache.size >= 80) {
        const firstKey = ttsAudioCache.keys().next().value;
        if (firstKey) ttsAudioCache.delete(firstKey);
      }
      ttsAudioCache.set(cacheKey, {
        audioBase64: generated.audioBase64,
        mimeType: generated.mimeType,
        language: detectedLang,
        engine,
        ...(fallbackReason ? { fallbackReason } : {}),
        at: Date.now(),
      });

      res.status(200).json({
        audioBase64: generated.audioBase64,
        mimeType: generated.mimeType,
        language: detectedLang,
        engine,
        ...(fallbackReason ? { fallbackReason } : {}),
      });
    } catch (err) {
      console.error('M-Ai TTS error:', err);
      res.status(502).json({
        error: 'Imeshindikana kutengeneza sauti ya M-Ai kwa sasa.',
      });
    }
  });

  app.get('/api/malosha-ai/daily-brief', async (req, res) => {
    const force = req.query.refresh === '1';
    try {
      const snap = await ensureDailyBriefCache(force);
      res.status(200).json({
        updatedAt: snap.updatedAt,
        tanzania: snap.tanzania,
        education_tz: snap.education_tz,
        tech: snap.tech,
        politics: snap.politics,
        economy: snap.economy,
        money_psychology: snap.money_psychology,
        sports_tz: snap.sports_tz,
        sports: snap.sports,
        science: snap.science,
        world: snap.world,
        items: snap.items,
      });
    } catch {
      res.status(502).json({
        updatedAt: new Date().toISOString(),
        tanzania: [],
        education_tz: [],
        tech: [],
        politics: [],
        economy: [],
        money_psychology: [],
        sports_tz: [],
        sports: [],
        science: [],
        world: [],
        items: [],
        error: 'Imeshindikana kupata habari za leo kwa sasa.',
      });
    }
  });

  // On-demand full article excerpt + hero photo inside M-Ai News Reader
  app.post('/api/malosha-ai/article-detail', express.json({ limit: '50kb' }), async (req, res) => {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!url || !/^https?:\/\//i.test(url)) {
      res.status(400).json({ error: 'Kiungo cha habari hakipo sahihi.' });
      return;
    }
    const cached = articleDetailCache.get(url);
    if (cached && Date.now() - cached.at < 60 * 60 * 1000) {
      res.status(200).json({ summary: cached.summary, imageUrl: cached.imageUrl });
      return;
    }
    try {
      const meta = await enrichArticleMeta(url, true, true);
      if (articleDetailCache.size > 250) {
        const firstKey = articleDetailCache.keys().next().value;
        if (firstKey) articleDetailCache.delete(firstKey);
      }
      const payload = {
        summary: meta.summary || '',
        imageUrl: meta.imageUrl,
      };
      articleDetailCache.set(url, { ...payload, at: Date.now() });
      res.status(200).json(payload);
    } catch {
      res.status(502).json({ error: 'Imeshindikana kupata maelezo kamili kwa sasa.' });
    }
  });

  // --- M-Ai Fast News Translation (English -> Swahili, cached in memory) ---
  const newsTranslateCache = new Map<string, { title: string; summary: string; at: number }>();

  app.post('/api/malosha-ai/translate', express.json({ limit: '100kb' }), async (req, res) => {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 500) : '';
    const rawSummary =
      typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 8000) : '';

    if (!rawTitle && !rawSummary) {
      res.status(400).json({ error: 'Hakuna maandishi ya kutafsiri.' });
      return;
    }

    const cacheKey = `${rawTitle}|||${rawSummary}`;
    const cached = newsTranslateCache.get(cacheKey);
    if (cached && Date.now() - cached.at < 24 * 60 * 60 * 1000) {
      res.status(200).json({ title: cached.title, summary: cached.summary });
      return;
    }

    try {
      const [title, summary] = await Promise.all([
        translateTextEnToSw(rawTitle),
        translateTextEnToSw(rawSummary),
      ]);
      if (newsTranslateCache.size > 400) {
        const firstKey = newsTranslateCache.keys().next().value;
        if (firstKey) newsTranslateCache.delete(firstKey);
      }
      newsTranslateCache.set(cacheKey, { title, summary, at: Date.now() });
      res.status(200).json({ title, summary });
    } catch {
      res.status(200).json({ title: rawTitle, summary: rawSummary });
    }
  });

  // --- M-Ai Interactive Note/Exam Quiz Question Generator (Multiple Choice, Matching & Short Answer) ---
  app.post('/api/malosha-ai/generate-quiz', express.json({ limit: '140kb' }), async (req, res) => {
    const noteTitle = typeof req.body?.noteTitle === 'string' ? req.body.noteTitle.trim().slice(0, 300) : '';
    const noteBody = typeof req.body?.noteBody === 'string' ? req.body.noteBody.trim().slice(0, 6500) : '';
    const topicHint = typeof req.body?.topicHint === 'string' ? req.body.topicHint.trim().slice(0, 600) : '';
    const rawType = req.body?.questionType;
    const questionType: 'mixed' | 'multiple_choice' | 'matching' | 'short_answer' =
      rawType === 'multiple_choice' || rawType === 'matching' || rawType === 'short_answer'
        ? rawType
        : 'mixed';
    const count = Math.max(1, Math.min(12, Math.round(Number(req.body?.count) || 5)));
    const marksPerQuestion = Math.max(1, Math.min(100, Math.round(Number(req.body?.marksPerQuestion) || 5)));
    const language = req.body?.language === 'en' ? 'en' : req.body?.language === 'sw' ? 'sw' : 'auto';

    if (!noteTitle && !noteBody && !topicHint) {
      res.status(400).json({ error: 'Andika notes au mada kwanza ili M-Ai itunge maswali.' });
      return;
    }

    const langRule =
      language === 'en'
        ? 'Write all questions, choices, matching items, and answer keys in clear Standard English.'
        : language === 'sw'
          ? 'Andika maswali yote, machaguo, kuoanisha na majibu kwa Kiswahili sanifu na fasaha.'
          : 'Match the language of the provided notes (Swahili if notes are Swahili, English if notes are English).';

    const typeRule =
      questionType === 'multiple_choice'
        ? `Generate exactly ${count} concise "multiple_choice" questions. Each MUST have 4 distinct options and 0-based correctOptionIndex (0..3).`
        : questionType === 'matching'
          ? `Generate exactly ${count} NECTA-style "matching" questions. Each MUST have 4 to 5 "matchPairs" ({ left, right }) plus 1 to 2 plausible "matchDistractors".`
          : questionType === 'short_answer'
            ? `Generate exactly ${count} "short_answer" questions. Each MUST include concise "acceptableAnswers" (1-3 items), "explanationKeywords" (2-4 items), and a brief "rubricHint".`
            : `Generate ${count} varied concise questions mixing "multiple_choice", "matching" (at least 1 with 4 matchPairs and 1-2 matchDistractors), and "short_answer".`;

    const promptText = [
      `Create structured academic quiz questions directly grounded in the study material below.`,
      langRule,
      typeRule,
      `Assign marks: ${marksPerQuestion} per question.`,
      topicHint ? `Focus instruction: ${topicHint}` : '',
      noteTitle ? `Lesson Title: ${noteTitle}` : '',
      noteBody ? `Lesson Notes:\n${noteBody}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const extractJsonQuestions = (rawText: string): unknown[] => {
      const cleaned = rawText
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      const firstBracket = cleaned.indexOf('[');
      const lastBracket = cleaned.lastIndexOf(']');
      const slice =
        firstBrace >= 0 && lastBrace > firstBrace
          ? cleaned.slice(firstBrace, lastBrace + 1)
          : firstBracket >= 0 && lastBracket > firstBracket
            ? cleaned.slice(firstBracket, lastBracket + 1)
            : cleaned;
      const parsed = JSON.parse(slice) as { questions?: unknown[] } | unknown[];
      if (Array.isArray(parsed)) return parsed;
      if (parsed && Array.isArray(parsed.questions)) return parsed.questions;
      return [];
    };

    const runGeminiQuizPass = async (withSchema: boolean): Promise<unknown[]> => {
      if (!geminiAi) return [];
      for (const modelName of getFastTextModels()) {
        try {
          const interaction = await runWithTimeout(
            geminiAi.interactions.create({
              model: modelName,
              input: withSchema
                ? promptText
                : `${promptText}\n\nReturn ONLY raw valid JSON {"questions":[...]} with no extra text.`,
          system_instruction:
            'You are an expert Tanzanian & international curriculum assessment designer (NECTA & university standards). Return ONLY valid JSON matching the requested schema.',
          ...(modelName === 'gemini-helium'
            ? { generation_config: { thinking_level: 'minimal' } }
            : {}),
          ...(withSchema
            ? {
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: {
                    type: 'object',
                    properties: {
                      questions: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            type: {
                              type: 'string',
                              enum: ['multiple_choice', 'matching', 'short_answer'],
                            },
                            prompt: { type: 'string' },
                            marks: { type: 'number' },
                            options: { type: 'array', items: { type: 'string' } },
                            correctOptionIndex: { type: 'integer' },
                            matchPairs: {
                              type: 'array',
                              items: {
                                type: 'object',
                                properties: {
                                  left: { type: 'string' },
                                  right: { type: 'string' },
                                },
                                required: ['left', 'right'],
                              },
                            },
                            matchDistractors: { type: 'array', items: { type: 'string' } },
                            acceptableAnswers: { type: 'array', items: { type: 'string' } },
                            explanationKeywords: { type: 'array', items: { type: 'string' } },
                            rubricHint: { type: 'string' },
                          },
                          required: ['type', 'prompt'],
                        },
                      },
                    },
                    required: ['questions'],
                  },
                },
              }
            : {}),
              store: false,
            }),
            16000
          );
          const outText = (interaction.output_text || '').trim();
          const parsed = extractJsonQuestions(outText);
          if (parsed.length > 0) return parsed;
        } catch (err) {
          markGeminiModelFailure(modelName, err);
        }
      }
      return [];
    };

    if (geminiAi) {
      try {
        const questions = await runGeminiQuizPass(true);
        if (questions.length > 0) {
          res.status(200).json({ questions });
          return;
        }
      } catch {
        try {
          const retryQuestions = await runGeminiQuizPass(false);
          if (retryQuestions.length > 0) {
            res.status(200).json({ questions: retryQuestions });
            return;
          }
        } catch {
          // Quietly continue to Cloudflare Worker fallback when Gemini is slow/unavailable
        }
      }
    }

    // Fallback: Cloudflare Worker when user auth header is provided
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    if (authHeader) {
      try {
        const workerResp = await fetch(`${MALOSHA_AI_WORKER_URL}/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: authHeader,
          },
          body: JSON.stringify({
            message: `${promptText.slice(0, 3200)}\n\nReturn ONLY raw JSON object {"questions":[...]}. No markdown or extra words.`,
            stream: false,
          }),
          signal: AbortSignal.timeout(20000),
        });
        if (workerResp.ok) {
          const rawBody = await workerResp.text();
          let rawReply = rawBody;
          if (rawBody.includes('data:')) {
            const sseTokens: string[] = [];
            for (const line of rawBody.split('\n')) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payloadStr = trimmed.slice(5).trim();
              if (!payloadStr || payloadStr === '[DONE]') continue;
              try {
                const evt = JSON.parse(payloadStr) as { token?: string; text?: string; reply?: string };
                if (typeof evt.token === 'string') sseTokens.push(evt.token);
                else if (typeof evt.text === 'string') sseTokens.push(evt.text);
                else if (typeof evt.reply === 'string') sseTokens.push(evt.reply);
              } catch {
                sseTokens.push(payloadStr);
              }
            }
            if (sseTokens.length > 0) rawReply = sseTokens.join('');
          } else {
            try {
              const data = JSON.parse(rawBody) as { reply?: string; text?: string; questions?: unknown[] };
              if (Array.isArray(data.questions) && data.questions.length > 0) {
                res.status(200).json({ questions: data.questions });
                return;
              }
              rawReply = data.reply || data.text || rawBody;
            } catch {
              // Keep rawReply as plain text
            }
          }
          const questions = extractJsonQuestions(rawReply);
          if (questions.length > 0) {
            res.status(200).json({ questions });
            return;
          }
        }
      } catch {
        // Ignore worker fallback error
      }
    }

    res.status(502).json({
      error: 'Imeshindikana kutunga maswali kwa sasa. Tafadhali jaribu tena.',
    });
  });

  // --- M-Ai Mpoll Smart Poll & Candidate Auto-Generator ---
  app.post('/api/malosha-ai/poll-suggest', express.json({ limit: '60kb' }), async (req, res) => {
    const topicPrompt =
      typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 600) : '';
    const language = req.body?.language === 'en' ? 'en' : req.body?.language === 'sw' ? 'sw' : 'auto';
    if (!topicPrompt) {
      res.status(400).json({ error: 'Andika mada au wazo la kura kwanza.' });
      return;
    }

    const langDirective =
      language === 'en'
        ? 'Write question, institutionName, description, and options in clear Standard English.'
        : 'Andika swali, jina la taasisi, maelezo, na machaguo/wagombea kwa Kiswahili sanifu na cha kisomi (au linganisha lugha ya ombi la mtumiaji).';

    const promptText = [
      `Design a complete ready-to-publish poll/election configuration based on this user request:`,
      `"${topicPrompt}"`,
      langDirective,
      `Allowed pollStyle values: "local_govt" | "school_election" | "candidate_election" | "social_x" | "whatsapp" | "open_opinion".`,
      `Allowed category values: "Siasa" | "Elimu" | "Michezo" | "Teknolojia" | "Biashara" | "Jamii" | "Uongozi" | "Mengineyo".`,
      `Allowed questionType values: "single" | "multiple" | "yes_no" | "rating" | "open_opinion".`,
      `Return ONLY valid JSON object {"poll":{ pollStyle, category, questionType, maxChoices, question, institutionName, description, suggestedDurationHours, options: [{ label, subtitle, positionTitle }] }}.`,
      `For "open_opinion", options can be []. Otherwise provide 2 to 6 well-crafted realistic options.`,
    ].join('\n\n');

    const extractPollJson = (rawText: string): Record<string, unknown> | null => {
      const cleaned = rawText
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const s = cleaned.indexOf('{');
      const e = cleaned.lastIndexOf('}');
      if (s < 0 || e <= s) return null;
      const parsed = JSON.parse(cleaned.slice(s, e + 1)) as Record<string, unknown>;
      if (parsed && typeof parsed.poll === 'object' && parsed.poll) {
        return parsed.poll as Record<string, unknown>;
      }
      if (parsed && typeof parsed.question === 'string') return parsed;
      return null;
    };

    if (geminiAi) {
      for (const modelName of getFastTextModels()) {
        try {
          const interaction = await runWithTimeout(
            geminiAi.interactions.create({
              model: modelName,
              input: promptText,
              system_instruction:
                'You are an expert civic, educational, and community poll designer in Tanzania. Return ONLY valid JSON with no prose.',
              ...(modelName === 'gemini-helium'
                ? { generation_config: { thinking_level: 'minimal' } }
                : {}),
              store: false,
            }),
            12000
          );
          const poll = extractPollJson((interaction.output_text || '').trim());
          if (poll) {
            res.status(200).json({ poll });
            return;
          }
        } catch (err) {
          markGeminiModelFailure(modelName, err);
        }
      }
    }

    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    if (authHeader) {
      try {
        const workerResp = await fetch(`${MALOSHA_AI_WORKER_URL}/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: authHeader },
          body: JSON.stringify({ message: promptText, stream: false }),
          signal: AbortSignal.timeout(18000),
        });
        if (workerResp.ok) {
          const rawBody = await workerResp.text();
          let rawReply = rawBody;
          try {
            const parsed = JSON.parse(rawBody) as { reply?: string; text?: string; poll?: unknown };
            if (parsed.poll && typeof parsed.poll === 'object') {
              res.status(200).json({ poll: parsed.poll });
              return;
            }
            rawReply = parsed.reply || parsed.text || rawBody;
          } catch {
            // keep text
          }
          const poll = extractPollJson(rawReply);
          if (poll) {
            res.status(200).json({ poll });
            return;
          }
        }
      } catch {
        // ignore
      }
    }

    res.status(502).json({ error: 'Imeshindikana kutunga kura na M-Ai kwa sasa.' });
  });

  // --- M-Ai Slide / Note Highlight Selection Editor ---
  app.post('/api/malosha-ai/slide-edit', express.json({ limit: '80kb' }), async (req, res) => {
    const selectedText =
      typeof req.body?.selectedText === 'string' ? req.body.selectedText.slice(0, 6000) : '';
    const instruction =
      typeof req.body?.instruction === 'string' ? req.body.instruction.trim().slice(0, 500) : '';
    const presetAction =
      typeof req.body?.presetAction === 'string' ? req.body.presetAction.trim() : 'custom';
    const noteTitle =
      typeof req.body?.noteTitle === 'string' ? req.body.noteTitle.trim().slice(0, 200) : '';
    const contextBefore =
      typeof req.body?.contextBefore === 'string' ? req.body.contextBefore.slice(-300) : '';
    const contextAfter =
      typeof req.body?.contextAfter === 'string' ? req.body.contextAfter.slice(0, 300) : '';

    if (!selectedText.trim()) {
      res.status(400).json({ error: 'Chagua (highlight) maneno kwenye Slide kwanza.' });
      return;
    }

    const presetGuide: Record<string, string> = {
      bullets: 'Convert the selected text into clean, concise markdown bullet points (`- ...`), preserving all key facts.',
      heading: 'Format the selected text as a clear slide section title (`## ...`) or concise subheading (`### ...`) without extra fluff.',
      color: 'Highlight key words or phrases cleanly using `[color=#B80000]...[/color]` or `[bg=#FEF08A]...[/bg]` matching the user instruction.',
      center: 'Wrap or arrange the selected text centered using `[align=center]...[/align]` cleanly.',
      polish: 'Rewrite and organize the highlighted sentence/paragraph cleanly in scholarly Standard Swahili or English (matching original language), fixing flow, grammar, and structure.',
      table: 'Organize the highlighted facts cleanly into a structured Markdown table (`| Kichwa | Maelezo |\\n|---|---|...`).',
      custom: instruction || 'Improve clarity, formatting, and structure of the highlighted text.',
    };

    const promptText = [
      `Transform ONLY the HIGHLIGHTED_TEXT according to the user's editing instruction.`,
      `Supported slide formatting tags you MAY use when helpful:`,
      `- Headings: \`## Heading\` or \`### Subheading\``,
      `- Lists: \`- Bullet\` or \`1. Numbered step\``,
      `- Center/Right alignment: \`[align=center]...[/align]\` or \`[align=right]...[/align]\``,
      `- Text color: \`[color=#B80000]...[/color]\`, \`[color=#075E54]...[/color]\`, \`[color=#1D4E89]...[/color]\`, \`[color=#7C3AED]...[/color]\``,
      `- Background highlight: \`[bg=#FEF08A]...[/bg]\`, \`[bg=#D1FAE5]...[/bg]\`, \`[bg=#DBEAFE]...[/bg]\``,
      `- Emphasis: \`**bold**\`, \`*italic*\`, \`__underline__\`, \`> quote\`, or Markdown table`,
      `Editing Instruction: ${instruction || presetGuide[presetAction] || presetGuide.custom}`,
      noteTitle ? `Slide Title: ${noteTitle}` : '',
      contextBefore ? `Context Before (do NOT include in output): ${contextBefore}` : '',
      `HIGHLIGHTED_TEXT:\n"""\n${selectedText}\n"""`,
      contextAfter ? `Context After (do NOT include in output): ${contextAfter}` : '',
      `CRITICAL: Return ONLY the transformed replacement for HIGHLIGHTED_TEXT — NO surrounding quotes, NO preamble, NO explanation.`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const stripWrapper = (raw: string): string => {
      let out = raw.trim();
      if (out.startsWith('"""') && out.endsWith('"""')) out = out.slice(3, -3).trim();
      if (out.startsWith('```') && out.endsWith('```')) {
        out = out.replace(/^```[^\n]*\n?/, '').replace(/\n?```$/, '').trim();
      }
      return out;
    };

    if (geminiAi) {
      for (const modelName of getFastTextModels()) {
        try {
          const interaction = await runWithTimeout(
            geminiAi.interactions.create({
              model: modelName,
              input: promptText,
              system_instruction:
                'You are an inline academic Slide & Study Note editor. Return ONLY the replacement text for the highlighted snippet.',
              ...(modelName === 'gemini-helium'
                ? { generation_config: { thinking_level: 'minimal' } }
                : {}),
              store: false,
            }),
            12000
          );
          const replacement = stripWrapper(interaction.output_text || '');
          if (replacement) {
            res.status(200).json({ replacement });
            return;
          }
        } catch (err) {
          markGeminiModelFailure(modelName, err);
        }
      }
    }

    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    if (authHeader) {
      try {
        const workerResp = await fetch(`${MALOSHA_AI_WORKER_URL}/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: authHeader },
          body: JSON.stringify({ message: promptText, stream: false }),
          signal: AbortSignal.timeout(16000),
        });
        if (workerResp.ok) {
          const rawBody = await workerResp.text();
          let rawReply = rawBody;
          try {
            const data = JSON.parse(rawBody) as { reply?: string; text?: string; replacement?: string };
            if (typeof data.replacement === 'string' && data.replacement.trim()) {
              res.status(200).json({ replacement: stripWrapper(data.replacement) });
              return;
            }
            rawReply = data.reply || data.text || rawBody;
          } catch {
            // keep text
          }
          const replacement = stripWrapper(rawReply);
          if (replacement) {
            res.status(200).json({ replacement });
            return;
          }
        }
      } catch {
        // ignore
      }
    }

    res.status(502).json({ error: 'Imeshindikana kuhariri maneno kwa AI sasa.' });
  });

  // --- M-Ai Multi-Region Live News + Real HD Event Image Feed (for Kijiweni & Makala Auto-Publisher) ---
  type AutopublishBeat =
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

  interface AutopublishNewsItem {
    id: string;
    title: string;
    summary: string;
    originalTitle?: string;
    originalSummary?: string;
    link: string;
    source: string;
    sourceId?: string;
    mnewsRegion?: MNewsRegion;
    continent?: MNewsContinent;
    country?: string;
    author: string;
    region: 'tanzania' | 'africa' | 'world';
    beat: AutopublishBeat;
    imageUrl: string;
    publishedAt: string;
  }

  const mapDailyCategoryToBeat = (cat: DailyNewsCategory, source: string): AutopublishBeat => {
    switch (cat) {
      case 'tanzania':
        return source.toLowerCase().includes('jamii') ? 'Jamii' : 'Tanzania';
      case 'magazeti':
        return 'Magazeti';
      case 'education_tz':
        return 'Elimu TZ';
      case 'tech':
        return 'Teknolojia';
      case 'politics':
        return 'Siasa';
      case 'economy':
        return 'Uchumi';
      case 'money_psychology':
        return 'Money Psychology';
      case 'motivation':
        return 'Motivation';
      case 'sports_tz':
      case 'sports':
        return 'Michezo';
      case 'science':
        return 'Ugunduzi';
      case 'world':
      default:
        return 'Dunia';
    }
  };

  const maloshaResearchRateBuckets = new Map<string, number[]>();
  const ALLOWED_RESEARCH_CHART_TYPES = new Set([
    'bar',
    'horizontal_bar',
    'grouped_bar',
    'stacked_bar',
    'line',
    'area',
    'donut',
    'pie',
    'radar',
    'scatter',
    'matrix',
    'timeline',
  ]);
  const DEFAULT_RESEARCH_CHART_PALETTE = [
    '#0f766e',
    '#1d4ed8',
    '#d97706',
    '#7c3aed',
    '#be123c',
    '#047857',
    '#0284c7',
    '#9333ea',
  ];

  const extractResearchInteractionText = (interaction: unknown): string => {
    if (!interaction || typeof interaction !== 'object') return '';
    const obj = interaction as {
      output_text?: unknown;
      steps?: Array<{
        type?: string;
        content?: Array<{ type?: string; text?: string }>;
        text?: string;
      }>;
    };
    if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
      return obj.output_text.trim();
    }
    if (Array.isArray(obj.steps)) {
      const collected: string[] = [];
      for (const step of obj.steps) {
        if (step?.type === 'thought') continue;
        if (typeof step?.text === 'string' && step.text.trim()) {
          collected.push(step.text.trim());
        }
        if (Array.isArray(step?.content)) {
          for (const block of step.content) {
            if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
              collected.push(block.text.trim());
            }
          }
        }
      }
      return collected.join('\n').trim();
    }
    return '';
  };

  const extractResearchJson = (rawText: string): Record<string, unknown> | null => {
    if (!rawText || typeof rawText !== 'string') return null;
    const trimmed = rawText.trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      const firstBrace = candidate.indexOf('{');
      const lastBrace = candidate.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        try {
          const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return parsed as Record<string, unknown>;
          }
        } catch {
          return null;
        }
      }
    }
    return null;
  };

  const sanitizeHttpsSourceUrl = (rawUrl: unknown): string => {
    if (typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (!/^https:\/\//i.test(trimmed)) return '';
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return '';
      return parsed.toString().slice(0, 600);
    } catch {
      return '';
    }
  };

  const normalizeResearchSources = (
    rawList: unknown,
    groundedList: Array<{ label: string; url: string }>
  ) => {
    const out: Array<{
      id: string;
      title: string;
      url: string;
      publisher: string;
      year?: string;
      type: 'news' | 'academic' | 'report' | 'web';
    }> = [];
    const seen = new Set<string>();
    const pushItem = (
      title: string,
      url: string,
      publisher: string,
      year: string | undefined,
      type: 'news' | 'academic' | 'report' | 'web'
    ) => {
      const cleanUrl = sanitizeHttpsSourceUrl(url);
      if (!cleanUrl || seen.has(cleanUrl)) return;
      seen.add(cleanUrl);
      let host = publisher || '';
      if (!host) {
        try {
          host = new URL(cleanUrl).hostname.replace(/^www\./i, '');
        } catch {
          host = 'Web Source';
        }
      }
      out.push({
        id: `src_${out.length + 1}`,
        title: (title || host).trim().slice(0, 180),
        url: cleanUrl,
        publisher: host.trim().slice(0, 80),
        year: year ? String(year).slice(0, 10) : String(new Date().getFullYear()),
        type,
      });
    };

    for (const g of groundedList) {
      pushItem(g.label, g.url, '', String(new Date().getFullYear()), 'web');
    }
    if (Array.isArray(rawList)) {
      for (const item of rawList) {
        if (!item || typeof item !== 'object') continue;
        const o = item as Record<string, unknown>;
        const rawType = String(o.type || 'web').toLowerCase();
        const type: 'news' | 'academic' | 'report' | 'web' =
          rawType === 'news' || rawType === 'academic' || rawType === 'report'
            ? rawType
            : 'web';
        pushItem(
          String(o.title || ''),
          String(o.url || ''),
          String(o.publisher || ''),
          o.year ? String(o.year) : undefined,
          type
        );
      }
    }
    return out.slice(0, 30);
  };

  const normalizeResearchCharts = (rawCharts: unknown, topic: string, isSw: boolean) => {
    const typeOrder = [
      'bar',
      'horizontal_bar',
      'grouped_bar',
      'stacked_bar',
      'line',
      'area',
      'donut',
      'pie',
      'radar',
      'scatter',
      'matrix',
      'timeline',
    ] as const;

    const inputArr = Array.isArray(rawCharts) ? rawCharts : [];
    const normalized: Array<{
      id: string;
      figureNumber: number;
      type: string;
      title: string;
      subtitle: string;
      unit: string;
      xLabel?: string;
      yLabel?: string;
      seriesLabels?: string[];
      colors: string[];
      dataBasis: 'grounded' | 'illustrative_model';
      dataSourceNote: string;
      chapterId?: string;
      data: Array<{
        label: string;
        value: number;
        value2?: number;
        value3?: number;
        stage?: string;
        note?: string;
        x?: number;
        y?: number;
      }>;
      takeaway: string;
    }> = [];

    for (let i = 0; i < inputArr.length && normalized.length < 14; i += 1) {
      const c = inputArr[i];
      if (!c || typeof c !== 'object') continue;
      const o = c as Record<string, unknown>;
      const rawType = String(o.type || typeOrder[i % typeOrder.length]).toLowerCase();
      const chartType = ALLOWED_RESEARCH_CHART_TYPES.has(rawType)
        ? rawType
        : typeOrder[i % typeOrder.length];
      const rawPoints = Array.isArray(o.data) ? o.data : [];
      const points = rawPoints
        .map((p) => {
          if (!p || typeof p !== 'object') return null;
          const po = p as Record<string, unknown>;
          const label = String(po.label || '').trim().slice(0, 48);
          const value = Number(po.value);
          if (!label || !Number.isFinite(value)) return null;
          const pt: {
            label: string;
            value: number;
            value2?: number;
            value3?: number;
            stage?: string;
            note?: string;
            x?: number;
            y?: number;
          } = { label, value: Number(value.toFixed(2)) };
          if (po.value2 !== undefined && Number.isFinite(Number(po.value2))) {
            pt.value2 = Number(Number(po.value2).toFixed(2));
          }
          if (po.value3 !== undefined && Number.isFinite(Number(po.value3))) {
            pt.value3 = Number(Number(po.value3).toFixed(2));
          }
          if (po.x !== undefined && Number.isFinite(Number(po.x))) pt.x = Number(Number(po.x).toFixed(2));
          if (po.y !== undefined && Number.isFinite(Number(po.y))) pt.y = Number(Number(po.y).toFixed(2));
          if (po.stage) pt.stage = String(po.stage).slice(0, 40);
          if (po.note) pt.note = String(po.note).slice(0, 140);
          return pt;
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, 10);

      if (points.length < 2) continue;

      const dataBasis: 'grounded' | 'illustrative_model' =
        String(o.dataBasis || '').toLowerCase() === 'grounded'
          ? 'grounded'
          : 'illustrative_model';

      normalized.push({
        id: `fig_${normalized.length + 1}`,
        figureNumber: normalized.length + 1,
        type: chartType,
        title: String(o.title || (isSw ? `Kielelezo ${normalized.length + 1}: Uchambuzi` : `Figure ${normalized.length + 1}: Analysis`)).slice(0, 140),
        subtitle: String(o.subtitle || topic).slice(0, 180),
        unit: String(o.unit || '%').slice(0, 24),
        xLabel: o.xLabel ? String(o.xLabel).slice(0, 60) : undefined,
        yLabel: o.yLabel ? String(o.yLabel).slice(0, 60) : undefined,
        seriesLabels: Array.isArray(o.seriesLabels)
          ? o.seriesLabels.map((s) => String(s).slice(0, 32)).slice(0, 3)
          : undefined,
        colors: DEFAULT_RESEARCH_CHART_PALETTE.slice(0, 6),
        dataBasis,
        dataSourceNote: String(
          o.dataSourceNote ||
            (dataBasis === 'grounded'
              ? isSw
                ? 'Imeunganishwa na vyanzo vya wavuti vilivyopatikana.'
                : 'Derived from retrieved web sources.'
              : isSw
                ? 'Kielelezo cha dhana/ukadiriaji kwa ufafanuzi wa kiuchambuzi (si takwimu rasmi ya serikali).'
                : 'Illustrative analytical model for comparative visualization (not official census data).')
        ).slice(0, 220),
        chapterId: o.chapterId ? String(o.chapterId).slice(0, 30) : 'ch5',
        data: points,
        takeaway: String(o.takeaway || '').slice(0, 280),
      });
    }

    // Guarantee at least 12 distinct chart types for scholarly completeness
    const fallbackTemplates: Array<{
      type: (typeof typeOrder)[number];
      titleSw: string;
      titleEn: string;
      unit: string;
      takeawaySw: string;
      takeawayEn: string;
      data: Array<{ label: string; value: number; value2?: number; value3?: number; stage?: string; note?: string; x?: number; y?: number }>;
      seriesLabels?: string[];
      xLabel?: string;
      yLabel?: string;
    }> = [
      {
        type: 'bar',
        titleSw: 'Mlinganisho wa Athari kwa Kanda',
        titleEn: 'Regional Impact Index Comparison',
        unit: '/100',
        takeawaySw: 'Kielelezo hiki kinaonyesha tofauti za kiwango cha athari baina ya kanda nne.',
        takeawayEn: 'Highlights relative analytical index differences across four regions.',
        data: [
          { label: 'Tanzania', value: 64 },
          { label: 'Afrika Mash.', value: 68 },
          { label: 'Afrika', value: 59 },
          { label: 'Dunia', value: 76 },
        ],
      },
      {
        type: 'horizontal_bar',
        titleSw: 'Vipaumbele Vikuu vya Utekelezaji',
        titleEn: 'Top Implementation Priority Drivers',
        unit: '%',
        takeawaySw: 'Miundombinu, ujuzi na sera vina uzito mkubwa zaidi katika mafanikio.',
        takeawayEn: 'Infrastructure, capacity, and policy carry the largest modeled weights.',
        data: [
          { label: isSw ? 'Sera & Udhibiti' : 'Policy & Governance', value: 84 },
          { label: isSw ? 'Elimu & Ujuzi' : 'Skills & Literacy', value: 78 },
          { label: isSw ? 'Teknolojia' : 'Technology', value: 73 },
          { label: isSw ? 'Uwekezaji' : 'Capital Access', value: 67 },
          { label: isSw ? 'Ushirikiano' : 'Partnerships', value: 61 },
        ],
      },
      {
        type: 'grouped_bar',
        titleSw: 'Ulinganisho wa Fursa dhidi ya Changamoto',
        titleEn: 'Opportunity vs. Constraint Assessment',
        unit: '/100',
        seriesLabels: isSw ? ['Fursa', 'Changamoto'] : ['Opportunity', 'Constraint'],
        takeawaySw: 'Maeneo yenye pengo dogo kati ya fursa na changamoto yanahitaji hatua za haraka.',
        takeawayEn: 'Areas with narrow gaps require immediate policy and operational focus.',
        data: [
          { label: isSw ? 'Sekta ya Umma' : 'Public', value: 70, value2: 58 },
          { label: isSw ? 'Sekta Binafsi' : 'Private', value: 82, value2: 52 },
          { label: isSw ? 'Jamii' : 'Community', value: 74, value2: 63 },
          { label: isSw ? 'Elimu' : 'Education', value: 79, value2: 49 },
        ],
      },
      {
        type: 'stacked_bar',
        titleSw: 'Mgawanyo wa Nguvu ya Vyanzo vya Ushahidi',
        titleEn: 'Evidence Composition by Channel',
        unit: '%',
        seriesLabels: isSw ? ['Habari', 'Tafiti', 'Sera'] : ['News', 'Academic', 'Policy'],
        takeawaySw: 'Mchanganyiko wa habari, tafiti na sera huimarisha uaminifu wa uchambuzi.',
        takeawayEn: 'Blending news, research, and policy reports strengthens analytical balance.',
        data: [
          { label: '2023', value: 42, value2: 33, value3: 25 },
          { label: '2024', value: 40, value2: 36, value3: 24 },
          { label: '2025', value: 37, value2: 39, value3: 24 },
          { label: '2026', value: 35, value2: 41, value3: 24 },
        ],
      },
      {
        type: 'line',
        titleSw: 'Mwelekeo wa Kielelezo cha Ukuaji (2021–2026)',
        titleEn: 'Modeled Trajectory Trend (2021–2026)',
        unit: 'Index',
        seriesLabels: isSw ? ['Dunia', 'Afrika Mash.'] : ['Global', 'East Africa'],
        takeawaySw: 'Mwelekeo unaonyesha kuongezeka kwa kasi ya mabadiliko kuelekea 2026.',
        takeawayEn: 'Trajectory indicates accelerating adoption momentum into 2026.',
        data: [
          { label: '2021', value: 44, value2: 31 },
          { label: '2022', value: 52, value2: 39 },
          { label: '2023', value: 60, value2: 48 },
          { label: '2024', value: 68, value2: 56 },
          { label: '2025', value: 75, value2: 63 },
          { label: '2026', value: 82, value2: 71 },
        ],
      },
      {
        type: 'area',
        titleSw: 'Ukuaji wa Mjumuiko wa Ufahamu wa Jamii',
        titleEn: 'Cumulative Awareness Index Curve',
        unit: '%',
        takeawaySw: 'Uelewa unaongezeka zaidi pale ambapo elimu ya kidijitali na vyombo vya habari vinashirikiana.',
        takeawayEn: 'Cumulative awareness accelerates when media and education reinforce each other.',
        data: [
          { label: 'Q1', value: 24 },
          { label: 'Q2', value: 38 },
          { label: 'Q3', value: 51 },
          { label: 'Q4', value: 64 },
          { label: 'Q5', value: 76 },
          { label: 'Q6', value: 85 },
        ],
      },
      {
        type: 'donut',
        titleSw: 'Mgawanyo wa Maudhui ya Utafiti',
        titleEn: 'Share of Research Themes Covered',
        unit: '%',
        takeawaySw: 'Uchambuzi wa data na sera unachukua zaidi ya nusu ya uzito wa utafiti.',
        takeawayEn: 'Data analysis and policy together account for over half of report weight.',
        data: [
          { label: isSw ? 'Data & Uchumi' : 'Data & Economy', value: 30 },
          { label: isSw ? 'Sera & Sheria' : 'Policy & Law', value: 25 },
          { label: isSw ? 'Teknolojia' : 'Technology', value: 22 },
          { label: isSw ? 'Jamii & Elimu' : 'Society & Ed.', value: 23 },
        ],
      },
      {
        type: 'pie',
        titleSw: 'Mgawanyo wa Vyanzo vya Kijiografia',
        titleEn: 'Geographic Distribution of Perspectives',
        unit: '%',
        takeawaySw: 'Utafiti umezingatia uwiano baina ya mtazamo wa Tanzania, Afrika na dunia.',
        takeawayEn: 'Balances domestic Tanzania, regional African, and global viewpoints.',
        data: [
          { label: 'Tanzania', value: 28 },
          { label: isSw ? 'Afrika Mash.' : 'East Africa', value: 22 },
          { label: isSw ? 'Afrika Nyingine' : 'Rest of Africa', value: 18 },
          { label: isSw ? 'Dunia' : 'Global', value: 32 },
        ],
      },
      {
        type: 'radar',
        titleSw: 'Uthabiti wa Vipimo 6 vya Utafiti',
        titleEn: 'Six-Dimension Readiness Radar',
        unit: '/100',
        seriesLabels: isSw ? ['Hali ya Sasa', 'Lengo'] : ['Current', 'Target'],
        takeawaySw: 'Utofauti mkubwa kati ya hali ya sasa na lengo uko kwenye rasilimali na ufuatiliaji.',
        takeawayEn: 'Largest modeled gaps appear in sustained financing and monitoring.',
        data: [
          { label: isSw ? 'Sera' : 'Policy', value: 66, value2: 88 },
          { label: isSw ? 'Data' : 'Data', value: 58, value2: 86 },
          { label: isSw ? 'Teknolojia' : 'Tech', value: 64, value2: 90 },
          { label: isSw ? 'Ujuzi' : 'Skills', value: 61, value2: 85 },
          { label: isSw ? 'Fedha' : 'Funding', value: 49, value2: 82 },
          { label: isSw ? 'Ufuatiliaji' : 'M&E', value: 53, value2: 84 },
        ],
      },
      {
        type: 'scatter',
        titleSw: 'Uhusiano wa Uwekezaji dhidi ya Athari',
        titleEn: 'Investment Effort vs. Impact Matrix',
        unit: 'Score',
        xLabel: isSw ? 'Kiwango cha Uwekezaji' : 'Effort / Investment',
        yLabel: isSw ? 'Matokeo / Athari' : 'Expected Impact',
        takeawaySw: 'Hatua za juu kushoto (uwekezaji mdogo, athari kubwa) ni vipaumbele vya kwanza.',
        takeawayEn: 'High-impact, moderate-effort interventions offer immediate strategic returns.',
        data: [
          { label: isSw ? 'Elimu ya Umma' : 'Public Ed.', value: 82, x: 35, y: 82 },
          { label: isSw ? 'Mifumo ya Data' : 'Data Systems', value: 78, x: 60, y: 78 },
          { label: isSw ? 'Sera Mpya' : 'Policy Update', value: 88, x: 48, y: 88 },
          { label: isSw ? 'Miundombinu' : 'Infrastructure', value: 91, x: 85, y: 91 },
          { label: isSw ? 'Ushirikiano' : 'Partnerships', value: 72, x: 30, y: 72 },
        ],
      },
      {
        type: 'matrix',
        titleSw: 'Jedwali la Vihatarishi na Udhibiti',
        titleEn: 'Risk & Readiness Assessment Matrix',
        unit: '/100',
        seriesLabels: isSw ? ['Athari', 'Uwezekano', 'Udhibiti'] : ['Impact', 'Likelihood', 'Mitigation'],
        takeawaySw: 'Vihatarishi vya ubora wa data na gharama vinapaswa kudhibitiwa mapema.',
        takeawayEn: 'Data quality and cost risks warrant proactive mitigation planning.',
        data: [
          { label: isSw ? 'Ukosefu wa Data' : 'Data Gap', value: 78, value2: 64, value3: 72 },
          { label: isSw ? 'Gharama za Utekelezaji' : 'Cost Pressure', value: 82, value2: 70, value3: 61 },
          { label: isSw ? 'Mabadiliko ya Sera' : 'Policy Shift', value: 68, value2: 52, value3: 75 },
          { label: isSw ? 'Uelewa Mdogo' : 'Adoption Lag', value: 64, value2: 59, value3: 80 },
        ],
      },
      {
        type: 'timeline',
        titleSw: 'Ramani ya Hatua za Utekelezaji (Miezi 1–24)',
        titleEn: '24-Month Strategic Implementation Roadmap',
        unit: 'Mwezi',
        takeawaySw: 'Utekelezaji wa awamu nne hupunguza hatari na kuharakisha matokeo yanayopimika.',
        takeawayEn: 'Phased rollout reduces delivery risk and ensures measurable milestones.',
        data: [
          { label: isSw ? 'Tathmini & Mipango' : 'Baseline Audit', value: 25, stage: isSw ? 'Miezi 1–3' : 'Months 1–3', note: isSw ? 'Ukaguzi wa takwimu na wadau' : 'Data & stakeholder baseline' },
          { label: isSw ? 'Majaribio (Pilot)' : 'Pilot Rollout', value: 50, stage: isSw ? 'Miezi 4–9' : 'Months 4–9', note: isSw ? 'Majaribio ya mifano teule' : 'Targeted field testing' },
          { label: isSw ? 'Upanuzi wa Kanda' : 'Regional Scale', value: 75, stage: isSw ? 'Miezi 10–18' : 'Months 10–18', note: isSw ? 'Kupanua utekelezaji kitaifa' : 'National & regional expansion' },
          { label: isSw ? 'Tathmini ya Athari' : 'Impact Review', value: 100, stage: isSw ? 'Miezi 19–24' : 'Months 19–24', note: isSw ? 'Ukaguzi wa matokeo na uendelevu' : 'Outcome audit & sustainability' },
        ],
      },
      {
        type: 'pie',
        titleSw: 'Mgawanyo wa Sababu Kuu & Vichochezi',
        titleEn: 'Share of Primary Contributing Factors',
        unit: '%',
        takeawaySw: 'Pie chart hii inaonyesha uwiano wa vichochezi vikuu vinavyohusika na mada hii.',
        takeawayEn: 'Pie chart illustrates relative shares among primary contributing factors.',
        data: [
          { label: isSw ? 'Mambo ya Kibiolojia / Msingi' : 'Core Drivers', value: 34 },
          { label: isSw ? 'Mazingira & Maisha' : 'Environment', value: 26 },
          { label: isSw ? 'Mifumo & Huduma' : 'Systems & Access', value: 22 },
          { label: isSw ? 'Mengineyo' : 'Other Factors', value: 18 },
        ],
      },
      {
        type: 'donut',
        titleSw: 'Mgawanyo wa Wadau na Walengwa Wakuu',
        titleEn: 'Stakeholder Impact Distribution',
        unit: '%',
        takeawaySw: 'Jamii na familia zinabeba sehemu kubwa ya athari na nafasi ya kuchukua hatua.',
        takeawayEn: 'Households and communities carry the largest share of impact and action.',
        data: [
          { label: isSw ? 'Jamii & Familia' : 'Communities', value: 38 },
          { label: isSw ? 'Taasisi za Elimu/Afya' : 'Institutions', value: 27 },
          { label: isSw ? 'Serikali & Sera' : 'Government', value: 20 },
          { label: isSw ? 'Sekta Binafsi' : 'Private Sector', value: 15 },
        ],
      },
    ];

    const usedTypes = new Set(normalized.map((n) => n.type));
    for (const tpl of fallbackTemplates) {
      if (normalized.length >= 14) break;
      const shouldAddForType = !usedTypes.has(tpl.type);
      const shouldTopUpPastTwelve = normalized.length < 14;
      if (shouldAddForType || shouldTopUpPastTwelve) {
        usedTypes.add(tpl.type);
        normalized.push({
          id: `fig_${normalized.length + 1}`,
          figureNumber: normalized.length + 1,
          type: tpl.type,
          title: isSw ? tpl.titleSw : tpl.titleEn,
          subtitle: topic.slice(0, 140),
          unit: tpl.unit,
          xLabel: tpl.xLabel,
          yLabel: tpl.yLabel,
          seriesLabels: tpl.seriesLabels,
          colors: DEFAULT_RESEARCH_CHART_PALETTE.slice(0, 6),
          dataBasis: 'illustrative_model',
          dataSourceNote: isSw
            ? 'Kielelezo cha dhana/ukadiriaji kwa ajili ya ulinganisho wa kiuchambuzi — si takwimu rasmi ya sensa.'
            : 'Illustrative analytical model generated to visualize conceptual relationships — not official survey data.',
          chapterId: 'ch5',
          data: tpl.data,
          takeaway: isSw ? tpl.takeawaySw : tpl.takeawayEn,
        });
      }
    }

    return normalized.map((c, idx) => ({ ...c, id: `fig_${idx + 1}`, figureNumber: idx + 1 }));
  };

  app.post('/api/malosha-research', express.json({ limit: '512kb' }), async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
      res.status(401).json({ error: 'Unatakiwa kuingia (Sign In) kutumia Utafiti wa AI.' });
      return;
    }
    const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const userUid = String(bodyObj.userUid || '').trim().slice(0, 64);
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .split(',')[0]
      .trim();
    const rateKey = userUid ? `res_u:${userUid}` : `res_ip:${clientIp}`;
    const nowMs = Date.now();
    const hits = (maloshaResearchRateBuckets.get(rateKey) || []).filter(
      (t) => nowMs - t < 5 * 60 * 1000
    );
    if (hits.length >= 24) {
      res.status(429).json({ error: 'Umetuma maombi mengi ya utafiti. Subiri dakika chache.' });
      return;
    }
    hits.push(nowMs);
    maloshaResearchRateBuckets.set(rateKey, hits);

    if (!geminiAi) {
      res.status(503).json({ error: 'Huduma ya AI ya seva haijawekwa kwenye mazingira haya.' });
      return;
    }

    const phase = String(bodyObj.phase || 'plan_and_gather');
    const title = String(bodyObj.title || '').trim().slice(0, 220);
    const topic = String(bodyObj.topic || title).trim().slice(0, 600);
    const researchQuestions = String(bodyObj.researchQuestions || '').trim().slice(0, 2400);
    const language = bodyObj.language === 'en' ? 'en' : bodyObj.language === 'bilingual' ? 'bilingual' : 'sw';
    const isSw = language !== 'en';
    const agents = Array.isArray(bodyObj.agents)
      ? bodyObj.agents.map((a) => String(a).slice(0, 40)).slice(0, 8)
      : ['literature_review', 'global_news', 'quantitative_data', 'east_africa_context', 'policy_risk', 'synthesis_editor'];
    const priorSummary = String(bodyObj.priorSummary || '').trim().slice(0, 5000);

    if (!topic) {
      res.status(400).json({ error: 'Mada ya utafiti inahitajika.' });
      return;
    }

    const langDirective =
      language === 'en'
        ? 'Write ALL text, titles, abstracts, chapters, takeaways, and chart labels in crisp scholarly English.'
        : language === 'bilingual'
          ? 'Write primary scholarly narrative in clear Kiswahili (with key technical terms paired in English in parentheses where helpful).'
          : 'Andika maandishi YOTE, vichwa, ikisiri, sura, muhtasari na lebo za michoro kwa Kiswahili fasaha cha kisomi na kitaaluma.';

    let liveNewsSnippet = '';
    if (phase === 'plan_and_gather' || phase === 'draft_chapters_a') {
      try {
        const snap = await ensureDailyBriefCache(false);
        liveNewsSnippet = formatLiveDigestForAi(snap).slice(0, 2600);
      } catch {
        liveNewsSnippet = '';
      }
    }

    const calendarText = buildLiveEatCalendarText();
    const systemInstruction = [
      'Wewe ni Jopo la Mawakala wa Utafiti wa Kisomi wa Malosha AI (PhD-level academic researchers, journalists, data analysts, policy specialists).',
      calendarText,
      langDirective,
      'KANUNI ZA UAMINIFU: Tumia google_search kupata habari na vyanzo halisi vilivyothibitishwa. KAMWE usibuni URL bandia; toa tu URL za https:// halisi. Kama takwimu fulani kwenye mchoro ni ya dhana/ukadiriaji kwa madhumuni ya kielelezo, weka wazi "dataBasis": "illustrative_model".',
      'REJESHA JSON HALALI PEKEE (bila maelezo mengine nje ya JSON).',
    ].join('\n');

    let prompt = '';
    if (phase === 'plan_and_gather') {
      prompt = `MADA: ${topic}\nKICHWA: ${title || topic}\nMASWALI YA UTAFITI: ${researchQuestions || 'Chambua muktadha wa Tanzania, Afrika Mashariki, Afrika na dunia.'}\nMAWAKALA WANAOSHIRIKI: ${agents.join(', ')}\n\n${liveNewsSnippet ? `Habari halisi za leo:\n${liveNewsSnippet}\n\n` : ''}Tafuta habari na ushahidi wa hivi karibuni kuhusu mada hii duniani na Afrika Mashariki. Kisha rejesha JSON yenye muundo huu:\n{\n  "subtitle": "Kichwa kidogo cha kuvutia cha ripoti ya kisomi",\n  "abstract": "Ikisiri (Abstract) ndefu yenye aya 2-3 (maneno 200-320) ikieleza lengo, mbinu, matokeo makuu na umuhimu.",\n  "kpis": [ { "label": "Kipimo", "value": "Thamani fupi", "note": "Maelezo mafupi", "trend": "up|down|neutral" } ],\n  "researchBrief": "Muhtasari wa mpango wa sura, hoja kuu na mambo yaliyopatikana kutoka habari za dunia.",\n  "sources": [ { "title": "Kichwa cha chanzo", "url": "https://...", "publisher": "Jina la chombo", "year": "2026", "type": "news|academic|report|web" } ]\n}`;
    } else if (phase === 'draft_chapters_a') {
      prompt = `MADA: ${topic}\nMASWALI: ${researchQuestions}\nMUHTASARI WA AWAMU YA 1:\n${priorSummary}\n\nAndika SURA 4 za kwanza za ripoti NDEFU YA KISOMI (kila sura iwe na maneno 350–600, aya fupi zenye nafasi tupu, vichwa vidogo ###, orodha za nukta, na blockquote > **Dondoo Muhimu:** ...). Rejesha JSON yenye muundo:\n{\n  "sections": [\n    {\n      "id": "ch1",\n      "chapterNumber": "1",\n      "title": "${isSw ? 'Utangulizi na Usuli wa Utafiti' : 'Introduction and Background'}",\n      "agentUsed": "literature_review",\n      "contentMarkdown": "...",\n      "keyTakeaways": ["...", "...", "..."]\n    },\n    {\n      "id": "ch2",\n      "chapterNumber": "2",\n      "title": "${isSw ? 'Tatizo la Utafiti, Malengo na Maswali' : 'Problem Statement, Objectives & Questions'}",\n      "agentUsed": "synthesis_editor",\n      "contentMarkdown": "...",\n      "keyTakeaways": ["...", "...", "..."]\n    },\n    {\n      "id": "ch3",\n      "chapterNumber": "3",\n      "title": "${isSw ? 'Mapitio ya Tafiti na Habari za Dunia' : 'Literature Review & Global News Synthesis'}",\n      "agentUsed": "global_news",\n      "contentMarkdown": "...",\n      "keyTakeaways": ["...", "...", "..."],\n      "table": { "caption": "...", "headers": ["...", "...", "..."], "rows": [["...","...","..."]] }\n    },\n    {\n      "id": "ch4",\n      "chapterNumber": "4",\n      "title": "${isSw ? 'Mbinu za Utafiti na Mfumo wa Uchambuzi' : 'Methodology & Analytical Framework'}",\n      "agentUsed": "quantitative_data",\n      "contentMarkdown": "...",\n      "keyTakeaways": ["...", "...", "..."]\n    }\n  ],\n  "sources": [ { "title": "...", "url": "https://...", "publisher": "...", "year": "2026", "type": "news|academic|report|web" } ]\n}`;
    } else if (phase === 'draft_chapters_b') {
      prompt = `MADA: ${topic}\nMASWALI: ${researchQuestions}\nMUHTASARI WA AWALI:\n${priorSummary}\n\nAndika SURA 4 za mwisho za ripoti NDEFU YA KISOMI (kila sura maneno 350–600, aya fupi, ### vichwa vidogo, nukta, blockquote). Hakikisha Sura ya 6 inalinganisha Tanzania, Afrika Mashariki, Afrika na Dunia; Sura ya 7 inaeleza kwa uaminifu mipaka na uthibitishaji wa ukweli. Rejesha JSON:\n{\n  "sections": [\n    {\n      "id": "ch5",\n      "chapterNumber": "5",\n      "title": "${isSw ? 'Uchambuzi wa Data na Matokeo Makuu' : 'Data Analysis & Key Findings'}",\n      "agentUsed": "quantitative_data",\n      "contentMarkdown": "...",\n      "keyTakeaways": ["...", "...", "..."],\n      "table": { "caption": "...", "headers": ["...", "...", "..."], "rows": [["...","...","..."]] }\n    },\n    {\n      "id": "ch6",\n      "chapterNumber": "6",\n      "title": "${isSw ? 'Mjadala na Ulinganisho wa Kikanda & Kimataifa' : 'Discussion & Comparative Analysis'}",\n      "agentUsed": "east_africa_context",\n      "contentMarkdown": "...",\n      "keyTakeaways": ["...", "...", "..."],\n      "table": { "caption": "...", "headers": ["Kanda", "Hali", "Fursa", "Changamoto"], "rows": [["Tanzania","...","...","..."],["Afrika Mashariki","...","...","..."],["Afrika","...","...","..."],["Dunia","...","...","..."]] }\n    },\n    {\n      "id": "ch7",\n      "chapterNumber": "7",\n      "title": "${isSw ? 'Mipaka ya Utafiti, Maadili na Uthibitishaji' : 'Limitations, Ethics & Fact Verification'}",\n      "agentUsed": "policy_risk",\n      "contentMarkdown": "...",\n      "keyTakeaways": ["...", "...", "..."]\n    },\n    {\n      "id": "ch8",\n      "chapterNumber": "8",\n      "title": "${isSw ? 'Hitimisho na Mapendekezo ya Kimkakati' : 'Conclusions & Strategic Recommendations'}",\n      "agentUsed": "synthesis_editor",\n      "contentMarkdown": "...",\n      "keyTakeaways": ["...", "...", "..."]\n    }\n  ],\n  "sources": [ { "title": "...", "url": "https://...", "publisher": "...", "year": "2026", "type": "report|academic|news|web" } ]\n}`;
    } else {
      prompt = `MADA: ${topic}\nMUHTASARI:\n${priorSummary.slice(0, 2200)}\n\nTengeneza MICHORO 14 TOFAUTI YA KISOMI (zaidi ya 12, ikiwemo pie chart na donut!) inayofafanua mada hii. Tumia aina: bar, horizontal_bar, grouped_bar, stacked_bar, line, area, donut, pie, radar, scatter, matrix, timeline, pie, donut. Kila mchoro uwe na data 4 fupi. Weka "dataBasis":"illustrative_model" kwa makadirio ya uchambuzi.\nRejesha JSON FUPI & HALALI PEKEE:\n{\n  "charts": [\n    { "type":"pie", "title":"...", "unit":"%", "dataBasis":"illustrative_model", "takeaway":"...", "data":[{"label":"...","value":35},{"label":"...","value":25},{"label":"...","value":22},{"label":"...","value":18}] }\n  ],\n  "closingSection": {\n    "id": "ch9",\n    "chapterNumber": "9",\n    "title": "${isSw ? 'Muhtasari wa Utekelezaji na Kamusi ya Istilahi' : 'Executive Summary & Glossary'}",\n    "agentUsed": "synthesis_editor",\n    "contentMarkdown": "Andika muhtasari mfupi (maneno 220-350) na kamusi ya istilahi 5 kuu.",\n    "keyTakeaways": ["...", "...", "..."]\n  }\n}`;
    }

    let rawReply = '';
    let groundedSources: Array<{ label: string; url: string }> = [];

    const useSearch = phase === 'plan_and_gather' || phase === 'draft_chapters_a' || phase === 'draft_chapters_b';
    try {
      if (useSearch && Date.now() >= geminiSearchCooldownUntil && Date.now() >= geminiHeliumCooldownUntil) {
        const interaction = await runWithTimeout(
          geminiAi.interactions.create({
            model: 'gemini-helium',
            input: prompt,
            system_instruction: systemInstruction,
            tools: [{ type: 'google_search' }],
            generation_config: { thinking_level: 'low' },
            store: false,
          }),
          38000
        );
        rawReply = extractResearchInteractionText(interaction);
        groundedSources = extractGroundedSources(interaction);
      }
    } catch (err) {
      markGeminiModelFailure('gemini-helium', err);
    }

    if (!rawReply) {
      for (const modelName of getFastTextModels()) {
        try {
          const interaction = await runWithTimeout(
            geminiAi.interactions.create({
              model: modelName,
              input: prompt,
              system_instruction: systemInstruction,
              store: false,
            }),
            32000
          );
          rawReply = extractResearchInteractionText(interaction);
          if (rawReply) break;
        } catch (err) {
          markGeminiModelFailure(modelName, err);
        }
      }
    }

    const parsed = extractResearchJson(rawReply);
    if (!parsed && phase !== 'synthesize_charts_and_refs') {
      res.status(502).json({
        error: 'Wakala wa AI hakurudisha muundo kamili wa JSON. Tafadhali jaribu awamu hii tena.',
      });
      return;
    }

    const safeParsed = parsed || {};

    const sources = normalizeResearchSources(safeParsed.sources, groundedSources);

    if (phase === 'plan_and_gather') {
      const kpisRaw = Array.isArray(safeParsed.kpis) ? safeParsed.kpis : [];
      const kpis = kpisRaw
        .map((k) => {
          if (!k || typeof k !== 'object') return null;
          const ko = k as Record<string, unknown>;
          return {
            label: String(ko.label || '').slice(0, 64),
            value: String(ko.value || '').slice(0, 32),
            note: String(ko.note || '').slice(0, 120),
            trend: ko.trend === 'up' || ko.trend === 'down' ? ko.trend : 'neutral',
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x && x.label && x.value))
        .slice(0, 6);

      res.status(200).json({
        phase,
        subtitle: String(safeParsed.subtitle || topic).slice(0, 320),
        abstract: String(safeParsed.abstract || '').slice(0, 5500),
        kpis,
        researchBrief: String(safeParsed.researchBrief || '').slice(0, 4000),
        sources,
      });
      return;
    }

    if (phase === 'draft_chapters_a' || phase === 'draft_chapters_b') {
      const sectionsRaw = Array.isArray(safeParsed.sections) ? safeParsed.sections : [];
      const sections = sectionsRaw
        .map((s, idx) => {
          if (!s || typeof s !== 'object') return null;
          const so = s as Record<string, unknown>;
          const rawTable = so.table && typeof so.table === 'object' ? (so.table as Record<string, unknown>) : null;
          const table =
            rawTable && Array.isArray(rawTable.headers) && Array.isArray(rawTable.rows)
              ? {
                  caption: String(rawTable.caption || '').slice(0, 160),
                  headers: rawTable.headers.map((h) => String(h).slice(0, 60)).slice(0, 6),
                  rows: rawTable.rows
                    .filter((r): r is unknown[] => Array.isArray(r))
                    .map((r) => r.map((cell) => String(cell).slice(0, 120)).slice(0, 6))
                    .slice(0, 10),
                }
              : undefined;
          return {
            id: String(so.id || `${phase}_${idx + 1}`).slice(0, 32),
            chapterNumber: String(so.chapterNumber || idx + 1).slice(0, 10),
            title: String(so.title || `Sura ${idx + 1}`).slice(0, 160),
            agentUsed: String(so.agentUsed || 'synthesis_editor').slice(0, 40),
            contentMarkdown: String(so.contentMarkdown || '').slice(0, 18000),
            keyTakeaways: Array.isArray(so.keyTakeaways)
              ? so.keyTakeaways.map((t) => String(t).slice(0, 220)).slice(0, 6)
              : [],
            ...(table ? { table } : {}),
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x && x.contentMarkdown.trim()));

      res.status(200).json({ phase, sections, sources });
      return;
    }

    const charts = normalizeResearchCharts(safeParsed.charts, topic, isSw);
    const closingRaw =
      safeParsed.closingSection && typeof safeParsed.closingSection === 'object'
        ? (safeParsed.closingSection as Record<string, unknown>)
        : null;
    const closingSection = closingRaw
      ? {
          id: 'ch9',
          chapterNumber: '9',
          title: String(closingRaw.title || (isSw ? 'Muhtasari wa Utekelezaji na Kamusi' : 'Executive Summary & Glossary')).slice(0, 160),
          agentUsed: 'synthesis_editor',
          contentMarkdown: String(closingRaw.contentMarkdown || '').slice(0, 12000),
          keyTakeaways: Array.isArray(closingRaw.keyTakeaways)
            ? closingRaw.keyTakeaways.map((t) => String(t).slice(0, 220)).slice(0, 6)
            : [],
        }
      : {
          id: 'ch9',
          chapterNumber: '9',
          title: isSw ? 'Muhtasari wa Utekelezaji na Kamusi ya Istilahi' : 'Executive Summary & Glossary',
          agentUsed: 'synthesis_editor',
          contentMarkdown: isSw
            ? `### Muhtasari wa Ripoti\n\nRipoti hii kuhusu **${topic}** imeunganisha sura zote za utafiti na jumla ya **vielelezo ${charts.length} vya uchambuzi** (ikiwemo *pie charts*, *donut charts*, *bar/grouped/stacked charts*, *line/area trends*, *radar*, *scatter*, *risk matrix*, na *roadmap timeline*).\n\n> **Angalizo la Uaminifu:** Kila mchoro uliowekwa alama ya *Kielelezo cha Dhana* unawakilisha mfano wa kiuchambuzi wa kusaidia uelewa na ulinganisho, si takwimu rasmi ya sensa.`
            : `### Report Synthesis\n\nThis monograph on **${topic}** consolidates all research chapters alongside **${charts.length} analytical figures** (including pie, donut, bar, grouped, stacked, line, area, radar, scatter, risk matrix, and implementation timeline visuals).`,
          keyTakeaways: isSw
            ? [
                `Ripoti imekamilika kama faili moja yenye michoro ${charts.length}.`,
                'Kila mchoro umewekewa lebo ya uaminifu na tafsiri fupi.',
                'Inaweza kusomwa ukurasa kwa ukurasa au kuchapishwa kama PDF.',
              ]
            : [
                `Single consolidated report containing ${charts.length} figures.`,
                'Each chart includes clear data-basis labeling and takeaway text.',
                'Supports page-by-page reading and clean PDF printing.',
              ],
        };

    res.status(200).json({
      phase: 'synthesize_charts_and_refs',
      charts,
      closingSection,
      sources,
    });
  });

  app.get('/api/malosha-ai/news-feed', async (req, res) => {
    const force = req.query.refresh === '1';
    try {
      const snap = await ensureDailyBriefCache(force);
      const items: AutopublishNewsItem[] = snap.items
        .map((it) => {
          const cleanImg = sanitizeNewsImageUrl(it.imageUrl) || '';
          if (!cleanImg) return null;
          const mappedRegion: 'tanzania' | 'africa' | 'world' =
            it.mnewsRegion === 'tanzania' ||
            it.category === 'tanzania' ||
            it.category === 'education_tz' ||
            it.category === 'sports_tz'
              ? 'tanzania'
              : it.mnewsRegion === 'east_africa' ||
                  it.mnewsRegion === 'africa' ||
                  it.continent === 'Afrika'
                ? 'africa'
                : 'world';
          return {
            id: it.id,
            title: it.title,
            summary: it.summary || it.title,
            ...(it.originalTitle ? { originalTitle: it.originalTitle } : {}),
            ...(it.originalSummary ? { originalSummary: it.originalSummary } : {}),
            link: it.link,
            source: it.source,
            ...(it.sourceId ? { sourceId: it.sourceId } : {}),
            ...(it.mnewsRegion ? { mnewsRegion: it.mnewsRegion } : {}),
            ...(it.continent ? { continent: it.continent } : {}),
            ...(it.country ? { country: it.country } : {}),
            author: it.author || it.source,
            region: mappedRegion,
            beat: mapDailyCategoryToBeat(it.category, it.source),
            imageUrl: cleanImg,
            publishedAt: it.publishedAt || snap.updatedAt,
          } as AutopublishNewsItem;
        })
        .filter((it): it is AutopublishNewsItem => Boolean(it));
      res.status(200).json({ updatedAt: snap.updatedAt, items });
    } catch {
      res.status(502).json({
        updatedAt: new Date().toISOString(),
        items: [],
        error: 'Imeshindikana kukusanya habari mpya kwa sasa.',
      });
    }
  });

  // --- M-NEWS Source Management & Health Telemetry APIs ---
  const buildMNewsSourcesOverviewPayload = () => {
    const merged = getActiveMergedMNewsSources();
    const sources = merged.map((src) => seedInitialMNewsHealth(src));
    let workingCount = 0;
    let errorCount = 0;
    let disabledCount = 0;
    let totalCollected = 0;
    const continentCounts: Record<MNewsContinent, number> = {
      Afrika: 0,
      Asia: 0,
      Ulaya: 0,
      'Amerika Kaskazini': 0,
      'Amerika Kusini': 0,
      'Australia & Oceania': 0,
    };
    const regionCounts: Record<MNewsRegion, number> = {
      tanzania: 0,
      east_africa: 0,
      africa: 0,
      international: 0,
      tech_ai: 0,
    };

    for (const s of sources) {
      if (!s.enabled || s.status === 'disabled') {
        disabledCount += 1;
      } else if (s.status === 'working') {
        workingCount += 1;
        totalCollected += s.collectedCount || 0;
        continentCounts[s.continent] = (continentCounts[s.continent] || 0) + (s.collectedCount || 0);
        regionCounts[s.region] = (regionCounts[s.region] || 0) + (s.collectedCount || 0);
      } else {
        errorCount += 1;
      }
    }

    return {
      updatedAt: dailyBriefCache?.updatedAt || new Date().toISOString(),
      continents: MNEWS_CONTINENTS,
      summary: {
        totalSources: sources.length,
        workingCount,
        errorCount,
        disabledCount,
        totalCollected,
        continentCounts,
        regionCounts,
      },
      sources,
    };
  };

  app.get('/api/mnews/sources', async (req, res) => {
    if (req.query.refresh === '1') {
      try {
        await ensureDailyBriefCache(true);
      } catch {
        // return latest telemetry even on partial upstream failures
      }
    }
    res.status(200).json(buildMNewsSourcesOverviewPayload());
  });

  app.post('/api/mnews/sources/probe', express.json({ limit: '16kb' }), async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req);
    const email = String(authUser?.email || '').trim().toLowerCase();
    if (!authUser || (email !== OWNER_ADMIN_EMAIL && email !== AI_NEWS_ASSISTANT_EMAIL)) {
      res.status(403).json({ ok: false, error: 'Ruhusa ya Mmiliki au Msaidizi pekee inahitajika.' });
      return;
    }
    const feedUrl = typeof req.body?.feedUrl === 'string' ? req.body.feedUrl.trim().slice(0, 500) : '';
    const transportHint =
      req.body?.transport === 'rss' ||
      req.body?.transport === 'atom' ||
      req.body?.transport === 'wp_json' ||
      req.body?.transport === 'json_api'
        ? (req.body.transport as MNewsTransport)
        : undefined;
    const probe = await probeCustomMNewsEndpoint(feedUrl, transportHint);
    res.status(200).json({ ok: probe.reachable, ...probe });
  });

  app.post('/api/mnews/sources/sync', express.json({ limit: '128kb' }), async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req);
    const email = String(authUser?.email || '').trim().toLowerCase();
    if (!authUser || (email !== OWNER_ADMIN_EMAIL && email !== AI_NEWS_ASSISTANT_EMAIL)) {
      res.status(403).json({ ok: false, error: 'Ruhusa ya Mmiliki au Msaidizi pekee inahitajika.' });
      return;
    }

    const rawDisabled = Array.isArray(req.body?.disabledIds) ? req.body.disabledIds : [];
    const disabledIds: string[] = Array.from(
      new Set<string>(
        rawDisabled
          .map((id: unknown) => String(id || '').trim())
          .filter((id: string) => /^[a-zA-Z0-9_-]{2,80}$/.test(id))
      )
    ).slice(0, 120);

    const validRegions = new Set<MNewsRegion>(['tanzania', 'east_africa', 'africa', 'international', 'tech_ai']);
    const validContinents = new Set<MNewsContinent>(MNEWS_CONTINENTS);
    const validCategories = new Set<MNewsCategoryKey>([
      'tanzania',
      'magazeti',
      'education_tz',
      'tech',
      'politics',
      'economy',
      'money_psychology',
      'motivation',
      'sports_tz',
      'sports',
      'science',
      'world',
    ]);
    const validTransports = new Set<MNewsTransport>(['rss', 'atom', 'wp_json', 'json_api']);

    const rawCustom = Array.isArray(req.body?.customSources) ? req.body.customSources : [];
    const customSources: MNewsCustomSourceInput[] = [];
    for (const item of rawCustom) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const id = String(obj.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      const name = String(obj.name || '').trim().slice(0, 80);
      const feedUrl = String(obj.feedUrl || '').trim().slice(0, 500);
      const siteUrl = String(obj.siteUrl || feedUrl).trim().slice(0, 500);
      if (!id || !name || !isSafePublicHttpUrl(feedUrl)) continue;
      const region = validRegions.has(obj.region as MNewsRegion)
        ? (obj.region as MNewsRegion)
        : 'international';
      const continent = validContinents.has(obj.continent as MNewsContinent)
        ? (obj.continent as MNewsContinent)
        : 'Afrika';
      const defaultCategory = validCategories.has(obj.defaultCategory as MNewsCategoryKey)
        ? (obj.defaultCategory as MNewsCategoryKey)
        : 'world';
      const transport = validTransports.has(obj.transport as MNewsTransport)
        ? (obj.transport as MNewsTransport)
        : 'rss';
      customSources.push({
        id,
        name,
        siteUrl: isSafePublicHttpUrl(siteUrl) ? siteUrl : feedUrl,
        feedUrl,
        region,
        continent,
        country: String(obj.country || continent).trim().slice(0, 60) || continent,
        defaultCategory,
        transport,
        language: obj.language === 'sw' || obj.language === 'fr' ? obj.language : 'en',
        enabled: obj.enabled !== false,
      });
      if (customSources.length >= 80) break;
    }

    activeMNewsConfig = {
      disabledIds,
      customSources,
      updatedAt: new Date().toISOString(),
    };
    writeStoredMNewsConfig(activeMNewsConfig);
    dailyBriefCache = null;

    if (req.body?.refresh === true) {
      try {
        await ensureDailyBriefCache(true);
      } catch {
        // non-fatal
      }
    }

    res.status(200).json({ ok: true, ...buildMNewsSourcesOverviewPayload() });
  });

  app.post('/api/mnews/sources/refresh', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req);
    const email = String(authUser?.email || '').trim().toLowerCase();
    if (!authUser || (email !== OWNER_ADMIN_EMAIL && email !== AI_NEWS_ASSISTANT_EMAIL)) {
      res.status(403).json({ ok: false, error: 'Ruhusa ya Mmiliki au Msaidizi pekee inahitajika.' });
      return;
    }
    try {
      await ensureDailyBriefCache(true);
    } catch {
      // return telemetry
    }
    res.status(200).json({ ok: true, ...buildMNewsSourcesOverviewPayload() });
  });

  app.use(express.json({ limit: '64kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  // --- Server-Side Web Push Engine (background WhatsApp-style notifications + numeric icon badges) ---
  const pushStoreDir = path.join(__dirname, PUSH_STORE_DIR_NAME);
  const vapidFilePath = path.join(pushStoreDir, 'vapid-keys.json');
  const subscriptionsFilePath = path.join(pushStoreDir, 'subscriptions.json');

  interface StoredWebPushSubscription {
    endpoint: string;
    expirationTime?: number | null;
    keys: { p256dh: string; auth: string };
    platform: string;
    isStandalone: boolean;
    enabled: boolean;
    updatedAt: number;
  }

  interface UserPushRecord {
    unreadCount: number;
    subscriptions: StoredWebPushSubscription[];
    updatedAt: number;
  }

  interface PushStoreData {
    users: Record<string, UserPushRecord>;
    recentEvents: Record<string, number>;
  }

  function ensurePushStoreDir(): void {
    try {
      if (!fs.existsSync(pushStoreDir)) {
        fs.mkdirSync(pushStoreDir, { recursive: true, mode: 0o700 });
      }
    } catch {
      // Ignore mkdir errors if filesystem is read-only
    }
  }

  function initWebPushVapid(): { publicKey: string; privateKey: string; subject: string } | null {
    const envPublic = String(process.env.WEB_PUSH_VAPID_PUBLIC_KEY || '').trim();
    const envPrivate = String(process.env.WEB_PUSH_VAPID_PRIVATE_KEY || '').trim();
    const rawSubject = String(process.env.WEB_PUSH_SUBJECT || `mailto:${OWNER_ADMIN_EMAIL}`).trim();
    const subject =
      rawSubject.startsWith('mailto:') || rawSubject.startsWith('https://')
        ? rawSubject
        : `mailto:${OWNER_ADMIN_EMAIL}`;

    if (envPublic && envPrivate) {
      try {
        webpush.setVapidDetails(subject, envPublic, envPrivate);
        return { publicKey: envPublic, privateKey: envPrivate, subject };
      } catch (err) {
        console.warn('Invalid env VAPID keys, falling back to generated VAPID keys:', err);
      }
    }

    try {
      ensurePushStoreDir();
      if (fs.existsSync(vapidFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(vapidFilePath, 'utf8')) as {
          publicKey?: string;
          privateKey?: string;
        };
        if (parsed.publicKey && parsed.privateKey) {
          webpush.setVapidDetails(subject, parsed.publicKey, parsed.privateKey);
          return { publicKey: parsed.publicKey, privateKey: parsed.privateKey, subject };
        }
      }
      const generated = webpush.generateVAPIDKeys();
      webpush.setVapidDetails(subject, generated.publicKey, generated.privateKey);
      fs.writeFileSync(
        vapidFilePath,
        JSON.stringify({ publicKey: generated.publicKey, privateKey: generated.privateKey }),
        { encoding: 'utf8', mode: 0o600 }
      );
      return { publicKey: generated.publicKey, privateKey: generated.privateKey, subject };
    } catch (err) {
      console.warn('Web Push VAPID initialization skipped:', err);
      return null;
    }
  }

  const vapidConfig = initWebPushVapid();

  function loadPushStore(): PushStoreData {
    try {
      if (fs.existsSync(subscriptionsFilePath)) {
        const parsed = JSON.parse(fs.readFileSync(subscriptionsFilePath, 'utf8')) as Partial<PushStoreData>;
        return {
          users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
          recentEvents:
            parsed.recentEvents && typeof parsed.recentEvents === 'object' ? parsed.recentEvents : {},
        };
      }
    } catch {
      // Fallback to empty store
    }
    return { users: {}, recentEvents: {} };
  }

  const pushStore: PushStoreData = loadPushStore();
  let pushSaveTimer: ReturnType<typeof setTimeout> | null = null;

  function scheduleSavePushStore(): void {
    if (pushSaveTimer) return;
    pushSaveTimer = setTimeout(() => {
      pushSaveTimer = null;
      try {
        ensurePushStoreDir();
        const now = Date.now();
        const prunedEvents: Record<string, number> = {};
        const entries = Object.entries(pushStore.recentEvents)
          .filter(([, ts]) => now - ts < 6 * 60 * 60 * 1000)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 600);
        for (const [k, v] of entries) prunedEvents[k] = v;
        pushStore.recentEvents = prunedEvents;
        fs.writeFileSync(subscriptionsFilePath, JSON.stringify(pushStore), {
          encoding: 'utf8',
          mode: 0o600,
        });
      } catch {
        // Non-fatal in read-only runtimes; in-memory map still works
      }
    }, 300);
  }

  function isSafePushEndpointUrl(rawEndpoint: string): boolean {
    try {
      const parsed = new URL(rawEndpoint);
      if (parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (
        !host ||
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.endsWith('.local') ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  function sanitizeRelativeAppUrl(rawUrl: unknown): string {
    if (typeof rawUrl !== 'string') return '/';
    const trimmed = rawUrl.trim();
    if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
    return trimmed.slice(0, 280);
  }

  function sanitizeSafeImageUrl(rawUrl: unknown): string | undefined {
    if (typeof rawUrl !== 'string') return undefined;
    const trimmed = rawUrl.trim();
    if (!trimmed) return undefined;
    if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed.slice(0, 320);
    if (trimmed.startsWith('https://')) return trimmed.slice(0, 500);
    return undefined;
  }

  interface VerifiedFirebaseUser {
    localId: string;
    email?: string;
    emailVerified?: boolean;
  }

  async function verifyFirebaseIdToken(req: Request): Promise<VerifiedFirebaseUser | null> {
    const authHeader = String(req.headers.authorization || '');
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    const idToken = match ? match[1].trim() : '';
    if (!idToken || !firebaseCfg?.apiKey) return null;

    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
          firebaseCfg.apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!lookupRes.ok) return null;
      const lookupData = (await lookupRes.json()) as {
        users?: VerifiedFirebaseUser[];
      };
      const authUser = Array.isArray(lookupData.users) ? lookupData.users[0] : undefined;
      if (!authUser?.localId) return null;
      return authUser;
    } catch {
      return null;
    }
  }

  const pushDispatchRateByUid = new Map<string, number[]>();

  app.get('/api/push/vapid-public-key', (_req, res) => {
    if (!vapidConfig) {
      res.status(200).json({ available: false, publicKey: null });
      return;
    }
    res.status(200).json({ available: true, publicKey: vapidConfig.publicKey });
  });

  app.post('/api/push/subscribe', async (req, res) => {
    if (!vapidConfig) {
      res.status(503).json({ ok: false, error: 'Web Push unavailable' });
      return;
    }
    const authUser = await verifyFirebaseIdToken(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const sub =
      body.subscription && typeof body.subscription === 'object'
        ? (body.subscription as Record<string, unknown>)
        : {};
    const endpoint = typeof sub.endpoint === 'string' ? sub.endpoint.trim() : '';
    const keys =
      sub.keys && typeof sub.keys === 'object'
        ? (sub.keys as Record<string, unknown>)
        : {};
    const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
    const authKey = typeof keys.auth === 'string' ? keys.auth.trim() : '';

    if (!endpoint || !isSafePushEndpointUrl(endpoint) || !p256dh || !authKey) {
      res.status(400).json({ ok: false, error: 'Invalid push subscription' });
      return;
    }

    const platform =
      typeof body.platform === 'string' ? body.platform.trim().slice(0, 32) : 'web';
    const isStandalone = Boolean(body.isStandalone);
    const enabled = body.enabled !== false;
    const now = Date.now();

    const uid = authUser.localId;
    // Remove this exact browser endpoint from any previous UID on the same device
    for (const [existingUid, rec] of Object.entries(pushStore.users)) {
      if (existingUid !== uid && Array.isArray(rec.subscriptions)) {
        rec.subscriptions = rec.subscriptions.filter((s) => s.endpoint !== endpoint);
      }
    }

    const userRec: UserPushRecord = pushStore.users[uid] || {
      unreadCount: 0,
      subscriptions: [],
      updatedAt: now,
    };
    const nextSub: StoredWebPushSubscription = {
      endpoint,
      expirationTime: typeof sub.expirationTime === 'number' ? sub.expirationTime : null,
      keys: { p256dh, auth: authKey },
      platform,
      isStandalone,
      enabled,
      updatedAt: now,
    };
    userRec.subscriptions = [
      nextSub,
      ...userRec.subscriptions.filter((s) => s.endpoint !== endpoint),
    ].slice(0, 10);
    userRec.updatedAt = now;
    pushStore.users[uid] = userRec;
    scheduleSavePushStore();

    res.status(200).json({ ok: true, unreadCount: userRec.unreadCount });
  });

  app.post('/api/push/unsubscribe', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const userRec = pushStore.users[authUser.localId];
    if (userRec) {
      if (endpoint) {
        userRec.subscriptions = userRec.subscriptions.filter((s) => s.endpoint !== endpoint);
      } else {
        userRec.subscriptions = [];
      }
      userRec.updatedAt = Date.now();
      scheduleSavePushStore();
    }
    res.status(200).json({ ok: true });
  });

  app.post('/api/push/badge-sync', async (req, res) => {
    const authUser = await verifyFirebaseIdToken(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const rawCount = Number(body.unreadCount ?? 0);
    const count = Number.isFinite(rawCount) ? Math.max(0, Math.min(999, Math.round(rawCount))) : 0;
    const uid = authUser.localId;
    const userRec = pushStore.users[uid] || {
      unreadCount: 0,
      subscriptions: [],
      updatedAt: Date.now(),
    };
    userRec.unreadCount = count;
    userRec.updatedAt = Date.now();
    pushStore.users[uid] = userRec;
    scheduleSavePushStore();
    res.status(200).json({ ok: true, unreadCount: count });
  });

  app.post('/api/push/dispatch', async (req, res) => {
    if (!vapidConfig) {
      res.status(200).json({ ok: true, sent: 0, reason: 'vapid-unavailable' });
      return;
    }
    const authUser = await verifyFirebaseIdToken(req);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }

    const senderUid = authUser.localId;
    const now = Date.now();
    const recentTimestamps = (pushDispatchRateByUid.get(senderUid) || []).filter(
      (ts) => now - ts < 60_000
    );
    if (recentTimestamps.length >= 45) {
      res.status(429).json({ ok: false, error: 'Rate limit exceeded' });
      return;
    }
    recentTimestamps.push(now);
    pushDispatchRateByUid.set(senderUid, recentTimestamps);

    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const eventId =
      typeof body.eventId === 'string' && /^[a-zA-Z0-9_:.-]{3,128}$/.test(body.eventId.trim())
        ? body.eventId.trim()
        : '';
    if (!eventId) {
      res.status(400).json({ ok: false, error: 'Invalid eventId' });
      return;
    }
    if (pushStore.recentEvents[eventId]) {
      res.status(200).json({ ok: true, sent: 0, deduplicated: true });
      return;
    }
    pushStore.recentEvents[eventId] = now;

    const scope = body.scope === 'broadcast' ? 'broadcast' : 'users';
    const targetUids: string[] = [];

    if (scope === 'broadcast') {
      for (const [uid, rec] of Object.entries(pushStore.users)) {
        if (uid !== senderUid && rec.subscriptions.some((s) => s.enabled)) {
          targetUids.push(uid);
        }
      }
    } else if (Array.isArray(body.recipientIds)) {
      const seen = new Set<string>();
      for (const rawId of body.recipientIds) {
        if (
          typeof rawId === 'string' &&
          /^[a-zA-Z0-9_-]{1,128}$/.test(rawId) &&
          rawId !== senderUid &&
          !seen.has(rawId)
        ) {
          seen.add(rawId);
          targetUids.push(rawId);
          if (targetUids.length >= 50) break;
        }
      }
    }

    const title =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim().slice(0, 120)
        : 'Malosha Forums';
    const messageBody =
      typeof body.body === 'string' && body.body.trim()
        ? body.body.trim().slice(0, 220)
        : 'Una taarifa mpya kwenye Malosha Forums.';
    const targetUrl = sanitizeRelativeAppUrl(body.url);
    const tag =
      typeof body.tag === 'string' && body.tag.trim()
        ? body.tag.trim().replace(/[^a-zA-Z0-9_:-]/g, '').slice(0, 64)
        : 'malosha-push';
    const topicId =
      typeof body.topicId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.topicId.trim())
        ? body.topicId.trim()
        : undefined;
    const pollId =
      typeof body.pollId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.pollId.trim())
        ? body.pollId.trim()
        : undefined;
    const chatId =
      typeof body.chatId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.chatId.trim())
        ? body.chatId.trim()
        : undefined;
    const videoId =
      typeof body.videoId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.videoId.trim())
        ? body.videoId.trim()
        : undefined;
    const tab =
      typeof body.tab === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(body.tab.trim())
        ? body.tab.trim()
        : undefined;
    const view =
      typeof body.view === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(body.view.trim())
        ? body.view.trim()
        : undefined;
    const image = sanitizeSafeImageUrl(body.image);

    let sentCount = 0;
    const deliverTasks: Promise<void>[] = [];

    for (const targetUid of targetUids) {
      const rec = pushStore.users[targetUid];
      if (!rec) continue;
      rec.unreadCount = Math.max(1, Math.min(999, (rec.unreadCount || 0) + 1));
      rec.updatedAt = now;
      const badgeCount = rec.unreadCount;

      const activeSubs = rec.subscriptions.filter((s) => s.enabled);
      if (activeSubs.length === 0) continue;

      const payloadJson = JSON.stringify({
        notification: {
          title,
          body: messageBody,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag,
          ...(image ? { image } : {}),
        },
        data: {
          eventId,
          messageId: eventId,
          title,
          body: messageBody,
          url: targetUrl,
          tag,
          badgeCount: String(badgeCount),
          timestampMs: String(now),
          ...(topicId ? { topicId } : {}),
          ...(pollId ? { pollId } : {}),
          ...(chatId ? { chatId } : {}),
          ...(videoId ? { videoId } : {}),
          ...(tab ? { tab } : {}),
          ...(view ? { view } : {}),
          ...(image ? { image } : {}),
        },
      });

      for (const sub of activeSubs) {
        deliverTasks.push(
          webpush
            .sendNotification(
              {
                endpoint: sub.endpoint,
                expirationTime: sub.expirationTime ?? null,
                keys: sub.keys,
              },
              payloadJson,
              {
                TTL: 86400,
                urgency: 'high',
                topic: tag.slice(0, 32),
              }
            )
            .then(() => {
              sentCount += 1;
            })
            .catch((err: unknown) => {
              const statusCode =
                typeof err === 'object' && err !== null && 'statusCode' in err
                  ? Number((err as { statusCode?: unknown }).statusCode)
                  : 0;
              if (statusCode === 404 || statusCode === 410) {
                rec.subscriptions = rec.subscriptions.filter((s) => s.endpoint !== sub.endpoint);
              }
            })
        );
      }
    }

    if (deliverTasks.length > 0) {
      await Promise.allSettled(deliverTasks);
    }
    scheduleSavePushStore();

    res.status(200).json({ ok: true, sent: sentCount, targets: targetUids.length });
  });

  app.post('/api/platform-lock-email', async (req, res) => {
    try {
      const authUser = await verifyFirebaseIdToken(req);
      if (!authUser) {
        res.status(401).json({ ok: false, error: 'Unauthorized' });
        return;
      }

      if (
        String(authUser.email || '').toLowerCase() !== OWNER_ADMIN_EMAIL ||
        authUser.emailVerified !== true
      ) {
        res.status(403).json({ ok: false, error: 'Owner account required' });
        return;
      }

      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
        string,
        unknown
      >;
      const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 1000) : '';
      const unlockToken =
        typeof body.unlockToken === 'string' ? body.unlockToken.trim() : '';

      if (!reason || !/^[a-f0-9-]{16,128}$/i.test(unlockToken)) {
        res.status(400).json({ ok: false, error: 'Invalid reason or unlock token' });
        return;
      }

      let safeOrigin = getRequestOrigin(req);
      if (typeof body.origin === 'string' && body.origin.trim()) {
        try {
          const parsedOrigin = new URL(body.origin.trim());
          if (parsedOrigin.protocol === 'https:' || parsedOrigin.protocol === 'http:') {
            safeOrigin = parsedOrigin.origin;
          }
        } catch {
          // Keep request origin fallback
        }
      }

      const unlockUrl = `${safeOrigin}/?unlock_platform=${encodeURIComponent(unlockToken)}`;
      const lockedAtLabel = new Date().toLocaleString('en-GB', {
        timeZone: 'Africa/Dar_es_Salaam',
        dateStyle: 'medium',
        timeStyle: 'short',
      });

      const subject = 'Malosha Forums: Jukwaa Limefungwa — Kiungo cha Kufungua';
      const textBody = [
        'Habari Mmiliki wa Malosha Forums,',
        '',
        'Jukwaa lote la Malosha Forums limefungwa kwa watumiaji wote.',
        `Muda: ${lockedAtLabel} (EAT)`,
        `Sababu uliyoweka: ${reason}`,
        '',
        'Bofya kiungo hiki kufungua jukwaa liendelee kufanya kazi tena:',
        unlockUrl,
        '',
        'Kwa usalama wako, uthibitisho wa akaunti ya mmiliki (mifumomaster@gmail.com) utatumika unapofungua.',
      ].join('\n');

      const htmlBody = `
        <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;color:#0f172a;">
          <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;">
            <div style="display:inline-block;background:#fef2f2;color:#b91c1c;border:1px solid #fecaca;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:700;">
              MALOSHA FORUMS · PLATFORM LOCK
            </div>
            <h1 style="margin:14px 0 8px;font-size:20px;color:#0e2640;">Jukwaa Lote Limefungwa</h1>
            <p style="margin:0 0 12px;font-size:14px;line-height:1.5;color:#334155;">
              Ulifunga jukwaa lote la Malosha Forums tarehe <strong>${escapeHtml(lockedAtLabel)} (EAT)</strong>. Hakuna mtumiaji asiye mmiliki anayeweza kulitumia kwa sasa.
            </p>
            <div style="background:#f1f5f9;border-left:4px solid #b91c1c;border-radius:8px;padding:12px 14px;margin:14px 0;">
              <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:4px;">Sababu ya Kufunga</div>
              <div style="font-size:14px;color:#0f172a;white-space:pre-wrap;">${escapeHtml(reason)}</div>
            </div>
            <p style="margin:18px 0 10px;font-size:14px;color:#334155;">
              Ukiwa tayari kulifungua jukwaa liendelee kufanya kazi, bonyeza kitufe hapa chini:
            </p>
            <a href="${escapeHtml(unlockUrl)}" style="display:inline-block;background:#0e2640;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 20px;border-radius:10px;">
              Fungua Jukwaa Sasa
            </a>
            <p style="margin:16px 0 0;font-size:12px;color:#64748b;word-break:break-all;">
              Au nakili kiungo hiki: ${escapeHtml(unlockUrl)}
            </p>
          </div>
        </div>
      `;

      const mailtoUrl = `mailto:${OWNER_ADMIN_EMAIL}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(textBody)}`;

      const resendApiKey = String(process.env.RESEND_API_KEY || '').trim();
      const smtpHost = String(process.env.SMTP_HOST || '').trim();
      const smtpUser = String(process.env.SMTP_USER || '').trim();
      const smtpPass = String(process.env.SMTP_PASS || '').trim();
      const gmailUser = String(process.env.GMAIL_USER || '').trim();
      const gmailPass = String(process.env.GMAIL_APP_PASSWORD || '').trim();
      const emailFrom =
        String(process.env.EMAIL_FROM || '').trim() ||
        gmailUser ||
        smtpUser ||
        'Malosha Forums <onboarding@resend.dev>';

      if (resendApiKey) {
        try {
          const resendRes = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: emailFrom,
              to: [OWNER_ADMIN_EMAIL],
              subject,
              text: textBody,
              html: htmlBody,
            }),
            signal: AbortSignal.timeout(10000),
          });
          if (resendRes.ok) {
            res.status(200).json({
              ok: true,
              sent: true,
              configured: true,
              provider: 'resend',
              recipient: OWNER_ADMIN_EMAIL,
              mailtoUrl,
              unlockUrl,
            });
            return;
          }
          const errText = await resendRes.text().catch(() => '');
          res.status(200).json({
            ok: true,
            sent: false,
            configured: true,
            provider: 'resend',
            recipient: OWNER_ADMIN_EMAIL,
            mailtoUrl,
            unlockUrl,
            errorDetail: `Resend HTTP ${resendRes.status}: ${errText.slice(0, 160)}`,
          });
          return;
        } catch (err) {
          res.status(200).json({
            ok: true,
            sent: false,
            configured: true,
            provider: 'resend',
            recipient: OWNER_ADMIN_EMAIL,
            mailtoUrl,
            unlockUrl,
            errorDetail: err instanceof Error ? err.message : 'Resend request failed',
          });
          return;
        }
      }

      if ((smtpHost && smtpUser && smtpPass) || (gmailUser && gmailPass)) {
        try {
          const transporter =
            smtpHost && smtpUser && smtpPass
              ? nodemailer.createTransport({
                  host: smtpHost,
                  port: Number(process.env.SMTP_PORT || 587),
                  secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
                  auth: { user: smtpUser, pass: smtpPass },
                })
              : nodemailer.createTransport({
                  service: 'gmail',
                  auth: { user: gmailUser, pass: gmailPass },
                });

          await transporter.sendMail({
            from: emailFrom,
            to: OWNER_ADMIN_EMAIL,
            subject,
            text: textBody,
            html: htmlBody,
          });

          res.status(200).json({
            ok: true,
            sent: true,
            configured: true,
            provider: smtpHost ? 'smtp' : 'gmail',
            recipient: OWNER_ADMIN_EMAIL,
            mailtoUrl,
            unlockUrl,
          });
          return;
        } catch (err) {
          res.status(200).json({
            ok: true,
            sent: false,
            configured: true,
            provider: smtpHost ? 'smtp' : 'gmail',
            recipient: OWNER_ADMIN_EMAIL,
            mailtoUrl,
            unlockUrl,
            errorDetail: err instanceof Error ? err.message : 'SMTP delivery failed',
          });
          return;
        }
      }

      res.status(200).json({
        ok: true,
        sent: false,
        configured: false,
        recipient: OWNER_ADMIN_EMAIL,
        mailtoUrl,
        unlockUrl,
      });
    } catch {
      res.status(500).json({ ok: false, error: 'Failed to prepare unlock email' });
    }
  });

  app.get('/api/proxy-pdf', async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl || !rawUrl.startsWith('https://res.cloudinary.com/')) {
        res.status(400).json({ error: 'Invalid or disallowed attachment URL' });
        return;
      }
      const parsed = new URL(rawUrl);
      if (parsed.hostname !== 'res.cloudinary.com' || parsed.protocol !== 'https:') {
        res.status(400).json({ error: 'Invalid Cloudinary host' });
        return;
      }

      const upstream = await fetch(parsed.toString(), {
        method: 'GET',
        headers: {
          Accept: '*/*',
          'User-Agent': 'MaloshaForums/1.0',
        },
        signal: AbortSignal.timeout(15000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Upstream HTTP ${upstream.status}` });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      res
        .status(200)
        .set({
          'Content-Type': ct,
          'Cache-Control': 'public, max-age=3600',
        })
        .send(Buffer.from(arrayBuf));
    } catch {
      res.status(502).json({ error: 'Proxy fetch failed' });
    }
  });

  const isPrivateOrLocalHostname = (host: string): boolean => {
    const h = host.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!h) return true;
    if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
    if (h === '::1' || h === '0:0:0:0:0:0:0:1') return true;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(h)) return true;
    const m172 = /^172\.(\d{1,3})\./.exec(h);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
    return false;
  };

  const newsImageMemCache = new Map<
    string,
    { contentType: string; buf: Buffer; at: number }
  >();

  // Safe news image proxy so hotlink-protected publisher images always load crisply in Kijiweni
  app.get('/api/news-image-proxy', async (req, res) => {
    try {
      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!rawUrl || rawUrl.length > 2000) {
        res.status(400).json({ error: 'Missing image URL' });
        return;
      }
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).json({ error: 'Unsupported protocol' });
        return;
      }
      if (isPrivateOrLocalHostname(parsed.hostname)) {
        res.status(403).json({ error: 'Blocked host' });
        return;
      }

      const cacheKey = parsed.toString();
      const memCached = newsImageMemCache.get(cacheKey);
      if (memCached && Date.now() - memCached.at < 45 * 60 * 1000) {
        res
          .status(200)
          .set({
            'Content-Type': memCached.contentType,
            'Cache-Control': 'public, max-age=86400',
            'Access-Control-Allow-Origin': '*',
            'X-Content-Type-Options': 'nosniff',
          })
          .send(memCached.buf);
        return;
      }

      const fetchUpstreamImage = (includeReferer: boolean) =>
        fetch(cacheKey, {
          method: 'GET',
          redirect: 'follow',
          headers: {
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            'User-Agent':
              'Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
            ...(includeReferer ? { Referer: `${parsed.protocol}//${parsed.host}/` } : {}),
          },
          signal: AbortSignal.timeout(4500),
        });

      let upstream = await fetchUpstreamImage(true);
      if (upstream.status === 401 || upstream.status === 403) {
        upstream = await fetchUpstreamImage(false);
      }

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Upstream HTTP ${upstream.status}` });
        return;
      }

      const ct = (upstream.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('svg') || ct.includes('text/html') || ct.includes('application/json')) {
        res.status(415).json({ error: 'Upstream resource is not a raster image' });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (!arrayBuf || arrayBuf.byteLength === 0 || arrayBuf.byteLength > 8 * 1024 * 1024) {
        res.status(413).json({ error: 'Image empty or exceeds 8MB limit' });
        return;
      }

      const buf = Buffer.from(arrayBuf);
      const detectRasterMime = (b: Buffer): string => {
        if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
        if (b.length >= 4 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
        if (b.length >= 4 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return 'image/gif';
        if (
          b.length >= 12 &&
          b.toString('ascii', 0, 4) === 'RIFF' &&
          b.toString('ascii', 8, 12) === 'WEBP'
        ) {
          return 'image/webp';
        }
        return '';
      };

      const sniffedMime = detectRasterMime(buf);
      if (!ct.startsWith('image/') && !sniffedMime) {
        res.status(415).json({ error: 'Upstream resource is not a raster image' });
        return;
      }

      const cleanCt = sniffedMime || ct.split(';')[0] || 'image/jpeg';
      if (buf.byteLength <= 2 * 1024 * 1024) {
        if (newsImageMemCache.size >= 80) {
          const oldestKey = newsImageMemCache.keys().next().value;
          if (oldestKey) newsImageMemCache.delete(oldestKey);
        }
        newsImageMemCache.set(cacheKey, { contentType: cleanCt, buf, at: Date.now() });
      }

      res
        .status(200)
        .set({
          'Content-Type': cleanCt,
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*',
          'X-Content-Type-Options': 'nosniff',
        })
        .send(buf);
    } catch {
      res.status(502).json({ error: 'Failed to proxy news image' });
    }
  });

  const extractCloudinaryAssetInfo = (
    rawUrl: string
  ): { cloudName: string; resourceType: 'image' | 'video' | 'raw'; publicId: string } | null => {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.hostname !== 'res.cloudinary.com') return null;
      const parts = parsed.pathname.split('/').filter(Boolean);
      // Format: /<cloud_name>/<resource_type>/upload/[transforms/][v1234/]<public_id>.<ext>
      if (parts.length < 4) return null;
      const cloudName = parts[0];
      const resourceType =
        parts[1] === 'video' ? 'video' : parts[1] === 'raw' ? 'raw' : 'image';
      if (parts[2] !== 'upload') return null;
      const tailParts = parts.slice(3);
      while (
        tailParts.length > 1 &&
        (/^[a-z]{1,3}_[^/]+(?:,[a-z]{1,3}_[^/]+)*$/i.test(tailParts[0]) ||
          tailParts[0].startsWith('f_') ||
          tailParts[0].startsWith('q_') ||
          tailParts[0].startsWith('w_') ||
          tailParts[0].startsWith('c_') ||
          tailParts[0].startsWith('l_'))
      ) {
        tailParts.shift();
      }
      if (tailParts.length > 1 && /^v\d+$/.test(tailParts[0])) {
        tailParts.shift();
      }
      const joined = tailParts.join('/');
      const publicId = resourceType === 'raw' ? joined : joined.replace(/\.[^.\/]+$/, '');
      if (!cloudName || !publicId) return null;
      return { cloudName, resourceType, publicId };
    } catch {
      return null;
    }
  };

  // Signed server-side Cloudinary deletion when 00:30 AM EAT Kijiweni purge runs
  app.post('/api/cloudinary/cleanup', express.json({ limit: '150kb' }), async (req, res) => {
    try {
      const authUser = await verifyFirebaseIdToken(req);
      const email = String(authUser?.email || '').toLowerCase();
      if (
        !authUser ||
        authUser.emailVerified !== true ||
        (email !== OWNER_ADMIN_EMAIL && email !== AI_NEWS_ASSISTANT_EMAIL)
      ) {
        res.status(403).json({ ok: false, error: 'Forbidden' });
        return;
      }

      const rawUrls = Array.isArray(req.body?.urls)
        ? (req.body.urls as unknown[]).filter((u): u is string => typeof u === 'string').slice(0, 120)
        : [];
      if (rawUrls.length === 0) {
        res.status(200).json({ ok: true, configured: true, deleted: 0 });
        return;
      }

      const apiKey = String(process.env.CLOUDINARY_API_KEY || '').trim();
      const apiSecret = String(process.env.CLOUDINARY_API_SECRET || '').trim();
      const defaultCloudName = String(
        process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME || 'axnd2qj1'
      ).trim();

      if (!apiKey || !apiSecret) {
        res.status(200).json({ ok: true, configured: false, deleted: 0, requested: rawUrls.length });
        return;
      }

      const seenPublicIds = new Set<string>();
      let deleted = 0;

      for (const rawUrl of rawUrls) {
        const asset = extractCloudinaryAssetInfo(rawUrl);
        if (!asset) continue;
        const cloud = asset.cloudName || defaultCloudName;
        const dedupKey = `${cloud}:${asset.resourceType}:${asset.publicId}`;
        if (seenPublicIds.has(dedupKey)) continue;
        seenPublicIds.add(dedupKey);

        const timestamp = Math.floor(Date.now() / 1000);
        const toSign = `invalidate=true&public_id=${asset.publicId}&timestamp=${timestamp}${apiSecret}`;
        const signature = crypto.createHash('sha1').update(toSign).digest('hex');
        const form = new URLSearchParams();
        form.set('public_id', asset.publicId);
        form.set('invalidate', 'true');
        form.set('timestamp', String(timestamp));
        form.set('api_key', apiKey);
        form.set('signature', signature);

        try {
          const destroyRes = await fetch(
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/${asset.resourceType}/destroy`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: form.toString(),
              signal: AbortSignal.timeout(8000),
            }
          );
          if (destroyRes.ok) {
            const payload = (await destroyRes.json().catch(() => ({}))) as { result?: string };
            if (payload.result === 'ok' || payload.result === 'not found') {
              deleted += 1;
            }
          }
        } catch {
          // Best-effort per asset
        }
      }

      res.status(200).json({ ok: true, configured: true, deleted, requested: seenPublicIds.size });
    } catch {
      res.status(500).json({ ok: false, error: 'Cloudinary cleanup failed' });
    }
  });

  if (!IS_PRODUCTION && vite) {
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }));
  }

  app.use(async (req, res, next) => {
    if (req.method !== 'GET' || req.path.includes('.')) {
      next();
      return;
    }
    const queryTopicId =
      typeof req.query.m === 'string' && req.query.m.trim()
        ? req.query.m.trim()
        : typeof req.query.mada === 'string' && req.query.mada.trim()
          ? req.query.mada.trim()
          : null;
    await renderHtmlWithSocialMeta(req, res, queryTopicId);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Malosha Forums server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
