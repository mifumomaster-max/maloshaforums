import { extractDisplayMathBlocks } from '../components/FormulaRenderer';

export interface ParsedTable {
  headers: string[];
  rows: string[][];
}

export type PosterLayoutMode = 'social_quote' | 'classic';
export type PosterThemeId =
  | 'social_dark'
  | 'social_light'
  | 'emerald'
  | 'navy'
  | 'gold'
  | 'editorial'
  | 'crimson';
export type PosterAspect = 'portrait' | 'square';

export interface PosterSpec {
  layoutMode?: PosterLayoutMode;
  title: string;
  subtitle: string;
  highlights: string[];
  dateOrMeta?: string;
  cta?: string;
  brand?: string;
  theme: PosterThemeId;
  aspect: PosterAspect;
  backgroundImageUrl?: string;
  authorName?: string;
  authorHandle?: string;
  verified?: boolean;
  avatarImageUrl?: string;
  quoteText?: string;
  photoImageUrl?: string;
  originalPhotoUrl?: string;
  timestampLabel?: string;
  viewsLabel?: string;
}

export const POSTER_THEMES: Record<
  PosterThemeId,
  {
    label: string;
    bgFrom: string;
    bgTo: string;
    accent: string;
    accentText: string;
    text: string;
    muted: string;
    cardBg: string;
    swatch: string;
  }
> = {
  social_dark: {
    label: 'Nyeusi (X-Card)',
    bgFrom: '#000000',
    bgTo: '#000000',
    accent: '#1D9BF0',
    accentText: '#FFFFFF',
    text: '#FFFFFF',
    muted: '#71767B',
    cardBg: 'rgba(255,255,255,0.06)',
    swatch: '#000000',
  },
  social_light: {
    label: 'Nyeupe (X-Card)',
    bgFrom: '#FFFFFF',
    bgTo: '#FFFFFF',
    accent: '#1D9BF0',
    accentText: '#FFFFFF',
    text: '#0F1419',
    muted: '#536471',
    cardBg: 'rgba(15,20,25,0.04)',
    swatch: '#F8FAFC',
  },
  emerald: {
    label: 'Emerald',
    bgFrom: '#064E46',
    bgTo: '#0B2B3C',
    accent: '#F59E0B',
    accentText: '#0A1E33',
    text: '#FFFFFF',
    muted: '#CCFBF1',
    cardBg: 'rgba(255,255,255,0.10)',
    swatch: '#075E54',
  },
  navy: {
    label: 'Navy Chuo',
    bgFrom: '#0A1E33',
    bgTo: '#163A5F',
    accent: '#38BDF8',
    accentText: '#061A2B',
    text: '#FFFFFF',
    muted: '#BAE6FD',
    cardBg: 'rgba(255,255,255,0.09)',
    swatch: '#0E2640',
  },
  gold: {
    label: 'Dhahabu',
    bgFrom: '#1C1917',
    bgTo: '#451A03',
    accent: '#FACC15',
    accentText: '#1C1917',
    text: '#FFFBEB',
    muted: '#FDE68A',
    cardBg: 'rgba(250,204,21,0.10)',
    swatch: '#B45309',
  },
  editorial: {
    label: 'Nyeupe Safi',
    bgFrom: '#FFFFFF',
    bgTo: '#F1F5F9',
    accent: '#075E54',
    accentText: '#FFFFFF',
    text: '#0E2640',
    muted: '#475569',
    cardBg: 'rgba(7,94,84,0.06)',
    swatch: '#E2E8F0',
  },
  crimson: {
    label: 'Crimson',
    bgFrom: '#4C0519',
    bgTo: '#1E1B4B',
    accent: '#FB7185',
    accentText: '#2A0410',
    text: '#FFFFFF',
    muted: '#FECDD3',
    cardBg: 'rgba(255,255,255,0.09)',
    swatch: '#9F1239',
  },
};

export interface CompressedImageAttachment {
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  base64: string;
  width?: number;
  height?: number;
  ocrText?: string;
  localSummary?: string;
}

interface NativeTextDetector {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue?: string }>>;
}

type WindowWithTextDetector = Window & {
  TextDetector?: new () => NativeTextDetector;
};

function describeAverageRgb(r: number, g: number, b: number): string {
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max === 0 ? 0 : (max - min) / max;
  if (sat < 0.14) {
    if (brightness > 215) return 'nyeupe/angavu';
    if (brightness > 145) return 'kijivu nyepesi';
    if (brightness > 75) return 'kijivu nzito';
    return 'nyeusi/giza';
  }
  if (r >= g && r >= b) {
    return g > 145 ? 'njano/rangi ya machungwa' : 'nyekundu/kahawia';
  }
  if (g >= r && g >= b) {
    return b > 145 ? 'samawati/bluu-kijani' : 'kijani';
  }
  return r > 145 ? 'zambarau' : 'bluu';
}

async function extractLocalImageDetails(
  canvas: HTMLCanvasElement,
  width: number,
  height: number
): Promise<{ ocrText?: string; localSummary: string }> {
  let colorTone = '';
  try {
    const sample = document.createElement('canvas');
    sample.width = 24;
    sample.height = 24;
    const sCtx = sample.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(canvas, 0, 0, 24, 24);
      const data = sCtx.getImageData(0, 0, 24, 24).data;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      const count = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        rSum += data[i];
        gSum += data[i + 1];
        bSum += data[i + 2];
      }
      if (count > 0) {
        colorTone = describeAverageRgb(rSum / count, gSum / count, bSum / count);
      }
    }
  } catch {
    // Skip sampling errors
  }

  let ocrText: string | undefined;
  try {
    const win = window as WindowWithTextDetector;
    if (typeof win.TextDetector === 'function') {
      const detector = new win.TextDetector();
      const blocks = await detector.detect(canvas);
      const lines = blocks
        .map((b) => (typeof b.rawValue === 'string' ? b.rawValue.trim() : ''))
        .filter(Boolean);
      if (lines.length > 0) {
        ocrText = lines.join('\n').slice(0, 6000);
      }
    }
  } catch {
    // Native OCR unavailable or declined by browser
  }

  const orientation = width > height ? 'mlalo (landscape)' : height > width ? 'wima (portrait)' : 'mraba (square)';
  const parts = [`Vipimo: ${width}×${height}px (${orientation})`];
  if (colorTone) parts.push(`Rangi kuu ya jumla: ${colorTone}`);
  if (ocrText) parts.push(`Maandishi yaliyosomwa kwenye picha (OCR):\n${ocrText}`);

  return {
    ocrText,
    localSummary: parts.join(' | '),
  };
}

export async function readImageAttachment(
  file: File,
  maxEdge = 1024,
  quality = 0.72
): Promise<CompressedImageAttachment> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Imeshindikana kusoma picha.'));
    reader.readAsDataURL(file);
  });

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Faili la picha halikufunguka.'));
      el.src = dataUrl;
    });

    const ratio = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        name: file.name,
        mimeType: file.type || 'image/jpeg',
        size: file.size,
        dataUrl,
        base64: dataUrl.split(',')[1] || '',
      };
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const details = await extractLocalImageDetails(canvas, width, height);

    let compressedUrl = canvas.toDataURL('image/jpeg', quality);
    let base64 = compressedUrl.split(',')[1] || '';
    // Keep image payload compact (~450KB max) so Worker / proxy requests never stall on mobile networks
    if (base64.length > 620000) {
      compressedUrl = canvas.toDataURL('image/jpeg', 0.56);
      base64 = compressedUrl.split(',')[1] || '';
    }
    const approxSize = Math.round((base64.length * 3) / 4);

    return {
      name: file.name,
      mimeType: 'image/jpeg',
      size: approxSize,
      dataUrl: compressedUrl,
      base64,
      width,
      height,
      ocrText: details.ocrText,
      localSummary: details.localSummary,
    };
  } catch {
    return {
      name: file.name,
      mimeType: file.type || 'image/jpeg',
      size: file.size,
      dataUrl,
      base64: dataUrl.split(',')[1] || '',
    };
  }
}

export async function extractTextFromPdfFile(
  file: File,
  maxPages = 15,
  maxChars = 18000
): Promise<string> {
  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
  const buf = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buf) });
  const pdf = await loadingTask.promise;
  const pageCount = Math.min(pdf.numPages, maxPages);
  const parts: string[] = [];
  let total = 0;

  for (let p = 1; p <= pageCount; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (pageText) {
      const chunk = `[Ukurasa ${p}]\n${pageText}`;
      parts.push(chunk);
      total += chunk.length;
      if (total >= maxChars) break;
    }
  }

  const joined = parts.join('\n\n').slice(0, maxChars);
  if (!joined.trim()) {
    throw new Error(
      'PDF hii inaonekana haina maandishi yanayosomeka (labda ni picha iliyoskaniwa). Jaribu kupakia picha yake moja kwa moja.'
    );
  }
  return joined;
}

export function isMarkdownTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cleaned = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const cells = cleaned.split('|').map((c) => c.trim());
  return cells.length >= 1 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

export function parseMarkdownTables(markdown: string): ParsedTable[] {
  const lines = markdown.split(/\r?\n/);
  const tables: ParsedTable[] = [];
  let i = 0;

  while (i < lines.length) {
    const headerLine = lines[i]?.trim() || '';
    const sepLine = lines[i + 1]?.trim() || '';
    if (headerLine.includes('|') && isMarkdownTableSeparator(sepLine)) {
      const headers = splitMarkdownTableRow(headerLine);
      const rows: string[][] = [];
      let j = i + 2;
      while (j < lines.length) {
        const rowLine = lines[j]?.trim() || '';
        if (!rowLine || !rowLine.includes('|')) break;
        const cells = splitMarkdownTableRow(rowLine);
        while (cells.length < headers.length) cells.push('');
        rows.push(cells.slice(0, headers.length));
        j += 1;
      }
      if (headers.length > 0 && rows.length > 0) {
        tables.push({ headers, rows });
      }
      i = j;
      continue;
    }
    i += 1;
  }

  return tables;
}

function extractBracedArg(str: string, startIdx: number): { content: string; nextIdx: number } | null {
  if (str[startIdx] !== '{') return null;
  let i = startIdx + 1;
  let depth = 1;
  while (i < str.length && depth > 0) {
    if (str[i] === '\\') {
      i += 2;
      continue;
    }
    if (str[i] === '{') depth += 1;
    else if (str[i] === '}') depth -= 1;
    i += 1;
  }
  if (depth !== 0) return null;
  return { content: str.slice(startIdx + 1, i - 1), nextIdx: i };
}

function replaceLatexTwoArgFrac(input: string): string {
  let out = input;
  let safety = 0;
  while (out.includes('\\frac') && safety < 24) {
    safety += 1;
    const idx = out.indexOf('\\frac');
    let cursor = idx + 5;
    while (cursor < out.length && out[cursor] === ' ') cursor += 1;
    const num = extractBracedArg(out, cursor);
    if (!num) break;
    let denStart = num.nextIdx;
    while (denStart < out.length && out[denStart] === ' ') denStart += 1;
    const den = extractBracedArg(out, denStart);
    if (!den) break;
    const cleanNum = num.content.trim();
    const cleanDen = den.content.trim();
    const numWrap = /[+\-\s]/.test(cleanNum) ? `(${cleanNum})` : cleanNum;
    const denWrap = /[+\-\s]/.test(cleanDen) ? `(${cleanDen})` : cleanDen;
    out = `${out.slice(0, idx)}${numWrap} / ${denWrap}${out.slice(den.nextIdx)}`;
  }
  return out;
}

function replaceSingleArgLatexCmd(input: string, cmd: string, fmt: (inner: string) => string): string {
  let out = input;
  let safety = 0;
  while (out.includes(cmd) && safety < 32) {
    safety += 1;
    const idx = out.indexOf(cmd);
    let cursor = idx + cmd.length;
    while (cursor < out.length && out[cursor] === ' ') cursor += 1;
    const arg = extractBracedArg(out, cursor);
    if (!arg) break;
    out = `${out.slice(0, idx)}${fmt(arg.content)}${out.slice(arg.nextIdx)}`;
  }
  return out;
}

function normalizeUnicodeForJsPdfWinAnsi(text: string): string {
  return text
    .replace(/\u2212/g, '-')
    .replace(/[→⟶⟹]/g, ' -> ')
    .replace(/[⇌⇄]/g, ' <=> ')
    .replace(/↔/g, ' <-> ')
    .replace(/⇒/g, ' => ')
    .replace(/⇔/g, ' <=> ')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~')
    .replace(/∞/g, 'infinity')
    .replace(/∝/g, 'proportional to')
    .replace(/√/g, 'sqrt')
    .replace(/∑/g, 'Sum')
    .replace(/∫/g, 'Integral')
    .replace(/Δ/g, 'Delta')
    .replace(/δ/g, 'delta')
    .replace(/θ|Θ/g, 'theta')
    .replace(/π|Π/g, 'pi')
    .replace(/λ/g, 'lambda')
    .replace(/ρ/g, 'rho')
    .replace(/σ|Σ/g, 'sigma')
    .replace(/ω/g, 'omega')
    .replace(/Ω/g, 'Ohm')
    .replace(/α/g, 'alpha')
    .replace(/β/g, 'beta')
    .replace(/γ/g, 'gamma')
    .replace(/₀/g, '0')
    .replace(/₁/g, '1')
    .replace(/₂/g, '2')
    .replace(/₃/g, '3')
    .replace(/₄/g, '4')
    .replace(/₅/g, '5')
    .replace(/₆/g, '6')
    .replace(/₇/g, '7')
    .replace(/₈/g, '8')
    .replace(/₉/g, '9')
    .replace(/⁰/g, '^0')
    .replace(/⁴/g, '^4')
    .replace(/⁵/g, '^5')
    .replace(/⁶/g, '^6')
    .replace(/⁷/g, '^7')
    .replace(/⁸/g, '^8')
    .replace(/⁹/g, '^9')
    .replace(/⁺/g, '+')
    .replace(/⁻/g, '-')
    .replace(/[ ]{2,}/g, ' ')
    .trim();
}

export function formatFormulaForPdf(rawFormula: string): string {
  let s = rawFormula.trim();
  s = replaceSingleArgLatexCmd(s, '\\ce', (inner) =>
    inner
      .replace(/->/g, ' -> ')
      .replace(/<=>/g, ' <=> ')
      .replace(/<->/g, ' <-> ')
      .replace(/\^\{([^}]+)\}/g, '^($1)')
      .replace(/[{}]/g, '')
  );
  s = replaceSingleArgLatexCmd(s, '\\pu', (inner) => inner.replace(/[{}]/g, ''));
  s = replaceLatexTwoArgFrac(s);
  s = replaceSingleArgLatexCmd(s, '\\sqrt', (inner) => `sqrt(${inner})`);
  s = replaceSingleArgLatexCmd(s, '\\text', (inner) => inner);
  s = replaceSingleArgLatexCmd(s, '\\mathrm', (inner) => inner);
  s = replaceSingleArgLatexCmd(s, '\\mathbf', (inner) => inner);
  s = replaceSingleArgLatexCmd(s, '\\mathit', (inner) => inner);

  s = s
    .replace(/\\begin\{(?:equation\*?|align\*?|aligned|gather\*?|gathered|cases)\}/g, '')
    .replace(/\\end\{(?:equation\*?|align\*?|aligned|gather\*?|gathered|cases)\}/g, '')
    .replace(/\\\\/g, '; ')
    .replace(/\\(?:left|right|big|Big)\b/g, '')
    .replace(/\\times\b/g, ' × ')
    .replace(/\\cdot\b/g, ' · ')
    .replace(/\\div\b/g, ' ÷ ')
    .replace(/\\pm\b/g, ' ± ')
    .replace(/\^\\circ|\\degree\b/g, '°')
    .replace(/\\mu\b/g, 'µ')
    .replace(/\\Delta\b/g, 'Delta ')
    .replace(/\\delta\b/g, 'delta ')
    .replace(/\\theta\b/g, 'theta')
    .replace(/\\Theta\b/g, 'Theta')
    .replace(/\\pi\b/g, 'pi')
    .replace(/\\alpha\b/g, 'alpha')
    .replace(/\\beta\b/g, 'beta')
    .replace(/\\gamma\b/g, 'gamma')
    .replace(/\\lambda\b/g, 'lambda')
    .replace(/\\rho\b/g, 'rho')
    .replace(/\\sigma\b/g, 'sigma')
    .replace(/\\Sigma\b/g, 'Sigma')
    .replace(/\\omega\b/g, 'omega')
    .replace(/\\Omega\b/g, 'Ohm')
    .replace(/\\phi\b/g, 'phi')
    .replace(/\\epsilon\b/g, 'epsilon')
    .replace(/\\(?:sin|cos|tan|cot|sec|csc|log|ln)\b/g, (m) => m.slice(1))
    .replace(/\\le\b/g, '<=')
    .replace(/\\ge\b/g, '>=')
    .replace(/\\ne\b/g, '!=')
    .replace(/\\approx\b/g, '~')
    .replace(/\\infty\b/g, 'infinity')
    .replace(/\\(?:rightarrow|to)\b/g, ' -> ')
    .replace(/\\Rightarrow\b/g, ' => ')
    .replace(/\\rightleftharpoons\b/g, ' <=> ')
    .replace(/\\int\b/g, 'Integral ')
    .replace(/\\sum\b/g, 'Sum ')
    .replace(/\^\{1\}|\^1\b/g, '¹')
    .replace(/\^\{2\}|\^2\b/g, '²')
    .replace(/\^\{3\}|\^3\b/g, '³')
    .replace(/\^\{([^}]+)\}/g, '^($1)')
    .replace(/_\{([^}]+)\}/g, '$1')
    .replace(/_([A-Za-z0-9]+)/g, '$1')
    .replace(/\\([A-Za-z]+)/g, '$1')
    .replace(/[$\\{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return normalizeUnicodeForJsPdfWinAnsi(s);
}

function cleanInlineForExport(text: string): string {
  // First resolve inline LaTeX blocks (`$$...$$`, `$...$`, `\[...\]`, `\(...\)`, `\ce{...}`)
  let cleaned = text
    .replace(/\$\$([\s\S]+?)\$\$/g, (_m, expr) => formatFormulaForPdf(String(expr)))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_m, expr) => formatFormulaForPdf(String(expr)))
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, expr) => formatFormulaForPdf(String(expr)))
    .replace(/(?<!\\)\$(?!\s)((?:\\.|[^$\n])+?)(?<!\s)\$/g, (_m, expr) =>
      formatFormulaForPdf(String(expr))
    );

  // Also format any leftover bare \ce{...} or inline LaTeX commands
  if (/\\(?:ce|pu|frac|sqrt|Delta|theta|sin|cos|tan|times|cdot|pi)\b/.test(cleaned)) {
    cleaned = formatFormulaForPdf(cleaned);
  }

  // Strip Markdown tokens cleanly without leaving orphan `*`, `#`, `$`, or `` ` ``
  cleaned = cleaned
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)')
    .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s*/, '')
    .replace(/(^|\s)\*{1,3}(?=\S)/g, '$1')
    .replace(/(?<=\S)\*{1,3}(\s|$)/g, '$1')
    .replace(/\$\$/g, '')
    .trim();

  return normalizeUnicodeForJsPdfWinAnsi(cleaned);
}

function safeFileSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'malosha-ai-notes'
  );
}

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function stripPosterJsonBlock(content: string): string {
  return content.replace(/```poster\s*[\s\S]*?```/gi, '').trim();
}

/**
 * Generates a clean, formatted Excel workbook (.xls SpreadsheetML) with styled headers,
 * borders, auto column widths, and one worksheet per table (or a structured Notes sheet).
 */
export function exportAiResponseToExcel(content: string, title = 'Malosha AI Notes'): void {
  const cleanContent = stripPosterJsonBlock(content);
  const tables = parseMarkdownTables(cleanContent);

  const worksheets: Array<{ name: string; headers: string[]; rows: string[][] }> = [];

  if (tables.length > 0) {
    tables.forEach((t, idx) => {
      worksheets.push({
        name: tables.length === 1 ? 'Jedwali' : `Jedwali ${idx + 1}`,
        headers: t.headers.map(cleanInlineForExport),
        rows: t.rows.map((r) => r.map(cleanInlineForExport)),
      });
    });
  } else {
    const lines = cleanContent.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    let currentSection = 'Muhtasari';
    const structuredRows: string[][] = [];
    for (const line of lines) {
      const hMatch = line.match(/^#{1,3}\s+(.+)$/);
      if (hMatch) {
        currentSection = cleanInlineForExport(hMatch[1]);
        continue;
      }
      if (/^```/.test(line) || /^-{3,}$/.test(line)) continue;
      const itemText = cleanInlineForExport(line.replace(/^([-*•]|\d+[.)])\s+/, ''));
      if (itemText) {
        structuredRows.push([currentSection, itemText]);
      }
    }
    worksheets.push({
      name: 'Notes',
      headers: ['Sehemu', 'Maelezo'],
      rows: structuredRows.length > 0 ? structuredRows : [['Maelezo', cleanInlineForExport(cleanContent)]],
    });
  }

  const sheetsXml = worksheets
    .map((sheet) => {
      const colWidths = sheet.headers.map((h, colIdx) => {
        const maxLen = Math.max(
          h.length,
          ...sheet.rows.map((r) => (r[colIdx] || '').length)
        );
        return Math.min(340, Math.max(95, Math.round(maxLen * 6.2 + 24)));
      });
      const colsXml = colWidths.map((w) => `<Column ss:Width="${w}"/>`).join('');

      const titleRow = `<Row ss:Height="26"><Cell ss:MergeAcross="${Math.max(
        0,
        sheet.headers.length - 1
      )}" ss:StyleID="Title"><Data ss:Type="String">${xmlEscape(title)}</Data></Cell></Row>`;

      const headerRow = `<Row ss:Height="22">${sheet.headers
        .map(
          (h) =>
            `<Cell ss:StyleID="Header"><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`
        )
        .join('')}</Row>`;

      const dataRows = sheet.rows
        .map(
          (row, rIdx) =>
            `<Row>${row
              .map((cell) => {
                const isNum = /^-?\d+(\.\d+)?$/.test(cell.replace(/,/g, '').trim()) && cell.trim().length <= 15;
                const styleId = rIdx % 2 === 1 ? 'Zebra' : 'Cell';
                if (isNum) {
                  return `<Cell ss:StyleID="${styleId}"><Data ss:Type="Number">${cell.replace(/,/g, '').trim()}</Data></Cell>`;
                }
                return `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">${xmlEscape(
                  cell
                )}</Data></Cell>`;
              })
              .join('')}</Row>`
        )
        .join('');

      return `<Worksheet ss:Name="${xmlEscape(sheet.name.slice(0, 31))}"><Table>${colsXml}${titleRow}${headerRow}${dataRows}</Table></Worksheet>`;
    })
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#0F172A"/>
   <Alignment ss:Vertical="Center" ss:WrapText="1"/>
  </Style>
  <Style ss:ID="Title">
   <Font ss:FontName="Calibri" ss:Size="14" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0E2640" ss:Pattern="Solid"/>
   <Alignment ss:Vertical="Center" ss:Horizontal="Left"/>
  </Style>
  <Style ss:ID="Header">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#075E54" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#064E46"/>
   </Borders>
   <Alignment ss:Vertical="Center" ss:WrapText="1"/>
  </Style>
  <Style ss:ID="Cell">
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
   <Alignment ss:Vertical="Top" ss:WrapText="1"/>
  </Style>
  <Style ss:ID="Zebra">
   <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
   </Borders>
   <Alignment ss:Vertical="Top" ss:WrapText="1"/>
  </Style>
 </Styles>
 ${sheetsXml}
</Workbook>`;

  const blob = new Blob([xml], {
    type: 'application/vnd.ms-excel;charset=utf-8',
  });
  triggerBlobDownload(blob, `${safeFileSlug(title)}.xls`);
}

export function exportAiResponseToCsv(content: string, title = 'Malosha AI Notes'): void {
  const cleanContent = stripPosterJsonBlock(content);
  const tables = parseMarkdownTables(cleanContent);
  const csvEscape = (v: string) => `"${cleanInlineForExport(v).replace(/"/g, '""')}"`;

  let lines: string[];
  if (tables.length > 0) {
    const first = tables[0];
    lines = [
      first.headers.map(csvEscape).join(','),
      ...first.rows.map((r) => r.map(csvEscape).join(',')),
    ];
  } else {
    lines = [
      `${csvEscape('Mstari')},${csvEscape('Maelezo')}`,
      ...cleanContent
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l, i) => `${i + 1},${csvEscape(l)}`),
    ];
  }

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  triggerBlobDownload(blob, `${safeFileSlug(title)}.csv`);
}

function isConversationalLeadIn(line: string): boolean {
  const cleaned = cleanInlineForExport(line).trim();
  if (!cleaned) return true;
  if (cleaned.length <= 45 && /:$/.test(cleaned)) return true;
  return /^(sawa|hakika|bila shaka|habari|karibu|haya|hapa chini|haya hapa|asante|pole|sure|certainly|of course|here is|here are|hello|hi|great)\b[^.!?]{0,55}[:!.,]?$/i.test(
    cleaned
  );
}

/**
 * Extracts a clean, uppercase, non-truncated academic document title
 * directly from the AI explanation body (never from the user's first question).
 */
export function derivePdfTitleFromContent(
  content: string,
  fallbackTitle = 'Maelezo ya Malosha AI'
): { title: string; bodyContent: string } {
  const lines = content.split(/\r?\n/);

  // 1. Prefer the first Markdown heading (#..####) near the top of the response
  for (let i = 0; i < Math.min(lines.length, 6); i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    if (/^```/.test(trimmed)) break;
    const hMatch = trimmed.match(/^(#{1,4})(?:\s+|(?=[A-Za-z0-9]))(.+)$/);
    if (hMatch) {
      const candidate = cleanInlineForExport(hMatch[2])
        .replace(/[:;\s]+$/, '')
        .trim();
      if (candidate) {
        const remaining = [...lines.slice(0, i), ...lines.slice(i + 1)].join('\n');
        return { title: candidate.toUpperCase(), bodyContent: remaining };
      }
    }
    // Check standalone bold heading like **Mada Kuu**
    const boldMatch = trimmed.match(/^\*{2,3}([^*]+)\*{2,3}:?$/);
    if (boldMatch) {
      const candidate = cleanInlineForExport(boldMatch[1])
        .replace(/[:;\s]+$/, '')
        .trim();
      if (candidate && !isConversationalLeadIn(candidate)) {
        const remaining = [...lines.slice(0, i), ...lines.slice(i + 1)].join('\n');
        return { title: candidate.toUpperCase(), bodyContent: remaining };
      }
    }
    // Stop scanning for a leading heading once we hit real body prose after a non-greeting line
    if (!isConversationalLeadIn(trimmed)) break;
  }

  // 2. Otherwise scan further down for any Markdown heading
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (/^```/.test(trimmed)) break;
    const hMatch = trimmed.match(/^(#{1,4})(?:\s+|(?=[A-Za-z0-9]))(.+)$/);
    if (hMatch) {
      const candidate = cleanInlineForExport(hMatch[2])
        .replace(/[:;\s]+$/, '')
        .trim();
      if (candidate) {
        return { title: candidate.toUpperCase(), bodyContent: content };
      }
    }
  }

  // 3. Otherwise derive from the first meaningful prose line/sentence in the explanation
  let insideCode = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (/^```/.test(trimmed)) {
      insideCode = !insideCode;
      continue;
    }
    if (insideCode || !trimmed) continue;
    if (/^[-|:=_]{3,}$/.test(trimmed) || trimmed.startsWith('|')) continue;
    if (/^\$\$/.test(trimmed) || /^\\\[/.test(trimmed)) continue;
    if (isConversationalLeadIn(trimmed)) continue;

    const stripped = trimmed
      .replace(/^[-*•]\s+/, '')
      .replace(/^\d+[.)]\s+/, '')
      .replace(/^>\s+/, '');
    const cleaned = cleanInlineForExport(stripped)
      .replace(/[:;\s]+$/, '')
      .trim();
    if (!cleaned) continue;

    // Extract the complete first sentence without cutting mid-word
    const sentenceMatch = cleaned.match(/^(.+?[.!?])(?:\s+|$)/);
    const chosen = (sentenceMatch && sentenceMatch[1].length >= 12 ? sentenceMatch[1] : cleaned)
      .replace(/[.]+$/, '')
      .trim();
    if (chosen) {
      return { title: chosen.toUpperCase(), bodyContent: content };
    }
  }

  const cleanFallback = cleanInlineForExport(fallbackTitle).trim() || 'MAELEZO YA MALOSHA AI';
  return { title: cleanFallback.toUpperCase(), bodyContent: content };
}

/**
 * Generates a formatted A4 PDF with a scholarly centered header ONLY on Page 1
 * (no repeated header on pages 2+), uppercase untruncated title derived from
 * the AI content, clean formulas, tables, headings, and page numbers.
 */
export async function exportAiResponseToPdf(content: string, fallbackTitle?: string): Promise<void> {
  const rawCleanContent = stripPosterJsonBlock(content);
  const { title: derivedTitle, bodyContent: cleanContent } = derivePdfTitleFromContent(
    rawCleanContent,
    fallbackTitle || 'Maelezo ya Malosha AI'
  );
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  let y = 0;

  // Scholarly centered header drawn ONLY once on Page 1
  const drawFirstPageAcademicHeader = () => {
    const centerX = pageWidth / 2;
    let hy = 46;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(7, 94, 84);
    doc.text('MALOSHA FORUMS  ·  TAALUMA NA UTAFITI', centerX, hy, { align: 'center' });
    hy += 20;

    const upperTitle = derivedTitle.toUpperCase();
    const titleFontSize = upperTitle.length > 140 ? 12.5 : upperTitle.length > 85 ? 14 : 16;
    const titleLineHeight = Math.round(titleFontSize * 1.32);

    doc.setFont('times', 'bold');
    doc.setFontSize(titleFontSize);
    doc.setTextColor(14, 38, 64);
    // Wrap the FULL title without slicing so it is never truncated
    const wrappedTitle = doc.splitTextToSize(upperTitle, maxWidth - 20) as string[];
    wrappedTitle.forEach((tLine) => {
      if (hy > pageHeight - 96) {
        doc.addPage();
        hy = margin + 8;
        doc.setFont('times', 'bold');
        doc.setFontSize(titleFontSize);
        doc.setTextColor(14, 38, 64);
      }
      doc.text(tLine, centerX, hy, { align: 'center' });
      hy += titleLineHeight;
    });

    const dateLabel = new Date().toLocaleDateString('sw-TZ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Imeandaliwa na Malosha AI  ·  ${dateLabel}`, centerX, hy + 2, { align: 'center' });
    hy += 16;

    // Classic scholarly double hairline rule
    doc.setDrawColor(14, 38, 64);
    doc.setLineWidth(1.2);
    doc.line(margin, hy, pageWidth - margin, hy);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.5);
    doc.line(margin, hy + 3.5, pageWidth - margin, hy + 3.5);

    y = hy + 24;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = margin + 4;
    }
  };

  drawFirstPageAcademicHeader();

  // Preserve code blocks vs prose, then extract display equations inside prose
  const segments = cleanContent.split(/(```[\s\S]*?```)/g);

  for (const seg of segments) {
    if (!seg) continue;

    if (seg.startsWith('```') && seg.endsWith('```')) {
      const codeBody = seg
        .replace(/^```[^\n]*\r?\n?/, '')
        .replace(/\r?\n?```$/, '');
      const codeLines = codeBody.split(/\r?\n/);
      doc.setFont('courier', 'normal');
      doc.setFontSize(9.5);
      for (const codeLine of codeLines) {
        const wrapped = doc.splitTextToSize(codeLine || ' ', maxWidth - 16) as string[];
        const boxH = wrapped.length * 13 + 8;
        ensureSpace(boxH + 4);
        doc.setFillColor(241, 245, 249);
        doc.roundedRect(margin, y - 9, maxWidth, boxH, 3, 3, 'F');
        doc.setTextColor(14, 38, 64);
        wrapped.forEach((wl) => {
          doc.text(wl, margin + 8, y + 3);
          y += 13;
        });
        y += 4;
      }
      y += 6;
      continue;
    }

    const displayParts = extractDisplayMathBlocks(seg);

    for (const part of displayParts) {
      if (part.kind === 'math') {
        const formulaText = formatFormulaForPdf(part.expr);
        if (!formulaText) continue;
        doc.setFont('times', 'bolditalic');
        doc.setFontSize(11.5);
        const wrappedFormula = doc.splitTextToSize(formulaText, maxWidth - 28) as string[];
        const boxH = wrappedFormula.length * 16 + 14;
        ensureSpace(boxH + 10);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.6);
        doc.roundedRect(margin, y - 4, maxWidth, boxH, 4, 4, 'FD');
        doc.setTextColor(14, 38, 64);
        let fy = y + 12;
        wrappedFormula.forEach((fl) => {
          doc.text(fl, pageWidth / 2, fy, { align: 'center' });
          fy += 16;
        });
        y += boxH + 8;
        continue;
      }

      const lines = part.value.split(/\r?\n/);
      let i = 0;

      while (i < lines.length) {
        const rawLine = lines[i];
        const line = rawLine.trim();
        const nextLine = lines[i + 1]?.trim() || '';

        if (!line) {
          y += 6;
          i += 1;
          continue;
        }

        // Markdown Table block
        if (line.includes('|') && isMarkdownTableSeparator(nextLine)) {
          const headers = splitMarkdownTableRow(line).map(cleanInlineForExport);
          const rows: string[][] = [];
          let j = i + 2;
          while (j < lines.length) {
            const rLine = lines[j]?.trim() || '';
            if (!rLine || !rLine.includes('|')) break;
            const cells = splitMarkdownTableRow(rLine).map(cleanInlineForExport);
            while (cells.length < headers.length) cells.push('');
            rows.push(cells.slice(0, headers.length));
            j += 1;
          }

          const colW = maxWidth / Math.max(1, headers.length);
          const drawTableHeader = () => {
            ensureSpace(28);
            doc.setFillColor(14, 38, 64);
            doc.rect(margin, y, maxWidth, 22, 'F');
            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9);
            headers.forEach((h, cIdx) => {
              const hTxt = doc.splitTextToSize(h, colW - 8)[0] || '';
              doc.text(hTxt, margin + cIdx * colW + 4, y + 14);
            });
            y += 22;
          };

          y += 4;
          drawTableHeader();

          rows.forEach((row, rIdx) => {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            const cellWrapped = row.map((c) => doc.splitTextToSize(c || ' ', colW - 8) as string[]);
            const maxLines = Math.max(1, ...cellWrapped.map((cw) => cw.length));
            const rowH = maxLines * 12 + 10;

            if (y + rowH > pageHeight - 48) {
              doc.addPage();
              y = margin + 4;
              drawTableHeader();
            }

            if (rIdx % 2 === 1) {
              doc.setFillColor(248, 250, 252);
              doc.rect(margin, y, maxWidth, rowH, 'F');
            }
            doc.setDrawColor(203, 213, 225);
            doc.setLineWidth(0.5);
            doc.rect(margin, y, maxWidth, rowH, 'S');
            doc.setTextColor(30, 41, 59);
            cellWrapped.forEach((cw, cIdx) => {
              cw.forEach((partLine, lIdx) => {
                doc.text(partLine, margin + cIdx * colW + 4, y + 13 + lIdx * 12);
              });
            });
            y += rowH;
          });
          y += 12;
          i = j;
          continue;
        }

        if (/^-{3,}$/.test(line)) {
          ensureSpace(12);
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.6);
          doc.line(margin, y, pageWidth - margin, y);
          y += 12;
          i += 1;
          continue;
        }

        const hMatch = line.match(/^(#{1,4})(?:\s+|(?=[A-Za-z0-9]))(.+)$/);
        if (hMatch) {
          const level = Math.min(3, hMatch[1].length);
          const text = cleanInlineForExport(hMatch[2]);
          if (text) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(level === 1 ? 14 : level === 2 ? 12.5 : 11);
            doc.setTextColor(14, 38, 64);
            const wrapped = doc.splitTextToSize(text, maxWidth) as string[];
            ensureSpace(wrapped.length * (level === 1 ? 19 : 16) + 10);
            y += 6;
            wrapped.forEach((wl) => {
              doc.text(wl, margin, y);
              y += level === 1 ? 19 : 16;
            });
            y += 3;
          }
          i += 1;
          continue;
        }

        const quoteMatch = line.match(/^>\s+(.+)$/);
        if (quoteMatch) {
          const text = cleanInlineForExport(quoteMatch[1]);
          if (text) {
            doc.setFont('times', 'italic');
            doc.setFontSize(10.5);
            doc.setTextColor(51, 65, 85);
            const wrapped = doc.splitTextToSize(text, maxWidth - 20) as string[];
            ensureSpace(wrapped.length * 14.5 + 8);
            wrapped.forEach((wl) => {
              doc.text(wl, margin + 12, y);
              y += 14.5;
            });
            y += 4;
          }
          i += 1;
          continue;
        }

        const listMatch = line.match(/^([-*•]|\d+[.)])\s+(.+)$/);
        if (listMatch) {
          const bullet = /^[-*•]$/.test(listMatch[1]) ? '-' : listMatch[1];
          const text = cleanInlineForExport(listMatch[2]);
          if (text) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10.5);
            doc.setTextColor(30, 41, 59);
            const wrapped = doc.splitTextToSize(text, maxWidth - 18) as string[];
            ensureSpace(wrapped.length * 14.5 + 4);
            doc.text(bullet, margin + 4, y);
            wrapped.forEach((wl) => {
              doc.text(wl, margin + 18, y);
              y += 14.5;
            });
            y += 2;
          }
          i += 1;
          continue;
        }

        const text = cleanInlineForExport(line);
        if (text) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(10.5);
          doc.setTextColor(30, 41, 59);
          const wrapped = doc.splitTextToSize(text, maxWidth) as string[];
          ensureSpace(wrapped.length * 14.5 + 4);
          wrapped.forEach((wl) => {
            doc.text(wl, margin, y);
            y += 14.5;
          });
          y += 4;
        }
        i += 1;
      }
    }
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Ukurasa ${p} / ${totalPages}`, pageWidth / 2, pageHeight - 24, {
      align: 'center',
    });
  }

  doc.save(`${safeFileSlug(derivedTitle)}.pdf`);
}

export function detectPosterIntent(text: string): boolean {
  return /\b(poster|bango|tangazo la picha|flyer|banner|brochure|picha ya tangazo|tengeneza picha|niundie picha|create an? image|generate an? image|design a poster|create a poster)\b/i.test(
    text
  );
}

export function formatSocialPosterTimestamp(timestamp?: number): string {
  const date = timestamp ? new Date(timestamp) : new Date();
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  return `${timePart} · ${datePart}`.toUpperCase();
}

export function cleanMarkdownForPosterQuote(markdown: string): string {
  const base = stripPosterJsonBlock(markdown)
    .replace(/```[\s\S]*?```/g, (block) =>
      block
        .replace(/^```[^\n]*\r?\n?/, '')
        .replace(/\r?\n?```$/, '')
    )
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => formatFormulaForPdf(String(expr)))
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => formatFormulaForPdf(String(expr)))
    .replace(/\|/g, ' ');

  const cleanedLines = base.split(/\r?\n/).map((raw) => {
    const trimmed = raw.trim();
    if (!trimmed || /^[-:| ]{3,}$/.test(trimmed)) return '';
    const withoutHeading = trimmed.replace(/^#{1,6}\s*/, '');
    const withoutQuote = withoutHeading.replace(/^>\s*/, '');
    const bulletNormalized = withoutQuote.replace(/^[-*•]\s+/, '• ');
    return cleanInlineForExport(bulletNormalized);
  });

  return cleanedLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function derivePosterHandle(name?: string): string {
  const slug = (name || 'malosha_ai')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  return `@${slug || 'malosha_ai'}`;
}

export function parsePosterSpecFromJson(rawJson: string): PosterSpec | null {
  try {
    const parsed = JSON.parse(rawJson.trim()) as Partial<PosterSpec>;
    if (!parsed || typeof parsed !== 'object' || !parsed.title) return null;
    const themeCandidate = parsed.theme as PosterThemeId;
    const theme: PosterThemeId =
      themeCandidate && themeCandidate in POSTER_THEMES ? themeCandidate : 'social_dark';
    const highlights = Array.isArray(parsed.highlights)
      ? parsed.highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 5)
      : [];
    const subtitle = typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 240) : '';
    const quoteBody = [String(parsed.title), subtitle, ...highlights.map((h) => `• ${h}`)]
      .filter(Boolean)
      .join('\n');

    return {
      layoutMode: parsed.layoutMode === 'social_quote' ? 'social_quote' : 'classic',
      title: String(parsed.title).slice(0, 90),
      subtitle,
      highlights,
      dateOrMeta: typeof parsed.dateOrMeta === 'string' ? parsed.dateOrMeta.slice(0, 90) : '',
      cta: typeof parsed.cta === 'string' ? parsed.cta.slice(0, 60) : '',
      brand:
        typeof parsed.brand === 'string' && parsed.brand.trim()
          ? parsed.brand.slice(0, 60)
          : 'MALOSHA FORUMS',
      theme,
      aspect: parsed.aspect === 'square' ? 'square' : 'portrait',
      authorName: typeof parsed.authorName === 'string' ? parsed.authorName : 'Malosha AI',
      authorHandle:
        typeof parsed.authorHandle === 'string' ? parsed.authorHandle : '@malosha_ai',
      verified: parsed.verified !== false,
      quoteText: quoteBody,
      timestampLabel: formatSocialPosterTimestamp(),
      viewsLabel: '1.2M VIEWS',
    };
  } catch {
    return null;
  }
}

export function buildPosterSpecFromMarkdown(
  markdown: string,
  fallbackTitle?: string,
  options?: {
    authorName?: string;
    authorHandle?: string;
    createdAt?: number;
    imageUrl?: string;
  }
): PosterSpec {
  const posterMatch = markdown.match(/```poster\s*([\s\S]*?)```/i);
  if (posterMatch) {
    const fromJson = parsePosterSpecFromJson(posterMatch[1]);
    if (fromJson) {
      return {
        ...fromJson,
        authorName: options?.authorName?.trim() || fromJson.authorName || 'Malosha AI',
        authorHandle:
          options?.authorHandle?.trim() ||
          derivePosterHandle(options?.authorName || fromJson.authorName),
        photoImageUrl: options?.imageUrl || fromJson.photoImageUrl,
        originalPhotoUrl: options?.imageUrl || fromJson.originalPhotoUrl,
        timestampLabel: formatSocialPosterTimestamp(options?.createdAt),
      };
    }
  }

  const lines = stripPosterJsonBlock(markdown)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let title = '';
  let subtitle = '';
  const highlights: string[] = [];

  for (const line of lines) {
    if (/^#{1,2}\s+/.test(line) && !title) {
      title = cleanInlineForExport(line.replace(/^#{1,2}\s+/, '')).slice(0, 80);
      continue;
    }
    if (/^([-*•]|\d+[.)])\s+/.test(line)) {
      if (highlights.length < 4) {
        highlights.push(
          cleanInlineForExport(line.replace(/^([-*•]|\d+[.)])\s+/, '')).slice(0, 95)
        );
      }
      continue;
    }
    if (!subtitle && !line.includes('|') && !/^```/.test(line)) {
      subtitle = cleanInlineForExport(line).slice(0, 140);
    }
  }

  const cleanedQuote = cleanMarkdownForPosterQuote(markdown);
  const resolvedAuthor = options?.authorName?.trim() || 'Malosha AI';

  return {
    layoutMode: 'social_quote',
    title: title || fallbackTitle?.slice(0, 80) || 'Malosha Forums',
    subtitle: subtitle || 'Taarifa muhimu na mwongozo uliotayarishwa na Malosha AI.',
    highlights,
    dateOrMeta: new Date(options?.createdAt || Date.now()).toLocaleDateString('sw-TZ', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
    cta: 'Karibu Malosha Forums',
    brand: 'MALOSHA FORUMS',
    theme: 'social_dark',
    aspect: 'portrait',
    authorName: resolvedAuthor,
    authorHandle: options?.authorHandle?.trim() || derivePosterHandle(resolvedAuthor),
    verified: true,
    quoteText: cleanedQuote || fallbackTitle || 'Karibu Malosha Forums.',
    photoImageUrl: options?.imageUrl || undefined,
    originalPhotoUrl: options?.imageUrl || undefined,
    timestampLabel: formatSocialPosterTimestamp(options?.createdAt),
    viewsLabel: '1.2M VIEWS',
  };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split(/\r?\n/);
  const lines: string[] = [];

  for (let p = 0; p < paragraphs.length; p += 1) {
    const para = paragraphs[p].trim();
    if (!para) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') {
        lines.push('');
      }
      continue;
    }
    const words = para.split(/\s+/).filter(Boolean);
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const next = `${current} ${words[i]}`;
      if (ctx.measureText(next).width <= maxWidth) {
        current = next;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines;
}

function loadCanvasImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawVerifiedBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  ctx.save();
  // 8-point scalloped seal matching Twitter/X blue verified checkmark
  const points = 16;
  ctx.beginPath();
  for (let i = 0; i < points; i += 1) {
    const angle = (i * Math.PI * 2) / points;
    const r = i % 2 === 0 ? radius : radius * 0.84;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = '#1D9BF0';
  ctx.fill();

  // Crisp white checkmark
  ctx.beginPath();
  ctx.moveTo(cx - radius * 0.36, cy + radius * 0.04);
  ctx.lineTo(cx - radius * 0.1, cy + radius * 0.3);
  ctx.lineTo(cx + radius * 0.38, cy - radius * 0.26);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2.6, radius * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

async function renderSocialQuotePosterToCanvas(
  canvas: HTMLCanvasElement,
  spec: PosterSpec
): Promise<void> {
  const width = 1080;
  const padX = 64;
  const topPad = 62;
  const contentWidth = width - padX * 2;
  const theme = POSTER_THEMES[spec.theme] || POSTER_THEMES.social_dark;
  const isLight = spec.theme === 'social_light' || spec.theme === 'editorial';

  // Load optional avatar & photo first so we know exact image dimensions before sizing canvas
  let avatarImg: HTMLImageElement | null = null;
  if (spec.avatarImageUrl) {
    try {
      avatarImg = await loadCanvasImage(spec.avatarImageUrl);
    } catch {
      avatarImg = null;
    }
  }

  let photoImg: HTMLImageElement | null = null;
  if (spec.photoImageUrl) {
    try {
      photoImg = await loadCanvasImage(spec.photoImageUrl);
    } catch {
      photoImg = null;
    }
  }

  // Temporary context measure pass on canvas width 1080
  canvas.width = width;
  canvas.height = 400;
  const measureCtx = canvas.getContext('2d');
  if (!measureCtx) return;

  const quoteFont = '600 35px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  const lineHeight = 51;
  measureCtx.font = quoteFont;
  const rawQuote = (spec.quoteText ?? spec.subtitle ?? '').trim();
  const quoteLines = rawQuote ? wrapCanvasText(measureCtx, rawQuote, contentWidth) : [];

  const headerHeight = 112;
  const quoteGapTop = 44;
  let quoteHeight = 0;
  quoteLines.forEach((line) => {
    quoteHeight += line === '' ? Math.round(lineHeight * 0.52) : lineHeight;
  });

  let photoW = contentWidth;
  let photoH = 0;
  const photoGapTop = quoteLines.length > 0 ? 34 : 26;
  if (photoImg && photoImg.width > 0 && photoImg.height > 0) {
    const ratio = photoImg.height / photoImg.width;
    photoH = Math.max(260, Math.min(960, Math.round(photoW * ratio)));
  }

  const footerDividerGap = 42;
  const footerTextGap = 48;
  const bottomPad = 58;

  const totalHeight = Math.max(
    640,
    topPad +
      headerHeight +
      (quoteLines.length > 0 ? quoteGapTop + quoteHeight : 0) +
      (photoH > 0 ? photoGapTop + photoH : 0) +
      footerDividerGap +
      footerTextGap +
      bottomPad
  );

  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Background
  if (theme.bgFrom === theme.bgTo) {
    ctx.fillStyle = theme.bgFrom;
    ctx.fillRect(0, 0, width, totalHeight);
  } else {
    const grad = ctx.createLinearGradient(0, 0, width, totalHeight);
    grad.addColorStop(0, theme.bgFrom);
    grad.addColorStop(1, theme.bgTo);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, totalHeight);
  }

  // 2. Top Header (Circular Avatar + Bold Name + Blue Verified Checkmark + @handle)
  const avatarSize = 104;
  const avatarCx = padX + avatarSize / 2;
  const avatarCy = topPad + avatarSize / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarSize / 2, 0, Math.PI * 2);
  ctx.clip();

  if (avatarImg && avatarImg.width > 0 && avatarImg.height > 0) {
    const scale = Math.max(avatarSize / avatarImg.width, avatarSize / avatarImg.height);
    const dw = avatarImg.width * scale;
    const dh = avatarImg.height * scale;
    ctx.drawImage(avatarImg, avatarCx - dw / 2, avatarCy - dh / 2, dw, dh);
  } else {
    // Crisp neutral cream/slate badge emblem fallback matching reference aesthetic
    ctx.fillStyle = isLight ? '#0E2640' : '#EFEAD8';
    ctx.fillRect(padX, topPad, avatarSize, avatarSize);
    const initials = (spec.authorName || 'M')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'M';
    ctx.fillStyle = isLight ? '#FFFFFF' : '#0E2640';
    ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, avatarCx, avatarCy + 2);
  }
  ctx.restore();

  // Crisp subtle ring around avatar
  ctx.beginPath();
  ctx.arc(avatarCx, avatarCy, avatarSize / 2, 0, Math.PI * 2);
  ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const textStartX = padX + avatarSize + 24;
  const authorName = (spec.authorName || 'Malosha AI').trim();
  const handleText = (spec.authorHandle || '@malosha_ai').trim();

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.text;
  ctx.font = '700 37px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  const maxAuthorW = width - textStartX - padX - (spec.verified !== false ? 52 : 8);
  let clippedAuthor = authorName;
  while (
    clippedAuthor.length > 3 &&
    ctx.measureText(clippedAuthor).width > maxAuthorW
  ) {
    clippedAuthor = `${clippedAuthor.slice(0, -2)}…`;
  }
  const authorY = topPad + 46;
  ctx.fillText(clippedAuthor, textStartX, authorY);

  if (spec.verified !== false) {
    const authorWidth = ctx.measureText(clippedAuthor).width;
    drawVerifiedBadge(ctx, textStartX + authorWidth + 22, authorY - 12, 16);
  }

  ctx.fillStyle = theme.muted;
  ctx.font = '400 29px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.fillText(handleText, textStartX, topPad + 89);

  // 3. Quote Body Text
  let cursorY = topPad + headerHeight;
  if (quoteLines.length > 0) {
    cursorY += quoteGapTop;
    ctx.fillStyle = theme.text;
    ctx.font = quoteFont;
    quoteLines.forEach((line) => {
      if (line === '') {
        cursorY += Math.round(lineHeight * 0.52);
      } else {
        ctx.fillText(line, padX, cursorY);
        cursorY += lineHeight;
      }
    });
  }

  // 4. Rounded Photo Container with Crisp White Outline Border
  if (photoImg && photoH > 0) {
    cursorY += photoGapTop - (quoteLines.length > 0 ? Math.round(lineHeight * 0.25) : 0);
    const radius = 28;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(padX, cursorY, photoW, photoH, radius);
    ctx.clip();

    const scale = Math.max(photoW / photoImg.width, photoH / photoImg.height);
    const dw = photoImg.width * scale;
    const dh = photoImg.height * scale;
    ctx.drawImage(
      photoImg,
      padX + (photoW - dw) / 2,
      cursorY + (photoH - dh) / 2,
      dw,
      dh
    );
    ctx.restore();

    ctx.beginPath();
    ctx.roundRect(padX, cursorY, photoW, photoH, radius);
    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.16)' : '#FFFFFF';
    ctx.lineWidth = isLight ? 3 : 4.5;
    ctx.stroke();

    cursorY += photoH;
  }

  // 5. Hairline Divider + Bottom-Left Timestamp & Bottom-Right Views/Label
  const ruleY = totalHeight - bottomPad - footerTextGap;
  ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, ruleY);
  ctx.lineTo(width - padX, ruleY);
  ctx.stroke();

  const footerTextY = totalHeight - bottomPad;
  ctx.fillStyle = theme.muted;
  ctx.font = '500 25px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  if (spec.timestampLabel?.trim()) {
    ctx.textAlign = 'left';
    ctx.fillText(spec.timestampLabel.trim().toUpperCase(), padX, footerTextY);
  }
  if (spec.viewsLabel?.trim()) {
    ctx.textAlign = 'right';
    ctx.fillText(spec.viewsLabel.trim().toUpperCase(), width - padX, footerTextY);
    ctx.textAlign = 'left';
  }
}

export async function renderPosterToCanvas(
  canvas: HTMLCanvasElement,
  spec: PosterSpec
): Promise<void> {
  if (spec.layoutMode !== 'classic') {
    await renderSocialQuotePosterToCanvas(canvas, spec);
    return;
  }

  const width = 1080;
  const height = spec.aspect === 'square' ? 1080 : 1350;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = POSTER_THEMES[spec.theme] || POSTER_THEMES.emerald;
  const pad = 84;

  // Gradient background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgFrom);
  grad.addColorStop(1, theme.bgTo);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Optional background photo overlay
  if (spec.backgroundImageUrl) {
    try {
      const bgImg = await loadCanvasImage(spec.backgroundImageUrl);
      const scale = Math.max(width / bgImg.width, height / bgImg.height);
      const dw = bgImg.width * scale;
      const dh = bgImg.height * scale;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
      ctx.restore();
      const scrim = ctx.createLinearGradient(0, 0, 0, height);
      scrim.addColorStop(0, 'rgba(6,20,34,0.72)');
      scrim.addColorStop(1, 'rgba(6,20,34,0.88)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, width, height);
    } catch {
      // Ignore failed background image gracefully
    }
  }

  // Subtle decorative geometry
  ctx.save();
  ctx.globalAlpha = spec.theme === 'editorial' || spec.theme === 'social_light' ? 0.08 : 0.14;
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(width - 90, 120, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(80, height - 110, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Outer editorial border
  ctx.strokeStyle =
    spec.theme === 'editorial' || spec.theme === 'social_light'
      ? 'rgba(14,38,64,0.12)'
      : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Top accent bar
  ctx.fillStyle = theme.accent;
  ctx.fillRect(pad, 92, 110, 10);

  // Brand line
  ctx.fillStyle = theme.muted;
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((spec.brand || 'MALOSHA FORUMS').toUpperCase(), pad, 146);

  // Headline
  let y = spec.aspect === 'square' ? 250 : 285;
  ctx.fillStyle = theme.text;
  ctx.font = '700 68px "Fraunces", Georgia, serif';
  const titleLines = wrapCanvasText(ctx, spec.title, width - pad * 2).slice(0, 3);
  titleLines.forEach((tl) => {
    ctx.fillText(tl, pad, y);
    y += 80;
  });

  // Subtitle
  if (spec.subtitle.trim()) {
    y += 14;
    ctx.fillStyle = theme.muted;
    ctx.font = '400 32px "Plus Jakarta Sans", sans-serif';
    const subLines = wrapCanvasText(ctx, spec.subtitle, width - pad * 2).slice(0, 3);
    subLines.forEach((sl) => {
      ctx.fillText(sl, pad, y);
      y += 44;
    });
  }

  // Highlights card
  if (spec.highlights.length > 0) {
    y += 42;
    ctx.font = '600 29px "Plus Jakarta Sans", sans-serif';
    const wrappedItems = spec.highlights
      .slice(0, 5)
      .map((h) => wrapCanvasText(ctx, h, width - pad * 2 - 90).slice(0, 2));
    const totalLines = wrappedItems.reduce((acc, arr) => acc + arr.length, 0);
    const cardH = Math.min(
      height - y - 220,
      totalLines * 40 + wrappedItems.length * 18 + 44
    );

    ctx.fillStyle = theme.cardBg;
    ctx.beginPath();
    ctx.roundRect(pad, y, width - pad * 2, Math.max(120, cardH), 26);
    ctx.fill();

    let hy = y + 54;
    wrappedItems.forEach((linesArr) => {
      if (hy > y + cardH - 18) return;
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(pad + 38, hy - 9, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.text;
      linesArr.forEach((part) => {
        ctx.fillText(part, pad + 64, hy);
        hy += 40;
      });
      hy += 18;
    });
  }

  // Bottom Date / Meta + CTA
  const ctaY = height - 188;
  if (spec.dateOrMeta?.trim()) {
    ctx.fillStyle = theme.muted;
    ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(spec.dateOrMeta.trim(), pad, ctaY - 26);
  }

  if (spec.cta?.trim()) {
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    const ctaText = spec.cta.trim();
    const ctaW = Math.min(width - pad * 2, ctx.measureText(ctaText).width + 88);
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(pad, ctaY, ctaW, 74, 18);
    ctx.fill();
    ctx.fillStyle = theme.accentText;
    ctx.fillText(ctaText, pad + 44, ctaY + 47);
  }

  // Footer
  ctx.fillStyle = theme.muted;
  ctx.globalAlpha = 0.78;
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Malosha AI · Malosha Forums', pad, height - 66);
  ctx.globalAlpha = 1;
}
