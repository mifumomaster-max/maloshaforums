import { Timestamp } from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import { Topic, getMakalaSection, resolveMakalaCover } from '../types';
import { EditorialBlock, parseEditorialBlocks } from './editorialFormatter';
import { estimateReadMinutes } from './formatters';
import { extractFirstMarkdownImageUrl, toAbsoluteSocialImageUrl } from './makalaSocialShare';

export interface GeneratedNewspaperPage {
  pageNumber: number;
  totalPages: number;
  dataUrl: string;
  blob: Blob;
  filename: string;
  width: number;
  height: number;
}

export interface GeneratedNewspaperResult {
  pages: GeneratedNewspaperPage[];
  headline: string;
  pdfFilename: string;
}

const PAGE_WIDTH = 1240;
const PAGE_HEIGHT = 1754;
const MARGIN_X = 56;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2; // 1128
const COL_GAP = 36;
const COL_WIDTH = Math.floor((CONTENT_WIDTH - COL_GAP) / 2); // 546
const FOOTER_RESERVE = 64;

const PAPER_BG = '#FAF6EC';
const PAPER_TINT = '#F2EBDC';
const INK_PRIMARY = '#111111';
const INK_SECONDARY = '#222831';
const INK_MUTED = '#5B626D';
const RULE_DARK = '#161616';
const RULE_LIGHT = '#C9BFA9';
const ACCENT_CRIMSON = '#B80000';
const ACCENT_NAVY = '#0E2640';

const TZ_GREEN = '#1EB53A';
const TZ_GOLD = '#FCD116';
const TZ_BLACK = '#111111';
const TZ_BLUE = '#00A3DD';

function safeSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 46) || 'makala'
  );
}

function stripInlineFormattingForPrint(raw: string): string {
  return raw
    .replace(/\[c:(?:#[0-9a-f]{3,6}|red|blue|green|gold|crimson|navy)\]([\s\S]*?)\[\/c\]/gi, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

function formatNewspaperDate(ts: Timestamp | null | undefined, lang: 'sw' | 'en'): string {
  const d = ts ? ts.toDate() : new Date();
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'sw-TZ', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}

async function loadImageBitmapSafe(
  rawUrl: string,
  origin: string,
  revokeQueue: string[]
): Promise<HTMLImageElement | null> {
  const resolved = toAbsoluteSocialImageUrl(rawUrl, origin);
  if (!resolved) return null;

  const tryFetchBlob = async (url: string): Promise<HTMLImageElement | null> => {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob || blob.size === 0) return null;
      const objUrl = URL.createObjectURL(blob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Image load error'));
          el.src = objUrl;
        });
        revokeQueue.push(objUrl);
        return img;
      } catch {
        URL.revokeObjectURL(objUrl);
        return null;
      }
    } catch {
      return null;
    }
  };

  const fromFetch = await tryFetchBlob(resolved);
  if (fromFetch) return fromFetch;

  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image fallback error'));
      el.src = resolved;
    });
  } catch {
    return null;
  }
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  font: string
): string[] {
  ctx.font = font;
  const rawWords = text.split(/\s+/).filter(Boolean);
  if (rawWords.length === 0) return [];

  // Break unusually long unspaced tokens (e.g. long URLs) so nothing overflows column width
  const words: string[] = [];
  for (const w of rawWords) {
    if (ctx.measureText(w).width <= maxWidth) {
      words.push(w);
    } else {
      let chunk = '';
      for (const ch of w) {
        if (ctx.measureText(chunk + ch).width > maxWidth && chunk.length > 0) {
          words.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) words.push(chunk);
    }
  }

  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Draws the entire source image proportionally with ZERO cropping (full top/bottom/sides preserved).
 */
function drawFullUncroppedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  targetW: number,
  targetH: number
): void {
  const natW = img.naturalWidth;
  const natH = img.naturalHeight;
  if (!natW || !natH || !targetW || !targetH) return;
  ctx.drawImage(img, 0, 0, natW, natH, dx, dy, targetW, targetH);
}

type ColItem =
  | { type: 'standfirst'; lines: string[] }
  | { type: 'h2'; lines: string[] }
  | { type: 'h3'; lines: string[] }
  | {
      type: 'paragraph';
      lines: string[];
      dropCapChar?: string;
      dropCapRestLines?: string[];
    }
  | { type: 'quote'; lines: string[] }
  | { type: 'list_item'; marker: string; lines: string[]; isNumbered: boolean }
  | {
      type: 'image';
      img: HTMLImageElement;
      caption: string;
      drawWidth: number;
      drawHeight: number;
    }
  | { type: 'divider' }
  | { type: 'tags'; text: string };

interface ColumnOp {
  cmd: ColItem;
  height: number;
}

interface PlacedColumnOp {
  cmd: ColItem;
  height: number;
  col: 0 | 1;
  y: number;
}

interface PagePlan {
  isFirstPage: boolean;
  bannerLeadPhoto: {
    img: HTMLImageElement;
    caption: string;
    drawWidth: number;
    drawHeight: number;
  } | null;
  columnsTopY: number;
  ops: PlacedColumnOp[];
}

const FONT_BODY = '19px Georgia, "Times New Roman", serif';
const LINE_H_BODY = 29;
const FONT_STANDFIRST = 'bold 20.5px Georgia, "Times New Roman", serif';
const LINE_H_STANDFIRST = 30;
const FONT_H2 = 'bold 25px Georgia, "Times New Roman", serif';
const LINE_H_H2 = 32;
const FONT_H3 = 'bold 20.5px Georgia, "Times New Roman", serif';
const LINE_H_H3 = 27;
const FONT_QUOTE = 'italic 600 20px Georgia, "Times New Roman", serif';
const LINE_H_QUOTE = 28;
const FONT_LIST = '18.5px Georgia, "Times New Roman", serif';
const LINE_H_LIST = 27;

function buildParagraphOps(
  ctx: CanvasRenderingContext2D,
  clean: string,
  isStandfirst: boolean,
  isDropCapPara: boolean
): ColumnOp[] {
  if (!clean) return [];
  if (isStandfirst) {
    const lines = wrapLines(ctx, clean, COL_WIDTH - 24, FONT_STANDFIRST);
    return [
      {
        cmd: { type: 'standfirst', lines },
        height: lines.length * LINE_H_STANDFIRST + 28,
      },
    ];
  }

  if (isDropCapPara && clean.length >= 45) {
    const firstChar = clean.charAt(0).toUpperCase();
    const rest = clean.slice(1).trimStart();
    const wrapBesideDrop = wrapLines(ctx, rest, COL_WIDTH - 56, FONT_BODY);
    const firstTwo = wrapBesideDrop.slice(0, 2);
    const consumedWords = firstTwo.join(' ').split(/\s+/).filter(Boolean).length;
    const allRestWords = rest.split(/\s+/).filter(Boolean);
    const remainderText = allRestWords.slice(consumedWords).join(' ').trim();
    const fullWidthLines = remainderText ? wrapLines(ctx, remainderText, COL_WIDTH, FONT_BODY) : [];
    // If very long, put dropCap head (2 lines + up to 14 lines) first, then chunk remainder cleanly
    const headChunk = fullWidthLines.slice(0, 14);
    const tailLines = fullWidthLines.slice(14);
    const headHeight = Math.max(2, firstTwo.length + headChunk.length) * LINE_H_BODY + 14;
    const ops: ColumnOp[] = [
      {
        cmd: {
          type: 'paragraph',
          lines: headChunk,
          dropCapChar: firstChar,
          dropCapRestLines: firstTwo,
        },
        height: headHeight,
      },
    ];
    for (let i = 0; i < tailLines.length; i += 18) {
      const slice = tailLines.slice(i, i + 18);
      const isLast = i + 18 >= tailLines.length;
      ops.push({
        cmd: { type: 'paragraph', lines: slice },
        height: slice.length * LINE_H_BODY + (isLast ? 14 : 0),
      });
    }
    return ops;
  }

  const lines = wrapLines(ctx, clean, COL_WIDTH, FONT_BODY);
  const ops: ColumnOp[] = [];
  // Chunk large paragraphs into <=18-line blocks so any huge 100+ page essay breaks smoothly at column/page ends
  for (let i = 0; i < lines.length; i += 18) {
    const slice = lines.slice(i, i + 18);
    const isLast = i + 18 >= lines.length;
    ops.push({
      cmd: { type: 'paragraph', lines: slice },
      height: slice.length * LINE_H_BODY + (isLast ? 14 : 0),
    });
  }
  return ops;
}

function drawTanzanianMasthead(
  ctx: CanvasRenderingContext2D,
  headlineLines: string[],
  authorName: string,
  dateLabel: string,
  sectionLabel: string,
  readMinutes: number,
  editionNumber: string,
  lang: 'sw' | 'en'
): number {
  let y = 32;

  // 1. Top Dark Charcoal Utility Strip (Mwananchi / HabariLeo authentic print bar)
  ctx.fillStyle = RULE_DARK;
  ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 30);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 11.5px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    lang === 'en' ? 'DAR ES SALAAM, TANZANIA · SPECIAL EDITION' : 'DAR ES SALAAM, TANZANIA · TOLEO MAALUM',
    MARGIN_X + 12,
    y + 15
  );
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FCD116';
  ctx.fillText('GAZETI LA MTANDAONI · MALOSHA', PAGE_WIDTH / 2, y + 15);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(
    lang === 'en' ? 'PRICE: FREE DIGITAL' : 'BEI: BURE MTANDAONI',
    PAGE_WIDTH - MARGIN_X - 12,
    y + 15
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  y += 30;

  // 2. Tanzanian National Flag Tricolor Accent Hairline Strip
  const segW = Math.floor(CONTENT_WIDTH / 4);
  ctx.fillStyle = TZ_GREEN;
  ctx.fillRect(MARGIN_X, y, segW, 5);
  ctx.fillStyle = TZ_GOLD;
  ctx.fillRect(MARGIN_X + segW, y, segW, 5);
  ctx.fillStyle = TZ_BLACK;
  ctx.fillRect(MARGIN_X + segW * 2, y, segW, 5);
  ctx.fillStyle = TZ_BLUE;
  ctx.fillRect(MARGIN_X + segW * 3, y, CONTENT_WIDTH - segW * 3, 5);
  y += 14;

  // 3. Classic Broadsheet Masthead Box: [M][A][L][O][S][H][A] + GAZETI LA MALOSHA + Edition Box
  const letters = ['M', 'A', 'L', 'O', 'S', 'H', 'A'];
  let lx = MARGIN_X;
  for (const ch of letters) {
    ctx.fillStyle = ACCENT_CRIMSON;
    ctx.fillRect(lx, y + 4, 28, 30);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ch, lx + 14, y + 20);
    lx += 32;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK_PRIMARY;
  ctx.font = '900 42px Georgia, "Times New Roman", serif';
  ctx.fillText(lang === 'en' ? 'MALOSHA LEO' : 'GAZETI LA MALOSHA', lx + 14, y + 32);

  // Right Edition Metadata Box
  ctx.strokeStyle = RULE_DARK;
  ctx.lineWidth = 1.5;
  ctx.fillStyle = PAPER_TINT;
  ctx.fillRect(PAGE_WIDTH - MARGIN_X - 246, y, 246, 40);
  ctx.strokeRect(PAGE_WIDTH - MARGIN_X - 246, y, 246, 40);

  ctx.textAlign = 'right';
  ctx.fillStyle = ACCENT_CRIMSON;
  ctx.font = '900 11px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${lang === 'en' ? 'ISSUE NO.' : 'NA.'} ${editionNumber} · ${readMinutes} MIN`,
    PAGE_WIDTH - MARGIN_X - 10,
    y + 15
  );
  ctx.fillStyle = INK_PRIMARY;
  ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(dateLabel.toUpperCase(), PAGE_WIDTH - MARGIN_X - 10, y + 32);
  ctx.textAlign = 'left';

  y += 50;

  // 4. Crimson Section & Kicker Banner Bar (Distinctive Tanzanian Front-Page Header)
  ctx.fillStyle = ACCENT_CRIMSON;
  ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 13.5px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `${lang === 'en' ? 'SPECIAL FEATURE' : 'HABARI KUU · MAKALA MAALUM'}  |  ${sectionLabel.toUpperCase()}`,
    MARGIN_X + 14,
    y + 16
  );
  ctx.textAlign = 'right';
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    lang === 'en' ? 'MALOSHA NEWSROOM' : 'DAWATI LA HABARI · TANZANIA',
    PAGE_WIDTH - MARGIN_X - 14,
    y + 16
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  y += 46;

  // 5. Monumental Cross-Column Banner Headline
  ctx.fillStyle = INK_PRIMARY;
  ctx.font = '900 46px Georgia, "Times New Roman", serif';
  for (const line of headlineLines) {
    ctx.fillText(line, MARGIN_X, y + 38);
    y += 53;
  }
  y += 8;

  // 6. Byline & Dateline Strip
  ctx.fillStyle = RULE_DARK;
  ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 1.5);
  ctx.fillStyle = PAPER_TINT;
  ctx.fillRect(MARGIN_X, y + 1.5, CONTENT_WIDTH, 32);
  ctx.fillStyle = ACCENT_CRIMSON;
  ctx.font = '900 13.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    lang === 'en' ? `BY ${authorName.toUpperCase()}` : `NA ${authorName.toUpperCase()} · MWANDISHI WETU`,
    MARGIN_X + 12,
    y + 22
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = INK_MUTED;
  ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(dateLabel, PAGE_WIDTH - MARGIN_X - 12, y + 22);
  ctx.textAlign = 'left';
  ctx.fillStyle = RULE_DARK;
  ctx.fillRect(MARGIN_X, y + 33.5, CONTENT_WIDTH, 1.5);

  return y + 48;
}

function drawTanzanianContinuationHeader(
  ctx: CanvasRenderingContext2D,
  headline: string,
  pageNumber: number,
  dateLabel: string,
  lang: 'sw' | 'en'
): number {
  let y = 34;

  // Thin Tanzania tricolor rule at top of continuation pages
  const segW = Math.floor(CONTENT_WIDTH / 4);
  ctx.fillStyle = TZ_GREEN;
  ctx.fillRect(MARGIN_X, y, segW, 3);
  ctx.fillStyle = TZ_GOLD;
  ctx.fillRect(MARGIN_X + segW, y, segW, 3);
  ctx.fillStyle = TZ_BLACK;
  ctx.fillRect(MARGIN_X + segW * 2, y, segW, 3);
  ctx.fillStyle = TZ_BLUE;
  ctx.fillRect(MARGIN_X + segW * 3, y, CONTENT_WIDTH - segW * 3, 3);
  y += 10;

  // Crimson page badge on left + Gazeti title + short headline + date
  ctx.fillStyle = ACCENT_CRIMSON;
  ctx.fillRect(MARGIN_X, y, 128, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 13px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    lang === 'en' ? `PAGE ${pageNumber}` : `UKURASA ${pageNumber}`,
    MARGIN_X + 64,
    y + 14
  );

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK_PRIMARY;
  ctx.font = '900 16px Georgia, "Times New Roman", serif';
  ctx.fillText(lang === 'en' ? 'MALOSHA LEO' : 'GAZETI LA MALOSHA', MARGIN_X + 142, y + 19);

  ctx.textAlign = 'right';
  ctx.fillStyle = INK_MUTED;
  ctx.font = '600 13px Georgia, "Times New Roman", serif';
  const shortHead = headline.length > 52 ? `${headline.slice(0, 49)}…` : headline;
  ctx.fillText(`${shortHead}  ·  ${dateLabel}`, PAGE_WIDTH - MARGIN_X, y + 19);
  ctx.textAlign = 'left';

  y += 35;
  ctx.fillStyle = RULE_DARK;
  ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 2);
  ctx.fillRect(MARGIN_X, y + 5, CONTENT_WIDTH, 1);
  return y + 22;
}

function drawTanzanianFooter(
  ctx: CanvasRenderingContext2D,
  pageNumber: number,
  totalPages: number,
  lang: 'sw' | 'en'
): void {
  const y = PAGE_HEIGHT - 50;
  ctx.fillStyle = RULE_DARK;
  ctx.fillRect(MARGIN_X, y, CONTENT_WIDTH, 1.5);
  ctx.fillStyle = INK_MUTED;
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    lang === 'en'
      ? 'Malosha Forums Newsroom · Official Tanzanian Broadsheet Edition'
      : 'Dawati la Habari la Malosha Forums · Toleo Rasmi la Gazeti Tanzania',
    MARGIN_X,
    y + 22
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = ACCENT_CRIMSON;
  ctx.font = '900 12.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    lang === 'en'
      ? `Page ${pageNumber} of ${totalPages}`
      : `Ukurasa ${pageNumber} kati ya ${totalPages}`,
    PAGE_WIDTH - MARGIN_X,
    y + 22
  );
  ctx.textAlign = 'left';
}

function renderColumnOp(
  ctx: CanvasRenderingContext2D,
  op: PlacedColumnOp,
  x: number
): void {
  let y = op.y;
  const c = op.cmd;

  if (c.type === 'standfirst') {
    const boxH = c.lines.length * LINE_H_STANDFIRST + 16;
    ctx.fillStyle = PAPER_TINT;
    ctx.fillRect(x, y, COL_WIDTH, boxH);
    ctx.fillStyle = ACCENT_CRIMSON;
    ctx.fillRect(x, y, 5, boxH);
    ctx.fillStyle = INK_PRIMARY;
    ctx.font = FONT_STANDFIRST;
    let sy = y + 24;
    for (const line of c.lines) {
      ctx.fillText(line, x + 14, sy);
      sy += LINE_H_STANDFIRST;
    }
    return;
  }

  if (c.type === 'h2') {
    y += 8;
    ctx.fillStyle = ACCENT_CRIMSON;
    ctx.fillRect(x, y, 48, 3.5);
    y += 10;
    ctx.fillStyle = INK_PRIMARY;
    ctx.font = FONT_H2;
    for (const line of c.lines) {
      ctx.fillText(line, x, y + 23);
      y += LINE_H_H2;
    }
    ctx.fillStyle = RULE_LIGHT;
    ctx.fillRect(x, y + 3, COL_WIDTH, 1);
    return;
  }

  if (c.type === 'h3') {
    y += 6;
    ctx.fillStyle = ACCENT_CRIMSON;
    ctx.fillRect(x, y + 8, 8, 8);
    ctx.fillStyle = ACCENT_NAVY;
    ctx.font = FONT_H3;
    for (const line of c.lines) {
      ctx.fillText(line, x + 16, y + 20);
      y += LINE_H_H3;
    }
    return;
  }

  if (c.type === 'quote') {
    const boxH = Math.max(1, c.lines.length) * LINE_H_QUOTE + 22;
    y += 6;
    ctx.fillStyle = PAPER_TINT;
    ctx.fillRect(x, y, COL_WIDTH, boxH);
    ctx.strokeStyle = RULE_LIGHT;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, COL_WIDTH, boxH);
    ctx.fillStyle = ACCENT_CRIMSON;
    ctx.fillRect(x, y, 6, boxH);
    ctx.fillStyle = INK_PRIMARY;
    ctx.font = FONT_QUOTE;
    let qy = y + 28;
    for (const line of c.lines) {
      ctx.fillText(line, x + 20, qy);
      qy += LINE_H_QUOTE;
    }
    return;
  }

  if (c.type === 'list_item') {
    if (c.isNumbered) {
      ctx.fillStyle = ACCENT_NAVY;
      ctx.fillRect(x, y + 3, 28, 22);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(c.marker.replace(/\.$/, ''), x + 14, y + 18);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = ACCENT_CRIMSON;
      ctx.fillRect(x + 4, y + 10, 7, 7);
    }
    ctx.fillStyle = INK_SECONDARY;
    ctx.font = FONT_LIST;
    const textX = x + (c.isNumbered ? 38 : 22);
    for (const line of c.lines) {
      ctx.fillText(line, textX, y + 20);
      y += LINE_H_LIST;
    }
    return;
  }

  if (c.type === 'image') {
    const drawW = Math.min(COL_WIDTH, Math.max(80, c.drawWidth || COL_WIDTH));
    const drawX = x + Math.round((COL_WIDTH - drawW) / 2);
    ctx.fillStyle = '#EFE8D8';
    ctx.fillRect(drawX, y, drawW, c.drawHeight);
    drawFullUncroppedImage(ctx, c.img, drawX, y, drawW, c.drawHeight);
    ctx.strokeStyle = RULE_DARK;
    ctx.lineWidth = 1.25;
    ctx.strokeRect(drawX, y, drawW, c.drawHeight);
    y += c.drawHeight;
    if (c.caption) {
      ctx.fillStyle = PAPER_TINT;
      ctx.fillRect(x, y, COL_WIDTH, 28);
      ctx.fillStyle = INK_SECONDARY;
      ctx.font = 'italic 12.5px Georgia, "Times New Roman", serif';
      const cap = c.caption.length > 68 ? `${c.caption.slice(0, 65)}…` : c.caption;
      ctx.fillText(cap, x + 8, y + 18);
    }
    return;
  }

  if (c.type === 'paragraph') {
    if (c.dropCapChar && c.dropCapRestLines) {
      ctx.fillStyle = ACCENT_CRIMSON;
      ctx.font = '900 56px Georgia, "Times New Roman", serif';
      ctx.fillText(c.dropCapChar, x, y + 46);
      ctx.fillStyle = INK_SECONDARY;
      ctx.font = FONT_BODY;
      for (const line of c.dropCapRestLines) {
        ctx.fillText(line, x + 52, y + 21);
        y += LINE_H_BODY;
      }
      if (c.dropCapRestLines.length < 2) {
        y += (2 - c.dropCapRestLines.length) * LINE_H_BODY;
      }
      for (const line of c.lines) {
        ctx.fillText(line, x, y + 21);
        y += LINE_H_BODY;
      }
    } else {
      ctx.fillStyle = INK_SECONDARY;
      ctx.font = FONT_BODY;
      for (const line of c.lines) {
        ctx.fillText(line, x, y + 21);
        y += LINE_H_BODY;
      }
    }
    return;
  }

  if (c.type === 'divider') {
    ctx.fillStyle = ACCENT_CRIMSON;
    ctx.font = 'bold 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('•   •   •', x + COL_WIDTH / 2, y + 18);
    ctx.textAlign = 'left';
    return;
  }

  if (c.type === 'tags') {
    ctx.fillStyle = RULE_LIGHT;
    ctx.fillRect(x, y, COL_WIDTH, 1);
    ctx.fillStyle = INK_MUTED;
    ctx.font = 'bold 12.5px system-ui, -apple-system, sans-serif';
    ctx.fillText(c.text, x, y + 20);
  }
}

export async function generateMakalaNewspaperPages(
  topic: Topic,
  lang: 'sw' | 'en' = 'sw'
): Promise<GeneratedNewspaperResult> {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const headline =
    topic.title.trim() || (lang === 'en' ? 'Featured Article' : 'Makala Maalum');
  const section = getMakalaSection(topic.tags || [], headline);
  const dateLabel = formatNewspaperDate(topic.createdAt, lang);
  const readMinutes = estimateReadMinutes(topic.body || '');
  const slug = safeSlug(headline);
  const editionNumber = (topic.id || '001').slice(-4).toUpperCase();
  const revokeQueue: string[] = [];

  try {
    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = PAGE_WIDTH;
    measureCanvas.height = 100;
    const mctx = measureCanvas.getContext('2d')!;

    // 1. Headline metrics for Page 1 masthead
    const headlineLines = wrapLines(
      mctx,
      headline,
      CONTENT_WIDTH,
      '900 46px Georgia, "Times New Roman", serif'
    );
    const authorName = (topic.authorName || 'Mwandishi wa Malosha').trim();
    // Estimate exact height used by masthead + headline + byline
    const mastheadBottomY =
      32 + // top bar start
      30 + // dark strip
      14 + // tricolor + gap
      50 + // masthead block
      46 + // crimson section strip + gap
      headlineLines.length * 53 +
      8 + // headline gap
      48; // byline box

    // 2. Load Lead Cover Photo
    const rawCover = topic.coverImage
      ? resolveMakalaCover(topic.coverImage)
      : extractFirstMarkdownImageUrl(topic.body || '');
    let bannerLeadPhoto: PagePlan['bannerLeadPhoto'] = null;
    const colOps: ColumnOp[] = [];

    const maxSafeColImageH = PAGE_HEIGHT - FOOTER_RESERVE - 104 - 56;
    const fitColumnDimensions = (natW: number, natH: number): { drawWidth: number; drawHeight: number } => {
      const rawColH = Math.max(40, Math.round((natH * COL_WIDTH) / natW));
      if (rawColH <= maxSafeColImageH) {
        return { drawWidth: COL_WIDTH, drawHeight: rawColH };
      }
      const drawHeight = maxSafeColImageH;
      const drawWidth = Math.max(120, Math.round((drawHeight * natW) / natH));
      return { drawWidth, drawHeight };
    };

    if (rawCover) {
      const coverImg = await loadImageBitmapSafe(rawCover, origin, revokeQueue);
      if (coverImg && coverImg.naturalWidth > 0 && coverImg.naturalHeight > 0) {
        const capText =
          lang === 'en'
            ? `Photo: Malosha Leo · ${headline}`
            : `Picha: Gazeti la Malosha · ${headline}`;
        const rawFullBannerH = Math.round((coverImg.naturalHeight * CONTENT_WIDTH) / coverImg.naturalWidth);
        if (rawFullBannerH <= 760 && mastheadBottomY + rawFullBannerH + 140 <= PAGE_HEIGHT - FOOTER_RESERVE) {
          // Landscape/standard photo fits full two-column banner cleanly without any cropping
          bannerLeadPhoto = {
            img: coverImg,
            caption: capText,
            drawWidth: CONTENT_WIDTH,
            drawHeight: rawFullBannerH,
          };
        } else {
          // Square, portrait, or tall poster cover -> full uncropped frame inside Column 1
          const { drawWidth, drawHeight } = fitColumnDimensions(
            coverImg.naturalWidth,
            coverImg.naturalHeight
          );
          colOps.push({
            cmd: { type: 'image', img: coverImg, caption: capText, drawWidth, drawHeight },
            height: drawHeight + 44,
          });
        }
      }
    }

    // 3. Convert ALL body blocks into column-width ColumnOps (supports 1 to 100+ pages cleanly)
    const blocks = parseEditorialBlocks(topic.body || '');
    const hasStandfirst =
      blocks.length >= 2 && blocks[0].type === 'paragraph' && blocks[0].text.length <= 360;
    const dropCapIdx = blocks.findIndex(
      (b, idx) => idx >= (hasStandfirst ? 1 : 0) && b.type === 'paragraph' && b.text.length >= 45
    );

    for (let i = 0; i < blocks.length; i += 1) {
      const b = blocks[i];

      if (b.type === 'image') {
        if (rawCover && b.url === rawCover) continue;
        const inlineImg = await loadImageBitmapSafe(b.url, origin, revokeQueue);
        if (inlineImg && inlineImg.naturalWidth > 0 && inlineImg.naturalHeight > 0) {
          const { drawWidth, drawHeight } = fitColumnDimensions(
            inlineImg.naturalWidth,
            inlineImg.naturalHeight
          );
          const caption = b.caption ? stripInlineFormattingForPrint(b.caption) : '';
          colOps.push({
            cmd: { type: 'image', img: inlineImg, caption, drawWidth, drawHeight },
            height: drawHeight + (caption ? 44 : 18),
          });
        }
        continue;
      }

      if (b.type === 'h2') {
        const lines = wrapLines(mctx, stripInlineFormattingForPrint(b.text), COL_WIDTH, FONT_H2);
        colOps.push({
          cmd: { type: 'h2', lines },
          height: 22 + lines.length * LINE_H_H2 + 12,
        });
        continue;
      }

      if (b.type === 'h3') {
        const lines = wrapLines(mctx, stripInlineFormattingForPrint(b.text), COL_WIDTH - 16, FONT_H3);
        colOps.push({
          cmd: { type: 'h3', lines },
          height: 14 + lines.length * LINE_H_H3 + 10,
        });
        continue;
      }

      if (b.type === 'quote') {
        const quoteText = b.lines.map(stripInlineFormattingForPrint).join(' ');
        const lines = wrapLines(mctx, `“${quoteText}”`, COL_WIDTH - 40, FONT_QUOTE);
        colOps.push({
          cmd: { type: 'quote', lines },
          height: 16 + Math.max(1, lines.length) * LINE_H_QUOTE + 22,
        });
        continue;
      }

      if (b.type === 'divider') {
        colOps.push({ cmd: { type: 'divider' }, height: 28 });
        continue;
      }

      if (b.type === 'bullets') {
        for (const item of b.items) {
          const cleanItem = stripInlineFormattingForPrint(item);
          const lines = wrapLines(mctx, cleanItem, COL_WIDTH - 24, FONT_LIST);
          colOps.push({
            cmd: { type: 'list_item', marker: '▪', lines, isNumbered: false },
            height: lines.length * LINE_H_LIST + 8,
          });
        }
        continue;
      }

      if (b.type === 'numbered') {
        for (const item of b.items) {
          const cleanItem = stripInlineFormattingForPrint(item.text);
          const lines = wrapLines(mctx, cleanItem, COL_WIDTH - 40, FONT_LIST);
          colOps.push({
            cmd: { type: 'list_item', marker: `${item.num}.`, lines, isNumbered: true },
            height: lines.length * LINE_H_LIST + 10,
          });
        }
        continue;
      }

      if (b.type === 'paragraph') {
        const clean = stripInlineFormattingForPrint(b.text);
        const pOps = buildParagraphOps(
          mctx,
          clean,
          hasStandfirst && i === 0,
          i === dropCapIdx
        );
        colOps.push(...pOps);
      }
    }

    const cleanTags = (topic.tags || []).filter((t) => !t.startsWith('__'));
    if (cleanTags.length > 0) {
      colOps.push({
        cmd: {
          type: 'tags',
          text: `${lang === 'en' ? 'Topics:' : 'Mada Husika:'} ${cleanTags.map((t) => `#${t}`).join('  ')}`,
        },
        height: 32,
      });
    }

    // 4. Paginate ALL ops across 2 newspaper columns per broadsheet page (unlimited pages: 1..100+)
    const page1ColumnsTop =
      mastheadBottomY + (bannerLeadPhoto ? bannerLeadPhoto.drawHeight + 48 : 4);
    const contColumnsTop = 104;
    const limitY = PAGE_HEIGHT - FOOTER_RESERVE;

    const pagePlans: PagePlan[] = [];
    let currentPage: PagePlan = {
      isFirstPage: true,
      bannerLeadPhoto,
      columnsTopY: page1ColumnsTop,
      ops: [],
    };
    let activeCol: 0 | 1 = 0;
    let curY = page1ColumnsTop;

    // If Page 1 lead photo leaves very little space (< 160px), move column start cleanly to Page 2
    if (curY + 140 > limitY && colOps.length > 0) {
      pagePlans.push(currentPage);
      currentPage = {
        isFirstPage: false,
        bannerLeadPhoto: null,
        columnsTopY: contColumnsTop,
        ops: [],
      };
      activeCol = 0;
      curY = contColumnsTop;
    }

    for (const item of colOps) {
      if (curY + item.height > limitY && (curY > currentPage.columnsTopY || activeCol === 1)) {
        if (activeCol === 0) {
          activeCol = 1;
          curY = currentPage.columnsTopY;
        } else {
          pagePlans.push(currentPage);
          currentPage = {
            isFirstPage: false,
            bannerLeadPhoto: null,
            columnsTopY: contColumnsTop,
            ops: [],
          };
          activeCol = 0;
          curY = contColumnsTop;
        }
      }

      currentPage.ops.push({
        cmd: item.cmd,
        height: item.height,
        col: activeCol,
        y: curY,
      });
      curY += item.height;
    }

    if (currentPage.ops.length > 0 || pagePlans.length === 0) {
      pagePlans.push(currentPage);
    }

    // 5. Render each planned page into a lean high-res JPEG canvas (supports 100+ pages smoothly)
    const totalPages = pagePlans.length;
    const generatedPages: GeneratedNewspaperPage[] = [];

    for (let pIdx = 0; pIdx < totalPages; pIdx += 1) {
      const plan = pagePlans[pIdx];
      const canvas = document.createElement('canvas');
      canvas.width = PAGE_WIDTH;
      canvas.height = PAGE_HEIGHT;
      const ctx = canvas.getContext('2d')!;

      // Cream Tanzanian broadsheet paper stock + outer hairline frame
      ctx.fillStyle = PAPER_BG;
      ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
      ctx.strokeStyle = RULE_LIGHT;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(18, 18, PAGE_WIDTH - 36, PAGE_HEIGHT - 36);

      if (plan.isFirstPage) {
        let yAfterMast = drawTanzanianMasthead(
          ctx,
          headlineLines,
          authorName,
          dateLabel,
          section,
          readMinutes,
          editionNumber,
          lang
        );

        if (plan.bannerLeadPhoto) {
          const bp = plan.bannerLeadPhoto;
          const bannerW = bp.drawWidth || CONTENT_WIDTH;
          const bannerX = MARGIN_X + Math.round((CONTENT_WIDTH - bannerW) / 2);
          ctx.fillStyle = '#EFE8D8';
          ctx.fillRect(bannerX, yAfterMast, bannerW, bp.drawHeight);
          drawFullUncroppedImage(ctx, bp.img, bannerX, yAfterMast, bannerW, bp.drawHeight);
          ctx.strokeStyle = RULE_DARK;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bannerX, yAfterMast, bannerW, bp.drawHeight);
          yAfterMast += bp.drawHeight;

          ctx.fillStyle = PAPER_TINT;
          ctx.fillRect(MARGIN_X, yAfterMast, CONTENT_WIDTH, 28);
          ctx.fillStyle = INK_SECONDARY;
          ctx.font = 'italic 13px Georgia, "Times New Roman", serif';
          const cap = bp.caption.length > 108 ? `${bp.caption.slice(0, 105)}…` : bp.caption;
          ctx.fillText(cap, MARGIN_X + 12, yAfterMast + 19);
          ctx.fillStyle = RULE_LIGHT;
          ctx.fillRect(MARGIN_X, yAfterMast + 34, CONTENT_WIDTH, 1.5);
        }
      } else {
        drawTanzanianContinuationHeader(ctx, headline, pIdx + 1, dateLabel, lang);
      }

      // Draw crisp center vertical column rule between left & right newspaper columns
      const hasRightColOps = plan.ops.some((o) => o.col === 1);
      if (plan.ops.length > 0) {
        const dividerX = MARGIN_X + COL_WIDTH + Math.floor(COL_GAP / 2);
        const maxBottomY = Math.min(
          PAGE_HEIGHT - FOOTER_RESERVE - 8,
          Math.max(
            plan.columnsTopY + 120,
            ...plan.ops.map((o) => o.y + o.height)
          )
        );
        if (hasRightColOps || maxBottomY > plan.columnsTopY + 60) {
          ctx.fillStyle = RULE_LIGHT;
          ctx.fillRect(dividerX, plan.columnsTopY, 1.25, maxBottomY - plan.columnsTopY);
        }
      }

      // Render left & right column operations
      for (const op of plan.ops) {
        const x = op.col === 0 ? MARGIN_X : MARGIN_X + COL_WIDTH + COL_GAP;
        renderColumnOp(ctx, op, x);
      }

      drawTanzanianFooter(ctx, pIdx + 1, totalPages, lang);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Canvas export failed'))),
          'image/jpeg',
          0.9
        );
      });
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const filename =
        totalPages === 1
          ? `malosha-gazeti-${slug}.jpg`
          : `malosha-gazeti-${slug}-uk${pIdx + 1}.jpg`;

      generatedPages.push({
        pageNumber: pIdx + 1,
        totalPages,
        dataUrl,
        blob,
        filename,
        width: PAGE_WIDTH,
        height: PAGE_HEIGHT,
      });

      // Yield briefly every 12 pages so large 100+ page exports keep UI responsive
      if ((pIdx + 1) % 12 === 0) {
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }

    return {
      pages: generatedPages,
      headline,
      pdfFilename: `malosha-gazeti-${slug}.pdf`,
    };
  } finally {
    for (const u of revokeQueue) {
      URL.revokeObjectURL(u);
    }
  }
}

export function exportMakalaNewspaperPdf(result: GeneratedNewspaperResult): void {
  if (!result.pages || result.pages.length === 0) return;

  // Convert 1240x1754 px broadsheet to exact A4 points (595.2 x 841.9 pt)
  const ptScale = 595.2 / PAGE_WIDTH;
  const pageWPt = Math.round(PAGE_WIDTH * ptScale * 100) / 100;
  const pageHPt = Math.round(PAGE_HEIGHT * ptScale * 100) / 100;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: [pageWPt, pageHPt],
    compress: true,
  });

  result.pages.forEach((pg, index) => {
    if (index > 0) {
      pdf.addPage([pageWPt, pageHPt], 'portrait');
    }
    pdf.addImage(pg.dataUrl, 'JPEG', 0, 0, pageWPt, pageHPt, undefined, 'FAST');
  });

  const pdfBlob = pdf.output('blob');
  const url = URL.createObjectURL(pdfBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = result.pdfFilename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 6000);
}

export function triggerNewspaperPageDownload(page: GeneratedNewspaperPage): void {
  const url = URL.createObjectURL(page.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = page.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
