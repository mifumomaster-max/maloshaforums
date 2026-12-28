import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  EyeOff,
  Heart,
  Lock,
  MessageCircle,
  Newspaper,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Type,
  User as UserIcon,
} from 'lucide-react';
import {
  AuthPromptReason,
  BusinessAd,
  FORUM_BOARDS,
  JOB_TYPES,
  KIJIWENI_NEWS_CATEGORIES,
  KijiweniAppearanceSettings,
  KijiweniFontStyle,
  NavTab,
  NavUnreadCounts,
  PrimaryBoard,
  SharedMediaPayload,
  SortMode,
  Topic,
  TopicCategory,
  normalizeBoardCategory,
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { AuthorName, Avatar } from './Avatar';
import { FursaInlineComposer } from './FursaInlineComposer';
import { FursaPostCard } from './FursaPostCard';
import { KijiweniPostCard } from './KijiweniPostCard';
import { KijiweniInlineComposer } from './KijiweniInlineComposer';
import { MakalaNewsroom } from './MakalaNewsroom';
import { NavIconSection, NavSectionIcon } from './NavIcons';
import { AuthorVerificationBadge } from './VerificationBadge';
import { hasPendingStudioMakalaImport } from '../utils/studioMakalaBridge';
import {
  DEFAULT_KIJIWENI_APPEARANCE,
  getKijiweniFeedContainerClasses,
} from '../utils/kijiweniAppearance';
import {
  getKijiweniAffinityScore,
  hasKijiweniPersonalization,
  isTopicExpiredAtMidnight30,
  resolveTopicNewsCategory,
  subscribeKijiweniPrefsChange,
} from '../utils/kijiweniNewsPrefs';
import { sortTopicsList } from '../utils/topicSort';
import { enqueueBackgroundImagePreload } from '../utils/imagePreloader';
import { FEED_CLOUDINARY_WIDTH, optimizeCloudinaryUrl } from '../services/cloudinaryService';
import {
  AppModuleId,
  isModuleEnabled,
  isNavTabAllowedForModules,
} from '../utils/userModules';

import {
  USER_FONT_CHOICES,
  resetKijiweniUserTypography,
  useKijiweniUserTypography,
  writeKijiweniUserTypography,
} from '../utils/kijiweniUserTypography';

const INITIAL_VISIBLE_POSTS = 6;
const SCROLL_STEP_POSTS = 6;
const KIJIWENI_GATE_BATCH = 100;
const KIJIWENI_LAST_TOP_ID_KEY = 'malosha_kijiweni_last_top_id_v1';

function createRandomFeedSeed(): number {
  return (Math.floor(Math.random() * 0x7fffffff) ^ (Date.now() & 0x7fffffff)) || 1;
}

function readStoredKijiweniTopId(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(KIJIWENI_LAST_TOP_ID_KEY) || '';
  } catch {
    return '';
  }
}

interface TopicListProps {
  topics: Topic[];
  loading: boolean;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  selectedCategory: TopicCategory | 'all';
  onSelectCategory: (cat: TopicCategory | 'all') => void;
  sortMode: SortMode;
  onChangeSort: (mode: SortMode) => void;
  searchQuery: string;
  onChangeSearch: (q: string) => void;
  onlyMine: boolean;
  onToggleOnlyMine: () => void;
  userUid: string | null;
  userDisplayName: string;
  userPhoto: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  votedTopicIds: Set<string>;
  onToggleVote: (topic: Topic) => void;
  onShareTopic: (topic: Topic) => void;
  onOpenTopic: (topicId: string) => void;
  onOpenComposer: () => void;
  onCreateKijiweniPost: (
    data: {
      title: string;
      body: string;
      tags: string[];
      coverImage?: string;
      images?: string[];
      bodyFontStyle?: KijiweniFontStyle;
      status?: 'open' | 'private';
    },
    options?: { silent?: boolean }
  ) => Promise<void>;
  onCreateFursaPost: (data: {
    title: string;
    body: string;
    tags: string[];
    company?: string;
    location?: string;
    jobType?: string;
    deadline?: string;
    applyInfo?: string;
    coverImage?: string;
  }) => Promise<void>;
  onCreateMakalaPost: (data: {
    title: string;
    body: string;
    tags: string[];
    coverImage?: string;
  }) => Promise<void>;
  inlineExpandRequest?: number;
  sharedKijiweniPayload?: SharedMediaPayload | null;
  onClearSharedKijiweniPayload?: (id: number) => void;
  onEditTopic: (topic: Topic) => void;
  onTogglePrivate?: (topic: Topic) => void;
  onToggleLock?: (topic: Topic) => void;
  onToggleArchive?: (topic: Topic) => void;
  onTogglePin?: (topic: Topic) => void;
  onDeleteTopic: (topic: Topic) => void;
  onOpenReport: (targetType: 'topic' | 'reply', targetId: string, topicId: string) => void;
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
  onSeedStarterTopics: () => Promise<void>;
  seeding: boolean;
  onVisibleTopicIdsChange?: (ids: string[]) => void;
  unreadCounts?: NavUnreadCounts;
  hideMpollTab?: boolean;
  hasMoreCloudTopics?: boolean;
  loadingMoreCloudTopics?: boolean;
  onLoadMoreCloudTopics?: () => void;
  kijiweniEntryToken?: number;
  makalaEntryToken?: number;
  initialVisibleCount?: number;
  businessAds?: BusinessAd[];
  hideBusinessIcon?: boolean;
  hasUnseenBusinessAds?: boolean;
  unseenBusinessAdsCount?: number;
  onMarkBusinessAdsSeen?: () => void;
  kijiweniAppearance?: KijiweniAppearanceSettings;
  hideVideoTab?: boolean;
  userSignedIn?: boolean;
  onOpenProfile?: () => void;
  onRefreshKijiweniNews?: () => Promise<void> | void;
  refreshingKijiweniNews?: boolean;
  loadingLiveNews?: boolean;
  enabledModules?: AppModuleId[] | null;
  onSendToPosterStudio?: (topic: Topic) => void;
  onHideAiPostForUser?: (topic: Topic) => void;
  resetKijiweniFilterSignal?: number;
  focusedNewPostIds?: string[];
  focusNewPostsSignal?: number;
  onClearFocusedNewPosts?: () => void;
  onTopicReplyCountSync?: (topicId: string, repliesCount: number) => void;
}

function getBoardIconSection(board: PrimaryBoard): NavIconSection {
  if (board === 'Kijiweni') return 'kijiweni';
  if (board === 'Fursa') return 'fursa';
  return 'makala';
}

function stripMarkdownPreview(raw: string): string {
  return raw.replace(/[*`>#-]/g, ' ').replace(/\s+/g, ' ').trim();
}

export const TopicList: React.FC<TopicListProps> = ({
  topics,
  loading,
  activeTab,
  onSelectTab,
  selectedCategory,
  onSelectCategory,
  sortMode,
  onChangeSort,
  searchQuery,
  onChangeSearch,
  onlyMine,
  onToggleOnlyMine,
  userUid,
  userDisplayName,
  userPhoto,
  isAdmin,
  isSuspended = false,
  votedTopicIds,
  onToggleVote,
  onShareTopic,
  onOpenTopic,
  onOpenComposer,
  onCreateKijiweniPost,
  onCreateFursaPost,
  onCreateMakalaPost,
  inlineExpandRequest = 0,
  sharedKijiweniPayload = null,
  onClearSharedKijiweniPayload,
  onEditTopic,
  onTogglePrivate,
  onToggleLock,
  onToggleArchive,
  onTogglePin,
  onDeleteTopic,
  onOpenReport,
  onAuthorClick,
  onSignIn,
  onToast,
  onRequestConfirm,
  onSeedStarterTopics,
  seeding,
  onVisibleTopicIdsChange,
  unreadCounts,
  hideMpollTab = false,
  hasMoreCloudTopics = false,
  loadingMoreCloudTopics = false,
  onLoadMoreCloudTopics,
  kijiweniEntryToken = 0,
  makalaEntryToken = 0,
  initialVisibleCount,
  businessAds = [],
  hideBusinessIcon = false,
  hasUnseenBusinessAds = false,
  unseenBusinessAdsCount = 0,
  onMarkBusinessAdsSeen,
  kijiweniAppearance,
  hideVideoTab = false,
  userSignedIn = false,
  onOpenProfile,
  onRefreshKijiweniNews,
  refreshingKijiweniNews = false,
  loadingLiveNews = false,
  enabledModules = null,
  onSendToPosterStudio,
  onHideAiPostForUser,
  resetKijiweniFilterSignal = 0,
  focusedNewPostIds = [],
  focusNewPostsSignal = 0,
  onClearFocusedNewPosts,
  onTopicReplyCountSync,
}) => {
  const activeAppearance = kijiweniAppearance || DEFAULT_KIJIWENI_APPEARANCE;
  const visibleBoards = useMemo(
    () =>
      FORUM_BOARDS.filter((board) => {
        if (board.id === 'Kijiweni') return isModuleEnabled(enabledModules, 'kijiweni');
        if (board.id === 'Fursa') return isModuleEnabled(enabledModules, 'fursa');
        return isModuleEnabled(enabledModules, 'makala');
      }),
    [enabledModules]
  );
  const canSeeMpoll =
    !hideMpollTab && isModuleEnabled(enabledModules, 'votes') && !(isSuspended && !isAdmin);
  const getBoardUnread = (board: PrimaryBoard): number => {
    if (!unreadCounts) return 0;
    if (board === 'Kijiweni') return unreadCounts.kijiweni;
    if (board === 'Fursa') return unreadCounts.fursa;
    return unreadCounts.makala;
  };
  const { tr, formatTime, getBoardLabel, getBoardDescription, getJobTypeLabel } = useLanguage();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const inlineComposerAnchorRef = useRef<HTMLDivElement>(null);
  const fursaComposerAnchorRef = useRef<HTMLDivElement>(null);
  const scrollSentinelRef = useRef<HTMLDivElement>(null);
  const [selectedJobType, setSelectedJobType] = useState<string>('all');
  const [selectedNewsCategory, setSelectedNewsCategory] = useState<string>('all');
  const [prefsRevision, setPrefsRevision] = useState<number>(0);
  const [onlyPrivate, setOnlyPrivate] = useState(false);
  const [activeNewBatchIds, setActiveNewBatchIds] = useState<string[]>([]);
  const lastFocusNewSignalRef = useRef<number>(focusNewPostsSignal);

  useEffect(() => {
    return subscribeKijiweniPrefsChange(() => {
      setPrefsRevision((v) => v + 1);
    });
  }, []);

  useEffect(() => {
    if (resetKijiweniFilterSignal > 0) {
      setSelectedNewsCategory('all');
      setOnlyPrivate(false);
      if (focusNewPostsSignal === lastFocusNewSignalRef.current) {
        setActiveNewBatchIds([]);
      }
    }
  }, [resetKijiweniFilterSignal, focusNewPostsSignal]);

  useEffect(() => {
    if (focusNewPostsSignal > lastFocusNewSignalRef.current) {
      lastFocusNewSignalRef.current = focusNewPostsSignal;
      const validIds = Array.isArray(focusedNewPostIds)
        ? focusedNewPostIds.filter(Boolean)
        : [];
      setActiveNewBatchIds(validIds);
      if (validIds.length > 0) {
        const nextTotal = Math.max(INITIAL_VISIBLE_POSTS, validIds.length);
        setVisibleCount(nextTotal);
        setScrollCap(Math.max(KIJIWENI_GATE_BATCH, nextTotal));
      }
    }
  }, [focusNewPostsSignal, focusedNewPostIds]);

  const activeNewBatchSet = useMemo(
    () => (activeNewBatchIds.length > 0 ? new Set(activeNewBatchIds) : null),
    [activeNewBatchIds]
  );

  const handleClearNewBatchFocus = () => {
    setActiveNewBatchIds([]);
    onClearFocusedNewPosts?.();
  };
  const userTypography = useKijiweniUserTypography(userUid);
  const [fontPanelOpen, setFontPanelOpen] = useState(false);
  const hasCustomKijiweniFont =
    userTypography.titleFont !== 'auto' || userTypography.bodyFont !== 'auto';
  const [inlineComposerOpen, setInlineComposerOpen] = useState(false);
  const [fursaInlineOpen, setFursaInlineOpen] = useState(false);
  const [makalaInlineOpen, setMakalaInlineOpen] = useState(false);
  const [makalaExpandTrigger, setMakalaExpandTrigger] = useState(0);
  const lastHandledExpandRef = useRef<number>(inlineExpandRequest);
  const previousTopIdRef = useRef<string>(readStoredKijiweniTopId());
  const [mixSeed, setMixSeed] = useState<number>(() => createRandomFeedSeed());
  const [visibleCount, setVisibleCount] = useState<number>(() =>
    Math.max(INITIAL_VISIBLE_POSTS, initialVisibleCount || INITIAL_VISIBLE_POSTS)
  );
  const [scrollCap, setScrollCap] = useState<number>(KIJIWENI_GATE_BATCH);
  const didMountVisibleResetRef = useRef(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const isRestrictedSuspended = Boolean(isSuspended && !isAdmin);

  const effectiveCategory: PrimaryBoard | 'all' = isRestrictedSuspended
    ? 'Kijiweni'
    : activeTab === 'kijiweni'
      ? 'Kijiweni'
      : activeTab === 'fursa'
        ? 'Fursa'
        : activeTab === 'makala'
          ? 'Makala'
          : selectedCategory !== 'all'
            ? normalizeBoardCategory(selectedCategory)
            : 'all';

  useEffect(() => {
    if (effectiveCategory === 'Kijiweni') {
      previousTopIdRef.current = readStoredKijiweniTopId();
      setMixSeed(createRandomFeedSeed());
    }
    if (effectiveCategory !== 'Fursa') {
      setSelectedJobType('all');
    }
    if (!sharedKijiweniPayload) {
      setInlineComposerOpen(false);
    }
    setFursaInlineOpen(false);
    if (effectiveCategory === 'Makala' && hasPendingStudioMakalaImport()) {
      setMakalaInlineOpen(true);
      setMakalaExpandTrigger((n) => n + 1);
    } else {
      setMakalaInlineOpen(false);
    }
  }, [effectiveCategory, sharedKijiweniPayload, kijiweniEntryToken]);

  useEffect(() => {
    if (sharedKijiweniPayload && effectiveCategory === 'Kijiweni') {
      setInlineComposerOpen(true);
      const timer = window.setTimeout(() => {
        inlineComposerAnchorRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 90);
      return () => window.clearTimeout(timer);
    }
  }, [sharedKijiweniPayload, effectiveCategory]);

  useEffect(() => {
    if (inlineExpandRequest <= lastHandledExpandRef.current) return;
    lastHandledExpandRef.current = inlineExpandRequest;

    if (effectiveCategory === 'Kijiweni') {
      setInlineComposerOpen(true);
      const timer = window.setTimeout(() => {
        inlineComposerAnchorRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 70);
      return () => window.clearTimeout(timer);
    } else if (effectiveCategory === 'Fursa') {
      setFursaInlineOpen(true);
      const timer = window.setTimeout(() => {
        fursaComposerAnchorRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }, 70);
      return () => window.clearTimeout(timer);
    } else if (effectiveCategory === 'Makala') {
      setMakalaInlineOpen(true);
      setMakalaExpandTrigger((n) => n + 1);
    }
  }, [inlineExpandRequest, effectiveCategory]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { all: topics.length };
    for (const board of FORUM_BOARDS) {
      map[board.id] = 0;
    }
    for (const t of topics) {
      const normalized = normalizeBoardCategory(t.category);
      map[normalized] = (map[normalized] || 0) + 1;
    }
    return map;
  }, [topics]);

  const myPrivatePostsCount = useMemo(() => {
    if (!userUid) return 0;
    return topics.filter((t) => t.authorId === userUid && t.status === 'private').length;
  }, [topics, userUid]);

  useEffect(() => {
    if (myPrivatePostsCount === 0 && onlyPrivate) {
      setOnlyPrivate(false);
    }
  }, [myPrivatePostsCount, onlyPrivate]);

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();

    const list = topics.filter((topic) => {
      // Auto-clear prior-day AI news at 00:30 AM EAT immediately in the UI
      if (isTopicExpiredAtMidnight30(topic, nowMs)) {
        return false;
      }
      const normalizedCat = normalizeBoardCategory(topic.category);
      if (onlyMine && userUid && topic.authorId !== userUid) {
        return false;
      }
      if (onlyPrivate && (topic.status !== 'private' || !userUid || topic.authorId !== userUid)) {
        return false;
      }
      if (effectiveCategory !== 'all' && normalizedCat !== effectiveCategory) {
        return false;
      }
      if (effectiveCategory === 'Kijiweni' && activeNewBatchSet && !activeNewBatchSet.has(topic.id)) {
        return false;
      }
      if (effectiveCategory === 'Kijiweni' && selectedNewsCategory !== 'all') {
        const topicNewsCat = resolveTopicNewsCategory(topic);
        if (topicNewsCat.toLowerCase() !== selectedNewsCategory.toLowerCase()) {
          return false;
        }
      }
      if (effectiveCategory === 'Fursa' && selectedJobType !== 'all') {
        if ((topic.jobType || '') !== selectedJobType) {
          return false;
        }
      }
      if (q) {
        const hay = [
          topic.title,
          topic.body,
          topic.authorName,
          topic.newsSource || '',
          topic.newsAuthor || '',
          topic.newsCategory || '',
          normalizedCat,
          topic.company || '',
          topic.location || '',
          topic.jobType || '',
          ...topic.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = sortTopicsList(
      list,
      effectiveCategory === 'Kijiweni' && sortMode === 'mixed' ? 'newest' : sortMode,
      mixSeed,
      undefined,
      effectiveCategory === 'Kijiweni',
      undefined,
      undefined,
      effectiveCategory === 'Kijiweni'
        ? (topic) => getKijiweniAffinityScore(userUid, topic)
        : undefined
    );

    if (effectiveCategory === 'Kijiweni' && selectedNewsCategory === 'Michezo') {
      const tzRe =
        /\b(tanzania|tz|zanzibar|simba|yanga|young africans|azam fc|taifa stars|twiga stars|ligi kuu|nbc premier|tff|saleh jembe|mwanaspoti|millard ayo|msimbazi|jangwani|kariakoo|singida)\b/i;
      const isTzSportsTopic = (t: Topic) =>
        (t.tags || []).some((tg) => tg.toLowerCase() === 'tanzania') ||
        tzRe.test(`${t.title} ${t.newsSource || ''} ${t.body.slice(0, 260)}`);
      const tzList: Topic[] = [];
      const intlList: Topic[] = [];
      for (const t of sorted) {
        if (isTzSportsTopic(t)) tzList.push(t);
        else intlList.push(t);
      }
      return [...tzList, ...intlList];
    }

    return sorted;
  }, [
    topics,
    effectiveCategory,
    selectedJobType,
    selectedNewsCategory,
    activeNewBatchSet,
    sortMode,
    mixSeed,
    searchQuery,
    onlyMine,
    onlyPrivate,
    userUid,
    prefsRevision,
  ]);

  useEffect(() => {
    if (!didMountVisibleResetRef.current) {
      didMountVisibleResetRef.current = true;
      return;
    }
    if (activeNewBatchIds.length > 0) {
      const targetCount = Math.max(INITIAL_VISIBLE_POSTS, activeNewBatchIds.length);
      setVisibleCount(targetCount);
      setScrollCap(Math.max(KIJIWENI_GATE_BATCH, targetCount));
      return;
    }
    setVisibleCount(INITIAL_VISIBLE_POSTS);
    setScrollCap(KIJIWENI_GATE_BATCH);
  }, [
    activeTab,
    effectiveCategory,
    selectedJobType,
    selectedNewsCategory,
    sortMode,
    searchQuery,
    onlyMine,
    onlyPrivate,
    activeNewBatchIds.length,
  ]);

  const kijiweniNewsCategoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const c of KIJIWENI_NEWS_CATEGORIES) counts[c] = 0;
    const nowMs = Date.now();
    for (const t of topics) {
      if (normalizeBoardCategory(t.category) !== 'Kijiweni') continue;
      if (isTopicExpiredAtMidnight30(t, nowMs)) continue;
      counts.all += 1;
      const cat = resolveTopicNewsCategory(t);
      if (cat) {
        counts[cat] = (counts[cat] || 0) + 1;
      }
    }
    return counts;
  }, [topics]);

  const personalizedKijiweniActive = useMemo(
    () => hasKijiweniPersonalization(userUid),
    [userUid, topics, prefsRevision]
  );

  useEffect(() => {
    if (
      effectiveCategory === 'Kijiweni' &&
      selectedNewsCategory !== 'all' &&
      kijiweniNewsCategoryCounts.all > 0 &&
      (kijiweniNewsCategoryCounts[selectedNewsCategory] || 0) === 0
    ) {
      setSelectedNewsCategory('all');
    }
  }, [effectiveCategory, selectedNewsCategory, kijiweniNewsCategoryCounts]);

  const paginatedTopics = useMemo(
    () => filteredTopics.slice(0, Math.min(visibleCount, scrollCap)),
    [filteredTopics, visibleCount, scrollCap]
  );

  useEffect(() => {
    if (effectiveCategory === 'Kijiweni' && sortMode === 'newest' && paginatedTopics[0]?.id) {
      try {
        window.sessionStorage.setItem(KIJIWENI_LAST_TOP_ID_KEY, paginatedTopics[0].id);
      } catch {
        // Ignore storage errors
      }
    }
  }, [effectiveCategory, sortMode, paginatedTopics]);

  useEffect(() => {
    if (effectiveCategory === 'Kijiweni' && sortMode === 'mixed') {
      onChangeSort('newest');
    }
  }, [effectiveCategory, sortMode, onChangeSort]);

  useEffect(() => {
    if (effectiveCategory !== 'Kijiweni' || paginatedTopics.length === 0) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
    const canProxy = !(host.endsWith('.web.app') || host.endsWith('.firebaseapp.com'));
    const urlsToWarm: string[] = [];
    for (const post of paginatedTopics.slice(0, 8)) {
      if (urlsToWarm.length >= 8) break;
      const postImages =
        Array.isArray(post.images) && post.images.length > 0
          ? post.images
          : post.coverImage
            ? [post.coverImage]
            : [];
      const firstUrl = postImages[0];
      if (!firstUrl) continue;
      if (canProxy && /^https?:\/\//i.test(firstUrl) && !firstUrl.includes('res.cloudinary.com')) {
        urlsToWarm.push(`/api/news-image-proxy?url=${encodeURIComponent(firstUrl)}`);
      } else {
        const optimized = optimizeCloudinaryUrl(firstUrl, FEED_CLOUDINARY_WIDTH, { quality: 'good' });
        if (optimized) urlsToWarm.push(optimized);
      }
    }
    if (urlsToWarm.length > 0) {
      enqueueBackgroundImagePreload(urlsToWarm);
    }
  }, [effectiveCategory, paginatedTopics]);

  const remainingTopicsCount = Math.max(0, filteredTopics.length - paginatedTopics.length);
  const reachedGateCap =
    paginatedTopics.length >= scrollCap && (remainingTopicsCount > 0 || hasMoreCloudTopics);
  const canAutoScrollMore =
    !reachedGateCap &&
    (paginatedTopics.length < Math.min(filteredTopics.length, scrollCap) || hasMoreCloudTopics);

  useEffect(() => {
    if (effectiveCategory === 'Makala' || loading || !canAutoScrollMore) return;
    const target = scrollSentinelRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        let nextVisible = visibleCount;
        setVisibleCount((prev) => {
          const cap = Math.min(filteredTopics.length, scrollCap);
          if (prev < cap) {
            nextVisible = Math.min(cap, prev + SCROLL_STEP_POSTS);
            return nextVisible;
          }
          nextVisible = prev;
          return prev;
        });
        const remainingLoaded = filteredTopics.length - Math.min(filteredTopics.length, nextVisible);
        if (
          remainingLoaded <= 6 &&
          filteredTopics.length < scrollCap &&
          hasMoreCloudTopics &&
          !loadingMoreCloudTopics
        ) {
          onLoadMoreCloudTopics?.();
        }
      },
      { rootMargin: '650px 0px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [
    effectiveCategory,
    loading,
    canAutoScrollMore,
    filteredTopics.length,
    visibleCount,
    scrollCap,
    hasMoreCloudTopics,
    loadingMoreCloudTopics,
    onLoadMoreCloudTopics,
  ]);

  const handleUnlockNextBatch = () => {
    const nextCap = scrollCap + KIJIWENI_GATE_BATCH;
    setScrollCap(nextCap);
    setVisibleCount((prev) => Math.min(nextCap, prev + SCROLL_STEP_POSTS));
    if (filteredTopics.length - paginatedTopics.length < 25 && hasMoreCloudTopics && !loadingMoreCloudTopics) {
      onLoadMoreCloudTopics?.();
    }
  };

  const lastVisibleIdsKeyRef = useRef<string>('');
  useEffect(() => {
    if (!onVisibleTopicIdsChange || effectiveCategory === 'Makala') return;
    const ids = paginatedTopics.map((t) => t.id);
    const key = ids.join(',');
    if (key === lastVisibleIdsKeyRef.current) return;
    lastVisibleIdsKeyRef.current = key;
    onVisibleTopicIdsChange(ids);
  }, [paginatedTopics, onVisibleTopicIdsChange, effectiveCategory]);

  const activeBoardMeta =
    effectiveCategory !== 'all'
      ? FORUM_BOARDS.find((b) => b.id === effectiveCategory)
      : undefined;

  const pageHeading = activeBoardMeta
    ? getBoardLabel(activeBoardMeta.id)
    : tr('Ukumbi wa Mijadala', 'Community Forums');

  const pageSubheading = activeBoardMeta
    ? getBoardDescription(activeBoardMeta.id)
    : hideMpollTab
      ? tr(
          'Karibu Malosha Forums — Kijiweni, Fursa za Vijana, na Makala za Uchambuzi.',
          'Welcome to Malosha Forums — Kijiweni, Youth Opportunities, and Articles & Analysis.'
        )
      : tr(
          'Karibu Malosha Forums — Kijiweni, Fursa za Vijana, Makala za Uchambuzi, na Mpoll.',
          'Welcome to Malosha Forums — Kijiweni, Youth Opportunities, Articles & Analysis, and Mpoll.'
        );

  const handleBoardSelect = (board: PrimaryBoard | 'all') => {
    if (board === 'all') {
      onSelectCategory('all');
      onSelectTab('all');
    } else if (board === 'Kijiweni') {
      onSelectCategory('Kijiweni');
      onSelectTab('kijiweni');
    } else if (board === 'Fursa') {
      onSelectCategory('Fursa');
      onSelectTab('fursa');
    } else if (board === 'Makala') {
      onSelectCategory('Makala');
      onSelectTab('makala');
    }
  };

  const composerButtonLabel =
    effectiveCategory === 'Fursa'
      ? tr('Tangaza Fursa', 'Post Opportunity')
      : effectiveCategory === 'Makala'
        ? tr('Andika Makala', 'Write Article')
        : effectiveCategory === 'Kijiweni'
          ? tr('Chapisha Kijiweni', 'Post to Kijiweni')
          : tr('Anzisha Mada', 'New Topic');

  const searchPlaceholder =
    effectiveCategory === 'Fursa'
      ? tr('Tafuta ajira, shirika au mkoa...', 'Search jobs, organizations, or location...')
      : effectiveCategory === 'Makala'
        ? tr('Tafuta makala au mwandishi...', 'Search articles or authors...')
        : tr('Tafuta mada, machapisho au mwandishi...', 'Search topics, posts, or authors...');

  if (effectiveCategory === 'Makala') {
    return (
      <MakalaNewsroom
        articles={filteredTopics}
        allMakalaCount={categoryCounts.Makala ?? 0}
        loading={loading}
        sortMode={sortMode}
        onChangeSort={onChangeSort}
        searchQuery={searchQuery}
        onChangeSearch={onChangeSearch}
        userUid={userUid}
        userDisplayName={userDisplayName}
        userPhoto={userPhoto}
        isAdmin={isAdmin}
        isSuspended={isSuspended}
        votedTopicIds={votedTopicIds}
        onToggleVote={onToggleVote}
        onShareTopic={onShareTopic}
        onOpenTopic={onOpenTopic}
        onTogglePrivate={onTogglePrivate}
        onToggleArchive={onToggleArchive}
        onCreateMakalaPost={onCreateMakalaPost}
        onSignIn={onSignIn}
        onToast={onToast}
        onBackToAll={() => handleBoardSelect('all')}
        inlineExpanded={makalaInlineOpen}
        onInlineExpandedChange={setMakalaInlineOpen}
        expandTrigger={makalaExpandTrigger}
        entryToken={makalaEntryToken}
        onVisibleTopicIdsChange={onVisibleTopicIdsChange}
        onAuthorClick={onAuthorClick}
      />
    );
  }

  const isKijiweniFullScreen =
    effectiveCategory === 'Kijiweni' && Boolean(activeAppearance.fullScreenFeed);
  const kijiweniFeedClasses = getKijiweniFeedContainerClasses(activeAppearance);

  const fullScreenNavItems: {
    id: NavTab;
    iconSection: NavIconSection;
    label: string;
    unread: number;
    badgeTone: 'crimson' | 'green';
  }[] = (
    [
      {
        id: 'kijiweni' as NavTab,
        iconSection: 'kijiweni' as NavIconSection,
        label: 'Kijiweni',
        unread: unreadCounts?.kijiweni || 0,
        badgeTone: 'crimson' as const,
      },
      {
        id: 'video' as NavTab,
        iconSection: 'video' as NavIconSection,
        label: 'Video',
        unread: unreadCounts?.video || 0,
        badgeTone: 'crimson' as const,
      },
      {
        id: 'fursa' as NavTab,
        iconSection: 'fursa' as NavIconSection,
        label: tr('Fursa', 'Jobs'),
        unread: unreadCounts?.fursa || 0,
        badgeTone: 'crimson' as const,
      },
      {
        id: 'makala' as NavTab,
        iconSection: 'makala' as NavIconSection,
        label: tr('Makala', 'News'),
        unread: unreadCounts?.makala || 0,
        badgeTone: 'crimson' as const,
      },
      {
        id: 'chat' as NavTab,
        iconSection: 'chat' as NavIconSection,
        label: 'Mchat',
        unread: unreadCounts?.chat || 0,
        badgeTone: 'green' as const,
      },
      {
        id: 'votes' as NavTab,
        iconSection: 'votes' as NavIconSection,
        label: 'Mpoll',
        unread: unreadCounts?.votes || 0,
        badgeTone: 'crimson' as const,
      },
    ] as {
      id: NavTab;
      iconSection: NavIconSection;
      label: string;
      unread: number;
      badgeTone: 'crimson' | 'green';
    }[]
  ).filter((item) =>
    isNavTabAllowedForModules(item.id, enabledModules, {
      hideVideo: hideVideoTab,
      hideMpoll: hideMpollTab,
      isSuspended: isRestrictedSuspended,
    })
  );

  return (
    <div className="w-full max-w-full overflow-x-clip px-0 py-0">
      {/* Compact Mchat-Style Headerless Top Bar when Kijiweni Full-Screen Mode is Enabled */}
      {isKijiweniFullScreen && (
        <header className="sticky top-0 z-30 w-full max-w-full overflow-x-clip border-b border-white/15 bg-gradient-to-r from-[#0A1E33] via-[#0E2640] to-[#123050] text-white shadow-md">
          <div className="mx-auto flex h-[50px] max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-white shadow-sm ring-1 ring-white/20 shrink-0">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 6.5C4 5.12 5.12 4 6.5 4h11C18.88 4 20 5.12 20 6.5v7.5c0 1.38-1.12 2.5-2.5 2.5H10l-4.5 3.5V16.5H6.5C5.12 16.5 4 15.38 4 14V6.5Z"
                    fill="currentColor"
                  />
                  <circle cx="9" cy="10.25" r="1.25" fill="#0E2640" />
                  <circle cx="12" cy="10.25" r="1.25" fill="#0E2640" />
                  <circle cx="15" cy="10.25" r="1.25" fill="#0E2640" />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-extrabold tracking-tight leading-tight text-white">
                  Kijiweni
                </p>
                <p className="truncate text-[10px] font-medium text-amber-300/90 leading-none">
                  Malosha Forums
                </p>
              </div>
            </div>

            <nav
              aria-label={tr('Urambazaji wa Kijiweni', 'Kijiweni navigation')}
              className="hidden md:flex items-center gap-1.5 text-xs font-medium"
            >
              {fullScreenNavItems.map((item) => {
                const active = activeTab === item.id;
                const showBadge = item.unread > 0;
                return (
                  <button
                    key={`fs-desktop-${item.id}`}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`relative inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-white/15 font-bold text-white'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <NavSectionIcon section={item.iconSection} className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                    {showBadge && (
                      <span
                        className={`flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9.5px] font-extrabold leading-none tabular-nums ${
                          item.badgeTone === 'green'
                            ? 'bg-[#25D366] text-[#052e27]'
                            : 'bg-[#E11D48] text-white'
                        }`}
                      >
                        {item.unread > 99 ? '99+' : item.unread}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              {!isRestrictedSuspended && (
                <button
                  type="button"
                  onClick={() => {
                    if (!userUid) {
                      onSignIn('post');
                      return;
                    }
                    setInlineComposerOpen(true);
                    window.setTimeout(() => {
                      inlineComposerAnchorRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }, 60);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-[#0A1E33] shadow-xs transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Chapisha', 'Post')}</span>
                </button>
              )}

              {userSignedIn && userUid ? (
                <button
                  type="button"
                  onClick={() => (onOpenProfile ? onOpenProfile() : onSelectTab('safety'))}
                  aria-label={tr('Wasifu na Mipangilio', 'Profile & Settings')}
                  className="flex h-8 w-8 items-center justify-center rounded-full ring-2 ring-white/25 transition-all hover:ring-amber-400"
                >
                  <Avatar
                    name={userDisplayName}
                    photoURL={userPhoto}
                    size="sm"
                    uid={userUid}
                  />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onSignIn()}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-white/25 whitespace-nowrap shrink-0"
                >
                  <UserIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('Ingia', 'Sign In')}</span>
                </button>
              )}
            </div>
          </div>

          {activeAppearance.moveMobileNavUnderHeader && (
            <nav
              aria-label={tr('Urambazaji wa simu juu', 'Mobile top navigation')}
              className="border-t border-white/15 bg-black/25 md:hidden"
            >
              <div
                className={`grid h-[48px] items-center ${
                  fullScreenNavItems.length <= 1
                    ? 'grid-cols-1'
                    : fullScreenNavItems.length === 2
                      ? 'grid-cols-2'
                      : fullScreenNavItems.length === 3
                        ? 'grid-cols-3'
                        : fullScreenNavItems.length === 4
                          ? 'grid-cols-4'
                          : fullScreenNavItems.length === 5
                            ? 'grid-cols-5'
                            : 'grid-cols-6'
                }`}
              >
                {fullScreenNavItems.map((item) => {
                  const active = activeTab === item.id;
                  const showBadge = item.unread > 0;
                  return (
                    <button
                      key={`fs-mobile-${item.id}`}
                      type="button"
                      onClick={() => onSelectTab(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`relative flex min-h-[44px] flex-col items-center justify-center px-0.5 py-1 transition-all ${
                        active
                          ? 'bg-white/15 font-bold text-white'
                          : 'text-slate-200/85 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <span className="relative inline-flex items-center justify-center">
                        <NavSectionIcon section={item.iconSection} className="h-[18px] w-[18px]" />
                        {showBadge && (
                          <span
                            className={`absolute -top-1.5 -right-2.5 flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-1 text-[8.5px] font-extrabold leading-none ring-1 ring-[#0E2640] tabular-nums ${
                              item.badgeTone === 'green'
                                ? 'bg-[#25D366] text-[#052e27]'
                                : 'bg-[#FE2C55] text-white'
                            }`}
                          >
                            {item.unread > 99 ? '99+' : item.unread}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 truncate max-w-full text-[9.5px] leading-none tracking-tight">
                        {item.label}
                      </span>
                      {active && (
                        <span
                          className="absolute right-2 bottom-0 left-2 h-[2.5px] rounded-t-full bg-amber-400"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </nav>
          )}
        </header>
      )}

      {/* Main Full-Page Split Layout */}
      <div className="flex w-full min-w-0 max-w-full flex-col lg:flex-row lg:items-start">
        {/* Left/Primary Full-Width Feed */}
        <div className="w-full min-w-0 flex-1">
          {/* Top Full-Width Header & Toolbar Band */}
          <div
            className={`border-b border-[#DFE5ED] bg-white ${
              effectiveCategory === 'Kijiweni' && activeAppearance.postDensity === 'compact'
                ? 'px-3 py-2.5 sm:px-5 sm:py-3'
                : 'px-3.5 py-3 sm:px-6 sm:py-4'
            }`}
          >
            {/* Breadcrumb Bar when inside a specific section (hidden in Kijiweni to avoid wasted header space) */}
            {effectiveCategory !== 'all' && effectiveCategory !== 'Kijiweni' && (
              <div className="mb-2.5 flex items-center gap-1.5 text-xs text-slate-600 sm:mb-3">
                <button
                  type="button"
                  onClick={() => handleBoardSelect('all')}
                  className="font-medium text-[#1D4E89] hover:underline"
                >
                  {tr('Mada Zote', 'All Topics')}
                </button>
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span className="truncate font-medium text-slate-800">
                  {activeBoardMeta ? getBoardLabel(activeBoardMeta.id) : ''}
                </span>
              </div>
            )}

            {/* Forum Masthead Banner (hidden in Kijiweni where compact Chapisha Kijiweni + Search leads directly) */}
            {effectiveCategory !== 'Kijiweni' && (
              <div className="mb-3.5 flex flex-col justify-between gap-3 border-b border-slate-100 pb-3.5 sm:mb-4 sm:flex-row sm:items-center sm:pb-4">
                <div>
                  <h1 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
                    {pageHeading}
                  </h1>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 sm:text-sm">{pageSubheading}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {effectiveCategory !== 'all' && (
                    <button
                      type="button"
                      onClick={() => handleBoardSelect('all')}
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {tr('Onyesha Zote', 'Show All')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (effectiveCategory === 'Fursa') {
                        if (!userUid) {
                          onToast(
                            tr(
                              'Tengeneza akaunti au ingia ili kutangaza fursa.',
                              'Create an account or sign in to post an opportunity.'
                            ),
                            'error'
                          );
                          onSignIn('post');
                          return;
                        }
                        if (isSuspended) {
                          onToast(
                            tr('Akaunti yako imefungwa na msimamizi.', 'Your account is suspended.'),
                            'error'
                          );
                          return;
                        }
                        setFursaInlineOpen(true);
                        window.setTimeout(() => {
                          fursaComposerAnchorRef.current?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
                        }, 70);
                      } else {
                        onOpenComposer();
                      }
                    }}
                    className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1D4E89] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#163A5F] whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{composerButtonLabel}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Kijiweni Compact Top Action: Read-only notice for suspended accounts, otherwise "+ Chapisha Kijiweni" + Habari za Leo Refresh & Category Pills */}
            {effectiveCategory === 'Kijiweni' && (
              <div
                ref={inlineComposerAnchorRef}
                className={`mb-3 ${
                  isKijiweniFullScreen
                    ? 'scroll-mt-16'
                    : 'scroll-mt-[calc(var(--malosha-header-h,106px)+14px)]'
                }`}
              >
              {isRestrictedSuspended ? (
                <div className="rounded-xl border border-red-200 bg-red-50/90 px-3.5 py-2.5 text-xs font-medium text-red-900">
                  {tr(
                    'Hali ya Kusoma Tu: Akaunti yako imefungwa — unaweza kusoma machapisho ya Kijiweni pekee bila kuandika, kulike au kutoa maoni.',
                    'Read-Only Mode: Your account is closed — you can only read Kijiweni posts without posting, liking, or commenting.'
                  )}
                </div>
              ) : (
                <>
                  {!inlineComposerOpen && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!userUid) {
                            onToast(
                              tr(
                                'Tengeneza akaunti au ingia ili kuchapisha Kijiweni.',
                                'Create an account or sign in to post.'
                              ),
                              'error'
                            );
                            onSignIn('post');
                            return;
                          }
                          if (isSuspended) {
                            onToast(
                              tr('Akaunti yako imefungwa na msimamizi.', 'Your account is suspended.'),
                              'error'
                            );
                            return;
                          }
                          setInlineComposerOpen(true);
                        }}
                        className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4E89] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#163A5F] sm:flex-initial sm:rounded-lg"
                      >
                        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{tr('Chapisha Kijiweni', 'Post to Kijiweni')}</span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFontPanelOpen((prev) => !prev)}
                          aria-expanded={fontPanelOpen}
                          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors sm:rounded-lg ${
                            fontPanelOpen || hasCustomKijiweniFont
                              ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                              : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                          title={tr('Chagua mwandiko wa vichwa na maelezo', 'Choose font for titles and descriptions')}
                        >
                          <Type className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{tr('Mwandiko', 'Fonts')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={refreshingKijiweniNews}
                          onClick={() => {
                            setMixSeed(createRandomFeedSeed());
                            void onRefreshKijiweniNews?.();
                          }}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#075E54]/30 bg-emerald-50/80 px-3.5 py-2 text-xs font-bold text-[#075E54] transition-colors hover:bg-[#075E54] hover:text-white disabled:opacity-60 sm:rounded-lg"
                          title={tr('Sasisha ili kupata habari mpya za leo', 'Refresh to fetch latest news')}
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 shrink-0 ${refreshingKijiweniNews ? 'animate-spin' : ''}`}
                            aria-hidden="true"
                          />
                          <span>
                            {refreshingKijiweniNews
                              ? tr('Inasasisha…', 'Refreshing…')
                              : tr('Sasisha Habari', 'Refresh News')}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {fontPanelOpen && !inlineComposerOpen && (
                    <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/95 p-3.5 text-xs shadow-2xs">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900">
                            {tr('Chagua Mwandiko wa Kijiweni', 'Choose Kijiweni Typography')}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {tr(
                              'Mabadiliko yanahifadhiwa moja kwa moja na hayatabadilika hadi ubadilishe mwenyewe.',
                              'Your font choices stay permanently saved until you change them.'
                            )}
                          </p>
                        </div>
                        {hasCustomKijiweniFont && (
                          <button
                            type="button"
                            onClick={() => resetKijiweniUserTypography(userUid)}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                          >
                            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{tr('Rejesha Kawaida', 'Reset')}</span>
                          </button>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        <div>
                          <p className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                            {tr('Mwandiko wa Kichwa (Title)', 'Headline Font (Title)')}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => writeKijiweniUserTypography(userUid, { titleFont: 'auto' })}
                              className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                                userTypography.titleFont === 'auto'
                                  ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {tr('Kawaida (Mfumo)', 'Default')}
                            </button>
                            {USER_FONT_CHOICES.map((opt) => (
                              <button
                                key={`title-font-${opt.id}`}
                                type="button"
                                onClick={() => writeKijiweniUserTypography(userUid, { titleFont: opt.id })}
                                style={{ fontFamily: opt.fontFamilyCss }}
                                className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-[12px] font-bold transition-colors ${
                                  userTypography.titleFont === opt.id
                                    ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                                }`}
                              >
                                {tr(opt.labelSw, opt.labelEn)}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <p className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-600 uppercase">
                            {tr('Mwandiko wa Maelezo (Description)', 'Description Font')}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => writeKijiweniUserTypography(userUid, { bodyFont: 'auto' })}
                              className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                                userTypography.bodyFont === 'auto'
                                  ? 'border-[#075E54] bg-[#075E54] text-white'
                                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {tr('Kawaida (Mfumo)', 'Default')}
                            </button>
                            {USER_FONT_CHOICES.map((opt) => (
                              <button
                                key={`body-font-${opt.id}`}
                                type="button"
                                onClick={() => writeKijiweniUserTypography(userUid, { bodyFont: opt.id })}
                                style={{ fontFamily: opt.fontFamilyCss }}
                                className={`min-h-[38px] rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                                  userTypography.bodyFont === opt.id
                                    ? 'border-[#075E54] bg-[#075E54] text-white'
                                    : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                                }`}
                              >
                                {tr(opt.labelSw, opt.labelEn)}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <KijiweniInlineComposer
                    expanded={inlineComposerOpen}
                    onExpandedChange={setInlineComposerOpen}
                    userUid={userUid}
                    userDisplayName={userDisplayName}
                    userPhoto={userPhoto}
                    isSuspended={isSuspended}
                    sharedPayload={sharedKijiweniPayload}
                    onClearSharedPayload={onClearSharedKijiweniPayload}
                    onSignIn={onSignIn}
                    onSubmitPost={onCreateKijiweniPost}
                    onToast={onToast}
                  />
                </>
              )}

              {/* Habari za Leo Category Strip inside Kijiweni */}
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div
                  className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5 text-[11.5px] font-semibold"
                  style={{ scrollbarWidth: 'none' }}
                  role="group"
                  aria-label={tr('Chuja habari na machapisho', 'Filter news and posts')}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedNewsCategory('all')}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 whitespace-nowrap transition-colors ${
                      selectedNewsCategory === 'all'
                        ? 'border-[#075E54] bg-[#075E54] text-white shadow-2xs'
                        : 'border-slate-200 bg-slate-100/80 text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    <Newspaper className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tr('Zote', 'All')}</span>
                    <span className="tabular-nums opacity-75">({kijiweniNewsCategoryCounts.all || 0})</span>
                  </button>
                  {KIJIWENI_NEWS_CATEGORIES.map((cat) => {
                    const count = kijiweniNewsCategoryCounts[cat] || 0;
                    const active = selectedNewsCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedNewsCategory(cat)}
                        className={`shrink-0 rounded-lg border px-2.5 py-1.5 whitespace-nowrap transition-colors ${
                          active
                            ? 'border-[#075E54] bg-[#075E54] text-white shadow-2xs'
                            : 'border-slate-200 bg-slate-100/80 text-slate-700 hover:bg-slate-200/70'
                        }`}
                      >
                        <span>{cat}</span>
                        {count > 0 && (
                          <span className="ml-1 tabular-nums opacity-75">({count})</span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {personalizedKijiweniActive && (
                  <span
                    title={tr('Habari unazopenda kuangalia na kulike zimepewa kipaumbele', 'Stories matching your views and likes are prioritized')}
                    className="hidden shrink-0 items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10.5px] font-bold text-[#075E54] sm:inline-flex"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>{tr('Kwa Ajili Yako', 'For You')}</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Toolbar: Search + Sort */}
          <div className="mb-3 flex flex-col gap-2.5 sm:mb-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => onChangeSearch(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={tr('Tafuta mada', 'Search topics')}
                className={`min-h-[44px] w-full rounded-lg border py-2 pr-4 pl-10 text-sm text-[#0F1419] placeholder:text-slate-400 focus:border-[#1D4E89] focus:outline-none sm:min-h-[40px] ${
                  effectiveCategory === 'Kijiweni'
                    ? 'border-[#CFD7E1] bg-[#F3F5F8]'
                    : 'border-slate-300 bg-white'
                }`}
              />
            </div>

            <div
              role="group"
              aria-label={tr('Mpangilio wa mada', 'Topic sorting')}
              className={`inline-flex flex-wrap rounded-lg border p-1 shrink-0 ${
                effectiveCategory === 'Kijiweni'
                  ? 'border-[#CFD7E1] bg-[#F3F5F8]'
                  : 'border-slate-300 bg-white'
              }`}
            >
              {(
                effectiveCategory === 'Kijiweni'
                  ? [
                      { id: 'newest', label: tr('Mpya Zaidi', 'Newest') },
                      { id: 'votes', label: tr('Pendwa Zaidi', 'Most Liked') },
                      { id: 'oldest', label: tr('Zilizotangulia', 'Earlier') },
                    ]
                  : [
                      { id: 'newest', label: tr('Mpya Zaidi', 'Newest') },
                      { id: 'votes', label: tr('Pendwa Zaidi', 'Most Liked') },
                      { id: 'oldest', label: tr('Zilizotangulia', 'Earlier') },
                      { id: 'mixed', label: tr('Mchanganyiko', 'Mixed') },
                    ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeSort(opt.id as SortMode);
                    if (typeof window !== 'undefined') {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  className={`min-h-[36px] rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-3 ${
                    (effectiveCategory === 'Kijiweni' && sortMode === 'mixed' ? 'newest' : sortMode) === opt.id
                      ? 'bg-[#1D4E89] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Mobile Quick Filter Row */}
          {(visibleBoards.length > 1 || canSeeMpoll) && (
            <div className="mb-3 flex items-center gap-2 overflow-x-auto pb-1 lg:hidden">
              {visibleBoards.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleBoardSelect('all')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    activeTab === 'all' && effectiveCategory === 'all'
                      ? 'border-[#163A5F] bg-[#163A5F] text-white'
                      : effectiveCategory === 'Kijiweni'
                        ? 'border-[#CFD7E1] bg-[#F3F5F8] text-slate-700'
                        : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  <NavSectionIcon section="all" className="h-4 w-4 shrink-0" />
                  <span>
                    {tr('Zote', 'All')}
                  </span>
                </button>
              )}
              {visibleBoards.map((board) => {
                const unread = getBoardUnread(board.id);
                return (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => handleBoardSelect(board.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                      effectiveCategory === board.id
                        ? 'border-[#163A5F] bg-[#163A5F] text-white'
                        : effectiveCategory === 'Kijiweni'
                          ? 'border-[#CFD7E1] bg-[#F3F5F8] text-slate-700'
                          : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    <NavSectionIcon
                      section={getBoardIconSection(board.id)}
                      className="h-4 w-4 shrink-0"
                    />
                    <span>
                      {getBoardLabel(board.id)}
                    </span>
                    {unread > 0 && (
                      <span className="flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#E11D48] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </button>
                );
              })}
              {canSeeMpoll && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory('all');
                    onSelectTab('votes');
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    activeTab === 'votes'
                      ? 'border-[#163A5F] bg-[#163A5F] text-white'
                      : effectiveCategory === 'Kijiweni'
                        ? 'border-[#CFD7E1] bg-[#F3F5F8] text-slate-700'
                        : 'border-slate-300 bg-white text-slate-700'
                  }`}
                >
                  <NavSectionIcon section="votes" className="h-4 w-4 shrink-0" />
                  <span>Mpoll</span>
                  {(unreadCounts?.votes || 0) > 0 && (
                    <span className="flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#E11D48] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                      {(unreadCounts?.votes || 0) > 99 ? '99+' : unreadCounts?.votes}
                    </span>
                  )}
                </button>
              )}
            </div>
          )}

          {userUid && onlyMine && (
            <div
              className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                effectiveCategory === 'Kijiweni'
                  ? 'border-[#1D4E89]/35 bg-[#E6EEF7]'
                  : 'border-sky-200 bg-sky-50'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-[#163A5F]">
                <Sparkles className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                <span>
                  {tr(
                    `Unaona Post Zako Tu (${filteredTopics.length})`,
                    `Showing Your Own Posts Only (${filteredTopics.length})`
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleOnlyMine}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#1D4E89] bg-[#1D4E89] px-2.5 py-1 text-xs font-bold text-white transition-colors hover:bg-[#163A5F]"
              >
                <span>{tr('Onyesha Zote', 'Show All Posts')}</span>
              </button>
            </div>
          )}

          {userUid && myPrivatePostsCount > 0 && (
            <div className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
              effectiveCategory === 'Kijiweni'
                ? 'border-[#CFD7E1] bg-[#F3F5F8]'
                : 'border-slate-200 bg-white'
            }`}>
              <div className="flex items-center gap-2 text-slate-700">
                <EyeOff className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                <span>
                  {tr(
                    `Una machapisho ${myPrivatePostsCount} yaliyofungwa kwa akaunti yako pekee.`,
                    `You have ${myPrivatePostsCount} private post${myPrivatePostsCount === 1 ? '' : 's'} visible only in your account.`
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setOnlyPrivate((prev) => !prev)}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  onlyPrivate
                    ? 'border-[#0E2640] bg-[#0E2640] text-white'
                    : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <EyeOff className="h-3 w-3" aria-hidden="true" />
                <span>
                  {onlyPrivate
                    ? tr('Onyesha Zote', 'Show All')
                    : tr(`Zangu za Faragha (${myPrivatePostsCount})`, `Private (${myPrivatePostsCount})`)}
                </span>
              </button>
            </div>
          )}

          {/* Fursa Job Type Filter Bar */}
          {effectiveCategory === 'Fursa' && (
            <div
              role="group"
              aria-label={tr('Chuja aina ya fursa', 'Filter opportunity type')}
              className="mb-1 flex items-center gap-2 overflow-x-auto pb-1"
            >
              <button
                type="button"
                onClick={() => setSelectedJobType('all')}
                className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedJobType === 'all'
                    ? 'border-[#1D4E89] bg-sky-50 text-[#163A5F]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {tr('Aina Zote', 'All Types')}
              </button>
              {JOB_TYPES.map((jt) => (
                <button
                  key={jt}
                  type="button"
                  onClick={() => setSelectedJobType(jt)}
                  className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    selectedJobType === jt
                      ? 'border-[#1D4E89] bg-sky-50 text-[#163A5F]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {getJobTypeLabel(jt)}
                </button>
              ))}
            </div>
          )}
          </div>

          {/* Fursa Inline Composer — always inline inside the Fursa page, edge-to-edge */}
          {effectiveCategory === 'Fursa' && (
            <div
              ref={fursaComposerAnchorRef}
              className={`scroll-mt-[calc(var(--malosha-header-h,106px)+14px)] ${
                fursaInlineOpen ? 'border-b-4 border-[#E5E9EF]' : ''
              }`}
            >
              <FursaInlineComposer
                expanded={fursaInlineOpen}
                onExpandedChange={setFursaInlineOpen}
                userUid={userUid}
                userDisplayName={userDisplayName}
                userPhoto={userPhoto}
                isSuspended={isSuspended}
                onSignIn={onSignIn}
                onSubmitPost={onCreateFursaPost}
                onToast={onToast}
              />
            </div>
          )}

          {/* Feed Body — Facebook Full-Page Edge-to-Edge Stream (instant open on Kijiweni without skeleton/refreshing screens) */}
          {(filteredTopics.length === 0 &&
            effectiveCategory !== 'Kijiweni' &&
            loading &&
            !searchQuery.trim() &&
            !onlyMine &&
            !onlyPrivate) ? (
            <div className="divide-y divide-slate-200 border-b border-slate-200 bg-white">
              {[1, 2, 3, 4].map((idx) => (
                <div key={idx} className="space-y-3 p-4 animate-pulse sm:p-5">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-slate-200/80 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-1/3 rounded bg-slate-200/80" />
                      <div className="h-2.5 w-1/4 rounded bg-slate-100" />
                    </div>
                  </div>
                  <div className="h-4 w-5/6 rounded bg-slate-200/75" />
                  <div className="h-3.5 w-full rounded bg-slate-100" />
                  <div className="h-3.5 w-2/3 rounded bg-slate-100" />
                </div>
              ))}
            </div>
          ) : filteredTopics.length === 0 ? (
            <div className="border-b border-slate-200 bg-white px-5 py-12 text-center sm:py-14">
              <h2 className="font-display text-xl font-semibold text-slate-900">
                {tr('Hakuna machapisho yaliyopatikana', 'No posts found')}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
                {effectiveCategory === 'Kijiweni' && !searchQuery.trim() && !onlyMine && !onlyPrivate
                  ? tr(
                      'Hakuna machapisho kwenye sehemu hii kwa sasa. Gusa hapa chini kupakia machapisho mapya.',
                      'No posts in this view right now. Tap below to load fresh posts.'
                    )
                  : topics.length === 0
                  ? tr(
                      'Jukwaa bado halina machapisho yoyote. Anza kwa kuchapisha kwenye Kijiweni, Fursa, au Makala.',
                      'The forum has no posts yet. Start by posting in Kijiweni, Opportunities, or Articles.'
                    )
                  : tr(
                      'Jaribu kubadilisha maneno ya utafutaji au chagua sehemu nyingine.',
                      'Try changing your search terms or selecting another section.'
                    )}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                {effectiveCategory === 'Kijiweni' &&
                  onRefreshKijiweniNews &&
                  !searchQuery.trim() &&
                  !onlyMine &&
                  !onlyPrivate && (
                    <button
                      type="button"
                      disabled={refreshingKijiweniNews}
                      onClick={() => {
                        setSelectedNewsCategory('all');
                        void onRefreshKijiweniNews();
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0E2640] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1D4E89] disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-4 w-4 ${refreshingKijiweniNews ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{tr('Sasisha Habari', 'Refresh News')}</span>
                    </button>
                  )}
                {userUid ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (effectiveCategory === 'Kijiweni') {
                          setInlineComposerOpen(true);
                          window.setTimeout(() => {
                            inlineComposerAnchorRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }, 70);
                        } else if (effectiveCategory === 'Fursa') {
                          setFursaInlineOpen(true);
                          window.setTimeout(() => {
                            fursaComposerAnchorRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }, 70);
                        } else {
                          onOpenComposer();
                        }
                      }}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1D4E89] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#163A5F]"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>{composerButtonLabel}</span>
                    </button>
                    {topics.length === 0 && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={onSeedStarterTopics}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
                      >
                        <Sparkles className="h-4 w-4 text-[#D97706]" aria-hidden="true" />
                        <span>
                          {seeding
                            ? tr('Inapakia...', 'Loading...')
                            : tr('Pakia Maudhui ya Mfano', 'Load Sample Posts')}
                        </span>
                      </button>
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-slate-600">
                      {tr(
                        'Tengeneza akaunti (Google au Jisajili kawaida) ili kuchapisha mada au fursa mpya.',
                        'Create an account (Google or Register) to publish a new topic or opportunity.'
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => onSignIn('post')}
                      className="inline-flex min-h-[42px] items-center rounded-lg bg-[#1D4E89] px-4 py-2 text-xs font-semibold text-white hover:bg-[#163A5F]"
                    >
                      {tr('Jisajili / Ingia', 'Register / Sign In')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : effectiveCategory === 'Fursa' ? (
            /* ── FURSA: Full-Page Edge-to-Edge Youth Job & Opportunity Stream ──── */
            <div className="space-y-2 bg-[#E5E9EF] pb-4">
              {paginatedTopics.map((job) => (
                <FursaPostCard
                  key={job.id}
                  post={job}
                  userUid={userUid}
                  userDisplayName={userDisplayName}
                  userPhoto={userPhoto}
                  isAdmin={isAdmin}
                  isSuspended={isSuspended}
                  hasVoted={votedTopicIds.has(job.id)}
                  onToggleVote={onToggleVote}
                  onShareTopic={onShareTopic}
                  onOpenFullTopic={onOpenTopic}
                  onEditTopic={onEditTopic}
                  onTogglePin={onTogglePin}
                  onDeleteTopic={onDeleteTopic}
                  onOpenReport={onOpenReport}
                  onAuthorClick={onAuthorClick}
                  onSignIn={onSignIn}
                  onToast={onToast}
                  onRequestConfirm={onRequestConfirm}
                  businessAds={businessAds}
                  hideBusinessIcon={hideBusinessIcon}
                  hasUnseenBusinessAds={hasUnseenBusinessAds}
                  unseenBusinessAdsCount={unseenBusinessAdsCount}
                  onMarkBusinessAdsSeen={onMarkBusinessAdsSeen}
                />
              ))}
              {canAutoScrollMore && (
                <div ref={scrollSentinelRef} className="flex flex-col items-center gap-2 bg-white py-3.5 text-center border-y border-slate-200">
                  <span className="text-xs font-medium text-slate-400">
                    {loadingMoreCloudTopics
                      ? tr('Inapakia fursa kutoka wingu...', 'Loading from cloud...')
                      : tr('Inapakia kadri unavyoshuka...', 'Loading as you scroll...')}
                  </span>
                </div>
              )}
              {reachedGateCap && (
                <div className="flex justify-center bg-white py-3 border-y border-slate-200">
                  <button
                    type="button"
                    onClick={handleUnlockNextBatch}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-800 transition-colors hover:border-[#1D4E89] hover:text-[#1D4E89]"
                  >
                    <span>
                      {remainingTopicsCount > 0
                        ? tr(
                            `Onyesha machapisho zaidi (${remainingTopicsCount} yamesalia)`,
                            `Show more posts (${remainingTopicsCount} remaining)`
                          )
                        : tr('Onyesha machapisho zaidi', 'Show more posts')}
                    </span>
                  </button>
                </div>
              )}
            </div>
          ) : effectiveCategory === 'Kijiweni' ? (
            /* ── KIJIWENI: Studio-Configured Modern Feed ────────── */
            <div
              className={`w-full min-w-0 max-w-full ${kijiweniFeedClasses.feedBgClass} ${kijiweniFeedClasses.outerMarginClass} ${kijiweniFeedClasses.gapClass} py-2 pb-4`}
            >
              {activeNewBatchSet && (
                <div className="mb-2 flex items-center justify-between gap-2 border-y border-[#1D9BF0]/25 bg-[#1D9BF0]/10 px-4 py-2.5 text-xs font-bold text-[#0E2640]">
                  <span>
                    {tr(
                      `Unaona machapisho ${filteredTopics.length} mapya uliyoyafungua`,
                      `Viewing ${filteredTopics.length} newly arrived posts`
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearNewBatchFocus}
                    className="inline-flex min-h-[34px] shrink-0 items-center rounded-lg bg-[#1D9BF0] px-3 py-1 text-[11.5px] font-bold text-white transition-colors hover:bg-[#1A8CD8]"
                  >
                    {tr('Onyesha yote', 'Show all posts')}
                  </button>
                </div>
              )}
              {(() => {
                let remainingEagerBudget = 100;
                return paginatedTopics.map((post, idx) => {
                  const postPhotoCount =
                    Array.isArray(post.images) && post.images.length > 0
                      ? post.images.length
                      : post.coverImage
                        ? 1
                        : 0;
                  const eagerImageCount = Math.min(postPhotoCount, remainingEagerBudget);
                  remainingEagerBudget = Math.max(0, remainingEagerBudget - postPhotoCount);
                  return (
                    <KijiweniPostCard
                      key={post.id}
                      post={post}
                      userUid={userUid}
                      userDisplayName={userDisplayName}
                      userPhoto={userPhoto}
                      isAdmin={isAdmin}
                      isSuspended={isSuspended}
                      priorityLoad={idx === 0}
                      eagerImageCount={eagerImageCount}
                      hasVoted={votedTopicIds.has(post.id)}
                      onToggleVote={onToggleVote}
                      onShareTopic={onShareTopic}
                      onOpenFullTopic={onOpenTopic}
                      onEditTopic={onEditTopic}
                      onTogglePrivate={onTogglePrivate}
                      onToggleLock={onToggleLock}
                      onTogglePin={onTogglePin}
                      onDeleteTopic={onDeleteTopic}
                      onOpenReport={onOpenReport}
                      onAuthorClick={onAuthorClick}
                      onSignIn={onSignIn}
                      onToast={onToast}
                      onRequestConfirm={onRequestConfirm}
                      businessAds={businessAds}
                      hideBusinessIcon={hideBusinessIcon}
                      hasUnseenBusinessAds={hasUnseenBusinessAds}
                      unseenBusinessAdsCount={unseenBusinessAdsCount}
                      onMarkBusinessAdsSeen={onMarkBusinessAdsSeen}
                      appearance={activeAppearance}
                      onNewsCategoryClick={(cat) => {
                        setSelectedNewsCategory(cat);
                        if (typeof window !== 'undefined') {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      onSendToPosterStudio={onSendToPosterStudio}
                      onHideAiPostForUser={onHideAiPostForUser}
                      onReplyCountSync={onTopicReplyCountSync}
                    />
                  );
                });
              })()}
              {canAutoScrollMore && (
                <div ref={scrollSentinelRef} className="flex flex-col items-center gap-2 bg-white py-3.5 text-center border-y border-[#D5DCE4]">
                  <span className="text-xs font-medium text-slate-400">
                    {loadingMoreCloudTopics
                      ? tr('Inapakia machapisho kutoka wingu...', 'Loading posts from cloud...')
                      : tr('Inapakia machapisho kadri unavyoshuka...', 'Loading posts as you scroll...')}
                  </span>
                </div>
              )}
              {reachedGateCap && (
                <div className="flex justify-center bg-white py-3 border-y border-[#D5DCE4]">
                  <button
                    type="button"
                    onClick={handleUnlockNextBatch}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#CFD7E1] bg-[#F3F5F8] px-5 py-2.5 text-xs font-bold text-[#0F1419] transition-colors hover:border-[#1D4E89] hover:text-[#1D4E89]"
                  >
                    <span>
                      {remainingTopicsCount > 0
                        ? tr(
                            `Onyesha machapisho zaidi (${remainingTopicsCount} yamesalia)`,
                            `Show more posts (${remainingTopicsCount} remaining)`
                          )
                        : tr('Onyesha machapisho zaidi', 'Show more posts')}
                    </span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* ── MADA ZOTE: Full-Width Seamless Thread List ─────────────────── */
            <div className="overflow-hidden border-b border-slate-200 bg-white">
              {/* Desktop Column Header Strip */}
              <div className="hidden md:flex items-center justify-between bg-[#1D4E89] px-5 py-2.5 text-xs font-semibold text-white">
                <span className="flex-1">{tr('Mada na Muanzishaji', 'Topic & Author')}</span>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="w-16 text-right">{tr('Maoni', 'Replies')}</span>
                  <span className="w-20 text-right">{tr('Penda', 'Likes')}</span>
                  <span className="w-16 text-center">{tr('Shiriki', 'Share')}</span>
                  <span className="w-24 text-right">{tr('Mwisho', 'Last')}</span>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {paginatedTopics.map((topic) => {
                  const voted = votedTopicIds.has(topic.id);
                  const boardLabel = normalizeBoardCategory(topic.category);
                  const plainExcerpt = stripMarkdownPreview(topic.body);

                  return (
                    <article
                      key={topic.id}
                      className={`p-4 transition-colors hover:bg-slate-50 md:flex md:items-center md:justify-between md:gap-3 md:px-5 md:py-3.5 ${
                        topic.isPinned ? 'bg-amber-50/35' : ''
                      }`}
                    >
                      {/* Mobile Top Author Row */}
                      <div className="mb-2 flex items-start justify-between gap-2 text-xs text-slate-500 md:hidden">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              onAuthorClick?.({
                                uid: topic.authorId,
                                displayName: topic.authorName,
                                photoURL: topic.authorPhoto,
                              })
                            }
                            className="inline-flex max-w-full items-center gap-1.5 overflow-x-auto hover:underline [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                          >
                            <Avatar
                              name={topic.authorName}
                              photoURL={topic.authorPhoto}
                              uid={topic.authorId}
                              size="sm"
                            />
                            <span className="whitespace-nowrap font-semibold text-slate-800 hover:text-[#1D4E89]">
                              <AuthorName uid={topic.authorId} fallback={topic.authorName} />
                            </span>
                            <span className="inline-flex shrink-0 items-center">
                              <AuthorVerificationBadge uid={topic.authorId} size="xs" />
                            </span>
                          </button>
                          <div className="mt-0.5 pl-8 text-[11px] text-slate-500">
                            {formatTime(topic.lastActivityAt || topic.createdAt)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleBoardSelect(boardLabel)}
                          className={`shrink-0 pt-0.5 font-semibold ${
                            boardLabel === 'Makala' ? 'text-[#B80000]' : 'text-[#1D4E89]'
                          }`}
                        >
                          {getBoardLabel(boardLabel)}
                        </button>
                      </div>

                      {/* Desktop Left Avatar + Thread Info */}
                      <div className="flex min-w-0 flex-1 items-start gap-3.5">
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
                          className="hidden pt-0.5 md:block shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4E89]"
                        >
                          <Avatar
                            name={topic.authorName}
                            photoURL={topic.authorPhoto}
                            uid={topic.authorId}
                            size="md"
                          />
                        </button>

                        <div className="min-w-0 flex-1">
                          {(topic.isPinned ||
                            topic.status === 'locked' ||
                            topic.status === 'private' ||
                            topic.acceptedReplyId) && (
                            <div className="mb-1 flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                              {topic.isPinned && (
                                <span className="inline-flex items-center gap-1 text-[#B45309]">
                                  <Pin className="h-3 w-3" aria-hidden="true" />
                                  <span>{tr('Mada Maalum', 'Pinned')}</span>
                                </span>
                              )}
                              {topic.acceptedReplyId && (
                                <span className="inline-flex items-center gap-1 text-emerald-800">
                                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                                  <span>{tr('Imepata Jibu', 'Answered')}</span>
                                </span>
                              )}
                              {topic.status === 'locked' && (
                                <span className="inline-flex items-center gap-1 text-slate-600">
                                  <Lock className="h-3 w-3" aria-hidden="true" />
                                  <span>{tr('Imefungwa', 'Locked')}</span>
                                </span>
                              )}
                              {topic.status === 'private' && (
                                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-slate-700">
                                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                                  <span>{tr('Akaunti Yako Tu', 'Only Me')}</span>
                                </span>
                              )}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => onOpenTopic(topic.id)}
                            className="block w-full text-left font-sans text-[15px] font-semibold leading-snug text-[#163A5F] transition-colors hover:text-[#1D4E89] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4E89]"
                          >
                            {topic.title.trim() ||
                              plainExcerpt.slice(0, 80) ||
                              tr('Chapisho la picha Kijiweni', 'Kijiweni photo post')}
                          </button>

                          {topic.title.trim() && plainExcerpt ? (
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 md:hidden">
                              {plainExcerpt}
                            </p>
                          ) : null}

                          {/* Desktop Unboxed Inline Metadata */}
                          <div className="mt-1 hidden flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 md:flex">
                            <button
                              type="button"
                              onClick={() =>
                                onAuthorClick?.({
                                  uid: topic.authorId,
                                  displayName: topic.authorName,
                                  photoURL: topic.authorPhoto,
                                })
                              }
                              className="inline-flex flex-nowrap items-center gap-1 font-medium text-slate-700 hover:text-[#1D4E89] hover:underline"
                            >
                              <span className="whitespace-nowrap">
                                <AuthorName uid={topic.authorId} fallback={topic.authorName} />
                              </span>
                              <AuthorVerificationBadge uid={topic.authorId} size="xs" />
                            </button>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => handleBoardSelect(boardLabel)}
                              className={`font-medium hover:underline ${
                                boardLabel === 'Makala' ? 'text-[#B80000]' : 'text-[#1D4E89]'
                              }`}
                            >
                              {getBoardLabel(boardLabel)}
                            </button>
                            {boardLabel === 'Fursa' && topic.company && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-medium text-slate-700">{topic.company}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{formatTime(topic.createdAt)}</span>
                            {topic.tags.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-400">
                                  {topic.tags.map((t) => `#${t}`).join(' ')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Mobile Bottom Action Bar & Desktop Tabular Columns */}
                      <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5 text-xs md:mt-0 md:justify-end md:gap-4 md:border-t-0 md:pt-0 shrink-0">
                        <div className="flex items-center gap-2 md:gap-4">
                          <div className="md:order-2 md:w-20 md:text-right">
                            <button
                              type="button"
                              onClick={() => onToggleVote(topic)}
                              aria-pressed={voted}
                              aria-label={tr(`Penda ${topic.title}`, `Like ${topic.title}`)}
                              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors md:min-h-0 md:rounded-md md:px-2 ${
                                voted
                                  ? 'border-rose-300 bg-rose-50 text-rose-700'
                                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                              }`}
                            >
                              <Heart
                                className={`h-4 w-4 md:h-3.5 md:w-3.5 ${
                                  voted ? 'fill-rose-600 text-rose-600' : ''
                                }`}
                                aria-hidden="true"
                              />
                              <span>{topic.upvotesCount}</span>
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenTopic(topic.id)}
                            aria-label={tr(`Maoni (${topic.repliesCount})`, `Comments (${topic.repliesCount})`)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-2 font-mono tabular-nums text-slate-600 hover:text-slate-900 md:order-1 md:min-h-0 md:w-16 md:justify-end md:px-0"
                          >
                            <MessageCircle
                              className="h-4 w-4 text-slate-400 md:h-3.5 md:w-3.5"
                              aria-hidden="true"
                            />
                            <span className="font-semibold text-slate-800">{topic.repliesCount}</span>
                            <span className="font-sans text-slate-500 md:hidden">
                              {tr('Maoni', 'Replies')}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onShareTopic(topic)}
                            aria-label={tr(
                              `Shiriki ${topic.title} (${topic.sharesCount ?? 0})`,
                              `Share ${topic.title} (${topic.sharesCount ?? 0})`
                            )}
                            className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-slate-600 hover:bg-slate-50 hover:text-slate-900 md:order-3 md:min-h-0 md:w-16 md:border-0 md:bg-transparent md:px-1"
                          >
                            <Share2 className="h-4 w-4 md:h-3.5 md:w-3.5" aria-hidden="true" />
                            <span className="font-mono font-semibold text-slate-800 tabular-nums">
                              {topic.sharesCount ?? 0}
                            </span>
                            <span className="font-sans md:hidden">{tr('Shiriki', 'Share')}</span>
                          </button>
                        </div>

                        <div className="hidden text-right text-[11px] text-slate-500 md:block md:w-24">
                          {formatTime(topic.lastActivityAt || topic.createdAt)}
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenTopic(topic.id)}
                          className={
                            boardLabel === 'Makala'
                              ? 'bbc-read-more-btn inline-flex min-h-[38px] items-center gap-1 px-3 py-1.5 text-[11px] font-extrabold tracking-wide uppercase whitespace-nowrap shrink-0 md:hidden'
                              : 'inline-flex min-h-[38px] items-center gap-1 text-xs font-semibold text-[#1D4E89] md:hidden'
                          }
                        >
                          <span>
                            {boardLabel === 'Makala'
                              ? tr('Soma Zaidi', 'Read More')
                              : tr('Fungua', 'Open')}
                          </span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
              {canAutoScrollMore && (
                <div ref={scrollSentinelRef} className="border-t border-slate-200 bg-slate-50/70 p-3 text-center">
                  <span className="text-xs font-medium text-slate-400">
                    {loadingMoreCloudTopics
                      ? tr('Inapakia mada kutoka wingu...', 'Loading topics from cloud...')
                      : tr('Inapakia kadri unavyoshuka...', 'Loading as you scroll...')}
                  </span>
                </div>
              )}
              {reachedGateCap && (
                <div className="border-t border-slate-200 bg-slate-50/70 p-3 text-center">
                  <button
                    type="button"
                    onClick={handleUnlockNextBatch}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2 text-xs font-bold text-[#163A5F] transition-colors hover:border-[#1D4E89] hover:bg-sky-50/50"
                  >
                    <span>
                      {remainingTopicsCount > 0
                        ? tr(
                            `Onyesha machapisho zaidi (${remainingTopicsCount} yamesalia)`,
                            `Show more posts (${remainingTopicsCount} remaining)`
                          )
                        : tr('Onyesha machapisho zaidi', 'Show more posts')}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar (Desktop Only — Flush Right Panel, No Floating Cards) */}
        <aside className="hidden w-72 shrink-0 border-l border-slate-200 bg-white lg:block xl:w-80">
          <div className="border-b border-slate-200">
            <div className="bg-[#163A5F] px-4 py-2.5 text-white">
              <h3 className="text-xs font-semibold tracking-wide uppercase">
                {tr('Vipengele vya Jukwaa', 'Forum Sections')}
              </h3>
            </div>
            <div className="divide-y divide-slate-100 p-2">
              {visibleBoards.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleBoardSelect('all')}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-xs transition-colors ${
                    activeTab === 'all' && effectiveCategory === 'all'
                      ? 'bg-sky-50 font-semibold text-[#163A5F]'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <NavSectionIcon section="all" className="h-4 w-4 shrink-0" />
                    <span>{tr('Mada Zote', 'All Topics')}</span>
                  </span>
                </button>
              )}
              {visibleBoards.map((board) => {
                const active = effectiveCategory === board.id;
                const unread = getBoardUnread(board.id);
                return (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => handleBoardSelect(board.id)}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? 'bg-sky-50 font-semibold text-[#163A5F]'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2 pr-2">
                      <NavSectionIcon
                        section={getBoardIconSection(board.id)}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="truncate">{getBoardLabel(board.id)}</span>
                    </span>
                    {unread > 0 && (
                      <span className="flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#E11D48] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    )}
                  </button>
                );
              })}
              {canSeeMpoll && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory('all');
                    onSelectTab('votes');
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-xs transition-colors ${
                    activeTab === 'votes'
                      ? 'bg-sky-50 font-semibold text-[#163A5F]'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <NavSectionIcon section="votes" className="h-4 w-4 shrink-0" />
                    <span>Mpoll</span>
                  </span>
                  {(unreadCounts?.votes || 0) > 0 && (
                    <span className="flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#E11D48] px-1 text-[10px] font-bold leading-none text-white tabular-nums">
                      {(unreadCounts?.votes || 0) > 99 ? '99+' : unreadCounts?.votes}
                    </span>
                  )}
                </button>
              )}
            </div>

            {userUid && (
              <div className="border-t border-slate-200 p-3">
                <button
                  type="button"
                  onClick={onToggleOnlyMine}
                  className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
                    onlyMine
                      ? 'border-[#1D4E89] bg-sky-50 text-[#163A5F]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{tr('Mada Zangu Pekee', 'My Posts Only')}</span>
                  <span>{onlyMine ? tr('Washa', 'On') : tr('Zima', 'Off')}</span>
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
