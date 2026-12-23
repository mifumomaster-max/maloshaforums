import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Heart,
  MessageCircle,
  PenSquare,
  RotateCcw,
  Search,
  Share2,
} from 'lucide-react';
import {
  AuthPromptReason,
  MAKALA_SECTIONS,
  SortMode,
  Topic,
  getMakalaSection,
  isPosterCardTopic,
  matchesMakalaSection,
  resolveMakalaCover,
} from '../types';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';
import { estimateReadMinutes, formatElapsedMinutesLabel } from '../utils/formatters';
import { sortTopicsList } from '../utils/topicSort';
import { useLanguage } from '../context/LanguageContext';
import { AuthorName, Avatar } from './Avatar';
import { MakalaInlineComposer } from './MakalaInlineComposer';
import { MakalaArticleRenderer } from './MakalaArticleRenderer';
import { AuthorVerificationBadge } from './VerificationBadge';

interface MakalaNewsroomProps {
  articles: Topic[];
  allMakalaCount: number;
  loading: boolean;
  sortMode: SortMode;
  onChangeSort: (mode: SortMode) => void;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  userUid: string | null;
  userDisplayName: string;
  userPhoto: string;
  isAdmin?: boolean;
  isSuspended?: boolean;
  votedTopicIds: Set<string>;
  onToggleVote: (topic: Topic) => void;
  onShareTopic: (topic: Topic) => void;
  onOpenTopic: (topicId: string) => void;
  onTogglePrivate?: (topic: Topic) => void;
  onToggleArchive?: (topic: Topic) => void;
  onCreateMakalaPost: (data: {
    title: string;
    body: string;
    tags: string[];
    coverImage?: string;
  }) => Promise<void>;
  onSignIn: (reason?: AuthPromptReason) => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  onBackToAll: () => void;
  inlineExpanded: boolean;
  onInlineExpandedChange: (next: boolean) => void;
  expandTrigger?: number;
  entryToken?: number;
  onVisibleTopicIdsChange?: (ids: string[]) => void;
  onAuthorClick?: (author: { uid: string; displayName: string; photoURL?: string }) => void;
}

function isFirebaseHostingOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return (
    host === 'maloshaforums.web.app' ||
    host === 'maloshaforums.firebaseapp.com' ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com')
  );
}

const BbcCoverImage: React.FC<{
  src?: string;
  alt: string;
  priorityLoad?: boolean;
  isPosterCard?: boolean;
}> = ({ src, alt, priorityLoad = false, isPosterCard = false }) => {
  const [failed, setFailed] = useState(false);
  const [useProxy, setUseProxy] = useState(false);
  const rawResolved = resolveMakalaCover(src);
  const optimizedDirect = optimizeCloudinaryUrl(rawResolved, 1280, {
    quality: 'ultra',
  });
  const canTryProxy =
    Boolean(rawResolved) &&
    /^https?:\/\//i.test(rawResolved) &&
    !rawResolved.includes('res.cloudinary.com') &&
    !isFirebaseHostingOrigin();

  const imgSrc =
    useProxy && canTryProxy
      ? `/api/news-image-proxy?url=${encodeURIComponent(rawResolved)}`
      : optimizedDirect;

  useEffect(() => {
    setFailed(false);
    setUseProxy(false);
  }, [src]);

  if (!rawResolved || failed) {
    return null;
  }

  return (
    <div className="w-full overflow-hidden bg-slate-100">
      <img
        src={imgSrc}
        alt={alt}
        loading={priorityLoad ? 'eager' : 'lazy'}
        fetchPriority={priorityLoad ? 'high' : 'auto'}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (!useProxy && canTryProxy) {
            setUseProxy(true);
          } else {
            setFailed(true);
          }
        }}
        className={
          isPosterCard
            ? 'block h-auto w-full object-contain'
            : 'block max-h-[480px] w-full object-cover object-center'
        }
      />
    </div>
  );
};

function getCreatedMillis(topic: Topic): number {
  return topic.createdAt ? topic.createdAt.toMillis() : Date.now();
}

export const MakalaNewsroom: React.FC<MakalaNewsroomProps> = ({
  articles,
  allMakalaCount,
  loading,
  sortMode,
  onChangeSort,
  searchQuery,
  onChangeSearch,
  userUid,
  userDisplayName,
  userPhoto,
  isAdmin = false,
  isSuspended = false,
  votedTopicIds,
  onToggleVote,
  onShareTopic,
  onOpenTopic,
  onTogglePrivate,
  onToggleArchive,
  onCreateMakalaPost,
  onSignIn,
  onToast,
  onBackToAll,
  inlineExpanded,
  onInlineExpandedChange,
  expandTrigger = 0,
  entryToken = 0,
  onVisibleTopicIdsChange,
  onAuthorClick,
}) => {
  const { lang, tr, formatTime, getMakalaSectionLabel } = useLanguage();
  const [selectedSection, setSelectedSection] = useState<string>('recent');
  const [mixSeed, setMixSeed] = useState<number>(1);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [expandedTimeArticleId, setExpandedTimeArticleId] = useState<string | null>(null);
  // Only the 2 most recently published articles stay open by default; all others start collapsed
  const [articleExpandOverrides, setArticleExpandOverrides] = useState<Record<string, boolean>>({});

  const composerAnchorRef = useRef<HTMLDivElement>(null);
  const prevExpandedRef = useRef(inlineExpanded);
  const lastExpandTriggerRef = useRef(expandTrigger);
  const lastEntryTokenRef = useRef(entryToken);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (entryToken > 0 && entryToken !== lastEntryTokenRef.current) {
      lastEntryTokenRef.current = entryToken;
      setSelectedSection('recent');
      if (sortMode !== 'newest') {
        onChangeSort('newest');
      }
    }
  }, [entryToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const justOpened = inlineExpanded && !prevExpandedRef.current;
    const triggered = expandTrigger > lastExpandTriggerRef.current;
    prevExpandedRef.current = inlineExpanded;
    lastExpandTriggerRef.current = expandTrigger;

    if ((justOpened || triggered) && inlineExpanded) {
      const timer = window.setTimeout(() => {
        composerAnchorRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 70);
      return () => window.clearTimeout(timer);
    }
  }, [inlineExpanded, expandTrigger]);

  const todayFormatted = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'sw-TZ', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(new Date());
    } catch {
      return new Date().toLocaleDateString();
    }
  }, [lang]);

  // Chronological list used to identify the 2 most recently published articles (open by default)
  const recentArticles = useMemo(() => {
    return [...articles].sort((a, b) => {
      const diff = getCreatedMillis(b) - getCreatedMillis(a);
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });
  }, [articles]);

  const newestTwoIds = useMemo(
    () => new Set(recentArticles.slice(0, 2).map((a) => a.id)),
    [recentArticles]
  );

  const sectionCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: articles.length,
      recent: recentArticles.length,
    };
    for (const sec of MAKALA_SECTIONS) {
      counts[sec] = 0;
    }
    for (const art of articles) {
      const resolvedSec = getMakalaSection(art.tags, art.title);
      counts[resolvedSec] = (counts[resolvedSec] || 0) + 1;
    }
    return counts;
  }, [articles, recentArticles.length]);

  const sectionFilteredArticles = useMemo(() => {
    if (selectedSection === 'recent' || selectedSection === 'all') {
      return recentArticles;
    }
    return articles.filter((art) => matchesMakalaSection(art, selectedSection));
  }, [articles, recentArticles, selectedSection]);

  const displayedArticles = useMemo(() => {
    return sortTopicsList(sectionFilteredArticles, sortMode, mixSeed);
  }, [sectionFilteredArticles, sortMode, mixSeed]);

  useEffect(() => {
    if (!onVisibleTopicIdsChange) return;
    onVisibleTopicIdsChange(displayedArticles.map((a) => a.id));
  }, [displayedArticles, onVisibleTopicIdsChange]);

  const handleOpenInlineWriter = () => {
    if (!userUid) {
      onToast(
        tr(
          'Tengeneza akaunti au ingia (Google au Jisajili kawaida) ili kuandika makala.',
          'Create an account or sign in to write an article.'
        ),
        'error'
      );
      onSignIn('post');
      return;
    }
    if (isSuspended) {
      onToast(
        tr(
          'Akaunti yako imefungwa na msimamizi — huwezi kuandika makala.',
          'Your account is suspended — writing articles is disabled.'
        ),
        'error'
      );
      return;
    }
    onInlineExpandedChange(true);
    window.setTimeout(() => {
      composerAnchorRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 70);
  };

  const toggleArticleExpanded = (articleId: string, currentlyExpanded: boolean) => {
    setArticleExpandOverrides((prev) => ({
      ...prev,
      [articleId]: !currentlyExpanded,
    }));
  };

  const activeSectionLabel =
    selectedSection === 'all'
      ? tr('Habari Zote', 'All News')
      : selectedSection === 'recent'
        ? tr('Mpya Hivi Punde', 'Just In')
        : getMakalaSectionLabel(selectedSection);

  const activeSortLabel =
    sortMode === 'votes'
      ? tr('Pendwa Zaidi', 'Most Liked')
      : sortMode === 'oldest'
        ? tr('Zilizotangulia', 'Earlier')
        : sortMode === 'mixed'
          ? tr('Mchanganyiko', 'Mixed')
          : tr('Mpya Zaidi', 'Newest');

  const renderVisibilityBadge = (art: Topic) => {
    if (art.status !== 'private' && art.status !== 'archived') return null;
    return (
      <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">
        <EyeOff className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>
          {tr(
            'Imeondolewa kwa wengine · Unaiona wewe tu',
            'Hidden from others · Visible to you only'
          )}
        </span>
      </span>
    );
  };

  const renderVisibilityToggle = (art: Topic) => {
    const isAuthor = Boolean(userUid && art.authorId === userUid);
    if (!isAuthor && !isAdmin) return null;
    const isHidden = art.status === 'private' || art.status === 'archived';
    const handleClick = () => {
      if (art.status === 'archived') {
        if (isAdmin) onToggleArchive?.(art);
        return;
      }
      if (isAuthor && onTogglePrivate) {
        onTogglePrivate(art);
      } else if (isAdmin && onToggleArchive) {
        onToggleArchive(art);
      }
    };
    if (art.status === 'archived' && !isAdmin) {
      return null;
    }
    return (
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex min-h-[34px] items-center gap-1 border px-2 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
          isHidden
            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
        }`}
        title={
          isHidden
            ? tr('Rejesha ionekane kwa wote', 'Restore for everyone')
            : tr('Ondoa kwa wengine (ibaki kwako tu)', 'Hide from others (keep for yourself)')
        }
      >
        {isHidden ? (
          <>
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>{tr('Rejesha', 'Restore')}</span>
          </>
        ) : (
          <>
            <Eye className="h-3 w-3" aria-hidden="true" />
            <span>{tr('Ondoa kwa Wengine', 'Hide')}</span>
          </>
        )}
      </button>
    );
  };

  return (
    <div className="w-full bg-[#EAECEF] px-0 py-0 font-sans">
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600 sm:px-6">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onBackToAll}
            className="font-medium text-[#1D4E89] hover:underline"
          >
            {tr('Mada Zote', 'All Topics')}
          </button>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span className="font-semibold text-slate-900">{tr('Makala', 'Articles')}</span>
        </div>
        <span className="hidden text-[11px] capitalize text-slate-500 sm:inline">
          {todayFormatted}
        </span>
      </div>

      {/* BBC News Swahili Clean Masthead */}
      <header className="w-full overflow-hidden border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#141414] px-3.5 py-2 text-[11px] text-white/90 sm:px-6">
          <div className="flex items-center gap-2 font-sans font-bold tracking-wider uppercase">
            <span className="inline-block h-2 w-2 bg-[#B80000]" aria-hidden="true" />
            <span>{tr('DAWATI LA HABARI NA MAKALA', 'NEWS & EDITORIAL DESK')}</span>
          </div>
          <div className="flex items-center gap-2.5 text-[11px] text-slate-300 tabular-nums">
            <span className="capitalize">{todayFormatted}</span>
            <span aria-hidden="true" className="text-slate-600">|</span>
            <span className="font-semibold text-white">
              {tr(`Makala ${allMakalaCount}`, `${allMakalaCount} Articles`)}
            </span>
          </div>
        </div>

        <div className="relative bg-gradient-to-r from-[#8C0000] via-[#B80000] to-[#980000] px-3.5 py-3.5 text-white sm:px-6 sm:py-4">
          <div className="flex items-center justify-between gap-3 sm:gap-4">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="flex shrink-0 items-center gap-0.5 sm:hidden" aria-hidden="true">
                {['M', 'L', 'S'].map((letter, idx) => (
                  <span
                    key={idx}
                    className="inline-flex h-8 w-6 items-center justify-center bg-white font-sans text-sm font-black text-[#B80000] shadow-sm"
                  >
                    {letter}
                  </span>
                ))}
              </div>
              <div className="hidden shrink-0 items-center gap-1 sm:flex" aria-hidden="true">
                {['M', 'A', 'L', 'O', 'S', 'H', 'A'].map((letter, idx) => (
                  <span
                    key={idx}
                    className="inline-flex h-9 w-8 items-center justify-center bg-white font-sans text-base font-black text-[#B80000] shadow-sm"
                  >
                    {letter}
                  </span>
                ))}
              </div>
              <div className="min-w-0 border-l border-white/30 pl-3 sm:pl-4">
                <h1 className="truncate font-sans text-lg font-extrabold tracking-tight text-white sm:text-2xl">
                  {tr('HABARI & MAKALA', 'NEWS & ARTICLES')}
                </h1>
                <p className="mt-0.5 line-clamp-1 text-xs text-white/90 sm:text-[13px]">
                  {tr(
                    'Uchambuzi wa kina, ripoti maalum, na habari za jamii',
                    'In-depth analysis, special reports, and community news'
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenInlineWriter}
              className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 border border-white/25 bg-white px-3.5 py-2 text-xs font-extrabold tracking-wide text-[#B80000] uppercase shadow-sm transition-colors hover:bg-[#141414] hover:text-white whitespace-nowrap sm:min-h-[40px] sm:px-4"
            >
              <PenSquare className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="sm:hidden">{tr('Andika', 'Write')}</span>
              <span className="hidden sm:inline">{tr('Andika Makala', 'Write Article')}</span>
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <nav
          aria-label={tr('Vitengo vya Makala', 'Article Sections')}
          className="flex items-center gap-0.5 overflow-x-auto border-b border-slate-200 bg-white px-2.5 sm:px-5"
        >
          <button
            type="button"
            onClick={() => {
              setSelectedSection('recent');
              onChangeSort('newest');
            }}
            className={`min-h-[42px] border-b-[3px] px-3 py-2 text-xs font-extrabold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
              selectedSection === 'recent'
                ? 'border-[#B80000] bg-rose-50/50 text-[#B80000]'
                : 'border-transparent text-slate-700 hover:border-slate-300 hover:text-slate-950'
            }`}
          >
            {tr('Mpya Hivi Punde', 'Just In')} ({sectionCounts.recent ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setSelectedSection('all')}
            className={`min-h-[42px] border-b-[3px] px-3 py-2 text-xs font-extrabold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
              selectedSection === 'all'
                ? 'border-[#B80000] bg-rose-50/50 text-[#B80000]'
                : 'border-transparent text-slate-700 hover:border-slate-300 hover:text-slate-950'
            }`}
          >
            {tr('Habari Zote', 'All News')} ({allMakalaCount})
          </button>
          {MAKALA_SECTIONS.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setSelectedSection(sec)}
              className={`min-h-[42px] border-b-[3px] px-3 py-2 text-xs font-extrabold tracking-wide transition-colors whitespace-nowrap shrink-0 ${
                selectedSection === sec
                  ? 'border-[#B80000] bg-rose-50/50 text-[#B80000]'
                  : 'border-transparent text-slate-700 hover:border-slate-300 hover:text-slate-950'
              }`}
            >
              {getMakalaSectionLabel(sec)}
              {(sectionCounts[sec] ?? 0) > 0 ? ` (${sectionCounts[sec]})` : ''}
            </button>
          ))}
        </nav>

        {/* Search & Sort Toolbar — Articles Start Directly Immediately Below These Sort Buttons */}
        <div className="flex flex-col gap-2.5 bg-[#F4F4F4] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onChangeSearch(e.target.value)}
              placeholder={tr(
                'Tafuta makala mpya, mada au mwandishi...',
                'Search latest articles, topics, or authors...'
              )}
              aria-label={tr('Tafuta makala', 'Search articles')}
              className="min-h-[38px] w-full border border-slate-300 bg-white py-1.5 pr-3.5 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#B80000] focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label={tr('Mpangilio wa makala', 'Article sorting')}
            className="grid grid-cols-2 border border-slate-300 bg-white p-0.5 sm:inline-flex shrink-0"
          >
            {(
              [
                { id: 'newest', label: tr('Mpya Zaidi', 'Newest') },
                { id: 'oldest', label: tr('Zilizotangulia', 'Earlier') },
                { id: 'votes', label: tr('Pendwa Zaidi', 'Most Liked') },
                { id: 'mixed', label: tr('Mchanganyiko', 'Mixed') },
              ] as { id: SortMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={sortMode === opt.id}
                onClick={() => {
                  if (opt.id === 'mixed') {
                    setMixSeed((s) => s + 1);
                  }
                  onChangeSort(opt.id);
                }}
                className={`min-h-[36px] cursor-pointer px-3 py-1 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  sortMode === opt.id
                    ? 'bg-[#B80000] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Inline Makala Composer (Shown only when user clicks Andika Makala) */}
      <div
        ref={composerAnchorRef}
        className="scroll-mt-[calc(var(--malosha-header-h,106px)+14px)]"
      >
        <MakalaInlineComposer
          expanded={inlineExpanded}
          onExpandedChange={onInlineExpandedChange}
          initialSection={
            selectedSection !== 'all' && selectedSection !== 'recent'
              ? selectedSection
              : undefined
          }
          userUid={userUid}
          userDisplayName={userDisplayName}
          userPhoto={userPhoto}
          isSuspended={isSuspended}
          onSignIn={onSignIn}
          onSubmitArticle={onCreateMakalaPost}
          onToast={onToast}
        />
      </div>

      {/* Subtle Filter Status Strip Only When Filtering/Searching */}
      {(selectedSection !== 'recent' || sortMode !== 'newest' || searchQuery.trim() !== '') && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#FAFAFA] px-3.5 py-2 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-700">
            <span className="font-bold text-[#B80000]">{activeSectionLabel}</span>
            <span aria-hidden="true">·</span>
            <span>
              {tr('Mpangilio:', 'Order:')} <strong>{activeSortLabel}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-slate-500">
              {tr(`Makala ${displayedArticles.length}`, `${displayedArticles.length} articles`)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedSection('recent');
              onChangeSort('newest');
              onChangeSearch('');
            }}
            className="font-semibold text-[#1D4E89] hover:underline"
          >
            {tr('Rejesha Hivi Punde', 'Reset to Just In')}
          </button>
        </div>
      )}

      {/* Main Feed: ALL Articles Open Immediately Right Below Sort Buttons (BBC Swahili Layout) */}
      {loading && articles.length === 0 ? (
        <div className="space-y-2 bg-[#EAECEF] py-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="border-t-2 border-[#B80000] bg-white p-4 sm:p-6 animate-pulse">
              <div className="h-5 w-32 bg-rose-100" />
              <div className="mt-3 h-7 w-4/5 bg-slate-100" />
              <div className="mt-3 aspect-[16/9] w-full bg-slate-100" />
              <div className="mt-4 space-y-2">
                <div className="h-4 w-full bg-slate-100" />
                <div className="h-4 w-11/12 bg-slate-100" />
                <div className="h-4 w-4/5 bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : displayedArticles.length === 0 ? (
        <div className="border-b border-slate-200 bg-white px-6 py-12 text-center">
          <h2 className="font-sans text-xl font-bold text-[#141414]">
            {tr(
              'Hakuna makala zilizopatikana katika sehemu hii',
              'No articles found in this section'
            )}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            {selectedSection !== 'all'
              ? tr(
                  'Bonyeza "Habari Zote" kuona makala nyingine au andika makala mpya kwenye kitengo hiki.',
                  'Click "All News" to view other articles or write a new article in this section.'
                )
              : tr(
                  'Kuwa wa kwanza kuchapisha makala mpya yenye picha na uchambuzi wa kina.',
                  'Be the first to publish a new article with images and in-depth analysis.'
                )}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {selectedSection !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedSection('all')}
                className="min-h-[42px] border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                {tr('Onyesha Habari Zote', 'Show All News')}
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenInlineWriter}
              className="inline-flex min-h-[42px] items-center gap-1.5 bg-[#B80000] px-5 py-2 text-xs font-bold text-white hover:bg-[#990000]"
            >
              <PenSquare className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Andika Makala Mpya', 'Write New Article')}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5 bg-[#EAECEF] pt-2 pb-8">
          {displayedArticles.map((art, idx) => {
            const isExpanded = Object.prototype.hasOwnProperty.call(articleExpandOverrides, art.id)
              ? articleExpandOverrides[art.id]
              : newestTwoIds.has(art.id);
            const isCollapsed = !isExpanded;
            const isTimeExpanded = expandedTimeArticleId === art.id;
            const elapsedText = formatElapsedMinutesLabel(art.createdAt, nowMs, lang);
            const exactTimeText = formatTime(art.createdAt);
            const sectionLabel = getMakalaSectionLabel(getMakalaSection(art.tags, art.title));
            const readMins = estimateReadMinutes(art.body);
            const voted = votedTopicIds.has(art.id);
            const hasCover = Boolean(resolveMakalaCover(art.coverImage));

            return (
              <article
                key={art.id}
                className="mx-auto w-full max-w-3xl border-t-[2px] border-[#B80000] border-b border-slate-200 bg-white shadow-2xs"
              >
                {/* Flush-Left BBC Crimson Elapsed Time Block + Compact Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white pr-3 sm:pr-5">
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTimeArticleId((curr) => (curr === art.id ? null : art.id))
                      }
                      aria-expanded={isTimeExpanded}
                      title={tr(
                        'Bonyeza kuona tarehe na saa kamili',
                        'Tap to view exact date and time'
                      )}
                      className="inline-flex min-h-[28px] items-center gap-1.5 bg-[#B80000] px-3 py-1 text-[11.5px] font-bold tracking-tight text-white tabular-nums transition-colors hover:bg-[#8C0000]"
                    >
                      <span>{isTimeExpanded ? exactTimeText : elapsedText}</span>
                    </button>

                    <span className="truncate text-[11.5px] font-bold uppercase tracking-wide text-slate-600">
                      {sectionLabel}
                    </span>

                    {isCollapsed && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 tabular-nums">
                        <Heart
                          className={`h-3 w-3 ${voted ? 'fill-rose-600 text-rose-600' : 'text-slate-400'}`}
                          aria-hidden="true"
                        />
                        <span>{art.upvotesCount}</span>
                      </span>
                    )}

                    {renderVisibilityBadge(art)}
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleArticleExpanded(art.id, isExpanded)}
                    aria-expanded={isExpanded}
                    className="inline-flex min-h-[30px] items-center gap-1 px-2 py-1 text-[11.5px] font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-[#B80000]"
                  >
                    {isCollapsed ? (
                      <>
                        <span>{tr('Fungua Makala', 'Expand Article')}</span>
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <span>{tr('Funga', 'Collapse')}</span>
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>

                {/* Clean Crisp Bold Sans-Serif Headline — tap to expand/collapse inline */}
                <div className="px-4 pt-3 pb-3 sm:px-6">
                  <button
                    type="button"
                    onClick={() => toggleArticleExpanded(art.id, isExpanded)}
                    aria-expanded={isExpanded}
                    className="block w-full break-words text-left font-sans text-[18px] font-bold leading-[1.32] tracking-[-0.015em] text-[#141414] transition-colors hover:text-[#B80000] sm:text-[21px]"
                  >
                    {art.title}
                  </button>
                </div>

                {/* Collapsed Summary Meta vs Full Expanded Article */}
                {isCollapsed ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2 text-[11.5px] text-slate-500 sm:px-6">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-semibold text-slate-700">
                        <AuthorName uid={art.authorId} fallback={art.authorName} />
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{tr(`Dakika ${readMins}`, `${readMins} min`)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {tr(`Maoni ${art.repliesCount}`, `${art.repliesCount} comments`)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleArticleExpanded(art.id, false)}
                      className="inline-flex items-center gap-1 font-bold text-[#B80000] hover:underline"
                    >
                      <span>{tr('Fungua kusoma', 'Open to read')}</span>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <>
                    {hasCover && (
                      <div className="px-4 pb-3 sm:px-6">
                        <BbcCoverImage
                          src={art.coverImage}
                          alt={art.title}
                          priorityLoad={idx < 3}
                          isPosterCard={isPosterCardTopic(art)}
                        />
                      </div>
                    )}

                    <div className="px-4 pt-1 pb-4 sm:px-6">
                      <MakalaArticleRenderer body={art.body} inlineFeedMode />

                      {/* Quiet Author & Read-Time Byline */}
                      <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <button
                          type="button"
                          onClick={() =>
                            onAuthorClick?.({
                              uid: art.authorId,
                              displayName: art.authorName,
                              photoURL: art.authorPhoto,
                            })
                          }
                          className="inline-flex items-center gap-1.5 font-semibold text-slate-800 hover:text-[#1D4E89] hover:underline"
                        >
                          <Avatar
                            name={art.authorName}
                            photoURL={art.authorPhoto}
                            uid={art.authorId}
                            size="sm"
                          />
                          <span>
                            <AuthorName uid={art.authorId} fallback={art.authorName} />
                          </span>
                          <AuthorVerificationBadge uid={art.authorId} size="xs" />
                        </button>
                        <span aria-hidden="true">·</span>
                        <span>{exactTimeText}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                          <span>
                            {tr(`Dakika ${readMins}`, `${readMins} min read`)}
                          </span>
                        </span>
                      </div>

                      {/* Interactive Social & Manual Fold Bar */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleVote(art)}
                            aria-pressed={voted}
                            className={`inline-flex min-h-[36px] items-center gap-1 border px-2.5 py-1 font-semibold transition-colors ${
                              voted
                                ? 'border-rose-300 bg-rose-50 text-rose-700'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${voted ? 'fill-rose-600 text-rose-600' : ''}`}
                              aria-hidden="true"
                            />
                            <span className="font-mono tabular-nums">{art.upvotesCount}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenTopic(art.id)}
                            className="inline-flex min-h-[36px] items-center gap-1 border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <MessageCircle className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                            <span>{tr('Maoni', 'Comments')}</span>
                            <span className="font-mono tabular-nums">{art.repliesCount}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onShareTopic(art)}
                            aria-label={tr(
                              `Shiriki ${art.title} (${art.sharesCount ?? 0})`,
                              `Share ${art.title} (${art.sharesCount ?? 0})`
                            )}
                            className="inline-flex min-h-[36px] items-center gap-1 border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Share2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                            <span className="font-mono tabular-nums">{art.sharesCount ?? 0}</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {renderVisibilityToggle(art)}
                          <button
                            type="button"
                            onClick={() => toggleArticleExpanded(art.id, isExpanded)}
                            className="inline-flex min-h-[36px] items-center gap-1 border border-slate-200 bg-slate-50 px-3 py-1 font-semibold text-slate-700 transition-colors hover:border-[#B80000] hover:bg-rose-50 hover:text-[#B80000]"
                          >
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{tr('Funga Makala', 'Collapse')}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
