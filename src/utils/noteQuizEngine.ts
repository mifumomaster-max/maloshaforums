import {
  CertificateCourseResult,
  MchartCourse,
  MchartNote,
  NoteLessonSlotKind,
  NoteQuizAssessmentRole,
  NoteQuizAttemptRecord,
  NoteQuizCheckpoint,
  NoteQuizCheckpointProgress,
  NoteQuizConfig,
  NoteQuizCooldownKey,
  NoteQuizExamPaperHeader,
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

function sanitizeQuestionsArray(rawList: unknown[], idPrefix = 'q', limit = 40): NoteQuizQuestion[] {
  const questions: NoteQuizQuestion[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < Math.min(rawList.length, limit); i++) {
    const item = rawList[i] as Record<string, unknown> | null;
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

    let id =
      sanitizeTextInput(String(item.id || `${idPrefix}_${i + 1}`), 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
      `${idPrefix}_${i + 1}`;
    while (seenIds.has(id)) {
      id = `${id}_${i + 1}`;
    }
    seenIds.add(id);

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

  return questions;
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

  const rawCheckpoints = Array.isArray(obj.checkpoints) ? obj.checkpoints : [];
  let checkpoints: NoteQuizCheckpoint[] | undefined;
  let questions: NoteQuizQuestion[] = [];

  if (rawCheckpoints.length > 0) {
    const cleanCheckpoints: NoteQuizCheckpoint[] = [];
    const seenChkIds = new Set<string>();
    const seenQIds = new Set<string>();

    for (let cIdx = 0; cIdx < Math.min(rawCheckpoints.length, 20); cIdx++) {
      const cRaw = rawCheckpoints[cIdx] as Record<string, unknown> | null;
      if (!cRaw || typeof cRaw !== 'object') continue;
      let chkId =
        sanitizeTextInput(String(cRaw.id || `chk_${cIdx + 1}`), 48).replace(/[^a-zA-Z0-9_-]/g, '') ||
        `chk_${cIdx + 1}`;
      while (seenChkIds.has(chkId)) {
        chkId = `${chkId}_${cIdx + 1}`;
      }
      seenChkIds.add(chkId);

      const chkPlacement: NoteQuizPlacement =
        cRaw.placement === 'start' || cRaw.placement === 'middle' || cRaw.placement === 'end'
          ? cRaw.placement
          : placement;
      const chkKey: NoteQuizCooldownKey =
        typeof cRaw.carryCooldownKey === 'string' && validKeys.has(cRaw.carryCooldownKey as NoteQuizCooldownKey)
          ? (cRaw.carryCooldownKey as NoteQuizCooldownKey)
          : carryCooldownKey;

      const chkQuestions = sanitizeQuestionsArray(
        Array.isArray(cRaw.questions) ? cRaw.questions : [],
        `${chkId}_q`,
        35
      );
      const chkTotal = chkQuestions.reduce((sum, q) => sum + q.marks, 0);
      const rawChkPass = Number(
        cRaw.passMarks ?? (chkTotal > 0 ? Math.ceil(chkTotal * 0.5) : 0)
      );
      const chkPass = Number.isFinite(rawChkPass)
        ? Math.max(0, Math.min(Math.max(chkTotal, 10000), Math.round(rawChkPass * 100) / 100))
        : 0;

      cleanCheckpoints.push({
        id: chkId,
        title: sanitizeTextInput(String(cRaw.title || ''), 120),
        placement: chkPlacement,
        passMarks: chkPass,
        revealAnswerOnWrong:
          typeof cRaw.revealAnswerOnWrong === 'boolean'
            ? cRaw.revealAnswerOnWrong
            : Boolean(obj.revealAnswerOnWrong),
        carryCooldownKey: chkKey,
        maxAttemptsBeforeCarry: 6,
        questions: chkQuestions,
      });

      for (const q of chkQuestions) {
        if (!seenQIds.has(q.id)) {
          seenQIds.add(q.id);
          questions.push(q);
        }
      }
    }

    if (cleanCheckpoints.length > 0) {
      checkpoints = cleanCheckpoints;
    }
  }

  if (!checkpoints || checkpoints.length === 0) {
    const rawQuestions = Array.isArray(obj.questions) ? obj.questions : [];
    questions = sanitizeQuestionsArray(rawQuestions, 'q', 60);
  }

  const totalPossible = questions.reduce((sum, q) => sum + q.marks, 0);
  const checkpointPassSum = checkpoints
    ? checkpoints.reduce((sum, c) => sum + (c.questions.length > 0 ? c.passMarks : 0), 0)
    : undefined;
  const rawPass = Number(
    checkpoints && checkpoints.length > 1
      ? checkpointPassSum
      : obj.passMarks ?? (totalPossible > 0 ? Math.ceil(totalPossible * 0.5) : 0)
  );
  const passMarks = Number.isFinite(rawPass)
    ? Math.max(0, Math.min(Math.max(totalPossible, 10000), Math.round(rawPass * 100) / 100))
    : 0;

  const assessmentRole: NoteQuizAssessmentRole | undefined =
    obj.assessmentRole === 'practice' ||
    obj.assessmentRole === 'ca_exercise' ||
    obj.assessmentRole === 'final_exam'
      ? obj.assessmentRole
      : undefined;

  let examPaperHeader: NoteQuizExamPaperHeader | undefined;
  if (obj.examPaperHeader && typeof obj.examPaperHeader === 'object') {
    const hdr = obj.examPaperHeader as Record<string, unknown>;
    const isNectaStyle = Boolean(hdr.isNectaStyle);
    const institutionName = sanitizeTextInput(String(hdr.institutionName || ''), 160);
    const examTitle = sanitizeTextInput(String(hdr.examTitle || ''), 160);
    const subjectCode = sanitizeTextInput(String(hdr.subjectCode || ''), 60);
    const timeAllowed = sanitizeTextInput(String(hdr.timeAllowed || ''), 60);
    const instructions = sanitizeTextInput(String(hdr.instructions || ''), 360);
    if (
      isNectaStyle ||
      institutionName ||
      examTitle ||
      subjectCode ||
      timeAllowed ||
      instructions
    ) {
      examPaperHeader = {
        isNectaStyle,
        ...(institutionName ? { institutionName } : {}),
        ...(examTitle ? { examTitle } : {}),
        ...(subjectCode ? { subjectCode } : {}),
        ...(timeAllowed ? { timeAllowed } : {}),
        ...(instructions ? { instructions } : {}),
      };
    }
  }

  return {
    enabled: enabled && questions.length > 0,
    title: sanitizeTextInput(String(obj.title || ''), 140),
    placement: checkpoints && checkpoints.length === 1 ? checkpoints[0].placement : placement,
    passMarks,
    revealAnswerOnWrong: Boolean(obj.revealAnswerOnWrong),
    carryCooldownKey,
    maxAttemptsBeforeCarry: 6,
    ...(assessmentRole ? { assessmentRole } : {}),
    ...(examPaperHeader ? { examPaperHeader } : {}),
    questions,
    ...(checkpoints && checkpoints.length > 0 ? { checkpoints } : {}),
  };
}

export function getQuizCheckpoints(
  quiz: NoteQuizConfig | null | undefined,
  includeEmpty = false
): NoteQuizCheckpoint[] {
  if (!quiz) return [];
  if (Array.isArray(quiz.checkpoints) && quiz.checkpoints.length > 0) {
    return includeEmpty
      ? quiz.checkpoints
      : quiz.checkpoints.filter((c) => Array.isArray(c.questions) && c.questions.length > 0);
  }
  if (!includeEmpty && (!quiz.questions || quiz.questions.length === 0)) {
    return [];
  }
  return [
    {
      id: 'chk_default',
      title: quiz.title || '',
      placement: quiz.placement || 'end',
      passMarks: quiz.passMarks || 0,
      revealAnswerOnWrong: Boolean(quiz.revealAnswerOnWrong),
      carryCooldownKey: quiz.carryCooldownKey || '1h',
      maxAttemptsBeforeCarry: quiz.maxAttemptsBeforeCarry || 6,
      questions: quiz.questions || [],
    },
  ];
}

export const INLINE_QUIZ_MARKER_LINE_REGEX = /^\[\[QUIZ(?::([a-zA-Z0-9_-]+))?\]\]$/i;
export const INLINE_QUIZ_MARKER_ANY_REGEX = /\[\[QUIZ(?::([a-zA-Z0-9_-]+))?\]\]/gi;

export function stripInlineQuizMarkers(body: string): string {
  return (body || '')
    .replace(/\r\n/g, '\n')
    .replace(/^[ \t]*\[\[QUIZ(?::[a-zA-Z0-9_-]+)?\]\][ \t]*$/gim, '')
    .replace(/\[\[QUIZ(?::[a-zA-Z0-9_-]+)?\]\]/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitMarkdownTextAtMidpoint(text: string): [string, string] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines.length < 4) return [text, ''];
  const midTarget = Math.floor(text.length * 0.48);
  let bestSplitLine = Math.floor(lines.length / 2);
  let bestDist = Infinity;
  let runningChars = 0;
  let inFence = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (trimmed.startsWith('```') || trimmed.startsWith('~~~')) {
      inFence = !inFence;
    }
    runningChars += lines[i].length + 1;
    if (!inFence && i >= 1 && i < lines.length - 1 && !trimmed) {
      const dist = Math.abs(runningChars - midTarget);
      if (dist < bestDist) {
        bestDist = dist;
        bestSplitLine = i;
      }
    }
  }

  const top = lines.slice(0, bestSplitLine).join('\n').trim();
  const bottom = lines.slice(bestSplitLine).join('\n').trim();
  return [top, bottom];
}

export type NoteQuizBodySegment =
  | { kind: 'text'; body: string; segmentIndex: number }
  | {
      kind: 'checkpoint';
      checkpoint: NoteQuizCheckpoint;
      checkpointIndex: number;
      isInlineMarker: boolean;
    };

export function splitNoteBodyByQuizCheckpoints(
  body: string,
  quiz: NoteQuizConfig | null | undefined
): NoteQuizBodySegment[] {
  const checkpoints = getQuizCheckpoints(quiz, false);
  const rawBody = (body || '').replace(/\r\n/g, '\n');

  if (!quiz || !quiz.enabled || checkpoints.length === 0) {
    const cleaned = stripInlineQuizMarkers(rawBody);
    return cleaned ? [{ kind: 'text', body: cleaned, segmentIndex: 0 }] : [];
  }

  // Scan body line-by-line (skipping fenced code blocks) to locate explicit [[QUIZ:id]] markers
  const lines = rawBody.split('\n');
  const rawSegments: Array<
    | { kind: 'text'; body: string }
    | { kind: 'marker'; tokenId: string }
  > = [];

  let bufferLines: string[] = [];
  let inFence = false;
  let fenceDelim = '';

  const flushBuffer = () => {
    const text = bufferLines.join('\n').trim();
    if (text) rawSegments.push({ kind: 'text', body: text });
    bufferLines = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const fenceOpen = trimmed.match(/^(```|~~~)/);
    if (fenceOpen) {
      if (!inFence) {
        inFence = true;
        fenceDelim = fenceOpen[1];
      } else if (trimmed.startsWith(fenceDelim)) {
        inFence = false;
        fenceDelim = '';
      }
      bufferLines.push(line);
      continue;
    }

    if (!inFence) {
      const standaloneMatch = trimmed.match(INLINE_QUIZ_MARKER_LINE_REGEX);
      if (standaloneMatch) {
        flushBuffer();
        rawSegments.push({ kind: 'marker', tokenId: (standaloneMatch[1] || '').trim() });
        continue;
      }

      if (/\[\[QUIZ(?::([a-zA-Z0-9_-]+))?\]\]/i.test(line)) {
        const parts = line.split(/(\[\[QUIZ(?::[a-zA-Z0-9_-]+)?\]\])/gi);
        for (const part of parts) {
          const inlineMatch = part.trim().match(INLINE_QUIZ_MARKER_LINE_REGEX);
          if (inlineMatch) {
            flushBuffer();
            rawSegments.push({ kind: 'marker', tokenId: (inlineMatch[1] || '').trim() });
          } else if (part.trim()) {
            bufferLines.push(part);
          }
        }
        continue;
      }
    }

    bufferLines.push(line);
  }
  flushBuffer();

  // Resolve markers -> checkpoints
  const usedCheckpointIds = new Set<string>();
  const resolvedList: Array<
    | { kind: 'text'; body: string }
    | { kind: 'checkpoint'; checkpoint: NoteQuizCheckpoint; checkpointIndex: number; isInlineMarker: boolean }
  > = [];

  const findNextUnusedCheckpoint = () =>
    checkpoints.findIndex((c) => !usedCheckpointIds.has(c.id));

  for (const seg of rawSegments) {
    if (seg.kind === 'text') {
      resolvedList.push(seg);
      continue;
    }
    let matchIdx = -1;
    if (seg.tokenId) {
      matchIdx = checkpoints.findIndex(
        (c) => c.id === seg.tokenId && !usedCheckpointIds.has(c.id)
      );
    }
    if (matchIdx < 0) {
      matchIdx = findNextUnusedCheckpoint();
    }
    if (matchIdx >= 0) {
      const chk = checkpoints[matchIdx];
      usedCheckpointIds.add(chk.id);
      resolvedList.push({
        kind: 'checkpoint',
        checkpoint: chk,
        checkpointIndex: matchIdx,
        isInlineMarker: true,
      });
    }
  }

  // Handle checkpoints without an explicit inline marker
  const unplaced = checkpoints
    .map((chk, idx) => ({ chk, idx }))
    .filter(({ chk }) => !usedCheckpointIds.has(chk.id));

  const startUnplaced = unplaced.filter((u) => u.chk.placement === 'start');
  const middleUnplaced = unplaced.filter((u) => u.chk.placement === 'middle');
  const endUnplaced = unplaced.filter((u) => u.chk.placement === 'end');

  // If there's an unplaced 'middle' checkpoint and at least one text block, split the first text block cleanly
  if (middleUnplaced.length > 0) {
    const firstTextIdx = resolvedList.findIndex((s) => s.kind === 'text');
    if (firstTextIdx >= 0) {
      const targetText = (resolvedList[firstTextIdx] as { kind: 'text'; body: string }).body;
      const [topHalf, bottomHalf] = splitMarkdownTextAtMidpoint(targetText);
      const midItems = middleUnplaced.map((m) => ({
        kind: 'checkpoint' as const,
        checkpoint: m.chk,
        checkpointIndex: m.idx,
        isInlineMarker: false,
      }));
      const replacement: typeof resolvedList = [];
      if (topHalf) replacement.push({ kind: 'text', body: topHalf });
      replacement.push(...midItems);
      if (bottomHalf) replacement.push({ kind: 'text', body: bottomHalf });
      resolvedList.splice(firstTextIdx, 1, ...replacement);
    } else {
      middleUnplaced.forEach((m) =>
        resolvedList.push({
          kind: 'checkpoint',
          checkpoint: m.chk,
          checkpointIndex: m.idx,
          isInlineMarker: false,
        })
      );
    }
  }

  const finalRaw = [
    ...startUnplaced.map((u) => ({
      kind: 'checkpoint' as const,
      checkpoint: u.chk,
      checkpointIndex: u.idx,
      isInlineMarker: false,
    })),
    ...resolvedList,
    ...endUnplaced.map((u) => ({
      kind: 'checkpoint' as const,
      checkpoint: u.chk,
      checkpointIndex: u.idx,
      isInlineMarker: false,
    })),
  ];

  // Assign contiguous text segment indices
  let textIdx = 0;
  return finalRaw.map((item) => {
    if (item.kind === 'text') {
      return { kind: 'text', body: item.body, segmentIndex: textIdx++ };
    }
    return item;
  });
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
  checkpointStates?: Record<string, NoteQuizCheckpointProgress>;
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

  const checkpoints = getQuizCheckpoints(quiz, false);
  const chkSummary =
    checkpoints.length > 0
      ? summarizeCheckpointStatesFromQuestionStates(checkpoints, nextStates)
      : null;

  const effectivePassMarks = chkSummary
    ? chkSummary.passMarks
    : Math.min(quiz.passMarks, totalPossibleMarks);
  const awaitingTeacherKey = pendingQuestionCount > 0;
  const allKeyedSolved = keyedQuestionCount > 0 && solvedKeyedCount === keyedQuestionCount;
  const legacyPassed =
    !awaitingTeacherKey &&
    quiz.questions.length > 0 &&
    (totalPossibleMarks > 0 ? rawAttemptMarks >= effectivePassMarks : allKeyedSolved);

  const finalPassed = chkSummary ? chkSummary.allPassed : legacyPassed;
  const finalStatus: 'in_progress' | 'passed' | 'failed' = finalPassed
    ? 'passed'
    : awaitingTeacherKey && !(chkSummary ? chkSummary.anyFailed : false)
      ? 'in_progress'
      : (chkSummary ? chkSummary.anyFailed : Object.values(nextStates).some((s) => s.wrongCount > 0 && !s.answeredCorrectly))
        ? 'failed'
        : 'in_progress';
  const checkpointStates = chkSummary ? chkSummary.checkpointStates : undefined;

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

  return {
    changed:
      anyChanged ||
      rawAttemptMarks !== attempt.rawAttemptMarks ||
      certifiedMarks !== attempt.certifiedMarks ||
      totalPossibleMarks !== attempt.totalPossibleMarks ||
      effectivePassMarks !== attempt.passMarks ||
      finalStatus !== attempt.status ||
      pendingQuestionCount !== (attempt.pendingQuestionCount ?? 0) ||
      awaitingTeacherKey !== Boolean(attempt.awaitingTeacherKey) ||
      JSON.stringify(checkpointStates || {}) !== JSON.stringify(attempt.checkpointStates || {}),
    gradeResult: {
      questionStates: nextStates,
      ...(checkpointStates ? { checkpointStates } : {}),
      feedbackByQuestion,
      rawAttemptMarks,
      certifiedMarks,
      totalPossibleMarks,
      passMarks: effectivePassMarks,
      passed: finalPassed,
      status: finalStatus,
      unlockedMidway: finalPassed,
      unlockedBody: finalPassed || quiz.placement !== 'start',
      carryUntilMs: globalCarryUntilMs,
      newlyTriggeredCarry: false,
      pendingQuestionCount,
      awaitingTeacherKey,
      collectedPendingNowCount: 0,
    },
  };
}

function summarizeCheckpointStatesFromQuestionStates(
  checkpoints: NoteQuizCheckpoint[],
  questionStates: Record<string, NoteQuizQuestionProgress>
): {
  checkpointStates: Record<string, NoteQuizCheckpointProgress>;
  rawAttemptMarks: number;
  certifiedMarks: number;
  totalPossibleMarks: number;
  passMarks: number;
  pendingQuestionCount: number;
  awaitingTeacherKey: boolean;
  carryUntilMs: number;
  allPassed: boolean;
  anyFailed: boolean;
} {
  const checkpointStates: Record<string, NoteQuizCheckpointProgress> = {};
  let rawAttemptMarks = 0;
  let certifiedMarks = 0;
  let totalPossibleMarks = 0;
  let totalPassMarks = 0;
  let pendingQuestionCount = 0;
  let carryUntilMs = 0;
  let allPassed = checkpoints.length > 0;
  let anyFailed = false;

  for (const chk of checkpoints) {
    let chkRaw = 0;
    let chkCert = 0;
    let chkTotal = 0;
    let chkPending = 0;
    let chkKeyed = 0;
    let chkSolved = 0;
    let chkCarry = 0;
    let chkHasWrong = false;

    for (const q of chk.questions) {
      const qMarks = Math.max(0, Number(q.marks) || 0);
      chkTotal += qMarks;
      const st = questionStates[q.id];
      const hasKey = questionHasAnswerKey(q);
      if (hasKey) chkKeyed += 1;
      else chkPending += 1;

      if (st?.carryUntilMs && st.carryUntilMs > chkCarry) {
        chkCarry = st.carryUntilMs;
      }
      if (hasKey && st?.answeredCorrectly) {
        chkSolved += 1;
        chkRaw += st.rawEarnedMarks ?? qMarks;
        chkCert += st.certifiedEarnedMarks ?? (st.hadWrongAttempt ? Math.round(qMarks * 0.5 * 100) / 100 : qMarks);
      } else if (st && st.wrongCount > 0 && !st.answeredCorrectly) {
        chkHasWrong = true;
      }
    }

    chkRaw = Math.round(chkRaw * 100) / 100;
    chkCert = Math.min(chkRaw, Math.round(chkCert * 100) / 100);
    chkTotal = Math.round(chkTotal * 100) / 100;
    const chkPass = Math.min(chk.passMarks, chkTotal);
    const chkAwaiting = chkPending > 0;
    const allKeyedSolved = chkKeyed > 0 && chkSolved === chkKeyed;
    const chkPassed =
      !chkAwaiting &&
      chk.questions.length > 0 &&
      (chkTotal > 0 ? chkRaw >= chkPass : allKeyedSolved);

    const chkStatus: 'in_progress' | 'passed' | 'failed' = chkPassed
      ? 'passed'
      : chkAwaiting && !chkHasWrong
        ? 'in_progress'
        : chkHasWrong
          ? 'failed'
          : 'in_progress';

    if (!chkPassed) allPassed = false;
    if (chkStatus === 'failed') anyFailed = true;

    checkpointStates[chk.id] = {
      checkpointId: chk.id,
      status: chkStatus,
      rawAttemptMarks: chkRaw,
      certifiedMarks: chkCert,
      totalPossibleMarks: chkTotal,
      passMarks: chkPass,
      pendingQuestionCount: chkPending,
      awaitingTeacherKey: chkAwaiting,
      carryUntilMs: chkCarry,
    };

    rawAttemptMarks += chkRaw;
    certifiedMarks += chkCert;
    totalPossibleMarks += chkTotal;
    totalPassMarks += chkPass;
    pendingQuestionCount += chkPending;
    carryUntilMs = Math.max(carryUntilMs, chkCarry);
  }

  return {
    checkpointStates,
    rawAttemptMarks: Math.round(rawAttemptMarks * 100) / 100,
    certifiedMarks: Math.round(certifiedMarks * 100) / 100,
    totalPossibleMarks: Math.round(totalPossibleMarks * 100) / 100,
    passMarks: Math.round(totalPassMarks * 100) / 100,
    pendingQuestionCount,
    awaitingTeacherKey: pendingQuestionCount > 0,
    carryUntilMs,
    allPassed,
    anyFailed,
  };
}

export function isCheckpointPassed(
  checkpoint: NoteQuizCheckpoint,
  attempt: NoteQuizAttemptRecord | null | undefined,
  fullQuiz?: NoteQuizConfig | null
): boolean {
  if (!attempt) return false;
  const saved = attempt.checkpointStates?.[checkpoint.id];
  if (saved) return saved.status === 'passed';

  // Legacy single-checkpoint attempts (created before checkpointStates existed)
  const checkpoints = getQuizCheckpoints(fullQuiz, false);
  if (checkpoints.length <= 1) {
    return attempt.status === 'passed';
  }

  const summary = summarizeCheckpointStatesFromQuestionStates([checkpoint], attempt.questionStates || {});
  return summary.allPassed;
}

export function areAllCheckpointsPassed(
  quiz: NoteQuizConfig | null | undefined,
  attempt: NoteQuizAttemptRecord | null | undefined
): boolean {
  const checkpoints = getQuizCheckpoints(quiz, false);
  if (checkpoints.length === 0) return true;
  return checkpoints.every((c) => isCheckpointPassed(c, attempt, quiz));
}

export function checkpointToSubQuizConfig(
  checkpoint: NoteQuizCheckpoint,
  parentQuiz: NoteQuizConfig
): NoteQuizConfig {
  return {
    enabled: parentQuiz.enabled && checkpoint.questions.length > 0,
    title: checkpoint.title || parentQuiz.title || '',
    placement: checkpoint.placement,
    passMarks: checkpoint.passMarks,
    revealAnswerOnWrong: checkpoint.revealAnswerOnWrong,
    carryCooldownKey: checkpoint.carryCooldownKey,
    maxAttemptsBeforeCarry: checkpoint.maxAttemptsBeforeCarry || 6,
    ...(parentQuiz.assessmentRole ? { assessmentRole: parentQuiz.assessmentRole } : {}),
    ...(parentQuiz.examPaperHeader ? { examPaperHeader: parentQuiz.examPaperHeader } : {}),
    questions: checkpoint.questions,
  };
}

export function gradeCheckpointSubmission(
  fullQuiz: NoteQuizConfig,
  checkpointId: string,
  existingAttempt: NoteQuizAttemptRecord | null,
  responses: Record<string, StudentQuestionDraftResponse>,
  nowMs = Date.now()
): QuizSubmissionGradeResult {
  const checkpoints = getQuizCheckpoints(fullQuiz, false);
  const targetChk = checkpoints.find((c) => c.id === checkpointId) || checkpoints[0];
  if (!targetChk) {
    return gradeQuizSubmission(fullQuiz, existingAttempt, responses, nowMs);
  }

  const subQuiz = checkpointToSubQuizConfig(targetChk, fullQuiz);
  const subResult = gradeQuizSubmission(subQuiz, existingAttempt, responses, nowMs);

  const mergedQuestionStates: Record<string, NoteQuizQuestionProgress> = {
    ...(existingAttempt?.questionStates || {}),
    ...subResult.questionStates,
  };

  const summary = summarizeCheckpointStatesFromQuestionStates(checkpoints, mergedQuestionStates);
  const overallStatus: 'in_progress' | 'passed' | 'failed' = summary.allPassed
    ? 'passed'
    : summary.anyFailed
      ? 'failed'
      : 'in_progress';

  const firstStartChk = checkpoints.find((c) => c.placement === 'start');
  const unlockedBody = firstStartChk
    ? summary.checkpointStates[firstStartChk.id]?.status === 'passed'
    : true;

  return {
    questionStates: mergedQuestionStates,
    checkpointStates: summary.checkpointStates,
    feedbackByQuestion: subResult.feedbackByQuestion,
    rawAttemptMarks: summary.rawAttemptMarks,
    certifiedMarks: summary.certifiedMarks,
    totalPossibleMarks: summary.totalPossibleMarks,
    passMarks: summary.passMarks,
    passed: summary.allPassed,
    status: overallStatus,
    unlockedMidway: summary.allPassed,
    unlockedBody,
    carryUntilMs: Math.max(subResult.carryUntilMs, summary.carryUntilMs),
    newlyTriggeredCarry: subResult.newlyTriggeredCarry,
    pendingQuestionCount: summary.pendingQuestionCount,
    awaitingTeacherKey: summary.awaitingTeacherKey,
    collectedPendingNowCount: subResult.collectedPendingNowCount,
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
  checkpoints: NoteQuizCheckpoint[];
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
  let lastSectionHeading = '';
  let currentGroupIdx = -1;
  const groups: Array<{
    title: string;
    questions: NoteQuizQuestion[];
  }> = [];

  const ensureActiveGroup = (): number => {
    if (currentGroupIdx < 0) {
      groups.push({
        title: lastSectionHeading
          ? `Maswali: ${lastSectionHeading}`.slice(0, 120)
          : `Kituo cha Maswali ${groups.length + 1}`,
        questions: [],
      });
      currentGroupIdx = groups.length - 1;
      keptLines.push(`__MCHART_QUIZ_GROUP_${currentGroupIdx}__`);
    }
    return currentGroupIdx;
  };

  let i = 0;

  while (i < lines.length && questions.length < 60) {
    const line = lines[i];
    const trimmed = line.trim();

    if (isQuizSectionHeader(trimmed)) {
      insideQuizSection = true;
      i++;
      continue;
    }

    // Also allow exiting a quiz section when a clear markdown prose heading appears
    if (/^#{1,3}\s+/.test(trimmed) && !isQuizSectionHeader(trimmed)) {
      insideQuizSection = false;
      lastSectionHeading = trimmed.replace(/^#{1,3}\s+/, '').trim();
    } else if (
      trimmed.length >= 4 &&
      trimmed.length <= 75 &&
      /^(sehemu|somo|chapter|part|unit|module|topic|mada)\b/i.test(trimmed)
    ) {
      lastSectionHeading = trimmed.replace(/:$/, '').trim();
    }

    const qStart = matchQuestionStart(line, insideQuizSection);
    if (qStart) {
      let j = i + 1;
      const collectedOptions: { letter: string; text: string; markedCorrect: boolean }[] = [];
      const collectedPairs: { left: string; right: string }[] = [];
      let answerText = '';
      let extraKeywords: string[] = [];
      let explicitMarks = 10;
      let sawTrailingAnswerOrPair = false;

      while (j < lines.length) {
        const nextLine = lines[j];
        const nextTrim = nextLine.trim();
        if (!nextTrim) {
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
        const gIdx = ensureActiveGroup();
        const qId = `q_auto_${gIdx + 1}_${questions.length + 1}_${Date.now().toString().slice(-4)}`;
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

          const parsedQ: NoteQuizQuestion = {
            id: qId,
            type: 'multiple_choice',
            prompt: cleanPrompt,
            marks: explicitMarks,
            awaitingAnswerKey: awaitingKey,
            options: collectedOptions.map((o) => o.text),
            correctOptionIndex: awaitingKey ? -1 : correctOptionIndex,
          };
          questions.push(parsedQ);
          groups[gIdx].questions.push(parsedQ);
          i = j;
          continue;
        }

        if (collectedPairs.length >= 2) {
          const parsedQ: NoteQuizQuestion = {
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
          };
          questions.push(parsedQ);
          groups[gIdx].questions.push(parsedQ);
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

          const parsedQ: NoteQuizQuestion = {
            id: qId,
            type: 'short_answer',
            prompt: cleanPrompt,
            marks: explicitMarks,
            awaitingAnswerKey: awaitingKey,
            acceptableAnswers,
            explanationKeywords: keywords,
            rubricHint: awaitingKey ? 'Andika jibu fupi la ufafanuzi.' : '',
          };
          questions.push(parsedQ);
          groups[gIdx].questions.push(parsedQ);
          i = j;
          continue;
        }
      }
    }

    // Any real non-empty prose line closes an active question group so subsequent sections start a fresh checkpoint
    if (trimmed) {
      currentGroupIdx = -1;
      insideQuizSection = false;
    }
    keptLines.push(line);
    i++;
  }

  const stamp = Date.now().toString().slice(-5);
  const checkpoints: NoteQuizCheckpoint[] = [];
  const tokenRegex = /^__MCHART_QUIZ_GROUP_(\d+)__$/;
  const hasRealContentBefore = (idxInKept: number): boolean =>
    keptLines
      .slice(0, idxInKept)
      .some((l) => l.trim().length > 0 && !tokenRegex.test(l.trim()));
  const hasRealContentAfter = (idxInKept: number): boolean =>
    keptLines
      .slice(idxInKept + 1)
      .some((l) => l.trim().length > 0 && !tokenRegex.test(l.trim()));

  const finalLines: string[] = [];
  for (let k = 0; k < keptLines.length; k++) {
    const trimmedKept = keptLines[k].trim();
    const tMatch = trimmedKept.match(tokenRegex);
    if (!tMatch) {
      finalLines.push(keptLines[k]);
      continue;
    }
    const gIdx = Number(tMatch[1]);
    const grp = groups[gIdx];
    if (!grp || grp.questions.length === 0) continue;

    const before = hasRealContentBefore(k);
    const after = hasRealContentAfter(k);
    const chkId = `chk_auto_${gIdx + 1}_${stamp}`;
    const totalGrpMarks = grp.questions.reduce((s, q) => s + q.marks, 0);
    const placement: NoteQuizPlacement = !before && after ? 'start' : before && !after ? 'end' : 'middle';

    checkpoints.push({
      id: chkId,
      title: grp.title,
      placement,
      passMarks: totalGrpMarks > 0 ? Math.ceil(totalGrpMarks * 0.5) : 0,
      revealAnswerOnWrong: false,
      carryCooldownKey: '1h',
      maxAttemptsBeforeCarry: 6,
      questions: grp.questions,
    });

    if (before && after) {
      finalLines.push('');
      finalLines.push(`[[QUIZ:${chkId}]]`);
      finalLines.push('');
    }
  }

  const cleanNotesBody = finalLines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    questions,
    checkpoints,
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

export interface CaAndFinalSummary {
  hasCa: boolean;
  caCount: number;
  caEarnedRaw: number;
  caPossibleRaw: number;
  caOutOf40: number;
  hasFinal: boolean;
  finalCount: number;
  finalEarnedRaw: number;
  finalPossibleRaw: number;
  finalOutOf60: number;
  totalOutOf100: number;
  effectivePercent: number;
  combinedGrade: { grade: string; points: number; remark: string };
}

export function resolveRecordAssessmentRole(
  rec: SlideProgressSummary,
  notesById?: Map<string, MchartNote>
): NoteQuizAssessmentRole {
  if (
    rec.assessmentRole === 'practice' ||
    rec.assessmentRole === 'ca_exercise' ||
    rec.assessmentRole === 'final_exam'
  ) {
    return rec.assessmentRole;
  }
  const matchedNoteRole = notesById?.get(rec.noteId)?.quiz?.assessmentRole;
  if (
    matchedNoteRole === 'practice' ||
    matchedNoteRole === 'ca_exercise' ||
    matchedNoteRole === 'final_exam'
  ) {
    return matchedNoteRole;
  }
  return 'ca_exercise';
}

export function computeCaAndFinalSummary(
  records: SlideProgressSummary[],
  notesById?: Map<string, MchartNote>
): CaAndFinalSummary {
  let caCount = 0;
  let caEarnedRaw = 0;
  let caPossibleRaw = 0;
  let finalCount = 0;
  let finalEarnedRaw = 0;
  let finalPossibleRaw = 0;

  for (const rec of records) {
    const role = resolveRecordAssessmentRole(rec, notesById);
    const possible = Math.max(0, Number(rec.totalPossibleMarks) || 0);
    const earned = Math.min(possible, Math.max(0, Number(rec.certifiedMarks) || 0));

    if (role === 'practice') continue;
    if (role === 'final_exam') {
      finalCount += 1;
      finalEarnedRaw += earned;
      finalPossibleRaw += possible;
    } else {
      caCount += 1;
      caEarnedRaw += earned;
      caPossibleRaw += possible;
    }
  }

  const hasCa = caCount > 0;
  const hasFinal = finalCount > 0;
  const caOutOf40 =
    caPossibleRaw > 0
      ? Math.min(40, Math.round((caEarnedRaw / caPossibleRaw) * 400) / 10)
      : 0;
  const finalOutOf60 =
    finalPossibleRaw > 0
      ? Math.min(60, Math.round((finalEarnedRaw / finalPossibleRaw) * 600) / 10)
      : 0;
  const totalOutOf100 = Math.min(100, Math.round((caOutOf40 + finalOutOf60) * 10) / 10);

  let effectivePercent = 0;
  if (hasCa && hasFinal) {
    effectivePercent = Math.round(totalOutOf100);
  } else if (hasFinal) {
    effectivePercent = Math.round((finalOutOf60 / 60) * 100);
  } else if (hasCa) {
    effectivePercent = Math.round((caOutOf40 / 40) * 100);
  } else {
    const rawTotalPossible = records.reduce((s, r) => s + (r.totalPossibleMarks || 0), 0);
    const rawTotalEarned = records.reduce((s, r) => s + (r.certifiedMarks || 0), 0);
    effectivePercent =
      rawTotalPossible > 0 ? Math.round((rawTotalEarned / rawTotalPossible) * 100) : 0;
  }

  return {
    hasCa,
    caCount,
    caEarnedRaw: Math.round(caEarnedRaw * 10) / 10,
    caPossibleRaw: Math.round(caPossibleRaw * 10) / 10,
    caOutOf40,
    hasFinal,
    finalCount,
    finalEarnedRaw: Math.round(finalEarnedRaw * 10) / 10,
    finalPossibleRaw: Math.round(finalPossibleRaw * 10) / 10,
    finalOutOf60,
    totalOutOf100,
    effectivePercent,
    combinedGrade: percentageToGradeAndPoints(effectivePercent),
  };
}

export function buildCourseResultsFromProgress(
  records: SlideProgressSummary[],
  notesById?: Map<string, MchartNote>,
  courseIdFilter?: string
): {
  courseResults: CertificateCourseResult[];
  gpaText: string;
  gradeText: string;
  gpaValue: number;
  summary: CaAndFinalSummary;
} {
  const scopedRecords = courseIdFilter
    ? records.filter((rec) => {
        const linked = notesById?.get(rec.noteId);
        const cid = rec.courseId || linked?.courseId || '';
        return cid === courseIdFilter;
      })
    : records;

  const sortedRecords = [...scopedRecords].sort((a, b) => {
    const na = notesById?.get(a.noteId);
    const nb = notesById?.get(b.noteId);
    const slotA = resolveCurriculumMeta(a, na);
    const slotB = resolveCurriculumMeta(b, nb);
    return compareCurriculumSlots(slotA, slotB);
  });

  const summary = computeCaAndFinalSummary(sortedRecords, notesById);

  const courseResults: CertificateCourseResult[] = sortedRecords.slice(0, 14).map((rec, idx) => {
    const pct =
      rec.totalPossibleMarks > 0
        ? Math.round((rec.certifiedMarks / rec.totalPossibleMarks) * 100)
        : 0;
    const mapped = percentageToGradeAndPoints(pct);
    const role = resolveRecordAssessmentRole(rec, notesById);
    const linked = notesById?.get(rec.noteId);
    const meta = resolveCurriculumMeta(rec, linked);
    const slotTag =
      meta.slotKind === 'final_exam'
        ? '[FINAL 60] '
        : meta.slotKind === 'level_exam'
          ? `[L${meta.levelNumber || 1} EXAM] `
          : meta.courseId && meta.levelNumber > 0
            ? `[L${meta.levelNumber}·K${meta.sessionNumber || 1}] `
            : '';
    const rolePrefix = role === 'final_exam' ? 'FINAL · ' : role === 'ca_exercise' ? 'CA · ' : '';
    const baseRemark = rec.status === 'passed' ? (pct >= 80 ? 'DISTINCTION' : 'PASS') : 'IN PROGRESS';
    return {
      id: `course_${idx + 1}`,
      courseName: `${slotTag}${rec.noteTitle || `COURSE ${idx + 1}`}`.toUpperCase(),
      grade: mapped.grade,
      remark: `${rolePrefix}${baseRemark}`,
    };
  });

  if (summary.hasCa || summary.hasFinal) {
    if (summary.hasCa) {
      const caPct = Math.round((summary.caOutOf40 / 40) * 100);
      courseResults.push({
        id: 'summary_ca_40',
        courseName: `CONTINUOUS ASSESSMENT (CA ${summary.caOutOf40}/40)`,
        grade: percentageToGradeAndPoints(caPct).grade,
        remark: `${summary.caCount} ASSESSMENTS`,
      });
    }
    if (summary.hasFinal) {
      const finalPct = Math.round((summary.finalOutOf60 / 60) * 100);
      courseResults.push({
        id: 'summary_final_60',
        courseName: `FINAL COURSE EXAMINATION (${summary.finalOutOf60}/60)`,
        grade: percentageToGradeAndPoints(finalPct).grade,
        remark: `TOTAL ${summary.totalOutOf100}/100`,
      });
    }
  }

  const computed = computeGpaAndOverallGrade(courseResults);
  if (summary.hasCa && summary.hasFinal) {
    const cg = summary.combinedGrade;
    return {
      courseResults,
      gpaText: `${cg.points.toFixed(2)} / 4.0`,
      gradeText: `${cg.grade} (${summary.totalOutOf100}/100 · ${cg.remark})`,
      gpaValue: cg.points,
      summary,
    };
  }

  return {
    courseResults,
    gpaText: computed.gpaText,
    gradeText: computed.gradeText,
    gpaValue: computed.gpaValue,
    summary,
  };
}

interface ResolvedCurriculumMeta {
  courseId: string;
  courseTitle: string;
  levelNumber: number;
  sessionNumber: number;
  slotKind: NoteLessonSlotKind;
}

function resolveCurriculumMeta(
  rec: Pick<
    SlideProgressSummary,
    'courseId' | 'courseTitle' | 'levelNumber' | 'sessionNumber' | 'lessonSlotKind' | 'assessmentRole'
  >,
  note?: MchartNote
): ResolvedCurriculumMeta {
  const courseId = String(note?.courseId || rec.courseId || '').trim();
  const courseTitle = String(note?.courseTitle || rec.courseTitle || '').trim();
  const rawKind = note?.lessonSlotKind || rec.lessonSlotKind;
  const role = note?.quiz?.assessmentRole || rec.assessmentRole;
  const slotKind: NoteLessonSlotKind =
    rawKind === 'final_exam' || role === 'final_exam'
      ? 'final_exam'
      : rawKind === 'level_exam'
        ? 'level_exam'
        : 'session';
  const rawLevel = Number(note?.levelNumber ?? rec.levelNumber ?? 0);
  const rawSession = Number(note?.sessionNumber ?? rec.sessionNumber ?? 0);
  const levelNumber =
    slotKind === 'final_exam'
      ? 0
      : Number.isFinite(rawLevel) && rawLevel >= 1
        ? Math.min(30, Math.round(rawLevel))
        : courseId
          ? 1
          : 0;
  const sessionNumber =
    slotKind === 'session'
      ? Number.isFinite(rawSession) && rawSession >= 1
        ? Math.min(10, Math.round(rawSession))
        : courseId
          ? 1
          : 0
      : 0;
  return {
    courseId,
    courseTitle,
    levelNumber,
    sessionNumber,
    slotKind,
  };
}

function compareCurriculumSlots(a: ResolvedCurriculumMeta, b: ResolvedCurriculumMeta): number {
  const kindWeight = (k: NoteLessonSlotKind) =>
    k === 'final_exam' ? 2 : k === 'level_exam' ? 1 : 0;
  const rankA = a.slotKind === 'final_exam' ? 999 : a.levelNumber || 1;
  const rankB = b.slotKind === 'final_exam' ? 999 : b.levelNumber || 1;
  if (rankA !== rankB) return rankA - rankB;
  const kwA = kindWeight(a.slotKind);
  const kwB = kindWeight(b.slotKind);
  if (kwA !== kwB) return kwA - kwB;
  return (a.sessionNumber || 0) - (b.sessionNumber || 0);
}

export function getCourseNotesOrdered(notes: MchartNote[], courseId: string): MchartNote[] {
  if (!courseId) return [];
  return notes
    .filter((n) => n.courseId === courseId && !n.isArchived)
    .sort((a, b) => {
      const slotA = resolveCurriculumMeta({}, a);
      const slotB = resolveCurriculumMeta({}, b);
      const cmp = compareCurriculumSlots(slotA, slotB);
      if (cmp !== 0) return cmp;
      const aHasOrder = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder);
      const bHasOrder = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder);
      if (aHasOrder && bHasOrder && a.sortOrder !== b.sortOrder) {
        return (a.sortOrder as number) - (b.sortOrder as number);
      }
      const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
      return aMs - bMs;
    });
}

export function getNoteCurriculumSlotLabel(note: MchartNote, isSw: boolean): string {
  if (!note.courseId) return '';
  const kind =
    note.lessonSlotKind ||
    (note.quiz?.assessmentRole === 'final_exam' ? 'final_exam' : 'session');
  if (kind === 'final_exam') {
    return isSw ? 'Mtihani wa Mwisho (60 Marks)' : 'Final Course Exam (60 Marks)';
  }
  const lvl = Math.max(1, Number(note.levelNumber) || 1);
  if (kind === 'level_exam') {
    return isSw ? `Level ${lvl} · Mtihani wa Level` : `Level ${lvl} · Level Exam`;
  }
  const ses = Math.max(1, Number(note.sessionNumber) || 1);
  return isSw ? `Level ${lvl} · Kipindi ${ses}` : `Level ${lvl} · Session ${ses}`;
}

export interface NoteCurriculumAccessResult {
  locked: boolean;
  blockerNote: MchartNote | null;
  reasonSw: string;
  reasonEn: string;
}

export function evaluateNoteCurriculumAccess(
  note: MchartNote,
  allNotes: MchartNote[],
  passedNoteIds: Set<string>,
  isBypassed: boolean
): NoteCurriculumAccessResult {
  if (isBypassed) {
    return { locked: false, blockerNote: null, reasonSw: '', reasonEn: '' };
  }

  // 1. Explicit prerequisite note check
  if (note.prerequisiteNoteId && !passedNoteIds.has(note.prerequisiteNoteId)) {
    const explicitBlocker = allNotes.find((n) => n.id === note.prerequisiteNoteId) || null;
    if (explicitBlocker) {
      return {
        locked: true,
        blockerNote: explicitBlocker,
        reasonSw: `Jibu na ufaulu "${explicitBlocker.title}" kwanza ndipo ufungue hatua hii.`,
        reasonEn: `Pass "${explicitBlocker.title}" first to unlock this lesson.`,
      };
    }
  }

  // 2. Dynamic Course Level -> Session -> Level Exam -> Final Exam sequential check
  if (!note.courseId) {
    return { locked: false, blockerNote: null, reasonSw: '', reasonEn: '' };
  }

  const ordered = getCourseNotesOrdered(allNotes, note.courseId);
  const targetIdx = ordered.findIndex((n) => n.id === note.id);
  const currentMeta = resolveCurriculumMeta({}, note);

  const priorNotes =
    targetIdx >= 0
      ? ordered.slice(0, targetIdx)
      : ordered.filter((candidate) => compareCurriculumSlots(resolveCurriculumMeta({}, candidate), currentMeta) < 0);

  // Any earlier session/level exam within the same course that carries a quiz must be passed first
  for (const prev of priorNotes) {
    const hasQuiz = Boolean(prev.quiz?.enabled && prev.quiz.questions.length > 0);
    if (!hasQuiz) continue;
    if (!passedNoteIds.has(prev.id)) {
      const slotSw = getNoteCurriculumSlotLabel(prev, true);
      const slotEn = getNoteCurriculumSlotLabel(prev, false);
      const isLevelExam = prev.lessonSlotKind === 'level_exam';
      return {
        locked: true,
        blockerNote: prev,
        reasonSw: isLevelExam
          ? `Faulu ${slotSw} ("${prev.title}") kwanza ili kufungua Level inayofuata.`
          : `Jibu na ufaulu maswali ya ${slotSw} ("${prev.title}") ili kwenda hatua inayofuata.`,
        reasonEn: isLevelExam
          ? `Pass ${slotEn} ("${prev.title}") first to unlock the next level.`
          : `Complete and pass ${slotEn} ("${prev.title}") to unlock the next step.`,
      };
    }
  }

  return { locked: false, blockerNote: null, reasonSw: '', reasonEn: '' };
}

export interface CourseTranscriptItem {
  rec: SlideProgressSummary;
  note?: MchartNote;
  levelNumber: number;
  sessionNumber: number;
  slotKind: NoteLessonSlotKind;
  role: NoteQuizAssessmentRole;
}

export interface CourseTranscriptLevelGroup {
  levelNumber: number;
  items: CourseTranscriptItem[];
  levelExam?: CourseTranscriptItem;
}

export interface CourseTranscriptGroup {
  courseId: string;
  courseTitle: string;
  courseCode: string;
  totalLevels: number;
  levels: CourseTranscriptLevelGroup[];
  finalExams: CourseTranscriptItem[];
  allRecords: SlideProgressSummary[];
  summary: CaAndFinalSummary;
  gpaText: string;
  gradeText: string;
}

export function groupProgressByCourse(
  records: SlideProgressSummary[],
  notesById: Map<string, MchartNote>,
  coursesById?: Map<string, MchartCourse>
): {
  courseGroups: CourseTranscriptGroup[];
  standaloneRecords: SlideProgressSummary[];
} {
  const byCourse = new Map<
    string,
    {
      courseTitle: string;
      courseCode: string;
      totalLevels: number;
      items: CourseTranscriptItem[];
    }
  >();
  const standaloneRecords: SlideProgressSummary[] = [];

  for (const rec of records) {
    const linked = notesById.get(rec.noteId);
    const meta = resolveCurriculumMeta(rec, linked);
    if (!meta.courseId) {
      standaloneRecords.push(rec);
      continue;
    }

    const courseObj = coursesById?.get(meta.courseId);
    const group = byCourse.get(meta.courseId) || {
      courseTitle: courseObj?.title || meta.courseTitle || 'Academic Course',
      courseCode: courseObj?.code || '',
      totalLevels: courseObj?.totalLevels || Math.max(1, meta.levelNumber),
      items: [],
    };
    if (meta.levelNumber > group.totalLevels) {
      group.totalLevels = meta.levelNumber;
    }
    group.items.push({
      rec,
      note: linked,
      levelNumber: meta.levelNumber,
      sessionNumber: meta.sessionNumber,
      slotKind: meta.slotKind,
      role: resolveRecordAssessmentRole(rec, notesById),
    });
    byCourse.set(meta.courseId, group);
  }

  const courseGroups: CourseTranscriptGroup[] = Array.from(byCourse.entries()).map(
    ([courseId, grp]) => {
      const sortedItems = [...grp.items].sort((a, b) => compareCurriculumSlots(
        {
          courseId,
          courseTitle: grp.courseTitle,
          levelNumber: a.levelNumber,
          sessionNumber: a.sessionNumber,
          slotKind: a.slotKind,
        },
        {
          courseId,
          courseTitle: grp.courseTitle,
          levelNumber: b.levelNumber,
          sessionNumber: b.sessionNumber,
          slotKind: b.slotKind,
        }
      ));

      const levelsMap = new Map<number, CourseTranscriptLevelGroup>();
      const finalExams: CourseTranscriptItem[] = [];

      for (const item of sortedItems) {
        if (item.slotKind === 'final_exam') {
          finalExams.push(item);
          continue;
        }
        const lvlNum = Math.max(1, item.levelNumber || 1);
        const lvlGroup = levelsMap.get(lvlNum) || {
          levelNumber: lvlNum,
          items: [],
        };
        if (item.slotKind === 'level_exam') {
          lvlGroup.levelExam = item;
        } else {
          lvlGroup.items.push(item);
        }
        levelsMap.set(lvlNum, lvlGroup);
      }

      const allRecords = sortedItems.map((i) => i.rec);
      const academic = buildCourseResultsFromProgress(allRecords, notesById);

      return {
        courseId,
        courseTitle: grp.courseTitle,
        courseCode: grp.courseCode,
        totalLevels: grp.totalLevels,
        levels: Array.from(levelsMap.values()).sort((a, b) => a.levelNumber - b.levelNumber),
        finalExams,
        allRecords,
        summary: academic.summary,
        gpaText: academic.gpaText,
        gradeText: academic.gradeText,
      };
    }
  );

  courseGroups.sort((a, b) => a.courseTitle.localeCompare(b.courseTitle));
  return { courseGroups, standaloneRecords };
}



