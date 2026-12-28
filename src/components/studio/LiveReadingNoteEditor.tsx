import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  AtSign,
  Bold,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Code2,
  FileCode2,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  ListTree,
  Minus,
  Palette,
  Plus,
  Presentation,
  Quote,
  Sparkles,
  Table,
  Trash2,
  Type,
  Underline,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { useLanguage } from '../../context/LanguageContext';
import {
  deriveCloudinaryVideoThumbnail,
  optimizeCloudinaryPhotoUrl,
  optimizeCloudinaryVideoPlaybackUrl,
} from '../../services/cloudinaryService';
import {
  MchartNote,
  NotePresentationMode,
  NotePptxThemeId,
  NoteQuizConfig,
  NoteTitleAlign,
} from '../../types';
import { PPTX_THEMES, sanitizeNotePptxTheme } from '../../utils/pptxThemes';
import {
  MAKALA_HIGHLIGHT_COLORS,
  MAKALA_TEXT_COLORS,
  MakalaFormatAction,
  applyInsertSymbolAtCursor,
  applyMakalaFormatAction,
  restoreTextareaSelectionAndScroll,
} from '../../utils/makalaSelectionFormatter';
import { getQuizCheckpoints } from '../../utils/noteQuizEngine';
import {
  NoteBlock,
  getAlignClass,
  parseNoteBlocks,
  serializeNoteBlocksToMarkdown,
} from '../NoteFormattedRenderer';
import { NoteQuizBuilderPanel, createEmptyCheckpoint } from './NoteQuizBuilderPanel';
import {
  FloatingSelectionAnchor,
  SelectionFloatingFormatToolbar,
  computeTextareaSelectionAnchor,
} from './SelectionFloatingFormatToolbar';
import {
  editSlideSelectionWithAi,
  type SlideAiPresetAction,
} from '../../services/maloshaAiService';

const PUNCTUATION_SYMBOLS = [
  '.', ',', ';', ':', '?', '!', '…', '—', '–',
  '«»', '“”', '‘’', '()', '[]', '{}', '/', '\\', '|', "'", '"',
];

const ACADEMIC_MATH_SYMBOLS = [
  '•', '✓', '✗', '★', '→', '⇒', '↔', '±', '×', '÷',
  '=', '≠', '≤', '≥', '%', '°', '²', '³', '§', '¶', '©', '®', '™', '№',
];

const CODE_LANG_OPTIONS = [
  'bash',
  'typescript',
  'javascript',
  'python',
  'sql',
  'html',
  'css',
  'json',
  'code',
];

type FocusedFieldRef =
  | { kind: 'title' }
  | { kind: 'subtitle' }
  | { kind: 'raw' }
  | { kind: 'block'; blockIdx: number; subIdx?: number };

interface LiveReadingNoteEditorProps {
  user?: User | null;
  title: string;
  titleAlign: NoteTitleAlign;
  subtitle: string;
  body: string;
  authorName: string;
  wordCount: number;
  fontSizeClass: string;
  isPdfOnly: boolean;
  isQuizOnly: boolean;
  presentationMode: NotePresentationMode;
  pptxTheme?: NotePptxThemeId;
  quiz: NoteQuizConfig | null;
  prerequisiteNoteId: string;
  availableNotes: MchartNote[];
  currentNoteId: string;
  onChangeTitle: (next: string) => void;
  onChangeTitleAlign: (align: NoteTitleAlign) => void;
  onChangeSubtitle: (next: string) => void;
  onChangeBody: (next: string) => void;
  onChangePresentationMode: (next: NotePresentationMode) => void;
  onChangePptxTheme?: (next: NotePptxThemeId) => void;
  onChangeQuiz: (next: NoteQuizConfig | null) => void;
  onChangePrerequisiteNoteId: (nid: string) => void;
  onOpenTableBuilderAtOffset: (offset: number, selectedText: string) => void;
  onOpenInlineMediaAtOffset: (offset: number) => void;
  onAutoFormat: () => void;
  highlightToolbarEnabled?: boolean;
  onToggleHighlightToolbar?: (enabled: boolean) => void;
  onClearInlineMarker?: (checkpointId: string) => void;
}

const AutoGrowTextarea: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
    innerRef?: (el: HTMLTextAreaElement | null) => void;
  }
> = ({ innerRef, value, className = '', onInput, ...rest }) => {
  const localRef = useRef<HTMLTextAreaElement | null>(null);

  const adjustHeight = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 24)}px`;
  };

  useEffect(() => {
    adjustHeight(localRef.current);
  }, [value]);

  return (
    <textarea
      {...rest}
      ref={(el) => {
        localRef.current = el;
        innerRef?.(el);
        if (el) adjustHeight(el);
      }}
      rows={1}
      value={value}
      onInput={(e) => {
        adjustHeight(e.currentTarget);
        onInput?.(e);
      }}
      className={`w-full resize-none overflow-hidden bg-transparent outline-none ${className}`}
    />
  );
};

export const LiveReadingNoteEditor: React.FC<LiveReadingNoteEditorProps> = ({
  user = null,
  title,
  titleAlign,
  subtitle,
  body,
  authorName,
  wordCount,
  fontSizeClass,
  isPdfOnly,
  isQuizOnly,
  presentationMode,
  pptxTheme = 'office_cobalt',
  quiz,
  prerequisiteNoteId,
  availableNotes,
  currentNoteId,
  onChangeTitle,
  onChangeTitleAlign,
  onChangeSubtitle,
  onChangeBody,
  onChangePresentationMode,
  onChangePptxTheme,
  onChangeQuiz,
  onChangePrerequisiteNoteId,
  onOpenTableBuilderAtOffset,
  onOpenInlineMediaAtOffset,
  onAutoFormat,
  highlightToolbarEnabled = true,
  onToggleHighlightToolbar,
  onClearInlineMarker,
}) => {
  const { tr } = useLanguage();

  const [blocks, setBlocks] = useState<NoteBlock[]>(() => {
    const parsed = parseNoteBlocks(body);
    return parsed.length > 0 ? parsed : [{ type: 'paragraph', text: '' }];
  });
  const lastSerializedRef = useRef<string>(body);

  const [focusedField, setFocusedField] = useState<FocusedFieldRef | null>(null);
  const [selectedWordCount, setSelectedWordCount] = useState(0);
  const [openMenu, setOpenMenu] = useState<'color' | 'bg' | 'case' | 'symbols' | 'add' | null>(
    null
  );
  const [showQuizDrawer, setShowQuizDrawer] = useState(false);
  const [activeCheckpointId, setActiveCheckpointId] = useState<string | null>(null);
  const [rawFallbackMode, setRawFallbackMode] = useState(false);
  const [floatingAnchor, setFloatingAnchor] = useState<FloatingSelectionAnchor | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const suppressFloatingUntilRef = useRef<number>(0);
  const quizDrawerRef = useRef<HTMLDivElement>(null);

  const fieldElementsRef = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const selectionSnapRef = useRef<{
    fieldRef: FocusedFieldRef;
    start: number;
    end: number;
    selectedText: string;
    fullValue: string;
  } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiUndoSnapshot, setAiUndoSnapshot] = useState<{
    title: string;
    subtitle: string;
    body: string;
  } | null>(null);

  // Sync external body updates (Auto-Format, Table/Media modals, Raw edit) back into blocks
  useEffect(() => {
    if (body === lastSerializedRef.current) return;
    lastSerializedRef.current = body;
    const parsed = parseNoteBlocks(body);
    setBlocks(parsed.length > 0 ? parsed : [{ type: 'paragraph', text: '' }]);
  }, [body]);

  const commitBlocks = (nextBlocks: NoteBlock[]) => {
    const safeBlocks: NoteBlock[] =
      nextBlocks.length > 0 ? nextBlocks : [{ type: 'paragraph', text: '' }];
    setBlocks(safeBlocks);
    const serialized = serializeNoteBlocksToMarkdown(safeBlocks);
    lastSerializedRef.current = serialized;
    onChangeBody(serialized);
  };

  const getFieldKey = (ref: FocusedFieldRef | null): string | null => {
    if (!ref) return null;
    if (ref.kind === 'title') return 'title';
    if (ref.kind === 'subtitle') return 'subtitle';
    if (ref.kind === 'raw') return 'raw';
    return `block-${ref.blockIdx}-${ref.subIdx ?? 0}`;
  };

  const focusFieldSoon = (key: string, selStart?: number, selEnd?: number) => {
    window.requestAnimationFrame(() => {
      const el = fieldElementsRef.current[key];
      if (!el) return;
      try {
        el.focus({ preventScroll: true });
      } catch {
        el.focus();
      }
      if (typeof selStart === 'number') {
        try {
          el.setSelectionRange(selStart, selEnd ?? selStart);
        } catch {
          // Ignore invalid range
        }
      }
    });
  };

  const updateSelectionCount = (el: HTMLTextAreaElement | null) => {
    if (!el) {
      setSelectedWordCount(0);
      setFloatingAnchor(null);
      return;
    }
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end <= start) {
      setSelectedWordCount(0);
      setFloatingAnchor(null);
      return;
    }
    const rawSlice = el.value.slice(start, end);
    const sel = rawSlice.trim();
    const wc = sel ? sel.split(/\s+/).filter(Boolean).length : 0;
    setSelectedWordCount(wc);
    if (sel) {
      const matchedEntry = Object.entries(fieldElementsRef.current).find(([, node]) => node === el);
      let resolvedRef: FocusedFieldRef | null = focusedField;
      if (matchedEntry) {
        const key = matchedEntry[0];
        if (key === 'title') resolvedRef = { kind: 'title' };
        else if (key === 'subtitle') resolvedRef = { kind: 'subtitle' };
        else if (key === 'raw') resolvedRef = { kind: 'raw' };
        else if (key.startsWith('block-')) {
          const [, bStr, sStr] = key.split('-');
          resolvedRef = {
            kind: 'block',
            blockIdx: Number(bStr) || 0,
            subIdx: Number(sStr) || 0,
          };
        }
      }
      if (resolvedRef) {
        selectionSnapRef.current = {
          fieldRef: resolvedRef,
          start,
          end,
          selectedText: rawSlice,
          fullValue: el.value,
        };
      }
    }
    if (!highlightToolbarEnabled) {
      setFloatingAnchor(null);
      return;
    }
    if (Date.now() < suppressFloatingUntilRef.current) return;
    setFloatingAnchor(computeTextareaSelectionAnchor(el, lastPointerRef.current));
  };

  useEffect(() => {
    if (!highlightToolbarEnabled) {
      setFloatingAnchor(null);
    }
  }, [highlightToolbarEnabled]);

  const updateSelectionCountRef = useRef(updateSelectionCount);
  updateSelectionCountRef.current = updateSelectionCount;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleSelectionChange = () => {
      const activeEl = document.activeElement;
      if (!(activeEl instanceof HTMLTextAreaElement)) return;
      const isManagedField = Object.values(fieldElementsRef.current).some((el) => el === activeEl);
      if (isManagedField) {
        updateSelectionCountRef.current(activeEl);
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, []);

  const dismissFloatingToolbar = () => {
    suppressFloatingUntilRef.current = Date.now() + 280;
    setFloatingAnchor(null);
  };

  const getActiveTextarea = (): HTMLTextAreaElement | null => {
    const key = getFieldKey(focusedField);
    if (key && fieldElementsRef.current[key]) {
      return fieldElementsRef.current[key];
    }
    const firstKey = Object.keys(fieldElementsRef.current).find(
      (k) => k.startsWith('block-') && fieldElementsRef.current[k]
    );
    return firstKey ? fieldElementsRef.current[firstKey] : null;
  };

  const getOffsetAfterActiveBlock = (): number => {
    if (focusedField?.kind === 'block') {
      const prefix = serializeNoteBlocksToMarkdown(blocks.slice(0, focusedField.blockIdx + 1));
      return prefix.length;
    }
    return body.length;
  };

  const applyValueToFieldRef = (ref: FocusedFieldRef, nextValue: string) => {
    if (ref.kind === 'title') {
      onChangeTitle(nextValue);
      return;
    }
    if (ref.kind === 'subtitle') {
      onChangeSubtitle(nextValue);
      return;
    }
    if (ref.kind === 'raw') {
      onChangeBody(nextValue);
      return;
    }
    const next = [...blocks];
    const blk = next[ref.blockIdx];
    if (!blk) return;

    if (blk.type === 'h2' || blk.type === 'h3' || blk.type === 'paragraph') {
      next[ref.blockIdx] = { ...blk, text: nextValue };
    } else if (blk.type === 'bullets') {
      const items = [...blk.items];
      items[ref.subIdx ?? 0] = nextValue;
      next[ref.blockIdx] = { ...blk, items };
    } else if (blk.type === 'numbered') {
      const items = [...blk.items];
      const idx = ref.subIdx ?? 0;
      if (items[idx]) {
        items[idx] = { ...items[idx], text: nextValue };
      }
      next[ref.blockIdx] = { ...blk, items };
    } else if (blk.type === 'quote') {
      const lines = [...blk.lines];
      lines[ref.subIdx ?? 0] = nextValue;
      next[ref.blockIdx] = { ...blk, lines };
    } else if (blk.type === 'code') {
      next[ref.blockIdx] = { ...blk, code: nextValue };
    }
    commitBlocks(next);
  };

  const handleLiveAiTransformSelection = async (
    instruction: string,
    presetAction: SlideAiPresetAction = 'custom'
  ) => {
    const snap = selectionSnapRef.current;
    if (!snap || !snap.selectedText.trim() || aiBusy) return;
    const { fieldRef, start, end, selectedText, fullValue } = snap;
    setAiBusy(true);
    try {
      const replacement = await editSlideSelectionWithAi({
        selectedText,
        instruction,
        presetAction,
        noteTitle: title,
        contextBefore: fullValue.slice(Math.max(0, start - 180), start),
        contextAfter: fullValue.slice(end, Math.min(fullValue.length, end + 180)),
        user,
      });

      setAiUndoSnapshot({ title, subtitle, body });
      const nextVal = `${fullValue.slice(0, start)}${replacement}${fullValue.slice(end)}`;

      const containsBlockSyntax =
        fieldRef.kind === 'block' &&
        (replacement.includes('\n') || /^(#{2,3}\s+|[-*•]\s+|\d+\.\s+|>\s+|\|)/m.test(replacement));

      if (containsBlockSyntax) {
        const nextBlocks = [...blocks];
        const blk = nextBlocks[fieldRef.blockIdx];
        if (blk && (blk.type === 'paragraph' || blk.type === 'h2' || blk.type === 'h3')) {
          const parsedSubBlocks = parseNoteBlocks(nextVal);
          if (parsedSubBlocks.length > 0) {
            nextBlocks.splice(fieldRef.blockIdx, 1, ...parsedSubBlocks);
            commitBlocks(nextBlocks);
          } else {
            applyValueToFieldRef(fieldRef, nextVal);
          }
        } else {
          applyValueToFieldRef(fieldRef, nextVal);
        }
      } else {
        applyValueToFieldRef(fieldRef, nextVal);
      }

      const key = getFieldKey(fieldRef);
      if (key && !containsBlockSyntax) {
        focusFieldSoon(key, start, start + replacement.length);
      }
      dismissFloatingToolbar();
    } finally {
      setAiBusy(false);
    }
  };

  const handleLiveUndoAi = () => {
    if (!aiUndoSnapshot) return;
    onChangeTitle(aiUndoSnapshot.title);
    onChangeSubtitle(aiUndoSnapshot.subtitle);
    onChangeBody(aiUndoSnapshot.body);
    const parsed = parseNoteBlocks(aiUndoSnapshot.body);
    setBlocks(parsed.length > 0 ? parsed : [{ type: 'paragraph', text: '' }]);
    lastSerializedRef.current = aiUndoSnapshot.body;
    setAiUndoSnapshot(null);
    dismissFloatingToolbar();
  };

  const handleApplyInlineFormat = (action: MakalaFormatAction, fallbackSample: string) => {
    // Handle Title / Block alignment directly on the structured block!
    if (action === 'align_left' || action === 'align_center' || action === 'align_right') {
      const nextAlign: NoteTitleAlign =
        action === 'align_center' ? 'center' : action === 'align_right' ? 'right' : 'left';
      if (!focusedField || focusedField.kind === 'title' || focusedField.kind === 'subtitle') {
        onChangeTitleAlign(nextAlign);
        return;
      }
      if (focusedField.kind === 'block') {
        const blk = blocks[focusedField.blockIdx];
        if (blk && (blk.type === 'h2' || blk.type === 'h3' || blk.type === 'paragraph')) {
          const next = [...blocks];
          next[focusedField.blockIdx] = { ...blk, align: nextAlign };
          commitBlocks(next);
          return;
        }
        onChangeTitleAlign(nextAlign);
        return;
      }
    }

    const activeRef: FocusedFieldRef = focusedField || { kind: 'block', blockIdx: 0, subIdx: 0 };
    const el = getActiveTextarea();
    if (!el) return;

    const curVal = el.value;
    const start = el.selectionStart ?? curVal.length;
    const end = el.selectionEnd ?? curVal.length;
    const hasSel = end > start;

    // Special handling for `code`: if user highlighted words inside any text field, wrap as inline copyable `code` chip;
    // if user clicked Code without selection on a paragraph, convert that block cleanly into a dark Code card!
    if (action === 'code') {
      if (hasSel && activeRef.kind === 'block') {
        const selected = curVal.slice(start, end);
        const isAlreadyInline = /^`[^`\n]+`$/.test(selected);
        const replacement = isAlreadyInline ? selected.slice(1, -1) : `\`${selected}\``;
        const nextVal = curVal.slice(0, start) + replacement + curVal.slice(end);
        applyValueToFieldRef(activeRef, nextVal);
        restoreTextareaSelectionAndScroll(el, start, start + replacement.length, {
          textareaScrollTop: el.scrollTop,
          windowScrollY: window.scrollY,
          scrollParent: null,
          parentScrollTop: 0,
        });
        return;
      }
      if (!hasSel && activeRef.kind === 'block') {
        const blk = blocks[activeRef.blockIdx];
        if (blk && blk.type === 'paragraph') {
          const next = [...blocks];
          next[activeRef.blockIdx] = {
            type: 'code',
            language: 'bash',
            code: blk.text.trim() || fallbackSample || 'npm install',
          };
          commitBlocks(next);
          focusFieldSoon(`block-${activeRef.blockIdx}-0`);
          return;
        }
      }
    }

    // Block-level type switches when focused on a paragraph
    if (activeRef.kind === 'block' && !hasSel) {
      const blk = blocks[activeRef.blockIdx];
      if (blk && blk.type === 'paragraph') {
        if (action === 'h2') {
          const next = [...blocks];
          next[activeRef.blockIdx] = {
            type: 'h2',
            id: `live-h2-${activeRef.blockIdx}`,
            text: blk.text || fallbackSample,
            align: blk.align,
          };
          commitBlocks(next);
          focusFieldSoon(`block-${activeRef.blockIdx}-0`);
          return;
        }
        if (action === 'h3') {
          const next = [...blocks];
          next[activeRef.blockIdx] = {
            type: 'h3',
            id: `live-h3-${activeRef.blockIdx}`,
            text: blk.text || fallbackSample,
            align: blk.align,
          };
          commitBlocks(next);
          focusFieldSoon(`block-${activeRef.blockIdx}-0`);
          return;
        }
        if (action === 'bullets') {
          const next = [...blocks];
          next[activeRef.blockIdx] = {
            type: 'bullets',
            items: [blk.text || fallbackSample],
          };
          commitBlocks(next);
          focusFieldSoon(`block-${activeRef.blockIdx}-0`);
          return;
        }
        if (action === 'numbered') {
          const next = [...blocks];
          next[activeRef.blockIdx] = {
            type: 'numbered',
            items: [{ num: '1', text: blk.text || fallbackSample }],
          };
          commitBlocks(next);
          focusFieldSoon(`block-${activeRef.blockIdx}-0`);
          return;
        }
        if (action === 'quote') {
          const next = [...blocks];
          next[activeRef.blockIdx] = {
            type: 'quote',
            lines: [blk.text || fallbackSample],
          };
          commitBlocks(next);
          focusFieldSoon(`block-${activeRef.blockIdx}-0`);
          return;
        }
      }
    }

    const { nextBody, nextSelStart, nextSelEnd, snapshot } = applyMakalaFormatAction(
      curVal,
      el,
      action,
      fallbackSample
    );
    applyValueToFieldRef(activeRef, nextBody);
    restoreTextareaSelectionAndScroll(el, nextSelStart, nextSelEnd, snapshot);
    window.requestAnimationFrame(() => updateSelectionCount(el));
  };

  const handleInsertSymbol = (symbol: string) => {
    const activeRef: FocusedFieldRef = focusedField || { kind: 'block', blockIdx: 0, subIdx: 0 };
    const el = getActiveTextarea();
    if (!el) return;
    const { nextBody, nextSelStart, nextSelEnd, snapshot } = applyInsertSymbolAtCursor(
      el.value,
      el,
      symbol
    );
    applyValueToFieldRef(activeRef, nextBody);
    restoreTextareaSelectionAndScroll(el, nextSelStart, nextSelEnd, snapshot);
  };

  const insertBlockAfter = (afterIdx: number, newBlock: NoteBlock) => {
    const next = [...blocks];
    const insertAt = Math.min(Math.max(0, afterIdx + 1), next.length);
    next.splice(insertAt, 0, newBlock);
    commitBlocks(next);
    setFocusedField({ kind: 'block', blockIdx: insertAt, subIdx: 0 });
    focusFieldSoon(`block-${insertAt}-0`);
    setOpenMenu(null);
  };

  const insertQuizCheckpointAfter = (afterIdx: number) => {
    const existingCheckpoints = getQuizCheckpoints(quiz, true);
    const newChk = createEmptyCheckpoint(existingCheckpoints.length + 1, 'middle');
    const nextCheckpoints = [...existingCheckpoints, newChk];
    const flattened = nextCheckpoints.flatMap((c) => c.questions);
    const totalPass = nextCheckpoints.reduce(
      (sum, c) => sum + (c.questions.length > 0 ? c.passMarks : 0),
      0
    );
    const nextQuiz: NoteQuizConfig = {
      enabled: flattened.length > 0,
      title: quiz?.title || title.trim() || '',
      placement: nextCheckpoints.length === 1 ? nextCheckpoints[0].placement : (quiz?.placement || 'middle'),
      passMarks: totalPass || newChk.passMarks,
      revealAnswerOnWrong: quiz?.revealAnswerOnWrong ?? false,
      carryCooldownKey: quiz?.carryCooldownKey ?? '1h',
      maxAttemptsBeforeCarry: quiz?.maxAttemptsBeforeCarry ?? 6,
      questions: flattened,
      checkpoints: nextCheckpoints,
    };
    onChangeQuiz(nextQuiz);

    const next = [...blocks];
    const insertAt = Math.min(Math.max(0, afterIdx + 1), next.length);
    next.splice(insertAt, 0, { type: 'quiz_checkpoint', checkpointId: newChk.id });
    commitBlocks(next);

    setActiveCheckpointId(newChk.id);
    setShowQuizDrawer(true);
    setOpenMenu(null);
    window.requestAnimationFrame(() => {
      quizDrawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const removeBlockAt = (idx: number) => {
    const next = blocks.filter((_, i) => i !== idx);
    commitBlocks(next);
    if (next.length > 0) {
      const targetIdx = Math.max(0, idx - 1);
      setFocusedField({ kind: 'block', blockIdx: targetIdx, subIdx: 0 });
      focusFieldSoon(`block-${targetIdx}-0`);
    }
  };

  const moveBlock = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= blocks.length) return;
    const next = [...blocks];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    commitBlocks(next);
    setFocusedField({ kind: 'block', blockIdx: targetIdx, subIdx: 0 });
  };

  const convertBlockType = (idx: number, targetType: 'h2' | 'h3' | 'paragraph' | 'bullets' | 'numbered' | 'quote' | 'code') => {
    const blk = blocks[idx];
    if (!blk) return;
    let rawText = '';
    if (blk.type === 'h2' || blk.type === 'h3' || blk.type === 'paragraph') rawText = blk.text;
    else if (blk.type === 'bullets') rawText = blk.items.join('\n');
    else if (blk.type === 'numbered') rawText = blk.items.map((i) => i.text).join('\n');
    else if (blk.type === 'quote') rawText = blk.lines.join('\n');
    else if (blk.type === 'code') rawText = blk.code;

    const next = [...blocks];
    if (targetType === 'h2') {
      next[idx] = { type: 'h2', id: `live-h2-${idx}`, text: rawText.replace(/\n+/g, ' ').trim() };
    } else if (targetType === 'h3') {
      next[idx] = { type: 'h3', id: `live-h3-${idx}`, text: rawText.replace(/\n+/g, ' ').trim() };
    } else if (targetType === 'paragraph') {
      next[idx] = { type: 'paragraph', text: rawText.trim() };
    } else if (targetType === 'bullets') {
      const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);
      next[idx] = { type: 'bullets', items: lines.length > 0 ? lines : [''] };
    } else if (targetType === 'numbered') {
      const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);
      next[idx] = {
        type: 'numbered',
        items: (lines.length > 0 ? lines : ['']).map((t, i) => ({ num: String(i + 1), text: t })),
      };
    } else if (targetType === 'quote') {
      const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);
      next[idx] = { type: 'quote', lines: lines.length > 0 ? lines : [''] };
    } else if (targetType === 'code') {
      next[idx] = { type: 'code', language: 'bash', code: rawText };
    }
    commitBlocks(next);
    focusFieldSoon(`block-${idx}-0`);
  };

  const headings = useMemo(
    () =>
      blocks.filter(
        (b): b is Extract<NoteBlock, { type: 'h2' }> => b.type === 'h2'
      ),
    [blocks]
  );

  const formatTocHeadingLabel = (rawText: string) =>
    rawText
      .replace(/\[(?:color|bg)=[^\]]+\]|\[\/(?:color|bg)\]/gi, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .trim();

  const hasStandfirst =
    blocks.length >= 2 && blocks[0].type === 'paragraph' && blocks[0].text.length <= 360;

  const readerTitleAlignCls =
    titleAlign === 'center' ? 'text-center' : titleAlign === 'right' ? 'text-right' : 'text-left';

  const activeBlockIdx =
    focusedField?.kind === 'block' ? focusedField.blockIdx : Math.max(0, blocks.length - 1);

  const btnCls =
    'inline-flex min-h-[28px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 transition-colors hover:border-[#075E54] hover:text-[#075E54]';

  return (
    <div
      className="space-y-4"
      onPointerDown={() => {
        suppressFloatingUntilRef.current = 0;
      }}
      onPointerUp={(e) => {
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        const t = e.target;
        if (t instanceof HTMLTextAreaElement) {
          window.requestAnimationFrame(() => updateSelectionCount(t));
        }
      }}
      onTouchEnd={(e) => {
        const touch = e.changedTouches[0];
        if (touch) {
          lastPointerRef.current = { x: touch.clientX, y: touch.clientY };
        }
        const t = e.target;
        if (t instanceof HTMLTextAreaElement) {
          window.setTimeout(() => updateSelectionCount(t), 40);
        }
      }}
    >
      <SelectionFloatingFormatToolbar
        anchor={highlightToolbarEnabled ? floatingAnchor : null}
        positionMode="top"
        onApplyFormat={handleApplyInlineFormat}
        onInsertSymbol={handleInsertSymbol}
        onOpenTableBuilder={() => {
          const offset = getOffsetAfterActiveBlock();
          const el = getActiveTextarea();
          const sel =
            el && (el.selectionEnd ?? 0) > (el.selectionStart ?? 0)
              ? el.value.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0)
              : '';
          onOpenTableBuilderAtOffset(offset, sel);
        }}
        onOpenInlineMedia={() => onOpenInlineMediaAtOffset(getOffsetAfterActiveBlock())}
        onInsertQuizHere={() => insertQuizCheckpointAfter(activeBlockIdx)}
        onAutoFormat={onAutoFormat}
        selectedTextPreview={selectionSnapRef.current?.selectedText || ''}
        onAiTransformSelection={handleLiveAiTransformSelection}
        aiBusy={aiBusy}
        canUndoAi={aiUndoSnapshot !== null}
        onUndoAi={handleLiveUndoAi}
        onClose={dismissFloatingToolbar}
        showCodeAction
        showDividerAction
        showAlignAction
      />
      {/* Editable Header matching Reading Mode Title, Subtitle & Author Byline */}
      <div>
        <AutoGrowTextarea
          innerRef={(el) => {
            fieldElementsRef.current['title'] = el;
          }}
          maxLength={160}
          value={title}
          onFocus={() => setFocusedField({ kind: 'title' })}
          onSelect={(e) => updateSelectionCount(e.currentTarget)}
          onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
          onChange={(e) => onChangeTitle(e.target.value)}
          placeholder={tr('Andika kichwa kikuu cha Slide...', 'Slide title...')}
          className={`-mx-2 rounded-lg px-2 py-1 font-display text-2xl font-bold leading-snug text-[#0E2640] whitespace-normal [word-break:normal] transition-colors hover:bg-emerald-50/40 focus:bg-white focus:ring-2 focus:ring-[#075E54]/30 sm:text-[30px] ${readerTitleAlignCls}`}
        />

        <AutoGrowTextarea
          innerRef={(el) => {
            fieldElementsRef.current['subtitle'] = el;
          }}
          maxLength={220}
          value={subtitle}
          onFocus={() => setFocusedField({ kind: 'subtitle' })}
          onSelect={(e) => updateSelectionCount(e.currentTarget)}
          onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
          onChange={(e) => onChangeSubtitle(e.target.value)}
          placeholder={tr(
            'Ongeza kichwa kidogo / muhtasari mfupi (hiari)...',
            'Add optional subtitle or short summary...'
          )}
          className={`-mx-2 mt-1.5 rounded-lg px-2 py-0.5 text-[15px] font-medium leading-relaxed text-slate-600 transition-colors placeholder:text-slate-400/70 hover:bg-white/75 focus:bg-white focus:ring-2 focus:ring-[#075E54]/30 sm:text-base ${readerTitleAlignCls}`}
        />

        <p className={`mt-2 text-xs font-medium text-slate-500 ${readerTitleAlignCls}`}>
          {tr('Imeandaliwa na', 'Prepared by')}{' '}
          <strong className="text-[#0E2640]">{authorName}</strong>
          {!isPdfOnly &&
            !isQuizOnly &&
            ` · ${tr(`Maneno ${wordCount.toLocaleString()}`, `${wordCount.toLocaleString()} words`)}`}
        </p>
      </div>

      {/* Compact Sticky Reading-Mode Floating Toolbar */}
      <div className="sticky top-0 z-20 rounded-xl border border-emerald-200 bg-white/95 p-2 shadow-sm backdrop-blur-xs">
        {highlightToolbarEnabled && selectedWordCount > 0 && (
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px]">
            <span className="font-bold text-amber-950">
              {tr(
                `Umechagua maneno ${selectedWordCount} — badilisha papo hapo:`,
                `${selectedWordCount} word(s) selected:`
              )}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyInlineFormat('code', '')}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-bold text-[#25D366] hover:bg-slate-800"
              >
                {tr('Weka kama Code', 'Highlight Code')}
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyInlineFormat('bold', '')}
                className="rounded border border-amber-300 bg-white px-2 py-0.5 font-bold text-slate-900"
              >
                Bold
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyInlineFormat({ type: 'bg', hex: '#FEF08A' }, '')}
                className="rounded border border-amber-300 bg-[#FEF08A] px-2 py-0.5 font-bold text-slate-900"
              >
                {tr('Angaza', 'Highlight')}
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleApplyInlineFormat({ type: 'color', hex: '#B80000' }, '')}
                className="rounded border border-amber-300 bg-white px-2 py-0.5 font-bold text-[#B80000]"
              >
                {tr('Rangi', 'Color')}
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-1">
          {/* Alignment (applies to Title or Active Paragraph/Heading) */}
          <div className="inline-flex items-center overflow-hidden rounded-md border border-slate-200 bg-white">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleApplyInlineFormat('align_left', '')}
              title={tr('Panga Kushoto', 'Align Left')}
              className="inline-flex min-h-[28px] items-center justify-center px-1.5 text-slate-700 hover:bg-slate-100 hover:text-[#075E54]"
            >
              <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleApplyInlineFormat('align_center', '')}
              title={tr('Panga Katikati', 'Align Center')}
              className="inline-flex min-h-[28px] items-center justify-center border-x border-slate-200 px-1.5 text-slate-700 hover:bg-slate-100 hover:text-[#075E54]"
            >
              <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => handleApplyInlineFormat('align_right', '')}
              title={tr('Panga Kulia', 'Align Right')}
              className="inline-flex min-h-[28px] items-center justify-center px-1.5 text-slate-700 hover:bg-slate-100 hover:text-[#075E54]"
            >
              <AlignRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleApplyInlineFormat('bold', tr('maneno mazito', 'bold text'))}
            className={btnCls}
            title="Bold"
          >
            <Bold className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleApplyInlineFormat('italic', tr('mlalo', 'italic'))}
            className={btnCls}
            title="Italic"
          >
            <Italic className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleApplyInlineFormat('underline', tr('mstari', 'underline'))}
            className={btnCls}
            title="Underline"
          >
            <Underline className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {/* Code Highlight / Convert */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleApplyInlineFormat('code', 'npm install')}
            title={tr(
              'Highlight neno uliweke kama Code (`...`) au badili aya kuwa Code block',
              'Highlight selection as inline code or turn paragraph into code block'
            )}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-bold text-[#25D366] hover:bg-slate-800"
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Code', 'Code')}</span>
          </button>

          {/* Text Color */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenMenu((m) => (m === 'color' ? null : 'color'))}
              className={btnCls}
              title={tr('Rangi ya maandishi', 'Text Color')}
            >
              <Palette className="h-3.5 w-3.5 text-[#B80000]" aria-hidden="true" />
            </button>
            {openMenu === 'color' && (
              <div className="absolute top-full left-0 z-30 mt-1 flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white p-2 shadow-lg">
                {MAKALA_TEXT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      handleApplyInlineFormat({ type: 'color', hex: c.hex }, tr('Rangi', 'Color'));
                      setOpenMenu(null);
                    }}
                    style={{ backgroundColor: c.hex }}
                    className="h-6 w-6 rounded-full border border-slate-300"
                  />
                ))}
              </div>
            )}
          </div>

          {/* Highlight Background */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenMenu((m) => (m === 'bg' ? null : 'bg'))}
              className={btnCls}
              title={tr('Angaza maandishi', 'Highlight')}
            >
              <Highlighter className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            </button>
            {openMenu === 'bg' && (
              <div className="absolute top-full left-0 z-30 mt-1 flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white p-2 shadow-lg">
                {MAKALA_HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      handleApplyInlineFormat({ type: 'bg', hex: c.hex }, tr('Angaza', 'Highlight'));
                      setOpenMenu(null);
                    }}
                    style={{ backgroundColor: c.hex }}
                    className="h-6 w-6 rounded-md border border-slate-300"
                  />
                ))}
              </div>
            )}
          </div>

          {/* Case Menu */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenMenu((m) => (m === 'case' ? null : 'case'))}
              className={btnCls}
              title={tr('Herufi Kubwa / Ndogo', 'Case')}
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            {openMenu === 'case' && (
              <div className="absolute top-full left-0 z-30 mt-1 flex flex-col gap-1 rounded-lg border border-slate-300 bg-white p-1.5 shadow-lg">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    handleApplyInlineFormat('upper', 'ABC');
                    setOpenMenu(null);
                  }}
                  className="whitespace-nowrap rounded px-2.5 py-1 text-left text-[11px] font-bold hover:bg-slate-100"
                >
                  UPPERCASE
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    handleApplyInlineFormat('title', 'Title Case');
                    setOpenMenu(null);
                  }}
                  className="whitespace-nowrap rounded px-2.5 py-1 text-left text-[11px] font-bold hover:bg-slate-100"
                >
                  Title Case
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    handleApplyInlineFormat('lower', 'abc');
                    setOpenMenu(null);
                  }}
                  className="whitespace-nowrap rounded px-2.5 py-1 text-left text-[11px] font-bold hover:bg-slate-100"
                >
                  lowercase
                </button>
              </div>
            )}
          </div>

          {/* Punctuation & Academic Symbols */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenMenu((m) => (m === 'symbols' ? null : 'symbols'))}
              className={`${btnCls} ${openMenu === 'symbols' ? 'border-[#075E54] bg-emerald-50 text-[#075E54]' : ''}`}
            >
              <span className="font-mono text-xs font-black">.,?!</span>
              <span className="hidden sm:inline">{tr('Alama', 'Symbols')}</span>
            </button>
            {openMenu === 'symbols' && (
              <div className="absolute top-full left-0 z-40 mt-1 w-72 rounded-xl border border-slate-300 bg-white p-3 shadow-xl sm:w-80">
                <div className="mb-1.5 flex items-center justify-between border-b border-slate-100 pb-1">
                  <span className="text-[11px] font-extrabold text-[#0E2640]">
                    {tr('Alama za Uandishi', 'Punctuation')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenMenu(null)}
                    className="text-[10px] font-bold text-slate-500 hover:text-slate-900"
                  >
                    {tr('Funga', 'Close')}
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {PUNCTUATION_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertSymbol(sym)}
                      className="flex h-8 items-center justify-center rounded-md border border-slate-200 bg-slate-50 font-mono text-xs font-bold hover:border-[#075E54] hover:bg-emerald-50"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
                <div className="mt-2 mb-1 border-b border-slate-100 pb-1">
                  <span className="text-[11px] font-extrabold text-[#0E2640]">
                    {tr('Alama za Kitaaluma & Hisabati', 'Academic & Math')}
                  </span>
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {ACADEMIC_MATH_SYMBOLS.map((sym) => (
                    <button
                      key={sym}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertSymbol(sym)}
                      className="flex h-8 items-center justify-center rounded-md border border-slate-200 bg-slate-50 font-mono text-xs font-bold hover:border-[#0E2640] hover:bg-slate-100"
                    >
                      {sym}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Insert Section / Block Dropdown */}
          <div className="relative">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setOpenMenu((m) => (m === 'add' ? null : 'add'))}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-[#075E54] hover:bg-emerald-100"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Ongeza Kipengele', 'Insert Block')}</span>
            </button>
            {openMenu === 'add' && (
              <div className="absolute top-full left-0 z-40 mt-1 grid w-60 grid-cols-1 gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() =>
                    insertBlockAfter(activeBlockIdx, {
                      type: 'h2',
                      id: `live-h2-${Date.now()}`,
                      text: tr('Kichwa cha Sehemu', 'Section Heading'),
                    })
                  }
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-[#0E2640] hover:bg-slate-100"
                >
                  <Heading2 className="h-3.5 w-3.5 text-[#075E54]" />
                  <span>{tr('Kichwa Kikuu (H2)', 'Main Heading (H2)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertBlockAfter(activeBlockIdx, {
                      type: 'h3',
                      id: `live-h3-${Date.now()}`,
                      text: tr('Kichwa Kidogo', 'Subheading'),
                    })
                  }
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-[#075E54] hover:bg-slate-100"
                >
                  <Heading3 className="h-3.5 w-3.5" />
                  <span>{tr('Kichwa Kidogo (H3)', 'Subheading (H3)')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertBlockAfter(activeBlockIdx, { type: 'paragraph', text: '' })
                  }
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <Type className="h-3.5 w-3.5" />
                  <span>{tr('Aya Mpya (Paragraph)', 'New Paragraph')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertBlockAfter(activeBlockIdx, {
                      type: 'bullets',
                      items: [tr('Hoja ya kwanza', 'First bullet')],
                    })
                  }
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <List className="h-3.5 w-3.5 text-[#075E54]" />
                  <span>{tr('Orodha ya Hoja', 'Bullet List Card')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertBlockAfter(activeBlockIdx, {
                      type: 'numbered',
                      items: [{ num: '1', text: tr('Hatua ya kwanza', 'First step') }],
                    })
                  }
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <ListOrdered className="h-3.5 w-3.5 text-[#0E2640]" />
                  <span>{tr('Orodha yenye Namba', 'Numbered List Card')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertBlockAfter(activeBlockIdx, {
                      type: 'quote',
                      lines: [tr('Andika nukuu muhimu hapa...', 'Enter quote...')],
                    })
                  }
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  <Quote className="h-3.5 w-3.5 text-[#075E54]" />
                  <span>{tr('Nukuu (Quote)', 'Quote Block')}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertBlockAfter(activeBlockIdx, {
                      type: 'code',
                      language: 'bash',
                      code: 'npm install',
                    })
                  }
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-900 hover:bg-slate-100"
                >
                  <Code2 className="h-3.5 w-3.5 text-[#075E54]" />
                  <span>{tr('Kisanduku cha Code', 'Code / Command Box')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertBlockAfter(activeBlockIdx, { type: 'divider' })}
                  className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-100"
                >
                  <Minus className="h-3.5 w-3.5" />
                  <span>{tr('Mstari wa Kutenganisha', 'Section Divider')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => insertQuizCheckpointAfter(activeBlockIdx)}
                  className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-left text-xs font-extrabold text-[#0E2640] hover:bg-amber-100"
                >
                  <ClipboardList className="h-3.5 w-3.5 text-amber-700" />
                  <span>{tr('Weka Maswali Hapa', 'Insert Quiz Gate Here')}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const offset = getOffsetAfterActiveBlock();
              onOpenTableBuilderAtOffset(offset, '');
            }}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100"
            title={tr('Chomeka jedwali chini ya aya hii', 'Insert table below active block')}
          >
            <Table className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span className="hidden md:inline">{tr('Jedwali', 'Table')}</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const offset = getOffsetAfterActiveBlock();
              onOpenInlineMediaAtOffset(offset);
            }}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-[#0E2640] hover:bg-amber-100"
            title={tr('Weka picha au video chini ya aya hii', 'Insert photo or video')}
          >
            <AtSign className="h-3.5 w-3.5 text-[#B80000]" aria-hidden="true" />
            <span className="hidden md:inline">{tr('Picha / Video', 'Media')}</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => insertQuizCheckpointAfter(activeBlockIdx)}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-[#0E2640] bg-[#0E2640]/5 px-2 py-1 text-[11px] font-extrabold text-[#0E2640] hover:bg-[#0E2640] hover:text-white"
            title={tr(
              'Weka kituo cha maswali chini ya sehemu hii — maudhui ya chini yatajificha hadi afaulu',
              'Insert quiz gate below active block — content below stays locked until passed'
            )}
          >
            <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">{tr('Weka Maswali Hapa', 'Quiz Here')}</span>
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onAutoFormat}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md bg-[#0E2640] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#163A5F]"
            title={tr('Panga notes kisomi moja kwa moja', 'Auto-format document')}
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span className="hidden sm:inline">{tr('Panga Kisomi', 'Format')}</span>
          </button>

          <div className="ml-auto flex flex-wrap items-center gap-1">
            <div
              role="group"
              aria-label={tr('Muonekano wa Slide', 'Presentation mode')}
              className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangePresentationMode('standard')}
                className={`min-h-[26px] rounded px-2 text-[10px] font-bold transition-colors ${
                  presentationMode === 'standard'
                    ? 'bg-[#075E54] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tr('Kawaida', 'Standard')}
              </button>
              <button
                type="button"
                onClick={() => onChangePresentationMode('pptx')}
                className={`inline-flex min-h-[26px] items-center gap-1 rounded px-2 text-[10px] font-bold transition-colors ${
                  presentationMode === 'pptx'
                    ? 'bg-[#0E2640] text-[#25D366]'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Presentation className="h-3 w-3" aria-hidden="true" />
                <span>PPTX</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowQuizDrawer((s) => !s)}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold ${
                showQuizDrawer || (quiz?.enabled && quiz.questions.length > 0)
                  ? 'border-[#075E54] bg-emerald-50 text-[#075E54]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {tr('Maswali', 'Quiz')}
                {quiz?.enabled && quiz.questions.length > 0 ? ` (${quiz.questions.length})` : ''}
              </span>
              {showQuizDrawer ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>

            {onToggleHighlightToolbar && (
              <button
                type="button"
                role="switch"
                aria-checked={highlightToolbarEnabled}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => onToggleHighlightToolbar(!highlightToolbarEnabled)}
                title={tr(
                  'Washa au zima dirisha la alama za uhariri unapohighlight maandishi',
                  'Turn ON/OFF highlight formatting menu when selecting text'
                )}
                className={`inline-flex min-h-[28px] items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-bold transition-colors ${
                  highlightToolbarEnabled
                    ? 'border-[#075E54] bg-emerald-50 text-[#075E54]'
                    : 'border-slate-300 bg-slate-100 text-slate-600'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
                    highlightToolbarEnabled ? 'bg-[#075E54]' : 'bg-slate-400'
                  }`}
                >
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full bg-white transition-transform ${
                      highlightToolbarEnabled ? 'translate-x-3' : 'translate-x-0.5'
                    }`}
                  />
                </span>
                <span className="whitespace-nowrap">
                  {highlightToolbarEnabled
                    ? tr('Alama za Uhariri: IMEWASHWA', 'Highlight Menu: ON')
                    : tr('Alama za Uhariri: IMEZIMWA', 'Highlight Menu: OFF')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setRawFallbackMode((r) => !r)}
              title={tr('Badili kati ya muonekano wa kusoma na maandishi ghafi', 'Toggle reading vs raw text view')}
              className={`inline-flex min-h-[28px] items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold ${
                rawFallbackMode
                  ? 'border-[#0E2640] bg-[#0E2640] text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Raw</span>
            </button>
          </div>
        </div>
      </div>

      {/* PowerPoint Theme Picker Strip when PPTX Presentation Mode is selected */}
      {presentationMode === 'pptx' && onChangePptxTheme && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2">
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold text-[#0E2640]">
            <Presentation className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
            <span>{tr('Chagua Theme ya Microsoft PowerPoint:', 'Select PowerPoint Theme:')}</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PPTX_THEMES.map((th) => {
              const selected = sanitizeNotePptxTheme(pptxTheme) === th.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => onChangePptxTheme(th.id)}
                  className={`inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all ${
                    selected
                      ? 'border-[#0E2640] bg-[#0E2640] text-white shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <span
                    className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border border-black/15"
                    style={{
                      background: `linear-gradient(135deg, ${th.swatchPrimary} 55%, ${th.swatchAccent} 55%)`,
                    }}
                  />
                  <span>{tr(th.labelSw, th.labelEn)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Collapsible Quiz Editor */}
      {showQuizDrawer && (
        <div
          ref={quizDrawerRef}
          className="rounded-2xl border border-emerald-200 bg-white p-3 shadow-xs"
        >
          <NoteQuizBuilderPanel
            compact
            user={user}
            noteTitle={title}
            value={quiz}
            onChange={onChangeQuiz}
            prerequisiteNoteId={prerequisiteNoteId}
            onChangePrerequisiteNoteId={onChangePrerequisiteNoteId}
            availableNotes={availableNotes}
            currentNoteId={currentNoteId}
            noteBody={body}
            activeCheckpointId={activeCheckpointId}
            onSelectCheckpointId={setActiveCheckpointId}
            onInsertCheckpointAtCursor={(chkId) => {
              const next = [...blocks];
              const insertAt = Math.min(Math.max(0, activeBlockIdx + 1), next.length);
              next.splice(insertAt, 0, { type: 'quiz_checkpoint', checkpointId: chkId });
              commitBlocks(next);
            }}
            onClearInlineMarker={(chkId) => {
              if (onClearInlineMarker) {
                onClearInlineMarker(chkId);
                return;
              }
              const next = blocks.filter(
                (b) => !(b.type === 'quiz_checkpoint' && b.checkpointId === chkId)
              );
              if (next.length !== blocks.length) {
                commitBlocks(next);
              }
            }}
          />
        </div>
      )}

      {/* Main Editable Body: Default = Exact Reading Layout, Raw Fallback = Optional */}
      {rawFallbackMode ? (
        <div className="w-full rounded-xl border border-slate-300 bg-white p-4 shadow-xs">
          <p className="mb-2 text-[11px] font-bold text-slate-500">
            {tr(
              'Hali ya Maandishi Ghafi (Raw Markdown) — Bonyeza "Raw" tena kurudi kwenye muonekano wa kusoma.',
              'Raw Markdown Mode — Click "Raw" again to return to reading view.'
            )}
          </p>
          <AutoGrowTextarea
            innerRef={(el) => {
              fieldElementsRef.current['raw'] = el;
            }}
            value={body}
            onFocus={() => setFocusedField({ kind: 'raw' })}
            onSelect={(e) => updateSelectionCount(e.currentTarget)}
            onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
            onChange={(e) => onChangeBody(e.target.value)}
            placeholder={tr('Andika au bandika notes hapa...', 'Write or paste notes here...')}
            className="min-h-[340px] text-sm leading-relaxed text-slate-900"
          />
        </div>
      ) : (
        <div className="w-full min-w-0 border-t border-emerald-200/70 pt-5">
          {/* Scholarly Table of Contents ("Yaliyomo" — Vichwa Vikuu Tu) */}
          {headings.length >= 2 && (
            <nav
              aria-label={tr('Yaliyomo', 'Table of Contents')}
              className="mb-7 rounded-xl border border-emerald-200/85 bg-gradient-to-r from-emerald-50/80 via-teal-50/40 to-amber-50/45 px-4 py-3.5 sm:px-5"
            >
              <div className="mb-2.5 flex items-center gap-2 text-[11px] font-bold tracking-widest text-[#075E54] uppercase">
                <ListTree className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('Yaliyomo', 'Table of Contents')}</span>
              </div>
              <ol className="grid grid-cols-1 gap-x-8 gap-y-1.5 sm:grid-cols-2">
                {headings.map((h, i) => (
                  <li key={h.id} className="min-w-0">
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById(h.id);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }}
                      className="flex min-h-[28px] w-full min-w-0 items-baseline gap-2.5 py-0.5 text-left text-[13px] font-bold leading-snug text-[#0E2640] transition-colors hover:text-[#075E54]"
                    >
                      <span className="shrink-0 font-mono text-[11px] font-bold text-[#075E54] tabular-nums">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1 whitespace-normal underline-offset-2 hover:underline">
                        {formatTocHeadingLabel(h.text)}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {/* Render Every Block in Exact Reading Appearance with In-Place Editing */}
          <div className="min-w-0 space-y-1">
            {blocks.map((block, idx) => {
              const isActive = focusedField?.kind === 'block' && focusedField.blockIdx === idx;

              const blockActionBar = (
                <div
                  className={`mt-1 flex flex-wrap items-center gap-1 transition-opacity ${
                    isActive ? 'opacity-100' : 'opacity-0 group-hover/blk:opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertBlockAfter(idx, { type: 'paragraph', text: '' })}
                    className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#075E54] hover:border-[#075E54]"
                    title={tr('Ongeza aya chini', 'Add paragraph below')}
                  >
                    <Plus className="h-2.5 w-2.5" />
                    <span>{tr('Aya', 'Para')}</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => insertQuizCheckpointAfter(idx)}
                    className="inline-flex items-center gap-0.5 rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-[#0E2640] hover:bg-amber-100"
                    title={tr('Weka kituo cha maswali chini ya sehemu hii', 'Insert quiz gate below this block')}
                  >
                    <ClipboardList className="h-2.5 w-2.5 text-amber-700" />
                    <span>{tr('Maswali Hapa', 'Quiz Here')}</span>
                  </button>
                  {(block.type === 'paragraph' || block.type === 'h2' || block.type === 'h3') && (
                    <select
                      aria-label={tr('Badili aina', 'Block type')}
                      value={block.type}
                      onChange={(e) =>
                        convertBlockType(
                          idx,
                          e.target.value as 'h2' | 'h3' | 'paragraph' | 'bullets' | 'numbered' | 'quote' | 'code'
                        )
                      }
                      className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-700"
                    >
                      <option value="paragraph">{tr('Aya', 'Paragraph')}</option>
                      <option value="h2">{tr('Kichwa H2', 'Heading H2')}</option>
                      <option value="h3">{tr('Kichwa H3', 'Heading H3')}</option>
                      <option value="bullets">{tr('Orodha (-)', 'Bullets')}</option>
                      <option value="numbered">{tr('Namba (1.)', 'Numbered')}</option>
                      <option value="quote">{tr('Nukuu', 'Quote')}</option>
                      <option value="code">{tr('Code Box', 'Code Box')}</option>
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={idx === 0}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => moveBlock(idx, -1)}
                    className="rounded border border-slate-200 bg-white p-0.5 text-slate-600 hover:text-[#0E2640] disabled:opacity-30"
                    title={tr('Pandisha juu', 'Move up')}
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === blocks.length - 1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => moveBlock(idx, 1)}
                    className="rounded border border-slate-200 bg-white p-0.5 text-slate-600 hover:text-[#0E2640] disabled:opacity-30"
                    title={tr('Shusha chini', 'Move down')}
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  {blocks.length > 1 && (
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => removeBlockAt(idx)}
                      className="rounded border border-red-200 bg-red-50 p-0.5 text-red-700 hover:bg-red-100"
                      title={tr('Futa sehemu hii', 'Delete block')}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );

              if (block.type === 'h2') {
                const alignCls = getAlignClass(block.align || 'left');
                return (
                  <div key={`edit-h2-${idx}`} id={block.id} className="group/blk scroll-mt-24 mt-7 mb-2">
                    <div className="border-b-2 border-[#075E54]/25 pb-2">
                      <AutoGrowTextarea
                        innerRef={(el) => {
                          fieldElementsRef.current[`block-${idx}-0`] = el;
                        }}
                        value={block.text}
                        onFocus={() => setFocusedField({ kind: 'block', blockIdx: idx, subIdx: 0 })}
                        onSelect={(e) => updateSelectionCount(e.currentTarget)}
                        onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
                        onChange={(e) => {
                          const next = [...blocks];
                          next[idx] = { ...block, text: e.target.value };
                          commitBlocks(next);
                        }}
                        placeholder={tr('Kichwa cha sehemu...', 'Section heading...')}
                        className={`-mx-1.5 rounded-lg px-1.5 font-display text-[21px] font-bold leading-snug tracking-tight text-[#0E2640] whitespace-normal [word-break:normal] hover:bg-emerald-50/40 focus:bg-slate-50 focus:ring-2 focus:ring-[#075E54]/25 sm:text-[24px] ${alignCls}`}
                      />
                    </div>
                    {blockActionBar}
                  </div>
                );
              }

              if (block.type === 'h3') {
                const alignCls = getAlignClass(block.align || 'left');
                return (
                  <div key={`edit-h3-${idx}`} className="group/blk mt-6 mb-1.5 border-b border-emerald-100 pb-1">
                    <AutoGrowTextarea
                      innerRef={(el) => {
                        fieldElementsRef.current[`block-${idx}-0`] = el;
                      }}
                      value={block.text}
                      onFocus={() => setFocusedField({ kind: 'block', blockIdx: idx, subIdx: 0 })}
                      onSelect={(e) => updateSelectionCount(e.currentTarget)}
                      onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
                      onChange={(e) => {
                        const next = [...blocks];
                        next[idx] = { ...block, text: e.target.value };
                        commitBlocks(next);
                      }}
                      placeholder={tr('Kichwa kidogo...', 'Subheading...')}
                      className={`-mx-1.5 rounded-lg px-1.5 font-sans text-[16.5px] font-bold leading-snug text-[#075E54] whitespace-normal [word-break:normal] hover:bg-emerald-50/40 focus:bg-slate-50 focus:ring-2 focus:ring-[#075E54]/25 sm:text-[18px] ${alignCls}`}
                    />
                    {blockActionBar}
                  </div>
                );
              }

              if (block.type === 'bullets') {
                return (
                  <div
                    key={`edit-ul-${idx}`}
                    className="group/blk my-4 rounded-lg py-1 transition-colors hover:bg-slate-50/60"
                  >
                    <ul className={`space-y-2.5 pl-1 text-slate-800 ${fontSizeClass}`}>
                      {block.items.map((item, itemIdx) => (
                        <li key={itemIdx} className="flex min-w-0 items-start gap-3 leading-[1.75]">
                          <span
                            className="mt-[0.55em] h-2.5 w-2.5 shrink-0 rounded-full bg-[#075E54] ring-[3px] ring-emerald-100"
                            aria-hidden="true"
                          />
                          <AutoGrowTextarea
                            innerRef={(el) => {
                              fieldElementsRef.current[`block-${idx}-${itemIdx}`] = el;
                            }}
                            value={item}
                            onFocus={() =>
                              setFocusedField({ kind: 'block', blockIdx: idx, subIdx: itemIdx })
                            }
                            onSelect={(e) => updateSelectionCount(e.currentTarget)}
                            onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                const items = [...block.items];
                                items.splice(itemIdx + 1, 0, '');
                                const next = [...blocks];
                                next[idx] = { ...block, items };
                                commitBlocks(next);
                                setFocusedField({
                                  kind: 'block',
                                  blockIdx: idx,
                                  subIdx: itemIdx + 1,
                                });
                                focusFieldSoon(`block-${idx}-${itemIdx + 1}`);
                              } else if (
                                e.key === 'Backspace' &&
                                !item &&
                                block.items.length > 1
                              ) {
                                e.preventDefault();
                                const items = block.items.filter((_, i) => i !== itemIdx);
                                const next = [...blocks];
                                next[idx] = { ...block, items };
                                commitBlocks(next);
                                const prevSub = Math.max(0, itemIdx - 1);
                                setFocusedField({ kind: 'block', blockIdx: idx, subIdx: prevSub });
                                focusFieldSoon(`block-${idx}-${prevSub}`);
                              }
                            }}
                            onChange={(e) => {
                              const items = [...block.items];
                              items[itemIdx] = e.target.value;
                              const next = [...blocks];
                              next[idx] = { ...block, items };
                              commitBlocks(next);
                            }}
                            placeholder={tr('Hoja...', 'List item...')}
                            className="-mx-1 rounded px-1 leading-[1.75] text-slate-800 focus:bg-slate-50"
                          />
                          {block.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const items = block.items.filter((_, i) => i !== itemIdx);
                                const next = [...blocks];
                                next[idx] = { ...block, items };
                                commitBlocks(next);
                              }}
                              className="mt-1 shrink-0 rounded px-1 text-xs font-bold text-slate-400 hover:text-red-600"
                              title={tr('Ondoa hoja', 'Remove item')}
                            >
                              ×
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-4">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...blocks];
                          const items = [...block.items, ''];
                          next[idx] = { ...block, items };
                          commitBlocks(next);
                          focusFieldSoon(`block-${idx}-${items.length - 1}`);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-[#075E54] hover:bg-emerald-100"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{tr('Ongeza Hoja', 'Add Bullet')}</span>
                      </button>
                      {blockActionBar}
                    </div>
                  </div>
                );
              }

              if (block.type === 'numbered') {
                return (
                  <div
                    key={`edit-ol-${idx}`}
                    className="group/blk my-4 rounded-lg py-1 transition-colors hover:bg-slate-50/60"
                  >
                    <ol className={`space-y-2.5 pl-0.5 text-slate-800 ${fontSizeClass}`}>
                      {block.items.map((item, itemIdx) => (
                        <li
                          key={itemIdx}
                          className="flex min-w-0 items-baseline gap-3 leading-[1.75]"
                        >
                          <span className="inline-flex min-w-[26px] shrink-0 items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-xs font-extrabold text-[#075E54] tabular-nums">
                            {String(itemIdx + 1).padStart(2, '0')}
                          </span>
                          <AutoGrowTextarea
                            innerRef={(el) => {
                              fieldElementsRef.current[`block-${idx}-${itemIdx}`] = el;
                            }}
                            value={item.text}
                            onFocus={() =>
                              setFocusedField({ kind: 'block', blockIdx: idx, subIdx: itemIdx })
                            }
                            onSelect={(e) => updateSelectionCount(e.currentTarget)}
                            onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                const items = [...block.items];
                                items.splice(itemIdx + 1, 0, {
                                  num: String(itemIdx + 2),
                                  text: '',
                                });
                                const renumbered = items.map((it, k) => ({
                                  ...it,
                                  num: String(k + 1),
                                }));
                                const next = [...blocks];
                                next[idx] = { ...block, items: renumbered };
                                commitBlocks(next);
                                focusFieldSoon(`block-${idx}-${itemIdx + 1}`);
                              } else if (
                                e.key === 'Backspace' &&
                                !item.text &&
                                block.items.length > 1
                              ) {
                                e.preventDefault();
                                const items = block.items
                                  .filter((_, i) => i !== itemIdx)
                                  .map((it, k) => ({ ...it, num: String(k + 1) }));
                                const next = [...blocks];
                                next[idx] = { ...block, items };
                                commitBlocks(next);
                                focusFieldSoon(`block-${idx}-${Math.max(0, itemIdx - 1)}`);
                              }
                            }}
                            onChange={(e) => {
                              const items = [...block.items];
                              items[itemIdx] = {
                                num: String(itemIdx + 1),
                                text: e.target.value,
                              };
                              const next = [...blocks];
                              next[idx] = { ...block, items };
                              commitBlocks(next);
                            }}
                            placeholder={tr('Hatua...', 'Step text...')}
                            className="-mx-1 rounded px-1 leading-[1.75] text-slate-800 focus:bg-slate-50"
                          />
                          {block.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const items = block.items
                                  .filter((_, i) => i !== itemIdx)
                                  .map((it, k) => ({ ...it, num: String(k + 1) }));
                                const next = [...blocks];
                                next[idx] = { ...block, items };
                                commitBlocks(next);
                              }}
                              className="mt-1 shrink-0 rounded px-1 text-xs font-bold text-slate-400 hover:text-red-600"
                            >
                              ×
                            </button>
                          )}
                        </li>
                      ))}
                    </ol>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-9">
                      <button
                        type="button"
                        onClick={() => {
                          const items = [
                            ...block.items,
                            { num: String(block.items.length + 1), text: '' },
                          ];
                          const next = [...blocks];
                          next[idx] = { ...block, items };
                          commitBlocks(next);
                          focusFieldSoon(`block-${idx}-${items.length - 1}`);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-[#0E2640] hover:bg-slate-100"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{tr('Ongeza Kipengele', 'Add Item')}</span>
                      </button>
                      {blockActionBar}
                    </div>
                  </div>
                );
              }

              if (block.type === 'quote') {
                return (
                  <blockquote
                    key={`edit-quote-${idx}`}
                    className="group/blk my-5 rounded-xl border border-amber-200/90 bg-gradient-to-br from-amber-50/75 via-emerald-50/35 to-white px-5 py-4 sm:px-6"
                  >
                    <div className="space-y-2">
                      {block.lines.map((line, lIdx) => (
                        <AutoGrowTextarea
                          key={lIdx}
                          innerRef={(el) => {
                            fieldElementsRef.current[`block-${idx}-${lIdx}`] = el;
                          }}
                          value={line}
                          onFocus={() =>
                            setFocusedField({ kind: 'block', blockIdx: idx, subIdx: lIdx })
                          }
                          onSelect={(e) => updateSelectionCount(e.currentTarget)}
                          onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
                          onChange={(e) => {
                            const lines = [...block.lines];
                            lines[lIdx] = e.target.value;
                            const next = [...blocks];
                            next[idx] = { ...block, lines };
                            commitBlocks(next);
                          }}
                          placeholder={tr('Nukuu...', 'Quote line...')}
                          className="font-display text-[15.5px] leading-[1.75] font-medium italic text-[#0E2640] sm:text-[17px]"
                        />
                      ))}
                    </div>
                    {blockActionBar}
                  </blockquote>
                );
              }

              if (block.type === 'code') {
                return (
                  <div
                    key={`edit-code-${idx}`}
                    className="group/blk my-4 overflow-hidden rounded-xl border border-slate-800 bg-[#0F172A] shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#1E293B] px-3.5 py-2">
                      <div className="flex items-center gap-2">
                        <Code2 className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                        <select
                          value={block.language || 'code'}
                          onChange={(e) => {
                            const next = [...blocks];
                            next[idx] = { ...block, language: e.target.value };
                            commitBlocks(next);
                          }}
                          className="rounded border border-slate-600 bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-100 uppercase"
                        >
                          {CODE_LANG_OPTIONS.map((langOpt) => (
                            <option key={langOpt} value={langOpt}>
                              {langOpt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeBlockAt(idx)}
                        className="inline-flex items-center gap-1 rounded border border-red-500/40 bg-red-950/50 px-2 py-0.5 text-[10px] font-bold text-red-200 hover:bg-red-900/70"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{tr('Ondoa', 'Delete')}</span>
                      </button>
                    </div>
                    <div className="p-3.5">
                      <AutoGrowTextarea
                        innerRef={(el) => {
                          fieldElementsRef.current[`block-${idx}-0`] = el;
                        }}
                        value={block.code}
                        onFocus={() => setFocusedField({ kind: 'block', blockIdx: idx, subIdx: 0 })}
                        onChange={(e) => {
                          const next = [...blocks];
                          next[idx] = { ...block, code: e.target.value };
                          commitBlocks(next);
                        }}
                        placeholder="console.log('Hello');"
                        className="font-mono text-[13px] leading-relaxed text-slate-100"
                      />
                    </div>
                  </div>
                );
              }

              if (block.type === 'table') {
                return (
                  <div
                    key={`edit-table-${idx}`}
                    className="group/blk my-4 overflow-x-auto rounded-xl border border-slate-300 bg-white shadow-2xs"
                  >
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="bg-[#0E2640] text-white">
                          {block.headers.map((h, hi) => (
                            <th key={hi} className="border-r border-slate-700 px-2.5 py-2 last:border-r-0">
                              <input
                                type="text"
                                value={h}
                                onChange={(e) => {
                                  const headers = [...block.headers];
                                  headers[hi] = e.target.value;
                                  const next = [...blocks];
                                  next[idx] = { ...block, headers };
                                  commitBlocks(next);
                                }}
                                className="w-full bg-transparent font-extrabold tracking-wider text-white outline-none placeholder:text-slate-400"
                              />
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {block.rows.map((row, ri) => (
                          <tr key={ri} className={ri % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                            {block.headers.map((_, ci) => (
                              <td key={ci} className="border-r border-slate-200 px-2.5 py-1.5 last:border-r-0">
                                <input
                                  type="text"
                                  value={row[ci] ?? ''}
                                  onChange={(e) => {
                                    const rows = block.rows.map((r) => [...r]);
                                    if (!rows[ri]) rows[ri] = [];
                                    rows[ri][ci] = e.target.value;
                                    const next = [...blocks];
                                    next[idx] = { ...block, rows };
                                    commitBlocks(next);
                                  }}
                                  className="w-full bg-transparent text-slate-800 outline-none focus:bg-emerald-50/40"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-1.5">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...blocks];
                            next[idx] = {
                              ...block,
                              rows: [...block.rows, block.headers.map(() => '')],
                            };
                            commitBlocks(next);
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-[#0E2640] hover:bg-slate-100"
                        >
                          + {tr('Safu', 'Row')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...blocks];
                            next[idx] = {
                              ...block,
                              headers: [...block.headers, `Col ${block.headers.length + 1}`],
                              rows: block.rows.map((r) => [...r, '']),
                            };
                            commitBlocks(next);
                          }}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-[#075E54] hover:bg-slate-100"
                        >
                          + {tr('Safuwima', 'Col')}
                        </button>
                      </div>
                      {blockActionBar}
                    </div>
                  </div>
                );
              }

              if (block.type === 'image') {
                return (
                  <figure
                    key={`edit-img-${idx}`}
                    className="group/blk my-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 shadow-xs"
                  >
                    <img
                      src={optimizeCloudinaryPhotoUrl(block.url)}
                      alt={block.caption || tr('Picha ya note', 'Note photo')}
                      referrerPolicy="no-referrer"
                      className="block max-h-[500px] w-full bg-slate-100 object-contain"
                    />
                    <figcaption className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2">
                      <input
                        type="text"
                        value={block.caption && !/^(picha|image|photo)$/i.test(block.caption) ? block.caption : ''}
                        onChange={(e) => {
                          const next = [...blocks];
                          next[idx] = { ...block, caption: e.target.value || 'picha' };
                          commitBlocks(next);
                        }}
                        placeholder={tr('Maelezo ya picha (hiari)...', 'Optional caption...')}
                        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-700 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeBlockAt(idx)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{tr('Futa Picha', 'Remove')}</span>
                      </button>
                    </figcaption>
                  </figure>
                );
              }

              if (block.type === 'video') {
                const poster = deriveCloudinaryVideoThumbnail(block.url);
                return (
                  <figure
                    key={`edit-vid-${idx}`}
                    className="group/blk my-4 overflow-hidden rounded-xl border border-slate-200 bg-black shadow-xs"
                  >
                    <video
                      src={optimizeCloudinaryVideoPlaybackUrl(block.url)}
                      poster={poster || undefined}
                      controls
                      playsInline
                      preload="metadata"
                      className="block max-h-[500px] w-full bg-black object-contain"
                    />
                    <figcaption className="flex items-center justify-between gap-2 border-t border-slate-200 bg-white px-3.5 py-2">
                      <input
                        type="text"
                        value={block.caption || ''}
                        onChange={(e) => {
                          const next = [...blocks];
                          next[idx] = { ...block, caption: e.target.value };
                          commitBlocks(next);
                        }}
                        placeholder={tr('Maelezo ya video (hiari)...', 'Optional caption...')}
                        className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-700 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeBlockAt(idx)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>{tr('Futa Video', 'Remove')}</span>
                      </button>
                    </figcaption>
                  </figure>
                );
              }

              if (block.type === 'quiz_checkpoint') {
                const checkpoints = getQuizCheckpoints(quiz, true);
                const chkIdx = checkpoints.findIndex((c) => c.id === block.checkpointId);
                const chk = chkIdx >= 0 ? checkpoints[chkIdx] : null;
                const qCount = chk?.questions.length || 0;
                return (
                  <div
                    key={`edit-chk-${idx}-${block.checkpointId}`}
                    className="group/blk my-4 rounded-xl border-2 border-[#0E2640]/25 bg-amber-50/90 p-3.5 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0E2640] text-[#25D366]">
                          <ClipboardList className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-[#0E2640]">
                            {chk?.title?.trim() ||
                              tr(
                                `Kituo cha Maswali ${chkIdx >= 0 ? chkIdx + 1 : ''} (${block.checkpointId})`,
                                `Quiz Checkpoint ${chkIdx >= 0 ? chkIdx + 1 : ''} (${block.checkpointId})`
                              )}
                          </p>
                          <p className="text-[11px] font-medium text-amber-950">
                            {tr(
                              `Maswali ${qCount} · Maudhui ya chini yatafunguliwa baada ya mwanafunzi kufaulu hapa`,
                              `${qCount} question(s) · Content below stays hidden until learner passes`
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCheckpointId(block.checkpointId);
                            setShowQuizDrawer(true);
                            window.requestAnimationFrame(() => {
                              quizDrawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                            });
                          }}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-[#0E2640] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#163A5F]"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                          <span>{tr('Hariri Maswali Hapa', 'Edit Questions')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveBlock(idx, -1)}
                          className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-[#0E2640] disabled:opacity-30"
                          title={tr('Pandisha juu', 'Move up')}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === blocks.length - 1}
                          onClick={() => moveBlock(idx, 1)}
                          className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-[#0E2640] disabled:opacity-30"
                          title={tr('Shusha chini', 'Move down')}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBlockAt(idx)}
                          className="rounded border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100"
                          title={tr('Ondoa kituo hiki kwenye maandishi', 'Remove quiz gate from text')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              }

              if (block.type === 'divider') {
                return (
                  <div
                    key={`edit-div-${idx}`}
                    className="group/blk my-6 flex items-center gap-2"
                  >
                    <hr className="h-px flex-1 border-0 bg-gradient-to-r from-[#075E54]/45 via-amber-400/55 to-transparent" />
                    <button
                      type="button"
                      onClick={() => removeBlockAt(idx)}
                      className="rounded border border-red-200 bg-white px-1.5 py-0.5 text-[10px] font-bold tracking-normal text-red-600 opacity-0 transition-opacity group-hover/blk:opacity-100"
                    >
                      ×
                    </button>
                  </div>
                );
              }

              // Narrative Paragraph (Standfirst or Standard Reading Paragraph)
              const isStandfirst = hasStandfirst && idx === 0;
              const alignCls = getAlignClass(block.align);
              return (
                <div key={`edit-p-${idx}`} className="group/blk my-2">
                  <AutoGrowTextarea
                    innerRef={(el) => {
                      fieldElementsRef.current[`block-${idx}-0`] = el;
                    }}
                    value={block.text}
                    onFocus={() => setFocusedField({ kind: 'block', blockIdx: idx, subIdx: 0 })}
                    onSelect={(e) => updateSelectionCount(e.currentTarget)}
                    onKeyUp={(e) => updateSelectionCount(e.currentTarget)}
                            onKeyDown={(e) => {
                      const el = e.currentTarget;
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        const pos = el.selectionStart ?? block.text.length;
                        const before = block.text.slice(0, pos).trimEnd();
                        const after = block.text.slice(pos).trimStart();
                        const next = [...blocks];
                        next[idx] = { ...block, text: before };
                        next.splice(idx + 1, 0, { type: 'paragraph', text: after });
                        commitBlocks(next);
                        setFocusedField({ kind: 'block', blockIdx: idx + 1, subIdx: 0 });
                        focusFieldSoon(`block-${idx + 1}-0`, 0, 0);
                      } else if (
                        e.key === 'Backspace' &&
                        (el.selectionStart ?? 0) === 0 &&
                        (el.selectionEnd ?? 0) === 0 &&
                        idx > 0
                      ) {
                        const prev = blocks[idx - 1];
                        if (prev.type === 'paragraph') {
                          e.preventDefault();
                          const joinAt = prev.text.length;
                          const mergedText =
                            prev.text && block.text ? `${prev.text} ${block.text}` : prev.text || block.text;
                          const next = [...blocks];
                          next[idx - 1] = { ...prev, text: mergedText };
                          next.splice(idx, 1);
                          commitBlocks(next);
                          setFocusedField({ kind: 'block', blockIdx: idx - 1, subIdx: 0 });
                          focusFieldSoon(`block-${idx - 1}-0`, joinAt, joinAt);
                        }
                      }
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      // Support @ and @@ shortcut right inside reading mode
                      const cursor = e.currentTarget.selectionStart ?? val.length;
                      if (val.endsWith('@@') || val.slice(Math.max(0, cursor - 2), cursor) === '@@') {
                        const cleaned = val.replace(/@@/g, '').trim();
                        const next = [...blocks];
                        next[idx] = { ...block, text: cleaned };
                        commitBlocks(next);
                        const offset = serializeNoteBlocksToMarkdown(next.slice(0, idx + 1)).length;
                        onOpenTableBuilderAtOffset(offset, '');
                        return;
                      }
                      const next = [...blocks];
                      next[idx] = { ...block, text: val };
                      commitBlocks(next);
                    }}
                    placeholder={tr(
                      'Andika moja kwa moja hapa (au piga Enter kuanza aya mpya)...',
                      'Type directly here (press Enter for a new paragraph)...'
                    )}
                    className={`-mx-2 rounded-lg px-2 py-1 transition-colors hover:bg-emerald-50/40 focus:bg-white focus:ring-2 focus:ring-[#075E54]/25 ${alignCls} ${
                      isStandfirst
                        ? 'rounded-xl border border-emerald-200/80 bg-emerald-50/45 px-4 py-3 text-[16px] font-medium leading-[1.7] text-[#0E2640] sm:text-[17.5px]'
                        : `leading-[1.82] text-slate-800 ${fontSizeClass}`
                    }`}
                  />
                  {blockActionBar}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
