import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Ban,
  BookOpen,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Code2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Forward,
  Image as ImageIcon,
  Info,
  Loader2,
  Lock,
  MessageCircle,
  MoreVertical,
  NotebookPen,
  Paperclip,
  Reply as ReplyIcon,
  Search,
  Send,
  Settings,
  Share2,
  Smile,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import {
  ChatAttachmentUploadResult,
  downloadChatAttachmentFile,
  optimizeCloudinaryUrl,
  uploadChatFileToCloudinary,
} from '../services/cloudinaryService';
import {
  DEFAULT_MCHART_GROUP_SETTINGS,
  clearAllChatMessages,
  deleteChatMessageForMe,
  editChatMessage,
  ensureDirectChatThread,
  generateChatMessageId,
  markGroupChatRead,
  sendChatMessage,
  sendDirectMessage,
  softDeleteChatMessage,
  toggleChatMessageReaction,
} from '../services/forumService';
import {
  AuthPromptReason,
  ChatMessage,
  DirectChatThread,
  MchartGroupReadCursor,
  MchartGroupSettings,
  MchartNote,
  MchartStatus,
  MemberDirectoryCandidate,
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useUserPresence } from '../context/UserPresenceContext';
import { AuthorName, Avatar, OnlineStatusPill } from './Avatar';
import { ImageResizeModal } from './ImageResizeModal';
import { MchartDirectInbox, MchartDirectRoom } from './MchartDirectChatView';
import {
  MchartGroupInfoModal,
  MchartGroupInviteModal,
  formatDisappearLabel,
} from './MchartGroupInfoModal';
import { EditMessageModal, ForwardMessageModal, MessageInfoModal } from './MchartMessageModals';
import { MchartDiaryView } from './MchartDiaryView';
import { MchartNotesView } from './MchartNotesView';
import {
  detectSlashCommandTrigger,
  MchartCodeShortcutModal,
  MchartSlashCommandMenu,
  SlashTriggerMatch,
} from './MchartCodeShortcutModal';
import { MchartMessageBody } from './MchartMessageBody';
import { MobilePdfNoteReader } from './MobilePdfNoteReader';
import { AuthorVerificationBadge } from './VerificationBadge';
import { VoiceNoteBubble, VoiceRecorderBar, formatAudioSeconds } from './VoiceNoteControls';
import { WhatsAppMessageRow } from './WhatsAppMessageRow';
import { isChatSoundMuted, setChatSoundMuted } from '../utils/chatSound';
import { User } from 'firebase/auth';

export type MchartSubTab = 'messages' | 'direct' | 'status' | 'notes' | 'diary';

type OptimisticChatMessage = ChatMessage & { __localMs: number };

const REACTION_CHOICES = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface ForumChatViewProps {
  messages: ChatMessage[];
  loading: boolean;
  directChats: DirectChatThread[];
  unreadDirectCount?: number;
  statuses: MchartStatus[];
  loadingStatuses: boolean;
  memberCandidates: MemberDirectoryCandidate[];
  notes: MchartNote[];
  loadingNotes: boolean;
  unreadNotesCount?: number;
  readNoteIds?: Set<string>;
  onMarkNoteRead?: (noteId: string) => void;
  onClearedAllChats?: () => void;
  subTab: MchartSubTab;
  onChangeSubTab: (tab: MchartSubTab) => void;
  activeDirectChatId: string | null;
  onChangeActiveDirectChatId: (chatId: string | null) => void;
  user: User | null;
  userDisplayName: string;
  userPhoto?: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  keyboardOpen?: boolean;
  groupSettings?: MchartGroupSettings;
  groupReadCursors?: MchartGroupReadCursor[];
  groupUnreadCount?: number;
  onBackToForum?: () => void;
  pendingGroupInvite?: boolean;
  onDismissGroupInvite?: () => void;
  onMarkGroupRead?: () => void;
  onSignIn: (reason?: AuthPromptReason) => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  onRequestConfirm?: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  }) => void;
}

const QUICK_EMOJIS = [
  '😀',
  '😂',
  '❤️',
  '👍',
  '🙏',
  '🔥',
  '👏',
  '🎉',
  '🤝',
  '💡',
  '📌',
  '✅',
  '📷',
  '📄',
  '🇹🇿',
  '🚀',
];

const SENDER_NAME_COLORS = [
  'text-[#0284C7]',
  'text-[#7C3AED]',
  'text-[#B45309]',
  'text-[#059669]',
  'text-[#BE123C]',
  'text-[#0F766E]',
  'text-[#4338CA]',
  'text-[#C2410C]',
];

function getSenderColorClass(senderId: string): string {
  let hash = 0;
  for (let i = 0; i < senderId.length; i++) {
    hash = (hash * 31 + senderId.charCodeAt(i)) >>> 0;
  }
  return SENDER_NAME_COLORS[hash % SENDER_NAME_COLORS.length];
}

function formatClockTime(ts: ChatMessage['createdAt']): string {
  if (!ts) return '';
  const date = ts.toDate();
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatDateKey(ts: ChatMessage['createdAt']): string {
  const date = ts ? ts.toDate() : new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function getDocBadgeInfo(fileName: string, mime: string): {
  ext: string;
  bgClass: string;
} {
  const ext = (fileName.split('.').pop() || '').toUpperCase().slice(0, 4);
  if (ext === 'PDF' || mime.includes('pdf')) {
    return { ext: 'PDF', bgClass: 'bg-red-600 text-white' };
  }
  if (ext === 'XLS' || ext === 'XLSX' || ext === 'CSV' || mime.includes('sheet') || mime.includes('excel')) {
    return { ext: ext || 'XLS', bgClass: 'bg-emerald-600 text-white' };
  }
  if (ext === 'PPT' || ext === 'PPTX' || mime.includes('presentation')) {
    return { ext: ext || 'PPT', bgClass: 'bg-amber-600 text-white' };
  }
  if (ext === 'ZIP' || mime.includes('zip')) {
    return { ext: 'ZIP', bgClass: 'bg-purple-600 text-white' };
  }
  return { ext: ext || 'DOC', bgClass: 'bg-[#1D4E89] text-white' };
}

export const ForumChatView: React.FC<ForumChatViewProps> = ({
  messages,
  loading,
  directChats,
  unreadDirectCount = 0,
  statuses,
  loadingStatuses,
  memberCandidates,
  notes,
  loadingNotes,
  unreadNotesCount = 0,
  readNoteIds,
  onMarkNoteRead,
  onClearedAllChats,
  subTab,
  onChangeSubTab,
  activeDirectChatId,
  onChangeActiveDirectChatId,
  user,
  userDisplayName,
  userPhoto = '',
  isAdmin,
  isSuspended = false,
  keyboardOpen: keyboardOpenProp,
  groupSettings = DEFAULT_MCHART_GROUP_SETTINGS,
  groupReadCursors = [],
  groupUnreadCount = 0,
  onBackToForum,
  pendingGroupInvite = false,
  onDismissGroupInvite,
  onMarkGroupRead,
  onSignIn,
  onToast,
  onRequestConfirm,
}) => {
  const { lang, tr } = useLanguage();
  const { onlineUsers, onlineCount, typingUsersInMchart, setMchartTyping } = useUserPresence();
  const [optimisticThreads, setOptimisticThreads] = useState<Record<string, DirectChatThread>>({});
  const effectiveSubTab: 'direct' | 'messages' | 'notes' | 'diary' =
    subTab === 'messages' || subTab === 'notes' || subTab === 'diary' ? subTab : 'direct';
  const isKickedFromGroup = Boolean(
    user && !isAdmin && groupSettings.kickedUids.includes(user.uid)
  );
  const canSendToGroup = Boolean(
    user && (!isSuspended || isAdmin) && !isKickedFromGroup && (!groupSettings.isLocked || isAdmin)
  );

  const mergedMemberCandidates = useMemo(() => {
    const map = new Map<string, MemberDirectoryCandidate>();
    memberCandidates.forEach((m) => {
      if (m.uid) map.set(m.uid, m);
    });
    onlineUsers.forEach((ou) => {
      if (!ou.uid || ou.uid === user?.uid) return;
      const existing = map.get(ou.uid);
      if (existing) {
        map.set(ou.uid, {
          ...existing,
          displayName: existing.displayName || ou.displayName,
          photoURL: existing.photoURL || ou.photoURL || '',
          isOnline: true,
        });
      } else {
        map.set(ou.uid, {
          uid: ou.uid,
          displayName: ou.displayName || 'Mwanachama',
          photoURL: ou.photoURL || '',
          isOnline: true,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (Boolean(a.isOnline) !== Boolean(b.isOnline)) {
        return a.isOnline ? -1 : 1;
      }
      return a.displayName.localeCompare(b.displayName);
    });
  }, [memberCandidates, onlineUsers, user?.uid]);

  const activeDirectThread = useMemo(() => {
    if (!activeDirectChatId) return null;
    return (
      directChats.find((t) => t.chatId === activeDirectChatId) ||
      optimisticThreads[activeDirectChatId] ||
      null
    );
  }, [activeDirectChatId, directChats, optimisticThreads]);

  const handleStartPrivateChatWith = useCallback(
    async (
      target: { uid: string; displayName: string; photoURL?: string },
      initialMessage?: string
    ) => {
      if (!user) {
        onSignIn('chat');
        return;
      }
      if (isSuspended) {
        onToast(
          tr('Akaunti yako imesimamishwa kuanzisha mazungumzo.', 'Your account is suspended.'),
          'error'
        );
        return;
      }
      if (target.uid === user.uid) {
        onToast(tr('Hiki ni kitambulisho chako mwenyewe.', 'That is your own account.'), 'error');
        return;
      }
      try {
        const thread = await ensureDirectChatThread(user, userDisplayName, userPhoto, target);
        setOptimisticThreads((prev) => ({ ...prev, [thread.chatId]: thread }));
        if (initialMessage && initialMessage.trim()) {
          await sendDirectMessage(user, userDisplayName, userPhoto, thread, {
            text: initialMessage.trim(),
          });
        }
        onChangeSubTab('direct');
        onChangeActiveDirectChatId(thread.chatId);
      } catch (err) {
        onToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kufungua mazungumzo binafsi.', 'Failed to open private chat.'),
          'error'
        );
      }
    },
    [user, isSuspended, userDisplayName, userPhoto, onSignIn, onToast, tr, onChangeSubTab, onChangeActiveDirectChatId]
  );
  const [draft, setDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState<OptimisticChatMessage[]>([]);
  const [pendingAttachment, setPendingAttachment] =
    useState<ChatAttachmentUploadResult | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [reactionPickerForId, setReactionPickerForId] = useState<string | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [infoMsg, setInfoMsg] = useState<ChatMessage | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(
    null
  );
  const [activePdfDoc, setActivePdfDoc] = useState<{ url: string; name: string } | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [pendingCropImage, setPendingCropImage] = useState<File | null>(null);
  const [pendingDeleteMsg, setPendingDeleteMsg] = useState<ChatMessage | null>(null);
  const [deletingMsg, setDeletingMsg] = useState(false);
  const [selectedMsg, setSelectedMsg] = useState<ChatMessage | null>(null);
  const [selectionMenuOpen, setSelectionMenuOpen] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [soundMuted, setSoundMuted] = useState(() => isChatSoundMuted());
  const [showOlderHistory, setShowOlderHistory] = useState(false);
  const [slideReturnState, setSlideReturnState] = useState<{
    subTab: 'direct' | 'messages';
    directChatId: string | null;
    scrollTop: number;
  } | null>(null);
  const pendingGroupRestoreScrollRef = useRef<number | null>(null);
  const [pendingDmRestoreScrollTop, setPendingDmRestoreScrollTop] = useState<number | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unseenWhileScrolled, setUnseenWhileScrolled] = useState(0);
  const [slashMatch, setSlashMatch] = useState<SlashTriggerMatch | null>(null);
  const [codeShortcutModalOpen, setCodeShortcutModalOpen] = useState(false);
  const lastMarkedGroupReadMsRef = useRef<number>(0);
  const [viewportMetrics, setViewportMetrics] = useState<{
    height: number;
    offsetTop: number;
    isMobile: boolean;
    keyboardOpen: boolean;
  }>(() => {
    if (typeof window === 'undefined') {
      return { height: 800, offsetTop: 0, isMobile: true, keyboardOpen: false };
    }
    const vv = window.visualViewport;
    const h = vv ? vv.height : window.innerHeight;
    return {
      height: h,
      offsetTop: vv ? vv.offsetTop : 0,
      isMobile: window.innerWidth < 768,
      keyboardOpen: Boolean(vv && vv.height < window.innerHeight - 130 && window.innerWidth < 768),
    };
  });

  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const selectionMenuRef = useRef<HTMLDivElement>(null);
  const roomMenuRef = useRef<HTMLDivElement>(null);
  const prevNewestIdRef = useRef<string | null>(null);
  const initialScrolledRef = useRef(false);
  const wasNearBottomRef = useRef(true);
  const focusTimersRef = useRef<number[]>([]);
  const typingIdleTimerRef = useRef<number | null>(null);

  // Clean up typing signal on unmount or when not viewing Group chat
  useEffect(() => {
    if (effectiveSubTab !== 'messages' || !user) {
      if (typingIdleTimerRef.current !== null) {
        window.clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      setMchartTyping(false);
    }
  }, [effectiveSubTab, user, setMchartTyping]);

  useEffect(() => {
    return () => {
      if (typingIdleTimerRef.current !== null) {
        window.clearTimeout(typingIdleTimerRef.current);
      }
      setMchartTyping(false);
    };
  }, [setMchartTyping]);

  // Mark Group Chat read cursor in Firestore when visibly inside the Group Room
  useEffect(() => {
    if (effectiveSubTab !== 'messages' || !user || isKickedFromGroup) return;
    const syncGroupRead = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      let latestMsgMs = 0;
      messages.forEach((m) => {
        if (m.createdAt) {
          const ms = m.createdAt.toMillis();
          if (ms > latestMsgMs) latestMsgMs = ms;
        }
      });
      const selfCursor = groupReadCursors.find((r) => r.uid === user.uid);
      const selfReadMs = selfCursor?.lastReadAt ? selfCursor.lastReadAt.toMillis() : 0;
      if (
        latestMsgMs === 0 ||
        (latestMsgMs > selfReadMs && latestMsgMs > lastMarkedGroupReadMsRef.current)
      ) {
        if (latestMsgMs > 0) lastMarkedGroupReadMsRef.current = latestMsgMs;
        void markGroupChatRead(user, userDisplayName, userPhoto);
        onMarkGroupRead?.();
      }
    };
    syncGroupRead();
    document.addEventListener('visibilitychange', syncGroupRead);
    return () => document.removeEventListener('visibilitychange', syncGroupRead);
  }, [
    effectiveSubTab,
    user,
    userDisplayName,
    userPhoto,
    isKickedFromGroup,
    messages,
    groupReadCursors,
    onMarkGroupRead,
  ]);

  const typingStatusLabel = useMemo(() => {
    if (typingUsersInMchart.length === 0) return '';
    if (typingUsersInMchart.length === 1) {
      const ty = typingUsersInMchart[0];
      if (ty.replyingToName && ty.replyingToName !== ty.displayName) {
        return tr(
          `${ty.displayName} anamjibu ${ty.replyingToName} · anaandika...`,
          `${ty.displayName} is replying to ${ty.replyingToName} · typing...`
        );
      }
      return tr(`${ty.displayName} anaandika...`, `${ty.displayName} is typing...`);
    }
    if (typingUsersInMchart.length === 2) {
      return tr(
        `${typingUsersInMchart[0].displayName} na ${typingUsersInMchart[1].displayName} wanaandika...`,
        `${typingUsersInMchart[0].displayName} and ${typingUsersInMchart[1].displayName} are typing...`
      );
    }
    return tr(
      `${typingUsersInMchart[0].displayName} na wengine ${typingUsersInMchart.length - 1} wanaandika...`,
      `${typingUsersInMchart[0].displayName} and ${typingUsersInMchart.length - 1} others are typing...`
    );
  }, [typingUsersInMchart, tr]);

  // Drop optimistic messages as soon as Firestore echoes the real doc with same ID
  useEffect(() => {
    if (optimisticMessages.length === 0) return;
    const serverIds = new Set(messages.map((m) => m.id));
    if (optimisticMessages.some((om) => serverIds.has(om.id))) {
      setOptimisticMessages((prev) => prev.filter((om) => !serverIds.has(om.id)));
    }
  }, [messages, optimisticMessages]);

  const pendingIdSet = useMemo(
    () => new Set(optimisticMessages.map((om) => om.id)),
    [optimisticMessages]
  );

  // Merge confirmed today's messages + instant optimistic sends, oldest -> newest (excluding delete-for-me)
  const chronologicalMessages = useMemo(() => {
    const serverIds = new Set(messages.map((m) => m.id));
    const pending = optimisticMessages.filter((om) => !serverIds.has(om.id));
    const merged: (ChatMessage & { __localMs?: number })[] = [...messages, ...pending].filter(
      (m) => !(user?.uid && Array.isArray(m.deletedForUids) && m.deletedForUids.includes(user.uid))
    );

    const sorted = merged.sort((a, b) => {
      const am = a.createdAt ? a.createdAt.toMillis() : (a.__localMs ?? Date.now());
      const bm = b.createdAt ? b.createdAt.toMillis() : (b.__localMs ?? Date.now());
      return am - bm;
    });
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.attachmentName.toLowerCase().includes(q)
    );
  }, [messages, optimisticMessages, searchQuery, user?.uid]);

  const todayDateKey = formatDateKey(null);

  const visibleGroupMessages = useMemo(() => {
    if (showOlderHistory || searchQuery.trim() || chronologicalMessages.length === 0) {
      return chronologicalMessages;
    }
    const todayOnly = chronologicalMessages.filter(
      (m) => formatDateKey(m.createdAt) === todayDateKey
    );
    if (todayOnly.length > 0) {
      return todayOnly;
    }
    return chronologicalMessages.slice(-15);
  }, [chronologicalMessages, showOlderHistory, searchQuery, todayDateKey]);

  const hiddenGroupOlderCount = Math.max(
    0,
    chronologicalMessages.length - visibleGroupMessages.length
  );

  const activeParticipantCount = useMemo(() => {
    const ids = new Set<string>();
    chronologicalMessages.forEach((m) => {
      if (m.senderId) ids.add(m.senderId);
    });
    return ids.size;
  }, [chronologicalMessages]);

  // Auto-grow multiline composer textarea smoothly up to 160px
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft, effectiveSubTab]);

  // Close popovers on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (attachMenuRef.current && !attachMenuRef.current.contains(target)) {
        setAttachMenuOpen(false);
      }
      if (emojiRef.current && !emojiRef.current.contains(target)) {
        setEmojiOpen(false);
      }
      const targetEl = e.target as HTMLElement | null;
      if (
        selectionMenuRef.current &&
        !selectionMenuRef.current.contains(target) &&
        !targetEl?.closest('[data-message-menu-trigger="true"]')
      ) {
        setSelectionMenuOpen(false);
      }
      if (roomMenuRef.current && !roomMenuRef.current.contains(target)) {
        setRoomMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Track visualViewport cleanly so mobile keyboard never pushes header or hides latest message
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncViewport = () => {
      const vv = window.visualViewport;
      const h = vv ? vv.height : window.innerHeight;
      const offsetTop = vv ? vv.offsetTop : 0;
      const isMobile = window.innerWidth < 768;
      const kbOpen = Boolean(vv && vv.height < window.innerHeight - 130 && isMobile);
      setViewportMetrics({ height: h, offsetTop, isMobile, keyboardOpen: kbOpen });
      if (document.documentElement.scrollTop !== 0 || window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
    };

    syncViewport();
    window.addEventListener('resize', syncViewport);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);

    return () => {
      window.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      focusTimersRef.current.forEach((id) => window.clearTimeout(id));
      focusTimersRef.current = [];
    };
  }, []);

  const scrollToBottom = (smooth = true) => {
    const el = scrollBoxRef.current;
    if (!el) return;
    wasNearBottomRef.current = true;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    setUnseenWhileScrolled(0);
    setShowScrollBottom(false);
  };

  // Scroll to bottom on initial load & when a new message arrives near bottom (or restore Slide return scroll)
  useEffect(() => {
    if (effectiveSubTab !== 'messages') return;
    const el = scrollBoxRef.current;
    if (!el) return;

    if (pendingGroupRestoreScrollRef.current !== null) {
      const targetScroll = pendingGroupRestoreScrollRef.current;
      pendingGroupRestoreScrollRef.current = null;
      initialScrolledRef.current = true;
      if (visibleGroupMessages.length > 0) {
        prevNewestIdRef.current = visibleGroupMessages[visibleGroupMessages.length - 1].id;
      }
      window.requestAnimationFrame(() => {
        el.scrollTop = targetScroll;
      });
      return;
    }

    if (loading || visibleGroupMessages.length === 0) return;
    const newest = visibleGroupMessages[visibleGroupMessages.length - 1];

    if (!initialScrolledRef.current) {
      initialScrolledRef.current = true;
      prevNewestIdRef.current = newest.id;
      wasNearBottomRef.current = true;
      window.requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
      return;
    }

    if (prevNewestIdRef.current !== newest.id) {
      prevNewestIdRef.current = newest.id;
      const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const isNearBottom = distanceFromBottom < 180;
      if (isNearBottom || newest.senderId === user?.uid || document.activeElement === inputRef.current) {
        wasNearBottomRef.current = true;
        window.requestAnimationFrame(() => {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        });
        setUnseenWhileScrolled(0);
      } else {
        setUnseenWhileScrolled((n) => n + 1);
      }
    }
  }, [loading, visibleGroupMessages, effectiveSubTab, user?.uid]);

  const openSlideFromCurrentContext = useCallback(
    (explicitDmScrollTop?: number) => {
      if (effectiveSubTab === 'messages') {
        setSlideReturnState({
          subTab: 'messages',
          directChatId: null,
          scrollTop: scrollBoxRef.current ? scrollBoxRef.current.scrollTop : 0,
        });
      } else if (effectiveSubTab === 'direct') {
        setSlideReturnState({
          subTab: 'direct',
          directChatId: activeDirectChatId || null,
          scrollTop: explicitDmScrollTop ?? 0,
        });
      }
      setSearchOpen(false);
      setRoomMenuOpen(false);
      onChangeSubTab('notes');
    },
    [effectiveSubTab, activeDirectChatId, onChangeSubTab]
  );

  const handleReturnFromSlide = useCallback(() => {
    if (!slideReturnState) {
      onChangeSubTab('direct');
      return;
    }
    if (slideReturnState.subTab === 'messages') {
      pendingGroupRestoreScrollRef.current = slideReturnState.scrollTop;
      onChangeSubTab('messages');
    } else {
      setPendingDmRestoreScrollTop(slideReturnState.scrollTop);
      onChangeSubTab('direct');
      onChangeActiveDirectChatId(slideReturnState.directChatId);
    }
    setSlideReturnState(null);
  }, [slideReturnState, onChangeSubTab, onChangeActiveDirectChatId]);

  // Keep latest message pinned right above composer whenever timeline resizes (keyboard / multiline draft)
  useEffect(() => {
    if (effectiveSubTab !== 'messages') return;
    const el = scrollBoxRef.current;
    if (!el) return;

    wasNearBottomRef.current = true;
    window.requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (wasNearBottomRef.current || document.activeElement === inputRef.current) {
        el.scrollTop = el.scrollHeight;
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [effectiveSubTab]);

  // Keep latest sent message visible while composing draft or opening reply/attachment bars
  useEffect(() => {
    if (effectiveSubTab !== 'messages') return;
    const el = scrollBoxRef.current;
    if (!el) return;
    if (document.activeElement === inputRef.current || wasNearBottomRef.current) {
      window.requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    }
  }, [draft, replyTo, pendingAttachment, effectiveSubTab]);

  const handleComposerFocus = () => {
    wasNearBottomRef.current = true;
    scrollToBottom(false);
    focusTimersRef.current.forEach((id) => window.clearTimeout(id));
    focusTimersRef.current = [80, 220, 400].map((delay) =>
      window.setTimeout(() => {
        const el = scrollBoxRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
          setShowScrollBottom(false);
          setUnseenWhileScrolled(0);
        }
      }, delay)
    );
  };

  const handleTimelineScroll = () => {
    const el = scrollBoxRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const awayFromBottom = distanceFromBottom > 140;
    wasNearBottomRef.current = !awayFromBottom;
    setShowScrollBottom(awayFromBottom);
    if (!awayFromBottom) {
      setUnseenWhileScrolled(0);
    }
  };

  const formatDateDivider = (ts: ChatMessage['createdAt']): string => {
    const date = ts ? ts.toDate() : new Date();
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    const sameDay = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() &&
      a.getDate() === b.getDate();

    if (sameDay(date, today)) return tr('Leo', 'Today');
    if (sameDay(date, yesterday)) return tr('Jana', 'Yesterday');

    try {
      return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(date);
    } catch {
      return date.toLocaleDateString();
    }
  };

  const uploadResolvedChatFile = async (file: File) => {
    setUploading(true);
    try {
      const uploaded = await uploadChatFileToCloudinary(file);
      setPendingAttachment(uploaded);
      inputRef.current?.focus();
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kupakia faili.', 'Failed to upload file.'),
        'error'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleFileSelected = async (file: File | undefined) => {
    setAttachMenuOpen(false);
    if (!file) return;
    if (!user) {
      onSignIn('chat');
      return;
    }
    if (isSuspended && !isAdmin) {
      onToast(
        tr(
          'Akaunti yako imefungwa. Huwezi kutuma picha au nyaraka.',
          'Your account is suspended.'
        ),
        'error'
      );
      return;
    }

    if (file.type.startsWith('image/')) {
      setPendingCropImage(file);
      return;
    }

    await uploadResolvedChatFile(file);
  };

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user) {
      onSignIn('chat');
      return;
    }
    if (isKickedFromGroup) {
      onToast(
        tr('Umeondolewa kwenye kundi hili na msimamizi.', 'You were removed from this group.'),
        'error'
      );
      return;
    }
    if (groupSettings.isLocked && !isAdmin) {
      onToast(
        tr('Kundi limefungwa. Msimamizi pekee ndiye anaweza kutuma ujumbe.', 'Group is locked to admins only.'),
        'error'
      );
      return;
    }
    if (isSuspended && !isAdmin) {
      onToast(
        tr(
          'Akaunti yako imefungwa na mmiliki wa jukwaa.',
          'Your account has been closed by the platform owner.'
        ),
        'error'
      );
      return;
    }
    if (uploading) return;

    const cleanText = draft.trim();
    if (!cleanText && !pendingAttachment) return;

    // Capture payload & clear composer immediately so UI never stalls/loads
    const attachmentSnapshot = pendingAttachment;
    const replySnapshot = replyTo;
    const replyPreview = replySnapshot
      ? replySnapshot.text.trim() ||
        (replySnapshot.attachmentType === 'audio'
          ? `🎤 ${tr('Sauti', 'Voice')} (${formatAudioSeconds(replySnapshot.audioDurationSec)})`
          : replySnapshot.attachmentType === 'image'
            ? tr('📷 Picha', '📷 Photo')
            : `📄 ${replySnapshot.attachmentName || tr('Nyaraka', 'Document')}`)
      : '';

    const clientId = generateChatMessageId();
    const nowMs = Date.now();

    const optimisticMsg: OptimisticChatMessage = {
      id: clientId,
      senderId: user.uid,
      senderName: userDisplayName || user.displayName || 'Mwanachama',
      senderPhoto: userPhoto || user.photoURL || '',
      text: cleanText,
      attachmentType: attachmentSnapshot?.attachmentType || 'none',
      attachmentUrl: attachmentSnapshot?.url || '',
      attachmentName: attachmentSnapshot?.fileName || '',
      attachmentSize: attachmentSnapshot?.fileSize || 0,
      attachmentMime: attachmentSnapshot?.mimeType || '',
      replyToId: replySnapshot?.id || '',
      replyToSenderName: replySnapshot?.senderName || '',
      replyToPreview: replyPreview.slice(0, 160),
      isDeleted: false,
      createdAt: Timestamp.fromMillis(nowMs),
      updatedAt: Timestamp.fromMillis(nowMs),
      __localMs: nowMs,
    };

    setOptimisticMessages((prev) => [...prev, optimisticMsg]);
    setDraft('');
    setSlashMatch(null);
    setPendingAttachment(null);
    setReplyTo(null);
    setEmojiOpen(false);
    if (typingIdleTimerRef.current !== null) {
      window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    setMchartTyping(false, '', 'group');
    window.requestAnimationFrame(() => scrollToBottom(true));
    inputRef.current?.focus();

    void sendChatMessage(user, userDisplayName, {
      customId: clientId,
      text: cleanText,
      attachmentType: attachmentSnapshot?.attachmentType || 'none',
      attachmentUrl: attachmentSnapshot?.url || '',
      attachmentName: attachmentSnapshot?.fileName || '',
      attachmentSize: attachmentSnapshot?.fileSize || 0,
      attachmentMime: attachmentSnapshot?.mimeType || '',
      replyToId: replySnapshot?.id || '',
      replyToSenderName: replySnapshot?.senderName || '',
      replyToPreview: replyPreview.slice(0, 160),
    }).catch((err) => {
      setOptimisticMessages((prev) => prev.filter((m) => m.id !== clientId));
      if (cleanText && !draft.trim()) setDraft(cleanText);
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kutuma ujumbe.', 'Failed to send message.'),
        'error'
      );
    });
  };

  const handleSendVoiceNote = async (voice: {
    url: string;
    durationSec: number;
    fileName: string;
    fileSize: number;
    mimeType: string;
  }) => {
    if (!user || !canSendToGroup) return;
    const clientId = generateChatMessageId();
    const nowMs = Date.now();
    const replySnapshot = replyTo;
    const optimisticMsg: OptimisticChatMessage = {
      id: clientId,
      senderId: user.uid,
      senderName: userDisplayName || user.displayName || 'Mwanachama',
      senderPhoto: userPhoto || user.photoURL || '',
      text: '',
      attachmentType: 'audio',
      attachmentUrl: voice.url,
      attachmentName: voice.fileName,
      attachmentSize: voice.fileSize,
      attachmentMime: voice.mimeType,
      audioDurationSec: voice.durationSec,
      replyToId: replySnapshot?.id || '',
      replyToSenderName: replySnapshot?.senderName || '',
      replyToPreview: replySnapshot
        ? (replySnapshot.text.trim() || replySnapshot.attachmentName || '').slice(0, 160)
        : '',
      isDeleted: false,
      createdAt: Timestamp.fromMillis(nowMs),
      updatedAt: Timestamp.fromMillis(nowMs),
      __localMs: nowMs,
    };
    setOptimisticMessages((prev) => [...prev, optimisticMsg]);
    setReplyTo(null);
    window.requestAnimationFrame(() => scrollToBottom(true));
    try {
      await sendChatMessage(user, userDisplayName, {
        customId: clientId,
        text: '',
        attachmentType: 'audio',
        attachmentUrl: voice.url,
        attachmentName: voice.fileName,
        attachmentSize: voice.fileSize,
        attachmentMime: voice.mimeType,
        audioDurationSec: voice.durationSec,
        replyToId: replySnapshot?.id || '',
        replyToSenderName: replySnapshot?.senderName || '',
        replyToPreview: replySnapshot
          ? (replySnapshot.text.trim() || replySnapshot.attachmentName || '').slice(0, 160)
          : '',
      });
    } catch (err) {
      setOptimisticMessages((prev) => prev.filter((m) => m.id !== clientId));
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kutuma sauti.', 'Failed to send voice note.'),
        'error'
      );
    }
  };

  const handleExecuteClearAllChats = async () => {
    if (!isAdmin) return;
    const deletedCount = await clearAllChatMessages();
    setOptimisticMessages([]);
    onClearedAllChats?.();
    onToast(
      tr(
        `Uwanja umesafishwa! Ujumbe ${deletedCount} umefutwa.`,
        `Room cleared! ${deletedCount} messages removed.`
      )
    );
  };

  const handleConfirmDelete = (msg: ChatMessage) => {
    setPendingDeleteMsg(msg);
  };

  const jumpToMessage = (targetId: string) => {
    const el = document.getElementById(`chat-msg-${targetId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(targetId);
    window.setTimeout(() => {
      setHighlightedId((curr) => (curr === targetId ? null : curr));
    }, 1800);
  };

  const handleShareMchartLink = async () => {
    const shareUrl =
      effectiveSubTab === 'notes'
        ? `${window.location.origin}/?tab=mchart&view=notes`
        : `${window.location.origin}/?tab=mchart`;
    const shareTitle =
      effectiveSubTab === 'notes'
        ? tr('Malosha Forums · Mchart Slide', 'Malosha Forums · Mchart Slide')
        : tr('Malosha Forums · Mchart', 'Malosha Forums · Mchart');
    const shareText =
      effectiveSubTab === 'notes'
        ? tr(
            'Soma slide na mafaili muhimu ya Malosha Forums moja kwa moja kwenye simu yako!',
            'Read official study slides and archive files on Malosha Forums!'
          )
        : tr(
            'Karibu tuwasiliane moja kwa moja kwenye Mchart ya Malosha Forums!',
            'Join us directly on Malosha Forums Mchart!'
          );

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast(
        tr(
          'Kiungo cha Mchart kimenakiliwa! Tuma kwa marafiki wajiunge moja kwa moja.',
          'Mchart link copied! Share it so friends join Mchart directly.'
        )
      );
    } catch {
      onToast(shareUrl);
    }
  };

  const isKeyboardUp = keyboardOpenProp ?? viewportMetrics.keyboardOpen;

  // Global Header is hidden inside Mchart so Mchart starts cleanly at top: 0
  const shellStyle: React.CSSProperties = viewportMetrics.isMobile
    ? {
        top: `${Math.max(0, viewportMetrics.offsetTop)}px`,
        height: isKeyboardUp
          ? `${Math.round(viewportMetrics.height)}px`
          : `calc(${Math.round(viewportMetrics.height)}px - 60px - env(safe-area-inset-bottom, 0px))`,
      }
    : {
        top: 0,
        height: '100dvh',
      };

  const latestGroupMessage = useMemo(() => {
    if (messages.length === 0) return null;
    return messages.reduce<ChatMessage | null>((latest, cur) => {
      if (!latest) return cur;
      const lm = latest.createdAt ? latest.createdAt.toMillis() : 0;
      const cm = cur.createdAt ? cur.createdAt.toMillis() : 0;
      return cm > lm ? cur : latest;
    }, null);
  }, [messages]);

  const insideDmRoom = Boolean(user && effectiveSubTab === 'direct' && activeDirectThread);
  const insideGroupRoom = Boolean(user && effectiveSubTab === 'messages');
  const hasInlineOverlay = Boolean(
    pendingGroupInvite ||
      groupInfoOpen ||
      pendingCropImage ||
      lightboxImage ||
      activePdfDoc ||
      (user && forwardingMsg) ||
      infoMsg ||
      editingMsg
  );

  return (
    <div
      style={shellStyle}
      className="fixed inset-x-0 z-30 mx-auto flex max-w-4xl flex-col overflow-hidden bg-[#EFEAE2] md:bg-transparent md:px-6 md:py-3"
    >
      <section
        aria-label={tr('Mchart ya Jamii ya Malosha', 'Malosha Community Mchart')}
        className="relative flex h-full min-h-0 flex-col overflow-hidden border-slate-200 bg-[#EFEAE2] shadow-sm md:rounded-2xl md:border"
      >
        <div className={hasInlineOverlay ? 'hidden' : 'flex h-full min-h-0 flex-col'}>
        {/* Top Chrome: Hidden when inside 1-on-1 DM room; Group Room switches cleanly between WhatsApp white header & Contextual Long-Press Selection Bar with top-right 3 dots */}
        {!insideDmRoom && insideGroupRoom && (
          <header
            className={`relative z-30 shrink-0 ${
              selectedMsg
                ? 'bg-[#075E54] text-white'
                : 'border-b border-slate-200 bg-white text-[#111B21]'
            }`}
          >
            {selectedMsg ? (
              <div className="flex items-center justify-between gap-1.5 px-2.5 py-2 sm:px-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMsg(null);
                      setSelectionMenuOpen(false);
                    }}
                    aria-label={tr('Ondoa uteuzi', 'Deselect message')}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/15"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <span className="text-base font-bold tabular-nums">1</span>
                </div>

                <div className="flex items-center gap-0.5 sm:gap-1">
                  {!selectedMsg.isDeleted && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTo(selectedMsg);
                        setSelectedMsg(null);
                        setSelectionMenuOpen(false);
                        inputRef.current?.focus();
                      }}
                      title={tr('Jibu', 'Reply')}
                      aria-label={tr('Jibu ujumbe', 'Reply')}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15"
                    >
                      <ReplyIcon className="h-5 w-5" />
                    </button>
                  )}
                  {!selectedMsg.isDeleted && Boolean(selectedMsg.text.trim() || selectedMsg.attachmentName || selectedMsg.attachmentUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        const payloadText =
                          selectedMsg.text.trim() ||
                          selectedMsg.attachmentName ||
                          selectedMsg.attachmentUrl;
                        setSelectedMsg(null);
                        setSelectionMenuOpen(false);
                        if (payloadText) {
                          void navigator.clipboard?.writeText(payloadText).then(() => {
                            onToast(tr('Ujumbe umenakiliwa!', 'Message copied!'));
                          }).catch(() => {});
                        }
                      }}
                      title={tr('Nakili', 'Copy')}
                      aria-label={tr('Nakili ujumbe', 'Copy')}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15"
                    >
                      <Copy className="h-4.5 w-4.5" />
                    </button>
                  )}
                  {!selectedMsg.isDeleted && user && (
                    <button
                      type="button"
                      onClick={() => {
                        setForwardingMsg(selectedMsg);
                        setSelectedMsg(null);
                        setSelectionMenuOpen(false);
                      }}
                      title={tr('Sambaza', 'Forward')}
                      aria-label={tr('Sambaza ujumbe', 'Forward')}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15"
                    >
                      <Forward className="h-5 w-5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDeleteMsg(selectedMsg);
                      setSelectedMsg(null);
                      setSelectionMenuOpen(false);
                    }}
                    title={tr('Futa', 'Delete')}
                    aria-label={tr('Futa ujumbe', 'Delete')}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15"
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>

                  {/* Top-Right Three Dots (⋮) Selection Menu */}
                  <div className="relative" ref={selectionMenuRef}>
                    <button
                      type="button"
                      onClick={() => setSelectionMenuOpen((prev) => !prev)}
                      aria-label={tr('Chaguzi za ujumbe', 'Message options')}
                      aria-expanded={selectionMenuOpen}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15"
                    >
                      <MoreVertical className="h-5 w-5" />
                    </button>

                    {selectionMenuOpen && (
                      <div className="absolute top-11 right-0 z-50 max-h-[70vh] w-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-900 shadow-xl">
                        {!selectedMsg.isDeleted && selectedMsg.senderId === user?.uid && (
                          <button
                            type="button"
                            onClick={() => {
                              setInfoMsg(selectedMsg);
                              setSelectedMsg(null);
                              setSelectionMenuOpen(false);
                            }}
                            className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                          >
                            <Info className="h-4 w-4 text-[#075E54]" />
                            <span>{tr('Waliosoma / Taarifa', 'Info (Read by)')}</span>
                          </button>
                        )}
                        {!selectedMsg.isDeleted && (
                          <button
                            type="button"
                            onClick={() => {
                              setForwardingMsg(selectedMsg);
                              setSelectedMsg(null);
                              setSelectionMenuOpen(false);
                            }}
                            className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                          >
                            <Forward className="h-4 w-4 text-[#075E54]" />
                            <span>{tr('Sambaza (Forward)', 'Forward')}</span>
                          </button>
                        )}
                        {!selectedMsg.isDeleted &&
                          selectedMsg.senderId === user?.uid &&
                          Boolean(selectedMsg.text.trim()) && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsg(selectedMsg);
                                setSelectedMsg(null);
                                setSelectionMenuOpen(false);
                              }}
                              className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                            >
                              <Edit3 className="h-4 w-4 text-[#075E54]" />
                              <span>{tr('Hariri Ujumbe', 'Edit message')}</span>
                            </button>
                          )}
                        {!selectedMsg.isDeleted &&
                          Boolean(
                            selectedMsg.text.trim() ||
                              selectedMsg.attachmentName ||
                              selectedMsg.attachmentUrl
                          ) && (
                            <button
                              type="button"
                              onClick={() => {
                                const payloadText =
                                  selectedMsg.text.trim() ||
                                  selectedMsg.attachmentName ||
                                  selectedMsg.attachmentUrl;
                                setSelectedMsg(null);
                                setSelectionMenuOpen(false);
                                if (payloadText) {
                                  void navigator.clipboard
                                    ?.writeText(payloadText)
                                    .then(() =>
                                      onToast(tr('Ujumbe umenakiliwa!', 'Message copied!'))
                                    )
                                    .catch(() => {});
                                }
                              }}
                              className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                            >
                              <Copy className="h-4 w-4 text-[#075E54]" />
                              <span>{tr('Nakili (Copy)', 'Copy')}</span>
                            </button>
                          )}
                        {!selectedMsg.isDeleted && (
                          <button
                            type="button"
                            onClick={() => {
                              setReactionPickerForId(selectedMsg.id);
                              setSelectedMsg(null);
                              setSelectionMenuOpen(false);
                            }}
                            className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                          >
                            <Smile className="h-4 w-4 text-[#075E54]" />
                            <span>{tr('Weka Emoji', 'Add Reaction')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPendingDeleteMsg(selectedMsg);
                            setSelectedMsg(null);
                            setSelectionMenuOpen(false);
                          }}
                          className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>{tr('Futa Ujumbe', 'Delete')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-2 py-2 sm:px-4">
                <div className="flex min-w-0 flex-1 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeSubTab('direct');
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    aria-label={tr('Rudi kwenye orodha ya chats', 'Back to chats list')}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#111B21] hover:bg-slate-100"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setGroupInfoOpen(true)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 py-0.5 text-left transition-colors hover:bg-slate-50"
                  >
                    {groupSettings.groupPhotoUrl ? (
                      <img
                        src={groupSettings.groupPhotoUrl}
                        alt={groupSettings.groupName}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#075E54] text-white">
                        <Users className="h-5 w-5 text-[#25D366]" aria-hidden="true" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h1 className="truncate text-[15px] font-bold text-[#111B21]">
                          {groupSettings.groupName}
                        </h1>
                        {groupSettings.isLocked && (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                        )}
                      </div>
                      <p className="truncate text-[12px] text-[#667781]">
                        {typingStatusLabel ? (
                          <span className="font-semibold text-[#1DAB61]">{typingStatusLabel}</span>
                        ) : onlineCount > 0 || activeParticipantCount > 0 ? (
                          <span>
                            {onlineCount > 0 ? `${onlineCount} online · ` : ''}
                            {tr(
                              `Wanachama ${mergedMemberCandidates.length}`,
                              `${mergedMemberCandidates.length} members`
                            )}
                          </span>
                        ) : (
                          <span>{tr('Gusa kuona taarifa za kundi', 'Tap here for group info')}</span>
                        )}
                      </p>
                    </div>
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => openSlideFromCurrentContext()}
                    title={tr('Fungua Slide', 'Open Slide')}
                    aria-label={tr('Fungua Slide', 'Open Slide')}
                    className="relative inline-flex h-9 items-center gap-1 rounded-full bg-[#E7FCEB] px-2.5 text-[11px] font-bold text-[#075E54] transition-colors hover:bg-[#D5F7DC]"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Slide</span>
                    {unreadNotesCount > 0 && (
                      <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#1DAB61] px-1 text-[9.5px] font-extrabold text-white tabular-nums">
                        {unreadNotesCount > 99 ? '99+' : unreadNotesCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen((prev) => !prev);
                      if (searchOpen) setSearchQuery('');
                    }}
                    aria-label={tr('Tafuta kwenye Mchart', 'Search Mchart')}
                    aria-expanded={searchOpen}
                    className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
                      searchOpen ? 'bg-slate-100 text-[#075E54]' : 'text-[#54656F] hover:bg-slate-100'
                    }`}
                  >
                    {searchOpen ? <X className="h-4.5 w-4.5" /> : <Search className="h-4.5 w-4.5" />}
                  </button>

                  <div className="relative" ref={roomMenuRef}>
                    <button
                      type="button"
                      onClick={() => setRoomMenuOpen((prev) => !prev)}
                      aria-label={tr('Menyu ya kundi', 'Group menu')}
                      aria-expanded={roomMenuOpen}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-[#54656F] hover:bg-slate-100"
                    >
                      <MoreVertical className="h-5 w-5" />
                    </button>

                    {roomMenuOpen && (
                      <div className="absolute top-11 right-0 z-50 max-h-[70vh] w-56 overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-900 shadow-xl">
                        <button
                          type="button"
                          onClick={() => openSlideFromCurrentContext()}
                          className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                        >
                          <BookOpen className="h-4 w-4 text-[#075E54]" />
                          <span>{tr('Fungua Slide (Mafaili)', 'Open Slide Library')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRoomMenuOpen(false);
                            setGroupInfoOpen(true);
                          }}
                          className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                        >
                          {isAdmin ? (
                            <Settings className="h-4 w-4 text-[#075E54]" />
                          ) : (
                            <Info className="h-4 w-4 text-[#075E54]" />
                          )}
                          <span>{tr('Taarifa & Mipangilio ya Kundi', 'Group Info & Settings')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMuted = !soundMuted;
                            setChatSoundMuted(nextMuted);
                            setSoundMuted(nextMuted);
                            setRoomMenuOpen(false);
                            onToast(
                              nextMuted
                                ? tr('Sauti ya Mchart imezimwa.', 'Mchart sound muted.')
                                : tr('Sauti ya Mchart imewashwa!', 'Mchart notification sound on!')
                            );
                          }}
                          className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                        >
                          {soundMuted ? (
                            <Volume2 className="h-4 w-4 text-[#1DAB61]" />
                          ) : (
                            <VolumeX className="h-4 w-4 text-slate-600" />
                          )}
                          <span>
                            {soundMuted
                              ? tr('Washa Sauti ya Ujumbe', 'Unmute Notification Sound')
                              : tr('Zima Sauti ya Ujumbe', 'Mute Notification Sound')}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {searchOpen && !selectedMsg && (
              <div className="border-t border-slate-100 bg-slate-50 px-3.5 py-2 sm:px-5">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr(
                      'Tafuta ujumbe, jina au faili...',
                      'Search message, name or file...'
                    )}
                    className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-[#075E54] sm:text-sm"
                  />
                </div>
              </div>
            )}
          </header>
        )}

        {!insideDmRoom && !insideGroupRoom && (
          <header className="relative z-30 shrink-0 touch-none bg-[#075E54] text-white">
            <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-5 sm:py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {onBackToForum && (
                  <button
                    type="button"
                    onClick={onBackToForum}
                    aria-label={tr('Rudi Jukwaani', 'Back to Forum')}
                    className="inline-flex h-9 items-center gap-1 rounded-full bg-white/12 px-2.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">{tr('Jukwaa', 'Forum')}</span>
                  </button>
                )}
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25">
                  <MessageCircle className="h-4.5 w-4.5 text-[#25D366]" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate font-display text-sm font-bold text-white sm:text-base">
                    Malosha Mchart
                  </h1>
                  <p className="truncate text-[11px] text-emerald-100/90">
                    {!user
                      ? tr('Huduma ya Wanachama Waliosajiliwa Pekee', 'Registered Members Only')
                      : effectiveSubTab === 'notes'
                        ? tr(
                            `Slide ${notes.length} · Mafaili ya kusoma kwenye simu`,
                            `${notes.length} slides · Mobile reader & archive files`
                          )
                        : effectiveSubTab === 'diary'
                          ? tr(
                              'My Private Diary · Notes, Vikao, Maombi, Mahubiri & Mafaili',
                              'My Private Diary · Notes, Meetings, Prayers, Sermons & Files'
                            )
                          : tr(
                              `Online ${onlineCount} · Kundi, Binafsi (DM) & Status`,
                              `${onlineCount} online · Group, Private DMs & Status`
                            )}
                  </p>
                </div>
              </div>

              {user && (
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setGroupInfoOpen(true)}
                    title={tr('Mipangilio ya Kundi', 'Group Info & Settings')}
                    aria-label={tr('Mipangilio ya Kundi', 'Group Info & Settings')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/12 px-2.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
                  >
                    <Users className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                    <span className="hidden sm:inline">{tr('Kundi', 'Group')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareMchartLink()}
                    title={tr('Shiriki kiungo cha Mchart', 'Share direct Mchart link')}
                    aria-label={tr('Shiriki kiungo cha Mchart', 'Share direct Mchart link')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-3 text-xs font-bold text-white transition-colors hover:bg-white/25"
                  >
                    <Share2 className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                    <span className="hidden sm:inline">{tr('Shiriki', 'Share')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Clean 3-Tab Bar: Chats | Slide | Private Diary */}
            {user && (
              <nav
                aria-label={tr('Vipengele vya Mchart', 'Mchart sections')}
                className="grid grid-cols-3 border-t border-white/10 bg-[#064E46]/70"
              >
                <button
                  type="button"
                  onClick={() => {
                    onChangeSubTab('direct');
                    setSearchOpen(false);
                  }}
                  aria-current={effectiveSubTab === 'direct' ? 'page' : undefined}
                  className={`relative flex min-h-[42px] items-center justify-center gap-1.5 border-b-[3px] px-2 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:px-3 sm:text-sm ${
                    effectiveSubTab === 'direct'
                      ? 'border-[#25D366] text-white'
                      : 'border-transparent text-emerald-100/75 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{tr('Chats', 'Chats')}</span>
                  {unreadDirectCount + (isKickedFromGroup ? 0 : groupUnreadCount) > 0 && (
                    <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25D366] px-1 text-[10px] font-extrabold text-[#064E46] tabular-nums">
                      {unreadDirectCount + (isKickedFromGroup ? 0 : groupUnreadCount) > 99
                        ? '99+'
                        : unreadDirectCount + (isKickedFromGroup ? 0 : groupUnreadCount)}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onChangeSubTab('notes');
                    setSearchOpen(false);
                  }}
                  aria-current={effectiveSubTab === 'notes' ? 'page' : undefined}
                  className={`relative flex min-h-[42px] items-center justify-center gap-1.5 border-b-[3px] px-2 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:px-3 sm:text-sm ${
                    effectiveSubTab === 'notes'
                      ? 'border-[#25D366] text-white'
                      : 'border-transparent text-emerald-100/75 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{tr('Slide', 'Slide')}</span>
                  {unreadNotesCount > 0 ? (
                    <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25D366] px-1 text-[10px] font-extrabold text-[#064E46] tabular-nums">
                      {unreadNotesCount > 99 ? '99+' : unreadNotesCount}
                    </span>
                  ) : notes.length > 0 ? (
                    <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-100 tabular-nums">
                      {notes.length}
                    </span>
                  ) : null}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onChangeSubTab('diary');
                    setSearchOpen(false);
                  }}
                  aria-current={effectiveSubTab === 'diary' ? 'page' : undefined}
                  className={`relative flex min-h-[42px] items-center justify-center gap-1.5 border-b-[3px] px-2 py-2 text-xs font-bold whitespace-nowrap transition-colors sm:px-3 sm:text-sm ${
                    effectiveSubTab === 'diary'
                      ? 'border-[#25D366] text-white'
                      : 'border-transparent text-emerald-100/75 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <NotebookPen className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">My Diary</span>
                  <Lock className="h-3 w-3 shrink-0 text-[#25D366]" aria-hidden="true" />
                </button>
              </nav>
            )}
          </header>
        )}

        {!user ? (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[#EFEAE2] px-6 py-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#075E54]/12 text-[#075E54] ring-1 ring-[#075E54]/20">
              <Lock className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-slate-900 sm:text-xl">
              {tr('Mchart ni kwa Wanachama Wenye Akaunti Pekee', 'Mchart Is for Signed-In Members Only')}
            </h2>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-600 sm:text-sm">
              {tr(
                'Kwa usalama na faragha ya wanachama, huwezi kuona mazungumzo binafsi, kundi, status, wala slide bila kuingia au kufungua akaunti ya Malosha Forums.',
                'To protect community privacy, Private chats, Group chat, Status updates, and Slides cannot be viewed or accessed without a Malosha Forums account.'
              )}
            </p>
            <button
              type="button"
              onClick={() => onSignIn('chat')}
              className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#075E54] px-6 py-2.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-[#064E46]"
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Ingia / Fungua Akaunti', 'Sign In / Create Account')}</span>
            </button>
          </div>
        ) : effectiveSubTab === 'diary' ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            <MchartDiaryView
              user={user}
              userDisplayName={userDisplayName}
              isSuspended={isSuspended}
              onSignIn={() => onSignIn('chat')}
              onToast={onToast}
              onRequestConfirm={onRequestConfirm}
            />
          </div>
        ) : effectiveSubTab === 'notes' ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            <MchartNotesView
              notes={notes}
              loading={loadingNotes}
              user={user}
              userDisplayName={userDisplayName}
              isAdmin={isAdmin}
              isSuspended={isSuspended}
              readNoteIds={readNoteIds}
              onMarkNoteRead={onMarkNoteRead}
              onReturnFromSlide={slideReturnState ? handleReturnFromSlide : undefined}
              onSignIn={() => onSignIn('chat')}
              onToast={onToast}
              onRequestConfirm={onRequestConfirm}
            />
          </div>
        ) : effectiveSubTab === 'direct' ? (
          <div className="min-h-0 flex-1 overflow-hidden">
            {activeDirectThread ? (
              <MchartDirectRoom
                thread={activeDirectThread}
                user={user}
                userDisplayName={userDisplayName}
                userPhoto={userPhoto}
                isSuspended={isSuspended}
                memberCandidates={mergedMemberCandidates}
                groupSettings={groupSettings}
                canSendToGroup={canSendToGroup}
                onBackToInbox={() => onChangeActiveDirectChatId(null)}
                onOpenSlide={(scrollTop) => openSlideFromCurrentContext(scrollTop)}
                unreadSlideCount={unreadNotesCount}
                restoreScrollTop={pendingDmRestoreScrollTop}
                onClearRestoreScroll={() => setPendingDmRestoreScrollTop(null)}
                onToast={onToast}
              />
            ) : (
              <MchartDirectInbox
                user={user}
                userDisplayName={userDisplayName}
                userPhoto={userPhoto}
                isSuspended={isSuspended}
                threads={directChats}
                memberCandidates={mergedMemberCandidates}
                statuses={statuses}
                loadingStatuses={loadingStatuses}
                groupSettings={groupSettings}
                latestGroupMessage={latestGroupMessage}
                groupReadCursors={groupReadCursors}
                groupUnreadCount={groupUnreadCount}
                groupTypingLabel={typingStatusLabel}
                isKickedFromGroup={isKickedFromGroup}
                onOpenGroupChat={() => onChangeSubTab('messages')}
                onOpenSlide={() => openSlideFromCurrentContext()}
                unreadSlideCount={unreadNotesCount}
                onSelectThread={(thread) => onChangeActiveDirectChatId(thread.chatId)}
                onStartPrivateChatWith={(target) => handleStartPrivateChatWith(target)}
                onSwitchToGroup={() => onChangeSubTab('messages')}
                onSignIn={onSignIn}
                onToast={onToast}
              />
            )}
          </div>
        ) : isKickedFromGroup ? (
          <div className="flex flex-1 flex-col items-center justify-center bg-[#EFEAE2] px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-100 text-red-700">
              <Ban className="h-7 w-7" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-900">
              {tr('Umeondolewa Kwenye Kundi', 'Removed From Group')}
            </h3>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-600">
              {tr(
                'Msimamizi amekuondoa kwenye kundi hili kwa sasa. Bado unaweza kutumia mazungumzo binafsi (DM) na Slide.',
                'An administrator removed you from this group. You can still use Private Chats (DM) and Slide.'
              )}
            </p>
            <button
              type="button"
              onClick={() => onChangeSubTab('direct')}
              className="mt-5 rounded-xl bg-[#075E54] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#064E46]"
            >
              {tr('Rudi Kwenye Chats', 'Back to Chats')}
            </button>
          </div>
        ) : (
          <>
            {/* Scrollable WhatsApp Chat Canvas with subtle "malosha forums" watermark */}
            <div className="bg-mchart-watermark relative z-0 min-h-0 flex-1 overflow-hidden">
              <div
                ref={scrollBoxRef}
                onScroll={handleTimelineScroll}
                className="h-full touch-pan-y overflow-y-auto overscroll-contain px-2.5 py-2 sm:px-5 sm:py-3"
              >
            {groupSettings.disappearAfterSeconds > 0 && (
              <div className="mb-2.5 flex justify-center">
                <button
                  type="button"
                  onClick={() => setGroupInfoOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-[#54656F] shadow-xs"
                >
                  <Clock className="h-3 w-3 text-[#1DAB61]" aria-hidden="true" />
                  <span>
                    {tr(
                      `Ujumbe unaofutika: ${formatDisappearLabel(groupSettings.disappearAfterSeconds, tr)}`,
                      `Disappearing: ${formatDisappearLabel(groupSettings.disappearAfterSeconds, tr)}`
                    )}
                  </span>
                </button>
              </div>
            )}

            {hiddenGroupOlderCount > 0 && !showOlderHistory && !searchQuery.trim() && (
              <div className="mb-2.5 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowOlderHistory(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/95 px-3.5 py-1.5 text-[11px] font-bold text-[#075E54] shadow-xs transition-colors hover:bg-emerald-50"
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {tr(
                      `Onyesha mazungumzo ya siku zilizopita (${hiddenGroupOlderCount})`,
                      `Show older history (${hiddenGroupOlderCount})`
                    )}
                  </span>
                </button>
              </div>
            )}

            {loading && visibleGroupMessages.length === 0 ? (
              <div className="space-y-3 py-6">
                <div className="h-14 w-3/4 rounded-2xl bg-white/70 animate-pulse" />
                <div className="ml-auto h-12 w-2/3 rounded-2xl bg-[#D9FDD3]/70 animate-pulse" />
                <div className="h-16 w-4/5 rounded-2xl bg-white/70 animate-pulse" />
              </div>
            ) : visibleGroupMessages.length === 0 ? (
              <div className="mx-auto my-10 max-w-sm rounded-2xl bg-white/90 px-5 py-7 text-center shadow-xs">
                <Users className="mx-auto h-8 w-8 text-[#075E54]" aria-hidden="true" />
                <p className="mt-2.5 text-sm font-bold text-slate-900">
                  {searchQuery.trim()
                    ? tr('Hakuna ujumbe unaolingana na utafutaji.', 'No matching messages.')
                    : tr('Anzisha Mazungumzo ya Jamii!', 'Start the Community Chat!')}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {tr(
                    'Kuwa wa kwanza kusalimia wanachama wote au kutuma picha na nyaraka.',
                    'Be the first to greet members or share a photo or document.'
                  )}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {visibleGroupMessages.map((msg, idx) => {
                  const prev = idx > 0 ? visibleGroupMessages[idx - 1] : null;
                  const showDateDivider =
                    !prev || formatDateKey(prev.createdAt) !== formatDateKey(msg.createdAt);
                  const isOwn = Boolean(user && msg.senderId === user.uid);
                  const isSameSenderAsPrev =
                    Boolean(prev) &&
                    !showDateDivider &&
                    prev?.senderId === msg.senderId &&
                    !prev?.isDeleted;
                  const canDelete = Boolean(user && !msg.isDeleted && (isOwn || isAdmin));
                  const docBadge =
                    msg.attachmentType === 'document'
                      ? getDocBadgeInfo(msg.attachmentName, msg.attachmentMime)
                      : null;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDateDivider && (
                        <div className="my-3 flex justify-center">
                          <span className="rounded-lg bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#54656F] shadow-xs">
                            {formatDateDivider(msg.createdAt)}
                          </span>
                        </div>
                      )}

                      <WhatsAppMessageRow
                        id={`chat-msg-${msg.id}`}
                        isOwn={isOwn}
                        isSelected={selectedMsg?.id === msg.id}
                        selectionActive={Boolean(selectedMsg)}
                        disableSwipe={msg.isDeleted || !user}
                        onSwipeReply={() => {
                          if (!user) {
                            onSignIn('chat');
                            return;
                          }
                          setReplyTo(msg);
                          setSelectedMsg(null);
                          inputRef.current?.focus();
                        }}
                        onSelect={() => {
                          setSelectedMsg((curr) => (curr?.id === msg.id ? null : msg));
                          setSelectionMenuOpen(false);
                          setRoomMenuOpen(false);
                        }}
                        onLongPress={() => {
                          setSelectedMsg(msg);
                          setSelectionMenuOpen(false);
                          setRoomMenuOpen(false);
                        }}
                        className={isSameSenderAsPrev ? 'mt-0.5' : 'mt-2'}
                      >
                        {/* Sender Avatar for incoming messages */}
                        {!isOwn && (
                          <div className="w-8 shrink-0">
                            {!isSameSenderAsPrev ? (
                              <Avatar
                                name={msg.senderName}
                                photoURL={msg.senderPhoto}
                                uid={msg.senderId}
                                showOnlineIndicator
                                size="sm"
                              />
                            ) : null}
                          </div>
                        )}

                        <div
                          className={`relative max-w-[84%] rounded-2xl px-3 py-1.5 shadow-xs transition-all sm:max-w-[70%] ${
                            isOwn
                              ? `bg-[#D9FDD3] text-[#111B21] ${
                                  isSameSenderAsPrev ? '' : 'rounded-tr-xs'
                                }`
                              : `bg-white text-[#111B21] ${
                                  isSameSenderAsPrev ? '' : 'rounded-tl-xs'
                                }`
                          } ${
                            highlightedId === msg.id ? 'ring-2 ring-[#25D366] ring-offset-1' : ''
                          }`}
                        >
                          {/* Subtle Desktop Hover Chevron OR Visible 3-Dots Trigger When Long-Pressed */}
                          {user && (
                            <button
                              type="button"
                              data-message-menu-trigger="true"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedMsg(msg);
                                setSelectionMenuOpen((prev) =>
                                  selectedMsg?.id === msg.id ? !prev : true
                                );
                              }}
                              aria-label={tr('Chaguzi za ujumbe', 'Message options')}
                              className={
                                selectedMsg?.id === msg.id
                                  ? 'absolute -top-2.5 right-1 z-20 flex h-7 w-7 items-center justify-center rounded-full bg-[#075E54] text-white shadow-md ring-2 ring-white transition-transform active:scale-95'
                                  : `absolute top-1 right-1 z-10 hidden h-6 w-6 items-center justify-center rounded-full shadow-xs sm:group-hover:flex ${
                                      isOwn
                                        ? 'bg-[#D9FDD3]/95 text-[#54656F]'
                                        : 'bg-white/95 text-[#54656F]'
                                    }`
                              }
                            >
                              {selectedMsg?.id === msg.id ? (
                                <MoreVertical className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                          {/* Sender Name + Verification Badge + Online + Quick 1-on-1 DM */}
                          {!isOwn && !isSameSenderAsPrev && (
                            <div className="mb-1 flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleStartPrivateChatWith({
                                    uid: msg.senderId,
                                    displayName: msg.senderName,
                                    photoURL: msg.senderPhoto,
                                  })
                                }
                                title={tr(
                                  `Chati binafsi na ${msg.senderName}`,
                                  `Message ${msg.senderName} privately`
                                )}
                                className={`truncate text-xs font-bold hover:underline ${getSenderColorClass(
                                  msg.senderId
                                )}`}
                              >
                                <AuthorName uid={msg.senderId} fallback={msg.senderName} />
                              </button>
                              <AuthorVerificationBadge uid={msg.senderId} size="xs" />
                              <OnlineStatusPill uid={msg.senderId} />
                            </div>
                          )}

                          {msg.isDeleted ? (
                            <div className="flex items-center gap-1.5 py-0.5 text-xs italic text-slate-500">
                              <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{tr('Ujumbe huu umefutwa', 'This message was deleted')}</span>
                            </div>
                          ) : (
                            <>
                              {msg.forwardedFromName && (
                                <div className="mb-1 flex items-center gap-1 text-[10px] italic text-slate-500">
                                  <Forward className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span>{tr('Umesambazwa', 'Forwarded')}</span>
                                </div>
                              )}
                              {/* Quoted Reply Header */}
                              {msg.replyToId && (
                                <button
                                  type="button"
                                  onClick={() => jumpToMessage(msg.replyToId)}
                                  className={`mb-1.5 block w-full rounded-lg border-l-4 px-2.5 py-1.5 text-left transition-colors ${
                                    isOwn
                                      ? 'border-[#00A884] bg-[#CBEFC5] hover:bg-[#C2E9BC]'
                                      : 'border-[#075E54] bg-slate-100 hover:bg-slate-200/80'
                                  }`}
                                >
                                  <p className="truncate text-[11px] font-bold text-[#075E54]">
                                    {msg.replyToSenderName || tr('Mwanachama', 'Member')}
                                  </p>
                                  <p className="line-clamp-2 text-[11px] text-slate-700">
                                    {msg.replyToPreview || tr('Ujumbe', 'Message')}
                                  </p>
                                </button>
                              )}

                              {/* Voice Note Attachment */}
                              {msg.attachmentType === 'audio' && msg.attachmentUrl && (
                                <VoiceNoteBubble
                                  url={msg.attachmentUrl}
                                  durationSec={msg.audioDurationSec}
                                  isOwn={isOwn}
                                />
                              )}

                              {/* Image Attachment */}
                              {msg.attachmentType === 'image' && msg.attachmentUrl && (
                                <div className="mb-1.5 overflow-hidden rounded-xl border border-black/10 bg-slate-100">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightboxImage({
                                        url: msg.attachmentUrl,
                                        name: msg.attachmentName || 'Picha ya Gumzo',
                                      })
                                    }
                                    className="block w-full focus-visible:outline-2 focus-visible:outline-[#075E54]"
                                  >
                                    <img
                                      src={optimizeCloudinaryUrl(msg.attachmentUrl, 640)}
                                      alt={msg.attachmentName || tr('Picha iliyotumwa', 'Shared photo')}
                                      loading="lazy"
                                      decoding="async"
                                      referrerPolicy="no-referrer"
                                      className="block h-auto w-full"
                                    />
                                  </button>
                                </div>
                              )}

                              {/* Document Attachment Card */}
                              {msg.attachmentType === 'document' &&
                                msg.attachmentUrl &&
                                docBadge && (() => {
                                  const isPdfDoc = docBadge.ext === 'PDF';
                                  const isBusy = downloadingDocId === msg.id;
                                  const handleDocDownload = async () => {
                                    if (downloadingDocId) return;
                                    setDownloadingDocId(msg.id);
                                    try {
                                      await downloadChatAttachmentFile(
                                        msg.attachmentUrl,
                                        msg.attachmentName || (isPdfDoc ? 'nyaraka.pdf' : 'faili'),
                                        msg.attachmentMime
                                      );
                                      onToast(
                                        tr(
                                          'Faili limepakuliwa kwenye simu yako!',
                                          'File saved to your device!'
                                        )
                                      );
                                    } catch (err) {
                                      onToast(
                                        err instanceof Error
                                          ? err.message
                                          : tr('Imeshindwa kupakua faili.', 'Failed to download file.'),
                                        'error'
                                      );
                                    } finally {
                                      setDownloadingDocId(null);
                                    }
                                  };
                                  return (
                                    <div
                                      className={`mb-1.5 overflow-hidden rounded-xl border transition-colors ${
                                        isOwn
                                          ? 'border-[#B6E2AE] bg-[#CBEFC5]/75'
                                          : 'border-slate-200 bg-slate-50'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 p-2.5">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (isPdfDoc) {
                                              setActivePdfDoc({
                                                url: msg.attachmentUrl,
                                                name: msg.attachmentName || 'nyaraka.pdf',
                                              });
                                            } else {
                                              void handleDocDownload();
                                            }
                                          }}
                                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus:outline-none"
                                        >
                                          <div
                                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[10px] font-extrabold ${docBadge.bgClass}`}
                                          >
                                            {docBadge.ext}
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <p className="truncate text-xs font-semibold text-slate-900">
                                              {msg.attachmentName || tr('Nyaraka', 'Document')}
                                            </p>
                                            <p className="text-[11px] text-slate-600">
                                              {formatFileSize(msg.attachmentSize)}
                                              {isPdfDoc
                                                ? ` · ${tr('Gusa kufungua', 'Tap to open')}`
                                                : ` · ${tr('Gusa kupakua', 'Tap to download')}`}
                                            </p>
                                          </div>
                                        </button>
                                        <div className="flex shrink-0 items-center gap-1.5">
                                          {isPdfDoc && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setActivePdfDoc({
                                                  url: msg.attachmentUrl,
                                                  name: msg.attachmentName || 'nyaraka.pdf',
                                                })
                                              }
                                              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#075E54] px-2.5 text-[11px] font-bold text-white hover:bg-[#064E46]"
                                            >
                                              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                              <span>{tr('Fungua', 'Open')}</span>
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => void handleDocDownload()}
                                            aria-label={tr('Pakua faili kwenye simu', 'Download file')}
                                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#075E54]/30 bg-white px-2.5 text-[11px] font-bold text-[#075E54] hover:bg-emerald-50 disabled:opacity-60"
                                          >
                                            {isBusy ? (
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                            ) : (
                                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                            )}
                                            <span>{tr('Pakua', 'Save')}</span>
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })()}

                              {/* Message Text */}
                              {msg.text && (
                                <MchartMessageBody
                                  text={msg.text}
                                  onCopied={() => onToast(tr('Code imenakiliwa!', 'Code copied!'))}
                                />
                              )}

                              {/* Reactions Summary Pills */}
                              {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                  {Object.entries(msg.reactions)
                                    .filter(([, uids]) => Array.isArray(uids) && uids.length > 0)
                                    .map(([emoji, uids]) => {
                                      const reacted = Boolean(user && uids.includes(user.uid));
                                      return (
                                        <button
                                          key={emoji}
                                          type="button"
                                          onClick={() => {
                                            if (!user) return;
                                            void toggleChatMessageReaction(msg.id, emoji, user.uid);
                                          }}
                                          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                                            reacted
                                              ? 'border-[#00A884] bg-emerald-50 text-[#075E54]'
                                              : 'border-slate-200 bg-white/90 text-slate-700 hover:bg-slate-100'
                                          }`}
                                        >
                                          <span>{emoji}</span>
                                          <span className="text-[10px] tabular-nums">{uids.length}</span>
                                        </button>
                                      );
                                    })}
                                </div>
                              )}

                              {/* Quick Emoji Reaction Picker */}
                              {reactionPickerForId === msg.id && user && (
                                <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1 shadow-md">
                                  {REACTION_CHOICES.map((emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => {
                                        setReactionPickerForId(null);
                                        void toggleChatMessageReaction(msg.id, emoji, user.uid);
                                      }}
                                      className="rounded-full p-1 text-base transition-transform hover:scale-125"
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </>
                          )}

                          {/* Bottom Timestamp + Ticks (WhatsApp style; actions are via Long-Press -> Top Bar / 3 Dots) */}
                          <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-[#667781] tabular-nums">
                            {msg.isEdited && !msg.isDeleted && (
                              <span className="italic text-[#667781]">
                                {tr('imehaririwa', 'edited')}
                              </span>
                            )}
                            <span>{formatClockTime(msg.createdAt)}</span>
                            {isOwn && !msg.isDeleted && (() => {
                              const msgMs = msg.createdAt ? msg.createdAt.toMillis() : 0;
                              if (pendingIdSet.has(msg.id) || msgMs === 0) {
                                return (
                                  <Check
                                    aria-label={tr('Inatuma', 'Sending')}
                                    className="h-3.5 w-3.5 text-[#8696A0]"
                                  />
                                );
                              }
                              const readBySomeone = groupReadCursors.some(
                                (r) =>
                                  r.uid !== user?.uid &&
                                  r.lastReadAt &&
                                  r.lastReadAt.toMillis() >= msgMs
                              );
                              return (
                                <CheckCheck
                                  aria-label={
                                    readBySomeone ? tr('Imesomwa', 'Read') : tr('Imefika', 'Delivered')
                                  }
                                  className={`h-3.5 w-3.5 ${
                                    readBySomeone ? 'text-[#53BDEB]' : 'text-[#8696A0]'
                                  }`}
                                />
                              );
                            })()}
                          </div>
                        </div>
                      </WhatsAppMessageRow>
                    </React.Fragment>
                  );
                })}
              </div>
            )}

            {/* WhatsApp-Style Live Typing Indicator Bubble */}
            {typingStatusLabel && (
              <div
                role="status"
                aria-live="polite"
                className="mt-2.5 flex items-end gap-2 justify-start"
              >
                <div className="w-8 shrink-0" />
                <div className="inline-flex max-w-[86%] items-center gap-2 rounded-2xl rounded-tl-xs border border-emerald-200 bg-white px-3.5 py-2 shadow-xs">
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span className="h-2 w-2 animate-bounce rounded-full bg-[#00A884] [animation-delay:-0.3s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-[#00A884] [animation-delay:-0.15s]" />
                    <span className="h-2 w-2 animate-bounce rounded-full bg-[#00A884]" />
                  </span>
                  <span className="truncate text-xs font-semibold text-[#075E54]">
                    {typingStatusLabel}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Floating Jump-to-Bottom Button inside Chat Canvas */}
          {showScrollBottom && (
            <button
              type="button"
              onClick={() => scrollToBottom(true)}
              aria-label={tr('Shuka chini kwenye ujumbe mpya', 'Jump to latest messages')}
              className="absolute right-4 bottom-4 flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-slate-700 shadow-lg transition-transform hover:scale-105 hover:text-[#075E54]"
            >
              {unseenWhileScrolled > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#25D366] px-1.5 text-[11px] font-bold text-white tabular-nums">
                  {unseenWhileScrolled > 99 ? '99+' : unseenWhileScrolled}
                </span>
              )}
              <ArrowDown className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* WhatsApp Pill Composer Footer */}
        <footer className="bg-mchart-watermark shrink-0 px-2 py-2 sm:px-4 sm:py-2.5">
          {/* Active Reply Preview */}
          {replyTo && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border-l-4 border-[#1DAB61] bg-white px-3 py-2 shadow-xs">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-[#075E54]">
                  {tr('Unajibu:', 'Replying to')} {replyTo.senderName}
                </p>
                <p className="truncate text-xs text-slate-600">
                  {replyTo.text.trim() ||
                    replyTo.attachmentName ||
                    tr('Picha / Faili', 'Photo / File')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label={tr('Ghairi kujibu', 'Cancel reply')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Pending Upload or Preview */}
          {(uploading || pendingAttachment) && (
            <div className="mb-2 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-3 py-2 shadow-xs">
              {uploading ? (
                <div className="flex items-center gap-2.5 text-xs font-semibold text-[#075E54]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>{tr('Inapakia faili...', 'Uploading attachment...')}</span>
                </div>
              ) : pendingAttachment ? (
                <>
                  <div className="flex min-w-0 items-center gap-2.5">
                    {pendingAttachment.attachmentType === 'image' ? (
                      <img
                        src={optimizeCloudinaryUrl(pendingAttachment.url, 160)}
                        alt={pendingAttachment.fileName}
                        className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#075E54]/10 text-[#075E54]">
                        <FileText className="h-5 w-5" aria-hidden="true" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {pendingAttachment.fileName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatFileSize(pendingAttachment.fileSize)} ·{' '}
                        {tr('Tayari kutuma', 'Ready to send')}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPendingAttachment(null)}
                    aria-label={tr('Ondoa faili', 'Remove attachment')}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </>
              ) : null}
            </div>
          )}

          {!user ? (
            <div className="flex flex-col items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-2.5 shadow-xs sm:flex-row">
              <p className="text-center text-xs font-medium text-slate-700 sm:text-left">
                {tr(
                  'Ingia au jisajili ili kutuma ujumbe, picha, na nyaraka kwenye Mchart.',
                  'Sign in or register to send messages, photos, and documents in Mchart.'
                )}
              </p>
              <button
                type="button"
                onClick={() => onSignIn('chat')}
                className="min-h-[42px] shrink-0 rounded-xl bg-[#075E54] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#064E46]"
              >
                {tr('Ingia / Jisajili', 'Sign In / Register')}
              </button>
            </div>
          ) : isSuspended && !isAdmin ? (
            <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {tr(
                  'Akaunti yako imefungwa na mmiliki wa jukwaa. Huwezi kutuma ujumbe.',
                  'Your account has been closed by the owner. Messaging is disabled.'
                )}
              </span>
            </div>
          ) : groupSettings.isLocked && !isAdmin ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
              <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                {tr(
                  'Kundi limefungwa: Msimamizi pekee ndiye anayeweza kutuma ujumbe kwa sasa.',
                  'Group locked: Only admins can send messages right now.'
                )}
              </span>
            </div>
          ) : (
            <>
              <MchartSlashCommandMenu
                visible={Boolean(slashMatch) && !recordingVoice}
                onSelectInsertCode={() => setCodeShortcutModalOpen(true)}
                onDismiss={() => setSlashMatch(null)}
              />
              <form onSubmit={(e) => void handleSend(e)} className="relative flex items-end gap-2">
              {/* Hidden File Inputs */}
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handleFileSelected(file);
                }}
              />
              <input
                ref={docInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  void handleFileSelected(file);
                }}
              />

              {!recordingVoice && (
                <div className="relative flex min-h-[46px] flex-1 items-end rounded-[24px] bg-white px-2 py-1 shadow-xs ring-1 ring-black/5">
                  {/* Emoji Button & Popover */}
                  <div className="relative" ref={emojiRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setEmojiOpen((prev) => !prev);
                        setAttachMenuOpen(false);
                      }}
                      aria-label={tr('Chagua emoji', 'Pick emoji')}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#54656F] transition-colors hover:bg-slate-100"
                    >
                      <Smile className="h-5 w-5" aria-hidden="true" />
                    </button>

                    {emojiOpen && (
                      <div className="absolute bottom-12 left-0 z-30 grid w-56 grid-cols-4 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                        {QUICK_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              setDraft((prev) => prev + emoji);
                              inputRef.current?.focus();
                            }}
                            className="flex h-10 items-center justify-center rounded-xl text-xl transition-colors hover:bg-slate-100"
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Auto-growing Message Text Input */}
                  <textarea
                    ref={inputRef}
                    rows={1}
                    maxLength={4000}
                    value={draft}
                    onFocus={handleComposerFocus}
                    onChange={(e) => {
                      const nextVal = e.target.value;
                      setDraft(nextVal);
                      setSlashMatch(detectSlashCommandTrigger(nextVal, e.target.selectionStart));
                      wasNearBottomRef.current = true;
                      if (typingIdleTimerRef.current !== null) {
                        window.clearTimeout(typingIdleTimerRef.current);
                        typingIdleTimerRef.current = null;
                      }
                      if (nextVal.trim().length > 0) {
                        setMchartTyping(true, replyTo?.senderName || '', 'group');
                        typingIdleTimerRef.current = window.setTimeout(() => {
                          setMchartTyping(false, '', 'group');
                          typingIdleTimerRef.current = null;
                        }, 4200);
                      } else {
                        setMchartTyping(false, '', 'group');
                      }
                    }}
                    onKeyDown={(e) => {
                      if (slashMatch) {
                        if (e.key === 'Escape') {
                          e.preventDefault();
                          setSlashMatch(null);
                          return;
                        }
                        if (e.key === 'Enter' || e.key === 'Tab') {
                          e.preventDefault();
                          setCodeShortcutModalOpen(true);
                          return;
                        }
                      }
                      if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder={tr('Andika ujumbe au piga / kuweka code...', 'Message (type / for code box)...')}
                    className="max-h-[160px] flex-1 resize-none overflow-y-auto bg-transparent px-1.5 py-2 text-[15px] leading-snug text-[#111B21] placeholder-[#667781] outline-none sm:text-sm"
                  />

                  {/* Code Box Shortcut & Attach Paperclip Button & Popover */}
                  <div className="relative flex items-center" ref={attachMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachMenuOpen(false);
                        setEmojiOpen(false);
                        setCodeShortcutModalOpen(true);
                      }}
                      title={tr('Weka Code (Box Jeusi) au andika /', 'Insert Copyable Code Box (or type /)')}
                      aria-label={tr('Weka code box', 'Insert copyable code box')}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#075E54] transition-colors hover:bg-emerald-50"
                    >
                      <Code2 className="h-[18px] w-[18px]" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => {
                        setAttachMenuOpen((prev) => !prev);
                        setEmojiOpen(false);
                      }}
                      aria-label={tr('Ambatanisha picha au nyaraka', 'Attach photo or document')}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#54656F] transition-colors hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Paperclip className="h-5 w-5 -rotate-45" aria-hidden="true" />
                    </button>

                    {!draft.trim() && (
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => imageInputRef.current?.click()}
                        aria-label={tr('Tuma picha', 'Send photo')}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#54656F] transition-colors hover:bg-slate-100 disabled:opacity-50"
                      >
                        <Camera className="h-5 w-5" aria-hidden="true" />
                      </button>
                    )}

                    {attachMenuOpen && (
                      <div className="absolute right-0 bottom-12 z-30 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                        <button
                          type="button"
                          onClick={() => imageInputRef.current?.click()}
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-800 transition-colors hover:bg-emerald-50"
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-100 text-purple-700">
                            <ImageIcon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div>
                            <p>{tr('Picha (Photo)', 'Photo / Image')}</p>
                            <p className="text-[10px] font-normal text-slate-500">JPG, PNG, WEBP</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => docInputRef.current?.click()}
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-800 transition-colors hover:bg-emerald-50"
                        >
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-100 text-[#1D4E89]">
                            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div>
                            <p>{tr('Nyaraka (Document)', 'Document / File')}</p>
                            <p className="text-[10px] font-normal text-slate-500">
                              PDF, Word, Excel, ZIP
                            </p>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Mic Voice Note or Circular Green Send Button */}
              {!draft.trim() && !pendingAttachment && !uploading ? (
                <VoiceRecorderBar
                  disabled={!canSendToGroup}
                  onRecordingStateChange={setRecordingVoice}
                  onVoiceReady={(voice) => void handleSendVoiceNote(voice)}
                  onError={(msg) => onToast(msg, 'error')}
                />
              ) : (
                <button
                  type="submit"
                  disabled={uploading || (!draft.trim() && !pendingAttachment)}
                  aria-label={tr('Tuma ujumbe', 'Send message')}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1DAB61] text-white shadow-sm transition-colors hover:bg-[#179453] disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <Send className="h-5 w-5 translate-x-[1px]" aria-hidden="true" />
                </button>
              )}
            </form>
            </>
          )}
          {pendingDeleteMsg && (
            <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center">
              <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white p-4 shadow-2xl">
                <h4 className="text-sm font-bold text-slate-900">
                  {tr('Futa ujumbe huu?', 'Delete this message?')}
                </h4>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                  {pendingDeleteMsg.text.trim() ||
                    pendingDeleteMsg.attachmentName ||
                    tr('Kiambatisho', 'Attachment')}
                </p>

                <div className="mt-4 flex flex-col gap-2">
                  {!pendingDeleteMsg.isDeleted &&
                    (pendingDeleteMsg.senderId === user?.uid || isAdmin) && (
                      <button
                        type="button"
                        disabled={deletingMsg}
                        onClick={async () => {
                          setDeletingMsg(true);
                          try {
                            await softDeleteChatMessage(pendingDeleteMsg.id);
                            setPendingDeleteMsg(null);
                            onToast(tr('Ujumbe umefutwa kwa wote.', 'Deleted for everyone.'));
                          } catch (err) {
                            onToast(
                              err instanceof Error
                                ? err.message
                                : tr('Imeshindwa kufuta.', 'Failed to delete.'),
                              'error'
                            );
                          } finally {
                            setDeletingMsg(false);
                          }
                        }}
                        className="flex min-h-[42px] w-full items-center justify-center rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        {deletingMsg ? '...' : tr('Futa kwa wote', 'Delete for everyone')}
                      </button>
                    )}

                  {user && (
                    <button
                      type="button"
                      disabled={deletingMsg}
                      onClick={async () => {
                        setDeletingMsg(true);
                        try {
                          if (pendingIdSet.has(pendingDeleteMsg.id)) {
                            setOptimisticMessages((prev) =>
                              prev.filter((m) => m.id !== pendingDeleteMsg.id)
                            );
                          } else {
                            await deleteChatMessageForMe(pendingDeleteMsg.id, user.uid);
                          }
                          setPendingDeleteMsg(null);
                          onToast(tr('Ujumbe umefutwa kwako tu.', 'Deleted for you.'));
                        } catch (err) {
                          onToast(
                            err instanceof Error
                              ? err.message
                              : tr('Imeshindwa kufuta.', 'Failed to delete.'),
                            'error'
                          );
                        } finally {
                          setDeletingMsg(false);
                        }
                      }}
                      className="flex min-h-[42px] w-full items-center justify-center rounded-xl border border-red-200 bg-red-50 px-4 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-60"
                    >
                      {deletingMsg ? '...' : tr('Futa kwangu tu', 'Delete for me')}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={deletingMsg}
                    onClick={() => setPendingDeleteMsg(null)}
                    className="flex min-h-[40px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {tr('Ghairi', 'Cancel')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </footer>
          </>
        )}
        </div>

        {/* Inline WhatsApp-Style Group Invite Page */}
        {pendingGroupInvite && (
          <MchartGroupInviteModal
            isOpen
            groupSettings={groupSettings}
            membersCount={mergedMemberCandidates.length}
            onJoin={() => {
              onDismissGroupInvite?.();
              if (!user) {
                onSignIn('chat');
                return;
              }
              onChangeSubTab('messages');
            }}
            onClose={() => onDismissGroupInvite?.()}
          />
        )}

        {/* Inline Group Info, Admin Controls & Invite Share Page */}
        {!pendingGroupInvite && groupInfoOpen && (
          <MchartGroupInfoModal
            isOpen
            onClose={() => setGroupInfoOpen(false)}
            user={user}
            isAdmin={isAdmin}
            groupSettings={groupSettings}
            memberCandidates={mergedMemberCandidates}
            messages={messages}
            onToast={onToast}
            onClearAllChats={handleExecuteClearAllChats}
          />
        )}

        {/* Inline Image Resize / Crop Page */}
        {!pendingGroupInvite && !groupInfoOpen && pendingCropImage && (
          <ImageResizeModal
            inline
            file={pendingCropImage}
            defaultPreset="free"
            onCancel={() => setPendingCropImage(null)}
            onConfirm={(resizedFile) => {
              setPendingCropImage(null);
              void uploadResolvedChatFile(resizedFile);
            }}
          />
        )}

        {/* Inline Image Viewer Page */}
        {!pendingGroupInvite && !groupInfoOpen && !pendingCropImage && lightboxImage && (
          <div className="flex h-full min-h-0 flex-1 flex-col bg-slate-950 text-white">
            <div className="flex shrink-0 items-center justify-between gap-2 bg-[#075E54] px-3 py-2.5 text-white">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  aria-label={tr('Rudi kwenye kundi', 'Back to group')}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <p className="truncate text-xs font-bold sm:text-sm">{lightboxImage.name}</p>
              </div>
              <a
                href={lightboxImage.url}
                target="_blank"
                rel="noopener noreferrer"
                download={lightboxImage.name}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-1.5 text-xs font-extrabold text-[#064E46] hover:brightness-105"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                <span>{tr('Pakua', 'Download')}</span>
              </a>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center p-4">
              <img
                src={lightboxImage.url}
                alt={lightboxImage.name}
                className="max-h-full max-w-full rounded-xl object-contain"
              />
            </div>
          </div>
        )}

        {/* Inline PDF Reader Page */}
        {!pendingGroupInvite &&
          !groupInfoOpen &&
          !pendingCropImage &&
          !lightboxImage &&
          activePdfDoc && (
            <div className="flex h-full min-h-0 flex-1 flex-col bg-[#F4F7FA] text-slate-900">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-[#075E54] px-3 py-2.5 text-white sm:px-4">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActivePdfDoc(null)}
                    aria-label={tr('Rudi kwenye kundi', 'Back to group')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-600 text-[10px] font-extrabold text-white">
                    PDF
                  </span>
                  <p className="truncate text-xs font-bold sm:text-sm">{activePdfDoc.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void downloadChatAttachmentFile(
                      activePdfDoc.url,
                      activePdfDoc.name,
                      'application/pdf'
                    )
                      .then(() =>
                        onToast(tr('PDF imepakuliwa kwenye simu yako!', 'PDF saved to your device!'))
                      )
                      .catch((err) =>
                        onToast(
                          err instanceof Error
                            ? err.message
                            : tr('Imeshindwa kupakua PDF.', 'Failed to save PDF.'),
                          'error'
                        )
                      );
                  }}
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl bg-[#25D366] px-3 text-xs font-extrabold text-[#064E46] hover:brightness-105"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>{tr('Pakua Simu', 'Save PDF')}</span>
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-6 sm:px-5">
                <MobilePdfNoteReader
                  pdfUrl={activePdfDoc.url}
                  fileName={activePdfDoc.name}
                  onDownload={() => {
                    void downloadChatAttachmentFile(
                      activePdfDoc.url,
                      activePdfDoc.name,
                      'application/pdf'
                    )
                      .then(() =>
                        onToast(tr('PDF imepakuliwa kwenye simu yako!', 'PDF saved to your device!'))
                      )
                      .catch((err) =>
                        onToast(
                          err instanceof Error
                            ? err.message
                            : tr('Imeshindwa kupakua PDF.', 'Failed to save PDF.'),
                          'error'
                        )
                      );
                  }}
                />
              </div>
            </div>
          )}

        {/* Inline Forward Message Page */}
        {!pendingGroupInvite &&
          !groupInfoOpen &&
          !pendingCropImage &&
          !lightboxImage &&
          !activePdfDoc &&
          user &&
          forwardingMsg && (
            <ForwardMessageModal
              isOpen
              onClose={() => setForwardingMsg(null)}
              previewText={
                forwardingMsg.text.trim() ||
                forwardingMsg.attachmentName ||
                tr('Ujumbe uliosambazwa', 'Forwarded message')
              }
              groupSettings={groupSettings}
              memberCandidates={mergedMemberCandidates}
              selfUid={user.uid}
              canSendToGroup={canSendToGroup}
              onForwardToGroup={async () => {
                await sendChatMessage(user, userDisplayName, {
                  text: forwardingMsg.text,
                  attachmentType: forwardingMsg.attachmentType,
                  attachmentUrl: forwardingMsg.attachmentUrl,
                  attachmentName: forwardingMsg.attachmentName,
                  attachmentSize: forwardingMsg.attachmentSize,
                  attachmentMime: forwardingMsg.attachmentMime,
                  audioDurationSec: forwardingMsg.audioDurationSec,
                  forwardedFromName: forwardingMsg.senderName,
                });
                onToast(tr('Ujumbe umesambazwa kwenye kundi!', 'Forwarded to group!'));
              }}
              onForwardToMember={async (member) => {
                const targetThread = await ensureDirectChatThread(
                  user,
                  userDisplayName,
                  userPhoto,
                  member
                );
                await sendDirectMessage(user, userDisplayName, userPhoto, targetThread, {
                  text: forwardingMsg.text,
                  attachmentType: forwardingMsg.attachmentType,
                  attachmentUrl: forwardingMsg.attachmentUrl,
                  attachmentName: forwardingMsg.attachmentName,
                  attachmentSize: forwardingMsg.attachmentSize,
                  attachmentMime: forwardingMsg.attachmentMime,
                  audioDurationSec: forwardingMsg.audioDurationSec,
                  forwardedFromName: forwardingMsg.senderName,
                });
                onToast(
                  tr(`Umesambazwa kwa ${member.displayName}!`, `Forwarded to ${member.displayName}!`)
                );
              }}
            />
          )}

        {/* Inline Group Message Read-By Info Page */}
        {!pendingGroupInvite &&
          !groupInfoOpen &&
          !pendingCropImage &&
          !lightboxImage &&
          !activePdfDoc &&
          !forwardingMsg &&
          infoMsg && (
            <MessageInfoModal
              isOpen
              onClose={() => setInfoMsg(null)}
              messageText={infoMsg.text || infoMsg.attachmentName || ''}
              sentAt={infoMsg.createdAt || null}
              mode="group"
              groupReaders={
                infoMsg.createdAt
                  ? groupReadCursors.filter(
                      (r) =>
                        r.uid !== user?.uid &&
                        r.lastReadAt &&
                        r.lastReadAt.toMillis() >= infoMsg.createdAt!.toMillis()
                    )
                  : []
              }
            />
          )}

        {/* Inline Edit Own Group Message Page */}
        {!pendingGroupInvite &&
          !groupInfoOpen &&
          !pendingCropImage &&
          !lightboxImage &&
          !activePdfDoc &&
          !forwardingMsg &&
          !infoMsg &&
          editingMsg && (
            <EditMessageModal
              isOpen
              initialText={editingMsg.text || ''}
              onClose={() => setEditingMsg(null)}
              onSave={async (nextText) => {
                await editChatMessage(editingMsg.id, nextText);
                onToast(tr('Ujumbe umehaririwa!', 'Message updated!'));
              }}
            />
          )}

        <MchartCodeShortcutModal
          open={codeShortcutModalOpen}
          onClose={() => setCodeShortcutModalOpen(false)}
          onInsert={(fence) => {
            const activeMatch = slashMatch;
            setCodeShortcutModalOpen(false);
            setSlashMatch(null);
            setDraft((prev) => {
              if (activeMatch) {
                const before = prev.slice(0, activeMatch.start);
                const after = prev.slice(activeMatch.end);
                const prefix = before && !before.endsWith('\n') ? `${before}\n` : before;
                const suffix = after && !after.startsWith('\n') ? `\n${after}` : after;
                return `${prefix}${fence}${suffix}`;
              }
              const trimmedEnd = prev.replace(/\s+$/, '');
              return trimmedEnd ? `${trimmedEnd}\n${fence}` : fence;
            });
            window.setTimeout(() => inputRef.current?.focus(), 40);
          }}
        />
      </section>
    </div>
  );
};
