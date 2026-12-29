import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Ban,
  BookOpen,
  Bot,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Flame,
  Forward,
  Image as ImageIcon,
  Info,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  MoreVertical,
  NotebookPen,
  Palette,
  Paperclip,
  Reply as ReplyIcon,
  Search,
  Send,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smile,
  Store,
  Trash2,
  Unlock,
  UserPlus,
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
  burnChatGroup,
  checkUserMembershipInCustomGroup,
  clearAllCustomGroupMessages,
  deleteGroupChatMessageForMe,
  editGroupChatMessage,
  fetchGroupInvitePreview,
  generateCustomGroupMessageId,
  hashPrivateChatPassword,
  joinChatGroupViaInvite,
  leaveChatGroup,
  markCustomGroupRead,
  resolveUsernameToMember,
  savePrivateChatLock,
  saveUserMchatTheme,
  sendGroupChatMessage,
  setCommunityGroupLeaveState,
  softDeleteGroupChatMessage,
  subscribeAllChatGroupsForOwner,
  subscribeChatGroup,
  subscribeChatGroupMembers,
  subscribeChatGroupMessages,
  subscribeUserGroupMemberships,
  subscribeUserMchatPrefs,
  toggleGroupChatReaction,
  unburnChatGroup,
} from '../services/chatGroupService';
import {
  AuthPromptReason,
  BusinessAd,
  ChatGroup,
  ChatGroupMember,
  ChatMessage,
  DirectChatThread,
  GroupInvitePreview,
  MchartGroupReadCursor,
  MchartGroupSettings,
  MchartNote,
  MchartStatus,
  MemberDirectoryCandidate,
  UserGroupMembershipIndex,
  UserMchatPrefs,
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useUserPresence } from '../context/UserPresenceContext';
import { AuthorName, Avatar, OnlineStatusPill } from './Avatar';
import { ImageResizeModal } from './ImageResizeModal';
import { InlineBusinessShowcase } from './InlineBusinessShowcase';
import { InlineMAiHelperStrip } from './InlineMAiHelperStrip';
import { MchartDirectInbox, MchartDirectRoom } from './MchartDirectChatView';
import {
  MchartGroupInfoModal,
  MchartGroupInviteModal,
  formatDisappearLabel,
} from './MchartGroupInfoModal';
import {
  MchartCreateGroupModal,
  MchartCustomGroupInfoModal,
  MchartLeaveGroupModal,
} from './MchartCustomGroupModal';
import {
  MchartGroupInviteMessageCard,
  extractGroupInviteCodeFromText,
} from './MchartGroupInviteCard';
import { MchatThemePickerModal } from './MchatThemePickerModal';
import { EditMessageModal, ForwardMessageModal, MessageInfoModal } from './MchartMessageModals';
import { MchartDiaryView } from './MchartDiaryView';
import { MchartNotesView } from './MchartNotesView';
import { LinkedText } from './RichText';
import { MobilePdfNoteReader } from './MobilePdfNoteReader';
import {
  readCachedGroupMemberships,
  writeCachedGroupMemberships,
} from '../utils/instantCache';

const customGroupMessagesCache = new Map<string, ChatMessage[]>();
const customGroupMetaCache = new Map<string, ChatGroup>();
import { AuthorVerificationBadge } from './VerificationBadge';
import { VoiceNoteBubble, VoiceRecorderBar, formatAudioSeconds } from './VoiceNoteControls';
import { WhatsAppMessageRow } from './WhatsAppMessageRow';
import { isChatSoundMuted, setChatSoundMuted } from '../utils/chatSound';
import {
  MCHAT_THEMES,
  MchatThemePreset,
  getMchatThemeById,
  readLocalUserMchatTheme,
} from '../utils/mchatThemes';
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
  userUsername?: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  keyboardOpen?: boolean;
  groupSettings?: MchartGroupSettings;
  groupReadCursors?: MchartGroupReadCursor[];
  groupUnreadCount?: number;
  onBackToForum?: () => void;
  showBackToForum?: boolean;
  onOpenAccountSettings?: () => void;
  pendingGroupInvite?: boolean;
  pendingGroupInviteCode?: string | null;
  onDismissGroupInvite?: () => void;
  activeCustomGroupId?: string | null;
  onChangeActiveCustomGroupId?: (groupId: string | null) => void;
  onMarkGroupRead?: () => void;
  businessAds?: BusinessAd[];
  hideBusinessIconInMchart?: boolean;
  hasUnseenBusinessAds?: boolean;
  unseenBusinessAdsCount?: number;
  onMarkBusinessAdsSeen?: () => void;
  onSignIn: (reason?: AuthPromptReason) => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  onRequestConfirm?: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  }) => void;
  onRequestMemberDirectory?: () => void;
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
  onRequestMemberDirectory,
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
  userUsername = '',
  isAdmin,
  isSuspended = false,
  keyboardOpen: keyboardOpenProp,
  groupSettings = DEFAULT_MCHART_GROUP_SETTINGS,
  groupReadCursors = [],
  groupUnreadCount = 0,
  onBackToForum,
  showBackToForum = true,
  onOpenAccountSettings,
  pendingGroupInvite = false,
  pendingGroupInviteCode = null,
  onDismissGroupInvite,
  activeCustomGroupId: activeCustomGroupIdProp,
  onChangeActiveCustomGroupId,
  onMarkGroupRead,
  businessAds = [],
  hideBusinessIconInMchart = false,
  hasUnseenBusinessAds = false,
  unseenBusinessAdsCount = 0,
  onMarkBusinessAdsSeen,
  onSignIn,
  onToast,
  onRequestConfirm,
}) => {
  const { lang, tr } = useLanguage();
  const { onlineUsers, onlineCount, typingUsersInMchart, setMchartTyping } = useUserPresence();
  const [optimisticThreads, setOptimisticThreads] = useState<Record<string, DirectChatThread>>({});
  const effectiveSubTab: 'direct' | 'messages' | 'notes' | 'diary' =
    subTab === 'messages' || subTab === 'notes' || subTab === 'diary' ? subTab : 'direct';
  const lastNonDiarySubTabRef = useRef<'direct' | 'messages' | 'notes'>('direct');
  useEffect(() => {
    if (effectiveSubTab !== 'diary') {
      lastNonDiarySubTabRef.current = effectiveSubTab;
    }
  }, [effectiveSubTab]);

  const [localCustomGroupId, setLocalCustomGroupId] = useState<string | null>(null);
  const effectiveCustomGroupId =
    activeCustomGroupIdProp !== undefined ? activeCustomGroupIdProp : localCustomGroupId;
  const setActiveCustomGroupId = useCallback(
    (gid: string | null) => {
      if (onChangeActiveCustomGroupId) {
        onChangeActiveCustomGroupId(gid);
      } else {
        setLocalCustomGroupId(gid);
      }
    },
    [onChangeActiveCustomGroupId]
  );

  // Per-user Mchat wallpaper, private chat lock & community leave prefs
  const [userMchatPrefs, setUserMchatPrefs] = useState<UserMchatPrefs>(() => ({
    themeId: readLocalUserMchatTheme(user?.uid),
    leftCommunityGroup: false,
    hideCommunityGroup: false,
    privateChatLockEnabled: false,
    privateChatLockHash: '',
  }));
  const [privateChatUnlocked, setPrivateChatUnlocked] = useState(false);
  const [privateChatLockModalOpen, setPrivateChatLockModalOpen] = useState(false);
  const [lockCurrentInput, setLockCurrentInput] = useState('');
  const [lockNewInput, setLockNewInput] = useState('');
  const [lockConfirmInput, setLockConfirmInput] = useState('');
  const [lockShowPw, setLockShowPw] = useState(false);
  const [lockError, setLockError] = useState('');
  const [lockSaving, setLockSaving] = useState(false);
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockShowPw, setUnlockShowPw] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [unlockChecking, setUnlockChecking] = useState(false);

  const [customGroupMemberships, setCustomGroupMemberships] = useState<UserGroupMembershipIndex[]>(
    () => readCachedGroupMemberships(user?.uid)
  );
  const [activeCustomGroup, setActiveCustomGroup] = useState<ChatGroup | null>(() =>
    effectiveCustomGroupId ? customGroupMetaCache.get(effectiveCustomGroupId) || null : null
  );
  const [activeCustomGroupMembers, setActiveCustomGroupMembers] = useState<ChatGroupMember[]>([]);
  const [customGroupMessages, setCustomGroupMessages] = useState<ChatMessage[]>(() =>
    effectiveCustomGroupId ? customGroupMessagesCache.get(effectiveCustomGroupId) || [] : []
  );
  const [loadingCustomGroupMsgs, setLoadingCustomGroupMsgs] = useState(false);

  const hasPrivateChatLock = Boolean(
    user?.uid && userMchatPrefs.privateChatLockEnabled && userMchatPrefs.privateChatLockHash
  );
  const isPrivateChatLocked = Boolean(hasPrivateChatLock && !privateChatUnlocked);

  const openPrivateChatLockModal = useCallback(() => {
    setLockCurrentInput('');
    setLockNewInput('');
    setLockConfirmInput('');
    setLockShowPw(false);
    setLockError('');
    setPrivateChatLockModalOpen(true);
  }, []);

  const handleLockPrivateChatNow = useCallback(() => {
    setPrivateChatUnlocked(false);
    setUnlockInput('');
    setUnlockError('');
    onChangeActiveDirectChatId(null);
    onToast(tr('Private Chats zimefungwa kwa nenosiri.', 'Private Chats locked.'));
  }, [onChangeActiveDirectChatId, onToast, tr]);

  const handleUnlockPrivateChat = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!user?.uid || unlockChecking) return;
      const candidate = unlockInput.trim();
      if (!candidate) {
        setUnlockError(tr('Weka nenosiri kwanza.', 'Enter your password first.'));
        return;
      }
      setUnlockChecking(true);
      setUnlockError('');
      try {
        const computed = await hashPrivateChatPassword(candidate, user.uid);
        if (computed !== userMchatPrefs.privateChatLockHash) {
          setUnlockError(tr('Nenosiri si sahihi. Jaribu tena.', 'Incorrect password. Try again.'));
          return;
        }
        setPrivateChatUnlocked(true);
        setUnlockInput('');
        setUnlockError('');
        onToast(tr('Private Chats zimefunguliwa!', 'Private Chats unlocked!'));
      } finally {
        setUnlockChecking(false);
      }
    },
    [onToast, tr, unlockChecking, unlockInput, user?.uid, userMchatPrefs.privateChatLockHash]
  );

  const handleSavePrivateChatPassword = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!user?.uid || lockSaving) return;
      setLockError('');
      if (hasPrivateChatLock) {
        if (!lockCurrentInput.trim()) {
          setLockError(tr('Weka nenosiri la sasa kwanza.', 'Enter your current password first.'));
          return;
        }
        const currentHash = await hashPrivateChatPassword(lockCurrentInput.trim(), user.uid);
        if (currentHash !== userMchatPrefs.privateChatLockHash) {
          setLockError(tr('Nenosiri la sasa si sahihi.', 'Current password is incorrect.'));
          return;
        }
      }
      const nextPw = lockNewInput.trim();
      if (nextPw.length < 4) {
        setLockError(
          tr('Nenosiri lazima liwe na angalau herufi/tarakimu 4.', 'Password must be at least 4 characters.')
        );
        return;
      }
      if (nextPw !== lockConfirmInput.trim()) {
        setLockError(tr('Nenosiri halifanani na uthibitisho.', 'Passwords do not match.'));
        return;
      }
      setLockSaving(true);
      try {
        const nextHash = await hashPrivateChatPassword(nextPw, user.uid);
        await savePrivateChatLock(user.uid, {
          enabled: true,
          passwordHash: nextHash,
        });
        setUserMchatPrefs((prev) => ({
          ...prev,
          privateChatLockEnabled: true,
          privateChatLockHash: nextHash,
        }));
        setPrivateChatUnlocked(true);
        setPrivateChatLockModalOpen(false);
        setLockCurrentInput('');
        setLockNewInput('');
        setLockConfirmInput('');
        onToast(
          hasPrivateChatLock
            ? tr('Nenosiri la Private Chat limebadilishwa!', 'Private Chat password updated!')
            : tr('Nenosiri la Private Chat limewashwa!', 'Private Chat password lock enabled!')
        );
      } catch (err) {
        setLockError(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuhifadhi nenosiri.', 'Failed to save password.')
        );
      } finally {
        setLockSaving(false);
      }
    },
    [
      hasPrivateChatLock,
      lockConfirmInput,
      lockCurrentInput,
      lockNewInput,
      lockSaving,
      onToast,
      tr,
      user?.uid,
      userMchatPrefs.privateChatLockHash,
    ]
  );

  const handleRemovePrivateChatPassword = useCallback(async () => {
    if (!user?.uid || lockSaving || !hasPrivateChatLock) return;
    setLockError('');
    if (!lockCurrentInput.trim()) {
      setLockError(
        tr('Weka nenosiri la sasa ili kuliondoa.', 'Enter your current password to remove lock.')
      );
      return;
    }
    setLockSaving(true);
    try {
      const currentHash = await hashPrivateChatPassword(lockCurrentInput.trim(), user.uid);
      if (currentHash !== userMchatPrefs.privateChatLockHash) {
        setLockError(tr('Nenosiri la sasa si sahihi.', 'Current password is incorrect.'));
        setLockSaving(false);
        return;
      }
      await savePrivateChatLock(user.uid, {
        enabled: false,
        passwordHash: '',
      });
      setUserMchatPrefs((prev) => ({
        ...prev,
        privateChatLockEnabled: false,
        privateChatLockHash: '',
      }));
      setPrivateChatUnlocked(false);
      setPrivateChatLockModalOpen(false);
      setLockCurrentInput('');
      setLockNewInput('');
      setLockConfirmInput('');
      onToast(tr('Nenosiri la Private Chat limeondolewa.', 'Private Chat password lock removed.'));
    } catch (err) {
      setLockError(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kuondoa nenosiri.', 'Failed to remove password.')
      );
    } finally {
      setLockSaving(false);
    }
  }, [
    hasPrivateChatLock,
    lockCurrentInput,
    lockSaving,
    onToast,
    tr,
    user?.uid,
    userMchatPrefs.privateChatLockHash,
  ]);

  useEffect(() => {
    setPrivateChatUnlocked(false);
    setUnlockInput('');
    setUnlockError('');
    setUserMchatPrefs((prev) => ({
      ...prev,
      themeId: readLocalUserMchatTheme(user?.uid),
      privateChatLockEnabled: false,
      privateChatLockHash: '',
    }));
    if (!user?.uid) {
      setCustomGroupMemberships([]);
      return;
    }
    const cachedGroups = readCachedGroupMemberships(user.uid);
    if (cachedGroups.length > 0) {
      setCustomGroupMemberships(cachedGroups);
    }
    const unsubPrefs = subscribeUserMchatPrefs(user.uid, (prefs) => {
      setUserMchatPrefs(prefs);
      if (!prefs.privateChatLockEnabled || !prefs.privateChatLockHash) {
        setPrivateChatUnlocked(false);
      }
    });
    const unsubGroups = subscribeUserGroupMemberships(user.uid, (list) => {
      setCustomGroupMemberships(list);
      writeCachedGroupMemberships(user.uid, list);
    });
    return () => {
      unsubPrefs();
      unsubGroups();
    };
  }, [user?.uid]);

  useEffect(() => {
    if (!user?.uid || !effectiveCustomGroupId) {
      setActiveCustomGroup(null);
      setActiveCustomGroupMembers([]);
      setCustomGroupMessages([]);
      setLoadingCustomGroupMsgs(false);
      return;
    }
    const cachedMeta = customGroupMetaCache.get(effectiveCustomGroupId) || null;
    const cachedMsgs = customGroupMessagesCache.get(effectiveCustomGroupId) || [];
    if (cachedMeta) {
      setActiveCustomGroup(cachedMeta);
    }
    if (cachedMsgs.length > 0) {
      setCustomGroupMessages(cachedMsgs);
      setLoadingCustomGroupMsgs(false);
    } else {
      setLoadingCustomGroupMsgs(true);
    }
    const unsubGroup = subscribeChatGroup(effectiveCustomGroupId, (grp) => {
      setActiveCustomGroup(grp);
      if (grp) {
        customGroupMetaCache.set(effectiveCustomGroupId, grp);
      }
    });
    const unsubMembers = subscribeChatGroupMembers(effectiveCustomGroupId, setActiveCustomGroupMembers);
    const unsubMsgs = subscribeChatGroupMessages(effectiveCustomGroupId, (msgs) => {
      customGroupMessagesCache.set(effectiveCustomGroupId, msgs);
      setCustomGroupMessages(msgs);
      setLoadingCustomGroupMsgs(false);
    });
    return () => {
      unsubGroup();
      unsubMembers();
      unsubMsgs();
    };
  }, [user?.uid, effectiveCustomGroupId]);

  const activeTheme: MchatThemePreset = useMemo(
    () => getMchatThemeById(userMchatPrefs.themeId),
    [userMchatPrefs.themeId]
  );

  const customGroupsUnreadCount = useMemo(
    () =>
      customGroupMemberships.filter(
        (m) =>
          !m.hiddenFromList &&
          m.status === 'active' &&
          (m.unreadCount || 0) > 0
      ).length,
    [customGroupMemberships]
  );

  const insideCustomGroupRoom = Boolean(
    user && effectiveSubTab === 'messages' && effectiveCustomGroupId && activeCustomGroup
  );
  const selfCustomMember = useMemo(
    () =>
      insideCustomGroupRoom && user
        ? activeCustomGroupMembers.find((m) => m.userId === user.uid) || null
        : null,
    [insideCustomGroupRoom, activeCustomGroupMembers, user]
  );
  const isCustomGroupAdmin = Boolean(
    insideCustomGroupRoom &&
      user &&
      activeCustomGroup &&
      (activeCustomGroup.creatorId === user.uid ||
        (selfCustomMember?.status === 'active' &&
          (selfCustomMember.role === 'owner' || selfCustomMember.role === 'admin')))
  );
  const isRemovedFromCustomGroup = Boolean(
    insideCustomGroupRoom && selfCustomMember?.status === 'kicked'
  );
  const hasLeftCustomGroup = Boolean(
    insideCustomGroupRoom && selfCustomMember?.status === 'left'
  );

  const isKickedFromGroup = Boolean(
    user && !isAdmin && groupSettings.kickedUids.includes(user.uid)
  );
  const canSendToCommunityGroup = Boolean(
    user &&
      (!isSuspended || isAdmin) &&
      !isKickedFromGroup &&
      !userMchatPrefs.leftCommunityGroup &&
      (!groupSettings.isLocked || isAdmin)
  );
  const canSendToCustomGroup = Boolean(
    user &&
      activeCustomGroup &&
      !activeCustomGroup.isBurned &&
      (!isSuspended || isAdmin) &&
      selfCustomMember?.status === 'active' &&
      (activeCustomGroup.permissions.sendMessages === 'all' || isCustomGroupAdmin)
  );
  const canSendToGroup = insideCustomGroupRoom ? canSendToCustomGroup : canSendToCommunityGroup;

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
        setActiveCustomGroupId(null);
      } catch (err) {
        onToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kufungua mazungumzo binafsi.', 'Failed to open private chat.'),
          'error'
        );
      }
    },
    [user, isSuspended, userDisplayName, userPhoto, onSignIn, onToast, tr, onChangeSubTab, onChangeActiveDirectChatId, setActiveCustomGroupId]
  );

  const handleStartChatByUsername = useCallback(
    async (rawUsername: string) => {
      if (!user) {
        onSignIn('chat');
        return;
      }
      try {
        const resolved = await resolveUsernameToMember(rawUsername);
        if (!resolved) {
          onToast(
            tr(`Mtumiaji @${rawUsername} hajapatikana.`, `User @${rawUsername} not found.`),
            'error'
          );
          return;
        }
        await handleStartPrivateChatWith(resolved);
      } catch (err) {
        onToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kufungua mazungumzo.', 'Failed to open chat.'),
          'error'
        );
      }
    },
    [user, onSignIn, handleStartPrivateChatWith, onToast, tr]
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
  const [customGroupInfoOpen, setCustomGroupInfoOpen] = useState(false);
  const [themePickerOpen, setThemePickerOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [leaveGroupTarget, setLeaveGroupTarget] = useState<'community' | ChatGroup | null>(null);
  const [leavingGroupBusy, setLeavingGroupBusy] = useState(false);
  const [internalInviteCode, setInternalInviteCode] = useState<string | null>(null);
  const [customInvitePreview, setCustomInvitePreview] = useState<GroupInvitePreview | null>(null);
  const [customInviteMemberStatus, setCustomInviteMemberStatus] = useState<
    'active' | 'left' | 'kicked' | 'pending' | 'none'
  >('none');
  const [invitePreviewLoading, setInvitePreviewLoading] = useState(false);
  const [joiningInviteBusy, setJoiningInviteBusy] = useState(false);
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
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [businessShowcaseOpen, setBusinessShowcaseOpen] = useState(false);
  const [mAiHelperOpen, setMAiHelperOpen] = useState(false);
  const [ownerGroupsOpen, setOwnerGroupsOpen] = useState(false);
  const [ownerAllGroups, setOwnerAllGroups] = useState<ChatGroup[]>([]);
  const [loadingOwnerGroups, setLoadingOwnerGroups] = useState(false);
  const [ownerGroupsSearch, setOwnerGroupsSearch] = useState('');
  const [ownerGroupsFilter, setOwnerGroupsFilter] = useState<'all' | 'active' | 'burned'>('all');
  const [burnTargetGroupId, setBurnTargetGroupId] = useState<string | null>(null);
  const [burnReasonDraft, setBurnReasonDraft] = useState('');
  const [burnBusyId, setBurnBusyId] = useState<string | null>(null);
  const activeBusinessAds = useMemo(() => businessAds.filter((ad) => ad.isActive), [businessAds]);
  const showBusinessIcon = !hideBusinessIconInMchart;
  useEffect(() => {
    setBusinessShowcaseOpen(false);
    setMAiHelperOpen(false);
  }, [effectiveSubTab, effectiveCustomGroupId, activeDirectChatId]);
  useEffect(() => {
    if (!user || !isAdmin || !ownerGroupsOpen) return;
    setLoadingOwnerGroups(true);
    const unsub = subscribeAllChatGroupsForOwner(
      (list) => {
        setOwnerAllGroups(list);
        setLoadingOwnerGroups(false);
      },
      () => {
        setLoadingOwnerGroups(false);
      }
    );
    return () => unsub();
  }, [user, isAdmin, ownerGroupsOpen]);
  const [soundMuted, setSoundMuted] = useState(() => isChatSoundMuted());
  const [showOlderHistory, setShowOlderHistory] = useState(false);
  const [slideReturnState, setSlideReturnState] = useState<{
    subTab: 'direct' | 'messages';
    directChatId: string | null;
    customGroupId?: string | null;
    scrollTop: number;
  } | null>(null);
  const pendingGroupRestoreScrollRef = useRef<number | null>(null);
  const [pendingDmRestoreScrollTop, setPendingDmRestoreScrollTop] = useState<number | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unseenWhileScrolled, setUnseenWhileScrolled] = useState(0);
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
  const headerMenuRef = useRef<HTMLDivElement>(null);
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

  const resolvedInviteCode =
    internalInviteCode || pendingGroupInviteCode || (pendingGroupInvite ? 'malosha' : null);

  useEffect(() => {
    if (!resolvedInviteCode || resolvedInviteCode === 'malosha') {
      setCustomInvitePreview(null);
      setCustomInviteMemberStatus('none');
      setInvitePreviewLoading(false);
      return;
    }
    let cancelled = false;
    setInvitePreviewLoading(true);
    void (async () => {
      try {
        const preview = await fetchGroupInvitePreview(resolvedInviteCode);
        if (cancelled) return;
        setCustomInvitePreview(preview);
        if (preview && user?.uid) {
          const st = await checkUserMembershipInCustomGroup(preview.groupId, user.uid);
          if (!cancelled) setCustomInviteMemberStatus(st);
        } else if (!cancelled) {
          setCustomInviteMemberStatus('none');
        }
      } catch {
        if (!cancelled) setCustomInvitePreview(null);
      } finally {
        if (!cancelled) setInvitePreviewLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resolvedInviteCode, user?.uid]);

  const communityInvitePreview = useMemo<GroupInvitePreview>(
    () => ({
      inviteCode: 'malosha',
      groupId: 'malosha',
      groupName: groupSettings.groupName,
      description: groupSettings.description || '',
      photoURL: groupSettings.groupPhotoUrl || '',
      membersCount: mergedMemberCandidates.length,
      approveNewMembers: false,
    }),
    [
      groupSettings.groupName,
      groupSettings.description,
      groupSettings.groupPhotoUrl,
      mergedMemberCandidates.length,
    ]
  );

  const dismissAllInviteModal = useCallback(() => {
    setInternalInviteCode(null);
    onDismissGroupInvite?.();
  }, [onDismissGroupInvite]);

  const activeRoomMessages = useMemo(
    () => (insideCustomGroupRoom ? customGroupMessages : messages),
    [insideCustomGroupRoom, customGroupMessages, messages]
  );

  const activeRoomLoading = insideCustomGroupRoom ? loadingCustomGroupMsgs : loading;

  const activeRoomReadCursors: MchartGroupReadCursor[] = useMemo(() => {
    if (!insideCustomGroupRoom) return groupReadCursors;
    return activeCustomGroupMembers
      .filter((m) => m.lastReadAt)
      .map((m) => ({
        uid: m.userId,
        displayName: m.displayName,
        photoURL: m.photoURL || '',
        lastReadAt: m.lastReadAt!,
      }));
  }, [insideCustomGroupRoom, groupReadCursors, activeCustomGroupMembers]);

  // Mark Group Chat read cursor in Firestore when visibly inside Community Group OR Custom Group
  useEffect(() => {
    if (effectiveSubTab !== 'messages' || !user) return;
    if (insideCustomGroupRoom && activeCustomGroup && selfCustomMember?.status === 'active') {
      const timer = window.setTimeout(() => {
        void markCustomGroupRead(activeCustomGroup.groupId, user.uid);
      }, 350);
      return () => window.clearTimeout(timer);
    }

    if (insideCustomGroupRoom || isKickedFromGroup) return;
    let readTimer: number | null = null;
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
        if (readTimer !== null) window.clearTimeout(readTimer);
        readTimer = window.setTimeout(() => {
          readTimer = null;
          if (latestMsgMs > 0) lastMarkedGroupReadMsRef.current = latestMsgMs;
          void markGroupChatRead(user, userDisplayName, userPhoto);
          onMarkGroupRead?.();
        }, 400);
      }
    };
    syncGroupRead();
    document.addEventListener('visibilitychange', syncGroupRead);
    return () => {
      if (readTimer !== null) window.clearTimeout(readTimer);
      document.removeEventListener('visibilitychange', syncGroupRead);
    };
  }, [
    effectiveSubTab,
    user,
    userDisplayName,
    userPhoto,
    insideCustomGroupRoom,
    activeCustomGroup,
    selfCustomMember?.status,
    customGroupMessages,
    isKickedFromGroup,
    messages,
    groupReadCursors,
    onMarkGroupRead,
  ]);

  const typingStatusLabel = useMemo(() => {
    if (insideCustomGroupRoom) return '';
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
  }, [insideCustomGroupRoom, typingUsersInMchart, tr]);

  // Drop optimistic messages as soon as Firestore echoes the real doc with same ID
  useEffect(() => {
    if (optimisticMessages.length === 0) return;
    const serverIds = new Set(activeRoomMessages.map((m) => m.id));
    if (optimisticMessages.some((om) => serverIds.has(om.id))) {
      setOptimisticMessages((prev) => prev.filter((om) => !serverIds.has(om.id)));
    }
  }, [activeRoomMessages, optimisticMessages]);

  // Reset per-room UI when switching between Community Group and Custom Group
  useEffect(() => {
    setOptimisticMessages([]);
    setSelectedMsg(null);
    setReplyTo(null);
    setSearchOpen(false);
    setSearchQuery('');
    setPendingDeleteMsg(null);
    initialScrolledRef.current = false;
    prevNewestIdRef.current = null;
  }, [effectiveCustomGroupId]);

  const pendingIdSet = useMemo(
    () => new Set(optimisticMessages.map((om) => om.id)),
    [optimisticMessages]
  );

  // Merge confirmed messages + instant optimistic sends, oldest -> newest (excluding delete-for-me)
  const chronologicalMessages = useMemo(() => {
    const serverIds = new Set(activeRoomMessages.map((m) => m.id));
    const pending = optimisticMessages.filter((om) => !serverIds.has(om.id));
    const merged: (ChatMessage & { __localMs?: number })[] = [...activeRoomMessages, ...pending].filter(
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
  }, [activeRoomMessages, optimisticMessages, searchQuery, user?.uid]);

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
    if (insideCustomGroupRoom) {
      return activeCustomGroupMembers.filter((m) => m.status === 'active').length;
    }
    const ids = new Set<string>();
    chronologicalMessages.forEach((m) => {
      if (m.senderId) ids.add(m.senderId);
    });
    return ids.size;
  }, [insideCustomGroupRoom, activeCustomGroupMembers, chronologicalMessages]);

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
      if (headerMenuRef.current && !headerMenuRef.current.contains(target)) {
        setHeaderMenuOpen(false);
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

    if (activeRoomLoading || visibleGroupMessages.length === 0) return;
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
  }, [activeRoomLoading, visibleGroupMessages, effectiveSubTab, user?.uid]);

  const openSlideFromCurrentContext = useCallback(
    (explicitDmScrollTop?: number) => {
      if (effectiveSubTab === 'messages') {
        setSlideReturnState({
          subTab: 'messages',
          directChatId: null,
          customGroupId: effectiveCustomGroupId || null,
          scrollTop: scrollBoxRef.current ? scrollBoxRef.current.scrollTop : 0,
        });
      } else if (effectiveSubTab === 'direct') {
        setSlideReturnState({
          subTab: 'direct',
          directChatId: activeDirectChatId || null,
          customGroupId: null,
          scrollTop: explicitDmScrollTop ?? 0,
        });
      }
      setSearchOpen(false);
      setRoomMenuOpen(false);
      onChangeSubTab('notes');
    },
    [effectiveSubTab, activeDirectChatId, effectiveCustomGroupId, onChangeSubTab]
  );

  const handleReturnFromSlide = useCallback(() => {
    if (!slideReturnState) {
      onChangeSubTab('direct');
      return;
    }
    if (slideReturnState.subTab === 'messages') {
      pendingGroupRestoreScrollRef.current = slideReturnState.scrollTop;
      if (slideReturnState.customGroupId !== undefined) {
        setActiveCustomGroupId(slideReturnState.customGroupId || null);
      }
      onChangeSubTab('messages');
    } else {
      setPendingDmRestoreScrollTop(slideReturnState.scrollTop);
      onChangeSubTab('direct');
      onChangeActiveDirectChatId(slideReturnState.directChatId);
    }
    setSlideReturnState(null);
  }, [slideReturnState, onChangeSubTab, onChangeActiveDirectChatId, setActiveCustomGroupId]);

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
    if (insideCustomGroupRoom && activeCustomGroup?.isBurned) {
      onToast(
        tr(
          `Kundi hili limefungwa (Burn ❤️‍🔥) na mmiliki. Sababu: ${activeCustomGroup.burnedReason || 'Ukiukaji wa masharti.'}`,
          `This group has been burned by the owner. Reason: ${activeCustomGroup.burnedReason || 'Policy violation.'}`
        ),
        'error'
      );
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
    if (insideCustomGroupRoom && activeCustomGroup) {
      if (activeCustomGroup.isBurned) {
        onToast(
          tr(
            `Kundi hili limefungwa (Burn ❤️‍🔥): ${activeCustomGroup.burnedReason || 'Limefungiwa huduma.'}`,
            `This group is burned & closed: ${activeCustomGroup.burnedReason || 'Disabled by owner.'}`
          ),
          'error'
        );
        return;
      }
      if (isRemovedFromCustomGroup) {
        onToast(tr('Umeondolewa kwenye kundi hili na admin.', 'You were removed from this group.'), 'error');
        return;
      }
      if (hasLeftCustomGroup) {
        onToast(tr('Umetoka kwenye kundi hili.', 'You left this group.'), 'error');
        return;
      }
      if (!canSendToCustomGroup) {
        onToast(
          tr('Admins pekee ndio wanaoweza kutuma ujumbe kwenye kundi hili.', 'Only group admins can send messages right now.'),
          'error'
        );
        return;
      }
    } else {
      if (isKickedFromGroup) {
        onToast(
          tr('Umeondolewa kwenye kundi hili na msimamizi.', 'You were removed from this group.'),
          'error'
        );
        return;
      }
      if (userMchatPrefs.leftCommunityGroup) {
        onToast(tr('Umetoka kwenye kundi hili. Jiunge tena kuendelea.', 'You left this group. Rejoin to post.'), 'error');
        return;
      }
      if (groupSettings.isLocked && !isAdmin) {
        onToast(
          tr('Kundi limefungwa. Msimamizi pekee ndiye anaweza kutuma ujumbe.', 'Group is locked to admins only.'),
          'error'
        );
        return;
      }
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

    const targetCustomGroup = insideCustomGroupRoom && activeCustomGroup ? activeCustomGroup : null;
    const clientId = targetCustomGroup
      ? generateCustomGroupMessageId(targetCustomGroup.groupId)
      : generateChatMessageId();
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

    const sendPromise = targetCustomGroup
      ? sendGroupChatMessage(targetCustomGroup.groupId, user, userDisplayName, {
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
        })
      : sendChatMessage(user, userDisplayName, {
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
        });

    void sendPromise.catch((err) => {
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
    const targetCustomGroup = insideCustomGroupRoom && activeCustomGroup ? activeCustomGroup : null;
    const clientId = targetCustomGroup
      ? generateCustomGroupMessageId(targetCustomGroup.groupId)
      : generateChatMessageId();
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
      const payload = {
        customId: clientId,
        text: '',
        attachmentType: 'audio' as const,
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
      };
      if (targetCustomGroup) {
        await sendGroupChatMessage(targetCustomGroup.groupId, user, userDisplayName, payload);
      } else {
        await sendChatMessage(user, userDisplayName, payload);
      }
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
        ? tr('Malosha Forums · Mchat Slide', 'Malosha Forums · Mchat Slide')
        : tr('Malosha Forums · Mchat', 'Malosha Forums · Mchat');
    const shareText =
      effectiveSubTab === 'notes'
        ? tr(
            'Soma slide na mafaili muhimu ya Malosha Forums moja kwa moja kwenye simu yako!',
            'Read official study slides and archive files on Malosha Forums!'
          )
        : tr(
            'Karibu tuwasiliane moja kwa moja kwenye Mchat ya Malosha Forums!',
            'Join us directly on Malosha Forums Mchat!'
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
          'Kiungo cha Mchat kimenakiliwa! Tuma kwa marafiki wajiunge moja kwa moja.',
          'Mchat link copied! Share it so friends join Mchat directly.'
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
        height:
          isKeyboardUp || effectiveSubTab === 'notes' || effectiveSubTab === 'diary'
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

  const insideDmRoom = Boolean(
    user && effectiveSubTab === 'direct' && activeDirectThread && !isPrivateChatLocked
  );
  const insideGroupRoom = Boolean(user && effectiveSubTab === 'messages');
  const hasInlineOverlay = Boolean(
    resolvedInviteCode ||
      themePickerOpen ||
      createGroupOpen ||
      ownerGroupsOpen ||
      groupInfoOpen ||
      customGroupInfoOpen ||
      pendingCropImage ||
      lightboxImage ||
      activePdfDoc ||
      (user && forwardingMsg) ||
      infoMsg ||
      editingMsg
  );

  const roomTitle =
    insideCustomGroupRoom && activeCustomGroup ? activeCustomGroup.name : groupSettings.groupName;
  const roomPhoto =
    insideCustomGroupRoom && activeCustomGroup
      ? activeCustomGroup.photoURL
      : groupSettings.groupPhotoUrl;
  const roomIsLocked =
    insideCustomGroupRoom && activeCustomGroup
      ? activeCustomGroup.permissions.sendMessages === 'admins'
      : groupSettings.isLocked;
  const roomDisappearSeconds =
    insideCustomGroupRoom && activeCustomGroup
      ? activeCustomGroup.disappearAfterSeconds
      : groupSettings.disappearAfterSeconds;
  const totalChatsUnreadCount =
    unreadDirectCount +
    (isKickedFromGroup || userMchatPrefs.leftCommunityGroup || userMchatPrefs.hideCommunityGroup
      ? 0
      : groupUnreadCount) +
    customGroupsUnreadCount;

  return (
    <div
      style={shellStyle}
      className="fixed inset-x-0 z-30 mx-auto flex max-w-4xl flex-col overflow-hidden bg-[#EFEAE2] md:bg-transparent md:px-6 md:py-3"
    >
      <section
        aria-label={tr('Mchat ya Jamii ya Malosha', 'Malosha Community Mchat')}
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
                        {!selectedMsg.isDeleted && selectedMsg.senderId !== user?.uid && (
                          <button
                            type="button"
                            onClick={() => {
                              const target = selectedMsg;
                              setSelectedMsg(null);
                              setSelectionMenuOpen(false);
                              void handleStartPrivateChatWith({
                                uid: target.senderId,
                                displayName: target.senderName,
                                photoURL: target.senderPhoto,
                              });
                            }}
                            className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold text-[#075E54] hover:bg-emerald-50"
                          >
                            <MessageCircle className="h-4 w-4 text-[#00A884]" />
                            <span>{tr('Chati Binafsi (DM)', 'Message Privately (DM)')}</span>
                          </button>
                        )}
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
                      setActiveCustomGroupId(null);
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
                    onClick={() => {
                      if (insideCustomGroupRoom) setCustomGroupInfoOpen(true);
                      else setGroupInfoOpen(true);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-1 py-0.5 text-left transition-colors hover:bg-slate-50"
                  >
                    {roomPhoto ? (
                      <img
                        src={roomPhoto}
                        alt={roomTitle}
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
                          {roomTitle}
                        </h1>
                        {insideCustomGroupRoom && activeCustomGroup?.isBurned ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-700">
                            ❤️‍🔥 {tr('Burned', 'Burned')}
                          </span>
                        ) : roomIsLocked ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                        ) : null}
                      </div>
                      <p className="truncate text-[12px] text-[#667781]">
                        {typingStatusLabel ? (
                          <span className="font-semibold text-[#1DAB61]">{typingStatusLabel}</span>
                        ) : insideCustomGroupRoom ? (
                          <span>
                            {tr(
                              `Wanachama ${activeParticipantCount} · Gusa kuona mipangilio`,
                              `${activeParticipantCount} members · Tap for info`
                            )}
                          </span>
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

                <div className="flex shrink-0 items-center gap-1">
                  {showBusinessIcon && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = !businessShowcaseOpen;
                        setBusinessShowcaseOpen(next);
                        if (next) onMarkBusinessAdsSeen?.();
                      }}
                      aria-expanded={businessShowcaseOpen}
                      title={tr('Tazama Biashara Rasmi', 'View Featured Business')}
                      aria-label={tr('Biashara Rasmi', 'Featured Business')}
                      className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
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
                    aria-label={tr('Tafuta kwenye Mchat', 'Search Mchat')}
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
                      <div className="absolute top-11 right-0 z-50 max-h-[70vh] w-60 overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-900 shadow-xl">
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
                            if (insideCustomGroupRoom) setCustomGroupInfoOpen(true);
                            else setGroupInfoOpen(true);
                          }}
                          className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                        >
                          {isAdmin || isCustomGroupAdmin ? (
                            <Settings className="h-4 w-4 text-[#075E54]" />
                          ) : (
                            <Info className="h-4 w-4 text-[#075E54]" />
                          )}
                          <span>{tr('Taarifa & Ruhusa za Kundi', 'Group Info & Permissions')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRoomMenuOpen(false);
                            setThemePickerOpen(true);
                          }}
                          className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold hover:bg-slate-50"
                        >
                          <Palette className="h-4 w-4 text-[#00A884]" />
                          <span>{tr('Mandhari ya Chat (Themes)', 'Chat Wallpaper Themes')}</span>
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
                                ? tr('Sauti ya Mchat imezimwa.', 'Mchat sound muted.')
                                : tr('Sauti ya Mchat imewashwa!', 'Mchat notification sound on!')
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
                        {insideCustomGroupRoom && isAdmin && activeCustomGroup && (
                          <button
                            type="button"
                            onClick={() => {
                              setRoomMenuOpen(false);
                              setCustomGroupInfoOpen(true);
                            }}
                            className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-extrabold text-rose-700 hover:bg-rose-50"
                          >
                            <Flame className="h-4 w-4 text-orange-600" />
                            <span>
                              {activeCustomGroup.isBurned
                                ? tr('Rejesha Kundi (Unburn ❤️‍🔥)', 'Unburn / Restore Group')
                                : tr('Burn Kundi ❤️‍🔥 (Funga)', 'Burn Group ❤️‍🔥')}
                            </span>
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setRoomMenuOpen(false);
                              setOwnerGroupsOpen(true);
                            }}
                            className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-bold text-orange-700 hover:bg-orange-50"
                          >
                            <Flame className="h-4 w-4 text-orange-600" />
                            <span>{tr('Magroup Yote · Burn ❤️‍🔥', 'All User Groups · Burn')}</span>
                          </button>
                        )}
                        {((insideCustomGroupRoom && selfCustomMember?.status === 'active') ||
                          (!insideCustomGroupRoom && !userMchatPrefs.leftCommunityGroup && !isKickedFromGroup)) && (
                          <button
                            type="button"
                            onClick={() => {
                              setRoomMenuOpen(false);
                              setLeaveGroupTarget(
                                insideCustomGroupRoom && activeCustomGroup
                                  ? activeCustomGroup
                                  : 'community'
                              );
                            }}
                            className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-bold text-rose-600 hover:bg-rose-50"
                          >
                            <LogOut className="h-4 w-4 text-rose-600" />
                            <span>{tr('Toka Kwenye Kundi (Leave)', 'Leave Group')}</span>
                          </button>
                        )}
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
                {onBackToForum && showBackToForum && (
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
                    Malosha Mchat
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

              <div className="flex shrink-0 items-center gap-1.5">
                {showBusinessIcon && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !businessShowcaseOpen;
                      setBusinessShowcaseOpen(next);
                      if (next) onMarkBusinessAdsSeen?.();
                    }}
                    aria-expanded={businessShowcaseOpen}
                    title={tr('Tazama Biashara Rasmi', 'View Featured Business')}
                    aria-label={tr('Biashara Rasmi', 'Featured Business')}
                    className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
                      businessShowcaseOpen
                        ? 'border-amber-300 bg-[#0E2640] text-amber-300 shadow-sm ring-1 ring-amber-300/60'
                        : 'animate-malosha-business-btn border-amber-300 bg-gradient-to-br from-amber-50 via-amber-100 to-yellow-50 text-amber-800 hover:border-amber-400 hover:from-amber-100 hover:to-amber-200'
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

                {user && isAdmin && (
                  <button
                    type="button"
                    onClick={() => setOwnerGroupsOpen(true)}
                    title={tr('Magroup Yote ya Watumiaji · Burn ❤️‍🔥', 'All User Groups · Burn')}
                    aria-label={tr('Magroup Yote · Burn', 'All User Groups')}
                    className="inline-flex h-9 items-center gap-1 rounded-full border border-orange-300/60 bg-orange-500/20 px-2.5 text-[11px] font-extrabold text-orange-100 transition-colors hover:bg-orange-500/35"
                  >
                    <Flame className="h-3.5 w-3.5 text-orange-300" aria-hidden="true" />
                    <span className="hidden sm:inline">{tr('Magroup', 'Groups')}</span>
                  </button>
                )}

                {user && (
                  <div className="relative shrink-0" ref={headerMenuRef}>
                    <button
                      type="button"
                      onClick={() => setHeaderMenuOpen((open) => !open)}
                      title={tr('Chaguo za Mchat', 'Mchat options')}
                      aria-label={tr('Chaguo za Mchat', 'Mchat options')}
                      aria-expanded={headerMenuOpen}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white transition-colors hover:bg-white/22"
                    >
                      <MoreVertical className="h-5 w-5" aria-hidden="true" />
                    </button>

                    {headerMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-900 shadow-xl"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            setCreateGroupOpen(true);
                          }}
                          className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-xs font-bold text-slate-800 hover:bg-emerald-50"
                        >
                          <UserPlus className="h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                          <span>{tr('Unda Kundi Jipya', 'Create New Group')}</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setHeaderMenuOpen(false);
                              setOwnerGroupsOpen(true);
                            }}
                            className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-xs font-extrabold text-rose-700 hover:bg-rose-50"
                          >
                            <Flame className="h-4 w-4 shrink-0 text-orange-600" aria-hidden="true" />
                            <span>{tr('Magroup Yote · Burn ❤️‍🔥', 'All Groups · Burn ❤️‍🔥')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            setThemePickerOpen(true);
                          }}
                          className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-xs font-bold text-slate-800 hover:bg-emerald-50"
                        >
                          <Palette className="h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                          <span>{tr('Mandhari ya Chat (Themes)', 'Chat Themes')}</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            openPrivateChatLockModal();
                          }}
                          className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-xs font-bold text-slate-800 hover:bg-emerald-50"
                        >
                          {hasPrivateChatLock ? (
                            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <KeyRound className="h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                          )}
                          <span>
                            {hasPrivateChatLock
                              ? tr('Nenosiri la Private Chat', 'Private Chat Password')
                              : tr('Weka Nenosiri la Private Chat', 'Set Private Chat Lock')}
                          </span>
                        </button>
                        {hasPrivateChatLock && privateChatUnlocked && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setHeaderMenuOpen(false);
                              handleLockPrivateChatNow();
                            }}
                            className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-xs font-bold text-amber-800 hover:bg-amber-50"
                          >
                            <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                            <span>{tr('Funga Private Chats Sasa', 'Lock Private Chats Now')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            void handleShareMchartLink();
                          }}
                          className="flex min-h-[44px] w-full items-center gap-3 px-4 text-left text-xs font-bold text-slate-800 hover:bg-emerald-50"
                        >
                          <Share2 className="h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                          <span>{tr('Shiriki Kiungo cha Mchat', 'Share Mchat Link')}</span>
                        </button>
                        {onOpenAccountSettings && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setHeaderMenuOpen(false);
                              onOpenAccountSettings();
                            }}
                            className="flex min-h-[44px] w-full items-center gap-3 border-t border-slate-100 px-4 text-left text-xs font-bold text-[#0E2640] hover:bg-sky-50"
                          >
                            <Shield className="h-4 w-4 shrink-0 text-[#1D4E89]" aria-hidden="true" />
                            <span>{tr('Vipengele & Akaunti', 'Modules & Account')}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Clean 3-Tab Bar: Chats | Slide | Private Diary */}
            {user && (
              <nav
                aria-label={tr('Vipengele vya Mchat', 'Mchat sections')}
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
                  {totalChatsUnreadCount > 0 && (
                    <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25D366] px-1 text-[10px] font-extrabold text-[#064E46] tabular-nums">
                      {totalChatsUnreadCount > 99 ? '99+' : totalChatsUnreadCount}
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

        {businessShowcaseOpen && showBusinessIcon && !insideDmRoom && (
          <InlineBusinessShowcase
            ads={activeBusinessAds}
            isAdmin={isAdmin}
            onClose={() => setBusinessShowcaseOpen(false)}
            className="mx-2.5 my-2 max-h-[54vh] shrink-0 overflow-y-auto shadow-md sm:mx-4"
          />
        )}

        {!user ? (
          <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto bg-[#EFEAE2] px-6 py-10 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#075E54]/12 text-[#075E54] ring-1 ring-[#075E54]/20">
              <Lock className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-slate-900 sm:text-xl">
              {tr('Mchat ni kwa Wanachama Wenye Akaunti Pekee', 'Mchat Is for Signed-In Members Only')}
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
              onBack={() => onChangeSubTab(lastNonDiarySubTabRef.current || 'direct')}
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
            {isPrivateChatLocked ? (
              <div className="flex h-full flex-col items-center justify-center overflow-y-auto bg-[#EFEAE2] px-5 py-8">
                <form
                  onSubmit={(e) => void handleUnlockPrivateChat(e)}
                  className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-lg"
                >
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#075E54]/10 text-[#075E54] ring-1 ring-[#075E54]/20">
                    <Lock className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <h2 className="mt-4 font-display text-lg font-extrabold text-slate-900">
                    {tr('Private Chats Zimefungwa', 'Private Chats Are Locked')}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {tr(
                      'Weka nenosiri lako la siri ili kusoma au kujibu mazungumzo yako binafsi katika Mchat.',
                      'Enter your private chat password to read or reply to your direct messages.'
                    )}
                  </p>

                  <div className="relative mt-4 text-left">
                    <label htmlFor="mchat-dm-unlock-input" className="sr-only">
                      {tr('Nenosiri la Private Chat', 'Private Chat Password')}
                    </label>
                    <input
                      id="mchat-dm-unlock-input"
                      type={unlockShowPw ? 'text' : 'password'}
                      value={unlockInput}
                      onChange={(e) => {
                        setUnlockInput(e.target.value);
                        if (unlockError) setUnlockError('');
                      }}
                      autoFocus
                      autoComplete="current-password"
                      placeholder={tr('Weka nenosiri hapa...', 'Enter password...')}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pr-11 pl-3.5 text-sm font-medium text-slate-900 outline-none focus:border-[#075E54] focus:bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setUnlockShowPw((prev) => !prev)}
                      aria-label={
                        unlockShowPw
                          ? tr('Ficha nenosiri', 'Hide password')
                          : tr('Onyesha nenosiri', 'Show password')
                      }
                      className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70"
                    >
                      {unlockShowPw ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {unlockError && (
                    <p role="alert" className="mt-2 text-xs font-semibold text-red-600">
                      {unlockError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={unlockChecking}
                    className="mt-4 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#075E54] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#064E46] disabled:opacity-60"
                  >
                    {unlockChecking ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Unlock className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{tr('Fungua Private Chats', 'Unlock Private Chats')}</span>
                  </button>

                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={openPrivateChatLockModal}
                      className="text-xs font-semibold text-[#075E54] underline-offset-2 hover:underline"
                    >
                      {tr('Badili / Ondoa Nenosiri', 'Change / Remove Password')}
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => onChangeSubTab('notes')}
                      className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                    >
                      {tr('Nenda Slide', 'Go to Slide')}
                    </button>
                  </div>
                </form>
              </div>
            ) : activeDirectThread ? (
              <MchartDirectRoom
                thread={activeDirectThread}
                user={user}
                userDisplayName={userDisplayName}
                userPhoto={userPhoto}
                isAdmin={isAdmin}
                isSuspended={isSuspended}
                memberCandidates={mergedMemberCandidates}
                groupSettings={groupSettings}
                canSendToGroup={canSendToCommunityGroup}
                mchatTheme={activeTheme}
                onOpenThemePicker={() => setThemePickerOpen(true)}
                isCommunityJoined={Boolean(user && !isKickedFromGroup && !userMchatPrefs.leftCommunityGroup)}
                communityPreview={communityInvitePreview}
                onOpenGroupInvite={(code) => setInternalInviteCode(code)}
                onOpenJoinedGroup={(gid) => {
                  setActiveCustomGroupId(gid === 'malosha' ? null : gid);
                  onChangeActiveDirectChatId(null);
                  onChangeSubTab('messages');
                }}
                onMentionClick={(uname) => void handleStartChatByUsername(uname)}
                onBackToInbox={() => onChangeActiveDirectChatId(null)}
                onOpenSlide={(scrollTop) => openSlideFromCurrentContext(scrollTop)}
                unreadSlideCount={unreadNotesCount}
                restoreScrollTop={pendingDmRestoreScrollTop}
                onClearRestoreScroll={() => setPendingDmRestoreScrollTop(null)}
                businessAds={activeBusinessAds}
                hideBusinessIconInMchart={hideBusinessIconInMchart}
                hasUnseenBusinessAds={hasUnseenBusinessAds}
                unseenBusinessAdsCount={unseenBusinessAdsCount}
                onMarkBusinessAdsSeen={onMarkBusinessAdsSeen}
                onToast={onToast}
                privateChatLockEnabled={hasPrivateChatLock}
                onOpenPrivateChatLockModal={openPrivateChatLockModal}
                onLockPrivateChatNow={handleLockPrivateChatNow}
              />
            ) : (
              <MchartDirectInbox
                user={user}
                userDisplayName={userDisplayName}
                userPhoto={userPhoto}
                userUsername={userUsername}
                isAdmin={isAdmin}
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
                leftCommunityGroup={userMchatPrefs.leftCommunityGroup}
                hideCommunityGroup={userMchatPrefs.hideCommunityGroup}
                customGroupMemberships={customGroupMemberships}
                onOpenThemePicker={() => setThemePickerOpen(true)}
                onOpenCreateGroup={() => {
                  onRequestMemberDirectory?.();
                  setCreateGroupOpen(true);
                }}
                onRequestMemberDirectory={onRequestMemberDirectory}
                onOpenOwnerGroups={isAdmin ? () => setOwnerGroupsOpen(true) : undefined}
                onOpenCustomGroup={(gid) => {
                  setActiveCustomGroupId(gid);
                  onChangeSubTab('messages');
                }}
                onOpenGroupChat={() => {
                  setActiveCustomGroupId(null);
                  onChangeSubTab('messages');
                }}
                onOpenSlide={() => openSlideFromCurrentContext()}
                unreadSlideCount={unreadNotesCount}
                onSelectThread={(thread) => onChangeActiveDirectChatId(thread.chatId)}
                onStartPrivateChatWith={(target) => handleStartPrivateChatWith(target)}
                onStartChatByUsername={handleStartChatByUsername}
                onSwitchToGroup={() => {
                  setActiveCustomGroupId(null);
                  onChangeSubTab('messages');
                }}
                onSignIn={onSignIn}
                onToast={onToast}
                privateChatLockEnabled={hasPrivateChatLock}
                onOpenPrivateChatLockModal={openPrivateChatLockModal}
                onLockPrivateChatNow={handleLockPrivateChatNow}
              />
            )}
          </div>
        ) : (!insideCustomGroupRoom && isKickedFromGroup) || (insideCustomGroupRoom && isRemovedFromCustomGroup) ? (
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
              onClick={() => {
                setActiveCustomGroupId(null);
                onChangeSubTab('direct');
              }}
              className="mt-5 rounded-xl bg-[#075E54] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#064E46]"
            >
              {tr('Rudi Kwenye Chats', 'Back to Chats')}
            </button>
          </div>
        ) : (
          <>
            {/* Scrollable WhatsApp Chat Canvas themed per user + subtle watermark */}
            <div
              className="relative z-0 min-h-0 flex-1 overflow-hidden transition-colors"
              style={{ background: activeTheme.canvasBackground }}
            >
              <div
                aria-hidden="true"
                className="bg-mchart-watermark pointer-events-none absolute inset-0"
                style={{
                  backgroundColor: 'transparent',
                  opacity: activeTheme.isDark ? 0.22 : 0.85,
                }}
              />
              <div
                ref={scrollBoxRef}
                onScroll={handleTimelineScroll}
                className="relative z-10 h-full touch-pan-y overflow-y-auto overscroll-contain px-2.5 py-2 sm:px-5 sm:py-3"
              >
            {insideCustomGroupRoom && activeCustomGroup?.isBurned && (
              <div className="mb-2.5 rounded-2xl border border-rose-300 bg-gradient-to-r from-rose-50 via-orange-50 to-amber-50 px-3.5 py-2.5 text-xs text-rose-950 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-rose-800">
                    ❤️‍🔥 {tr('Kundi Hili Limefungwa (Burned) na Mmiliki', 'Group Burned & Disabled by Owner')}
                  </p>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setCustomGroupInfoOpen(true)}
                      className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
                    >
                      {tr('Simamia', 'Manage')}
                    </button>
                  )}
                </div>
                {activeCustomGroup.burnedReason && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-800">
                    {tr('Sababu:', 'Reason:')} {activeCustomGroup.burnedReason}
                  </p>
                )}
              </div>
            )}
            {roomDisappearSeconds > 0 && (
              <div className="mb-2.5 flex justify-center">
                <button
                  type="button"
                  onClick={() => {
                    if (insideCustomGroupRoom) setCustomGroupInfoOpen(true);
                    else setGroupInfoOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-[#54656F] shadow-xs"
                >
                  <Clock className="h-3 w-3 text-[#1DAB61]" aria-hidden="true" />
                  <span>
                    {tr(
                      `Ujumbe unaofutika: ${formatDisappearLabel(roomDisappearSeconds, tr)}`,
                      `Disappearing: ${formatDisappearLabel(roomDisappearSeconds, tr)}`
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

            {activeRoomLoading && visibleGroupMessages.length === 0 ? (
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
                    : tr('Anzisha Mazungumzo ya Kundi!', 'Start the Group Chat!')}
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
                  const docBadge =
                    msg.attachmentType === 'document'
                      ? getDocBadgeInfo(msg.attachmentName, msg.attachmentMime)
                      : null;
                  const embeddedInviteCode =
                    !msg.isDeleted && msg.text ? extractGroupInviteCodeFromText(msg.text) : null;

                  return (
                    <React.Fragment key={msg.id}>
                      {showDateDivider && (
                        <div className="my-3 flex justify-center">
                          <span
                            className="rounded-lg px-3 py-1 text-[11px] font-semibold shadow-xs"
                            style={{
                              backgroundColor: activeTheme.dateBadgeBg,
                              color: activeTheme.dateBadgeText,
                            }}
                          >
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
                        {/* 1-Tap DM on Sender Avatar for incoming messages */}
                        {!isOwn && (
                          <div className="w-8 shrink-0">
                            {!isSameSenderAsPrev ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleStartPrivateChatWith({
                                    uid: msg.senderId,
                                    displayName: msg.senderName,
                                    photoURL: msg.senderPhoto,
                                  });
                                }}
                                title={tr(
                                  `Chati binafsi na ${msg.senderName}`,
                                  `Message ${msg.senderName} privately`
                                )}
                                className="rounded-full focus:outline-none focus:ring-2 focus:ring-[#25D366]"
                              >
                                <Avatar
                                  name={msg.senderName}
                                  photoURL={msg.senderPhoto}
                                  uid={msg.senderId}
                                  showOnlineIndicator
                                  size="sm"
                                />
                              </button>
                            ) : null}
                          </div>
                        )}

                        <div
                          style={{
                            backgroundColor: isOwn
                              ? activeTheme.ownBubbleBg
                              : activeTheme.peerBubbleBg,
                            color: isOwn
                              ? activeTheme.ownBubbleText
                              : activeTheme.peerBubbleText,
                          }}
                          className={`relative max-w-[84%] rounded-2xl px-3 py-1.5 shadow-xs transition-all sm:max-w-[70%] ${
                            isOwn
                              ? isSameSenderAsPrev
                                ? ''
                                : 'rounded-tr-xs'
                              : isSameSenderAsPrev
                                ? ''
                                : 'rounded-tl-xs'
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

                              {/* Rich WhatsApp Group Invite Link Card if present */}
                              {embeddedInviteCode && (
                                <MchartGroupInviteMessageCard
                                  inviteCode={embeddedInviteCode}
                                  currentUid={user?.uid || null}
                                  isCommunityJoined={Boolean(
                                    user && !isKickedFromGroup && !userMchatPrefs.leftCommunityGroup
                                  )}
                                  communityPreview={communityInvitePreview}
                                  onOpenInvite={(code) => setInternalInviteCode(code)}
                                  onOpenJoinedGroup={(gid: string) => {
                                    setActiveCustomGroupId(gid === 'malosha' ? null : gid);
                                    onChangeSubTab('messages');
                                  }}
                                />
                              )}

                              {/* Message Text with clickable URLs and @username DM links */}
                              {msg.text && (
                                <p
                                  className={`whitespace-pre-wrap break-words text-[14px] leading-relaxed ${
                                    activeTheme.isDark ? 'text-slate-100' : 'text-slate-900'
                                  }`}
                                >
                                  <LinkedText
                                    text={msg.text}
                                    onMentionClick={(uname) => void handleStartChatByUsername(uname)}
                                    onGroupInviteClick={(code) => setInternalInviteCode(code)}
                                  />
                                </p>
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
                                            if (insideCustomGroupRoom && activeCustomGroup) {
                                              void toggleGroupChatReaction(
                                                activeCustomGroup.groupId,
                                                msg.id,
                                                emoji,
                                                user.uid
                                              );
                                            } else {
                                              void toggleChatMessageReaction(msg.id, emoji, user.uid);
                                            }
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
                                        if (insideCustomGroupRoom && activeCustomGroup) {
                                          void toggleGroupChatReaction(
                                            activeCustomGroup.groupId,
                                            msg.id,
                                            emoji,
                                            user.uid
                                          );
                                        } else {
                                          void toggleChatMessageReaction(msg.id, emoji, user.uid);
                                        }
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

                          {/* Bottom Timestamp + Ticks */}
                          <div
                            className="mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums"
                            style={{ color: isOwn ? activeTheme.ownMetaText : activeTheme.peerMetaText }}
                          >
                            {msg.isEdited && !msg.isDeleted && (
                              <span
                                className="italic"
                                style={{ color: isOwn ? activeTheme.ownMetaText : activeTheme.peerMetaText }}
                              >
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
                              const readBySomeone = activeRoomReadCursors.some(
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

        {/* WhatsApp Pill Composer Footer themed per user */}
        <footer
          className="shrink-0 px-2 py-2 transition-colors sm:px-4 sm:py-2.5"
          style={{ background: activeTheme.footerBackground }}
        >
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

          {pendingDeleteMsg ? (
            <div className="rounded-2xl border border-red-200 bg-white p-3.5 shadow-sm">
              <h4 className="text-sm font-bold text-slate-900">
                {tr('Futa ujumbe huu?', 'Delete this message?')}
              </h4>
              <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                {pendingDeleteMsg.text.trim() ||
                  pendingDeleteMsg.attachmentName ||
                  tr('Kiambatisho', 'Attachment')}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {!pendingDeleteMsg.isDeleted &&
                  (pendingDeleteMsg.senderId === user?.uid ||
                    (insideCustomGroupRoom ? isCustomGroupAdmin : isAdmin)) && (
                    <button
                      type="button"
                      disabled={deletingMsg}
                      onClick={async () => {
                        setDeletingMsg(true);
                        try {
                          if (insideCustomGroupRoom && activeCustomGroup) {
                            await softDeleteGroupChatMessage(
                              activeCustomGroup.groupId,
                              pendingDeleteMsg.id
                            );
                          } else {
                            await softDeleteChatMessage(pendingDeleteMsg.id);
                          }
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
                      className="flex min-h-[38px] flex-1 items-center justify-center rounded-xl bg-red-600 px-3 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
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
                        } else if (insideCustomGroupRoom && activeCustomGroup) {
                          await deleteGroupChatMessageForMe(
                            activeCustomGroup.groupId,
                            pendingDeleteMsg.id,
                            user.uid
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
                    className="flex min-h-[38px] flex-1 items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-60"
                  >
                    {deletingMsg ? '...' : tr('Futa kwangu tu', 'Delete for me')}
                  </button>
                )}

                <button
                  type="button"
                  disabled={deletingMsg}
                  onClick={() => setPendingDeleteMsg(null)}
                  className="flex min-h-[38px] items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {tr('Ghairi', 'Cancel')}
                </button>
              </div>
            </div>
          ) : !user ? (
            <div className="flex flex-col items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-2.5 shadow-xs sm:flex-row">
              <p className="text-center text-xs font-medium text-slate-700 sm:text-left">
                {tr(
                  'Ingia au jisajili ili kutuma ujumbe, picha, na nyaraka kwenye Mchat.',
                  'Sign in or register to send messages, photos, and documents in Mchat.'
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
          ) : !insideCustomGroupRoom && userMchatPrefs.leftCommunityGroup ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-white px-3.5 py-2.5 text-xs shadow-xs">
              <span className="font-semibold text-slate-700">
                {tr('Umetoka kwenye kundi hili.', 'You left this group.')}
              </span>
              <button
                type="button"
                onClick={() => {
                  void setCommunityGroupLeaveState(user.uid, {
                    leftCommunityGroup: false,
                    hideCommunityGroup: false,
                  }).then(() =>
                    onToast(tr('Umejiunga tena na kundi!', 'Rejoined the community group!'))
                  );
                }}
                className="rounded-xl bg-[#00A884] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#008F6F]"
              >
                {tr('Jiunge Tena', 'Rejoin Group')}
              </button>
            </div>
          ) : insideCustomGroupRoom && hasLeftCustomGroup ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-white px-3.5 py-2.5 text-xs shadow-xs">
              <span className="font-semibold text-slate-700">
                {tr('Umetoka kwenye kundi hili.', 'You left this group.')}
              </span>
              {activeCustomGroup && (
                <button
                  type="button"
                  onClick={() => setInternalInviteCode(activeCustomGroup.inviteCode)}
                  className="rounded-xl bg-[#00A884] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#008F6F]"
                >
                  {tr('Jiunge Tena', 'Rejoin')}
                </button>
              )}
            </div>
          ) : insideCustomGroupRoom && activeCustomGroup?.isBurned ? (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-rose-300 bg-gradient-to-r from-rose-50 to-orange-50 px-3.5 py-2.5 text-xs text-rose-900 shadow-xs">
              <div className="flex min-w-0 items-center gap-2">
                <Flame className="h-4.5 w-4.5 shrink-0 text-rose-600" aria-hidden="true" />
                <span className="font-bold">
                  {tr(
                    `❤️‍🔥 Kundi hili limefungwa (Burned) na mmiliki${activeCustomGroup.burnedReason ? ` · Sababu: ${activeCustomGroup.burnedReason}` : '.'}`,
                    `❤️‍🔥 This group has been burned by the owner${activeCustomGroup.burnedReason ? ` · Reason: ${activeCustomGroup.burnedReason}` : '.'}`
                  )}
                </span>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setCustomGroupInfoOpen(true)}
                  className="shrink-0 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                >
                  {tr('Rejesha', 'Unburn')}
                </button>
              )}
            </div>
          ) : roomIsLocked && !(insideCustomGroupRoom ? isCustomGroupAdmin : isAdmin) ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900">
              <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                {tr(
                  'Kundi limefungwa: Admins pekee ndio wanaoweza kutuma ujumbe kwa sasa.',
                  'Group locked: Only admins can send messages right now.'
                )}
              </span>
            </div>
          ) : (
            <>
              <InlineMAiHelperStrip
                isOpen={mAiHelperOpen}
                mode="mchat"
                user={user}
                userDisplayName={userDisplayName}
                currentText={draft}
                contextSnippet={visibleGroupMessages
                  .filter((m) => !m.isDeleted && m.text.trim())
                  .slice(-4)
                  .map((m) => `${m.senderName}: ${m.text.trim()}`)
                  .join('\n')}
                onInsertReplace={(text) => {
                  setDraft(text);
                  inputRef.current?.focus();
                }}
                onAppend={(text) => {
                  setDraft((prev) => (prev.trim() ? `${prev.trimEnd()}\n${text}` : text));
                  inputRef.current?.focus();
                }}
                onSignIn={() => onSignIn('chat')}
                onClose={() => setMAiHelperOpen(false)}
                onToast={onToast}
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
                      if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder={tr('Andika ujumbe...', 'Type a message...')}
                    className="max-h-[160px] flex-1 resize-none overflow-y-auto bg-transparent px-1.5 py-2 text-[15px] leading-snug text-[#111B21] placeholder-[#667781] outline-none sm:text-sm"
                  />

                  {/* M-Ai & Attach Paperclip Buttons */}
                  <div className="relative flex items-center" ref={attachMenuRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setMAiHelperOpen((prev) => !prev);
                        setAttachMenuOpen(false);
                        setEmojiOpen(false);
                      }}
                      aria-pressed={mAiHelperOpen}
                      aria-label={tr('Msaidizi wa M-Ai', 'M-Ai Assistant')}
                      title={tr('Tumia M-Ai kuandika au kurekebisha ujumbe', 'Use M-Ai to write or polish message')}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
                        mAiHelperOpen
                          ? 'bg-[#075E54] text-white'
                          : 'text-[#075E54] hover:bg-emerald-50'
                      }`}
                    >
                      <Bot className="h-4.5 w-4.5" aria-hidden="true" />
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
        </footer>
          </>
        )}
        </div>

        {/* Inline WhatsApp-Style Group Invite Page (Community OR Custom Group) */}
        {resolvedInviteCode && (
          <MchartGroupInviteModal
            isOpen
            groupSettings={groupSettings}
            membersCount={mergedMemberCandidates.length}
            customInvite={
              resolvedInviteCode === 'malosha'
                ? null
                : customInvitePreview || {
                    inviteCode: resolvedInviteCode,
                    groupId: '',
                    groupName: invitePreviewLoading
                      ? tr('Inapakia kundi...', 'Loading group...')
                      : tr('Kundi la Mchat', 'Mchat Group'),
                    description: '',
                    photoURL: '',
                    membersCount: 0,
                    approveNewMembers: false,
                  }
            }
            isAlreadyMember={
              resolvedInviteCode === 'malosha'
                ? Boolean(user && !isKickedFromGroup && !userMchatPrefs.leftCommunityGroup)
                : customInviteMemberStatus === 'active'
            }
            isPendingApproval={customInviteMemberStatus === 'pending'}
            joiningBusy={joiningInviteBusy}
            onViewGroup={() => {
              const targetGid =
                resolvedInviteCode === 'malosha' ? null : customInvitePreview?.groupId || null;
              dismissAllInviteModal();
              if (!user) {
                onSignIn('chat');
                return;
              }
              setActiveCustomGroupId(targetGid);
              onChangeSubTab('messages');
            }}
            onJoin={() => {
              if (!user) {
                onSignIn('chat');
                return;
              }
              if (resolvedInviteCode === 'malosha') {
                void (async () => {
                  if (userMchatPrefs.leftCommunityGroup) {
                    await setCommunityGroupLeaveState(user.uid, {
                      leftCommunityGroup: false,
                      hideCommunityGroup: false,
                    });
                  }
                  dismissAllInviteModal();
                  setActiveCustomGroupId(null);
                  onChangeSubTab('messages');
                })();
                return;
              }
              if (!customInvitePreview || joiningInviteBusy) return;
              setJoiningInviteBusy(true);
              void joinChatGroupViaInvite(
                resolvedInviteCode,
                user,
                userDisplayName,
                userPhoto,
                userUsername
              )
                .then((res) => {
                  if (res.outcome === 'pending_approval') {
                    setCustomInviteMemberStatus('pending');
                    onToast(
                      tr(
                        'Ombi lako la kujiunga limetumwa kwa Admins wa kundi!',
                        'Join request sent to group admins!'
                      )
                    );
                  } else {
                    dismissAllInviteModal();
                    setActiveCustomGroupId(res.groupId);
                    onChangeSubTab('messages');
                    onToast(tr('Karibu kundini!', 'Joined group!'));
                  }
                })
                .catch((err) => {
                  onToast(
                    err instanceof Error ? err.message : tr('Imeshindwa kujiunga.', 'Join failed.'),
                    'error'
                  );
                })
                .finally(() => setJoiningInviteBusy(false));
            }}
            onClose={dismissAllInviteModal}
          />
        )}

        {/* Inline Per-User Chat Themes Settings Page */}
        {!resolvedInviteCode && themePickerOpen && user && (
          <MchatThemePickerModal
            isOpen
            currentThemeId={activeTheme.id}
            onSelectTheme={(tid) => {
              setUserMchatPrefs((prev) => ({ ...prev, themeId: tid }));
              void saveUserMchatTheme(user.uid, tid);
              const chosen = MCHAT_THEMES.find((t) => t.id === tid);
              onToast(
                tr(
                  `Mandhari "${chosen?.nameSw || tid}" yamewekwa kwenye akaunti yako tu!`,
                  `Theme "${chosen?.nameEn || tid}" applied to your account only!`
                )
              );
            }}
            onClose={() => setThemePickerOpen(false)}
          />
        )}

        {/* Inline Create WhatsApp-Style Group Page */}
        {!resolvedInviteCode && !themePickerOpen && createGroupOpen && user && (
          <MchartCreateGroupModal
            isOpen
            user={user}
            userDisplayName={userDisplayName}
            userPhoto={userPhoto}
            username={userUsername}
            memberCandidates={mergedMemberCandidates}
            onCreated={(createdGroup) => {
              setCreateGroupOpen(false);
              setActiveCustomGroupId(createdGroup.groupId);
              onChangeSubTab('messages');
              onToast(
                tr(
                  `Kundi "${createdGroup.name}" limeundwa!`,
                  `Group "${createdGroup.name}" created!`
                )
              );
            }}
            onClose={() => setCreateGroupOpen(false)}
            onToast={onToast}
          />
        )}

        {/* Inline Custom Group Info, Admins, Permissions & Join Requests Page */}
        {!resolvedInviteCode &&
          !themePickerOpen &&
          !createGroupOpen &&
          customGroupInfoOpen &&
          user &&
          activeCustomGroup && (
            <MchartCustomGroupInfoModal
              isOpen
              onClose={() => setCustomGroupInfoOpen(false)}
              user={user}
              isAdmin={isAdmin}
              group={activeCustomGroup}
              memberCandidates={mergedMemberCandidates}
              messages={customGroupMessages}
              onStartDirectChat={(member) => {
                setCustomGroupInfoOpen(false);
                void handleStartPrivateChatWith(member);
              }}
              onLeftGroup={(deletedFromList) => {
                setCustomGroupInfoOpen(false);
                if (deletedFromList) {
                  setActiveCustomGroupId(null);
                  onChangeSubTab('direct');
                }
              }}
              onShareInviteToChat={async (inviteUrl, grp) => {
                await sendGroupChatMessage(grp.groupId, user, userDisplayName, {
                  text: `Jiunge na kundi letu la "${grp.name}": ${inviteUrl}`,
                });
                setCustomGroupInfoOpen(false);
                onToast(tr('Kadi ya mwaliko imetumwa kundini!', 'Invite link shared to chat!'));
              }}
              onToast={onToast}
            />
          )}

        {/* Inline Owner All-Groups Discovery & Burn Governance Page */}
        {!resolvedInviteCode &&
          !themePickerOpen &&
          !createGroupOpen &&
          !customGroupInfoOpen &&
          ownerGroupsOpen &&
          isAdmin &&
          user && (
            <div className="flex h-full min-h-0 flex-1 flex-col bg-slate-50">
              <header className="flex shrink-0 items-center justify-between gap-2 bg-[#075E54] px-3 py-3 text-white sm:px-5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setOwnerGroupsOpen(false);
                      setBurnTargetGroupId(null);
                      setBurnReasonDraft('');
                    }}
                    aria-label={tr('Rudi', 'Back')}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-extrabold">
                      ❤️‍🔥 {tr('Magroup Yote ya Watumiaji (Burn Control)', 'All User Groups · Burn Control')}
                    </h2>
                    <p className="truncate text-[11px] text-emerald-100">
                      {tr(
                        `Jumla magroup ${ownerAllGroups.length} · Yaliyofungwa ${ownerAllGroups.filter((g) => g.isBurned).length}`,
                        `${ownerAllGroups.length} total groups · ${ownerAllGroups.filter((g) => g.isBurned).length} burned`
                      )}
                    </p>
                  </div>
                </div>
                <Flame className="h-5 w-5 shrink-0 text-orange-300" aria-hidden="true" />
              </header>

              <div className="shrink-0 border-b border-slate-200 bg-white px-3 py-2.5 sm:px-5">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={ownerGroupsSearch}
                    onChange={(e) => setOwnerGroupsSearch(e.target.value)}
                    placeholder={tr(
                      'Tafuta jina la kundi, muundaji au sababu...',
                      'Search group name, creator, or reason...'
                    )}
                    className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pr-3 pl-9 text-xs text-slate-900 outline-none focus:border-[#075E54]"
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: tr(`Zote (${ownerAllGroups.length})`, `All (${ownerAllGroups.length})`) },
                      {
                        id: 'active',
                        label: tr(
                          `Yanayofanya Kazi (${ownerAllGroups.filter((g) => !g.isBurned).length})`,
                          `Active (${ownerAllGroups.filter((g) => !g.isBurned).length})`
                        ),
                      },
                      {
                        id: 'burned',
                        label: tr(
                          `Burned ❤️‍🔥 (${ownerAllGroups.filter((g) => g.isBurned).length})`,
                          `Burned ❤️‍🔥 (${ownerAllGroups.filter((g) => g.isBurned).length})`
                        ),
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setOwnerGroupsFilter(f.id)}
                      className={`rounded-full px-3 py-1 text-[11px] font-bold transition-colors ${
                        ownerGroupsFilter === f.id
                          ? 'bg-[#075E54] text-white'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-5">
                {loadingOwnerGroups ? (
                  <div className="flex items-center justify-center py-12 text-xs font-semibold text-slate-500">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {tr('Inapakia magroup yote...', 'Loading all user groups...')}
                  </div>
                ) : (() => {
                  const q = ownerGroupsSearch.trim().toLowerCase();
                  const filtered = ownerAllGroups.filter((g) => {
                    if (ownerGroupsFilter === 'active' && g.isBurned) return false;
                    if (ownerGroupsFilter === 'burned' && !g.isBurned) return false;
                    if (!q) return true;
                    return (
                      g.name.toLowerCase().includes(q) ||
                      g.creatorName.toLowerCase().includes(q) ||
                      g.description.toLowerCase().includes(q) ||
                      (g.burnedReason || '').toLowerCase().includes(q)
                    );
                  });

                  if (filtered.length === 0) {
                    return (
                      <div className="mx-auto my-8 max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-600">
                        {tr('Hakuna kundi lililopatikana.', 'No matching groups found.')}
                      </div>
                    );
                  }

                  return (
                    <div className="mx-auto max-w-3xl space-y-3 pb-8">
                      {filtered.map((g) => {
                        const isConfirming = burnTargetGroupId === g.groupId;
                        const isBusy = burnBusyId === g.groupId;
                        return (
                          <div
                            key={g.groupId}
                            className={`rounded-2xl border p-3.5 shadow-2xs ${
                              g.isBurned
                                ? 'border-rose-300 bg-gradient-to-br from-rose-50/90 to-orange-50/70'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-3">
                                {g.photoURL ? (
                                  <img
                                    src={g.photoURL}
                                    alt={g.name}
                                    referrerPolicy="no-referrer"
                                    className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                                  />
                                ) : (
                                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#075E54] text-white">
                                    <Users className="h-5 w-5 text-[#25D366]" />
                                  </div>
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <h3 className="truncate text-sm font-extrabold text-slate-900">
                                      {g.name}
                                    </h3>
                                    {g.isBurned ? (
                                      <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                        ❤️‍🔥 Burned
                                      </span>
                                    ) : (
                                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                        {tr('Hai', 'Active')}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 truncate text-[11px] text-slate-600">
                                    {tr('Muundaji:', 'Creator:')} <span className="font-semibold">{g.creatorName}</span> · {g.membersCount} {tr('wanachama', 'members')}
                                  </p>
                                </div>
                              </div>
                            </div>

                            {g.description && (
                              <p className="mt-2 line-clamp-2 text-xs text-slate-600">{g.description}</p>
                            )}
                            {g.lastMessageText && (
                              <p className="mt-1 truncate rounded-lg bg-slate-100/80 px-2.5 py-1 text-[11px] text-slate-600">
                                {tr('Ujumbe wa mwisho:', 'Last msg:')} {g.lastMessageText}
                              </p>
                            )}

                            {g.isBurned && g.burnedReason && (
                              <div className="mt-2 rounded-xl border border-rose-200 bg-white/90 px-3 py-2 text-xs text-rose-900">
                                <span className="font-bold">{tr('Sababu ya kufunga:', 'Burn reason:')}</span>{' '}
                                {g.burnedReason}
                              </div>
                            )}

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setOwnerGroupsOpen(false);
                                  setActiveCustomGroupId(g.groupId);
                                  onChangeSubTab('messages');
                                }}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
                              >
                                <MessageCircle className="h-3.5 w-3.5 text-[#075E54]" />
                                <span>{tr('Fungua Kundi', 'Open Group')}</span>
                              </button>

                              {g.isBurned ? (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => {
                                    setBurnBusyId(g.groupId);
                                    void unburnChatGroup(g)
                                      .then(() => {
                                        onToast(
                                          tr(
                                            `Kundi "${g.name}" limerejeshwa tena!`,
                                            `Group "${g.name}" unburned and restored!`
                                          )
                                        );
                                      })
                                      .catch((err) => {
                                        onToast(
                                          err instanceof Error ? err.message : tr('Imeshindwa kurejesha.', 'Restore failed.'),
                                          'error'
                                        );
                                      })
                                      .finally(() => setBurnBusyId(null));
                                  }}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>{isBusy ? tr('Inarejesha...', 'Restoring...') : tr('Ondoa Burn · Rejesha', 'Unburn & Restore')}</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isConfirming) {
                                      setBurnTargetGroupId(null);
                                      setBurnReasonDraft('');
                                    } else {
                                      setBurnTargetGroupId(g.groupId);
                                      setBurnReasonDraft('');
                                    }
                                  }}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs hover:from-rose-700 hover:to-orange-700"
                                >
                                  <Flame className="h-3.5 w-3.5" />
                                  <span>{tr('Burn ❤️‍🔥 (Funga Kundi)', 'Burn Group ❤️‍🔥')}</span>
                                </button>
                              )}
                            </div>

                            {isConfirming && !g.isBurned && (
                              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/90 p-3">
                                <label className="block text-[11px] font-bold text-rose-900">
                                  {tr(
                                    'Andika sababu ya ku-burn ❤️‍🔥 na kufunga kundi hili:',
                                    'Enter reason for burning ❤️‍🔥 and disabling this group:'
                                  )}
                                </label>
                                <textarea
                                  rows={2}
                                  maxLength={300}
                                  value={burnReasonDraft}
                                  onChange={(e) => setBurnReasonDraft(e.target.value)}
                                  placeholder={tr(
                                    'Mfano: Ukiukaji wa maadili, utapeli au matusi...',
                                    'E.g., Harassment, scam links, or policy violations...'
                                  )}
                                  className="mt-1.5 w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-rose-500"
                                />
                                <div className="mt-2 flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={isBusy || burnReasonDraft.trim().length < 3}
                                    onClick={() => {
                                      setBurnBusyId(g.groupId);
                                      void burnChatGroup(g, user.uid, burnReasonDraft)
                                        .then(() => {
                                          setBurnTargetGroupId(null);
                                          setBurnReasonDraft('');
                                          onToast(
                                            tr(
                                              `Kundi "${g.name}" lime-burn ❤️‍🔥 na kufungwa kabisa!`,
                                              `Group "${g.name}" has been burned ❤️‍🔥!`
                                            )
                                          );
                                        })
                                        .catch((err) => {
                                          onToast(
                                            err instanceof Error ? err.message : tr('Imeshindwa ku-burn kundi.', 'Failed to burn group.'),
                                            'error'
                                          );
                                        })
                                        .finally(() => setBurnBusyId(null));
                                    }}
                                    className="rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-50"
                                  >
                                    {isBusy ? tr('Inafunga...', 'Burning...') : tr('Thibitisha Burn ❤️‍🔥', 'Confirm Burn ❤️‍🔥')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setBurnTargetGroupId(null);
                                      setBurnReasonDraft('');
                                    }}
                                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    {tr('Ghairi', 'Cancel')}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

        {/* Inline Community Group Info, Admin Controls & Invite Share Page */}
        {!resolvedInviteCode && !themePickerOpen && !createGroupOpen && !customGroupInfoOpen && !ownerGroupsOpen && groupInfoOpen && (
          <MchartGroupInfoModal
            isOpen
            onClose={() => setGroupInfoOpen(false)}
            user={user}
            isAdmin={isAdmin}
            groupSettings={groupSettings}
            memberCandidates={mergedMemberCandidates}
            messages={messages}
            onStartPrivateChatWith={(member) => {
              setGroupInfoOpen(false);
              void handleStartPrivateChatWith(member);
            }}
            onLeaveGroup={
              user && !userMchatPrefs.leftCommunityGroup && !isKickedFromGroup
                ? () => {
                    setGroupInfoOpen(false);
                    setLeaveGroupTarget('community');
                  }
                : undefined
            }
            onToast={onToast}
            onClearAllChats={handleExecuteClearAllChats}
          />
        )}

        {/* Inline Image Resize / Crop Page */}
        {!resolvedInviteCode &&
          !themePickerOpen &&
          !createGroupOpen &&
          !customGroupInfoOpen &&
          !ownerGroupsOpen &&
          !groupInfoOpen &&
          pendingCropImage && (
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
        {!resolvedInviteCode &&
          !themePickerOpen &&
          !createGroupOpen &&
          !customGroupInfoOpen &&
          !ownerGroupsOpen &&
          !groupInfoOpen &&
          !pendingCropImage &&
          lightboxImage && (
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
        {!resolvedInviteCode &&
          !themePickerOpen &&
          !createGroupOpen &&
          !customGroupInfoOpen &&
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
        {!resolvedInviteCode &&
          !themePickerOpen &&
          !createGroupOpen &&
          !customGroupInfoOpen &&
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
                if (insideCustomGroupRoom && activeCustomGroup) {
                  await sendGroupChatMessage(
                    activeCustomGroup.groupId,
                    user,
                    userDisplayName,
                    {
                      text: forwardingMsg.text,
                      attachmentType: forwardingMsg.attachmentType,
                      attachmentUrl: forwardingMsg.attachmentUrl,
                      attachmentName: forwardingMsg.attachmentName,
                      attachmentSize: forwardingMsg.attachmentSize,
                      attachmentMime: forwardingMsg.attachmentMime,
                      audioDurationSec: forwardingMsg.audioDurationSec,
                      forwardedFromName: forwardingMsg.senderName,
                    }
                  );
                } else {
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
                }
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
        {!resolvedInviteCode &&
          !themePickerOpen &&
          !createGroupOpen &&
          !customGroupInfoOpen &&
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
                  ? activeRoomReadCursors.filter(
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
        {!resolvedInviteCode &&
          !themePickerOpen &&
          !createGroupOpen &&
          !customGroupInfoOpen &&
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
                if (insideCustomGroupRoom && activeCustomGroup) {
                  await editGroupChatMessage(activeCustomGroup.groupId, editingMsg.id, nextText);
                } else {
                  await editChatMessage(editingMsg.id, nextText);
                }
                onToast(tr('Ujumbe umehaririwa!', 'Message updated!'));
              }}
            />
          )}

        {/* Leave Group Choice Modal (Leave Only vs Leave & Delete From List) */}
        <MchartLeaveGroupModal
          isOpen={Boolean(leaveGroupTarget)}
          groupName={
            leaveGroupTarget === 'community'
              ? groupSettings.groupName
              : leaveGroupTarget?.name || ''
          }
          busy={leavingGroupBusy}
          onClose={() => setLeaveGroupTarget(null)}
          onConfirmLeave={(deleteFromList) => {
            if (!user || !leaveGroupTarget) return;
            setLeavingGroupBusy(true);
            void (async () => {
              try {
                if (leaveGroupTarget === 'community') {
                  await setCommunityGroupLeaveState(user.uid, {
                    leftCommunityGroup: true,
                    hideCommunityGroup: deleteFromList,
                  });
                } else {
                  await leaveChatGroup(leaveGroupTarget.groupId, user.uid, { deleteFromList });
                }
                setLeaveGroupTarget(null);
                onToast(
                  deleteFromList
                    ? tr(
                        'Umetoka na kulifuta kundi kwenye orodha yako.',
                        'Left and removed group from your list.'
                      )
                    : tr('Umetoka kwenye kundi.', 'You left the group.')
                );
                if (deleteFromList) {
                  setActiveCustomGroupId(null);
                  onChangeSubTab('direct');
                }
              } catch (err) {
                onToast(
                  err instanceof Error ? err.message : tr('Imeshindwa kutoka.', 'Leave failed.'),
                  'error'
                );
              } finally {
                setLeavingGroupBusy(false);
              }
            })();
          }}
        />

        {/* Private Chat Password Settings Modal */}
        {privateChatLockModalOpen && user && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="private-chat-lock-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
            onClick={() => {
              if (!lockSaving) setPrivateChatLockModalOpen(false);
            }}
          >
            <div
              className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 bg-[#075E54] px-5 py-4 text-white">
                <div className="flex items-center gap-2.5">
                  <KeyRound className="h-5 w-5 text-[#25D366]" aria-hidden="true" />
                  <h3 id="private-chat-lock-title" className="font-display text-base font-bold">
                    {hasPrivateChatLock
                      ? tr('Simamia Nenosiri la Private Chat', 'Manage Private Chat Password')
                      : tr('Weka Nenosiri la Private Chat', 'Set Private Chat Password')}
                  </h3>
                </div>
                <button
                  type="button"
                  disabled={lockSaving}
                  onClick={() => setPrivateChatLockModalOpen(false)}
                  aria-label={tr('Funga', 'Close')}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={(e) => void handleSavePrivateChatPassword(e)} className="space-y-4 p-5">
                <p className="text-xs leading-relaxed text-slate-600">
                  {hasPrivateChatLock
                    ? tr(
                        'Private chats zako zinalindwa kwa nenosiri. Unaweza kubadilisha nenosiri, kuliondoa, au kufunga chats sasa hivi.',
                        'Your private chats are protected by a password. You can change, remove, or lock immediately.'
                      )
                    : tr(
                        'Weka nenosiri la siri ili mtu mwingine akishika simu au akaunti asiweze kusoma mazungumzo yako binafsi katika Mchat.',
                        'Set a private password so nobody using your device can open and read your direct messages in Mchat.'
                      )}
                </p>

                {hasPrivateChatLock && (
                  <div>
                    <label
                      htmlFor="dm-lock-current"
                      className="block text-xs font-bold text-slate-700"
                    >
                      {tr('Nenosiri la Sasa', 'Current Password')}
                    </label>
                    <input
                      id="dm-lock-current"
                      type={lockShowPw ? 'text' : 'password'}
                      value={lockCurrentInput}
                      onChange={(e) => setLockCurrentInput(e.target.value)}
                      autoComplete="current-password"
                      placeholder={tr('Weka nenosiri la sasa...', 'Enter current password...')}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 outline-none focus:border-[#075E54]"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="dm-lock-new" className="block text-xs font-bold text-slate-700">
                    {hasPrivateChatLock
                      ? tr('Nenosiri Jipya (angalau herufi 4)', 'New Password (min 4 chars)')
                      : tr('Nenosiri Jipya (angalau herufi 4)', 'Password (min 4 chars)')}
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="dm-lock-new"
                      type={lockShowPw ? 'text' : 'password'}
                      value={lockNewInput}
                      onChange={(e) => setLockNewInput(e.target.value)}
                      autoComplete="new-password"
                      placeholder={tr('Weka nenosiri jipya...', 'Enter new password...')}
                      className="min-h-[42px] w-full rounded-xl border border-slate-300 py-2 pr-10 pl-3.5 text-sm text-slate-900 outline-none focus:border-[#075E54]"
                    />
                    <button
                      type="button"
                      onClick={() => setLockShowPw((prev) => !prev)}
                      aria-label={
                        lockShowPw
                          ? tr('Ficha nenosiri', 'Hide password')
                          : tr('Onyesha nenosiri', 'Show password')
                      }
                      className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                    >
                      {lockShowPw ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="dm-lock-confirm" className="block text-xs font-bold text-slate-700">
                    {tr('Thibitisha Nenosiri', 'Confirm Password')}
                  </label>
                  <input
                    id="dm-lock-confirm"
                    type={lockShowPw ? 'text' : 'password'}
                    value={lockConfirmInput}
                    onChange={(e) => setLockConfirmInput(e.target.value)}
                    autoComplete="new-password"
                    placeholder={tr('Andika tena nenosiri...', 'Re-enter password...')}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 outline-none focus:border-[#075E54]"
                  />
                </div>

                {lockError && (
                  <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                    {lockError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {hasPrivateChatLock && privateChatUnlocked && (
                    <button
                      type="button"
                      disabled={lockSaving}
                      onClick={() => {
                        setPrivateChatLockModalOpen(false);
                        handleLockPrivateChatNow();
                      }}
                      className="mr-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                    >
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tr('Funga Sasa', 'Lock Now')}</span>
                    </button>
                  )}

                  {hasPrivateChatLock && (
                    <button
                      type="button"
                      disabled={lockSaving}
                      onClick={() => void handleRemovePrivateChatPassword()}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-60"
                    >
                      <span>{tr('Ondoa Nenosiri', 'Remove Lock')}</span>
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={lockSaving}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#075E54] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#064E46] disabled:opacity-60"
                  >
                    {lockSaving ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {hasPrivateChatLock
                        ? tr('Hifadhi Mabadiliko', 'Save Password')
                        : tr('Washa Nenosiri', 'Enable Lock')}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
