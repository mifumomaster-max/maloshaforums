import {
  CertificateCourseResult,
  MchartNote,
  NoteQuizAttemptRecord,
  NoteQuizConfig,
  NoteQuizCooldownKey,
  NoteQuizMatchPair,
  NoteQuizPlacement,
  NoteQuizQuestion,
  NoteQuizQuestionProgress,
  NoteQuizQuestionType,
  NoteTitleAlign,
  SlideProgressSummary,
} from '../types';
import { sanitizeTextInput } from './formatters';

export interface CooldownOptionMeta {
  key: NoteQuizCooldownKey;
  ms: number;
  labelSw: string;
  labelEn: string;
}

export const QUIZ_COOLDOWN_OPTIONS: CooldownOptionMeta[] = [
  { key: '5m', ms: 5 * 60_000, labelSw: 'Dakika 5', labelEn: '5 minutes' },
  { key: '30m', ms: 30 * 60_000, labelSw: 'Dakika 30', labelEn: '30 minutes' },
  { key: '1h', ms: 60 * 60_000, labelSw: 'Saa 1', labelEn: '1 hour' },
  { key: '3h', ms: 3 * 60 * 60_000, labelSw: 'Masaa 3', labelEn: '3 hours' },
  { key: '6h', ms: 6 * 60 * 60_000, labelSw: 'Masaa 6', labelEn: '6 hours' },
  { key: '12h', ms: 12 * 60 * 60_000, labelSw: 'Masaa 12', labelEn: '12 hours' },
  { key: '24h', ms: 24 * 60 * 60_000, labelSw: 'Masaa 24 (Siku 1)', labelEn: '24 hours (1 day)' },
  { key: '1w', ms: 7 * 24 * 60 * 60_000, labelSw: 'Wiki 1', labelEn: '1 week' },
  { key: '1m', ms: 30 * 24 * 60 * 60_000, labelSw: 'Mwezi 1', labelEn: '1 month' },
  { key: '3m', ms: 90 * 24 * 60 * 60_000, labelSw: 'Miezi 3', labelEn: '3 months' },
  { key: '6m', ms: 180 * 24 * 60 * 60_000, labelSw: 'Miezi 6', labelEn: '6 months' },
  { key: '12m', ms: 365 * 24 * 60 * 60_000, labelSw: 'Miezi 12 (Mwaka 1)', labelEn: '12 months (1 year)' },
];

export function getQuizCooldownMs(key?: NoteQuizCooldownKey): number {
  const found = QUIZ_COOLDOWN_OPTIONS.find((opt) => opt.key === key);
  return found ? found.ms : 5 * 60_000;
}

export function getQuizCooldownLabel(key: NoteQuizCooldownKey | undefined, isSw: boolean): string {
  const found = QUIZ_COOLDOWN_OPTIONS.find((opt) => opt.key === key) || QUIZ_COOLDOWN_OPTIONS[0];
  return isSw ? found.labelSw : found.labelEn;
}

export function formatRemainingCooldown(targetMs: number, nowMs: number, isSw: boolean): string {
  const diff = Math.max(0, targetMs - nowMs);
  if (diff <= 0) return isSw ? 'Tayari kujaribu tena' : 'Ready to retry';

  const totalSec = Math.ceil(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (days >= 30) {
    const months = Math.floor(days / 30);
    const remDays = days % 30;
    return isSw
      ? `Miezi ${months}${remDays > 0 ? ` siku ${remDays}` : ''}`
      : `${months}mo${remDays > 0 ? ` ${remDays}d` : ''}`;
  }
  if (days >= 1) {
    return isSw ? `Siku ${days} saa ${hours}` : `${days}d ${hours}h`;
  }
  if (hours >= 1) {
    return `${hours}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function questionHasAnswerKey(q: NoteQuizQuestion): boolean {
  if (q.awaitingAnswerKey) return false;
  if (q.type === 'multiple_choice') {
    const optsLen = q.options?.length || 0;
    return typeof q.correctOptionIndex === 'number' && q.correctOptionIndex >= 0 && q.correctOptionIndex < optsLen;
  }
  if (q.type === 'short_answer') {
    return (q.acceptableAnswers?.length || 0) > 0 || (q.explanationKeywords?.length || 0) > 0;
  }
  const pairs = q.matchPairs || [];
  return pairs.length >= 2 && pairs.every((p) => p.left.trim().length > 0 && p.right.trim().length > 0);
}

export function sanitizeNoteQuizConfig(raw: unknown): NoteQuizConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const enabled = Boolean(obj.enabled);

  const placement: NoteQuizPlacement =
    obj.placement === 'start' || obj.placement === 'middle' || obj.placement === 'end'
      ? obj.placement
      : 'end';

  const validKeys = new Set(QUIZ_COOLDOWN_OPTIONS.map((o) => o.key));
  const carryCooldownKey: NoteQuizCooldownKey =
    typeof obj.carryCooldownKey === 'string' && validKeys.has(obj.carryCooldownKey as NoteQuizCooldownKey)
      ? (obj.carryCooldownKey as NoteQuizCooldownKey)
      : '1h';

  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
  const questions: NoteQuizQuestion[] = [];

  for (let i = 0; i < Math.min(rawQuestions.length, 30); i++) {
    const item = rawQuestions[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const type: NoteQuizQuestionType =
      item.type === 'short_answer' || item.type === 'matching' || item.type === 'multiple_choice'
        ? item.type
        : 'multiple_choice';
    const prompt = sanitizeTextInput(String(item.prompt || ''), 600);
    if (!prompt) continue;

    const marksNum = Number(item.marks ?? 0);
    const marks = Number.isFinite(marksNum)
      ? Math.max(0, Math.min(1000, Math.round(marksNum * 100) / 100))
      : 0;
    const imageUrlRaw = sanitizeTextInput(String(item.imageUrl || ''), 500);
    const imageUrl = imageUrlRaw.startsWith('https://') ? imageUrlRaw : '';

    const id =
      sanitizeTextInput(String(item.id || `q_${i + 1}`), 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
      `q_${i + 1}`;

    if (type === 'multiple_choice') {
      const optionsRaw = Array.isArray(item.options) ? item.options : [];
      const options = optionsRaw
        .map((opt) => sanitizeTextInput(String(opt || ''), 240))
        .filter(Boolean)
        .slice(0, 8);
      if (options.length < 2) continue;
      const explicitPending = Boolean(item.awaitingAnswerKey) || Number(item.correctOptionIndex) < 0;
      const idxNum = Math.floor(Number(item.correctOptionIndex ?? -1));
      const validIdx = idxNum >= 0 && idxNum < options.length ? idxNum : -1;
      const awaitingAnswerKey = explicitPending || validIdx < 0;
      questions.push({
        id,
        type,
        prompt,
        ...(imageUrl ? { imageUrl } : {}),
        marks,
        awaitingAnswerKey,
        options,
        correctOptionIndex: awaitingAnswerKey ? -1 : validIdx,
      });
    } else if (type === 'short_answer') {
      const acceptableAnswers = (Array.isArray(item.acceptableAnswers) ? item.acceptableAnswers : [])
        .map((a) => sanitizeTextInput(String(a || ''), 300))
        .filter(Boolean)
        .slice(0, 12);
      const explanationKeywords = (
        Array.isArray(item.explanationKeywords) ? item.explanationKeywords : []
      )
        .map((k) => sanitizeTextInput(String(k || ''), 80))
        .filter(Boolean)
        .slice(0, 15);
      const awaitingAnswerKey = acceptableAnswers.length === 0 && explanationKeywords.length === 0;
      const rubricHint = sanitizeTextInput(String(item.rubricHint || ''), 220);
      questions.push({
        id,
        type,
        prompt,
        ...(imageUrl ? { imageUrl } : {}),
        marks,
        awaitingAnswerKey,
        acceptableAnswers,
        explanationKeywords,
        ...(rubricHint ? { rubricHint } : {}),
      });
    } else {
      const matchPairsRaw = Array.isArray(item.matchPairs) ? item.matchPairs : [];
      const matchPairs: NoteQuizMatchPair[] = matchPairsRaw
        .map((p, pIdx) => {
          if (!p || typeof p !== 'object') return null;
          const pr = p as Record<string, unknown>;
          const left = sanitizeTextInput(String(pr.left || ''), 180);
          const right = sanitizeTextInput(String(pr.right || ''), 180);
          if (!left) return null;
          const pairId =
            sanitizeTextInput(String(pr.id || `p_${pIdx + 1}`), 40).replace(/[^a-zA-Z0-9_-]/g, '') ||
            `p_${pIdx + 1}`;
          return { id: pairId, left, right };
        })
        .filter((p): p is NoteQuizMatchPair => Boolean(p))
        .slice(0, 10);
      if (matchPairs.length < 2) continue;
      const awaitingAnswerKey =
        Boolean(item.awaitingAnswerKey) || matchPairs.some((p) => !p.right.trim());
      questions.push({
        id,
        type,
        prompt,
        ...(imageUrl ? { imageUrl } : {}),
        marks,
        awaitingAnswerKey,
        matchPairs,
      });
    }
  }

  const totalPossible = questions.reduce((sum, q) => sum + q.marks, 0);
  const rawPass = Number(obj.passMarks ?? (totalPossible > 0 ? Math.ceil(totalPossible * 0.5) : 0));
  const passMarks = Number.isFinite(rawPass)
    ? Math.max(0, Math.min(Math.max(totalPossible, 10000), Math.round(rawPass * 100) / 100))
    : 0;

  return {
    enabled: enabled && questions.length > 0,
    title: sanitizeTextInput(String(obj.title || ''), 140),
    placement,
    passMarks,
    revealAnswerOnWrong: Boolean(obj.revealAnswerOnWrong),
    carryCooldownKey,
    maxAttemptsBeforeCarry: 6,
    questions,
  };
}

export interface StudentQuestionDraftResponse {
  selectedOptionIndex?: number;
  textAnswer?: string;
  matchedPairs?: Record<string, string>;
}

function normalizeEvalText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[.,!?;:'"()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function evaluateQuestionResponse(
  question: NoteQuizQuestion,
  response: StudentQuestionDraftResponse | undefined
): {
  hasKey: boolean;
  isCorrect: boolean;
  hasInput: boolean;
  correctSummary: string;
  studentSummary: string;
} {
  const hasKey = questionHasAnswerKey(question);

  if (question.type === 'multiple_choice') {
    const options = question.options || [];
    const correctIdx = typeof question.correctOptionIndex === 'number' ? question.correctOptionIndex : -1;
    const correctLabel = hasKey && correctIdx >= 0 ? options[correctIdx] || '' : '';
    const chosen = response?.selectedOptionIndex;
    const hasInput = typeof chosen === 'number' && chosen >= 0 && chosen < options.length;
    const isCorrect = hasKey && hasInput && chosen === correctIdx;
    return {
      hasKey,
      isCorrect,
      hasInput,
      correctSummary: correctLabel,
      studentSummary: hasInput ? options[chosen!] || '' : '',
    };
  }

  if (question.type === 'short_answer') {
    const rawAns = (response?.textAnswer || '').trim();
    const normAns = normalizeEvalText(rawAns);
    const hasInput = normAns.length >= 2;
    const acceptables = (question.acceptableAnswers || []).map(normalizeEvalText).filter(Boolean);
    const keywords = (question.explanationKeywords || []).map(normalizeEvalText).filter(Boolean);
    const correctSummary = hasKey
      ? (question.acceptableAnswers && question.acceptableAnswers[0]) || keywords.join(', ') || ''
      : '';

    if (!hasInput) {
      return { hasKey, isCorrect: false, hasInput: false, correctSummary, studentSummary: '' };
    }

    let isCorrect = false;
    if (hasKey) {
      if (acceptables.some((acc) => normAns === acc || (acc.length >= 4 && normAns.includes(acc)))) {
        isCorrect = true;
      } else if (keywords.length > 0) {
        const hits = keywords.filter((kw) => normAns.includes(kw)).length;
        const needed = keywords.length === 1 ? 1 : Math.ceil(keywords.length * 0.6);
        isCorrect = hits >= needed;
      }
    }

    return {
      hasKey,
      isCorrect,
      hasInput,
      correctSummary,
      studentSummary: rawAns.slice(0, 400),
    };
  }

  // Matching items
  const pairs = question.matchPairs || [];
  const chosenMap = response?.matchedPairs || {};
  const hasInput = pairs.length > 0 && pairs.every((p) => Boolean((chosenMap[p.id] || '').trim()));
  const isCorrect =
    hasKey &&
    hasInput &&
    pairs.every(
      (p) => normalizeEvalText(chosenMap[p.id] || '') === normalizeEvalText(p.right)
    );
  const correctSummary = hasKey ? pairs.map((p) => `${p.left} -> ${p.right}`).join(' | ') : '';
  const studentSummary = pairs
    .map((p) => `${p.left} -> ${chosenMap[p.id] || '?'}`)
    .join(' | ')
    .slice(0, 240);

  return {
    hasKey,
    isCorrect,
    hasInput,
    correctSummary,
    studentSummary,
  };
}

export interface QuestionEvaluationFeedback {
  questionId: string;
  attemptedNow: boolean;
  isCorrect: boolean;
  pendingGrading?: boolean;
  lockedByCarry: boolean;
  carryUntilMs: number;
  wrongCount: number;
  attemptsRemaining: number;
  rawEarnedMarks: number;
  certifiedEarnedMarks: number;
  halfPenaltyApplied: boolean;
  correctSummary: string;
}

export interface QuizSubmissionGradeResult {
  questionStates: Record<string, NoteQuizQuestionProgress>;
  feedbackByQuestion: Record<string, QuestionEvaluationFeedback>;
  rawAttemptMarks: number;
  certifiedMarks: number;
  totalPossibleMarks: number;
  passMarks: number;
  passed: boolean;
  status: 'in_progress' | 'passed' | 'failed';
  unlockedMidway: boolean;
  unlockedBody: boolean;
  carryUntilMs: number;
  newlyTriggeredCarry: boolean;
  pendingQuestionCount: number;
  awaitingTeacherKey: boolean;
  collectedPendingNowCount: number;
}

function extractDraftFieldsForStorage(
  q: NoteQuizQuestion,
  draft: StudentQuestionDraftResponse | undefined,
  prev?: NoteQuizQuestionProgress
): {
  submittedOptionIndex?: number;
  submittedTextAnswer?: string;
  submittedMatchedPairs?: Record<string, string>;
} {
  if (q.type === 'multiple_choice') {
    const idx =
      typeof draft?.selectedOptionIndex === 'number'
        ? draft.selectedOptionIndex
        : prev?.submittedOptionIndex;
    return typeof idx === 'number' && idx >= 0 ? { submittedOptionIndex: idx } : {};
  }
  if (q.type === 'short_answer') {
    const txt = (draft?.textAnswer ?? prev?.submittedTextAnswer ?? '').trim().slice(0, 2000);
    return txt ? { submittedTextAnswer: txt } : {};
  }
  const map = draft?.matchedPairs ?? prev?.submittedMatchedPairs;
  if (map && Object.keys(map).length > 0) {
    return { submittedMatchedPairs: map };
  }
  return {};
}

export function gradeQuizSubmission(
  quiz: NoteQuizConfig,
  existingAttempt: NoteQuizAttemptRecord | null,
  responses: Record<string, StudentQuestionDraftResponse>,
  nowMs = Date.now()
): QuizSubmissionGradeResult {
  const maxWrongBeforeCarry = Math.max(1, quiz.maxAttemptsBeforeCarry || 6);
  const cooldownMs = getQuizCooldownMs(quiz.carryCooldownKey);
  const prevStates = existingAttempt?.questionStates || {};

  const nextStates: Record<string, NoteQuizQuestionProgress> = {};
  const feedbackByQuestion: Record<string, QuestionEvaluationFeedback> = {};

  let rawAttemptMarks = 0;
  let certifiedMarks = 0;
  let totalPossibleMarks = 0;
  let globalCarryUntilMs = 0;
  let newlyTriggeredCarry = false;
  let anyWrongOrKeyedFailedThisRound = false;
  let pendingQuestionCount = 0;
  let keyedQuestionCount = 0;
  let solvedKeyedCount = 0;
  let collectedPendingNowCount = 0;

  for (const q of quiz.questions) {
    const qMarks = Math.max(0, Number(q.marks) || 0);
    totalPossibleMarks += qMarks;
    const prev = prevStates[q.id];
    const baseWrong = prev?.wrongCount ?? 0;
    const prevCarryUntil = prev?.carryUntilMs ?? 0;
    const prevSolved = Boolean(prev?.answeredCorrectly);
    const prevHadWrong = Boolean(prev?.hadWrongAttempt);
    const hasKey = questionHasAnswerKey(q);
    const storedDraft = extractDraftFieldsForStorage(q, responses[q.id], prev);

    if (hasKey) {
      keyedQuestionCount += 1;
    } else {
      pendingQuestionCount += 1;
    }

    // If question has a key and was already solved correctly, keep its locked certified & raw marks (scaled to current qMarks)
    if (hasKey && prevSolved) {
      solvedKeyedCount += 1;
      const keptRaw = qMarks;
      const keptCertified = prevHadWrong ? Math.round(qMarks * 0.5 * 100) / 100 : qMarks;
      nextStates[q.id] = {
        questionId: q.id,
        wrongCount: baseWrong,
        carryUntilMs: 0,
        answeredCorrectly: true,
        hadWrongAttempt: prevHadWrong,
        rawEarnedMarks: keptRaw,
        certifiedEarnedMarks: keptCertified,
        lastAnswerSummary: prev?.lastAnswerSummary || '',
        pendingGrading: false,
        ...storedDraft,
      };
      rawAttemptMarks += keptRaw;
      certifiedMarks += keptCertified;
      feedbackByQuestion[q.id] = {
        questionId: q.id,
        attemptedNow: false,
        isCorrect: true,
        pendingGrading: false,
        lockedByCarry: false,
        carryUntilMs: 0,
        wrongCount: baseWrong,
        attemptsRemaining: Math.max(0, maxWrongBeforeCarry - baseWrong),
        rawEarnedMarks: keptRaw,
        certifiedEarnedMarks: keptCertified,
        halfPenaltyApplied: prevHadWrong,
        correctSummary: '',
      };
      continue;
    }

    // Active Carry lock check (only applies to keyed questions)
    if (hasKey && prevCarryUntil > nowMs) {
      globalCarryUntilMs = Math.max(globalCarryUntilMs, prevCarryUntil);
      nextStates[q.id] = {
        questionId: q.id,
        wrongCount: baseWrong,
        carryUntilMs: prevCarryUntil,
        answeredCorrectly: false,
        hadWrongAttempt: true,
        rawEarnedMarks: 0,
        certifiedEarnedMarks: 0,
        lastAnswerSummary: prev?.lastAnswerSummary || '',
        pendingGrading: false,
        ...storedDraft,
      };
      feedbackByQuestion[q.id] = {
        questionId: q.id,
        attemptedNow: false,
        isCorrect: false,
        pendingGrading: false,
        lockedByCarry: true,
        carryUntilMs: prevCarryUntil,
        wrongCount: baseWrong,
        attemptsRemaining: 0,
        rawEarnedMarks: 0,
        certifiedEarnedMarks: 0,
        halfPenaltyApplied: true,
        correctSummary: '',
      };
      continue;
    }

    const effectiveWrongCount = prevCarryUntil > 0 && prevCarryUntil <= nowMs ? 0 : baseWrong;
    const evalRes = evaluateQuestionResponse(q, responses[q.id]);

    // Case A: Teacher has NOT set a correct answer key yet -> collect student's draft without penalty
    if (!hasKey) {
      if (evalRes.hasInput) {
        collectedPendingNowCount += 1;
        nextStates[q.id] = {
          questionId: q.id,
          wrongCount: 0,
          carryUntilMs: 0,
          answeredCorrectly: false,
          hadWrongAttempt: false,
          rawEarnedMarks: 0,
          certifiedEarnedMarks: 0,
          lastAnswerSummary: evalRes.studentSummary,
          pendingGrading: true,
          ...storedDraft,
        };
        feedbackByQuestion[q.id] = {
          questionId: q.id,
          attemptedNow: true,
          isCorrect: false,
          pendingGrading: true,
          lockedByCarry: false,
          carryUntilMs: 0,
          wrongCount: 0,
          attemptsRemaining: maxWrongBeforeCarry,
          rawEarnedMarks: 0,
          certifiedEarnedMarks: 0,
          halfPenaltyApplied: false,
          correctSummary: '',
        };
      } else {
        const hadSavedPending = Boolean(
          prev?.pendingGrading ||
            prev?.lastAnswerSummary ||
            typeof prev?.submittedOptionIndex === 'number' ||
            prev?.submittedTextAnswer ||
            prev?.submittedMatchedPairs
        );
        nextStates[q.id] = {
          questionId: q.id,
          wrongCount: 0,
          carryUntilMs: 0,
          answeredCorrectly: false,
          hadWrongAttempt: false,
          rawEarnedMarks: 0,
          certifiedEarnedMarks: 0,
          lastAnswerSummary: prev?.lastAnswerSummary || '',
          pendingGrading: hadSavedPending,
          ...storedDraft,
        };
        feedbackByQuestion[q.id] = {
          questionId: q.id,
          attemptedNow: false,
          isCorrect: false,
          pendingGrading: hadSavedPending,
          lockedByCarry: false,
          carryUntilMs: 0,
          wrongCount: 0,
          attemptsRemaining: maxWrongBeforeCarry,
          rawEarnedMarks: 0,
          certifiedEarnedMarks: 0,
          halfPenaltyApplied: false,
          correctSummary: '',
        };
      }
      continue;
    }

    // Case B: Keyed question left blank on this submission
    if (!evalRes.hasInput) {
      nextStates[q.id] = {
        questionId: q.id,
        wrongCount: effectiveWrongCount,
        carryUntilMs: 0,
        answeredCorrectly: false,
        hadWrongAttempt: prevHadWrong,
        rawEarnedMarks: 0,
        certifiedEarnedMarks: 0,
        lastAnswerSummary: prev?.lastAnswerSummary || '',
        pendingGrading: false,
        ...storedDraft,
      };
      feedbackByQuestion[q.id] = {
        questionId: q.id,
        attemptedNow: false,
        isCorrect: false,
        pendingGrading: false,
        lockedByCarry: false,
        carryUntilMs: 0,
        wrongCount: effectiveWrongCount,
        attemptsRemaining: Math.max(0, maxWrongBeforeCarry - effectiveWrongCount),
        rawEarnedMarks: 0,
        certifiedEarnedMarks: 0,
        halfPenaltyApplied: prevHadWrong,
        correctSummary: evalRes.correctSummary,
      };
      continue;
    }

    // Case C: Keyed question answered cleanly this round
    if (evalRes.isCorrect) {
      solvedKeyedCount += 1;
      const halfPenalty = prevHadWrong;
      const earnedRaw = qMarks;
      const earnedCertified = halfPenalty ? Math.round(qMarks * 0.5 * 100) / 100 : qMarks;
      rawAttemptMarks += earnedRaw;
      certifiedMarks += earnedCertified;
      nextStates[q.id] = {
        questionId: q.id,
        wrongCount: effectiveWrongCount,
        carryUntilMs: 0,
        answeredCorrectly: true,
        hadWrongAttempt: prevHadWrong,
        rawEarnedMarks: earnedRaw,
        certifiedEarnedMarks: earnedCertified,
        lastAnswerSummary: evalRes.studentSummary,
        pendingGrading: false,
        ...storedDraft,
      };
      feedbackByQuestion[q.id] = {
        questionId: q.id,
        attemptedNow: true,
        isCorrect: true,
        pendingGrading: false,
        lockedByCarry: false,
        carryUntilMs: 0,
        wrongCount: effectiveWrongCount,
        attemptsRemaining: Math.max(0, maxWrongBeforeCarry - effectiveWrongCount),
        rawEarnedMarks: earnedRaw,
        certifiedEarnedMarks: earnedCertified,
        halfPenaltyApplied: halfPenalty,
        correctSummary: evalRes.correctSummary,
      };
    } else {
      anyWrongOrKeyedFailedThisRound = true;
      const nextWrong = effectiveWrongCount + 1;
      const hitCarry = nextWrong >= maxWrongBeforeCarry;
      const nextCarryUntil = hitCarry ? nowMs + cooldownMs : 0;
      if (hitCarry) {
        newlyTriggeredCarry = true;
        globalCarryUntilMs = Math.max(globalCarryUntilMs, nextCarryUntil);
      }
      nextStates[q.id] = {
        questionId: q.id,
        wrongCount: nextWrong,
        carryUntilMs: nextCarryUntil,
        answeredCorrectly: false,
        hadWrongAttempt: true,
        rawEarnedMarks: 0,
        certifiedEarnedMarks: 0,
        lastAnswerSummary: evalRes.studentSummary,
        pendingGrading: false,
        ...storedDraft,
      };
      feedbackByQuestion[q.id] = {
        questionId: q.id,
        attemptedNow: true,
        isCorrect: false,
        pendingGrading: false,
        lockedByCarry: hitCarry,
        carryUntilMs: nextCarryUntil,
        wrongCount: nextWrong,
        attemptsRemaining: Math.max(0, maxWrongBeforeCarry - nextWrong),
        rawEarnedMarks: 0,
        certifiedEarnedMarks: 0,
        halfPenaltyApplied: true,
        correctSummary: evalRes.correctSummary,
      };
    }
  }

  rawAttemptMarks = Math.round(rawAttemptMarks * 100) / 100;
  certifiedMarks = Math.min(rawAttemptMarks, Math.round(certifiedMarks * 100) / 100);
  totalPossibleMarks = Math.round(totalPossibleMarks * 100) / 100;

  const effectivePassMarks = Math.min(quiz.passMarks, totalPossibleMarks);
  const awaitingTeacherKey = pendingQuestionCount > 0;
  const allKeyedSolved = keyedQuestionCount > 0 && solvedKeyedCount === keyedQuestionCount;
  const passed =
    !awaitingTeacherKey &&
    quiz.questions.length > 0 &&
    (totalPossibleMarks > 0 ? rawAttemptMarks >= effectivePassMarks : allKeyedSolved);

  const status: 'in_progress' | 'passed' | 'failed' = passed
    ? 'passed'
    : awaitingTeacherKey && !anyWrongOrKeyedFailedThisRound
      ? 'in_progress'
      : anyWrongOrKeyedFailedThisRound
        ? 'failed'
        : 'in_progress';

  return {
    questionStates: nextStates,
    feedbackByQuestion,
    rawAttemptMarks,
    certifiedMarks,
    totalPossibleMarks,
    passMarks: effectivePassMarks,
    passed,
    status,
    unlockedMidway: passed,
    unlockedBody: passed || quiz.placement !== 'start',
    carryUntilMs: globalCarryUntilMs,
    newlyTriggeredCarry,
    pendingQuestionCount,
    awaitingTeacherKey,
    collectedPendingNowCount,
  };
}

export function extractDraftsFromAttempt(
  quiz: NoteQuizConfig,
  attempt: NoteQuizAttemptRecord
): Record<string, StudentQuestionDraftResponse> {
  const drafts: Record<string, StudentQuestionDraftResponse> = {};
  const states = attempt.questionStates || {};
  for (const q of quiz.questions) {
    const st = states[q.id];
    if (!st) continue;
    if (q.type === 'multiple_choice') {
      if (typeof st.submittedOptionIndex === 'number' && st.submittedOptionIndex >= 0) {
        drafts[q.id] = { selectedOptionIndex: st.submittedOptionIndex };
      } else if (st.lastAnswerSummary && q.options?.length) {
        const normSummary = normalizeEvalText(st.lastAnswerSummary);
        const matchIdx = q.options.findIndex((o) => normalizeEvalText(o) === normSummary);
        if (matchIdx >= 0) drafts[q.id] = { selectedOptionIndex: matchIdx };
      }
    } else if (q.type === 'short_answer') {
      const txt = (st.submittedTextAnswer || st.lastAnswerSummary || '').trim();
      if (txt) drafts[q.id] = { textAnswer: txt };
    } else if (q.type === 'matching') {
      if (st.submittedMatchedPairs && Object.keys(st.submittedMatchedPairs).length > 0) {
        drafts[q.id] = { matchedPairs: st.submittedMatchedPairs };
      }
    }
  }
  return drafts;
}

/**
 * Automatically re-grades a student's previously submitted answers when the teacher
 * later fills in missing answer keys or updates marks on a Slide quiz.
 */
export function regradeAttemptWithUpdatedQuiz(
  quiz: NoteQuizConfig,
  attempt: NoteQuizAttemptRecord
): { changed: boolean; gradeResult: QuizSubmissionGradeResult } {
  const prevStates = attempt.questionStates || {};
  const nextStates: Record<string, NoteQuizQuestionProgress> = {};
  const feedbackByQuestion: Record<string, QuestionEvaluationFeedback> = {};
  const maxWrongBeforeCarry = Math.max(1, quiz.maxAttemptsBeforeCarry || 6);

  let rawAttemptMarks = 0;
  let certifiedMarks = 0;
  let totalPossibleMarks = 0;
  let pendingQuestionCount = 0;
  let keyedQuestionCount = 0;
  let solvedKeyedCount = 0;
  let globalCarryUntilMs = 0;
  let anyChanged = false;

  const drafts = extractDraftsFromAttempt(quiz, attempt);

  for (const q of quiz.questions) {
    const qMarks = Math.max(0, Number(q.marks) || 0);
    totalPossibleMarks += qMarks;
    const prev = prevStates[q.id];
    const hasKey = questionHasAnswerKey(q);

    if (hasKey) keyedQuestionCount += 1;
    else pendingQuestionCount += 1;

    if (!prev) {
      nextStates[q.id] = {
        questionId: q.id,
        wrongCount: 0,
        carryUntilMs: 0,
        answeredCorrectly: false,
        hadWrongAttempt: false,
        rawEarnedMarks: 0,
        certifiedEarnedMarks: 0,
        lastAnswerSummary: '',
        pendingGrading: false,
      };
      continue;
    }

    const savedDraft = drafts[q.id];
    const storedDraftFields = extractDraftFieldsForStorage(q, savedDraft, prev);
    const prevHadWrong = Boolean(prev.hadWrongAttempt);
    const prevWrongCount = prev.wrongCount ?? 0;
    const prevCarry = prev.carryUntilMs ?? 0;
    if (prevCarry > 0) globalCarryUntilMs = Math.max(globalCarryUntilMs, prevCarry);

    if (!hasKey) {
      const stillPending = Boolean(
        prev.pendingGrading ||
          prev.lastAnswerSummary ||
          typeof savedDraft?.selectedOptionIndex === 'number' ||
          savedDraft?.textAnswer ||
          savedDraft?.matchedPairs
      );
      if (prev.answeredCorrectly || prev.rawEarnedMarks !== 0 || Boolean(prev.pendingGrading) !== stillPending) {
        anyChanged = true;
      }
      nextStates[q.id] = {
        questionId: q.id,
        wrongCount: 0,
        carryUntilMs: 0,
        answeredCorrectly: false,
        hadWrongAttempt: false,
        rawEarnedMarks: 0,
        certifiedEarnedMarks: 0,
        lastAnswerSummary: prev.lastAnswerSummary || '',
        pendingGrading: stillPending,
        ...storedDraftFields,
      };
      continue;
    }

    // Key is now present: if already solved, recalculate marks cleanly against updated qMarks
    if (prev.answeredCorrectly) {
      solvedKeyedCount += 1;
      const newRaw = qMarks;
      const newCert = prevHadWrong ? Math.round(qMarks * 0.5 * 100) / 100 : qMarks;
      if (newRaw !== prev.rawEarnedMarks || newCert !== prev.certifiedEarnedMarks || prev.pendingGrading) {
        anyChanged = true;
      }
      rawAttemptMarks += newRaw;
      certifiedMarks += newCert;
      nextStates[q.id] = {
        questionId: q.id,
        wrongCount: prevWrongCount,
        carryUntilMs: 0,
        answeredCorrectly: true,
        hadWrongAttempt: prevHadWrong,
        rawEarnedMarks: newRaw,
        certifiedEarnedMarks: newCert,
        lastAnswerSummary: prev.lastAnswerSummary || '',
        pendingGrading: false,
        ...storedDraftFields,
      };
      continue;
    }

    // Previously submitted while awaiting teacher key (or ungraded saved draft) — grade it automatically now!
    const evalRes = evaluateQuestionResponse(q, savedDraft);
    if ((prev.pendingGrading || (!prev.answeredCorrectly && prevWrongCount === 0)) && evalRes.hasInput) {
      anyChanged = true;
      if (evalRes.isCorrect) {
        solvedKeyedCount += 1;
        const newRaw = qMarks;
        const newCert = prevHadWrong ? Math.round(qMarks * 0.5 * 100) / 100 : qMarks;
        rawAttemptMarks += newRaw;
        certifiedMarks += newCert;
        nextStates[q.id] = {
          questionId: q.id,
          wrongCount: prevWrongCount,
          carryUntilMs: 0,
          answeredCorrectly: true,
          hadWrongAttempt: prevHadWrong,
          rawEarnedMarks: newRaw,
          certifiedEarnedMarks: newCert,
          lastAnswerSummary: evalRes.studentSummary || prev.lastAnswerSummary || '',
          pendingGrading: false,
          ...storedDraftFields,
        };
      } else {
        const nextWrong = Math.max(1, prevWrongCount + 1);
        nextStates[q.id] = {
          questionId: q.id,
          wrongCount: nextWrong,
          carryUntilMs: prevCarry,
          answeredCorrectly: false,
          hadWrongAttempt: true,
          rawEarnedMarks: 0,
          certifiedEarnedMarks: 0,
          lastAnswerSummary: evalRes.studentSummary || prev.lastAnswerSummary || '',
          pendingGrading: false,
          ...storedDraftFields,
        };
      }
      continue;
    }

    nextStates[q.id] = {
      ...prev,
      pendingGrading: false,
      ...storedDraftFields,
    };
  }

  rawAttemptMarks = Math.round(rawAttemptMarks * 100) / 100;
  certifiedMarks = Math.min(rawAttemptMarks, Math.round(certifiedMarks * 100) / 100);
  totalPossibleMarks = Math.round(totalPossibleMarks * 100) / 100;

  const effectivePassMarks = Math.min(quiz.passMarks, totalPossibleMarks);
  const awaitingTeacherKey = pendingQuestionCount > 0;
  const allKeyedSolved = keyedQuestionCount > 0 && solvedKeyedCount === keyedQuestionCount;
  const passed =
    !awaitingTeacherKey &&
    quiz.questions.length > 0 &&
    (totalPossibleMarks > 0 ? rawAttemptMarks >= effectivePassMarks : allKeyedSolved);

  const status: 'in_progress' | 'passed' | 'failed' = passed
    ? 'passed'
    : awaitingTeacherKey
      ? 'in_progress'
      : Object.values(nextStates).some((s) => s.wrongCount > 0 && !s.answeredCorrectly)
        ? 'failed'
        : 'in_progress';

  for (const q of quiz.questions) {
    const st = nextStates[q.id];
    feedbackByQuestion[q.id] = {
      questionId: q.id,
      attemptedNow: false,
      isCorrect: Boolean(st?.answeredCorrectly),
      pendingGrading: Boolean(st?.pendingGrading),
      lockedByCarry: Boolean(st && st.carryUntilMs > Date.now()),
      carryUntilMs: st?.carryUntilMs || 0,
      wrongCount: st?.wrongCount || 0,
      attemptsRemaining: Math.max(0, maxWrongBeforeCarry - (st?.wrongCount || 0)),
      rawEarnedMarks: st?.rawEarnedMarks || 0,
      certifiedEarnedMarks: st?.certifiedEarnedMarks || 0,
      halfPenaltyApplied: Boolean(st?.hadWrongAttempt),
      correctSummary: '',
    };
  }

  const changed =
    anyChanged ||
    rawAttemptMarks !== attempt.rawAttemptMarks ||
    certifiedMarks !== attempt.certifiedMarks ||
    totalPossibleMarks !== attempt.totalPossibleMarks ||
    effectivePassMarks !== attempt.passMarks ||
    status !== attempt.status ||
    pendingQuestionCount !== (attempt.pendingQuestionCount ?? 0) ||
    awaitingTeacherKey !== Boolean(attempt.awaitingTeacherKey);

  return {
    changed,
    gradeResult: {
      questionStates: nextStates,
      feedbackByQuestion,
      rawAttemptMarks,
      certifiedMarks,
      totalPossibleMarks,
      passMarks: effectivePassMarks,
      passed,
      status,
      unlockedMidway: passed,
      unlockedBody: passed || quiz.placement !== 'start',
      carryUntilMs: globalCarryUntilMs,
      newlyTriggeredCarry: false,
      pendingQuestionCount,
      awaitingTeacherKey,
      collectedPendingNowCount: 0,
    },
  };
}

export function sortMchartNotesList(notes: MchartNote[]): MchartNote[] {
  return [...notes].sort((a, b) => {
    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
      return a.isPinned ? -1 : 1;
    }
    const aHasOrder = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder);
    const bHasOrder = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder);
    if (aHasOrder && bHasOrder && a.sortOrder !== b.sortOrder) {
      return (a.sortOrder as number) - (b.sortOrder as number);
    }
    if (aHasOrder && !bHasOrder) return -1;
    if (!aHasOrder && bHasOrder) return 1;

    const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
    const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
    return bMs - aMs;
  });
}

export function sanitizeNoteTitleAlign(align?: string): NoteTitleAlign {
  if (align === 'center' || align === 'right') return align;
  return 'left';
}

export interface ParsedNotesQuizResult {
  questions: NoteQuizQuestion[];
  cleanNotesBody: string;
  detectedCount: number;
}



export function parseQuizQuestionsFromRawNotes(rawText: string): ParsedNotesQuizResult {
  const normalized = (rawText || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const questions: NoteQuizQuestion[] = [];
  const keptLines: string[] = [];

  const isQuizSectionHeader = (line: string): boolean =>
    /^(?:#{1,4}\s*)?(?:maswali|quiz|mtihani|majaribio|jaribio|questions?|exercises?|check\s*your\s*understanding|tathmini)(?:\s*\([^)]*\))?[:\s]*$/i.test(
      line.trim()
    );

  const matchQuestionStart = (
    line: string,
    insideQuizSection: boolean
  ): { prompt: string } | null => {
    const trimmed = line.trim();
    if (!trimmed) return null;
    // Explicit question tags: "Swali 1:", "Q1.", "Question 2:", "Swali:"
    const explicitTag = trimmed.match(
      /^(?:\*\*|#+\s*)?(?:swali(?:\s+la)?\s*\d*|question\s*\d*|q\s*\d+)[:.)\-\s]+(.+)$/i
    );
    if (explicitTag && explicitTag[1].trim().length >= 3) {
      return { prompt: explicitTag[1].replace(/\*\*$/g, '').trim() };
    }

    // Numbered items ending with '?' OR inside a dedicated Quiz/Maswali section OR followed by A)/B) options
    const numbered = trimmed.match(/^(\d{1,2})[.)]\s+(.+)$/);
    if (numbered) {
      const candidate = numbered[2].trim();
      if (insideQuizSection || candidate.includes('?')) {
        return { prompt: candidate };
      }
      return { prompt: candidate };
    }

    // Standalone interrogative line ending in '?' (when clearly a question, >= 8 chars, not markdown heading/url)
    if (
      insideQuizSection &&
      trimmed.endsWith('?') &&
      trimmed.length >= 8 &&
      !/^https?:\/\//i.test(trimmed)
    ) {
      return { prompt: trimmed };
    }

    return null;
  };

  const matchOptionLine = (
    line: string
  ): { letter: string; text: string; markedCorrect: boolean } | null => {
    const trimmed = line.trim();
    const m = trimmed.match(/^(?:\(?([a-hA-H])[.)\]]|([a-hA-H])[.)])\s+(.+)$/);
    if (!m) return null;
    const letter = (m[1] || m[2] || 'A').toUpperCase();
    let text = m[3].trim();
    let markedCorrect = false;
    if (
      /^\*|\*$|\[correct\]|\(correct\)|\(sahihi\)|\[sahihi\]|✓|✅/i.test(text)
    ) {
      markedCorrect = true;
      text = text
        .replace(/^\*+|\*+$/g, '')
        .replace(/\s*(?:\[correct\]|\(correct\)|\(sahihi\)|\[sahihi\]|✓|✅)\s*/gi, ' ')
        .trim();
    }
    if (!text) return null;
    return { letter, text, markedCorrect };
  };

  const matchAnswerHintLine = (
    line: string
  ): { value: string; hintType: 'answer' | 'keywords' | 'marks' } | null => {
    const trimmed = line.trim();
    const ansMatch = trimmed.match(
      /^(?:\*\*)?(?:jibu\s*sahihi|jibu|majibu|answer|correct\s*answer|ans|key)[:.\-\s]+(.+?)(?:\*\*)?$/i
    );
    if (ansMatch) {
      return { value: ansMatch[1].trim(), hintType: 'answer' };
    }
    const kwMatch = trimmed.match(/^(?:keywords?|maneno\s*muhimu)[:.\-\s]+(.+)$/i);
    if (kwMatch) {
      return { value: kwMatch[1].trim(), hintType: 'keywords' };
    }
    const marksMatch = trimmed.match(/^(?:marks?|alama)[:.\-\s]+(\d+(?:\.\d+)?)/i);
    if (marksMatch) {
      return { value: marksMatch[1].trim(), hintType: 'marks' };
    }
    return null;
  };

  const matchPairLine = (line: string): { left: string; right: string } | null => {
    const trimmed = line.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '');
    const m = trimmed.match(/^(.+?)\s*(?:->|=>|<->|↔|==)\s*(.+)$/);
    if (!m) return null;
    const left = m[1].trim();
    const right = m[2].trim();
    if (!left || !right) return null;
    return { left, right };
  };

  let insideQuizSection = false;
  let i = 0;

  while (i < lines.length && questions.length < 30) {
    const line = lines[i];
    const trimmed = line.trim();

    if (isQuizSectionHeader(trimmed)) {
      insideQuizSection = true;
      i++;
      continue;
    }

    // Also allow standalone "Maswali:" check even after blank lines; exit section only if a clear markdown ## prose heading appears
    if (/^#{2,3}\s+/.test(trimmed) && !isQuizSectionHeader(trimmed)) {
      insideQuizSection = false;
    }

    const qStart = matchQuestionStart(line, insideQuizSection);
    // For numbered items outside a quiz header, only treat them as quiz questions if they end with '?'
    // OR have MCQ options / Jibu line / matching pairs immediately following!
    if (qStart) {
      let j = i + 1;
      const collectedOptions: { letter: string; text: string; markedCorrect: boolean }[] = [];
      const collectedPairs: { left: string; right: string }[] = [];
      let answerText = '';
      let extraKeywords: string[] = [];
      let explicitMarks = 10;
      let sawTrailingAnswerOrPair = false;

      // Consume up to 14 lookahead lines belonging to this question
      while (j < lines.length) {
        const nextLine = lines[j];
        const nextTrim = nextLine.trim();
        if (!nextTrim) {
          // Stop on blank line if we already collected options/pairs/answer
          if (collectedOptions.length > 0 || collectedPairs.length > 0 || sawTrailingAnswerOrPair) {
            j++;
            break;
          }
          j++;
          continue;
        }
        if (isQuizSectionHeader(nextTrim)) break;

        const opt = matchOptionLine(nextLine);
        if (opt && collectedOptions.length < 8) {
          collectedOptions.push(opt);
          j++;
          continue;
        }

        const ans = matchAnswerHintLine(nextLine);
        if (ans) {
          sawTrailingAnswerOrPair = true;
          if (ans.hintType === 'answer') answerText = ans.value;
          else if (ans.hintType === 'keywords') {
            extraKeywords = ans.value
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
          } else if (ans.hintType === 'marks') {
            const mNum = Number(ans.value);
            if (Number.isFinite(mNum) && mNum >= 1) explicitMarks = Math.round(mNum);
          }
          j++;
          continue;
        }

        const pair = matchPairLine(nextLine);
        if (pair && collectedOptions.length === 0 && collectedPairs.length < 10) {
          collectedPairs.push(pair);
          sawTrailingAnswerOrPair = true;
          j++;
          continue;
        }

        // Next question starts
        if (matchQuestionStart(nextLine, insideQuizSection)) {
          break;
        }
        break;
      }

      const looksLikeExplicitNumberedOutside =
        /^\d{1,2}[.)]\s+/.test(trimmed) &&
        !insideQuizSection &&
        !qStart.prompt.includes('?') &&
        collectedOptions.length < 2 &&
        collectedPairs.length < 2 &&
        !sawTrailingAnswerOrPair;

      if (!looksLikeExplicitNumberedOutside) {
        const qId = `q_auto_${questions.length + 1}_${Date.now().toString().slice(-4)}`;
        const inlineMarksMatch = qStart.prompt.match(/\[(\d+)\s*(?:marks?|alama)\]\s*$/i);
        if (inlineMarksMatch) {
          explicitMarks = Math.max(1, Number(inlineMarksMatch[1]));
        }
        const cleanPrompt = qStart.prompt.replace(/\[(\d+)\s*(?:marks?|alama)\]\s*$/i, '').trim();

        if (collectedOptions.length >= 2) {
          let correctOptionIndex = collectedOptions.findIndex((o) => o.markedCorrect);
          if (correctOptionIndex < 0 && answerText) {
            const letterOnly = answerText.match(/^([A-H])(?:[.)\s]|$)/i);
            if (letterOnly) {
              const targetLetter = letterOnly[1].toUpperCase();
              correctOptionIndex = collectedOptions.findIndex((o) => o.letter === targetLetter);
            }
            if (correctOptionIndex < 0) {
              const lowerAns = answerText.toLowerCase();
              correctOptionIndex = collectedOptions.findIndex(
                (o) =>
                  o.text.toLowerCase() === lowerAns ||
                  o.text.toLowerCase().includes(lowerAns) ||
                  lowerAns.includes(o.text.toLowerCase())
              );
            }
          }
          const awaitingKey = correctOptionIndex < 0;

          questions.push({
            id: qId,
            type: 'multiple_choice',
            prompt: cleanPrompt,
            marks: explicitMarks,
            awaitingAnswerKey: awaitingKey,
            options: collectedOptions.map((o) => o.text),
            correctOptionIndex: awaitingKey ? -1 : correctOptionIndex,
          });
          i = j;
          continue;
        }

        if (collectedPairs.length >= 2) {
          questions.push({
            id: qId,
            type: 'matching',
            prompt: cleanPrompt || 'Oanisha vipengele vifuatavyo kwa usahihi:',
            marks: explicitMarks,
            awaitingAnswerKey: false,
            matchPairs: collectedPairs.map((p, idx) => ({
              id: `p_${questions.length + 1}_${idx + 1}`,
              left: p.left,
              right: p.right,
            })),
          });
          i = j;
          continue;
        }

        // Written Short Answer
        if (cleanPrompt.endsWith('?') || insideQuizSection || sawTrailingAnswerOrPair) {
          const acceptableAnswers = answerText
            ? answerText
                .split(/\||;/g)
                .map((s) => s.trim())
                .filter(Boolean)
            : [];
          const keywords = extraKeywords.length > 0 ? extraKeywords : [];
          const awaitingKey = acceptableAnswers.length === 0 && keywords.length === 0;

          questions.push({
            id: qId,
            type: 'short_answer',
            prompt: cleanPrompt,
            marks: explicitMarks,
            awaitingAnswerKey: awaitingKey,
            acceptableAnswers,
            explanationKeywords: keywords,
            rubricHint: awaitingKey ? 'Andika jibu fupi la ufafanuzi.' : '',
          });
          i = j;
          continue;
        }
      }
    }

    keptLines.push(line);
    i++;
  }

  const cleanNotesBody = keptLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    questions,
    cleanNotesBody,
    detectedCount: questions.length,
  };
}

export function percentageToGradeAndPoints(pct: number): {
  grade: string;
  points: number;
  remark: string;
} {
  const safePct = Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
  if (safePct >= 80) return { grade: 'A', points: 4.0, remark: 'DISTINCTION' };
  if (safePct >= 70) return { grade: 'B+', points: 3.5, remark: 'VERY GOOD' };
  if (safePct >= 60) return { grade: 'B', points: 3.0, remark: 'CREDIT' };
  if (safePct >= 50) return { grade: 'C', points: 2.0, remark: 'PASS' };
  if (safePct >= 40) return { grade: 'D', points: 1.0, remark: 'CONDITIONAL PASS' };
  return { grade: 'F', points: 0.0, remark: 'FAIL' };
}

export function gradeStringToPoints(rawGrade: string): number {
  const normalized = rawGrade.trim().toUpperCase();
  if (normalized.startsWith('A')) return 4.0;
  if (normalized.startsWith('B+')) return 3.5;
  if (normalized.startsWith('B-') || normalized.startsWith('B')) return 3.0;
  if (normalized.startsWith('C+')) return 2.5;
  if (normalized.startsWith('C')) return 2.0;
  if (normalized.startsWith('D')) return 1.0;
  return 0.0;
}

export function gpaToOverallGrade(gpa: number): { grade: string; remark: string } {
  if (gpa >= 3.7) return { grade: 'A', remark: 'DISTINCTION' };
  if (gpa >= 3.2) return { grade: 'B+', remark: 'VERY GOOD' };
  if (gpa >= 2.7) return { grade: 'B', remark: 'CREDIT' };
  if (gpa >= 2.0) return { grade: 'C', remark: 'PASS' };
  if (gpa >= 1.0) return { grade: 'D', remark: 'CONDITIONAL PASS' };
  return { grade: 'F', remark: 'FAIL' };
}

export function computeGpaAndOverallGrade(
  courses: Array<{ grade: string }>
): {
  gpaValue: number;
  gpaText: string;
  grade: string;
  remark: string;
  gradeText: string;
} {
  const valid = courses.filter((c) => c.grade && c.grade.trim().length > 0);
  if (valid.length === 0) {
    return {
      gpaValue: 0,
      gpaText: '0.00 / 4.0',
      grade: 'C',
      remark: 'PASS',
      gradeText: 'C (PASS)',
    };
  }
  const sum = valid.reduce((acc, c) => acc + gradeStringToPoints(c.grade), 0);
  const gpa = Math.round((sum / valid.length) * 100) / 100;
  const overall = gpaToOverallGrade(gpa);
  return {
    gpaValue: gpa,
    gpaText: `${gpa.toFixed(2)} / 4.0`,
    grade: overall.grade,
    remark: overall.remark,
    gradeText: `${overall.grade} (${overall.remark})`,
  };
}

export function buildCourseResultsFromProgress(records: SlideProgressSummary[]): {
  courseResults: CertificateCourseResult[];
  gpaText: string;
  gradeText: string;
  gpaValue: number;
} {
  const courseResults: CertificateCourseResult[] = records.slice(0, 20).map((rec, idx) => {
    const pct =
      rec.totalPossibleMarks > 0
        ? Math.round((rec.certifiedMarks / rec.totalPossibleMarks) * 100)
        : 0;
    const mapped = percentageToGradeAndPoints(pct);
    const remark = rec.status === 'passed' ? (pct >= 80 ? 'DISTINCTION' : 'PASS') : 'IN PROGRESS';
    return {
      id: `course_${idx + 1}`,
      courseName: (rec.noteTitle || `COURSE ${idx + 1}`).toUpperCase(),
      grade: mapped.grade,
      remark,
    };
  });
  const computed = computeGpaAndOverallGrade(courseResults);
  return {
    courseResults,
    gpaText: computed.gpaText,
    gradeText: computed.gradeText,
    gpaValue: computed.gpaValue,
  };
}


