import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Code2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Flag,
  FlaskConical,
  Globe,
  GraduationCap,
  Heart,
  Landmark,
  LayoutTemplate,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  MoreVertical,
  Newspaper,
  Pin,
  PinOff,
  Share2,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  Trophy,
  Unlock,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  AuthPromptReason,
  BusinessAd,
  KijiweniAppearanceSettings,
  Topic,
  TopicReference,
  formatMemberCode,
  getDisplayTopicTags,
  isPosterCardTopic,
} from '../types';
import {
  hasValidNewsImageUrl,
  isLikelyEnglishNewsItem,
  translateNewsItemToSwahili,
} from '../services/maloshaAiService';
import { useLanguage } from '../context/LanguageContext';
import { useUserPresence } from '../context/UserPresenceContext';
import { buildKijiweniExcerpt, hasScholarlyFormatting } from '../utils/editorialFormatter';
import {
  DEFAULT_KIJIWENI_APPEARANCE,
  getKijiweniCardChromeClasses,
} from '../utils/kijiweniAppearance';
import { auth } from '../firebase';
import { toggleFollowUser } from '../services/forumService';
import {
  CachedSwahiliNewsTranslation,
  buildNewsSourceVirtualUid,
  isFollowingMemberUid,
  isFollowingNewsSource,
  readCachedKijiweniNewsTranslation,
  recordKijiweniEngagement,
  resolveTopicNewsCategory,
  setFollowingMemberUid,
  subscribeKijiweniPrefsChange,
  toggleFollowedNewsSource,
  writeCachedKijiweniNewsTranslation,
} from '../utils/kijiweniNewsPrefs';
import {
  getUserFontOptionMeta,
  useKijiweniUserTypography,
} from '../utils/kijiweniUserTypography';
import { isAiKijiweniPost } from '../utils/kijiweniStudioBridge';
import { AuthorName, Avatar, OnlineStatusPill } from './Avatar';
import { RichText } from './RichText';
import { FacebookCommentsThread } from './FacebookCommentsThread';
import { AuthorVerificationBadge, VerificationBadge } from './VerificationBadge';
import { OrderedPhotoAlbum } from './OrderedPhotoAlbum';
import { InlineBusinessShowcase } from './InlineBusinessShowcase';

interface KijiweniPostCardProps {
  post: Topic;
  userUid: string | null;
  userDisplayName: string;
  userPhoto: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  priorityLoad?: boolean;
  eagerImageCount?: number;
  hasVoted: boolean;
  onToggleVote: (topic: Topic) => void;
  onShareTopic: (topic: Topic) => void;
  onOpenFullTopic: (topicId: string) => void;
  onEditTopic: (topic: Topic) => void;
  onTogglePrivate?: (topic: Topic) => void;
  onToggleLock?: (topic: Topic) => void;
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
  businessAds?: BusinessAd[];
  hideBusinessIcon?: boolean;
  hasUnseenBusinessAds?: boolean;
  unseenBusinessAdsCount?: number;
  onMarkBusinessAdsSeen?: () => void;
  onPostSeenInViewport?: (postId: string) => void;
  appearance?: KijiweniAppearanceSettings;
  onNewsCategoryClick?: (category: string) => void;
  onSendToPosterStudio?: (topic: Topic) => void;
  onHideAiPostForUser?: (topic: Topic) => void;
  onReplyCountSync?: (topicId: string, repliesCount: number) => void;
  onPostImagesFailed?: (postId: string) => void;
}

function getNewsCategoryVisual(category: string) {
  switch (category) {
    case 'Tanzania':
      return {
        Icon: MapPin,
        badgeClass: 'border-emerald-200 bg-emerald-50 text-[#075E54]',
      };
    case 'Magazeti':
      return {
        Icon: Newspaper,
        badgeClass: 'border-slate-300 bg-slate-100 text-slate-900',
      };
    case 'Motivation':
      return {
        Icon: Flame,
        badgeClass: 'border-amber-300 bg-amber-50 text-[#9A3412]',
      };
    case 'Elimu TZ':
      return {
        Icon: GraduationCap,
        badgeClass: 'border-indigo-200 bg-indigo-50 text-[#3730A3]',
      };
    case 'Teknolojia':
      return {
        Icon: Code2,
        badgeClass: 'border-cyan-200 bg-cyan-50 text-[#0E7490]',
      };
    case 'Siasa':
      return {
        Icon: Landmark,
        badgeClass: 'border-rose-200 bg-rose-50 text-[#9F1239]',
      };
    case 'Uchumi':
      return {
        Icon: TrendingUp,
        badgeClass: 'border-amber-200 bg-amber-50 text-[#92400E]',
      };
    case 'Money Psychology':
      return {
        Icon: Wallet,
        badgeClass: 'border-purple-200 bg-purple-50 text-[#6B21A8]',
      };
    case 'Michezo':
      return {
        Icon: Trophy,
        badgeClass: 'border-orange-200 bg-orange-50 text-[#B45309]',
      };
    case 'Ugunduzi':
      return {
        Icon: FlaskConical,
        badgeClass: 'border-violet-200 bg-violet-50 text-[#6D28D9]',
      };
    case 'Jamii':
      return {
        Icon: Sparkles,
        badgeClass: 'border-teal-200 bg-teal-50 text-[#0F766E]',
      };
    case 'Dunia':
    default:
      return {
        Icon: Globe,
        badgeClass: 'border-sky-200 bg-sky-50 text-[#0E2640]',
      };
  }
}

function extractFallbackReferences(post: Topic): TopicReference[] {
  if (Array.isArray(post.references) && post.references.length > 0) {
    return post.references.filter((r) => r && r.url && /^https?:\/\//i.test(r.url));
  }
  if (!post.isAiNews && !post.newsSource) return [];
  const urls = (post.body || '').match(/https?:\/\/[^\s)>\]]+/gi) || [];
  const seen = new Set<string>();
  const refs: TopicReference[] = [];
  for (const raw of urls) {
    const clean = raw.replace(/[.,;!?]+$/, '');
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    let label = post.newsSource || '';
    if (!label) {
      try {
        label = new URL(clean).hostname.replace(/^www\./, '');
      } catch {
        label = 'Chanzo';
      }
    }
    refs.push({ label, url: clean });
    if (refs.length >= 4) break;
  }
  return refs;
}

const SW_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mac',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatNewsBriefTimestamp(
  createdAt: Topic['createdAt'],
  newsPublishedAtMs?: number,
  isSw = true
): string {
  const ms =
    typeof newsPublishedAtMs === 'number' && newsPublishedAtMs > 0
      ? newsPublishedAtMs
      : createdAt
        ? createdAt.toMillis()
        : Date.now();
  const eatOffsetMs = 3 * 60 * 60 * 1000;
  const d = new Date(ms + eatOffsetMs);
  const now = new Date(Date.now() + eatOffsetMs);

  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  const timePart = `${hh}:${mm}`;

  const dDay = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const todayDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.round((todayDay - dDay) / 86400000);

  if (diffDays === 0) {
    return `${isSw ? 'Leo' : 'Today'} · ${timePart}`;
  }
  if (diffDays === 1) {
    return `${isSw ? 'Jana' : 'Yesterday'} · ${timePart}`;
  }
  const monthLabel = SW_MONTHS_SHORT[d.getUTCMonth()] || 'Des';
  return `${d.getUTCDate()} ${monthLabel} ${d.getUTCFullYear()}, ${timePart}`;
}

function stripTrailingSourceLineForCard(body: string): string {
  if (!body) return '';
  return body
    .replace(/\n{1,2}(?:Chanzo(?:\s*&\s*Rejea)?|Source)\s*:[^\n]*https?:\/\/[^\n]+\s*$/i, '')
    .trim();
}

export const KijiweniPostCard: React.FC<KijiweniPostCardProps> = ({
  post,
  userUid,
  userDisplayName,
  userPhoto,
  isAdmin,
  isSuspended = false,
  priorityLoad = false,
  eagerImageCount,
  hasVoted,
  onToggleVote,
  onShareTopic,
  onOpenFullTopic,
  onEditTopic,
  onTogglePrivate,
  onToggleLock,
  onTogglePin,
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
  onPostSeenInViewport,
  appearance,
  onNewsCategoryClick,
  onSendToPosterStudio,
  onHideAiPostForUser,
  onReplyCountSync,
  onPostImagesFailed,
}) => {
  const activeAppearance = appearance || DEFAULT_KIJIWENI_APPEARANCE;
  const { tr, formatTime, getBoardLabel, lang } = useLanguage();
  const { getTopicCommentTypingUsers } = useUserPresence();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [autoFocusComment, setAutoFocusComment] = useState(false);
  const [liveRepliesCount, setLiveRepliesCount] = useState<number | null>(null);
  const [expandedText, setExpandedText] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [businessShowcaseOpen, setBusinessShowcaseOpen] = useState(false);
  const [translatingNews, setTranslatingNews] = useState(false);
  const [savedTranslation, setSavedTranslation] = useState<CachedSwahiliNewsTranslation | null>(
    () => readCachedKijiweniNewsTranslation(userUid, post.id)
  );
  const [showingOriginalEn, setShowingOriginalEn] = useState(false);
  const [allImagesFailed, setAllImagesFailed] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const cardArticleRef = useRef<HTMLElement>(null);
  const localViewTrackedRef = useRef(false);
  const typingUsers = getTopicCommentTypingUsers(post.id);

  useEffect(() => {
    setAllImagesFailed(false);
  }, [post.id, post.coverImage]);

  useEffect(() => {
    setLiveRepliesCount(null);
  }, [post.id]);

  const displayUpvotesCount = Math.max(post.upvotesCount || 0, hasVoted ? 1 : 0);
  const displayRepliesCount =
    liveRepliesCount !== null
      ? Math.max(post.repliesCount || 0, liveRepliesCount)
      : post.repliesCount || 0;
  const displaySharesCount = post.sharesCount ?? 0;

  const isLiveSyndicatedPost = post.id.startsWith('live_news_');
  const isNewsPost = Boolean(post.isAiNews || post.newsSource || post.newsCategory);
  const newsPublisherName = (post.newsSource || post.authorName || 'Malosha Wire').trim();
  const isVirtualNewsAuthor = post.authorId === 'malosha_live_wire' || isLiveSyndicatedPost;
  const newsPublisherUid = isVirtualNewsAuthor
    ? buildNewsSourceVirtualUid(newsPublisherName)
    : post.authorId;
  const userTypography = useKijiweniUserTypography(userUid);
  const userTitleFontMeta = getUserFontOptionMeta(userTypography.titleFont);
  const userBodyFontMeta = getUserFontOptionMeta(userTypography.bodyFont);
  const resolvedNewsCategory = useMemo(() => resolveTopicNewsCategory(post), [post]);
  const [followingSource, setFollowingSource] = useState<boolean>(() =>
    isFollowingNewsSource(userUid, newsPublisherName)
  );
  const [followingMember, setFollowingMember] = useState<boolean>(() =>
    isFollowingMemberUid(userUid, post.authorId)
  );
  const [followMemberBusy, setFollowMemberBusy] = useState(false);
  useEffect(() => {
    setFollowingSource(isFollowingNewsSource(userUid, newsPublisherName));
    setFollowingMember(isFollowingMemberUid(userUid, post.authorId));
    return subscribeKijiweniPrefsChange(() => {
      setFollowingSource(isFollowingNewsSource(userUid, newsPublisherName));
      setFollowingMember(isFollowingMemberUid(userUid, post.authorId));
    });
  }, [userUid, newsPublisherName, post.authorId]);
  const handleToggleFollowNewsSource = () => {
    const next = toggleFollowedNewsSource(
      userUid,
      newsPublisherName,
      resolvedNewsCategory || undefined
    );
    setFollowingSource(next);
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
  };
  const handleFollowMemberFromCard = async () => {
    if (followMemberBusy || followingMember || !post.authorId || post.authorId === userUid) return;
    if (!userUid || !auth.currentUser) {
      onSignIn();
      return;
    }
    setFollowMemberBusy(true);
    setFollowingMember(true);
    setFollowingMemberUid(userUid, post.authorId, true);
    try {
      const next = await toggleFollowUser(
        post.authorId,
        auth.currentUser,
        userDisplayName,
        userPhoto,
        false
      );
      setFollowingMember(next);
      setFollowingMemberUid(userUid, post.authorId, next);
      onToast(
        tr(
          `Unamfuata ${post.authorName}. Ukitaka kuacha, fungua akaunti yake.`,
          `Following ${post.authorName}. Open their profile anytime to unfollow.`
        )
      );
    } catch {
      setFollowingMember(false);
      setFollowingMemberUid(userUid, post.authorId, false);
    } finally {
      setFollowMemberBusy(false);
    }
  };
  const newsReferences = useMemo(() => extractFallbackReferences(post), [post]);
  const isFreshNewsPost = useMemo(() => {
    if (!isNewsPost) return false;
    const ms =
      typeof post.newsPublishedAtMs === 'number' && post.newsPublishedAtMs > 0
        ? post.newsPublishedAtMs
        : post.createdAt
          ? post.createdAt.toMillis()
          : 0;
    return ms > 0 && Date.now() - ms <= 3 * 60 * 60 * 1000;
  }, [isNewsPost, post.newsPublishedAtMs, post.createdAt]);

  const activeBusinessAds = useMemo(
    () => businessAds.filter((ad) => ad.isActive),
    [businessAds]
  );
  const showBusinessIcon = !hideBusinessIcon;

  useEffect(() => {
    setBusinessShowcaseOpen(false);
    setShowingOriginalEn(false);
    localViewTrackedRef.current = false;
    setSavedTranslation(readCachedKijiweniNewsTranslation(userUid, post.id));
  }, [post.id, userUid]);

  // 100% local engagement tracking on scroll — zero Firestore writes/reads while browsing feed
  const recordPostView = React.useCallback(() => {
    onPostSeenInViewport?.(post.id);
    if (!localViewTrackedRef.current) {
      localViewTrackedRef.current = true;
      recordKijiweniEngagement(userUid, post, 'view');
    }
  }, [post, userUid, onPostSeenInViewport]);

  // Record Kijiweni post view once per account after visible for ~650ms (count only, no names)
  useEffect(() => {
    const el = cardArticleRef.current;
    if (!el) return;
    let dwellTimer: number | null = null;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const isEnoughVisible =
          Boolean(entry?.isIntersecting) &&
          (entry.intersectionRatio >= 0.15 || (entry.intersectionRect?.height || 0) >= 120);
        if (isEnoughVisible) {
          if (dwellTimer === null) {
            dwellTimer = window.setTimeout(() => {
              dwellTimer = null;
              recordPostView();
            }, 650);
          }
        } else if (dwellTimer !== null) {
          window.clearTimeout(dwellTimer);
          dwellTimer = null;
        }
      },
      { threshold: [0, 0.1, 0.25, 0.45] }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (dwellTimer !== null) window.clearTimeout(dwellTimer);
    };
  }, [post.id, recordPostView]);

  const displayViews = Math.max(0, Number(post.viewsCount || 0));

  // Close three dots menu on click outside
  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [menuOpen]);

  const isScholarlyPost = useMemo(
    () => hasScholarlyFormatting(post.body, post.bodyFontStyle),
    [post.body, post.bodyFontStyle]
  );
  const isGlobalScholarly = activeAppearance.scholarlyEditorialMode !== false;
  const effectiveScholarly = isScholarlyPost || isGlobalScholarly;
  const typographyScale = activeAppearance.postTypographyScale || 'scholarly';
  const excerptLimits = useMemo(() => {
    if (isNewsPost) {
      return {
        maxChars: 440,
        maxLines: 6,
      };
    }
    if (activeAppearance.postDensity === 'compact') {
      return {
        maxChars: isScholarlyPost ? 150 : 95,
        maxLines: isScholarlyPost ? 3 : 2,
      };
    }
    if (activeAppearance.postDensity === 'spacious') {
      return {
        maxChars: isScholarlyPost ? 280 : 210,
        maxLines: isScholarlyPost ? 4 : 3,
      };
    }
    return {
      maxChars: isScholarlyPost ? 200 : 140,
      maxLines: isScholarlyPost ? 3 : 2,
    };
  }, [activeAppearance.postDensity, isScholarlyPost, isNewsPost]);

  const postBodyIsEnglish = useMemo(
    () =>
      Boolean(
        isNewsPost &&
          isLikelyEnglishNewsItem({
            id: post.id,
            title: post.title,
            summary: post.body,
            link: '',
            source: post.newsSource || '',
            publishedAt: '',
            category: 'world',
          })
      ),
    [isNewsPost, post.id, post.title, post.body, post.newsSource]
  );

  const hasStoredOriginalEn = Boolean(
    isNewsPost &&
      !postBodyIsEnglish &&
      ((post.newsOriginalTitle && post.newsOriginalTitle.trim()) ||
        (post.newsOriginalBody && post.newsOriginalBody.trim()))
  );
  const postLooksEnglish = postBodyIsEnglish;

  // Note: newest English news items are already pre-translated inside aiAutoPublishService.ts.
  // Avoid firing one HTTP translation call per mounted card on scroll (prevents mobile overheating).

  const showingSw = hasStoredOriginalEn
    ? !showingOriginalEn
    : Boolean(savedTranslation?.showingSw && savedTranslation.summary);

  const activeTitle = hasStoredOriginalEn
    ? showingOriginalEn
      ? post.newsOriginalTitle || post.title
      : post.title
    : showingSw && savedTranslation?.title
      ? savedTranslation.title
      : post.title;

  const activeBody = hasStoredOriginalEn
    ? showingOriginalEn
      ? post.newsOriginalBody || post.body
      : post.body
    : showingSw && savedTranslation?.summary
      ? savedTranslation.summary
      : post.body;

  const canTranslateNews = Boolean(
    isNewsPost && (hasStoredOriginalEn || savedTranslation || postLooksEnglish)
  );

  const handleToggleTranslatePost = async () => {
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
      writeCachedKijiweniNewsTranslation(userUid, post.id, toggled);
      return;
    }
    if (translatingNews) return;
    setTranslatingNews(true);
    try {
      const translated = await translateNewsItemToSwahili({
        title: post.title,
        summary: post.body,
      });
      const entry: CachedSwahiliNewsTranslation = {
        title: translated.title || post.title,
        summary: translated.summary || post.body,
        showingSw: true,
        translatedAt: Date.now(),
      };
      setSavedTranslation(entry);
      writeCachedKijiweniNewsTranslation(userUid, post.id, entry);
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

  const cleanNewsProseBody = useMemo(
    () => (isNewsPost ? stripTrailingSourceLineForCard(activeBody) : activeBody),
    [isNewsPost, activeBody]
  );

  const excerpt = useMemo(
    () =>
      buildKijiweniExcerpt(
        cleanNewsProseBody,
        isNewsPost ? 720 : excerptLimits.maxChars,
        isNewsPost ? 12 : excerptLimits.maxLines
      ),
    [cleanNewsProseBody, isNewsPost, excerptLimits.maxChars, excerptLimits.maxLines]
  );
  const displayedBody =
    excerpt.isTruncated && !expandedText ? excerpt.previewText : cleanNewsProseBody;
  const readingMinutes = Math.max(1, Math.ceil(excerpt.visibleLength / 900));

  const isAuthor = !isLiveSyndicatedPost && userUid !== null && post.authorId === userUid;
  const canManage = !isLiveSyndicatedPost && (isAuthor || isAdmin);
  const isAiPost = isAiKijiweniPost(post);
  const postWithResolvedTitle = useMemo(
    () => (activeTitle && activeTitle !== post.title ? { ...post, title: activeTitle } : post),
    [activeTitle, post]
  );
  const isPrivate = post.status === 'private';
  const canTogglePin =
    !isLiveSyndicatedPost &&
    canManage &&
    Boolean(onTogglePin) &&
    !isPrivate &&
    post.status !== 'archived' &&
    (!isSuspended || isAdmin);
  const isPosterCard = isPosterCardTopic(post);
  const visibleTags = useMemo(() => getDisplayTopicTags(post.tags), [post.tags]);

  const isStrictPhotoNewsPost =
    isLiveSyndicatedPost || isNewsPost || post.authorId === 'malosha_live_wire';

  const albumImages = useMemo(() => {
    const raw =
      Array.isArray(post.images) && post.images.length > 0
        ? post.images
        : post.coverImage
          ? [post.coverImage]
          : [];
    return raw
      .map((u) => (typeof u === 'string' ? u.trim() : ''))
      .filter((u) => (isStrictPhotoNewsPost ? hasValidNewsImageUrl(u) : Boolean(u)));
  }, [post.images, post.coverImage, isStrictPhotoNewsPost]);

  useEffect(() => {
    if (isStrictPhotoNewsPost && (albumImages.length === 0 || allImagesFailed)) {
      onPostImagesFailed?.(post.id);
    }
  }, [post.id, isStrictPhotoNewsPost, albumImages.length, allImagesFailed, onPostImagesFailed]);

  const handleToggleComments = (focusInput: boolean) => {
    recordPostView();
    recordKijiweniEngagement(userUid, post, 'comment');
    if (commentsOpen && focusInput) {
      setCommentsOpen(false);
      setAutoFocusComment(false);
      return;
    }
    setAutoFocusComment(focusInput);
    setCommentsOpen((prev) => !prev);
  };

  const handleToggleBusinessShowcase = () => {
    setMenuOpen(false);
    recordPostView();
    const next = !businessShowcaseOpen;
    setBusinessShowcaseOpen(next);
    if (next) {
      onMarkBusinessAdsSeen?.();
    }
  };

  const cardChromeClass = getKijiweniCardChromeClasses(activeAppearance, {
    isPrivate,
    isPinned: post.isPinned,
  });
  const densityPaddingClass =
    activeAppearance.postDensity === 'compact'
      ? 'px-3 pt-2.5 sm:px-5 sm:pt-3'
      : activeAppearance.postDensity === 'spacious'
        ? 'px-4 pt-4 sm:px-6 sm:pt-5'
        : 'px-3.5 pt-3 sm:px-5 sm:pt-3.5';
  const headerBottomPadClass =
    activeAppearance.postDensity === 'compact'
      ? 'pb-2'
      : activeAppearance.postDensity === 'spacious'
        ? 'pb-3'
        : 'pb-2.5';
  const bodyTopMarginClass =
    activeAppearance.postDensity === 'compact'
      ? 'mt-2'
      : activeAppearance.postDensity === 'spacious'
        ? 'mt-3.5'
        : 'mt-2.5';

  const renderRightControls = () => (
    <div className="flex items-center gap-1 shrink-0">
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

      {/* Three Dots Menu Button */}
      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label={tr('Chaguo zaidi (Menu)', 'More options')}
          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
        >
          <MoreVertical className="h-4 w-4" aria-hidden="true" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 top-9 z-40 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
            <div className="border-b border-slate-100 px-3 py-1.5 text-[11px] text-slate-500">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onAuthorClick?.({
                    uid: isNewsPost ? newsPublisherUid : post.authorId,
                    displayName: isNewsPost ? newsPublisherName : post.authorName,
                    photoURL: isNewsPost && isVirtualNewsAuthor ? '' : post.authorPhoto,
                  });
                }}
                className="block max-w-full truncate text-left font-extrabold text-[#0E2640] hover:text-[#1D4E89] hover:underline"
              >
                @{formatMemberCode(isNewsPost ? newsPublisherUid : post.authorId).toLowerCase()} · {formatTime(post.createdAt)}
              </button>
              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
                <span>{getBoardLabel('Kijiweni')}</span>
                {post.isPinned && (
                  <span className="rounded bg-amber-100 px-1 font-bold text-amber-800">
                    {tr('Maalum (Pinned)', 'Pinned')}
                  </span>
                )}
                {post.status === 'locked' && (
                  <span className="rounded bg-slate-100 px-1 font-bold text-slate-700">
                    {tr('Maoni Yamefungwa', 'Comments Locked')}
                  </span>
                )}
                {isPrivate && (
                  <span className="rounded bg-amber-100 px-1 font-bold text-amber-800">
                    {tr('Yangu Tu (Private)', 'Private')}
                  </span>
                )}
              </div>
            </div>

            {canTogglePin && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onTogglePin?.(post);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-amber-800 hover:bg-amber-50"
              >
                {post.isPinned ? (
                  <>
                    <PinOff className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    <span>{tr('Ondoa Bandiko (Unpin)', 'Unpin Post')}</span>
                  </>
                ) : (
                  <>
                    <Pin className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    <span>{tr('Bandika Juu (Pin)', 'Pin to Top')}</span>
                  </>
                )}
              </button>
            )}

            {canManage && onToggleLock && post.status !== 'archived' && (!isSuspended || isAdmin) && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleLock(post);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                {post.status === 'locked' ? (
                  <>
                    <Unlock className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>{tr('Fungua Maoni (Unlock)', 'Unlock Comments')}</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 text-slate-700" aria-hidden="true" />
                    <span>{tr('Funga Maoni (Lock)', 'Lock Comments')}</span>
                  </>
                )}
              </button>
            )}

            {isAuthor && onTogglePrivate && post.status !== 'archived' && (!isSuspended || isAdmin) && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onTogglePrivate(post);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                {isPrivate ? (
                  <>
                    <Eye className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span>{tr('Fungua kwa Wote (Public)', 'Make Public')}</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4 text-amber-600" aria-hidden="true" />
                    <span>{tr('Funga (Akaunti Yako Tu)', 'Make Private (Only Me)')}</span>
                  </>
                )}
              </button>
            )}

            {canManage && (post.status === 'open' || post.status === 'private') && (!isSuspended || isAdmin) && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onEditTopic(post);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Edit3 className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                <span>{tr('Hariri Chapisho', 'Edit Post')}</span>
              </button>
            )}

            {onSendToPosterStudio && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onSendToPosterStudio(postWithResolvedTitle);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-[#0E2640] hover:bg-sky-50"
              >
                <LayoutTemplate className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
                <span>{tr('Andaa Poster (Malosha Studio)', 'Create Poster (Malosha Studio)')}</span>
              </button>
            )}

            {isAiPost && onHideAiPostForUser && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onHideAiPostForUser(post);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />
                <span>
                  {canManage && (!isSuspended || isAdmin)
                    ? tr('Futa Kwangu Tu (Akaunti Yako)', 'Delete for Me Only')
                    : tr('Futa Chapisho (Kwako Tu)', 'Delete Post (My Account)')}
                </span>
              </button>
            )}

            {canManage && (!isSuspended || isAdmin) && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onDeleteTopic(post);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-red-600 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4 text-red-600" aria-hidden="true" />
                <span>
                  {isAiPost
                    ? tr('Futa Kwa Wote (Admin)', 'Delete Globally (Admin)')
                    : tr('Futa Chapisho', 'Delete Post')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onShareTopic(post);
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <Share2 className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
              <span>{tr('Shiriki (Share)', 'Share Post')}</span>
            </button>

            {!isLiveSyndicatedPost && userUid && !isAuthor && !isSuspended && (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenReport('topic', post.id, post.id);
                }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-bold text-red-700 hover:bg-red-50"
              >
                <Flag className="h-4 w-4 text-red-600" aria-hidden="true" />
                <span>{tr('Ripoti Taarifa (Report)', 'Report Post')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenFullTopic(post.id);
              }}
              className="flex w-full items-center gap-2.5 border-t border-slate-100 px-3.5 py-2 text-left text-xs font-bold text-[#1D4E89] hover:bg-slate-100"
            >
              <ExternalLink className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
              <span>{tr('Fungua Ukurasa Kamili', 'Open Full Page')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  const newsTimeLabel = isNewsPost
    ? formatNewsBriefTimestamp(post.createdAt, post.newsPublishedAtMs, lang !== 'en')
    : '';
  const newsCatVisual = getNewsCategoryVisual(resolvedNewsCategory || 'Dunia');
  const NewsCatIcon = newsCatVisual.Icon;
  const primaryRef = newsReferences[0];

  // Never show syndicated/AI news posts without a valid loaded photo
  if (isStrictPhotoNewsPost && (albumImages.length === 0 || allImagesFailed)) {
    return null;
  }

  return (
    <article
      ref={cardArticleRef}
      data-topic-id={post.id}
      className={`w-full max-w-full overflow-x-clip transition-colors ${menuOpen ? 'relative z-20' : 'relative'} ${
        isNewsPost
          ? 'rounded-2xl border border-slate-200/90 bg-white shadow-xs'
          : cardChromeClass
      }`}
    >
      {isNewsPost ? (
        <>
          {/* Visible Publisher Account Header Above Photo (Avatar + Name + Blue Verified Badge + Follow + Right Three Dots) */}
          <div className="px-4 pt-3.5 pb-2.5 sm:px-5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onAuthorClick?.({
                      uid: newsPublisherUid,
                      displayName: newsPublisherName,
                      photoURL: isVirtualNewsAuthor ? '' : post.authorPhoto,
                    })
                  }
                  aria-label={tr(
                    `Tazama akaunti ya ${newsPublisherName}`,
                    `View ${newsPublisherName}'s profile`
                  )}
                  className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4E89]"
                >
                  <Avatar
                    name={newsPublisherName}
                    photoURL={isVirtualNewsAuthor ? '' : post.authorPhoto}
                    uid={newsPublisherUid}
                    size="sm"
                    loading={priorityLoad || (eagerImageCount ?? 0) > 0 ? 'eager' : 'lazy'}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onAuthorClick?.({
                          uid: newsPublisherUid,
                          displayName: newsPublisherName,
                          photoURL: isVirtualNewsAuthor ? '' : post.authorPhoto,
                        })
                      }
                      className="max-w-full whitespace-normal break-words text-left text-[13.5px] font-bold leading-snug text-[#0F172A] hover:text-[#1D4E89] hover:underline"
                    >
                      {newsPublisherName}
                    </button>
                    <span className="inline-flex shrink-0 items-center">
                      {isVirtualNewsAuthor || post.isAiNews ? (
                        <VerificationBadge badge="organization" size="sm" />
                      ) : (
                        <AuthorVerificationBadge uid={post.authorId} size="sm" />
                      )}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-slate-500">
                    {resolvedNewsCategory && (
                      <button
                        type="button"
                        onClick={() => onNewsCategoryClick?.(resolvedNewsCategory)}
                        className="inline-flex items-center gap-1 font-semibold text-[#075E54] hover:underline"
                      >
                        <NewsCatIcon className="h-3 w-3 shrink-0 text-[#075E54]" aria-hidden="true" />
                        <span>{resolvedNewsCategory}</span>
                      </button>
                    )}
                    {resolvedNewsCategory && (
                      <span className="text-slate-300" aria-hidden="true">·</span>
                    )}
                    <span>{newsTimeLabel}</span>
                    {isFreshNewsPost && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">·</span>
                        <span className="font-semibold text-[#B45309]">
                          {tr('Mpya', 'New')}
                        </span>
                      </>
                    )}
                    {post.isPinned && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                        <Pin className="h-2.5 w-2.5 text-amber-700" aria-hidden="true" />
                        <span>{tr('Pinned', 'Pinned')}</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                {(!userUid || post.authorId !== userUid) && !followingSource && (
                  <button
                    type="button"
                    onClick={handleToggleFollowNewsSource}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#1D4E89] px-3 text-[11.5px] font-bold text-white transition-colors hover:bg-[#163A5F]"
                  >
                    <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tr('Fuata', 'Follow')}</span>
                  </button>
                )}
                {renderRightControls()}
              </div>
            </div>
          </div>

          {/* Photo Placed Directly Beneath Publisher Account Header */}
          {albumImages.length > 0 && (
            <OrderedPhotoAlbum
              images={albumImages}
              altBase={activeTitle.trim() || tr('Picha ya habari', 'News photo')}
              initialPreviewLimit={6}
              priorityLoad={priorityLoad}
              eagerLoad={Boolean(priorityLoad)}
              eagerImageCount={priorityLoad ? Math.max(1, eagerImageCount ?? 1) : 0}
              hdCleanMode
              flushEdge
              kijiweniAppearance={activeAppearance}
              enableDoubleTapLike={!(isSuspended && !isAdmin)}
              enableWatermarkedDownload={false}
              onToast={onToast}
              onAllImagesFailed={() => setAllImagesFailed(true)}
              onDoubleTapLike={() => {
                if (isSuspended && !isAdmin) return;
                if (!hasVoted) {
                  onToggleVote(postWithResolvedTitle);
                }
              }}
            />
          )}

          {/* Editorial Content Area */}
          <div className="px-4 pt-3 pb-1 sm:px-5">
            {businessShowcaseOpen && showBusinessIcon && (
              <InlineBusinessShowcase
                ads={activeBusinessAds}
                isAdmin={isAdmin}
                onClose={() => setBusinessShowcaseOpen(false)}
              />
            )}

            {/* Clean Bold Full Headline (never truncated, respects persistent user font) */}
            {activeTitle.trim() && (
              <button
                type="button"
                onClick={() => {
                  if (excerpt.isTruncated) {
                    const next = !expandedText;
                    setExpandedText(next);
                    if (next) {
                      recordKijiweniEngagement(userUid, post, 'expand');
                    }
                  } else {
                    onOpenFullTopic(post.id);
                  }
                }}
                style={userTitleFontMeta ? { fontFamily: userTitleFontMeta.fontFamilyCss } : undefined}
                className={`mt-2.5 block w-full whitespace-normal break-words text-left text-[17px] font-bold leading-[1.35] text-[#0F172A] transition-colors hover:text-[#075E54] sm:text-[18.5px] ${
                  userTitleFontMeta ? '' : 'font-sans'
                }`}
              >
                {activeTitle}
              </button>
            )}

            {/* Preview excerpt in feed; full well-structured article when user taps Soma Yote */}
            {cleanNewsProseBody.trim() && (
              <div className="mt-3 text-[#1E293B]">
                <RichText
                  content={displayedBody}
                  fontStyle={userBodyFontMeta ? userBodyFontMeta.id : 'sans'}
                  scholarly={false}
                  autoStructureParagraphs={!userBodyFontMeta || userBodyFontMeta.id === 'sans'}
                  className="text-[15px] leading-[1.7] text-[#1E293B]"
                />
              </div>
            )}

            {expandedText && post.newsAuthor && post.newsAuthor !== post.newsSource && (
              <p className="mt-2.5 text-[11.5px] font-medium text-slate-500">
                {tr('Mwandishi', 'Author')}: {post.newsAuthor}
              </p>
            )}

            {expandedText && newsReferences.length > 1 && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11.5px]">
                {newsReferences.slice(1).map((ref, idx) => (
                  <a
                    key={`${ref.url}-${idx}`}
                    href={ref.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#1D4E89] hover:underline"
                  >
                    <span>{ref.label || tr('Chanzo', 'Source')}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            )}

            {visibleTags.length > 0 && (
              <p className="mt-3 text-[12px] font-semibold tracking-wide text-[#1D4E89]/85">
                {visibleTags
                  .map((t) => String(t).trim().replace(/^#+/, '').replace(/\s+/g, ''))
                  .filter(Boolean)
                  .map((t) => `#${t}`)
                  .join('  ')}
              </p>
            )}

            {/* Editorial Footer: Soma Yote + EN/SW Language Switch | Chanzo ↗ */}
            {(excerpt.isTruncated || canTranslateNews || primaryRef) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[12.5px]">
                <div className="flex flex-wrap items-center gap-3.5">
                  {excerpt.isTruncated && (
                    <button
                      type="button"
                      aria-expanded={expandedText}
                      onClick={() => {
                        const next = !expandedText;
                        setExpandedText(next);
                        if (next) {
                          recordKijiweniEngagement(userUid, post, 'expand');
                        }
                      }}
                      className="inline-flex items-center gap-1.5 font-semibold text-slate-800 transition-colors hover:text-[#075E54]"
                    >
                      <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {expandedText
                          ? tr('Fupisha', 'Show less')
                          : tr('Soma zaidi', 'Read more')}
                      </span>
                    </button>
                  )}

                  {canTranslateNews && (
                    <button
                      type="button"
                      disabled={translatingNews}
                      onClick={() => void handleToggleTranslatePost()}
                      className="inline-flex items-center gap-1 font-semibold text-[#075E54] transition-colors hover:underline disabled:opacity-60"
                    >
                      {translatingNews && (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      )}
                      <span>
                        {translatingNews
                          ? tr('Inatafsiri…', 'Translating…')
                          : showingSw
                            ? tr('Badili English (EN)', 'Switch to English (EN)')
                            : hasStoredOriginalEn || savedTranslation
                              ? tr('Rudi Kiswahili (SW)', 'Back to Swahili (SW)')
                              : tr('Tafsiri Kiswahili', 'Translate to Swahili')}
                      </span>
                    </button>
                  )}
                </div>

                {primaryRef && (
                  <a
                    href={primaryRef.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-slate-600 transition-colors hover:text-[#1D4E89]"
                  >
                    <span>{tr('Chanzo', 'Source')}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Member Post Header — Studio Configurable Author Line */}
          <div className={densityPaddingClass}>
            <div className={`border-b border-[#DFE5ED] ${headerBottomPadClass}`}>
              <div className="flex items-start gap-2.5">
            <button
              type="button"
              onClick={() =>
                onAuthorClick?.({
                  uid: post.authorId,
                  displayName: post.authorName,
                  photoURL: post.authorPhoto,
                })
              }
              aria-label={tr(`Tazama wasifu wa ${post.authorName}`, `View ${post.authorName}'s profile`)}
              className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4E89]"
            >
              <Avatar
                name={post.authorName}
                photoURL={post.authorPhoto}
                uid={post.authorId}
                showOnlineIndicator
                size="md"
                loading={priorityLoad || (eagerImageCount ?? 0) > 0 ? 'eager' : 'lazy'}
              />
            </button>

            <div className="min-w-0 flex-1">
              {/* Clean Header: Account Name + Verification Badge + Online Status + Elapsed Time + Three Dots Menu */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        onAuthorClick?.({
                          uid: post.authorId,
                          displayName: post.authorName,
                          photoURL: post.authorPhoto,
                        })
                      }
                      className="max-w-full truncate text-left text-[14px] font-bold leading-snug text-[#0F1419] hover:text-[#1D4E89] hover:underline sm:text-[15px]"
                    >
                      <AuthorName uid={post.authorId} fallback={post.authorName} />
                    </button>
                    <span className="inline-flex shrink-0 items-center">
                      <AuthorVerificationBadge uid={post.authorId} size="sm" />
                    </span>
                    <span className="inline-flex shrink-0 items-center">
                      <OnlineStatusPill uid={post.authorId} />
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11.5px] font-medium text-slate-500">
                    <span>{formatTime(post.createdAt)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        recordPostView();
                        onToast(
                          tr(
                            `Chapisho hili limetazamwa mara ${displayViews.toLocaleString()}`,
                            `This post has ${displayViews.toLocaleString()} views`
                          )
                        );
                      }}
                      title={tr('Idadi ya watazamaji', 'Post views')}
                      aria-label={tr(`Watazamaji ${displayViews}`, `${displayViews} views`)}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums transition-colors hover:bg-slate-200/80 hover:text-[#1D4E89]"
                    >
                      · <Eye className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>{displayViews.toLocaleString()}</span>
                    </button>
                    {activeAppearance.showCategoryPill && (
                      <span className="font-semibold text-[#1D4E89]">
                        · {getBoardLabel('Kijiweni')}
                      </span>
                    )}
                    {activeAppearance.showReadingBadge &&
                      (post.body.trim().length > 180 || post.title.trim().length > 50) && (
                        <span className="tabular-nums text-slate-500">
                          · {readingMinutes}m {tr('kusoma', 'read')}
                        </span>
                      )}
                    {post.isPinned && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10.5px] font-bold text-amber-900">
                        <Pin className="h-3 w-3 text-amber-700" aria-hidden="true" />
                        <span>{tr('Limebandikwa', 'Pinned')}</span>
                        {canTogglePin && (
                          <button
                            type="button"
                            onClick={() => onTogglePin?.(post)}
                            className="ml-1 rounded bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950 transition-colors hover:bg-amber-300"
                          >
                            {tr('Ondoa Pin', 'Unpin')}
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                </div>

                {/* Follow button (hidden once followed) + Animated Owner Business Icon + Three Dots Menu */}
                <div className="flex shrink-0 items-center gap-1.5">
                  {!isAuthor && !followingMember && post.authorId && (
                    <button
                      type="button"
                      disabled={followMemberBusy}
                      onClick={() => void handleFollowMemberFromCard()}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#1D4E89] px-3 text-[11.5px] font-bold text-white transition-colors hover:bg-[#163A5F] disabled:opacity-60"
                    >
                      <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tr('Fuata', 'Follow')}</span>
                    </button>
                  )}
                  {renderRightControls()}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Inline Expandable Owner Business Showcase (Strictly inline inside page, NOT a popup) */}
        {businessShowcaseOpen && showBusinessIcon && (
          <InlineBusinessShowcase
            ads={activeBusinessAds}
            isAdmin={isAdmin}
            onClose={() => setBusinessShowcaseOpen(false)}
          />
        )}

        {/* Headline & Body for Member Posts */}
        <div className={bodyTopMarginClass}>
          {activeTitle.trim() && (
            <button
              type="button"
              onClick={() => handleToggleComments(false)}
              style={userTitleFontMeta ? { fontFamily: userTitleFontMeta.fontFamilyCss } : undefined}
              className={`block w-full whitespace-normal break-words text-left font-bold tracking-[-0.015em] hover:text-[#1D4E89] ${
                userTitleFontMeta
                  ? 'text-[#0F1419]'
                  : isGlobalScholarly
                    ? 'font-display text-[#0E2640]'
                    : 'font-sans text-[#0F1419]'
              } ${
                typographyScale === 'compact' || activeAppearance.postDensity === 'compact'
                  ? 'text-[15.5px] leading-[1.32] sm:text-[17px]'
                  : typographyScale === 'scholarly'
                    ? 'text-[17.5px] leading-[1.3] sm:text-[20px]'
                    : 'text-[16.5px] leading-[1.34] sm:text-[18px]'
              }`}
            >
              {activeTitle}
            </button>
          )}

          {activeBody.trim() && (
            <div className={`${activeTitle.trim() ? 'mt-2' : ''} text-[#0B0F14]`}>
              <RichText
                content={displayedBody}
                fontStyle={userBodyFontMeta ? userBodyFontMeta.id : post.bodyFontStyle || 'sans'}
                scholarly={effectiveScholarly}
                autoStructureParagraphs={
                  userBodyFontMeta
                    ? userBodyFontMeta.id === 'sans'
                    : !post.bodyFontStyle || post.bodyFontStyle === 'sans'
                }
                posterCardFrame={isPosterCard}
                className={
                  userBodyFontMeta
                    ? ''
                    : !post.bodyFontStyle || post.bodyFontStyle === 'sans'
                      ? typographyScale === 'compact'
                        ? 'text-[14px]'
                        : typographyScale === 'scholarly'
                          ? 'text-[15.5px] sm:text-[16px]'
                          : 'text-[15px]'
                      : ''
                }
              />
              {excerpt.isTruncated && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-expanded={expandedText}
                    onClick={() => {
                      const next = !expandedText;
                      setExpandedText(next);
                      if (next) {
                        recordKijiweniEngagement(userUid, post, 'expand');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#C6D1DE] bg-[#E5EBF2] px-3 py-1.5 text-xs font-semibold text-[#0F1419] transition-colors hover:border-[#1D4E89] hover:bg-[#1D4E89] hover:text-white"
                  >
                    {expandedText ? (
                      <>
                        <span>{tr('Fupisha maelezo', 'Show less')}</span>
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Soma zaidi', 'Read more')}</span>
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {(newsReferences.length > 0 || visibleTags.length > 0) && (
            <div className="mt-2.5 space-y-1.5">
              {visibleTags.length > 0 && (
                <p className="text-[12px] font-semibold tracking-wide text-[#1D4E89]/85">
                  {visibleTags
                    .map((t) => String(t).trim().replace(/^#+/, '').replace(/\s+/g, ''))
                    .filter(Boolean)
                    .map((t) => `#${t}`)
                    .join('  ')}
                </p>
              )}
              {newsReferences.length > 0 && (
                <div className="flex flex-wrap items-center gap-3">
                  {newsReferences.map((ref, idx) => (
                    <a
                      key={`${ref.url}-${idx}`}
                      href={ref.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-slate-600 transition-colors hover:text-[#1D4E89]"
                    >
                      <span>{idx === 0 ? tr('Chanzo', 'Source') : ref.label || tr('Chanzo', 'Source')}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Studio-Moderated Photo/Album Stage */}
      {albumImages.length > 0 && (
        <OrderedPhotoAlbum
          images={albumImages}
          altBase={activeTitle.trim() || tr('Picha iliyochapishwa Kijiweni', 'Kijiweni photo post')}
          initialPreviewLimit={6}
          priorityLoad={priorityLoad}
          eagerImageCount={eagerImageCount}
          flushEdge={
            activeAppearance.imageFitPresentation !== 'gallery_padding' &&
            activeAppearance.imageFitPresentation !== 'framed_card'
          }
          variant={isPosterCard ? 'poster_card' : 'default'}
          kijiweniAppearance={activeAppearance}
          className={
            activeTitle.trim() || activeBody.trim()
              ? activeAppearance.postDensity === 'compact'
                ? 'mt-2'
                : 'mt-3'
              : 'mt-2'
          }
          enableDoubleTapLike={!(isSuspended && !isAdmin)}
          enableWatermarkedDownload
          onToast={onToast}
          onAllImagesFailed={() => setAllImagesFailed(true)}
          onDoubleTapLike={() => {
            if (isSuspended && !isAdmin) return;
            if (!hasVoted) {
              onToggleVote(post);
            }
          }}
        />
      )}
        </>
      )}

      {/* Live Typing Preview When Comments Thread is Collapsed */}
      {typingUsers.length > 0 && !commentsOpen && (
        <div className="px-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => handleToggleComments(false)}
            className="mt-2.5 flex w-full items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 py-1.5 text-left text-xs font-medium text-emerald-900 transition-colors hover:bg-emerald-100/80"
          >
            <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-600 [animation-delay:-0.25s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-600 [animation-delay:-0.12s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-600" />
            </span>
            <span className="truncate">
              {typingUsers.length === 1
                ? typingUsers[0].replyingToName
                  ? tr(
                      `${typingUsers[0].displayName} anamjibu ${typingUsers[0].replyingToName}...`,
                      `${typingUsers[0].displayName} is replying to ${typingUsers[0].replyingToName}...`
                    )
                  : tr(
                      `${typingUsers[0].displayName} anaandika maoni...`,
                      `${typingUsers[0].displayName} is typing a comment...`
                    )
                : tr(
                    `${typingUsers[0].displayName} na wengine ${typingUsers.length - 1} wanaandika...`,
                    `${typingUsers[0].displayName} and ${typingUsers.length - 1} others are typing...`
                  )}
            </span>
          </button>
        </div>
      )}

      {/* Live Typing Preview section continues directly to action row */}

      {/* Studio-Styled 3-Button Social Action Row with Real Colored Icons */}
      <div
        className={`mt-2 grid grid-cols-3 border-t border-[#DFE5ED] text-xs ${
          activeAppearance.actionBarStyle === 'tinted_pills'
            ? 'gap-1.5 px-2.5 py-2 sm:px-4'
            : activeAppearance.actionBarStyle === 'minimal_split'
              ? 'divide-x divide-slate-200/80 px-1 py-0.5'
              : 'px-2 py-1 sm:px-3'
        }`}
      >
        <button
          type="button"
          disabled={Boolean(isSuspended && !isAdmin)}
          onClick={() => {
            if (isSuspended && !isAdmin) return;
            recordPostView();
            onToggleVote(post);
          }}
          aria-pressed={hasVoted}
          aria-label={tr(`Penda (${displayUpvotesCount})`, `Like (${displayUpvotesCount})`)}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            activeAppearance.actionBarStyle === 'minimal_split' ? 'rounded-none' : 'rounded-lg'
          } ${
            activeAppearance.actionBarStyle === 'tinted_pills'
              ? hasVoted
                ? 'bg-rose-100/90 text-rose-700 ring-1 ring-rose-200'
                : 'bg-rose-50/75 text-rose-600 hover:bg-rose-100/70'
              : hasVoted
                ? 'bg-rose-50/80 text-rose-600 hover:bg-rose-100/70'
                : 'text-rose-600 hover:bg-rose-50/70'
          }`}
        >
          <Heart
            className={`h-4 w-4 shrink-0 text-rose-600 ${hasVoted ? 'fill-rose-600' : ''}`}
            aria-hidden="true"
          />
          <span>{tr('Penda', 'Like')}</span>
          <span className="font-mono text-[11px] font-bold tabular-nums opacity-95">
            {displayUpvotesCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleToggleComments(true)}
          aria-expanded={commentsOpen}
          aria-label={tr(`Maoni (${displayRepliesCount})`, `Comments (${displayRepliesCount})`)}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 font-semibold transition-colors ${
            activeAppearance.actionBarStyle === 'minimal_split' ? 'rounded-none' : 'rounded-lg'
          } ${
            activeAppearance.actionBarStyle === 'tinted_pills'
              ? commentsOpen
                ? 'bg-blue-100 text-[#1877F2] ring-1 ring-blue-200'
                : 'bg-blue-50/75 text-[#1877F2] hover:bg-blue-100/75'
              : commentsOpen
                ? 'bg-blue-50 text-[#1877F2]'
                : 'text-[#1877F2] hover:bg-blue-50/70'
          }`}
        >
          <MessageCircle
            className={`h-4 w-4 shrink-0 text-[#1877F2] ${commentsOpen ? 'fill-blue-100' : ''}`}
            aria-hidden="true"
          />
          <span>{tr('Maoni', 'Comment')}</span>
          <span className="font-mono text-[11px] font-bold tabular-nums opacity-95">
            {displayRepliesCount}
          </span>
        </button>

        <button
          type="button"
          disabled={Boolean(isSuspended && !isAdmin)}
          onClick={() => {
            if (isSuspended && !isAdmin) return;
            recordPostView();
            onShareTopic(post);
          }}
          aria-label={tr(
            `Shiriki (${displaySharesCount})`,
            `Share (${displaySharesCount})`
          )}
          className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 font-semibold text-[#16A34A] transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            activeAppearance.actionBarStyle === 'minimal_split' ? 'rounded-none' : 'rounded-lg'
          } ${
            activeAppearance.actionBarStyle === 'tinted_pills'
              ? 'bg-emerald-50/75 hover:bg-emerald-100/75'
              : 'hover:bg-emerald-50/70'
          }`}
        >
          <Share2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
          <span>{tr('Shiriki', 'Share')}</span>
          <span className="font-mono text-[11px] font-bold tabular-nums opacity-95">
            {displaySharesCount}
          </span>
        </button>
      </div>

      {/* Inline Facebook-Style Threadlike Comments Drawer */}
      {commentsOpen && (
        <div className="border-t border-[#D5DCE4]">
          <FacebookCommentsThread
            topic={post}
            userUid={userUid}
            userDisplayName={userDisplayName}
            userPhoto={userPhoto}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            compact
            edgeToEdge
            autoFocus={autoFocusComment}
            onSignIn={onSignIn}
            onOpenReport={(targetType, targetId) =>
              onOpenReport(targetType, targetId, post.id)
            }
            onToast={onToast}
            onReplyCountChange={(exactCount) => {
              setLiveRepliesCount(exactCount);
              onReplyCountSync?.(post.id, exactCount);
            }}
            onRequestConfirm={onRequestConfirm}
          />
        </div>
      )}
    </article>
  );
};
