import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ClipboardList,
  ImagePlus,
  Loader2,
  Lock,
  Plus,
  ScanSearch,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { uploadImageToCloudinary } from '../../services/cloudinaryService';
import {
  MchartNote,
  NoteQuizConfig,
  NoteQuizCooldownKey,
  NoteQuizMatchPair,
  NoteQuizPlacement,
  NoteQuizQuestion,
  NoteQuizQuestionType,
} from '../../types';
import { QUIZ_COOLDOWN_OPTIONS } from '../../utils/noteQuizEngine';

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
}

export function createEmptyQuizConfig(): NoteQuizConfig {
  return {
    enabled: true,
    title: '',
    placement: 'start',
    passMarks: 10,
    revealAnswerOnWrong: false,
    carryCooldownKey: '1h',
    maxAttemptsBeforeCarry: 6,
    questions: [
      {
        id: `q_${Date.now()}`,
        type: 'multiple_choice',
        prompt: '',
        marks: 10,
        options: ['', ''],
        correctOptionIndex: 0,
      },
    ],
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
}) => {
  const { tr } = useLanguage();
  const [uploadingQId, setUploadingQId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingUploadQIdRef = useRef<string | null>(null);

  const quiz = value;
  const totalMarks = (quiz?.questions || []).reduce((sum, q) => sum + (Number(q.marks) || 0), 0);

  const selectablePrereqs = availableNotes.filter((n) => n.id !== currentNoteId);

  const handleToggleEnabled = () => {
    if (!quiz) {
      onChange(createEmptyQuizConfig());
      return;
    }
    onChange({
      ...quiz,
      enabled: !quiz.enabled,
    });
  };

  const updateQuizField = <K extends keyof NoteQuizConfig>(key: K, fieldVal: NoteQuizConfig[K]) => {
    const base = quiz || createEmptyQuizConfig();
    onChange({
      ...base,
      [key]: fieldVal,
    });
  };

  const updateQuestion = (index: number, updater: (q: NoteQuizQuestion) => NoteQuizQuestion) => {
    if (!quiz) return;
    const nextQuestions = quiz.questions.map((q, idx) => (idx === index ? updater(q) : q));
    onChange({
      ...quiz,
      questions: nextQuestions,
    });
  };

  const handleAddQuestion = (type: NoteQuizQuestionType) => {
    const base = quiz || createEmptyQuizConfig();
    const nextQuestions = [...base.questions, makeQuestionTemplate(type)];
    const nextTotal = nextQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    onChange({
      ...base,
      enabled: true,
      questions: nextQuestions,
      passMarks: base.passMarks > nextTotal ? nextTotal : base.passMarks || Math.ceil(nextTotal * 0.5),
    });
  };

  const handleRemoveQuestion = (index: number) => {
    if (!quiz) return;
    const nextQuestions = quiz.questions.filter((_, idx) => idx !== index);
    onChange({
      ...quiz,
      enabled: nextQuestions.length > 0 ? quiz.enabled : false,
      questions: nextQuestions,
    });
  };

  const handleMoveQuestion = (index: number, dir: -1 | 1) => {
    if (!quiz) return;
    const target = index + dir;
    if (target < 0 || target >= quiz.questions.length) return;
    const next = [...quiz.questions];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onChange({ ...quiz, questions: next });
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
    if (!file || !targetQId || !quiz) return;
    setUploadingQId(targetQId);
    setUploadError(null);
    try {
      const url = await uploadImageToCloudinary(file);
      const qIdx = quiz.questions.findIndex((q) => q.id === targetQId);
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

      {quiz?.enabled && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-2.5 sm:p-3">
          {/* Quiz Configuration Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                {tr('Kichwa cha Maswali (Hiari)', 'Quiz Title (Optional)')}
              </label>
              <input
                type="text"
                value={quiz.title || ''}
                onChange={(e) => updateQuizField('title', e.target.value)}
                placeholder={tr('Mfano: Jaribio la Kwanza — Level 1', 'e.g. Level 1 Checkpoint Quiz')}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                {tr('Mahali pa Kuweka Maswali', 'Quiz Placement in Slide')}
              </label>
              <select
                value={quiz.placement}
                onChange={(e) => updateQuizField('placement', e.target.value as NoteQuizPlacement)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#075E54] focus:bg-white"
              >
                <option value="start">
                  {tr('Mwanzoni kabisa (ajibu kabla ya kusoma notes)', 'Start (gate before reading body)')}
                </option>
                <option value="middle">
                  {tr('Katikati ya notes (ajibu ili kuendelea sehemu ya 2)', 'Middle (gate midway through notes)')}
                </option>
                <option value="end">
                  {tr('Mwishoni (baada ya kumaliza kusoma notes)', 'End (assessment after reading)')}
                </option>
              </select>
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
                value={quiz.passMarks}
                onChange={(e) => updateQuizField('passMarks', Math.max(0, Number(e.target.value || 0)))}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs font-bold text-slate-900 tabular-nums outline-none focus:border-[#075E54] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-700">
                {tr('Muda wa Carry (Akikosea swali mara 6)', 'Carry Cooldown (After 6 wrong attempts)')}
              </label>
              <select
                value={quiz.carryCooldownKey}
                onChange={(e) =>
                  updateQuizField('carryCooldownKey', e.target.value as NoteQuizCooldownKey)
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
                {quiz.revealAnswerOnWrong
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
                checked={quiz.revealAnswerOnWrong}
                onChange={(e) => updateQuizField('revealAnswerOnWrong', e.target.checked)}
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

          {/* Questions List */}
          <div className="space-y-3">
            {quiz.questions.map((q, qIndex) => (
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
                      <option value="matching">{tr('Matching Items (Oanisha)', 'Matching Items')}</option>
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
                      disabled={qIndex === quiz.questions.length - 1}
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

                {/* Matching Items Editor */}
                {q.type === 'matching' && (
                  <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="text-[11px] font-bold text-slate-700">
                      {tr('Jozi za Kuoanisha (Kushoto ↔ Kulia Sahihi):', 'Matching Pairs (Left ↔ Correct Right):')}
                    </div>
                    {(q.matchPairs || []).map((pair, pIdx) => (
                      <div key={pair.id} className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_1fr_auto]">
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
                          placeholder={tr(`Kipengele A${pIdx + 1}`, `Item A${pIdx + 1}`)}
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
                          placeholder={tr(`Jibu B${pIdx + 1}`, `Match B${pIdx + 1}`)}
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
                            className="rounded border border-slate-200 px-2 text-slate-500 hover:text-red-600"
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
