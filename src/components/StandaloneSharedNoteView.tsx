import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Copy,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  LogIn,
  Share2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  fetchNoteQuizAttempt,
  fetchProtectedNoteContent,
  fetchSingleMchartNoteForShare,
  isColorDarkHex,
  listUserSlideProgress,
  readCachedMchartNotesSettings,
  subscribeMchartNotesSettings,
} from '../services/forumService';
import {
  MchartNote,
  MchartNotesSettings,
  NoteQuizAttemptRecord,
  SlideProgressSummary,
  UserProfile,
} from '../types';
import {
  areAllCheckpointsPassed,
  checkpointToSubQuizConfig,
  isCheckpointPassed,
  splitNoteBodyByQuizCheckpoints,
} from '../utils/noteQuizEngine';
import { downloadNoteAsPdf } from '../utils/notePdfGenerator';
import { NoteFormattedRenderer } from './NoteFormattedRenderer';
import { NoteQuizRunnerPanel } from './studio/NoteQuizRunnerPanel';
import { PptxSlideDeckViewer } from './studio/PptxSlideDeckViewer';

interface StandaloneSharedNoteViewProps {
  noteId: string;
  currentUser: User | null;
  currentProfile: UserProfile | null;
  isAdmin: boolean;
  onRequestSignIn: () => void;
  onSwitchNoteId?: (noteId: string) => void;
  onExitToPlatform?: () => void;
}

export const StandaloneSharedNoteView: React.FC<StandaloneSharedNoteViewProps> = ({
  noteId,
  currentUser,
  currentProfile,
  isAdmin,
  onRequestSignIn,
  onSwitchNoteId,
  onExitToPlatform,
}) => {
  const { tr } = useLanguage();
  const [note, setNote] = useState<MchartNote | null>(null);
  const [prereqNote, setPrereqNote] = useState<MchartNote | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingAttempt, setLoadingAttempt] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<NoteQuizAttemptRecord | null>(null);
  const [userProgress, setUserProgress] = useState<SlideProgressSummary[]>([]);
  const [protectedBody, setProtectedBody] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [notesSettings, setNotesSettings] = useState<MchartNotesSettings>(() =>
    readCachedMchartNotesSettings()
  );

  useEffect(() => {
    const unsub = subscribeMchartNotesSettings((next) => setNotesSettings(next));
    return () => unsub();
  }, []);

  const isPaperDark = isColorDarkHex(notesSettings.notesPaperColor);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadingAttempt(Boolean(currentUser));
    setErrorMsg(null);
    setProtectedBody(null);
    setPrereqNote(null);

    fetchSingleMchartNoteForShare(noteId)
      .then(async (fetched) => {
        if (cancelled) return;
        if (!fetched) {
          setNote(null);
          setLoadingAttempt(false);
          setErrorMsg(
            tr(
              'Note hii haikupatikana au imewekwa kuwa ya siri (Private) na mmiliki wake.',
              'This note was not found or is currently set to private by its author.'
            )
          );
          return;
        }
        setNote(fetched);

        if (fetched.prerequisiteNoteId) {
          const p = await fetchSingleMchartNoteForShare(fetched.prerequisiteNoteId).catch(() => null);
          if (!cancelled && p) setPrereqNote(p);
        }

        if (currentUser) {
          const [att, prog] = await Promise.all([
            fetchNoteQuizAttempt(fetched.id, currentUser.uid).catch(() => null),
            listUserSlideProgress(currentUser.uid).catch(() => []),
          ]);
          if (!cancelled) {
            setAttempt(att);
            setUserProgress(prog);
            setLoadingAttempt(false);
          }
          if (fetched.isLocked) {
            const content = await fetchProtectedNoteContent(fetched.id).catch(() => null);
            if (!cancelled && content?.body) {
              setProtectedBody(content.body);
            }
          }
        } else {
          setAttempt(null);
          setUserProgress([]);
          setLoadingAttempt(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadingAttempt(false);
          setErrorMsg(
            tr(
              'Imeshindwa kupakia note hii. Huenda inahitaji kuingia kwenye akaunti.',
              'Failed to load this note. Signing in may be required.'
            )
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [noteId, currentUser, tr]);

  const effectiveBody = protectedBody ?? note?.body ?? '';
  const activeQuiz = note?.quiz?.enabled && note.quiz.questions.length > 0 ? note.quiz : null;
  const isPptxView = note?.presentationMode === 'pptx';

  const prerequisitePassed = useMemo(() => {
    if (!note?.prerequisiteNoteId || !prereqNote) return true;
    if (isAdmin || note.authorId === currentUser?.uid) return true;
    return userProgress.some((r) => r.noteId === prereqNote.id && r.status === 'passed');
  }, [note, prereqNote, isAdmin, currentUser?.uid, userProgress]);

  const canSkipGate = Boolean(
    isAdmin || (currentUser && note && note.authorId === currentUser.uid)
  );
  const blockedByPrereq = Boolean(!canSkipGate && prereqNote && !prerequisitePassed);
  const bodySegments = useMemo(
    () => splitNoteBodyByQuizCheckpoints(effectiveBody, activeQuiz),
    [effectiveBody, activeQuiz]
  );
  const hasUnpassedForwardGate = useMemo(() => {
    if (blockedByPrereq || canSkipGate || !activeQuiz) return false;
    return bodySegments.some(
      (s, idx) =>
        s.kind === 'checkpoint' &&
        (idx < bodySegments.length - 1 || s.checkpoint.placement !== 'end') &&
        (loadingAttempt || !isCheckpointPassed(s.checkpoint, attempt, activeQuiz))
    );
  }, [blockedByPrereq, canSkipGate, activeQuiz, bodySegments, loadingAttempt, attempt]);

  const allCheckpointsDone = Boolean(
    !activeQuiz || canSkipGate || (!loadingAttempt && areAllCheckpointsPassed(activeQuiz, attempt))
  );

  const handleCopyShortLink = async () => {
    if (!note) return;
    const url = `${window.location.origin}/n/${note.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setToastMsg(tr('Kiungo kifupi kimenakiliwa!', 'Short link copied!'));
      window.setTimeout(() => {
        setCopiedLink(false);
        setToastMsg(null);
      }, 2200);
    } catch {
      setToastMsg(url);
    }
  };

  const titleAlignCls =
    note?.titleAlign === 'center'
      ? 'text-center'
      : note?.titleAlign === 'right'
      ? 'text-right'
      : 'text-left';

  return (
    <div
      className="min-h-screen transition-colors"
      style={{
        backgroundColor: notesSettings.notesBgColor,
        color: isPaperDark ? '#F1F5F9' : '#0F172A',
      }}
    >
      {/* Focused Single-Note Header — Zero Main Platform Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-3 py-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0E2640] text-white">
              <GraduationCap className="h-4 w-4 text-[#25D366]" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-extrabold text-[#0E2640]">
                {note ? note.title : tr('Slide Maalum', 'Shared Study Note')}
              </div>
              <div className="text-[11px] font-medium text-slate-500">
                {note
                  ? tr(`Mwandishi: ${note.authorName}`, `Author: ${note.authorName}`)
                  : tr('Kiungo cha moja kwa moja', 'Direct note link')}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {note && (
              <button
                type="button"
                onClick={() => void handleCopyShortLink()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-[#075E54]"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Share2 className="h-3.5 w-3.5 text-[#075E54]" />
                )}
                <span className="hidden sm:inline">{tr('Nakili Link', 'Copy Link')}</span>
              </button>
            )}

            {!currentUser ? (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#075E54] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#064c44]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{tr('Ingia Kujibu', 'Sign In')}</span>
              </button>
            ) : (
              onExitToPlatform && (
                <button
                  type="button"
                  onClick={onExitToPlatform}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-[#0E2640] hover:bg-slate-100"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{tr('Fungua Jukwaa', 'Open Platform')}</span>
                </button>
              )
            )}
          </div>
        </div>
      </header>

      {toastMsg && (
        <div className="mx-auto mt-3 max-w-5xl px-3 sm:px-4">
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
            {toastMsg}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-5xl px-0 pt-3 pb-28 sm:px-4 sm:pt-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-none border-y border-slate-200 bg-white py-16 text-center shadow-xs sm:rounded-2xl sm:border">
            <Loader2 className="h-6 w-6 animate-spin text-[#075E54]" />
            <p className="mt-2 text-xs font-semibold text-slate-600">
              {tr('Inapakia note na maswali...', 'Loading note & quiz...')}
            </p>
          </div>
        ) : errorMsg || !note ? (
          <div className="rounded-none border-y border-slate-200 bg-white p-6 text-center shadow-xs sm:rounded-2xl sm:border sm:p-8">
            <Lock className="mx-auto h-8 w-8 text-slate-400" />
            <h2 className="mt-3 text-base font-extrabold text-[#0E2640]">
              {tr('Maudhui Hayajafunguliwa', 'Content Unavailable')}
            </h2>
            <p className="mt-1.5 text-xs text-slate-600">
              {errorMsg || tr('Kiungo hiki hakipo.', 'This note link does not exist.')}
            </p>
            {!currentUser && (
              <button
                type="button"
                onClick={onRequestSignIn}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#075E54] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#064c44]"
              >
                <LogIn className="h-4 w-4" />
                <span>{tr('Ingia Kwenye Akaunti', 'Sign In to Account')}</span>
              </button>
            )}
          </div>
        ) : (
          <article
            className={`rounded-none border-x-0 border-y border-t-4 border-t-[#075E54] px-4 py-6 shadow-sm transition-colors sm:rounded-2xl sm:border sm:border-t-4 sm:border-t-[#075E54] sm:px-10 sm:py-9 ${
              isPaperDark ? 'border-slate-700' : 'border-emerald-900/15'
            }`}
            style={{ backgroundColor: notesSettings.notesPaperColor }}
          >
            {(!isPptxView || blockedByPrereq || (note.isLocked && !protectedBody && !canSkipGate)) && (
              <div
                className={`-mx-4 -mt-6 mb-5 border-b px-4 pt-5 pb-5 sm:-mx-10 sm:-mt-9 sm:mb-6 sm:rounded-t-xl sm:px-10 sm:pt-7 sm:pb-6 ${
                  isPaperDark
                    ? 'border-slate-700/80 bg-black/15'
                    : 'border-emerald-100 bg-gradient-to-b from-emerald-50/75 via-amber-50/25 to-white'
                } ${titleAlignCls}`}
              >
                <h1
                  className={`w-full font-display text-2xl font-bold leading-snug whitespace-normal [word-break:normal] sm:text-3xl ${
                    isPaperDark ? 'text-white' : 'text-[#0E2640]'
                  }`}
                >
                  {note.title}
                </h1>
                {note.subtitle && (
                  <p
                    className={`mt-1.5 text-sm font-medium ${
                      isPaperDark ? 'text-sky-200' : 'text-[#2C5270]'
                    }`}
                  >
                    {note.subtitle}
                  </p>
                )}
                <div
                  className={`mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold ${
                    isPaperDark ? 'text-slate-300' : 'text-slate-500'
                  } ${
                    note.titleAlign === 'center'
                      ? 'justify-center'
                      : note.titleAlign === 'right'
                      ? 'justify-end'
                      : ''
                  }`}
                >
                  <span>{note.authorName}</span>
                  {note.noteType !== 'quiz' && effectiveBody.trim().length > 0 && (
                    <>
                      <span>·</span>
                      <span>{note.wordCount} {tr('maneno', 'words')}</span>
                    </>
                  )}
                  {!blockedByPrereq && !hasUnpassedForwardGate && allCheckpointsDone && note.noteType !== 'quiz' && (
                    <button
                      type="button"
                      onClick={() => void downloadNoteAsPdf({ ...note, body: effectiveBody })}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold hover:border-[#075E54] ${
                        isPaperDark
                          ? 'border-slate-600 bg-slate-800/80 text-white'
                          : 'border-slate-300 bg-slate-50 text-[#0E2640]'
                      }`}
                    >
                      <FileText className="h-3 w-3" />
                      <span>{tr('Pakua PDF', 'PDF')}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {note.isLocked && !protectedBody && !canSkipGate ? (
              <div className="my-6 rounded-xl border border-amber-300 bg-amber-50 p-5 text-center">
                <Lock className="mx-auto h-7 w-7 text-amber-700" />
                <h2 className="mt-2 text-sm font-extrabold text-amber-950">
                  {tr('Note Hii Imefungwa', 'This Study Note Is Locked')}
                </h2>
                <p className="mt-1 text-xs text-amber-900">{note.summary}</p>
                {!currentUser && (
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0E2640] px-4 py-2 text-xs font-extrabold text-white"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>{tr('Ingia Kuomba Ruhusa', 'Sign In to Request Access')}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className={isPptxView && !blockedByPrereq ? 'space-y-4' : 'mt-5 space-y-5'}>
                {/* Prerequisite Gate */}
                {blockedByPrereq && prereqNote && (
                  <NoteQuizRunnerPanel
                    note={note}
                    quiz={activeQuiz || {
                      enabled: true,
                      placement: 'start',
                      passMarks: 0,
                      revealAnswerOnWrong: false,
                      carryCooldownKey: '1h',
                      maxAttemptsBeforeCarry: 6,
                      questions: [],
                    }}
                    currentUser={currentUser}
                    currentDisplayName={
                      currentProfile?.displayName || currentUser?.displayName || ''
                    }
                    attempt={attempt}
                    onAttemptUpdated={setAttempt}
                    onRequestSignIn={onRequestSignIn}
                    isGateBlocking
                    prerequisiteNote={prereqNote}
                    prerequisitePassed={false}
                    onOpenPrerequisiteNote={(pid) => onSwitchNoteId?.(pid)}
                  />
                )}

                {!blockedByPrereq && isPptxView ? (
                  <PptxSlideDeckViewer
                    note={note}
                    effectiveBody={effectiveBody}
                    quiz={activeQuiz}
                    currentUser={currentUser}
                    currentDisplayName={
                      currentProfile?.displayName || currentUser?.displayName || ''
                    }
                    attempt={attempt}
                    onAttemptUpdated={(next) => {
                      setAttempt(next);
                      if (next.status === 'passed' && currentUser) {
                        void listUserSlideProgress(currentUser.uid).then(setUserProgress);
                      }
                    }}
                    onRequestSignIn={onRequestSignIn}
                    canSkipGate={canSkipGate}
                    loadingAttempt={loadingAttempt}
                    onCopyCodeSuccess={(msg) => {
                      setToastMsg(msg);
                      window.setTimeout(() => setToastMsg(null), 1800);
                    }}
                  />
                ) : !blockedByPrereq ? (
                  (() => {
                    let reachedGateLock = false;
                    return bodySegments.map((seg, segIdx) => {
                      if (reachedGateLock) return null;

                      if (seg.kind === 'text') {
                        if (note.noteType === 'quiz' || !seg.body.trim()) return null;
                        return (
                          <NoteFormattedRenderer
                            key={`shared-seg-txt-${seg.segmentIndex}-${segIdx}`}
                            body={seg.body}
                            fontSizeClass="text-[15px]"
                            darkMode={isPaperDark}
                            suppressToc={seg.segmentIndex > 0}
                            suppressDropCap={seg.segmentIndex > 0}
                            onCopyCodeSuccess={(msg) => {
                              setToastMsg(msg);
                              window.setTimeout(() => setToastMsg(null), 1800);
                            }}
                          />
                        );
                      }

                      const chkPassed = isCheckpointPassed(seg.checkpoint, attempt, activeQuiz);
                      const hasContentBelow = bodySegments
                        .slice(segIdx + 1)
                        .some((s) => s.kind === 'text' || s.kind === 'checkpoint');
                      const blocksForward = Boolean(
                        !canSkipGate &&
                          (hasContentBelow || seg.checkpoint.placement !== 'end') &&
                          (loadingAttempt || !chkPassed)
                      );
                      if (blocksForward) {
                        reachedGateLock = true;
                      }

                      if (loadingAttempt && !canSkipGate && blocksForward) {
                        return (
                          <div
                            key={`shared-seg-load-${seg.checkpoint.id}-${segIdx}`}
                            className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-10 text-center"
                          >
                            <Loader2 className="h-6 w-6 animate-spin text-[#075E54]" />
                            <p className="mt-2 text-xs font-semibold text-slate-600">
                              {tr('Inakagua hali ya mtihani wako...', 'Checking your assessment status...')}
                            </p>
                          </div>
                        );
                      }

                      return (
                        <div key={`shared-seg-chk-${seg.checkpoint.id}-${segIdx}`} className="space-y-2.5">
                          <NoteQuizRunnerPanel
                            note={note}
                            quiz={checkpointToSubQuizConfig(seg.checkpoint, activeQuiz!)}
                            checkpointId={seg.checkpoint.id}
                            fullQuizForScoring={activeQuiz!}
                            currentUser={currentUser}
                            currentDisplayName={
                              currentProfile?.displayName || currentUser?.displayName || ''
                            }
                            attempt={attempt}
                            onAttemptUpdated={(next) => {
                              setAttempt(next);
                              if (next.status === 'passed' && currentUser) {
                                void listUserSlideProgress(currentUser.uid).then(setUserProgress);
                              }
                            }}
                            onRequestSignIn={onRequestSignIn}
                            isGateBlocking={blocksForward}
                          />
                          {blocksForward && hasContentBelow && (
                            <div className="flex items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-3 text-xs font-bold text-amber-950">
                              <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                              <span>
                                {tr(
                                  'Maudhui yaliyosalia chini yamefungwa — jibu na ufaulu maswali haya kwanza ndipo uweze kuendelea kusoma.',
                                  'Remaining notes below are locked — pass these questions first to unlock and continue reading.'
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()
                ) : null}
              </div>
            )}
          </article>
        )}
      </main>
    </div>
  );
};
