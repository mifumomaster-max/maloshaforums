import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Calendar,
  CheckCheck,
  ChevronRight,
  CornerDownRight,
  Eye,
  EyeOff,
  Globe,
  Lock,
  LogOut,
  MessageSquare,
  Newspaper,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Vote,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  HeaderThemeSettings,
  NavTab,
  NavUnreadCounts,
  Poll,
  PrimaryBoard,
  Topic,
  UserNotification,
  UserProfile,
  VideoPost,
  computeAuthorMetrics,
  getMakalaSection,
  normalizeBoardCategory,
  resolveMakalaCover,
} from '../types';
import { optimizeCloudinaryUrl } from '../services/cloudinaryService';
import {
  DEFAULT_HEADER_THEME_SETTINGS,
  resolveAutoEventHeaderTheme,
  resolveHeaderAccentBackground,
  resolveHeaderFontClass,
} from '../utils/headerThemePresets';
import {
  HeaderAmbientEffects,
  HeaderBackgroundBackdrop,
  HeaderMarqueeBar,
  HeaderPeopleStage,
  HeaderStickersOverlay,
  HeaderWordmarkDoodle,
} from './HeaderVisualLayers';
import {
  PhoneNotificationPermission,
  getNotificationPermission,
  isNotificationSupported,
  isPhoneAlertsEnabled,
  isStandalonePWA,
  requestPhoneNotificationPermission,
  sendPhoneNotification,
  setPhoneAlertsEnabled,
  updateAppBadgeCount,
} from '../services/notificationService';
import {
  registerFcmDeviceToken,
  syncFcmTokenEnabledState,
} from '../services/fcmService';
import { AuthorName, Avatar, OnlineStatusPill } from './Avatar';
import { NavIconSection, NavSectionIcon } from './NavIcons';
import { AuthorVerificationBadge, VerificationBadge } from './VerificationBadge';
import { isChatSoundMuted, playIncomingMessageSound, setChatSoundMuted } from '../utils/chatSound';
import {
  AppModuleId,
  isModuleEnabled,
  isNavTabAllowedForModules,
} from '../utils/userModules';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenTopic: (topicId: string) => void;
  topics: Topic[];
  videos?: VideoPost[];
  userUid: string | null;
  userProfile: UserProfile | null;
  userDisplayName: string;
  userPhoto: string;
  isAdmin: boolean;
  isSuspended?: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  authBusy: boolean;
  onToast?: (message: string, kind?: 'success' | 'error') => void;
  unreadCounts?: NavUnreadCounts;
  unreadChatCount?: number;
  groupUnreadCount?: number;
  unreadDirectCount?: number;
  unreadNotesCount?: number;
  polls?: Poll[];
  readTopicIds?: Set<string>;
  readPollIds?: Set<string>;
  boardLastSeen?: Record<PrimaryBoard, number>;
  votesLastSeenMs?: number;
  userNotifications?: UserNotification[];
  onMarkNotificationRead?: (notificationId: string) => void | Promise<void>;
  onMarkAllNotificationsRead?: (notificationIds: string[]) => void | Promise<void>;
  onOpenPoll?: (pollId?: string) => void;
  onOpenMchart?: (subTab: 'direct' | 'messages' | 'notes') => void;
  onMarkTopicBellRead?: (topicId: string) => void;
  onMarkPollBellRead?: (pollId: string) => void;
  onClearAllBellAlerts?: () => void;
  hideVideoTab?: boolean;
  hideMpollTab?: boolean;
  recentSignups?: UserProfile[];
  unreadSignupCount?: number;
  signupLastSeenMs?: number;
  onMarkSignupsSeen?: () => void;
  onOpenAdminMembers?: () => void;
  totalUsersCount?: number | null;
  loadingUsersCount?: boolean;
  onRefreshTotalUsersCount?: () => void;
  headerTheme?: HeaderThemeSettings;
  moveMobileNavUnderHeader?: boolean;
  enabledModules?: AppModuleId[] | null;
  ownerAllowedModules?: AppModuleId[] | null;
  onPreloadTab?: (tab: NavTab) => void;
}

const NOTIF_READ_IDS_KEY = 'malosha_notif_read_ids_v1';
const NOTIF_READ_TIMESTAMPS_KEY = 'malosha_notif_read_ts_v2';
const NOTIF_CLEARED_AT_KEY = 'malosha_notif_cleared_at_v1';
const NOTIF_BANNER_DISMISSED_KEY = 'malosha_notif_banner_dismissed_v1';
const STANDALONE_NOTIF_BANNER_DISMISSED_KEY = 'malosha_standalone_notif_banner_dismissed_v1';
const NOTIF_READ_TTL_MS = 24 * 60 * 60 * 1000;

const GoogleGIcon: React.FC = () => (
  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onOpenTopic,
  topics,
  videos = [],
  userUid,
  userProfile,
  userDisplayName,
  userPhoto,
  isAdmin,
  isSuspended = false,
  onSignIn,
  onSignOut,
  authBusy,
  onToast,
  unreadCounts,
  unreadChatCount = 0,
  groupUnreadCount = 0,
  unreadDirectCount = 0,
  unreadNotesCount = 0,
  polls = [],
  readTopicIds,
  readPollIds,
  boardLastSeen,
  votesLastSeenMs = 0,
  userNotifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenPoll,
  onOpenMchart,
  onMarkTopicBellRead,
  onMarkPollBellRead,
  onClearAllBellAlerts,
  hideVideoTab = false,
  hideMpollTab = false,
  recentSignups = [],
  unreadSignupCount = 0,
  signupLastSeenMs = 0,
  onMarkSignupsSeen,
  onOpenAdminMembers,
  totalUsersCount = null,
  loadingUsersCount = false,
  onRefreshTotalUsersCount,
  headerTheme,
  moveMobileNavUnderHeader = false,
  enabledModules = null,
  ownerAllowedModules = null,
  onPreloadTab,
}) => {
  const { lang, setLang, tr, formatTime, getMakalaSectionLabel, getBoardLabel } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [showUsersCount, setShowUsersCount] = useState(false);
  const [doodleStoryOpen, setDoodleStoryOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'replies' | 'news' | 'mchart' | 'signups' | 'all'>('all');
  const [notifPermission, setNotifPermission] = useState<PhoneNotificationPermission>(() =>
    getNotificationPermission()
  );
  const [phoneAlertsOn, setPhoneAlertsOn] = useState<boolean>(() => isPhoneAlertsEnabled());
  const [notifBannerDismissed, setNotifBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const key = isStandalonePWA()
        ? STANDALONE_NOTIF_BANNER_DISMISSED_KEY
        : NOTIF_BANNER_DISMISSED_KEY;
      return window.localStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  });
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const fixedHeaderRef = useRef<HTMLElement>(null);
  const [bellSoundMuted, setBellSoundMuted] = useState<boolean>(() => isChatSoundMuted());

  useEffect(() => {
    const el = fixedHeaderRef.current;
    if (!el || typeof window === 'undefined') return;

    const updateHeaderHeightVar = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--malosha-header-h', `${h}px`);
      }
    };

    updateHeaderHeightVar();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateHeaderHeightVar);
      ro.observe(el);
      window.addEventListener('resize', updateHeaderHeightVar);
      return () => {
        ro.disconnect();
        window.removeEventListener('resize', updateHeaderHeightVar);
      };
    }

    window.addEventListener('resize', updateHeaderHeightVar);
    return () => window.removeEventListener('resize', updateHeaderHeightVar);
  }, [headerTheme, notifBannerDismissed, lang, menuOpen, moveMobileNavUnderHeader]);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const refreshPermission = () => {
      setNotifPermission(getNotificationPermission());
      setPhoneAlertsOn(isPhoneAlertsEnabled());
    };
    window.addEventListener('focus', refreshPermission);
    document.addEventListener('visibilitychange', refreshPermission);
    return () => {
      window.removeEventListener('focus', refreshPermission);
      document.removeEventListener('visibilitychange', refreshPermission);
    };
  }, []);

  const todayDateLabel = useMemo(() => {
    const d = new Date(nowMs);
    if (lang === 'sw') {
      const daysSw = ['Jumapili', 'Jumatatu', 'Jumanne', 'Jumatano', 'Alhamisi', 'Ijumaa', 'Jumamosi'];
      const monthsSw = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ago', 'Sep', 'Okt', 'Nov', 'Des'];
      return `${daysSw[d.getDay()]}, ${d.getDate()} ${monthsSw[d.getMonth()]} ${d.getFullYear()}`;
    }
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(d);
  }, [nowMs, lang]);

  const todayStartMs = useMemo(() => {
    const d = new Date(nowMs);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }, [nowMs]);

  const scopedBellKey = (base: string, uid: string | null) => `${base}:${uid || 'guest'}`;

  const loadBellReadTimestamps = (uid: string | null): Record<string, number> => {
    if (typeof window === 'undefined') return {};
    const map: Record<string, number> = {};
    try {
      const rawV2 =
        window.localStorage.getItem(scopedBellKey(NOTIF_READ_TIMESTAMPS_KEY, uid)) ||
        window.localStorage.getItem(NOTIF_READ_TIMESTAMPS_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([k, v]) => {
            if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
              map[k] = v;
            }
          });
        }
      }
      const rawLegacy = window.localStorage.getItem(NOTIF_READ_IDS_KEY);
      if (rawLegacy) {
        const parsedLegacy = JSON.parse(rawLegacy);
        if (Array.isArray(parsedLegacy)) {
          const fallbackTs = Date.now();
          parsedLegacy.forEach((id) => {
            if (typeof id === 'string' && !map[id]) {
              map[id] = fallbackTs;
            }
          });
          window.localStorage.setItem(
            scopedBellKey(NOTIF_READ_TIMESTAMPS_KEY, uid),
            JSON.stringify(map)
          );
          window.localStorage.removeItem(NOTIF_READ_IDS_KEY);
        }
      }
    } catch {
      return map;
    }
    return map;
  };

  const loadBellClearedAtMs = (uid: string | null, dayStartMs: number): number => {
    if (typeof window === 'undefined') return dayStartMs;
    try {
      const raw =
        window.localStorage.getItem(scopedBellKey(NOTIF_CLEARED_AT_KEY, uid)) ??
        window.localStorage.getItem(NOTIF_CLEARED_AT_KEY);
      const n = Number(raw || 0);
      return Number.isFinite(n) && n > 0 ? Math.max(dayStartMs, n) : dayStartMs;
    } catch {
      return dayStartMs;
    }
  };

  const [readTimestamps, setReadTimestamps] = useState<Record<string, number>>(() =>
    loadBellReadTimestamps(userUid)
  );

  const [clearedAtMs, setClearedAtMs] = useState<number>(() =>
    loadBellClearedAtMs(userUid, todayStartMs)
  );

  useEffect(() => {
    setReadTimestamps(loadBellReadTimestamps(userUid));
    setClearedAtMs(loadBellClearedAtMs(userUid, todayStartMs));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userUid]);

  // Prune deleted/removed topic IDs from readTimestamps cache to keep storage clean
  useEffect(() => {
    if (topics.length === 0) return;
    const topicIdsSet = new Set(topics.map((t) => t.id));
    setReadTimestamps((prev) => {
      const keys = Object.keys(prev);
      const hasOrphan = keys.some((k) => !topicIdsSet.has(k));
      if (!hasOrphan) return prev;
      const next: Record<string, number> = {};
      keys.forEach((k) => {
        if (topicIdsSet.has(k)) next[k] = prev[k];
      });
      try {
        window.localStorage.setItem(
          scopedBellKey(NOTIF_READ_TIMESTAMPS_KEY, userUid),
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, [topics, userUid]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const getTopicReadAtMs = (topic: Topic): number | null => {
    const createdMs = topic.createdAt ? topic.createdAt.toMillis() : nowMs;
    if (createdMs < todayStartMs) return todayStartMs;
    if (userUid && topic.authorId === userUid) return createdMs;
    if (readTopicIds?.has(topic.id)) return nowMs;
    const explicit = readTimestamps[topic.id];
    if (typeof explicit === 'number' && explicit > 0) return explicit;
    const board = normalizeBoardCategory(topic.category);
    const boardSeenMs = boardLastSeen?.[board] || 0;
    const effectiveCleared = Math.max(clearedAtMs, boardSeenMs, todayStartMs);
    if (effectiveCleared > 0 && createdMs <= effectiveCleared) return effectiveCleared;
    return null;
  };

  const isUnread = (topic: Topic) => getTopicReadAtMs(topic) === null;

  const isExpiredReadTopic = (topic: Topic) => {
    const createdMs = topic.createdAt ? topic.createdAt.toMillis() : nowMs;
    if (createdMs < todayStartMs) return true;
    const readAt = getTopicReadAtMs(topic);
    return readAt !== null && nowMs - readAt >= NOTIF_READ_TTL_MS;
  };

  const isRestrictedSuspended = Boolean(isSuspended && !isAdmin);

  const isBoardAllowed = (board: PrimaryBoard): boolean => {
    if (board === 'Kijiweni') return isModuleEnabled(enabledModules, 'kijiweni');
    if (board === 'Fursa') return isModuleEnabled(enabledModules, 'fursa');
    return isModuleEnabled(enabledModules, 'makala');
  };

  const newsNotifications = useMemo(() => {
    if (isRestrictedSuspended) return [];
    return topics
      .filter(
        (t) =>
          t.status !== 'private' &&
          t.status !== 'archived' &&
          isBoardAllowed(normalizeBoardCategory(t.category)) &&
          !isExpiredReadTopic(t)
      )
      .sort((a, b) => {
        const am = a.createdAt ? a.createdAt.toMillis() : Date.now();
        const bm = b.createdAt ? b.createdAt.toMillis() : Date.now();
        return bm - am;
      })
      .slice(0, 24);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topics, readTimestamps, clearedAtMs, nowMs, todayStartMs, isRestrictedSuspended, readTopicIds, boardLastSeen, userUid, enabledModules]);

  const allNotifications = useMemo(() => {
    return topics
      .filter((t) => {
        if (t.status === 'private' || t.status === 'archived' || isExpiredReadTopic(t)) return false;
        const board = normalizeBoardCategory(t.category);
        if (!isBoardAllowed(board)) return false;
        if (isRestrictedSuspended && board !== 'Kijiweni') {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const am = a.createdAt ? a.createdAt.toMillis() : Date.now();
        const bm = b.createdAt ? b.createdAt.toMillis() : Date.now();
        return bm - am;
      })
      .slice(0, 24);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topics, readTimestamps, clearedAtMs, nowMs, todayStartMs, isRestrictedSuspended, readTopicIds, boardLastSeen, userUid, enabledModules]);

  const recentOpenPolls = useMemo(() => {
    if (isRestrictedSuspended || !isModuleEnabled(enabledModules, 'votes')) return [];
    return polls
      .filter((p) => {
        if (p.status !== 'open') return false;
        const ms = p.createdAt ? p.createdAt.toMillis() : 0;
        return ms >= todayStartMs;
      })
      .sort((a, b) => {
        const am = a.createdAt ? a.createdAt.toMillis() : 0;
        const bm = b.createdAt ? b.createdAt.toMillis() : 0;
        return bm - am;
      })
      .slice(0, 10);
  }, [polls, isRestrictedSuspended, todayStartMs, enabledModules]);

  const isPollUnreadInBell = (poll: Poll): boolean => {
    if (userUid && poll.createdBy === userUid) return false;
    if (readPollIds?.has(poll.id)) return false;
    const ms = poll.createdAt ? poll.createdAt.toMillis() : 0;
    const effectiveCutoff = Math.max(clearedAtMs, votesLastSeenMs, todayStartMs);
    return ms >= todayStartMs && ms > effectiveCutoff;
  };

  const visibleUserNotifications = useMemo(() => {
    return userNotifications.filter((n) => {
      const isModeration =
        n.type === 'account_moderation' ||
        n.type === 'video_moderation' ||
        n.type === 'post_moderation';
      if (isRestrictedSuspended) {
        if (!isModeration && normalizeBoardCategory(n.topicCategory) !== 'Kijiweni') {
          return false;
        }
      }
      if (!isModeration && !isBoardAllowed(normalizeBoardCategory(n.topicCategory))) {
        return false;
      }
      const createdMs = n.createdAt ? n.createdAt.toMillis() : nowMs;
      if (createdMs < todayStartMs) return false;
      if (!n.isRead) return true;
      const readMs = n.readAt ? n.readAt.toMillis() : createdMs;
      return readMs === 0 || nowMs - readMs < NOTIF_READ_TTL_MS;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userNotifications, nowMs, todayStartMs, isRestrictedSuspended, enabledModules]);

  const unreadNewsCount = useMemo(() => {
    const unreadTopics = allNotifications.filter((t) => isUnread(t)).length;
    const unreadPolls = recentOpenPolls.filter((p) => isPollUnreadInBell(p)).length;
    return unreadTopics + unreadPolls;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allNotifications, recentOpenPolls, readTimestamps, clearedAtMs, todayStartMs, readTopicIds, readPollIds, boardLastSeen, votesLastSeenMs, userUid]);

  const unreadMchartBellCount =
    isRestrictedSuspended || !isModuleEnabled(enabledModules, 'chat')
      ? 0
      : groupUnreadCount + unreadDirectCount + unreadNotesCount;

  const unreadReplyIds = useMemo(
    () => visibleUserNotifications.filter((n) => !n.isRead).map((n) => n.id),
    [visibleUserNotifications]
  );
  const unreadRepliesCount = unreadReplyIds.length;
  const activeUnreadSignupCount = isAdmin ? unreadSignupCount : 0;
  const totalBellUnreadCount =
    unreadRepliesCount + unreadNewsCount + unreadMchartBellCount + activeUnreadSignupCount;

  const visibleNewsOrTopics = notifFilter === 'news' ? newsNotifications : allNotifications;

  const markItemRead = (topicId: string) => {
    const now = Date.now();
    setReadTimestamps((prev) => {
      if (prev[topicId]) return prev;
      const next = { ...prev, [topicId]: now };
      try {
        window.localStorage.setItem(
          scopedBellKey(NOTIF_READ_TIMESTAMPS_KEY, userUid),
          JSON.stringify(next)
        );
      } catch {
        // Ignore storage failure
      }
      return next;
    });
    onMarkTopicBellRead?.(topicId);
  };

  const markAllRead = () => {
    const now = Date.now();
    setClearedAtMs(now);
    const nextMap = { ...readTimestamps };
    allNotifications.forEach((t) => {
      if (!nextMap[t.id]) nextMap[t.id] = now;
    });
    setReadTimestamps(nextMap);
    try {
      window.localStorage.setItem(scopedBellKey(NOTIF_CLEARED_AT_KEY, userUid), String(now));
      window.localStorage.setItem(
        scopedBellKey(NOTIF_READ_TIMESTAMPS_KEY, userUid),
        JSON.stringify(nextMap)
      );
    } catch {
      // Ignore storage failure
    }
    if (unreadReplyIds.length > 0 && onMarkAllNotificationsRead) {
      void onMarkAllNotificationsRead(unreadReplyIds);
    }
    if (isAdmin && onMarkSignupsSeen) {
      onMarkSignupsSeen();
    }
    onClearAllBellAlerts?.();
  };

  const handleEnablePhoneAlerts = async () => {
    if (!isNotificationSupported()) {
      onToast?.(
        tr(
          'Kifaa au kivinjari hiki hakiauni arifa za moja kwa moja.',
          'This device or browser does not support push notifications.'
        ),
        'error'
      );
      return;
    }

    if (notifPermission === 'granted') {
      const next = !phoneAlertsOn;
      setPhoneAlertsEnabled(next);
      setPhoneAlertsOn(next);
      void syncFcmTokenEnabledState(userUid, next);
      if (next) {
        void registerFcmDeviceToken(userUid);
      }
      onToast?.(
        next
          ? tr('Arifa za simu zimewashwa!', 'Phone notifications enabled!')
          : tr('Arifa za simu zimezimwa.', 'Phone notifications paused.')
      );
      return;
    }

    const result = await requestPhoneNotificationPermission();
    setNotifPermission(result);
    if (result === 'granted') {
      setPhoneAlertsOn(true);
      void updateAppBadgeCount(totalBellUnreadCount);
      void registerFcmDeviceToken(userUid);
      onToast?.(
        tr(
          'Safi! Utapata arifa kwenye simu na namba kwenye icon ya App.',
          'All set! You will receive phone alerts and App icon badge counts.'
        )
      );
      void sendPhoneNotification({
        title: 'Malosha Forums',
        body: tr(
          'Arifa za simu zimewashwa kikamilifu! Utapata taarifa mpya papo hapo.',
          'Phone notifications are active! You will get updates right away.'
        ),
        tag: 'malosha-welcome-alert',
      });
    } else if (result === 'denied') {
      onToast?.(
        tr(
          'Ruhusa imezuiwa kwenye simu. Fungua Settings ya App au Browser kisha ruhusu Notifications.',
          'Permission blocked. Open App/Browser Settings and allow Notifications.'
        ),
        'error'
      );
    }
  };

  const accountMetrics = useMemo(() => {
    if (!userUid) {
      return { postsCount: 0, videosCount: 0, totalLikesReceived: 0 };
    }
    return computeAuthorMetrics(
      topics,
      userUid,
      userProfile?.followersCount || 0,
      videos,
      0
    );
  }, [topics, videos, userUid, userProfile?.followersCount]);

  const activeMemberName = (userProfile?.displayName || userDisplayName || '').trim();
  const welcomePersonLabel = userUid
    ? activeMemberName || tr('Mwanachama', 'Member')
    : tr('Karibu Mgeni', 'Welcome Guest');

  const counts: NavUnreadCounts = unreadCounts || {
    kijiweni: 0,
    video: 0,
    fursa: 0,
    makala: 0,
    chat: unreadChatCount,
  };

  const allNavItems: {
    id: NavTab;
    iconSection: NavIconSection;
    label: string;
    unread: number;
    badgeTone: 'crimson' | 'green';
  }[] = [
    {
      id: 'kijiweni',
      iconSection: 'kijiweni',
      label: 'Kijiweni',
      unread: counts.kijiweni,
      badgeTone: 'crimson',
    },
    {
      id: 'video',
      iconSection: 'video',
      label: 'Video',
      unread: counts.video || 0,
      badgeTone: 'crimson',
    },
    {
      id: 'fursa',
      iconSection: 'fursa',
      label: tr('Fursa', 'Opportunities'),
      unread: counts.fursa,
      badgeTone: 'crimson',
    },
    {
      id: 'makala',
      iconSection: 'makala',
      label: tr('Makala', 'Articles'),
      unread: counts.makala,
      badgeTone: 'crimson',
    },
    {
      id: 'chat',
      iconSection: 'chat',
      label: 'Mchat',
      unread: counts.chat,
      badgeTone: 'green',
    },
    {
      id: 'votes',
      iconSection: 'votes',
      label: 'Mpoll',
      unread: counts.votes || 0,
      badgeTone: 'crimson',
    },
    {
      id: 'ai',
      iconSection: 'ai',
      label: 'M-Ai',
      unread: 0,
      badgeTone: 'green',
    },
  ];

  const navItems = allNavItems.filter((item) =>
    isNavTabAllowedForModules(item.id, enabledModules, {
      hideVideo: hideVideoTab,
      hideMpoll: hideMpollTab,
      isSuspended: isRestrictedSuspended,
      ownerAllowedModules,
      isAdmin,
    })
  );

  const eventMinuteKey = Math.floor(nowMs / 60000);
  const autoEventTheme = useMemo(
    () => (headerTheme && headerTheme.enabled ? null : resolveAutoEventHeaderTheme(nowMs)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [headerTheme?.enabled, eventMinuteKey]
  );
  const activeTheme =
    headerTheme && headerTheme.enabled
      ? headerTheme
      : autoEventTheme || DEFAULT_HEADER_THEME_SETTINGS;
  const isCustomHeaderActive = Boolean((headerTheme && headerTheme.enabled) || autoEventTheme);
  const headerFontClass = isCustomHeaderActive ? resolveHeaderFontClass(activeTheme.fontStyle) : '';
  const isCompactTheme = isCustomHeaderActive && activeTheme.layoutStyle === 'compact';
  const topWelcomePrefix = lang === 'en' ? activeTheme.welcomePrefixEn : activeTheme.welcomePrefixSw;
  const decoratedWelcomeLine = userUid
    ? isCustomHeaderActive
      ? `${topWelcomePrefix} ${activeMemberName || tr('Mwanachama', 'Member')}`
      : tr(`Karibu, ${welcomePersonLabel}`, `Welcome, ${welcomePersonLabel}`)
    : welcomePersonLabel;

  const customHeaderStyle: React.CSSProperties | undefined = isCustomHeaderActive
    ? {
        color: activeTheme.textColor || '#FFFFFF',
        borderBottomColor: `${activeTheme.borderColor || '#FFFFFF'}26`,
        ...(activeTheme.surfaceStyle === 'solid'
          ? { backgroundColor: activeTheme.mainBgVia }
          : activeTheme.surfaceStyle === 'glass'
            ? {
                backgroundImage: `linear-gradient(180deg, ${activeTheme.mainBgFrom}D6 0%, ${activeTheme.mainBgVia}CC 52%, ${activeTheme.mainBgTo}DB 100%)`,
              }
            : {
                backgroundImage: `linear-gradient(180deg, ${activeTheme.mainBgFrom} 0%, ${activeTheme.mainBgVia} 52%, ${activeTheme.mainBgTo} 100%)`,
              }),
      }
    : undefined;

  const customTopStripStyle: React.CSSProperties | undefined =
    isCustomHeaderActive && !activeTheme.backgroundImageUrl
      ? activeTheme.surfaceStyle === 'solid'
        ? { backgroundColor: activeTheme.topStripBgVia }
        : {
            backgroundImage: `linear-gradient(90deg, ${activeTheme.topStripBgFrom} 0%, ${activeTheme.topStripBgVia} 50%, ${activeTheme.topStripBgTo} 100%)`,
          }
      : undefined;

  return (
    <header
      ref={fixedHeaderRef}
      style={customHeaderStyle}
      className={`fixed inset-x-0 top-0 z-40 w-full max-w-full overflow-x-clip border-b border-white/10 ${
        isCustomHeaderActive
          ? activeTheme.surfaceStyle === 'glass'
            ? 'backdrop-blur-md'
            : ''
          : 'bg-gradient-to-b from-[#0A1E33] via-[#0E2640] to-[#123050]'
      } text-white shadow-[0_4px_20px_rgba(10,25,47,0.22)] ${headerFontClass}`}
    >
      {/* Background Image, Ambient Seasonal Decorations & Positioned Stickers */}
      {isCustomHeaderActive && (
        <>
          <HeaderBackgroundBackdrop theme={activeTheme} />
          <HeaderAmbientEffects theme={activeTheme} />
          <HeaderStickersOverlay stickers={activeTheme.stickers} />
        </>
      )}

      {/* Crisp Editorial Top Accent Line */}
      {(!isCustomHeaderActive || activeTheme.accentStyle !== 'none') && (
        <div
          style={
            isCustomHeaderActive
              ? {
                  backgroundImage: resolveHeaderAccentBackground(
                    activeTheme.accentStyle,
                    activeTheme.accentColor
                  ),
                }
              : undefined
          }
          className={`relative z-10 w-full ${
            isCustomHeaderActive && activeTheme.layoutStyle === 'editorial_luxe'
              ? 'h-[4px]'
              : 'h-[3px]'
          } ${
            isCustomHeaderActive
              ? ''
              : 'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#38BDF8]'
          }`}
          aria-hidden="true"
        />
      )}

      {/* Centered Compact Welcome Strip + Animated People Scene */}
      <div
        style={customTopStripStyle}
        className={`relative z-10 overflow-hidden border-b border-white/10 px-3 text-center ${
          isCompactTheme ? 'py-0.5' : 'py-1'
        } ${
          isCustomHeaderActive
            ? activeTheme.backgroundImageUrl
              ? 'bg-black/25'
              : ''
            : 'bg-gradient-to-r from-[#061322] via-[#0B2239] to-[#061322]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {isCustomHeaderActive && activeTheme.occasionBadgeText && (
            <span
              style={{
                backgroundColor: `${activeTheme.accentColor || '#F59E0B'}33`,
                borderColor: `${activeTheme.kickerColor || '#FCD34D'}88`,
                color: activeTheme.kickerColor || '#FDE68A',
              }}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-black tracking-wider uppercase"
            >
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              <span>{activeTheme.occasionBadgeText}</span>
            </span>
          )}
          <p
            style={isCustomHeaderActive ? { color: activeTheme.kickerColor || '#FCD34D' } : undefined}
            className={`text-[10.5px] font-extrabold tracking-[0.14em] uppercase sm:text-[11.5px] ${
              isCustomHeaderActive ? '' : 'text-amber-300'
            }`}
          >
            {isCustomHeaderActive
              ? activeTheme.topKickerText || 'Welcome to Malosha Forums'
              : 'Welcome to Malosha Forums'}
          </p>
        </div>

        {isCustomHeaderActive && !isCompactTheme && activeTheme.taglineText && (
          <p
            style={{ color: activeTheme.textColor || '#FFFFFF' }}
            className="mx-auto mt-0.5 max-w-2xl truncate text-[10.5px] font-medium opacity-90"
          >
            {activeTheme.taglineText}
          </p>
        )}

        <HeaderPeopleStage
          scene={isCustomHeaderActive ? activeTheme.peopleScene : 'handshake'}
          welcomeLabel={decoratedWelcomeLine}
          textColor={isCustomHeaderActive ? activeTheme.textColor || '#FFFFFF' : '#FFFFFF'}
          accentColor={isCustomHeaderActive ? activeTheme.accentColor || '#F59E0B' : '#F59E0B'}
          speed={isCustomHeaderActive ? activeTheme.animationSpeed : 'normal'}
        />
      </div>

      {/* Primary Fixed Navigation Bar */}
      <div
        className={`relative z-30 mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 sm:gap-5 sm:px-6 ${
          isCompactTheme ? 'h-[46px] sm:h-[50px]' : 'h-[50px] sm:h-[54px]'
        }`}
      >
        {/* Zone 1: Geometric Brand Emblem + Google-Doodle Interactive Wordmark */}
        <div className="relative flex items-center shrink-0">
          <button
            type="button"
            onClick={() => {
              if (
                isCustomHeaderActive &&
                (activeTheme.doodleStoryTitle || activeTheme.doodleStoryBody)
              ) {
                setDoodleStoryOpen((prev) => !prev);
              } else {
                onSelectTab('kijiweni');
              }
            }}
            className="group flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300 sm:gap-2.5"
          >
            {(!isCustomHeaderActive || activeTheme.wordmarkDoodleStyle !== 'custom_image') && (
              <span
                style={
                  isCustomHeaderActive
                    ? {
                        background: `linear-gradient(135deg, ${activeTheme.accentColor || '#F59E0B'}, #D97706)`,
                        boxShadow: activeTheme.brandMarkGlow
                          ? `0 0 14px ${activeTheme.accentColor || '#F59E0B'}B5`
                          : undefined,
                      }
                    : undefined
                }
                className={`flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-sm ring-1 ring-white/20 transition-transform group-hover:scale-[1.03] sm:h-9 sm:w-9 ${
                  isCustomHeaderActive ? '' : 'bg-gradient-to-br from-[#F59E0B] to-[#D97706]'
                }`}
              >
                <svg className="h-4 w-4 sm:h-[18px] sm:w-[18px]" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4 6.5C4 5.12 5.12 4 6.5 4h11C18.88 4 20 5.12 20 6.5v7.5c0 1.38-1.12 2.5-2.5 2.5H10l-4.5 3.5V16.5H6.5C5.12 16.5 4 15.38 4 14V6.5Z"
                    fill="currentColor"
                  />
                  <circle cx="9" cy="10.25" r="1.25" fill="#0E2640" />
                  <circle cx="12" cy="10.25" r="1.25" fill="#0E2640" />
                  <circle cx="15" cy="10.25" r="1.25" fill="#0E2640" />
                </svg>
              </span>
            )}
            <HeaderWordmarkDoodle theme={activeTheme} compact={isCompactTheme} />
          </button>

          {doodleStoryOpen &&
            isCustomHeaderActive &&
            (activeTheme.doodleStoryTitle || activeTheme.doodleStoryBody) && (
              <div
                role="dialog"
                aria-label={activeTheme.doodleStoryTitle || 'Malosha Doodle'}
                className="absolute top-full left-0 z-50 mt-2.5 w-72 rounded-2xl border border-amber-300/40 bg-[#0A1E33] p-3.5 text-left text-white shadow-2xl sm:w-80"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-amber-300">
                      {activeTheme.doodleStoryTitle || activeTheme.wordmarkCustomText}
                    </p>
                    {activeTheme.doodleStoryBody && (
                      <p className="mt-1 text-xs leading-relaxed text-slate-200">
                        {activeTheme.doodleStoryBody}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDoodleStoryOpen(false)}
                    aria-label={tr('Funga', 'Close')}
                    className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="mt-2.5 flex justify-end border-t border-white/10 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDoodleStoryOpen(false);
                      onSelectTab('kijiweni');
                    }}
                    className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-[#0A1E33] hover:bg-amber-300"
                  >
                    {tr('Fungua Kijiweni', 'Go to Kijiweni')}
                  </button>
                </div>
              </div>
            )}
        </div>

        {/* Zone 2: Desktop Single-Line Navigation Links with Modern Colored Icons & Unread Counts */}
        <nav
          aria-label={tr('Urambazaji mkuu', 'Main navigation')}
          className="hidden md:flex items-center gap-2 lg:gap-4 text-sm font-medium"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const showBadge = item.unread > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                onPointerEnter={() => onPreloadTab?.(item.id)}
                onPointerDown={() => onPreloadTab?.(item.id)}
                onFocus={() => onPreloadTab?.(item.id)}
                style={
                  isCustomHeaderActive
                    ? { color: activeTheme.textColor || '#FFFFFF', opacity: active ? 1 : 0.88 }
                    : undefined
                }
                className={`relative inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300 lg:px-2 ${
                  active
                    ? 'bg-white/12 font-semibold text-white'
                    : 'text-slate-200 hover:bg-white/8 hover:text-white'
                }`}
              >
                <NavSectionIcon section={item.iconSection} className="h-[19px] w-[19px] shrink-0" />
                <span>{item.label}</span>
                {showBadge && (
                  <span
                    className={`flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold leading-none tabular-nums shadow-sm ${
                      item.badgeTone === 'green'
                        ? 'bg-[#25D366] text-[#052e27]'
                        : 'bg-[#E11D48] text-white'
                    }`}
                  >
                    {item.unread > 99 ? '99+' : item.unread}
                  </span>
                )}
                {active && (
                  <span
                    style={
                      isCustomHeaderActive
                        ? { backgroundColor: activeTheme.accentColor || '#F59E0B' }
                        : undefined
                    }
                    className={`absolute right-1.5 -bottom-[7px] left-1.5 h-0.5 rounded-full ${
                      isCustomHeaderActive ? '' : 'bg-amber-400'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 2B: Centered Notification Bell */}
        <div className="flex flex-1 items-center justify-center gap-2 md:flex-none md:mr-3 lg:mr-5">
          {/* Notification Bell (Facebook-Style Replies + News Alerts + Owner Signups) */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => {
                  const next = !prev;
                  if (next) {
                    setBellSoundMuted(isChatSoundMuted());
                    if (isAdmin && activeUnreadSignupCount > 0 && unreadRepliesCount === 0 && unreadNewsCount === 0 && unreadMchartBellCount === 0) {
                      setNotifFilter('signups');
                    } else if (unreadMchartBellCount > 0 && unreadRepliesCount === 0 && unreadNewsCount === 0) {
                      setNotifFilter('mchart');
                    } else if (unreadRepliesCount > 0 && unreadNewsCount === 0 && unreadMchartBellCount === 0) {
                      setNotifFilter('replies');
                    } else if (unreadNewsCount > 0 && unreadRepliesCount === 0 && unreadMchartBellCount === 0) {
                      setNotifFilter('news');
                    } else {
                      setNotifFilter('all');
                    }
                  }
                  return next;
                });
                setMenuOpen(false);
              }}
              aria-label={tr('Arifa za majibu na habari', 'Reply and news notifications')}
              aria-expanded={notifOpen}
              className={`relative flex h-10 w-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
                notifOpen
                  ? 'border-amber-400/60 bg-white/20 text-white'
                  : 'border-white/15 bg-white/10 text-slate-100 hover:bg-white/20 hover:text-white'
              }`}
            >
              <Bell className="h-[19px] w-[19px]" aria-hidden="true" />
              {totalBellUnreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#E11D48] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-[#0E2640] tabular-nums">
                  {totalBellUnreadCount > 99 ? '99+' : totalBellUnreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div
                role="dialog"
                aria-label={tr('Kituo cha Arifa', 'Notifications Center')}
                className="fixed inset-x-3 top-[calc(var(--malosha-header-h,106px)+8px)] z-50 overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl sm:absolute sm:inset-x-auto sm:top-full sm:left-1/2 sm:-translate-x-1/2 sm:mt-2.5 sm:w-[400px] md:left-auto md:right-0 md:translate-x-0"
              >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-[#1877F2]" aria-hidden="true" />
                    <h2 className="text-sm font-bold text-slate-900">
                      {tr('Arifa Zako', 'Notifications')}
                    </h2>
                    {totalBellUnreadCount > 0 && (
                      <span className="text-xs font-semibold text-[#E11D48] tabular-nums">
                        ({totalBellUnreadCount} {tr('mpya', 'new')})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nextMuted = !bellSoundMuted;
                        setChatSoundMuted(nextMuted);
                        setBellSoundMuted(nextMuted);
                        if (!nextMuted) {
                          playIncomingMessageSound(true);
                        }
                        onToast?.(
                          nextMuted
                            ? tr('Sauti ya arifa imezimwa.', 'Notification sound muted.')
                            : tr('Sauti ya arifa imewashwa.', 'Notification sound enabled.')
                        );
                      }}
                      title={
                        bellSoundMuted
                          ? tr('Washa sauti ya arifa', 'Unmute notification sound')
                          : tr('Zima sauti ya arifa', 'Mute notification sound')
                      }
                      aria-label={
                        bellSoundMuted
                          ? tr('Washa sauti ya arifa', 'Unmute notification sound')
                          : tr('Zima sauti ya arifa', 'Mute notification sound')
                      }
                      className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                        bellSoundMuted
                          ? 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      }`}
                    >
                      {bellSoundMuted ? (
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{bellSoundMuted ? tr('Kimya', 'Muted') : tr('Sauti', 'Sound')}</span>
                    </button>

                    {(userNotifications.length > 0 ||
                      visibleNewsOrTopics.length > 0 ||
                      (isAdmin && activeUnreadSignupCount > 0)) && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#1D4E89] transition-colors hover:bg-sky-50"
                      >
                        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Zimesomwa zote', 'Mark all read')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Filter Tabs: Zote | Majibu | Machapisho | Mchart | Usajili */}
                <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-white px-4 py-2">
                  <button
                    type="button"
                    onClick={() => setNotifFilter('all')}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      notifFilter === 'all'
                        ? 'bg-[#163A5F] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tr('Zote', 'All')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifFilter('replies')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                      notifFilter === 'replies'
                        ? 'bg-[#1877F2] text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span>{tr('Majibu', 'Replies')}</span>
                    {unreadRepliesCount > 0 && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                          notifFilter === 'replies'
                            ? 'bg-white text-[#1877F2]'
                            : 'bg-[#E11D48] text-white'
                        }`}
                      >
                        {unreadRepliesCount}
                      </span>
                    )}
                  </button>
                  {!isRestrictedSuspended && (
                    <button
                      type="button"
                      onClick={() => setNotifFilter('news')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        notifFilter === 'news'
                          ? 'bg-[#B80000] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>{tr('Machapisho', 'Posts & Polls')}</span>
                      {unreadNewsCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                            notifFilter === 'news'
                              ? 'bg-white text-[#B80000]'
                              : 'bg-[#B80000] text-white'
                          }`}
                        >
                          {unreadNewsCount}
                        </span>
                      )}
                    </button>
                  )}
                  {!isRestrictedSuspended && (
                    <button
                      type="button"
                      onClick={() => setNotifFilter('mchart')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        notifFilter === 'mchart'
                          ? 'bg-[#075E54] text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <span>Mchat</span>
                      {unreadMchartBellCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                            notifFilter === 'mchart'
                              ? 'bg-white text-[#075E54]'
                              : 'bg-[#1DAB61] text-white'
                          }`}
                        >
                          {unreadMchartBellCount}
                        </span>
                      )}
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setNotifFilter('signups')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        notifFilter === 'signups'
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <UserPlus className="h-3 w-3" aria-hidden="true" />
                      <span>{tr('Usajili', 'Signups')}</span>
                      {activeUnreadSignupCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                            notifFilter === 'signups'
                              ? 'bg-white text-emerald-800'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {activeUnreadSignupCount}
                        </span>
                      )}
                    </button>
                  )}
                </div>

                {/* Native Phone Notification Enable / Toggle Bar */}
                {isNotificationSupported() && (
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-sky-50/75 px-4 py-2.5 text-xs">
                    <div className="flex min-w-0 items-start gap-2 text-[#163A5F]">
                      {notifPermission === 'granted' && phoneAlertsOn ? (
                        <BellRing className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <BellOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-semibold">
                          {notifPermission === 'granted' && phoneAlertsOn
                            ? tr(
                                'Arifa za skrini na namba ya App zimewashwa',
                                'Screen alerts & App icon badge active'
                              )
                            : notifPermission === 'denied'
                              ? tr('Arifa zimezuiwa kwenye Settings', 'Blocked in Settings')
                              : tr(
                                  'Washa arifa juu ya skrini na namba kwenye icon',
                                  'Enable screen alerts & App badge counter'
                                )}
                        </p>
                        <p className="truncate text-[10.5px] text-slate-500">
                          {tr(
                            'Utaona taarifa za Malosha Forums juu ya simu hata App ikiwa imefungwa',
                            'See Malosha Forums alerts at top of screen even when closed'
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleEnablePhoneAlerts()}
                      className={`min-h-[30px] shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        notifPermission === 'granted' && phoneAlertsOn
                          ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          : 'bg-[#0E2640] text-white hover:bg-[#163A5F]'
                      }`}
                    >
                      {notifPermission === 'granted'
                        ? phoneAlertsOn
                          ? tr('Zima', 'Mute')
                          : tr('Washa', 'Enable')
                        : tr('Washa Arifa', 'Enable')}
                    </button>
                  </div>
                )}

                {/* Notification List */}
                <div className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
                  {notifFilter === 'replies' ? (
                    !userUid ? (
                      <div className="px-5 py-8 text-center">
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-sky-50 text-[#1877F2]">
                          <MessageSquare className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {tr(
                            'Ingia ili upate arifa za majibu ya maoni',
                            'Sign in to get comment reply alerts'
                          )}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {tr(
                            'Mtu akijibu maoni yako kwenye mada yoyote, utaona arifa hapa papo hapo.',
                            'Whenever someone replies to your comment, an alert will appear right here.'
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onSignIn();
                          }}
                          className="mt-3 inline-flex min-h-[36px] items-center rounded-lg bg-[#1877F2] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#166FE5]"
                        >
                          {tr('Ingia / Jisajili', 'Sign In / Register')}
                        </button>
                      </div>
                    ) : visibleUserNotifications.length === 0 ? (
                      <div className="px-5 py-9 text-center">
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                          <CornerDownRight className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {tr('Bado huna arifa za majibu', 'No reply notifications yet')}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {tr(
                            'Mtu akijibu maoni yako au akiacha maoni kwenye chapisho lako, utaarifiwa hapa kwenye Malosha Forums.',
                            'When someone replies to your comment or comments on your post, you will be notified here.'
                          )}
                        </p>
                      </div>
                    ) : (
                      visibleUserNotifications.map((notif) => {
                        const isModerationAlert =
                          notif.type === 'account_moderation' ||
                          notif.type === 'video_moderation' ||
                          notif.type === 'post_moderation';
                        return (
                        <button
                          key={notif.id}
                          type="button"
                          onClick={() => {
                            if (!notif.isRead) {
                              void onMarkNotificationRead?.(notif.id);
                            }
                            setNotifOpen(false);
                            if (isModerationAlert) {
                              onSelectTab('safety');
                            } else {
                              onOpenTopic(notif.topicId);
                            }
                          }}
                          className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                            !notif.isRead
                              ? isModerationAlert
                                ? 'bg-rose-50/80'
                                : 'bg-sky-50/75'
                              : 'bg-white'
                          }`}
                        >
                          {/* Facebook-style Avatar + Corner Action Badge */}
                          <div className="relative shrink-0">
                            <Avatar
                              name={notif.actorName}
                              photoURL={notif.actorPhoto}
                              size="md"
                              uid={notif.actorId}
                            />
                            <span
                              className={`absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full text-white ring-2 ring-white ${
                                isModerationAlert
                                  ? 'bg-rose-600'
                                  : notif.type === 'comment_reply'
                                    ? 'bg-[#1877F2]'
                                    : 'bg-[#16A34A]'
                              }`}
                              aria-hidden="true"
                            >
                              {isModerationAlert ? (
                                <ShieldAlert className="h-3 w-3" />
                              ) : notif.type === 'comment_reply' ? (
                                <CornerDownRight className="h-3 w-3" />
                              ) : (
                                <MessageSquare className="h-2.5 w-2.5" />
                              )}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            {isModerationAlert ? (
                              <>
                                <p className="text-[13px] leading-snug text-slate-900">
                                  <span className="font-bold text-rose-700">
                                    {notif.topicTitle ||
                                      tr('Taarifa ya Usalama', 'Safety Moderation Notice')}
                                  </span>
                                  {Boolean(notif.ruleNumber) && (
                                    <span className="ml-1.5 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-800">
                                      {tr(`Kanuni #${notif.ruleNumber}`, `Rule #${notif.ruleNumber}`)}
                                    </span>
                                  )}
                                </p>
                                {(notif.ruleTitle || notif.replyPreview) && (
                                  <p className="mt-1 line-clamp-2 rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-900">
                                    {notif.ruleTitle ? `${notif.ruleTitle}: ` : ''}
                                    {notif.replyPreview}
                                  </p>
                                )}
                              </>
                            ) : (
                              <>
                                <p className="text-[13px] leading-snug text-slate-800">
                                  <span className="font-bold text-slate-900">{notif.actorName}</span>{' '}
                                  <span>
                                    {notif.type === 'comment_reply'
                                      ? tr('alijibu maoni yako kwenye', 'replied to your comment on')
                                      : tr('alitoa maoni kwenye chapisho lako', 'commented on your post')}
                                  </span>{' '}
                                  {notif.topicTitle && (
                                    <span className="font-semibold text-[#163A5F]">
                                      «{notif.topicTitle}»
                                    </span>
                                  )}
                                </p>
                                {notif.replyPreview && (
                                  <p className="mt-1 line-clamp-2 rounded-lg bg-slate-100/80 px-2.5 py-1 text-xs text-slate-600">
                                    “{notif.replyPreview}”
                                  </p>
                                )}
                              </>
                            )}
                            <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                              <span
                                className={`font-semibold ${
                                  isModerationAlert ? 'text-rose-700' : 'text-[#1877F2]'
                                }`}
                              >
                                {isModerationAlert
                                  ? tr('Usalama wa Akaunti', 'Account Safety')
                                  : getBoardLabel(notif.topicCategory)}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="text-slate-400">{formatTime(notif.createdAt)}</span>
                            </div>
                          </div>

                          {!notif.isRead && (
                            <span
                              aria-label={tr('Haijasomwa', 'Unread')}
                              className={`mt-2 h-2.5 w-2.5 shrink-0 rounded-full ${
                                isModerationAlert ? 'bg-rose-600' : 'bg-[#1877F2]'
                              }`}
                            />
                          )}
                        </button>
                      );
                      })
                    )
                  ) : notifFilter === 'signups' && isAdmin ? (
                    recentSignups.length === 0 ? (
                      <div className="px-5 py-9 text-center">
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
                          <UserPlus className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {tr('Bado hakuna usajili wa hivi karibuni', 'No recent signups yet')}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {tr(
                            'Mwanachama mpya akijisajili kwenye jukwaa, taarifa yake itaonekana hapa papo hapo.',
                            'Whenever a new member registers on the forum, their alert will appear right here.'
                          )}
                        </p>
                      </div>
                    ) : (
                      recentSignups.map((member) => {
                        const createdMs = member.createdAt ? member.createdAt.toMillis() : 0;
                        const isUnreadSignup =
                          member.uid !== userUid && createdMs > signupLastSeenMs;
                        return (
                          <button
                            key={member.uid}
                            type="button"
                            onClick={() => {
                              onMarkSignupsSeen?.();
                              setNotifOpen(false);
                              onOpenAdminMembers?.();
                            }}
                            className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                              isUnreadSignup ? 'bg-emerald-50/75' : 'bg-white'
                            }`}
                          >
                            <div className="relative shrink-0">
                              <Avatar
                                name={member.displayName}
                                photoURL={member.photoURL}
                                size="md"
                                uid={member.uid}
                              />
                              <span
                                className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-white"
                                aria-hidden="true"
                              >
                                <UserPlus className="h-2.5 w-2.5" />
                              </span>
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-[13px] font-bold text-slate-900">
                                  {member.displayName}
                                </span>
                                <VerificationBadge badge={member.verificationBadge} size="xs" />
                                {isUnreadSignup && (
                                  <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                    {tr('Mpya', 'New')}
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {tr(
                                  'Amejisajili kwenye Malosha Forums · Gusa kumhakiki.',
                                  'Registered on Malosha Forums · Tap to inspect profile.'
                                )}
                              </p>
                              <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                                {member.createdAt ? formatTime(member.createdAt) : tr('Sasa hivi', 'Just now')}
                              </p>
                            </div>
                            {isUnreadSignup && (
                              <span
                                aria-label={tr('Haijasomwa', 'Unread')}
                                className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600"
                              />
                            )}
                          </button>
                        );
                      })
                    )
                  ) : notifFilter === 'mchart' && !isRestrictedSuspended ? (
                    unreadMchartBellCount === 0 ? (
                      <div className="px-5 py-9 text-center">
                        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-[#075E54]">
                          <MessageSquare className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {tr('Hakuna ujumbe mpya wa Mchat', 'No unread Mchat messages')}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {tr(
                            'Ujumbe mpya wa Kundi, Binafsi (DM), au Slide utaonekana hapa papo hapo.',
                            'New Group, Private DM, and Slide messages will appear here immediately.'
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onOpenMchart?.('messages');
                          }}
                          className="mt-3 inline-flex min-h-[36px] items-center rounded-lg bg-[#075E54] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#064E46]"
                        >
                          {tr('Fungua Kundi la Mchat', 'Open Mchat Group')}
                        </button>
                      </div>
                    ) : (
                      <div>
                        {groupUnreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onOpenMchart?.('messages');
                            }}
                            className="flex w-full items-center gap-3 bg-emerald-50/75 px-4 py-3 text-left transition-colors hover:bg-emerald-50"
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#075E54] text-[#25D366]">
                              <Users className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-bold text-slate-900">
                                {tr('Kundi Kuu la Mchat', 'Mchat Group Chat')}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {tr(
                                  `Kuna jumbe ${groupUnreadCount} mpya ambazo hujazisoma · Gusa kufungua.`,
                                  `${groupUnreadCount} unread group messages · Tap to read.`
                                )}
                              </p>
                            </div>
                            <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#1DAB61] px-1.5 text-[11px] font-bold text-white tabular-nums">
                              {groupUnreadCount > 99 ? '99+' : groupUnreadCount}
                            </span>
                          </button>
                        )}
                        {unreadDirectCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onOpenMchart?.('direct');
                            }}
                            className="flex w-full items-center gap-3 bg-emerald-50/60 px-4 py-3 text-left transition-colors hover:bg-emerald-50"
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1DAB61] text-white">
                              <Lock className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-bold text-slate-900">
                                {tr('Ujumbe Binafsi (DM)', 'Private Messages (DM)')}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {tr(
                                  `Kuna jumbe ${unreadDirectCount} binafsi · Gusa kuzisoma.`,
                                  `${unreadDirectCount} unread private messages · Tap to open.`
                                )}
                              </p>
                            </div>
                            <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#1DAB61] px-1.5 text-[11px] font-bold text-white tabular-nums">
                              {unreadDirectCount > 99 ? '99+' : unreadDirectCount}
                            </span>
                          </button>
                        )}
                        {unreadNotesCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onOpenMchart?.('notes');
                            }}
                            className="flex w-full items-center gap-3 bg-teal-50/60 px-4 py-3 text-left transition-colors hover:bg-teal-50"
                          >
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-700 text-white">
                              <Sparkles className="h-5 w-5" aria-hidden="true" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-bold text-slate-900">
                                {tr('Mchat Slide Mpya', 'New Mchat Slides')}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {tr(
                                  `Kuna Slide ${unreadNotesCount} mpya · Gusa kusoma.`,
                                  `${unreadNotesCount} new slides · Tap to read.`
                                )}
                              </p>
                            </div>
                            <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#1DAB61] px-1.5 text-[11px] font-bold text-white tabular-nums">
                              {unreadNotesCount > 99 ? '99+' : unreadNotesCount}
                            </span>
                          </button>
                        )}
                      </div>
                    )
                  ) : visibleNewsOrTopics.length === 0 &&
                    recentOpenPolls.length === 0 &&
                    !(notifFilter === 'all' && ((isAdmin && recentSignups.length > 0) || unreadMchartBellCount > 0 || visibleUserNotifications.some((n) => !n.isRead))) ? (
                    <div className="px-5 py-9 text-center">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                        <Bell className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-slate-800">
                        {tr('Hakuna arifa mpya kwa sasa', 'No new alerts right now')}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {tr(
                          'Machapisho mapya ya Kijiweni, Makala, Fursa, Mpoll, na Mchat yataonekana hapa papo hapo.',
                          'New Kijiweni, Articles, Jobs, Mpoll, and Mchat updates will appear here right away.'
                        )}
                      </p>
                    </div>
                  ) : (
                    <>
                      {notifFilter === 'all' && !isRestrictedSuspended && (
                        <>
                          {groupUnreadCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                onOpenMchart?.('messages');
                              }}
                              className="flex w-full items-center gap-3 bg-emerald-50/80 px-4 py-3 text-left transition-colors hover:bg-emerald-50"
                            >
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#075E54] text-[#25D366]">
                                <Users className="h-5 w-5" aria-hidden="true" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[13px] font-bold text-slate-900">
                                  {tr('Mchat Kundi Kuu', 'Mchat Group Chat')}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-600">
                                  {tr(
                                    `Jumbe ${groupUnreadCount} mpya kwenye kundi · Gusa kusoma`,
                                    `${groupUnreadCount} new group messages · Tap to read`
                                  )}
                                </p>
                              </div>
                              <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#1DAB61] px-1.5 text-[11px] font-bold text-white tabular-nums">
                                {groupUnreadCount > 99 ? '99+' : groupUnreadCount}
                              </span>
                            </button>
                          )}
                          {unreadDirectCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                onOpenMchart?.('direct');
                              }}
                              className="flex w-full items-center gap-3 bg-emerald-50/70 px-4 py-3 text-left transition-colors hover:bg-emerald-50"
                            >
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#1DAB61] text-white">
                                <Lock className="h-5 w-5" aria-hidden="true" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[13px] font-bold text-slate-900">
                                  {tr('Mchat Binafsi (DM)', 'Mchat Private DM')}
                                </p>
                                <p className="mt-0.5 text-xs text-slate-600">
                                  {tr(
                                    `Jumbe ${unreadDirectCount} binafsi ambazo hazijasomwa · Gusa`,
                                    `${unreadDirectCount} unread private messages · Tap`
                                  )}
                                </p>
                              </div>
                              <span className="flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#1DAB61] px-1.5 text-[11px] font-bold text-white tabular-nums">
                                {unreadDirectCount > 99 ? '99+' : unreadDirectCount}
                              </span>
                            </button>
                          )}
                        </>
                      )}

                      {notifFilter === 'all' &&
                        visibleUserNotifications
                          .filter((n) => !n.isRead)
                          .slice(0, 5)
                          .map((notif) => {
                            const isModerationAlert =
                              notif.type === 'account_moderation' ||
                              notif.type === 'video_moderation' ||
                              notif.type === 'post_moderation';
                            return (
                              <button
                                key={`all-reply-${notif.id}`}
                                type="button"
                                onClick={() => {
                                  void onMarkNotificationRead?.(notif.id);
                                  setNotifOpen(false);
                                  if (isModerationAlert) {
                                    onSelectTab('safety');
                                  } else {
                                    onOpenTopic(notif.topicId);
                                  }
                                }}
                                className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                                  isModerationAlert ? 'bg-rose-50/80' : 'bg-sky-50/75'
                                }`}
                              >
                                <div className="relative shrink-0">
                                  <Avatar
                                    name={notif.actorName}
                                    photoURL={notif.actorPhoto}
                                    size="md"
                                    uid={notif.actorId}
                                  />
                                  <span
                                    className={`absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full text-white ring-2 ring-white ${
                                      isModerationAlert ? 'bg-rose-600' : 'bg-[#1877F2]'
                                    }`}
                                    aria-hidden="true"
                                  >
                                    {isModerationAlert ? (
                                      <ShieldAlert className="h-3 w-3" />
                                    ) : (
                                      <CornerDownRight className="h-3 w-3" />
                                    )}
                                  </span>
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[13px] leading-snug text-slate-800">
                                    <span className="font-bold text-slate-900">{notif.actorName}</span>{' '}
                                    <span>
                                      {isModerationAlert
                                        ? notif.topicTitle || tr('Taarifa ya Usalama', 'Moderation Notice')
                                        : notif.type === 'comment_reply'
                                          ? tr('alijibu maoni yako', 'replied to your comment')
                                          : tr('alitoa maoni kwenye chapisho lako', 'commented on your post')}
                                    </span>
                                  </p>
                                  {notif.replyPreview && (
                                    <p className="mt-1 line-clamp-1 text-xs text-slate-600">
                                      {notif.replyPreview}
                                    </p>
                                  )}
                                  <p className="mt-1 text-[11px] font-semibold text-[#1877F2]">
                                    {formatTime(notif.createdAt)}
                                  </p>
                                </div>
                                <span
                                  aria-label={tr('Haijasomwa', 'Unread')}
                                  className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-[#1877F2]"
                                />
                              </button>
                            );
                          })}

                      {!isRestrictedSuspended &&
                        recentOpenPolls.map((poll) => {
                          const pollUnread = isPollUnreadInBell(poll);
                          return (
                            <button
                              key={`bell-poll-${poll.id}`}
                              type="button"
                              onClick={() => {
                                onMarkPollBellRead?.(poll.id);
                                setNotifOpen(false);
                                if (onOpenPoll) onOpenPoll(poll.id);
                                else onSelectTab('votes');
                              }}
                              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                                pollUnread ? 'bg-blue-50/70' : 'bg-white'
                              }`}
                            >
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1D4E89]/10 text-[#1D4E89]">
                                <Vote className="h-5 w-5" aria-hidden="true" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-bold text-[#1D4E89]">
                                    Mpoll · {poll.category}
                                  </span>
                                  <span className="shrink-0 text-slate-400">
                                    {formatTime(poll.createdAt)}
                                  </span>
                                </div>
                                <p className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900">
                                  {poll.question}
                                </p>
                                <p className="mt-1 text-[11px] text-slate-500">
                                  {poll.createdByName} · {tr('Gusa kupiga kura', 'Tap to vote')}
                                </p>
                              </div>
                              {pollUnread && (
                                <span
                                  aria-label={tr('Haijasomwa', 'Unread')}
                                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#1877F2]"
                                />
                              )}
                            </button>
                          );
                        })}

                      {notifFilter === 'all' &&
                        isAdmin &&
                        recentSignups.slice(0, 6).map((member) => {
                          const createdMs = member.createdAt ? member.createdAt.toMillis() : 0;
                          const isUnreadSignup =
                            member.uid !== userUid && createdMs > signupLastSeenMs;
                          return (
                            <button
                              key={`all-signup-${member.uid}`}
                              type="button"
                              onClick={() => {
                                onMarkSignupsSeen?.();
                                setNotifOpen(false);
                                onOpenAdminMembers?.();
                              }}
                              className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                                isUnreadSignup ? 'bg-emerald-50/75' : 'bg-white'
                              }`}
                            >
                              <div className="relative shrink-0">
                                <Avatar
                                  name={member.displayName}
                                  photoURL={member.photoURL}
                                  size="md"
                                  uid={member.uid}
                                />
                                <span
                                  className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-white"
                                  aria-hidden="true"
                                >
                                  <UserPlus className="h-2.5 w-2.5" />
                                </span>
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate text-[13px] font-bold text-slate-900">
                                    {member.displayName}
                                  </span>
                                  <VerificationBadge badge={member.verificationBadge} size="xs" />
                                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                    {tr('Usajili Mpya', 'New Signup')}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-xs text-slate-600">
                                  {tr(
                                    'Amejisajili kwenye Malosha Forums · Gusa kumhakiki.',
                                    'Registered on Malosha Forums · Tap to inspect profile.'
                                  )}
                                </p>
                                <p className="mt-1 text-[11px] font-semibold text-emerald-700">
                                  {member.createdAt
                                    ? formatTime(member.createdAt)
                                    : tr('Sasa hivi', 'Just now')}
                                </p>
                              </div>
                              {isUnreadSignup && (
                                <span
                                  aria-label={tr('Haijasomwa', 'Unread')}
                                  className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-600"
                                />
                              )}
                            </button>
                          );
                        })}
                      {visibleNewsOrTopics.map((item) => {
                      const board = normalizeBoardCategory(item.category);
                      const isNews = board === 'Makala';
                      const unread = isUnread(item);
                      const thumb = resolveMakalaCover(item.coverImage);
                      const sectionLabel = isNews
                        ? getMakalaSectionLabel(getMakalaSection(item.tags))
                        : getBoardLabel(board);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            markItemRead(item.id);
                            setNotifOpen(false);
                            onOpenTopic(item.id);
                          }}
                          className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                            unread ? 'bg-amber-50/45' : 'bg-white'
                          }`}
                        >
                          {thumb ? (
                            <img
                              src={optimizeCloudinaryUrl(thumb, 128)}
                              alt={item.title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="h-12 w-12 shrink-0 rounded-lg object-cover border border-slate-200"
                            />
                          ) : (
                            <div
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                                isNews
                                  ? 'bg-red-50 text-[#B80000]'
                                  : 'bg-sky-50 text-[#1D4E89]'
                              }`}
                            >
                              {isNews ? (
                                <Newspaper className="h-5 w-5" aria-hidden="true" />
                              ) : (
                                <Sparkles className="h-5 w-5" aria-hidden="true" />
                              )}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span
                                className={`font-bold ${
                                  isNews ? 'text-[#B80000]' : 'text-[#1D4E89]'
                                }`}
                              >
                                {sectionLabel}
                              </span>
                              <span className="shrink-0 text-slate-400">
                                {formatTime(item.createdAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900">
                              {item.title.trim() || tr('Chapisho jipya la picha', 'New photo post')}
                            </p>
                            <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                              <span className="truncate font-medium">
                                <AuthorName uid={item.authorId} fallback={item.authorName} />
                              </span>
                              <AuthorVerificationBadge uid={item.authorId} size="xs" />
                            </div>
                          </div>

                          {unread && (
                            <span
                              aria-label={tr('Haijasomwa', 'Unread')}
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#B80000]"
                            />
                          )}
                        </button>
                      );
                    })}
                    </>
                  )}
                </div>

                {/* Footer Action & Auto-Cleanup Policy Notice */}
                <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 space-y-1.5">
                  <p className="text-[10.5px] leading-snug text-slate-500">
                    {tr(
                      'Arifa zilizosomwa hufutwa kiotomatiki baada ya saa 24; ambazo hazijasomwa hubaki hadi uzisome.',
                      'Read alerts auto-delete after 24h; unread alerts remain until read.'
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onSelectTab(isRestrictedSuspended ? 'kijiweni' : 'makala');
                    }}
                    className="flex w-full items-center justify-between rounded-lg py-1 text-xs font-bold text-[#163A5F] transition-colors hover:text-[#B80000]"
                  >
                    <span>
                      {isRestrictedSuspended
                        ? tr('Rudi Kijiweni (Kusoma Tu)', 'Back to Kijiweni (Read-Only)')
                        : tr('Fungua Chumba cha Habari (Makala)', 'Open Newsroom (Articles)')}
                    </span>
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Zone 3: Dedicated Primary Auth / Account Profile (Clear & Uncluttered) */}
        <div className="flex items-center shrink-0">
          {userUid ? (
            <>
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen((prev) => !prev);
                    setNotifOpen(false);
                  }}
                  aria-label={tr('Menyu ya akaunti', 'Account menu')}
                  aria-expanded={menuOpen}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full p-0.5 ring-2 ring-white/25 transition-all hover:ring-amber-400/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                >
                  <Avatar
                    name={userProfile?.displayName || userDisplayName}
                    photoURL={userProfile?.photoURL || userPhoto}
                    size="md"
                    uid={userUid}
                    showOnlineIndicator
                  />
                </button>

                {menuOpen && (
                  <div className="fixed right-3 top-[calc(var(--malosha-header-h,106px)+6px)] z-50 w-[min(18.5rem,calc(100vw-1.5rem))] rounded-2xl border border-slate-200 bg-white p-2 text-slate-900 shadow-2xl sm:absolute sm:top-full sm:right-0 sm:mt-2.5 sm:w-72">
                    <div className="border-b border-slate-100 px-3 py-2.5">
                      <div className="flex min-w-0 items-start gap-1.5">
                        <p className="min-w-0 flex-1 break-words text-sm font-semibold leading-snug text-slate-900">
                          {userProfile?.displayName || userDisplayName}
                        </p>
                        <span className="mt-0.5 flex shrink-0 items-center gap-1">
                          <VerificationBadge badge={userProfile?.verificationBadge} size="sm" />
                          <OnlineStatusPill uid={userUid} />
                        </span>
                      </div>
                      {isSuspended && !isAdmin && (
                        <div className="mt-1 inline-flex items-center gap-1 rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-bold text-red-800">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>{tr('Akaunti Imefungwa', 'Account Closed')}</span>
                        </div>
                      )}
                      {userProfile && userProfile.verificationBadge !== 'none' && (
                        <div className="mt-1">
                          <VerificationBadge
                            badge={userProfile.verificationBadge}
                            size="xs"
                            showLabel
                            fullLabel
                          />
                        </div>
                      )}
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {tr('Jumla ya Post', 'Total Posts')}{' '}
                        <strong className="font-semibold text-slate-800">
                          {(accountMetrics.postsCount + accountMetrics.videosCount).toLocaleString()}
                        </strong>{' '}
                        · {tr('Jumla ya Likes', 'Total Likes')}{' '}
                        <strong className="font-semibold text-slate-800">
                          {accountMetrics.totalLikesReceived.toLocaleString()}
                        </strong>
                      </p>
                    </div>

                    {/* Language Selector strictly inside User Account */}
                    <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <Globe className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                        <span>{tr('Lugha', 'Language')}</span>
                      </span>
                      <div
                        role="group"
                        aria-label={tr('Chagua lugha', 'Choose language')}
                        className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-bold"
                      >
                        <button
                          type="button"
                          onClick={() => setLang('sw')}
                          className={`rounded-md px-2 py-1 transition-colors ${
                            lang === 'sw'
                              ? 'bg-[#1D4E89] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Kiswahili
                        </button>
                        <button
                          type="button"
                          onClick={() => setLang('en')}
                          className={`rounded-md px-2 py-1 transition-colors ${
                            lang === 'en'
                              ? 'bg-[#1D4E89] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          English
                        </button>
                      </div>
                    </div>

                    <div className="mt-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSelectTab('safety');
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100"
                      >
                        <UserIcon className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                        <span>
                          {isAdmin
                            ? tr('Wasifu & Msimamizi', 'Profile & Admin')
                            : tr('Akaunti na Usalama', 'Account & Safety')}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onSignOut();
                        }}
                        className="flex min-h-[40px] w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-red-700 transition-colors hover:bg-red-50"
                      >
                        <LogOut className="h-4 w-4" aria-hidden="true" />
                        <span>{tr('Toka', 'Sign Out')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              aria-label={tr('Ingia au Jisajili', 'Sign in or Register')}
              className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-900 shadow-sm transition-colors hover:bg-slate-100 disabled:opacity-60 sm:px-3.5 sm:text-sm whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              <GoogleGIcon />
              <span>
                {authBusy ? (
                  tr('Inaingia...', 'Signing in...')
                ) : (
                  <>
                    {tr('Ingia', 'Sign in')}
                    <span className="hidden min-[420px]:inline">
                      {tr(' / Jisajili', ' / Register')}
                    </span>
                  </>
                )}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Festive Announcement Marquee Ribbon */}
      {isCustomHeaderActive && <HeaderMarqueeBar theme={activeTheme} />}

      {/* Bottom-Right Header Strip: Today's Date + Small Eye Icon to Reveal Total Users Count Only */}
      {(!isCustomHeaderActive || activeTheme.showDateStrip) && (
        <div
          style={
            isCustomHeaderActive && !activeTheme.backgroundImageUrl
              ? { backgroundColor: `${activeTheme.bottomStripBg || '#081A2E'}E6` }
              : undefined
          }
          className={`relative z-10 border-t border-white/10 px-3 py-1 sm:px-6 ${
            isCustomHeaderActive
              ? activeTheme.backgroundImageUrl
                ? 'bg-black/35'
                : ''
              : 'bg-[#081A2E]/90'
          }`}
        >
          <div className="mx-auto flex max-w-6xl items-center justify-end gap-2 text-[11px] font-medium text-slate-300">
            <span className="inline-flex items-center gap-1.5 tracking-tight text-slate-200">
              <Calendar
                style={isCustomHeaderActive ? { color: activeTheme.kickerColor || '#FCD34D' } : undefined}
                className={`h-3 w-3 shrink-0 ${isCustomHeaderActive ? '' : 'text-amber-300'}`}
                aria-hidden="true"
              />
              <span>{todayDateLabel}</span>
            </span>

            <span className="text-white/25" aria-hidden="true">|</span>

            <button
              type="button"
              onClick={() => {
                const next = !showUsersCount;
                setShowUsersCount(next);
                if (next) {
                  onRefreshTotalUsersCount?.();
                }
              }}
              aria-expanded={showUsersCount}
              aria-label={
                showUsersCount
                  ? tr('Ficha idadi ya watumiaji', 'Hide total users count')
                  : tr('Onyesha idadi ya watumiaji wa jukwaa', 'Show total platform users count')
              }
              title={
                showUsersCount
                  ? tr('Gusa kuficha idadi', 'Tap to hide count')
                  : tr('Gusa kuona jumla ya watumiaji', 'Tap to view total users count')
              }
              className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
                showUsersCount
                  ? 'bg-white/12 text-amber-300 font-bold'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              {showUsersCount ? (
                <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              {showUsersCount && (
                <span className="tabular-nums text-[11px] font-bold text-white">
                  {loadingUsersCount && totalUsersCount === null
                    ? '...'
                    : `${tr('Watumiaji', 'Users')}: ${(totalUsersCount ?? 0).toLocaleString()}`}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Button Icons Moved Directly Under Header (Owner Studio Switch) */}
      {moveMobileNavUnderHeader && (
        <nav
          aria-label={tr('Urambazaji wa simu juu', 'Mobile top navigation')}
          className="relative z-10 w-full max-w-full overflow-hidden border-t border-white/15 bg-black/25 backdrop-blur-xs md:hidden"
        >
          <div
            className={`grid h-[50px] items-center ${
              navItems.length <= 1
                ? 'grid-cols-1'
                : navItems.length === 2
                  ? 'grid-cols-2'
                  : navItems.length === 3
                    ? 'grid-cols-3'
                    : navItems.length === 4
                      ? 'grid-cols-4'
                      : navItems.length === 5
                        ? 'grid-cols-5'
                        : navItems.length === 6
                          ? 'grid-cols-6'
                          : 'grid-cols-7'
            }`}
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              const showBadge = item.unread > 0;
              return (
                <button
                  key={`top-mobile-${item.id}`}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  onPointerEnter={() => onPreloadTab?.(item.id)}
                  onPointerDown={() => onPreloadTab?.(item.id)}
                  onFocus={() => onPreloadTab?.(item.id)}
                  aria-current={active ? 'page' : undefined}
                  style={
                    isCustomHeaderActive
                      ? { color: activeTheme.textColor || '#FFFFFF', opacity: active ? 1 : 0.72 }
                      : undefined
                  }
                  className={`relative flex min-h-[44px] flex-col items-center justify-center px-0.5 py-1 transition-all ${
                    active
                      ? 'bg-white/12 font-bold text-white'
                      : 'text-slate-200/85 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <span
                    className={`relative inline-flex items-center justify-center transition-transform duration-150 ${
                      active ? 'scale-105' : ''
                    }`}
                  >
                    <NavSectionIcon section={item.iconSection} className="h-[19px] w-[19px]" />
                    {showBadge && (
                      <span
                        className={`absolute -top-1.5 -right-2.5 flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-extrabold leading-none ring-1 ring-[#0E2640] shadow-xs tabular-nums ${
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
                      style={
                        isCustomHeaderActive
                          ? { backgroundColor: activeTheme.accentColor || '#F59E0B' }
                          : undefined
                      }
                      className={`absolute right-2 bottom-0 left-2 h-[2.5px] rounded-t-full ${
                        isCustomHeaderActive ? '' : 'bg-amber-400'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Slim 1-tap Prompt for Malosha Forums Top-of-Screen & App Badge Alerts */}
      {isNotificationSupported() && notifPermission === 'default' && !notifBannerDismissed && (
        <div className="border-t border-white/10 bg-[#0A1E33]/95 px-3 py-1.5 text-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 text-[11px] sm:text-xs">
              <BellRing className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              <span className="truncate font-medium text-slate-100">
                {tr(
                  'Washa arifa za Malosha Forums juu ya skrini na namba kwenye icon ya App.',
                  'Enable Malosha Forums top-screen alerts & unread app icon badge.'
                )}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleEnablePhoneAlerts()}
                className="rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-[#0A1E33] hover:bg-amber-300"
              >
                {tr('Washa Sasa', 'Enable')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setNotifBannerDismissed(true);
                  try {
                    const key = isStandalonePWA()
                      ? STANDALONE_NOTIF_BANNER_DISMISSED_KEY
                      : NOTIF_BANNER_DISMISSED_KEY;
                    window.localStorage.setItem(key, '1');
                  } catch {
                    // Ignore storage error
                  }
                }}
                aria-label={tr('Funga', 'Dismiss')}
                className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
