import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileDown,
  GalleryVerticalEnd,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  MoreVertical,
  Palette,
  Presentation,
  Unlock,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { useMaloshaSpeech } from '../../hooks/useMaloshaSpeech';
import {
  MchartNote,
  NotePptxThemeId,
  NoteQuizAttemptRecord,
  NoteQuizCheckpoint,
  NoteQuizConfig,
} from '../../types';
import {
  PPTX_THEMES,
  PptxThemeDefinition,
  getPptxThemeMeta,
  sanitizeNotePptxTheme,
} from '../../utils/pptxThemes';
import {
  checkpointToSubQuizConfig,
  isCheckpointPassed,
  splitNoteBodyByQuizCheckpoints,
} from '../../utils/noteQuizEngine';
import {
  NoteBlock,
  NoteFormattedRenderer,
  parseNoteBlocks,
  serializeNoteBlocksToMarkdown,
} from '../NoteFormattedRenderer';
import { NoteQuizRunnerPanel } from './NoteQuizRunnerPanel';

interface PptxSlideDeckViewerProps {
  note: MchartNote;
  effectiveBody: string;
  quiz: NoteQuizConfig | null;
  currentUser: User | null;
  currentDisplayName: string;
  attempt: NoteQuizAttemptRecord | null;
  onAttemptUpdated: (next: NoteQuizAttemptRecord) => void;
  onRequestSignIn: () => void;
  canSkipGate: boolean;
  loadingAttempt?: boolean;
  prerequisiteNote?: MchartNote | null;
  prerequisitePassed?: boolean;
  onOpenPrerequisiteNote?: (noteId: string) => void;
  onCopyCodeSuccess?: (message: string) => void;
  hasPdfAttachment?: boolean;
  pdfFileName?: string;
  onOpenPdf?: () => void;
  onChangeTheme?: (nextTheme: NotePptxThemeId) => void;
}

type DeckSlide =
  | {
      kind: 'cover';
      id: string;
      slideTitle: string;
    }
  | {
      kind: 'content';
      id: string;
      sectionTitle: string;
      markdown: string;
    }
  | {
      kind: 'quiz';
      id: string;
      checkpoint: NoteQuizCheckpoint;
      checkpointIndex: number;
      blocksForwardSlides: boolean;
    };

function chunkBlocksIntoPresentationSlides(
  segmentBody: string,
  segmentIdx: number,
  fallbackTitle: string
): Array<{ sectionTitle: string; markdown: string }> {
  const blocks = parseNoteBlocks(segmentBody);
  if (blocks.length === 0) return [];

  const slides: Array<{ sectionTitle: string; blocks: NoteBlock[] }> = [];
  let activeTitle = fallbackTitle;
  let current: NoteBlock[] = [];

  const flush = () => {
    if (current.length === 0) return;
    slides.push({ sectionTitle: activeTitle, blocks: [...current] });
    current = [];
  };

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    if (blk.type === 'divider') {
      flush();
      continue;
    }
    if (blk.type === 'h2') {
      if (current.length > 0) {
        flush();
      }
      activeTitle = blk.text;
      current.push(blk);
      continue;
    }

    current.push(blk);

    const hasFollowingHeading = blocks[i + 1]?.type === 'h2';
    const isMediaOrCode =
      blk.type === 'code' || blk.type === 'image' || blk.type === 'video' || blk.type === 'table';
    if (!hasFollowingHeading && (current.length >= 4 || (isMediaOrCode && current.length >= 2))) {
      flush();
    }
  }
  flush();

  return slides
    .map((s) => ({
      sectionTitle: s.sectionTitle || `${fallbackTitle} · ${segmentIdx + 1}`,
      markdown: serializeNoteBlocksToMarkdown(s.blocks),
    }))
    .filter((s) => s.markdown.trim().length > 0);
}

/** Authentic Microsoft PowerPoint geometric accent motifs tailored to each theme */
const PptxCoverDecor: React.FC<{ theme: PptxThemeDefinition }> = ({ theme }) => {
  if (theme.id === 'facet_emerald') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 400 260"
        className="pointer-events-none absolute top-0 right-0 h-full w-3/4 opacity-25"
        preserveAspectRatio="none"
      >
        <polygon points="220,0 400,0 400,150" fill={theme.secondaryHex} />
        <polygon points="290,0 400,0 400,90" fill="#FFFFFF" opacity="0.25" />
        <polygon points="150,260 400,130 400,260" fill={theme.accentHex} />
      </svg>
    );
  }
  if (theme.id === 'ion_boardroom') {
    return (
      <>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-3 sm:w-4"
          style={{ backgroundColor: theme.secondaryHex }}
        />
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="pointer-events-none absolute right-0 bottom-0 h-44 w-44 opacity-20"
        >
          <polygon points="40,240 240,40 240,240" fill={theme.secondaryHex} />
          <polygon points="120,240 240,120 240,240" fill="#FFFFFF" opacity="0.35" />
        </svg>
      </>
    );
  }
  if (theme.id === 'integral_teal') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 360 220"
        className="pointer-events-none absolute top-0 right-0 h-full w-2/3 opacity-20"
        preserveAspectRatio="none"
      >
        <rect x="210" y="-20" width="90" height="280" transform="rotate(18 255 120)" fill={theme.secondaryHex} />
        <rect x="295" y="-20" width="45" height="280" transform="rotate(18 317 120)" fill="#FFFFFF" opacity="0.3" />
      </svg>
    );
  }
  if (theme.id === 'wisp_editorial') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 300 220"
        className="pointer-events-none absolute right-0 bottom-0 h-44 w-56 opacity-20"
      >
        <circle cx="240" cy="180" r="110" fill="none" stroke={theme.secondaryHex} strokeWidth="22" />
        <circle cx="240" cy="180" r="65" fill="none" stroke="#FDE68A" strokeWidth="10" />
      </svg>
    );
  }
  if (theme.id === 'berlin_dark') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 400 240"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        preserveAspectRatio="none"
      >
        <polygon points="0,0 130,0 0,115" fill={theme.accentHex} />
        <polygon points="270,240 400,110 400,240" fill={theme.accentHex} opacity="0.55" />
      </svg>
    );
  }
  // office_cobalt default
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 380 240"
      className="pointer-events-none absolute top-0 right-0 h-full w-3/4 opacity-20"
      preserveAspectRatio="none"
    >
      <polygon points="230,0 380,0 380,240 160,240" fill="#60A5FA" opacity="0.35" />
      <polygon points="310,0 380,0 380,240 265,240" fill={theme.secondaryHex} opacity="0.5" />
    </svg>
  );
};

export const PptxSlideDeckViewer: React.FC<PptxSlideDeckViewerProps> = ({
  note,
  effectiveBody,
  quiz,
  currentUser,
  currentDisplayName,
  attempt,
  onAttemptUpdated,
  onRequestSignIn,
  canSkipGate,
  loadingAttempt = false,
  prerequisiteNote,
  prerequisitePassed = true,
  onOpenPrerequisiteNote,
  onCopyCodeSuccess,
  hasPdfAttachment = false,
  pdfFileName = '',
  onOpenPdf,
  onChangeTheme,
}) => {
  const { tr, lang } = useLanguage();
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0);
  const [layoutMode, setLayoutMode] = useState<'vertical' | 'single'>('vertical');
  const [showControlMenu, setShowControlMenu] = useState(false);
  const [showOverviewGrid, setShowOverviewGrid] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [isExpandedDeck, setIsExpandedDeck] = useState(false);
  const [lockNotice, setLockNotice] = useState<string | null>(null);
  const controlMenuRef = useRef<HTMLDivElement>(null);
  const [previewThemeId, setPreviewThemeId] = useState<NotePptxThemeId>(() =>
    sanitizeNotePptxTheme(note.pptxTheme)
  );

  const {
    speakingId: speakingSlideId,
    loadingSpeakId: loadingSpeakSlideId,
    toggleSpeak: toggleSpeakSlide,
    stopSpeaking: stopSlideSpeech,
  } = useMaloshaSpeech({
    user: currentUser,
    defaultLang: lang === 'en' ? 'en' : 'sw',
  });

  useEffect(() => {
    setPreviewThemeId(sanitizeNotePptxTheme(note.pptxTheme));
  }, [note.id, note.pptxTheme]);

  useEffect(() => {
    setCurrentSlideIdx(0);
    setShowControlMenu(false);
    setShowOverviewGrid(false);
    setShowThemePicker(false);
    setLockNotice(null);
    stopSlideSpeech();
  }, [note.id, stopSlideSpeech]);

  useEffect(() => {
    stopSlideSpeech();
  }, [currentSlideIdx, stopSlideSpeech]);

  useEffect(() => {
    if (!showControlMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (controlMenuRef.current && !controlMenuRef.current.contains(e.target as Node)) {
        setShowControlMenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowControlMenu(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showControlMenu]);

  const activeTheme = useMemo(() => getPptxThemeMeta(previewThemeId), [previewThemeId]);

  const handleSelectTheme = (nextId: NotePptxThemeId) => {
    setPreviewThemeId(nextId);
    if (onChangeTheme) {
      onChangeTheme(nextId);
    }
    setShowThemePicker(false);
  };

  const segments = useMemo(
    () => splitNoteBodyByQuizCheckpoints(effectiveBody, quiz),
    [effectiveBody, quiz]
  );

  const deckSlides: DeckSlide[] = useMemo(() => {
    const out: DeckSlide[] = [];
    const hasStartQuiz = segments.some(
      (seg) => seg.kind === 'checkpoint' && seg.checkpoint.placement === 'start'
    );

    if (!hasStartQuiz || canSkipGate) {
      out.push({
        kind: 'cover',
        id: 'slide-cover',
        slideTitle: note.title,
      });
    }

    segments.forEach((seg, sIdx) => {
      if (seg.kind === 'checkpoint') {
        const hasLaterContent = segments.slice(sIdx + 1).length > 0;
        out.push({
          kind: 'quiz',
          id: `slide-quiz-${seg.checkpoint.id}`,
          checkpoint: seg.checkpoint,
          checkpointIndex: seg.checkpointIndex,
          blocksForwardSlides: hasLaterContent || seg.checkpoint.placement !== 'end',
        });
      } else {
        const chunked = chunkBlocksIntoPresentationSlides(
          seg.body,
          seg.segmentIndex,
          note.title
        );
        chunked.forEach((chunk, cIdx) => {
          out.push({
            kind: 'content',
            id: `slide-content-${seg.segmentIndex}-${cIdx}`,
            sectionTitle: chunk.sectionTitle,
            markdown: chunk.markdown,
          });
        });
      }
    });

    if (out.length === 0) {
      out.push({
        kind: 'cover',
        id: 'slide-cover-fallback',
        slideTitle: note.title,
      });
    }
    return out;
  }, [segments, canSkipGate, note.title]);

  const maxUnlockedSlideIdx = useMemo(() => {
    if (canSkipGate) return Math.max(0, deckSlides.length - 1);
    if (loadingAttempt) {
      const firstQuizIdx = deckSlides.findIndex((s) => s.kind === 'quiz');
      return firstQuizIdx >= 0 ? firstQuizIdx : Math.max(0, deckSlides.length - 1);
    }
    for (let i = 0; i < deckSlides.length; i++) {
      const slide = deckSlides[i];
      if (slide.kind === 'quiz') {
        const passed = isCheckpointPassed(slide.checkpoint, attempt, quiz);
        if (!passed) {
          return i;
        }
      }
    }
    return Math.max(0, deckSlides.length - 1);
  }, [canSkipGate, loadingAttempt, deckSlides, attempt, quiz]);

  useEffect(() => {
    if (currentSlideIdx > maxUnlockedSlideIdx) {
      setCurrentSlideIdx(maxUnlockedSlideIdx);
    }
  }, [currentSlideIdx, maxUnlockedSlideIdx]);

  const safeIdx = Math.min(currentSlideIdx, Math.max(0, deckSlides.length - 1));
  const activeSlide = deckSlides[safeIdx];
  const isAtGateStop =
    !canSkipGate &&
    activeSlide?.kind === 'quiz' &&
    safeIdx >= maxUnlockedSlideIdx &&
    safeIdx < deckSlides.length - 1;

  const goToSlide = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= deckSlides.length) return;
    if (targetIdx > maxUnlockedSlideIdx) {
      setLockNotice(
        tr(
          'Jibu na ufaulu maswali ya kituo kilicho wazi sasa ili kufungua slaidi zinazofuata.',
          'Answer and pass the active quiz slide first to unlock forward slides.'
        )
      );
      return;
    }
    setLockNotice(null);
    setCurrentSlideIdx(targetIdx);
    if (layoutMode === 'vertical') {
      const cardEl = document.getElementById(`pptx-slide-card-${targetIdx}`);
      if (cardEl) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (layoutMode === 'single') {
        if (e.key === 'ArrowRight') {
          goToSlide(safeIdx + 1);
        } else if (e.key === 'ArrowLeft') {
          goToSlide(safeIdx - 1);
        }
      }
      if (e.key === 'Escape' && isExpandedDeck) {
        setIsExpandedDeck(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const allCheckpointsDone = canSkipGate || maxUnlockedSlideIdx >= deckSlides.length - 1;
  const visibleVerticalSlides = deckSlides.slice(0, maxUnlockedSlideIdx + 1);
  const lockedRemainingCount = Math.max(0, deckSlides.length - 1 - maxUnlockedSlideIdx);

  const renderSlideCard = (slide: DeckSlide, slideIdx: number) => {
    if (slide.kind === 'cover') {
      return (
        <div
          className={`relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-none px-5 py-8 shadow-md sm:min-h-[420px] sm:rounded-2xl sm:px-12 sm:py-12 ${
            layoutMode === 'single' ? 'sm:aspect-[16/9]' : ''
          } ${activeTheme.coverBgClass}`}
        >
          <PptxCoverDecor theme={activeTheme} />
          <div className={`relative z-10 h-1.5 w-24 rounded-full ${activeTheme.coverBarColor}`} />

          <div className="relative z-10 my-auto max-w-3xl py-6">
            <span
              className={`inline-block rounded-md border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-black tracking-[0.18em] uppercase ${activeTheme.coverKickerColor}`}
            >
              {tr(activeTheme.labelSw, activeTheme.labelEn)} ·{' '}
              {tr('POWERPOINT SLIDE', 'POWERPOINT DECK')}
            </span>
            <h1
              className={`mt-3 font-display text-2xl font-bold leading-tight sm:text-4xl [text-wrap:balance] ${activeTheme.coverTitleColor}`}
            >
              {note.title}
            </h1>
            {note.subtitle && (
              <p className={`mt-3 text-sm leading-relaxed sm:text-lg ${activeTheme.coverSubtitleColor}`}>
                {note.subtitle}
              </p>
            )}
          </div>

          <div
            className={`relative z-10 flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs font-medium ${activeTheme.coverFooterBorder} ${activeTheme.coverSubtitleColor}`}
          >
            <span>
              {tr('Imeandaliwa na', 'Prepared by')}{' '}
              <strong className="text-white">{note.authorName}</strong>
            </span>
            <span className={`font-mono font-bold tabular-nums ${activeTheme.coverKickerColor}`}>
              {tr(
                `Slaidi ${slideIdx + 1} / ${deckSlides.length}`,
                `Slide ${slideIdx + 1} of ${deckSlides.length}`
              )}
            </span>
          </div>
        </div>
      );
    }

    if (slide.kind === 'content') {
      return (
        <div
          className={`relative flex min-h-[340px] flex-col justify-between overflow-hidden rounded-none border-y shadow-md sm:min-h-[420px] sm:rounded-2xl sm:border ${activeTheme.slideSurfaceClass} ${activeTheme.slideBorderClass}`}
        >
          {/* Left PowerPoint Spine Accent */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-1.5"
            style={{ backgroundColor: activeTheme.railHex }}
          />

          {/* Slide Header Band */}
          <div
            className={`pl-5 pr-4 py-3 sm:pl-9 sm:pr-8 sm:py-4 ${activeTheme.slideHeaderBgClass} ${activeTheme.slideHeaderBorderClass}`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p
                  className={`truncate text-[10px] font-black tracking-widest uppercase ${activeTheme.slideKickerColorClass}`}
                >
                  {note.title}
                </p>
                <h2
                  className={`truncate font-display text-base font-bold sm:text-xl ${activeTheme.slideTitleColorClass}`}
                >
                  {slide.sectionTitle}
                </h2>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${activeTheme.slideBadgeClass}`}
              >
                {String(slideIdx + 1).padStart(2, '0')} / {String(deckSlides.length).padStart(2, '0')}
              </span>
            </div>
          </div>

          {/* Slide Body */}
          <div className="flex-1 pl-5 pr-4 py-5 sm:pl-10 sm:pr-9 sm:py-7">
            <NoteFormattedRenderer
              body={slide.markdown}
              fontSizeClass="text-[16px] sm:text-[17.5px]"
              onCopyCodeSuccess={onCopyCodeSuccess}
              suppressToc
              suppressDropCap
              darkMode={activeTheme.isDarkSlide}
            />
          </div>

          {/* Slide PowerPoint Status Footer */}
          <div
            className={`flex items-center justify-between pl-5 pr-4 py-2 text-[11px] font-semibold sm:pl-9 sm:pr-8 ${activeTheme.slideFooterClass}`}
          >
            <span className="truncate">{note.authorName}</span>
            <span className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: activeTheme.accentHex }}
              />
              <span>{tr(activeTheme.labelSw, activeTheme.labelEn)} · PPTX</span>
            </span>
          </div>
        </div>
      );
    }

    // Quiz checkpoint slide
    return (
      <div
        className={`overflow-hidden rounded-none border-y bg-white shadow-md sm:rounded-2xl sm:border ${activeTheme.slideBorderClass}`}
      >
        <div
          className={`flex items-center justify-between px-4 py-2.5 text-xs font-extrabold ${activeTheme.slideHeaderBgClass} ${activeTheme.slideHeaderBorderClass} ${activeTheme.slideTitleColorClass}`}
        >
          <span className="flex items-center gap-1.5">
            <ClipboardCheck className="h-4 w-4 shrink-0" style={{ color: activeTheme.accentHex }} />
            <span>
              {slide.checkpoint.title?.trim() ||
                tr(`Kituo cha Maswali #${slide.checkpointIndex + 1}`, `Quiz Slide #${slide.checkpointIndex + 1}`)}
            </span>
          </span>
          <span className={`rounded px-2 py-0.5 font-mono text-[10px] tabular-nums ${activeTheme.slideBadgeClass}`}>
            {String(slideIdx + 1).padStart(2, '0')} / {String(deckSlides.length).padStart(2, '0')}
          </span>
        </div>
        {quiz && (
          <NoteQuizRunnerPanel
            note={note}
            quiz={checkpointToSubQuizConfig(slide.checkpoint, quiz)}
            checkpointId={slide.checkpoint.id}
            fullQuizForScoring={quiz}
            currentUser={currentUser}
            currentDisplayName={currentDisplayName}
            attempt={attempt}
            onAttemptUpdated={onAttemptUpdated}
            onRequestSignIn={onRequestSignIn}
            isGateBlocking={slide.blocksForwardSlides}
            prerequisiteNote={prerequisiteNote}
            prerequisitePassed={prerequisitePassed}
            onOpenPrerequisiteNote={onOpenPrerequisiteNote}
          />
        )}
      </div>
    );
  };

  return (
    <div
      className={
        isExpandedDeck
          ? 'fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#08121E] p-2 sm:p-5'
          : 'space-y-2.5'
      }
    >
      {/* Minimal Hidden-Controls Corner Trigger so reading canvas stays spacious and uncluttered */}
      <div className="flex items-center justify-end gap-1.5 px-2.5 sm:px-0">
        {(() => {
          const slideSpeechText =
            layoutMode === 'vertical'
              ? deckSlides
                  .slice(0, maxUnlockedSlideIdx + 1)
                  .filter((s) => s.kind === 'cover' || s.kind === 'content')
                  .map((s) =>
                    s.kind === 'cover'
                      ? [note.title, note.subtitle].filter(Boolean).join('. ')
                      : [s.sectionTitle, s.markdown].filter(Boolean).join('. ')
                  )
                  .join('. ')
              : activeSlide?.kind === 'cover'
                ? [note.title, note.subtitle].filter(Boolean).join('. ')
                : activeSlide?.kind === 'content'
                  ? [activeSlide.sectionTitle, activeSlide.markdown].filter(Boolean).join('. ')
                  : '';
          if (!slideSpeechText.trim()) return null;
          const slideSpeakKey =
            layoutMode === 'vertical'
              ? `pptx-all-${note.id}`
              : `pptx-${note.id}-${activeSlide?.id || safeIdx}`;
          const isSpeakingThis = speakingSlideId === slideSpeakKey;
          const isLoadingThis = loadingSpeakSlideId === slideSpeakKey;
          return (
            <button
              type="button"
              onClick={() => void toggleSpeakSlide(slideSpeakKey, slideSpeechText, 'auto')}
              aria-label={
                isSpeakingThis
                  ? tr('Simamisha kusoma', 'Stop reading aloud')
                  : tr('Sikiliza slaidi', 'Listen to slide')
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold transition-colors ${
                isExpandedDeck
                  ? isSpeakingThis
                    ? 'border-rose-400/60 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                    : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                  : isSpeakingThis
                    ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    : 'border-[#075E54]/30 bg-emerald-50 text-[#075E54] shadow-2xs hover:bg-emerald-100'
              }`}
            >
              {isLoadingThis ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : isSpeakingThis ? (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {isLoadingThis
                  ? tr('Inasoma...', 'Loading...')
                  : isSpeakingThis
                    ? tr('Simamisha', 'Stop')
                    : tr('Sikiliza', 'Listen')}
              </span>
            </button>
          );
        })()}

        {isExpandedDeck && (
          <button
            type="button"
            onClick={() => setIsExpandedDeck(false)}
            aria-label={tr('Ondoka skrini kamili', 'Exit fullscreen')}
            className="inline-flex h-8 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 text-[11px] font-bold text-white hover:bg-white/20"
          >
            <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Ondoka', 'Exit')}</span>
          </button>
        )}

        <div ref={controlMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setShowControlMenu((v) => !v)}
            aria-expanded={showControlMenu}
            aria-label={tr('Chaguo za slaidi', 'Slide options')}
            title={tr('Chaguo za slaidi', 'Slide options')}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
              isExpandedDeck
                ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
                : 'border-slate-300/80 bg-white/95 text-slate-600 shadow-2xs hover:bg-slate-100 hover:text-[#0E2640]'
            }`}
          >
            <MoreVertical className="h-4 w-4" aria-hidden="true" />
          </button>

          {showControlMenu && (
            <div className="absolute right-0 top-10 z-30 w-64 rounded-2xl border border-slate-700 bg-[#0B1726] p-2.5 text-white shadow-2xl">
              <p className="px-2 pb-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                {tr('Mpangilio wa Kusoma', 'Reading View')}
              </p>
              <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white/5 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('vertical');
                    setShowControlMenu(false);
                  }}
                  className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors ${
                    layoutMode === 'vertical'
                      ? 'bg-[#25D366] text-[#0E2640]'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <GalleryVerticalEnd className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Scroll Wima', 'Vertical')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLayoutMode('single');
                    setShowControlMenu(false);
                  }}
                  className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors ${
                    layoutMode === 'single'
                      ? 'bg-[#25D366] text-[#0E2640]'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  <Presentation className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Moja Moja', 'Single')}</span>
                </button>
              </div>

              <div className="mt-2 space-y-1 border-t border-white/10 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowOverviewGrid((v) => !v);
                    setShowThemePicker(false);
                    setShowControlMenu(false);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-bold text-slate-100 hover:bg-white/10"
                >
                  <span className="inline-flex items-center gap-2">
                    <LayoutGrid className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                    <span>{tr('Orodha ya Slaidi', 'Slide List')}</span>
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {deckSlides.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsExpandedDeck((v) => !v);
                    setShowControlMenu(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-slate-100 hover:bg-white/10"
                >
                  {isExpandedDeck ? (
                    <Minimize2 className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                  )}
                  <span>
                    {isExpandedDeck
                      ? tr('Funga Skrini Kamili', 'Exit Fullscreen')
                      : tr('Panua Skrini Kamili', 'Fullscreen View')}
                  </span>
                </button>

                {onChangeTheme && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowThemePicker((v) => !v);
                      setShowOverviewGrid(false);
                      setShowControlMenu(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-bold text-slate-100 hover:bg-white/10"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Palette className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      <span>{tr('Badilisha Theme', 'Change Theme')}</span>
                    </span>
                    <span className="truncate max-w-[90px] text-[10px] text-slate-400">
                      {tr(activeTheme.labelSw, activeTheme.labelEn)}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Author-Only Hidden PowerPoint Themes Drawer (opened only from corner menu) */}
      {showThemePicker && onChangeTheme && (
        <div className="rounded-xl border border-slate-700 bg-[#0B1726] p-3 text-white shadow-lg">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-amber-300">
              {tr('Chagua Theme ya PowerPoint:', 'Select PowerPoint Theme:')}
            </p>
            <button
              type="button"
              onClick={() => setShowThemePicker(false)}
              aria-label={tr('Funga', 'Close')}
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PPTX_THEMES.map((th) => {
              const selected = th.id === activeTheme.id;
              return (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => handleSelectTheme(th.id)}
                  className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition-all ${
                    selected
                      ? 'border-[#25D366] bg-[#133152] text-white ring-2 ring-[#25D366]/40'
                      : 'border-slate-700 bg-[#102033] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <span
                    className="h-8 w-8 shrink-0 rounded-lg border border-white/20 shadow-sm"
                    style={{
                      background: `linear-gradient(135deg, ${th.swatchPrimary} 55%, ${th.swatchAccent} 55%)`,
                    }}
                  />
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-extrabold">
                      {tr(th.labelSw, th.labelEn)}
                    </span>
                    <span className="block truncate text-[10px] text-slate-400">
                      {tr(th.subtitleSw, th.subtitleEn)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Slide Strip / Overview Grid */}
      {showOverviewGrid && (
        <div className="rounded-xl border border-slate-700 bg-[#0B1726] p-3 text-white shadow-lg">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#25D366]">
              {tr(`Slaidi Zote (${deckSlides.length})`, `All Slides (${deckSlides.length})`)}
            </span>
            <button
              type="button"
              onClick={() => setShowOverviewGrid(false)}
              aria-label={tr('Funga', 'Close')}
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
            {deckSlides.map((s, sIdx) => {
              const locked = sIdx > maxUnlockedSlideIdx;
              const active = sIdx === safeIdx;
              const label =
                s.kind === 'cover'
                  ? tr('Jalada Kuu', 'Cover Slide')
                  : s.kind === 'quiz'
                    ? s.checkpoint.title?.trim() ||
                      tr(`Mtihani #${s.checkpointIndex + 1}`, `Quiz #${s.checkpointIndex + 1}`)
                    : s.sectionTitle;
              const quizDone =
                s.kind === 'quiz' && isCheckpointPassed(s.checkpoint, attempt, quiz);

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    goToSlide(sIdx);
                    if (!locked) setShowOverviewGrid(false);
                  }}
                  className={`flex min-h-[68px] flex-col justify-between rounded-lg border p-2.5 text-left transition-all ${
                    active
                      ? 'border-[#25D366] bg-[#133152] text-white ring-2 ring-[#25D366]/40'
                      : locked
                        ? 'cursor-not-allowed border-slate-800 bg-slate-900/70 text-slate-500'
                        : 'border-slate-700 bg-[#102033] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 font-mono text-[10px] font-bold tabular-nums">
                    <span>{String(sIdx + 1).padStart(2, '0')}</span>
                    {locked ? (
                      <Lock className="h-3 w-3 text-amber-400" aria-hidden="true" />
                    ) : s.kind === 'quiz' ? (
                      quizDone ? (
                        <Unlock className="h-3 w-3 text-[#25D366]" aria-hidden="true" />
                      ) : (
                        <ClipboardCheck className="h-3 w-3 text-amber-300" aria-hidden="true" />
                      )
                    ) : null}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] font-bold leading-snug">{label}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Lock Notice Banner */}
      {lockNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950">
          <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{lockNotice}</span>
        </div>
      )}

      {/* Slides Viewport: Clean Vertical Scroll Stack OR Single Slide */}
      {layoutMode === 'vertical' ? (
        <div className="space-y-4 rounded-none bg-transparent p-0 sm:space-y-6">
          {visibleVerticalSlides.map((slide, sIdx) => (
            <div key={slide.id} id={`pptx-slide-card-${sIdx}`} className="scroll-mt-4">
              {renderSlideCard(slide, sIdx)}
            </div>
          ))}

          {lockedRemainingCount > 0 && (
            <div className="mx-2 flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-4 text-xs font-bold text-amber-950 shadow-xs sm:mx-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-extrabold">
                  {tr(
                    `Slaidi ${lockedRemainingCount} zilizobaki zimefungwa kwa muda`,
                    `${lockedRemainingCount} upcoming slide(s) are locked`
                  )}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-amber-900">
                  {tr(
                    'Jibu na ufaulu maswali ya kituo kilicho hapo juu ili slaidi za chini zifunguke moja kwa moja.',
                    'Answer and pass the quiz checkpoint above to unlock the remaining slides below.'
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-hidden rounded-none border-y border-slate-700 bg-[#0B1726] p-0 shadow-lg sm:rounded-2xl sm:border sm:p-4">
            {renderSlideCard(activeSlide, safeIdx)}
          </div>

          {/* Slide Prev / Progress / Next Footer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-2xs">
            <button
              type="button"
              disabled={safeIdx <= 0}
              onClick={() => goToSlide(safeIdx - 1)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-extrabold text-slate-800 hover:border-[#0E2640] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Iliyotangulia', 'Previous')}</span>
            </button>

            <div className="flex flex-1 items-center justify-center gap-1.5 overflow-x-auto px-2 py-1">
              {deckSlides.map((s, idx) => {
                const locked = idx > maxUnlockedSlideIdx;
                const active = idx === safeIdx;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goToSlide(idx)}
                    title={`${idx + 1} / ${deckSlides.length}`}
                    aria-label={`Slide ${idx + 1}`}
                    className={`h-2.5 rounded-full transition-all ${
                      active
                        ? 'w-7 bg-[#0E2640]'
                        : locked
                          ? 'w-2.5 bg-amber-300'
                          : s.kind === 'quiz'
                            ? 'w-3.5 bg-[#075E54]'
                            : 'w-2.5 bg-slate-300 hover:bg-slate-400'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              disabled={safeIdx >= deckSlides.length - 1}
              onClick={() => goToSlide(safeIdx + 1)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition-colors disabled:opacity-40 ${
                isAtGateStop
                  ? 'border border-amber-400 bg-amber-50 text-amber-950'
                  : 'bg-[#0E2640] text-white hover:bg-[#163A5F]'
              }`}
            >
              {isAtGateStop ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                  <span>{tr('Faulu Kwanza', 'Pass to Continue')}</span>
                </>
              ) : (
                <>
                  <span>{tr('Inayofuata', 'Next')}</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </>
      )}

      {/* PDF Attachment strip appears once forward gates are unlocked */}
      {hasPdfAttachment && allCheckpointsDone && onOpenPdf && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <div className="font-bold text-[#0E2640]">
            {tr('Faili la PDF linaloambatana:', 'Attached PDF File:')}{' '}
            <span className="font-semibold text-slate-600">{pdfFileName || 'document.pdf'}</span>
          </div>
          <button
            type="button"
            onClick={onOpenPdf}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#075E54] px-3 py-1.5 font-bold text-white hover:bg-[#054a42]"
          >
            <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Fungua PDF', 'Open PDF')}</span>
          </button>
        </div>
      )}
    </div>
  );
};
