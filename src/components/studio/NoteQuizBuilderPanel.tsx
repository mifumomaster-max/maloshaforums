import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  ScanSearch,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { uploadImageToCloudinary } from '../../services/cloudinaryService';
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

interface NoteQuizBuilderPanelProps {
  value: NoteQuizConfig | null;
  onChange: (next: NoteQuizConfig | null) => void;
  prerequisiteNoteId: string;
  onChangePrerequisiteNoteId: (noteId: string) => void;
  availableNotes: MchartNote[];
  currentNoteId?: string | null;
  compact?: boolean;
  onDetectQuestionsFromText?: () => void;
  hasRawText?: boolean;
  noteBody?: string;
  activeCheckpointId?: string | null;
  onSelectCheckpointId?: (checkpointId: string) => void;
  onInsertCheckpointAtCursor?: (checkpointId: string) => void;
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
  value,
  onChange,
  prerequisiteNoteId,
  onChangePrerequisiteNoteId,
  availableNotes,
  currentNoteId,
  compact = false,
  onDetectQuestionsFromText,
  hasRawText = false,
  noteBody = '',
  activeCheckpointId,
  onSelectCheckpointId,
  onInsertCheckpointAtCursor,
}) => {
  const { tr } = useLanguage();
  const [uploadingQId, setUploadingQId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localCheckpointId, setLocalCheckpointId] = useState<string | null>(null);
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
  const hasInlineMarkerInBody = Boolean(
    activeCheckpoint &&
      noteBody &&
      new RegExp(`\\[\\[QUIZ:${activeCheckpoint.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\]\\]`, 'i').test(
        noteBody
      )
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
          : flattenedQuestions.length > 0
            ? base.enabled
            : false,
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
    const nextList = checkpoints.filter((c) => c.id !== chkId);
    commitCheckpoints(nextList);
    if (nextList[0]) {
      selectCheckpoint(nextList[0].id);
    }
  };

  const currentRole: NoteQuizAssessmentRole = quiz?.assessmentRole || 'ca_exercise';

  const handleChangeAssessmentRole = (nextRole: NoteQuizAssessmentRole) => {
    if (!quiz) return;
    const prevHeader = quiz.examPaperHeader || {};
    const shouldDefaultNecta = nextRole === 'final_exam';
    const nextHeader: NoteQuizExamPaperHeader | undefined = shouldDefaultNecta
      ? {
          isNectaStyle: true,
          institutionName:
            prevHeader.institutionName ||
            'THE UNITED REPUBLIC OF TANZANIA · MALOSHA EXAMINATIONS',
          examTitle:
            prevHeader.examTitle ||
            quiz.title ||
            'MTIHANI WA MWISHO WA MUHULA (FINAL EXAMINATION)',
          subjectCode: prevHeader.subjectCode || 'CODE: MLF-101',
          timeAllowed: prevHeader.timeAllowed || 'MUDA: SAA 2:00',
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
          {onDetectQuestionsFromText && hasRawText && (
            <button
              type="button"
              onClick={onDetectQuestionsFromText}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-950 transition-colors hover:bg-amber-100"
            >
              <ScanSearch className="h-3.5 w-3.5 text-amber-700" />
              <span>{tr('Tambua Maswali Kwenye Notes', 'Detect Questions in Text')}</span>
            </button>
          )}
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

            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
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
                {tr('Mahali pa Kuweka Kituo Hiki', 'Checkpoint Placement')}
              </label>
              {hasInlineMarkerInBody ? (
                <div className="flex min-h-[34px] items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-[#075E54]">
                  <span>
                    {tr(
                      'Ndani ya Maandishi (Kimefunga chini yake)',
                      'Inline at Exact Marker (Locks content below)'
                    )}
                  </span>
                  <span className="font-mono text-[10px] text-slate-600">
                    [[QUIZ:{activeCheckpoint.id}]]
                  </span>
                </div>
              ) : (
                <select
                  value={activeCheckpoint.placement}
                  onChange={(e) =>
                    updateActiveCheckpoint((chk) => ({
                      ...chk,
                      placement: e.target.value as NoteQuizPlacement,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#075E54] focus:bg-white"
                >
                  <option value="start">
                    {tr('Mwanzoni kabisa (ajibu kabla ya kusoma notes)', 'Start (gate before reading body)')}
                  </option>
                  <option value="middle">
                    {tr('Katikati ya notes (ajibu ili kuendelea sehemu inayofuata)', 'Middle (gate midway through notes)')}
                  </option>
                  <option value="end">
                    {tr('Mwishoni (baada ya kumaliza kusoma notes)', 'End (assessment after reading)')}
                  </option>
                </select>
              )}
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
                {q.type === 'multiple_choice' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[11px] font-bold text-slate-600">
                        {Boolean(q.awaitingAnswerKey) || (q.correctOptionIndex ?? -1) < 0
                          ? tr(
                              'Jibu sahihi halijawekwa bado — wanafunzi watakusanya machaguo yao kwanza:',
                              'No key set yet — students can submit choices now and auto-grade later:'
                            )
                          : tr('Chagua duara la jibu sahihi:', 'Select radio button for the correct option:')}
                      </div>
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
                    {(q.options || []).map((opt, optIdx) => {
                      const isPendingKey = Boolean(q.awaitingAnswerKey) || (q.correctOptionIndex ?? -1) < 0;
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
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            updateQuestion(qIndex, (prev) => {
                              const nextOpts = [...(prev.options || [])];
                              nextOpts[optIdx] = e.target.value;
                              return { ...prev, options: nextOpts };
                            })
                          }
                          placeholder={tr(`Chaguo ${optIdx + 1}`, `Option ${optIdx + 1}`)}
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
                )}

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

                {/* Matching Items Editor (NECTA List A & List B) */}
                {q.type === 'matching' && (
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-1 text-[10px] font-extrabold tracking-wider text-slate-600 uppercase">
                      <span>{tr('COLUMN A (i, ii, iii...)', 'COLUMN A (i, ii, iii...)')}</span>
                      <span>{tr('COLUMN B (Jibu Sahihi linalooana)', 'COLUMN B (Correct Match)')}</span>
                    </div>
                    {(q.matchPairs || []).map((pair, pIdx) => (
                      <div key={pair.id} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[auto_1fr_1fr_auto] items-center">
                        <span className="hidden sm:inline-flex h-7 w-7 items-center justify-center rounded bg-[#0E2640]/10 font-serif text-xs font-extrabold text-[#0E2640]">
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
                          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
                        />
                        <input
                          type="text"
                          value={pair.right}
                          onChange={(e) =>
                            updateQuestion(qIndex, (prev) => {
                              const nextPairs: NoteQuizMatchPair[] = (prev.matchPairs || []).map((p, idx) =>
                                idx === pIdx ? { ...p, right: e.target.value } : p
                              );
                              return {
                                ...prev,
                                matchPairs: nextPairs,
                                awaitingAnswerKey: nextPairs.some((p) => !p.left.trim() || !p.right.trim()),
                              };
                            })
                          }
                          placeholder={tr(`(${String.fromCharCode(65 + pIdx)}) Jibu sahihi la ${ROMAN_NUMERALS[pIdx] || pIdx + 1}`, `Correct Match B${pIdx + 1}`)}
                          className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
                        />
                        {(q.matchPairs || []).length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(qIndex, (prev) => ({
                                ...prev,
                                matchPairs: (prev.matchPairs || []).filter((_, idx) => idx !== pIdx),
                              }))
                            }
                            className="rounded border border-slate-200 px-2 py-1.5 text-slate-500 hover:text-red-600"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {(q.matchPairs || []).length < 10 && (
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
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-[11px] font-bold text-[#0E2640] hover:border-[#075E54]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>{tr('Ongeza Jozi', 'Add Pair')}</span>
                      </button>
                    )}
                  </div>
                )}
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
        </div>
      )}
    </div>
  );
};
