import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HelpCircle,
  Loader2,
  Lock,
  LogIn,
  PenLine,
  ShieldCheck,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { saveNoteQuizAttemptAndProgress } from '../../services/forumService';
import {
  MchartNote,
  NoteQuizAttemptRecord,
  NoteQuizConfig,
  NoteQuizQuestion,
} from '../../types';
import {
  QuestionEvaluationFeedback,
  StudentQuestionDraftResponse,
  extractDraftsFromAttempt,
  formatRemainingCooldown,
  getQuizCooldownLabel,
  gradeCheckpointSubmission,
  gradeQuizSubmission,
  questionHasAnswerKey,
  regradeAttemptWithUpdatedQuiz,
} from '../../utils/noteQuizEngine';

interface NoteQuizRunnerPanelProps {
  note: MchartNote;
  quiz: NoteQuizConfig;
  checkpointId?: string;
  fullQuizForScoring?: NoteQuizConfig;
  currentUser: User | null;
  currentDisplayName: string;
  attempt: NoteQuizAttemptRecord | null;
  onAttemptUpdated: (next: NoteQuizAttemptRecord) => void;
  onRequestSignIn: () => void;
  isGateBlocking?: boolean;
  prerequisiteNote?: MchartNote | null;
  prerequisitePassed?: boolean;
  onOpenPrerequisiteNote?: (noteId: string) => void;
}

interface QuizCelebrationBurst {
  id: number;
  kind: 'win' | 'miss';
  headline: string;
  subtext: string;
  solvedIds: string[];
  missedIds: string[];
}

const VictoryTrophySvg: React.FC<{ className?: string }> = ({ className = 'h-14 w-14' }) => (
  <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="quizGoldCup" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FDE047" />
        <stop offset="55%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
    </defs>
    <path
      d="M18 14H10C8.5 14 7.5 15.2 7.8 16.7C9.1 24.4 13.8 29.5 19.6 31.1"
      fill="none"
      stroke="#F59E0B"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <path
      d="M46 14H54C55.5 14 56.5 15.2 56.2 16.7C54.9 24.4 50.2 29.5 44.4 31.1"
      fill="none"
      stroke="#F59E0B"
      strokeWidth="3.5"
      strokeLinecap="round"
    />
    <path
      d="M17 11H47V25C47 34.4 40.3 41.5 32 41.5C23.7 41.5 17 34.4 17 25V11Z"
      fill="url(#quizGoldCup)"
      stroke="#FEF08A"
      strokeWidth="1.5"
    />
    <rect x="28.5" y="41.5" width="7" height="9" fill="#D97706" />
    <rect x="20" y="50" width="24" height="6" rx="2.5" fill="#0E2640" stroke="#F59E0B" strokeWidth="1.5" />
    <path
      d="M32 18L34.4 22.8L39.7 23.6L35.8 27.3L36.8 32.5L32 30L27.2 32.5L28.2 27.3L24.3 23.6L29.6 22.8L32 18Z"
      fill="#FFFFFF"
    />
  </svg>
);

export const NoteQuizRunnerPanel: React.FC<NoteQuizRunnerPanelProps> = ({
  note,
  quiz,
  checkpointId,
  fullQuizForScoring,
  currentUser,
  currentDisplayName,
  attempt,
  onAttemptUpdated,
  onRequestSignIn,
  isGateBlocking = false,
  prerequisiteNote,
  prerequisitePassed = true,
  onOpenPrerequisiteNote,
}) => {
  const { lang, tr } = useLanguage();
  const isSw = lang === 'sw';

  const [responses, setResponses] = useState<Record<string, StudentQuestionDraftResponse>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, QuestionEvaluationFeedback>>({});
  const [bannerState, setBannerState] = useState<{
    kind: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [burst, setBurst] = useState<QuizCelebrationBurst | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoRegradeSigRef = useRef<string>('');

  const totalPossibleMarks = useMemo(
    () => quiz.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
    [quiz.questions]
  );

  // Ticking 1s timer whenever any question has an active Carry lock
  const hasActiveCarry = useMemo(() => {
    const states = attempt?.questionStates || {};
    return Object.values(states).some((st) => st.carryUntilMs > nowMs);
  }, [attempt, nowMs]);

  useEffect(() => {
    if (!hasActiveCarry) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasActiveCarry]);

  // Auto-dismiss floating burst animation cleanly
  useEffect(() => {
    if (!burst) return;
    const t = window.setTimeout(() => {
      setBurst(null);
    }, 3200);
    return () => window.clearTimeout(t);
  }, [burst]);

  // Reset feedback view when switching notes or checkpoints
  useEffect(() => {
    setFeedbackMap({});
    setBannerState(null);
    setBurst(null);
    setResponses({});
    autoRegradeSigRef.current = '';
  }, [note.id, checkpointId]);

  // Hydrate previously submitted answers (including pending unkeyed drafts) when attempt loads
  useEffect(() => {
    if (!attempt || attempt.noteId !== note.id) return;
    const savedDrafts = extractDraftsFromAttempt(quiz, attempt);
    if (Object.keys(savedDrafts).length === 0) return;
    setResponses((prev) => {
      const next = { ...prev };
      let updated = false;
      for (const [qid, draft] of Object.entries(savedDrafts)) {
        if (!next[qid]) {
          next[qid] = draft;
          updated = true;
        }
      }
      return updated ? next : prev;
    });
  }, [note.id, attempt, quiz]);

  // Automatically re-grade saved answers when teacher later supplies answer keys or marks
  useEffect(() => {
    if (!currentUser || !attempt || attempt.noteId !== note.id) return;
    const effectiveFullQuiz = fullQuizForScoring || quiz;
    const { changed, gradeResult } = regradeAttemptWithUpdatedQuiz(effectiveFullQuiz, attempt);
    if (!changed) return;

    const sig = JSON.stringify({
      noteId: note.id,
      raw: gradeResult.rawAttemptMarks,
      cert: gradeResult.certifiedMarks,
      total: gradeResult.totalPossibleMarks,
      status: gradeResult.status,
      pending: gradeResult.pendingQuestionCount,
    });
    if (autoRegradeSigRef.current === sig) return;
    autoRegradeSigRef.current = sig;

    void saveNoteQuizAttemptAndProgress({
      note,
      user: currentUser,
      userName: currentDisplayName || currentUser.displayName || 'Mwanafunzi',
      status: gradeResult.status,
      rawAttemptMarks: gradeResult.rawAttemptMarks,
      certifiedMarks: gradeResult.certifiedMarks,
      totalPossibleMarks: gradeResult.totalPossibleMarks,
      passMarks: gradeResult.passMarks,
      unlockedMidway: gradeResult.unlockedMidway,
      unlockedBody: gradeResult.unlockedBody,
      carryUntilMs: gradeResult.carryUntilMs,
      pendingQuestionCount: gradeResult.pendingQuestionCount,
      awaitingTeacherKey: gradeResult.awaitingTeacherKey,
      questionStates: gradeResult.questionStates,
      checkpointStates: gradeResult.checkpointStates,
    })
      .then((saved) => {
        onAttemptUpdated(saved);
        setFeedbackMap(gradeResult.feedbackByQuestion);
      })
      .catch(() => {
        // Ignore silent auto-regrade error; will retry on next open/submit
      });
  }, [note, quiz, fullQuizForScoring, attempt, currentUser, currentDisplayName, onAttemptUpdated]);

  // Deterministic right-hand options per matching question
  const matchingChoicesByQuestion = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const q of quiz.questions) {
      if (q.type === 'matching' && q.matchPairs?.length) {
        const rights = q.matchPairs.map((p) => p.right.trim()).filter(Boolean);
        map[q.id] = [...rights].sort((a, b) => a.localeCompare(b));
      }
    }
    return map;
  }, [quiz.questions]);

  const solvedCount = useMemo(() => {
    return quiz.questions.filter(
      (q) =>
        Boolean(attempt?.questionStates?.[q.id]?.answeredCorrectly) ||
        Boolean(feedbackMap[q.id]?.isCorrect)
    ).length;
  }, [quiz.questions, attempt, feedbackMap]);

  // Organize questions into National Exam Sections while preserving continuous 1..N numbering
  const examSections = useMemo(() => {
    const numbered = quiz.questions.map((q, idx) => ({ q, num: idx + 1 }));
    const mcItems = numbered.filter((item) => item.q.type === 'multiple_choice');
    const shortItems = numbered.filter((item) => item.q.type === 'short_answer');
    const matchItems = numbered.filter((item) => item.q.type === 'matching');

    const sections: Array<{
      letter: string;
      kind: 'multiple_choice' | 'short_answer' | 'matching';
      items: Array<{ q: NoteQuizQuestion; num: number }>;
      totalMarks: number;
    }> = [];

    let letterCode = 65; // 'A'
    if (mcItems.length > 0) {
      sections.push({
        letter: String.fromCharCode(letterCode++),
        kind: 'multiple_choice',
        items: mcItems,
        totalMarks: mcItems.reduce((s, it) => s + (Number(it.q.marks) || 0), 0),
      });
    }
    if (shortItems.length > 0) {
      sections.push({
        letter: String.fromCharCode(letterCode++),
        kind: 'short_answer',
        items: shortItems,
        totalMarks: shortItems.reduce((s, it) => s + (Number(it.q.marks) || 0), 0),
      });
    }
    if (matchItems.length > 0) {
      sections.push({
        letter: String.fromCharCode(letterCode++),
        kind: 'matching',
        items: matchItems,
        totalMarks: matchItems.reduce((s, it) => s + (Number(it.q.marks) || 0), 0),
      });
    }
    return sections;
  }, [quiz.questions]);

  const setQuestionResponse = (
    questionId: string,
    patch: Partial<StudentQuestionDraftResponse>
  ) => {
    setResponses((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || {}),
        ...patch,
      },
    }));
  };

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequestSignIn();
      return;
    }

    const currentMs = Date.now();
    setNowMs(currentMs);
    const effectiveFullQuiz = fullQuizForScoring || quiz;
    const graded = checkpointId
      ? gradeCheckpointSubmission(effectiveFullQuiz, checkpointId, attempt, responses, currentMs)
      : gradeQuizSubmission(quiz, attempt, responses, currentMs);

    const solvedIds: string[] = [];
    const missedIds: string[] = [];
    for (const [qid, fb] of Object.entries(graded.feedbackByQuestion)) {
      if (!fb.attemptedNow || fb.pendingGrading) continue;
      if (fb.isCorrect) solvedIds.push(qid);
      else missedIds.push(qid);
    }

    setFeedbackMap(graded.feedbackByQuestion);
    setSubmitting(true);
    try {
      const saved = await saveNoteQuizAttemptAndProgress({
        note,
        user: currentUser,
        userName: currentDisplayName || currentUser.displayName || 'Mwanafunzi',
        status: graded.status,
        rawAttemptMarks: graded.rawAttemptMarks,
        certifiedMarks: graded.certifiedMarks,
        totalPossibleMarks: graded.totalPossibleMarks,
        passMarks: graded.passMarks,
        unlockedMidway: graded.unlockedMidway,
        unlockedBody: graded.unlockedBody,
        carryUntilMs: graded.carryUntilMs,
        pendingQuestionCount: graded.pendingQuestionCount,
        awaitingTeacherKey: graded.awaitingTeacherKey,
        questionStates: graded.questionStates,
        checkpointStates: graded.checkpointStates,
      });
      onAttemptUpdated(saved);

      const thisChkState = checkpointId ? graded.checkpointStates?.[checkpointId] : undefined;
      const checkpointJustPassed = thisChkState ? thisChkState.status === 'passed' : graded.passed;
      const displayRaw = thisChkState ? thisChkState.rawAttemptMarks : graded.rawAttemptMarks;
      const displayTotal = thisChkState ? thisChkState.totalPossibleMarks : graded.totalPossibleMarks;
      const displayCert = thisChkState ? thisChkState.certifiedMarks : graded.certifiedMarks;

      if (checkpointJustPassed) {
        setBurst({
          id: Date.now(),
          kind: 'win',
          headline: tr('USHINDI MKUBWA! HONGERA!', 'VICTORY! WELL DONE!'),
          subtext: tr(
            `Umefaulu kituo hiki kwa alama ${displayRaw}/${displayTotal}!`,
            `You passed this section with ${displayRaw}/${displayTotal} marks!`
          ),
          solvedIds,
          missedIds,
        });
        setBannerState({
          kind: 'success',
          text: tr(
            `Hongera sana! Umefaulu kwa alama ${displayRaw}/${displayTotal} (Alama Rasmi za Cheti: ${displayCert}). Maudhui yanayofuata sasa yamefunguliwa!`,
            `Congratulations! You passed with ${displayRaw}/${displayTotal} (Official Certified Marks: ${displayCert}). Next content is now unlocked!`
          ),
        });
      } else if (
        graded.collectedPendingNowCount > 0 &&
        missedIds.length === 0 &&
        !graded.newlyTriggeredCarry
      ) {
        setBurst({
          id: Date.now(),
          kind: 'win',
          headline: tr('MAJIBU YAMEKUSANYWA!', 'ANSWERS COLLECTED!'),
          subtext: tr(
            'Majibu yako yamehifadhiwa! Mwalimu akiweka jibu sahihi & alama, mfumo utasahihisha moja kwa moja.',
            'Your answers are saved! Once the teacher adds keys & marks, the system auto-grades them.'
          ),
          solvedIds,
          missedIds,
        });
        setBannerState({
          kind: 'info',
          text: tr(
            `Majibu yako (${graded.collectedPendingNowCount}) yamekusanywa kikamilifu! Maswali ambayo hayajawekewa jibu sahihi na mwalimu yatasahihishwa na kupatiwa alama moja kwa moja siku akijaza majibu.`,
            `Your answers (${graded.collectedPendingNowCount}) were collected! Questions without answer keys yet will be automatically graded as soon as the teacher sets the keys & marks.`
          ),
        });
      } else if (solvedIds.length > 0 && missedIds.length === 0) {
        setBurst({
          id: Date.now(),
          kind: 'win',
          headline: tr('SAFI SANA! UMEPATIA!', 'GREAT JOB! CORRECT!'),
          subtext: tr(
            `Umepata majibu sahihi ${solvedIds.length}! Endelea kukamilisha maswali yaliyobaki.`,
            `You nailed ${solvedIds.length} question(s)! Finish the remaining ones.`
          ),
          solvedIds,
          missedIds,
        });
        setBannerState({
          kind: 'info',
          text: tr(
            `Umepata alama ${graded.rawAttemptMarks}/${graded.totalPossibleMarks}. Kamilisha maswali yaliyosalia kufikia Pass Mark (${graded.passMarks}).`,
            `Scored ${graded.rawAttemptMarks}/${graded.totalPossibleMarks}. Complete remaining questions to reach Pass Mark (${graded.passMarks}).`
          ),
        });
      } else if (graded.newlyTriggeredCarry) {
        setBurst({
          id: Date.now(),
          kind: 'miss',
          headline: tr('UMEINGIA KWENYE CARRY — USIKATE TAMAA!', 'CARRY LOCK — DON’T GIVE UP!'),
          subtext: tr(
            `Majaribio 6 yameisha. Soma tena notes ukiwa unasubiri ${getQuizCooldownLabel(quiz.carryCooldownKey, isSw)} kisha rudi ushinde!`,
            `6 attempts reached. Review the notes for ${getQuizCooldownLabel(quiz.carryCooldownKey, isSw)} and come back stronger!`
          ),
          solvedIds,
          missedIds,
        });
        setBannerState({
          kind: 'error',
          text: tr(
            `Umekosea swali mara 6 — umeingia kwenye Carry (${getQuizCooldownLabel(quiz.carryCooldownKey, isSw)}). Subiri muda uishe ili ujaribu tena.`,
            `6 failed attempts reached — Carry lock active for ${getQuizCooldownLabel(quiz.carryCooldownKey, isSw)}. Wait until timer ends to retry.`
          ),
        });
      } else {
        setBurst({
          id: Date.now(),
          kind: 'miss',
          headline:
            solvedIds.length > 0
              ? tr('UMEPATA BAADHI — BADO KIDOGO!', 'PARTIAL HIT — ALMOST THERE!')
              : tr('UMEKOSA! JARIBU TENA KWA UMAKINI!', 'MISSED! TRY AGAIN CAREFULLY!'),
          subtext: tr(
            'Kosa ni sehemu ya kujifunza — angalia alama nyekundu urekebishe sasa hivi!',
            'Every miss sharpens mastery — review the red highlights and try again!'
          ),
          solvedIds,
          missedIds,
        });
        setBannerState({
          kind: 'error',
          text: tr(
            `Bado hujafikia Pass Mark (${graded.rawAttemptMarks}/${graded.passMarks}). Angalia maswali yenye alama nyekundu (Umekwama) uyarekebishe hadi upatie.`,
            `Below Pass Mark (${graded.rawAttemptMarks}/${graded.passMarks}). Review the red highlighted questions you missed and retry.`
          ),
        });
      }
    } catch (err) {
      setBannerState({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuhifadhi majibu yako.', 'Failed to save your attempt.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (prerequisiteNote && !prerequisitePassed) {
    return (
      <div className="my-2 overflow-hidden rounded-none border-x-0 border-y border-amber-300 bg-[#FFFDF7] shadow-xs sm:my-5 sm:rounded-2xl sm:border">
        <div className="bg-[#0E2640] px-3 py-3 text-white sm:px-5">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-amber-300 uppercase">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Sharti la Level Iliyotangulia', 'Prerequisite Gate Locked')}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 p-3.5 sm:p-5">
          <div>
            <h3 className="font-display text-base font-bold text-[#0E2640]">
              {tr('Kamilisha Mtihani wa Level Iliyotangulia Kwanza', 'Complete Previous Level First')}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {tr(
                `Kabla ya kufungua "${note.title}", unatakiwa kufaulu maswali ya "${prerequisiteNote.title}".`,
                `Before opening "${note.title}", you must first pass the assessment in "${prerequisiteNote.title}".`
              )}
            </p>
          </div>
          {onOpenPrerequisiteNote && (
            <button
              type="button"
              onClick={() => onOpenPrerequisiteNote(prerequisiteNote.id)}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E2640] px-4 py-2 text-xs font-bold text-white hover:bg-[#163A5F] sm:w-auto"
            >
              <span>{tr(`Fungua "${prerequisiteNote.title}"`, `Open "${prerequisiteNote.title}"`)}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    );
  }

  const activeChkState = checkpointId ? attempt?.checkpointStates?.[checkpointId] : undefined;
  const isAlreadyPassed = activeChkState
    ? activeChkState.status === 'passed'
    : attempt?.status === 'passed';
  const placementLabel =
    quiz.placement === 'start'
      ? tr('Sharti la Kwanza · Kabla ya Notes', 'Entry Gate · Before Notes')
      : quiz.placement === 'middle'
        ? tr('Sharti la Sehemu · Fungua Maudhui Yanayofuata', 'Checkpoint Gate · Unlocks Next Section')
        : tr('Tathmini ya Mwisho · Kuhitimisha', 'Final Assessment');

  const progressPct =
    quiz.questions.length > 0 ? Math.round((solvedCount / quiz.questions.length) * 100) : 0;

  const getQuestionStateMeta = (q: NoteQuizQuestion) => {
    const hasKey = questionHasAnswerKey(q);
    const isPendingKey = !hasKey;
    const savedState = attempt?.questionStates?.[q.id];
    const fb = feedbackMap[q.id];
    const carryUntilMs = hasKey ? Math.max(savedState?.carryUntilMs || 0, fb?.carryUntilMs || 0) : 0;
    const isCarryLocked = hasKey && carryUntilMs > nowMs;
    const isSolved = hasKey && Boolean(savedState?.answeredCorrectly || fb?.isCorrect);
    const isPendingCollected = Boolean(
      isPendingKey && (savedState?.pendingGrading || fb?.pendingGrading)
    );
    const wrongCount =
      !hasKey || (carryUntilMs > 0 && carryUntilMs <= nowMs)
        ? 0
        : Math.max(savedState?.wrongCount || 0, fb?.wrongCount || 0);
    const maxAttempts = quiz.maxAttemptsBeforeCarry || 6;
    const attemptsLeft = Math.max(0, maxAttempts - wrongCount);
    const halfPenalty = hasKey && Boolean(savedState?.hadWrongAttempt || fb?.halfPenaltyApplied);
    const justSolved = hasKey && Boolean(burst?.solvedIds.includes(q.id));
    const justMissed = hasKey && Boolean(burst?.missedIds.includes(q.id));

    return {
      hasKey,
      isPendingKey,
      isPendingCollected,
      savedState,
      fb,
      carryUntilMs,
      isCarryLocked,
      isSolved,
      wrongCount,
      maxAttempts,
      attemptsLeft,
      halfPenalty,
      justSolved,
      justMissed,
    };
  };

  // National Exam Compact Layout for Multiple Choice Items (Prompt directly paired with A/B/C/D)
  const renderNationalExamMultipleChoiceItem = (q: NoteQuizQuestion, globalNum: number) => {
    const {
      isPendingKey,
      isPendingCollected,
      savedState,
      fb,
      carryUntilMs,
      isCarryLocked,
      isSolved,
      wrongCount,
      maxAttempts,
      attemptsLeft,
      halfPenalty,
      justSolved,
      justMissed,
    } = getQuestionStateMeta(q);

    return (
      <div
        key={q.id}
        className={`relative py-3.5 transition-colors ${justMissed ? 'animate-quiz-card-shake' : ''}`}
      >
        {/* Rising per-question celebration or miss floating indicator */}
        {justSolved && (
          <div
            aria-hidden="true"
            className="animate-quiz-trophy-rise pointer-events-none absolute right-3 top-1 z-20 inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-black text-[#0E2640] shadow-md"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>+{q.marks} ★</span>
          </div>
        )}
        {justMissed && (
          <div
            aria-hidden="true"
            className="animate-quiz-miss-rise pointer-events-none absolute right-3 top-1 z-20 inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-black text-white shadow-md"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>{tr('Jaribu Tena!', 'Try Again!')}</span>
          </div>
        )}

        {/* Exam Prompt Line — tightly paired with options right beneath */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className="inline-flex shrink-0 font-mono text-[14px] font-black text-[#0E2640] tabular-nums">
              {globalNum}.
            </span>
            <p className="font-display text-[15px] font-bold leading-snug text-[#0E2640]">
              {q.prompt}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
            <span className="font-mono text-[11px] font-bold text-slate-500 tabular-nums">
              {q.marks > 0 ? `[${q.marks} ${tr('alama', 'mks')}]` : `[${tr('Alama baadaye', 'Marks TBD')}]`}
            </span>
            {isPendingKey && (
              <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-900">
                <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                <span>
                  {isPendingCollected
                    ? tr('Limekusanywa', 'Collected')
                    : tr('Inasubiri Jibu Sahihi', 'Awaiting Key')}
                </span>
              </span>
            )}
            {isSolved && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                <span>
                  {halfPenalty
                    ? `${savedState?.certifiedEarnedMarks ?? q.marks * 0.5}/${q.marks}`
                    : tr('Sahihi', 'Correct')}
                </span>
              </span>
            )}
            {!isPendingKey && !isSolved && wrongCount > 0 && !isCarryLocked && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-900 tabular-nums">
                <AlertTriangle className="h-2.5 w-2.5" aria-hidden="true" />
                <span>
                  {wrongCount}/{maxAttempts} ({tr(`Baki ${attemptsLeft}`, `${attemptsLeft} left`)})
                </span>
              </span>
            )}
            {isCarryLocked && (
              <span className="inline-flex items-center gap-1 rounded bg-red-700 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                <span>{formatRemainingCooldown(carryUntilMs, nowMs, isSw)}</span>
              </span>
            )}
          </div>
        </div>

        {q.imageUrl && (
          <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 sm:ml-6">
            <img
              src={q.imageUrl}
              alt={q.prompt}
              loading="lazy"
              className="max-h-60 w-full object-contain"
            />
          </div>
        )}

        {/* Tight Exam A / B / C / D Options immediately below the prompt */}
        {isCarryLocked ? (
          <div className="mt-2 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-900 sm:ml-6">
            <span className="font-bold">
              {tr('Swali liko kwenye Carry — subiri:', 'Under Carry lock — wait:')}{' '}
            </span>
            <span className="font-mono font-extrabold tabular-nums">
              {formatRemainingCooldown(carryUntilMs, nowMs, isSw)}
            </span>
          </div>
        ) : (
          <div className="mt-2 grid grid-cols-1 gap-1.5 sm:ml-6 sm:grid-cols-2">
            {(q.options || []).map((opt, optIdx) => {
              const checked = responses[q.id]?.selectedOptionIndex === optIdx;
              const letter = String.fromCharCode(65 + optIdx);
              return (
                <label
                  key={optIdx}
                  className={`group flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-[13px] font-semibold transition-all sm:px-3 ${
                    isSolved
                      ? checked
                        ? 'cursor-default border-emerald-400 bg-emerald-50/70 text-[#0E2640]'
                        : 'cursor-default border-slate-200/80 bg-slate-50/70 text-slate-600'
                      : checked
                        ? 'border-[#075E54] bg-emerald-50/80 text-[#0E2640] ring-1 ring-[#075E54]'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-[#0E2640]/50 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name={`run_${note.id}_${q.id}`}
                    disabled={!currentUser || isSolved}
                    checked={checked}
                    onChange={() =>
                      setQuestionResponse(q.id, { selectedOptionIndex: optIdx })
                    }
                    className="sr-only"
                  />
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-extrabold transition-colors ${
                      checked
                        ? 'bg-[#075E54] text-white'
                        : 'border border-slate-300 bg-slate-50 text-[#0E2640] group-hover:border-[#0E2640]'
                    }`}
                  >
                    {letter}
                  </span>
                  <span className="flex-1 break-words leading-snug">{opt}</span>
                </label>
              );
            })}
          </div>
        )}

        {/* Instant Question Feedback OR Pending-Key Saved Notice */}
        {(isPendingCollected || fb?.pendingGrading) ? (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-950 sm:ml-6">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-700" aria-hidden="true" />
            <span>
              {tr(
                'Jibu lako limekusanywa. Linasubiri mwalimu aweke jibu sahihi na alama ndipo mfumo usisahihishe moja kwa moja.',
                'Your answer was collected and awaits the teacher’s answer key & marks for automatic grading.'
              )}
            </span>
          </div>
        ) : (
          fb?.attemptedNow && (
            <div
              className={`mt-2 flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-semibold sm:ml-6 ${
                fb.isCorrect
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-red-200 bg-red-50 text-red-900'
              }`}
            >
              {fb.isCorrect ? (
                <>
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>
                    {tr(
                      `Hongera! Umepatia (+${fb.rawEarnedMarks} alama).`,
                      `Well done! Correct (+${fb.rawEarnedMarks} marks).`
                    )}
                    {fb.halfPenaltyApplied && (
                      <span className="ml-1 text-[11px] font-normal text-emerald-800">
                        {tr(
                          `(Cheti: ${fb.certifiedEarnedMarks} alama)`,
                          `(Certified: ${fb.certifiedEarnedMarks} marks)`
                        )}
                      </span>
                    )}
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
                  <div>
                    <span>
                      {tr(
                        `Umekosea (${fb.wrongCount}/${maxAttempts}).`,
                        `Incorrect (${fb.wrongCount}/${maxAttempts}).`
                      )}{' '}
                      {!quiz.revealAnswerOnWrong && !fb.lockedByCarry && (
                        <span>{tr('Jaribu tena mpaka upatie!', 'Keep trying until you get it right!')}</span>
                      )}
                    </span>
                    {quiz.revealAnswerOnWrong && fb.correctSummary && (
                      <div className="mt-0.5 font-bold text-[#0E2640]">
                        {tr('Jibu Sahihi:', 'Correct Answer:')} {fb.correctSummary}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          )
        )}
      </div>
    );
  };

  const renderWrittenOrMatchingQuestionCard = (q: NoteQuizQuestion, globalNum: number) => {
    const {
      isPendingKey,
      isPendingCollected,
      savedState,
      fb,
      carryUntilMs,
      isCarryLocked,
      isSolved,
      wrongCount,
      maxAttempts,
      attemptsLeft,
      halfPenalty,
      justSolved,
      justMissed,
    } = getQuestionStateMeta(q);

    const cardTone = isSolved
      ? 'border-emerald-300 bg-white ring-1 ring-emerald-200/70'
      : isPendingCollected
        ? 'border-sky-300 bg-white ring-1 ring-sky-200/70'
        : isCarryLocked
          ? 'border-red-300 bg-red-50/40 ring-1 ring-red-200/70'
          : fb?.attemptedNow && !fb.isCorrect && !fb.pendingGrading
            ? 'border-red-300 bg-white ring-1 ring-red-200/70'
            : 'border-slate-200 bg-white';

    return (
      <div
        key={q.id}
        className={`relative overflow-hidden rounded-none border-x-0 border-y shadow-2xs transition-colors sm:rounded-xl sm:border ${cardTone} ${
          justMissed ? 'animate-quiz-card-shake' : ''
        }`}
      >
        {justSolved && (
          <div
            aria-hidden="true"
            className="animate-quiz-trophy-rise pointer-events-none absolute right-4 top-2 z-20 inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-[#0E2640] shadow-md"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>+{q.marks} ★</span>
          </div>
        )}
        {justMissed && (
          <div
            aria-hidden="true"
            className="animate-quiz-miss-rise pointer-events-none absolute right-4 top-2 z-20 inline-flex items-center gap-1 rounded-full bg-red-600 px-3 py-1 text-xs font-black text-white shadow-md"
          >
            <XCircle className="h-3.5 w-3.5" />
            <span>{tr('Jaribu Tena!', 'Try Again!')}</span>
          </div>
        )}

        <div className="p-3 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-baseline gap-2">
              <span className="inline-flex h-6 min-w-[26px] shrink-0 items-center justify-center rounded bg-[#0E2640] px-1.5 font-mono text-xs font-extrabold text-white tabular-nums">
                {globalNum}
              </span>
              <p className="font-display text-[15px] font-bold leading-relaxed text-[#0E2640] sm:text-base">
                {q.prompt}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
                {q.marks > 0 ? `[${q.marks} ${tr('alama', 'mks')}]` : `[${tr('Alama baadaye', 'Marks TBD')}]`}
              </span>
              {isPendingKey && (
                <span className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-900">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {isPendingCollected
                      ? tr('Limekusanywa', 'Collected')
                      : tr('Inasubiri Jibu Sahihi', 'Awaiting Key')}
                  </span>
                </span>
              )}
              {isSolved && (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white tabular-nums">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {halfPenalty
                      ? `${savedState?.certifiedEarnedMarks ?? q.marks * 0.5}/${q.marks}`
                      : tr(`Sahihi · ${q.marks}/${q.marks}`, `Solved · ${q.marks}/${q.marks}`)}
                  </span>
                </span>
              )}
              {!isPendingKey && !isSolved && wrongCount > 0 && !isCarryLocked && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-900 tabular-nums">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {tr(`Makosa ${wrongCount}/${maxAttempts} · Baki ${attemptsLeft}`, `Wrong ${wrongCount}/${maxAttempts}`)}
                  </span>
                </span>
              )}
              {isCarryLocked && (
                <span className="inline-flex items-center gap-1 rounded bg-red-700 px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  <span>CARRY · {formatRemainingCooldown(carryUntilMs, nowMs, isSw)}</span>
                </span>
              )}
            </div>
          </div>

          {q.imageUrl && (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              <img
                src={q.imageUrl}
                alt={q.prompt}
                loading="lazy"
                className="max-h-72 w-full object-contain"
              />
            </div>
          )}

          <div className="mt-3">
            {isCarryLocked ? (
              <div className="rounded-xl border border-red-200 bg-white px-4 py-3 text-xs text-red-900">
                <div className="font-extrabold">
                  {tr(
                    'Swali hili limefungwa kwa Carry baada ya majaribio 6 yasiyofanikiwa.',
                    'This question is under Carry lock after 6 failed attempts.'
                  )}
                </div>
                <div className="mt-1 font-mono text-[11px] font-bold tabular-nums">
                  {tr('Muda uliobaki kufunguliwa:', 'Time remaining:')}{' '}
                  {formatRemainingCooldown(carryUntilMs, nowMs, isSw)}
                </div>
              </div>
            ) : (
              <>
                {q.type === 'short_answer' && (
                  <div className="rounded-xl border border-amber-200/80 bg-[#FFFDF8] p-2.5 sm:p-3.5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#0E2640]">
                        <PenLine className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                        <span>{tr('Eneo la Kuandika Maelezo', 'Written Answer Box')}</span>
                      </span>
                      {q.rubricHint && (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <HelpCircle className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                          <span>{q.rubricHint}</span>
                        </span>
                      )}
                    </div>
                    <textarea
                      rows={3}
                      disabled={!currentUser || isSolved}
                      value={
                        responses[q.id]?.textAnswer ??
                        (isSolved ? savedState?.lastAnswerSummary || '' : '')
                      }
                      onChange={(e) => setQuestionResponse(q.id, { textAnswer: e.target.value })}
                      placeholder={
                        currentUser
                          ? tr('Andika jibu lako kamili hapa...', 'Write your complete answer here...')
                          : tr('Ingia kwenye akaunti ili kuandika jibu...', 'Sign in to write your answer...')
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-[#075E54] disabled:bg-slate-100 sm:px-3.5"
                    />
                  </div>
                )}

                {q.type === 'matching' && (
                  <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/25 p-2.5 sm:p-3">
                    <div className="hidden grid-cols-12 gap-3 px-2 text-[10px] font-extrabold tracking-wider text-slate-500 uppercase sm:grid">
                      <div className="col-span-5">{tr('Kipengele (Kushoto)', 'Item (Left)')}</div>
                      <div className="col-span-1 text-center" />
                      <div className="col-span-6">{tr('Jibu Linalooana (Kulia)', 'Matching Pair (Right)')}</div>
                    </div>
                    {(q.matchPairs || []).map((pair) => {
                      const selectedVal = responses[q.id]?.matchedPairs?.[pair.id] || '';
                      const choices = matchingChoicesByQuestion[q.id] || [];
                      return (
                        <div
                          key={pair.id}
                          className="grid grid-cols-1 items-center gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-12 sm:gap-2.5"
                        >
                          <div className="text-xs font-bold text-[#0E2640] sm:col-span-5">
                            {pair.left}
                          </div>
                          <div className="hidden justify-center text-slate-400 sm:col-span-1 sm:flex">
                            <ArrowRight className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                          </div>
                          <div className="sm:col-span-6">
                            {choices.length > 0 ? (
                              <select
                                disabled={!currentUser || isSolved}
                                value={selectedVal}
                                onChange={(e) => {
                                  const prevMap = responses[q.id]?.matchedPairs || {};
                                  setQuestionResponse(q.id, {
                                    matchedPairs: {
                                      ...prevMap,
                                      [pair.id]: e.target.value,
                                    },
                                  });
                                }}
                                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#075E54] focus:bg-white disabled:bg-slate-100"
                              >
                                <option value="">{tr('— Chagua jozi sahihi —', '— Select match —')}</option>
                                {choices.map((c, cIdx) => (
                                  <option key={cIdx} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                type="text"
                                disabled={!currentUser || isSolved}
                                value={selectedVal}
                                onChange={(e) => {
                                  const prevMap = responses[q.id]?.matchedPairs || {};
                                  setQuestionResponse(q.id, {
                                    matchedPairs: {
                                      ...prevMap,
                                      [pair.id]: e.target.value,
                                    },
                                  });
                                }}
                                placeholder={tr('Andika jibu la kuoanisha...', 'Write matching answer...')}
                                className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-[#075E54] focus:bg-white disabled:bg-slate-100"
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {(isPendingCollected || fb?.pendingGrading) ? (
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-semibold text-sky-950">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
              <div>
                {tr(
                  'Jibu lako limekusanywa kikamilifu! Linasubiri mwalimu aweke jibu sahihi & alama ndipo mfumo usisahihishe moja kwa moja.',
                  'Your answer has been collected! Once the teacher fills in the answer key & marks, the system will grade it automatically.'
                )}
              </div>
            </div>
          ) : (
            fb?.attemptedNow && (
              <div
                className={`mt-3 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  fb.isCorrect
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {fb.isCorrect ? (
                  <>
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <div>
                      {tr(
                        `Hongera! Umepatia swali hili (+${fb.rawEarnedMarks} alama).`,
                        `Well done! Correct (+${fb.rawEarnedMarks} marks).`
                      )}
                      {fb.halfPenaltyApplied && (
                        <span className="ml-1 text-[11px] font-normal text-emerald-800">
                          {tr(
                            `(Alama rasmi za cheti ni ${fb.certifiedEarnedMarks} kwa sababu ulijaribu tena.)`,
                            `(Certified marks capped at ${fb.certifiedEarnedMarks} after retry.)`
                          )}
                        </span>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    <div>
                      <div>
                        {tr(
                          `Umekosea swali hili (${fb.wrongCount}/${maxAttempts} makosa).`,
                          `Incorrect (${fb.wrongCount}/${maxAttempts} attempts used).`
                        )}{' '}
                        {!quiz.revealAnswerOnWrong && !fb.lockedByCarry && (
                          <span>{tr('Jaribu tena mpaka upatie!', 'Keep trying until you get it right!')}</span>
                        )}
                      </div>
                      {quiz.revealAnswerOnWrong && fb.correctSummary && (
                        <div className="mt-1 font-bold text-[#0E2640]">
                          {tr('Jibu Sahihi:', 'Correct Answer:')} {fb.correctSummary}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="relative my-2 overflow-hidden rounded-none border-x-0 border-y border-slate-200 bg-[#F8FAFC] shadow-sm sm:my-5 sm:rounded-2xl sm:border">
      {/* Rising Celebration (Kombe + Stars) OR Rising Miss Markers + Motivational Words */}
      {burst && (
        <div
          key={burst.id}
          aria-live="polite"
          className="pointer-events-none fixed inset-x-0 bottom-8 z-50 flex flex-col items-center justify-end px-4"
        >
          {/* Floating Confetti / Emblems rising upwards */}
          <div className="relative flex w-full max-w-md items-center justify-center">
            {burst.kind === 'win' ? (
              <>
                <span
                  style={{ animationDelay: '0ms' }}
                  className="animate-quiz-confetti-rise absolute -left-2 bottom-2 text-2xl font-black text-amber-400 drop-shadow"
                >
                  ★
                </span>
                <span
                  style={{ animationDelay: '140ms' }}
                  className="animate-quiz-confetti-rise absolute left-10 bottom-0 text-xl font-black text-[#25D366] drop-shadow"
                >
                  ✦
                </span>
                <span
                  style={{ animationDelay: '90ms' }}
                  className="animate-quiz-confetti-rise absolute right-10 bottom-1 text-2xl font-black text-amber-300 drop-shadow"
                >
                  ★
                </span>
                <span
                  style={{ animationDelay: '210ms' }}
                  className="animate-quiz-confetti-rise absolute -right-2 bottom-0 text-xl font-black text-sky-400 drop-shadow"
                >
                  ✦
                </span>
                <div className="animate-quiz-trophy-rise flex flex-col items-center">
                  <div className="rounded-full border-2 border-amber-300 bg-[#0E2640]/95 p-3 shadow-xl">
                    <VictoryTrophySvg className="h-14 w-14" />
                  </div>
                  <div className="mt-2 rounded-2xl border-2 border-amber-300 bg-[#0E2640] px-5 py-2.5 text-center shadow-xl">
                    <div className="flex items-center justify-center gap-1.5 font-display text-sm font-black tracking-wide text-amber-300">
                      <Sparkles className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                      <span>{burst.headline}</span>
                      <Sparkles className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-white">{burst.subtext}</p>
                  </div>
                </div>
              </>
            ) : (
              <>
                <span
                  style={{ animationDelay: '0ms' }}
                  className="animate-quiz-miss-rise absolute left-4 bottom-2 flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-sm font-black text-white shadow"
                >
                  ✗
                </span>
                <span
                  style={{ animationDelay: '150ms' }}
                  className="animate-quiz-miss-rise absolute right-6 bottom-1 flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-sm font-black text-[#0E2640] shadow"
                >
                  !
                </span>
                <span
                  style={{ animationDelay: '220ms' }}
                  className="animate-quiz-miss-rise absolute left-16 bottom-6 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-black text-red-800 shadow"
                >
                  {tr('USIKATE TAMAA', 'KEEP TRYING')}
                </span>
                <div className="animate-quiz-miss-rise flex flex-col items-center">
                  <div className="rounded-2xl border-2 border-red-400 bg-[#7F1D1D] px-5 py-3 text-center shadow-xl">
                    <div className="flex items-center justify-center gap-1.5 font-display text-sm font-black tracking-wide text-amber-200">
                      <AlertTriangle className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      <span>{burst.headline}</span>
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-white">{burst.subtext}</p>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Decorative Academic Assessment Masthead */}
      <div className="relative overflow-hidden bg-[#0E2640] px-3 py-4 text-white sm:px-7 sm:py-5">
        <svg
          aria-hidden="true"
          viewBox="0 0 600 140"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full opacity-15"
        >
          <path
            d="M0 110 Q 150 40 300 95 T 600 65"
            fill="none"
            stroke="#25D366"
            strokeWidth="1.5"
          />
          <path
            d="M0 130 Q 180 65 340 115 T 600 85"
            fill="none"
            stroke="#F59E0B"
            strokeWidth="1.2"
          />
          <circle cx="540" cy="36" r="56" fill="none" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="540" cy="36" r="38" fill="none" stroke="#25D366" strokeWidth="1" />
        </svg>

        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10">
              <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
                <path
                  d="M18 4L30 9.5V18.5C30 25.2 24.7 30.8 18 32.5C11.3 30.8 6 25.2 6 18.5V9.5L18 4Z"
                  fill="#075E54"
                  stroke="#F59E0B"
                  strokeWidth="1.8"
                />
                <path
                  d="M13 18.5L16.5 22L23.5 14.5"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tracking-wider uppercase">
                <span className="text-[#25D366]">{placementLabel}</span>
                {isGateBlocking && !isAlreadyPassed && (
                  <>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-300">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Lazima Ufaulu Kuendelea', 'Pass Required to Unlock')}</span>
                    </span>
                  </>
                )}
                {isAlreadyPassed && (
                  <>
                    <span className="text-slate-400" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-emerald-300">
                      <Award className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Umefaulu', 'Passed')}</span>
                    </span>
                  </>
                )}
              </div>

              <h3 className="mt-1 font-display text-lg font-bold leading-snug text-white sm:text-xl">
                {quiz.title?.trim() || tr('Mtihani wa Kupima Uelewa', 'Knowledge Verification Assessment')}
              </h3>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-300 tabular-nums">
                <span>
                  {tr(
                    `Maswali ${quiz.questions.length} · Pass Mark: ${Math.min(quiz.passMarks, totalPossibleMarks)}/${totalPossibleMarks}`,
                    `${quiz.questions.length} Questions · Pass Mark: ${Math.min(quiz.passMarks, totalPossibleMarks)}/${totalPossibleMarks}`
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {tr(
                    `Makosa 6 = Carry (${getQuizCooldownLabel(quiz.carryCooldownKey, isSw)})`,
                    `6 Fails = Carry (${getQuizCooldownLabel(quiz.carryCooldownKey, isSw)})`
                  )}
                </span>
              </div>

              {isGateBlocking && !isAlreadyPassed && (
                <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 py-2 text-xs font-semibold text-amber-100">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>
                    {tr(
                      'Maudhui yaliyosalia hapa chini yamefungwa — jibu na ufaulu maswali haya kwanza ili uweze kuendelea kusoma.',
                      'The remaining content below is locked — answer and pass these questions first to unlock and continue reading.'
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          {attempt && (
            <div className="shrink-0 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-left sm:text-right">
              <div className="text-[10px] font-bold tracking-wider text-slate-300 uppercase">
                {tr('Matokeo Yako', 'Your Score')}
              </div>
              <div className="mt-0.5 font-mono text-lg font-black text-white tabular-nums">
                {attempt.rawAttemptMarks} / {attempt.totalPossibleMarks}
              </div>
              <div className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#25D366] tabular-nums">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {tr('Alama za Cheti:', 'Certified:')} {attempt.certifiedMarks}/{attempt.totalPossibleMarks}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="relative z-10 mt-4 border-t border-white/10 pt-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-300 tabular-nums">
            <span>
              {tr(
                `Yaliyojibiwa Sahihi: ${solvedCount} / ${quiz.questions.length}`,
                `Solved Correctly: ${solvedCount} / ${quiz.questions.length}`
              )}
            </span>
            <span className="font-mono font-bold text-white">{progressPct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[#25D366] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* National Examination Paper Body Container */}
      <div className="px-0 py-3 sm:p-6">
        <div className="mx-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600 sm:mx-0 sm:px-4">
          <strong className="text-[#0E2640]">{tr('Kanuni ya Cheti:', 'Certificate Rule:')}</strong>{' '}
          {tr(
            'Ukijibu sahihi mara ya kwanza unapata alama zote 100% za cheti. Ukikosea kabla ya kupatia, alama rasmi za cheti kwa swali hilo hukatwa hadi 50%.',
            'First-try correct answers earn 100% certified marks; retries cap certified marks for that question at 50%.'
          )}
        </div>

        {bannerState && (
          <div
            className={`mx-2.5 mt-3.5 flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-bold leading-relaxed sm:mx-0 sm:mt-4 sm:px-4 ${
              bannerState.kind === 'success'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                : bannerState.kind === 'error'
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : 'border-sky-300 bg-sky-50 text-sky-950'
            }`}
          >
            {bannerState.kind === 'success' ? (
              <Trophy className="h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />
            ) : bannerState.kind === 'error' ? (
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-sky-600" aria-hidden="true" />
            )}
            <span>{bannerState.text}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmitQuiz(e)} className="mt-3.5 space-y-4 sm:mt-4 sm:space-y-5">
          {examSections.map((sec) => {
            if (sec.kind === 'multiple_choice') {
              return (
                <div
                  key={`sec-${sec.letter}`}
                  className="overflow-hidden rounded-none border-x-0 border-y-2 border-[#0E2640]/20 bg-white shadow-xs sm:rounded-2xl sm:border-2"
                >
                  {/* Formal National Exam Section Header */}
                  <div className="border-b-2 border-[#0E2640]/15 bg-[#F3F6FA] px-3 py-3 sm:px-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] font-black tracking-widest text-[#075E54] uppercase">
                          {tr(
                            `MTIHANI RASMI · SECTION ${sec.letter}`,
                            `NATIONAL EXAM FORMAT · SECTION ${sec.letter}`
                          )}
                        </p>
                        <h4 className="font-display text-base font-extrabold text-[#0E2640] sm:text-lg">
                          {tr(
                            'MASWALI YA MACHAGUO (MULTIPLE CHOICE)',
                            'MULTIPLE CHOICE QUESTIONS'
                          )}
                        </h4>
                      </div>
                      <div className="rounded-lg border border-[#0E2640]/20 bg-white px-3 py-1 text-right">
                        <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                          {tr('Jumla Sehemu', 'Section Marks')}
                        </div>
                        <div className="font-mono text-sm font-black text-[#0E2640] tabular-nums">
                          {sec.totalMarks} {tr('Alama', 'Marks')}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-slate-200/80 pt-2 text-[11px] text-slate-600">
                      <span>
                        <strong className="text-[#0E2640]">{tr('Mtahiniwa:', 'Candidate:')}</strong>{' '}
                        {currentDisplayName || tr('Mwanafunzi', 'Student')}
                      </span>
                      <span className="italic">
                        {tr(
                          'Maelekezo: Chagua herufi ya jibu sahihi (A, B, C au D) kwa kila swali.',
                          'Instructions: Select the letter of the correct answer for each item.'
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Sequential Numbered Questions Closely Paired With Their Choices */}
                  <div className="divide-y divide-slate-200/80 px-2.5 sm:px-6">
                    {sec.items.map(({ q, num }) => renderNationalExamMultipleChoiceItem(q, num))}
                  </div>
                </div>
              );
            }

            const isWritten = sec.kind === 'short_answer';
            return (
              <div key={`sec-${sec.letter}`} className="space-y-2.5 sm:space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-none border-x-0 border-y border-slate-300 bg-white px-3 py-2.5 sm:rounded-xl sm:border sm:px-4">
                  <div>
                    <span className="font-mono text-[11px] font-black tracking-widest text-[#075E54] uppercase">
                      SECTION {sec.letter}
                    </span>
                    <h4 className="font-display text-sm font-extrabold text-[#0E2640] sm:text-base">
                      {isWritten
                        ? tr('MASWALI YA KUJIELEZA (WRITTEN RESPONSE)', 'WRITTEN RESPONSE QUESTIONS')
                        : tr('KUOANISHA VIPENGELE (MATCHING ITEMS)', 'MATCHING ITEMS')}
                    </h4>
                  </div>
                  <span className="font-mono text-xs font-black text-[#0E2640] tabular-nums">
                    [{sec.totalMarks} {tr('Alama', 'Marks')}]
                  </span>
                </div>

                <div className="space-y-2.5 sm:space-y-3">
                  {sec.items.map(({ q, num }) => renderWrittenOrMatchingQuestionCard(q, num))}
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 px-2.5 pt-2 sm:px-0">
            {!currentUser ? (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#075E54] px-5 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#064c44] sm:w-auto"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>
                  {tr(
                    'Ingia / Jisajili Kujibu Maswali & Kuhifadhi Alama',
                    'Sign In / Register to Answer & Save Marks'
                  )}
                </span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting || isAlreadyPassed}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#0E2640] px-6 py-2.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[#163A5F] disabled:opacity-55 sm:w-auto"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ClipboardCheck className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                )}
                <span>
                  {isAlreadyPassed
                    ? tr('Umeshafaulu Tathmini Hii', 'Assessment Passed')
                    : tr('Wasilisha Majibu', 'Submit Answers')}
                </span>
              </button>
            )}
          </div>
        </form>
      </div>
    </section>
  );
};
