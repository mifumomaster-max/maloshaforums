import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Heart,
  Languages,
  LayoutTemplate,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Newspaper,
  Pin,
  PinOff,
  RotateCcw,
  Share2,
  Store,
  Trash2,
  Unlock,
  UserPlus,
} from 'lucide-react';
import {
  AuthPromptReason,
  BusinessAd,
  Topic,
  TopicReference,
  getDisplayTopicTags,
  getMakalaSection,
  isPosterCardTopic,
  normalizeBoardCategory,
  resolveMakalaCover,
} from '../types';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';
import { incrementTopicViewCount } from '../services/forumService';
import {
  isLikelyEnglishNewsItem,
  translateNewsItemToSwahili,
} from '../services/maloshaAiService';
import { estimateReadMinutes, formatElapsedMinutesLabel } from '../utils/formatters';
import { hasScholarlyFormatting } from '../utils/editorialFormatter';
import {
  CachedSwahiliNewsTranslation,
  buildNewsSourceVirtualUid,
  isFollowingNewsSource,
  readCachedKijiweniNewsTranslation,
  recordKijiweniEngagement,
  resolveTopicNewsCategory,
  subscribeKijiweniPrefsChange,
  toggleFollowedNewsSource,
  writeCachedKijiweniNewsTranslation,
} from '../utils/kijiweniNewsPrefs';
import { isAiKijiweniPost } from '../utils/kijiweniStudioBridge';
import {
  getUserFontOptionMeta,
  useKijiweniUserTypography,
} from '../utils/kijiweniUserTypography';
import {
  MakalaReadProgressEntry,
  clearMakalaReadProgress,
  getMakalaTopicReadProgress,
  saveMakalaReadProgress,
} from '../utils/makalaReadProgress';
import {
  GeneratedNewspaperResult,
  exportMakalaNewspaperPdf,
  generateMakalaNewspaperPages,
  triggerNewspaperPageDownload,
} from '../utils/makalaNewspaperExport';
import { useLanguage } from '../context/LanguageContext';
import { AuthorName, Avatar, OnlineStatusPill } from './Avatar';
import { MakalaArticleRenderer } from './MakalaArticleRenderer';
import { LinkedText, RichText, extractFirstUrl } from './RichText';
import { FacebookCommentsThread } from './FacebookCommentsThread';
import { AuthorVerificationBadge, VerificationBadge } from './VerificationBadge';
import { OrderedPhotoAlbum } from './OrderedPhotoAlbum';
import { InlineBusinessShowcase } from './InlineBusinessShowcase';

interface TopicDetailProps {
  topic: Topic;
  latestMakala?: Topic[];
  onOpenTopic?: (topicId: string) => void;
  userUid: string | null;
  userDisplayName: string;
  userPhoto: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  hasVotedTopic: boolean;
  onBack: () => void;
  onSelectBoard: (board: Topic['category']) => void;
  onToggleTopicVote: (topic: Topic) => void;
  onShareTopic: (topic: Topic) => void;
  onEditTopic: (topic: Topic) => void;
  onToggleLock: (topic: Topic) => void;
  onTogglePin: (topic: Topic) => void;
  onToggleArchive?: (topic: Topic) => void;
  onTogglePrivate?: (topic: Topic) => void;
  onDeleteTopic: (topic: Topic) => void;
  onOpenReport: (targetType: 'topic' | 'reply', targetId: string) => void;
  onAuthorClick?: (author: { uid: string; displayName: string; photoURL?: string }) => void;
  onSignIn: (reason?: AuthPromptReason) => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  onRequestConfirm: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  }) => void;
  businessAds?: BusinessAd[];
  hideBusinessIcon?: boolean;
  hasUnseenBusinessAds?: boolean;
  unseenBusinessAdsCount?: number;
  onMarkBusinessAdsSeen?: () => void;
  onSendToPosterStudio?: (topic: Topic) => void;
  onHideAiPostForUser?: (topic: Topic) => void;
  onTopicReplyCountSync?: (topicId: string, repliesCount: number) => void;
}

export const TopicDetail: React.FC<TopicDetailProps> = ({
  topic,
  latestMakala = [],
  onOpenTopic,
  userUid,
  userDisplayName,
  userPhoto,
  isAdmin,
  isSuspended = false,
  hasVotedTopic,
  onBack,
  onSelectBoard,
  onToggleTopicVote,
  onShareTopic,
  onEditTopic,
  onToggleLock,
  onTogglePin,
  onToggleArchive,
  onTogglePrivate,
  onDeleteTopic,
  onOpenReport,
  onAuthorClick,
  onSignIn,
  onToast,
  onRequestConfirm,
  businessAds = [],
  hideBusinessIcon = false,
  hasUnseenBusinessAds = false,
  unseenBusinessAdsCount = 0,
  onMarkBusinessAdsSeen,
  onSendToPosterStudio,
  onHideAiPostForUser,
  onTopicReplyCountSync,
}) => {
  const { lang, tr, formatTime, getBoardLabel, getJobTypeLabel, getMakalaSectionLabel } = useLanguage();
  const [coverFailed, setCoverFailed] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [showExactTime, setShowExactTime] = useState(false);
  const [businessShowcaseOpen, setBusinessShowcaseOpen] = useState(false);
  const [newspaperGenerating, setNewspaperGenerating] = useState(false);
  const [newspaperResult, setNewspaperResult] = useState<GeneratedNewspaperResult | null>(null);
  const [showingOriginalEn, setShowingOriginalEn] = useState(false);
  const [translatingNews, setTranslatingNews] = useState(false);
  const [savedTranslation, setSavedTranslation] = useState<CachedSwahiliNewsTranslation | null>(
    () => readCachedKijiweniNewsTranslation(userUid, topic.id)
  );
  const autoTranslatedTopicIdsRef = useRef<Set<string>>(new Set());
  const isVirtualNewsAuthor =
    topic.authorId === 'malosha_live_wire' || topic.id.startsWith('live_news_');
  const newsPublisherName = (topic.newsSource || topic.authorName || 'Malosha Wire').trim();
  const newsPublisherUid = isVirtualNewsAuthor
    ? buildNewsSourceVirtualUid(newsPublisherName)
    : topic.authorId;
  const resolvedDetailNewsCat = resolveTopicNewsCategory(topic);
  const userTypography = useKijiweniUserTypography(userUid);
  const userTitleFontMeta = getUserFontOptionMeta(userTypography.titleFont);
  const userBodyFontMeta = getUserFontOptionMeta(userTypography.bodyFont);
  const [followingDetailSource, setFollowingDetailSource] = useState<boolean>(() =>
    isFollowingNewsSource(userUid, newsPublisherName)
  );
  useEffect(() => {
    setFollowingDetailSource(isFollowingNewsSource(userUid, newsPublisherName));
    return subscribeKijiweniPrefsChange(() => {
      setFollowingDetailSource(isFollowingNewsSource(userUid, newsPublisherName));
    });
  }, [userUid, newsPublisherName]);

  const activeBusinessAds = React.useMemo(
    () => businessAds.filter((ad) => ad.isActive),
    [businessAds]
  );
  const showBusinessIcon = !hideBusinessIcon;

  const handleToggleBusinessShowcase = () => {
    const next = !businessShowcaseOpen;
    setBusinessShowcaseOpen(next);
    if (next) {
      onMarkBusinessAdsSeen?.();
    }
  };

  useEffect(() => {
    setCoverFailed(false);
    setShowExactTime(false);
    setBusinessShowcaseOpen(false);
    setNewspaperGenerating(false);
    setNewspaperResult(null);
    setShowingOriginalEn(false);
    setSavedTranslation(readCachedKijiweniNewsTranslation(userUid, topic.id));
  }, [topic.id, topic.coverImage, userUid]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const isTopicAuthor = userUid !== null && topic.authorId === userUid;
  const isLiveSyndicatedTopic = topic.id.startsWith('live_news_');
  const canManageTopic = !isLiveSyndicatedTopic && (isTopicAuthor || isAdmin);
  const isAiPost = isAiKijiweniPost(topic);
  const isReadOnlySuspended = isSuspended && !isAdmin;
  const isPrivateTopic = topic.status === 'private';
  const normalizedBoard = normalizeBoardCategory(topic.category);
  const isMakala = normalizedBoard === 'Makala';
  const isFursa = normalizedBoard === 'Fursa';
  const isKijiweni = normalizedBoard === 'Kijiweni';
  const isPosterCard = isPosterCardTopic(topic);
  const visibleTags = getDisplayTopicTags(topic.tags);
  const readMinutes = estimateReadMinutes(topic.body);
  const albumImages = React.useMemo(() => {
    if (Array.isArray(topic.images) && topic.images.length > 0) {
      return topic.images;
    }
    return topic.coverImage ? [topic.coverImage] : [];
  }, [topic.images, topic.coverImage]);

  const otherLatestMakala = latestMakala.filter((item) => item.id !== topic.id).slice(0, 6);
  const makalaSection = getMakalaSection(topic.tags);

  // Makala "Soma Ulipoishia": restore saved scroll position across tabs, restarts, and weeks
  const [savedMakalaPos, setSavedMakalaPos] = useState<MakalaReadProgressEntry | null>(null);
  const [showResumeBar, setShowResumeBar] = useState(false);
  const [optimisticMinViews, setOptimisticMinViews] = useState(0);

  const handleGenerateNewspaper = async () => {
    if (newspaperGenerating) return;
    setNewspaperGenerating(true);
    try {
      const res = await generateMakalaNewspaperPages(topic, lang);
      setNewspaperResult(res);
      if (res.pages.length > 0) {
        exportMakalaNewspaperPdf(res);
        onToast(
          tr(
            `Gazeti lote la makala (kurasa ${res.pages.length}) limepakuliwa kama PDF!`,
            `Full newspaper edition (${res.pages.length} page${res.pages.length > 1 ? 's' : ''}) downloaded as PDF!`
          )
        );
      }
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kutengeneza gazeti la makala.', 'Failed to generate newspaper edition.'),
        'error'
      );
    } finally {
      setNewspaperGenerating(false);
    }
  };

  const handleDownloadAllNewspaperPages = () => {
    if (!newspaperResult || newspaperResult.pages.length === 0) return;
    exportMakalaNewspaperPdf(newspaperResult);
    onToast(
      tr(
        `Gazeti lote (kurasa ${newspaperResult.pages.length}) limepakuliwa kama PDF.`,
        `Full newspaper edition (${newspaperResult.pages.length} pages) downloaded as PDF.`
      )
    );
  };

  const isNewsTopic = Boolean(topic.isAiNews || topic.newsSource || topic.newsCategory);
  const detailLooksEnglish = React.useMemo(
    () =>
      Boolean(
        isNewsTopic &&
          isLikelyEnglishNewsItem({
            id: topic.id,
            title: topic.title,
            summary: topic.body,
            link: '',
            source: topic.newsSource || '',
            publishedAt: '',
            category: 'world',
          })
      ),
    [isNewsTopic, topic.id, topic.title, topic.body, topic.newsSource]
  );
  const hasStoredOriginalEn = Boolean(
    isNewsTopic &&
      !detailLooksEnglish &&
      ((topic.newsOriginalTitle && topic.newsOriginalTitle.trim()) ||
        (topic.newsOriginalBody && topic.newsOriginalBody.trim()))
  );

  useEffect(() => {
    if (!detailLooksEnglish || savedTranslation || autoTranslatedTopicIdsRef.current.has(topic.id)) {
      return;
    }
    autoTranslatedTopicIdsRef.current.add(topic.id);
    let cancelled = false;
    setTranslatingNews(true);
    void translateNewsItemToSwahili({ title: topic.title, summary: topic.body })
      .then((translated) => {
        if (cancelled) return;
        const entry: CachedSwahiliNewsTranslation = {
          title: translated.title || topic.title,
          summary: translated.summary || topic.body,
          showingSw: true,
          translatedAt: Date.now(),
        };
        setSavedTranslation(entry);
        writeCachedKijiweniNewsTranslation(userUid, topic.id, entry);
      })
      .catch(() => {
        // ignore transient translation network errors
      })
      .finally(() => {
        if (!cancelled) setTranslatingNews(false);
      });
    return () => {
      cancelled = true;
    };
  }, [detailLooksEnglish, savedTranslation, topic.id, topic.title, topic.body, userUid]);

  const detailShowingSw = hasStoredOriginalEn
    ? !showingOriginalEn
    : Boolean(savedTranslation?.showingSw && savedTranslation.summary);
  const detailActiveTitle = hasStoredOriginalEn
    ? showingOriginalEn
      ? topic.newsOriginalTitle || topic.title
      : topic.title
    : detailShowingSw && savedTranslation?.title
      ? savedTranslation.title
      : topic.title;
  const detailActiveBody = hasStoredOriginalEn
    ? showingOriginalEn
      ? topic.newsOriginalBody || topic.body
      : topic.body
    : detailShowingSw && savedTranslation?.summary
      ? savedTranslation.summary
      : topic.body;
  const canToggleDetailLanguage = Boolean(
    isNewsTopic && (hasStoredOriginalEn || savedTranslation || detailLooksEnglish)
  );

  const handleToggleDetailLanguage = async () => {
    if (hasStoredOriginalEn) {
      setShowingOriginalEn((prev) => !prev);
      return;
    }
    if (savedTranslation) {
      const toggled: CachedSwahiliNewsTranslation = {
        ...savedTranslation,
        showingSw: !savedTranslation.showingSw,
      };
      setSavedTranslation(toggled);
      writeCachedKijiweniNewsTranslation(userUid, topic.id, toggled);
      return;
    }
    if (translatingNews) return;
    setTranslatingNews(true);
    try {
      const translated = await translateNewsItemToSwahili({
        title: topic.title,
        summary: topic.body,
      });
      const entry: CachedSwahiliNewsTranslation = {
        title: translated.title || topic.title,
        summary: translated.summary || topic.body,
        showingSw: true,
        translatedAt: Date.now(),
      };
      setSavedTranslation(entry);
      writeCachedKijiweniNewsTranslation(userUid, topic.id, entry);
      onToast(tr('Habari imetafsiriwa kwenda Kiswahili!', 'Translated to Swahili!'));
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindikana kutafsiri habari hii kwa sasa.', 'Translation failed right now.'),
        'error'
      );
    } finally {
      setTranslatingNews(false);
    }
  };

  useEffect(() => {
    setOptimisticMinViews(0);
    if (!isKijiweni) return;
    recordKijiweniEngagement(userUid, topic, 'expand');
    // Skip Firestore view write on AI news to conserve Spark Plan writes & snapshot reads
    if (!userUid || isNewsTopic) return;
    void incrementTopicViewCount(topic.id).then((counted) => {
      if (counted) {
        setOptimisticMinViews((prev) => Math.max(prev, Number(topic.viewsCount || 0) + 1));
      }
    });
  }, [isKijiweni, isNewsTopic, topic, userUid]);

  const kijiweniViews = Math.max(0, Number(topic.viewsCount || 0), optimisticMinViews);

  useEffect(() => {
    if (!isMakala) {
      setSavedMakalaPos(null);
      setShowResumeBar(false);
      return;
    }

    const existing = getMakalaTopicReadProgress(userUid, topic.id);
    if (existing && existing.scrollY > 110) {
      setSavedMakalaPos(existing);
      setShowResumeBar(true);

      const jumpToSaved = () => {
        if (window.scrollY < 100) {
          window.scrollTo({ top: existing.scrollY, behavior: 'auto' });
        }
      };
      const raf = window.requestAnimationFrame(jumpToSaved);
      const t1 = window.setTimeout(jumpToSaved, 160);
      const t2 = window.setTimeout(jumpToSaved, 480);
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    } else {
      setSavedMakalaPos(null);
      setShowResumeBar(false);
    }
  }, [isMakala, topic.id, userUid]);

  useEffect(() => {
    if (!isMakala) return;

    let throttleTimer: number | null = null;
    const persistCurrentPosition = () => {
      const y = Math.round(window.scrollY || 0);
      if (y < 90) return;
      const docHeight = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight
      );
      const pct = Math.min(100, Math.max(1, Math.round((y / docHeight) * 100)));
      saveMakalaReadProgress(userUid, {
        topicId: topic.id,
        title: topic.title,
        coverImage: topic.coverImage,
        section: makalaSection,
        scrollY: y,
        progressPct: pct,
        updatedAtMs: Date.now(),
      });
    };

    const onScroll = () => {
      if (throttleTimer !== null) return;
      throttleTimer = window.setTimeout(() => {
        throttleTimer = null;
        persistCurrentPosition();
      }, 280);
    };

    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        persistCurrentPosition();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('pagehide', persistCurrentPosition);

    return () => {
      if (throttleTimer !== null) {
        window.clearTimeout(throttleTimer);
      }
      persistCurrentPosition();
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('pagehide', persistCurrentPosition);
    };
  }, [isMakala, topic.id, topic.title, topic.coverImage, makalaSection, userUid]);

  return (
    <div className="w-full px-0 py-0">
      {/* Mobile Back Button + Desktop Breadcrumb */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3.5 py-2 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-[#1D4E89] hover:underline md:hidden"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{tr('Rudi Nyuma', 'Back')}</span>
        </button>

        <nav
          aria-label={tr('Njia ya chapisho', 'Breadcrumb')}
          className="hidden md:flex flex-wrap items-center gap-1.5 text-xs text-slate-600"
        >
          <button
            type="button"
            onClick={onBack}
            className="font-medium text-[#1D4E89] hover:underline"
          >
            {tr('Mada Zote', 'All Topics')}
          </button>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <button
            type="button"
            onClick={() => onSelectBoard(normalizedBoard)}
            className="font-medium text-[#1D4E89] hover:underline"
          >
            {getBoardLabel(normalizedBoard)}
          </button>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          <span className="max-w-md truncate text-slate-800">
            {topic.title.trim() || tr('Chapisho la Picha', 'Photo Post')}
          </span>
        </nav>
      </div>

      {topic.status === 'archived' && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-3.5 py-3 text-xs text-amber-950 sm:px-6">
          <div className="flex items-center gap-2 font-semibold">
            <EyeOff className="h-4 w-4 shrink-0 text-amber-800" aria-hidden="true" />
            <span>
              {isMakala
                ? tr(
                    'Makala hii imeondolewa kwa wengine na sasa inaonekana kwako pekee.',
                    'This article is hidden from others and is visible only to you.'
                  )
                : tr(
                    'Chapisho hili limefungwa kwa sababu ya maudhui mabaya na halionekani kwa watumiaji wengine.',
                    'This post is closed due to harmful content and is hidden from all other users.'
                  )}
            </span>
          </div>
          {(isAdmin || (isMakala && isTopicAuthor)) && onToggleArchive && (
            <button
              type="button"
              onClick={() => onToggleArchive(topic)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5F]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Rejesha kwa Wote', 'Restore for Everyone')}</span>
            </button>
          )}
        </div>
      )}

      {isPrivateTopic && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-300 bg-slate-100 px-3.5 py-3 text-xs text-slate-900 sm:px-6">
          <div className="flex items-center gap-2 font-semibold">
            <EyeOff className="h-4 w-4 shrink-0 text-slate-700" aria-hidden="true" />
            <span>
              {tr(
                'Chapisho hili limefungwa kwa faragha — linaonekana kwenye akaunti yako pekee.',
                'This post is locked to private — visible only in your account.'
              )}
            </span>
          </div>
          {isTopicAuthor && onTogglePrivate && (!isSuspended || isAdmin) && (
            <button
              type="button"
              onClick={() => onTogglePrivate(topic)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5F]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tr('Fungua kwa Wote', 'Make Public')}</span>
            </button>
          )}
        </div>
      )}

      {/* Main Content Presentation */}
      {isMakala ? (
        /* ── MAKALA: Full-Page BBC News Swahili Reader & Latest News Sidebar ─────────────── */
        <div className="w-full space-y-2 bg-[#ECEFF4] pb-4">
          {/* BBC Crimson Top Strip — single sleek row on mobile, full 7-block masthead on sm+ */}
          <div className="flex items-center justify-between gap-2 bg-[#B80000] px-3.5 py-2.5 text-white sm:px-6 sm:py-3">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <div className="flex shrink-0 items-center gap-0.5 sm:hidden" aria-hidden="true">
                {['M', 'L', 'S'].map((letter, idx) => (
                  <span
                    key={idx}
                    className="inline-flex h-5 w-4 items-center justify-center bg-white font-sans text-[11px] font-black text-[#B80000]"
                  >
                    {letter}
                  </span>
                ))}
              </div>
              <div className="hidden shrink-0 items-center gap-1 sm:flex" aria-hidden="true">
                {['M', 'A', 'L', 'O', 'S', 'H', 'A'].map((letter, idx) => (
                  <span
                    key={idx}
                    className="inline-flex h-6 w-5 items-center justify-center bg-white font-sans text-xs font-black text-[#B80000]"
                  >
                    {letter}
                  </span>
                ))}
              </div>
              <span className="min-w-0 truncate border-l border-white/30 pl-2 text-[11px] font-black tracking-wide uppercase sm:pl-3 sm:text-xs">
                {tr('Makala', 'Articles')} · {getMakalaSectionLabel(makalaSection)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onSelectBoard('Makala')}
              className="shrink-0 text-[11px] font-bold text-white/95 underline-offset-4 hover:underline whitespace-nowrap sm:text-xs"
            >
              <span className="sm:hidden">{tr('Habari Zote →', 'All News →')}</span>
              <span className="hidden sm:inline">{tr('Makala Zote Mpya →', 'All Latest Articles →')}</span>
            </button>
          </div>

          {showResumeBar && savedMakalaPos && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-950 sm:px-6">
              <div className="flex items-center gap-2 font-bold">
                <Clock className="h-4 w-4 shrink-0 text-[#B80000]" aria-hidden="true" />
                <span>
                  {tr(
                    `Umeendelea ulipoishia (${savedMakalaPos.progressPct}%)`,
                    `Resumed where you left off (${savedMakalaPos.progressPct}%)`
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    window.scrollTo({ top: savedMakalaPos.scrollY, behavior: 'smooth' });
                  }}
                  className="rounded border border-[#B80000] bg-[#B80000] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#8C0000]"
                >
                  {tr('Nenda Ulipoishia', 'Jump Back')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearMakalaReadProgress(userUid, topic.id);
                    setShowResumeBar(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="rounded border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-900 hover:bg-rose-100"
                >
                  {tr('Rudi Mwanzo', 'Start Over')}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 lg:grid-cols-12 lg:items-start lg:gap-0">
            {/* Main Essay Column (8 cols) */}
            <div className="min-w-0 space-y-2 lg:col-span-8 lg:border-r lg:border-slate-200">
              <article className="w-full overflow-hidden border-t-[2px] border-[#B80000] border-b border-slate-200 bg-white">
                {/* Top Elapsed-Time Ribbon */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white pr-3.5 sm:pr-6">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowExactTime((prev) => !prev)}
                      aria-pressed={showExactTime}
                      className="inline-flex min-h-[28px] items-center gap-1.5 bg-[#B80000] px-3 py-1 text-xs font-bold text-white transition-colors hover:bg-[#8C0000]"
                      title={tr('Bonyeza kuona saa na tarehe kamili', 'Tap to toggle exact timestamp')}
                    >
                      <span className="tabular-nums">
                        {showExactTime
                          ? formatTime(topic.createdAt)
                          : formatElapsedMinutesLabel(topic.createdAt, nowMs, lang)}
                      </span>
                    </button>
                    <span className="text-[11.5px] font-bold tracking-wide text-slate-600 uppercase">
                      {getMakalaSectionLabel(makalaSection)}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    {formatTime(topic.createdAt)}
                  </span>
                </div>

                <div className="min-w-0 px-3.5 py-4 sm:px-8 sm:py-6">
                  <h1 className="break-words font-sans text-[21px] font-bold leading-[1.28] tracking-[-0.015em] text-[#141414] sm:text-3xl sm:leading-tight">
                    {topic.title}
                  </h1>

                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5 border-y border-slate-200 py-2.5 text-xs text-slate-600 sm:mt-4 sm:gap-3 sm:py-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          onAuthorClick?.({
                            uid: topic.authorId,
                            displayName: topic.authorName,
                            photoURL: topic.authorPhoto,
                          })
                        }
                        className="inline-flex min-w-0 items-center gap-1.5 font-bold text-slate-900 hover:text-[#1D4E89] hover:underline"
                      >
                        <Avatar
                          name={topic.authorName}
                          photoURL={topic.authorPhoto}
                          uid={topic.authorId}
                          showOnlineIndicator
                          size="sm"
                        />
                        <span className="truncate">
                          {tr('Na', 'By')}{' '}
                          <AuthorName uid={topic.authorId} fallback={topic.authorName} />
                        </span>
                        <AuthorVerificationBadge uid={topic.authorId} size="xs" />
                        <OnlineStatusPill uid={topic.authorId} />
                      </button>
                      <span aria-hidden="true">·</span>
                      <span>{formatTime(topic.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        <span>
                          {tr(
                            `Dakika ${readMinutes} za kusoma`,
                            `${readMinutes} min read`
                          )}
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        disabled={isReadOnlySuspended}
                        onClick={() => {
                          if (!isReadOnlySuspended) onToggleTopicVote(topic);
                        }}
                        aria-pressed={hasVotedTopic}
                        className={`inline-flex min-h-[32px] items-center gap-1 border px-2.5 py-1 font-semibold transition-colors sm:min-h-[34px] ${
                          isReadOnlySuspended
                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                            : hasVotedTopic
                            ? 'border-rose-300 bg-rose-50 text-rose-700'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${hasVotedTopic && !isReadOnlySuspended ? 'fill-rose-600 text-rose-600' : ''}`}
                          aria-hidden="true"
                        />
                        <span className="font-mono tabular-nums">{topic.upvotesCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          document
                            .getElementById('comments-thread')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }}
                        className="inline-flex min-h-[32px] items-center gap-1 border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 sm:min-h-[34px]"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="font-mono tabular-nums">{topic.repliesCount}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnlySuspended}
                        onClick={() => {
                          if (!isReadOnlySuspended) onShareTopic(topic);
                        }}
                        className={`inline-flex min-h-[32px] items-center gap-1 border px-2.5 py-1 font-semibold sm:min-h-[34px] ${
                          isReadOnlySuspended
                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Shiriki', 'Share')}</span>
                        <span className="font-mono tabular-nums">{topic.sharesCount ?? 0}</span>
                      </button>
                      <button
                        type="button"
                        disabled={newspaperGenerating}
                        onClick={() => void handleGenerateNewspaper()}
                        className="inline-flex min-h-[32px] items-center gap-1.5 border border-[#B80000]/35 bg-[#FFF5F5] px-2.5 py-1 font-bold text-[#B80000] transition-colors hover:bg-[#B80000] hover:text-white disabled:opacity-60 sm:min-h-[34px]"
                      >
                        {newspaperGenerating ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Newspaper className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{tr('Pata Gazeti la Makala Hii', 'Get Newspaper Edition')}</span>
                      </button>
                      {canManageTopic && (topic.status === 'open' || topic.status === 'private') && (!isSuspended || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => onEditTopic(topic)}
                          className="inline-flex min-h-[32px] items-center gap-1 border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 sm:min-h-[34px]"
                        >
                          <Edit3 className="h-3 w-3" aria-hidden="true" />
                          <span>{tr('Hariri', 'Edit')}</span>
                        </button>
                      )}
                      {isTopicAuthor && onTogglePrivate && topic.status !== 'archived' && (!isSuspended || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => onTogglePrivate(topic)}
                          title={
                            isPrivateTopic
                              ? tr('Rejesha makala ionekane kwa wote', 'Restore article to public view')
                              : tr('Ondoa kwa wengine — ibaki inaonekana kwako pekee', 'Hide from others — keep visible only to you')
                          }
                          className={`inline-flex min-h-[32px] items-center gap-1 border px-2.5 py-1 font-semibold transition-colors sm:min-h-[34px] ${
                            isPrivateTopic
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                              : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          }`}
                        >
                          {isPrivateTopic ? (
                            <>
                              <Eye className="h-3 w-3" aria-hidden="true" />
                              <span>{tr('Rejesha kwa Wote', 'Restore Public')}</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3 w-3" aria-hidden="true" />
                              <span>{tr('Ondoa kwa Wengine', 'Hide from Others')}</span>
                            </>
                          )}
                        </button>
                      )}
                      {isAdmin && onToggleArchive && !isPrivateTopic && (!isTopicAuthor || topic.status === 'archived') && (
                        <button
                          type="button"
                          onClick={() => onToggleArchive(topic)}
                          className={`inline-flex min-h-[32px] items-center gap-1 border px-2.5 py-1 font-semibold sm:min-h-[34px] ${
                            topic.status === 'archived'
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                              : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          }`}
                        >
                          {topic.status === 'archived' ? (
                            <>
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>{tr('Rejesha kwa Wote', 'Restore Public')}</span>
                            </>
                          ) : (
                            <>
                              <EyeOff className="h-3 w-3" aria-hidden="true" />
                              <span>{tr('Ondoa kwa Wengine', 'Hide from Others')}</span>
                            </>
                          )}
                        </button>
                      )}
                      {canManageTopic && (!isSuspended || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => onDeleteTopic(topic)}
                          className="inline-flex min-h-[32px] items-center gap-1 border border-red-200 px-2.5 py-1 font-medium text-red-700 hover:bg-red-50 sm:min-h-[34px]"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>{tr('Futa Kabisa', 'Delete')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {topic.coverImage && !coverFailed && (
                    <figure className="-mx-3.5 my-4 overflow-hidden border-y border-slate-200 bg-slate-100 sm:-mx-8 sm:my-6">
                      <img
                        src={optimizeCloudinaryUrl(resolveMakalaCover(topic.coverImage), 1440, { quality: 'ultra' })}
                        alt={topic.title}
                        loading={isKijiweni ? 'eager' : 'lazy'}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setCoverFailed(true)}
                        className="block h-auto w-full"
                      />
                      {!isPosterCard && (
                        <figcaption className="break-words border-t border-slate-200 bg-[#F6F6F6] px-4 py-2 text-[11px] leading-snug text-slate-600 sm:text-xs">
                          {tr('Picha', 'Photo')}: Malosha Forums · {topic.title}
                        </figcaption>
                      )}
                    </figure>
                  )}

                  <div className="min-w-0 py-1 sm:py-2">
                    <MakalaArticleRenderer body={topic.body} />
                  </div>

                  {visibleTags.length > 0 && (
                    <div className="mt-5 break-words border-t border-slate-100 pt-3 text-xs text-slate-500 sm:mt-6">
                      {tr('Mada husika:', 'Tags:')} {visibleTags.map((t) => `#${t}`).join(' ')}
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleTopicVote(topic)}
                        aria-pressed={hasVotedTopic}
                        className={`inline-flex min-h-[40px] items-center gap-1.5 border px-3.5 py-1.5 font-semibold transition-colors ${
                          hasVotedTopic
                            ? 'border-rose-300 bg-rose-50 text-rose-700'
                            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${hasVotedTopic ? 'fill-rose-600 text-rose-600' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{tr('Penda', 'Like')}</span>
                        <span className="font-mono tabular-nums">{topic.upvotesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          document
                            .getElementById('comments-thread')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 border border-slate-300 bg-white px-3.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        <span>{tr('Maoni', 'Comments')}</span>
                        <span className="font-mono tabular-nums">{topic.repliesCount}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onShareTopic(topic)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 border border-slate-300 bg-white px-3.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Share2 className="h-4 w-4" aria-hidden="true" />
                        <span>{tr('Shiriki Makala', 'Share Article')}</span>
                        <span className="font-mono tabular-nums">{topic.sharesCount ?? 0}</span>
                      </button>

                      <button
                        type="button"
                        disabled={newspaperGenerating}
                        onClick={() => void handleGenerateNewspaper()}
                        className="inline-flex min-h-[40px] items-center gap-1.5 border border-[#B80000] bg-[#B80000] px-3.5 py-1.5 font-bold text-white transition-colors hover:bg-[#8C0000] disabled:opacity-60"
                      >
                        {newspaperGenerating ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Newspaper className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {newspaperGenerating
                            ? tr('Inaandaa Gazeti...', 'Preparing Newspaper...')
                            : tr('Pata Gazeti la Makala Hii', 'Get Newspaper Edition')}
                        </span>
                      </button>
                    </div>

                    {userUid && !isTopicAuthor && !isSuspended && (
                      <button
                        type="button"
                        onClick={() => onOpenReport('topic', topic.id)}
                        className="inline-flex min-h-[40px] items-center gap-1 text-slate-500 hover:text-red-700"
                      >
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Ripoti', 'Report')}</span>
                      </button>
                    )}
                  </div>

                  {newspaperResult && newspaperResult.pages.length > 0 && (
                    <div className="mt-4 border border-[#D6CFC0] bg-[#FAF6EE] p-3.5 sm:p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D6CFC0] pb-2.5">
                        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                          <Newspaper className="h-4 w-4 text-[#B80000]" aria-hidden="true" />
                          <span>
                            {tr(
                              `Toleo la Gazeti · Kurasa ${newspaperResult.pages.length}`,
                              `Newspaper Edition · ${newspaperResult.pages.length} page${newspaperResult.pages.length > 1 ? 's' : ''}`
                            )}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleDownloadAllNewspaperPages}
                            className="inline-flex min-h-[34px] items-center gap-1.5 bg-[#B80000] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#8C0000]"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {tr(
                                `Pakua Gazeti Lote PDF (Kurasa ${newspaperResult.pages.length})`,
                                `Download Full PDF (${newspaperResult.pages.length} pages)`
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setNewspaperResult(null)}
                            className="border border-[#D6CFC0] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {tr('Funga', 'Close')}
                          </button>
                        </div>
                      </div>

                      <div className="mt-3 grid max-h-[78vh] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2">
                        {newspaperResult.pages.map((pg) => (
                          <div
                            key={pg.pageNumber}
                            className="overflow-hidden border border-[#D6CFC0] bg-white"
                          >
                            <img
                              src={pg.dataUrl}
                              alt={`${newspaperResult.headline} - Page ${pg.pageNumber}`}
                              className="block h-auto w-full"
                            />
                            <div className="flex items-center justify-between border-t border-[#D6CFC0] bg-[#FAF6EE] px-3 py-2 text-[11px]">
                              <span className="font-bold text-slate-800">
                                {tr(
                                  `Ukurasa ${pg.pageNumber} / ${pg.totalPages}`,
                                  `Page ${pg.pageNumber} / ${pg.totalPages}`
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => triggerNewspaperPageDownload(pg)}
                                className="inline-flex items-center gap-1 bg-[#141414] px-2.5 py-1 font-bold text-white hover:bg-[#B80000]"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>{tr('Pakua', 'Download')}</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>

              {/* Comments Section Inside Main Column for BBC Reader */}
              <section
                id="comments-thread"
                aria-label={tr('Maoni na majibu', 'Comments and replies')}
                className="w-full scroll-mt-24 border-y border-slate-200 bg-white px-3.5 py-4 sm:px-6 sm:py-6"
              >
                <h2 className="mb-3 font-sans text-sm font-black tracking-wide text-slate-900 uppercase">
                  {tr('Maoni ya Wasomaji', 'Reader Comments')} ({topic.repliesCount})
                </h2>

                <FacebookCommentsThread
                  topic={topic}
                  userUid={userUid}
                  userDisplayName={userDisplayName}
                  userPhoto={userPhoto}
                  isAdmin={isAdmin}
                  isSuspended={isSuspended}
                  allowAcceptAnswer={false}
                  onSignIn={onSignIn}
                  onOpenReport={onOpenReport}
                  onToast={onToast}
                  onRequestConfirm={onRequestConfirm}
                  onReplyCountChange={(exactCount) => onTopicReplyCountSync?.(topic.id, exactCount)}
                />
              </section>
            </div>

            {/* Right Sidebar (4 cols): Makala Mpya Zaidi */}
            <aside className="space-y-2 lg:col-span-4">
              {otherLatestMakala.length > 0 && (
                <div className="border-y border-slate-200 bg-white">
                  <div className="border-b-2 border-[#B80000] bg-[#141414] px-4 py-2.5 text-white">
                    <h2 className="text-xs font-black tracking-wider uppercase">
                      {tr('Makala Mpya Zaidi', 'Latest Articles')}
                    </h2>
                  </div>
                  <div className="divide-y divide-slate-200">
                    {otherLatestMakala.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onOpenTopic?.(item.id)}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F6F6F6]"
                      >
                        <span className="font-display text-lg font-black leading-none text-[#B80000] tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 hover:text-[#B80000]">
                            {item.title}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-500">
                            <span className="font-semibold text-[#B80000]">
                              {getMakalaSectionLabel(getMakalaSection(item.tags))}
                            </span>{' '}
                            · {formatTime(item.createdAt)}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>
      ) : isKijiweni ? (
        /* ── KIJIWENI: Full-Page Edge-to-Edge Standalone Post ───────────────── */
        <article
          className={`w-full overflow-hidden border-y border-[#D5DCE4] ${
            topic.isPinned ? 'bg-[#F7F9FC]' : 'bg-white'
          }`}
        >
          <div className="px-3.5 py-4 sm:px-6 sm:py-5">
            <div className="flex flex-col gap-3 border-b border-[#DFE5ED] pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onAuthorClick?.({
                      uid: topic.authorId,
                      displayName: topic.authorName,
                      photoURL: topic.authorPhoto,
                    })
                  }
                  aria-label={tr(`Tazama wasifu wa ${topic.authorName}`, `View ${topic.authorName}'s profile`)}
                  className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4E89]"
                >
                  <Avatar
                    name={topic.authorName}
                    photoURL={topic.authorPhoto}
                    uid={topic.authorId}
                    showOnlineIndicator
                    size="md"
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="min-w-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    <div className="inline-flex flex-nowrap items-center gap-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          onAuthorClick?.({
                            uid: topic.isAiNews || isVirtualNewsAuthor ? newsPublisherUid : topic.authorId,
                            displayName: topic.isAiNews || isVirtualNewsAuthor ? newsPublisherName : topic.authorName,
                            photoURL: isVirtualNewsAuthor ? '' : topic.authorPhoto,
                          })
                        }
                        className="shrink-0 whitespace-nowrap text-left text-[15px] font-bold text-[#0F1419] hover:text-[#1D4E89] hover:underline"
                      >
                        {topic.isAiNews || isVirtualNewsAuthor ? (
                          <span>{newsPublisherName}</span>
                        ) : (
                          <AuthorName uid={topic.authorId} fallback={topic.authorName} />
                        )}
                      </button>
                      <span className="inline-flex shrink-0 items-center">
                        {isVirtualNewsAuthor || topic.isAiNews ? (
                          <VerificationBadge badge="organization" size="sm" />
                        ) : (
                          <AuthorVerificationBadge uid={topic.authorId} size="sm" />
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#536471]">
                    <span>{formatTime(topic.createdAt)}</span>
                    <OnlineStatusPill uid={topic.authorId} />
                    <span>· {getBoardLabel('Kijiweni')}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onToast(
                          tr(
                            `Chapisho hili limetazamwa mara ${kijiweniViews.toLocaleString()}`,
                            `This post has ${kijiweniViews.toLocaleString()} views`
                          )
                        )
                      }
                      title={tr('Idadi ya watazamaji', 'Post views')}
                      aria-label={tr(`Watazamaji ${kijiweniViews}`, `${kijiweniViews} views`)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums transition-colors hover:bg-slate-200/70 hover:text-[#1D4E89]"
                    >
                      · <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>{kijiweniViews.toLocaleString()}</span>
                    </button>
                    {topic.isPinned && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309]">
                        · <Pin className="h-3 w-3" aria-hidden="true" /> {tr('Maalum', 'Pinned')}
                      </span>
                    )}
                    {topic.status === 'locked' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                        · <Lock className="h-3 w-3" aria-hidden="true" /> {tr('Imefungwa', 'Locked')}
                      </span>
                    )}
                    {isPrivateTopic && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Binafsi (Yangu Tu)', 'Only Me')}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {showBusinessIcon && (
                  <button
                    type="button"
                    onClick={handleToggleBusinessShowcase}
                    aria-expanded={businessShowcaseOpen}
                    title={tr('Tazama Biashara Rasmi', 'View Featured Business')}
                    aria-label={tr('Biashara Rasmi', 'Featured Business')}
                    className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      businessShowcaseOpen
                        ? 'border-[#0E2640] bg-[#0E2640] text-amber-300 shadow-sm'
                        : 'animate-malosha-business-btn border-amber-300 bg-gradient-to-br from-amber-50 via-amber-100 to-yellow-50 text-amber-800 hover:border-amber-500 hover:from-amber-100 hover:to-amber-200'
                    }`}
                  >
                    <Store
                      className={`h-4 w-4 ${businessShowcaseOpen ? '' : 'animate-malosha-business-icon'}`}
                      aria-hidden="true"
                    />
                    {hasUnseenBusinessAds && activeBusinessAds.length > 0 && !businessShowcaseOpen && (
                      <span
                        aria-label={tr(
                          `${unseenBusinessAdsCount || activeBusinessAds.length} matangazo mapya`,
                          `${unseenBusinessAdsCount || activeBusinessAds.length} new business ads`
                        )}
                        className="animate-malosha-business-notify absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white bg-rose-600 px-1 font-mono text-[9px] font-extrabold leading-none text-white shadow-xs"
                      >
                        {(unseenBusinessAdsCount || activeBusinessAds.length) > 9
                          ? '9+'
                          : unseenBusinessAdsCount || activeBusinessAds.length}
                      </span>
                    )}
                  </button>
                )}
                {canManageTopic && (topic.status === 'open' || topic.status === 'private') && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onEditTopic(topic)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Hariri', 'Edit')}</span>
                  </button>
                )}
                {isTopicAuthor && onTogglePrivate && topic.status !== 'archived' && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onTogglePrivate(topic)}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors ${
                      isPrivateTopic
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isPrivateTopic ? (
                      <>
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Fungua kwa Wote', 'Make Public')}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Funga (Yangu Tu)', 'Only Me')}</span>
                      </>
                    )}
                  </button>
                )}
                {canManageTopic && topic.status !== 'archived' && !isPrivateTopic && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onToggleLock(topic)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {topic.status === 'locked' ? (
                      <>
                        <Unlock className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Fungua', 'Unlock')}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Funga Maoni', 'Lock Comments')}</span>
                      </>
                    )}
                  </button>
                )}
                {(isTopicAuthor || isAdmin) && !isPrivateTopic && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onTogglePin(topic)}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors ${
                      topic.isPinned
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {topic.isPinned ? (
                      <>
                        <PinOff className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Ondoa Bandiko', 'Unpin')}</span>
                      </>
                    ) : (
                      <>
                        <Pin className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Bandika Juu', 'Pin')}</span>
                      </>
                    )}
                  </button>
                )}
                {isAdmin && onToggleArchive && !isPrivateTopic && (
                  <button
                    type="button"
                    onClick={() => onToggleArchive(topic)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    {topic.status === 'archived' ? (
                      <>
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Rejesha Hewani', 'Restore')}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Funga Chapisho', 'Close Post')}</span>
                      </>
                    )}
                  </button>
                )}
                {onSendToPosterStudio && (
                  <button
                    type="button"
                    onClick={() =>
                      onSendToPosterStudio(
                        detailActiveTitle && detailActiveTitle !== topic.title
                          ? { ...topic, title: detailActiveTitle }
                          : topic
                      )
                    }
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-semibold text-[#0E2640] hover:bg-sky-50"
                  >
                    <LayoutTemplate className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>{tr('Andaa Poster', 'Poster Studio')}</span>
                  </button>
                )}
                {isAiPost && onHideAiPostForUser && (
                  <button
                    type="button"
                    onClick={() => onHideAiPostForUser(topic)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {canManageTopic
                        ? tr('Futa Kwangu Tu', 'Delete for Me')
                        : tr('Futa Chapisho', 'Delete Post')}
                    </span>
                  </button>
                )}
                {canManageTopic && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onDeleteTopic(topic)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>{isAiPost ? tr('Futa Kwa Wote', 'Delete All') : tr('Futa', 'Delete')}</span>
                  </button>
                )}
                {!isLiveSyndicatedTopic && userUid && !isTopicAuthor && !isSuspended && (
                  <button
                    type="button"
                    onClick={() => onOpenReport('topic', topic.id)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-slate-500 hover:text-red-700"
                  >
                    <Flag className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Ripoti', 'Report')}</span>
                  </button>
                )}
              </div>
            </div>

            {businessShowcaseOpen && showBusinessIcon && (
              <InlineBusinessShowcase
                ads={activeBusinessAds}
                isAdmin={isAdmin}
                onClose={() => setBusinessShowcaseOpen(false)}
              />
            )}

            {isNewsTopic && (() => {
              const newsCat = resolveTopicNewsCategory(topic);
              const refs: TopicReference[] = Array.isArray(topic.references) && topic.references.length > 0
                ? topic.references.filter((r) => r && r.url && /^https?:\/\//i.test(r.url))
                : ((topic.body || '').match(/https?:\/\/[^\s)>\]]+/gi) || []).slice(0, 4).map((url) => ({
                    label: topic.newsSource || 'Chanzo Rasmi',
                    url: url.replace(/[.,;!?]+$/, ''),
                  }));
              const cleanedDetailBody = detailActiveBody
                .replace(/\n{1,2}(?:Chanzo(?:\s*&\s*Rejea)?|Source)\s*:[^\n]*https?:\/\/[^\n]+\s*$/i, '')
                .trim();
              return (
                <>
                  {albumImages.length > 0 && (
                    <div className="-mx-3.5 mt-3.5 sm:-mx-6">
                      <OrderedPhotoAlbum
                        images={albumImages}
                        altBase={detailActiveTitle.trim() || tr('Picha ya habari', 'News photo')}
                        variant={isPosterCard ? 'poster_card' : 'default'}
                        hdCleanMode
                        flushEdge
                        eagerLoad
                        priorityLoad
                        eagerImageCount={Math.max(1, albumImages.length)}
                        enableDoubleTapLike={!isReadOnlySuspended}
                        enableWatermarkedDownload={false}
                        onToast={onToast}
                        onDoubleTapLike={() => {
                          if (!isReadOnlySuspended && !hasVotedTopic) {
                            onToggleTopicVote(topic);
                          }
                        }}
                      />
                    </div>
                  )}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          onAuthorClick?.({
                            uid: newsPublisherUid,
                            displayName: newsPublisherName,
                            photoURL: isVirtualNewsAuthor ? '' : topic.authorPhoto,
                          })
                        }
                        className="inline-flex items-center gap-1 font-bold text-[#0F172A] hover:text-[#1D4E89] hover:underline"
                      >
                        <span>{newsPublisherName}</span>
                        {isVirtualNewsAuthor || topic.isAiNews ? (
                          <VerificationBadge badge="organization" size="xs" />
                        ) : (
                          <AuthorVerificationBadge uid={topic.authorId} size="xs" />
                        )}
                      </button>
                      {newsCat && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="font-semibold text-[#075E54]">{newsCat}</span>
                        </>
                      )}
                      {topic.newsAuthor && topic.newsAuthor !== topic.newsSource && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-slate-500">{topic.newsAuthor}</span>
                        </>
                      )}
                    </div>
                    {(!userUid || topic.authorId !== userUid) && !followingDetailSource && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = toggleFollowedNewsSource(
                            userUid,
                            newsPublisherName,
                            resolvedDetailNewsCat || undefined
                          );
                          setFollowingDetailSource(next);
                          onToast(
                            next
                              ? tr(
                                  `Unamfuata ${newsPublisherName}. Ukitaka kuacha, fungua wasifu wake.`,
                                  `Following ${newsPublisherName}. Open their profile anytime to unfollow.`
                                )
                              : tr(
                                  `Umeacha kumfuata ${newsPublisherName}.`,
                                  `Unfollowed ${newsPublisherName}.`
                                )
                          );
                        }}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#1D4E89] px-3 text-[11.5px] font-bold text-white transition-colors hover:bg-[#163A5F]"
                      >
                        <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{tr('Fuata', 'Follow')}</span>
                      </button>
                    )}
                  </div>
                  {detailActiveTitle.trim() && (
                    <h1
                      style={
                        isKijiweni && userTitleFontMeta
                          ? { fontFamily: userTitleFontMeta.fontFamilyCss }
                          : undefined
                      }
                      className={`mt-2.5 w-full whitespace-normal break-words text-[20px] font-bold leading-[1.32] text-[#0F172A] sm:text-[23px] ${
                        isKijiweni && userTitleFontMeta ? '' : 'font-sans'
                      }`}
                    >
                      {detailActiveTitle}
                    </h1>
                  )}
                  {cleanedDetailBody && (
                    <div className={`${detailActiveTitle.trim() ? 'mt-3' : 'mt-4'} text-[#334155]`}>
                      <RichText
                        content={cleanedDetailBody}
                        fontStyle={
                          isKijiweni && userBodyFontMeta ? userBodyFontMeta.id : 'sans'
                        }
                        scholarly={false}
                        autoStructureParagraphs={
                          !isKijiweni || !userBodyFontMeta || userBodyFontMeta.id === 'sans'
                        }
                        posterCardFrame={isPosterCard}
                        className="text-[15px] leading-[1.68]"
                      />
                    </div>
                  )}
                  {visibleTags.length > 0 && (
                    <p className="mt-3 text-xs font-semibold tracking-wide text-[#1D4E89]/85">
                      {visibleTags
                        .map((t) => String(t).trim().replace(/^#+/, '').replace(/\s+/g, ''))
                        .filter(Boolean)
                        .map((t) => `#${t}`)
                        .join('  ')}
                    </p>
                  )}
                  {(canToggleDetailLanguage || refs.length > 0) && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                      <div>
                        {canToggleDetailLanguage && (
                          <button
                            type="button"
                            disabled={translatingNews}
                            onClick={() => void handleToggleDetailLanguage()}
                            className="inline-flex items-center gap-1.5 font-semibold text-[#075E54] hover:underline disabled:opacity-60"
                          >
                            {translatingNews ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>
                              {translatingNews
                                ? tr('Inatafsiri…', 'Translating…')
                                : detailShowingSw
                                  ? tr('Badili English (EN)', 'Switch to English (EN)')
                                  : hasStoredOriginalEn || savedTranslation
                                    ? tr('Rudi Kiswahili (SW)', 'Back to Swahili (SW)')
                                    : tr('Tafsiri Kiswahili (SW)', 'Translate to Swahili (SW)')}
                            </span>
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        {refs.map((ref, idx) => (
                          <a
                            key={`${ref.url}-${idx}`}
                            href={ref.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#1D4E89]"
                          >
                            <span>{idx === 0 ? tr('Chanzo', 'Source') : ref.label || tr('Chanzo', 'Source')}</span>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            {!isNewsTopic && (
              <>
                {topic.title.trim() && (
                  <h1
                    style={
                      isKijiweni && userTitleFontMeta
                        ? { fontFamily: userTitleFontMeta.fontFamilyCss }
                        : undefined
                    }
                    className={`mt-4 w-full text-[18px] font-bold leading-[1.32] tracking-[-0.015em] text-[#0F1419] sm:text-[20px] ${
                      isKijiweni && userTitleFontMeta ? '' : 'font-sans'
                    }`}
                  >
                    {topic.title}
                  </h1>
                )}

                {topic.body.trim() && (
                  <div className={`${topic.title.trim() ? 'mt-3' : 'mt-4'} text-[#0B0F14]`}>
                    <RichText
                      content={topic.body}
                      fontStyle={
                        isKijiweni && userBodyFontMeta
                          ? userBodyFontMeta.id
                          : topic.bodyFontStyle || 'sans'
                      }
                      scholarly={!isKijiweni || hasScholarlyFormatting(topic.body, topic.bodyFontStyle)}
                      posterCardFrame={isPosterCard}
                    />
                  </div>
                )}

                {visibleTags.length > 0 && (
                  <p className="mt-2.5 text-xs font-semibold tracking-wide text-[#1D4E89]/85">
                    {visibleTags
                      .map((t) => String(t).trim().replace(/^#+/, '').replace(/\s+/g, ''))
                      .filter(Boolean)
                      .map((t) => `#${t}`)
                      .join('  ')}
                  </p>
                )}

                {Array.isArray(topic.references) && topic.references.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-3">
                    {topic.references
                      .filter((r) => r && r.url && /^https?:\/\//i.test(r.url))
                      .map((ref, idx) => (
                        <a
                          key={`${ref.url}-${idx}`}
                          href={ref.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 transition-colors hover:text-[#1D4E89]"
                        >
                          <span>{idx === 0 ? tr('Chanzo', 'Source') : ref.label || tr('Chanzo', 'Source')}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      ))}
                  </div>
                )}

                {albumImages.length > 0 && (
                  <div className="-mx-3.5 mt-4 sm:-mx-6">
                    <OrderedPhotoAlbum
                      images={albumImages}
                      altBase={detailActiveTitle.trim() || tr('Picha iliyochapishwa Kijiweni', 'Kijiweni photo post')}
                      variant={isPosterCard ? 'poster_card' : 'default'}
                      flushEdge={isKijiweni}
                      eagerImageCount={isKijiweni ? Math.min(100, albumImages.length) : undefined}
                      enableDoubleTapLike={!isReadOnlySuspended}
                      enableWatermarkedDownload={isKijiweni}
                      onToast={onToast}
                      onDoubleTapLike={() => {
                        if (!isReadOnlySuspended && !hasVotedTopic) {
                          onToggleTopicVote(topic);
                        }
                      }}
                    />
                  </div>
                )}
              </>
            )}
          </div>

          <div className="mt-2.5 grid grid-cols-3 border-t border-slate-100 px-3 py-1 text-xs">
            <button
              type="button"
              disabled={isReadOnlySuspended}
              onClick={() => {
                if (!isReadOnlySuspended) onToggleTopicVote(topic);
              }}
              aria-pressed={hasVotedTopic}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors ${
                isReadOnlySuspended
                  ? 'cursor-not-allowed text-slate-400 opacity-60'
                  : hasVotedTopic
                  ? 'bg-rose-50/80 text-rose-600 hover:bg-rose-100/70'
                  : 'text-rose-600 hover:bg-rose-50/70'
              }`}
            >
              <Heart
                className={`h-4 w-4 shrink-0 ${
                  isReadOnlySuspended
                    ? 'text-slate-400'
                    : hasVotedTopic
                      ? 'fill-rose-600 text-rose-600'
                      : 'text-rose-600'
                }`}
                aria-hidden="true"
              />
              <span>{tr('Penda', 'Like')}</span>
              <span className="font-mono text-[11px] font-bold tabular-nums opacity-95">
                {topic.upvotesCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                document
                  .getElementById('comments-thread')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }}
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg font-semibold text-[#1877F2] hover:bg-blue-50/70"
            >
              <MessageCircle className="h-4 w-4 shrink-0 text-[#1877F2]" aria-hidden="true" />
              <span>{tr('Maoni', 'Comments')}</span>
              <span className="font-mono text-[11px] font-bold tabular-nums opacity-95">
                {topic.repliesCount}
              </span>
            </button>

            <button
              type="button"
              disabled={isReadOnlySuspended}
              onClick={() => {
                if (!isReadOnlySuspended) onShareTopic(topic);
              }}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors ${
                isReadOnlySuspended
                  ? 'cursor-not-allowed text-slate-400 opacity-60'
                  : 'text-[#16A34A] hover:bg-emerald-50/70'
              }`}
            >
              <Share2
                className={`h-4 w-4 shrink-0 ${isReadOnlySuspended ? 'text-slate-400' : 'text-[#16A34A]'}`}
                aria-hidden="true"
              />
              <span>{tr('Shiriki', 'Share')}</span>
              <span className="font-mono text-[11px] font-bold tabular-nums opacity-95">
                {topic.sharesCount ?? 0}
              </span>
            </button>
          </div>
        </article>
      ) : (
        /* ── FURSA (and general board) Full-Page Edge-to-Edge Presentation ── */
        <div className="space-y-2 bg-[#E5E9EF] pb-2">
          <div className="w-full border-y border-slate-200 bg-white px-3.5 py-4 sm:px-6 sm:py-5">
            {(topic.isPinned || topic.status !== 'open' || topic.acceptedReplyId || isFursa) && (
              <div className="mb-2 flex flex-wrap items-center gap-3 text-xs font-semibold">
                {isFursa && (
                  <span className="inline-flex items-center gap-1 text-[#1D4E89]">
                    <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Tangazo la Fursa / Ajira', 'Opportunity / Job Listing')}</span>
                  </span>
                )}
                {topic.isPinned && (
                  <span className="inline-flex items-center gap-1 text-[#B45309]">
                    <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Chapisho Maalum', 'Featured Post')}</span>
                  </span>
                )}
                {topic.acceptedReplyId && (
                  <span className="inline-flex items-center gap-1 text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Imewekewa Jibu Rasmi', 'Accepted Answer')}</span>
                  </span>
                )}
                {topic.status === 'locked' && (
                  <span className="inline-flex items-center gap-1 text-slate-700">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Imefungwa', 'Locked')}</span>
                  </span>
                )}
              </div>
            )}

            <h1 className="font-display text-xl font-bold leading-snug text-slate-900 sm:text-3xl [text-wrap:balance]">
              {topic.title}
            </h1>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <button
                  type="button"
                  onClick={() =>
                    onAuthorClick?.({
                      uid: topic.authorId,
                      displayName: topic.authorName,
                      photoURL: topic.authorPhoto,
                    })
                  }
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <Avatar
                    name={topic.authorName}
                    photoURL={topic.authorPhoto}
                    uid={topic.authorId}
                    showOnlineIndicator
                    size="sm"
                  />
                  <span>
                    {tr('Mchapishaji:', 'Posted by:')}{' '}
                    <strong className="text-slate-800 hover:text-[#1D4E89]">
                      <AuthorName uid={topic.authorId} fallback={topic.authorName} />
                    </strong>
                  </span>
                  <AuthorVerificationBadge uid={topic.authorId} size="xs" />
                  <OnlineStatusPill uid={topic.authorId} />
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onSelectBoard(normalizedBoard)}
                  className="font-medium text-[#1D4E89] hover:underline"
                >
                  {getBoardLabel(normalizedBoard)}
                </button>
                <span aria-hidden="true">·</span>
                <span>{formatTime(topic.createdAt)}</span>
                {topic.tags.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{topic.tags.map((t) => `#${t}`).join(' ')}</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {showBusinessIcon && (
                  <button
                    type="button"
                    onClick={handleToggleBusinessShowcase}
                    aria-expanded={businessShowcaseOpen}
                    title={tr('Tazama Biashara Rasmi', 'View Featured Business')}
                    aria-label={tr('Biashara Rasmi', 'Featured Business')}
                    className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                      businessShowcaseOpen
                        ? 'border-[#0E2640] bg-[#0E2640] text-amber-300 shadow-sm'
                        : 'animate-malosha-business-btn border-amber-300 bg-gradient-to-br from-amber-50 via-amber-100 to-yellow-50 text-amber-800 hover:border-amber-500 hover:from-amber-100 hover:to-amber-200'
                    }`}
                  >
                    <Store
                      className={`h-4 w-4 ${businessShowcaseOpen ? '' : 'animate-malosha-business-icon'}`}
                      aria-hidden="true"
                    />
                    {hasUnseenBusinessAds && activeBusinessAds.length > 0 && !businessShowcaseOpen && (
                      <span
                        aria-label={tr(
                          `${unseenBusinessAdsCount || activeBusinessAds.length} matangazo mapya`,
                          `${unseenBusinessAdsCount || activeBusinessAds.length} new business ads`
                        )}
                        className="animate-malosha-business-notify absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-white bg-rose-600 px-1 font-mono text-[9px] font-extrabold leading-none text-white shadow-xs"
                      >
                        {(unseenBusinessAdsCount || activeBusinessAds.length) > 9
                          ? '9+'
                          : unseenBusinessAdsCount || activeBusinessAds.length}
                      </span>
                    )}
                  </button>
                )}
                {canManageTopic && (topic.status === 'open' || topic.status === 'private') && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onEditTopic(topic)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Hariri', 'Edit')}</span>
                  </button>
                )}
                {isTopicAuthor && onTogglePrivate && topic.status !== 'archived' && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onTogglePrivate(topic)}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors ${
                      isPrivateTopic
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isPrivateTopic ? (
                      <>
                        <Eye className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Fungua kwa Wote', 'Make Public')}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Funga (Yangu Tu)', 'Only Me')}</span>
                      </>
                    )}
                  </button>
                )}
                {canManageTopic && topic.status !== 'archived' && !isPrivateTopic && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onToggleLock(topic)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {topic.status === 'locked' ? (
                      <>
                        <Unlock className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Fungua', 'Unlock')}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Funga Maoni', 'Lock Comments')}</span>
                      </>
                    )}
                  </button>
                )}
                {(isTopicAuthor || isAdmin) && !isPrivateTopic && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onTogglePin(topic)}
                    className={`inline-flex min-h-[36px] items-center gap-1 rounded-md border px-2.5 py-1 font-semibold transition-colors ${
                      topic.isPinned
                        ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {topic.isPinned ? (
                      <>
                        <PinOff className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Ondoa Bandiko', 'Unpin')}</span>
                      </>
                    ) : (
                      <>
                        <Pin className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Bandika Juu', 'Pin')}</span>
                      </>
                    )}
                  </button>
                )}
                {isAdmin && onToggleArchive && !isPrivateTopic && (
                  <button
                    type="button"
                    onClick={() => onToggleArchive(topic)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    {topic.status === 'archived' ? (
                      <>
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Rejesha Hewani', 'Restore')}</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                        <span>{tr('Funga Chapisho', 'Close Post')}</span>
                      </>
                    )}
                  </button>
                )}
                {canManageTopic && (!isSuspended || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => onDeleteTopic(topic)}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Futa', 'Delete')}</span>
                  </button>
                )}
              </div>
            </div>

            {businessShowcaseOpen && showBusinessIcon && (
              <InlineBusinessShowcase
                ads={activeBusinessAds}
                isAdmin={isAdmin}
                onClose={() => setBusinessShowcaseOpen(false)}
              />
            )}
          </div>

          {isFursa && (topic.company || topic.location || topic.jobType || topic.deadline) && (
            <div className="w-full border-y border-slate-200 bg-white px-3.5 py-4 sm:px-6 sm:py-5">
              <h2 className="text-xs font-bold tracking-wide text-slate-500 uppercase">
                {tr('Maelezo ya Fursa', 'Opportunity Details')}
              </h2>
              <dl className="mt-3 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                {topic.company && (
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tr('Shirika / Mwajiri', 'Company / Organization')}</span>
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-900">{topic.company}</dd>
                  </div>
                )}
                {topic.location && (
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tr('Mahali', 'Location')}</span>
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-900">{topic.location}</dd>
                  </div>
                )}
                {topic.jobType && (
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tr('Aina ya Fursa', 'Opportunity Type')}</span>
                    </dt>
                    <dd className="mt-1 font-semibold text-slate-900">
                      {getJobTypeLabel(topic.jobType)}
                    </dd>
                  </div>
                )}
                {topic.deadline && (
                  <div>
                    <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tr('Mwisho wa Maombi', 'Application Deadline')}</span>
                    </dt>
                    <dd className="mt-1 font-semibold text-amber-800">{topic.deadline}</dd>
                  </div>
                )}
              </dl>
              {topic.applyInfo && (() => {
                const applyUrl = extractFirstUrl(topic.applyInfo);
                return (
                  <div className="mt-4 flex flex-col justify-between gap-2.5 border-t border-slate-100 pt-3 text-xs text-slate-700 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <strong className="text-slate-900">{tr('Namna ya Kuomba:', 'How to Apply:')} </strong>
                      <LinkedText text={topic.applyInfo} className="break-words" />
                    </div>
                    {applyUrl && (
                      <a
                        href={applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-[#1D4E89] px-3.5 py-1.5 font-semibold text-white transition-colors hover:bg-[#163A5F] whitespace-nowrap shrink-0"
                      >
                        <span>{tr('Omba Hapa', 'Apply Here')}</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          <article className="w-full overflow-hidden border-y border-slate-200 bg-white px-3.5 py-4 sm:px-6 sm:py-5">
            <RichText content={topic.body} posterCardFrame={isPosterCard} />

            {topic.coverImage && !coverFailed && (
              <figure className="-mx-3.5 mt-4 overflow-hidden border-y border-slate-200 bg-slate-100 sm:-mx-6">
                <img
                  src={optimizeCloudinaryUrl(topic.coverImage, 1440, { quality: 'ultra' })}
                  alt={topic.title}
                  loading={isKijiweni ? 'eager' : 'lazy'}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setCoverFailed(true)}
                  className="block h-auto w-full"
                />
              </figure>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleTopicVote(topic)}
                  aria-pressed={hasVotedTopic}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3.5 py-1.5 font-medium transition-colors ${
                    hasVotedTopic
                      ? 'border-rose-300 bg-rose-50 text-rose-700'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${hasVotedTopic ? 'fill-rose-600 text-rose-600' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{tr('Penda', 'Like')}</span>
                  <span className="font-mono tabular-nums">{topic.upvotesCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    document
                      .getElementById('comments-thread')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Maoni', 'Comments')}</span>
                  <span className="font-mono tabular-nums">{topic.repliesCount}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onShareTopic(topic)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Shiriki', 'Share')}</span>
                  <span className="font-mono tabular-nums">{topic.sharesCount ?? 0}</span>
                </button>
              </div>

              {userUid && !isTopicAuthor && !isSuspended && (
                <button
                  type="button"
                  onClick={() => onOpenReport('topic', topic.id)}
                  className="inline-flex min-h-[40px] items-center gap-1 px-2 text-slate-500 hover:text-red-700"
                >
                  <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Ripoti', 'Report')}</span>
                </button>
              )}
            </div>
          </article>
        </div>
      )}

      {/* Facebook-Style Threadlike Comments Section (for Kijiweni & Fursa; Makala renders inside its 8-col essay) */}
      {!isMakala && (
        <section
          id="comments-thread"
          aria-label={tr('Maoni na majibu', 'Comments and replies')}
          className="w-full scroll-mt-24 border-y border-slate-200 bg-white px-3.5 py-4 sm:px-6 sm:py-5"
        >
          <h2 className="mb-3 font-sans text-sm font-bold text-slate-900">
            {tr('Maoni', 'Comments')} ({topic.repliesCount})
          </h2>

          <FacebookCommentsThread
            topic={topic}
            userUid={userUid}
            userDisplayName={userDisplayName}
            userPhoto={userPhoto}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            allowAcceptAnswer={!isKijiweni}
            onSignIn={onSignIn}
            onOpenReport={onOpenReport}
            onToast={onToast}
            onRequestConfirm={onRequestConfirm}
            onReplyCountChange={(exactCount) => onTopicReplyCountSync?.(topic.id, exactCount)}
          />
        </section>
      )}
    </div>
  );
};
