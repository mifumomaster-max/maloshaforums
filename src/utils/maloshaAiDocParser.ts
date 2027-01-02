/**
 * Zero-dependency browser-side document parser for MALOSHA AI.
 * Supports: DOCX, XLSX, CSV, TSV, TXT, MD, JSON, and common source code files.
 * Uses native Web DecompressionStream('deflate-raw') to read OpenXML ZIP containers safely.
 */

export interface ParsedDocumentResult {
  kind: 'spreadsheet' | 'docx' | 'text';
  fileName: string;
  extension: string;
  text: string;
  truncated: boolean;
  /** Populated for CSV, TSV, and XLSX files for real statistical analysis & charts */
  table?: {
    sheetName: string;
    headers: string[];
    rows: string[][];
    totalRows: number;
  };
  sheetNames?: string[];
  error?: string;
}

const MAX_EXTRACTED_CHARS = 18000;
const MAX_ZIP_ENTRY_BYTES = 12 * 1024 * 1024;
const MAX_TABLE_ROWS = 2000;

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function readUint16LE(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function readUint32LE(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

async function inflateRawBytes(data: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error(
      'This browser does not support built-in ZIP decompression (DecompressionStream). Please convert the file to CSV or TXT.'
    );
  }
  const stream = new DecompressionStream('deflate-raw');
  const writer = stream.writable.getWriter();
  const ab = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  await writer.write(new Uint8Array(ab));
  await writer.close();

  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_ZIP_ENTRY_BYTES) {
        throw new Error('Document XML content exceeds the safe browser memory limit (12 MB).');
      }
      chunks.push(value);
    }
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return out;
}

function parseZipDirectory(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the tail
  const minOffset = Math.max(0, bytes.byteLength - 65558);
  let eocdOffset = -1;
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (readUint32LE(view, i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('File is not a valid modern Office (.docx/.xlsx) ZIP archive.');
  }

  const totalEntries = readUint16LE(view, eocdOffset + 10);
  const cdOffset = readUint32LE(view, eocdOffset + 16);
  const decoder = new TextDecoder('utf-8');
  const entries: ZipEntry[] = [];
  let offset = cdOffset;

  for (let i = 0; i < totalEntries && offset + 46 <= bytes.byteLength; i++) {
    if (readUint32LE(view, offset) !== 0x02014b50) break;
    const method = readUint16LE(view, offset + 10);
    const compressedSize = readUint32LE(view, offset + 20);
    const uncompressedSize = readUint32LE(view, offset + 24);
    const nameLen = readUint16LE(view, offset + 28);
    const extraLen = readUint16LE(view, offset + 30);
    const commentLen = readUint16LE(view, offset + 32);
    const localHeaderOffset = readUint32LE(view, offset + 42);
    const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLen);
    entries.push({
      name: decoder.decode(nameBytes),
      method,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function readZipEntryText(bytes: Uint8Array, entry: ZipEntry): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const lh = entry.localHeaderOffset;
  if (lh + 30 > bytes.byteLength || readUint32LE(view, lh) !== 0x04034b50) {
    throw new Error(`Corrupted archive entry: ${entry.name}`);
  }
  const nameLen = readUint16LE(view, lh + 26);
  const extraLen = readUint16LE(view, lh + 28);
  const dataStart = lh + 30 + nameLen + extraLen;
  const compressed = bytes.subarray(dataStart, dataStart + entry.compressedSize);
  let raw: Uint8Array;
  if (entry.method === 0) {
    raw = compressed;
  } else if (entry.method === 8) {
    raw = await inflateRawBytes(compressed);
  } else {
    throw new Error(`Unsupported ZIP compression method (${entry.method}) in ${entry.name}`);
  }
  return new TextDecoder('utf-8').decode(raw);
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function extractDocxText(xml: string): string {
  // Parse safely using DOMParser when available (never injects into DOM)
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'application/xml');
    const paragraphs = Array.from(doc.getElementsByTagName('w:p'));
    if (paragraphs.length > 0) {
      return paragraphs
        .map((p) => {
          const texts = Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent || '');
          const line = texts.join('').trim();
          return line;
        })
        .filter(Boolean)
        .join('\n\n');
    }
  }
  // Fallback regex extraction
  const pMatches = xml.split(/<\/w:p>/i);
  const out: string[] = [];
  for (const part of pMatches) {
    const tNodes = Array.from(part.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/gi)).map((m) =>
      decodeXmlEntities(m[1])
    );
    const line = tNodes.join('').trim();
    if (line) out.push(line);
  }
  return out.join('\n\n');
}

function excelColRefToIndex(ref: string): number {
  const letters = (ref.match(/^[A-Z]+/i)?.[0] || '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

function parseDelimitedRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\r' || ch === '\n') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
        if (rows.length >= MAX_TABLE_ROWS + 1) break;
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0) && rows.length < MAX_TABLE_ROWS + 1) {
    rows.push(row);
  }
  return rows;
}

function normalizeTable(
  rawRows: string[][],
  sheetName: string
): { sheetName: string; headers: string[]; rows: string[][]; totalRows: number } {
  if (rawRows.length === 0) {
    return { sheetName, headers: [], rows: [], totalRows: 0 };
  }
  const width = Math.max(...rawRows.slice(0, 50).map((r) => r.length), 1);
  const firstRow = rawRows[0];
  const headers = Array.from({ length: width }, (_, i) => {
    const h = (firstRow[i] || '').trim();
    return h || `Column ${i + 1}`;
  });
  const dataRows = rawRows.slice(1).map((r) => {
    if (r.length >= width) return r.slice(0, width);
    return [...r, ...Array(width - r.length).fill('')];
  });
  return {
    sheetName,
    headers,
    rows: dataRows,
    totalRows: dataRows.length,
  };
}

function tablePreviewText(
  table: { sheetName: string; headers: string[]; rows: string[][]; totalRows: number },
  maxPreviewRows = 30
): string {
  const lines: string[] = [];
  lines.push(`Sheet: ${table.sheetName} | Columns: ${table.headers.length} | Rows: ${table.totalRows}`);
  lines.push(table.headers.join('\t'));
  const sample = table.rows.slice(0, maxPreviewRows);
  for (const r of sample) {
    lines.push(r.join('\t'));
  }
  if (table.totalRows > maxPreviewRows) {
    lines.push(`... (${table.totalRows - maxPreviewRows} more rows analyzed locally)`);
  }
  return lines.join('\n');
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const items = Array.from(doc.getElementsByTagName('si'));
    for (const si of items) {
      const tNodes = Array.from(si.getElementsByTagName('t'));
      strings.push(tNodes.map((n) => n.textContent || '').join(''));
    }
    return strings;
  }
  const matches = xml.matchAll(/<si>([\s\S]*?)<\/si>/gi);
  for (const m of matches) {
    const tParts = Array.from(m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/gi)).map((tm) =>
      decodeXmlEntities(tm[1])
    );
    strings.push(tParts.join(''));
  }
  return strings;
}

function parseWorksheetRows(xml: string, sharedStrings: string[]): string[][] {
  const rows: string[][] = [];
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const rowNodes = Array.from(doc.getElementsByTagName('row'));
    for (const rowEl of rowNodes) {
      if (rows.length >= MAX_TABLE_ROWS + 1) break;
      const rowArr: string[] = [];
      const cells = Array.from(rowEl.getElementsByTagName('c'));
      let fallbackCol = 0;
      for (const c of cells) {
        const ref = c.getAttribute('r') || '';
        const colIdx = ref ? excelColRefToIndex(ref) : fallbackCol;
        fallbackCol = colIdx + 1;
        const type = c.getAttribute('t') || '';
        let value = '';
        if (type === 's') {
          const v = c.getElementsByTagName('v')[0]?.textContent || '';
          const idx = Number(v);
          value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : v;
        } else if (type === 'inlineStr') {
          value = Array.from(c.getElementsByTagName('t'))
            .map((t) => t.textContent || '')
            .join('');
        } else if (type === 'b') {
          const v = c.getElementsByTagName('v')[0]?.textContent || '';
          value = v === '1' ? 'TRUE' : 'FALSE';
        } else {
          value = c.getElementsByTagName('v')[0]?.textContent || '';
        }
        while (rowArr.length < colIdx) rowArr.push('');
        rowArr[colIdx] = value.trim();
      }
      if (rowArr.some((v) => v.length > 0)) {
        rows.push(rowArr);
      }
    }
    return rows;
  }
  return rows;
}

export async function parseMaloshaDocument(file: File): Promise<ParsedDocumentResult> {
  const fileName = file.name || 'document';
  const ext = (fileName.split('.').pop() || '').toLowerCase();

  if (ext === 'doc' || ext === 'xls') {
    return {
      kind: 'text',
      fileName,
      extension: ext,
      text: '',
      truncated: false,
      error: `Legacy binary .${ext} format is not supported in-browser. Please save it as .${ext}x, .csv, or .pdf and upload again.`,
    };
  }

  // Modern Word (.docx)
  if (ext === 'docx') {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const entries = parseZipDirectory(bytes);
      const docEntry = entries.find((e) => e.name === 'word/document.xml');
      if (!docEntry) {
        return {
          kind: 'docx',
          fileName,
          extension: ext,
          text: '',
          truncated: false,
          error: 'Could not find word/document.xml inside this DOCX file.',
        };
      }
      const xml = await readZipEntryText(bytes, docEntry);
      const extracted = extractDocxText(xml);
      const truncated = extracted.length > MAX_EXTRACTED_CHARS;
      return {
        kind: 'docx',
        fileName,
        extension: ext,
        text: truncated ? extracted.slice(0, MAX_EXTRACTED_CHARS) : extracted,
        truncated,
      };
    } catch (err) {
      return {
        kind: 'docx',
        fileName,
        extension: ext,
        text: '',
        truncated: false,
        error: err instanceof Error ? err.message : 'Failed to parse DOCX document.',
      };
    }
  }

  // Modern Excel (.xlsx)
  if (ext === 'xlsx') {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const entries = parseZipDirectory(bytes);
      const sharedEntry = entries.find((e) => e.name === 'xl/sharedStrings.xml');
      const sharedStrings = sharedEntry
        ? parseSharedStrings(await readZipEntryText(bytes, sharedEntry))
        : [];

      const sheetEntries = entries
        .filter((e) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

      if (sheetEntries.length === 0) {
        return {
          kind: 'spreadsheet',
          fileName,
          extension: ext,
          text: '',
          truncated: false,
          error: 'No readable worksheets found inside this XLSX workbook.',
        };
      }

      // Extract sheet names from workbook.xml when present
      let sheetNames: string[] = sheetEntries.map((_, i) => `Sheet ${i + 1}`);
      const wbEntry = entries.find((e) => e.name === 'xl/workbook.xml');
      if (wbEntry && typeof DOMParser !== 'undefined') {
        try {
          const wbXml = await readZipEntryText(bytes, wbEntry);
          const wbDoc = new DOMParser().parseFromString(wbXml, 'application/xml');
          const parsedNames = Array.from(wbDoc.getElementsByTagName('sheet'))
            .map((s) => s.getAttribute('name') || '')
            .filter(Boolean);
          if (parsedNames.length > 0) sheetNames = parsedNames;
        } catch {
          // Keep default Sheet 1..N names
        }
      }

      const firstXml = await readZipEntryText(bytes, sheetEntries[0]);
      const rawRows = parseWorksheetRows(firstXml, sharedStrings);
      const table = normalizeTable(rawRows, sheetNames[0] || 'Sheet 1');
      const preview = tablePreviewText(table);
      const truncated = preview.length > MAX_EXTRACTED_CHARS;
      return {
        kind: 'spreadsheet',
        fileName,
        extension: ext,
        text: truncated ? preview.slice(0, MAX_EXTRACTED_CHARS) : preview,
        truncated,
        table,
        sheetNames,
      };
    } catch (err) {
      return {
        kind: 'spreadsheet',
        fileName,
        extension: ext,
        text: '',
        truncated: false,
        error: err instanceof Error ? err.message : 'Failed to parse XLSX workbook.',
      };
    }
  }

  // CSV / TSV
  if (ext === 'csv' || ext === 'tsv') {
    const rawText = await file.text();
    const delimiter = ext === 'tsv' ? '\t' : rawText.slice(0, 600).includes(';') && !rawText.slice(0, 600).includes(',') ? ';' : ',';
    const rawRows = parseDelimitedRows(rawText, delimiter);
    const table = normalizeTable(rawRows, fileName);
    const preview = tablePreviewText(table);
    const truncated = preview.length > MAX_EXTRACTED_CHARS;
    return {
      kind: 'spreadsheet',
      fileName,
      extension: ext,
      text: truncated ? preview.slice(0, MAX_EXTRACTED_CHARS) : preview,
      truncated,
      table,
      sheetNames: [fileName],
    };
  }

  // Plain text, Markdown, JSON, source code files
  const text = await file.text();
  const truncated = text.length > MAX_EXTRACTED_CHARS;
  return {
    kind: 'text',
    fileName,
    extension: ext || 'txt',
    text: truncated ? text.slice(0, MAX_EXTRACTED_CHARS) : text,
    truncated,
  };
}
