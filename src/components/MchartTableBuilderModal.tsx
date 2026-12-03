import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Columns,
  Grid,
  Minus,
  Plus,
  Rows,
  Sparkles,
  Table,
  Wand2,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export interface MchartTableBuilderModalProps {
  isOpen: boolean;
  inline?: boolean;
  onClose: () => void;
  initialSelectedText?: string;
  onInsertTable: (markdownTable: string) => void;
}

interface TablePreset {
  id: string;
  nameSw: string;
  nameEn: string;
  headers: string[];
  sampleRows: string[][];
}

const TABLE_PRESETS: TablePreset[] = [
  {
    id: 'price_list',
    nameSw: 'Orodha ya Bei & Malipo',
    nameEn: 'Price & Payment List',
    headers: ['Aina ya Huduma / Bidhaa', 'Gharama (TZS)', 'Hali ya Malipo'],
    sampleRows: [
      ['Kifurushi cha Msingi', '15,000', 'Imelipwa'],
      ['Kifurushi cha Pro', '45,000', 'Inasubiri'],
      ['Usimamizi wa Mfumo', '120,000', 'Bila Malipo'],
    ],
  },
  {
    id: 'schedule',
    nameSw: 'Ratiba ya Mafunzo / Kazi',
    nameEn: 'Training & Work Schedule',
    headers: ['Siku / Tarehe', 'Mada / Kazi Kuu', 'Muda wa Saa', 'Mkufunzi'],
    sampleRows: [
      ['Jumatatu 09:00', 'Kuanzisha Mfumo & DB', 'Saa 3', 'Mhandisi Mkuu'],
      ['Jumatano 14:00', 'Usalama & API Auth', 'Saa 2.5', 'Mtaalamu wa Usalama'],
      ['Ijumaa 10:00', 'Kuweka Wingu & Majaribio', 'Saa 4', 'Timu ya DevOps'],
    ],
  },
  {
    id: 'comparison',
    nameSw: 'Ulinganifu wa Vipengele',
    nameEn: 'Feature Comparison',
    headers: ['Kipengele', 'Mfumo A', 'Mfumo B', 'Uamuzi'],
    sampleRows: [
      ['Kasi ya Kufunguka', 'Sekunde 0.4', 'Sekunde 2.1', 'Bora Zaidi'],
      ['Usaidizi wa Offline (PWA)', 'Ndiyo (100%)', 'Hapana', 'Ushindi'],
      ['Ulinzi wa Data', 'Uthibitisho Mbili', 'Nenosiri Moja', 'Salama'],
    ],
  },
];

/**
 * Intelligent Auto-Understanding Parser:
 * Analyzes unformatted text, CSV, TSV, colon-separated, or bulleted lines
 * and automatically extracts structured rows and columns.
 */
export function autoParseTextToTableGrid(rawText: string): {
  headers: string[];
  rows: string[][];
} {
  const clean = rawText.trim();
  if (!clean) {
    return {
      headers: ['Safu ya 1', 'Safu ya 2', 'Safu ya 3'],
      rows: [
        ['', '', ''],
        ['', '', ''],
      ],
    };
  }

  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    return {
      headers: ['Safu ya 1', 'Safu ya 2'],
      rows: [['', '']],
    };
  }

  // 1. Detect separator
  let delimiter: string | RegExp = '';
  const firstFew = lines.slice(0, 3).join('\n');

  if (firstFew.includes('|')) {
    delimiter = '|';
  } else if (firstFew.includes('\t')) {
    delimiter = '\t';
  } else if (firstFew.includes(';') && (firstFew.match(/;/g) || []).length >= lines.length) {
    delimiter = ';';
  } else if (firstFew.includes(',') && (firstFew.match(/,/g) || []).length >= lines.length) {
    delimiter = ',';
  } else if (firstFew.includes(':') && (firstFew.match(/:/g) || []).length >= lines.length) {
    delimiter = ':';
  } else if (/\s{2,}/.test(firstFew)) {
    delimiter = /\s{2,}/;
  }

  // Parse rows with detected delimiter
  if (delimiter) {
    const rawRows: string[][] = [];
    for (const line of lines) {
      if (/^[\|\-\s:]+$/.test(line)) continue; // skip markdown divider
      const parts =
        delimiter === '|'
          ? line
              .replace(/^\||\|$/g, '')
              .split('|')
              .map((c) => c.trim())
          : line.split(delimiter).map((c) => c.trim());
      if (parts.length > 0 && parts.some((p) => p.length > 0)) {
        rawRows.push(parts);
      }
    }

    if (rawRows.length > 0) {
      const maxCols = Math.max(...rawRows.map((r) => r.length), 2);
      const normalized = rawRows.map((r) => {
        const copy = [...r];
        while (copy.length < maxCols) copy.push('');
        return copy.slice(0, maxCols);
      });

      const headers = normalized[0].map((h, i) => h || `Safu ya ${i + 1}`);
      const rows =
        normalized.length > 1
          ? normalized.slice(1)
          : [Array.from({ length: maxCols }, () => '')];
      return { headers, rows };
    }
  }

  // 2. Fallback: bullet points or plain lines -> 2-column key-value or list
  const rows: string[][] = [];
  lines.forEach((line, idx) => {
    const stripped = line.replace(/^[-*•▪‣◦●]\s+/, '').replace(/^\d+[.)]\s+/, '');
    const colonIdx = stripped.indexOf(':');
    if (colonIdx > 0 && colonIdx < stripped.length - 1) {
      rows.push([stripped.slice(0, colonIdx).trim(), stripped.slice(colonIdx + 1).trim()]);
    } else {
      rows.push([`Mstari wa ${idx + 1}`, stripped]);
    }
  });

  return {
    headers: ['Kipengele', 'Maelezo / Thamani'],
    rows: rows.length > 0 ? rows : [['', '']],
  };
}

export function buildMarkdownTableString(headers: string[], rows: string[][]): string {
  const cleanHeaders = headers.map((h, i) => (h.trim() ? h.trim() : `Safu ya ${i + 1}`));
  const headerLine = `| ${cleanHeaders.join(' | ')} |`;
  const dividerLine = `| ${cleanHeaders.map(() => '---').join(' | ')} |`;
  const dataLines = rows.map((row) => {
    const padded = cleanHeaders.map((_, i) => (row[i] ? row[i].trim().replace(/\|/g, '\\|') : ''));
    return `| ${padded.join(' | ')} |`;
  });

  return ['\n', headerLine, dividerLine, ...dataLines, '\n'].join('\n');
}

export const MchartTableBuilderModal: React.FC<MchartTableBuilderModalProps> = ({
  isOpen,
  inline = false,
  onClose,
  initialSelectedText = '',
  onInsertTable,
}) => {
  const { tr } = useLanguage();
  const [colsCount, setColsCount] = useState(3);
  const [rowsCount, setRowsCount] = useState(3);
  const [headers, setHeaders] = useState<string[]>(['Safu ya 1', 'Safu ya 2', 'Safu ya 3']);
  const [gridRows, setGridRows] = useState<string[][]>([
    ['', '', ''],
    ['', '', ''],
    ['', '', ''],
  ]);
  const [rawPastedText, setRawPastedText] = useState('');
  const [activeTab, setActiveTab] = useState<'grid' | 'smart'>('grid');

  // Populate from initialSelectedText if present
  useEffect(() => {
    if (!isOpen) return;
    if (initialSelectedText && initialSelectedText.trim()) {
      const parsed = autoParseTextToTableGrid(initialSelectedText);
      const cols = Math.max(parsed.headers.length, 2);
      const rows = Math.max(parsed.rows.length, 1);
      setColsCount(cols);
      setRowsCount(rows);
      setHeaders(parsed.headers);
      setGridRows(parsed.rows);
      setRawPastedText(initialSelectedText);
      setActiveTab('grid');
    } else {
      // Default table
      setColsCount(3);
      setRowsCount(3);
      setHeaders(['Jina / Kitu', 'Kiasi / Bei', 'Hali']);
      setGridRows([
        ['Kipengele cha 1', '10,000', 'Imekamilika'],
        ['Kipengele cha 2', '25,000', 'Inasubiri'],
        ['Kipengele cha 3', '50,000', 'Imezimwa'],
      ]);
      setRawPastedText('');
      setActiveTab('grid');
    }
  }, [isOpen, initialSelectedText]);

  // Adjust columns
  const handleUpdateCols = (newCount: number) => {
    const target = Math.max(1, Math.min(10, newCount));
    setColsCount(target);
    setHeaders((prev) => {
      const copy = [...prev];
      while (copy.length < target) copy.push(`Safu ya ${copy.length + 1}`);
      return copy.slice(0, target);
    });
    setGridRows((prev) => {
      return prev.map((row) => {
        const copy = [...row];
        while (copy.length < target) copy.push('');
        return copy.slice(0, target);
      });
    });
  };

  // Adjust rows
  const handleUpdateRows = (newCount: number) => {
    const target = Math.max(1, Math.min(50, newCount));
    setRowsCount(target);
    setGridRows((prev) => {
      const copy = [...prev];
      while (copy.length < target) copy.push(Array.from({ length: colsCount }, () => ''));
      return copy.slice(0, target);
    });
  };

  // Handle cell edit
  const handleHeaderChange = (colIndex: number, value: string) => {
    setHeaders((prev) => {
      const next = [...prev];
      next[colIndex] = value;
      return next;
    });
  };

  const handleCellChange = (rowIndex: number, colIndex: number, value: string) => {
    setGridRows((prev) => {
      const next = prev.map((row) => [...row]);
      if (!next[rowIndex]) {
        next[rowIndex] = Array.from({ length: colsCount }, () => '');
      }
      next[rowIndex][colIndex] = value;
      return next;
    });
  };

  // Run auto-understanding on raw pasted text
  const handleProcessRawText = () => {
    if (!rawPastedText.trim()) return;
    const parsed = autoParseTextToTableGrid(rawPastedText);
    const cols = Math.max(parsed.headers.length, 2);
    const rows = Math.max(parsed.rows.length, 1);
    setColsCount(cols);
    setRowsCount(rows);
    setHeaders(parsed.headers);
    setGridRows(parsed.rows);
    setActiveTab('grid');
  };

  // Apply quick preset
  const handleApplyPreset = (preset: TablePreset) => {
    setColsCount(preset.headers.length);
    setRowsCount(preset.sampleRows.length);
    setHeaders(preset.headers);
    setGridRows(preset.sampleRows);
    setActiveTab('grid');
  };

  // Finish and insert markdown
  const handleConfirmInsert = () => {
    const md = buildMarkdownTableString(headers, gridRows);
    onInsertTable(md);
    onClose();
  };

  if (!isOpen) return null;

  const tableCard = (
    <div
      className={
        inline
          ? 'flex h-full min-h-0 w-full flex-col overflow-hidden bg-white'
          : 'flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl'
      }
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-[#0E2640] px-4 py-3 text-white sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          {inline ? (
            <button
              type="button"
              onClick={onClose}
              aria-label={tr('Rudi', 'Back')}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Rudi', 'Back')}</span>
            </button>
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#25D366]">
              <Table className="h-5 w-5" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold sm:text-base">
              {tr('Unda & Chomeka Jedwali (Table Builder)', 'Insert & Build Table')}
            </h2>
            <p className="truncate text-[11px] text-slate-300">
              {tr(
                'Short cut ya @@ · Rekebisha idadi ya nguzo na mistari au tumia utambuzi wa maneno',
                'Shortcut @@ · Customize columns and rows or auto-convert raw text'
              )}
            </p>
          </div>
        </div>
        {!inline && (
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

        {/* Builder Toolbar & Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('grid')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                activeTab === 'grid'
                  ? 'bg-[#0E2640] text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-200/80 border border-slate-200'
              }`}
            >
              <Grid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Jedwali Hai (Live Grid)', 'Live Grid')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('smart')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                activeTab === 'smart'
                  ? 'bg-[#075E54] text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-200/80 border border-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
              <span>{tr('Utambuzi wa Maneno (Auto)', 'Auto-Convert Text')}</span>
            </button>
          </div>

          {/* Quick Row / Column Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 text-xs font-bold text-slate-700">
              <Columns className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
              <span>{tr('Nguzo (Cols):', 'Cols:')}</span>
              <div className="ml-1 inline-flex items-center rounded-md border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => handleUpdateCols(colsCount - 1)}
                  disabled={colsCount <= 1}
                  className="px-2 py-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-7 text-center font-mono font-bold text-[#0E2640]">{colsCount}</span>
                <button
                  type="button"
                  onClick={() => handleUpdateCols(colsCount + 1)}
                  disabled={colsCount >= 10}
                  className="px-2 py-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 text-xs font-bold text-slate-700">
              <Rows className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
              <span>{tr('Mistari (Rows):', 'Rows:')}</span>
              <div className="ml-1 inline-flex items-center rounded-md border border-slate-300 bg-white">
                <button
                  type="button"
                  onClick={() => handleUpdateRows(rowsCount - 1)}
                  disabled={rowsCount <= 1}
                  className="px-2 py-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-7 text-center font-mono font-bold text-[#0E2640]">{rowsCount}</span>
                <button
                  type="button"
                  onClick={() => handleUpdateRows(rowsCount + 1)}
                  disabled={rowsCount >= 50}
                  className="px-2 py-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {activeTab === 'smart' ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                <div className="flex items-start gap-2.5">
                  <Wand2 className="mt-0.5 h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                  <div className="text-xs text-emerald-950">
                    <span className="font-bold">
                      {tr(
                        'Mfumo wa Utambuzi wa Maneno (Auto-Understanding):',
                        'Smart Text Auto-Understanding:'
                      )}
                    </span>{' '}
                    {tr(
                      'Bandika maneno yoyote yaliyotenganishwa kwa koma, tabo, nukta pacha (:), mistari, au namba — mfumo utayapanga kiotomatiki kuwa safu na nguzo zinazoeleweka.',
                      'Paste any text separated by commas, tabs, colons (:), dashes, or lines — the system will automatically format it into rows and columns.'
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  {tr('Bandika au Andika Maandishi Hapa:', 'Paste or Type Raw Text Here:')}
                </label>
                <textarea
                  rows={6}
                  value={rawPastedText}
                  onChange={(e) => setRawPastedText(e.target.value)}
                  placeholder={tr(
                    'Mfano:\nJina: Bei: Hali\nKiatu: 45,000: Imelipwa\nShati: 20,000: Inasubiri\nSuruali: 35,000: Imelipwa',
                    'Example:\nItem: Price: Status\nShoes: 45,000: Paid\nShirt: 20,000: Pending\nPants: 35,000: Paid'
                  )}
                  className="mt-1 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs text-slate-900 focus:border-[#075E54] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleProcessRawText}
                  disabled={!rawPastedText.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#075E54] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#064E46] disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                  <span>{tr('Chakata & Panga Kwenye Jedwali', 'Parse & Build Grid')}</span>
                </button>

                {/* Quick Presets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500">
                    {tr('Mifano Tayari:', 'Presets:')}
                  </span>
                  {TABLE_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleApplyPreset(p)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-[#075E54] hover:text-[#075E54]"
                    >
                      {tr(p.nameSw, p.nameEn)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Presets Bar */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-2">
                <span className="text-[11px] font-bold text-slate-500">
                  {tr('Miundo ya Haraka:', 'Quick Templates:')}
                </span>
                {TABLE_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleApplyPreset(p)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-[#0E2640] hover:bg-white"
                  >
                    {tr(p.nameSw, p.nameEn)}
                  </button>
                ))}
              </div>

              {/* Editable Table Grid */}
              <div className="overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-xs">
                <table className="w-full min-w-[500px] border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#0E2640] text-white">
                      <th className="w-10 border-b border-slate-300 px-2 py-2 text-center text-[10px] font-bold text-slate-400">
                        #
                      </th>
                      {headers.map((h, colIdx) => (
                        <th key={colIdx} className="border-b border-slate-300 px-2.5 py-2">
                          <input
                            type="text"
                            value={h}
                            onChange={(e) => handleHeaderChange(colIdx, e.target.value)}
                            placeholder={`Kichwa ${colIdx + 1}`}
                            className="w-full rounded-md border border-white/20 bg-white/10 px-2 py-1 font-bold text-white placeholder-slate-400 focus:bg-white focus:text-[#0E2640] focus:outline-none"
                          />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {gridRows.map((row, rowIdx) => (
                      <tr key={rowIdx} className={rowIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                        <td className="px-2 py-1.5 text-center font-mono text-[10px] font-semibold text-slate-400">
                          {rowIdx + 1}
                        </td>
                        {headers.map((_, colIdx) => (
                          <td key={colIdx} className="px-2 py-1.5">
                            <input
                              type="text"
                              value={row[colIdx] || ''}
                              onChange={(e) => handleCellChange(rowIdx, colIdx, e.target.value)}
                              placeholder="..."
                              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1 text-slate-800 focus:border-[#0E2640] focus:bg-amber-50/20 focus:outline-none"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {tr(
                    `Ina nguzo ${colsCount} na mistari ${rowsCount}. Unaweza kuongeza au kupunguza wakati wowote.`,
                    `Has ${colsCount} column(s) and ${rowsCount} row(s). You can add or remove anytime.`
                  )}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleUpdateRows(rowsCount + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{tr('Ongeza Mstari', 'Add Row')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateCols(colsCount + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{tr('Ongeza Nguzo', 'Add Col')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
          >
            {tr('Ghairi', 'Cancel')}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmInsert}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E2640] px-5 py-2 text-xs font-bold text-white shadow-md transition-colors hover:bg-[#163A5F]"
            >
              <Table className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
              <span>{tr('Chomeka Jedwali Kwenye Note', 'Insert Table into Note')}</span>
            </button>
          </div>
        </div>
      </div>
  );

  if (inline) {
    return tableCard;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-5">
      {tableCard}
    </div>
  );
};
