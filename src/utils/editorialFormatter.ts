export type EditorialBlock =
  | { type: 'h2'; id: string; text: string }
  | { type: 'h3'; id: string; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'bullets'; items: string[] }
  | { type: 'numbered'; items: { num: string; text: string }[] }
  | { type: 'quote'; lines: string[] }
  | { type: 'image'; url: string; caption?: string }
  | { type: 'video'; url: string; caption?: string }
  | { type: 'divider' };

export type StandaloneMediaToken =
  | { type: 'image'; url: string; caption: string }
  | { type: 'video'; url: string; caption: string };

export function parseStandaloneMediaToken(trimmed: string): StandaloneMediaToken | null {
  const clean = trimmed.trim();
  const imgMatch = clean.match(/^!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)$/i);
  if (imgMatch) {
    const rawCap = (imgMatch[1] || '').trim();
    const caption = /^(picha|image|photo)$/i.test(rawCap) ? '' : rawCap;
    return { type: 'image', url: imgMatch[2].trim(), caption };
  }
  const vidMatch = clean.match(/^@\[video(?:\|([^\]]*))?\]\((https:\/\/[^\s)]+)\)$/i);
  if (vidMatch) {
    return {
      type: 'video',
      url: vidMatch[2].trim(),
      caption: (vidMatch[1] || '').trim(),
    };
  }
  return null;
}

function slugifyHeading(text: string, index: number): string {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 36);
  return `sec-${index}-${base || 'part'}`;
}

function isBulletLine(trimmed: string): string | null {
  const match = trimmed.match(/^(?:[-*•▪‣◦●]|–(?=\s)|—(?=\s))\s*(.+)$/);
  if (!match) return null;
  // Avoid treating markdown bold/italic (**bold**, *italic*) or horizontal rules (---) as bullets
  if (/^(?:\*{1,2}|-{2,}|_{2,})/.test(trimmed) && !/^[-*]\s+/.test(trimmed)) {
    return null;
  }
  const inner = match[1].trim();
  return inner || null;
}

function isNumberedLine(trimmed: string): { num: string; text: string } | null {
  const parenPrefix = trimmed.match(/^\((\d{1,2})\)\s*(.+)$/);
  if (parenPrefix) {
    return { num: parenPrefix[1], text: parenPrefix[2].trim() };
  }
  const match = trimmed.match(/^(\d{1,2})[.)]\s+(.+)$/);
  if (match) {
    return { num: match[1], text: match[2].trim() };
  }
  // Support tight mobile typing like "1.Kwanza" or "2)Pili" without breaking decimals like "3.5%"
  const tightDotOrParen = trimmed.match(/^(\d{1,2})[.)]\s*([^\d\s.].*)$/);
  if (tightDotOrParen) {
    return { num: tightDotOrParen[1], text: tightDotOrParen[2].trim() };
  }
  const colonNumMatch = trimmed.match(/^(\d{1,2}):\s+([^\d].+)$/);
  if (colonNumMatch) {
    return { num: colonNumMatch[1], text: colonNumMatch[2].trim() };
  }
  return null;
}

function isAllCapsHeadingCandidate(trimmed: string): boolean {
  if (trimmed.length < 4 || trimmed.length > 72) return false;
  if (/[.!?]$/.test(trimmed)) return false;
  if (/https?:\/\//i.test(trimmed)) return false;
  const lettersOnly = trimmed.replace(/[^a-zA-Z\u00C0-\u024F]/g, '');
  if (lettersOnly.length < 4) return false;
  return lettersOnly === lettersOnly.toUpperCase();
}

function isColonSubtitleCandidate(
  trimmed: string,
  prevTrimmed: string,
  nextNonEmptyTrimmed: string
): boolean {
  if (trimmed.length < 4 || trimmed.length > 78) return false;
  if (!trimmed.endsWith(':')) return false;
  if (/https?:\/\//i.test(trimmed)) return false;
  if (isBulletLine(trimmed) || isNumberedLine(trimmed)) return false;
  const prevClear =
    prevTrimmed === '' ||
    isAllCapsHeadingCandidate(prevTrimmed) ||
    /[.!?:]$/.test(prevTrimmed);
  const nextIsContent =
    Boolean(isBulletLine(nextNonEmptyTrimmed)) ||
    Boolean(isNumberedLine(nextNonEmptyTrimmed)) ||
    nextNonEmptyTrimmed.length >= 6;
  return prevClear && nextIsContent;
}

function isStandaloneShortHeadingCandidate(
  trimmed: string,
  prevTrimmed: string,
  nextNonEmptyTrimmed: string,
  hasBlankLineAfter: boolean
): boolean {
  if (trimmed.length < 4 || trimmed.length > 68) return false;
  if (nextNonEmptyTrimmed === '') return false;
  if (/[.!?;,:]$/.test(trimmed)) return false;
  if (/https?:\/\//i.test(trimmed)) return false;
  if (/^[#@\[“"']/.test(trimmed)) return false;
  if (isBulletLine(trimmed) || isNumberedLine(trimmed) || trimmed.startsWith('>')) return false;

  const wordCount = trimmed.split(/\s+/).length;
  if (wordCount > 9) return false;

  // Must start cleanly (uppercase letter or digit), not a mid-sentence lowercase continuation
  if (!/^[A-Z\u00C0-\u024F0-9]/.test(trimmed)) return false;

  const prevAllowsHeading =
    prevTrimmed === '' ||
    (hasBlankLineAfter && /[.!?]$/.test(prevTrimmed)) ||
    /[.!?]$/.test(prevTrimmed);
  if (!prevAllowsHeading) return false;

  const nextIsBody =
    Boolean(isBulletLine(nextNonEmptyTrimmed)) ||
    Boolean(isNumberedLine(nextNonEmptyTrimmed)) ||
    nextNonEmptyTrimmed.length >= (prevTrimmed === '' || hasBlankLineAfter ? 8 : Math.max(16, trimmed.length + 4));
  return nextIsBody;
}

function isStandaloneBoldHeadingCandidate(
  trimmed: string,
  prevTrimmed: string,
  nextNonEmptyTrimmed: string
): { level: 'h2' | 'h3'; text: string } | null {
  const match = trimmed.match(/^(?:\*\*([^*]{3,84})\*\*|__([^_]{3,84})__)$/);
  if (!match) return null;
  const inner = (match[1] || match[2] || '').trim();
  if (!inner || /https?:\/\//i.test(inner) || /[.!?;,]$/.test(inner)) return null;
  const wordCount = inner.split(/\s+/).length;
  if (wordCount > 12) return null;
  if (/^\d{1,2}[.)]\s+/.test(inner) || prevTrimmed === '') {
    const isMajor =
      /^\d{1,2}[.)]\s+/.test(inner) || (wordCount <= 6 && nextNonEmptyTrimmed.length > 0);
    return { level: isMajor ? 'h2' : 'h3', text: inner };
  }
  return { level: 'h3', text: inner };
}

function matchKeyValuePairLine(trimmed: string): { key: string; value: string } | null {
  if (/https?:\/\/|www\.|@/i.test(trimmed)) return null;
  if (isBulletLine(trimmed) || isNumberedLine(trimmed) || trimmed.startsWith('>') || trimmed.startsWith('#')) {
    return null;
  }
  const match = trimmed.match(/^([A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F0-9 /&()-]{1,28}):\s+(.+)$/);
  if (!match) return null;
  const key = match[1].trim();
  const value = match[2].trim();
  if (!key || !value || value.length > 110) return null;
  return { key, value };
}

/**
 * Splits inline bullet characters (e.g. "Mambo muhimu: • Kwanza • Pili"), semicolon lists
 * (e.g. "Mahitaji: Elimu; Uzoefu; Leseni"), and inline numbered lists
 * (e.g. "Hatua: 1. Kwanza 2. Pili" or "1.Kwanza 2.Pili") into distinct lines so pasted drafts
 * render as real scholarly structures on mobile and desktop.
 */
function preprocessEditorialLines(rawBody: string, promoteKeyValues = false): string[] {
  const rawLines = rawBody.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];

  for (const line of rawLines) {
    let trimmed = line.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }

    // Normalize missing space right after bullet symbols like "•Kwanza" or "-Kwanza" (avoid --- and *italic*)
    if (/^[•▪◦●‣][^\s•▪◦●‣]/.test(trimmed)) {
      trimmed = `${trimmed[0]} ${trimmed.slice(1).trim()}`;
    } else if (/^-[^\s\-0-9]/.test(trimmed)) {
      trimmed = `- ${trimmed.slice(1).trim()}`;
    }

    // Detect multiple inline bullets (•, ▪, ◦, ●, ‣) on a single line outside URLs
    const inlineBulletMatches = trimmed.match(/\s+[•▪◦●‣]\s*/g);
    if (inlineBulletMatches && inlineBulletMatches.length >= 1) {
      const parts = trimmed.split(/\s+(?=[•▪◦●‣])/);
      for (const part of parts) {
        let cleanPart = part.trim();
        if (!cleanPart) continue;
        if (/^[•▪◦●‣][^\s]/.test(cleanPart)) {
          cleanPart = `${cleanPart[0]} ${cleanPart.slice(1).trim()}`;
        }
        out.push(cleanPart);
      }
      continue;
    }

    // Detect inline dash items after a colon or multiple " - " items on a single line
    if (!/https?:\/\//i.test(trimmed)) {
      const colonDashMatch = trimmed.match(/^([^:\n]{3,60}:)\s*(-\s+.+)$/);
      if (colonDashMatch) {
        const prefixLabel = colonDashMatch[1].trim();
        const restItems = colonDashMatch[2]
          .split(/\s+(?=-\s+\S)/)
          .map((s) => s.trim())
          .filter(Boolean);
        if (restItems.length >= 2) {
          out.push(prefixLabel);
          out.push(...restItems);
          continue;
        }
      }
    }

    // Detect 2+ inline numbered items on a single line (supports both "1. A 2. B" and tight "1.A 2.B")
    if (!/https?:\/\//i.test(trimmed)) {
      const inlineNumMatches = trimmed.match(/(?:^|\s)(?:\(\d{1,2}\)|\d{1,2}[.)])\s*[^\d\s.]/g);
      if (inlineNumMatches && inlineNumMatches.length >= 2) {
        const parts = trimmed.split(/\s+(?=(?:\(\d{1,2}\)|\d{1,2}[.)])\s*[^\d\s.])/);
        if (parts.length >= 2) {
          for (const part of parts) {
            const cleanPart = part.trim();
            if (cleanPart) out.push(cleanPart);
          }
          continue;
        }
      }
    }

    // Detect semicolon-separated list after a colon header: "Mahitaji: Elimu; Uzoefu; Nidhamu"
    if (!/https?:\/\//i.test(trimmed) && !isBulletLine(trimmed) && !isNumberedLine(trimmed)) {
      const colonSemiMatch = trimmed.match(/^([^:\n]{3,56}:)\s+([^;]+(?:;\s*[^;]+){1,12})$/);
      if (colonSemiMatch) {
        const label = colonSemiMatch[1].trim();
        const items = colonSemiMatch[2]
          .split(';')
          .map((item) => item.trim().replace(/\.$/, ''))
          .filter((item) => item.length >= 3 && item.length <= 120);
        if (items.length >= 2) {
          out.push(label);
          for (const item of items) {
            out.push(`- ${item}`);
          }
          continue;
        }
      }
    }

    out.push(trimmed);
  }

  if (!promoteKeyValues) {
    return out;
  }

  // Promote runs of 2+ consecutive Key: Value specification lines into crisp bullets
  const promoted: string[] = [];
  let idx = 0;
  while (idx < out.length) {
    const kv = matchKeyValuePairLine(out[idx]);
    if (!kv) {
      promoted.push(out[idx]);
      idx += 1;
      continue;
    }
    const run: { key: string; value: string }[] = [kv];
    let j = idx + 1;
    while (j < out.length) {
      const nextKv = matchKeyValuePairLine(out[j]);
      if (!nextKv) break;
      run.push(nextKv);
      j += 1;
    }
    if (run.length >= 2) {
      for (const entry of run) {
        promoted.push(`- **${entry.key}:** ${entry.value}`);
      }
      idx = j;
    } else {
      promoted.push(out[idx]);
      idx += 1;
    }
  }

  return promoted;
}

/**
 * Breaks huge wall-of-text paragraphs into readable 2-sentence paragraphs so phone readers
 * never face an unbroken dense block.
 */
function splitOversizedParagraph(
  text: string,
  compactThreshold = 250,
  minSentences = 3
): string[] {
  if (text.length <= compactThreshold) return [text];

  const sentences = text
    .split(/(?<=[.!?]["”’)]?)\s+(?=[A-Z\u00C0-\u024F0-9“"'(])/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length >= minSentences) {
    const chunks: string[] = [];
    let current = '';
    let sentenceCount = 0;
    const perChunkMax = Math.max(180, compactThreshold + 30);

    for (const sentence of sentences) {
      const candidate = current ? `${current} ${sentence}` : sentence;
      if (current && (sentenceCount >= 2 || candidate.length > perChunkMax || minSentences <= 2)) {
        chunks.push(current);
        current = sentence;
        sentenceCount = 1;
      } else {
        current = candidate;
        sentenceCount += 1;
      }
    }

    if (current) {
      chunks.push(current);
    }

    if (chunks.length > 0) return chunks;
  }

  // Fallback for a single ultra-long run-on sentence (> 210 chars) during explicit auto-format
  if (minSentences <= 2 && text.length > 210 && !/https?:\/\//i.test(text)) {
    const mid = Math.floor(text.length * 0.5);
    const semiMatches = Array.from(text.matchAll(/;\s+/g));
    if (semiMatches.length > 0) {
      let bestIdx = -1;
      let bestDist = Infinity;
      for (const m of semiMatches) {
        if (m.index === undefined) continue;
        const dist = Math.abs(m.index - mid);
        if (m.index > 55 && text.length - m.index > 55 && dist < bestDist) {
          bestDist = dist;
          bestIdx = m.index;
        }
      }
      if (bestIdx > 0) {
        const first = `${text.slice(0, bestIdx).trim()}.`;
        const restRaw = text.slice(bestIdx + 1).trim();
        const second = restRaw.charAt(0).toUpperCase() + restRaw.slice(1);
        return [first, second];
      }
    }
  }

  return [text];
}

function polishScholarlySentenceSpacing(text: string): string {
  // Fix missing space after sentence punctuation or commas between letters while leaving
  // URLs, emails, numbers (20,000 / 3.5), and markdown formatting intact.
  if (/https?:\/\/|www\.|@/i.test(text)) {
    return text.replace(/[ \t]{2,}/g, ' ').trim();
  }
  const spaced = text
    .replace(/([a-z\u00C0-\u024F])([.!?])([A-Z\u00C0-\u024F])/g, '$1$2 $3')
    .replace(/([a-zA-Z\u00C0-\u024F])([,;])([a-zA-Z\u00C0-\u024F])/g, '$1$2 $3')
    .replace(/([.!?]\s+)([a-z\u00C0-\u024F])/g, (_, punct, ch) => `${punct}${ch.toUpperCase()}`)
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  if (/^[a-z\u00C0-\u024F]/.test(spaced)) {
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
  }
  return spaced;
}

export interface ParseEditorialOptions {
  compactThreshold?: number;
  minSplitSentences?: number;
  promoteKeyValues?: boolean;
  promoteStandaloneQuotes?: boolean;
}

/**
 * Parses both Markdown-formatted articles and plain pasted articles into clean
 * scholarly BBC-editorial blocks (section titles, subtitles, bullets, numbered lists, quotes, paragraphs).
 */
export function parseEditorialBlocks(
  rawBody: string,
  options: ParseEditorialOptions = {}
): EditorialBlock[] {
  const {
    compactThreshold = 250,
    minSplitSentences = 3,
    promoteKeyValues = false,
    promoteStandaloneQuotes = false,
  } = options;
  const lines = preprocessEditorialLines(rawBody, promoteKeyValues);
  const blocks: EditorialBlock[] = [];

  let bulletItems: string[] = [];
  let numberedItems: { num: string; text: string }[] = [];
  let quoteLines: string[] = [];
  let headingIdx = 0;

  const flushBullets = () => {
    if (bulletItems.length > 0) {
      blocks.push({ type: 'bullets', items: [...bulletItems] });
      bulletItems = [];
    }
  };

  const flushNumbered = () => {
    if (numberedItems.length > 0) {
      blocks.push({ type: 'numbered', items: [...numberedItems] });
      numberedItems = [];
    }
  };

  const flushQuote = () => {
    if (quoteLines.length > 0) {
      blocks.push({ type: 'quote', lines: [...quoteLines] });
      quoteLines = [];
    }
  };

  const flushAllListsAndQuotes = () => {
    flushBullets();
    flushNumbered();
    flushQuote();
  };

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const prevTrimmed = i > 0 ? lines[i - 1].trim() : '';
    const nextTrimmed = i + 1 < lines.length ? lines[i + 1].trim() : '';
    let nextNonEmptyTrimmed = nextTrimmed;
    if (nextNonEmptyTrimmed === '') {
      for (let j = i + 1; j < lines.length; j++) {
        const cand = lines[j].trim();
        if (cand) {
          nextNonEmptyTrimmed = cand;
          break;
        }
      }
    }
    const hasBlankLineAfter = nextTrimmed === '' && nextNonEmptyTrimmed !== '';

    if (!trimmed) {
      flushAllListsAndQuotes();
      continue;
    }

    // Standalone Inline Image or Video Media Block
    const mediaToken = parseStandaloneMediaToken(trimmed);
    if (mediaToken) {
      flushAllListsAndQuotes();
      if (mediaToken.type === 'image') {
        blocks.push({
          type: 'image',
          url: mediaToken.url,
          ...(mediaToken.caption ? { caption: mediaToken.caption } : {}),
        });
      } else {
        blocks.push({
          type: 'video',
          url: mediaToken.url,
          ...(mediaToken.caption ? { caption: mediaToken.caption } : {}),
        });
      }
      continue;
    }

    // Horizontal rule
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushAllListsAndQuotes();
      blocks.push({ type: 'divider' });
      continue;
    }

    // Explicit Markdown Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      flushAllListsAndQuotes();
      const level = hMatch[1].length;
      const text = hMatch[2].trim();
      if (level <= 2) {
        blocks.push({ type: 'h2', id: slugifyHeading(text, headingIdx++), text });
      } else {
        blocks.push({ type: 'h3', id: slugifyHeading(text, headingIdx++), text });
      }
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qText = trimmed.replace(/^>\s*/, '').trim();
      if (qText) {
        flushBullets();
        flushNumbered();
        quoteLines.push(qText);
        continue;
      }
    }

    // Bullet item
    const bulletText = isBulletLine(trimmed);
    if (bulletText) {
      flushNumbered();
      flushQuote();
      bulletItems.push(bulletText);
      continue;
    }

    // Numbered item — check whether this is part of a numbered list or a standalone numbered section title
    const numItem = isNumberedLine(trimmed);
    if (numItem) {
      const nextIsNum = Boolean(isNumberedLine(nextTrimmed));
      const inNumList = numberedItems.length > 0;
      const nextIsBlankThenNum =
        nextTrimmed === '' &&
        i + 2 < lines.length &&
        Boolean(isNumberedLine(lines[i + 2].trim()));

      if (inNumList || nextIsNum || nextIsBlankThenNum || numItem.text.length > 68) {
        flushBullets();
        flushQuote();
        numberedItems.push(numItem);
        continue;
      } else {
        // Single short numbered section header like "1. Utangulizi" followed by paragraph
        flushAllListsAndQuotes();
        const headingText = `${numItem.num}. ${numItem.text}`;
        blocks.push({ type: 'h2', id: slugifyHeading(headingText, headingIdx++), text: headingText });
        continue;
      }
    }

    // Standalone bold line (**Utangulizi** / **1. Sababu Kuu**)
    const boldHeading = isStandaloneBoldHeadingCandidate(trimmed, prevTrimmed, nextNonEmptyTrimmed);
    if (boldHeading) {
      flushAllListsAndQuotes();
      blocks.push({
        type: boldHeading.level,
        id: slugifyHeading(boldHeading.text, headingIdx++),
        text: boldHeading.text,
      });
      continue;
    }

    // Standalone wrapped quote ("..." or “...”) when explicit auto-formatting
    if (
      promoteStandaloneQuotes &&
      trimmed.length >= 18 &&
      ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
        (trimmed.startsWith('“') && trimmed.endsWith('”')))
    ) {
      flushBullets();
      flushNumbered();
      const innerQuote = trimmed.slice(1, -1).trim();
      if (innerQuote) {
        quoteLines.push(innerQuote);
        continue;
      }
    }

    // Natural pasted ALL CAPS heading
    if (isAllCapsHeadingCandidate(trimmed) && (prevTrimmed === '' || i === 0)) {
      flushAllListsAndQuotes();
      blocks.push({ type: 'h2', id: slugifyHeading(trimmed, headingIdx++), text: trimmed });
      continue;
    }

    // Natural pasted Subtitle ending in ":"
    if (isColonSubtitleCandidate(trimmed, prevTrimmed, nextNonEmptyTrimmed)) {
      flushAllListsAndQuotes();
      const cleanSub = trimmed.slice(0, -1).trim();
      blocks.push({
        type: blocks.length === 0 ? 'h2' : 'h3',
        id: slugifyHeading(cleanSub, headingIdx++),
        text: cleanSub,
      });
      continue;
    }

    // Natural pasted standalone short heading (supports both tight line breaks and blank lines)
    if (
      isStandaloneShortHeadingCandidate(
        trimmed,
        prevTrimmed,
        nextNonEmptyTrimmed,
        hasBlankLineAfter
      )
    ) {
      flushAllListsAndQuotes();
      blocks.push({
        type: blocks.length === 0 ? 'h2' : 'h3',
        id: slugifyHeading(trimmed, headingIdx++),
        text: trimmed,
      });
      continue;
    }

    // Standard Narrative Paragraph (split oversized dense blocks for comfortable mobile reading)
    flushAllListsAndQuotes();
    for (const paraChunk of splitOversizedParagraph(trimmed, compactThreshold, minSplitSentences)) {
      blocks.push({ type: 'paragraph', text: paraChunk });
    }
  }

  flushAllListsAndQuotes();
  return blocks;
}

/**
 * Cleans up raw pasted article text into clean structured Markdown (## Titles, ### Subtitles,
 * - Bullets, 1. Lists, and cleanly spaced paragraphs) for the composer's "Panga Kisomi" button.
 */
export function autoFormatScholarlyText(rawBody: string): string {
  const preCleaned = rawBody
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => (line.trim() ? polishScholarlySentenceSpacing(line) : ''))
    .join('\n');
  const blocks = parseEditorialBlocks(preCleaned, {
    compactThreshold: 115,
    minSplitSentences: 2,
    promoteKeyValues: true,
    promoteStandaloneQuotes: true,
  });
  const chunks: string[] = [];

  for (const block of blocks) {
    if (block.type === 'h2') {
      chunks.push(`## ${block.text}`);
    } else if (block.type === 'h3') {
      chunks.push(`### ${block.text}`);
    } else if (block.type === 'bullets') {
      chunks.push(block.items.map((item) => `- ${polishScholarlySentenceSpacing(item)}`).join('\n'));
    } else if (block.type === 'numbered') {
      chunks.push(
        block.items.map((item) => `${item.num}. ${polishScholarlySentenceSpacing(item.text)}`).join('\n')
      );
    } else if (block.type === 'quote') {
      chunks.push(block.lines.map((l) => `> ${polishScholarlySentenceSpacing(l)}`).join('\n'));
    } else if (block.type === 'image') {
      chunks.push(`![${block.caption || 'Picha'}](${block.url})`);
    } else if (block.type === 'video') {
      chunks.push(block.caption ? `@[video|${block.caption}](${block.url})` : `@[video](${block.url})`);
    } else if (block.type === 'divider') {
      chunks.push('---');
    } else {
      let polished = polishScholarlySentenceSpacing(block.text);
      if (
        polished.length >= 24 &&
        !/[.!?:"”’)]$/.test(polished) &&
        !/https?:\/\/|www\.|@/i.test(polished)
      ) {
        polished = `${polished}.`;
      }
      chunks.push(polished);
    }
  }

  return chunks.join('\n\n').trim();
}

/**
 * Checks whether a Kijiweni post has explicit scholarly styling (chosen editorial/serif font
 * or Markdown headings, lists, quotes, or multi-paragraph scholarly structure).
 */
export function hasScholarlyFormatting(rawBody: string, fontStyle?: string): boolean {
  if (
    fontStyle === 'scholarly' ||
    fontStyle === 'classic' ||
    fontStyle === 'editorial'
  ) {
    return true;
  }
  const trimmed = rawBody.trim();
  if (!trimmed) return false;
  if (/^(?:#{1,4}\s+|>\s*|[-*•▪‣◦●]\s+|\d{1,2}[.)]\s+|-{3,}$)/m.test(trimmed)) {
    return true;
  }
  if (/\[(?:color|bg)=#[0-9a-fA-F]{3,6}\]|\[u\]/i.test(trimmed)) {
    return true;
  }
  return /\n\s*\n/.test(trimmed) && trimmed.length >= 80;
}

/**
 * Extracts a crisp editorial excerpt and optional key bullet preview for Makala newsroom cards.
 */
export function extractEditorialPreview(rawBody: string): {
  leadText: string;
  bulletHighlights: string[];
  sectionCount: number;
} {
  const blocks = parseEditorialBlocks(rawBody);
  const firstPara = blocks.find((b) => b.type === 'paragraph');
  const firstQuote = blocks.find((b) => b.type === 'quote');
  const bulletsBlock = blocks.find((b) => b.type === 'bullets');
  const numberedBlock = blocks.find((b) => b.type === 'numbered');
  const sectionCount = blocks.filter((b) => b.type === 'h2' || b.type === 'h3').length;

  const cleanInline = (s: string) =>
    s
      .replace(/!\[[^\]]*\]\(https:\/\/[^\s)]+\)/gi, '')
      .replace(/@\[video(?:\|[^\]]*)?\]\(https:\/\/[^\s)]+\)/gi, '')
      .replace(/\[(?:color|bg)=#[0-9a-fA-F]{3,6}\]/gi, '')
      .replace(/\[\/(?:color|bg|u)\]/gi, '')
      .replace(/\[u\]/gi, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  let leadText = '';
  if (firstPara && firstPara.type === 'paragraph') {
    leadText = cleanInline(firstPara.text);
  } else if (firstQuote && firstQuote.type === 'quote') {
    leadText = cleanInline(firstQuote.lines.join(' '));
  } else {
    leadText = cleanInline(rawBody.replace(/[#>*_-]/g, ' '));
  }

  const bulletHighlights: string[] = [];
  if (bulletsBlock && bulletsBlock.type === 'bullets') {
    bulletHighlights.push(...bulletsBlock.items.slice(0, 2).map(cleanInline));
  } else if (numberedBlock && numberedBlock.type === 'numbered') {
    bulletHighlights.push(...numberedBlock.items.slice(0, 2).map((i) => cleanInline(i.text)));
  }

  return { leadText, bulletHighlights, sectionCount };
}

function stripInlineFormattingForMeasure(text: string): string {
  return text
    .replace(/!\[[^\]]*\]\(https:\/\/[^\s)]+\)/gi, '')
    .replace(/@\[video(?:\|[^\]]*)?\]\(https:\/\/[^\s)]+\)/gi, '')
    .replace(/\[(?:color|bg)=#[0-9a-fA-F]{3,6}\]/gi, '')
    .replace(/\[\/(?:color|bg|u)\]/gi, '')
    .replace(/\[u\]/gi, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^(?:#{1,4}|>|[-*•▪‣]|–|\d{1,2}[.)])\s+/gm, '')
    .replace(/[*`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sliceTaggedLineSafely(
  line: string,
  budget: number
): { text: string; consumed: number; hitLimit: boolean } {
  if (budget <= 0) return { text: '', consumed: 0, hitLimit: true };

  const prefixMatch = line.match(/^((?:#{1,4}|>|[-*•▪‣]|–|\d{1,2}[.)])\s+)?(.*)$/);
  const blockPrefix = prefixMatch?.[1] || '';
  const bodyPart = prefixMatch?.[2] || line;

  const tokenRegex =
    /(\[color=#[0-9a-fA-F]{3,6}\].+?\[\/color\]|\[bg=#[0-9a-fA-F]{3,6}\].+?\[\/bg\]|\[u\].+?\[\/u\]|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\S+)/gi;

  let out = '';
  let consumed = 0;
  let hitLimit = false;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(bodyPart)) !== null) {
    const token = match[0];
    const visible = stripInlineFormattingForMeasure(token);
    if (!visible) continue;

    const spaceCost = out ? 1 : 0;
    if (consumed + spaceCost + visible.length <= budget) {
      out += (out ? ' ' : '') + token;
      consumed += spaceCost + visible.length;
      continue;
    }

    const remaining = budget - consumed - spaceCost;
    if (remaining >= 10) {
      const cutWordSafe = (plain: string) => {
        const sliced = plain.slice(0, remaining);
        const lastSpace = sliced.lastIndexOf(' ');
        return (lastSpace >= 8 ? sliced.slice(0, lastSpace) : sliced).trimEnd();
      };

      const colorMatch = token.match(/^(\[color=#[0-9a-fA-F]{3,6}\])(.+)\[\/color\]$/i);
      const bgMatch = token.match(/^(\[bg=#[0-9a-fA-F]{3,6}\])(.+)\[\/bg\]$/i);
      const uMatch = token.match(/^\[u\](.+)\[\/u\]$/i);

      if (colorMatch) {
        const snippet = cutWordSafe(stripInlineFormattingForMeasure(colorMatch[2]));
        if (snippet) out += (out ? ' ' : '') + `${colorMatch[1]}${snippet}[/color]`;
      } else if (bgMatch) {
        const snippet = cutWordSafe(stripInlineFormattingForMeasure(bgMatch[2]));
        if (snippet) out += (out ? ' ' : '') + `${bgMatch[1]}${snippet}[/bg]`;
      } else if (uMatch) {
        const snippet = cutWordSafe(stripInlineFormattingForMeasure(uMatch[1]));
        if (snippet) out += (out ? ' ' : '') + `[u]${snippet}[/u]`;
      } else if (token.startsWith('**') && token.endsWith('**')) {
        const snippet = cutWordSafe(stripInlineFormattingForMeasure(token.slice(2, -2)));
        if (snippet) out += (out ? ' ' : '') + `**${snippet}**`;
      } else if (token.startsWith('*') && token.endsWith('*')) {
        const snippet = cutWordSafe(stripInlineFormattingForMeasure(token.slice(1, -1)));
        if (snippet) out += (out ? ' ' : '') + `*${snippet}*`;
      } else if (token.startsWith('[') && token.includes('](') && token.endsWith(')')) {
        // Keep short links intact only if there's minimal overflow, otherwise omit cleanly
      } else {
        const snippet = cutWordSafe(visible);
        if (snippet) out += (out ? ' ' : '') + snippet;
      }
    }
    hitLimit = true;
    break;
  }

  return {
    text: out ? `${blockPrefix}${out}` : '',
    consumed,
    hitLimit,
  };
}

/**
 * Builds a concise, tag-safe preview excerpt for Kijiweni feed cards so long
 * descriptions stay brief (max ~2 lines / ~150 visible characters) until expanded
 * with "Soma zaidi".
 */
export function buildKijiweniExcerpt(
  rawBody: string,
  maxChars = 150,
  maxLines = 2
): { isTruncated: boolean; previewText: string; visibleLength: number } {
  const normalized = rawBody.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { isTruncated: false, previewText: '', visibleLength: 0 };
  }

  const rawEntries = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !/^(?:-{3,}|\*{3,}|_{3,})$/.test(l) && !parseStandaloneMediaToken(l));

  // Collapse consecutive blanks while keeping single blank line between paragraphs
  const lines: string[] = [];
  for (const entry of rawEntries) {
    if (!entry) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
    } else {
      lines.push(entry);
    }
  }
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const contentLineCount = lines.filter(Boolean).length;
  const fullVisible = stripInlineFormattingForMeasure(normalized);
  const visibleLength = fullVisible.length;

  if (visibleLength <= maxChars && contentLineCount <= maxLines) {
    return { isTruncated: false, previewText: rawBody, visibleLength };
  }

  const previewLines: string[] = [];
  let remaining = maxChars;
  let clipped = false;
  let nonEmptySeen = 0;

  for (let i = 0; i < lines.length && nonEmptySeen < maxLines; i++) {
    const line = lines[i];
    if (!line) {
      if (previewLines.length > 0 && previewLines[previewLines.length - 1] !== '') {
        previewLines.push('');
      }
      continue;
    }
    const res = sliceTaggedLineSafely(line, remaining);
    if (res.text) {
      previewLines.push(res.text);
      nonEmptySeen += 1;
      remaining = Math.max(0, remaining - res.consumed - 1);
    }
    if (res.hitLimit) {
      clipped = true;
      break;
    }
  }

  while (previewLines.length > 0 && previewLines[previewLines.length - 1] === '') {
    previewLines.pop();
  }

  const hasMoreLines = contentLineCount > maxLines;
  const isTruncated = clipped || hasMoreLines || visibleLength > maxChars;

  if (previewLines.length === 0) {
    const fallback = fullVisible.slice(0, maxChars).trimEnd();
    return {
      isTruncated: true,
      previewText: fallback ? `${fallback}...` : '...',
      visibleLength,
    };
  }

  const lastIdx = previewLines.length - 1;
  previewLines[lastIdx] = `${previewLines[lastIdx].replace(/[.…,;:]+$/, '').trimEnd()}...`;

  return {
    isTruncated,
    previewText: previewLines.join('\n'),
    visibleLength,
  };
}

