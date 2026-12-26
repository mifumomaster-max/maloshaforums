import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronUp,
  CornerDownRight,
  Edit3,
  Flag,
  Heart,
  Palette,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, handleSnapshotObserverError, OperationType } from '../firebase';
import {
  createReply,
  editReply,
  ensureLiveNewsTopicPersisted,
  softDeleteReply,
  toggleAcceptReply,
  toggleReplyVote,
} from '../services/forumService';
import { AuthPromptReason, Reply, Topic } from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useUserPresence } from '../context/UserPresenceContext';
import { AuthorName, Avatar, OnlineStatusPill } from './Avatar';
import { renderLinkedInline } from './RichText';
import { AuthorVerificationBadge } from './VerificationBadge';
import { scrollCommentInputAboveKeyboard } from '../utils/mobileKeyboard';
import { recordKijiweniEngagement } from '../utils/kijiweniNewsPrefs';

import {
  KIJIWENI_COMMENT_THEME_LIST,
  useKijiweniCommentTheme,
} from '../utils/kijiweniCommentTheme';

interface FacebookCommentsThreadProps {
  topic: Topic;
  userUid: string | null;
  userDisplayName: string;
  userPhoto?: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  allowAcceptAnswer?: boolean;
  compact?: boolean;
  edgeToEdge?: boolean;
  autoFocus?: boolean;
  onSignIn: (reason?: AuthPromptReason) => void;
  onOpenReport: (targetType: 'topic' | 'reply', targetId: string) => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  onReplyCountChange?: (count: number) => void;
  onRequestConfirm: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  }) => void;
}

const ThreadElbowConnector: React.FC<{ colorClass?: string }> = ({
  colorClass = 'text-slate-300',
}) => (
  <svg
    width="18"
    height="22"
    viewBox="0 0 18 22"
    fill="none"
    aria-hidden="true"
    className={`pointer-events-none shrink-0 ${colorClass}`}
  >
    <path
      d="M 1 0 L 1 11 Q 1 17 7 17 L 18 17"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

function formatCommentSubmitError(
  err: unknown,
  tr: (sw: string, en: string) => string
): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return tr(
      'Imeshindwa kutuma maoni kwa sababu ya ruhusa za seva. Tafadhali jaribu kuingia upya au fungua tena ukurasa.',
      'Could not post comment due to permissions. Please refresh or sign in again.'
    );
  }
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return tr(
      'Huduma ina msongamano kwa sekunde chache. Jaribu tena hivi punde.',
      'Service is briefly busy. Please try again shortly.'
    );
  }
  if (raw.trim().startsWith('{')) {
    return tr('Imeshindwa kutuma maoni. Tafadhali jaribu tena.', 'Failed to post comment. Please try again.');
  }
  return raw || tr('Imeshindwa kutuma maoni.', 'Failed to post comment.');
}

export const FacebookCommentsThread: React.FC<FacebookCommentsThreadProps> = ({
  topic,
  userUid,
  userDisplayName,
  userPhoto = '',
  isAdmin,
  isSuspended = false,
  allowAcceptAnswer = false,
  compact = false,
  edgeToEdge = false,
  autoFocus = false,
  onSignIn,
  onOpenReport,
  onToast,
  onReplyCountChange,
  onRequestConfirm,
}) => {
  const { tr, formatTime } = useLanguage();
  const { setMchartTyping, getTopicCommentTypingUsers } = useUserPresence();
  const { themeId, theme, selectTheme } = useKijiweniCommentTheme(userUid);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [replies, setReplies] = useState<Reply[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(true);
  const [votedReplyIds, setVotedReplyIds] = useState<Set<string>>(new Set());
  const [sortMode, setSortMode] = useState<'newest' | 'top' | 'oldest'>('oldest');

  // Top-level comment composer
  const [newComment, setNewComment] = useState('');
  const [submittingMain, setSubmittingMain] = useState(false);
  const [mainError, setMainError] = useState('');
  const mainInputRef = useRef<HTMLTextAreaElement>(null);

  // Inline nested reply state (keyed by root parent comment id)
  const [activeReplyThreadId, setActiveReplyThreadId] = useState<string | null>(null);
  const [activeReplyTarget, setActiveReplyTarget] = useState<{
    targetAuthorId: string;
    targetAuthorName: string;
    rootAuthorId: string;
  } | null>(null);
  const [replyMentionPrefix, setReplyMentionPrefix] = useState('');
  const [nestedReplyText, setNestedReplyText] = useState('');
  const [submittingNested, setSubmittingNested] = useState(false);
  const nestedInputRef = useRef<HTMLTextAreaElement>(null);

  // Expanded child threads when > 2 replies
  const [expandedThreadIds, setExpandedThreadIds] = useState<Set<string>>(new Set());

  // Inline editing state
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [editingBody, setEditingBody] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [lastSubmitAt, setLastSubmitAt] = useState(0);
  const threadScrollRef = useRef<HTMLDivElement>(null);
  const [showScrollTopBtn, setShowScrollTopBtn] = useState(false);
  const didInitialScrollRef = useRef(false);
  const prevReplyCountRef = useRef(0);
  const typingIdleTimerRef = useRef<number | null>(null);

  const typingChatId = `topic:${topic.id}`;
  const typingUsers = getTopicCommentTypingUsers(topic.id);

  const clearTypingNow = () => {
    if (typingIdleTimerRef.current !== null) {
      window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    setMchartTyping(false, '', typingChatId);
  };

  const pulseTyping = (hasText: boolean, replyingToName = '') => {
    if (!userUid || isSuspended || topic.status !== 'open') return;
    if (!hasText) {
      clearTypingNow();
      return;
    }
    setMchartTyping(true, replyingToName, typingChatId);
    if (typingIdleTimerRef.current !== null) {
      window.clearTimeout(typingIdleTimerRef.current);
    }
    typingIdleTimerRef.current = window.setTimeout(() => {
      typingIdleTimerRef.current = null;
      setMchartTyping(false, '', typingChatId);
    }, 3200);
  };

  useEffect(() => {
    return () => {
      if (typingIdleTimerRef.current !== null) {
        window.clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      setMchartTyping(false, '', typingChatId);
    };
  }, [setMchartTyping, typingChatId]);

  const handleThreadScroll = () => {
    const el = threadScrollRef.current;
    if (!el) return;
    setShowScrollTopBtn(el.scrollTop > 180);
  };

  useEffect(() => {
    if (autoFocus && userUid && topic.status === 'open') {
      const timer = window.setTimeout(() => {
        mainInputRef.current?.focus({ preventScroll: true });
        scrollCommentInputAboveKeyboard(mainInputRef.current);
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [autoFocus, userUid, topic.status]);

  useEffect(() => {
    if (activeReplyThreadId) {
      const timer = window.setTimeout(() => {
        nestedInputRef.current?.focus({ preventScroll: true });
        scrollCommentInputAboveKeyboard(nestedInputRef.current);
      }, 40);
      return () => window.clearTimeout(timer);
    }
  }, [activeReplyThreadId]);

  useEffect(() => {
    didInitialScrollRef.current = false;
    prevReplyCountRef.current = 0;
  }, [topic.id]);

  // Listen to replies for this topic
  useEffect(() => {
    setLoadingReplies(true);
    const path = `topics/${topic.id}/replies`;
    const q = query(
      collection(db, 'topics', topic.id, 'replies'),
      where('isDeleted', '==', false),
      limit(150)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: Reply[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            topicId: data.topicId,
            authorId: data.authorId,
            authorName: data.authorName,
            authorPhoto: data.authorPhoto || '',
            body: data.body,
            parentReplyId: data.parentReplyId || '',
            isAcceptedAnswer: Boolean(data.isAcceptedAnswer),
            upvotesCount: Number(data.upvotesCount || 0),
            isDeleted: Boolean(data.isDeleted),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        setReplies(list);
        setLoadingReplies(false);
        onReplyCountChange?.(list.length);
      },
      (error) => {
        setLoadingReplies(false);
        handleSnapshotObserverError(error, OperationType.LIST, path);
      }
    );

    return () => unsubscribe();
  }, [topic.id]);

  const replyVoteIdsKey = useMemo(
    () =>
      replies
        .map((r) => r.id)
        .sort()
        .join(','),
    [replies]
  );

  // Sync current user's votes once per unique reply set without spawning N real-time onSnapshot targets
  useEffect(() => {
    if (!userUid || !replyVoteIdsKey) {
      setVotedReplyIds(new Set());
      return;
    }
    let cancelled = false;
    const ids = replyVoteIdsKey.split(',').filter(Boolean);
    void Promise.all(
      ids.map(async (replyId) => {
        try {
          const voteRef = doc(db, 'topics', topic.id, 'replies', replyId, 'votes', userUid);
          const snap = await getDoc(voteRef);
          return snap.exists() ? replyId : null;
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const next = new Set<string>();
      results.forEach((id) => {
        if (id) next.add(id);
      });
      setVotedReplyIds(next);
    });

    return () => {
      cancelled = true;
    };
  }, [topic.id, userUid, replyVoteIdsKey]);

  // Build 2-level Facebook thread tree (root comments + chronologically ordered nested replies)
  const { rootComments, childrenByRoot } = useMemo(() => {
    const map = new Map<string, Reply>();
    for (const r of replies) {
      map.set(r.id, r);
    }

    const findRootId = (r: Reply): string => {
      let current = r;
      const visited = new Set<string>([r.id]);
      while (current.parentReplyId && map.has(current.parentReplyId)) {
        if (visited.has(current.parentReplyId)) break;
        visited.add(current.parentReplyId);
        current = map.get(current.parentReplyId)!;
      }
      return current.id;
    };

    const roots: Reply[] = [];
    const childMap = new Map<string, Reply[]>();

    for (const r of replies) {
      if (!r.parentReplyId || !map.has(r.parentReplyId)) {
        roots.push(r);
      } else {
        const rootId = findRootId(r);
        if (rootId === r.id) {
          roots.push(r);
        } else {
          const arr = childMap.get(rootId) || [];
          arr.push(r);
          childMap.set(rootId, arr);
        }
      }
    }

    const getMs = (ts: Reply['createdAt']) => (ts ? ts.toMillis() : Date.now());

    // Sort child replies chronologically (oldest first, natural conversation flow)
    childMap.forEach((arr, key) => {
      arr.sort((a, b) => getMs(a.createdAt) - getMs(b.createdAt));
      childMap.set(key, arr);
    });

    // Sort root comments
    roots.sort((a, b) => {
      if (a.isAcceptedAnswer !== b.isAcceptedAnswer) return a.isAcceptedAnswer ? -1 : 1;
      if (sortMode === 'top') {
        const scoreA = a.upvotesCount + (childMap.get(a.id)?.length || 0);
        const scoreB = b.upvotesCount + (childMap.get(b.id)?.length || 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return getMs(b.createdAt) - getMs(a.createdAt);
      }
      if (sortMode === 'oldest') {
        return getMs(a.createdAt) - getMs(b.createdAt);
      }
      return getMs(b.createdAt) - getMs(a.createdAt);
    });

    return { rootComments: roots, childrenByRoot: childMap };
  }, [replies, sortMode]);

  // Keep latest message visible right above the bottom input in chronological mode
  useEffect(() => {
    if (loadingReplies) return;
    const el = threadScrollRef.current;
    if (!el) return;

    const countIncreased = replies.length > prevReplyCountRef.current;
    prevReplyCountRef.current = replies.length;

    if (sortMode === 'oldest' && (!didInitialScrollRef.current || countIncreased)) {
      didInitialScrollRef.current = true;
      window.requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    } else if (!didInitialScrollRef.current) {
      didInitialScrollRef.current = true;
    }
  }, [loadingReplies, replies.length, sortMode]);

  const handleSubmitMainComment = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!userUid) {
      onToast(
        tr(
          'Tafadhali tengeneza akaunti au ingia (Google au fomu ya kawaida) ili utoe maoni.',
          'Please create an account or sign in to comment.'
        ),
        'error'
      );
      onSignIn('comment');
      return;
    }
    if (isSuspended) {
      onToast(
        tr(
          'Akaunti yako imefungwa. Huwezi kutoa maoni kwa sasa.',
          'Your account is suspended. You cannot comment.'
        ),
        'error'
      );
      return;
    }
    setMainError('');
    const clean = newComment.trim();
    if (clean.length < 2) {
      setMainError(tr('Andika angalau herufi 2.', 'Please write at least 2 characters.'));
      return;
    }
    const now = Date.now();
    if (now - lastSubmitAt < 2000) {
      setMainError(
        tr('Subiri sekunde chache kabla ya kutuma tena.', 'Wait a few seconds before sending again.')
      );
      return;
    }

    setSubmittingMain(true);
    try {
      const { auth } = await import('../firebase');
      if (!auth.currentUser) {
        onSignIn('comment');
        return;
      }
      if (topic.id.startsWith('live_news_')) {
        await ensureLiveNewsTopicPersisted(topic);
      }
      await createReply(auth.currentUser, userDisplayName, topic.id, clean, '', {
        topicTitle: topic.title,
        topicCategory: topic.category,
        topicAuthorId: topic.authorId,
        replyActorPhoto: userPhoto,
      });
      recordKijiweniEngagement(userUid, topic, 'comment');
      onReplyCountChange?.(replies.length + 1);
      clearTypingNow();
      setNewComment('');
      setLastSubmitAt(Date.now());
      window.requestAnimationFrame(() => {
        const el = threadScrollRef.current;
        if (!el) return;
        el.scrollTo({
          top: sortMode === 'oldest' ? el.scrollHeight : 0,
          behavior: 'smooth',
        });
      });
      onToast(tr('Maoni yako yamechapishwa.', 'Your comment has been posted.'));
    } catch (err) {
      setMainError(formatCommentSubmitError(err, tr));
    } finally {
      setSubmittingMain(false);
    }
  };

  const handleSubmitNestedReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!userUid || !activeReplyThreadId) {
      if (!userUid) onSignIn('comment');
      return;
    }
    if (isSuspended) {
      onToast(
        tr(
          'Akaunti yako imefungwa. Huwezi kutuma majibu kwa sasa.',
          'Your account is suspended. You cannot reply.'
        ),
        'error'
      );
      return;
    }
    const trimmed = nestedReplyText.trim();
    const combined =
      replyMentionPrefix && !trimmed.startsWith(replyMentionPrefix)
        ? `${replyMentionPrefix} ${trimmed}`.trim()
        : trimmed;

    if (combined.length < 2) {
      onToast(tr('Jibu lazima liwe na herufi angalau 2.', 'Reply must be at least 2 characters.'), 'error');
      return;
    }
    const now = Date.now();
    if (now - lastSubmitAt < 2000) {
      onToast(
        tr('Subiri sekunde chache kabla ya kutuma tena.', 'Wait a few seconds before sending again.'),
        'error'
      );
      return;
    }

    setSubmittingNested(true);
    try {
      const { auth } = await import('../firebase');
      if (!auth.currentUser) {
        onSignIn('comment');
        return;
      }
      if (topic.id.startsWith('live_news_')) {
        await ensureLiveNewsTopicPersisted(topic);
      }
      await createReply(
        auth.currentUser,
        userDisplayName,
        topic.id,
        combined,
        activeReplyThreadId,
        {
          topicTitle: topic.title,
          topicCategory: topic.category,
          topicAuthorId: topic.authorId,
          targetReplyAuthorId: activeReplyTarget?.targetAuthorId,
          rootReplyAuthorId: activeReplyTarget?.rootAuthorId,
          replyActorPhoto: userPhoto,
        }
      );
      recordKijiweniEngagement(userUid, topic, 'comment');
      onReplyCountChange?.(replies.length + 1);
      setExpandedThreadIds((prev) => {
        const next = new Set(prev);
        next.add(activeReplyThreadId);
        return next;
      });
      clearTypingNow();
      setNestedReplyText('');
      setReplyMentionPrefix('');
      setActiveReplyThreadId(null);
      setActiveReplyTarget(null);
      setLastSubmitAt(Date.now());
      onToast(tr('Jibu lako limechapishwa.', 'Your reply has been posted.'));
    } catch (err) {
      onToast(formatCommentSubmitError(err, tr), 'error');
    } finally {
      setSubmittingNested(false);
    }
  };

  const openInlineReply = (rootId: string, targetReply: Reply, isChild: boolean) => {
    if (!userUid) {
      onToast(
        tr(
          'Tengeneza akaunti au ingia ili kujibu maoni.',
          'Create an account or sign in to reply.'
        ),
        'error'
      );
      onSignIn('comment');
      return;
    }
    if (isSuspended) {
      onToast(
        tr('Akaunti yako imefungwa. Huwezi kujibu maoni.', 'Your account is suspended.'),
        'error'
      );
      return;
    }
    if (topic.status !== 'open') return;
    const rootComment = replies.find((r) => r.id === rootId);
    setActiveReplyThreadId(rootId);
    setActiveReplyTarget({
      targetAuthorId: targetReply.authorId,
      targetAuthorName: targetReply.authorName,
      rootAuthorId: rootComment?.authorId || targetReply.authorId,
    });
    setReplyMentionPrefix(isChild ? `@${targetReply.authorName}` : '');
    setNestedReplyText('');
    setExpandedThreadIds((prev) => {
      const next = new Set(prev);
      next.add(rootId);
      return next;
    });
  };

  const handleToggleLike = async (reply: Reply) => {
    if (!userUid) {
      onToast(
        tr(
          'Tengeneza akaunti au ingia (kwa Google au Jisajili kawaida) ili kupenda maoni.',
          'Create an account or sign in (Google or Register) to like comments.'
        ),
        'error'
      );
      onSignIn('like');
      return;
    }
    if (isSuspended) {
      onToast(
        tr(
          'Akaunti yako imefungwa. Huwezi kupenda maoni.',
          'Your account is suspended. You cannot like comments.'
        ),
        'error'
      );
      return;
    }
    const hasVoted = votedReplyIds.has(reply.id);
    setVotedReplyIds((prev) => {
      const next = new Set(prev);
      if (hasVoted) next.delete(reply.id);
      else next.add(reply.id);
      return next;
    });
    try {
      await toggleReplyVote(topic.id, reply.id, userUid, hasVoted);
    } catch (err) {
      setVotedReplyIds((prev) => {
        const next = new Set(prev);
        if (hasVoted) next.add(reply.id);
        else next.delete(reply.id);
        return next;
      });
      throw err;
    }
  };

  const handleSaveEdit = async (replyId: string) => {
    if (isSuspended) return;
    const clean = editingBody.trim();
    if (clean.length < 2) {
      onToast(
        tr('Maoni lazima yawe na herufi angalau 2.', 'Comment must be at least 2 characters.'),
        'error'
      );
      return;
    }
    setSavingEdit(true);
    try {
      await editReply(topic.id, replyId, clean);
      setEditingReplyId(null);
      setEditingBody('');
      onToast(tr('Maoni yamehaririwa.', 'Comment updated.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = (reply: Reply) => {
    if (isSuspended && !isAdmin) return;
    onRequestConfirm({
      title: tr('Futa Maoni Haya?', 'Delete this comment?'),
      message: tr(
        'Je, ungependa kuondoa maoni haya kwenye mjadala huu?',
        'Would you like to remove this comment from the discussion?'
      ),
      confirmLabel: tr('Ndiyo, Futa', 'Yes, Delete'),
      destructive: true,
      action: async () => {
        await softDeleteReply(topic.id, reply.id, topic.status);
        onToast(tr('Maoni yamefutwa.', 'Comment deleted.'));
      },
    });
  };

  const handleToggleAccept = async (reply: Reply) => {
    if (isSuspended) return;
    await toggleAcceptReply(
      topic.id,
      reply.id,
      reply.isAcceptedAnswer,
      topic.acceptedReplyId
    );
    onToast(
      reply.isAcceptedAnswer
        ? tr('Alama ya jibu sahihi imeondolewa.', 'Accepted answer mark removed.')
        : tr('Umeweka alama ya Jibu Sahihi!', 'Marked as Accepted Answer!')
    );
  };

  const renderCommentBody = (text: string) => {
    const mentionMatch = text.match(/^(@[^\s]+(?:\s+[^\s]+)?)\s+([\s\S]+)$/);
    if (mentionMatch && replyMentionLooksLikeName(mentionMatch[1], replies)) {
      return (
        <p className={`text-[13.5px] leading-snug whitespace-pre-wrap break-words sm:text-[14px] ${theme.bodyTextClass}`}>
          <span className={`font-semibold ${theme.mentionTextClass}`}>{mentionMatch[1]}</span>{' '}
          <span>{renderLinkedInline(mentionMatch[2])}</span>
        </p>
      );
    }
    return (
      <p className={`text-[13.5px] leading-snug whitespace-pre-wrap break-words sm:text-[14px] ${theme.bodyTextClass}`}>
        {renderLinkedInline(text)}
      </p>
    );
  };

  const renderCommentBubbleAndActions = (
    reply: Reply,
    rootId: string,
    isChild: boolean
  ) => {
    const isAuthor = userUid !== null && reply.authorId === userUid;
    const isOp = reply.authorId === topic.authorId;
    const hasVoted = votedReplyIds.has(reply.id);
    const isEditing = editingReplyId === reply.id;

    return (
      <div className="min-w-0 flex-1">
        {isEditing ? (
          <div className={`space-y-2 rounded-2xl p-2.5 ${theme.editBoxClass}`}>
            <textarea
              rows={2}
              maxLength={4000}
              value={editingBody}
              onChange={(e) => setEditingBody(e.target.value)}
              className={`w-full resize-none rounded-lg px-3 py-2 text-sm focus:outline-none ${theme.editTextareaClass}`}
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingReplyId(null)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-medium ${theme.cancelBtnClass}`}
              >
                {tr('Ghairi', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => void handleSaveEdit(reply.id)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold ${theme.submitBtnClass}`}
              >
                {savingEdit ? tr('Inahifadhi...', 'Saving...') : tr('Hifadhi', 'Save')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {(() => {
              const bubbleStyle = reply.isAcceptedAnswer
                ? theme.acceptedBubbleClass
                : isOp
                  ? theme.opBubbleClass
                  : isChild
                    ? theme.childBubbleClass
                    : theme.rootBubbleClass;

              const nameColor = isOp
                ? theme.opNameClass
                : isChild
                  ? theme.childNameClass
                  : theme.rootNameClass;

              return (
                <div
                  className={`inline-block max-w-full rounded-2xl px-3.5 py-2 text-left ${bubbleStyle}`}
                >
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="inline-flex flex-nowrap items-center gap-1 whitespace-nowrap">
                      <span className={`text-[13px] font-bold ${nameColor}`}>
                        <AuthorName uid={reply.authorId} fallback={reply.authorName} />
                      </span>
                      <AuthorVerificationBadge uid={reply.authorId} size="xs" />
                    </span>
                    <OnlineStatusPill uid={reply.authorId} />
                    {isOp && (
                      <span className={`text-[11px] font-semibold ${theme.opBadgeClass}`}>
                        · {tr('Mwandishi', 'Author')}
                      </span>
                    )}
                    {!isOp && isChild && (
                      <span className={`text-[11px] font-medium ${theme.childBadgeClass}`}>
                        · {tr('Jibu', 'Reply')}
                      </span>
                    )}
                    {reply.isAcceptedAnswer && (
                      <span className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${theme.acceptedBadgeClass}`}>
                        · <CheckCircle2 className="h-3 w-3" aria-hidden="true" />{' '}
                        {tr('Jibu Sahihi', 'Accepted Answer')}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5">{renderCommentBody(reply.body)}</div>
                </div>
              );
            })()}

            {/* Facebook-style compact micro-actions below the bubble */}
            <div className={`mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-2 text-xs ${theme.metaTextClass}`}>
              <span className="text-[11px]">{formatTime(reply.createdAt)}</span>

              {!isSuspended ? (
                <button
                  type="button"
                  onClick={() => void handleToggleLike(reply)}
                  aria-pressed={hasVoted}
                  className={`min-h-[28px] font-semibold transition-colors ${
                    hasVoted
                      ? theme.isDark
                        ? 'text-rose-400'
                        : 'text-rose-600'
                      : `${theme.actionTextClass} hover:underline`
                  }`}
                >
                  {tr('Penda', 'Like')}
                  {reply.upvotesCount > 0 ? ` (${reply.upvotesCount})` : ''}
                </button>
              ) : (
                reply.upvotesCount > 0 && (
                  <span className={`text-[11px] font-medium ${theme.metaTextClass}`}>
                    {tr('Penda', 'Likes')} ({reply.upvotesCount})
                  </span>
                )
              )}

              {topic.status === 'open' && !isSuspended && (
                <button
                  type="button"
                  onClick={() => openInlineReply(rootId, reply, isChild)}
                  className={`min-h-[28px] font-semibold hover:underline ${theme.replyActionHoverClass}`}
                >
                  {tr('Jibu', 'Reply')}
                </button>
              )}

              {allowAcceptAnswer && userUid === topic.authorId && !isSuspended && (
                <button
                  type="button"
                  onClick={() => void handleToggleAccept(reply)}
                  className={`min-h-[28px] font-medium hover:underline ${
                    reply.isAcceptedAnswer ? theme.acceptedBadgeClass : theme.actionTextClass
                  }`}
                >
                  {reply.isAcceptedAnswer
                    ? tr('Ondoa Kukubali', 'Unaccept')
                    : tr('Kubali Jibu', 'Accept Answer')}
                </button>
              )}

              {isAuthor && topic.status === 'open' && !isSuspended && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingReplyId(reply.id);
                    setEditingBody(reply.body);
                  }}
                  className={`inline-flex min-h-[28px] items-center gap-1 font-medium hover:underline ${theme.actionTextClass}`}
                >
                  <Edit3 className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('Hariri', 'Edit')}</span>
                </button>
              )}

              {((isAuthor && !isSuspended) || isAdmin) && (
                <button
                  type="button"
                  onClick={() => handleDelete(reply)}
                  className={`inline-flex min-h-[28px] items-center gap-1 font-medium hover:underline ${
                    theme.isDark
                      ? 'text-rose-400 hover:text-rose-300'
                      : 'text-red-600 hover:text-red-800'
                  }`}
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('Futa', 'Delete')}</span>
                </button>
              )}

              {userUid && !isAuthor && !isSuspended && (
                <button
                  type="button"
                  onClick={() => onOpenReport('reply', reply.id)}
                  className={`inline-flex min-h-[28px] items-center gap-1 hover:underline ${theme.metaTextClass} ${
                    theme.isDark ? 'hover:text-rose-300' : 'hover:text-red-700'
                  }`}
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('Ripoti', 'Report')}</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div
      className={`${theme.outerShellClass} ${
        edgeToEdge
          ? 'px-4 pt-3.5 pb-4 sm:px-5'
          : 'rounded-2xl p-3.5 sm:p-4'
      } ${compact ? 'space-y-3' : 'space-y-4'} transition-colors`}
    >
      {/* Comment Header: Count + Persistent Theme Picker + Sort Toggle */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className={`font-semibold tabular-nums ${theme.headerTextClass}`}>
              {tr(`Maoni ${replies.length}`, `${replies.length} comments`)}
            </span>
            <button
              type="button"
              onClick={() => setShowThemePicker((prev) => !prev)}
              aria-expanded={showThemePicker}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${theme.themeBtnClass}`}
            >
              <span
                className="h-2.5 w-2.5 rounded-full border"
                style={{
                  backgroundColor: theme.swatchHex,
                  borderColor: theme.swatchRingHex,
                }}
                aria-hidden="true"
              />
              <Palette className="h-3 w-3" aria-hidden="true" />
              <span>{tr('Mandhari', 'Theme')}</span>
            </button>
          </div>

          {rootComments.length > 1 && (
            <div className={`inline-flex items-center gap-1 rounded-lg p-0.5 ${theme.sortPillWrapClass}`}>
              {(
                [
                  { id: 'oldest', label: tr('Mpya Chini', 'Latest Below') },
                  { id: 'newest', label: tr('Mpya Juu', 'Newest Top') },
                  { id: 'top', label: tr('Pendwa Zaidi', 'Top') },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortMode(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    sortMode === opt.id ? theme.sortPillActiveClass : theme.sortPillInactiveClass
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {showThemePicker && (
          <div className={`flex flex-wrap items-center gap-1.5 rounded-xl p-2 ${theme.themeStripClass}`}>
            <span className={`mr-1 text-[11px] font-semibold ${theme.metaTextClass}`}>
              {tr('Chagua muonekano wa maoni:', 'Comment theme:')}
            </span>
            {KIJIWENI_COMMENT_THEME_LIST.map((opt) => {
              const active = opt.id === themeId;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    selectTheme(opt.id);
                    onToast(
                      tr(
                        `Mandhari ya maoni yamewekwa: ${opt.labelSw}`,
                        `Comment theme set to: ${opt.labelEn}`
                      )
                    );
                  }}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    active
                      ? theme.isDark
                        ? 'border-sky-400 bg-[#1D3964] text-white shadow-xs'
                        : 'border-[#1D4E89] bg-[#E3EFFC] text-[#0F3560] shadow-xs'
                      : theme.isDark
                        ? 'border-[#2D4670] bg-[#14233C] text-slate-300 hover:border-slate-400'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <span
                    className="inline-flex h-3 w-3 items-center justify-center rounded-full border"
                    style={{
                      backgroundColor: opt.swatchHex,
                      borderColor: opt.swatchRingHex,
                    }}
                    aria-hidden="true"
                  >
                    {active && (
                      <Check
                        className={`h-2 w-2 ${opt.isDark ? 'text-white' : 'text-slate-900'}`}
                        strokeWidth={3}
                      />
                    )}
                  </span>
                  <span>{tr(opt.labelSw, opt.labelEn)}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Self-Contained Mchart-Style Scrollable Thread Viewport (messages stay above the bottom input) */}
      <div className="relative">
        <div
          ref={threadScrollRef}
          onScroll={handleThreadScroll}
          className={`${
            compact
              ? 'max-h-[300px] sm:max-h-[350px]'
              : 'max-h-[390px] sm:max-h-[460px]'
          } touch-pan-y overflow-y-auto overscroll-contain rounded-xl p-3 sm:p-3.5 [overflow-anchor:auto] ${theme.viewportClass}`}
        >
          {loadingReplies ? (
            <div className="space-y-3 py-2">
              {[1, 2].map((idx) => (
                <div key={idx} className="flex gap-2.5 animate-pulse">
                  <div className={`h-7 w-7 rounded-full shrink-0 ${theme.skeletonCircleClass}`} />
                  <div className={`h-14 w-3/4 rounded-2xl ${theme.skeletonBarClass}`} />
                </div>
              ))}
            </div>
          ) : rootComments.length === 0 ? (
            <p className={`py-3 text-center text-xs ${theme.emptyTextClass}`}>
              {tr(
                'Bado hakuna maoni. Kuwa wa kwanza kutoa maoni yako!',
                'No comments yet. Be the first to comment!'
              )}
            </p>
          ) : (
            <div className="space-y-3">
          {rootComments.map((root) => {
            const children = childrenByRoot.get(root.id) || [];
            const isExpanded = expandedThreadIds.has(root.id);
            const showInlineReply = activeReplyThreadId === root.id;
            const visibleChildren =
              children.length > 2 && !isExpanded ? children.slice(-2) : children;
            const hiddenCount = children.length - visibleChildren.length;
            const hasThreadLine = children.length > 0 || showInlineReply;

            return (
              <div key={root.id} className="relative">
                {/* Root Comment Row */}
                <div className="flex items-stretch gap-2.5">
                  {/* Left Avatar + Vertical Thread Spine */}
                  <div className="flex w-7 shrink-0 flex-col items-center">
                    <Avatar
                      name={root.authorName}
                      photoURL={root.authorPhoto}
                      uid={root.authorId}
                      showOnlineIndicator
                      size="sm"
                    />
                    {hasThreadLine && (
                      <div className={`mt-1 w-[1.5px] flex-1 ${theme.spineBgClass}`} aria-hidden="true" />
                    )}
                  </div>

                  {/* Right Bubble & Micro-Actions */}
                  <div className="min-w-0 flex-1 pb-1">
                    {renderCommentBubbleAndActions(root, root.id, false)}
                  </div>
                </div>

                {/* Collapsed Older Replies Toggle */}
                {hiddenCount > 0 && (
                  <div className="flex items-stretch gap-2.5">
                    <div className="flex w-7 shrink-0 justify-center">
                      <div className={`w-[1.5px] ${theme.spineBgClass}`} aria-hidden="true" />
                    </div>
                    <div className="flex items-center gap-2 py-1">
                      <div className="-ml-[25px] flex items-start shrink-0">
                        <ThreadElbowConnector colorClass={theme.elbowColorClass} />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedThreadIds((prev) => {
                            const next = new Set(prev);
                            next.add(root.id);
                            return next;
                          })
                        }
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold hover:underline ${theme.expandRepliesClass}`}
                      >
                        <CornerDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {tr(
                            `Tazama majibu mengine ${hiddenCount}`,
                            `View ${hiddenCount} more replies`
                          )}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Nested Child Replies */}
                {visibleChildren.map((child, idx) => {
                  const hasMoreBelow = idx < visibleChildren.length - 1 || showInlineReply;
                  return (
                    <div key={child.id} className="flex items-stretch gap-2.5">
                      {/* Left continuous spine column matching root avatar width (w-7) */}
                      <div className="flex w-7 shrink-0 justify-center">
                        {hasMoreBelow ? (
                          <div className={`w-[1.5px] ${theme.spineBgClass}`} aria-hidden="true" />
                        ) : (
                          <div className={`h-3 w-[1.5px] ${theme.spineBgClass}`} aria-hidden="true" />
                        )}
                      </div>

                      {/* Elbow + Child Avatar + Bubble */}
                      <div className="flex min-w-0 flex-1 items-start gap-2 pt-1.5">
                        <div className="-ml-[25px] flex items-start pt-0.5 shrink-0">
                          <ThreadElbowConnector colorClass={theme.elbowColorClass} />
                        </div>
                        <div className="pt-0.5 shrink-0">
                          <span className="inline-flex h-6 w-6 rounded-full">
                            <Avatar
                              name={child.authorName}
                              photoURL={child.authorPhoto}
                              uid={child.authorId}
                              showOnlineIndicator
                              size="sm"
                            />
                          </span>
                        </div>
                        <div className="min-w-0 flex-1 pb-1">
                          {renderCommentBubbleAndActions(child, root.id, true)}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {/* Inline Nested Reply Box inside this thread */}
                {showInlineReply && (
                  <div className="flex items-stretch gap-2.5">
                    <div className="flex w-7 shrink-0 justify-center">
                      <div className={`h-3 w-[1.5px] ${theme.spineBgClass}`} aria-hidden="true" />
                    </div>
                    <form
                      data-comment-composer="true"
                      onSubmit={handleSubmitNestedReply}
                      className="flex min-w-0 flex-1 items-start gap-2 pt-1.5"
                    >
                      <div className="-ml-[25px] flex items-start pt-0.5 shrink-0">
                        <ThreadElbowConnector colorClass={theme.elbowColorClass} />
                      </div>
                      <div className="pt-0.5 shrink-0">
                        <span className="inline-flex h-6 w-6 overflow-hidden rounded-full">
                          <Avatar name={userDisplayName} photoURL={userPhoto} uid={userUid} size="sm" />
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        {replyMentionPrefix && (
                          <div className={`mb-1 flex items-center justify-between px-1 text-[11px] ${theme.metaTextClass}`}>
                            <span>
                              {tr('Unamjibu', 'Replying to')}{' '}
                              <strong className={theme.mentionTextClass}>{replyMentionPrefix}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => setReplyMentionPrefix('')}
                              className={theme.actionTextClass}
                            >
                              {tr('Ondoa jina', 'Clear')}
                            </button>
                          </div>
                        )}
                        <div className={`flex items-end gap-1.5 rounded-2xl px-3 py-1.5 ${theme.nestedBoxClass}`}>
                          <textarea
                            ref={nestedInputRef}
                            rows={1}
                            maxLength={3900}
                            value={nestedReplyText}
                            onFocus={(e) => scrollCommentInputAboveKeyboard(e.currentTarget)}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setNestedReplyText(nextVal);
                              pulseTyping(
                                nextVal.trim().length > 0,
                                activeReplyTarget?.targetAuthorName || root.authorName
                              );
                            }}
                            onBlur={() => clearTypingNow()}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                void handleSubmitNestedReply();
                              } else if (e.key === 'Escape') {
                                clearTypingNow();
                                setActiveReplyThreadId(null);
                              }
                            }}
                            placeholder={tr(
                              `Jibu maoni ya ${root.authorName}...`,
                              `Reply to ${root.authorName}...`
                            )}
                            className={`max-h-24 min-h-[22px] w-full resize-none bg-transparent text-xs sm:text-sm leading-snug focus:outline-none ${theme.nestedInputClass}`}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              clearTypingNow();
                              setActiveReplyThreadId(null);
                            }}
                            aria-label={tr('Funga sanduku la kujibu', 'Close reply box')}
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${theme.cancelBtnClass}`}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="submit"
                            disabled={submittingNested || nestedReplyText.trim().length < 1}
                            aria-label={tr('Tuma jibu', 'Send reply')}
                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${theme.submitBtnClass}`}
                          >
                            <Send className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </div>

        {showScrollTopBtn && (
          <button
            type="button"
            onClick={() => threadScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label={tr('Rudi juu kwenye maoni', 'Scroll comments to top')}
            className={`absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-md backdrop-blur-xs transition-colors ${theme.scrollTopBtnClass}`}
          >
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tr('Juu', 'Top')}</span>
          </button>
        )}
      </div>

      {/* WhatsApp-Style Real-Time Comment Typing Indicator */}
      {typingUsers.length > 0 && (
        <div
          aria-live="polite"
          className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium ${theme.typingBannerClass}`}
        >
          <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
            <span className={`h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:-0.25s] ${theme.typingDotClass}`} />
            <span className={`h-1.5 w-1.5 animate-bounce rounded-full [animation-delay:-0.12s] ${theme.typingDotClass}`} />
            <span className={`h-1.5 w-1.5 animate-bounce rounded-full ${theme.typingDotClass}`} />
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
              : typingUsers.length === 2
                ? tr(
                    `${typingUsers[0].displayName} na ${typingUsers[1].displayName} wanaandika...`,
                    `${typingUsers[0].displayName} and ${typingUsers[1].displayName} are typing...`
                  )
                : tr(
                    `${typingUsers[0].displayName} na wengine ${typingUsers.length - 1} wanaandika...`,
                    `${typingUsers[0].displayName} and ${typingUsers.length - 1} others are typing...`
                  )}
          </span>
        </div>
      )}

      {/* Bottom Comment Input (Latest message stays directly above typing bar) */}
      {topic.status !== 'open' ? (
        <p className={`rounded-lg px-3.5 py-2.5 text-xs ${theme.lockNoticeClass}`}>
          {tr(
            'Mjadala huu umefungwa na haupokei maoni mapya.',
            'This discussion is locked and not accepting new comments.'
          )}
        </p>
      ) : isSuspended ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800">
          {tr(
            'Akaunti yako imefungwa na msimamizi — huwezi kuandika maoni, kujibu, au kupenda.',
            'Your account is suspended by the platform owner — you cannot comment, reply, or like.'
          )}
        </p>
      ) : !userUid ? (
        <div className={`flex flex-wrap items-center justify-between gap-2.5 rounded-xl px-3.5 py-2.5 ${theme.signInBoxClass}`}>
          <span className={`text-xs ${theme.signInTextClass}`}>
            {tr(
              'Tengeneza akaunti (kwa Google au Jisajili kawaida) ili uandike maoni, ujibu, au kupenda.',
              'Create an account (with Google or standard registration) to comment, reply, or like.'
            )}
          </span>
          <button
            type="button"
            onClick={() => onSignIn('comment')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap ${theme.submitBtnClass}`}
          >
            {tr('Jisajili / Ingia', 'Register / Sign In')}
          </button>
        </div>
      ) : (
        <form
          data-comment-composer="true"
          onSubmit={handleSubmitMainComment}
          className="flex items-start gap-2.5"
        >
          <div className="pt-0.5 shrink-0">
            <Avatar
              name={userDisplayName}
              photoURL={userPhoto}
              uid={userUid}
              showOnlineIndicator
              size="sm"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className={`flex items-end gap-2 rounded-2xl px-3.5 py-2 ${theme.composerBoxClass}`}>
              <textarea
                ref={mainInputRef}
                rows={1}
                maxLength={4000}
                value={newComment}
                onFocus={(e) => scrollCommentInputAboveKeyboard(e.currentTarget)}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setNewComment(nextVal);
                  if (mainError) setMainError('');
                  pulseTyping(nextVal.trim().length > 0, '');
                }}
                onBlur={() => clearTypingNow()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmitMainComment();
                  }
                }}
                placeholder={tr('Andika maoni yako...', 'Write a comment...')}
                aria-label={tr('Andika maoni yako', 'Write a comment')}
                className={`max-h-28 min-h-[24px] w-full resize-none bg-transparent text-sm leading-snug focus:outline-none ${theme.composerInputClass}`}
              />
              <button
                type="submit"
                disabled={submittingMain || newComment.trim().length < 2}
                aria-label={tr('Tuma maoni', 'Send comment')}
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors ${theme.submitBtnClass}`}
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            {mainError && (
              <p role="alert" className={`mt-1 px-2 text-xs ${theme.errorTextClass}`}>
                {mainError}
              </p>
            )}
          </div>
        </form>
      )}
    </div>
  );
};

function replyMentionLooksLikeName(mention: string, replies: Reply[]): boolean {
  const name = mention.slice(1).toLowerCase();
  return replies.some((r) => r.authorName.toLowerCase().startsWith(name));
}

export { Heart };
