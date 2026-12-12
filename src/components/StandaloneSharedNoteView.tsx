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
  listUserSlideProgress,
} from '../services/forumService';
import {
  MchartNote,
  NoteQuizAttemptRecord,
  SlideProgressSummary,
  UserProfile,
} from '../types';
import { downloadNoteAsPdf } from '../utils/notePdfGenerator';
import { NoteFormattedRenderer } from './NoteFormattedRenderer';
import { NoteQuizRunnerPanel } from './studio/NoteQuizRunnerPanel';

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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<NoteQuizAttemptRecord | null>(null);
  const [userProgress, setUserProgress] = useState<SlideProgressSummary[]>([]);
  const [protectedBody, setProtectedBody] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    setProtectedBody(null);
    setPrereqNote(null);

    fetchSingleMchartNoteForShare(noteId)
      .then(async (fetched) => {
        if (cancelled) return;
        if (!fetched) {
          setNote(null);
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
        }
      })
      .catch(() => {
        if (!cancelled) {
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
  const quizPassed = attempt?.status === 'passed';

  const prerequisitePassed = useMemo(() => {
    if (!note?.prerequisiteNoteId || !prereqNote) return true;
    if (isAdmin || note.authorId === currentUser?.uid) return true;
    return userProgress.some((r) => r.noteId === prereqNote.id && r.status === 'passed');
  }, [note, prereqNote, isAdmin, currentUser?.uid, userProgress]);

  const canSkipGate = Boolean(
    isAdmin || (currentUser && note && note.authorId === currentUser.uid)
  );
  const blockedByPrereq = Boolean(!canSkipGate && prereqNote && !prerequisitePassed);
  const blockedAtStart = Boolean(
    !blockedByPrereq && !canSkipGate && activeQuiz && activeQuiz.placement === 'start' && !quizPassed
  );
  const blockedAtMiddle = Boolean(
    !blockedByPrereq && !canSkipGate && activeQuiz && activeQuiz.placement === 'middle' && !quizPassed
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
    <div className="min-h-screen bg-[#F5F5F2] text-slate-900">
      {/* Focused Single-Note Header — Zero Main Platform Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-3">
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
        <div className="mx-auto mt-3 max-w-5xl px-4">
          <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
            {toastMsg}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-5xl px-4 pt-6 pb-28">
        {loading ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-center shadow-xs">
            <Loader2 className="h-6 w-6 animate-spin text-[#075E54]" />
            <p className="mt-2 text-xs font-semibold text-slate-600">
              {tr('Inapakia note na maswali...', 'Loading note & quiz...')}
            </p>
          </div>
        ) : errorMsg || !note ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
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
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-8">
            <div className={`border-b border-slate-200 pb-4 ${titleAlignCls}`}>
              <h1 className="font-display text-2xl font-black leading-tight text-[#0E2640] sm:text-3xl">
                {note.title}
              </h1>
              {note.subtitle && (
                <p className="mt-1.5 text-sm font-medium text-slate-600">{note.subtitle}</p>
              )}
              <div
                className={`mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 ${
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
                {!blockedByPrereq && !blockedAtStart && !blockedAtMiddle && note.noteType !== 'quiz' && (
                  <button
                    type="button"
                    onClick={() => void downloadNoteAsPdf({ ...note, body: effectiveBody })}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-[#0E2640] hover:border-[#075E54]"
                  >
                    <FileText className="h-3 w-3" />
                    <span>{tr('Pakua PDF', 'PDF')}</span>
                  </button>
                )}
              </div>
            </div>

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
              <div className="mt-5 space-y-5">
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

                {/* Start Quiz Gate */}
                {!blockedByPrereq && activeQuiz && activeQuiz.placement === 'start' && (
                  <NoteQuizRunnerPanel
                    note={note}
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
                    isGateBlocking={!canSkipGate && !quizPassed}
                  />
                )}

                {/* Note Body (shown cleanly once start/prereq gate passed) */}
                {!blockedByPrereq && !blockedAtStart && (
                  <>
                    {activeQuiz && activeQuiz.placement === 'middle' ? (
                      <>
                        <NoteFormattedRenderer
                          body={effectiveBody}
                          fontSizeClass="text-[15px]"
                          renderSegment="first_half"
                          onCopyCodeSuccess={(msg) => {
                            setToastMsg(msg);
                            window.setTimeout(() => setToastMsg(null), 1800);
                          }}
                        />

                        <NoteQuizRunnerPanel
                          note={note}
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
                          isGateBlocking={blockedAtMiddle}
                        />

                        {!blockedAtMiddle && (
                          <NoteFormattedRenderer
                            body={effectiveBody}
                            fontSizeClass="text-[15px]"
                            renderSegment="second_half"
                            onCopyCodeSuccess={(msg) => {
                              setToastMsg(msg);
                              window.setTimeout(() => setToastMsg(null), 1800);
                            }}
                          />
                        )}
                      </>
                    ) : (
                      <>
                        {note.noteType !== 'quiz' && effectiveBody.trim().length > 0 && (
                          <NoteFormattedRenderer
                            body={effectiveBody}
                            fontSizeClass="text-[15px]"
                            onCopyCodeSuccess={(msg) => {
                              setToastMsg(msg);
                              window.setTimeout(() => setToastMsg(null), 1800);
                            }}
                          />
                        )}

                        {activeQuiz && activeQuiz.placement === 'end' && (
                          <NoteQuizRunnerPanel
                            note={note}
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
                          />
                        )}
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </article>
        )}
      </main>
    </div>
  );
};
