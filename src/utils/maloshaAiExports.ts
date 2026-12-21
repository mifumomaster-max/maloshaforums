import { jsPDF } from 'jspdf';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface ParsedTable {
  headers: string[];
  rows: string[][];
}

export type PosterThemeId = 'emerald' | 'navy' | 'gold' | 'editorial' | 'crimson';
export type PosterAspect = 'portrait' | 'square';

export interface PosterSpec {
  title: string;
  subtitle: string;
  highlights: string[];
  dateOrMeta?: string;
  cta?: string;
  brand?: string;
  theme: PosterThemeId;
  aspect: PosterAspect;
  backgroundImageUrl?: string;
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

function cleanInlineForExport(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1 ($2)')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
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

/**
 * Generates a formatted A4 PDF with Malosha Forums header, wrapped text, headings,
 * bullet lists, code blocks, drawn tables, and page numbers via jsPDF.
 */
export function exportAiResponseToPdf(content: string, title = 'Malosha AI Notes'): void {
  const cleanContent = stripPosterJsonBlock(content);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 0;

  const drawHeader = () => {
    doc.setFillColor(7, 94, 84);
    doc.rect(0, 0, pageWidth, 64, 'F');
    doc.setFillColor(245, 158, 11);
    doc.rect(0, 64, pageWidth, 3, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(title.slice(0, 58), margin, 30);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const dateLabel = new Date().toLocaleDateString('sw-TZ', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    doc.text(`Malosha Forums · Malosha AI · ${dateLabel}`, margin, 48);
    y = 90;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      drawHeader();
    }
  };

  drawHeader();

  const lines = cleanContent.split(/\r?\n/);
  let i = 0;
  let inCode = false;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (/^```/.test(line)) {
      inCode = !inCode;
      y += 4;
      i += 1;
      continue;
    }

    if (inCode) {
      doc.setFont('courier', 'normal');
      doc.setFontSize(9.5);
      const wrapped = doc.splitTextToSize(rawLine || ' ', maxWidth - 16) as string[];
      const boxH = wrapped.length * 13 + 10;
      ensureSpace(boxH + 4);
      doc.setFillColor(241, 245, 249);
      doc.roundedRect(margin, y - 9, maxWidth, boxH, 3, 3, 'F');
      doc.setTextColor(14, 38, 64);
      wrapped.forEach((wl) => {
        doc.text(wl, margin + 8, y + 3);
        y += 13;
      });
      y += 8;
      i += 1;
      continue;
    }

    // Markdown Table block
    const nextLine = lines[i + 1]?.trim() || '';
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
          drawHeader();
          drawTableHeader();
        }

        if (rIdx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(margin, y, maxWidth, rowH, 'F');
        }
        doc.setDrawColor(203, 213, 225);
        doc.rect(margin, y, maxWidth, rowH, 'S');
        doc.setTextColor(30, 41, 59);
        cellWrapped.forEach((cw, cIdx) => {
          cw.forEach((part, lIdx) => {
            doc.text(part, margin + cIdx * colW + 4, y + 13 + lIdx * 12);
          });
        });
        y += rowH;
      });
      y += 12;
      i = j;
      continue;
    }

    if (!line) {
      y += 7;
      i += 1;
      continue;
    }

    if (/^-{3,}$/.test(line)) {
      ensureSpace(12);
      doc.setDrawColor(203, 213, 225);
      doc.line(margin, y, pageWidth - margin, y);
      y += 12;
      i += 1;
      continue;
    }

    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const text = cleanInlineForExport(hMatch[2]);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(level === 1 ? 15 : level === 2 ? 13 : 11.5);
      doc.setTextColor(14, 38, 64);
      const wrapped = doc.splitTextToSize(text, maxWidth) as string[];
      ensureSpace(wrapped.length * (level === 1 ? 20 : 17) + 10);
      y += 6;
      wrapped.forEach((wl) => {
        doc.text(wl, margin, y);
        y += level === 1 ? 20 : 17;
      });
      y += 3;
      i += 1;
      continue;
    }

    const listMatch = line.match(/^([-*•]|\d+[.)])\s+(.+)$/);
    if (listMatch) {
      const bullet = /^[-*•]$/.test(listMatch[1]) ? '•' : listMatch[1];
      const text = cleanInlineForExport(listMatch[2]);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      doc.setTextColor(30, 41, 59);
      const wrapped = doc.splitTextToSize(text, maxWidth - 18) as string[];
      ensureSpace(wrapped.length * 14 + 4);
      doc.text(bullet, margin + 4, y);
      wrapped.forEach((wl) => {
        doc.text(wl, margin + 18, y);
        y += 14.5;
      });
      y += 2;
      i += 1;
      continue;
    }

    const text = cleanInlineForExport(line);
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
    i += 1;
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Ukurasa ${p} / ${totalPages}`, pageWidth - margin, pageHeight - 24, {
      align: 'right',
    });
    doc.text('Imetengenezwa na Malosha AI · Malosha Forums', margin, pageHeight - 24);
  }

  doc.save(`${safeFileSlug(title)}.pdf`);
}

export function detectPosterIntent(text: string): boolean {
  return /\b(poster|bango|tangazo la picha|flyer|banner|brochure|picha ya tangazo|tengeneza picha|niundie picha|create an? image|generate an? image|design a poster|create a poster)\b/i.test(
    text
  );
}

export function parsePosterSpecFromJson(rawJson: string): PosterSpec | null {
  try {
    const parsed = JSON.parse(rawJson.trim()) as Partial<PosterSpec>;
    if (!parsed || typeof parsed !== 'object' || !parsed.title) return null;
    const themeCandidate = parsed.theme as PosterThemeId;
    const theme: PosterThemeId = themeCandidate && themeCandidate in POSTER_THEMES ? themeCandidate : 'emerald';
    return {
      title: String(parsed.title).slice(0, 90),
      subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.slice(0, 160) : '',
      highlights: Array.isArray(parsed.highlights)
        ? parsed.highlights.map((h) => String(h).trim()).filter(Boolean).slice(0, 5)
        : [],
      dateOrMeta: typeof parsed.dateOrMeta === 'string' ? parsed.dateOrMeta.slice(0, 90) : '',
      cta: typeof parsed.cta === 'string' ? parsed.cta.slice(0, 60) : '',
      brand: typeof parsed.brand === 'string' && parsed.brand.trim() ? parsed.brand.slice(0, 60) : 'MALOSHA FORUMS',
      theme,
      aspect: parsed.aspect === 'square' ? 'square' : 'portrait',
    };
  } catch {
    return null;
  }
}

export function buildPosterSpecFromMarkdown(markdown: string, fallbackTitle?: string): PosterSpec {
  const posterMatch = markdown.match(/```poster\s*([\s\S]*?)```/i);
  if (posterMatch) {
    const fromJson = parsePosterSpecFromJson(posterMatch[1]);
    if (fromJson) return fromJson;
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
        highlights.push(cleanInlineForExport(line.replace(/^([-*•]|\d+[.)])\s+/, '')).slice(0, 95));
      }
      continue;
    }
    if (!subtitle && !line.includes('|') && !/^```/.test(line)) {
      subtitle = cleanInlineForExport(line).slice(0, 140);
    }
  }

  return {
    title: title || fallbackTitle?.slice(0, 80) || 'Malosha Forums',
    subtitle: subtitle || 'Taarifa muhimu na mwongozo uliotayarishwa na Malosha AI.',
    highlights,
    dateOrMeta: new Date().toLocaleDateString('sw-TZ', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
    cta: 'Karibu Malosha Forums',
    brand: 'MALOSHA FORUMS',
    theme: 'emerald',
    aspect: 'portrait',
  };
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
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
  return lines;
}

export async function renderPosterToCanvas(
  canvas: HTMLCanvasElement,
  spec: PosterSpec
): Promise<void> {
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
      const bgImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = spec.backgroundImageUrl!;
      });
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
  ctx.globalAlpha = spec.theme === 'editorial' ? 0.08 : 0.14;
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(width - 90, 120, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(80, height - 110, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Outer editorial border
  ctx.strokeStyle = spec.theme === 'editorial' ? 'rgba(14,38,64,0.12)' : 'rgba(255,255,255,0.16)';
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
