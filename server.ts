import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ViteDevServer } from 'vite';
import nodemailer from 'nodemailer';
import * as webpush from 'web-push';

const OWNER_ADMIN_EMAIL = 'mifumomaster@gmail.com';
const PUSH_STORE_DIR_NAME = '.malosha-push';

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
      res.status(502).json({
        status: 'offline',
        error: 'Imeshindikana kuwasiliana na huduma ya Malosha AI kwa sasa.',
      });
    }
  });

  app.post('/api/malosha-ai', express.json({ limit: '6mb' }), async (req, res) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'MaloshaForums/1.0',
    };
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.trim()) {
      headers.Authorization = authHeader.trim();
    }
    const serializedBody = JSON.stringify(req.body ?? {});

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const upstream = await fetch(`${MALOSHA_AI_WORKER_URL}/`, {
          method: 'POST',
          headers,
          body: serializedBody,
          signal: AbortSignal.timeout(26000),
        });
        const ct = upstream.headers.get('content-type') || 'application/json; charset=utf-8';
        if ((upstream.status === 502 || upstream.status === 503 || upstream.status === 504) && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 200));
          continue;
        }
        if (ct.toLowerCase().includes('text/event-stream') && upstream.body) {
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
        res.status(upstream.status).set('Content-Type', ct).send(text);
        return;
      } catch (err) {
        if (attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 200));
          continue;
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

  // --- M-Ai Daily Tech & World News Briefing (cached 15 min) ---
  interface DailyNewsItem {
    id: string;
    title: string;
    summary: string;
    link: string;
    source: string;
    category: 'tech' | 'world';
    publishedAt: string;
    imageUrl?: string;
  }

  let dailyBriefCache: {
    expiresAt: number;
    updatedAt: string;
    tech: DailyNewsItem[];
    world: DailyNewsItem[];
  } | null = null;

  const decodeXmlEntities = (str: string): string =>
    str
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const extractTag = (block: string, tag: string): string => {
    const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
    return match ? decodeXmlEntities(match[1]) : '';
  };

  const extractLink = (block: string): string => {
    const rssLink = extractTag(block, 'link');
    if (rssLink && /^https?:\/\//i.test(rssLink)) return rssLink;
    const atomHref = block.match(/<link[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>/i);
    return atomHref ? atomHref[1] : '';
  };

  const sanitizeNewsImageUrl = (raw?: string): string | undefined => {
    const clean = (raw || '').trim().replace(/&amp;/g, '&');
    if (!clean || !/^https?:\/\//i.test(clean)) return undefined;
    const lower = clean.toLowerCase();
    if (
      lower.includes('doubleclick') ||
      lower.includes('feedburner') ||
      lower.includes('gravatar.com') ||
      lower.includes('pixel') ||
      lower.includes('1x1') ||
      lower.endsWith('.svg') ||
      lower.includes('favicon')
    ) {
      return undefined;
    }
    if (lower.includes('ichef.bbci.co.uk/news/')) {
      return clean.replace(/\/news\/\d+\//i, '/news/800/');
    }
    return clean;
  };

  const extractImageUrl = (block: string): string | undefined => {
    const mediaTag = block.match(/<media:(?:content|thumbnail)[^>]+url=["'](https?:\/\/[^"']+)["']/i);
    const encTag = block.match(/<enclosure[^>]+url=["'](https?:\/\/[^"']+)["']/i);
    const imgInHtml = block.match(/&lt;img[^&]*src=["']?(https?:\/\/[^"'\s&]+)|<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    return (
      sanitizeNewsImageUrl(mediaTag?.[1]) ||
      sanitizeNewsImageUrl(encTag?.[1]) ||
      sanitizeNewsImageUrl(imgInHtml?.[1] || imgInHtml?.[2])
    );
  };

  const fetchRssFeed = async (
    url: string,
    source: string,
    category: 'tech' | 'world',
    limit = 6
  ): Promise<DailyNewsItem[]> => {
    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
          'User-Agent': 'MaloshaForums-MAi/1.0',
        },
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) return [];
      const xml = await resp.text();
      const blocks = [
        ...(xml.match(/<item\b[\s\S]*?<\/item>/gi) || []),
        ...(xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || []),
      ].slice(0, limit);

      return blocks
        .map((blk, idx) => {
          const title = extractTag(blk, 'title');
          const summaryRaw =
            extractTag(blk, 'description') ||
            extractTag(blk, 'summary') ||
            extractTag(blk, 'content');
          const summary = summaryRaw.length > 220 ? `${summaryRaw.slice(0, 217).trim()}…` : summaryRaw;
          const link = extractLink(blk);
          const pubRaw =
            extractTag(blk, 'pubDate') ||
            extractTag(blk, 'updated') ||
            extractTag(blk, 'published');
          const imageUrl = extractImageUrl(blk);
          return {
            id: `${category}-${source.toLowerCase().replace(/\s+/g, '-')}-${idx}-${link.slice(-14)}`,
            title,
            summary,
            link,
            source,
            category,
            publishedAt: pubRaw,
            ...(imageUrl ? { imageUrl } : {}),
          };
        })
        .filter((it) => Boolean(it.title && it.link));
    } catch {
      return [];
    }
  };

  app.get('/api/malosha-ai/daily-brief', async (req, res) => {
    const force = req.query.refresh === '1';
    if (!force && dailyBriefCache && Date.now() < dailyBriefCache.expiresAt) {
      res.status(200).json({
        updatedAt: dailyBriefCache.updatedAt,
        tech: dailyBriefCache.tech,
        world: dailyBriefCache.world,
      });
      return;
    }

    try {
      const [tc, verge, wired, bbcSw, bbcWorld, alJazeera] = await Promise.all([
        fetchRssFeed('https://techcrunch.com/feed/', 'TechCrunch', 'tech', 5),
        fetchRssFeed('https://www.theverge.com/rss/index.xml', 'The Verge', 'tech', 5),
        fetchRssFeed('https://www.wired.com/feed/rss', 'WIRED', 'tech', 4),
        fetchRssFeed('https://feeds.bbci.co.uk/swahili/rss.xml', 'BBC Swahili', 'world', 5),
        fetchRssFeed('https://feeds.bbci.co.uk/news/world/rss.xml', 'BBC World', 'world', 4),
        fetchRssFeed('https://www.aljazeera.com/xml/rss/all.xml', 'Al Jazeera', 'world', 4),
      ]);

      const parseBriefTime = (raw: string): number => {
        const ms = Date.parse(raw || '');
        return Number.isFinite(ms) ? ms : 0;
      };
      const sortNewestFirst = (items: DailyNewsItem[]): DailyNewsItem[] =>
        [...items].sort((a, b) => parseBriefTime(b.publishedAt) - parseBriefTime(a.publishedAt));

      const tech = sortNewestFirst([...verge, ...tc, ...wired]).slice(0, 14);
      const world = sortNewestFirst([...bbcSw, ...bbcWorld, ...alJazeera]).slice(0, 14);
      const updatedAt = new Date().toISOString();

      dailyBriefCache = {
        expiresAt: Date.now() + 15 * 60 * 1000,
        updatedAt,
        tech,
        world,
      };

      res.status(200).json({ updatedAt, tech, world });
    } catch {
      res.status(502).json({
        updatedAt: new Date().toISOString(),
        tech: [],
        world: [],
        error: 'Imeshindikana kupata habari za leo kwa sasa.',
      });
    }
  });

  // --- M-Ai Fast News Translation (English -> Swahili, cached in memory) ---
  const newsTranslateCache = new Map<string, { title: string; summary: string; at: number }>();

  const translateTextEnToSw = async (text: string): Promise<string> => {
    const clean = text.trim();
    if (!clean) return '';

    // 1. Primary: Google Translate lightweight public endpoint
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=sw&dt=t&q=${encodeURIComponent(clean)}`;
      const upstream = await fetch(url, {
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0 MaloshaForums/1.0' },
        signal: AbortSignal.timeout(7000),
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
      // Fall through to MyMemory fallback
    }

    // 2. Fallback: MyMemory public translation API
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean.slice(0, 480))}&langpair=en|sw`;
      const upstream = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(7000),
      });
      if (upstream.ok) {
        const data = (await upstream.json()) as {
          responseData?: { translatedText?: string };
        };
        const translated = data?.responseData?.translatedText?.trim();
        if (translated) return translated;
      }
    } catch {
      // Ignore and fall back
    }

    return clean;
  };

  app.post('/api/malosha-ai/translate', express.json({ limit: '100kb' }), async (req, res) => {
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 400) : '';
    const rawSummary =
      typeof req.body?.summary === 'string' ? req.body.summary.trim().slice(0, 1200) : '';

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
      if (title === rawTitle && summary === rawSummary) {
        res.status(502).json({ error: 'Imeshindikana kutafsiri kwa sasa.' });
        return;
      }
      if (newsTranslateCache.size > 300) {
        const firstKey = newsTranslateCache.keys().next().value;
        if (firstKey) newsTranslateCache.delete(firstKey);
      }
      newsTranslateCache.set(cacheKey, { title, summary, at: Date.now() });
      res.status(200).json({ title, summary });
    } catch {
      res.status(502).json({ error: 'Imeshindikana kutafsiri kwa sasa.' });
    }
  });

  // --- M-Ai Multi-Region Live News + Real Event Image Feed (for Kijiweni & Makala Auto-Publisher) ---
  interface AutopublishNewsItem {
    id: string;
    title: string;
    summary: string;
    link: string;
    source: string;
    region: 'tanzania' | 'africa' | 'world';
    beat: 'Habari' | 'Siasa' | 'Biashara' | 'Teknolojia' | 'Michezo' | 'Jamii';
    imageUrl: string;
    publishedAt: string;
  }

  let autoNewsCache: {
    expiresAt: number;
    updatedAt: string;
    items: AutopublishNewsItem[];
  } | null = null;

  const isProbableLogoOrTracker = (url: string): boolean => {
    const lower = url.toLowerCase();
    return (
      !lower.startsWith('https://') ||
      /\.(svg|ico)(\?|$)/i.test(lower) ||
      /(1x1|pixel|spacer|blank|favicon|sprite|apple-touch-icon|default[-_]?thumb|placeholder|bbci\.co\.uk\/news\/special\/|tw_fallback|brand[-_]?logo)/i.test(
        lower
      )
    );
  };

  const normalizeNewsImageUrl = (rawUrl: string): string => {
    let clean = rawUrl
      .trim()
      .replace(/&amp;/g, '&')
      .replace(/^http:\/\/(ichef\.bbci\.co\.uk|www\.bbc\.co\.uk|media\.cnn\.com|cdn\.)/i, 'https://$1');
    if (clean.startsWith('//')) clean = `https:${clean}`;
    if (clean.includes('ichef.bbci.co.uk/') && /\/news\/(?:144|240|320|480)\//i.test(clean)) {
      clean = clean.replace(/\/news\/(?:144|240|320|480)\//i, '/news/976/');
    }
    if (!clean.startsWith('https://') || clean.length > 1500) return '';
    return isProbableLogoOrTracker(clean) ? '' : clean;
  };

  const extractXmlImage = (block: string): string => {
    const patterns = [
      /<media:(?:content|thumbnail)[^>]+url=["'](https?:\/\/[^"']+|\/\/[^"']+)["'][^>]*>/gi,
      /<enclosure[^>]+url=["'](https?:\/\/[^"']+|\/\/[^"']+)["'][^>]*type=["']image\/[^"']+["'][^>]*>/gi,
      /<enclosure[^>]+type=["']image\/[^"']+["'][^>]*url=["'](https?:\/\/[^"']+|\/\/[^"']+)["'][^>]*>/gi,
      /<itunes:image[^>]+href=["'](https?:\/\/[^"']+|\/\/[^"']+)["'][^>]*>/gi,
      /<img[^>]+src=["'](https?:\/\/[^"']+|\/\/[^"']+)["'][^>]*>/gi,
    ];
    for (const pat of patterns) {
      pat.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pat.exec(block)) !== null) {
        const normalized = normalizeNewsImageUrl(match[1]);
        if (normalized) return normalized;
      }
    }
    return '';
  };

  const extractOgImageFromArticle = async (articleUrl: string): Promise<string> => {
    try {
      const resp = await fetch(articleUrl, {
        method: 'GET',
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
        },
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) return '';
      const html = (await resp.text()).slice(0, 120000);
      const metaPatterns = [
        /<meta[^>]+(?:property|name)=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image:secure_url["']/i,
        /<meta[^>]+(?:property|name)=["']og:image["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i,
        /<meta[^>]+(?:property|name)=["']twitter:image(?::src)?["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']twitter:image(?::src)?["']/i,
      ];
      for (const re of metaPatterns) {
        const m = html.match(re);
        if (m?.[1]) {
          const normalized = normalizeNewsImageUrl(m[1]);
          if (normalized) return normalized;
        }
      }
      return '';
    } catch {
      return '';
    }
  };

  const fetchRichRssFeed = async (
    url: string,
    source: string,
    region: AutopublishNewsItem['region'],
    beat: AutopublishNewsItem['beat'],
    limit = 6
  ): Promise<AutopublishNewsItem[]> => {
    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
          'User-Agent': 'MaloshaForums-MAi/1.0',
        },
        signal: AbortSignal.timeout(7500),
      });
      if (!resp.ok) return [];
      const xml = await resp.text();
      const blocks = [
        ...(xml.match(/<item\b[\s\S]*?<\/item>/gi) || []),
        ...(xml.match(/<entry\b[\s\S]*?<\/entry>/gi) || []),
      ].slice(0, limit);

      return blocks
        .map((blk, idx) => {
          let title = extractTag(blk, 'title');
          let resolvedSource = source;
          if (source.startsWith('Habari Tanzania') || source.startsWith('Mitandao TZ')) {
            const sep = title.lastIndexOf(' - ');
            if (sep > 16 && sep < title.length - 2) {
              const maybeSrc = title.slice(sep + 3).trim();
              const maybeHead = title.slice(0, sep).trim();
              if (maybeSrc.length >= 2 && maybeSrc.length <= 48 && maybeHead.length >= 10) {
                resolvedSource = maybeSrc;
                title = maybeHead;
              }
            }
          }
          const summaryRaw =
            extractTag(blk, 'content:encoded') ||
            extractTag(blk, 'description') ||
            extractTag(blk, 'summary') ||
            extractTag(blk, 'content');
          const summaryClean = summaryRaw.length > 420 ? `${summaryRaw.slice(0, 417).trim()}…` : summaryRaw;
          const summary = summaryClean.length >= 20 ? summaryClean : title;
          const link = extractLink(blk);
          const pubRaw =
            extractTag(blk, 'pubDate') ||
            extractTag(blk, 'dc:date') ||
            extractTag(blk, 'updated') ||
            extractTag(blk, 'published');
          const imageUrl = extractXmlImage(blk);
          return {
            id: `${region}-${beat.toLowerCase()}-${resolvedSource.toLowerCase().replace(/\s+/g, '-')}-${idx}`,
            title,
            summary,
            link,
            source: resolvedSource,
            region,
            beat,
            imageUrl,
            publishedAt: pubRaw,
          };
        })
        .filter((it) => Boolean(it.title && it.link && it.title.length >= 12));
    } catch {
      return [];
    }
  };

  app.get('/api/malosha-ai/news-feed', async (req, res) => {
    const force = req.query.refresh === '1';
    if (!force && autoNewsCache && Date.now() < autoNewsCache.expiresAt) {
      res.status(200).json({
        updatedAt: autoNewsCache.updatedAt,
        items: autoNewsCache.items,
      });
      return;
    }

    try {
      const feedSpecs: Array<{
        url: string;
        source: string;
        region: AutopublishNewsItem['region'];
        beat: AutopublishNewsItem['beat'];
        limit: number;
      }> = [
        // Tanzanian local TV, Press, Blogs & Trending Social Media first
        { url: 'https://www.itv.co.tz/rss.xml', source: 'ITV Tanzania', region: 'tanzania', beat: 'Habari', limit: 7 },
        { url: 'https://news.google.com/rss/search?q=Tanzania+(TBC+OR+ITV+OR+%22Star+TV%22+OR+%22Millard+Ayo%22+OR+Mwananchi+OR+HabariLeo+OR+Nipashe)&hl=sw&gl=TZ&ceid=TZ:sw', source: 'Habari Tanzania', region: 'tanzania', beat: 'Habari', limit: 8 },
        { url: 'https://habarileo.co.tz/feed/', source: 'HabariLeo', region: 'tanzania', beat: 'Siasa', limit: 6 },
        { url: 'https://news.google.com/rss/search?q=Tanzania+(Facebook+OR+Instagram+OR+Mitandao+OR+Burudani+OR+Simba+OR+Yanga+OR+Trending)&hl=sw&gl=TZ&ceid=TZ:sw', source: 'Mitandao TZ', region: 'tanzania', beat: 'Jamii', limit: 7 },
        { url: 'https://www.eatv.tv/rss.xml', source: 'EATV Tanzania', region: 'tanzania', beat: 'Jamii', limit: 6 },
        { url: 'https://globalpublishers.co.tz/feed/', source: 'Global Publishers', region: 'tanzania', beat: 'Habari', limit: 6 },
        { url: 'https://issamichuzi.blogspot.com/feeds/posts/default?alt=rss', source: 'Michuzi Blog', region: 'tanzania', beat: 'Jamii', limit: 5 },
        { url: 'https://www.salehjembe.co.tz/feed/', source: 'Saleh Jembe', region: 'tanzania', beat: 'Michezo', limit: 5 },
        // Regional & Global Mix
        { url: 'https://feeds.bbci.co.uk/swahili/rss.xml', source: 'BBC Swahili', region: 'tanzania', beat: 'Habari', limit: 5 },
        { url: 'https://www.trtafrika.com/swahili/rss', source: 'TRT Afrika Swahili', region: 'tanzania', beat: 'Habari', limit: 4 },
        { url: 'https://rss.dw.com/xml/rss-swa-all', source: 'DW Kiswahili', region: 'tanzania', beat: 'Siasa', limit: 4 },
        { url: 'https://feeds.bbci.co.uk/news/world/africa/rss.xml', source: 'BBC Africa', region: 'africa', beat: 'Siasa', limit: 5 },
        { url: 'https://www.africanews.com/feed/', source: 'Africanews', region: 'africa', beat: 'Jamii', limit: 5 },
        { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business', region: 'world', beat: 'Biashara', limit: 4 },
        { url: 'https://techcrunch.com/feed/', source: 'TechCrunch', region: 'world', beat: 'Teknolojia', limit: 4 },
        { url: 'https://www.theverge.com/rss/index.xml', source: 'The Verge', region: 'world', beat: 'Teknolojia', limit: 3 },
        { url: 'https://feeds.bbci.co.uk/sport/rss.xml', source: 'BBC Sport', region: 'world', beat: 'Michezo', limit: 4 },
        { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World', region: 'world', beat: 'Siasa', limit: 4 },
        { url: 'https://www.aljazeera.com/xml/rss/all.xml', source: 'Al Jazeera', region: 'world', beat: 'Habari', limit: 4 },
      ];

      const batches = await Promise.all(
        feedSpecs.map((spec) => fetchRichRssFeed(spec.url, spec.source, spec.region, spec.beat, spec.limit))
      );

      // Interleave feeds so beats & regions stay nicely balanced
      const mixed: AutopublishNewsItem[] = [];
      const seenLinks = new Set<string>();
      const maxLen = Math.max(...batches.map((b) => b.length), 0);
      for (let i = 0; i < maxLen; i += 1) {
        for (const batch of batches) {
          const item = batch[i];
          if (!item) continue;
          const canon = item.link.split('#')[0].replace(/\/+$/, '').toLowerCase();
          if (seenLinks.has(canon)) continue;
          seenLinks.add(canon);
          mixed.push(item);
        }
      }

      // Enrich up to 8 missing-image items with real article og:image photos
      const missingIndices: number[] = [];
      mixed.forEach((it, idx) => {
        if (!it.imageUrl && missingIndices.length < 8) {
          missingIndices.push(idx);
        }
      });
      await Promise.all(
        missingIndices.map(async (idx) => {
          const og = await extractOgImageFromArticle(mixed[idx].link);
          if (og) mixed[idx].imageUrl = og;
        })
      );

      const items = mixed.slice(0, 60);
      const updatedAt = new Date().toISOString();
      autoNewsCache = {
        expiresAt: Date.now() + 20 * 60 * 1000,
        updatedAt,
        items,
      };

      res.status(200).json({ updatedAt, items });
    } catch {
      res.status(502).json({
        updatedAt: new Date().toISOString(),
        items: [],
        error: 'Imeshindikana kukusanya habari mpya kwa sasa.',
      });
    }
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
