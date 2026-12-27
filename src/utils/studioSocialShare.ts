export type StudioShareCaptionLength = 'short' | 'long';

export interface StudioSocialCaptionInput {
  title?: string;
  subheadline?: string;
  body?: string;
  ribbonText?: string;
  showRibbon?: boolean;
  locationTag?: string;
  bylineText?: string;
  quoteText?: string;
  quoteAuthor?: string;
  xCardBody?: string;
  xCardAuthor?: string;
  highlights?: string[];
  rawTags?: string[] | string;
  categoryOrBoard?: string;
  shareUrl?: string;
  lang?: 'sw' | 'en';
  length?: StudioShareCaptionLength;
  includeUrl?: boolean;
  maxChars?: number;
}

const DEFAULT_FORUM_URL = 'https://maloshaforums.web.app';

const HASHTAG_STOPWORDS = new Set([
  'na', 'ya', 'wa', 'za', 'la', 'cha', 'vya', 'kwa', 'katika', 'kuwa', 'kwamba',
  'hiyo', 'hii', 'hizi', 'hizo', 'hili', 'hilo', 'hiki', 'hivi', 'hawa', 'haya',
  'kutoka', 'baada', 'kabla', 'kwenye', 'sana', 'pia', 'lakini', 'au', 'ikiwa',
  'kama', 'hivyo', 'ndivyo', 'mpya', 'yake', 'wake', 'lake', 'zake', 'yangu',
  'yetu', 'wetu', 'yao', 'wao', 'sasa', 'hapa', 'pale', 'kuna', 'hakuna', 'leo',
  'jana', 'kesho', 'wote', 'zote', 'yote', 'kila', 'baadhi', 'kuhusu', 'juu',
  'chini', 'mbele', 'nyuma', 'ndani', 'nje', 'bila', 'pamoja', 'hadi', 'mpaka',
  'tangu', 'tena', 'basi', 'ndiyo', 'hapana', 'nini', 'vipi', 'gani', 'lini',
  'wapi', 'nani', 'kwanini', 'mbona', 'ambapo', 'ambaye', 'ambao', 'ambayo',
  'ambazo', 'ambacho', 'ambavyo', 'the', 'and', 'for', 'with', 'that', 'this',
  'these', 'those', 'from', 'have', 'has', 'had', 'are', 'was', 'were', 'will',
  'would', 'could', 'should', 'about', 'into', 'over', 'after', 'before',
  'between', 'how', 'why', 'what', 'when', 'where', 'which', 'their', 'your',
  'our', 'more', 'than', 'its', 'not', 'but', 'can', 'new', 'says', 'said',
]);

function normalizeComparable(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D"'`#*_\[\]().,:;!?|—–-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanPlainEditorialText(raw: string): string {
  return (raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/\[\[QUIZ(?::[^\]]+)?\]\]/gi, ' ')
    .replace(/\[(?:color|bg)=[^\]]+\]|\[\/(?:color|bg)\]/gi, '')
    .replace(/@\[[^\]]+\]\([^)]+\)/g, ' ')
    .replace(/\[video:[^\]]+\]/gi, ' ')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*>\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/_([^_\n]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function isDuplicateOrSubsumed(candidate: string, seenNorms: string[]): boolean {
  const norm = normalizeComparable(candidate);
  if (!norm || norm.length < 3) return true;
  return seenNorms.some(
    (existing) =>
      existing === norm ||
      (norm.length <= existing.length && existing.includes(norm))
  );
}

function truncateCleanly(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;

  // Prefer ending cleanly at a sentence boundary
  const slice = clean.slice(0, maxLen);
  const sentenceEnds = [
    slice.lastIndexOf('. '),
    slice.lastIndexOf('! '),
    slice.lastIndexOf('? '),
    slice.endsWith('.') || slice.endsWith('!') || slice.endsWith('?') ? slice.length - 1 : -1,
  ];
  const bestStop = Math.max(...sentenceEnds);
  if (bestStop >= Math.floor(maxLen * 0.48)) {
    return slice.slice(0, bestStop + 1).trim();
  }

  const lastSpace = slice.lastIndexOf(' ');
  const trimmed = (lastSpace >= Math.floor(maxLen * 0.6) ? slice.slice(0, lastSpace) : slice)
    .replace(/[,;:\-–—]+$/g, '')
    .trim();
  return `${trimmed}…`;
}

function firstOneOrTwoSentences(text: string, maxLen: number): string {
  const normalized = text.replace(/\s*\n+\s*/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';
  if (normalized.length <= maxLen) return normalized;
  const parts = normalized.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (parts.length >= 2 && parts[0].length + 1 + parts[1].length <= maxLen) {
    return `${parts[0]} ${parts[1]}`.trim();
  }
  if (parts.length >= 1 && parts[0].length <= maxLen && parts[0].length >= 45) {
    return parts[0].trim();
  }
  return truncateCleanly(normalized, maxLen);
}

function toHashtagToken(raw: string): string {
  const cleaned = (raw || '')
    .replace(/^#+/, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s_]+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const pascal = cleaned
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join('');
  if (pascal.length < 2 || pascal.length > 36) return '';
  return `#${pascal}`;
}

export function normalizeStudioShareUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return DEFAULT_FORUM_URL;
  if (/^https?:\/\/\S+$/i.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return DEFAULT_FORUM_URL;
}

export function buildStudioHashtags(input: {
  rawTags?: string[] | string;
  categoryOrBoard?: string;
  ribbonText?: string;
  locationTag?: string;
  title?: string;
  lang?: 'sw' | 'en';
  maxCount?: number;
}): string[] {
  const maxCount = Math.max(2, Math.min(8, input.maxCount ?? 6));
  const seen = new Set<string>();
  const out: string[] = [];

  const pushTag = (raw: string) => {
    if (out.length >= maxCount) return;
    const tag = toHashtagToken(raw);
    if (!tag) return;
    const key = tag.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(tag);
  };

  seen.add('maloshaforums');
  out.push('#MaloshaForums');

  // User-supplied tags take top priority
  const parsedTags = Array.isArray(input.rawTags)
    ? input.rawTags
    : typeof input.rawTags === 'string'
      ? input.rawTags.split(/[,;\n]+|\s+#/)
      : [];
  for (const t of parsedTags) {
    pushTag(t);
  }

  // Contextual board / ribbon / location tags
  if (input.categoryOrBoard) {
    pushTag(input.categoryOrBoard);
  }
  if (input.ribbonText) {
    const cleanRibbon = input.ribbonText.replace(/[:|]+/g, ' ').trim();
    if (cleanRibbon && cleanRibbon.split(/\s+/).length <= 3) {
      pushTag(cleanRibbon);
    }
  }
  if (input.locationTag) {
    pushTag(input.locationTag);
  }

  // Extract strong topical words from title when we still have room
  if (out.length < maxCount && input.title) {
    const words = input.title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 5 && !HASHTAG_STOPWORDS.has(w.toLowerCase()));
    for (const w of words) {
      if (out.length >= maxCount) break;
      pushTag(w);
    }
  }

  // Reliable default editorial tags
  pushTag(input.lang === 'en' ? 'News' : 'Habari');
  pushTag('Tanzania');

  return out;
}

export function buildStudioSocialCaption(input: StudioSocialCaptionInput): string {
  const lang: 'sw' | 'en' = input.lang === 'en' ? 'en' : 'sw';
  const length: StudioShareCaptionLength = input.length === 'short' ? 'short' : 'long';
  const includeUrl = input.includeUrl !== false;
  const shareUrl = normalizeStudioShareUrl(input.shareUrl);

  const cleanTitle = cleanPlainEditorialText(input.title || '').replace(/\n+/g, ' ').trim();
  const cleanSub = cleanPlainEditorialText(input.subheadline || '');
  const cleanBody = cleanPlainEditorialText(input.body || '');
  const cleanQuote = cleanPlainEditorialText(input.quoteText || '');
  const cleanQuoteAuthor = cleanPlainEditorialText(input.quoteAuthor || '');
  const cleanXBody = cleanPlainEditorialText(input.xCardBody || '');
  const cleanXAuthor = cleanPlainEditorialText(input.xCardAuthor || '');
  const cleanByline = cleanPlainEditorialText(input.bylineText || '').replace(/\n+/g, ' ').trim();
  const cleanLocation = cleanPlainEditorialText(input.locationTag || '').replace(/\n+/g, ' ').trim();
  const cleanRibbon =
    input.showRibbon === false
      ? ''
      : cleanPlainEditorialText(input.ribbonText || '').replace(/[:|]+/g, ' ').trim();

  const seenNorms: string[] = [];
  if (cleanTitle) seenNorms.push(normalizeComparable(cleanTitle));

  const kickerParts: string[] = [];
  if (cleanRibbon) kickerParts.push(cleanRibbon.toUpperCase());
  if (cleanLocation) kickerParts.push(cleanLocation.toUpperCase());
  const kickerLine = kickerParts.join(' | ');

  // Collect ordered unique editorial paragraphs
  const candidateBlocks: string[] = [];
  if (cleanSub && !isDuplicateOrSubsumed(cleanSub, seenNorms)) {
    candidateBlocks.push(cleanSub);
    seenNorms.push(normalizeComparable(cleanSub));
  }

  if (cleanBody) {
    const rawParas = cleanBody
      .split(/\n{2,}/)
      .map((p) => p.replace(/\n+/g, ' ').trim())
      .filter(Boolean);
    for (const para of rawParas) {
      if (!isDuplicateOrSubsumed(para, seenNorms)) {
        candidateBlocks.push(para);
        seenNorms.push(normalizeComparable(para));
      }
    }
  }

  if (cleanQuote && !isDuplicateOrSubsumed(cleanQuote, seenNorms)) {
    const quoteLine = cleanQuoteAuthor
      ? `“${cleanQuote}” — ${cleanQuoteAuthor}`
      : `“${cleanQuote}”`;
    candidateBlocks.push(quoteLine);
    seenNorms.push(normalizeComparable(cleanQuote));
  }

  if (cleanXBody && !isDuplicateOrSubsumed(cleanXBody, seenNorms)) {
    const xLine = cleanXAuthor ? `${cleanXBody} — ${cleanXAuthor}` : cleanXBody;
    candidateBlocks.push(xLine);
    seenNorms.push(normalizeComparable(cleanXBody));
  }

  if (Array.isArray(input.highlights) && input.highlights.length > 0) {
    const cleanHighlights = input.highlights
      .map((h) => cleanPlainEditorialText(h))
      .filter((h) => h && !isDuplicateOrSubsumed(h, seenNorms));
    if (cleanHighlights.length > 0) {
      candidateBlocks.push(cleanHighlights.map((h) => `• ${h}`).join('\n'));
      cleanHighlights.forEach((h) => seenNorms.push(normalizeComparable(h)));
    }
  }

  const hashtags = buildStudioHashtags({
    rawTags: input.rawTags,
    categoryOrBoard: input.categoryOrBoard,
    ribbonText: cleanRibbon,
    locationTag: cleanLocation,
    title: cleanTitle,
    lang,
    maxCount: length === 'short' ? 4 : 6,
  });

  // Compact X/Twitter mode
  if (typeof input.maxChars === 'number' && input.maxChars > 0) {
    const maxLen = input.maxChars;
    const tagStr = hashtags.slice(0, 2).join(' ');
    const lead = cleanTitle || candidateBlocks[0] || 'Malosha Forums';
    const roomForExcerpt = maxLen - lead.length - tagStr.length - 6;
    const excerpt =
      candidateBlocks.length > 0 && candidateBlocks[0] !== lead && roomForExcerpt > 48
        ? `\n\n${truncateCleanly(candidateBlocks[0], roomForExcerpt)}`
        : '';
    const base = `${truncateCleanly(lead, Math.max(80, maxLen - tagStr.length - 4))}${excerpt}`;
    return `${base}\n\n${tagStr}`.trim();
  }

  const isDirectTopicLink =
    /\/m\/[^/?#]+/.test(shareUrl) || /[?&]mada=[^&#]+/.test(shareUrl);

  const readMoreLabel = isDirectTopicLink
    ? lang === 'en'
      ? 'Read the full story and join the discussion on Malosha Forums:'
      : 'Soma habari kamili na ushiriki mjadala kwenye Malosha Forums:'
    : lang === 'en'
      ? 'Read more news and analysis on Malosha Forums:'
      : 'Soma zaidi habari na uchambuzi kwenye jukwaa la Malosha Forums:';

  const shortReadMoreLabel =
    lang === 'en'
      ? 'Read more on Malosha Forums:'
      : 'Soma zaidi Malosha Forums:';

  const hasLinkAlready =
    candidateBlocks.some((b) => b.includes(shareUrl)) || cleanTitle.includes(shareUrl);

  const sections: string[] = [];

  if (kickerLine) {
    sections.push(kickerLine);
  }

  if (cleanTitle) {
    sections.push(cleanTitle);
  }

  if (length === 'short') {
    if (candidateBlocks.length > 0) {
      const concise = firstOneOrTwoSentences(candidateBlocks[0], 210);
      if (concise) {
        sections.push(concise);
      }
    }
    if (includeUrl && !hasLinkAlready) {
      sections.push(`${shortReadMoreLabel}\n${shareUrl}`);
    }
    sections.push(hashtags.join(' '));
    return sections.join('\n\n').trim();
  }

  // Long scholarly editorial format
  const longBodyBlocks = candidateBlocks.slice(0, 6).map((b) =>
    b.includes('\n• ') || b.startsWith('• ') ? b : truncateCleanly(b, 900)
  );
  sections.push(...longBodyBlocks);

  const isMeaningfulByline =
    cleanByline &&
    cleanByline.length >= 2 &&
    !normalizeComparable(cleanByline).includes('malosha');
  const creditLine = isMeaningfulByline
    ? lang === 'en'
      ? `Prepared by: ${cleanByline} | Malosha Forums`
      : `Imeandaliwa na: ${cleanByline} | Malosha Forums`
    : lang === 'en'
      ? 'Source: Malosha Forums · Editorial Desk'
      : 'Chanzo: Malosha Forums · Kitengo cha Habari na Uchambuzi';
  sections.push(creditLine);

  if (includeUrl && !hasLinkAlready) {
    sections.push(`${readMoreLabel}\n${shareUrl}`);
  }

  sections.push(hashtags.join(' '));

  return sections.join('\n\n').trim();
}
