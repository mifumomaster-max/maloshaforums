import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Timestamp,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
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
  MessageCirclePlus,
  MoreVertical,
  Palette,
  Paperclip,
  Pin,
  Reply as ReplyIcon,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Smile,
  Store,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  db,
  handleFirestoreError,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  markFirestoreQuotaExceeded,
  OperationType,
} from '../firebase';
import {
  ChatAttachmentUploadResult,
  downloadChatAttachmentFile,
  optimizeCloudinaryUrl,
  uploadChatFileToCloudinary,
} from '../services/cloudinaryService';
import {
  buildUsernameShareUrl,
  claimUsername,
  isValidUsernameFormat,
  normalizeUsernameInput,
  resolveUsernameToMember,
} from '../services/chatGroupService';
import {
  DEFAULT_MCHART_GROUP_SETTINGS,
  deleteDirectMessageForMe,
  editDirectMessage,
  ensureDirectChatThread,
  generateDirectMessageId,
  lookupMemberProfileByIdOrCard,
  markDirectChatRead,
  markDirectViewOnceConsumed,
  sendChatMessage,
  sendDirectMessage,
  softDeleteDirectMessage,
  toggleBlockDirectChatUser,
  toggleDirectMessageReaction,
} from '../services/forumService';
import {
  AuthPromptReason,
  BusinessAd,
  ChatMessage,
  DirectChatMessage,
  DirectChatThread,
  GroupInvitePreview,
  MchartGroupReadCursor,
  MchartGroupSettings,
  MchartStatus,
  MemberDirectoryCandidate,
  UserGroupMembershipIndex,
  UserProfile,
} from '../types';
import { useLanguage } from '../context/LanguageContext';
import { useUserPresence } from '../context/UserPresenceContext';
import { isChatSoundMuted, setChatSoundMuted } from '../utils/chatSound';
import {
  DEFAULT_MCHAT_THEME_ID,
  MchatThemePreset,
  getMchatThemeById,
} from '../utils/mchatThemes';
import { AuthorName, Avatar, OnlineStatusPill } from './Avatar';
import { ImageResizeModal } from './ImageResizeModal';
import { InlineBusinessShowcase } from './InlineBusinessShowcase';
import { InlineMAiHelperStrip } from './InlineMAiHelperStrip';
import { MchartGroupInviteMessageCard, extractGroupInviteCodeFromText } from './MchartGroupInviteCard';
import { MchartStatusTab } from './MchartStatusView';
import { EditMessageModal, ForwardMessageModal, MessageInfoModal } from './MchartMessageModals';
import { LinkedText } from './RichText';
import { MobilePdfNoteReader } from './MobilePdfNoteReader';
import { AuthorVerificationBadge } from './VerificationBadge';
import { VoiceNoteBubble, VoiceRecorderBar, formatAudioSeconds } from './VoiceNoteControls';
import { WhatsAppMessageRow } from './WhatsAppMessageRow';

type OptimisticDmMessage = DirectChatMessage & { __localMs: number };

const dmMessagesCache = new Map<string, DirectChatMessage[]>();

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

function formatClockTime(ts: Timestamp | null): string {
  if (!ts) return '';
  const date = ts.toDate();
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
}

function formatDateKey(ts: Timestamp | null): string {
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

export function getPartnerFromThread(
  thread: DirectChatThread,
  selfUid: string
): {
  uid: string;
  name: string;
  photo: string;
  unreadCount: number;
} {
  const selfIsA = selfUid === thread.participantA;
  return {
    uid: selfIsA ? thread.participantB : thread.participantA,
    name: selfIsA ? thread.participantBName : thread.participantAName,
    photo: selfIsA ? thread.participantBPhoto : thread.participantAPhoto,
    unreadCount: selfIsA ? thread.unreadCountA : thread.unreadCountB,
  };
}

const REACTION_CHOICES = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface MchartDirectInboxProps {
  user: User | null;
  userDisplayName: string;
  userPhoto: string;
  userUsername?: string;
  isAdmin?: boolean;
  isSuspended?: boolean;
  threads: DirectChatThread[];
  statuses: MchartStatus[];
  loadingStatuses: boolean;
  memberCandidates: MemberDirectoryCandidate[];
  groupSettings?: MchartGroupSettings;
  latestGroupMessage?: ChatMessage | null;
  groupReadCursors?: MchartGroupReadCursor[];
  groupUnreadCount?: number;
  groupTypingLabel?: string;
  isKickedFromGroup?: boolean;
  hideCommunityGroup?: boolean;
  leftCommunityGroup?: boolean;
  customGroupMemberships?: UserGroupMembershipIndex[];
  onOpenGroupChat?: () => void;
  onOpenCustomGroup?: (groupId: string) => void;
  onOpenCreateGroup?: () => void;
  onOpenOwnerGroups?: () => void;
  onOpenThemePicker?: () => void;
  onOpenSlide?: () => void;
  unreadSlideCount?: number;
  onSelectThread: (thread: DirectChatThread) => void;
  onStartPrivateChatWith: (
    target: {
      uid: string;
      displayName: string;
      photoURL?: string;
    },
    initialMessage?: string
  ) => Promise<void>;
  onStartChatByUsername?: (rawUsername: string) => Promise<void>;
  onSwitchToGroup: () => void;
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
  privateChatLockEnabled?: boolean;
  onOpenPrivateChatLockModal?: () => void;
  onLockPrivateChatNow?: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  const clean = text.trim();
  if (!clean) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(clean);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = clean;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export const MchartDirectInbox: React.FC<MchartDirectInboxProps> = ({
  user,
  userDisplayName,
  userPhoto,
  userUsername = '',
  isAdmin = false,
  isSuspended = false,
  threads,
  statuses,
  loadingStatuses,
  memberCandidates,
  onRequestMemberDirectory,
  groupSettings = DEFAULT_MCHART_GROUP_SETTINGS,
  latestGroupMessage = null,
  groupReadCursors = [],
  groupUnreadCount = 0,
  groupTypingLabel = '',
  isKickedFromGroup = false,
  hideCommunityGroup = false,
  leftCommunityGroup = false,
  customGroupMemberships = [],
  onOpenGroupChat,
  onOpenCustomGroup,
  onOpenCreateGroup,
  onOpenOwnerGroups,
  onOpenThemePicker,
  onOpenSlide,
  unreadSlideCount = 0,
  onSelectThread,
  onStartPrivateChatWith,
  onStartChatByUsername,
  onSwitchToGroup,
  onSignIn,
  onToast,
  privateChatLockEnabled = false,
  onOpenPrivateChatLockModal,
  onLockPrivateChatNow,
}) => {
  const { tr, formatTime } = useLanguage();
  const openGroupHandler = onOpenGroupChat || onSwitchToGroup;
  const { isUserOnline, getDirectPartnerTyping } = useUserPresence();
  const [search, setSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookingUpMainSearch, setLookingUpMainSearch] = useState(false);
  const [startingUid, setStartingUid] = useState<string | null>(null);
  const [statusFullscreen, setStatusFullscreen] = useState(false);
  const [copiedUsernameLink, setCopiedUsernameLink] = useState(false);
  const [localUsername, setLocalUsername] = useState(userUsername || '');
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernameAccordionOpen, setUsernameAccordionOpen] = useState(false);
  const [usernameInput, setUsernameInput] = useState(userUsername || '');
  const [savingUsername, setSavingUsername] = useState(false);

  useEffect(() => {
    if (userUsername) {
      setLocalUsername(userUsername);
      if (!editingUsername) {
        setUsernameInput(userUsername);
      }
    }
  }, [userUsername, editingUsername]);

  const activeUsername = (localUsername || userUsername || '').trim();

  const handleSaveUsernameInMchat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || savingUsername) return;
    const clean = normalizeUsernameInput(usernameInput);
    if (!isValidUsernameFormat(clean)) {
      onToast(
        tr(
          'Username lazima iwe na herufi ndogo, namba au (_) kati ya herufi 3 hadi 24.',
          'Username must be 3–24 lowercase letters, numbers, or underscores.'
        ),
        'error'
      );
      return;
    }
    setSavingUsername(true);
    try {
      const saved = await claimUsername(user, clean, {
        displayName: userDisplayName,
        photoURL: userPhoto,
        username: activeUsername,
      } as UserProfile);
      setLocalUsername(saved);
      setUsernameInput(saved);
      setEditingUsername(false);
      setUsernameAccordionOpen(true);
      onToast(tr(`@${saved} imehifadhiwa kwenye Mchat!`, `@${saved} saved on Mchat!`));
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kuhifadhi username.', 'Failed to save username.'),
        'error'
      );
    } finally {
      setSavingUsername(false);
    }
  };

  const handleCopyOrShareUsername = async (preferNativeShare: boolean) => {
    if (!activeUsername) return;
    const url = buildUsernameShareUrl(activeUsername);
    const shareMessage = `${tr(
      `Nicheki kwenye Malosha Mchat kupitia username yangu @${activeUsername}:`,
      `Chat with me directly on Malosha Mchat using @${activeUsername}:`
    )}\n${url}`;

    if (preferNativeShare && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Malosha Mchat · @${activeUsername}`,
          text: shareMessage,
          url,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    const ok = await copyTextToClipboard(preferNativeShare ? shareMessage : url);
    if (ok) {
      setCopiedUsernameLink(true);
      onToast(
        tr(
          `Kiungo cha @${activeUsername} kimenakiliwa! Mtumie mtu yeyote aguse muanze kuchart.`,
          `@${activeUsername} link copied! Share it so anyone can tap to chat.`
        )
      );
      window.setTimeout(() => setCopiedUsernameLink(false), 2200);
    }
  };

  const sortedThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = [...threads].sort((a, b) => {
      const am = a.lastMessageAt ? a.lastMessageAt.toMillis() : 0;
      const bm = b.lastMessageAt ? b.lastMessageAt.toMillis() : 0;
      return bm - am;
    });
    if (!q || !user) return list;
    return list.filter((t) => {
      const partner = getPartnerFromThread(t, user.uid);
      return (
        partner.name.toLowerCase().includes(q) ||
        t.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [threads, search, user]);

  const existingPartnerUids = useMemo(() => {
    const set = new Set<string>();
    if (!user) return set;
    threads.forEach((t) => {
      const partner = getPartnerFromThread(t, user.uid);
      set.add(partner.uid);
    });
    return set;
  }, [threads, user]);

  const allMembersAZ = useMemo(() => {
    return memberCandidates
      .filter((m) => !user || m.uid !== user.uid)
      .slice()
      .sort((a, b) =>
        a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
      );
  }, [memberCandidates, user]);

  const directoryMatchesAZ = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cleanQ = q.replace(/^@+/, '');
    if (!q) return allMembersAZ;
    return allMembersAZ.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        Boolean(m.username && (m.username.toLowerCase().includes(cleanQ) || `@${m.username.toLowerCase()}`.includes(q)))
    );
  }, [allMembersAZ, search]);

  const groupedDirectoryAZ = useMemo(() => {
    const groups: { letter: string; members: MemberDirectoryCandidate[] }[] = [];
    const byLetter = new Map<string, MemberDirectoryCandidate[]>();
    directoryMatchesAZ.forEach((m) => {
      const first = (m.displayName.trim().charAt(0) || '#').toUpperCase();
      const letter = /^[A-Z]$/.test(first) ? first : '#';
      const arr = byLetter.get(letter);
      if (arr) arr.push(m);
      else byLetter.set(letter, [m]);
    });
    const keys = Array.from(byLetter.keys()).sort((a, b) => {
      if (a === '#') return 1;
      if (b === '#') return -1;
      return a.localeCompare(b);
    });
    keys.forEach((letter) => {
      const members = byLetter.get(letter) || [];
      groups.push({ letter, members });
    });
    return groups;
  }, [directoryMatchesAZ]);

  const filteredCandidates = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return allMembersAZ;
    return allMembersAZ.filter(
      (m) =>
        m.displayName.toLowerCase().includes(q) ||
        (m.username && `@${m.username}`.toLowerCase().includes(q))
    );
  }, [allMembersAZ, memberSearch]);

  const handleDirectLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = memberSearch.trim();
    if (!q) return;
    setLookingUp(true);
    try {
      let found: MemberDirectoryCandidate | null = null;
      if (q.startsWith('@') || /^[a-zA-Z0-9_]{3,24}$/.test(q)) {
        found = await resolveUsernameToMember(q);
      }
      if (!found) {
        found = await lookupMemberProfileByIdOrCard(q);
      }
      if (!found) {
        onToast(
          tr(
            'Hakuna mwanachama aliyepatikana kwa @username hiyo au namba ya MLF.',
            'No member found matching that @username or MLF card ID.'
          ),
          'error'
        );
        return;
      }
      if (user && found.uid === user.uid) {
        onToast(tr('Hiki ni kitambulisho chako mwenyewe.', 'That is your own account ID.'), 'error');
        return;
      }
      setStartingUid(found.uid);
      await onStartPrivateChatWith(found);
      setPickerOpen(false);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kuanza mazungumzo.', 'Could not start chat.'),
        'error'
      );
    } finally {
      setLookingUp(false);
      setStartingUid(null);
    }
  };

  if (!user) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F4F7FA] p-5">
        <div className="max-w-sm rounded-2xl border border-slate-200 bg-white px-6 py-8 text-center shadow-xs">
          <Lock className="mx-auto h-9 w-9 text-[#075E54]" aria-hidden="true" />
          <h3 className="mt-3 text-base font-bold text-slate-900">
            {tr('Mazungumzo Binafsi ya Siri (DM)', 'Private 1-on-1 Chats')}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            {tr(
              'Ingia kwenye akaunti yako ili uweze kuchart moja kwa moja na mwanachama mmoja kwa faragha kamili baina yenu wawili pekee.',
              'Sign in to message individual members privately with strict two-participant privacy.'
            )}
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => onSignIn('chat')}
              className="min-h-[42px] rounded-xl bg-[#075E54] px-4 py-2 text-xs font-bold text-white hover:bg-[#064E46]"
            >
              {tr('Ingia Kuanza Kuchart Binafsi', 'Sign In to Start Private Chat')}
            </button>
            <button
              type="button"
              onClick={openGroupHandler}
              className="min-h-[38px] rounded-xl border border-slate-300 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {tr('Rudi Kwenye Kundi Kuu', 'Back to Group Chat')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-0 bg-white">
      <div
        className={`h-full ${
          statusFullscreen ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        <div className="mx-auto max-w-3xl pb-6">
          {/* Search Bar (Full-Width Clean Row) */}
          <div className="px-3 pt-3 pb-2 sm:px-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#667781]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onFocus={() => onRequestMemberDirectory?.()}
                onChange={(e) => {
                  onRequestMemberDirectory?.();
                  setSearch(e.target.value);
                }}
                placeholder={tr('Tafuta jina, @username au kundi...', 'Search name, @username, or group...')}
                className="min-h-[42px] w-full rounded-full bg-[#F0F2F5] py-2 pr-4 pl-10 text-xs text-[#111B21] placeholder:text-[#667781] focus:bg-[#E9EDEF] focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          {/* Horizontal Carousel Strip for All Mchat Tools */}
          <div
            role="region"
            aria-label={tr('Zana za Mchat', 'Mchat tools carousel')}
            className="flex items-center gap-2 overflow-x-auto snap-x scroll-px-3 px-3 pb-2.5 sm:px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              aria-label={
                pickerOpen
                  ? tr('Funga Orodha', 'Close Picker')
                  : tr('Anza Chat na Mtu', 'New Private Chat')
              }
              className={`snap-start inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap shadow-xs transition-colors ${
                pickerOpen
                  ? 'bg-[#075E54] text-white'
                  : 'bg-[#1DAB61] text-white hover:bg-[#179453]'
              }`}
            >
              <MessageCirclePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {pickerOpen ? tr('Funga Chat', 'Close') : tr('Chat Mpya', 'New Chat')}
              </span>
            </button>

            {onOpenCreateGroup && (
              <button
                type="button"
                onClick={onOpenCreateGroup}
                title={tr('Unda Kundi Jipya', 'Create New Group')}
                className="snap-start inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#075E54]/20 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#075E54] whitespace-nowrap shadow-2xs transition-colors hover:bg-emerald-100"
              >
                <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tr('+ Kundi', '+ Group')}</span>
              </button>
            )}

            {isAdmin && onOpenOwnerGroups && (
              <button
                type="button"
                onClick={onOpenOwnerGroups}
                title={tr('Dhibiti Magroup Yote (Burn ❤️‍🔥)', 'Manage All User Groups (Burn)')}
                className="snap-start inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-orange-300 bg-gradient-to-r from-orange-50 to-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 whitespace-nowrap shadow-2xs transition-colors hover:from-orange-100 hover:to-rose-100"
              >
                <Flame className="h-4 w-4 shrink-0 text-orange-600" aria-hidden="true" />
                <span>{tr('Magroup · Burn ❤️‍🔥', 'All Groups · Burn')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (editingUsername) {
                  setEditingUsername(false);
                  setUsernameAccordionOpen(false);
                } else {
                  setUsernameAccordionOpen((open) => !open);
                }
              }}
              aria-expanded={usernameAccordionOpen || editingUsername}
              className={`snap-start inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold whitespace-nowrap shadow-2xs transition-colors ${
                usernameAccordionOpen || editingUsername
                  ? 'border-[#075E54] bg-[#075E54] text-white'
                  : 'border-emerald-200 bg-emerald-50/90 text-[#075E54] hover:bg-emerald-100'
              }`}
            >
              <span className="font-mono text-[13px] font-black leading-none">@</span>
              <span>
                {activeUsername
                  ? `@${activeUsername}`
                  : tr('Weka Username', 'Set Username')}
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
                  usernameAccordionOpen || editingUsername ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {onOpenThemePicker && (
              <button
                type="button"
                onClick={onOpenThemePicker}
                title={tr('Mandhari ya Mchat (Themes)', 'Chat Themes')}
                className="snap-start inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#075E54] whitespace-nowrap shadow-2xs transition-colors hover:bg-emerald-50"
              >
                <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tr('Themes', 'Themes')}</span>
              </button>
            )}

            {privateChatLockEnabled && onLockPrivateChatNow && (
              <button
                type="button"
                onClick={onLockPrivateChatNow}
                title={tr('Funga Private Chats Sasa', 'Lock Private Chats Now')}
                className="snap-start inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 whitespace-nowrap shadow-2xs transition-colors hover:bg-amber-100"
              >
                <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
                <span>{tr('Funga Sasa', 'Lock Now')}</span>
              </button>
            )}

            {onOpenPrivateChatLockModal && (
              <button
                type="button"
                onClick={onOpenPrivateChatLockModal}
                title={
                  privateChatLockEnabled
                    ? tr('Badili au Ondoa Nenosiri la Private Chat', 'Change or Remove Private Chat Password')
                    : tr('Weka Nenosiri la Private Chat', 'Set Private Chat Password')
                }
                className={`snap-start inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold whitespace-nowrap shadow-2xs transition-colors ${
                  privateChatLockEnabled
                    ? 'border-emerald-300 bg-emerald-50 text-[#075E54] hover:bg-emerald-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {privateChatLockEnabled ? (
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                ) : (
                  <KeyRound className="h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
                )}
                <span>
                  {privateChatLockEnabled
                    ? tr('Nenosiri Limewashwa', 'Lock Active')
                    : tr('Weka Nenosiri', 'Chat Lock')}
                </span>
              </button>
            )}

            {onOpenSlide && (
              <button
                type="button"
                onClick={onOpenSlide}
                title={tr('Fungua Slide', 'Open Slide')}
                className="snap-start relative inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#075E54] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shadow-xs transition-colors hover:bg-[#064E46]"
              >
                <BookOpen className="h-4 w-4 shrink-0 text-[#25D366]" aria-hidden="true" />
                <span>Slide</span>
                {unreadSlideCount > 0 && (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25D366] px-1 text-[10px] font-extrabold text-[#064E46] tabular-nums">
                    {unreadSlideCount > 99 ? '99+' : unreadSlideCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (activeUsername) {
                  void handleCopyOrShareUsername(true);
                } else {
                  setUsernameAccordionOpen(true);
                  setEditingUsername(true);
                }
              }}
              title={tr('Shiriki kiungo chako cha Mchat', 'Share your Mchat link')}
              className="snap-start inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 whitespace-nowrap shadow-2xs transition-colors hover:bg-slate-50"
            >
              <Share2 className="h-4 w-4 shrink-0 text-[#075E54]" aria-hidden="true" />
              <span>{tr('Shiriki', 'Share')}</span>
            </button>
          </div>

          {/* Quick direct @username lookup from main inbox search bar */}
          {(() => {
            const rawQ = search.trim();
            const cleanHandle = normalizeUsernameInput(rawQ);
            const looksLikeHandle =
              Boolean(cleanHandle) &&
              (rawQ.startsWith('@') || isValidUsernameFormat(rawQ)) &&
              cleanHandle.length >= 3;
            if (!looksLikeHandle) return null;
            return (
              <div className="px-3 pb-2 sm:px-4">
                <button
                  type="button"
                  disabled={lookingUpMainSearch}
                  onClick={() => {
                    if (lookingUpMainSearch) return;
                    setLookingUpMainSearch(true);
                    const run = onStartChatByUsername
                      ? onStartChatByUsername(cleanHandle)
                      : resolveUsernameToMember(cleanHandle).then(async (found) => {
                          if (!found) {
                            onToast(
                              tr(
                                `Mtumiaji @${cleanHandle} hajapatikana.`,
                                `User @${cleanHandle} not found.`
                              ),
                              'error'
                            );
                            return;
                          }
                          if (found.uid === user.uid) {
                            onToast(tr('Hii ni @username yako mwenyewe.', 'This is your own @username.'), 'error');
                            return;
                          }
                          await onStartPrivateChatWith(found);
                        });
                    void run.finally(() => setLookingUpMainSearch(false));
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-[#1DAB61]/40 bg-emerald-50/90 px-3.5 py-2 text-left text-xs font-bold text-[#075E54] transition-colors hover:bg-emerald-100 disabled:opacity-60"
                >
                  <span className="truncate">
                    {lookingUpMainSearch
                      ? tr(`Inamtafuta @${cleanHandle}...`, `Looking up @${cleanHandle}...`)
                      : tr(
                          `Anza mazungumzo (DM) na @${cleanHandle}`,
                          `Message @${cleanHandle} directly`
                        )}
                  </span>
                  <span className="shrink-0 rounded-lg bg-[#075E54] px-2.5 py-1 text-[11px] font-bold text-white">
                    {lookingUpMainSearch ? '...' : tr('Fungua DM', 'Chat')}
                  </span>
                </button>
              </div>
            );
          })()}

          {/* Expandable Mchat @username Accordion (create, edit, copy link, share) */}
          {(usernameAccordionOpen || editingUsername) && (
            <div className="px-3 pb-2.5 sm:px-4">
              {!activeUsername || editingUsername ? (
                <form
                  onSubmit={(e) => void handleSaveUsernameInMchat(e)}
                  className="rounded-2xl border border-emerald-200/90 bg-emerald-50/75 px-3 py-2.5 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <p className="text-[11.5px] font-extrabold text-[#075E54]">
                      {activeUsername
                        ? tr('Badilisha @username yako ya Mchat', 'Edit your Mchat @username')
                        : tr('Weka @username yako ya Mchat', 'Set your Mchat @username')}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingUsername(false);
                        setUsernameAccordionOpen(false);
                        if (activeUsername) setUsernameInput(activeUsername);
                      }}
                      aria-label={tr('Funga', 'Close')}
                      className="rounded-lg p-1 text-slate-500 hover:bg-emerald-100 hover:text-[#075E54]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {!activeUsername && (
                    <p className="mt-0.5 text-[10.5px] font-medium text-slate-600">
                      {tr(
                        'Mtu akigusa kiungo chako mnaanza kuchart papo hapo',
                        'Anyone who taps your link can chat with you'
                      )}
                    </p>
                  )}
                  <div className="mt-2 flex items-center gap-1.5">
                    <div className="flex min-h-[40px] flex-1 items-center rounded-xl border border-emerald-300 bg-white px-2.5 focus-within:border-[#075E54]">
                      <span className="font-mono text-xs font-extrabold text-[#075E54]">@</span>
                      <input
                        type="text"
                        value={usernameInput}
                        onChange={(e) =>
                          setUsernameInput(e.target.value.replace(/^@+/, '').toLowerCase())
                        }
                        placeholder={tr('mfano: juma_255', 'e.g. juma_255')}
                        maxLength={24}
                        className="w-full bg-transparent pl-1 font-mono text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingUsername || !usernameInput.trim()}
                      className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl bg-[#075E54] px-3.5 text-xs font-bold text-white hover:bg-[#064E46] disabled:opacity-50"
                    >
                      {savingUsername ? tr('Inahifadhi...', 'Saving...') : tr('Hifadhi', 'Save')}
                    </button>
                    {editingUsername && activeUsername && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingUsername(false);
                          setUsernameInput(activeUsername);
                        }}
                        className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        {tr('Ghairi', 'Cancel')}
                      </button>
                    )}
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200/80 bg-emerald-50/75 px-3 py-2.5 text-xs shadow-2xs">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-semibold text-slate-600">
                        {tr('Username yako:', 'Your @username:')}
                      </span>
                      <span className="font-mono font-extrabold text-[#075E54]">
                        @{activeUsername}
                      </span>
                    </div>
                    <p className="truncate font-mono text-[10.5px] text-slate-500">
                      {buildUsernameShareUrl(activeUsername)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setUsernameInput(activeUsername);
                        setEditingUsername(true);
                      }}
                      title={tr('Badilisha @username', 'Edit @username')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Hariri', 'Edit')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyOrShareUsername(false)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-white px-2.5 py-1 text-[11px] font-bold text-[#075E54] ring-1 ring-emerald-200 hover:bg-emerald-100"
                    >
                      {copiedUsernameLink ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedUsernameLink ? tr('Imenakiliwa', 'Copied') : tr('Nakili', 'Copy')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyOrShareUsername(true)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#075E54] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#064E46]"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tr('Shiriki', 'Share')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Embedded Status Strip inside Chats */}
          <div className="px-3 pb-2 sm:px-4">
            <MchartStatusTab
              embedded
              statuses={statuses}
              loading={loadingStatuses}
              user={user}
              userDisplayName={userDisplayName}
              userPhoto={userPhoto}
              isSuspended={isSuspended}
              memberCandidates={memberCandidates}
              onStartPrivateChatWith={onStartPrivateChatWith}
              onSignIn={onSignIn}
              onToast={onToast}
              onFullscreenActiveChange={setStatusFullscreen}
            />
          </div>

        {/* Member Picker Drawer */}
        {pickerOpen && (
          <section className="overflow-hidden rounded-2xl border border-[#BFD7F2] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 bg-emerald-50/70 px-4 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#075E54]">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{tr('Chagua Mwanachama wa Kuchart Naye', 'Select Member to Message')}</span>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label={tr('Funga', 'Close')}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-200/70"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleDirectLookup} className="flex gap-2 border-b border-slate-100 p-3">
              <input
                type="text"
                value={memberSearch}
                onFocus={() => onRequestMemberDirectory?.()}
                onChange={(e) => {
                  onRequestMemberDirectory?.();
                  setMemberSearch(e.target.value);
                }}
                placeholder={tr(
                  'Tafuta jina, @username au namba ya MLF...',
                  'Search name, @username, or MLF card ID...'
                )}
                className="min-h-[38px] flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs text-slate-900 focus:border-[#075E54] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={lookingUp || !memberSearch.trim()}
                className="min-h-[38px] shrink-0 rounded-xl bg-[#00A884] px-3.5 text-xs font-bold text-white hover:bg-[#008F6F] disabled:opacity-50"
              >
                {lookingUp ? tr('Inatafuta...', 'Finding...') : tr('Tafuta', 'Find')}
              </button>
            </form>

            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {filteredCandidates.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-slate-500">
                  {tr(
                    'Hakuna mwanachama aliyepatikana kwa jina hilo. Unaweza kuandika namba yake ya MLF hapo juu.',
                    'No matching active members found. You can look up a member by their MLF card ID above.'
                  )}
                </p>
              ) : (
                filteredCandidates.map((m) => {
                  const online = isUserOnline(m.uid);
                  const alreadyChatted = existingPartnerUids.has(m.uid);
                  const busy = startingUid === m.uid;
                  return (
                    <button
                      key={m.uid}
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setStartingUid(m.uid);
                        void onStartPrivateChatWith(m).finally(() => {
                          setStartingUid(null);
                          setPickerOpen(false);
                        });
                      }}
                      className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-emerald-50/50 disabled:opacity-60"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          name={m.displayName}
                          photoURL={m.photoURL}
                          uid={m.uid}
                          showOnlineIndicator
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-slate-900">
                              <AuthorName uid={m.uid} fallback={m.displayName} />
                            </span>
                            <AuthorVerificationBadge uid={m.uid} size="xs" />
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {online
                              ? tr('Mtandaoni sasa', 'Online now')
                              : alreadyChatted
                                ? tr('Mna mazungumzo tayari', 'Existing chat')
                                : tr('Mwanachama wa Malosha', 'Malosha member')}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-lg bg-[#075E54]/10 px-2.5 py-1 text-[11px] font-bold text-[#075E54]">
                        {busy ? '...' : tr('Chati', 'Message')}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </section>
        )}

        {/* Unified WhatsApp Chats List (Group pinned #1 + 1-on-1 DMs) */}
        <section className="bg-white">
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {/* #1 PINNED COMMUNITY GROUP CHAT ROW */}
            {!hideCommunityGroup && (() => {
              const q = search.trim().toLowerCase();
              const latestText = latestGroupMessage
                ? latestGroupMessage.isDeleted
                  ? tr('Ujumbe ulifutwa', 'Message deleted')
                  : latestGroupMessage.text.trim() ||
                    (latestGroupMessage.attachmentType === 'audio'
                      ? `🎤 ${tr('Ujumbe wa sauti', 'Voice note')}`
                      : latestGroupMessage.attachmentType === 'image'
                        ? `📷 ${tr('Picha', 'Photo')}`
                        : `📄 ${latestGroupMessage.attachmentName || tr('Nyaraka', 'Document')}`)
                : tr('Gusa hapa kufungua kundi kuu la gumzo', 'Tap to open community group chat');
              const matchesSearch =
                !q ||
                groupSettings.groupName.toLowerCase().includes(q) ||
                latestText.toLowerCase().includes(q);
              if (!matchesSearch) return null;

              const isOwnLatestGroup = Boolean(
                latestGroupMessage && user && latestGroupMessage.senderId === user.uid && !latestGroupMessage.isDeleted
              );
              const latestGroupMs = latestGroupMessage?.createdAt ? latestGroupMessage.createdAt.toMillis() : 0;
              const groupMsgWasReadBySomeone = Boolean(
                isOwnLatestGroup &&
                  latestGroupMs > 0 &&
                  groupReadCursors.some(
                    (r) => r.uid !== user.uid && r.lastReadAt && r.lastReadAt.toMillis() >= latestGroupMs
                  )
              );

              const hasGroupUnread = groupUnreadCount > 0 && !isKickedFromGroup;

              return (
                <button
                  type="button"
                  onClick={openGroupHandler}
                  className={`flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors ${
                    hasGroupUnread
                      ? 'bg-emerald-50/45 hover:bg-emerald-50/75'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="relative h-12 w-12 shrink-0">
                    {groupSettings.groupPhotoUrl ? (
                      <img
                        src={groupSettings.groupPhotoUrl}
                        alt={groupSettings.groupName}
                        referrerPolicy="no-referrer"
                        className="h-12 w-12 rounded-full object-cover ring-1 ring-slate-200"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#075E54] text-white">
                        <Users className="h-5 w-5 text-[#25D366]" aria-hidden="true" />
                      </div>
                    )}
                    {hasGroupUnread && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-[#25D366] ring-2 ring-white"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-[15px] font-bold text-[#111B21]">
                          {groupSettings.groupName}
                        </span>
                        {groupSettings.isLocked && (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                        )}
                        {groupSettings.disappearAfterSeconds > 0 && (
                          <Clock className="h-3.5 w-3.5 shrink-0 text-[#1DAB61]" aria-hidden="true" />
                        )}
                      </div>
                      <span
                        className={`shrink-0 text-[11px] tabular-nums ${
                          hasGroupUnread
                            ? 'font-bold text-[#1DAB61]'
                            : 'text-[#667781]'
                        }`}
                      >
                        {latestGroupMessage?.createdAt ? formatTime(latestGroupMessage.createdAt) : ''}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2">
                      {isKickedFromGroup ? (
                        <p className="truncate text-[13px] font-semibold text-red-600">
                          {tr('Umeondolewa kwenye kundi na msimamizi', 'Removed from group')}
                        </p>
                      ) : groupTypingLabel ? (
                        <p className="truncate text-[13px] font-semibold text-[#1DAB61]">
                          {groupTypingLabel}
                        </p>
                      ) : (
                        <p
                          className={`flex min-w-0 items-center gap-1 truncate text-[13px] ${
                            hasGroupUnread ? 'font-semibold text-[#111B21]' : 'text-[#667781]'
                          }`}
                        >
                          {isOwnLatestGroup &&
                            (groupMsgWasReadBySomeone ? (
                              <CheckCheck className="h-4 w-4 shrink-0 text-[#53BDEB]" aria-hidden="true" />
                            ) : (
                              <CheckCheck className="h-4 w-4 shrink-0 text-[#8696A0]" aria-hidden="true" />
                            ))}
                          <span className="truncate">
                            {latestGroupMessage ? (
                              <>
                                <span className="font-medium text-[#54656F]">
                                  {latestGroupMessage.senderId === user.uid
                                    ? tr('Wewe: ', 'You: ')
                                    : `~ ${latestGroupMessage.senderName}: `}
                                </span>
                                {latestText}
                              </>
                            ) : (
                              latestText
                            )}
                          </span>
                        </p>
                      )}
                      <div className="flex shrink-0 items-center gap-1.5">
                        {leftCommunityGroup && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            {tr('Umetoka', 'Left')}
                          </span>
                        )}
                        {hasGroupUnread && (
                          <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#1DAB61] px-1.5 text-[11px] font-bold text-white tabular-nums shadow-xs">
                            {groupUnreadCount > 99 ? '99+' : groupUnreadCount}
                          </span>
                        )}
                        <Pin className="h-3.5 w-3.5 text-[#8696A0]" aria-hidden="true" />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })()}

            {/* CUSTOM USER-CREATED GROUPS */}
            {customGroupMemberships
              .filter((g) => !g.hiddenFromList && g.status !== 'kicked')
              .filter((g) => {
                const q = search.trim().toLowerCase();
                if (!q) return true;
                return (
                  g.groupName.toLowerCase().includes(q) ||
                  g.lastMessageText.toLowerCase().includes(q)
                );
              })
              .map((g) => {
                const hasUnread = g.unreadCount > 0 && g.status === 'active';
                return (
                  <button
                    key={g.groupId}
                    type="button"
                    onClick={() => onOpenCustomGroup?.(g.groupId)}
                    className={`flex w-full items-center gap-3.5 px-4 py-3 text-left transition-colors ${
                      hasUnread
                        ? 'bg-emerald-50/45 hover:bg-emerald-50/75'
                        : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="relative h-12 w-12 shrink-0">
                      {g.groupPhotoUrl ? (
                        <img
                          src={g.groupPhotoUrl}
                          alt={g.groupName}
                          referrerPolicy="no-referrer"
                          className="h-12 w-12 rounded-full object-cover ring-1 ring-slate-200"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#075E54] text-white">
                          <Users className="h-5 w-5 text-[#25D366]" aria-hidden="true" />
                        </div>
                      )}
                      {hasUnread && (
                        <span
                          aria-hidden="true"
                          className="absolute -top-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-[#25D366] ring-2 ring-white"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[15px] font-bold text-[#111B21]">
                            {g.groupName}
                          </span>
                          {(g.role === 'owner' || g.role === 'admin') && (
                            <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#075E54]">
                              Admin
                            </span>
                          )}
                        </div>
                        <span
                          className={`shrink-0 text-[11px] tabular-nums ${
                            hasUnread ? 'font-bold text-[#1DAB61]' : 'text-[#667781]'
                          }`}
                        >
                          {g.lastMessageAt
                            ? g.lastMessageAt.toDate().toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: false,
                              })
                            : ''}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-[13px] ${
                            hasUnread ? 'font-semibold text-[#111B21]' : 'text-[#667781]'
                          }`}
                        >
                          {g.status === 'left'
                            ? tr('Ulitoka kwenye kundi hili', 'You left this group')
                            : g.lastMessageText || tr('Gusa kufungua mazungumzo ya kundi', 'Tap to open group')}
                        </p>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {g.status === 'left' && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              {tr('Umetoka', 'Left')}
                            </span>
                          )}
                          {hasUnread && (
                            <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#1DAB61] px-1.5 text-[11px] font-bold text-white tabular-nums">
                              {g.unreadCount > 99 ? '99+' : g.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}

            {/* 1-on-1 DM THREADS BELOW GROUPS */}
            {sortedThreads.length === 0 ? (
              <div className="px-5 py-7 text-center">
                <Lock className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
                <p className="mt-2 text-xs font-bold text-slate-700">
                  {tr(
                    'Bado huna mazungumzo binafsi (DM) na mtu mmoja.',
                    'No private 1-on-1 conversations yet.'
                  )}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-[11px] text-slate-500">
                  {tr(
                    'Bonyeza "Chat Mpya" hapo juu au gusa jina la mwanachama hapa chini.',
                    'Tap "New Chat" above or tap any member below to message.'
                  )}
                </p>
              </div>
            ) : (
              sortedThreads.map((thread) => {
                const partner = getPartnerFromThread(thread, user.uid);
                const partnerTyping = getDirectPartnerTyping(partner.uid, thread.chatId);
                const isOwnLast = thread.lastSenderId === user.uid;
                const partnerReadAt =
                  user.uid === thread.participantA ? thread.lastReadAtB : thread.lastReadAtA;
                const lastMsgMs = thread.lastMessageAt ? thread.lastMessageAt.toMillis() : 0;
                const partnerReadLast = Boolean(
                  isOwnLast &&
                    partnerReadAt &&
                    lastMsgMs > 0 &&
                    partnerReadAt.toMillis() >= lastMsgMs
                );

                return (
                  <button
                    key={thread.chatId}
                    type="button"
                    onClick={() => onSelectThread(thread)}
                    className="flex w-full items-center gap-3.5 bg-white px-4 py-3 text-left transition-colors hover:bg-slate-50"
                  >
                    <Avatar
                      name={partner.name}
                      photoURL={partner.photo}
                      uid={partner.uid}
                      showOnlineIndicator
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate text-[15px] font-bold text-[#111B21]">
                            <AuthorName uid={partner.uid} fallback={partner.name} />
                          </span>
                          <AuthorVerificationBadge uid={partner.uid} size="xs" />
                        </div>
                        <span
                          className={`shrink-0 text-[11px] tabular-nums ${
                            partner.unreadCount > 0
                              ? 'font-bold text-[#1DAB61]'
                              : 'text-[#667781]'
                          }`}
                        >
                          {thread.lastMessageAt ? formatTime(thread.lastMessageAt) : ''}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        {(thread.blockedByUids || []).includes(user.uid) ? (
                          <p className="flex min-w-0 items-center gap-1 truncate text-[12.5px] font-semibold text-rose-700">
                            <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{tr('Umemzuia mwanachama huyu', 'You blocked this user')}</span>
                          </p>
                        ) : partnerTyping ? (
                          <p className="truncate text-[13px] font-semibold text-[#1DAB61]">
                            {tr('anaandika...', 'typing...')}
                          </p>
                        ) : (
                          <p className="flex min-w-0 items-center gap-1 truncate text-[13px] text-[#667781]">
                            {isOwnLast &&
                              (partnerReadLast ? (
                                <CheckCheck
                                  className="h-4 w-4 shrink-0 text-[#53BDEB]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <CheckCheck
                                  className="h-4 w-4 shrink-0 text-[#8696A0]"
                                  aria-hidden="true"
                                />
                              ))}
                            <span className="truncate">
                              {isOwnLast ? (
                                <span className="font-medium text-[#54656F]">
                                  {tr('Wewe: ', 'You: ')}
                                </span>
                              ) : null}
                              {thread.lastMessageText ||
                                tr('Anza kuandika ujumbe...', 'Start messaging...')}
                            </span>
                          </p>
                        )}
                        {partner.unreadCount > 0 && (
                          <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#1DAB61] px-1.5 text-[11px] font-bold text-white tabular-nums">
                            {partner.unreadCount > 99 ? '99+' : partner.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Full WhatsApp-Style A-Z Member Contacts Directory */}
        <section className="mx-3 mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:mx-4">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Users className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {search.trim()
                  ? tr('Wanachama Waliopatikana (A–Z)', 'Matching Members (A–Z)')
                  : tr('Wanachama Wote Jukwaani (A–Z)', 'All Platform Members (A–Z)')}{' '}
                ({directoryMatchesAZ.length})
              </h3>
            </div>
            <span className="text-[11px] font-medium text-slate-400">
              {tr('Gusa jina kuanza DM', 'Tap name to message')}
            </span>
          </div>

          {groupedDirectoryAZ.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-slate-500">
              {search.trim()
                ? tr(
                    `Hakuna mwanachama aliyepatikana kwa jina "${search.trim()}".`,
                    `No member found matching "${search.trim()}".`
                  )
                : tr(
                    'Orodha ya wanachama inapakia...',
                    'Loading platform members...'
                  )}
            </p>
          ) : (
            <div className="max-h-[420px] overflow-y-auto">
              {groupedDirectoryAZ.map((group) => (
                <div key={group.letter}>
                  <div className="sticky top-0 z-10 border-y border-slate-100 bg-slate-50/95 px-4 py-1 text-[11px] font-extrabold tracking-wider text-[#075E54] backdrop-blur-xs">
                    {group.letter}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {group.members.map((m) => {
                      const online = isUserOnline(m.uid);
                      const alreadyChatted = existingPartnerUids.has(m.uid);
                      const busy = startingUid === m.uid;
                      return (
                        <button
                          key={m.uid}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setStartingUid(m.uid);
                            void onStartPrivateChatWith(m).finally(() => {
                              setStartingUid(null);
                            });
                          }}
                          className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-emerald-50/40 disabled:opacity-60"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar
                              name={m.displayName}
                              photoURL={m.photoURL}
                              uid={m.uid}
                              showOnlineIndicator
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-bold text-slate-900">
                                  {m.displayName}
                                </span>
                                <AuthorVerificationBadge uid={m.uid} size="xs" />
                              </div>
                              <p className="truncate text-[11px] text-slate-500">
                                {m.username ? (
                                  <span className="font-mono font-semibold text-[#075E54]">
                                    @{m.username}{' '}
                                    <span className="font-sans font-normal text-slate-400">·</span>{' '}
                                  </span>
                                ) : null}
                                {online
                                  ? tr('Mtandaoni sasa', 'Online now')
                                  : alreadyChatted
                                    ? tr('Mna mazungumzo ya siri tayari', 'Existing private chat')
                                    : tr('Mwanachama wa Malosha', 'Malosha member')}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#075E54] ring-1 ring-emerald-200/80">
                            {busy ? '...' : tr('Chati', 'Chat')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      </div>
    </div>
  );
};

interface MchartDirectRoomProps {
  thread: DirectChatThread;
  user: User;
  userDisplayName: string;
  userPhoto: string;
  isAdmin?: boolean;
  isSuspended?: boolean;
  memberCandidates?: MemberDirectoryCandidate[];
  groupSettings?: MchartGroupSettings;
  canSendToGroup?: boolean;
  mchatTheme?: MchatThemePreset;
  onOpenThemePicker?: () => void;
  isCommunityJoined?: boolean;
  communityPreview?: GroupInvitePreview;
  onOpenGroupInvite?: (inviteCode: string) => void;
  onOpenJoinedGroup?: (groupId: string) => void;
  onMentionClick?: (username: string) => void;
  onBackToInbox: () => void;
  onOpenSlide?: (currentScrollTop: number) => void;
  unreadSlideCount?: number;
  restoreScrollTop?: number | null;
  onClearRestoreScroll?: () => void;
  businessAds?: BusinessAd[];
  hideBusinessIconInMchart?: boolean;
  hasUnseenBusinessAds?: boolean;
  unseenBusinessAdsCount?: number;
  onMarkBusinessAdsSeen?: () => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  onRequestConfirm?: (opts: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  }) => void;
  privateChatLockEnabled?: boolean;
  onOpenPrivateChatLockModal?: () => void;
  onLockPrivateChatNow?: () => void;
}

export const MchartDirectRoom: React.FC<MchartDirectRoomProps> = ({
  thread,
  user,
  userDisplayName,
  userPhoto,
  isAdmin = false,
  isSuspended = false,
  memberCandidates = [],
  groupSettings = DEFAULT_MCHART_GROUP_SETTINGS,
  canSendToGroup = true,
  mchatTheme,
  onOpenThemePicker,
  isCommunityJoined = true,
  communityPreview,
  onOpenGroupInvite,
  onOpenJoinedGroup,
  onMentionClick,
  onBackToInbox,
  onOpenSlide,
  unreadSlideCount = 0,
  restoreScrollTop = null,
  onClearRestoreScroll,
  businessAds = [],
  hideBusinessIconInMchart = false,
  hasUnseenBusinessAds = false,
  unseenBusinessAdsCount = 0,
  onMarkBusinessAdsSeen,
  onToast,
  privateChatLockEnabled = false,
  onOpenPrivateChatLockModal,
  onLockPrivateChatNow,
}) => {
  const { lang, tr } = useLanguage();
  const activeTheme = mchatTheme || getMchatThemeById(DEFAULT_MCHAT_THEME_ID);
  const { setMchartTyping, getDirectPartnerTyping } = useUserPresence();
  const partner = getPartnerFromThread(thread, user.uid);
  const blockedByUids = thread.blockedByUids || [];
  const blockedByMe = blockedByUids.includes(user.uid);
  const blockedByPartner = blockedByUids.includes(partner.uid);
  const isDmBlocked = blockedByMe || blockedByPartner;
  const isPartnerTyping = !isDmBlocked && getDirectPartnerTyping(partner.uid, thread.chatId);
  const [togglingBlock, setTogglingBlock] = useState(false);
  const [businessShowcaseOpen, setBusinessShowcaseOpen] = useState(false);
  const [mAiHelperOpen, setMAiHelperOpen] = useState(false);
  const activeBusinessAds = useMemo(() => businessAds.filter((ad) => ad.isActive), [businessAds]);
  const showBusinessIcon = !hideBusinessIconInMchart;

  useEffect(() => {
    setBusinessShowcaseOpen(false);
    setMAiHelperOpen(false);
  }, [thread.chatId]);

  const [messages, setMessages] = useState<DirectChatMessage[]>(
    () => dmMessagesCache.get(thread.chatId) ?? []
  );
  const [loading, setLoading] = useState(() => !dmMessagesCache.has(thread.chatId));
  const [showOlderHistory, setShowOlderHistory] = useState(false);
  const [optimisticMessages, setOptimisticMessages] = useState<OptimisticDmMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [uploading, setUploading] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [pendingAttachment, setPendingAttachment] =
    useState<ChatAttachmentUploadResult | null>(null);
  const [viewOnceDraft, setViewOnceDraft] = useState(false);
  const [replyTo, setReplyTo] = useState<DirectChatMessage | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [reactionPickerForId, setReactionPickerForId] = useState<string | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<DirectChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<DirectChatMessage | null>(null);
  const [infoMsg, setInfoMsg] = useState<DirectChatMessage | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);
  const [activePdfDoc, setActivePdfDoc] = useState<{ url: string; name: string } | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [viewOnceModal, setViewOnceModal] = useState<{
    url: string;
    name: string;
    text?: string;
  } | null>(null);
  const [pendingCropImage, setPendingCropImage] = useState<File | null>(null);
  const [pendingDeleteMsg, setPendingDeleteMsg] = useState<DirectChatMessage | null>(null);
  const [deletingMsg, setDeletingMsg] = useState(false);
  const [selectedMsg, setSelectedMsg] = useState<DirectChatMessage | null>(null);
  const [selectionMenuOpen, setSelectionMenuOpen] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [soundMuted, setSoundMuted] = useState<boolean>(() => isChatSoundMuted());
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unseenWhileScrolled, setUnseenWhileScrolled] = useState(0);

  const scrollBoxRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const selectionMenuRef = useRef<HTMLDivElement>(null);
  const roomMenuRef = useRef<HTMLDivElement>(null);
  const autoViewOnceRef = useRef(false);
  const typingIdleTimerRef = useRef<number | null>(null);
  const initialScrolledRef = useRef(false);
  const prevNewestIdRef = useRef<string | null>(null);
  const lastMarkedReadMsgMsRef = useRef<number>(0);

  // Auto-grow composer textarea up to 160px so long messages stay fully visible
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [draft]);

  useEffect(() => {
    return () => {
      if (typingIdleTimerRef.current !== null) {
        window.clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      setMchartTyping(false, '', thread.chatId);
    };
  }, [thread.chatId, setMchartTyping]);

  // Real-time messages subscription strictly filtered to participant UID (auto-reconnect + server catch-up)
  useEffect(() => {
    initialScrolledRef.current = false;
    prevNewestIdRef.current = null;
    setShowOlderHistory(false);

    const cached = dmMessagesCache.get(thread.chatId);
    if (cached) {
      setMessages(cached);
      setLoading(false);
    } else {
      setMessages([]);
      setLoading(true);
    }

    const path = `direct_chats/${thread.chatId}/messages`;
    let activeUnsub: (() => void) | null = null;
    let retryTimer: number | null = null;
    let retryCount = 0;
    let useOrderedQuery = true;
    let disposed = false;

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const buildQuery = (ordered: boolean) =>
      ordered
        ? query(
            collection(db, path),
            where('participants', 'array-contains', user.uid),
            orderBy('createdAt', 'desc'),
            limit(80)
          )
        : query(
            collection(db, path),
            where('participants', 'array-contains', user.uid),
            limit(200)
          );

    const mapDocs = (snapshot: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }): DirectChatMessage[] =>
      snapshot.docs.map((d) => {
        const data = d.data();
        const parts: [string, string] =
          Array.isArray(data.participants) && data.participants.length === 2
            ? [String(data.participants[0]), String(data.participants[1])]
            : thread.participants;
        return {
          id: d.id,
          chatId: String(data.chatId || thread.chatId),
          participants: parts,
          senderId: String(data.senderId || ''),
          senderName: String(data.senderName || 'Mwanachama'),
          senderPhoto: String(data.senderPhoto || ''),
          text: String(data.text || ''),
          attachmentType:
            data.attachmentType === 'image' ||
            data.attachmentType === 'document' ||
            data.attachmentType === 'audio'
              ? data.attachmentType
              : 'none',
          attachmentUrl: String(data.attachmentUrl || ''),
          attachmentName: String(data.attachmentName || ''),
          attachmentSize: Number(data.attachmentSize || 0),
          attachmentMime: String(data.attachmentMime || ''),
          audioDurationSec: Number(data.audioDurationSec || 0),
          reactions:
            data.reactions && typeof data.reactions === 'object'
              ? (data.reactions as Record<string, string[]>)
              : undefined,
          isEdited: Boolean(data.isEdited),
          forwardedFromName:
            typeof data.forwardedFromName === 'string' ? data.forwardedFromName : '',
          viewOnce: Boolean(data.viewOnce),
          viewOnceConsumed: Boolean(data.viewOnceConsumed),
          viewOnceOpenedAt: (data.viewOnceOpenedAt as Timestamp | null) || null,
          replyToId: String(data.replyToId || ''),
          replyToSenderName: String(data.replyToSenderName || ''),
          replyToPreview: String(data.replyToPreview || ''),
          isDeleted: Boolean(data.isDeleted),
          deletedForUids: Array.isArray(data.deletedForUids)
            ? data.deletedForUids.map((u) => String(u))
            : [],
          createdAt: (data.createdAt as Timestamp | null) || null,
          updatedAt: (data.updatedAt as Timestamp | null) || null,
        };
      });

    const applySnapshotDocs = (snapshot: { docs: Array<{ id: string; data: () => Record<string, unknown> }> }) => {
      if (disposed) return;
      const list = mapDocs(snapshot);
      dmMessagesCache.set(thread.chatId, list);
      setMessages(list);
      setLoading(false);
    };

    const subscribeWithFallback = (useOrder: boolean) => {
      if (disposed) return;
      clearRetry();
      useOrderedQuery = useOrder;
      if (activeUnsub) {
        activeUnsub();
        activeUnsub = null;
      }

      if (isFirestoreQuotaCooldownActive()) {
        setLoading(false);
        return;
      }
      activeUnsub = onSnapshot(
        buildQuery(useOrder),
        (snapshot) => {
          retryCount = 0;
          applySnapshotDocs(snapshot);
        },
        (error: { code?: string }) => {
          if (disposed) return;
          if (useOrder && error?.code === 'failed-precondition') {
            subscribeWithFallback(false);
            return;
          }
          if (isQuotaExceededError(error)) {
            setLoading(false);
            markFirestoreQuotaExceeded(error);
            return;
          }
          if (error?.code === 'permission-denied') {
            setLoading(false);
            handleFirestoreError(error, OperationType.LIST, path);
            return;
          }
          setLoading(false);
          retryCount = Math.min(retryCount + 1, 5);
          const delayMs = Math.min(15_000, 1200 * Math.pow(2, retryCount - 1));
          clearRetry();
          retryTimer = window.setTimeout(() => {
            subscribeWithFallback(useOrderedQuery);
          }, delayMs);
        }
      );
    };

    subscribeWithFallback(true);

    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (isFirestoreQuotaCooldownActive()) return;
      if (!activeUnsub || retryTimer !== null) {
        retryCount = 0;
        subscribeWithFallback(useOrderedQuery);
      }
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('online', handleResume);

    return () => {
      disposed = true;
      clearRetry();
      activeUnsub?.();
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('online', handleResume);
    };
  }, [thread.chatId, thread.participants, user.uid]);

  // Partner's real read cursor (only turns ticks blue when partner actually read!)
  const partnerLastReadAt =
    user.uid === thread.participantA ? thread.lastReadAtB : thread.lastReadAtA;
  const partnerLastReadMs = partnerLastReadAt ? partnerLastReadAt.toMillis() : 0;

  // Mark DM thread read when visibly open AND there is unread count or newer incoming partner msg (debounced so it never collides with message sends)
  useEffect(() => {
    let readTimer: number | null = null;
    const scheduleSyncRead = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      const unread = user.uid === thread.participantA ? thread.unreadCountA : thread.unreadCountB;
      const selfLastReadMs =
        (user.uid === thread.participantA ? thread.lastReadAtA : thread.lastReadAtB)?.toMillis() ?? 0;
      let latestPartnerMsgMs = 0;
      messages.forEach((m) => {
        if (m.senderId !== user.uid && m.createdAt) {
          const ms = m.createdAt.toMillis();
          if (ms > latestPartnerMsgMs) latestPartnerMsgMs = ms;
        }
      });
      const needsRead =
        unread > 0 ||
        (latestPartnerMsgMs > selfLastReadMs && latestPartnerMsgMs > lastMarkedReadMsgMsRef.current);
      if (needsRead) {
        if (readTimer !== null) window.clearTimeout(readTimer);
        readTimer = window.setTimeout(() => {
          readTimer = null;
          if (latestPartnerMsgMs > 0) lastMarkedReadMsgMsRef.current = latestPartnerMsgMs;
          void markDirectChatRead(thread.chatId, user.uid, thread.participantA);
        }, 380);
      }
    };

    scheduleSyncRead();
    document.addEventListener('visibilitychange', scheduleSyncRead);
    return () => {
      if (readTimer !== null) window.clearTimeout(readTimer);
      document.removeEventListener('visibilitychange', scheduleSyncRead);
    };
  }, [
    thread.chatId,
    thread.participantA,
    thread.unreadCountA,
    thread.unreadCountB,
    thread.lastReadAtA,
    thread.lastReadAtB,
    messages,
    user.uid,
  ]);

  // Drop optimistic sends once echoed from Firestore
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

  const chronologicalMessages = useMemo(() => {
    const serverIds = new Set(messages.map((m) => m.id));
    const pending = optimisticMessages.filter((om) => !serverIds.has(om.id));
    const merged: (DirectChatMessage & { __localMs?: number })[] = [...messages, ...pending].filter(
      (m) => !m.deletedForUids?.includes(user.uid)
    );
    merged.sort((a, b) => {
      const am = a.createdAt ? a.createdAt.toMillis() : (a.__localMs ?? Date.now());
      const bm = b.createdAt ? b.createdAt.toMillis() : (b.__localMs ?? Date.now());
      return am - bm;
    });
    const q = searchQuery.trim().toLowerCase();
    if (!q) return merged;
    return merged.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.attachmentName.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q)
    );
  }, [messages, optimisticMessages, user.uid, searchQuery]);

  // Open straight at today's messages (never force scrolling past old days on entry)
  const { visibleMessages, hiddenOlderCount } = useMemo(() => {
    if (searchQuery.trim() || showOlderHistory) {
      return { visibleMessages: chronologicalMessages, hiddenOlderCount: 0 };
    }
    const todayKey = formatDateKey(null);
    const todayList = chronologicalMessages.filter((m) => formatDateKey(m.createdAt) === todayKey);
    const sliced =
      todayList.length > 0 ? todayList : chronologicalMessages.slice(-15);
    return {
      visibleMessages: sliced,
      hiddenOlderCount: Math.max(0, chronologicalMessages.length - sliced.length),
    };
  }, [chronologicalMessages, searchQuery, showOlderHistory]);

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

  const scrollToBottom = (smooth = true) => {
    const el = scrollBoxRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    setUnseenWhileScrolled(0);
    setShowScrollBottom(false);
  };

  useEffect(() => {
    if (loading || visibleMessages.length === 0) return;
    const newest = visibleMessages[visibleMessages.length - 1];
    const el = scrollBoxRef.current;
    if (!el) return;

    if (!initialScrolledRef.current) {
      initialScrolledRef.current = true;
      prevNewestIdRef.current = newest.id;
      window.requestAnimationFrame(() => {
        if (restoreScrollTop !== null && restoreScrollTop !== undefined) {
          el.scrollTop = restoreScrollTop;
          onClearRestoreScroll?.();
        } else {
          el.scrollTop = el.scrollHeight;
        }
      });
      return;
    }

    if (prevNewestIdRef.current !== newest.id) {
      prevNewestIdRef.current = newest.id;
      const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
      if (dist < 180 || newest.senderId === user.uid || document.activeElement === inputRef.current) {
        window.requestAnimationFrame(() => {
          el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
        });
        setUnseenWhileScrolled(0);
      } else {
        setUnseenWhileScrolled((n) => n + 1);
      }
    }
  }, [loading, visibleMessages, user.uid, restoreScrollTop, onClearRestoreScroll]);

  const handleTimelineScroll = () => {
    const el = scrollBoxRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(dist > 220);
    if (dist <= 60) setUnseenWhileScrolled(0);
  };

  const jumpToMessage = (messageId: string) => {
    if (!messageId) return;
    const el = document.getElementById(`dm-msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedId(messageId);
      window.setTimeout(() => setHighlightedId(null), 1800);
    }
  };

  const formatDateDivider = (ts: Timestamp | null): string => {
    const date = ts ? ts.toDate() : new Date();
    const today = new Date();
    const key = formatDateKey(ts);
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    if (key === todayStr) return tr('LEO', 'TODAY');
    return date.toLocaleDateString(lang === 'sw' ? 'sw-TZ' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  const uploadResolvedFile = async (file: File) => {
    setAttachMenuOpen(false);
    setUploading(true);
    const shouldDefaultViewOnce = autoViewOnceRef.current;
    autoViewOnceRef.current = false;
    try {
      const uploaded = await uploadChatFileToCloudinary(file);
      setPendingAttachment(uploaded);
      setViewOnceDraft(uploaded.attachmentType === 'image' && shouldDefaultViewOnce);
      onToast(
        uploaded.attachmentType === 'image'
          ? shouldDefaultViewOnce
            ? tr('Picha ya Mara Moja (1x) iko tayari kutumwa.', 'View-Once (1x) photo ready.')
            : tr('Picha iko tayari kutumwa.', 'Photo ready to send.')
          : tr('Nyaraka iko tayari kutumwa.', 'Document ready to send.')
      );
      inputRef.current?.focus();
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kupakia faili.', 'Failed to upload file.'),
        'error'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, kind: 'image' | 'doc') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (kind === 'image') {
      setAttachMenuOpen(false);
      setPendingCropImage(file);
    } else {
      void uploadResolvedFile(file);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSuspended) {
      onToast(tr('Akaunti yako imesimamishwa kutuma ujumbe.', 'Your account is suspended.'), 'error');
      return;
    }
    if (isDmBlocked) {
      onToast(
        blockedByMe
          ? tr('Umemzuia mtu huyu. Ondoa kizuizi kwanza.', 'Unblock this user first to message.')
          : tr('Huwezi kutuma ujumbe kwa mtumiaji huyu.', 'You cannot message this user.'),
        'error'
      );
      return;
    }

    const cleanText = draft.trim();
    const attachmentToSend = pendingAttachment;
    if (!cleanText && !attachmentToSend) return;

    const replySnapshot = replyTo;
    const replyPreviewRaw = replySnapshot
      ? replySnapshot.text ||
        (replySnapshot.attachmentType === 'audio'
          ? `🎤 Sauti (${formatAudioSeconds(replySnapshot.audioDurationSec)})`
          : replySnapshot.attachmentType === 'image'
            ? '📷 Picha'
            : `📄 ${replySnapshot.attachmentName || 'Nyaraka'}`)
      : '';

    const messageId = generateDirectMessageId(thread.chatId);
    const localMs = Date.now();

    const isViewOncePhoto = Boolean(
      attachmentToSend && attachmentToSend.attachmentType === 'image' && viewOnceDraft
    );

    const optimisticItem: OptimisticDmMessage = {
      id: messageId,
      chatId: thread.chatId,
      participants: thread.participants,
      senderId: user.uid,
      senderName: userDisplayName,
      senderPhoto: userPhoto,
      text: cleanText,
      attachmentType: attachmentToSend ? attachmentToSend.attachmentType : 'none',
      attachmentUrl: attachmentToSend ? attachmentToSend.url : '',
      attachmentName: attachmentToSend ? attachmentToSend.fileName : '',
      attachmentSize: attachmentToSend ? attachmentToSend.fileSize : 0,
      attachmentMime: attachmentToSend ? attachmentToSend.mimeType : '',
      viewOnce: isViewOncePhoto,
      viewOnceConsumed: false,
      viewOnceOpenedAt: null,
      replyToId: replySnapshot ? replySnapshot.id : '',
      replyToSenderName: replySnapshot ? replySnapshot.senderName : '',
      replyToPreview: replyPreviewRaw.slice(0, 160),
      isDeleted: false,
      createdAt: null,
      updatedAt: null,
      __localMs: localMs,
    };

    setOptimisticMessages((prev) => [...prev, optimisticItem]);
    setDraft('');
    setPendingAttachment(null);
    setViewOnceDraft(false);
    setReplyTo(null);
    setEmojiOpen(false);
    if (typingIdleTimerRef.current !== null) {
      window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = null;
    }
    setMchartTyping(false, '', thread.chatId);

    window.requestAnimationFrame(() => {
      if (scrollBoxRef.current) {
        scrollBoxRef.current.scrollTop = scrollBoxRef.current.scrollHeight;
      }
      inputRef.current?.focus();
    });

    try {
      await sendDirectMessage(user, userDisplayName, userPhoto, thread, {
        customId: messageId,
        text: cleanText,
        attachmentType: attachmentToSend ? attachmentToSend.attachmentType : 'none',
        attachmentUrl: attachmentToSend?.url,
        attachmentName: attachmentToSend?.fileName,
        attachmentSize: attachmentToSend?.fileSize,
        attachmentMime: attachmentToSend?.mimeType,
        viewOnce: isViewOncePhoto,
        replyToId: replySnapshot?.id,
        replyToSenderName: replySnapshot?.senderName,
        replyToPreview: replyPreviewRaw.slice(0, 160),
      });
    } catch (err) {
      setOptimisticMessages((prev) => prev.filter((om) => om.id !== messageId));
      setDraft(cleanText);
      if (attachmentToSend) {
        setPendingAttachment(attachmentToSend);
        setViewOnceDraft(isViewOncePhoto);
      }
      if (replySnapshot) setReplyTo(replySnapshot);
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kutuma ujumbe.', 'Failed to send message.'),
        'error'
      );
    }
  };

  const handleSendVoiceNote = async (voice: {
    url: string;
    durationSec: number;
    fileName: string;
    fileSize: number;
    mimeType: string;
  }) => {
    if (isSuspended) {
      onToast(tr('Akaunti yako imesimamishwa kutuma ujumbe.', 'Your account is suspended.'), 'error');
      return;
    }
    if (isDmBlocked) {
      onToast(
        blockedByMe
          ? tr('Umemzuia mtu huyu. Ondoa kizuizi kwanza.', 'Unblock this user first to send audio.')
          : tr('Huwezi kutuma ujumbe kwa mtumiaji huyu.', 'You cannot message this user.'),
        'error'
      );
      return;
    }
    const messageId = generateDirectMessageId(thread.chatId);
    const localMs = Date.now();
    const optimisticItem: OptimisticDmMessage = {
      id: messageId,
      chatId: thread.chatId,
      participants: thread.participants,
      senderId: user.uid,
      senderName: userDisplayName,
      senderPhoto: userPhoto,
      text: '',
      attachmentType: 'audio',
      attachmentUrl: voice.url,
      attachmentName: voice.fileName,
      attachmentSize: voice.fileSize,
      attachmentMime: voice.mimeType,
      audioDurationSec: voice.durationSec,
      replyToId: replyTo ? replyTo.id : '',
      replyToSenderName: replyTo ? replyTo.senderName : '',
      replyToPreview: replyTo ? (replyTo.text || replyTo.attachmentName || '').slice(0, 160) : '',
      isDeleted: false,
      createdAt: null,
      updatedAt: null,
      __localMs: localMs,
    };
    const replySnapshot = replyTo;
    setOptimisticMessages((prev) => [...prev, optimisticItem]);
    setReplyTo(null);
    window.requestAnimationFrame(() => scrollToBottom(true));
    try {
      await sendDirectMessage(user, userDisplayName, userPhoto, thread, {
        customId: messageId,
        text: '',
        attachmentType: 'audio',
        attachmentUrl: voice.url,
        attachmentName: voice.fileName,
        attachmentSize: voice.fileSize,
        attachmentMime: voice.mimeType,
        audioDurationSec: voice.durationSec,
        replyToId: replySnapshot?.id,
        replyToSenderName: replySnapshot?.senderName,
        replyToPreview: replySnapshot ? (replySnapshot.text || '').slice(0, 160) : '',
      });
    } catch (err) {
      setOptimisticMessages((prev) => prev.filter((om) => om.id !== messageId));
      onToast(
        err instanceof Error ? err.message : tr('Imeshindwa kutuma sauti.', 'Failed to send voice note.'),
        'error'
      );
    }
  };

  const handleConfirmDelete = (msg: DirectChatMessage) => {
    setPendingDeleteMsg(msg);
  };

  const hasInlineOverlay = Boolean(
    pendingCropImage ||
      viewOnceModal ||
      lightboxImage ||
      activePdfDoc ||
      forwardingMsg ||
      infoMsg ||
      editingMsg
  );

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-[#EFEAE2]">
      <div className={hasInlineOverlay ? 'hidden' : 'flex h-full min-h-0 flex-col'}>
      {/* WhatsApp Room Header / Long-Press Contextual Selection Bar with Top-Right Three Dots */}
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
              {!selectedMsg.isDeleted &&
                Boolean(
                  selectedMsg.text.trim() || selectedMsg.attachmentName || selectedMsg.attachmentUrl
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
                      void copyTextToClipboard(payloadText).then((ok) => {
                        if (ok) {
                          onToast(tr('Ujumbe umenakiliwa!', 'Message copied!'));
                        }
                      });
                    }}
                    title={tr('Nakili', 'Copy')}
                    aria-label={tr('Nakili ujumbe', 'Copy')}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-white hover:bg-white/15"
                  >
                    <Copy className="h-4.5 w-4.5" />
                  </button>
                )}
              {!selectedMsg.isDeleted && !selectedMsg.viewOnce && (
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
                  handleConfirmDelete(selectedMsg);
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
                    {!selectedMsg.isDeleted && selectedMsg.senderId === user.uid && (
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
                        <span>{tr('Waliosoma / Taarifa', 'Info (Read status)')}</span>
                      </button>
                    )}
                    {!selectedMsg.isDeleted && !selectedMsg.viewOnce && (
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
                      selectedMsg.senderId === user.uid &&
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
                            void copyTextToClipboard(payloadText).then((ok) => {
                              if (ok) {
                                onToast(tr('Ujumbe umenakiliwa!', 'Message copied!'));
                              }
                            });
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
                        handleConfirmDelete(selectedMsg);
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
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <button
                type="button"
                onClick={onBackToInbox}
                aria-label={tr('Rudi kwenye orodha ya chats', 'Back to chat list')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#111B21] hover:bg-slate-100"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Avatar
                name={partner.name}
                photoURL={partner.photo}
                uid={partner.uid}
                showOnlineIndicator
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-[15px] font-bold text-[#111B21]">
                    <AuthorName uid={partner.uid} fallback={partner.name} />
                  </p>
                  <AuthorVerificationBadge uid={partner.uid} size="xs" />
                </div>
                <div className="flex items-center gap-1.5 text-[12px] text-[#667781]">
                  {isPartnerTyping ? (
                    <span className="font-semibold text-[#1DAB61]">
                      {tr('anaandika...', 'typing...')}
                    </span>
                  ) : (
                    <OnlineStatusPill uid={partner.uid} />
                  )}
                </div>
              </div>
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

              {onOpenSlide && (
                <button
                  type="button"
                  onClick={() => onOpenSlide(scrollBoxRef.current?.scrollTop ?? 0)}
                  title={tr('Fungua Slide', 'Open Slide')}
                  aria-label={tr('Fungua Slide', 'Open Slide')}
                  className="relative inline-flex h-9 items-center gap-1 rounded-full bg-[#075E54] px-2.5 text-[11px] font-bold text-white shadow-xs transition-colors hover:bg-[#064E46]"
                >
                  <BookOpen className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                  <span>Slide</span>
                  {unreadSlideCount > 0 && (
                    <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#25D366] px-1 text-[10px] font-extrabold text-[#064E46] tabular-nums">
                      {unreadSlideCount > 99 ? '99+' : unreadSlideCount}
                    </span>
                  )}
                </button>
              )}

              {privateChatLockEnabled && onLockPrivateChatNow && (
                <button
                  type="button"
                  onClick={onLockPrivateChatNow}
                  title={tr('Funga Private Chats Sasa', 'Lock Private Chats Now')}
                  aria-label={tr('Funga Private Chats Sasa', 'Lock Private Chats Now')}
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-300 bg-amber-50 text-amber-800 transition-colors hover:bg-amber-100"
                >
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  if (searchOpen) setSearchQuery('');
                }}
                aria-label={tr('Tafuta ujumbe', 'Search messages')}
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
                  aria-label={tr('Menyu ya mazungumzo', 'Chat menu')}
                  aria-expanded={roomMenuOpen}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[#54656F] hover:bg-slate-100"
                >
                  <MoreVertical className="h-5 w-5" />
                </button>

                {roomMenuOpen && (
                  <div className="absolute top-11 right-0 z-50 max-h-[70vh] w-60 overflow-y-auto rounded-2xl border border-slate-200 bg-white py-1.5 text-slate-900 shadow-xl">
                    {onOpenSlide && (
                      <button
                        type="button"
                        onClick={() => {
                          setRoomMenuOpen(false);
                          onOpenSlide(scrollBoxRef.current?.scrollTop ?? 0);
                        }}
                        className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold text-[#075E54] hover:bg-emerald-50"
                      >
                        <BookOpen className="h-4 w-4 shrink-0" />
                        <span>{tr('Fungua Slide', 'Open Slide')}</span>
                      </button>
                    )}
                    {onOpenThemePicker && (
                      <button
                        type="button"
                        onClick={() => {
                          setRoomMenuOpen(false);
                          onOpenThemePicker();
                        }}
                        className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold text-[#075E54] hover:bg-emerald-50"
                      >
                        <Palette className="h-4 w-4 shrink-0" />
                        <span>{tr('Mandhari ya Chat (Themes)', 'Chat Themes')}</span>
                      </button>
                    )}
                    {privateChatLockEnabled && onLockPrivateChatNow && (
                      <button
                        type="button"
                        onClick={() => {
                          setRoomMenuOpen(false);
                          onLockPrivateChatNow();
                        }}
                        className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold text-amber-800 hover:bg-amber-50"
                      >
                        <Lock className="h-4 w-4 shrink-0" />
                        <span>{tr('Funga Private Chats Sasa', 'Lock Private Chats Now')}</span>
                      </button>
                    )}
                    {onOpenPrivateChatLockModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setRoomMenuOpen(false);
                          onOpenPrivateChatLockModal();
                        }}
                        className="flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold text-[#075E54] hover:bg-emerald-50"
                      >
                        <KeyRound className="h-4 w-4 shrink-0" />
                        <span>
                          {privateChatLockEnabled
                            ? tr('Badili/Ondoa Nenosiri la Chat', 'Manage Chat Password')
                            : tr('Weka Nenosiri la Chat', 'Set Chat Password')}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={togglingBlock}
                      onClick={() => {
                        if (togglingBlock) return;
                        const nextBlock = !blockedByMe;
                        setRoomMenuOpen(false);
                        setTogglingBlock(true);
                        void toggleBlockDirectChatUser(thread.chatId, user.uid, nextBlock)
                          .then(() => {
                            onToast(
                              nextBlock
                                ? tr(
                                    `Umemzuia ${partner.name} kukutumia ujumbe.`,
                                    `You blocked ${partner.name}.`
                                  )
                                : tr(
                                    `Umeondoa kizuizi kwa ${partner.name}.`,
                                    `You unblocked ${partner.name}.`
                                  )
                            );
                          })
                          .catch((err) => {
                            onToast(
                              err instanceof Error
                                ? err.message
                                : tr('Imeshindwa kubadilisha kizuizi.', 'Failed to update block status.'),
                              'error'
                            );
                          })
                          .finally(() => setTogglingBlock(false));
                      }}
                      className={`flex min-h-[42px] w-full items-center gap-3 px-4 text-left text-xs font-semibold ${
                        blockedByMe
                          ? 'text-[#075E54] hover:bg-emerald-50'
                          : 'text-red-600 hover:bg-red-50'
                      }`}
                    >
                      <Ban className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        {blockedByMe
                          ? tr(`Ondoa Kizuizi (${partner.name})`, `Unblock ${partner.name}`)
                          : tr(`Zuia ${partner.name}`, `Block ${partner.name}`)}
                      </span>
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
                placeholder={tr('Tafuta ujumbe au faili...', 'Search messages or files...')}
                className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-white py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-[#075E54] sm:text-sm"
              />
            </div>
          </div>
        )}
      </header>

      {businessShowcaseOpen && showBusinessIcon && (
        <InlineBusinessShowcase
          ads={activeBusinessAds}
          isAdmin={isAdmin}
          onClose={() => setBusinessShowcaseOpen(false)}
          className="mx-2.5 my-2 max-h-[54vh] shrink-0 overflow-y-auto shadow-md sm:mx-4"
        />
      )}

      {/* Scrollable Chat Canvas */}
      <div
        className="relative z-0 min-h-0 flex-1 overflow-hidden"
        style={{ background: activeTheme.canvasBackground }}
      >
        <div
          aria-hidden="true"
          className="bg-mchart-watermark pointer-events-none absolute inset-0"
          style={{
            backgroundColor: 'transparent',
            opacity: activeTheme.isDark ? 0.25 : 0.85,
          }}
        />
        <div
          ref={scrollBoxRef}
          onScroll={handleTimelineScroll}
          className="relative z-10 h-full touch-pan-y overflow-y-auto overscroll-contain px-2.5 py-2 sm:px-5 sm:py-3"
        >

          {loading ? (
            <div className="space-y-3 py-6">
              <div className="h-12 w-2/3 rounded-2xl bg-white/75 animate-pulse" />
              <div className="ml-auto h-12 w-1/2 rounded-2xl bg-[#D9FDD3]/75 animate-pulse" />
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="mx-auto my-8 max-w-xs rounded-2xl bg-white/90 px-5 py-6 text-center shadow-xs">
              <p className="text-sm font-bold text-slate-900">
                {tr(`Msalimie ${partner.name}!`, `Say hello to ${partner.name}!`)}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {tr(
                  'Tuma ujumbe, picha au nyaraka kwa faragha kamili.',
                  'Send a private message, photo, or document.'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-1.5">
              {hiddenOlderCount > 0 && (
                <div className="my-2 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowOlderHistory(true)}
                    className="rounded-full border border-slate-200 bg-white/95 px-3.5 py-1.5 text-[11px] font-bold text-[#075E54] shadow-xs transition-colors hover:bg-emerald-50"
                  >
                    {tr(
                      `Onyesha mazungumzo ya siku zilizopita (${hiddenOlderCount})`,
                      `Load older messages (${hiddenOlderCount})`
                    )}
                  </button>
                </div>
              )}
              {visibleMessages.map((msg, idx) => {
                const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                const showDateDivider =
                  !prev || formatDateKey(prev.createdAt) !== formatDateKey(msg.createdAt);
                const isOwn = msg.senderId === user.uid;
                const isSameSenderAsPrev =
                  Boolean(prev) &&
                  !showDateDivider &&
                  prev?.senderId === msg.senderId &&
                  !prev?.isDeleted;
                const canDelete = Boolean(!msg.isDeleted && isOwn);
                const docBadge =
                  msg.attachmentType === 'document'
                    ? getDocBadgeInfo(msg.attachmentName, msg.attachmentMime)
                    : null;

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
                      id={`dm-msg-${msg.id}`}
                      isOwn={isOwn}
                      isSelected={selectedMsg?.id === msg.id}
                      selectionActive={Boolean(selectedMsg)}
                      disableSwipe={msg.isDeleted}
                      onSwipeReply={() => {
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
                        } ${highlightedId === msg.id ? 'ring-2 ring-[#25D366] ring-offset-1' : ''}`}
                      >
                        {/* Subtle Desktop Hover Chevron OR Visible 3-Dots Trigger When Long-Pressed */}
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
                                  isOwn ? 'bg-[#D9FDD3]/95 text-[#54656F]' : 'bg-white/95 text-[#54656F]'
                                }`
                          }
                        >
                          {selectedMsg?.id === msg.id ? (
                            <MoreVertical className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </button>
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

                            {msg.attachmentType === 'audio' && msg.attachmentUrl && (
                              <VoiceNoteBubble
                                url={msg.attachmentUrl}
                                durationSec={msg.audioDurationSec}
                                isOwn={isOwn}
                              />
                            )}

                            {msg.attachmentType === 'image' && msg.viewOnce ? (
                              <div className="mb-1.5">
                                {isOwn ? (
                                  <div
                                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                                      msg.viewOnceConsumed
                                        ? 'border-slate-300 bg-slate-100/80 text-slate-600'
                                        : 'border-emerald-300 bg-emerald-50 text-[#075E54]'
                                    }`}
                                  >
                                    {msg.viewOnceConsumed ? (
                                      <EyeOff className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                                    ) : (
                                      <Eye className="h-4 w-4 shrink-0 text-[#00A884]" aria-hidden="true" />
                                    )}
                                    <span>
                                      {msg.viewOnceConsumed
                                        ? tr(
                                            'Picha ya Mara Moja (1x) · Imeshafunguliwa',
                                            'View-Once Photo (1x) · Opened'
                                          )
                                        : tr(
                                            'Picha ya Mara Moja (1x) · Haijafunguliwa bado',
                                            'View-Once Photo (1x) · Unopened'
                                          )}
                                    </span>
                                  </div>
                                ) : msg.viewOnceConsumed || !msg.attachmentUrl ? (
                                  <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">
                                    <Lock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                                    <span>
                                      {tr(
                                        'Picha Imeshatazamwa · Haiwezi kufunguliwa tena',
                                        'View-Once photo opened · Cannot open again'
                                      )}
                                    </span>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const capturedUrl = msg.attachmentUrl;
                                      const capturedName =
                                        msg.attachmentName || tr('Picha ya Mara Moja (1x)', 'View-Once Photo');
                                      setViewOnceModal({
                                        url: capturedUrl,
                                        name: capturedName,
                                        text: msg.text || undefined,
                                      });
                                      void markDirectViewOnceConsumed(thread.chatId, msg.id).catch(() => {});
                                    }}
                                    className="flex w-full items-center gap-2.5 rounded-xl border border-[#00A884] bg-emerald-50 px-3.5 py-2.5 text-left text-xs font-bold text-[#064E46] shadow-xs transition-colors hover:bg-emerald-100"
                                  >
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#075E54] text-white">
                                      <Eye className="h-4 w-4 text-[#25D366]" aria-hidden="true" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate">
                                        {tr('Picha ya Siri (Tazama Mara 1 Tu)', 'View-Once Photo (1x)')}
                                      </p>
                                      <p className="text-[11px] font-medium text-emerald-700">
                                        {tr('Bonyeza kufungua sasa', 'Tap to view once')}
                                      </p>
                                    </div>
                                  </button>
                                )}
                              </div>
                            ) : msg.attachmentType === 'image' && msg.attachmentUrl ? (
                              <div className="mb-1.5 overflow-hidden rounded-xl border border-black/10 bg-slate-100">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxImage({
                                      url: msg.attachmentUrl,
                                      name: msg.attachmentName || 'Picha ya Siri',
                                    })
                                  }
                                  className="block w-full"
                                >
                                  <img
                                    src={optimizeCloudinaryUrl(msg.attachmentUrl, 640)}
                                    alt={msg.attachmentName || tr('Picha', 'Photo')}
                                    loading="lazy"
                                    decoding="async"
                                    referrerPolicy="no-referrer"
                                    className="block h-auto w-full"
                                  />
                                </button>
                              </div>
                            ) : null}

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

                            {(() => {
                              const inviteCode =
                                !msg.isDeleted && msg.text
                                  ? extractGroupInviteCodeFromText(msg.text)
                                  : null;
                              if (inviteCode && onOpenGroupInvite && onOpenJoinedGroup) {
                                return (
                                  <MchartGroupInviteMessageCard
                                    inviteCode={inviteCode}
                                    currentUid={user.uid}
                                    isCommunityJoined={isCommunityJoined}
                                    communityPreview={communityPreview}
                                    onOpenInvite={onOpenGroupInvite}
                                    onOpenJoinedGroup={onOpenJoinedGroup}
                                  />
                                );
                              }
                              return null;
                            })()}

                            {msg.text && (
                              <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed">
                                <LinkedText
                                  text={msg.text}
                                  onMentionClick={onMentionClick}
                                  onGroupInviteClick={onOpenGroupInvite}
                                />
                              </p>
                            )}

                            {/* Reactions Summary Pills */}
                            {msg.reactions && Object.keys(msg.reactions).length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {Object.entries(msg.reactions)
                                  .filter(([, uids]) => Array.isArray(uids) && uids.length > 0)
                                  .map(([emoji, uids]) => {
                                    const reacted = uids.includes(user.uid);
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() =>
                                          void toggleDirectMessageReaction(
                                            thread.chatId,
                                            msg.id,
                                            emoji,
                                            user.uid
                                          )
                                        }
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

                            {/* Inline Quick Reaction Picker */}
                            {reactionPickerForId === msg.id && (
                              <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-1 shadow-md">
                                {REACTION_CHOICES.map((emoji) => (
                                  <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => {
                                      setReactionPickerForId(null);
                                      void toggleDirectMessageReaction(
                                        thread.chatId,
                                        msg.id,
                                        emoji,
                                        user.uid
                                      );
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

                        <div
                          className="mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums"
                          style={{
                            color: isOwn ? activeTheme.ownMetaText : activeTheme.peerMetaText,
                          }}
                        >
                          {msg.isEdited && !msg.isDeleted && (
                            <span className="italic opacity-85">
                              {tr('imehaririwa', 'edited')}
                            </span>
                          )}
                          <span>{formatClockTime(msg.createdAt) || tr('sasa', 'now')}</span>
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
                            const wasRead = partnerLastReadMs >= msgMs;
                            return (
                              <CheckCheck
                                aria-label={wasRead ? tr('Imesomwa', 'Read') : tr('Imefika', 'Delivered')}
                                className={`h-3.5 w-3.5 ${wasRead ? 'text-[#53BDEB]' : 'text-[#8696A0]'}`}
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

          {/* Live Partner Typing Bubble */}
          {isPartnerTyping && (
            <div
              role="status"
              aria-live="polite"
              className="mt-2.5 flex items-end justify-start gap-2"
            >
              <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-xs border border-emerald-200 bg-white px-3.5 py-2 shadow-xs">
                <span className="inline-flex items-center gap-1" aria-hidden="true">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[#00A884] [animation-delay:-0.3s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[#00A884] [animation-delay:-0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-[#00A884]" />
                </span>
                <span className="text-xs font-semibold text-[#075E54]">
                  {tr(`${partner.name} anaandika...`, `${partner.name} is typing...`)}
                </span>
              </div>
            </div>
          )}
        </div>

        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            aria-label={tr('Shuka chini kabisa', 'Scroll to bottom')}
            className="absolute right-4 bottom-4 z-10 flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-bold text-[#075E54] shadow-md hover:bg-slate-50"
          >
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
            {unseenWhileScrolled > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#25D366] px-1 text-[10px] font-extrabold text-white tabular-nums">
                {unseenWhileScrolled}
              </span>
            )}
          </button>
        )}
      </div>

      {/* WhatsApp Pill Composer Footer */}
      <footer
        className="relative shrink-0 px-2 py-2 sm:px-4 sm:py-2.5"
        style={{ background: activeTheme.footerBackground }}
      >
        {replyTo && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl border-l-4 border-[#1DAB61] bg-white px-3 py-2 shadow-xs">
            <div className="min-w-0">
              <p className="truncate text-[11px] font-bold text-[#075E54]">
                {tr(`Unamjibu ${replyTo.senderName}`, `Replying to ${replyTo.senderName}`)}
              </p>
              <p className="truncate text-xs text-slate-600">
                {replyTo.text ||
                  (replyTo.attachmentType === 'image'
                    ? tr('📷 Picha', '📷 Photo')
                    : `📄 ${replyTo.attachmentName || tr('Nyaraka', 'Document')}`)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              aria-label={tr('Ghairi kujibu', 'Cancel reply')}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {pendingAttachment && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#BFD7F2] bg-white px-3 py-2 shadow-xs">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {pendingAttachment.attachmentType === 'image' ? (
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200">
                  <img
                    src={optimizeCloudinaryUrl(pendingAttachment.url, 160)}
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover ${viewOnceDraft ? 'blur-[2px] brightness-75' : ''}`}
                  />
                  {viewOnceDraft && (
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-extrabold text-white">
                      1x
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#E9F1FA] text-[#1D4E89]">
                  <FileText className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-900">
                  {pendingAttachment.fileName}
                </p>
                <p className="text-[11px] font-semibold text-emerald-700">
                  {formatFileSize(pendingAttachment.fileSize)} ·{' '}
                  {viewOnceDraft
                    ? tr('🔒 Mara 1 (1x) — Tayari kutumwa', '🔒 View Once (1x) — Ready')
                    : tr('Tayari kutumwa', 'Ready to send')}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {pendingAttachment.attachmentType === 'image' && (
                <button
                  type="button"
                  onClick={() => setViewOnceDraft((prev) => !prev)}
                  aria-pressed={viewOnceDraft}
                  className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    viewOnceDraft
                      ? 'border-[#075E54] bg-[#075E54] text-white'
                      : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {viewOnceDraft ? (
                    <EyeOff className="h-3.5 w-3.5 text-[#25D366]" aria-hidden="true" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                  )}
                  <span>1x</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={uploading}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-[#1DAB61] px-3 py-1 text-[11px] font-extrabold text-white shadow-xs hover:bg-[#179453]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Tuma', 'Send')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingAttachment(null);
                  setViewOnceDraft(false);
                }}
                aria-label={tr('Ondoa faili', 'Remove attachment')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-red-50 hover:text-red-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {uploading && (
          <div className="mb-2 flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-xs font-semibold text-[#075E54] shadow-xs">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>{tr('Inapakia faili...', 'Uploading file...')}</span>
          </div>
        )}

        <input
          ref={imageInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => handleFileChange(e, 'image')}
          className="hidden"
        />
        <input
          ref={docInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
          onChange={(e) => handleFileChange(e, 'doc')}
          className="hidden"
        />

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
              {!pendingDeleteMsg.isDeleted && pendingDeleteMsg.senderId === user.uid && (
                <button
                  type="button"
                  disabled={deletingMsg}
                  onClick={async () => {
                    setDeletingMsg(true);
                    try {
                      await softDeleteDirectMessage(thread.chatId, pendingDeleteMsg.id);
                      setPendingDeleteMsg(null);
                      onToast(tr('Ujumbe umefutwa kwa wote.', 'Deleted for everyone.'));
                    } catch (err) {
                      onToast(
                        err instanceof Error ? err.message : tr('Imeshindwa kufuta.', 'Failed to delete.'),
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
                      await deleteDirectMessageForMe(thread.chatId, pendingDeleteMsg.id, user.uid);
                    }
                    setPendingDeleteMsg(null);
                    onToast(tr('Ujumbe umefutwa kwako tu.', 'Deleted for you.'));
                  } catch (err) {
                    onToast(
                      err instanceof Error ? err.message : tr('Imeshindwa kufuta.', 'Failed to delete.'),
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
        ) : isSuspended ? (
          <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
            <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {tr(
                'Akaunti yako imesimamishwa. Huwezi kutuma ujumbe.',
                'Your account is suspended from sending messages.'
              )}
            </span>
          </div>
        ) : isDmBlocked ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-xs">
            <div className="flex min-w-0 items-center gap-2 font-semibold text-slate-700">
              <Ban className="h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span className="truncate">
                {blockedByMe
                  ? tr(
                      `Umemzuia ${partner.name} kukutumia ujumbe.`,
                      `You blocked ${partner.name} from messaging you.`
                    )
                  : tr(
                      `Huwezi kutuma ujumbe kwa ${partner.name} kwa sasa.`,
                      `You cannot send messages to ${partner.name} right now.`
                    )}
              </span>
            </div>
            {blockedByMe && (
              <button
                type="button"
                disabled={togglingBlock}
                onClick={() => {
                  setTogglingBlock(true);
                  void toggleBlockDirectChatUser(thread.chatId, user.uid, false)
                    .then(() => {
                      onToast(
                        tr(
                          `Umeondoa kizuizi kwa ${partner.name}.`,
                          `You unblocked ${partner.name}.`
                        )
                      );
                    })
                    .catch((err) => {
                      onToast(
                        err instanceof Error
                          ? err.message
                          : tr('Imeshindwa kuondoa kizuizi.', 'Failed to unblock.'),
                        'error'
                      );
                    })
                    .finally(() => setTogglingBlock(false));
                }}
                className="min-h-[34px] shrink-0 rounded-xl bg-[#075E54] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#064E46] disabled:opacity-60"
              >
                {tr('Ondoa Kizuizi', 'Unblock')}
              </button>
            )}
          </div>
        ) : (
          <>
            <InlineMAiHelperStrip
              isOpen={mAiHelperOpen}
              mode="mchat"
              user={user}
              userDisplayName={userDisplayName}
              currentText={draft}
              contextSnippet={messages
                .filter((m) => !m.isDeleted && m.text.trim())
                .slice(0, 4)
                .reverse()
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
              onClose={() => setMAiHelperOpen(false)}
              onToast={onToast}
            />
            <form onSubmit={handleSend} className="flex items-end gap-2">
            {!recordingVoice && (
              <div className="relative flex min-h-[46px] flex-1 items-end rounded-[24px] bg-white px-2 py-1 shadow-xs ring-1 ring-black/5">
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
                    <div className="absolute bottom-12 left-0 z-30 grid w-60 grid-cols-4 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                      {QUICK_EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => {
                            setDraft((prev) => prev + emoji);
                            inputRef.current?.focus();
                          }}
                          className="flex h-10 items-center justify-center rounded-xl text-xl hover:bg-slate-100"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <textarea
                  ref={inputRef}
                  rows={1}
                  maxLength={4000}
                  value={draft}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setDraft(nextVal);
                    if (typingIdleTimerRef.current !== null) {
                      window.clearTimeout(typingIdleTimerRef.current);
                      typingIdleTimerRef.current = null;
                    }
                    if (nextVal.trim().length > 0) {
                      setMchartTyping(true, replyTo?.senderName || '', thread.chatId);
                      typingIdleTimerRef.current = window.setTimeout(() => {
                        setMchartTyping(false, '', thread.chatId);
                        typingIdleTimerRef.current = null;
                      }, 4200);
                    } else {
                      setMchartTyping(false, '', thread.chatId);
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
                      onClick={() => {
                        autoViewOnceRef.current = false;
                        imageInputRef.current?.click();
                      }}
                      aria-label={tr('Tuma picha', 'Send photo')}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#54656F] transition-colors hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Camera className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}

                  {attachMenuOpen && (
                    <div className="absolute right-0 bottom-12 z-30 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                      <button
                        type="button"
                        onClick={() => {
                          autoViewOnceRef.current = false;
                          imageInputRef.current?.click();
                        }}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-50"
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
                        onClick={() => {
                          autoViewOnceRef.current = true;
                          imageInputRef.current?.click();
                        }}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#064E46] hover:bg-emerald-50"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-[#075E54]">
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p>{tr('Picha ya Mara Moja (1x)', 'View-Once Photo (1x)')}</p>
                          <p className="text-[10px] font-normal text-emerald-700">
                            {tr('Inajifunga baada ya kutazamwa', 'Locks after viewing once')}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => docInputRef.current?.click()}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-50"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-100 text-[#1D4E89]">
                          <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <p>{tr('Nyaraka (Document)', 'Document / File')}</p>
                          <p className="text-[10px] font-normal text-slate-500">PDF, Word, Excel, ZIP</p>
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {!draft.trim() && !pendingAttachment && !uploading ? (
              <VoiceRecorderBar
                disabled={isSuspended}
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
      </div>

      {/* Inline View-Once Photo Page */}
      {viewOnceModal && (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="flex h-full min-h-0 flex-1 flex-col items-center justify-between bg-black p-4 text-white select-none"
        >
          <div className="flex w-full items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setViewOnceModal(null)}
              aria-label={tr('Rudi', 'Back')}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/15 px-3 text-xs font-bold text-white hover:bg-white/25"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Rudi', 'Back')}</span>
            </button>
            <div className="flex items-center gap-2 rounded-full bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200">
              <EyeOff className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="truncate">
                {tr(
                  'Picha ya Mara Moja (1x) — Ukifunga imefungwa',
                  'View-Once Photo (1x) — Locks on close'
                )}
              </span>
            </div>
          </div>

          <div className="flex min-h-0 w-full flex-1 items-center justify-center py-4">
            <img
              src={viewOnceModal.url}
              alt={viewOnceModal.name}
              draggable={false}
              onContextMenu={(e) => e.preventDefault()}
              className="pointer-events-none max-h-full max-w-full rounded-xl object-contain select-none"
              referrerPolicy="no-referrer"
            />
          </div>

          {viewOnceModal.text ? (
            <p className="max-w-xl rounded-xl bg-white/10 px-4 py-2 text-center text-sm text-white">
              {viewOnceModal.text}
            </p>
          ) : (
            <div />
          )}
        </div>
      )}

      {/* Inline Image Viewer Page */}
      {!viewOnceModal && lightboxImage && (
        <div className="flex h-full min-h-0 flex-1 flex-col bg-slate-950 text-white">
          <div className="flex shrink-0 items-center justify-between gap-2 bg-[#075E54] px-3 py-2.5 text-white">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label={tr('Rudi kwenye mazungumzo', 'Back to chat')}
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
              referrerPolicy="no-referrer"
              className="max-h-full max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}

      {/* Inline PDF Reader Page */}
      {!viewOnceModal && !lightboxImage && activePdfDoc && (
        <div className="flex h-full min-h-0 flex-1 flex-col bg-[#F4F7FA] text-slate-900">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-[#075E54] px-3 py-2.5 text-white sm:px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActivePdfDoc(null)}
                aria-label={tr('Rudi kwenye mazungumzo', 'Back to chat')}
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
                        : tr('Imeshindwa kupakua PDF.', 'Failed to download PDF.'),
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
                        : tr('Imeshindwa kupakua PDF.', 'Failed to download PDF.'),
                      'error'
                    )
                  );
              }}
            />
          </div>
        </div>
      )}

      {/* Inline Image Crop / Resize Page */}
      {!viewOnceModal && !lightboxImage && !activePdfDoc && pendingCropImage && (
        <ImageResizeModal
          inline
          file={pendingCropImage}
          defaultPreset="free"
          onCancel={() => setPendingCropImage(null)}
          onConfirm={(resizedFile) => {
            setPendingCropImage(null);
            void uploadResolvedFile(resizedFile);
          }}
        />
      )}

      {/* Inline Forward Page */}
      {!viewOnceModal && !lightboxImage && !activePdfDoc && !pendingCropImage && forwardingMsg && (
        <ForwardMessageModal
          isOpen
          onClose={() => setForwardingMsg(null)}
          previewText={
            forwardingMsg.text.trim() ||
            forwardingMsg.attachmentName ||
            tr('Ujumbe uliosambazwa', 'Forwarded message')
          }
          groupSettings={groupSettings}
          memberCandidates={memberCandidates}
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
            const targetThread = await ensureDirectChatThread(user, userDisplayName, userPhoto, member);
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
            onToast(tr(`Umesambazwa kwa ${member.displayName}!`, `Forwarded to ${member.displayName}!`));
          }}
        />
      )}

      {/* Inline Message Info Page */}
      {!viewOnceModal &&
        !lightboxImage &&
        !activePdfDoc &&
        !pendingCropImage &&
        !forwardingMsg &&
        infoMsg && (
          <MessageInfoModal
            isOpen
            onClose={() => setInfoMsg(null)}
            messageText={infoMsg.text || infoMsg.attachmentName || ''}
            sentAt={infoMsg.createdAt || null}
            mode="direct"
            partnerName={partner.name}
            partnerPhoto={partner.photo}
            partnerReadAt={partnerLastReadAt || null}
          />
        )}

      {/* Inline Edit Message Page */}
      {!viewOnceModal &&
        !lightboxImage &&
        !activePdfDoc &&
        !pendingCropImage &&
        !forwardingMsg &&
        !infoMsg &&
        editingMsg && (
          <EditMessageModal
            isOpen
            initialText={editingMsg.text || ''}
            onClose={() => setEditingMsg(null)}
            onSave={async (nextText) => {
              await editDirectMessage(thread.chatId, editingMsg.id, nextText);
              onToast(tr('Ujumbe umehaririwa!', 'Message updated!'));
            }}
          />
        )}
    </div>
  );
};
