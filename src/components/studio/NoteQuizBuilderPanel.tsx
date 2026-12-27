import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  GraduationCap,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { uploadImageToCloudinary } from '../../services/cloudinaryService';
import { generateQuizQuestionsWithAi } from '../../services/maloshaAiService';
import {
  MchartNote,
  NoteQuizAssessmentRole,
  NoteQuizCheckpoint,
  NoteQuizConfig,
  NoteQuizCooldownKey,
  NoteQuizExamPaperHeader,
  NoteQuizMatchPair,
  NoteQuizPlacement,
  NoteQuizQuestion,
  NoteQuizQuestionType,
} from '../../types';
import { QUIZ_COOLDOWN_OPTIONS, getQuizCheckpoints } from '../../utils/noteQuizEngine';

const ROMAN_NUMERALS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];

function parseVerticalMcLines(raw: string): { prompt?: string; options: string[] } {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) return { options: [] };

  // Split inline lettered choices even if pasted on one line (e.g. "Leo unakula nini? A.wali B.kuku C.ugali D.nyama")
  const splitInline = normalized.replace(
    /([^\n])\s+(?=(?:\(?[A-Ha-h]\)|[A-Ha-h][.):-])\s*\S)/g,
    '$1\n'
  );

  const lines = splitInline
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { options: [] };

  const stripPrefix = (s: string) =>
    s.replace(/^(?:\(?[A-Ha-h]\)|[A-Ha-h][.):-]|[1-8][.):-])\s*/, '').trim();

  const looksLikeChoice = (s: string) =>
    /^(?:\(?[A-Ha-h]\)|[A-Ha-h][.):-]|[1-8][.):-])\s*\S/.test(s);

  let prompt: string | undefined;
  let optionLines = lines;

  if (lines.length >= 2 && !looksLikeChoice(lines[0]) && looksLikeChoice(lines[1])) {
    prompt = lines[0].replace(/^\d+[.):-]\s*/, '').trim();
    optionLines = lines.slice(1);
  }

  const options = optionLines
    .map(stripPrefix)
    .filter(Boolean)
    .slice(0, 8);

  return { prompt, options };
}

function parseVerticalListItems(raw: string, side: 'left' | 'right'): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const splitText =
    side === 'left'
      ? normalized.replace(
          /([^\n])\s+(?=(?:\(?[ivxlcdm]+\)|[ivxlcdm]+[.):-]|\d+[.):-])\s*\S)/gi,
          '$1\n'
        )
      : normalized.replace(
          /([^\n])\s+(?=(?:\(?[A-Pa-p]\)|[A-Pa-p][.):-])\s*\S)/g,
          '$1\n'
        );

  const stripPrefix =
    side === 'left'
      ? (s: string) => s.replace(/^(?:\(?[ivxlcdm]+\)|[ivxlcdm]+[.):-]|\d+[.):-])\s*/i, '').trim()
      : (s: string) => s.replace(/^(?:\(?[A-Pa-p]\)|[A-Pa-p][.):-])\s*/, '').trim();

  return splitText
    .split(/\r?\n/)
    .map((l) => stripPrefix(l.trim()))
    .filter(Boolean)
    .slice(0, 16);
}

function parseVerticalMatchingPaste(
  leftRaw: string,
  rightRaw: string
): {
  pairs: Array<{ left: string; right: string }>;
  listB: string[];
  distractors: string[];
  hasArrowPairs: boolean;
} {
  const stripLeftPrefix = (s: string) =>
    s.replace(/^(?:\(?[ivxlcdm]+\)|[ivxlcdm]+[.):-]|\d+[.):-])\s*/i, '').trim();
  const stripRightPrefix = (s: string) =>
    s.replace(/^(?:\(?[A-Pa-p]\)|[A-Pa-p][.):-])\s*/, '').trim();

  const leftNormalized = leftRaw
    .replace(/\r\n/g, '\n')
    .replace(/([^\n])\s+(?=(?:\(?[ivxlcdm]+\)|[ivxlcdm]+[.):-]|\d+[.):-])\s*\S)/gi, '$1\n');

  const leftLines = leftNormalized
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rightItems = parseVerticalListItems(rightRaw, 'right');

  const pairs: Array<{ left: string; right: string }> = [];
  let hasArrowPairs = false;

  leftLines.forEach((rawLine) => {
    const pairMatch = rawLine.match(/^(.+?)\s*(?:->|=>|→|=|\|)\s*(.+)$/);
    if (pairMatch) {
      hasArrowPairs = true;
      pairs.push({
        left: stripLeftPrefix(pairMatch[1]),
        right: stripRightPrefix(pairMatch[2]),
      });
    } else {
      pairs.push({
        left: stripLeftPrefix(rawLine),
        right: '',
      });
    }
  });

  if (pairs.length === 0 && rightItems.length > 0) {
    rightItems.forEach((r) => {
      pairs.push({ left: '', right: r });
    });
  }

  const combinedListB: string[] = [];
  const seenLower = new Set<string>();
  for (const r of rightItems) {
    if (!seenLower.has(r.toLowerCase())) {
      seenLower.add(r.toLowerCase());
      combinedListB.push(r);
    }
  }
  for (const p of pairs) {
    const r = p.right.trim();
    if (r && !seenLower.has(r.toLowerCase())) {
      seenLower.add(r.toLowerCase());
      combinedListB.push(r);
    }
  }

  const usedRightLower = new Set(
    pairs.map((p) => p.right.trim().toLowerCase()).filter(Boolean)
  );
  const distractors = combinedListB.filter(
    (r) => !usedRightLower.has(r.toLowerCase())
  );

  return {
    pairs: pairs.slice(0, 10),
    listB: combinedListB.slice(0, 16),
    distractors: distractors.slice(0, 16),
    hasArrowPairs,
  };
}

interface NoteQuizBuilderPanelProps {
  user?: User | null;
  noteTitle?: string;
  value: NoteQuizConfig | null;
  onChange: (next: NoteQuizConfig | null) => void;
  prerequisiteNoteId: string;
  onChangePrerequisiteNoteId: (noteId: string) => void;
  availableNotes: MchartNote[];
  currentNoteId?: string | null;
  compact?: boolean;
  noteBody?: string;
  activeCheckpointId?: string | null;
  onSelectCheckpointId?: (checkpointId: string) => void;
  onInsertCheckpointAtCursor?: (checkpointId: string) => void;
  onClearInlineMarker?: (checkpointId: string) => void;
}

export function createEmptyCheckpoint(index = 1, placement: NoteQuizPlacement = 'start'): NoteQuizCheckpoint {
  const stamp = `${Date.now().toString().slice(-5)}_${index}`;
  return {
    id: `chk_${stamp}`,
    title: '',
    placement,
    passMarks: 10,
    revealAnswerOnWrong: false,
    carryCooldownKey: '1h',
    maxAttemptsBeforeCarry: 6,
    questions: [
      {
        id: `q_${Date.now()}_${index}`,
        type: 'multiple_choice',
        prompt: '',
        marks: 10,
        options: ['', ''],
        correctOptionIndex: 0,
      },
    ],
  };
}

export function createEmptyQuizConfig(): NoteQuizConfig {
  const firstChk = createEmptyCheckpoint(1, 'start');
  return {
    enabled: true,
    title: '',
    placement: 'start',
    passMarks: 10,
    revealAnswerOnWrong: false,
    carryCooldownKey: '1h',
    maxAttemptsBeforeCarry: 6,
    assessmentRole: 'ca_exercise',
    questions: firstChk.questions,
    checkpoints: [firstChk],
  };
}

function makeQuestionTemplate(type: NoteQuizQuestionType): NoteQuizQuestion {
  const id = `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  if (type === 'short_answer') {
    return {
      id,
      type: 'short_answer',
      prompt: '',
      marks: 10,
      acceptableAnswers: [],
      explanationKeywords: [],
      rubricHint: '',
    };
  }
  if (type === 'matching') {
    return {
      id,
      type: 'matching',
      prompt: '',
      marks: 10,
      matchPairs: [
        { id: `p_${Date.now()}_1`, left: '', right: '' },
        { id: `p_${Date.now()}_2`, left: '', right: '' },
      ],
      matchListB: ['', '', ''],
    };
  }
  return {
    id,
    type: 'multiple_choice',
    prompt: '',
    marks: 10,
    options: ['', ''],
    correctOptionIndex: 0,
  };
}

export const NoteQuizBuilderPanel: React.FC<NoteQuizBuilderPanelProps> = ({
  user = null,
  noteTitle = '',
  value,
  onChange,
  prerequisiteNoteId,
  onChangePrerequisiteNoteId,
  availableNotes,
  currentNoteId,
  compact = false,
  noteBody = '',
  activeCheckpointId,
  onSelectCheckpointId,
  onInsertCheckpointAtCursor,
  onClearInlineMarker,
}) => {
  const { tr } = useLanguage();
  const [uploadingQId, setUploadingQId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localCheckpointId, setLocalCheckpointId] = useState<string | null>(null);
  const [mcPasteTextByQId, setMcPasteTextByQId] = useState<Record<string, string>>({});
  const [mcPasteOpenByQId, setMcPasteOpenByQId] = useState<Record<string, boolean>>({});
  const [matchPasteOpenByQId, setMatchPasteOpenByQId] = useState<Record<string, boolean>>({});
  const [matchPasteLeftByQId, setMatchPasteLeftByQId] = useState<Record<string, string>>({});
  const [matchPasteRightByQId, setMatchPasteRightByQId] = useState<Record<string, string>>({});
  const [aiGenOpen, setAiGenOpen] = useState(false);
  const [aiGenType, setAiGenType] = useState<'mixed' | NoteQuizQuestionType>('mixed');
  const [aiGenCount, setAiGenCount] = useState<number>(5);
  const [aiGenMarks, setAiGenMarks] = useState<number>(5);
  const [aiGenLang, setAiGenLang] = useState<'auto' | 'sw' | 'en'>('auto');
  const [aiTopicHint, setAiTopicHint] = useState('');
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccessMsg, setAiSuccessMsg] = useState<string | null>(null);
  const [aiDraftQuestions, setAiDraftQuestions] = useState<NoteQuizQuestion[]>([]);
  const [aiSelectedIds, setAiSelectedIds] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadQIdRef = useRef<string | null>(null);

  const quiz = value;
  const checkpoints: NoteQuizCheckpoint[] = quiz
    ? quiz.checkpoints && quiz.checkpoints.length > 0
      ? quiz.checkpoints
      : getQuizCheckpoints(quiz, true)
    : [];

  const resolvedCheckpointId =
    (activeCheckpointId && checkpoints.some((c) => c.id === activeCheckpointId)
      ? activeCheckpointId
      : localCheckpointId && checkpoints.some((c) => c.id === localCheckpointId)
        ? localCheckpointId
        : checkpoints[0]?.id) || null;

  const activeCheckpointIndex = Math.max(
    0,
    checkpoints.findIndex((c) => c.id === resolvedCheckpointId)
  );
  const activeCheckpoint = checkpoints[activeCheckpointIndex] || checkpoints[0] || null;
  const activeQuestions = activeCheckpoint ? activeCheckpoint.questions : quiz?.questions || [];
  const totalMarks = activeQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
  const escapedActiveChkId = activeCheckpoint
    ? activeCheckpoint.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    : '';
  const hasInlineMarkerInBody = Boolean(
    activeCheckpoint &&
      noteBody &&
      (new RegExp(`\\[\\[QUIZ:${escapedActiveChkId}\\]\\]`, 'i').test(noteBody) ||
        (activeCheckpointIndex === 0 && /\[\[QUIZ\]\]/i.test(noteBody)))
  );

  const selectCheckpoint = (id: string) => {
    setLocalCheckpointId(id);
    onSelectCheckpointId?.(id);
  };

  const commitCheckpoints = (
    nextCheckpoints: NoteQuizCheckpoint[],
    forceEnabled?: boolean
  ) => {
    const base = quiz || createEmptyQuizConfig();
    const flattenedQuestions: NoteQuizQuestion[] = [];
    const seenIds = new Set<string>();
    for (const chk of nextCheckpoints) {
      for (const q of chk.questions) {
        if (!seenIds.has(q.id)) {
          seenIds.add(q.id);
          flattenedQuestions.push(q);
        }
      }
    }
    const primary = nextCheckpoints[0];
    const totalPassMarks = nextCheckpoints.reduce(
      (sum, c) => sum + (c.questions.length > 0 ? Number(c.passMarks) || 0 : 0),
      0
    );
    onChange({
      ...base,
      enabled:
        forceEnabled !== undefined
          ? forceEnabled
          : base.enabled,
      title: primary?.title ?? base.title ?? '',
      placement: primary?.placement ?? base.placement ?? 'start',
      passMarks: totalPassMarks,
      revealAnswerOnWrong: primary?.revealAnswerOnWrong ?? base.revealAnswerOnWrong,
      carryCooldownKey: primary?.carryCooldownKey ?? base.carryCooldownKey,
      questions: flattenedQuestions,
      checkpoints: nextCheckpoints,
    });
  };

  const selectablePrereqs = availableNotes.filter((n) => n.id !== currentNoteId);

  const handleToggleEnabled = () => {
    if (!quiz) {
      const empty = createEmptyQuizConfig();
      onChange(empty);
      selectCheckpoint(empty.checkpoints![0].id);
      return;
    }
    if (!quiz.enabled && checkpoints.length === 0) {
      const empty = createEmptyQuizConfig();
      onChange({ ...empty, title: quiz.title || '' });
      selectCheckpoint(empty.checkpoints![0].id);
      return;
    }
    onChange({
      ...quiz,
      enabled: !quiz.enabled,
    });
  };

  const updateActiveCheckpoint = (
    updater: (chk: NoteQuizCheckpoint) => NoteQuizCheckpoint,
    forceEnabled?: boolean
  ) => {
    if (!quiz || checkpoints.length === 0) {
      const fresh = createEmptyQuizConfig();
      const updated = updater(fresh.checkpoints![0]);
      onChange({
        ...fresh,
        enabled: forceEnabled ?? fresh.enabled,
        title: updated.title || '',
        placement: updated.placement,
        passMarks: updated.passMarks,
        revealAnswerOnWrong: updated.revealAnswerOnWrong,
        carryCooldownKey: updated.carryCooldownKey,
        questions: updated.questions,
        checkpoints: [updated],
      });
      return;
    }
    const nextCheckpoints = checkpoints.map((c, idx) =>
      idx === activeCheckpointIndex ? updater(c) : c
    );
    commitCheckpoints(nextCheckpoints, forceEnabled);
  };

  const updateQuestion = (index: number, updater: (q: NoteQuizQuestion) => NoteQuizQuestion) => {
    updateActiveCheckpoint((chk) => ({
      ...chk,
      questions: chk.questions.map((q, idx) => (idx === index ? updater(q) : q)),
    }));
  };

  const handleAddQuestion = (type: NoteQuizQuestionType) => {
    updateActiveCheckpoint((chk) => {
      const nextQuestions = [...chk.questions, makeQuestionTemplate(type)];
      const nextTotal = nextQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
      return {
        ...chk,
        questions: nextQuestions,
        passMarks:
          chk.passMarks > nextTotal
            ? nextTotal
            : chk.passMarks || Math.ceil(nextTotal * 0.5),
      };
    }, true);
  };

  const handleRemoveQuestion = (index: number) => {
    updateActiveCheckpoint((chk) => ({
      ...chk,
      questions: chk.questions.filter((_, idx) => idx !== index),
    }));
  };

  const handleMoveQuestion = (index: number, dir: -1 | 1) => {
    updateActiveCheckpoint((chk) => {
      const target = index + dir;
      if (target < 0 || target >= chk.questions.length) return chk;
      const next = [...chk.questions];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...chk, questions: next };
    });
  };

  const handleAddCheckpoint = () => {
    const nextChk = createEmptyCheckpoint(checkpoints.length + 1, 'middle');
    const nextList = [...checkpoints, nextChk];
    commitCheckpoints(nextList, true);
    selectCheckpoint(nextChk.id);
  };

  const handleRemoveCheckpoint = (chkId: string) => {
    if (checkpoints.length <= 1) return;
    onClearInlineMarker?.(chkId);
    const nextList = checkpoints.filter((c) => c.id !== chkId);
    commitCheckpoints(nextList);
    if (nextList[0]) {
      selectCheckpoint(nextList[0].id);
    }
  };

  const handleRunAiQuestionGenerator = async () => {
    if (aiGenerating) return;
    setAiGenerating(true);
    setAiError(null);
    setAiSuccessMsg(null);
    try {
      const generated = await generateQuizQuestionsWithAi({
        noteTitle,
        noteBody,
        questionType: aiGenType,
        count: aiGenCount,
        marksPerQuestion: aiGenMarks,
        language: aiGenLang,
        topicHint: aiTopicHint,
        user,
      });
      setAiDraftQuestions(generated);
      setAiSelectedIds(new Set(generated.map((q) => q.id)));
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : tr('Imeshindikana kutunga maswali kwa sasa.', 'Could not generate questions right now.')
      );
    } finally {
      setAiGenerating(false);
    }
  };

  const embedAiQuestionsDirectly = (
    itemsToEmbed: NoteQuizQuestion[],
    insertInlineIntoNotes = false
  ) => {
    if (itemsToEmbed.length === 0) return;

    const cleanPlaceholder = (qs: NoteQuizQuestion[]) =>
      qs.length === 1 &&
      !qs[0].prompt.trim() &&
      !(qs[0].options || []).some((o) => o.trim()) &&
      !(qs[0].matchPairs || []).some((p) => p.left.trim() || p.right.trim())
        ? []
        : qs;

    let targetCheckpointId = activeCheckpoint?.id || '';
    if (!quiz || checkpoints.length === 0) {
      const fresh = createEmptyQuizConfig();
      const firstChk = fresh.checkpoints![0];
      targetCheckpointId = firstChk.id;
      const total = itemsToEmbed.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
      const updatedChk: NoteQuizCheckpoint = {
        ...firstChk,
        questions: itemsToEmbed,
        passMarks: Math.max(1, Math.ceil(total * 0.5)),
      };
      onChange({
        ...fresh,
        enabled: true,
        questions: itemsToEmbed,
        passMarks: updatedChk.passMarks,
        checkpoints: [updatedChk],
      });
      selectCheckpoint(firstChk.id);
    } else {
      updateActiveCheckpoint((chk) => {
        const baseQs = cleanPlaceholder(chk.questions);
        const hadOnlyEmpty = baseQs.length === 0;
        const nextQuestions = [...baseQs, ...itemsToEmbed];
        const nextTotal = nextQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
        const nextPass = hadOnlyEmpty
          ? Math.max(1, Math.ceil(nextTotal * 0.5))
          : chk.passMarks > nextTotal
            ? nextTotal
            : chk.passMarks || Math.ceil(nextTotal * 0.5);
        return {
          ...chk,
          questions: nextQuestions,
          passMarks: nextPass,
        };
      }, true);
    }

    if (insertInlineIntoNotes && targetCheckpointId && onInsertCheckpointAtCursor && !hasInlineMarkerInBody) {
      onInsertCheckpointAtCursor(targetCheckpointId);
    }

    const embeddedIdSet = new Set(itemsToEmbed.map((q) => q.id));
    setAiDraftQuestions((prev) => prev.filter((q) => !embeddedIdSet.has(q.id)));
    setAiSelectedIds((prev) => {
      const next = new Set(prev);
      embeddedIdSet.forEach((id) => next.delete(id));
      return next;
    });
    setAiSuccessMsg(
      insertInlineIntoNotes
        ? tr(
            `Maswali ${itemsToEmbed.length} yamepachikwa moja kwa moja ndani ya notes na kituoni!`,
            `${itemsToEmbed.length} question(s) embedded directly into notes & quiz!`
          )
        : tr(
            `Maswali ${itemsToEmbed.length} yamepachikwa moja kwa moja bila kupest!`,
            `${itemsToEmbed.length} question(s) embedded directly!`
          )
    );
  };

  const currentRole: NoteQuizAssessmentRole = quiz?.assessmentRole || 'ca_exercise';

  const handleChangeAssessmentRole = (nextRole: NoteQuizAssessmentRole) => {
    if (!quiz) return;
    const prevHeader = quiz.examPaperHeader || {};
    const shouldDefaultNecta = nextRole === 'final_exam' || nextRole === 'ca_resit';
    const nextHeader: NoteQuizExamPaperHeader | undefined = shouldDefaultNecta
      ? {
          isNectaStyle: true,
          institutionName:
            prevHeader.institutionName ||
            'THE UNITED REPUBLIC OF TANZANIA · MALOSHA EXAMINATIONS',
          examTitle:
            prevHeader.examTitle ||
            quiz.title ||
            (nextRole === 'final_exam'
              ? 'MTIHANI WA MWISHO WA MUHULA (FINAL EXAMINATION)'
              : 'MTIHANI MAALUM WA CARRY-OVER (CA RESIT — 40 MARKS)'),
          subjectCode: prevHeader.subjectCode || 'CODE: MLF-101',
          timeAllowed:
            prevHeader.timeAllowed ||
            (nextRole === 'final_exam' ? 'MUDA: SAA 2:00' : 'MUDA: SAA 1:30'),
          instructions:
            prevHeader.instructions ||
            'Jibu maswali yote katika Sehemu A, B na C kwa umakini.',
        }
      : quiz.examPaperHeader;

    onChange({
      ...quiz,
      assessmentRole: nextRole,
      ...(nextHeader ? { examPaperHeader: nextHeader } : {}),
    });
  };

  const handleUpdateExamHeader = (patch: Partial<NoteQuizExamPaperHeader>) => {
    if (!quiz) return;
    onChange({
      ...quiz,
      examPaperHeader: {
        ...(quiz.examPaperHeader || {}),
        ...patch,
      },
    });
  };

  const handleScaleMarksToTarget = (targetTotal: 40 | 60) => {
    if (!activeCheckpoint || activeCheckpoint.questions.length === 0) return;
    const count = activeCheckpoint.questions.length;
    const baseMark = Math.floor(targetTotal / count);
    const remainder = targetTotal - baseMark * count;
    updateActiveCheckpoint((chk) => {
      const scaled = chk.questions.map((q, idx) => ({
        ...q,
        marks: baseMark + (idx < remainder ? 1 : 0),
      }));
      return {
        ...chk,
        questions: scaled,
        passMarks: Math.ceil(targetTotal * 0.5),
      };
    });
  };

  const handleTriggerImageUpload = (questionId: string) => {
    pendingUploadQIdRef.current = questionId;
    setUploadError(null);
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetQId = pendingUploadQIdRef.current;
    e.target.value = '';
    if (!file || !targetQId || !activeCheckpoint) return;
    setUploadingQId(targetQId);
    setUploadError(null);
    try {
      const url = await uploadImageToCloudinary(file);
      const qIdx = activeCheckpoint.questions.findIndex((q) => q.id === targetQId);
      if (qIdx >= 0) {
        updateQuestion(qIdx, (prev) => ({ ...prev, imageUrl: url }));
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia picha.', 'Failed to upload image.')
      );
    } finally {
      setUploadingQId(null);
    }
  };

  return (
    <div
      className={`rounded-none border-x-0 border-y border-slate-200 bg-slate-50/90 px-1.5 py-2.5 sm:rounded-xl sm:border ${
        compact ? 'sm:p-3' : 'sm:p-4'
      } space-y-2.5`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(e) => void handleFileChange(e)}
        className="hidden"
      />

      {/* Prerequisite Gate across Slide Levels */}
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#0E2640]" />
            <span className="text-xs font-extrabold text-[#0E2640]">
              {tr('Sharti la Level Iliyotangulia (Hiari)', 'Prerequisite Slide / Level Gate (Optional)')}
            </span>
          </div>
          <select
            value={prerequisiteNoteId}
            onChange={(e) => onChangePrerequisiteNoteId(e.target.value)}
            className="max-w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#075E54] sm:max-w-xs"
          >
            <option value="">
              {tr('— Hakuna sharti (fungua moja kwa moja) —', '— None (open directly) —')}
            </option>
            {selectablePrereqs.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          {tr(
            'Ukichagua note ya awali (mfano Level 1), msomaji wa Level 2 atatakiwa kwanza kufaulu maswali ya Level 1 kabla ya kuona maudhui haya.',
            'If selected (e.g., Level 1), students opening this note must pass Level 1 questions before reading.'
          )}
        </p>
      </div>

      {/* Main Quiz Header Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0E2640] text-white">
            <ClipboardList className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-[#0E2640]">
              {tr('Maswali & Mtihani Ndani ya Slide', 'Interactive Slide Quiz & Gate')}
            </h4>
            <p className="text-[11px] text-slate-500">
              {tr(
                'Weka maswali mwanzoni, katikati au mwishoni na uweke alama za kufaulu & Carry.',
                'Place questions at start, middle, or end with pass marks & 6-fail Carry cooldown.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAiGenOpen((v) => !v)}
            aria-expanded={aiGenOpen}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition-colors ${
              aiGenOpen
                ? 'border-[#0E2640] bg-[#0E2640] text-[#25D366]'
                : 'border-emerald-300 bg-emerald-50 text-[#075E54] hover:bg-emerald-100'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{tr('Tunga na M-Ai (Pachika)', 'M-Ai Question Builder')}</span>
            {aiGenOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleToggleEnabled}
            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-extrabold transition-colors ${
              quiz?.enabled
                ? 'border-[#075E54] bg-[#075E54] text-white'
                : 'border-slate-300 bg-slate-100 text-slate-700 hover:border-[#075E54]'
            }`}
          >
            {quiz?.enabled ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{tr('Maswali Yamewashwa', 'Quiz Active')}</span>
              </>
            ) : (
              <span>{tr('Weka Maswali (au Maswali Tu)', 'Enable Quiz / Quiz-Only')}</span>
            )}
          </button>
        </div>
      </div>

      {/* M-Ai Automatic Quiz / Matching / Short-Answer Studio (1-Click Direct Embed without copy-pasting) */}
      {aiGenOpen && (
        <div className="space-y-3 rounded-xl border-2 border-[#075E54]/30 bg-gradient-to-br from-emerald-50/80 via-white to-sky-50/60 p-3 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#075E54] text-white">
                <Sparkles className="h-4 w-4 text-amber-300" />
              </div>
              <div>
                <h5 className="text-xs font-extrabold text-[#0E2640]">
                  {tr(
                    'M-Ai Mtunzi wa Maswali Kutoka Kwenye Notes (Pachika Moja Kwa Moja)',
                    'M-Ai Question Generator From Notes (1-Click Embed)'
                  )}
                </h5>
                <p className="text-[11px] text-slate-600">
                  {tr(
                    'M-Ai itasoma notes zako na kutunga maswali ya Kuchagua (A–D), Kuoanisha (NECTA List A & B), au Kujieleza kisha uyapachike moja kwa moja bila kupest.',
                    'M-Ai reads your notes and crafts Multiple Choice, Matching (List A & B), or Short Answer questions ready to embed in one click.'
                  )}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAiGenOpen(false)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100"
              aria-label={tr('Funga', 'Close')}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                {tr('Aina ya Maswali', 'Question Type')}
              </label>
              <select
                value={aiGenType}
                onChange={(e) => setAiGenType(e.target.value as 'mixed' | NoteQuizQuestionType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-[#075E54]"
              >
                <option value="mixed">{tr('Mchanganyiko (Yote)', 'Mixed (All Types)')}</option>
                <option value="multiple_choice">{tr('Machaguo (A, B, C, D)', 'Multiple Choice')}</option>
                <option value="matching">{tr('Kuoanisha (List A & B)', 'Matching Items')}</option>
                <option value="short_answer">{tr('Kujieleza (Short Answer)', 'Short Answer')}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                {tr('Idadi ya Maswali', 'Count')}
              </label>
              <select
                value={aiGenCount}
                onChange={(e) => setAiGenCount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-[#075E54]"
              >
                {[2, 3, 5, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} {tr('maswali', 'questions')}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                {tr('Alama / Swali', 'Marks Each')}
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={aiGenMarks}
                onChange={(e) => setAiGenMarks(Math.max(1, Number(e.target.value || 5)))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-800 outline-none focus:border-[#075E54]"
              />
            </div>

            <div>
              <label className="mb-1 block text-[10px] font-bold text-slate-600 uppercase">
                {tr('Lugha', 'Language')}
              </label>
              <select
                value={aiGenLang}
                onChange={(e) => setAiGenLang(e.target.value as 'auto' | 'sw' | 'en')}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-[#075E54]"
              >
                <option value="auto">{tr('Kama Notes (Otomatiki)', 'Match Notes (Auto)')}</option>
                <option value="sw">{tr('Kiswahili Sanifu', 'Kiswahili')}</option>
                <option value="en">{tr('Standard English', 'English')}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={aiTopicHint}
              onChange={(e) => setAiTopicHint(e.target.value)}
              placeholder={tr(
                'Maelekezo ya hiari (mfano: Tunga maswali magumu ya kipengele cha 2, au mada bila notes...)',
                'Optional prompt / focus (e.g. Focus on section 2, NECTA level, or topic if notes are empty...)'
              )}
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#075E54]"
            />
            <button
              type="button"
              disabled={aiGenerating}
              onClick={() => void handleRunAiQuestionGenerator()}
              className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#075E54] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#064E46] disabled:opacity-60"
            >
              {aiGenerating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{tr('M-Ai Inatunga...', 'Generating...')}</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  <span>{tr('Tunga Maswali Sasa', 'Generate Questions')}</span>
                </>
              )}
            </button>
          </div>

          {aiError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
              {aiError}
            </div>
          )}

          {aiSuccessMsg && (
            <div className="rounded-lg border border-emerald-300 bg-emerald-100/80 px-3 py-2 text-xs font-bold text-[#075E54]">
              {aiSuccessMsg}
            </div>
          )}

          {aiDraftQuestions.length > 0 && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-[#0E2640]">
                    {tr(
                      `Maswali Yaliyotungwa (${aiDraftQuestions.length})`,
                      `Generated Drafts (${aiDraftQuestions.length})`
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (aiSelectedIds.size === aiDraftQuestions.length) {
                        setAiSelectedIds(new Set());
                      } else {
                        setAiSelectedIds(new Set(aiDraftQuestions.map((q) => q.id)));
                      }
                    }}
                    className="text-[11px] font-bold text-[#075E54] hover:underline"
                  >
                    {aiSelectedIds.size === aiDraftQuestions.length
                      ? tr('Ondoa Chaguo Zote', 'Deselect All')
                      : tr('Chagua Yote', 'Select All')}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={aiSelectedIds.size === 0}
                    onClick={() => {
                      const picked = aiDraftQuestions.filter((q) => aiSelectedIds.has(q.id));
                      embedAiQuestionsDirectly(picked, false);
                    }}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1 text-[11px] font-extrabold text-white shadow-2xs hover:bg-[#163658] disabled:opacity-45"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#25D366]" />
                    <span>
                      {tr(
                        `Pachika Yaliyochaguliwa (${aiSelectedIds.size})`,
                        `Embed Selected (${aiSelectedIds.size})`
                      )}
                    </span>
                  </button>

                  {onInsertCheckpointAtCursor && (
                    <button
                      type="button"
                      disabled={aiSelectedIds.size === 0}
                      onClick={() => {
                        const picked = aiDraftQuestions.filter((q) => aiSelectedIds.has(q.id));
                        embedAiQuestionsDirectly(picked, true);
                      }}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#075E54] bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-[#075E54] hover:bg-emerald-100 disabled:opacity-45"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{tr('Pachika Ndani ya Notes', 'Embed Inline in Notes')}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {aiDraftQuestions.map((dq, dIdx) => {
                  const isPicked = aiSelectedIds.has(dq.id);
                  return (
                    <div
                      key={dq.id}
                      className={`rounded-lg border p-2.5 text-xs transition-colors ${
                        isPicked
                          ? 'border-[#075E54]/45 bg-emerald-50/40'
                          : 'border-slate-200 bg-slate-50/70 opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2">
                          <input
                            type="checkbox"
                            checked={isPicked}
                            onChange={(e) => {
                              const next = new Set(aiSelectedIds);
                              if (e.target.checked) next.add(dq.id);
                              else next.delete(dq.id);
                              setAiSelectedIds(next);
                            }}
                            className="mt-0.5 h-4 w-4 shrink-0 accent-[#075E54]"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded bg-[#0E2640] px-1.5 py-0.5 text-[10px] font-extrabold text-white uppercase">
                                {dq.type === 'multiple_choice'
                                  ? tr('Chaguo', 'MC')
                                  : dq.type === 'matching'
                                    ? tr('Oanisha', 'Match')
                                    : tr('Jieleza', 'Short')}
                              </span>
                              <span className="font-mono text-[10px] font-bold text-[#075E54]">
                                {dq.marks} marks
                              </span>
                              <span className="font-bold text-[#0E2640]">
                                {dIdx + 1}. {dq.prompt}
                              </span>
                            </div>

                            {dq.type === 'multiple_choice' && dq.options && (
                              <div className="grid grid-cols-1 gap-1 pl-1 text-[11px] text-slate-700 sm:grid-cols-2">
                                {dq.options.map((opt, oIdx) => (
                                  <div
                                    key={oIdx}
                                    className={
                                      oIdx === dq.correctOptionIndex
                                        ? 'font-bold text-[#075E54]'
                                        : 'text-slate-600'
                                    }
                                  >
                                    {String.fromCharCode(65 + oIdx)}. {opt}{' '}
                                    {oIdx === dq.correctOptionIndex ? '✓' : ''}
                                  </div>
                                ))}
                              </div>
                            )}

                            {dq.type === 'matching' && dq.matchPairs && (
                              <div className="space-y-0.5 pl-1 text-[11px] text-slate-700">
                                {dq.matchPairs.map((pair, pIdx) => (
                                  <div key={pair.id}>
                                    <span className="font-semibold text-[#0E2640]">
                                      {ROMAN_NUMERALS[pIdx] || pIdx + 1}. {pair.left}
                                    </span>{' '}
                                    → <span className="text-[#075E54]">{pair.right}</span>
                                  </div>
                                ))}
                                {dq.matchDistractors && dq.matchDistractors.length > 0 && (
                                  <div className="text-[10px] text-slate-500 italic">
                                    {tr('Vivurugaji (Distractors):', 'Distractors:')}{' '}
                                    {dq.matchDistractors.join(', ')}
                                  </div>
                                )}
                              </div>
                            )}

                            {dq.type === 'short_answer' && (
                              <div className="pl-1 text-[11px] text-[#075E54]">
                                <span className="font-bold">{tr('Jibu:', 'Answer:')}</span>{' '}
                                {(dq.acceptableAnswers || []).join(' / ')}
                              </div>
                            )}
                          </div>
                        </label>

                        <button
                          type="button"
                          onClick={() => embedAiQuestionsDirectly([dq], false)}
                          className="shrink-0 rounded-md border border-[#075E54] bg-white px-2 py-1 text-[10px] font-extrabold text-[#075E54] hover:bg-emerald-50"
                        >
                          {tr('+ Pachika', '+ Embed')}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {uploadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          {uploadError}
        </div>
      )}

      {quiz?.enabled && activeCheckpoint && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-2.5 sm:p-3">
          {/* Assessment Role (CA 40 Marks vs NECTA Final Exam 60 Marks) & NECTA Heading */}
          <div className="space-y-2.5 rounded-xl border border-[#0E2640]/15 bg-[#F8FAFC] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-[#0E2640]" />
                <span className="text-xs font-extrabold text-[#0E2640]">
                  {tr('Aina ya Mtihani / Hesabu ya Cheti (CA 40 + Final 60)', 'Exam Weighting & NECTA Mode')}
                </span>
              </div>
              {activeQuestions.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleScaleMarksToTarget(currentRole === 'final_exam' ? 60 : 40)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-[#075E54] hover:bg-emerald-100"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {currentRole === 'final_exam'
                      ? tr('Sawazisha Alama Zote Kuwa 60', 'Auto-Scale Total to 60 Marks')
                      : tr('Sawazisha Alama Kuwa 40', 'Auto-Scale Total to 40 Marks')}
                  </span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              <button
                type="button"
                onClick={() => handleChangeAssessmentRole('ca_exercise')}
                className={`rounded-lg border px-2.5 py-2 text-left transition-all ${
                  currentRole === 'ca_exercise'
                    ? 'border-[#075E54] bg-[#075E54] text-white shadow-xs'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-[#075E54]'
                }`}
              >
                <div className="text-[11px] font-extrabold">
                  {tr('Zoezi / CA (Marks 40)', 'CA Exercise (40 Marks)')}
                </div>
                <div className={`text-[10px] ${currentRole === 'ca_exercise' ? 'text-emerald-100' : 'text-slate-500'}`}>
                  {tr('Mazoezi yote hukusanywa /40', 'All exercises scale to /40')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleChangeAssessmentRole('ca_resit')}
                className={`rounded-lg border px-2.5 py-2 text-left transition-all ${
                  currentRole === 'ca_resit'
                    ? 'border-rose-700 bg-rose-700 text-white shadow-xs'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-rose-600'
                }`}
              >
                <div className="text-[11px] font-extrabold">
                  {tr('Carry-Over Special (40)', 'Special Carry-Over Exam (40)')}
                </div>
                <div className={`text-[10px] ${currentRole === 'ca_resit' ? 'text-rose-100' : 'text-slate-500'}`}>
                  {tr('Nafasi ya kufikisha >=20/40 kabla ya Final', 'Resit >=20/40 before Final')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleChangeAssessmentRole('final_exam')}
                className={`rounded-lg border px-2.5 py-2 text-left transition-all ${
                  currentRole === 'final_exam'
                    ? 'border-[#0E2640] bg-[#0E2640] text-white shadow-xs'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-[#0E2640]'
                }`}
              >
                <div className="text-[11px] font-extrabold">
                  {tr('Mtihani wa Mwisho · NECTA (60)', 'Final Exam · NECTA (60)')}
                </div>
                <div className={`text-[10px] ${currentRole === 'final_exam' ? 'text-amber-200' : 'text-slate-500'}`}>
                  {tr('Mtihani rasmi wenye marks 60', 'Official 60-mark exam paper')}
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleChangeAssessmentRole('practice')}
                className={`rounded-lg border px-2.5 py-2 text-left transition-all ${
                  currentRole === 'practice'
                    ? 'border-amber-600 bg-amber-600 text-white shadow-xs'
                    : 'border-slate-300 bg-white text-slate-800 hover:border-amber-500'
                }`}
              >
                <div className="text-[11px] font-extrabold">
                  {tr('Mazoezi ya Kawaida Tu', 'Practice Only (Unweighted)')}
                </div>
                <div className={`text-[10px] ${currentRole === 'practice' ? 'text-amber-100' : 'text-slate-500'}`}>
                  {tr('Haliingii kwenye CA 40 / 60', 'Excluded from CA/Final GPA')}
                </div>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#0E2640]">
                <input
                  type="checkbox"
                  checked={Boolean(quiz.examPaperHeader?.isNectaStyle)}
                  onChange={(e) =>
                    handleUpdateExamHeader({
                      isNectaStyle: e.target.checked,
                      institutionName:
                        quiz.examPaperHeader?.institutionName ||
                        'THE UNITED REPUBLIC OF TANZANIA · MALOSHA EXAMINATIONS',
                      examTitle:
                        quiz.examPaperHeader?.examTitle ||
                        quiz.title ||
                        (currentRole === 'final_exam'
                          ? 'MTIHANI WA MWISHO WA MUHULA (FINAL EXAMINATION)'
                          : 'JARIBIO LA KITAALUMA (CONTINUOUS ASSESSMENT)'),
                    })
                  }
                  className="h-4 w-4 accent-[#0E2640]"
                />
                <span>
                  {tr('Weka Kichwa Rasmi cha Mtihani (NECTA Paper Heading)', 'Show Official NECTA Exam Paper Heading')}
                </span>
              </label>
            </div>

            {quiz.examPaperHeader?.isNectaStyle && (
              <div className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold text-slate-600 uppercase">
                    {tr('Jina la Mamlaka / Baraza / Shule (Top Header)', 'Institution / Council Header')}
                  </label>
                  <input
                    type="text"
                    value={quiz.examPaperHeader.institutionName || ''}
                    onChange={(e) => handleUpdateExamHeader({ institutionName: e.target.value })}
                    placeholder="THE UNITED REPUBLIC OF TANZANIA · MALOSHA EXAMINATIONS"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-[#0E2640] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[10px] font-bold text-slate-600 uppercase">
                    {tr('Kichwa cha Mtihani (Exam Title)', 'Exam Paper Title')}
                  </label>
                  <input
                    type="text"
                    value={quiz.examPaperHeader.examTitle || ''}
                    onChange={(e) => handleUpdateExamHeader({ examTitle: e.target.value })}
                    placeholder="MTIHANI WA MWISHO WA MUHULA"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-[#0E2640] focus:bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-0.5 block text-[10px] font-bold text-slate-600 uppercase">
                      {tr('Msimbo (Code)', 'Subject Code')}
                    </label>
                    <input
                      type="text"
                      value={quiz.examPaperHeader.subjectCode || ''}
                      onChange={(e) => handleUpdateExamHeader({ subjectCode: e.target.value })}
                      placeholder="CODE: MLF-101"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-[#0E2640] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[10px] font-bold text-slate-600 uppercase">
                      {tr('Muda (Time)', 'Time Allowed')}
                    </label>
                    <input
                      type="text"
                      value={quiz.examPaperHeader.timeAllowed || ''}
                      onChange={(e) => handleUpdateExamHeader({ timeAllowed: e.target.value })}
                      placeholder="MUDA: SAA 2:00"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-[#0E2640] focus:bg-white"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-0.5 block text-[10px] font-bold text-slate-600 uppercase">
                    {tr('Maelekezo kwa Watahiniwa (Instructions)', 'Candidate Instructions')}
                  </label>
                  <input
                    type="text"
                    value={quiz.examPaperHeader.instructions || ''}
                    onChange={(e) => handleUpdateExamHeader({ instructions: e.target.value })}
                    placeholder="Jibu maswali yote katika Sehemu A, B na C kwa usahihi."
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#0E2640] focus:bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Checkpoint Tabs Bar (allows independent per-section quizzes, each holding multiple mixed questions!) */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {checkpoints.map((chk, chkIdx) => {
                const isSel = chk.id === activeCheckpoint.id;
                const isPlacedInline = Boolean(
                  noteBody &&
                    new RegExp(`\\[\\[QUIZ:${chk.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]\\]`, 'i').test(
                      noteBody
                    )
                );
                return (
                  <button
                    key={chk.id}
                    type="button"
                    onClick={() => selectCheckpoint(chk.id)}
                    className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                      isSel
                        ? 'border-[#0E2640] bg-[#0E2640] text-white'
                        : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-[#075E54]'
                    }`}
                  >
                    <span>
                      {chk.title?.trim()
                        ? chk.title.trim().slice(0, 26)
                        : tr(`Kituo ${chkIdx + 1}`, `Checkpoint ${chkIdx + 1}`)}
                    </span>
                    <span
                      className={`font-mono text-[10px] ${
                        isSel ? 'text-[#25D366]' : 'text-slate-500'
                      }`}
                    >
                      ({chk.questions.length})
                    </span>
                    {isPlacedInline && (
                      <span
                        title={tr('Imewekwa ndani ya maandishi', 'Placed inline inside notes')}
                        className="text-[10px] text-amber-400"
                      >
                        ✦
                      </span>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleAddCheckpoint}
                title={tr('Tumia hii tu kama unataka sehemu nyingine tofauti ndani ya notes', 'Only add another checkpoint for a separate section gate')}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-dashed border-slate-400 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#075E54] hover:text-[#075E54]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{tr('Kituo Kingine (Sehemu Mpya)', 'Add Separate Section')}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onInsertCheckpointAtCursor && !hasInlineMarkerInBody && (
                <button
                  type="button"
                  onClick={() => onInsertCheckpointAtCursor(activeCheckpoint.id)}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[#0E2640] bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-[#0E2640] hover:bg-[#0E2640] hover:text-white"
                >
                  <Plus className="h-3 w-3" />
                  <span>{tr('Weka Hapa Kwenye Maandishi', 'Place at Cursor')}</span>
                </button>
              )}
              {checkpoints.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveCheckpoint(activeCheckpoint.id)}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>{tr('Futa Kituo', 'Remove')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Quiz Configuration Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                {tr('Kichwa cha Kituo / Maswali (Hiari)', 'Checkpoint / Quiz Title (Optional)')}
              </label>
              <input
                type="text"
                value={activeCheckpoint.title || ''}
                onChange={(e) =>
                  updateActiveCheckpoint((chk) => ({ ...chk, title: e.target.value }))
                }
                placeholder={tr('Mfano: Maswali ya Sehemu ya 1', 'e.g. Section 1 Checkpoint')}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                {tr('Mahali pa Kuweka Maswali Kwenye Kipindi', 'Where to Place Questions in Session')}
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'start' as NoteQuizPlacement, sw: 'Mwanzoni', en: 'Start' },
                    { key: 'middle' as NoteQuizPlacement, sw: 'Katikati', en: 'Middle' },
                    { key: 'end' as NoteQuizPlacement, sw: 'Mwishoni', en: 'End' },
                  ] as const
                ).map((opt) => {
                  const isActive = !hasInlineMarkerInBody && activeCheckpoint.placement === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        if (hasInlineMarkerInBody) {
                          onClearInlineMarker?.(activeCheckpoint.id);
                        }
                        updateActiveCheckpoint((chk) => ({ ...chk, placement: opt.key }), true);
                      }}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                        isActive
                          ? 'border-[#075E54] bg-[#075E54] text-white shadow-2xs'
                          : 'border-slate-300 bg-slate-50 text-[#0E2640] hover:border-[#075E54] hover:bg-white'
                      }`}
                    >
                      {isActive && <CheckCircle2 className="h-3 w-3" />}
                      <span>{tr(opt.sw, opt.en)}</span>
                    </button>
                  );
                })}
                {onInsertCheckpointAtCursor && (
                  <button
                    type="button"
                    onClick={() => {
                      if (hasInlineMarkerInBody) {
                        onClearInlineMarker?.(activeCheckpoint.id);
                      } else {
                        onInsertCheckpointAtCursor(activeCheckpoint.id);
                      }
                    }}
                    title={
                      hasInlineMarkerInBody
                        ? tr(
                            'Bofya kuondoa ndani ya aya au chagua Mwanzoni / Katikati / Mwishoni',
                            'Click to remove inline marker or choose Start / Middle / End'
                          )
                        : tr('Weka maswali ndani ya aya kwenye nafasi ya kishale', 'Insert quiz inline at cursor')
                    }
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                      hasInlineMarkerInBody
                        ? 'border-[#0E2640] bg-[#0E2640] text-[#25D366]'
                        : 'border-slate-300 bg-slate-50 text-[#0E2640] hover:border-[#0E2640] hover:bg-white'
                    }`}
                  >
                    <Plus className="h-3 w-3" />
                    <span>
                      {hasInlineMarkerInBody
                        ? tr('Ndani ya Aya ✓', 'Inline ✓')
                        : tr('Ndani ya Aya', 'Inline')}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                {tr(
                  `Pass Marks za Kufaulu (Jumla: ${totalMarks} alama)`,
                  `Pass Marks Required (Total: ${totalMarks} marks)`
                )}
              </label>
              <input
                type="number"
                min={0}
                max={Math.max(totalMarks, 1000)}
                value={activeCheckpoint.passMarks}
                onChange={(e) =>
                  updateActiveCheckpoint((chk) => ({
                    ...chk,
                    passMarks: Math.max(0, Number(e.target.value || 0)),
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs font-bold text-slate-900 tabular-nums outline-none focus:border-[#075E54] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                {tr('Muda wa Carry (Akikosea swali mara 6)', 'Carry Cooldown (After 6 wrong attempts)')}
              </label>
              <select
                value={activeCheckpoint.carryCooldownKey}
                onChange={(e) =>
                  updateActiveCheckpoint((chk) => ({
                    ...chk,
                    carryCooldownKey: e.target.value as NoteQuizCooldownKey,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#075E54] focus:bg-white"
              >
                {QUIZ_COOLDOWN_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {tr(opt.labelSw, opt.labelEn)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Wrong-answer visibility rule */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
            <div className="text-[11px] text-amber-950">
              <span className="font-extrabold">
                {tr('Akikosea swali:', 'When student answers wrong:')}
              </span>{' '}
              <span>
                {activeCheckpoint.revealAnswerOnWrong
                  ? tr(
                      'Onyesha jibu sahihi mara moja (lakini bado atahesabiwa kosa / nusu alama za cheti).',
                      'Reveal correct answer immediately (wrong count still tracks & certified marks cap at 50%).'
                    )
                  : tr(
                      'Usionyeshe jibu sahihi — aendelee kujaribu mpaka apatie (Carry baada ya makosa 6).',
                      'Hide answer — student must keep trying until right (Carry lock after 6 fails).'
                    )}
              </span>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={activeCheckpoint.revealAnswerOnWrong}
                onChange={(e) =>
                  updateActiveCheckpoint((chk) => ({
                    ...chk,
                    revealAnswerOnWrong: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#075E54]"
              />
              <span>{tr('Onyesha Jibu Sahihi Akikosea', 'Reveal Correct Answer on Wrong')}</span>
            </label>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B80000]" />
            <span>
              {tr(
                'Ulinzi wa Alama za Cheti: Mwanafunzi akipatia swali mara ya kwanza anapata 100% ya alama rasmi za cheti. Akilikosea angalau mara moja kisha akapatia baadaye, alama rasmi za cheti zinapunguzwa hadi 50% (nusu) moja kwa moja.',
                'Anti-Cheat Certificate Rule: First-try correct earns 100% official certified marks; any prior wrong attempt caps certified marks for that question at 50%.'
              )}
            </span>
          </div>

          {/* Quick Multi-Question Strip Inside This Same Checkpoint */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2">
            <div className="text-[11px] font-extrabold text-[#0E2640]">
              {tr(
                `Maswali Ndani ya Kituo Hiki (${activeQuestions.length}) — Ongeza maswali mengi ya aina tofauti hapa:`,
                `Questions in This Checkpoint (${activeQuestions.length}) — Mix unlimited question types:`
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleAddQuestion('multiple_choice')}
                className="inline-flex items-center gap-1 rounded-md border border-[#0E2640] bg-white px-2 py-1 text-[11px] font-extrabold text-[#0E2640] hover:bg-slate-50"
              >
                <Plus className="h-3 w-3" />
                <span>{tr('Multiple Choice', 'Multiple Choice')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddQuestion('matching')}
                className="inline-flex items-center gap-1 rounded-md border border-amber-600 bg-white px-2 py-1 text-[11px] font-extrabold text-amber-800 hover:bg-amber-50"
              >
                <Plus className="h-3 w-3" />
                <span>{tr('Matching Items', 'Matching Items')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddQuestion('short_answer')}
                className="inline-flex items-center gap-1 rounded-md border border-[#075E54] bg-white px-2 py-1 text-[11px] font-extrabold text-[#075E54] hover:bg-emerald-50"
              >
                <Plus className="h-3 w-3" />
                <span>{tr('Kujieleza', 'Short Answer')}</span>
              </button>
            </div>
          </div>

          {/* Questions List */}
          <div className="space-y-3">
            {activeQuestions.map((q, qIndex) => (
              <div
                key={q.id}
                className="rounded-lg border border-slate-300 bg-slate-50/70 p-2.5 space-y-2.5 sm:rounded-xl sm:p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 min-w-[26px] items-center justify-center rounded-md bg-[#0E2640] px-1.5 font-mono text-[11px] font-bold text-white tabular-nums">
                      Q{qIndex + 1}
                    </span>
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const nextType = e.target.value as NoteQuizQuestionType;
                        const fresh = makeQuestionTemplate(nextType);
                        updateQuestion(qIndex, (prev) => ({
                          ...fresh,
                          id: prev.id,
                          prompt: prev.prompt,
                          marks: prev.marks,
                          imageUrl: prev.imageUrl,
                        }));
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 outline-none focus:border-[#075E54]"
                    >
                      <option value="multiple_choice">{tr('Multiple Choice', 'Multiple Choice')}</option>
                      <option value="short_answer">{tr('Swali la Kujieleza', 'Written Short Answer')}</option>
                      <option value="matching">{tr('Matching Items (Jedwali NECTA)', 'Matching Items (Exam Table)')}</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] font-bold text-slate-600">
                      {tr('Marks:', 'Marks:')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={q.marks}
                      onChange={(e) =>
                        updateQuestion(qIndex, (prev) => ({
                          ...prev,
                          marks: Math.max(0, Number(e.target.value || 0)),
                        }))
                      }
                      title={tr('Weka 0 ikiwa utaweka alama baadaye', 'Set 0 to assign marks later')}
                      className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold text-slate-900 tabular-nums outline-none focus:border-[#075E54]"
                    />
                    <button
                      type="button"
                      onClick={() => handleMoveQuestion(qIndex, -1)}
                      disabled={qIndex === 0}
                      className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      title={tr('Pandisha juu', 'Move up')}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveQuestion(qIndex, 1)}
                      disabled={qIndex === activeQuestions.length - 1}
                      className="rounded border border-slate-300 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      title={tr('Shusha chini', 'Move down')}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(qIndex)}
                      className="rounded border border-red-200 bg-white p-1 text-red-600 hover:bg-red-50"
                      title={tr('Futa swali', 'Delete question')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Question Prompt */}
                <textarea
                  rows={2}
                  value={q.prompt}
                  onChange={(e) =>
                    updateQuestion(qIndex, (prev) => ({ ...prev, prompt: e.target.value }))
                  }
                  placeholder={tr('Andika swali hapa...', 'Write question prompt here...')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#075E54]"
                />

                {/* Optional Image Upload or URL */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTriggerImageUpload(q.id)}
                    disabled={uploadingQId === q.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#075E54]"
                  >
                    {uploadingQId === q.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5 text-[#075E54]" />
                    )}
                    <span>{tr('Weka Picha ya Swali (Hiari)', 'Question Image (Optional)')}</span>
                  </button>
                  {q.imageUrl && (
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1">
                      <img
                        src={q.imageUrl}
                        alt=""
                        className="h-8 w-8 rounded object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion(qIndex, (prev) => ({ ...prev, imageUrl: '' }))
                        }
                        className="text-red-600 hover:text-red-800"
                        title={tr('Ondoa picha', 'Remove image')}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Multiple Choice Editor */}
                {q.type === 'multiple_choice' && (() => {
                  const isMcOptionsBlank = (q.options || []).every((o) => !o.trim());
                  const isMcPasteVisible =
                    mcPasteOpenByQId[q.id] !== undefined ? mcPasteOpenByQId[q.id] : isMcOptionsBlank;

                  const applyMcPaste = (raw: string, collapseAfter = true) => {
                    const parsed = parseVerticalMcLines(raw);
                    if (parsed.options.length === 0) return false;
                    const padded =
                      parsed.options.length === 1 ? [parsed.options[0], ''] : parsed.options;
                    updateQuestion(qIndex, (prev) => ({
                      ...prev,
                      ...(parsed.prompt && !prev.prompt.trim() ? { prompt: parsed.prompt } : {}),
                      options: padded,
                      correctOptionIndex:
                        prev.correctOptionIndex !== undefined && prev.correctOptionIndex >= 0
                          ? Math.min(prev.correctOptionIndex, padded.length - 1)
                          : 0,
                    }));
                    if (collapseAfter) {
                      setMcPasteOpenByQId((prev) => ({ ...prev, [q.id]: false }));
                    }
                    return true;
                  };

                  return (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] font-bold text-slate-600">
                        {Boolean(q.awaitingAnswerKey) || (q.correctOptionIndex ?? -1) < 0
                          ? tr(
                              'Jibu sahihi halijawekwa bado — wanafunzi watakusanya machaguo yao kwanza:',
                              'No key set yet — students can submit choices now and auto-grade later:'
                            )
                          : tr('Chagua duara la jibu sahihi (A, B, C...):', 'Select radio button for the correct option (A, B, C...):')}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setMcPasteOpenByQId((prev) => ({ ...prev, [q.id]: !isMcPasteVisible }))
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#0E2640]/30 bg-white px-2 py-1 text-[11px] font-bold text-[#0E2640] hover:bg-slate-100"
                        >
                          <ClipboardList className="h-3 w-3 text-[#075E54]" />
                          <span>
                            {isMcPasteVisible
                              ? tr('Funga Kisanduku cha Kupest', 'Hide Paste Box')
                              : tr('Bandika Machaguo Yajipange Wima', 'Paste Choices Vertically')}
                          </span>
                        </button>
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-900">
                          <input
                            type="checkbox"
                            checked={Boolean(q.awaitingAnswerKey) || (q.correctOptionIndex ?? -1) < 0}
                            onChange={(e) =>
                              updateQuestion(qIndex, (prev) => ({
                                ...prev,
                                awaitingAnswerKey: e.target.checked,
                                correctOptionIndex: e.target.checked
                                  ? -1
                                  : prev.correctOptionIndex !== undefined && prev.correctOptionIndex >= 0
                                    ? prev.correctOptionIndex
                                    : 0,
                              }))
                            }
                            className="h-3.5 w-3.5 accent-[#075E54]"
                          />
                          <span>{tr('Weka Jibu Baadaye (Kusanya Kwanza)', 'Set Key Later (Collect First)')}</span>
                        </label>
                      </div>
                    </div>

                    {isMcPasteVisible && (
                      <div className="space-y-1.5 rounded-lg border border-emerald-300 bg-emerald-50/50 p-2.5">
                        <p className="text-[11px] font-bold text-[#0E2640]">
                          {tr(
                            'Bandika machaguo (A.wali B.kuku C.wali D.nyama au mstari kwa mstari) — yatapangwa wima A, B, C, D moja kwa moja:',
                            'Paste options (A. option1 B. option2... or one per line) — auto-arranges A, B, C, D vertically:'
                          )}
                        </p>
                        <textarea
                          rows={4}
                          value={mcPasteTextByQId[q.id] || ''}
                          onChange={(e) =>
                            setMcPasteTextByQId((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          onPaste={(e) => {
                            const pasted = e.clipboardData?.getData('text') || '';
                            if (!pasted.trim()) return;
                            const parsed = parseVerticalMcLines(pasted);
                            if (parsed.options.length >= 2) {
                              e.preventDefault();
                              setMcPasteTextByQId((prev) => ({ ...prev, [q.id]: pasted }));
                              applyMcPaste(pasted, false);
                            }
                          }}
                          placeholder={'A. wali\nB. kuku\nC. ugali\nD. nyama'}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54]"
                        />
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              applyMcPaste(mcPasteTextByQId[q.id] || '', true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#075E54] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#064E46]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{tr('Panga Machaguo Wima Sasa (A–H)', 'Arrange Options Vertically')}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {(q.options || []).map((opt, optIdx) => {
                      const isPendingKey = Boolean(q.awaitingAnswerKey) || (q.correctOptionIndex ?? -1) < 0;
                      const letter = String.fromCharCode(65 + optIdx);
                      return (
                      <div key={optIdx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name={`mc_${q.id}`}
                          checked={!isPendingKey && q.correctOptionIndex === optIdx}
                          onChange={() =>
                            updateQuestion(qIndex, (prev) => ({
                              ...prev,
                              awaitingAnswerKey: false,
                              correctOptionIndex: optIdx,
                            }))
                          }
                          className="h-4 w-4 accent-[#075E54]"
                        />
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#0E2640]/10 font-mono text-xs font-extrabold text-[#0E2640]">
                          {letter}.
                        </span>
                        <input
                          type="text"
                          value={opt}
                          onPaste={(e) => {
                            if (optIdx !== 0) return;
                            const pasted = e.clipboardData?.getData('text') || '';
                            const parsed = parseVerticalMcLines(pasted);
                            if (parsed.options.length >= 2) {
                              e.preventDefault();
                              applyMcPaste(pasted, true);
                            }
                          }}
                          onChange={(e) =>
                            updateQuestion(qIndex, (prev) => {
                              const nextOpts = [...(prev.options || [])];
                              nextOpts[optIdx] = e.target.value;
                              return { ...prev, options: nextOpts };
                            })
                          }
                          placeholder={tr(`Chaguo ${letter}`, `Option ${letter}`)}
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54]"
                        />
                        {(q.options || []).length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(qIndex, (prev) => {
                                const nextOpts = (prev.options || []).filter((_, i) => i !== optIdx);
                                const prevPending = Boolean(prev.awaitingAnswerKey) || (prev.correctOptionIndex ?? -1) < 0;
                                const nextCorrect = prevPending
                                  ? -1
                                  : Math.min(prev.correctOptionIndex ?? 0, Math.max(0, nextOpts.length - 1));
                                return {
                                  ...prev,
                                  options: nextOpts,
                                  correctOptionIndex: nextCorrect,
                                };
                              })
                            }
                            className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      );
                    })}
                    {(q.options || []).length < 8 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion(qIndex, (prev) => ({
                            ...prev,
                            options: [...(prev.options || []), ''],
                          }))
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-[#0E2640] hover:border-[#075E54]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{tr('Ongeza Chaguo', 'Add Option')}</span>
                      </button>
                    )}
                  </div>
                  );
                })()}

                {/* Short Answer (Kujieleza) Editor */}
                {q.type === 'short_answer' && (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="rounded-md border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-[11px] font-medium text-emerald-950">
                      {tr(
                        'Ukiacha majibu sahihi wazi sasa, wanafunzi bado wataweza kuandika na kukusanya majibu yao; siku ukiweka majibu sahihi & alama hapa mfumo utawasahihisha moja kwa moja.',
                        'Leave accepted answers empty to collect responses now; once you add answers & marks later, the system auto-grades every submission.'
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        {tr(
                          'Majibu Sahihi Yanayokubalika (Hiari — tenganisha kwa mstari mpya au koma)',
                          'Accepted Correct Answers (Optional — one per line or comma-separated)'
                        )}
                      </label>
                      <textarea
                        rows={2}
                        value={(q.acceptableAnswers || []).join('\n')}
                        onChange={(e) =>
                          updateQuestion(qIndex, (prev) => ({
                            ...prev,
                            acceptableAnswers: e.target.value
                              .split(/\n|,/g)
                              .map((s) => s.trim())
                              .filter(Boolean),
                          }))
                        }
                        placeholder={tr('Mfano: photosynthesis\nusanisinuru', 'e.g. photosynthesis')}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        {tr(
                          'Maneno Muhimu ya Maelezo (Keywords — hiari)',
                          'Required Explanation Keywords (Optional, comma-separated)'
                        )}
                      </label>
                      <input
                        type="text"
                        value={(q.explanationKeywords || []).join(', ')}
                        onChange={(e) =>
                          updateQuestion(qIndex, (prev) => ({
                            ...prev,
                            explanationKeywords: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          }))
                        }
                        placeholder={tr('Mfano: jua, maji, kaboni dioksidi', 'e.g. sunlight, chlorophyll, glucose')}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-700">
                        {tr('Dokezo kwa Mwanafunzi (Hiari)', 'Hint for Student (Optional)')}
                      </label>
                      <input
                        type="text"
                        value={q.rubricHint || ''}
                        onChange={(e) =>
                          updateQuestion(qIndex, (prev) => ({
                            ...prev,
                            rubricHint: e.target.value,
                          }))
                        }
                        placeholder={tr('Mfano: Eleza kwa sentensi fupi...', 'e.g. Answer in 1 short sentence...')}
                        className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
                      />
                    </div>
                  </div>
                )}

                {/* Matching Items Editor (NECTA List A & List B Vertical Paste + Interactive Horizontal Answer Key Matrix) */}
                {q.type === 'matching' && (() => {
                  const pairs = q.matchPairs || [];
                  const distractors = q.matchDistractors || [];
                  const listBOptions: string[] = [];
                  const seenLower = new Set<string>();

                  if (Array.isArray(q.matchListB) && q.matchListB.length > 0) {
                    for (const opt of q.matchListB) {
                      const txt = opt.trim();
                      if (txt && !seenLower.has(txt.toLowerCase())) {
                        seenLower.add(txt.toLowerCase());
                        listBOptions.push(txt);
                      }
                    }
                  }
                  for (const p of pairs) {
                    const txt = p.right.trim();
                    if (txt && !seenLower.has(txt.toLowerCase())) {
                      seenLower.add(txt.toLowerCase());
                      listBOptions.push(txt);
                    }
                  }
                  for (const d of distractors) {
                    const txt = d.trim();
                    if (txt && !seenLower.has(txt.toLowerCase())) {
                      seenLower.add(txt.toLowerCase());
                      listBOptions.push(txt);
                    }
                  }

                  const isMatchingBlank = pairs.every((p) => !p.left.trim() && !p.right.trim()) && listBOptions.length === 0;
                  const isMatchPasteVisible =
                    matchPasteOpenByQId[q.id] !== undefined ? matchPasteOpenByQId[q.id] : isMatchingBlank;

                  const syncMatchingWithListB = (
                    nextPairs: NoteQuizMatchPair[],
                    orderedListB: string[]
                  ) => {
                    const cleanListB = orderedListB.map((s) => s.trim()).filter(Boolean).slice(0, 16);
                    const usedRights = new Set(
                      nextPairs.map((p) => p.right.trim().toLowerCase()).filter(Boolean)
                    );
                    const nextDistractors = cleanListB.filter(
                      (opt) => !usedRights.has(opt.toLowerCase())
                    );
                    updateQuestion(qIndex, (prev) => ({
                      ...prev,
                      matchPairs: nextPairs,
                      matchListB: cleanListB,
                      matchDistractors: nextDistractors,
                      awaitingAnswerKey: nextPairs.some((p) => !p.left.trim() || !p.right.trim()),
                    }));
                  };

                  const applyMatchingPaste = (leftRaw: string, rightRaw: string, collapseAfter = true) => {
                    const parsed = parseVerticalMatchingPaste(leftRaw, rightRaw);
                    if (parsed.pairs.length === 0 && parsed.listB.length === 0) return;
                    const nowStamp = Date.now();
                    const prevListBSet = new Set(parsed.listB.map((s) => s.toLowerCase()));
                    const nextPairs: NoteQuizMatchPair[] =
                      parsed.pairs.length > 0
                        ? parsed.pairs.map((p, idx) => {
                            const existingRight = pairs[idx]?.right?.trim() || '';
                            const preservedRight =
                              p.right ||
                              (existingRight && prevListBSet.has(existingRight.toLowerCase())
                                ? existingRight
                                : '');
                            return {
                              id: pairs[idx]?.id || `p_${nowStamp}_${idx + 1}`,
                              left: p.left,
                              right: preservedRight,
                            };
                          })
                        : pairs;
                    syncMatchingWithListB(nextPairs, parsed.listB);
                    if (collapseAfter && parsed.pairs.length > 0 && parsed.listB.length > 0) {
                      setMatchPasteOpenByQId((prev) => ({ ...prev, [q.id]: false }));
                    }
                  };

                  return (
                    <div className="space-y-2.5 rounded-lg border border-slate-300 bg-white p-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#0E2640]/15 bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-semibold text-[#0E2640]">
                        <span>
                          {tr(
                            'Bandika LIST A (i, ii, iii...) na LIST B (A, B, C...) wima, kisha chagua herufi ya jibu sahihi kwenye jedwali chini.',
                            'Paste LIST A (i, ii, iii...) and LIST B (A, B, C...) vertically, then pick each correct letter in the answer grid below.'
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setMatchPasteOpenByQId((prev) => ({ ...prev, [q.id]: !isMatchPasteVisible }))
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[#0E2640]/30 bg-white px-2 py-1 text-[11px] font-bold text-[#0E2640] hover:bg-slate-100"
                        >
                          <ClipboardList className="h-3 w-3 text-[#075E54]" />
                          <span>
                            {isMatchPasteVisible
                              ? tr('Funga Kisanduku cha Kupest', 'Hide Paste Boxes')
                              : tr('Bandika List A & List B Wima', 'Paste List A & B Vertically')}
                          </span>
                        </button>
                      </div>

                      {isMatchPasteVisible && (
                        <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50/50 p-2.5">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[10px] font-extrabold text-[#0E2640] uppercase">
                                {tr('Bandika LIST A (i, ii, iii... wima)', 'Paste LIST A (i, ii, iii... vertically)')}
                              </label>
                              <textarea
                                rows={4}
                                value={matchPasteLeftByQId[q.id] || ''}
                                onChange={(e) =>
                                  setMatchPasteLeftByQId((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                onPaste={(e) => {
                                  const pasted = e.clipboardData?.getData('text') || '';
                                  if (!pasted.trim()) return;
                                  const items = parseVerticalListItems(pasted, 'left');
                                  if (items.length >= 2) {
                                    e.preventDefault();
                                    setMatchPasteLeftByQId((prev) => ({ ...prev, [q.id]: pasted }));
                                    applyMatchingPaste(pasted, matchPasteRightByQId[q.id] || '', false);
                                  }
                                }}
                                placeholder={'i. Proton\nii. Stores charge\niii. Conductor'}
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54]"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[10px] font-extrabold text-[#0E2640] uppercase">
                                {tr('Bandika LIST B (A, B, C, D... wima)', 'Paste LIST B (A, B, C, D... vertically)')}
                              </label>
                              <textarea
                                rows={4}
                                value={matchPasteRightByQId[q.id] || ''}
                                onChange={(e) =>
                                  setMatchPasteRightByQId((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                onPaste={(e) => {
                                  const pasted = e.clipboardData?.getData('text') || '';
                                  if (!pasted.trim()) return;
                                  const items = parseVerticalListItems(pasted, 'right');
                                  if (items.length >= 2) {
                                    e.preventDefault();
                                    setMatchPasteRightByQId((prev) => ({ ...prev, [q.id]: pasted }));
                                    applyMatchingPaste(matchPasteLeftByQId[q.id] || '', pasted, false);
                                  }
                                }}
                                placeholder={'A. Capacitor\nB. A positive charge\nC. Gold-leaf electroscope\nD. Oppose current'}
                                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54]"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                applyMatchingPaste(
                                  matchPasteLeftByQId[q.id] || '',
                                  matchPasteRightByQId[q.id] || '',
                                  true
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-[#075E54] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#064E46]"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>{tr('Panga Jedwali Wima (List A & B)', 'Arrange Table Vertically (List A & B)')}</span>
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Direct List A Rows + Matched Letter/Answer Picker */}
                      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                        {/* Column 1: LIST A (i, ii, iii...) */}
                        <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                            <span className="text-[10px] font-extrabold tracking-wider text-[#0E2640] uppercase">
                              {tr('LIST A (i, ii, iii...)', 'LIST A (i, ii, iii...)')}
                            </span>
                            {pairs.length < 10 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(qIndex, (prev) => ({
                                    ...prev,
                                    matchPairs: [
                                      ...(prev.matchPairs || []),
                                      { id: `p_${Date.now()}_${(prev.matchPairs || []).length + 1}`, left: '', right: '' },
                                    ],
                                  }))
                                }
                                className="inline-flex items-center gap-1 rounded border border-[#0E2640]/30 bg-white px-2 py-0.5 text-[10px] font-bold text-[#0E2640] hover:bg-slate-100"
                              >
                                <Plus className="h-3 w-3" />
                                <span>{tr('Ongeza i/ii', 'Add Item')}</span>
                              </button>
                            )}
                          </div>

                          {pairs.map((pair, pIdx) => {
                            const matchedOptIdx = listBOptions.findIndex(
                              (opt) => opt.toLowerCase() === pair.right.trim().toLowerCase()
                            );
                            return (
                              <div key={pair.id} className="flex items-center gap-1.5">
                                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded bg-[#0E2640]/10 font-serif text-xs font-extrabold text-[#0E2640]">
                                  {ROMAN_NUMERALS[pIdx] || `${pIdx + 1}`}.
                                </span>
                                <input
                                  type="text"
                                  value={pair.left}
                                  onChange={(e) =>
                                    updateQuestion(qIndex, (prev) => {
                                      const nextPairs: NoteQuizMatchPair[] = (prev.matchPairs || []).map((p, idx) =>
                                        idx === pIdx ? { ...p, left: e.target.value } : p
                                      );
                                      return {
                                        ...prev,
                                        matchPairs: nextPairs,
                                        awaitingAnswerKey: nextPairs.some((p) => !p.left.trim() || !p.right.trim()),
                                      };
                                    })
                                  }
                                  placeholder={tr(`(${ROMAN_NUMERALS[pIdx] || pIdx + 1}) Swali / Kipengele`, `(${ROMAN_NUMERALS[pIdx] || pIdx + 1}) List A Item`)}
                                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-[#075E54]"
                                />
                                {listBOptions.length > 0 ? (
                                  <select
                                    value={matchedOptIdx >= 0 ? String(matchedOptIdx) : ''}
                                    onChange={(e) => {
                                      const chosenIdx = e.target.value === '' ? -1 : Number(e.target.value);
                                      const chosenText = chosenIdx >= 0 ? listBOptions[chosenIdx] || '' : '';
                                      const nextPairs = pairs.map((p, idx) =>
                                        idx === pIdx ? { ...p, right: chosenText } : p
                                      );
                                      syncMatchingWithListB(nextPairs, listBOptions);
                                    }}
                                    title={tr('Chagua herufi ya jibu sahihi (A, B, C...)', 'Pick correct List B letter')}
                                    className={`w-20 shrink-0 rounded-lg border px-1.5 py-1 font-mono text-xs font-extrabold outline-none ${
                                      matchedOptIdx >= 0
                                        ? 'border-[#075E54] bg-emerald-50 text-[#075E54]'
                                        : 'border-amber-400 bg-amber-50 text-amber-900'
                                    }`}
                                  >
                                    <option value="">{tr('Jibu?', 'Key?')}</option>
                                    {listBOptions.map((_, oIdx) => (
                                      <option key={oIdx} value={String(oIdx)}>
                                        → {String.fromCharCode(65 + oIdx)}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    value={pair.right}
                                    onChange={(e) => {
                                      const nextPairs = pairs.map((p, idx) =>
                                        idx === pIdx ? { ...p, right: e.target.value } : p
                                      );
                                      updateQuestion(qIndex, (prev) => ({
                                        ...prev,
                                        matchPairs: nextPairs,
                                        awaitingAnswerKey: nextPairs.some((p) => !p.left.trim() || !p.right.trim()),
                                      }));
                                    }}
                                    placeholder={tr('Jibu sahihi', 'Match answer')}
                                    className="w-32 shrink-0 rounded-lg border border-emerald-300 bg-emerald-50/40 px-2 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
                                  />
                                )}
                                {pairs.length > 2 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextPairs = pairs.filter((_, idx) => idx !== pIdx);
                                      syncMatchingWithListB(nextPairs, listBOptions);
                                    }}
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600"
                                    title={tr('Ondoa kipengele', 'Remove item')}
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Column 2: LIST B (A, B, C, D... Ordered Options Pool) */}
                        <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2">
                          <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                            <span className="text-[10px] font-extrabold tracking-wider text-[#0E2640] uppercase">
                              {tr('LIST B (A, B, C, D...)', 'LIST B (A, B, C, D...)')}
                            </span>
                            {listBOptions.length < 16 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextList = [...listBOptions, ''];
                                  updateQuestion(qIndex, (prev) => ({
                                    ...prev,
                                    matchListB: nextList,
                                  }));
                                }}
                                className="inline-flex items-center gap-1 rounded border border-[#075E54]/40 bg-white px-2 py-0.5 text-[10px] font-bold text-[#075E54] hover:bg-emerald-50"
                              >
                                <Plus className="h-3 w-3" />
                                <span>{tr('Ongeza A/B/C', 'Add B Option')}</span>
                              </button>
                            )}
                          </div>

                          {(q.matchListB && q.matchListB.length > 0 ? q.matchListB : listBOptions).length === 0 ? (
                            <p className="py-2 text-[11px] text-slate-500 italic">
                              {tr(
                                'Bandika LIST B hapo juu au bonyeza "+ Ongeza A/B/C" kuweka machaguo.',
                                'Paste LIST B above or click "+ Add B Option" to add choices.'
                              )}
                            </p>
                          ) : (
                            (q.matchListB && q.matchListB.length > 0 ? q.matchListB : listBOptions).map((bText, bIdx) => {
                              const currentPool = q.matchListB && q.matchListB.length > 0 ? q.matchListB : listBOptions;
                              const letter = String.fromCharCode(65 + bIdx);
                              return (
                                <div key={bIdx} className="flex items-center gap-1.5">
                                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded bg-emerald-100 font-serif text-xs font-extrabold text-[#075E54]">
                                    {letter}.
                                  </span>
                                  <input
                                    type="text"
                                    value={bText}
                                    onChange={(e) => {
                                      const nextVal = e.target.value;
                                      const oldVal = bText;
                                      const nextPool = currentPool.map((item, idx) =>
                                        idx === bIdx ? nextVal : item
                                      );
                                      const nextPairs = pairs.map((p) =>
                                        oldVal.trim() && p.right.trim().toLowerCase() === oldVal.trim().toLowerCase()
                                          ? { ...p, right: nextVal }
                                          : p
                                      );
                                      const usedSet = new Set(
                                        nextPairs.map((p) => p.right.trim().toLowerCase()).filter(Boolean)
                                      );
                                      updateQuestion(qIndex, (prev) => ({
                                        ...prev,
                                        matchPairs: nextPairs,
                                        matchListB: nextPool,
                                        matchDistractors: nextPool
                                          .map((s) => s.trim())
                                          .filter((s) => Boolean(s) && !usedSet.has(s.toLowerCase())),
                                      }));
                                    }}
                                    placeholder={tr(`Chaguo ${letter}`, `List B ${letter}`)}
                                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 outline-none focus:border-[#075E54]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const nextPool = currentPool.filter((_, idx) => idx !== bIdx);
                                      const nextPairs = pairs.map((p) =>
                                        bText.trim() && p.right.trim().toLowerCase() === bText.trim().toLowerCase()
                                          ? { ...p, right: '' }
                                          : p
                                      );
                                      syncMatchingWithListB(nextPairs, nextPool);
                                    }}
                                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600"
                                    title={tr('Ondoa chaguo', 'Remove option')}
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>

                      {/* Interactive NECTA Exam Preview + Clickable Answer Key Matrix (LIST A: i ii iii | LIST B: B A E...) */}
                      {(pairs.some((p) => p.left.trim()) || listBOptions.length > 0) && (
                        <div className="space-y-2 rounded-lg border border-slate-300 bg-slate-50/80 p-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10px] font-black tracking-wider text-[#0E2640] uppercase">
                              {tr('Jedwali la Mtihani & Weka Majibu Sahihi (NECTA Matrix)', 'NECTA Exam Table & Interactive Answer Key')}
                            </span>
                            <span className="text-[10px] font-bold text-[#075E54]">
                              {tr('Gusa kisanduku chini ya i, ii, iii kuchagua herufi A, B, C...', 'Tap boxes under i, ii, iii to set correct letter')}
                            </span>
                          </div>
                          <div className="overflow-x-auto border-2 border-slate-800 bg-white">
                            <table className="w-full border-collapse text-left text-[11px]">
                              <thead>
                                <tr className="border-b-2 border-slate-800 bg-slate-100 font-serif font-bold text-slate-900">
                                  <th className="w-1/2 border-r-2 border-slate-800 px-2.5 py-1.5 uppercase">LIST A</th>
                                  <th className="w-1/2 px-2.5 py-1.5 uppercase">LIST B</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr>
                                  <td className="w-1/2 border-r-2 border-slate-800 px-2.5 py-2 align-top">
                                    <div className="space-y-1">
                                      {pairs.map((p, idx) => (
                                        <div key={p.id} className="flex items-start gap-2 text-slate-900">
                                          <span className="min-w-[22px] font-serif font-bold">
                                            {ROMAN_NUMERALS[idx] || idx + 1}.
                                          </span>
                                          <span>{p.left.trim() || '—'}</span>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                  <td className="w-1/2 px-2.5 py-2 align-top">
                                    <div className="space-y-1">
                                      {listBOptions.length > 0 ? (
                                        listBOptions.map((opt, cIdx) => (
                                          <div key={cIdx} className="flex items-start gap-2 text-slate-900">
                                            <span className="min-w-[20px] font-serif font-bold">
                                              {String.fromCharCode(65 + cIdx)}.
                                            </span>
                                            <span>{opt}</span>
                                          </div>
                                        ))
                                      ) : (
                                        <span className="text-slate-400 italic">
                                          {tr('Weka machaguo ya List B hapo juu...', 'Add List B options above...')}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              </tbody>
                            </table>
                          </div>

                          {/* Classic Horizontal NECTA Answer Key Matrix — Directly Selectable */}
                          {listBOptions.length > 0 && (
                            <div className="overflow-x-auto border-2 border-slate-800 bg-white">
                              <table className="w-full min-w-[320px] border-collapse text-center text-[11px]">
                                <tbody>
                                  <tr className="border-b-2 border-slate-800 bg-slate-100 font-serif font-bold text-slate-900">
                                    <th className="w-20 border-r-2 border-slate-800 px-2 py-1.5 text-left uppercase">LIST A</th>
                                    {pairs.map((p, idx) => (
                                      <th key={p.id} className="min-w-[46px] border-r border-slate-800 px-2 py-1.5 font-serif last:border-r-0">
                                        {ROMAN_NUMERALS[idx] || idx + 1}
                                      </th>
                                    ))}
                                  </tr>
                                  <tr className="font-mono font-extrabold text-[#075E54]">
                                    <th className="w-20 border-r-2 border-slate-800 bg-slate-50 px-2 py-1.5 text-left font-serif text-slate-900 uppercase">LIST B</th>
                                    {pairs.map((p, pIdx) => {
                                      const bIdx = listBOptions.findIndex(
                                        (o) => o.toLowerCase() === p.right.trim().toLowerCase()
                                      );
                                      const letter = bIdx >= 0 ? String.fromCharCode(65 + bIdx) : '';
                                      return (
                                        <td
                                          key={p.id}
                                          className={`relative border-r border-slate-800 p-0 last:border-r-0 ${
                                            letter ? 'bg-emerald-50/75 text-[#075E54]' : 'bg-amber-50/60 text-amber-800'
                                          }`}
                                        >
                                          <div
                                            aria-hidden="true"
                                            className="flex min-h-[34px] items-center justify-center px-2 py-1 font-mono text-xs font-black"
                                          >
                                            {letter || '—'}
                                          </div>
                                          <select
                                            aria-label={`${tr('Weka herufi sahihi ya', 'Set correct letter for')} ${ROMAN_NUMERALS[pIdx] || pIdx + 1}`}
                                            value={bIdx >= 0 ? String(bIdx) : ''}
                                            onChange={(e) => {
                                              const chosenIdx = e.target.value === '' ? -1 : Number(e.target.value);
                                              const chosenText = chosenIdx >= 0 ? listBOptions[chosenIdx] || '' : '';
                                              const nextPairs = pairs.map((item, idx) =>
                                                idx === pIdx ? { ...item, right: chosenText } : item
                                              );
                                              syncMatchingWithListB(nextPairs, listBOptions);
                                            }}
                                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                          >
                                            <option value="">{tr('— Chagua —', '— Pick —')}</option>
                                            {listBOptions.map((opt, optIdx) => (
                                              <option key={optIdx} value={String(optIdx)}>
                                                {String.fromCharCode(65 + optIdx)}. {opt}
                                              </option>
                                            ))}
                                          </select>
                                        </td>
                                      );
                                    })}
                                  </tr>
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            ))}
          </div>

          {/* Add Question Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => handleAddQuestion('multiple_choice')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0E2640] bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-[#0E2640] hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tr('+ Multiple Choice', '+ Multiple Choice')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddQuestion('short_answer')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#075E54] bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-[#075E54] hover:bg-emerald-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tr('+ Swali la Kujieleza', '+ Short Answer')}</span>
            </button>
            <button
              type="button"
              onClick={() => handleAddQuestion('matching')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-600 bg-white px-2.5 py-1.5 text-[11px] font-extrabold text-amber-800 hover:bg-amber-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{tr('+ Matching Items', '+ Matching Items')}</span>
            </button>
          </div>

          {/* Bottom Placement Confirmation Bar (choose start, middle, end, or cursor after composing) */}
          <div className="rounded-xl border border-[#0E2640]/20 bg-slate-50 p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-extrabold text-[#0E2640]">
                  {tr(
                    'Baada ya kumaliza kutunga maswali, yaweke wapi katika kipindi?',
                    'After composing questions, where should they appear in this lesson?'
                  )}
                </p>
                <p className="text-[11px] text-slate-500">
                  {hasInlineMarkerInBody
                    ? tr(
                        `Kituo hiki kipo ndani ya maandishi ([[QUIZ:${activeCheckpoint.id}]]). Chagua chini ili kuhamisha.`,
                        `Currently placed inline ([[QUIZ:${activeCheckpoint.id}]]). Choose below to relocate.`
                      )
                    : tr(
                        'Chagua Mwanzoni, Katikati, au Mwishoni mwa kipindi hiki.',
                        'Select Start, Middle, or End of this lesson session.'
                      )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: 'start' as NoteQuizPlacement, sw: 'Mwanzoni', en: 'Start' },
                    { key: 'middle' as NoteQuizPlacement, sw: 'Katikati', en: 'Middle' },
                    { key: 'end' as NoteQuizPlacement, sw: 'Mwishoni', en: 'End' },
                  ] as const
                ).map((opt) => {
                  const isActive = !hasInlineMarkerInBody && activeCheckpoint.placement === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        if (hasInlineMarkerInBody) {
                          onClearInlineMarker?.(activeCheckpoint.id);
                        }
                        updateActiveCheckpoint((chk) => ({ ...chk, placement: opt.key }), true);
                      }}
                      className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-3 py-1 text-xs font-extrabold transition-colors ${
                        isActive
                          ? 'border-[#075E54] bg-[#075E54] text-white shadow-2xs'
                          : 'border-slate-300 bg-white text-[#0E2640] hover:border-[#075E54]'
                      }`}
                    >
                      {isActive && <CheckCircle2 className="h-3.5 w-3.5" />}
                      <span>{tr(opt.sw, opt.en)}</span>
                    </button>
                  );
                })}
                {onInsertCheckpointAtCursor && (
                  <button
                    type="button"
                    onClick={() => {
                      if (hasInlineMarkerInBody) {
                        onClearInlineMarker?.(activeCheckpoint.id);
                      } else {
                        onInsertCheckpointAtCursor(activeCheckpoint.id);
                      }
                    }}
                    title={
                      hasInlineMarkerInBody
                        ? tr(
                            'Bofya kuondoa ndani ya aya au chagua Mwanzoni / Katikati / Mwishoni',
                            'Click to remove inline marker or choose Start / Middle / End'
                          )
                        : tr('Weka maswali ndani ya aya kwenye nafasi ya kishale', 'Insert quiz inline at cursor')
                    }
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg border px-3 py-1 text-xs font-extrabold transition-colors ${
                      hasInlineMarkerInBody
                        ? 'border-[#0E2640] bg-[#0E2640] text-[#25D366]'
                        : 'border-slate-300 bg-white text-[#0E2640] hover:border-[#0E2640]'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>
                      {hasInlineMarkerInBody
                        ? tr('Ndani ya Aya ✓', 'Inline ✓')
                        : tr('Katikati ya Aya', 'Insert at Cursor')}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
