import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AtSign,
  Bold,
  ClipboardList,
  Code2,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Palette,
  Quote,
  RotateCcw,
  Send,
  Sparkles,
  Table,
  Type,
  Underline,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import type { SlideAiPresetAction } from '../../services/maloshaAiService';
import {
  MAKALA_HIGHLIGHT_COLORS,
  MAKALA_TEXT_COLORS,
  MakalaFormatAction,
} from '../../utils/makalaSelectionFormatter';

export const FLOATING_PUNCTUATION_SYMBOLS = [
  '.', ',', ';', ':', '?', '!', '…', '—', '–',
  '«»', '“”', '‘’', '()', '[]', '{}', '/', '\\', '|', "'", '"',
];

export const FLOATING_ACADEMIC_MATH_SYMBOLS = [
  '•', '✓', '✗', '★', '→', '⇒', '↔', '±', '×', '÷',
  '=', '≠', '≤', '≥', '%', '°', '²', '³', '§', '¶', '©', '®', '™', '№',
];

export interface FloatingSelectionAnchor {
  x: number;
  y: number;
  selectedWordCount: number;
  signature: string;
}

function measureTextareaSelectionCaretViewport(
  el: HTMLTextAreaElement,
  charIndex: number
): { x: number; y: number } {
  const rect = el.getBoundingClientRect();
  try {
    const cs = window.getComputedStyle(el);
    const mirror = document.createElement('div');
    const props = [
      'boxSizing',
      'width',
      'paddingTop',
      'paddingRight',
      'paddingBottom',
      'paddingLeft',
      'borderTopWidth',
      'borderRightWidth',
      'borderBottomWidth',
      'borderLeftWidth',
      'fontFamily',
      'fontSize',
      'fontWeight',
      'fontStyle',
      'letterSpacing',
      'lineHeight',
      'textAlign',
      'textTransform',
      'wordSpacing',
    ] as const;
    mirror.style.position = 'fixed';
    mirror.style.visibility = 'hidden';
    mirror.style.pointerEvents = 'none';
    mirror.style.top = '-9999px';
    mirror.style.left = '-9999px';
    mirror.style.whiteSpace = 'pre-wrap';
    mirror.style.wordWrap = 'break-word';
    mirror.style.overflow = 'hidden';
    props.forEach((prop) => {
      mirror.style[prop] = cs[prop];
    });
    if (!mirror.style.width || mirror.style.width === '0px') {
      mirror.style.width = `${rect.width}px`;
    }
    const textBefore = el.value.slice(0, Math.max(0, Math.min(charIndex, el.value.length)));
    mirror.textContent = textBefore;
    const marker = document.createElement('span');
    marker.textContent = '\u200b';
    mirror.appendChild(marker);
    document.body.appendChild(mirror);

    const markerLeft = marker.offsetLeft - el.scrollLeft;
    const markerTop = marker.offsetTop - el.scrollTop;
    document.body.removeChild(mirror);

    const x = Math.max(rect.left + 16, Math.min(rect.right - 16, rect.left + markerLeft));
    const y = Math.max(rect.top + 12, Math.min(rect.bottom - 12, rect.top + markerTop));
    return { x, y };
  } catch {
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + Math.min(120, rect.height / 2),
    };
  }
}

export function computeTextareaSelectionAnchor(
  el: HTMLTextAreaElement | null,
  pointerClient?: { x: number; y: number } | null
): FloatingSelectionAnchor | null {
  if (!el) return null;
  const start = el.selectionStart ?? 0;
  const end = el.selectionEnd ?? 0;
  if (end <= start) return null;

  const selectedSlice = el.value.slice(start, end);
  if (!selectedSlice.trim()) return null;

  const selectedWordCount = selectedSlice.trim().split(/\s+/).filter(Boolean).length;
  const rect = el.getBoundingClientRect();
  const signature = `${start}:${end}:${selectedSlice.slice(0, 48)}`;

  if (
    pointerClient &&
    pointerClient.x >= rect.left - 24 &&
    pointerClient.x <= rect.right + 24 &&
    pointerClient.y >= rect.top - 24 &&
    pointerClient.y <= rect.bottom + 24
  ) {
    return {
      x: pointerClient.x,
      y: pointerClient.y,
      selectedWordCount,
      signature,
    };
  }

  const midIdx = Math.floor((start + end) / 2);
  const measured = measureTextareaSelectionCaretViewport(el, midIdx);
  return {
    x: measured.x,
    y: measured.y,
    selectedWordCount,
    signature,
  };
}

interface SelectionFloatingFormatToolbarProps {
  anchor: FloatingSelectionAnchor | null;
  positionMode?: 'near' | 'top';
  onApplyFormat: (action: MakalaFormatAction, fallbackSample: string) => void;
  onInsertSymbol?: (symbol: string) => void;
  onOpenInlineMedia?: () => void;
  onOpenTableBuilder?: () => void;
  onInsertQuizHere?: () => void;
  onAutoFormat?: () => void;
  selectedTextPreview?: string;
  onAiTransformSelection?: (
    instruction: string,
    presetAction?: SlideAiPresetAction
  ) => Promise<void>;
  aiBusy?: boolean;
  canUndoAi?: boolean;
  onUndoAi?: () => void;
  onClose: () => void;
  showCodeAction?: boolean;
  showDividerAction?: boolean;
  showAlignAction?: boolean;
}

export const SelectionFloatingFormatToolbar: React.FC<
  SelectionFloatingFormatToolbarProps
> = ({
  anchor,
  positionMode = 'near',
  onApplyFormat,
  onInsertSymbol,
  onOpenInlineMedia,
  onOpenTableBuilder,
  onInsertQuizHere,
  onAutoFormat,
  selectedTextPreview = '',
  onAiTransformSelection,
  aiBusy = false,
  canUndoAi = false,
  onUndoAi,
  onClose,
  showCodeAction = true,
  showDividerAction = true,
  showAlignAction = true,
}) => {
  const { tr } = useLanguage();
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 12, top: 80 });
  const [subTray, setSubTray] = useState<'none' | 'symbols' | 'colors' | 'case' | 'ai'>('none');
  const [aiPrompt, setAiPrompt] = useState('');

  useEffect(() => {
    setSubTray('none');
    setAiPrompt('');
  }, [anchor?.signature]);

  useLayoutEffect(() => {
    if (!anchor || typeof window === 'undefined') return;
    const panelW = panelRef.current?.offsetWidth || Math.min(window.innerWidth - 16, 370);
    const panelH = panelRef.current?.offsetHeight || 220;

    const minLeft = 8;
    const maxLeft = Math.max(8, window.innerWidth - panelW - 8);

    if (positionMode === 'top') {
      const centeredLeft = Math.max(minLeft, Math.min(maxLeft, window.innerWidth / 2 - panelW / 2));
      setCoords({ left: Math.round(centeredLeft), top: 12 });
      return;
    }

    const clampedLeft = Math.max(minLeft, Math.min(maxLeft, anchor.x - panelW / 2));

    const spaceAbove = anchor.y - 14;
    const spaceBelow = window.innerHeight - anchor.y - 26;
    let computedTop = anchor.y - panelH - 14;
    if (spaceAbove < panelH && spaceBelow >= spaceAbove) {
      computedTop = anchor.y + 24;
    }
    computedTop = Math.max(8, Math.min(window.innerHeight - panelH - 8, computedTop));

    setCoords({ left: Math.round(clampedLeft), top: Math.round(computedTop) });
  }, [anchor, positionMode, subTray]);

  useEffect(() => {
    if (!anchor) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDownOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (panelRef.current && target && panelRef.current.contains(target)) {
        return;
      }
      // If user clicked outside textarea/toolbar (unless AI input inside panel), collapse gracefully
      if (
        target instanceof HTMLElement &&
        target.tagName !== 'TEXTAREA' &&
        !(panelRef.current && panelRef.current.contains(target))
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDownOutside);
    document.addEventListener('touchstart', onPointerDownOutside, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDownOutside);
      document.removeEventListener('touchstart', onPointerDownOutside);
    };
  }, [anchor, onClose]);

  if (!anchor || typeof document === 'undefined') return null;

  const btnCls =
    'inline-flex min-h-[32px] min-w-[32px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 shadow-2xs transition-colors hover:border-[#075E54] hover:bg-emerald-50 hover:text-[#075E54]';

  const triggerAndDismiss = (fn: () => void) => {
    fn();
    onClose();
  };

  return createPortal(
    <div
      ref={panelRef}
      role="toolbar"
      aria-label={tr('Vifaa vya Kuhariri Papo Hapo', 'Floating Selection Toolbar')}
      onMouseDown={(e) => e.preventDefault()}
      style={{
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        maxWidth: 'calc(100vw - 16px)',
      }}
      className="fixed z-[130] w-[372px] overflow-hidden rounded-2xl border border-[#0E2640]/20 bg-white/98 shadow-[0_18px_42px_-12px_rgba(14,38,64,0.42)] backdrop-blur-md"
    >
      {/* Top Dark Header Bar */}
      <div className="flex items-center justify-between gap-2 bg-[#0E2640] px-3 py-1.5 text-white">
        <span className="truncate text-[11px] font-extrabold text-[#25D366]">
          {tr(
            `Maneno ${anchor.selectedWordCount} yamechaguliwa — tumia zana hapa`,
            `${anchor.selectedWordCount} word(s) highlighted — apply & close`
          )}
        </span>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClose}
          aria-label={tr('Funga menyu', 'Close floating toolbar')}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-300 hover:bg-white/15 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="max-h-[52vh] space-y-2 overflow-y-auto p-2.5">
        {/* Primary Formatting Icons & Actions */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => triggerAndDismiss(() => onApplyFormat('h2', tr('Kichwa Kikuu', 'Heading')))}
            title={tr('Kichwa Kikuu (H2)', 'Heading H2')}
            className={btnCls}
          >
            <Heading2 className="h-3.5 w-3.5" />
            <span>H2</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => triggerAndDismiss(() => onApplyFormat('h3', tr('Kichwa Kidogo', 'Subheading')))}
            title={tr('Kichwa Kidogo (H3)', 'Subheading H3')}
            className={btnCls}
          >
            <Heading3 className="h-3.5 w-3.5" />
            <span>H3</span>
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => triggerAndDismiss(() => onApplyFormat('bold', tr('maneno mazito', 'bold')))}
            title="Bold"
            className={btnCls}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => triggerAndDismiss(() => onApplyFormat('italic', tr('mlalo', 'italic')))}
            title="Italic"
            className={btnCls}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => triggerAndDismiss(() => onApplyFormat('underline', tr('mstari', 'underline')))}
            title="Underline"
            className={btnCls}
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => triggerAndDismiss(() => onApplyFormat('bullets', tr('Hoja', 'Bullet')))}
            title={tr('Orodha (-)', 'Bullets')}
            className={btnCls}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => triggerAndDismiss(() => onApplyFormat('numbered', tr('Hatua', 'Step')))}
            title={tr('Namba (1.)', 'Numbered')}
            className={btnCls}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => triggerAndDismiss(() => onApplyFormat('quote', tr('Nukuu', 'Quote')))}
            title={tr('Nukuu (>)', 'Quote')}
            className={btnCls}
          >
            <Quote className="h-3.5 w-3.5" />
          </button>

          {showAlignAction && (
            <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => triggerAndDismiss(() => onApplyFormat('align_left', ''))}
                title={tr('Panga Kushoto', 'Align Left')}
                className="inline-flex min-h-[32px] items-center justify-center px-2 text-slate-700 hover:bg-slate-100"
              >
                <AlignLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => triggerAndDismiss(() => onApplyFormat('align_center', ''))}
                title={tr('Panga Katikati', 'Align Center')}
                className="inline-flex min-h-[32px] items-center justify-center border-x border-slate-200 px-2 text-slate-700 hover:bg-slate-100"
              >
                <AlignCenter className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => triggerAndDismiss(() => onApplyFormat('align_right', ''))}
                title={tr('Panga Kulia', 'Align Right')}
                className="inline-flex min-h-[32px] items-center justify-center px-2 text-slate-700 hover:bg-slate-100"
              >
                <AlignRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {showCodeAction && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(() => onApplyFormat('code', 'npm install'))}
              title={tr('Weka kama Code', 'Wrap as Code')}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-[#25D366] hover:bg-slate-800"
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>Code</span>
            </button>
          )}

          {showDividerAction && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(() => onApplyFormat('divider', ''))}
              title={tr('Mstari (---)', 'Divider')}
              className={btnCls}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Sub-Tray Switcher + Structure Tools */}
        <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-1.5">
          {onInsertSymbol && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setSubTray((t) => (t === 'symbols' ? 'none' : 'symbols'))}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                subTray === 'symbols'
                  ? 'border-[#075E54] bg-emerald-50 text-[#075E54]'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <span className="font-mono font-black">.,?!</span>
              <span>{tr('Alama Zote', 'All Symbols')}</span>
            </button>
          )}

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setSubTray((t) => (t === 'colors' ? 'none' : 'colors'))}
            className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
              subTray === 'colors'
                ? 'border-[#B80000] bg-rose-50 text-[#B80000]'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <Palette className="h-3.5 w-3.5 text-[#B80000]" />
            <span>{tr('Rangi & Angaza', 'Colors')}</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setSubTray((t) => (t === 'case' ? 'none' : 'case'))}
            className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
              subTray === 'case'
                ? 'border-[#0E2640] bg-slate-100 text-[#0E2640]'
                : 'border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <Type className="h-3.5 w-3.5" />
            <span>AA</span>
          </button>

          {onOpenTableBuilder && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(onOpenTableBuilder)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
            >
              <Table className="h-3.5 w-3.5 text-emerald-700" />
              <span>{tr('Jedwali', 'Table')}</span>
            </button>
          )}

          {onOpenInlineMedia && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(onOpenInlineMedia)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-[#0E2640] hover:bg-amber-100"
            >
              <AtSign className="h-3.5 w-3.5 text-[#B80000]" />
              <span>{tr('Media', 'Media')}</span>
            </button>
          )}

          {onInsertQuizHere && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(onInsertQuizHere)}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-[#0E2640] bg-[#0E2640]/10 px-2 py-1 text-[11px] font-extrabold text-[#0E2640] hover:bg-[#0E2640] hover:text-white"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>{tr('Maswali Hapa', 'Quiz Here')}</span>
            </button>
          )}

          {onAiTransformSelection && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setSubTray((t) => (t === 'ai' ? 'none' : 'ai'))}
              className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                subTray === 'ai'
                  ? 'border-[#0A2540] bg-[#0A2540] text-amber-300'
                  : 'border-amber-300 bg-gradient-to-r from-amber-50 to-emerald-50 text-[#0A2540] hover:border-[#0A2540]'
              }`}
            >
              {aiBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              )}
              <span>M-Ai</span>
            </button>
          )}

          {canUndoAi && onUndoAi && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onUndoAi();
              }}
              title={tr('Rudisha mabadiliko ya M-Ai', 'Undo M-Ai edit')}
              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="h-3 w-3" />
              <span>{tr('Rudisha', 'Undo')}</span>
            </button>
          )}

          {onAutoFormat && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(onAutoFormat)}
              className="ml-auto inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#0E2640] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#163A5F]"
            >
              <Sparkles className="h-3 w-3 text-amber-300" />
              <span>{tr('Kisomi', 'Auto')}</span>
            </button>
          )}
        </div>

        {/* Expanded Sub-Tray: M-Ai Selection Editor */}
        {subTray === 'ai' && onAiTransformSelection && (
          <div className="space-y-2 rounded-xl border border-[#0A2540]/20 bg-slate-50/95 p-2.5">
            {selectedTextPreview && (
              <p className="truncate rounded-md bg-white px-2 py-1 text-[10px] font-medium text-slate-500 border border-slate-200">
                “{selectedTextPreview.trim().slice(0, 90)}”
              </p>
            )}
            <div className="flex flex-wrap gap-1">
              {(
                [
                  {
                    preset: 'bullets' as SlideAiPresetAction,
                    label: tr('• Bullet', '• Bullets'),
                    instr: tr('Weka maneno haya kama orodha ya bullet (- ) yenye mpangilio mzuri.', 'Convert this highlighted text into clean bullet points.'),
                  },
                  {
                    preset: 'heading' as SlideAiPresetAction,
                    label: tr('H2 Kichwa', 'H2 Title'),
                    instr: tr('Badili maneno haya kuwa kichwa kikuu (## ) chenye mvuto.', 'Format as a clear H2 slide heading (## ).'),
                  },
                  {
                    preset: 'color' as SlideAiPresetAction,
                    label: tr('Rangi', 'Color'),
                    instr: tr('Weka rangi nzuri ya kitaaluma ([color=#B80000]...[/color]) kwa maneno muhimu.', 'Highlight key words with clean color emphasis tags.'),
                  },
                  {
                    preset: 'center' as SlideAiPresetAction,
                    label: tr('Katikati', 'Center'),
                    instr: tr('Panga maandishi haya katikati ([align=center]...[/align]).', 'Center-align this text using [align=center]...[/align].'),
                  },
                  {
                    preset: 'polish' as SlideAiPresetAction,
                    label: tr('Panga Kisomi', 'Polish'),
                    instr: tr('Sahihisha, panga sentensi vizuri na uboreshe mtiririko wa kitaaluma.', 'Polish grammar, clarity, and scholarly flow cleanly.'),
                  },
                  {
                    preset: 'table' as SlideAiPresetAction,
                    label: tr('Jedwali', 'Table'),
                    instr: tr('Geuza maneno haya kuwa jedwali safi la markdown.', 'Convert this selection into a clean markdown table.'),
                  },
                ] as const
              ).map((item) => (
                <button
                  key={item.preset}
                  type="button"
                  disabled={aiBusy}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void onAiTransformSelection(item.instr, item.preset)}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-bold text-[#0E2640] hover:border-[#075E54] hover:bg-emerald-50 disabled:opacity-50"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div
              className="flex items-center gap-1.5"
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <input
                type="text"
                value={aiPrompt}
                disabled={aiBusy}
                onChange={(e) => setAiPrompt(e.target.value)}
                onMouseDown={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && aiPrompt.trim() && !aiBusy) {
                    e.preventDefault();
                    void onAiTransformSelection(aiPrompt.trim(), 'custom');
                  }
                }}
                placeholder={tr(
                  'Agiza AI: mf. weka bullet, rangi nyekundu, kichwa, kati...',
                  'Tell AI: e.g. make bullets, color red, center, polish...'
                )}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#0A2540] focus:outline-none"
              />
              <button
                type="button"
                disabled={aiBusy || !aiPrompt.trim()}
                onClick={() => void onAiTransformSelection(aiPrompt.trim(), 'custom')}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#0A2540] px-2.5 text-[11px] font-bold text-white hover:bg-[#133A63] disabled:opacity-45"
              >
                {aiBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{tr('Tuma', 'Apply')}</span>
              </button>
            </div>
          </div>
        )}

        {/* Expanded Sub-Tray: Full Punctuation & Academic Symbols */}
        {subTray === 'symbols' && onInsertSymbol && (
          <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/90 p-2">
            <p className="text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
              {tr('Alama za Uandishi (Bonyeza kuweka)', 'Punctuation Marks (Tap to apply)')}
            </p>
            <div className="grid grid-cols-7 gap-1">
              {FLOATING_PUNCTUATION_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => triggerAndDismiss(() => onInsertSymbol(sym))}
                  className="flex h-8 items-center justify-center rounded-md border border-slate-200 bg-white font-mono text-xs font-bold text-slate-900 hover:border-[#075E54] hover:bg-emerald-50 hover:text-[#075E54]"
                >
                  {sym}
                </button>
              ))}
            </div>
            <p className="pt-1 text-[10px] font-extrabold tracking-wide text-slate-600 uppercase">
              {tr('Alama za Kitaaluma & Hisabati', 'Academic & Math Symbols')}
            </p>
            <div className="grid grid-cols-8 gap-1">
              {FLOATING_ACADEMIC_MATH_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => triggerAndDismiss(() => onInsertSymbol(sym))}
                  className="flex h-7 items-center justify-center rounded-md border border-slate-200 bg-white font-mono text-xs font-bold text-slate-900 hover:border-[#0E2640] hover:bg-slate-100"
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Expanded Sub-Tray: Text Colors & Highlight Swatches */}
        {subTray === 'colors' && (
          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/90 p-2">
            <div>
              <p className="mb-1 text-[10px] font-extrabold text-slate-600 uppercase">
                {tr('Rangi ya Maandishi', 'Text Color')}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {MAKALA_TEXT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={tr(c.labelSw, c.labelEn)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      triggerAndDismiss(() =>
                        onApplyFormat({ type: 'color', hex: c.hex }, tr('Rangi', 'Color'))
                      )
                    }
                    style={{ backgroundColor: c.hex }}
                    className="h-7 w-7 rounded-full border border-slate-300 shadow-2xs transition-transform hover:scale-110"
                  />
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 flex items-center gap-1 text-[10px] font-extrabold text-slate-600 uppercase">
                <Highlighter className="h-3 w-3 text-amber-600" />
                <span>{tr('Rangi ya Kuangaza (Highlight)', 'Highlight Fill')}</span>
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {MAKALA_HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    title={tr(c.labelSw, c.labelEn)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() =>
                      triggerAndDismiss(() =>
                        onApplyFormat({ type: 'bg', hex: c.hex }, tr('Angaza', 'Highlight'))
                      )
                    }
                    style={{ backgroundColor: c.hex }}
                    className="h-7 w-7 rounded-md border border-slate-300 shadow-2xs transition-transform hover:scale-110"
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Expanded Sub-Tray: Case Options */}
        {subTray === 'case' && (
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-50/90 p-2">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(() => onApplyFormat('upper', 'ABC'))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              UPPERCASE
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(() => onApplyFormat('title', 'Title'))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              Title Case
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => triggerAndDismiss(() => onApplyFormat('lower', 'abc'))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
            >
              lowercase
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
