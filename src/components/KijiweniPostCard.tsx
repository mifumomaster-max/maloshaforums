import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Heart,
  Lock,
  MessageCircle,
  MoreVertical,
  Pin,
  PinOff,
  Share2,
  Store,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  AuthPromptReason,
  BusinessAd,
  KijiweniAppearanceSettings,
  Topic,
  formatMemberCode,
  getDisplayTopicTags,
  isPosterCardTopic,
} from '../types';
import { incrementTopicViewCount } from '../services/forumService';
import { useLanguage } from '../context/LanguageContext';
import { useUserPresence } from '../context/UserPresenceContext';
import { buildKijiweniExcerpt, hasScholarlyFormatting } from '../utils/editorialFormatter';
import {
  DEFAULT_KIJIWENI_APPEARANCE,
  getKijiweniCardChromeClasses,
} from '../utils/kijiweniAppearance';
import { AuthorName, Avatar, OnlineStatusPill } from './Avatar';
import { RichText } from './RichText';
import { FacebookCommentsThread } from './FacebookCommentsThread';
import { AuthorVerificationBadge } from './VerificationBadge';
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
}) => {
  const activeAppearance = appearance || DEFAULT_KIJIWENI_APPEARANCE;
  const { tr, formatTime, getBoardLabel } = useLanguage();
  const { getTopicCommentTypingUsers } = useUserPresence();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [autoFocusComment, setAutoFocusComment] = useState(false);
  const [expandedText, setExpandedText] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [businessShowcaseOpen, setBusinessShowcaseOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const cardArticleRef = useRef<HTMLElement>(null);
  const [optimisticMinViews, setOptimisticMinViews] = useState(0);
  const typingUsers = getTopicCommentTypingUsers(post.id);

  const activeBusinessAds = useMemo(
    () => businessAds.filter((ad) => ad.isActive),
    [businessAds]
  );
  const showBusinessIcon = !hideBusinessIcon;

  useEffect(() => {
    setOptimisticMinViews(0);
    setBusinessShowcaseOpen(false);
  }, [post.id]);

  const recordPostView = React.useCallback(() => {
    onPostSeenInViewport?.(post.id);
    if (!userUid) return;
    void incrementTopicViewCount(post.id).then((counted) => {
      if (counted) {
        setOptimisticMinViews((prev) => Math.max(prev, Number(post.viewsCount || 0) + 1));
      }
    });
  }, [post.id, post.viewsCount, userUid, onPostSeenInViewport]);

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

  const displayViews = Math.max(0, Number(post.viewsCount || 0), optimisticMinViews);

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
  }, [activeAppearance.postDensity, isScholarlyPost]);

  const excerpt = useMemo(
    () =>
      buildKijiweniExcerpt(
        post.body,
        excerptLimits.maxChars,
        excerptLimits.maxLines
      ),
    [post.body, excerptLimits.maxChars, excerptLimits.maxLines]
  );
  const displayedBody =
    excerpt.isTruncated && !expandedText ? excerpt.previewText : post.body;
  const readingMinutes = Math.max(1, Math.ceil(excerpt.visibleLength / 900));

  const isAuthor = userUid !== null && post.authorId === userUid;
  const canManage = isAuthor || isAdmin;
  const isPrivate = post.status === 'private';
  const canTogglePin =
    canManage &&
    Boolean(onTogglePin) &&
    !isPrivate &&
    post.status !== 'archived' &&
    (!isSuspended || isAdmin);
  const isPosterCard = isPosterCardTopic(post);
  const visibleTags = useMemo(() => getDisplayTopicTags(post.tags), [post.tags]);

  const albumImages = useMemo(() => {
    if (Array.isArray(post.images) && post.images.length > 0) {
      return post.images;
    }
    return post.coverImage ? [post.coverImage] : [];
  }, [post.images, post.coverImage]);

  const handleToggleComments = (focusInput: boolean) => {
    recordPostView();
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
    setBusinessShowcaseOpen((prev) => {
      const next = !prev;
      if (next) {
        onMarkBusinessAdsSeen?.();
      }
      return next;
    });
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

  return (
    <article
      ref={cardArticleRef}
      className={`w-full overflow-visible transition-colors ${menuOpen ? 'relative z-20' : 'relative'} ${cardChromeClass}`}
    >
      {/* Post Header — Studio Configurable Author Line */}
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

                {/* Animated Owner Business Icon + Three Dots Menu */}
                <div className="flex items-center gap-1.5 shrink-0">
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
                      {/* Post Info & Timestamp Header */}
                      <div className="border-b border-slate-100 px-3 py-1.5 text-[11px] text-slate-500">
                        <div className="font-extrabold text-[#0E2640] truncate">
                          @{formatMemberCode(post.authorId).toLowerCase()} · {formatTime(post.createdAt)}
                        </div>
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

                      {/* Pin / Unpin Post (Owner or Admin) */}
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

                      {/* Lock / Unlock Comments Action */}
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

                      {/* Make Private / Public */}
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

                      {/* Edit Post */}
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

                      {/* Delete Post */}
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
                          <span>{tr('Futa Chapisho', 'Delete Post')}</span>
                        </button>
                      )}

                      {/* Share */}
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

                      {/* Report */}
                      {userUid && !isAuthor && !isSuspended && (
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

                      {/* Full Page Link */}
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

        {/* Scholarly Title & Crisp Ink Description */}
        <div className={bodyTopMarginClass}>
          {post.title.trim() && (
            <button
              type="button"
              onClick={() => handleToggleComments(false)}
              className={`block w-full text-left font-bold tracking-[-0.015em] hover:text-[#1D4E89] ${
                isGlobalScholarly
                  ? 'font-display text-[#0E2640]'
                  : 'font-sans text-[#0F1419]'
              } ${
                typographyScale === 'compact' || activeAppearance.postDensity === 'compact'
                  ? 'text-[15px] leading-[1.32] sm:text-[16.5px] line-clamp-2'
                  : typographyScale === 'scholarly'
                    ? 'text-[17px] leading-[1.3] sm:text-[19.5px]'
                    : 'text-[16px] leading-[1.34] sm:text-[17.5px]'
              }`}
            >
              {post.title}
            </button>
          )}

          {post.body.trim() && (
            <div className={`${post.title.trim() ? 'mt-2' : ''} text-[#0B0F14]`}>
              <RichText
                content={displayedBody}
                fontStyle={post.bodyFontStyle || 'sans'}
                scholarly={effectiveScholarly}
                posterCardFrame={isPosterCard}
                className={
                  !post.bodyFontStyle || post.bodyFontStyle === 'sans'
                    ? typographyScale === 'compact'
                      ? 'text-[14px]'
                      : typographyScale === 'scholarly'
                        ? 'text-[15.5px] sm:text-[16px]'
                        : 'text-[15px]'
                    : ''
                }
              />
              {excerpt.isTruncated && (
                <div className="mt-2.5">
                  <button
                    type="button"
                    aria-expanded={expandedText}
                    onClick={() => setExpandedText((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#C6D1DE] bg-[#E5EBF2] px-3 py-1.5 text-xs font-semibold text-[#0F1419] transition-colors hover:border-[#1D4E89] hover:bg-[#1D4E89] hover:text-white"
                  >
                    {expandedText ? (
                      <>
                        <span>{tr('Fupisha maelezo', 'Show less')}</span>
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        <span>{tr('Soma zaidi', 'Read more')}</span>
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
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
          altBase={post.title.trim() || tr('Picha iliyochapishwa Kijiweni', 'Kijiweni photo post')}
          initialPreviewLimit={6}
          priorityLoad={priorityLoad}
          eagerImageCount={eagerImageCount}
          variant={isPosterCard ? 'poster_card' : 'default'}
          kijiweniAppearance={activeAppearance}
          className={
            post.title.trim() || post.body.trim()
              ? activeAppearance.postDensity === 'compact'
                ? 'mt-2'
                : 'mt-3'
              : 'mt-2'
          }
          enableDoubleTapLike={!(isSuspended && !isAdmin)}
          enableWatermarkedDownload
          onToast={onToast}
          onDoubleTapLike={() => {
            if (isSuspended && !isAdmin) return;
            if (!hasVoted) {
              onToggleVote(post);
            }
          }}
        />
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

      {/* Hashtags / Labels at Bottom Near Action Bar */}
      {visibleTags.length > 0 && (
        <div className="px-3.5 pt-2.5 sm:px-6">
          <p className="text-xs font-medium tracking-wide text-[#1D4E89]/80">
            {visibleTags.map((t) => `#${t}`).join('  ·  ')}
          </p>
        </div>
      )}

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
          aria-label={tr(`Penda (${post.upvotesCount})`, `Like (${post.upvotesCount})`)}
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
            {post.upvotesCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleToggleComments(true)}
          aria-expanded={commentsOpen}
          aria-label={tr(`Maoni (${post.repliesCount})`, `Comments (${post.repliesCount})`)}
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
            {post.repliesCount}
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
            `Shiriki (${post.sharesCount ?? 0})`,
            `Share (${post.sharesCount ?? 0})`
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
            {post.sharesCount ?? 0}
          </span>
        </button>
      </div>

      {/* Inline Facebook-Style Threadlike Comments Drawer */}
      {commentsOpen && (
        <div className="border-t border-[#D5DCE4] bg-[#EAEFF4] px-4 pt-3.5 pb-4 sm:px-5">
          <FacebookCommentsThread
            topic={post}
            userUid={userUid}
            userDisplayName={userDisplayName}
            userPhoto={userPhoto}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            compact
            autoFocus={autoFocusComment}
            onSignIn={onSignIn}
            onOpenReport={(targetType, targetId) =>
              onOpenReport(targetType, targetId, post.id)
            }
            onToast={onToast}
            onRequestConfirm={onRequestConfirm}
          />
        </div>
      )}
    </article>
  );
};
