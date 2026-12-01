import React, { useState } from 'react';
import {
  Briefcase,
  Building2,
  Calendar,
  Edit3,
  ExternalLink,
  Flag,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Pin,
  Share2,
  Trash2,
} from 'lucide-react';
import { AuthPromptReason, Topic, getDisplayTopicTags, isPosterCardTopic } from '../types';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';
import { useLanguage } from '../context/LanguageContext';
import { useUserPresence } from '../context/UserPresenceContext';
import { AuthorName, Avatar } from './Avatar';
import { FacebookCommentsThread } from './FacebookCommentsThread';
import { LinkedText, RichText, extractFirstUrl } from './RichText';
import { AuthorVerificationBadge } from './VerificationBadge';

interface FursaPostCardProps {
  post: Topic;
  userUid: string | null;
  userDisplayName: string;
  userPhoto: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  hasVoted: boolean;
  onToggleVote: (topic: Topic) => void;
  onShareTopic: (topic: Topic) => void;
  onOpenFullTopic: (topicId: string) => void;
  onEditTopic: (topic: Topic) => void;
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
}

export const FursaPostCard: React.FC<FursaPostCardProps> = ({
  post,
  userUid,
  userDisplayName,
  userPhoto,
  isAdmin,
  isSuspended = false,
  hasVoted,
  onToggleVote,
  onShareTopic,
  onOpenFullTopic,
  onEditTopic,
  onDeleteTopic,
  onOpenReport,
  onAuthorClick,
  onSignIn,
  onToast,
  onRequestConfirm,
}) => {
  const { tr, formatTime, getJobTypeLabel } = useLanguage();
  const { getTopicCommentTypingUsers } = useUserPresence();
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [autoFocusComment, setAutoFocusComment] = useState(false);
  const [expandedText, setExpandedText] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const typingUsers = getTopicCommentTypingUsers(post.id);

  const isLongPost = post.body.length > 420;
  const displayedBody =
    isLongPost && !expandedText ? `${post.body.slice(0, 420).trimEnd()}...` : post.body;

  const isAuthor = userUid !== null && post.authorId === userUid;
  const canManage = isAuthor || isAdmin;
  const applyUrl = extractFirstUrl(post.applyInfo);
  const isPosterCard = isPosterCardTopic(post);
  const visibleTags = getDisplayTopicTags(post.tags);

  const handleToggleComments = (focusInput: boolean) => {
    if (commentsOpen && focusInput) {
      setCommentsOpen(false);
      setAutoFocusComment(false);
      return;
    }
    setAutoFocusComment(focusInput);
    setCommentsOpen((prev) => !prev);
  };

  return (
    <article
      className={`overflow-hidden rounded-xl border border-slate-200 bg-white sm:rounded-lg ${
        post.isPinned ? 'bg-amber-50/25' : ''
      }`}
    >
      <div className="px-4 pt-4 sm:px-5 sm:pt-5">
        {/* Header Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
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
                size="md"
              />
            </button>
            <div className="min-w-0">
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
                  className="truncate text-left text-[15px] font-bold text-slate-900 hover:text-[#1D4E89] hover:underline"
                >
                  <AuthorName uid={post.authorId} fallback={post.authorName} />
                </button>
                <AuthorVerificationBadge uid={post.authorId} size="sm" />
                {post.isPinned && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309]">
                    · <Pin className="h-3 w-3" aria-hidden="true" />{' '}
                    {tr('Fursa Maalum', 'Featured Opportunity')}
                  </span>
                )}
                {post.status === 'locked' && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                    · <Lock className="h-3 w-3" aria-hidden="true" /> {tr('Imefungwa', 'Locked')}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {formatTime(post.createdAt)} · {tr('Fursa za Vijana', 'Youth Opportunities')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {canManage && post.status === 'open' && (!isSuspended || isAdmin) && (
              <button
                type="button"
                onClick={() => onEditTopic(post)}
                aria-label={tr('Hariri fursa', 'Edit opportunity')}
                title={tr('Hariri', 'Edit')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {canManage && (!isSuspended || isAdmin) && (
              <button
                type="button"
                onClick={() => onDeleteTopic(post)}
                aria-label={tr('Futa fursa', 'Delete opportunity')}
                title={tr('Futa', 'Delete')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-500 hover:bg-red-50 hover:text-red-700"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {userUid && !isAuthor && !isSuspended && (
              <button
                type="button"
                onClick={() => onOpenReport('topic', post.id, post.id)}
                aria-label={tr('Ripoti fursa', 'Report opportunity')}
                title={tr('Ripoti', 'Report')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-red-50 hover:text-red-700"
              >
                <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenFullTopic(post.id)}
              aria-label={tr('Fungua tangazo kamili', 'Open full listing')}
              title={tr('Fungua ukurasa wa tangazo', 'Open listing page')}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-[#1D4E89]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Title */}
        <button
          type="button"
          onClick={() => onOpenFullTopic(post.id)}
          className="mt-3 block text-left font-display text-lg font-bold leading-snug text-[#163A5F] hover:text-[#1D4E89] hover:underline sm:text-xl"
        >
          {post.title}
        </button>

        {/* Structured Opportunity Metadata Grid */}
        {(post.company || post.location || post.jobType || post.deadline) && (
          <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            {post.company && (
              <div className="min-w-0">
                <span className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Building2 className="h-3.5 w-3.5 text-[#1D4E89] shrink-0" aria-hidden="true" />
                  <span>{tr('Mwajiri / Shirika', 'Employer / Organization')}</span>
                </span>
                <p className="mt-0.5 truncate font-semibold text-slate-900">{post.company}</p>
              </div>
            )}
            {post.location && (
              <div className="min-w-0">
                <span className="flex items-center gap-1 text-[11px] text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  <span>{tr('Mahali', 'Location')}</span>
                </span>
                <p className="mt-0.5 truncate font-semibold text-slate-800">{post.location}</p>
              </div>
            )}
            {post.jobType && (
              <div className="min-w-0">
                <span className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Briefcase className="h-3.5 w-3.5 text-[#1D4E89] shrink-0" aria-hidden="true" />
                  <span>{tr('Aina ya Fursa', 'Opportunity Type')}</span>
                </span>
                <p className="mt-0.5 truncate font-semibold text-[#1D4E89]">
                  {getJobTypeLabel(post.jobType)}
                </p>
              </div>
            )}
            {post.deadline && (
              <div className="min-w-0">
                <span className="flex items-center gap-1 text-[11px] text-slate-500">
                  <Calendar className="h-3.5 w-3.5 text-amber-700 shrink-0" aria-hidden="true" />
                  <span>{tr('Mwisho wa Maombi', 'Application Deadline')}</span>
                </span>
                <p className="mt-0.5 truncate font-semibold text-amber-800">{post.deadline}</p>
              </div>
            )}
          </div>
        )}

        {/* Formatted Opportunity Message (same readability & link support as Kijiweni) */}
        <div className="mt-3 text-slate-800">
          <RichText content={displayedBody} className="text-[14.5px]" posterCardFrame={isPosterCard} />
          {isLongPost && (
            <button
              type="button"
              onClick={() => setExpandedText((prev) => !prev)}
              className="mt-1 text-xs font-semibold text-[#1D4E89] hover:underline"
            >
              {expandedText ? tr('Fupisha maandishi', 'Show less') : tr('Soma zaidi', 'Read more')}
            </button>
          )}
        </div>

        {/* Attached Fursa Image */}
        {post.coverImage && !imageFailed && (
          <div
            className={
              isPosterCard
                ? 'mt-3 overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-br from-slate-100 via-slate-50 to-slate-200/80 p-3 sm:p-4'
                : '-mx-4 mt-3 overflow-hidden border-y border-slate-200 bg-slate-100 sm:mx-0 sm:rounded-lg sm:border'
            }
          >
            <div
              className={
                isPosterCard
                  ? 'overflow-hidden rounded-xl bg-white shadow-[0_14px_34px_-10px_rgba(15,23,42,0.24)] ring-1 ring-slate-900/10'
                  : ''
              }
            >
              <img
                src={optimizeCloudinaryUrl(post.coverImage, 1080)}
                alt={post.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
                className={
                  isPosterCard
                    ? 'block h-auto max-h-[75vh] w-full bg-white object-contain'
                    : 'block h-auto w-full'
                }
              />
              {isPosterCard && (
                <div className="flex items-center justify-between border-t border-slate-100 bg-white px-3 py-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                  <span>Malosha Studio</span>
                  <span>{tr('Poster Card', 'Poster Card')}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Application Link & Instructions */}
        {post.applyInfo && (
          <div className="mt-3 flex flex-col justify-between gap-2.5 rounded-lg border border-sky-200 bg-sky-50/60 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center">
            <div className="min-w-0 text-slate-800">
              <strong className="font-semibold text-[#163A5F]">
                {tr('Namna ya Kuomba:', 'How to Apply:')}{' '}
              </strong>
              <LinkedText text={post.applyInfo} className="break-words" />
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
        )}

        {visibleTags.length > 0 && (
          <p className="mt-2.5 text-xs text-slate-400">
            {visibleTags.map((t) => `#${t}`).join(' ')}
          </p>
        )}

        {typingUsers.length > 0 && !commentsOpen && (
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
        )}
      </div>

      {/* Social Action Bar with Counts Directly on Icons */}
      <div className="mt-3 grid grid-cols-3 border-t border-slate-100 px-2 py-1 text-xs sm:px-3">
        <button
          type="button"
          onClick={() => onToggleVote(post)}
          aria-pressed={hasVoted}
          aria-label={tr(`Penda (${post.upvotesCount})`, `Like (${post.upvotesCount})`)}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors ${
            hasVoted
              ? 'text-rose-600 hover:bg-rose-50/70'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Heart
            className={`h-4 w-4 shrink-0 ${hasVoted ? 'fill-rose-600 text-rose-600' : ''}`}
            aria-hidden="true"
          />
          <span>{tr('Penda', 'Like')}</span>
          <span className="font-mono text-[11px] font-bold tabular-nums opacity-90">
            {post.upvotesCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleToggleComments(true)}
          aria-expanded={commentsOpen}
          aria-label={tr(`Maoni (${post.repliesCount})`, `Comments (${post.repliesCount})`)}
          className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors ${
            commentsOpen
              ? 'bg-sky-50 text-[#1D4E89]'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tr('Maoni', 'Comment')}</span>
          <span className="font-mono text-[11px] font-bold tabular-nums opacity-90">
            {post.repliesCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onShareTopic(post)}
          aria-label={tr(
            `Shiriki (${post.sharesCount ?? 0})`,
            `Share (${post.sharesCount ?? 0})`
          )}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tr('Shiriki', 'Share')}</span>
          <span className="font-mono text-[11px] font-bold tabular-nums opacity-90">
            {post.sharesCount ?? 0}
          </span>
        </button>
      </div>

      {/* Inline Comments Drawer */}
      {commentsOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pt-3.5 pb-4 sm:px-5">
          <FacebookCommentsThread
            topic={post}
            userUid={userUid}
            userDisplayName={userDisplayName}
            userPhoto={userPhoto}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            allowAcceptAnswer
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
