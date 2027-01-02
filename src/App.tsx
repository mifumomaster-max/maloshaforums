import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowUp, Ban, Bell, Lock, LogOut, ShieldAlert, Unlock, X } from 'lucide-react';
import {
  User,
  onAuthStateChanged,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { hasValidNewsImageUrl, subscribeAiCompletion } from './services/maloshaAiService';
import {
  DocumentData,
  QueryDocumentSnapshot,
  QuerySnapshot,
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  handleSnapshotObserverError,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  isTransientFirestoreError,
  markFirestoreQuotaExceeded,
  subscribeFirestoreQuotaStatus,
  whenFirestoreConnected,
} from './firebase';
import {
  AiAccessRequest,
  AiAccessSettings,
  AiAutopilotSettings,
  AuthPromptReason,
  BusinessAd,
  BusinessShowcaseSettings,
  ChatMessage,
  ContentRetentionPeriod,
  ContentRetentionSettings,
  DEFAULT_AI_ACCESS_SETTINGS,
  DEFAULT_AI_AUTOPILOT_SETTINGS,
  DirectChatThread,
  HeaderThemeSettings,
  KijiweniAppearanceSettings,
  KijiweniFontStyle,
  MchartGroupReadCursor,
  MchartGroupSettings,
  MchartNote,
  MchartStatus,
  MemberDirectoryCandidate,
  NavTab,
  NavUnreadCounts,
  NotificationPopItem,
  NotificationPopSource,
  NotificationSoundSettings,
  PlatformLockSettings,
  Poll,
  PollBallot,
  PresenceArea,
  PrimaryBoard,
  Report,
  ReportReason,
  SharedMediaPayload,
  SortMode,
  StatusPrivacyMode,
  Topic,
  TopicCategory,
  TopicReference,
  UserNotification,
  UserNotificationType,
  UserProfile,
  VideoPost,
  findCommunityRule,
  hasUserMaloshaAiAccess,
  isAiNewsAssistantEmail,
  normalizeAccountStatus,
  normalizeBoardCategory,
  normalizeKijiweniFontStyle,
  normalizeVerificationBadge,
  resolveMakalaCover,
} from './types';
import {
  type BusinessAdInput,
  DEFAULT_BUSINESS_SHOWCASE_SETTINGS,
  DEFAULT_CONTENT_RETENTION_SETTINGS,
  DEFAULT_MCHART_GROUP_SETTINGS,
  DEFAULT_NOTIFICATION_SOUND_SETTINGS,
  DEFAULT_PLATFORM_LOCK_SETTINGS,
  READ_NOTIFICATION_TTL_MS,
  checkUserVideoLikesBatch,
  cleanupExpiredReadNotifications,
  createBusinessAd,
  createTopic,
  deleteBusinessAd,
  deleteTopic,
  editTopic,
  ensureDirectChatThread,
  ensureLiveNewsTopicPersisted,
  fetchPlatformUsersCount,
  getPrivateUserInfo,
  incrementTopicShareCount,
  lockEntirePlatform,
  markAllUserNotificationsRead,
  markDirectChatRead,
  markGroupChatRead,
  markUserNotificationRead,
  propagateUserIdentityAcrossAccount,
  purgeExpiredAiNewsAtMidnight30,
  readCachedAiAutopilotSettings,
  readCachedBusinessShowcaseSettings,
  readCachedSiteNavSettings,
  resetHeaderThemeSettings,
  resetKijiweniAppearanceSettings,
  runKijiweniRetentionCleanup,
  runVideoRetentionCleanup,
  saveHeaderThemeSettings,
  saveKijiweniAppearanceSettings,
  seedStarterTopics,
  submitAiAccessRequest,
  submitReport,
  subscribeAiAccessSettings,
  subscribeAiAutopilotSettings,
  subscribeBusinessAds,
  subscribeBusinessShowcaseSettings,
  subscribeContentRetentionSettings,
  subscribeHeaderThemeSettings,
  subscribeKijiweniAppearanceSettings,
  subscribeMchartGroupReadCursors,
  subscribeMchartGroupSettings,
  subscribeMyAiAccessRequest,
  subscribeNotificationSoundSettings,
  subscribePlatformLockSettings,
  subscribeSiteNavSettings,
  syncUserProfile,
  toggleBusinessAdActive,
  toggleTopicPin,
  toggleTopicVote,
  unlockEntirePlatform,
  updateAiAutopilotSettings,
  updateBusinessAd,
  updateBusinessShowcaseSettings,
  writeCachedBusinessShowcaseSettings,
  updateContentRetentionSettings,
  updateHideVideoTabForUsers,
  updateNotificationSoundSettings,
  updatePrivatePhoneNumber,
  updateReportStatus,
  updateSiteNavSettings,
  updateTopicStatus,
  updateUserProfile,
  updateUserEnabledModules,
  updateUserProfileDetailsVisibility,
  updateUserProfilePhoto,
  writeUserPresence,
} from './services/forumService';
import { resolveUsernameToMember } from './services/chatGroupService';
import { shareTopic } from './utils/formatters';
import {
  DEFAULT_HEADER_THEME_SETTINGS,
  sanitizeHeaderThemeSettings,
} from './utils/headerThemePresets';
import {
  DEFAULT_KIJIWENI_APPEARANCE,
  readCachedKijiweniAppearance,
} from './utils/kijiweniAppearance';
import {
  getAiNewsCycleDayKey,
  isTopicExpiredAtMidnight30,
  recordKijiweniEngagement,
} from './utils/kijiweniNewsPrefs';
import {
  hideAiTopicForAccount,
  isAiKijiweniPost,
  isAiTopicDeletedOrHidden,
  isRawAiNewsItemDeletedOrHidden,
  readDeletedAiRegistry,
  readHiddenAiTopicIds,
  removeLikedKijiweniPostForStudio,
  saveLikedKijiweniPostForStudio,
  setPendingStudioKijiweniImport,
  subscribeKijiweniStudioChange,
} from './utils/kijiweniStudioBridge';
import type { AutopublishNewsItem } from './services/aiAutoPublishService';
import {
  buildLiveNewsTopicId,
  buildLiveNewsTopicsFromFeed,
  clearStaleDailyNewsPools,
  fetchLiveAutopublishNews,
  mergeIntoDailyNewsPool,
  readCachedLiveAutopublishNews,
  readDailyNewsPool,
} from './services/aiAutoPublishService';
import { buildMakalaSocialPayload } from './utils/makalaSocialShare';
import {
  type AppModuleId,
  DEFAULT_OWNER_ALLOWED_MODULES,
  applyOwnerModuleLock,
  isModuleEnabled,
  isNavTabAllowedForModules,
  readCachedUserModules,
  resolveActiveEnabledModules,
  resolveFirstEnabledTab,
  sanitizeEnabledModules,
  writeCachedUserModules,
} from './utils/userModules';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { MobileBottomNav } from './components/MobileBottomNav';
import { TopicList } from './components/TopicList';
import { ReportModal } from './components/ReportModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { UserBadgesProvider, useUserBadges } from './context/UserBadgesContext';
import { UserPresenceProvider } from './context/UserPresenceContext';
import { AppLaunchLoader } from './components/AppLaunchLoader';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { FloatingScrollButton } from './components/FloatingScrollButton';
import { ForumChatView, type MchartSubTab } from './components/ForumChatView';
import { MaloshaAiView } from './components/MaloshaAiView';
import { VotingPollsView } from './components/VotingPollsView';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  readCachedChatMessages,
  readCachedDirectChats,
  readCachedMchartNotes,
  readCachedMchartStatuses,
  readCachedMemberDirectory,
  readCachedPolls,
  readCachedUserBallots,
  writeCachedChatMessages,
  writeCachedDirectChats,
  writeCachedMchartNotes,
  writeCachedMchartStatuses,
  writeCachedMemberDirectory,
  writeCachedPolls,
  writeCachedUserBallots,
} from './utils/instantCache';
import { sanitizeNotePptxTheme } from './utils/pptxThemes';

import {
  lazyWithRetry,
  triggerGuardedChunkReload,
} from './utils/lazyWithRetry';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerGuardedChunkReload();
  });
}

const preloadSafetyGuidelines = () => import('./components/SafetyGuidelinesView');
const preloadTopicDetail = () => import('./components/TopicDetail');
const preloadVideosFeed = () => import('./components/VideosFeedView');

function preloadTabChunk(tab: NavTab): void {
  if (tab === 'safety') {
    void preloadSafetyGuidelines().catch(() => {});
  } else if (tab === 'video') {
    void preloadVideosFeed().catch(() => {});
  } else if (tab !== 'chat' && tab !== 'votes' && tab !== 'ai') {
    void preloadTopicDetail().catch(() => {});
  }
}

const VideosFeedView = lazyWithRetry(() =>
  preloadVideosFeed().then((m) => ({ default: m.VideosFeedView }))
);
const StandaloneSharedNoteView = lazyWithRetry(() =>
  import('./components/StandaloneSharedNoteView').then((m) => ({ default: m.StandaloneSharedNoteView }))
);
const StandaloneSharedResearchView = lazyWithRetry(() =>
  import('./components/StandaloneSharedResearchView').then((m) => ({
    default: m.StandaloneSharedResearchView,
  }))
);
const SafetyGuidelinesView = lazyWithRetry(() =>
  preloadSafetyGuidelines().then((m) => ({ default: m.SafetyGuidelinesView }))
);
const TopicDetail = lazyWithRetry(() =>
  preloadTopicDetail().then((m) => ({ default: m.TopicDetail }))
);
const AuthView = lazyWithRetry(() =>
  import('./components/AuthView').then((m) => ({ default: m.AuthView }))
);
const TopicComposerModal = lazyWithRetry(() =>
  import('./components/TopicComposerModal').then((m) => ({ default: m.TopicComposerModal }))
);
const MemberProfileModal = lazyWithRetry(() =>
  import('./components/MemberProfileModal').then((m) => ({ default: m.MemberProfileModal }))
);
import { sanitizeNoteQuizConfig, sanitizeNoteTitleAlign } from './utils/noteQuizEngine';
import {
  fetchUserBallotsForPolls,
  isPollEffectivelyOpen,
  isPollHiddenFromPublic,
  subscribePolls,
} from './services/pollService';
import {
  dismissPhoneNotifications,
  getNotificationPermission,
  isPhoneAlertsEnabled,
  sendPhoneNotification,
  updateAppBadgeCount,
} from './services/notificationService';
import {
  ParsedPushClickData,
  ParsedPushPayload,
  registerFcmDeviceToken,
  subscribeForegroundPushMessages,
  subscribeNotificationClicks,
  syncPushBadgeToServer,
  unregisterFcmDeviceToken,
} from './services/fcmService';
import {
  initChatAudioUnlock,
  playIncomingMessageSound,
  setConfiguredNotificationSound,
} from './utils/chatSound';
import { useMobileKeyboardState } from './utils/mobileKeyboard';

const CHAT_LAST_SEEN_KEY = 'malosha_chat_last_seen_ms_v2';
const NOTES_LAST_SEEN_KEY = 'malosha_notes_last_seen_ms_v2';
const READ_NOTE_IDS_KEY = 'malosha_read_note_ids_v2';
const BOARD_LAST_SEEN_KEY = 'malosha_board_last_seen_v2';
const READ_TOPIC_IDS_KEY = 'malosha_read_topic_ids_v2';
const VIDEO_LAST_SEEN_KEY = 'malosha_videos_last_seen_ms_v2';
const VOTES_LAST_SEEN_KEY = 'malosha_votes_last_seen_ms_v2';
const READ_POLL_IDS_KEY = 'malosha_read_poll_ids_v1';
const ADMIN_SIGNUP_LAST_SEEN_KEY = 'malosha_admin_signup_last_seen_v1';
const MPOLL_BG_THEME_KEY = 'malosha_mpoll_bg_theme_v1';
const DISMISSED_POP_SIGS_KEY = 'malosha_dismissed_pop_sigs_v2';
const NOTIFIED_EVENT_IDS_KEY = 'malosha_notified_event_ids_v1';
const OPTIMISTIC_READ_USER_NOTIF_IDS_KEY = 'malosha_read_user_notif_ids_v1';
const SEEN_BUSINESS_AD_IDS_KEY = 'malosha_seen_business_ads_v1';
const KIJIWENI_X_ACK_MS_KEY = 'malosha_kijiweni_x_ack_ms_v1';

function getStartOfTodayLocalMs(nowMs = Date.now()): number {
  const d = new Date(nowMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function scopedStorageKey(base: string, uid?: string | null): string {
  return `${base}:${uid || 'guest'}`;
}

function readStoredNumber(key: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = Number(window.localStorage.getItem(key) || 0);
    return Number.isFinite(saved) && saved > 0 ? saved : fallback;
  } catch {
    return fallback;
  }
}

function readStoredBoardLastSeen(key: string, fallbackCutoff: number): Record<PrimaryBoard, number> {
  const fallback: Record<PrimaryBoard, number> = {
    Kijiweni: fallbackCutoff,
    Fursa: fallbackCutoff,
    Makala: fallbackCutoff,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Record<PrimaryBoard, unknown>>;
    return {
      Kijiweni:
        typeof parsed.Kijiweni === 'number' && Number.isFinite(parsed.Kijiweni) && parsed.Kijiweni > 0
          ? parsed.Kijiweni
          : fallbackCutoff,
      Fursa:
        typeof parsed.Fursa === 'number' && Number.isFinite(parsed.Fursa) && parsed.Fursa > 0
          ? parsed.Fursa
          : fallbackCutoff,
      Makala:
        typeof parsed.Makala === 'number' && Number.isFinite(parsed.Makala) && parsed.Makala > 0
          ? parsed.Makala
          : fallbackCutoff,
    };
  } catch {
    return fallback;
  }
}

function readStoredStringSet(key: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

const MALOSHA_SESSION_CACHE_KEY = 'malosha_auth_session_v1';
const MALOSHA_PROFILE_CACHE_KEY = 'malosha_user_profile_cache_v1';

interface CachedAuthSession {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  cachedAt: number;
}

function readCachedAuthSession(): CachedAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MALOSHA_SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedAuthSession>;
    if (!parsed || typeof parsed.uid !== 'string' || !parsed.uid.trim()) return null;
    return {
      uid: parsed.uid,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : 'Mwanachama',
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
      cachedAt: typeof parsed.cachedAt === 'number' ? parsed.cachedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeCachedAuthSession(u: User): CachedAuthSession {
  const payload: CachedAuthSession = {
    uid: u.uid,
    email: u.email || '',
    displayName: u.displayName || 'Mwanachama',
    photoURL: u.photoURL || '',
    cachedAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MALOSHA_SESSION_CACHE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }
  return payload;
}

function clearCachedAuthSession() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MALOSHA_SESSION_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function readCachedUserProfile(uid?: string | null): UserProfile | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${MALOSHA_PROFILE_CACHE_KEY}:${uid}`);
    if (!raw) return null;
    const d = JSON.parse(raw) as Partial<UserProfile>;
    if (!d || typeof d.uid !== 'string' || d.uid !== uid) return null;
    return {
      uid: d.uid,
      displayName: String(d.displayName || 'Mwanachama'),
      username: typeof d.username === 'string' ? d.username : undefined,
      nameChangedAtMs: typeof d.nameChangedAtMs === 'number' ? d.nameChangedAtMs : undefined,
      previousNames: Array.isArray(d.previousNames) ? d.previousNames : undefined,
      photoURL: String(d.photoURL || ''),
      bio: String(d.bio || ''),
      role: (d.role as UserProfile['role']) || 'member',
      verificationBadge: normalizeVerificationBadge(d.verificationBadge),
      accountStatus: normalizeAccountStatus(d.accountStatus),
      suspendedReason: typeof d.suspendedReason === 'string' ? d.suspendedReason : '',
      suspendedRuleNumber: Number(d.suspendedRuleNumber || 0),
      bannedReason: typeof d.bannedReason === 'string' ? d.bannedReason : '',
      topicsCount: Number(d.topicsCount || 0),
      repliesCount: Number(d.repliesCount || 0),
      followersCount: Number(d.followersCount || 0),
      profileDetailsPublic: Boolean(d.profileDetailsPublic),
      enabledModules: sanitizeEnabledModules(d.enabledModules) || undefined,
      createdAt: null,
      updatedAt: null,
    };
  } catch {
    return null;
  }
}

function writeCachedUserProfile(profile: UserProfile) {
  if (typeof window === 'undefined' || !profile?.uid) return;
  try {
    const serializable = {
      uid: profile.uid,
      displayName: profile.displayName,
      username: profile.username || '',
      nameChangedAtMs: profile.nameChangedAtMs || 0,
      previousNames: profile.previousNames || [],
      photoURL: profile.photoURL,
      bio: profile.bio,
      role: profile.role,
      verificationBadge: profile.verificationBadge,
      accountStatus: profile.accountStatus,
      suspendedReason: profile.suspendedReason,
      suspendedRuleNumber: profile.suspendedRuleNumber,
      bannedReason: profile.bannedReason || '',
      topicsCount: profile.topicsCount,
      repliesCount: profile.repliesCount,
      followersCount: profile.followersCount,
      profileDetailsPublic: profile.profileDetailsPublic,
      ...(Array.isArray(profile.enabledModules) && profile.enabledModules.length > 0
        ? { enabledModules: profile.enabledModules }
        : {}),
    };
    window.localStorage.setItem(
      `${MALOSHA_PROFILE_CACHE_KEY}:${profile.uid}`,
      JSON.stringify(serializable)
    );
  } catch {
    // Ignore storage errors
  }
}

function clearCachedUserProfile(uid?: string | null) {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(`${MALOSHA_PROFILE_CACHE_KEY}:${uid}`);
  } catch {
    // Ignore storage errors
  }
}

const MALOSHA_TOPICS_CACHE_KEY = 'malosha_topics_cache_v1';
const MALOSHA_RESUME_STATE_KEY = 'malosha_resume_state_v1';
const MALOSHA_HIDE_GOOGLE_CACHE_KEY = 'malosha_hide_google_signin_v1';
const RESUME_STATE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface CachedTopicRecord {
  id: string;
  title: string;
  body: string;
  category: Topic['category'];
  tags: string[];
  authorId: string;
  authorName: string;
  authorPhoto: string;
  status: Topic['status'];
  isPinned: boolean;
  repliesCount: number;
  upvotesCount: number;
  sharesCount: number;
  acceptedReplyId: string;
  company: string;
  location: string;
  jobType: string;
  deadline: string;
  applyInfo: string;
  coverImage: string;
  images: string[];
  bodyFontStyle: Topic['bodyFontStyle'];
  isAiNews?: boolean;
  newsCategory?: string;
  newsSource?: string;
  newsAuthor?: string;
  newsPublishedAtMs?: number;
  newsOriginalTitle?: string;
  newsOriginalBody?: string;
  aiCycleDayKey?: string;
  references?: TopicReference[];
  createdAtMs: number;
  updatedAtMs: number;
  lastActivityAtMs: number;
}

function readCachedTopics(): Topic[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MALOSHA_TOPICS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const nowMs = Date.now();
    return parsed
      .filter((item): item is Partial<CachedTopicRecord> => Boolean(item && typeof item.id === 'string'))
      .map(
        (d): Topic => ({
          id: String(d.id),
          title: String(d.title || ''),
          body: String(d.body || ''),
          category: (d.category as Topic['category']) || 'Kijiweni',
          tags: Array.isArray(d.tags) ? d.tags.map(String) : [],
          authorId: String(d.authorId || ''),
          authorName: String(d.authorName || 'Mwanachama'),
          authorPhoto: String(d.authorPhoto || ''),
          status: (d.status as Topic['status']) || 'open',
          isPinned: Boolean(d.isPinned),
          repliesCount: Number(d.repliesCount || 0),
          upvotesCount: Number(d.upvotesCount || 0),
          sharesCount: Number(d.sharesCount || 0),
          acceptedReplyId: String(d.acceptedReplyId || ''),
          company: String(d.company || ''),
          location: String(d.location || ''),
          jobType: String(d.jobType || ''),
          deadline: String(d.deadline || ''),
          applyInfo: String(d.applyInfo || ''),
          coverImage: String(d.coverImage || ''),
          images: Array.isArray(d.images) ? d.images.map(String).filter(Boolean) : [],
          bodyFontStyle: normalizeKijiweniFontStyle(d.bodyFontStyle),
          isAiNews: Boolean(d.isAiNews),
          newsCategory: typeof d.newsCategory === 'string' ? d.newsCategory : '',
          newsSource: typeof d.newsSource === 'string' ? d.newsSource : '',
          newsAuthor: typeof d.newsAuthor === 'string' ? d.newsAuthor : '',
          newsPublishedAtMs: Number.isFinite(Number(d.newsPublishedAtMs))
            ? Number(d.newsPublishedAtMs)
            : undefined,
          newsOriginalTitle: typeof d.newsOriginalTitle === 'string' ? d.newsOriginalTitle : '',
          newsOriginalBody: typeof d.newsOriginalBody === 'string' ? d.newsOriginalBody : '',
          aiCycleDayKey: typeof d.aiCycleDayKey === 'string' ? d.aiCycleDayKey : '',
          references: Array.isArray(d.references) ? d.references : [],
          createdAt: d.createdAtMs ? Timestamp.fromMillis(Number(d.createdAtMs)) : null,
          updatedAt: d.updatedAtMs ? Timestamp.fromMillis(Number(d.updatedAtMs)) : null,
          lastActivityAt: d.lastActivityAtMs ? Timestamp.fromMillis(Number(d.lastActivityAtMs)) : null,
        })
      )
      .filter((topic) => !isTopicExpiredAtMidnight30(topic, nowMs));
  } catch {
    return [];
  }
}

function writeCachedTopics(topics: Topic[]): void {
  if (typeof window === 'undefined') return;
  const nowMs = Date.now();
  const publicList = topics.filter(
    (t) => (t.status === 'open' || t.status === 'locked') && !isTopicExpiredAtMidnight30(t, nowMs)
  );
  const kijiweniItems = publicList
    .filter((t) => normalizeBoardCategory(t.category) === 'Kijiweni')
    .slice(0, 650);
  const makalaItems = publicList
    .filter((t) => normalizeBoardCategory(t.category) === 'Makala')
    .slice(0, 20);
  const fursaItems = publicList
    .filter((t) => normalizeBoardCategory(t.category) === 'Fursa')
    .slice(0, 15);

  const combinedMap = new Map<string, Topic>();
  [...kijiweniItems, ...makalaItems, ...fursaItems].forEach((t) => {
    combinedMap.set(t.id, t);
  });

  const toCachedRecord = (t: Topic, compactBody = false): CachedTopicRecord => ({
    id: t.id,
    title: t.title || '',
    body: compactBody && typeof t.body === 'string' ? t.body.slice(0, 1200) : t.body || '',
    category: t.category,
    tags: Array.isArray(t.tags) ? t.tags : [],
    authorId: t.authorId || '',
    authorName: t.authorName || 'Mwanachama',
    authorPhoto: t.authorPhoto || '',
    status: t.status,
    isPinned: Boolean(t.isPinned),
    repliesCount: Number(t.repliesCount || 0),
    upvotesCount: Number(t.upvotesCount || 0),
    sharesCount: Number(t.sharesCount || 0),
    acceptedReplyId: t.acceptedReplyId || '',
    company: t.company || '',
    location: t.location || '',
    jobType: t.jobType || '',
    deadline: t.deadline || '',
    applyInfo: t.applyInfo || '',
    coverImage: t.coverImage || '',
    images: Array.isArray(t.images) ? t.images : [],
    bodyFontStyle: normalizeKijiweniFontStyle(t.bodyFontStyle),
    isAiNews: Boolean(t.isAiNews),
    newsCategory: t.newsCategory || '',
    newsSource: t.newsSource || '',
    newsAuthor: t.newsAuthor || '',
    newsPublishedAtMs: t.newsPublishedAtMs,
    newsOriginalTitle: t.newsOriginalTitle || '',
    newsOriginalBody: compactBody ? (t.newsOriginalBody || '').slice(0, 1000) : t.newsOriginalBody || '',
    aiCycleDayKey: t.aiCycleDayKey || '',
    references: Array.isArray(t.references) ? t.references : [],
    createdAtMs: t.createdAt ? t.createdAt.toMillis() : 0,
    updatedAtMs: t.updatedAt ? t.updatedAt.toMillis() : 0,
    lastActivityAtMs: t.lastActivityAt ? t.lastActivityAt.toMillis() : 0,
  });

  const ordered = Array.from(combinedMap.values());
  try {
    window.localStorage.setItem(
      MALOSHA_TOPICS_CACHE_KEY,
      JSON.stringify(ordered.map((t) => toCachedRecord(t, false)))
    );
  } catch {
    try {
      window.localStorage.setItem(
        MALOSHA_TOPICS_CACHE_KEY,
        JSON.stringify(ordered.slice(0, 250).map((t) => toCachedRecord(t, true)))
      );
    } catch {
      // Ignore storage quota errors
    }
  }
}

const VOTED_TOPIC_IDS_CACHE_PREFIX = 'malosha_voted_topic_ids_v1:';
const VOTED_CHECK_TS_CACHE_PREFIX = 'malosha_voted_check_ts_v1:';
const VOTED_CHECK_TTL_MS = 6 * 60 * 60 * 1000;
const ADMIN_DOC_CACHE_PREFIX = 'malosha_admin_doc_cache_v1:';
const ADMIN_DOC_CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const ADMIN_SIGNUPS_CACHE_PREFIX = 'malosha_admin_recent_signups_v1:';
const ADMIN_SIGNUPS_CACHE_TTL_MS = 15 * 60 * 1000;

function readCachedVotedTopicIds(uid?: string | null): Set<string> {
  if (!uid || typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(`${VOTED_TOPIC_IDS_CACHE_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function writeCachedVotedTopicIds(uid: string, ids: Set<string>): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${VOTED_TOPIC_IDS_CACHE_PREFIX}${uid}`,
      JSON.stringify(Array.from(ids).slice(-250))
    );
  } catch {
    // ignore storage quota errors
  }
}

function readCachedVoteCheckMap(uid?: string | null): Record<string, number> {
  if (!uid || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${VOTED_CHECK_TS_CACHE_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const valid: Record<string, number> = {};
    for (const [id, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && now - ts < VOTED_CHECK_TTL_MS) {
        valid[id] = ts;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function writeCachedVoteCheckMap(uid: string, map: Record<string, number>): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 200);
    window.localStorage.setItem(
      `${VOTED_CHECK_TS_CACHE_PREFIX}${uid}`,
      JSON.stringify(Object.fromEntries(entries))
    );
  } catch {
    // ignore storage quota errors
  }
}

function readCachedAdminDocFlag(uid: string): boolean | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${ADMIN_DOC_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; isAdmin: boolean };
    if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts >= ADMIN_DOC_CACHE_TTL_MS) {
      return null;
    }
    return Boolean(parsed.isAdmin);
  } catch {
    return null;
  }
}

function writeCachedAdminDocFlag(uid: string, isAdmin: boolean): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${ADMIN_DOC_CACHE_PREFIX}${uid}`,
      JSON.stringify({ ts: Date.now(), isAdmin: Boolean(isAdmin) })
    );
  } catch {
    // ignore storage quota errors
  }
}

function readCachedAdminRecentSignups(uid: string): UserProfile[] | null {
  if (!uid || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${ADMIN_SIGNUPS_CACHE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { ts: number; items: Array<Record<string, unknown>> };
    if (!parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts >= ADMIN_SIGNUPS_CACHE_TTL_MS) {
      return null;
    }
    if (!Array.isArray(parsed.items)) return null;
    return parsed.items.map((item) => ({
      uid: String(item.uid || ''),
      displayName: String(item.displayName || 'Mwanachama'),
      photoURL: String(item.photoURL || ''),
      bio: String(item.bio || ''),
      role: item.role === 'moderator' ? 'moderator' : 'member',
      verificationBadge: normalizeVerificationBadge(item.verificationBadge),
      accountStatus: normalizeAccountStatus(item.accountStatus),
      suspendedReason: typeof item.suspendedReason === 'string' ? item.suspendedReason : '',
      suspendedRuleNumber: Number(item.suspendedRuleNumber || 0),
      topicsCount: Number(item.topicsCount || 0),
      repliesCount: Number(item.repliesCount || 0),
      followersCount: Number(item.followersCount || 0),
      createdAt: typeof item.createdAtMs === 'number' && item.createdAtMs > 0 ? Timestamp.fromMillis(item.createdAtMs) : null,
      updatedAt: typeof item.updatedAtMs === 'number' && item.updatedAtMs > 0 ? Timestamp.fromMillis(item.updatedAtMs) : null,
    }));
  } catch {
    return null;
  }
}

function writeCachedAdminRecentSignups(uid: string, list: UserProfile[]): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    const serializable = list.map((u) => ({
      ...u,
      createdAtMs: u.createdAt ? u.createdAt.toMillis() : 0,
      updatedAtMs: u.updatedAt ? u.updatedAt.toMillis() : 0,
      createdAt: undefined,
      updatedAt: undefined,
    }));
    window.localStorage.setItem(
      `${ADMIN_SIGNUPS_CACHE_PREFIX}${uid}`,
      JSON.stringify({ ts: Date.now(), items: serializable })
    );
  } catch {
    // ignore storage quota errors
  }
}

interface ResumeAppState {
  uid: string;
  activeTab: NavTab;
  selectedCategory: TopicCategory | 'all';
  selectedTopicId: string | null;
  mchartSubTab: MchartSubTab;
  activeDirectChatId: string | null;
  selectedPollId: string | null;
  scrollY: number;
  savedAt: number;
}

function hasExplicitDeepLinkInUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  if (
    params.has('tab') ||
    params.has('mada') ||
    params.has('m') ||
    params.has('n') ||
    params.has('p') ||
    params.has('poll') ||
    params.has('v') ||
    params.has('chat') ||
    params.has('g') ||
    params.get('join') === 'group' ||
    params.has('unlock_platform')
  ) {
    return true;
  }
  return (
    /^\/p\/[a-zA-Z0-9_-]+\/?$/.test(window.location.pathname) ||
    /^\/m\/[a-zA-Z0-9_-]+\/?$/.test(window.location.pathname) ||
    /^\/n\/[a-zA-Z0-9_-]+\/?$/.test(window.location.pathname) ||
    /^\/g\/[^/]+\/?$/.test(window.location.pathname)
  );
}

function readResumeAppState(uid: string | null): ResumeAppState | null {
  if (typeof window === 'undefined' || !uid || hasExplicitDeepLinkInUrl()) return null;
  try {
    const raw = window.localStorage.getItem(MALOSHA_RESUME_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ResumeAppState>;
    if (!parsed || parsed.uid !== uid) return null;
    if (
      typeof parsed.savedAt !== 'number' ||
      Date.now() - parsed.savedAt > RESUME_STATE_MAX_AGE_MS
    ) {
      return null;
    }
    const validTab: NavTab =
      parsed.activeTab === 'kijiweni' ||
      parsed.activeTab === 'video' ||
      parsed.activeTab === 'fursa' ||
      parsed.activeTab === 'makala' ||
      parsed.activeTab === 'chat' ||
      parsed.activeTab === 'votes' ||
      parsed.activeTab === 'ai' ||
      parsed.activeTab === 'safety' ||
      parsed.activeTab === 'all'
        ? parsed.activeTab
        : 'kijiweni';
    return {
      uid,
      activeTab: validTab,
      selectedCategory: (parsed.selectedCategory as TopicCategory | 'all') || 'Kijiweni',
      selectedTopicId: typeof parsed.selectedTopicId === 'string' && parsed.selectedTopicId ? parsed.selectedTopicId : null,
      mchartSubTab:
        parsed.mchartSubTab === 'messages' ||
        parsed.mchartSubTab === 'direct' ||
        parsed.mchartSubTab === 'notes' ||
        parsed.mchartSubTab === 'diary'
          ? parsed.mchartSubTab
          : 'direct',
      activeDirectChatId:
        typeof parsed.activeDirectChatId === 'string' && parsed.activeDirectChatId
          ? parsed.activeDirectChatId
          : null,
      selectedPollId:
        typeof parsed.selectedPollId === 'string' && parsed.selectedPollId
          ? parsed.selectedPollId
          : null,
      scrollY: typeof parsed.scrollY === 'number' && Number.isFinite(parsed.scrollY) ? Math.max(0, parsed.scrollY) : 0,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

function clearResumeAppState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MALOSHA_RESUME_STATE_KEY);
  } catch {
    // Ignore storage errors
  }
}

type NavOverlayType = 'composer' | 'profile' | 'share' | 'report' | 'confirm' | 'install' | null;

interface NavHistorySnapshot {
  __maloshaNav: true;
  activeTab: NavTab;
  selectedCategory: TopicCategory | 'all';
  selectedTopicId: string | null;
  mchartSubTab: MchartSubTab;
  activeDirectChatId: string | null;
  selectedPollId: string | null;
  overlay: NavOverlayType;
}

function serializeNavSnapshotKey(s: NavHistorySnapshot): string {
  return [
    s.activeTab,
    s.selectedCategory,
    s.selectedTopicId || '',
    s.mchartSubTab,
    s.activeDirectChatId || '',
    s.selectedPollId || '',
    s.overlay || '',
  ].join('|');
}

const ROOT_HOME_SNAPSHOT: NavHistorySnapshot = {
  __maloshaNav: true,
  activeTab: 'kijiweni',
  selectedCategory: 'Kijiweni',
  selectedTopicId: null,
  mchartSubTab: 'direct',
  activeDirectChatId: null,
  selectedPollId: null,
  overlay: null,
};

function mapTopicSnapshotDoc(d: { id: string; data: () => Record<string, unknown> }): Topic {
  const data = d.data();
  return {
    id: d.id,
    title: String(data.title || ''),
    body: String(data.body || ''),
    category: data.category as Topic['category'],
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    authorId: String(data.authorId || ''),
    authorName: String(data.authorName || 'Mwanachama'),
    authorPhoto: String(data.authorPhoto || ''),
    status: (data.status as Topic['status']) || 'open',
    isPinned: Boolean(data.isPinned),
    repliesCount: Number(data.repliesCount || 0),
    upvotesCount: Number(data.upvotesCount || 0),
    sharesCount: Number(data.sharesCount || 0),
    viewsCount: Number(data.viewsCount || 0),
    acceptedReplyId: String(data.acceptedReplyId || ''),
    company: String(data.company || ''),
    location: String(data.location || ''),
    jobType: String(data.jobType || ''),
    deadline: String(data.deadline || ''),
    applyInfo: String(data.applyInfo || ''),
    coverImage: String(data.coverImage || ''),
    images: Array.isArray(data.images) ? data.images.map(String).filter(Boolean) : [],
    bodyFontStyle: normalizeKijiweniFontStyle(data.bodyFontStyle),
    isAiNews: Boolean(data.isAiNews),
    newsCategory: typeof data.newsCategory === 'string' ? data.newsCategory : '',
    newsSource: typeof data.newsSource === 'string' ? data.newsSource : '',
    newsAuthor: typeof data.newsAuthor === 'string' ? data.newsAuthor : '',
    newsPublishedAtMs: Number.isFinite(Number(data.newsPublishedAtMs))
      ? Number(data.newsPublishedAtMs)
      : undefined,
    newsOriginalTitle: typeof data.newsOriginalTitle === 'string' ? data.newsOriginalTitle : '',
    newsOriginalBody: typeof data.newsOriginalBody === 'string' ? data.newsOriginalBody : '',
    aiCycleDayKey: typeof data.aiCycleDayKey === 'string' ? data.aiCycleDayKey : '',
    references: Array.isArray(data.references)
      ? data.references
          .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
          .map((r): TopicReference => ({
            label: String(r.label || r.title || ''),
            url: String(r.url || ''),
          }))
          .filter((r) => Boolean(r.label && r.url))
      : [],
    createdAt: (data.createdAt as Topic['createdAt']) || null,
    updatedAt: (data.updatedAt as Topic['updatedAt']) || null,
    lastActivityAt: ((data.lastActivityAt || data.createdAt) as Topic['lastActivityAt']) || null,
  };
}

function ForumShell() {
  const { lang, setLang, tr } = useLanguage();
  const { setLocalUserIdentity } = useUserBadges();
  const [cachedSession, setCachedSession] = useState<CachedAuthSession | null>(() =>
    readCachedAuthSession()
  );
  const initialHydratedUid = cachedSession?.uid || null;
  const [storageHydratedForUid, setStorageHydratedForUid] = useState<string | null>(initialHydratedUid);
  const [authReady, setAuthReady] = useState(false);
  const authResolvedRef = useRef(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() =>
    readCachedUserProfile(readCachedAuthSession()?.uid)
  );
  const [userPhone, setUserPhone] = useState('');
  const [isAdminDoc, setIsAdminDoc] = useState(
    () => (readCachedAuthSession()?.email || '').toLowerCase() === ADMIN_EMAIL
  );
  const [authBusy] = useState(false);

  const initialCachedTopicsRef = useRef<Topic[] | null>(null);
  if (initialCachedTopicsRef.current === null) {
    initialCachedTopicsRef.current = readCachedTopics();
  }
  const initialResumeRef = useRef<ResumeAppState | null | undefined>(undefined);
  if (initialResumeRef.current === undefined) {
    initialResumeRef.current = readResumeAppState(initialHydratedUid);
  }

  const [baseTopics, setBaseTopics] = useState<Topic[]>(() => initialCachedTopicsRef.current || []);
  const [olderArchiveTopics, setOlderArchiveTopics] = useState<Topic[]>([]);
  const [popularArchiveTopics, setPopularArchiveTopics] = useState<Topic[]>([]);
  const [deletedTopicIds, setDeletedTopicIds] = useState<Set<string>>(() => new Set());
  const deletedTopicIdsRef = useRef<Set<string>>(new Set());
  deletedTopicIdsRef.current = deletedTopicIds;
  const [topicsPageTick, setTopicsPageTick] = useState(0);
  const [topicsRefreshTick, setTopicsRefreshTick] = useState(0);
  const topicsBoardCacheRef = useRef<{
    uid: string;
    ts: number;
    publicLoaded: boolean;
    publicPageRequested: number;
    publicExhausted: boolean;
    lastPublicDoc: QueryDocumentSnapshot<DocumentData> | null;
    publicTopics: Topic[];
    makalaLoaded: boolean;
    makalaTopics: Topic[];
    fursaLoaded: boolean;
    fursaTopics: Topic[];
    ownLoaded: boolean;
    ownTopics: Topic[];
    adminArchivedLoaded: boolean;
    adminArchivedMakala: Topic[];
  }>({
    uid: '',
    ts: 0,
    publicLoaded: false,
    publicPageRequested: 0,
    publicExhausted: false,
    lastPublicDoc: null,
    publicTopics: [],
    makalaLoaded: false,
    makalaTopics: [],
    fursaLoaded: false,
    fursaTopics: [],
    ownLoaded: false,
    ownTopics: [],
    adminArchivedLoaded: false,
    adminArchivedMakala: [],
  });
  const [hasMoreCloudTopics, setHasMoreCloudTopics] = useState(false);
  const [loadingMoreCloudTopics, setLoadingMoreCloudTopics] = useState(false);
  const [firestoreQuotaExceeded, setFirestoreQuotaExceeded] = useState(() =>
    isFirestoreQuotaCooldownActive()
  );
  const [quotaBannerDismissed, setQuotaBannerDismissed] = useState(false);
  useEffect(() => subscribeFirestoreQuotaStatus(setFirestoreQuotaExceeded), []);
  const checkedVideoLikeKeysRef = useRef<Set<string>>(new Set());
  const checkedPollBallotKeysRef = useRef<Set<string>>(new Set());
  const [loadingTopics, setLoadingTopics] = useState(
    () => (initialCachedTopicsRef.current?.length || 0) === 0
  );
  const hasLoadedInitialTopicsRef = useRef((initialCachedTopicsRef.current?.length || 0) > 0);
  const [votedTopicIds, setVotedTopicIds] = useState<Set<string>>(() =>
    readCachedVotedTopicIds(initialHydratedUid)
  );
  const [videos, setVideos] = useState<VideoPost[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [likedVideoIds, setLikedVideoIds] = useState<Set<string>>(new Set());
  const [videosLastSeenMs, setVideosLastSeenMs] = useState<number>(() =>
    Math.max(
      getStartOfTodayLocalMs(),
      readStoredNumber(scopedStorageKey(VIDEO_LAST_SEEN_KEY, initialHydratedUid), getStartOfTodayLocalMs())
    )
  );
  const [votesLastSeenMs, setVotesLastSeenMs] = useState<number>(() =>
    Math.max(
      getStartOfTodayLocalMs(),
      readStoredNumber(scopedStorageKey(VOTES_LAST_SEEN_KEY, initialHydratedUid), getStartOfTodayLocalMs())
    )
  );
  const [readPollIds, setReadPollIds] = useState<Set<string>>(() =>
    readStoredStringSet(scopedStorageKey(READ_POLL_IDS_KEY, initialHydratedUid))
  );
  const [optimisticReadUserNotifIds, setOptimisticReadUserNotifIds] = useState<Set<string>>(() =>
    readStoredStringSet(scopedStorageKey(OPTIMISTIC_READ_USER_NOTIF_IDS_KEY, initialHydratedUid))
  );
  const [mpollBgTheme, setMpollBgTheme] = useState<'darkblue' | 'light'>(() => {
    if (typeof window === 'undefined') return 'darkblue';
    try {
      const saved = window.localStorage.getItem(MPOLL_BG_THEME_KEY);
      return saved === 'light' ? 'light' : 'darkblue';
    } catch {
      return 'darkblue';
    }
  });

  const handleToggleMpollBgTheme = useCallback(() => {
    setMpollBgTheme((prev) => {
      const next = prev === 'darkblue' ? 'light' : 'darkblue';
      try {
        window.localStorage.setItem(MPOLL_BG_THEME_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    initChatAudioUnlock();
  }, []);
  const [reports, setReports] = useState<Report[]>([]);
  const [userNotifications, setUserNotifications] = useState<UserNotification[]>([]);
  const initialSiteNavCacheRef = useRef<ReturnType<typeof readCachedSiteNavSettings> | null>(null);
  if (initialSiteNavCacheRef.current === null) {
    initialSiteNavCacheRef.current = readCachedSiteNavSettings();
  }
  const [ownerAllowedModules, setOwnerAllowedModules] = useState<AppModuleId[]>(
    () => initialSiteNavCacheRef.current?.settings.ownerAllowedModules || DEFAULT_OWNER_ALLOWED_MODULES
  );
  const [siteNavLoaded, setSiteNavLoaded] = useState<boolean>(() =>
    Boolean(initialSiteNavCacheRef.current?.hasCached)
  );
  const [profileModulesResolvedUid, setProfileModulesResolvedUid] = useState<string | null>(() => {
    if (!initialHydratedUid) return null;
    if (readCachedUserModules(initialHydratedUid) || readCachedUserProfile(initialHydratedUid)) {
      return initialHydratedUid;
    }
    return null;
  });
  const [hideVideoTabForUsers, setHideVideoTabForUsers] = useState(
    () => Boolean(initialSiteNavCacheRef.current?.settings.hideVideoTabForUsers)
  );
  const [hideMpollTabForUsers, setHideMpollTabForUsers] = useState(
    () => Boolean(initialSiteNavCacheRef.current?.settings.hideMpollTabForUsers)
  );
  const [hideGoogleSignInForUsers, setHideGoogleSignInForUsers] = useState<boolean>(() => {
    if (initialSiteNavCacheRef.current?.hasCached) {
      return Boolean(initialSiteNavCacheRef.current.settings.hideGoogleSignInForUsers);
    }
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(MALOSHA_HIDE_GOOGLE_CACHE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [notificationSoundSettings, setNotificationSoundSettings] =
    useState<NotificationSoundSettings>(() => ({
      ...DEFAULT_NOTIFICATION_SOUND_SETTINGS,
    }));
  const [headerTheme, setHeaderTheme] = useState<HeaderThemeSettings>(() => {
    if (typeof window === 'undefined') return { ...DEFAULT_HEADER_THEME_SETTINGS };
    try {
      const cached = window.localStorage.getItem('malosha_header_theme_cache_v1');
      if (cached) {
        return sanitizeHeaderThemeSettings(JSON.parse(cached));
      }
    } catch {
      // ignore storage read error
    }
    return { ...DEFAULT_HEADER_THEME_SETTINGS };
  });
  const [businessShowcaseSettings, setBusinessShowcaseSettings] =
    useState<BusinessShowcaseSettings>(() => readCachedBusinessShowcaseSettings());
  const [kijiweniAppearance, setKijiweniAppearance] = useState<KijiweniAppearanceSettings>(() =>
    readCachedKijiweniAppearance()
  );
  const [businessAds, setBusinessAds] = useState<BusinessAd[]>([]);
  const [seenBusinessAdIds, setSeenBusinessAdIds] = useState<Set<string>>(() =>
    readStoredStringSet(scopedStorageKey(SEEN_BUSINESS_AD_IDS_KEY, initialHydratedUid))
  );
  const suppressNextTopicsAlertRef = useRef(false);
  const [platformLock, setPlatformLock] = useState<PlatformLockSettings>(() => ({
    ...DEFAULT_PLATFORM_LOCK_SETTINGS,
  }));
  const [platformLockLoaded, setPlatformLockLoaded] = useState(false);
  const [pendingPlatformUnlockToken, setPendingPlatformUnlockToken] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const raw = new URLSearchParams(window.location.search).get('unlock_platform');
    return raw && raw.trim() ? raw.trim() : '';
  });
  const [unlockingPlatformBusy, setUnlockingPlatformBusy] = useState(false);
  const [retentionSettings, setRetentionSettings] = useState<ContentRetentionSettings>(() => ({
    ...DEFAULT_CONTENT_RETENTION_SETTINGS,
  }));
  const [retentionProgress, setRetentionProgress] = useState<{
    runningKijiweni: boolean;
    runningVideo: boolean;
    kijiweniDeleted: number;
    kijiweniTotal: number;
    videoDeleted: number;
    videoTotal: number;
    currentLabel: string;
  }>({
    runningKijiweni: false,
    runningVideo: false,
    kijiweniDeleted: 0,
    kijiweniTotal: 0,
    videoDeleted: 0,
    videoTotal: 0,
    currentLabel: '',
  });
  const [aiAutopilotSettings, setAiAutopilotSettings] = useState<AiAutopilotSettings>(() =>
    readCachedAiAutopilotSettings()
  );
  const [aiAccessSettings, setAiAccessSettings] = useState<AiAccessSettings>(DEFAULT_AI_ACCESS_SETTINGS);
  const [myAiAccessRequest, setMyAiAccessRequest] = useState<AiAccessRequest | null>(null);
  const [openAiAccessSignal, setOpenAiAccessSignal] = useState(0);
  const [aiAutopilotLoaded, setAiAutopilotLoaded] = useState(false);
  const [aiAutopilotRunningBoard, setAiAutopilotRunningBoard] = useState<'Kijiweni' | 'Makala' | null>(null);
  const [refreshingKijiweniNews, setRefreshingKijiweniNews] = useState(false);
  const lastKnownCycleDayRef = useRef<string>(getAiNewsCycleDayKey());
  const lastAiNewsNotifAtRef = useRef<number>(0);
  const initialCachedLiveNewsRef = useRef<AutopublishNewsItem[] | null>([]);
  const [liveNewsRawItems, setLiveNewsRawItems] = useState<AutopublishNewsItem[]>([]);
  const [loadingLiveNews, setLoadingLiveNews] = useState<boolean>(false);
  const [kijiweniLikesVersion, setKijiweniLikesVersion] = useState(0);
  const [liveNewsBannerCount, setLiveNewsBannerCount] = useState(0);
  const [xNewPostsBanner, setXNewPostsBanner] = useState<{
    count: number;
    topicIds: string[];
    avatars: Array<{ name: string; photo?: string }>;
    latestTopicId?: string;
    latestTimestampMs?: number;
  } | null>(null);
  const [focusedNewPostIds, setFocusedNewPostIds] = useState<string[]>([]);
  const [focusNewPostsSignal, setFocusNewPostsSignal] = useState(0);
  const liveNewsSeenIdsRef = useRef<Set<string>>(new Set());
  const liveNewsInitializedRef = useRef(false);
  const liveNewsSyncInFlightRef = useRef(false);
  const lastLiveNewsSyncAtRef = useRef(0);
  const liveNewsRawItemsCountRef = useRef(0);
  const firestoreAiNewsTodayCountRef = useRef(0);
  const initialKijiweniXSeededRef = useRef(false);
  const kijiweniXAckMsRef = useRef<number>(
    readStoredNumber(scopedStorageKey(KIJIWENI_X_ACK_MS_KEY, initialHydratedUid), 0)
  );

  const persistKijiweniXAckMs = useCallback((ms: number, uidOverride?: string | null) => {
    const cleanMs = Math.max(kijiweniXAckMsRef.current, ms || Date.now());
    kijiweniXAckMsRef.current = cleanMs;
    try {
      const uid = uidOverride !== undefined ? uidOverride : activeUidRef.current;
      window.localStorage.setItem(scopedStorageKey(KIJIWENI_X_ACK_MS_KEY, uid), String(cleanMs));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const pushXNewPostNotice = useCallback(
    (
      entries: Array<{ id?: string; authorName: string; authorPhoto?: string; timestampMs?: number }>
    ) => {
      if (!entries || entries.length === 0) return;
      const reg = readDeletedAiRegistry(activeUidRef.current);
      const validEntries = entries.filter((e) => !e.id || !reg.ids.has(e.id));
      if (validEntries.length === 0) return;

      setXNewPostsBanner((prev) => {
        const mergedAvatars: Array<{ name: string; photo?: string }> = [];
        const seenNames = new Set<string>();
        for (const item of validEntries) {
          const cleanName = (item.authorName || 'Kijiweni').trim();
          const key = cleanName.toLowerCase();
          if (seenNames.has(key)) continue;
          seenNames.add(key);
          mergedAvatars.push({ name: cleanName, photo: item.authorPhoto || '' });
          if (mergedAvatars.length >= 3) break;
        }
        if (mergedAvatars.length < 3 && prev?.avatars) {
          for (const oldAv of prev.avatars) {
            const key = oldAv.name.toLowerCase();
            if (seenNames.has(key)) continue;
            seenNames.add(key);
            mergedAvatars.push(oldAv);
            if (mergedAvatars.length >= 3) break;
          }
        }
        const mergedIdSet = new Set<string>();
        for (const item of validEntries) {
          if (item.id && !reg.ids.has(item.id)) mergedIdSet.add(item.id);
        }
        for (const oldId of prev?.topicIds || []) {
          if (oldId && !reg.ids.has(oldId)) mergedIdSet.add(oldId);
        }
        const mergedTopicIds = Array.from(mergedIdSet);
        const newestEntryTs = validEntries[0]?.timestampMs || 0;
        const prevTs = prev?.latestTimestampMs || 0;
        const nextCount =
          mergedTopicIds.length > 0
            ? mergedTopicIds.length
            : (prev?.count || 0) + validEntries.length;
        return {
          count: nextCount,
          topicIds: mergedTopicIds,
          avatars: mergedAvatars,
          latestTopicId: validEntries[0]?.id || mergedTopicIds[0] || prev?.latestTopicId,
          latestTimestampMs: Math.max(newestEntryTs, prevTs) || undefined,
        };
      });
    },
    []
  );

  const pruneTopicFromXBanner = useCallback((removedId: string) => {
    if (!removedId) return;
    setXNewPostsBanner((prev) => {
      if (!prev) return null;
      const nextIds = (prev.topicIds || []).filter((id) => id !== removedId);
      const nextCount = prev.topicIds?.length > 0 ? nextIds.length : Math.max(0, prev.count - 1);
      if (nextCount <= 0) return null;
      return {
        ...prev,
        count: nextCount,
        topicIds: nextIds,
        latestTopicId: prev.latestTopicId === removedId ? nextIds[0] : prev.latestTopicId,
      };
    });
    setLiveNewsBannerCount((prev) => Math.max(0, prev - 1));
    setFocusedNewPostIds((prev) => (prev.includes(removedId) ? prev.filter((id) => id !== removedId) : prev));
  }, []);
  const [liveNewsLikesSet, setLiveNewsLikesSet] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = window.localStorage.getItem('malosha_live_news_likes_v1');
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set();
    } catch {
      return new Set();
    }
  });
  const [liveNewsSharesMap, setLiveNewsSharesMap] = useState<Record<string, number>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem('malosha_live_news_shares_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  });
  const [liveNewsRepliesMap, setLiveNewsRepliesMap] = useState<Record<string, number>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = window.localStorage.getItem('malosha_live_news_replies_v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  });
  const aiAutopilotInFlightRef = useRef(false);
  const [adminRecentSignups, setAdminRecentSignups] = useState<UserProfile[]>([]);
  const [adminSignupLastSeenMs, setAdminSignupLastSeenMs] = useState<number>(() => {
    const fallback = getStartOfTodayLocalMs();
    if (typeof window === 'undefined') return fallback;
    try {
      const saved = Number(window.localStorage.getItem(ADMIN_SIGNUP_LAST_SEEN_KEY) || 0);
      return Number.isFinite(saved) && saved > 0 ? Math.max(fallback, saved) : fallback;
    } catch {
      return fallback;
    }
  });
  const [openAdminMembersSignal, setOpenAdminMembersSignal] = useState(0);
  const [openPosterStudioSignal, setOpenPosterStudioSignal] = useState(0);
  const [reportsRequested, setReportsRequested] = useState(false);
  const [memberDirectoryRequested, setMemberDirectoryRequested] = useState(false);
  const [hiddenAiTopicIds, setHiddenAiTopicIds] = useState<Set<string>>(() =>
    readHiddenAiTopicIds(initialHydratedUid)
  );
  const [deletedAiRevision, setDeletedAiRevision] = useState(0);
  const [totalUsersCount, setTotalUsersCount] = useState<number | null>(null);
  const [loadingUsersCount, setLoadingUsersCount] = useState(false);

  const initialCachedChatMsgs = useMemo(
    () => readCachedChatMessages(initialHydratedUid),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [rawChatMessages, setRawChatMessages] = useState<ChatMessage[]>(initialCachedChatMsgs);
  const [loadingChat, setLoadingChat] = useState(() => initialCachedChatMsgs.length === 0);
  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const todayStartMs = useMemo(() => getStartOfTodayLocalMs(nowTickMs), [nowTickMs]);
  const [mchartGroupSettings, setMchartGroupSettings] = useState<MchartGroupSettings>(() => ({
    ...DEFAULT_MCHART_GROUP_SETTINGS,
  }));
  const [groupReadCursors, setGroupReadCursors] = useState<MchartGroupReadCursor[]>([]);
  const [pendingGroupInviteCode, setPendingGroupInviteCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const gParam = params.get('g')?.trim();
    if (gParam) return gParam;
    const pathMatch = window.location.pathname.match(/^\/g\/([^/]+)\/?$/);
    if (pathMatch && pathMatch[1]) return decodeURIComponent(pathMatch[1]).trim();
    if (params.get('join') === 'group') return 'malosha';
    return null;
  });
  const [pendingGroupInvite, setPendingGroupInvite] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return (
      /^\/g\/[^/]+\/?$/.test(window.location.pathname) ||
      params.has('g') ||
      params.get('join') === 'group'
    );
  });
  const [pendingChatUsername, setPendingChatUsername] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('u')?.trim();
    if (raw) return raw.replace(/^@+/, '').toLowerCase();
    const pathMatch = window.location.pathname.match(/^\/u\/([a-zA-Z0-9_]{3,24})\/?$/);
    if (pathMatch && pathMatch[1]) return pathMatch[1].toLowerCase();
    return null;
  });
  const [activeCustomGroupId, setActiveCustomGroupId] = useState<string | null>(null);
  const autoPromptedUsernameAuthRef = useRef(false);
  const [lastSeenChatMs, setLastSeenChatMs] = useState<number>(() =>
    Math.max(
      getStartOfTodayLocalMs(),
      readStoredNumber(scopedStorageKey(CHAT_LAST_SEEN_KEY, initialHydratedUid), getStartOfTodayLocalMs())
    )
  );

  const [boardLastSeen, setBoardLastSeen] = useState<Record<PrimaryBoard, number>>(() => {
    const todayStart = getStartOfTodayLocalMs();
    const raw = readStoredBoardLastSeen(
      scopedStorageKey(BOARD_LAST_SEEN_KEY, initialHydratedUid),
      todayStart
    );
    return {
      Kijiweni: Math.max(todayStart, raw.Kijiweni),
      Fursa: Math.max(todayStart, raw.Fursa),
      Makala: Math.max(todayStart, raw.Makala),
    };
  });

  const [readTopicIds, setReadTopicIds] = useState<Set<string>>(() =>
    readStoredStringSet(scopedStorageKey(READ_TOPIC_IDS_KEY, initialHydratedUid))
  );

  const initialCachedNotes = useMemo(
    () => readCachedMchartNotes(initialHydratedUid),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const initialCachedStatuses = useMemo(
    () => readCachedMchartStatuses(initialHydratedUid),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const initialCachedPolls = useMemo(() => readCachedPolls(), []);
  const [mchartNotes, setMchartNotes] = useState<MchartNote[]>(initialCachedNotes);
  const [loadingNotes, setLoadingNotes] = useState(() => initialCachedNotes.length === 0);
  const [directChats, setDirectChats] = useState<DirectChatThread[]>(() =>
    readCachedDirectChats(initialHydratedUid)
  );
  const [memberDirectoryList, setMemberDirectoryList] = useState<MemberDirectoryCandidate[]>(() =>
    readCachedMemberDirectory(initialHydratedUid)
  );
  const [activeDirectChatId, setActiveDirectChatId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('chat');
    if (raw && raw.trim()) return raw.trim();
    return initialResumeRef.current?.activeDirectChatId || null;
  });
  const [mchartStatuses, setMchartStatuses] = useState<MchartStatus[]>(initialCachedStatuses);
  const [loadingStatuses, setLoadingStatuses] = useState(() => initialCachedStatuses.length === 0);
  const [sharedKijiweniPayload, setSharedKijiweniPayload] =
    useState<SharedMediaPayload | null>(null);

  const [lastSeenNotesMs, setLastSeenNotesMs] = useState<number>(() =>
    Math.max(
      getStartOfTodayLocalMs(),
      readStoredNumber(scopedStorageKey(NOTES_LAST_SEEN_KEY, initialHydratedUid), getStartOfTodayLocalMs())
    )
  );
  const [readNoteIds, setReadNoteIds] = useState<Set<string>>(() =>
    readStoredStringSet(scopedStorageKey(READ_NOTE_IDS_KEY, initialHydratedUid))
  );

  const [polls, setPolls] = useState<Poll[]>(initialCachedPolls);
  const [loadingPolls, setLoadingPolls] = useState(() => initialCachedPolls.length === 0);
  const [userPollBallots, setUserPollBallots] = useState<Record<string, PollBallot>>(() =>
    readCachedUserBallots(initialHydratedUid)
  );
  const [selectedPollId, setSelectedPollId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const shortParam = params.get('p') || params.get('poll');
    if (shortParam && shortParam.trim()) return shortParam.trim();
    const pathMatch = window.location.pathname.match(/^\/p\/([a-zA-Z0-9_-]+)\/?$/);
    if (pathMatch) return pathMatch[1];
    return initialResumeRef.current?.selectedPollId || null;
  });

  const [activeTab, setActiveTab] = useState<NavTab>(() => {
    if (typeof window === 'undefined') return 'kijiweni';
    const initialIsEmailAdmin =
      (cachedSession?.email || '').toLowerCase() === ADMIN_EMAIL;
    const initialOwnerAllowed =
      initialSiteNavCacheRef.current?.settings.ownerAllowedModules ||
      DEFAULT_OWNER_ALLOWED_MODULES;
    const initialHideVideo =
      Boolean(initialSiteNavCacheRef.current?.settings.hideVideoTabForUsers) &&
      !initialIsEmailAdmin;
    const initialUserMods = initialHydratedUid
      ? resolveActiveEnabledModules(
          readCachedUserProfile(initialHydratedUid),
          initialHydratedUid,
          initialOwnerAllowed,
          { isAdmin: initialIsEmailAdmin }
        )
      : null;
    const clampCandidate = (candidate: NavTab): NavTab => {
      if (candidate === 'safety' || candidate === 'auth') return candidate;
      if (
        isNavTabAllowedForModules(candidate, initialUserMods, {
          hideVideo: initialHideVideo,
          hideMpoll: false,
          ownerAllowedModules: initialOwnerAllowed,
          isAdmin: initialIsEmailAdmin,
        })
      ) {
        return candidate;
      }
      return resolveFirstEnabledTab(initialUserMods, {
        hideVideo: initialHideVideo,
        hideMpoll: false,
        ownerAllowedModules: initialOwnerAllowed,
        isAdmin: initialIsEmailAdmin,
      });
    };
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const isShortPollPath = /^\/p\/[a-zA-Z0-9_-]+\/?$/.test(window.location.pathname);
    const isShortMakalaPath = /^\/m\/[a-zA-Z0-9_-]+\/?$/.test(window.location.pathname);
    const isGroupInvite =
      /^\/g\/[^/]+\/?$/.test(window.location.pathname) ||
      params.has('g') ||
      params.get('join') === 'group';
    const isUsernameChatLink =
      /^\/u\/[a-zA-Z0-9_]{3,24}\/?$/.test(window.location.pathname) || params.has('u');
    if (
      tabParam === 'mchart' ||
      tabParam === 'chat' ||
      params.has('chat') ||
      isGroupInvite ||
      isUsernameChatLink
    ) {
      return clampCandidate('chat');
    }
    if (tabParam === 'video' || tabParam === 'videos' || params.has('v')) {
      return clampCandidate('video');
    }
    if (tabParam === 'fursa') return clampCandidate('fursa');
    if (tabParam === 'makala' || isShortMakalaPath || params.has('m')) {
      return clampCandidate('makala');
    }
    const isAiPath = /^\/(ai|m-ai|malosha-ai)\/?$/i.test(window.location.pathname);
    if (
      isAiPath ||
      tabParam === 'ai' ||
      tabParam === 'm-ai' ||
      tabParam === 'malosha-ai' ||
      tabParam === 'maloshaai'
    ) {
      return clampCandidate('ai');
    }
    if (tabParam === 'profile' || tabParam === 'safety') return 'safety';
    if (
      tabParam === 'mpoll' ||
      tabParam === 'kura' ||
      tabParam === 'votes' ||
      params.has('p') ||
      params.has('poll') ||
      isShortPollPath
    ) {
      return clampCandidate('votes');
    }
    if (initialResumeRef.current?.activeTab) {
      return clampCandidate(initialResumeRef.current.activeTab);
    }
    return clampCandidate('kijiweni');
  });
  const [initialVideoId, setInitialVideoId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const raw = new URLSearchParams(window.location.search).get('v');
    return raw && raw.trim() ? raw.trim() : null;
  });
  const [mchartSubTab, setMchartSubTab] = useState<MchartSubTab>(() => {
    if (typeof window === 'undefined') return 'direct';
    const viewParam = new URLSearchParams(window.location.search).get('view');
    if (viewParam === 'notes') return 'notes';
    if (viewParam === 'diary') return 'diary';
    if (viewParam === 'messages' || viewParam === 'group') return 'messages';
    return initialResumeRef.current?.mchartSubTab || 'direct';
  });
  const [isAppVisible, setIsAppVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const isAppVisibleRef = useRef<boolean>(isAppVisible);
  const totalAppUnreadCountRef = useRef<number>(0);
  const [standaloneSharedNoteId, setStandaloneSharedNoteId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const paramNote = params.get('n');
    if (paramNote && paramNote.trim()) return paramNote.trim();
    const noteMatch = window.location.pathname.match(/^\/n\/([a-zA-Z0-9_-]+)\/?$/);
    if (noteMatch) return noteMatch[1];
    return null;
  });
  const [standaloneResearchId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const paramResearch = params.get('research');
    if (paramResearch && /^[a-zA-Z0-9_-]{3,128}$/.test(paramResearch.trim())) {
      return paramResearch.trim();
    }
    const rMatch = window.location.pathname.match(/^\/r\/([a-zA-Z0-9_-]{3,128})\/?$/);
    if (rMatch) return rMatch[1];
    return null;
  });
  const [authPromptReason, setAuthPromptReason] = useState<AuthPromptReason | null>(null);
  const returnDestinationRef = useRef<{
    tab: NavTab;
    topicId: string | null;
    pollId: string | null;
    standaloneNoteId?: string | null;
  }>({
    tab: 'kijiweni',
    topicId: null,
    pollId: null,
    standaloneNoteId: null,
  });
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('mada') || params.get('m');
    if (raw && raw.trim()) return raw.trim();
    const makalaMatch = window.location.pathname.match(/^\/m\/([a-zA-Z0-9_-]+)\/?$/);
    if (makalaMatch) return makalaMatch[1];
    return initialResumeRef.current?.selectedTopicId || null;
  });
  const [selectedCategory, setSelectedCategory] = useState<TopicCategory | 'all'>(() => {
    if (typeof window === 'undefined') return 'Kijiweni';
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const isShortPollPath = /^\/p\/[a-zA-Z0-9_-]+\/?$/.test(window.location.pathname);
    const isShortMakalaPath = /^\/m\/[a-zA-Z0-9_-]+\/?$/.test(window.location.pathname);
    const isGroupInvite =
      /^\/g\/[^/]+\/?$/.test(window.location.pathname) ||
      params.has('g') ||
      params.get('join') === 'group';
    const isUsernameChatLink =
      /^\/u\/[a-zA-Z0-9_]{3,24}\/?$/.test(window.location.pathname) || params.has('u');
    if (tabParam === 'fursa') return 'Fursa';
    if (tabParam === 'makala' || isShortMakalaPath || params.has('m')) return 'Makala';
    if (
      tabParam === 'mchart' ||
      tabParam === 'chat' ||
      isGroupInvite ||
      isUsernameChatLink ||
      tabParam === 'video' ||
      tabParam === 'videos' ||
      tabParam === 'mpoll' ||
      tabParam === 'kura' ||
      tabParam === 'votes' ||
      params.has('p') ||
      params.has('poll') ||
      isShortPollPath
    ) {
      return 'all';
    }
    if (initialResumeRef.current?.selectedCategory) {
      return initialResumeRef.current.selectedCategory;
    }
    return 'Kijiweni';
  });
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [kijiweniEntryToken, setKijiweniEntryToken] = useState(0);
  const [makalaEntryToken, setMakalaEntryToken] = useState(0);
  const [resetKijiweniFilterSignal, setResetKijiweniFilterSignal] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingTopic, setEditingTopic] = useState<Topic | null>(null);
  const [inlineExpandRequest, setInlineExpandRequest] = useState(0);
  const [sharedTopicFallback, setSharedTopicFallback] = useState<Topic | null>(null);
  const [loadingSharedTopic, setLoadingSharedTopic] = useState(false);

  const [reportTarget, setReportTarget] = useState<{
    targetType: 'topic' | 'reply';
    targetId: string;
    topicId: string;
  } | null>(null);

  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    destructive: boolean;
    action: () => Promise<void>;
  } | null>(null);

  const [toast, setToast] = useState<{ id: number; kind: 'success' | 'error'; text: string } | null>(null);
  const dismissedPopSignaturesRef = useRef<Set<string>>(
    readStoredStringSet(scopedStorageKey(DISMISSED_POP_SIGS_KEY, initialHydratedUid))
  );
  const notifiedEventIdsRef = useRef<Set<string>>(
    readStoredStringSet(scopedStorageKey(NOTIFIED_EVENT_IDS_KEY, initialHydratedUid))
  );
  const seededPopSourcesRef = useRef<Set<string>>(new Set());

  const [profileModalTarget, setProfileModalTarget] = useState<{
    uid: string;
    displayName: string;
    photoURL?: string;
  } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [visibleTopicIds, setVisibleTopicIds] = useState<string[]>([]);
  const initialTopicsLoadedRef = useRef(false);
  const knownTopicIdsRef = useRef<Set<string>>(new Set());
  const initialPollsLoadedRef = useRef(false);
  const knownPollIdsRef = useRef<Set<string>>(new Set());
  const initialVideosLoadedRef = useRef(false);
  const knownVideoIdsRef = useRef<Set<string>>(new Set());
  const initialChatLoadedRef = useRef(false);
  const knownChatIdsRef = useRef<Set<string>>(new Set());
  const initialNotesLoadedRef = useRef(false);
  const knownNoteIdsRef = useRef<Set<string>>(new Set());
  const initialDmLoadedRef = useRef(false);
  const lastDmUpdateByThreadRef = useRef<
    Record<
      string,
      { msgMs: number; unread: number; lastSenderId: string; lastMessageText: string }
    >
  >({});
  const initialUserNotifsLoadedRef = useRef(false);
  const knownUserNotifIdsRef = useRef<Set<string>>(new Set());
  const activeTabRef = useRef<NavTab>(activeTab);
  const mchartSubTabRef = useRef<MchartSubTab>(mchartSubTab);
  const activeDirectChatIdRef = useRef<string | null>(activeDirectChatId);
  const selectedTopicIdRef = useRef<string | null>(selectedTopicId);
  const checkedVoteKeysRef = useRef<Set<string>>(new Set());
  const feedScrollYRef = useRef<number>(0);
  const retentionSettingsRef = useRef<ContentRetentionSettings>(retentionSettings);
  const isAdminRef = useRef(false);
  const kijiweniCleanupActiveRef = useRef(false);
  const videoCleanupActiveRef = useRef(false);
  const cleaningNotifIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    mchartSubTabRef.current = mchartSubTab;
  }, [mchartSubTab]);

  useEffect(() => {
    activeDirectChatIdRef.current = activeDirectChatId;
  }, [activeDirectChatId]);

  useEffect(() => {
    selectedTopicIdRef.current = selectedTopicId;
  }, [selectedTopicId]);

  useEffect(() => {
    retentionSettingsRef.current = retentionSettings;
  }, [retentionSettings]);

  const pwa = usePWAInstall();

  const showToast = useCallback((text: string, kind: 'success' | 'error' = 'success') => {
    setToast({ id: Date.now() + Math.random(), text, kind });
  }, []);

  const activeTabForAiToastRef = useRef<NavTab>(activeTab);
  useEffect(() => {
    activeTabForAiToastRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    return subscribeAiCompletion((event) => {
      if (activeTabForAiToastRef.current === 'ai') return;
      if (event.ok) {
        showToast('M-Ai imemaliza kujibu swali lako!');
      } else {
        showToast('M-Ai imekwama kidogo. Fungua M-Ai ujaribu tena.', 'error');
      }
    });
  }, [showToast]);

  const todayStartMsRef = useRef<number>(todayStartMs);
  todayStartMsRef.current = todayStartMs;
  const activeUidRef = useRef<string | null>(initialHydratedUid);
  const readNoteIdsRef = useRef<Set<string>>(readNoteIds);
  readNoteIdsRef.current = readNoteIds;
  const readTopicIdsRef = useRef<Set<string>>(readTopicIds);
  readTopicIdsRef.current = readTopicIds;
  const readPollIdsRef = useRef<Set<string>>(readPollIds);
  readPollIdsRef.current = readPollIds;
  const lastSeenNotesMsRef = useRef<number>(lastSeenNotesMs);
  lastSeenNotesMsRef.current = lastSeenNotesMs;
  const videosLastSeenMsRef = useRef<number>(videosLastSeenMs);
  videosLastSeenMsRef.current = videosLastSeenMs;
  const votesLastSeenMsRef = useRef<number>(votesLastSeenMs);
  votesLastSeenMsRef.current = votesLastSeenMs;
  const optimisticReadUserNotifIdsRef = useRef<Set<string>>(optimisticReadUserNotifIds);
  optimisticReadUserNotifIdsRef.current = optimisticReadUserNotifIds;
  const effectiveGroupReadMsRef = useRef<number>(lastSeenChatMs);
  const playedPopSignaturesRef = useRef<Set<string>>(new Set());

  const persistDismissedPopSig = useCallback((sig: string, uidOverride?: string | null) => {
    if (!sig) return;
    dismissedPopSignaturesRef.current.add(sig);
    try {
      const uid = uidOverride !== undefined ? uidOverride : activeUidRef.current;
      const arr = Array.from(dismissedPopSignaturesRef.current).slice(-300);
      window.localStorage.setItem(scopedStorageKey(DISMISSED_POP_SIGS_KEY, uid), JSON.stringify(arr));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const hasNotifiedEventId = useCallback((eventId: string): boolean => {
    return Boolean(eventId && notifiedEventIdsRef.current.has(eventId));
  }, []);

  const markNotifiedEventId = useCallback((eventId: string, uidOverride?: string | null) => {
    if (!eventId) return;
    notifiedEventIdsRef.current.add(eventId);
    try {
      const uid = uidOverride !== undefined ? uidOverride : activeUidRef.current;
      const arr = Array.from(notifiedEventIdsRef.current).slice(-400);
      window.localStorage.setItem(scopedStorageKey(NOTIFIED_EVENT_IDS_KEY, uid), JSON.stringify(arr));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const markUserNotifIdsReadOptimistic = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setOptimisticReadUserNotifIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      ids.forEach((id) => {
        if (id && !next.has(id)) {
          next.add(id);
          changed = true;
        }
      });
      if (!changed) return prev;
      try {
        const arr = Array.from(next).slice(-350);
        window.localStorage.setItem(
          scopedStorageKey(OPTIMISTIC_READ_USER_NOTIF_IDS_KEY, activeUidRef.current),
          JSON.stringify(arr)
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const upsertPopNotification = useCallback((_item: NotificationPopItem) => {
    // Pop notifications are intentionally disabled across the platform; sounds, bell alerts, and X-style Kijiweni banner remain active.
  }, []);

  const trRef = useRef(tr);
  trRef.current = tr;
  const upsertPopRef = useRef(upsertPopNotification);
  upsertPopRef.current = upsertPopNotification;
  const mchartGroupNameRef = useRef(mchartGroupSettings.groupName);
  mchartGroupNameRef.current = mchartGroupSettings.groupName;

  const removePopsWhere = useCallback((_predicate: (pop: NotificationPopItem) => boolean) => {}, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    // Safety fallback so slow networks or blocked IndexedDB never lock the app on loading forever
    const authSafetyTimer = window.setTimeout(() => {
      setAuthReady(true);
    }, 750);
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      window.clearTimeout(authSafetyTimer);
      authResolvedRef.current = true;
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        const nextCached = writeCachedAuthSession(currentUser);
        setCachedSession(nextCached);
        if (readCachedUserModules(currentUser.uid) || readCachedUserProfile(currentUser.uid)) {
          setProfileModulesResolvedUid(currentUser.uid);
        }
        if (activeTabRef.current === 'auth') {
          const dest = returnDestinationRef.current;
          const isEmailAdmin = (currentUser.email || '').toLowerCase() === ADMIN_EMAIL;
          const latestNav = readCachedSiteNavSettings().settings;
          const uidModules = resolveActiveEnabledModules(
            readCachedUserProfile(currentUser.uid),
            currentUser.uid,
            latestNav.ownerAllowedModules,
            { isAdmin: isEmailAdmin }
          );
          const hideVidNow = latestNav.hideVideoTabForUsers && !isEmailAdmin;
          const fallbackAllowed = resolveFirstEnabledTab(uidModules, {
            hideVideo: hideVidNow,
            hideMpoll: false,
            isSuspended: false,
            ownerAllowedModules: latestNav.ownerAllowedModules,
            isAdmin: isEmailAdmin,
          });
          setAuthPromptReason(null);
          if (
            dest.standaloneNoteId &&
            isNavTabAllowedForModules('chat', uidModules, {
              ownerAllowedModules: latestNav.ownerAllowedModules,
              isAdmin: isEmailAdmin,
            })
          ) {
            setStandaloneSharedNoteId(dest.standaloneNoteId);
            setActiveTab('chat');
            setSelectedCategory('all');
            setSelectedTopicId(null);
          } else if (dest.topicId) {
            const candidate = dest.tab === 'auth' || dest.tab === 'all' ? 'kijiweni' : dest.tab;
            const allowed = isNavTabAllowedForModules(candidate, uidModules, {
              hideVideo: hideVidNow,
              hideMpoll: false,
              ownerAllowedModules: latestNav.ownerAllowedModules,
              isAdmin: isEmailAdmin,
            });
            const nextTab = allowed ? candidate : fallbackAllowed;
            setActiveTab(nextTab);
            setSelectedCategory(
              nextTab === 'kijiweni'
                ? 'Kijiweni'
                : nextTab === 'fursa'
                  ? 'Fursa'
                  : nextTab === 'makala'
                    ? 'Makala'
                    : 'all'
            );
            setSelectedTopicId(allowed ? dest.topicId : null);
          } else if (
            dest.tab === 'votes' &&
            isNavTabAllowedForModules('votes', uidModules, {
              ownerAllowedModules: latestNav.ownerAllowedModules,
              isAdmin: isEmailAdmin,
            })
          ) {
            setActiveTab('votes');
            setSelectedCategory('all');
            setSelectedTopicId(null);
            setSelectedPollId(dest.pollId);
          } else if (
            dest.tab === 'chat' &&
            isNavTabAllowedForModules('chat', uidModules, {
              ownerAllowedModules: latestNav.ownerAllowedModules,
              isAdmin: isEmailAdmin,
            })
          ) {
            setActiveTab('chat');
            setSelectedCategory('all');
            setSelectedTopicId(null);
          } else {
            setActiveTab(fallbackAllowed);
            setSelectedCategory(
              fallbackAllowed === 'kijiweni'
                ? 'Kijiweni'
                : fallbackAllowed === 'fursa'
                  ? 'Fursa'
                  : fallbackAllowed === 'makala'
                    ? 'Makala'
                    : 'all'
            );
            setSelectedTopicId(null);
          }
        }
        void (async () => {
          try {
            await whenFirestoreConnected;
            if (auth.currentUser?.uid !== currentUser.uid) return;
            const isEmailAdmin = (currentUser.email || '').toLowerCase() === ADMIN_EMAIL;
            const cachedAdminFlag = isEmailAdmin ? true : readCachedAdminDocFlag(currentUser.uid);
            const [, adminSnap, privInfo] = await Promise.all([
              syncUserProfile(currentUser).catch((err) => {
                console.warn('Background profile sync warning:', err);
              }),
              cachedAdminFlag === null
                ? getDoc(doc(db, 'admins', currentUser.uid)).catch(() => null)
                : Promise.resolve(null),
              getPrivateUserInfo(currentUser.uid).catch(() => null),
            ]);
            if (cachedAdminFlag !== null) {
              setIsAdminDoc(cachedAdminFlag);
            } else {
              const resolvedAdmin = Boolean(adminSnap && adminSnap.exists());
              writeCachedAdminDocFlag(currentUser.uid, resolvedAdmin);
              setIsAdminDoc(resolvedAdmin);
            }
            if (privInfo?.phoneNumber) {
              setUserPhone(privInfo.phoneNumber);
            }
          } catch (err) {
            console.error(err);
          }
        })();
      } else {
        setCachedSession((prev) => {
          if (prev?.uid) clearCachedUserProfile(prev.uid);
          return null;
        });
        clearCachedAuthSession();
        clearResumeAppState();
        setProfileModulesResolvedUid(null);
        setUserProfile(null);
        setUserPhone('');
        setIsAdminDoc(false);
      }
    });
    return () => {
      window.clearTimeout(authSafetyTimer);
      unsub();
    };
  }, []);

  // Persist user's exact active screen & scroll offset so reopening the app returns right where they left off
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const uid = user?.uid || cachedSession?.uid || null;
    if (!uid || activeTab === 'auth') return;

    const persistSnapshot = () => {
      try {
        const payload: ResumeAppState = {
          uid,
          activeTab,
          selectedCategory,
          selectedTopicId,
          mchartSubTab,
          activeDirectChatId,
          selectedPollId,
          scrollY: Math.max(0, Math.round(window.scrollY || window.pageYOffset || 0)),
          savedAt: Date.now(),
        };
        window.localStorage.setItem(MALOSHA_RESUME_STATE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage quota errors
      }
    };

    persistSnapshot();

    let scrollTimer: number | null = null;
    const onScroll = () => {
      if (scrollTimer !== null) return;
      scrollTimer = window.setTimeout(() => {
        scrollTimer = null;
        persistSnapshot();
      }, 320);
    };
    const onVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        persistSnapshot();
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityOrHide);
    window.addEventListener('pagehide', persistSnapshot);

    return () => {
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibilityOrHide);
      window.removeEventListener('pagehide', persistSnapshot);
    };
  }, [
    user?.uid,
    cachedSession?.uid,
    activeTab,
    selectedCategory,
    selectedTopicId,
    mchartSubTab,
    activeDirectChatId,
    selectedPollId,
  ]);

  // Restore scroll position once upon reopening app into a scrollable feed/topic view (skip for Kijiweni feed so users always land at the start of the first post)
  const didRestoreScrollRef = useRef(false);
  useEffect(() => {
    if (didRestoreScrollRef.current || typeof window === 'undefined') return;
    const isInitialKijiweniFeed =
      !initialResumeRef.current?.selectedTopicId &&
      (initialResumeRef.current?.activeTab === 'kijiweni' ||
        activeTab === 'kijiweni' ||
        (activeTab === 'all' && selectedCategory === 'Kijiweni'));
    if (isInitialKijiweniFeed) {
      didRestoreScrollRef.current = true;
      window.scrollTo({ top: 0, behavior: 'auto' });
      return;
    }
    const targetY = initialResumeRef.current?.scrollY || 0;
    if (targetY <= 24) {
      didRestoreScrollRef.current = true;
      return;
    }
    if (loadingTopics && baseTopics.length === 0) return;

    didRestoreScrollRef.current = true;
    const raf = window.requestAnimationFrame(() => {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    });
    const timer = window.setTimeout(() => {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    }, 90);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [loadingTopics, baseTopics.length, activeTab, selectedCategory]);

  useEffect(() => {
    if (!authReady) return;
    const uid = user?.uid || null;
    activeUidRef.current = uid;
    const todayStart = getStartOfTodayLocalMs();

    setLastSeenChatMs(
      Math.max(
        todayStart,
        readStoredNumber(scopedStorageKey(CHAT_LAST_SEEN_KEY, uid), todayStart)
      )
    );
    setLastSeenNotesMs(
      Math.max(
        todayStart,
        readStoredNumber(scopedStorageKey(NOTES_LAST_SEEN_KEY, uid), todayStart)
      )
    );
    setReadNoteIds(readStoredStringSet(scopedStorageKey(READ_NOTE_IDS_KEY, uid)));
    const storedBoard = readStoredBoardLastSeen(
      scopedStorageKey(BOARD_LAST_SEEN_KEY, uid),
      todayStart
    );
    setBoardLastSeen({
      Kijiweni: Math.max(todayStart, storedBoard.Kijiweni),
      Fursa: Math.max(todayStart, storedBoard.Fursa),
      Makala: Math.max(todayStart, storedBoard.Makala),
    });
    setReadTopicIds(readStoredStringSet(scopedStorageKey(READ_TOPIC_IDS_KEY, uid)));
    setVideosLastSeenMs(
      Math.max(
        todayStart,
        readStoredNumber(scopedStorageKey(VIDEO_LAST_SEEN_KEY, uid), todayStart)
      )
    );
    setVotesLastSeenMs(
      Math.max(
        todayStart,
        readStoredNumber(scopedStorageKey(VOTES_LAST_SEEN_KEY, uid), todayStart)
      )
    );
    setReadPollIds(readStoredStringSet(scopedStorageKey(READ_POLL_IDS_KEY, uid)));
    setOptimisticReadUserNotifIds(
      readStoredStringSet(scopedStorageKey(OPTIMISTIC_READ_USER_NOTIF_IDS_KEY, uid))
    );
    setSeenBusinessAdIds(readStoredStringSet(scopedStorageKey(SEEN_BUSINESS_AD_IDS_KEY, uid)));
    dismissedPopSignaturesRef.current = readStoredStringSet(
      scopedStorageKey(DISMISSED_POP_SIGS_KEY, uid)
    );
    notifiedEventIdsRef.current = readStoredStringSet(
      scopedStorageKey(NOTIFIED_EVENT_IDS_KEY, uid)
    );
    seededPopSourcesRef.current.clear();
    playedPopSignaturesRef.current.clear();
    kijiweniXAckMsRef.current = readStoredNumber(scopedStorageKey(KIJIWENI_X_ACK_MS_KEY, uid), 0);
    initialKijiweniXSeededRef.current = false;
    initialChatLoadedRef.current = false;
    knownChatIdsRef.current.clear();
    initialDmLoadedRef.current = false;
    lastDmUpdateByThreadRef.current = {};
    initialNotesLoadedRef.current = false;
    knownNoteIdsRef.current.clear();
    initialPollsLoadedRef.current = false;
    knownPollIdsRef.current.clear();
    setStorageHydratedForUid(uid);
  }, [authReady, user?.uid]);

  const isAdmin = useMemo(() => {
    const activeEmail = user?.email || (!authReady ? cachedSession?.email || '' : '');
    if (activeEmail && activeEmail.toLowerCase() === ADMIN_EMAIL) return true;
    return Boolean(user && isAdminDoc);
  }, [user, authReady, cachedSession?.email, isAdminDoc]);

  useEffect(() => {
    isAdminRef.current = isAdmin;
  }, [isAdmin]);

  const isSuspended = useMemo(() => {
    if ((!user && !( !authReady && cachedSession )) || isAdmin) return false;
    return userProfile?.accountStatus === 'suspended';
  }, [user, authReady, cachedSession, isAdmin, userProfile]);

  const isBanned = useMemo(() => {
    if ((!user && !(!authReady && cachedSession)) || isAdmin) return false;
    return userProfile?.accountStatus === 'banned';
  }, [user, authReady, cachedSession, isAdmin, userProfile]);

  const hideVideoTabForCurrentUser = hideVideoTabForUsers && !isAdmin;
  const hideCreateMpollForCurrentUser = hideMpollTabForUsers && !isAdmin;
  const [moduleOverrideTick, setModuleOverrideTick] = useState(0);

  const activeEnabledModules = useMemo(() => {
    const activeUid = user?.uid || (!authReady ? cachedSession?.uid : null);
    if (!activeUid) {
      return isAdmin ? null : ownerAllowedModules;
    }
    void moduleOverrideTick;
    return resolveActiveEnabledModules(userProfile, activeUid, ownerAllowedModules, {
      isAdmin,
    });
  }, [user?.uid, authReady, cachedSession?.uid, userProfile, ownerAllowedModules, isAdmin, moduleOverrideTick]);

  const hasKijiweniModule = useMemo(
    () => isModuleEnabled(activeEnabledModules, 'kijiweni'),
    [activeEnabledModules]
  );
  const hasFursaModule = useMemo(
    () => isModuleEnabled(activeEnabledModules, 'fursa'),
    [activeEnabledModules]
  );
  const hasMakalaModule = useMemo(
    () => isModuleEnabled(activeEnabledModules, 'makala'),
    [activeEnabledModules]
  );
  const hasChatModule = useMemo(
    () => isModuleEnabled(activeEnabledModules, 'chat'),
    [activeEnabledModules]
  );
  const hasAiModule = useMemo(
    () => isModuleEnabled(activeEnabledModules, 'ai'),
    [activeEnabledModules]
  );
  const hasVideoModule = useMemo(
    () => !hideVideoTabForCurrentUser && isModuleEnabled(activeEnabledModules, 'video'),
    [activeEnabledModules, hideVideoTabForCurrentUser]
  );
  const hasVotesModule = useMemo(
    () => isModuleEnabled(activeEnabledModules, 'votes'),
    [activeEnabledModules]
  );
  const needTopicsFeed = hasKijiweniModule || hasFursaModule || hasMakalaModule;
  const firstEnabledTab = useMemo(
    () =>
      resolveFirstEnabledTab(activeEnabledModules, {
        hideVideo: hideVideoTabForCurrentUser,
        hideMpoll: false,
        isSuspended,
        ownerAllowedModules,
        isAdmin,
      }),
    [activeEnabledModules, hideVideoTabForCurrentUser, isSuspended, ownerAllowedModules, isAdmin]
  );
  const hasNonChatFeedTab = useMemo(() => {
    const candidateTabs: NavTab[] = ['kijiweni', 'fursa', 'makala', 'video', 'votes', 'ai'];
    return candidateTabs.some(
      (t) =>
        isNavTabAllowedForModules(t, activeEnabledModules, {
          hideVideo: hideVideoTabForCurrentUser,
          hideMpoll: false,
          isSuspended,
          ownerAllowedModules,
          isAdmin,
        })
    );
  }, [activeEnabledModules, hideVideoTabForCurrentUser, isSuspended, ownerAllowedModules, isAdmin]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setUserProfile(null);
      setProfileModulesResolvedUid(null);
      return;
    }

    const uid = user.uid;
    const path = `users/${uid}`;
    const fallbackProfileTimer = window.setTimeout(() => {
      setProfileModulesResolvedUid((prev) => prev || uid);
    }, 1500);
    const unsub = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        window.clearTimeout(fallbackProfileTimer);
        if (!snap.exists()) {
          setProfileModulesResolvedUid(uid);
          return;
        }
        const d = snap.data();
        const badge = normalizeVerificationBadge(d.verificationBadge);
        const status = normalizeAccountStatus(d.accountStatus);
        const resolvedName = String(d.displayName || '');
        const resolvedPhoto = String(d.photoURL || '');
        const sanitizedModules = sanitizeEnabledModules(d.enabledModules) || undefined;
        if (sanitizedModules) {
          writeCachedUserModules(uid, sanitizedModules);
        } else {
          writeCachedUserModules(uid, null);
        }
        const nextProfile: UserProfile = {
          uid: d.uid,
          displayName: resolvedName,
          username: typeof d.username === 'string' ? d.username : undefined,
          nameChangedAt: d.nameChangedAt || null,
          nameChangedAtMs:
            d.nameChangedAt && typeof d.nameChangedAt.toMillis === 'function'
              ? d.nameChangedAt.toMillis()
              : Number(d.nameChangedAtMs || 0) || undefined,
          previousNames: Array.isArray(d.previousNames) ? d.previousNames : undefined,
          photoURL: resolvedPhoto,
          bio: d.bio || '',
          role: d.role || 'member',
          verificationBadge: badge,
          accountStatus: status,
          suspendedReason: typeof d.suspendedReason === 'string' ? d.suspendedReason : '',
          suspendedRuleNumber: Number(d.suspendedRuleNumber || 0),
          bannedReason: typeof d.bannedReason === 'string' ? d.bannedReason : '',
          bannedAt: d.bannedAt || null,
          topicsCount: Number(d.topicsCount || 0),
          repliesCount: Number(d.repliesCount || 0),
          followersCount: Number(d.followersCount || 0),
          profileDetailsPublic: Boolean(d.profileDetailsPublic),
          enabledModules: sanitizedModules,
          createdAt: d.createdAt || null,
          updatedAt: d.updatedAt || null,
        };
        setUserProfile(nextProfile);
        writeCachedUserProfile(nextProfile);
        setProfileModulesResolvedUid(uid);
        setLocalUserIdentity(d.uid || uid, {
          displayName: resolvedName,
          photoURL: resolvedPhoto,
          verificationBadge: badge,
          accountStatus: status,
        });
      },
      (error) => {
        window.clearTimeout(fallbackProfileTimer);
        setProfileModulesResolvedUid(uid);
        if ((error as { code?: string })?.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.GET, path);
        }
      }
    );

    return () => {
      window.clearTimeout(fallbackProfileTimer);
      unsub();
    };
  }, [authReady, user?.uid, setLocalUserIdentity]);

  // If visitor arrives via ?u=<username>, prompt auth if logged out OR open direct DM once signed in
  useEffect(() => {
    if (!authReady || !pendingChatUsername) return;
    if (!user) {
      if (!cachedSession && !autoPromptedUsernameAuthRef.current) {
        autoPromptedUsernameAuthRef.current = true;
        returnDestinationRef.current = { tab: 'chat', topicId: null, pollId: null };
        setAuthPromptReason('chat');
        setActiveTab('auth');
      }
      return;
    }

    let cancelled = false;
    const targetUsername = pendingChatUsername;
    void (async () => {
      try {
        const targetMember = await resolveUsernameToMember(targetUsername);
        if (cancelled) return;
        if (!targetMember) {
          showToast(
            tr(`Mtumiaji @${targetUsername} hajapatikana.`, `User @${targetUsername} not found.`),
            'error'
          );
          setPendingChatUsername(null);
          return;
        }
        if (targetMember.uid === user.uid) {
          setPendingChatUsername(null);
          return;
        }
        const thread = await ensureDirectChatThread(
          user,
          userProfile?.displayName || user.displayName || 'Mwanachama',
          userProfile?.photoURL || user.photoURL || '',
          targetMember
        );
        if (cancelled) return;
        setActiveTab('chat');
        setSelectedCategory('all');
        setSelectedTopicId(null);
        setMchartSubTab('direct');
        setActiveDirectChatId(thread.chatId);
        setPendingChatUsername(null);
      } catch (err) {
        if (!cancelled) {
          showToast(
            err instanceof Error
              ? err.message
              : tr('Imeshindwa kufungua DM ya username.', 'Failed to open chat.'),
            'error'
          );
          setPendingChatUsername(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    user,
    cachedSession,
    pendingChatUsername,
    userProfile?.displayName,
    userProfile?.photoURL,
    showToast,
    tr,
  ]);

  // Memoize cycle day separately so 30s nowTickMs updates never re-run headline deduplication across 600 items
  const activeCycleDayKey = getAiNewsCycleDayKey(nowTickMs);

  // Count fresh AI/Kijiweni posts already persisted in Firestore (with Cloudinary links) for today's cycle
  const firestoreAiNewsTodayCount = useMemo(() => {
    let count = 0;
    for (const item of baseTopics) {
      if (deletedTopicIds.has(item.id)) continue;
      if (isTopicExpiredAtMidnight30(item, nowTickMs)) continue;
      if (item.isAiNews || item.newsSource) count += 1;
    }
    return count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseTopics, deletedTopicIds, activeCycleDayKey]);

  useEffect(() => {
    firestoreAiNewsTodayCountRef.current = firestoreAiNewsTodayCount;
  }, [firestoreAiNewsTodayCount]);

  // Pure Firestore + Cloudinary feed: never inject raw external RSS/AI items directly into Kijiweni
  const liveNewsBaseTopics = useMemo<Topic[]>(() => [], []);

  const topics = useMemo(() => {
    const includeOlder =
      (activeTab === 'kijiweni' || activeTab === 'all' || sortMode === 'oldest' || sortMode === 'mixed') &&
      olderArchiveTopics.length > 0;
    const includePopular = sortMode === 'votes' && popularArchiveTopics.length > 0;
    const rawList =
      !includeOlder && !includePopular
        ? baseTopics.filter((item) => !deletedTopicIds.has(item.id))
        : (() => {
            const byId = new Map<string, Topic>();
            for (const item of baseTopics) {
              if (!deletedTopicIds.has(item.id)) {
                byId.set(item.id, item);
              }
            }
            if (includeOlder) {
              for (const item of olderArchiveTopics) {
                if (deletedTopicIds.has(item.id)) continue;
                if (item.status === 'archived' || item.status === 'private') continue;
                if (!byId.has(item.id)) {
                  byId.set(item.id, item);
                }
              }
            }
            if (includePopular) {
              for (const item of popularArchiveTopics) {
                if (deletedTopicIds.has(item.id)) continue;
                if (item.status === 'archived' || item.status === 'private') continue;
                if (!byId.has(item.id)) {
                  byId.set(item.id, item);
                }
              }
            }
            return Array.from(byId.values()).sort((a, b) => {
              const msA = a.createdAt ? a.createdAt.toMillis() : Date.now();
              const msB = b.createdAt ? b.createdAt.toMillis() : Date.now();
              return msB - msA;
            });
          })();

    const filteredByCycle = rawList
      .filter((item) => !isTopicExpiredAtMidnight30(item, nowTickMs))
      .map((item) => {
        const localLiked = liveNewsLikesSet.has(item.id) ? 1 : 0;
        const localShares = liveNewsSharesMap[item.id] || 0;
        const localReplies = liveNewsRepliesMap[item.id] || 0;
        if (!localLiked && !localShares && !localReplies) return item;
        const nextUpvotes = Math.max(item.upvotesCount || 0, localLiked);
        const nextShares = Math.max(item.sharesCount || 0, localShares);
        const nextReplies = Math.max(item.repliesCount || 0, localReplies);
        if (
          nextUpvotes === item.upvotesCount &&
          nextShares === (item.sharesCount || 0) &&
          nextReplies === item.repliesCount
        ) {
          return item;
        }
        return {
          ...item,
          upvotesCount: nextUpvotes,
          sharesCount: nextShares,
          repliesCount: nextReplies,
        };
      });
    const liveSyndicated = liveNewsBaseTopics.map((item) => {
      const nextUpvotes = Math.max(item.upvotesCount || 0, liveNewsLikesSet.has(item.id) ? 1 : 0);
      const nextShares = Math.max(item.sharesCount || 0, liveNewsSharesMap[item.id] || 0);
      const nextReplies = Math.max(item.repliesCount || 0, liveNewsRepliesMap[item.id] || 0);
      if (
        nextUpvotes === item.upvotesCount &&
        nextShares === (item.sharesCount || 0) &&
        nextReplies === item.repliesCount
      ) {
        return item;
      }
      return {
        ...item,
        upvotesCount: nextUpvotes,
        sharesCount: nextShares,
        repliesCount: nextReplies,
      };
    });
    const nowSortCap = Date.now();
    const getEffectiveSortMs = (t: Topic): number => {
      const isNews = normalizeBoardCategory(t.category) === 'Kijiweni' || Boolean(t.isAiNews);
      if (isNews && typeof t.newsPublishedAtMs === 'number' && t.newsPublishedAtMs > 0) {
        return Math.min(t.newsPublishedAtMs, nowSortCap);
      }
      if (t.createdAt) return t.createdAt.toMillis();
      if (typeof t.newsPublishedAtMs === 'number' && t.newsPublishedAtMs > 0) {
        return Math.min(t.newsPublishedAtMs, nowSortCap);
      }
      return 0;
    };
    const deletedAiReg = readDeletedAiRegistry(user?.uid || null);
    const mergedWithLive =
      liveSyndicated.length === 0
        ? filteredByCycle
        : [...filteredByCycle, ...liveSyndicated].sort(
            (a, b) => getEffectiveSortMs(b) - getEffectiveSortMs(a)
          );
    const visibleMerged = mergedWithLive.filter((item) => {
      if (hiddenAiTopicIds.has(item.id) || isAiTopicDeletedOrHidden(item, deletedAiReg)) {
        return false;
      }
      // Enforce photo-only rule on all Kijiweni news/AI/syndicated posts stored in Firestore + Cloudinary
      if (
        normalizeBoardCategory(item.category) === 'Kijiweni' &&
        (item.id.startsWith('live_news_') ||
          item.authorId === 'malosha_live_wire' ||
          item.isAiNews ||
          Boolean(item.newsSource) ||
          Boolean(item.newsCategory))
      ) {
        const hasAnyValidImg =
          (Array.isArray(item.images) && item.images.some((u) => hasValidNewsImageUrl(u))) ||
          hasValidNewsImageUrl(item.coverImage || '');
        if (!hasAnyValidImg) return false;
      }
      return true;
    });
    if (isBanned) return [];
    if (isSuspended) {
      return visibleMerged.filter((item) => normalizeBoardCategory(item.category) === 'Kijiweni');
    }
    return visibleMerged;
  }, [baseTopics, olderArchiveTopics, popularArchiveTopics, deletedTopicIds, hiddenAiTopicIds, deletedAiRevision, activeTab, sortMode, isSuspended, isBanned, nowTickMs, liveNewsBaseTopics, liveNewsLikesSet, liveNewsSharesMap, liveNewsRepliesMap, user?.uid, kijiweniLikesVersion]);

  const patchTopicCountsInState = useCallback(
    (topicId: string, updater: (item: Topic) => Topic) => {
      if (!topicId) return;
      const cache = topicsBoardCacheRef.current;
      const patchArr = (arr: Topic[]) => {
        let changed = false;
        const updated = arr.map((t) => {
          if (t.id !== topicId) return t;
          changed = true;
          return updater(t);
        });
        return changed ? updated : arr;
      };
      cache.publicTopics = patchArr(cache.publicTopics);
      cache.makalaTopics = patchArr(cache.makalaTopics);
      cache.fursaTopics = patchArr(cache.fursaTopics);
      cache.ownTopics = patchArr(cache.ownTopics);
      cache.adminArchivedMakala = patchArr(cache.adminArchivedMakala);

      setBaseTopics((prev) => {
        let changed = false;
        const next = prev.map((t) => {
          if (t.id !== topicId) return t;
          changed = true;
          return updater(t);
        });
        if (changed) {
          writeCachedTopics(next);
          return next;
        }
        return prev;
      });
      setSharedTopicFallback((prev) => (prev && prev.id === topicId ? updater(prev) : prev));
    },
    []
  );

  const handleSyncTopicReplyCount = useCallback(
    (topicId: string, exactCount: number) => {
      const safeCount = Math.max(0, exactCount);
      if (topicId.startsWith('live_news_')) {
        setLiveNewsRepliesMap((prev) => {
          if ((prev[topicId] || 0) === safeCount) return prev;
          const next = { ...prev, [topicId]: safeCount };
          try {
            window.localStorage.setItem('malosha_live_news_replies_v1', JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          return next;
        });
      }
      patchTopicCountsInState(topicId, (t) =>
        t.repliesCount === safeCount ? t : { ...t, repliesCount: safeCount }
      );
    },
    [patchTopicCountsInState]
  );

  useEffect(() => {
    if (!authReady) return;
    if (isBanned) {
      setBaseTopics([]);
      setLoadingTopics(false);
      setLoadingMoreCloudTopics(false);
      return;
    }
    if (!user) {
      if (authResolvedRef.current || !cachedSession) {
        setBaseTopics([]);
      }
      setLoadingTopics(false);
      setLoadingMoreCloudTopics(false);
      return;
    }
    if (!needTopicsFeed) {
      setLoadingTopics(false);
      setLoadingMoreCloudTopics(false);
      return;
    }
    if (isFirestoreQuotaCooldownActive()) {
      setLoadingTopics(false);
      setLoadingMoreCloudTopics(false);
      return;
    }

    const TOPICS_CACHE_TTL_MS = 12 * 60 * 1000;
    const PUBLIC_PAGE_SIZE = 350;
    const cache = topicsBoardCacheRef.current;
    const uid = user.uid;
    const isAccountSwitch = cache.uid !== uid;
    const cacheExpired = isAccountSwitch || Date.now() - cache.ts >= TOPICS_CACHE_TTL_MS;
    if (isAccountSwitch) {
      cache.uid = uid;
      cache.ts = Date.now();
      cache.publicLoaded = false;
      cache.publicPageRequested = 0;
      cache.publicExhausted = false;
      cache.lastPublicDoc = null;
      cache.publicTopics = [];
      cache.makalaLoaded = false;
      cache.makalaTopics = [];
      cache.fursaLoaded = false;
      cache.fursaTopics = [];
      cache.ownLoaded = false;
      cache.ownTopics = [];
      cache.adminArchivedLoaded = false;
      cache.adminArchivedMakala = [];
    } else if (cacheExpired) {
      cache.ts = Date.now();
      cache.publicLoaded = false;
      cache.publicPageRequested = 0;
      cache.lastPublicDoc = null;
      cache.makalaLoaded = false;
      cache.fursaLoaded = false;
      cache.ownLoaded = false;
      cache.adminArchivedLoaded = false;
    }

    const needPublic =
      hasKijiweniModule &&
      (!cache.publicLoaded || (!cache.publicExhausted && cache.publicPageRequested < topicsPageTick));
    const needMakala =
      hasMakalaModule && (activeTab === 'makala' || !hasKijiweniModule) && !cache.makalaLoaded;
    const needFursa =
      hasFursaModule && (activeTab === 'fursa' || !hasKijiweniModule) && !cache.fursaLoaded;
    const needOwn = onlyMine && !cache.ownLoaded;
    const needAdminArchived =
      isAdmin && hasMakalaModule && activeTab === 'makala' && !cache.adminArchivedLoaded;

    const path = 'topics';
    const mergeTopicLists = () => {
      const hiddenDeleted = deletedTopicIdsRef.current;
      const nowMs = Date.now();
      const byId = new Map<string, Topic>();
      for (const item of cache.publicTopics) {
        if (
          !hiddenDeleted.has(item.id) &&
          item.status !== 'archived' &&
          item.status !== 'private' &&
          !isTopicExpiredAtMidnight30(item, nowMs)
        ) {
          byId.set(item.id, item);
        }
      }
      for (const item of cache.makalaTopics) {
        if (!hiddenDeleted.has(item.id) && item.status !== 'archived' && item.status !== 'private') {
          byId.set(item.id, item);
        }
      }
      for (const item of cache.fursaTopics) {
        if (!hiddenDeleted.has(item.id) && item.status !== 'archived' && item.status !== 'private') {
          byId.set(item.id, item);
        }
      }
      for (const item of cache.ownTopics) {
        if (!hiddenDeleted.has(item.id) && (item.status !== 'archived' || normalizeBoardCategory(item.category) === 'Makala')) {
          byId.set(item.id, item);
        }
      }
      for (const item of cache.adminArchivedMakala) {
        if (!hiddenDeleted.has(item.id) && normalizeBoardCategory(item.category) === 'Makala') {
          byId.set(item.id, item);
        }
      }
      const merged = Array.from(byId.values()).sort((a, b) => {
        const msA = a.createdAt ? a.createdAt.toMillis() : nowMs;
        const msB = b.createdAt ? b.createdAt.toMillis() : nowMs;
        return msB - msA;
      });
      hasLoadedInitialTopicsRef.current = true;
      setBaseTopics(merged);
      writeCachedTopics(merged);
      setLoadingTopics(false);
      setLoadingMoreCloudTopics(false);
    };

    if (!needPublic && !needMakala && !needFursa && !needOwn && !needAdminArchived) {
      if (cache.publicTopics.length > 0 || cache.makalaTopics.length > 0 || cache.fursaTopics.length > 0) {
        mergeTopicLists();
      } else {
        setLoadingTopics(false);
        setLoadingMoreCloudTopics(false);
      }
      return;
    }

    if (
      !hasLoadedInitialTopicsRef.current ||
      (activeTab === 'kijiweni' && !cache.publicLoaded && baseTopics.length === 0)
    ) {
      setLoadingTopics(true);
    }

    let cancelled = false;
    const tasks: Array<Promise<void>> = [];

    if (needPublic) {
      tasks.push(
        (async () => {
          try {
            // Paginate cleanly using single-field status index (zero composite index required)
            // so ALL active posts across accounts load reliably without 250-doc __name__ truncation.
            const collected: Topic[] = [];
            let cursor = cache.publicLoaded && cache.lastPublicDoc ? cache.lastPublicDoc : null;
            let lastFetchedDoc: QueryDocumentSnapshot<DocumentData> | null = cursor;
            let exhausted = true;
            const maxPagesPerSweep = 1;
            for (let page = 0; page < maxPagesPerSweep; page += 1) {
              const q = cursor
                ? query(
                    collection(db, path),
                    where('status', 'in', ['open', 'locked']),
                    startAfter(cursor),
                    limit(PUBLIC_PAGE_SIZE)
                  )
                : query(
                    collection(db, path),
                    where('status', 'in', ['open', 'locked']),
                    limit(PUBLIC_PAGE_SIZE)
                  );
              const snap = await getDocs(q);
              if (cancelled) return;
              for (const d of snap.docs) {
                collected.push(mapTopicSnapshotDoc(d));
              }
              if (snap.docs.length > 0) {
                lastFetchedDoc = snap.docs[snap.docs.length - 1];
              }
              if (snap.docs.length < PUBLIC_PAGE_SIZE) {
                exhausted = true;
                break;
              }
              cursor = snap.docs[snap.docs.length - 1];
              exhausted = page === maxPagesPerSweep - 1 ? false : true;
            }
            const nowMs = Date.now();
            const mergedMap = new Map<string, Topic>();
            for (const existing of cache.publicTopics) {
              if (!isTopicExpiredAtMidnight30(existing, nowMs)) {
                mergedMap.set(existing.id, existing);
              }
            }
            for (const fresh of collected) {
              if (!isTopicExpiredAtMidnight30(fresh, nowMs)) {
                mergedMap.set(fresh.id, fresh);
              }
            }
            cache.publicTopics = Array.from(mergedMap.values()).sort((a, b) => {
              const msA = a.createdAt ? a.createdAt.toMillis() : nowMs;
              const msB = b.createdAt ? b.createdAt.toMillis() : nowMs;
              return msB - msA;
            });
            if (lastFetchedDoc) {
              cache.lastPublicDoc = lastFetchedDoc;
            }
            cache.publicLoaded = true;
            cache.publicPageRequested = topicsPageTick;
            cache.publicExhausted = exhausted;
            cache.ts = Date.now();
            setHasMoreCloudTopics(!exhausted);
          } catch (error) {
            if (isQuotaExceededError(error)) {
              markFirestoreQuotaExceeded(error);
              return;
            }
          }
        })()
      );
    }

    if (needMakala) {
      tasks.push(
        (async () => {
          try {
            const snap = await getDocs(
              query(
                collection(db, path),
                where('status', 'in', ['open', 'locked']),
                where('category', '==', 'Makala'),
                orderBy('createdAt', 'desc'),
                limit(10)
              )
            );
            if (cancelled) return;
            cache.makalaTopics = snap.docs.map((d) => mapTopicSnapshotDoc(d));
            cache.makalaLoaded = true;
          } catch (err) {
            if (isQuotaExceededError(err)) {
              markFirestoreQuotaExceeded(err);
              return;
            }
            if ((err as { code?: string })?.code === 'failed-precondition') {
              try {
                const snap2 = await getDocs(
                  query(
                    collection(db, path),
                    where('status', 'in', ['open', 'locked']),
                    where('category', '==', 'Makala'),
                    limit(10)
                  )
                );
                if (cancelled) return;
                cache.makalaTopics = snap2.docs.map((d) => mapTopicSnapshotDoc(d));
                cache.makalaLoaded = true;
              } catch {
                // ignore
              }
            }
          }
        })()
      );
    }

    if (needFursa) {
      tasks.push(
        (async () => {
          try {
            const snap = await getDocs(
              query(
                collection(db, path),
                where('status', 'in', ['open', 'locked']),
                where('category', '==', 'Fursa'),
                orderBy('createdAt', 'desc'),
                limit(10)
              )
            );
            if (cancelled) return;
            cache.fursaTopics = snap.docs.map((d) => mapTopicSnapshotDoc(d));
            cache.fursaLoaded = true;
          } catch (err) {
            if (isQuotaExceededError(err)) {
              markFirestoreQuotaExceeded(err);
              return;
            }
            if ((err as { code?: string })?.code === 'failed-precondition') {
              try {
                const snap2 = await getDocs(
                  query(
                    collection(db, path),
                    where('status', 'in', ['open', 'locked']),
                    where('category', '==', 'Fursa'),
                    limit(10)
                  )
                );
                if (cancelled) return;
                cache.fursaTopics = snap2.docs.map((d) => mapTopicSnapshotDoc(d));
                cache.fursaLoaded = true;
              } catch {
                // ignore
              }
            }
          }
        })()
      );
    }

    if (needOwn) {
      tasks.push(
        (async () => {
          try {
            const snap = await getDocs(
              query(collection(db, path), where('authorId', '==', uid), limit(12))
            );
            if (cancelled) return;
            cache.ownTopics = snap.docs.map((d) => mapTopicSnapshotDoc(d));
            cache.ownLoaded = true;
          } catch (err) {
            if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
          }
        })()
      );
    }

    if (needAdminArchived) {
      tasks.push(
        (async () => {
          try {
            const snap = await getDocs(
              query(collection(db, path), where('status', '==', 'archived'), limit(10))
            );
            if (cancelled) return;
            cache.adminArchivedMakala = snap.docs
              .map((d) => mapTopicSnapshotDoc(d))
              .filter((item) => normalizeBoardCategory(item.category) === 'Makala');
            cache.adminArchivedLoaded = true;
          } catch (err) {
            if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
          }
        })()
      );
    }

    void Promise.all(tasks).finally(() => {
      if (cancelled) return;
      mergeTopicLists();
    });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    user?.uid,
    isAdmin,
    topicsPageTick,
    topicsRefreshTick,
    activeTab,
    onlyMine,
    isBanned,
    needTopicsFeed,
    hasKijiweniModule,
    hasFursaModule,
    hasMakalaModule,
  ]);

  useEffect(() => {
    if (!authReady || !user || isBanned || !needTopicsFeed || isFirestoreQuotaCooldownActive()) return;
    if (sortMode !== 'oldest' && sortMode !== 'mixed') {
      return;
    }
    if (olderArchiveTopics.length > 0) return;

    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'topics'),
            where('status', 'in', ['open', 'locked']),
            orderBy('createdAt', 'asc'),
            limit(20)
          )
        );
        if (cancelled) return;
        setOlderArchiveTopics(snap.docs.map((d) => mapTopicSnapshotDoc(d)));
      } catch (err) {
        if (isQuotaExceededError(err)) {
          markFirestoreQuotaExceeded(err);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, sortMode, olderArchiveTopics.length, isBanned, needTopicsFeed]);

  useEffect(() => {
    if (!authReady || !user || isBanned || !needTopicsFeed || isFirestoreQuotaCooldownActive()) return;
    if (sortMode !== 'votes') return;
    if (popularArchiveTopics.length > 0) return;

    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'topics'),
            where('status', 'in', ['open', 'locked']),
            orderBy('upvotesCount', 'desc'),
            limit(20)
          )
        );
        if (cancelled) return;
        setPopularArchiveTopics(snap.docs.map((d) => mapTopicSnapshotDoc(d)));
      } catch (err) {
        if (isQuotaExceededError(err)) {
          markFirestoreQuotaExceeded(err);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, sortMode, popularArchiveTopics.length, isBanned, needTopicsFeed]);

  const handleLoadMoreCloudTopics = useCallback(() => {
    if (loadingMoreCloudTopics || !hasMoreCloudTopics) return;
    suppressNextTopicsAlertRef.current = true;
    setLoadingMoreCloudTopics(true);
    setTopicsPageTick((prev) => prev + 1);
  }, [loadingMoreCloudTopics, hasMoreCloudTopics]);

  // Lazy one-time Malosha Reels videos loader (only fetches when Video module is enabled and Video tab or deep-link video is opened)
  useEffect(() => {
    if (!authReady || !user || isSuspended || isBanned || !hasVideoModule) {
      setVideos([]);
      setLoadingVideos(false);
      return;
    }
    if (activeTab !== 'video' && !initialVideoId) {
      setLoadingVideos(false);
      return;
    }
    if (videos.length > 0 || isFirestoreQuotaCooldownActive()) {
      setLoadingVideos(false);
      return;
    }
    setLoadingVideos(true);
    const path = 'videos';
    const mapVideoDoc = (d: { id: string; data: () => Record<string, unknown> }): VideoPost => {
      const data = d.data();
      const mediaType: VideoPost['mediaType'] = data.mediaType === 'photo' ? 'photo' : 'video';
      return {
        id: d.id,
        authorId: String(data.authorId || ''),
        authorName: String(data.authorName || 'Mwanachama'),
        authorPhoto: String(data.authorPhoto || ''),
        mediaType,
        videoUrl: String(data.videoUrl || ''),
        photoUrls: Array.isArray(data.photoUrls) ? data.photoUrls.map(String).filter(Boolean) : [],
        audioUrl: typeof data.audioUrl === 'string' ? data.audioUrl : '',
        cloudinaryPublicId: String(data.cloudinaryPublicId || ''),
        thumbnailUrl: String(data.thumbnailUrl || ''),
        caption: String(data.caption || ''),
        soundName: String(data.soundName || 'Sauti Halisi'),
        tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
        durationSec: Number(data.durationSec || 0),
        likesCount: Number(data.likesCount || 0),
        commentsCount: Number(data.commentsCount || 0),
        sharesCount: Number(data.sharesCount || 0),
        isArchived: Boolean(data.isArchived),
        allowComments: data.allowComments !== false,
        allowDownload: data.allowDownload !== false,
        allowLikes: data.allowLikes !== false,
        showLikeCount: data.showLikeCount !== false,
        autoReplyEnabled: Boolean(data.autoReplyEnabled),
        autoReplyMessage: typeof data.autoReplyMessage === 'string' ? data.autoReplyMessage : '',
        autoReplyTrigger: data.autoReplyTrigger === 'keyword' ? 'keyword' : 'all',
        autoReplyKeyword: typeof data.autoReplyKeyword === 'string' ? data.autoReplyKeyword : '',
        createdAt: (data.createdAt as Timestamp | null) || null,
        updatedAt: (data.updatedAt as Timestamp | null) || null,
      };
    };

    let cancelled = false;
    void (async () => {
      try {
        const [publicSnap, ownSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, path),
              where('isArchived', '==', false),
              orderBy('createdAt', 'desc'),
              limit(12)
            )
          ),
          getDocs(
            query(collection(db, path), where('authorId', '==', user.uid), limit(8))
          ).catch(() => null),
        ]);
        if (cancelled) return;
        const byId = new Map<string, VideoPost>();
        for (const d of publicSnap.docs) {
          const item = mapVideoDoc(d);
          byId.set(item.id, item);
        }
        if (ownSnap) {
          for (const d of ownSnap.docs) {
            const item = mapVideoDoc(d);
            byId.set(item.id, item);
          }
        }
        const merged = Array.from(byId.values()).sort((a, b) => {
          const msA = a.createdAt ? a.createdAt.toMillis() : Date.now();
          const msB = b.createdAt ? b.createdAt.toMillis() : Date.now();
          return msB - msA;
        });
        setVideos(merged);
        setLoadingVideos(false);
      } catch (error) {
        if (cancelled) return;
        setLoadingVideos(false);
        handleSnapshotObserverError(error, OperationType.LIST, path);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, activeTab, initialVideoId, isSuspended, isBanned, videos.length, hasVideoModule]);

  // Sync user's liked videos ONLY when user visits Video tab or opens a shared video (saves 20-35 getDoc reads on startup)
  useEffect(() => {
    if (!authReady || !user || isBanned || !hasVideoModule || videos.length === 0 || isFirestoreQuotaCooldownActive()) {
      if (!user || isBanned || !hasVideoModule) {
        checkedVideoLikeKeysRef.current.clear();
        setLikedVideoIds(new Set());
      }
      return;
    }
    if (activeTab !== 'video' && !initialVideoId) {
      return;
    }
    const uid = user.uid;
    const uncheckedIds = videos
      .map((v) => v.id)
      .filter((vid) => !checkedVideoLikeKeysRef.current.has(`${uid}:${vid}`));
    if (uncheckedIds.length === 0) return;

    uncheckedIds.forEach((vid) => checkedVideoLikeKeysRef.current.add(`${uid}:${vid}`));
    let cancelled = false;
    void checkUserVideoLikesBatch(uncheckedIds, uid)
      .then((res) => {
        if (cancelled) return;
        setLikedVideoIds((prev) => {
          const next = new Set(prev);
          Object.entries(res).forEach(([vid, ok]) => {
            if (ok) next.add(vid);
          });
          return next;
        });
      })
      .catch(() => {
        uncheckedIds.forEach((vid) => checkedVideoLikeKeysRef.current.delete(`${uid}:${vid}`));
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, videos, isBanned, activeTab, initialVideoId, hasVideoModule]);

  // Lazy cached community polls loader (ONLY when signed in, Mpoll module enabled, AND viewing Mpoll or opening a shared poll)
  useEffect(() => {
    if (!authReady || !user || isSuspended || isBanned || !hasVotesModule) {
      if (!user || isSuspended || isBanned || !hasVotesModule) {
        setPolls([]);
      }
      setLoadingPolls(false);
      return;
    }
    if (activeTab !== 'votes' && !selectedPollId) {
      setLoadingPolls(false);
      return;
    }
    const unsub = subscribePolls(
      isAdmin,
      user.uid,
      (list) => {
        setPolls(list);
        writeCachedPolls(list);
        setLoadingPolls(false);
      },
      () => {
        setLoadingPolls(false);
      }
    );
    return () => unsub();
  }, [authReady, isAdmin, user?.uid, activeTab, selectedPollId, isSuspended, isBanned, hasVotesModule]);

  // Real-time Facebook-style pop, sound & phone notification when a new Mpoll is published today
  useEffect(() => {
    if (loadingPolls || isSuspended || isBanned) return;
    if (!initialPollsLoadedRef.current) {
      knownPollIdsRef.current = new Set(polls.map((p) => p.id));
      initialPollsLoadedRef.current = true;
      return;
    }

    const todayCutoff = Math.max(todayStartMsRef.current, votesLastSeenMsRef.current);
    const newestPoll = polls.find((p) => {
      if (knownPollIdsRef.current.has(p.id)) return false;
      if (isPollHiddenFromPublic(p)) return false;
      if (!isPollEffectivelyOpen(p)) return false;
      if (user?.uid && p.createdBy === user.uid) return false;
      if (readPollIdsRef.current.has(p.id)) return false;
      if (hasNotifiedEventId(`poll:${p.id}`)) return false;
      const createdMs = p.createdAt ? p.createdAt.toMillis() : Date.now();
      return createdMs >= todayCutoff;
    });
    knownPollIdsRef.current = new Set(polls.map((p) => p.id));

    if (newestPoll) {
      markNotifiedEventId(`poll:${newestPoll.id}`);
      playIncomingMessageSound();
      const alertTitle = tr('Kura Mpya · Mpoll', 'New Poll · Mpoll');
      const alertBody = newestPoll.question.trim() || 'Mpoll';
      const pollAuthor = newestPoll.createdByName || 'Malosha Mpoll';
      const createdMs = newestPoll.createdAt ? newestPoll.createdAt.toMillis() : Date.now();

      if (typeof document !== 'undefined' && !document.hidden) {
        upsertPopNotification({
          id: 'pop:mpoll',
          source: 'mpoll',
          platform: 'facebook',
          title: alertBody.slice(0, 90),
          sourceLabel: 'Mpoll',
          body: `${pollAuthor} · ${tr('Amefungua kura mpya, gusa kupiga kura yako.', 'Opened a new poll, tap to cast your vote.')}`,
          avatarName: pollAuthor,
          avatarPhoto: newestPoll.createdByPhoto || '',
          actorUid: newestPoll.createdBy || undefined,
          timestampMs: createdMs,
          target: {
            tab: 'votes',
            pollId: newestPoll.id,
          },
        });
      }
      void sendPhoneNotification({
        title: alertTitle,
        body: alertBody.slice(0, 140),
        url: `/?tab=mpoll&p=${encodeURIComponent(newestPoll.id)}`,
        tag: `malosha-poll-${newestPoll.id}`,
        timestampMs: createdMs,
        badgeCount: Math.max(1, totalAppUnreadCountRef.current + 1),
      });
    }
  }, [loadingPolls, polls, user?.uid, isSuspended, tr, upsertPopNotification, hasNotifiedEventId, markNotifiedEventId]);

  // Sync current user's ballots across newly loaded polls (skip already checked poll IDs)
  useEffect(() => {
    if (!authReady) {
      if (cachedSession?.uid) return;
      setUserPollBallots({});
      return;
    }
    if (!user || !hasVotesModule) {
      checkedPollBallotKeysRef.current.clear();
      setUserPollBallots({});
      return;
    }
    if (polls.length === 0 || isFirestoreQuotaCooldownActive()) return;
    const uid = user.uid;
    const uncheckedPollIds = polls
      .map((p) => p.id)
      .filter((pid) => !checkedPollBallotKeysRef.current.has(`${uid}:${pid}`));
    if (uncheckedPollIds.length === 0) return;

    uncheckedPollIds.forEach((pid) => checkedPollBallotKeysRef.current.add(`${uid}:${pid}`));
    let cancelled = false;
    void fetchUserBallotsForPolls(uncheckedPollIds, uid)
      .then((res) => {
        if (cancelled) return;
        setUserPollBallots((prev) => {
          const next = { ...prev, ...res };
          writeCachedUserBallots(uid, next);
          return next;
        });
      })
      .catch(() => {
        uncheckedPollIds.forEach((pid) => checkedPollBallotKeysRef.current.delete(`${uid}:${pid}`));
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, cachedSession?.uid, user, polls, hasVotesModule]);

  // Hydrate cached vote checks when user changes
  useEffect(() => {
    checkedVoteKeysRef.current.clear();
    if (!user) {
      setVotedTopicIds(new Set());
      return;
    }
    setVotedTopicIds(readCachedVotedTopicIds(user.uid));
    const checkMap = readCachedVoteCheckMap(user.uid);
    for (const topicId of Object.keys(checkMap)) {
      checkedVoteKeysRef.current.add(`${user.uid}:${topicId}`);
    }
  }, [user?.uid]);

  // Lightweight visible-only vote lookup (skips client-only live_news_ IDs, skips 6h cached checks, honors quota cooldown)
  useEffect(() => {
    if (!authReady || !user || !needTopicsFeed || isFirestoreQuotaCooldownActive()) return;
    const uid = user.uid;
    const idsToCheck = Array.from(
      new Set([...visibleTopicIds.slice(0, 8), ...(selectedTopicId ? [selectedTopicId] : [])])
    ).filter(
      (id) => !id.startsWith('live_news_') && !checkedVoteKeysRef.current.has(`${uid}:${id}`)
    );

    if (idsToCheck.length === 0) return;
    let cancelled = false;

    Promise.all(
      idsToCheck.map(async (topicId) => {
        checkedVoteKeysRef.current.add(`${uid}:${topicId}`);
        try {
          const snap = await getDoc(doc(db, 'topics', topicId, 'votes', uid));
          return { topicId, voted: snap.exists() };
        } catch (err) {
          if (isQuotaExceededError(err)) {
            markFirestoreQuotaExceeded(err);
          } else {
            checkedVoteKeysRef.current.delete(`${uid}:${topicId}`);
          }
          return null;
        }
      })
    ).then((results) => {
      if (cancelled) return;
      const now = Date.now();
      const checkMap = readCachedVoteCheckMap(uid);
      for (const r of results) {
        if (r) checkMap[r.topicId] = now;
      }
      writeCachedVoteCheckMap(uid, checkMap);

      setVotedTopicIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const r of results) {
          if (!r) continue;
          if (r.voted && !next.has(r.topicId)) {
            next.add(r.topicId);
            changed = true;
          } else if (!r.voted && next.has(r.topicId)) {
            next.delete(r.topicId);
            changed = true;
          }
        }
        if (changed) {
          writeCachedVotedTopicIds(uid, next);
          return next;
        }
        return prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, visibleTopicIds, selectedTopicId, needTopicsFeed]);

  // Tick every 30s to smoothly expire disappearing group messages client-side
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTickMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Cached Mchart Group Settings (ONLY when signed in AND Mchat enabled)
  useEffect(() => {
    if (!authReady || !user || !hasChatModule) return;
    const unsub = subscribeMchartGroupSettings((settings) => {
      setMchartGroupSettings(settings);
    });
    return () => unsub();
  }, [authReady, user?.uid, hasChatModule]);

  // Cached Mchart Group Read Cursors (ONLY when signed in, Mchat enabled, AND viewing community group chat)
  useEffect(() => {
    if (!authReady || !user || isBanned || !hasChatModule || activeTab !== 'chat' || mchartSubTab !== 'messages') {
      if (!user || isBanned || !hasChatModule) setGroupReadCursors([]);
      return;
    }
    const unsub = subscribeMchartGroupReadCursors((cursors) => {
      setGroupReadCursors(cursors);
    });
    return () => unsub();
  }, [authReady, user?.uid, isBanned, activeTab, mchartSubTab, hasChatModule]);

  // Real-time community group chat listener (ONLY when actively viewing group chat room)
  useEffect(() => {
    if (isSuspended || isBanned || !hasChatModule || activeTab !== 'chat' || mchartSubTab !== 'messages') {
      if (isSuspended || isBanned || !user || !hasChatModule) {
        setRawChatMessages([]);
      }
      setLoadingChat(false);
      return;
    }
    if (!authReady) {
      if (cachedSession?.uid) return;
      setRawChatMessages([]);
      setLoadingChat(false);
      return;
    }
    const uid = user?.uid;
    if (!uid) {
      setRawChatMessages([]);
      setLoadingChat(false);
      return;
    }
    const cachedForUid = readCachedChatMessages(uid);
    if (cachedForUid.length > 0) {
      setRawChatMessages((prev) => (prev.length > 0 ? prev : cachedForUid));
      setLoadingChat(false);
    }
    const path = 'forum_chat_messages';
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(35)
    );

    let disposed = false;
    let activeUnsub: (() => void) | null = null;
    let retryTimer: number | null = null;
    let retryCount = 0;

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const handleGroupDocs = (snapshot: {
      docs: Array<{ id: string; data: () => Record<string, unknown> }>;
    }) => {
      if (disposed) return;
      const list: ChatMessage[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          senderId: String(data.senderId || ''),
          senderName: String(data.senderName || 'Mwanachama'),
          senderPhoto: String(data.senderPhoto || ''),
          text: String(data.text || ''),
          attachmentType: (
            data.attachmentType === 'image' ||
            data.attachmentType === 'document' ||
            data.attachmentType === 'audio'
              ? data.attachmentType
              : 'none'
          ) as ChatMessage['attachmentType'],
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
          replyToId: String(data.replyToId || ''),
          replyToSenderName: String(data.replyToSenderName || ''),
          replyToPreview: String(data.replyToPreview || ''),
          isDeleted: Boolean(data.isDeleted),
          deletedForUids: Array.isArray(data.deletedForUids)
            ? data.deletedForUids.filter((u): u is string => typeof u === 'string')
            : [],
          createdAt: (data.createdAt as Timestamp) || null,
          updatedAt: (data.updatedAt as Timestamp) || null,
        };
      });

      setRawChatMessages(list);
      writeCachedChatMessages(uid, list);
      setLoadingChat(false);

      if (!initialChatLoadedRef.current) {
        knownChatIdsRef.current = new Set(list.map((m) => m.id));
        initialChatLoadedRef.current = true;
        return;
      }

      const groupReadCutoff = Math.max(todayStartMsRef.current, effectiveGroupReadMsRef.current);
      const newestIncoming = list.find((m) => {
        if (knownChatIdsRef.current.has(m.id)) return false;
        if (m.isDeleted || m.senderId === uid) return false;
        if (m.deletedForUids && m.deletedForUids.includes(uid)) return false;
        if (hasNotifiedEventId(`chat:${m.id}`)) return false;
        const msgMs = m.createdAt ? m.createdAt.toMillis() : Date.now();
        return msgMs >= todayStartMsRef.current && msgMs > groupReadCutoff;
      });
      list.forEach((m) => knownChatIdsRef.current.add(m.id));

      if (newestIncoming) {
        markNotifiedEventId(`chat:${newestIncoming.id}`, uid);
        const isViewingChat =
          activeTabRef.current === 'chat' &&
          mchartSubTabRef.current === 'messages' &&
          !selectedTopicIdRef.current &&
          typeof document !== 'undefined' &&
          !document.hidden;

        if (!isViewingChat) {
          playIncomingMessageSound();
          const tFn = trRef.current;
          const preview =
            newestIncoming.text.trim() ||
            (newestIncoming.attachmentType === 'audio'
              ? tFn('Alituma ujumbe wa sauti', 'Sent a voice note')
              : newestIncoming.attachmentType === 'image'
                ? tFn('Alituma picha mpya', 'Sent a new photo')
                : `📄 ${newestIncoming.attachmentName || tFn('Alituma nyaraka', 'Sent a document')}`);
          const alertTitle = `${newestIncoming.senderName} · Mchat Group`;
          const incomingMs = newestIncoming.createdAt ? newestIncoming.createdAt.toMillis() : Date.now();

          if (typeof document !== 'undefined' && !document.hidden) {
            upsertPopRef.current({
              id: 'pop:mchart_group',
              source: 'mchart_group',
              platform: 'whatsapp',
              title: `${newestIncoming.senderName} · ${mchartGroupNameRef.current || 'Mchat Group'}`,
              sourceLabel: 'Mchat Group',
              body: preview.slice(0, 140),
              avatarName: newestIncoming.senderName,
              avatarPhoto: newestIncoming.senderPhoto || '',
              actorUid: newestIncoming.senderId || undefined,
              thumbnailUrl:
                newestIncoming.attachmentType === 'image' ? newestIncoming.attachmentUrl : undefined,
              timestampMs: incomingMs,
              target: {
                tab: 'chat',
                mchartSubTab: 'messages',
              },
            });
          }
          void sendPhoneNotification({
            title: alertTitle,
            body: preview.slice(0, 140),
            url: '/?tab=mchart&view=messages',
            tag: 'malosha-chat-msg',
            timestampMs: incomingMs,
            badgeCount: Math.max(1, totalAppUnreadCountRef.current + 1),
          });
        }
      }
    };

    const startSubscription = () => {
      if (disposed) return;
      clearRetry();
      if (activeUnsub) {
        activeUnsub();
        activeUnsub = null;
      }
      if (isFirestoreQuotaCooldownActive()) {
        setLoadingChat(false);
        return;
      }
      activeUnsub = onSnapshot(
        q,
        (snapshot) => {
          retryCount = 0;
          handleGroupDocs(snapshot);
        },
        (error) => {
          if (disposed) return;
          setLoadingChat(false);
          if (isQuotaExceededError(error)) {
            markFirestoreQuotaExceeded(error);
            return;
          }
          if ((error as { code?: string })?.code === 'permission-denied') {
            handleFirestoreError(error, OperationType.LIST, path);
            return;
          }
          retryCount = Math.min(retryCount + 1, 5);
          const delayMs = Math.min(15_000, 1200 * Math.pow(2, retryCount - 1));
          clearRetry();
          retryTimer = window.setTimeout(() => {
            startSubscription();
          }, delayMs);
        }
      );
    };

    startSubscription();

    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (isFirestoreQuotaCooldownActive()) return;
      if (!activeUnsub || retryTimer !== null) {
        retryCount = 0;
        startSubscription();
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
  }, [authReady, user?.uid, isSuspended, isBanned, activeTab, mchartSubTab, hasChatModule]);

  // Apply dynamic disappearing-messages filter in real time
  const chatMessages = useMemo(() => {
    const ttlSec = mchartGroupSettings.disappearAfterSeconds || 0;
    if (ttlSec <= 0) return rawChatMessages;
    const cutoffMs = nowTickMs - ttlSec * 1000;
    return rawChatMessages.filter((m) => !m.createdAt || m.createdAt.toMillis() >= cutoffMs);
  }, [rawChatMessages, mchartGroupSettings.disappearAfterSeconds, nowTickMs]);

  // Mchart Notes listener (ONLY when actively viewing the Notes/Slide sub-tab inside Mchat)
  const backfilledNoteVisibilityRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (isSuspended || isBanned || !hasChatModule || activeTab !== 'chat' || mchartSubTab !== 'notes') {
      if (isSuspended || isBanned || !user || !hasChatModule) {
        setMchartNotes([]);
      }
      setLoadingNotes(false);
      return;
    }
    if (!authReady) {
      if (cachedSession?.uid) return;
      setMchartNotes([]);
      setLoadingNotes(false);
      return;
    }
    if (!user) {
      setMchartNotes([]);
      setLoadingNotes(false);
      return;
    }
    const cachedForUid = readCachedMchartNotes(user.uid);
    if (cachedForUid.length > 0) {
      setMchartNotes((prev) => (prev.length > 0 ? prev : cachedForUid));
      setLoadingNotes(false);
    }
    const path = 'mchart_notes';

    const mapNoteDoc = (d: {
      id: string;
      data: () => Record<string, unknown>;
    }): MchartNote => {
      const data = d.data();
      const noteType =
        data.noteType === 'pdf' ||
        data.noteType === 'mixed' ||
        data.noteType === 'text' ||
        data.noteType === 'quiz'
          ? data.noteType
          : typeof data.pdfUrl === 'string' && data.pdfUrl
            ? 'mixed'
            : 'text';
      const visibility: 'public' | 'private' =
        data.visibility === 'private' ? 'private' : 'public';
      return {
        id: d.id,
        title: String(data.title || 'Note'),
        titleAlign: sanitizeNoteTitleAlign(
          typeof data.titleAlign === 'string' ? data.titleAlign : undefined
        ),
        subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
        presentationMode: data.presentationMode === 'pptx' ? 'pptx' : 'standard',
        pptxTheme: sanitizeNotePptxTheme(data.pptxTheme),
        body: String(data.body || ''),
        summary: String(data.summary || ''),
        fileName: String(data.fileName || 'malosha-note.pdf'),
        wordCount: Number(data.wordCount || 0),
        sortOrder:
          typeof data.sortOrder === 'number' && Number.isFinite(data.sortOrder)
            ? data.sortOrder
            : undefined,
        prerequisiteNoteId:
          typeof data.prerequisiteNoteId === 'string' ? data.prerequisiteNoteId : '',
        ...(typeof data.courseId === 'string' && data.courseId ? { courseId: data.courseId } : {}),
        ...(typeof data.courseTitle === 'string' && data.courseTitle
          ? { courseTitle: data.courseTitle }
          : {}),
        ...(typeof data.levelNumber === 'number' && data.levelNumber >= 1
          ? { levelNumber: data.levelNumber }
          : {}),
        ...(typeof data.sessionNumber === 'number' && data.sessionNumber >= 1
          ? { sessionNumber: data.sessionNumber }
          : {}),
        ...(data.lessonSlotKind === 'session' ||
        data.lessonSlotKind === 'level_exam' ||
        data.lessonSlotKind === 'carry_exam' ||
        data.lessonSlotKind === 'final_exam'
          ? { lessonSlotKind: data.lessonSlotKind }
          : {}),
        quiz: data.quiz ? sanitizeNoteQuizConfig(data.quiz) : null,
        authorId: String(data.authorId || ''),
        authorName: String(data.authorName || 'Mmiliki'),
        isPinned: Boolean(data.isPinned),
        isArchived: Boolean(data.isArchived),
        pdfUrl: typeof data.pdfUrl === 'string' ? data.pdfUrl : '',
        pdfFileName: typeof data.pdfFileName === 'string' ? data.pdfFileName : '',
        pdfSize: Number(data.pdfSize || 0),
        noteType,
        isLocked: Boolean(data.isLocked),
        lockedTargetMode: data.lockedTargetMode === 'selected' ? 'selected' : 'all',
        lockPrice: Number(data.lockPrice || 0),
        lockCurrency: typeof data.lockCurrency === 'string' ? data.lockCurrency : 'TZS',
        paymentInstructions:
          typeof data.paymentInstructions === 'string' ? data.paymentInstructions : '',
        visibility,
        createdAt: (data.createdAt as MchartNote['createdAt']) || null,
        updatedAt: (data.updatedAt as MchartNote['updatedAt']) || null,
      };
    };

    const handleNotesListUpdate = (list: MchartNote[]) => {
      setMchartNotes(list);
      writeCachedMchartNotes(user.uid, list);
      setLoadingNotes(false);

      if (!initialNotesLoadedRef.current) {
        knownNoteIdsRef.current = new Set(list.map((n) => n.id));
        initialNotesLoadedRef.current = true;
        return;
      }

      const notesCutoff = Math.max(todayStartMsRef.current, lastSeenNotesMsRef.current);
      const newestNote = list.find((n) => {
        if (knownNoteIdsRef.current.has(n.id)) return false;
        if (n.isArchived || n.visibility === 'private' || n.authorId === user?.uid) return false;
        if (readNoteIdsRef.current.has(n.id)) return false;
        if (hasNotifiedEventId(`note:${n.id}`)) return false;
        const ms = n.createdAt ? n.createdAt.toMillis() : Date.now();
        return ms >= todayStartMsRef.current && ms > notesCutoff;
      });
      list.forEach((n) => knownNoteIdsRef.current.add(n.id));

      if (newestNote) {
        markNotifiedEventId(`note:${newestNote.id}`, user?.uid || null);
        const isViewingNotes =
          activeTabRef.current === 'chat' &&
          mchartSubTabRef.current === 'notes' &&
          !selectedTopicIdRef.current &&
          typeof document !== 'undefined' &&
          !document.hidden;

        if (!isViewingNotes) {
          playIncomingMessageSound();
          const tFn = trRef.current;
          const alertTitle = tFn('Slide Mpya · Mchat', 'New Slide · Mchat');
          const noteMs = newestNote.createdAt ? newestNote.createdAt.toMillis() : Date.now();
          if (typeof document !== 'undefined' && !document.hidden) {
            upsertPopRef.current({
              id: 'pop:mchart_note',
              source: 'mchart_note',
              platform: 'whatsapp',
              title: newestNote.title,
              sourceLabel: 'Mchat Slide',
              body: newestNote.summary || newestNote.body.slice(0, 130) || tFn('Slide mpya imeongezwa.', 'New slide added.'),
              avatarName: newestNote.authorName || 'Mmiliki',
              actorUid: newestNote.authorId || undefined,
              timestampMs: noteMs,
              target: {
                tab: 'chat',
                mchartSubTab: 'notes',
              },
            });
          }
          void sendPhoneNotification({
            title: alertTitle,
            body: newestNote.title,
            url: '/?tab=mchart&view=notes',
            tag: 'malosha-mchart-note',
            timestampMs: noteMs,
            badgeCount: Math.max(1, totalAppUnreadCountRef.current + 1),
          });
        }
      }
    };

    if (isAdmin) {
      const qAdmin = query(
        collection(db, path),
        orderBy('createdAt', 'desc'),
        limit(45)
      );
      let backfillTimer: number | null = null;
      let disposed = false;
      const pendingBackfillIds: string[] = [];

      const flushPendingBackfills = async () => {
        await whenFirestoreConnected;
        while (!disposed && pendingBackfillIds.length > 0) {
          const noteId = pendingBackfillIds.shift();
          if (!noteId || !auth.currentUser) continue;
          await updateDoc(doc(db, path, noteId), { visibility: 'public' }).catch(() => {});
        }
      };

      const unsub = onSnapshot(
        qAdmin,
        (snapshot) => {
          let queuedNew = false;
          snapshot.docs.forEach((d) => {
            const rawVis = d.data().visibility;
            if (
              rawVis !== 'public' &&
              rawVis !== 'private' &&
              !backfilledNoteVisibilityRef.current.has(d.id)
            ) {
              backfilledNoteVisibilityRef.current.add(d.id);
              pendingBackfillIds.push(d.id);
              queuedNew = true;
            }
          });
          if (queuedNew && backfillTimer === null) {
            backfillTimer = window.setTimeout(() => {
              backfillTimer = null;
              void flushPendingBackfills();
            }, 2000);
          }
          const list = snapshot.docs.map((d) => mapNoteDoc(d));
          handleNotesListUpdate(list);
        },
        (error) => {
          setLoadingNotes(false);
          if ((error as { code?: string })?.code === 'permission-denied') {
            handleFirestoreError(error, OperationType.LIST, path);
          }
        }
      );
      return () => {
        disposed = true;
        if (backfillTimer !== null) {
          window.clearTimeout(backfillTimer);
        }
        unsub();
      };
    }

    let publicNotes: MchartNote[] = [];
    let ownNotes: MchartNote[] = [];
    let publicReady = false;
    let ownReady = false;

    const mergeAndPublish = () => {
      if (!publicReady && !ownReady) return;
      const byId = new Map<string, MchartNote>();
      publicNotes.forEach((n) => byId.set(n.id, n));
      ownNotes.forEach((n) => byId.set(n.id, n));
      const merged = Array.from(byId.values()).sort((a, b) => {
        const msA = a.createdAt ? a.createdAt.toMillis() : Number.MAX_SAFE_INTEGER;
        const msB = b.createdAt ? b.createdAt.toMillis() : Number.MAX_SAFE_INTEGER;
        return msB - msA;
      });
      handleNotesListUpdate(merged);
    };

    const qPublicOrdered = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    let unsubPublicFallback: (() => void) | null = null;
    const unsubPublic = onSnapshot(
      qPublicOrdered,
      (snapshot) => {
        publicNotes = snapshot.docs.map((d) => mapNoteDoc(d));
        publicReady = true;
        mergeAndPublish();
      },
      (error) => {
        if ((error as { code?: string })?.code === 'failed-precondition') {
          const qPublicUnordered = query(
            collection(db, path),
            where('visibility', '==', 'public'),
            limit(40)
          );
          unsubPublicFallback = onSnapshot(
            qPublicUnordered,
            (snapshot) => {
              publicNotes = snapshot.docs.map((d) => mapNoteDoc(d));
              publicReady = true;
              mergeAndPublish();
            },
            (fallbackErr) => {
              setLoadingNotes(false);
              if ((fallbackErr as { code?: string })?.code === 'permission-denied') {
                handleFirestoreError(fallbackErr, OperationType.LIST, path);
              }
            }
          );
          return;
        }
        setLoadingNotes(false);
        if ((error as { code?: string })?.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      }
    );

    const qOwn = query(
      collection(db, path),
      where('authorId', '==', user.uid),
      limit(25)
    );
    const unsubOwn = onSnapshot(
      qOwn,
      (snapshot) => {
        ownNotes = snapshot.docs.map((d) => mapNoteDoc(d));
        ownReady = true;
        mergeAndPublish();
      },
      () => {
        ownReady = true;
        mergeAndPublish();
      }
    );

    return () => {
      unsubPublic();
      unsubPublicFallback?.();
      unsubOwn();
    };
  }, [authReady, user?.uid, isAdmin, isSuspended, isBanned, activeTab, mchartSubTab, hasChatModule]);

  const isKickedFromGroup = useMemo(
    () => Boolean(user?.uid && !isAdmin && mchartGroupSettings.kickedUids.includes(user.uid)),
    [user?.uid, isAdmin, mchartGroupSettings.kickedUids]
  );

  const selfGroupReadMs = useMemo(() => {
    if (!user?.uid) return 0;
    const match = groupReadCursors.find((c) => c.uid === user.uid);
    return match?.lastReadAt ? match.lastReadAt.toMillis() : 0;
  }, [groupReadCursors, user?.uid]);

  const effectiveGroupReadMs = useMemo(
    () => Math.max(lastSeenChatMs, selfGroupReadMs, todayStartMs),
    [lastSeenChatMs, selfGroupReadMs, todayStartMs]
  );
  effectiveGroupReadMsRef.current = effectiveGroupReadMs;

  const markGroupMessagesSeen = useCallback(() => {
    let latestMs = Date.now();
    chatMessages.forEach((m) => {
      const ms = m.createdAt ? m.createdAt.toMillis() : 0;
      if (ms > latestMs) latestMs = ms;
    });
    const targetMs = latestMs + 500;
    setLastSeenChatMs((prev) => {
      const next = Math.max(prev, targetMs);
      try {
        window.localStorage.setItem(scopedStorageKey(CHAT_LAST_SEEN_KEY, user?.uid), String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    if (user) {
      void markGroupChatRead(
        user,
        userProfile?.displayName || user.displayName || 'Mwanachama',
        userProfile?.photoURL || user.photoURL || ''
      );
    }
    void dismissPhoneNotifications('malosha-chat-msg');
    removePopsWhere((p) => p.source === 'mchart_group');
  }, [chatMessages, user, userProfile?.displayName, userProfile?.photoURL, removePopsWhere]);

  const markNotesSeen = useCallback(() => {
    let latestMs = Date.now() + 1000;
    mchartNotes.forEach((n) => {
      const ms = n.createdAt ? n.createdAt.toMillis() + 1000 : 0;
      if (ms > latestMs) latestMs = ms;
    });
    setLastSeenNotesMs((prev) => {
      const next = Math.max(prev, latestMs);
      try {
        window.localStorage.setItem(scopedStorageKey(NOTES_LAST_SEEN_KEY, user?.uid), String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
    void dismissPhoneNotifications('malosha-mchart-note');
    removePopsWhere((p) => p.source === 'mchart_note');
  }, [mchartNotes, user?.uid, removePopsWhere]);

  const markNoteRead = useCallback(
    (noteId: string) => {
      setReadNoteIds((prev) => {
        if (prev.has(noteId)) return prev;
        const next = new Set(prev);
        next.add(noteId);
        try {
          window.localStorage.setItem(
            scopedStorageKey(READ_NOTE_IDS_KEY, user?.uid),
            JSON.stringify(Array.from(next).slice(-200))
          );
        } catch {
          // Ignore storage failures
        }
        return next;
      });
      const nowPlus = Date.now() + 1000;
      setLastSeenNotesMs((prev) => {
        const next = Math.max(prev, nowPlus);
        try {
          window.localStorage.setItem(scopedStorageKey(NOTES_LAST_SEEN_KEY, user?.uid), String(next));
        } catch {
          // Ignore storage failures
        }
        return next;
      });
      void dismissPhoneNotifications('malosha-mchart-note');
      removePopsWhere((p) => p.source === 'mchart_note');
    },
    [user?.uid, removePopsWhere]
  );

  // Sync Group / Notes / DM read cursors ONLY when actively inside that specific Mchart view
  useEffect(() => {
    if (!isAppVisible || activeTab !== 'chat' || selectedTopicId) return;
    if (mchartSubTab === 'messages' && !loadingChat) {
      markGroupMessagesSeen();
    } else if (mchartSubTab === 'notes' && !loadingNotes) {
      markNotesSeen();
    } else if (mchartSubTab === 'direct' && activeDirectChatId) {
      removePopsWhere(
        (p) => p.source === 'mchart_dm' && p.target.chatId === activeDirectChatId
      );
      void dismissPhoneNotifications(`malosha-dm-${activeDirectChatId}`);
    }
  }, [
    isAppVisible,
    activeTab,
    mchartSubTab,
    activeDirectChatId,
    selectedTopicId,
    loadingChat,
    loadingNotes,
    markGroupMessagesSeen,
    markNotesSeen,
    removePopsWhere,
  ]);

  const unreadChatCount = useMemo(() => {
    if (!user || isSuspended || isKickedFromGroup) return 0;
    if (isAppVisible && activeTab === 'chat' && mchartSubTab === 'messages' && !selectedTopicId) {
      return 0;
    }
    const cutoff = Math.max(effectiveGroupReadMs, todayStartMs);
    return chatMessages.filter((m) => {
      if (m.isDeleted || m.senderId === user.uid) return false;
      if (m.deletedForUids && m.deletedForUids.includes(user.uid)) return false;
      const ms = m.createdAt ? m.createdAt.toMillis() : Date.now();
      return ms >= todayStartMs && ms > cutoff;
    }).length;
  }, [
    isAppVisible,
    activeTab,
    mchartSubTab,
    selectedTopicId,
    chatMessages,
    user,
    isSuspended,
    isKickedFromGroup,
    effectiveGroupReadMs,
    todayStartMs,
  ]);

  const unreadNotesCount = useMemo(() => {
    if (!user || isSuspended) return 0;
    if (isAppVisible && activeTab === 'chat' && mchartSubTab === 'notes' && !selectedTopicId) {
      return 0;
    }
    const cutoff = Math.max(lastSeenNotesMs, todayStartMs);
    return mchartNotes.filter((n) => {
      if (n.isArchived || n.visibility === 'private' || n.authorId === user.uid) return false;
      if (readNoteIds.has(n.id)) return false;
      const ms = n.createdAt ? n.createdAt.toMillis() : Date.now();
      return ms >= todayStartMs && ms > cutoff;
    }).length;
  }, [
    isAppVisible,
    activeTab,
    mchartSubTab,
    selectedTopicId,
    mchartNotes,
    user,
    isSuspended,
    lastSeenNotesMs,
    readNoteIds,
    todayStartMs,
  ]);

  const markBoardSeen = useCallback(
    (board: PrimaryBoard) => {
      let latestBoardMs = Date.now();
      topics.forEach((t) => {
        if (normalizeBoardCategory(t.category) !== board) return;
        const ms = t.createdAt ? t.createdAt.toMillis() : 0;
        if (ms > latestBoardMs) latestBoardMs = ms;
      });
      const nextTs = latestBoardMs + 500;
      setBoardLastSeen((prev) => {
        if (prev[board] >= nextTs) return prev;
        const next = { ...prev, [board]: nextTs };
        try {
          window.localStorage.setItem(
            scopedStorageKey(BOARD_LAST_SEEN_KEY, user?.uid),
            JSON.stringify(next)
          );
        } catch {
          // Ignore storage errors
        }
        return next;
      });
      const popSource: NotificationPopSource =
        board === 'Makala' ? 'makala' : board === 'Fursa' ? 'fursa' : 'kijiweni';
      if (board === 'Kijiweni') {
        setLiveNewsBannerCount(0);
      }
      removePopsWhere((p) => p.source === popSource);
    },
    [topics, user?.uid, removePopsWhere]
  );

  const markTopicRead = useCallback(
    (topicId: string) => {
      if (!topicId) return;
      setReadTopicIds((prev) => {
        if (prev.has(topicId)) return prev;
        const next = new Set(prev);
        next.add(topicId);
        try {
          window.localStorage.setItem(
            scopedStorageKey(READ_TOPIC_IDS_KEY, user?.uid),
            JSON.stringify(Array.from(next).slice(-300))
          );
        } catch {
          // Ignore storage errors
        }
        return next;
      });
      removePopsWhere((p) => p.target.topicId === topicId);
    },
    [user?.uid, removePopsWhere]
  );

  const markVotesSeen = useCallback(() => {
    let latestMs = Date.now();
    polls.forEach((p) => {
      const ms = p.createdAt ? p.createdAt.toMillis() : 0;
      if (ms > latestMs) latestMs = ms;
    });
    const nextMs = latestMs + 500;
    setVotesLastSeenMs((prev) => {
      const next = Math.max(prev, nextMs);
      try {
        window.localStorage.setItem(scopedStorageKey(VOTES_LAST_SEEN_KEY, user?.uid), String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    removePopsWhere((p) => p.source === 'mpoll');
  }, [polls, user?.uid, removePopsWhere]);

  const markPollRead = useCallback(
    (pollId: string) => {
      if (!pollId) return;
      setReadPollIds((prev) => {
        if (prev.has(pollId)) return prev;
        const next = new Set(prev);
        next.add(pollId);
        try {
          window.localStorage.setItem(
            scopedStorageKey(READ_POLL_IDS_KEY, user?.uid),
            JSON.stringify(Array.from(next).slice(-300))
          );
        } catch {
          // Ignore storage errors
        }
        return next;
      });
      removePopsWhere((p) => p.source === 'mpoll' && (!p.target.pollId || p.target.pollId === pollId));
    },
    [user?.uid, removePopsWhere]
  );

  const markVideosSeen = useCallback(() => {
    let latestMs = Date.now();
    videos.forEach((v) => {
      if (v.isArchived) return;
      const ms = v.createdAt ? v.createdAt.toMillis() : 0;
      if (ms > latestMs) latestMs = ms;
    });
    const nextMs = latestMs + 500;
    setVideosLastSeenMs((prev) => {
      const next = Math.max(prev, nextMs);
      try {
        window.localStorage.setItem(scopedStorageKey(VIDEO_LAST_SEEN_KEY, user?.uid), String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    removePopsWhere((p) => p.source === 'video');
  }, [videos, user?.uid, removePopsWhere]);

  // Real-time Private 1-on-1 Direct Chat threads listener (ONLY when Mchat is enabled)
  useEffect(() => {
    if (isSuspended || isBanned || !hasChatModule) {
      setDirectChats([]);
      setActiveDirectChatId(null);
      return;
    }
    if (!authReady) {
      if (cachedSession?.uid) return;
      setDirectChats([]);
      setActiveDirectChatId(null);
      return;
    }
    const uid = user?.uid;
    if (!uid) {
      setDirectChats([]);
      setActiveDirectChatId(null);
      return;
    }
    const cachedThreads = readCachedDirectChats(uid);
    if (cachedThreads.length > 0) {
      setDirectChats((prev) => (prev.length > 0 ? prev : cachedThreads));
    }

    const path = 'direct_chats';
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', uid),
      limit(25)
    );

    let disposed = false;
    let activeUnsub: (() => void) | null = null;
    let retryTimer: number | null = null;
    let retryCount = 0;

    const clearRetry = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const handleThreadDocs = (snapshot: {
      docs: Array<{ id: string; data: () => Record<string, unknown> }>;
    }) => {
      if (disposed) return;
      const list: DirectChatThread[] = snapshot.docs.map((d) => {
        const data = d.data();
        const pA = String(data.participantA || '');
        const pB = String(data.participantB || '');
        return {
          chatId: d.id,
          participantA: pA,
          participantB: pB,
          participants: [pA, pB],
          participantAName: String(data.participantAName || 'Mwanachama'),
          participantAPhoto: String(data.participantAPhoto || ''),
          participantBName: String(data.participantBName || 'Mwanachama'),
          participantBPhoto: String(data.participantBPhoto || ''),
          lastMessageText: String(data.lastMessageText || ''),
          lastSenderId: String(data.lastSenderId || ''),
          lastMessageAt: (data.lastMessageAt as Timestamp) || null,
          unreadCountA: Number(data.unreadCountA || 0),
          unreadCountB: Number(data.unreadCountB || 0),
          lastReadAtA: (data.lastReadAtA as Timestamp) || null,
          lastReadAtB: (data.lastReadAtB as Timestamp) || null,
          blockedByUids: Array.isArray(data.blockedByUids)
            ? data.blockedByUids.map((u) => String(u))
            : [],
          createdAt: (data.createdAt as Timestamp) || null,
          updatedAt: (data.updatedAt as Timestamp) || null,
        };
      });

      setDirectChats(list);
      writeCachedDirectChats(uid, list);

      if (!initialDmLoadedRef.current) {
        const map: Record<
          string,
          { msgMs: number; unread: number; lastSenderId: string; lastMessageText: string }
        > = {};
        list.forEach((t) => {
          const dmUnread = uid === t.participantA ? t.unreadCountA : t.unreadCountB;
          map[t.chatId] = {
            msgMs: t.lastMessageAt ? t.lastMessageAt.toMillis() : 0,
            unread: dmUnread,
            lastSenderId: t.lastSenderId,
            lastMessageText: t.lastMessageText,
          };
        });
        lastDmUpdateByThreadRef.current = map;
        initialDmLoadedRef.current = true;
        return;
      }

      // Notify user if another participant sent a newer DM while not viewing that exact DM room
      for (const t of list) {
        const msgMs = t.lastMessageAt ? t.lastMessageAt.toMillis() : 0;
        const dmUnread = uid === t.participantA ? t.unreadCountA : t.unreadCountB;
        const prev = lastDmUpdateByThreadRef.current[t.chatId];
        const hasNewTimestamp = msgMs > (prev?.msgMs || 0);
        const hasNewUnreadOrText =
          Boolean(t.lastSenderId && t.lastSenderId !== uid && t.lastMessageText) &&
          (!prev ||
            dmUnread > prev.unread ||
            (t.lastMessageText !== prev.lastMessageText && dmUnread > 0));

        if (hasNewTimestamp || hasNewUnreadOrText) {
          lastDmUpdateByThreadRef.current[t.chatId] = {
            msgMs: Math.max(msgMs, prev?.msgMs || 0),
            unread: dmUnread,
            lastSenderId: t.lastSenderId,
            lastMessageText: t.lastMessageText,
          };
          const resolvedMsgMs = msgMs > 0 ? msgMs : Date.now();
          const dmEventKey = `dm:${t.chatId}:${resolvedMsgMs}:${t.lastMessageText.slice(0, 32)}`;
          if (
            t.lastSenderId &&
            t.lastSenderId !== uid &&
            t.lastMessageText &&
            dmUnread > 0 &&
            resolvedMsgMs >= todayStartMsRef.current &&
            !hasNotifiedEventId(dmEventKey)
          ) {
            markNotifiedEventId(dmEventKey, uid);
            const isViewingThisDm =
              activeTabRef.current === 'chat' &&
              mchartSubTabRef.current === 'direct' &&
              activeDirectChatIdRef.current === t.chatId &&
              !selectedTopicIdRef.current &&
              typeof document !== 'undefined' &&
              !document.hidden;

            if (!isViewingThisDm) {
              playIncomingMessageSound();
              const senderName =
                t.lastSenderId === t.participantA ? t.participantAName : t.participantBName;
              const senderPhoto =
                t.lastSenderId === t.participantA ? t.participantAPhoto : t.participantBPhoto;
              const tFn = trRef.current;
              const alertTitle = `${senderName} · ${tFn('Ujumbe Binafsi', 'Private Message')}`;
              if (typeof document !== 'undefined' && !document.hidden) {
                upsertPopRef.current({
                  id: `pop:mchart_dm:${t.chatId}`,
                  source: 'mchart_dm',
                  platform: 'whatsapp',
                  title: senderName,
                  sourceLabel: 'Mchat DM',
                  body: t.lastMessageText.slice(0, 140),
                  avatarName: senderName,
                  avatarPhoto: senderPhoto || '',
                  actorUid: t.lastSenderId || undefined,
                  timestampMs: resolvedMsgMs,
                  unreadCount: dmUnread > 0 ? dmUnread : 1,
                  target: {
                    tab: 'chat',
                    mchartSubTab: 'direct',
                    chatId: t.chatId,
                  },
                });
              }
              void sendPhoneNotification({
                title: alertTitle,
                body: t.lastMessageText.slice(0, 140),
                url: `/?tab=mchart&view=direct&chat=${encodeURIComponent(t.chatId)}`,
                tag: `malosha-dm-${t.chatId}`,
                timestampMs: resolvedMsgMs,
                badgeCount: Math.max(1, totalAppUnreadCountRef.current + 1),
              });
            }
          }
        } else {
          lastDmUpdateByThreadRef.current[t.chatId] = {
            msgMs: Math.max(msgMs, prev?.msgMs || 0),
            unread: dmUnread,
            lastSenderId: t.lastSenderId,
            lastMessageText: t.lastMessageText,
          };
        }
      }
    };

    const startSubscription = () => {
      if (disposed) return;
      clearRetry();
      if (activeUnsub) {
        activeUnsub();
        activeUnsub = null;
      }
      if (isFirestoreQuotaCooldownActive()) return;
      activeUnsub = onSnapshot(
        q,
        (snapshot) => {
          retryCount = 0;
          handleThreadDocs(snapshot);
        },
        (error) => {
          if (disposed) return;
          if (isQuotaExceededError(error)) {
            markFirestoreQuotaExceeded(error);
            return;
          }
          if ((error as { code?: string })?.code === 'permission-denied') {
            handleFirestoreError(error, OperationType.LIST, path);
            return;
          }
          retryCount = Math.min(retryCount + 1, 5);
          const delayMs = Math.min(15_000, 1200 * Math.pow(2, retryCount - 1));
          clearRetry();
          retryTimer = window.setTimeout(() => {
            startSubscription();
          }, delayMs);
        }
      );
    };

    startSubscription();

    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (isFirestoreQuotaCooldownActive()) return;
      if (!activeUnsub || retryTimer !== null) {
        retryCount = 0;
        startSubscription();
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
  }, [authReady, user?.uid, isSuspended, isBanned, hasChatModule]);

  // Real-time 24h Mchart Photo Statuses (ONLY inside Mchat Direct Inbox)
  useEffect(() => {
    if (isSuspended || isBanned || !hasChatModule || activeTab !== 'chat' || mchartSubTab !== 'direct') {
      if (isSuspended || isBanned || !user || !hasChatModule) setMchartStatuses([]);
      setLoadingStatuses(false);
      return;
    }
    if (!authReady) {
      if (cachedSession?.uid) return;
      setMchartStatuses([]);
      setLoadingStatuses(false);
      return;
    }
    const uid = user?.uid;
    if (!uid) {
      setMchartStatuses([]);
      setLoadingStatuses(false);
      return;
    }
    const cachedSt = readCachedMchartStatuses(uid);
    if (cachedSt.length > 0) {
      setMchartStatuses((prev) => (prev.length > 0 ? prev : cachedSt));
      setLoadingStatuses(false);
    }
    const path = 'mchart_statuses';
    let membersList: MchartStatus[] = [];
    let targetedList: MchartStatus[] = [];
    let ownList: MchartStatus[] = [];

    const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): MchartStatus => {
      const data = d.data();
      const privacy: StatusPrivacyMode = data.privacy === 'selected' ? 'selected' : 'members';
      const mediaType: MchartStatus['mediaType'] =
        data.mediaType === 'video' ? 'video' : 'image';
      return {
        id: d.id,
        authorId: String(data.authorId || ''),
        authorName: String(data.authorName || 'Mwanachama'),
        authorPhoto: String(data.authorPhoto || ''),
        mediaType,
        imageUrl: String(data.imageUrl || ''),
        videoUrl: typeof data.videoUrl === 'string' ? data.videoUrl : '',
        durationSec: Number(data.durationSec || 0),
        caption: String(data.caption || ''),
        privacy,
        allowedViewerIds: Array.isArray(data.allowedViewerIds)
          ? data.allowedViewerIds.map(String)
          : [],
        audienceTokens: Array.isArray(data.audienceTokens)
          ? data.audienceTokens.map(String)
          : [],
        viewsCount: Number(data.viewsCount || 0),
        createdAt: (data.createdAt as Timestamp) || null,
        expiresAt: (data.expiresAt as Timestamp) || null,
      };
    };

    const mergeAndSet = () => {
      const byId = new Map<string, MchartStatus>();
      const now = Date.now();
      [...membersList, ...targetedList, ...ownList].forEach((s) => {
        if (!s.expiresAt || s.expiresAt.toMillis() > now) {
          byId.set(s.id, s);
        }
      });
      const mergedStatuses = Array.from(byId.values());
      setMchartStatuses(mergedStatuses);
      writeCachedMchartStatuses(uid, mergedStatuses);
      setLoadingStatuses(false);
    };

    if (isFirestoreQuotaCooldownActive()) {
      setLoadingStatuses(false);
      return;
    }

    const qMembers = query(
      collection(db, path),
      where('audienceTokens', 'array-contains', '__MEMBERS__'),
      limit(20)
    );
    const qTargeted = query(
      collection(db, path),
      where('audienceTokens', 'array-contains', uid),
      limit(20)
    );
    const qOwn = query(
      collection(db, path),
      where('authorId', '==', uid),
      limit(10)
    );

    const unsubMembers = onSnapshot(
      qMembers,
      (snap) => {
        membersList = snap.docs.map((docSnap) => mapDoc(docSnap));
        mergeAndSet();
      },
      (error) => {
        setLoadingStatuses(false);
        handleSnapshotObserverError(error, OperationType.LIST, path);
      }
    );

    const unsubTargeted = onSnapshot(
      qTargeted,
      (snap) => {
        targetedList = snap.docs.map((docSnap) => mapDoc(docSnap));
        mergeAndSet();
      },
      (error) => {
        setLoadingStatuses(false);
        handleSnapshotObserverError(error, OperationType.LIST, path);
      }
    );

    const unsubOwn = onSnapshot(
      qOwn,
      (snap) => {
        ownList = snap.docs.map((docSnap) => mapDoc(docSnap));
        mergeAndSet();
      },
      (error) => {
        setLoadingStatuses(false);
        handleSnapshotObserverError(error, OperationType.LIST, path);
      }
    );

    return () => {
      unsubMembers();
      unsubTargeted();
      unsubOwn();
    };
  }, [authReady, user?.uid, isSuspended, isBanned, activeTab, mchartSubTab, hasChatModule]);

  // Read shared photo + link/text from OS Share Sheet (Service Worker Cache or URL params) on launch or focus
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const consumeShareTargetCache = async () => {
      try {
        const url = new URL(window.location.href);
        const hasFlag = url.searchParams.get('share_target') === '1';
        const paramTitle = url.searchParams.get('title') || '';
        const paramText = url.searchParams.get('text') || '';
        const paramUrl = url.searchParams.get('url') || '';
        const hasUrlShareParams = Boolean(
          hasFlag && (paramTitle.trim() || paramText.trim() || paramUrl.trim())
        );

        let imgRes: Response | undefined;
        let metaRes: Response | undefined;
        let cache: Cache | null = null;
        if ('caches' in window) {
          cache = await window.caches.open('malosha-share-target-v1');
          imgRes = await cache.match('/_malosha_shared_image');
          metaRes = await cache.match('/_malosha_shared_meta');
        }

        if (!imgRes && !metaRes && !hasUrlShareParams) {
          if (hasFlag) {
            url.searchParams.delete('share_target');
            window.history.replaceState({}, '', url.toString());
          }
          return;
        }

        let sharedFile: File | null = null;
        if (imgRes) {
          const blob = await imgRes.blob();
          if (blob.size > 0) {
            const rawName = imgRes.headers.get('X-Malosha-Filename');
            const fileName = rawName ? decodeURIComponent(rawName) : 'picha-ya-simu.jpg';
            const mimeType = imgRes.headers.get('Content-Type') || blob.type || 'image/jpeg';
            sharedFile = new File([blob], fileName, { type: mimeType });
          }
          await cache?.delete('/_malosha_shared_image');
        }

        let metaTitle = hasUrlShareParams ? paramTitle : '';
        let metaText = hasUrlShareParams ? paramText : '';
        let metaUrl = hasUrlShareParams ? paramUrl : '';
        if (metaRes) {
          try {
            const meta = (await metaRes.json()) as {
              title?: string;
              text?: string;
              url?: string;
            };
            if (typeof meta.title === 'string' && meta.title.trim()) metaTitle = meta.title;
            if (typeof meta.text === 'string' && meta.text.trim()) metaText = meta.text;
            if (typeof meta.url === 'string' && meta.url.trim()) metaUrl = meta.url;
          } catch {
            // Ignore malformed meta
          }
          await cache?.delete('/_malosha_shared_meta');
        }

        const cleanTitleRaw = metaTitle.trim();
        const cleanUrlRaw = metaUrl.trim();
        const cleanTextRaw = metaText.trim();

        const titleIsJustUrl = /^https?:\/\/\S+$/i.test(cleanTitleRaw);
        const resolvedTitle = titleIsJustUrl ? '' : cleanTitleRaw.slice(0, 140);
        const resolvedUrl = cleanUrlRaw || (titleIsJustUrl ? cleanTitleRaw : '');

        const bodyParts: string[] = [];
        if (cleanTextRaw) {
          bodyParts.push(cleanTextRaw);
        }
        if (resolvedUrl && !cleanTextRaw.includes(resolvedUrl)) {
          bodyParts.push(resolvedUrl);
        }
        const resolvedText = bodyParts.join('\n\n').trim();

        if (hasFlag || paramTitle || paramText || paramUrl) {
          url.searchParams.delete('share_target');
          url.searchParams.delete('title');
          url.searchParams.delete('text');
          url.searchParams.delete('url');
          window.history.replaceState({}, '', url.toString());
        }

        if (sharedFile || resolvedTitle || resolvedText) {
          setSelectedTopicId(null);
          setActiveTab('kijiweni');
          setSelectedCategory('Kijiweni');
          setSharedKijiweniPayload({
            id: Date.now(),
            file: sharedFile,
            title: resolvedTitle,
            text: resolvedText,
          });
        }
      } catch {
        // Ignore cache read failures
      }
    };

    void consumeShareTargetCache();

    const handleVisibleOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void consumeShareTargetCache();
      }
    };
    window.addEventListener('focus', handleVisibleOrFocus);
    document.addEventListener('visibilitychange', handleVisibleOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibleOrFocus);
      document.removeEventListener('visibilitychange', handleVisibleOrFocus);
    };
  }, []);

  // One-time Active Platform Member Directory loader (ONLY inside Mchat tab when Mchat enabled, bounded to 60)
  useEffect(() => {
    if (isBanned || !hasChatModule) {
      setMemberDirectoryList([]);
      return;
    }
    if (!authReady || !user || activeTab !== 'chat') {
      if (!user) setMemberDirectoryList([]);
      return;
    }
    const cachedDir = readCachedMemberDirectory(user.uid);
    if (cachedDir.length > 0) {
      setMemberDirectoryList((prev) => (prev.length > 0 ? prev : cachedDir));
      return;
    }
    if (!memberDirectoryRequested) {
      return;
    }

    if (isFirestoreQuotaCooldownActive()) return;
    const path = 'member_directory';
    const q = query(
      collection(db, path),
      where('isActive', '==', true),
      limit(60)
    );
    let cancelled = false;

    void getDocs(q)
      .then((snapshot) => {
        if (cancelled) return;
        const list: MemberDirectoryCandidate[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'Mwanachama'),
            photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
            verificationBadge: normalizeVerificationBadge(data.verificationBadge),
          };
        });
        setMemberDirectoryList(list);
        writeCachedMemberDirectory(user.uid, list);
      })
      .catch((error) => {
        if (!cancelled) {
          handleSnapshotObserverError(error, OperationType.LIST, path);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid, isBanned, activeTab, hasChatModule, memberDirectoryRequested]);

  const memberDirectoryCandidates = useMemo<MemberDirectoryCandidate[]>(() => {
    const map = new Map<string, MemberDirectoryCandidate>();
    const addCandidate = (
      uid: string,
      name: string,
      photo: string,
      badge?: MemberDirectoryCandidate['verificationBadge']
    ) => {
      if (!uid || (user && uid === user.uid)) return;
      const existing = map.get(uid);
      if (!existing) {
        map.set(uid, {
          uid,
          displayName: name || 'Mwanachama',
          photoURL: photo || '',
          ...(badge && badge !== 'none' ? { verificationBadge: badge } : {}),
        });
      } else {
        if ((!existing.photoURL || existing.photoURL === '') && photo) {
          existing.photoURL = photo;
        }
        if (existing.displayName === 'Mwanachama' && name && name !== 'Mwanachama') {
          existing.displayName = name;
        }
        if ((!existing.verificationBadge || existing.verificationBadge === 'none') && badge && badge !== 'none') {
          existing.verificationBadge = badge;
        }
      }
    };

    memberDirectoryList.forEach((m) =>
      addCandidate(m.uid, m.displayName, m.photoURL, m.verificationBadge)
    );
    directChats.forEach((t) => {
      if (!user) return;
      const selfIsA = user.uid === t.participantA;
      addCandidate(
        selfIsA ? t.participantB : t.participantA,
        selfIsA ? t.participantBName : t.participantAName,
        selfIsA ? t.participantBPhoto : t.participantAPhoto
      );
    });
    chatMessages.forEach((m) => addCandidate(m.senderId, m.senderName, m.senderPhoto));
    topics.forEach((t) => addCandidate(t.authorId, t.authorName, t.authorPhoto));
    videos.forEach((v) => addCandidate(v.authorId, v.authorName, v.authorPhoto));

    return Array.from(map.values());
  }, [memberDirectoryList, directChats, chatMessages, topics, videos, user]);

  const unreadDirectCount = useMemo(() => {
    if (!user) return 0;
    return directChats.reduce((sum, t) => {
      if (
        isAppVisible &&
        activeTab === 'chat' &&
        mchartSubTab === 'direct' &&
        activeDirectChatId === t.chatId &&
        !selectedTopicId
      ) {
        return sum;
      }
      const count = user.uid === t.participantA ? t.unreadCountA : t.unreadCountB;
      if (count <= 0) return sum;
      const msgMs = t.lastMessageAt
        ? t.lastMessageAt.toMillis()
        : t.updatedAt
          ? t.updatedAt.toMillis()
          : 0;
      if (msgMs < todayStartMs) return sum;
      return sum + count;
    }, 0);
  }, [isAppVisible, user, directChats, activeTab, mchartSubTab, activeDirectChatId, selectedTopicId, todayStartMs]);

  const unreadCounts: NavUnreadCounts = useMemo(() => {
    const countBoard = (board: PrimaryBoard): number => {
      const cutoff = Math.max(boardLastSeen[board] || 0, todayStartMs);
      return topics.filter((t) => {
        if (t.id.startsWith('live_news_')) return false;
        if (t.status === 'private' || t.status === 'archived') return false;
        if (normalizeBoardCategory(t.category) !== board) return false;
        if (user?.uid && t.authorId === user.uid && !t.isAiNews && !t.newsSource) return false;
        if (readTopicIds.has(t.id)) return false;
        const createdMs = t.createdAt ? t.createdAt.toMillis() : Date.now();
        return createdMs >= todayStartMs && createdMs > cutoff;
      }).length;
    };

    const videoCutoff = Math.max(videosLastSeenMs, todayStartMs);
    const unreadVideoCount = videos.filter((v) => {
      if (v.isArchived) return false;
      if (user?.uid && v.authorId === user.uid) return false;
      const ms = v.createdAt ? v.createdAt.toMillis() : Date.now();
      return ms >= todayStartMs && ms > videoCutoff;
    }).length;

    const votesCutoff = Math.max(votesLastSeenMs, todayStartMs);
    const unvotedOpenPollsCount = polls.filter((p) => {
      if (isPollHiddenFromPublic(p)) return false;
      if (!isPollEffectivelyOpen(p)) return false;
      if (user?.uid && (userPollBallots[p.id] || p.createdBy === user.uid)) return false;
      if (readPollIds.has(p.id)) return false;
      const ms = p.createdAt ? p.createdAt.toMillis() : Date.now();
      return ms >= todayStartMs && ms > votesCutoff;
    }).length;

    return {
      kijiweni: hasKijiweniModule ? countBoard('Kijiweni') + liveNewsBannerCount : 0,
      video: isSuspended || !hasVideoModule ? 0 : unreadVideoCount,
      fursa: isSuspended || !hasFursaModule ? 0 : countBoard('Fursa'),
      makala: isSuspended || !hasMakalaModule ? 0 : countBoard('Makala'),
      chat:
        isSuspended || !hasChatModule
          ? 0
          : unreadChatCount + unreadNotesCount + unreadDirectCount,
      votes: isSuspended || !hasVotesModule ? 0 : unvotedOpenPollsCount,
    };
  }, [
    isSuspended,
    hasKijiweniModule,
    hasVideoModule,
    hasFursaModule,
    hasMakalaModule,
    hasChatModule,
    hasVotesModule,
    boardLastSeen,
    topics,
    videos,
    videosLastSeenMs,
    votesLastSeenMs,
    user?.uid,
    readTopicIds,
    readPollIds,
    unreadChatCount,
    unreadNotesCount,
    unreadDirectCount,
    polls,
    userPollBallots,
    todayStartMs,
    liveNewsBannerCount,
  ]);

  const effectiveUserNotifications = useMemo(
    () =>
      userNotifications.map((n) =>
        !n.isRead && optimisticReadUserNotifIds.has(n.id) ? { ...n, isRead: true } : n
      ),
    [userNotifications, optimisticReadUserNotifIds]
  );

  const unreadRepliesModCount = useMemo(
    () =>
      effectiveUserNotifications.filter((n) => {
        if (n.isRead) return false;
        const ms = n.createdAt ? n.createdAt.toMillis() : Date.now();
        return ms >= todayStartMs;
      }).length,
    [effectiveUserNotifications, todayStartMs]
  );

  // Real-time owner-controlled navigation setting (subscribed immediately so hidden modules never flash on login)
  useEffect(() => {
    const unsub = subscribeSiteNavSettings((settings) => {
      setOwnerAllowedModules(settings.ownerAllowedModules);
      setHideVideoTabForUsers(settings.hideVideoTabForUsers);
      setHideMpollTabForUsers(Boolean(settings.hideMpollTabForUsers));
      const hideGoogle = Boolean(settings.hideGoogleSignInForUsers);
      setHideGoogleSignInForUsers(hideGoogle);
      setSiteNavLoaded(true);
      try {
        window.localStorage.setItem(MALOSHA_HIDE_GOOGLE_CACHE_KEY, hideGoogle ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
    });
    return () => unsub();
  }, []);

  // Real-time owner/assistant-controlled AI Autopilot & 24/7 Live Sync config
  useEffect(() => {
    const unsub = subscribeAiAutopilotSettings((settings) => {
      setAiAutopilotSettings(settings);
      setAiAutopilotLoaded(true);
    });
    return () => unsub();
  }, []);

  // Real-time M-Ai Access Lock & Per-Member Permissions
  useEffect(() => {
    return subscribeAiAccessSettings((next) => setAiAccessSettings(next));
  }, []);

  useEffect(() => {
    if (!authReady || !user?.uid) {
      setMyAiAccessRequest(null);
      return;
    }
    const allowed = hasUserMaloshaAiAccess(user.email, user.uid, aiAccessSettings, isAdmin);
    if (allowed) {
      setMyAiAccessRequest(null);
      return;
    }
    return subscribeMyAiAccessRequest(user.uid, (req) => setMyAiAccessRequest(req));
  }, [authReady, user?.uid, user?.email, aiAccessSettings, isAdmin]);

  const initialMNewsSyncedForUidRef = useRef<string>('');
  useEffect(() => {
    if (!authReady || !user || !aiAutopilotLoaded) return;
    if (!isAdmin && !isAiNewsAssistantEmail(user.email)) return;
    const disabledIds = aiAutopilotSettings.disabledMnewsSourceIds || [];
    const customSources = aiAutopilotSettings.customMnewsSources || [];
    if (disabledIds.length === 0 && customSources.length === 0) return;
    const sig = `${user.uid}:${disabledIds.join(',')}:${customSources.map((s) => `${s.id}:${s.enabled}`).join(',')}`;
    if (initialMNewsSyncedForUidRef.current === sig) return;
    initialMNewsSyncedForUidRef.current = sig;
    void (async () => {
      try {
        const idToken = await user.getIdToken();
        const { syncMNewsConfigToBackend } = await import('./services/aiAutoPublishService');
        await syncMNewsConfigToBackend({
          idToken,
          disabledIds,
          customSources,
          refresh: false,
        });
      } catch {
        // non-fatal
      }
    })();
  }, [authReady, user, isAdmin, aiAutopilotLoaded, aiAutopilotSettings.disabledMnewsSourceIds, aiAutopilotSettings.customMnewsSources]);

  // Cached global platform lock check (ONLY when signed in)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribePlatformLockSettings((settings) => {
      setPlatformLock(settings);
      setPlatformLockLoaded(true);
    });
    return () => unsub();
  }, [authReady, user?.uid]);

  // Cached global custom notification sound (ONLY when signed in)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeNotificationSoundSettings((settings) => {
      setNotificationSoundSettings(settings);
      setConfiguredNotificationSound({
        soundUrl: settings.soundUrl,
        soundName: settings.soundName,
      });
    });
    return () => unsub();
  }, [authReady, user?.uid]);

  // Cached global Header decoration theme (ONLY when signed in)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeHeaderThemeSettings((settings) => {
      setHeaderTheme(settings);
      try {
        window.localStorage.setItem('malosha_header_theme_cache_v1', JSON.stringify(settings));
      } catch {
        // ignore storage error
      }
    });
    return () => unsub();
  }, [authReady, user?.uid]);

  const handlePublishHeaderTheme = useCallback(
    async (nextTheme: HeaderThemeSettings) => {
      if (!user?.uid || !isAdmin) return;
      const saved = await saveHeaderThemeSettings(user.uid, nextTheme);
      setHeaderTheme(saved);
      try {
        window.localStorage.setItem('malosha_header_theme_cache_v1', JSON.stringify(saved));
      } catch {
        // ignore storage error
      }
    },
    [user?.uid, isAdmin]
  );

  const handleResetHeaderTheme = useCallback(async () => {
    if (!user?.uid || !isAdmin) return;
    const saved = await resetHeaderThemeSettings(user.uid);
    setHeaderTheme(saved);
    try {
      window.localStorage.setItem('malosha_header_theme_cache_v1', JSON.stringify(saved));
    } catch {
      // ignore storage error
    }
  }, [user?.uid, isAdmin]);

  const handleUpdateNotificationSound = useCallback(
    async (payload: { soundUrl: string; soundName: string; durationSec?: number }) => {
      if (!user?.uid || !isAdmin) return;
      await updateNotificationSoundSettings(user.uid, payload);
      showToast(
        payload.soundUrl
          ? tr(
              'Sauti mpya ya arifa imehifadhiwa kwenye database na inatumika pote!',
              'Custom notification sound saved to database and active everywhere!'
            )
          : tr(
              'Sauti ya kawaida ya Malosha imerejeshwa kwenye database.',
              'Default Malosha notification sound restored.'
            )
      );
    },
    [user?.uid, isAdmin, showToast, tr]
  );

  // Cached Owner Business Showcase visibility setting (ONLY when signed in)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeBusinessShowcaseSettings((settings) => {
      setBusinessShowcaseSettings(settings);
    });
    return () => unsub();
  }, [authReady, user?.uid]);

  // Cached global Kijiweni Appearance Studio settings (ONLY when signed in)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeKijiweniAppearanceSettings((settings) => {
      setKijiweniAppearance(settings);
    });
    return () => unsub();
  }, [authReady, user?.uid]);

  const handleSaveKijiweniAppearance = useCallback(
    async (settings: KijiweniAppearanceSettings) => {
      if (!user?.uid || !isAdmin) return;
      const saved = await saveKijiweniAppearanceSettings(user.uid, settings);
      setKijiweniAppearance(saved);
    },
    [user?.uid, isAdmin]
  );

  const handleResetKijiweniAppearance = useCallback(async () => {
    if (!user?.uid || !isAdmin) return;
    const reset = await resetKijiweniAppearanceSettings(user.uid);
    setKijiweniAppearance(reset || { ...DEFAULT_KIJIWENI_APPEARANCE });
  }, [user?.uid, isAdmin]);

  // Cached Owner Business Ads (ONLY when signed in)
  useEffect(() => {
    if (!authReady || !user) {
      if (!user) setBusinessAds([]);
      return;
    }
    const unsub = subscribeBusinessAds(isAdmin, (ads) => {
      setBusinessAds(ads);
    });
    return () => unsub();
  }, [authReady, user?.uid, isAdmin]);

  const activeBusinessAds = useMemo(
    () => businessAds.filter((ad) => ad.isActive),
    [businessAds]
  );

  const unseenBusinessAdsCount = useMemo(() => {
    if (
      activeBusinessAds.length === 0 ||
      (businessShowcaseSettings.hideBusinessIcon && businessShowcaseSettings.hideBusinessIconInMchart)
    ) {
      return 0;
    }
    return activeBusinessAds.filter((ad) => !seenBusinessAdIds.has(ad.adId)).length;
  }, [
    businessShowcaseSettings.hideBusinessIcon,
    businessShowcaseSettings.hideBusinessIconInMchart,
    activeBusinessAds,
    seenBusinessAdIds,
  ]);

  const hasUnseenBusinessAds = unseenBusinessAdsCount > 0;

  const handleMarkBusinessAdsSeen = useCallback(() => {
    const activeIds = activeBusinessAds.map((ad) => ad.adId).filter(Boolean);
    if (activeIds.length === 0) return;
    setSeenBusinessAdIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      activeIds.forEach((id) => {
        if (!next.has(id)) {
          next.add(id);
          changed = true;
        }
      });
      if (!changed) return prev;
      try {
        window.localStorage.setItem(
          scopedStorageKey(SEEN_BUSINESS_AD_IDS_KEY, activeUidRef.current),
          JSON.stringify(Array.from(next).slice(-200))
        );
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, [activeBusinessAds]);

  const applyBusinessShowcaseVisibility = useCallback(
    async (
      nextHide: boolean,
      nextHideMchart: boolean,
      successSw: string,
      successEn: string
    ) => {
      if (!user?.uid || !isAdmin) return;
      const prev = businessShowcaseSettings;
      const optimistic: BusinessShowcaseSettings = {
        hideBusinessIcon: nextHide,
        hideBusinessIconInMchart: nextHideMchart,
        updatedBy: user.uid,
        updatedAt: prev.updatedAt,
      };
      setBusinessShowcaseSettings(optimistic);
      writeCachedBusinessShowcaseSettings(optimistic);
      try {
        await updateBusinessShowcaseSettings(user.uid, {
          hideBusinessIcon: nextHide,
          hideBusinessIconInMchart: nextHideMchart,
        });
        showToast(tr(successSw, successEn));
      } catch (err) {
        if (isQuotaExceededError(err) || isFirestoreQuotaCooldownActive()) {
          showToast(tr(successSw, successEn));
          return;
        }
        setBusinessShowcaseSettings(prev);
        writeCachedBusinessShowcaseSettings(prev);
        showToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuhifadhi muonekano wa icon.', 'Failed to update business icon visibility.'),
          'error'
        );
      }
    },
    [user?.uid, isAdmin, businessShowcaseSettings, showToast, tr]
  );

  const handleToggleHideBusinessIcon = useCallback(async () => {
    const nextHide = !businessShowcaseSettings.hideBusinessIcon;
    await applyBusinessShowcaseVisibility(
      nextHide,
      businessShowcaseSettings.hideBusinessIconInMchart,
      nextHide
        ? 'Icon ya biashara imefichwa Kijiweni, Fursa na Makala.'
        : 'Icon ya biashara sasa inaonekana Kijiweni, Fursa na Makala.',
      nextHide
        ? 'Business icon hidden on Kijiweni, Fursa & Makala.'
        : 'Business icon is now visible on Kijiweni, Fursa & Makala.'
    );
  }, [
    businessShowcaseSettings.hideBusinessIcon,
    businessShowcaseSettings.hideBusinessIconInMchart,
    applyBusinessShowcaseVisibility,
  ]);

  const handleToggleHideBusinessIconInMchart = useCallback(async () => {
    const nextHideMchart = !businessShowcaseSettings.hideBusinessIconInMchart;
    await applyBusinessShowcaseVisibility(
      businessShowcaseSettings.hideBusinessIcon,
      nextHideMchart,
      nextHideMchart
        ? 'Icon ya biashara imefichwa kwenye Mchart (makundi na DM).'
        : 'Icon ya biashara sasa inaonekana kwenye makundi na DM za Mchart.',
      nextHideMchart
        ? 'Business icon hidden inside Mchart.'
        : 'Business icon is now visible across all groups and DMs in Mchart.'
    );
  }, [
    businessShowcaseSettings.hideBusinessIcon,
    businessShowcaseSettings.hideBusinessIconInMchart,
    applyBusinessShowcaseVisibility,
  ]);

  const handleSetAllBusinessIconsHidden = useCallback(
    async (hideAll: boolean) => {
      await applyBusinessShowcaseVisibility(
        hideAll,
        hideAll,
        hideAll
          ? 'Icon ya biashara imefichwa KOTE (Kijiweni, Fursa, Makala na Mchart).'
          : 'Icon ya biashara sasa inaonekana KOTE (Kijiweni na Mchart).',
        hideAll
          ? 'Business icon is now hidden EVERYWHERE (Kijiweni & Mchart).'
          : 'Business icon is now visible EVERYWHERE (Kijiweni & Mchart).'
      );
    },
    [applyBusinessShowcaseVisibility]
  );

  const handleCreateBusinessAd = useCallback(
    async (input: BusinessAdInput) => {
      if (!user?.uid || !isAdmin) return;
      await createBusinessAd(user.uid, input);
      showToast(tr('Tangazo jipya la biashara limechapishwa Kijiweni!', 'New business ad published!'));
    },
    [user?.uid, isAdmin, showToast, tr]
  );

  const handleUpdateBusinessAd = useCallback(
    async (adId: string, input: BusinessAdInput) => {
      if (!user?.uid || !isAdmin) return;
      await updateBusinessAd(user.uid, adId, input);
      showToast(tr('Taarifa za biashara zimesasishwa!', 'Business ad updated!'));
    },
    [user?.uid, isAdmin, showToast, tr]
  );

  const handleToggleBusinessAdActive = useCallback(
    async (adId: string, nextActive: boolean) => {
      if (!user?.uid || !isAdmin) return;
      await toggleBusinessAdActive(user.uid, adId, nextActive);
      showToast(
        nextActive
          ? tr('Tangazo la biashara limewashwa Kijiweni.', 'Business ad is now active.')
          : tr('Tangazo la biashara limefichwa kwa muda.', 'Business ad hidden.')
      );
    },
    [user?.uid, isAdmin, showToast, tr]
  );

  const handleDeleteBusinessAd = useCallback(
    async (adId: string) => {
      if (!user?.uid || !isAdmin) return;
      await deleteBusinessAd(adId);
      showToast(tr('Tangazo la biashara limefutwa kabisa.', 'Business ad deleted.'));
    },
    [user?.uid, isAdmin, showToast, tr]
  );

  // Auto-unlock entire platform when verified owner opens the email unlock link (?unlock_platform=...)
  useEffect(() => {
    if (!pendingPlatformUnlockToken || !authReady || !platformLockLoaded) return;
    if (!user || !isAdmin) return;
    let cancelled = false;
    setUnlockingPlatformBusy(true);
    void unlockEntirePlatform(user, pendingPlatformUnlockToken)
      .then(() => {
        if (cancelled) return;
        setPendingPlatformUnlockToken('');
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.delete('unlock_platform');
          window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
        }
        showToast(
          tr(
            'Jukwaa lote limefunguliwa kikamilifu kupitia kiungo cha email!',
            'Entire platform unlocked successfully via your email link!'
          )
        );
      })
      .catch((err) => {
        if (!cancelled) {
          showToast(
            err instanceof Error
              ? err.message
              : tr('Imeshindwa kufungua jukwaa.', 'Failed to unlock platform.'),
            'error'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setUnlockingPlatformBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pendingPlatformUnlockToken, authReady, platformLockLoaded, user, isAdmin, showToast, tr]);

  const refreshPlatformUsersCount = useCallback(async () => {
    setLoadingUsersCount(true);
    try {
      const count = await fetchPlatformUsersCount(isAdminRef.current);
      setTotalUsersCount(count);
    } catch {
      // Keep previous count if fetch fails
    } finally {
      setLoadingUsersCount(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    void refreshPlatformUsersCount();
  }, [authReady, isAdmin, user?.uid, adminRecentSignups.length, refreshPlatformUsersCount]);

  // Owner-only real-time content auto-retention settings listener (Kijiweni & Video)
  useEffect(() => {
    if (!authReady || !user || !isAdmin) {
      setRetentionSettings({ ...DEFAULT_CONTENT_RETENTION_SETTINGS });
      return;
    }
    const unsub = subscribeContentRetentionSettings((settings) => {
      setRetentionSettings(settings);
    });
    return () => unsub();
  }, [authReady, user, isAdmin]);

  const runContentRetentionSweep = useCallback(
    async (
      target: 'kijiweni' | 'video' | 'both',
      overrideSettings?: ContentRetentionSettings,
      showSummaryToast = false
    ) => {
      if (!user || !isAdminRef.current) return;
      const cfg = overrideSettings || retentionSettingsRef.current;
      let totalDeletedKijiweni = 0;
      let totalDeletedVideo = 0;

      if ((target === 'kijiweni' || target === 'both') && cfg.kijiweniEnabled && !kijiweniCleanupActiveRef.current) {
        kijiweniCleanupActiveRef.current = true;
        setRetentionProgress((prev) => ({
          ...prev,
          runningKijiweni: true,
          kijiweniDeleted: 0,
          kijiweniTotal: 0,
          currentLabel: '',
        }));
        try {
          const res = await runKijiweniRetentionCleanup(cfg.kijiweniPeriod, {
            shouldContinue: () =>
              retentionSettingsRef.current.kijiweniEnabled && isAdminRef.current,
            onProgress: (deleted, total, currentLabel) => {
              setRetentionProgress((prev) => ({
                ...prev,
                runningKijiweni: true,
                kijiweniDeleted: deleted,
                kijiweniTotal: total,
                currentLabel,
              }));
            },
          });
          totalDeletedKijiweni = res.deletedCount;
        } catch (err) {
          console.error('Kijiweni retention sweep error:', err);
        } finally {
          kijiweniCleanupActiveRef.current = false;
          setRetentionProgress((prev) => ({
            ...prev,
            runningKijiweni: false,
            currentLabel: '',
          }));
        }
      }

      if ((target === 'video' || target === 'both') && cfg.videoEnabled && !videoCleanupActiveRef.current) {
        videoCleanupActiveRef.current = true;
        setRetentionProgress((prev) => ({
          ...prev,
          runningVideo: true,
          videoDeleted: 0,
          videoTotal: 0,
          currentLabel: '',
        }));
        try {
          const res = await runVideoRetentionCleanup(cfg.videoPeriod, {
            shouldContinue: () =>
              retentionSettingsRef.current.videoEnabled && isAdminRef.current,
            onProgress: (deleted, total, currentLabel) => {
              setRetentionProgress((prev) => ({
                ...prev,
                runningVideo: true,
                videoDeleted: deleted,
                videoTotal: total,
                currentLabel,
              }));
            },
          });
          totalDeletedVideo = res.deletedCount;
        } catch (err) {
          console.error('Video retention sweep error:', err);
        } finally {
          videoCleanupActiveRef.current = false;
          setRetentionProgress((prev) => ({
            ...prev,
            runningVideo: false,
            currentLabel: '',
          }));
        }
      }

      if (showSummaryToast) {
        const sum = totalDeletedKijiweni + totalDeletedVideo;
        if (sum > 0) {
          showToast(
            tr(
              `Usafishaji wa database umekamilika: machapisho ${sum} yamefutwa moja baada ya nyingine.`,
              `Database cleanup finished: deleted ${sum} expired post(s) sequentially.`
            )
          );
        } else {
          showToast(
            tr(
              'Hakuna chapisho lililopitiliza muda uliowekwa kwa sasa.',
              'No posts currently exceed the configured retention age.'
            )
          );
        }
      }
    },
    [user, showToast, tr]
  );

  // Automatic background retention runner while Owner is active
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;
    if (!retentionSettings.kijiweniEnabled && !retentionSettings.videoEnabled) return;

    void runContentRetentionSweep('both', retentionSettings, false);
    const intervalId = window.setInterval(() => {
      void runContentRetentionSweep('both', undefined, false);
    }, 5 * 60_000);

    return () => window.clearInterval(intervalId);
  }, [
    authReady,
    user,
    isAdmin,
    retentionSettings.kijiweniEnabled,
    retentionSettings.kijiweniPeriod,
    retentionSettings.videoEnabled,
    retentionSettings.videoPeriod,
    runContentRetentionSweep,
  ]);

  const handleUpdateRetentionSettings = useCallback(
    async (patch: {
      kijiweniEnabled?: boolean;
      kijiweniPeriod?: ContentRetentionPeriod;
      videoEnabled?: boolean;
      videoPeriod?: ContentRetentionPeriod;
    }) => {
      if (!user || !isAdmin) return;
      const next: ContentRetentionSettings = {
        ...retentionSettingsRef.current,
        kijiweniEnabled:
          typeof patch.kijiweniEnabled === 'boolean'
            ? patch.kijiweniEnabled
            : retentionSettingsRef.current.kijiweniEnabled,
        kijiweniPeriod: patch.kijiweniPeriod || retentionSettingsRef.current.kijiweniPeriod,
        videoEnabled:
          typeof patch.videoEnabled === 'boolean'
            ? patch.videoEnabled
            : retentionSettingsRef.current.videoEnabled,
        videoPeriod: patch.videoPeriod || retentionSettingsRef.current.videoPeriod,
        updatedBy: user.uid,
        updatedAt: retentionSettingsRef.current.updatedAt,
      };
      retentionSettingsRef.current = next;
      setRetentionSettings(next);
      try {
        await updateContentRetentionSettings(user.uid, {
          kijiweniEnabled: next.kijiweniEnabled,
          kijiweniPeriod: next.kijiweniPeriod,
          videoEnabled: next.videoEnabled,
          videoPeriod: next.videoPeriod,
        });
        showToast(
          tr(
            'Mpango wa kufuta machapisho ya zamani umehifadhiwa.',
            'Auto-delete retention schedule saved.'
          )
        );
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuhifadhi mpango wa kufuta.', 'Failed to save retention schedule.'),
          'error'
        );
      }
    },
    [user, isAdmin, showToast, tr]
  );

  const topicsRef = useRef<Topic[]>(topics);
  useEffect(() => {
    topicsRef.current = topics;
  }, [topics]);

  const aiAutopilotSettingsRef = useRef<AiAutopilotSettings>(aiAutopilotSettings);
  useEffect(() => {
    aiAutopilotSettingsRef.current = aiAutopilotSettings;
  }, [aiAutopilotSettings]);

  const handleUpdateAiAutopilotSettings = useCallback(
    async (next: AiAutopilotSettings) => {
      if (!user || (!isAdmin && !isAiNewsAssistantEmail(user.email))) return;
      const prev = aiAutopilotSettingsRef.current;
      const mnewsSourcesChanged =
        JSON.stringify(prev.disabledMnewsSourceIds || []) !==
          JSON.stringify(next.disabledMnewsSourceIds || []) ||
        JSON.stringify(prev.customMnewsSources || []) !==
          JSON.stringify(next.customMnewsSources || []);
      const wasKijiweniActive =
        prev.enabled !== false &&
        prev.kijiweniEnabled !== false &&
        prev.alwaysSpinningRefresh !== false;
      const isKijiweniNowActive =
        next.enabled !== false &&
        next.kijiweniEnabled !== false &&
        next.alwaysSpinningRefresh !== false;
      const optimistic: AiAutopilotSettings = {
        ...next,
        updatedBy: user.uid,
        updatedAt: prev.updatedAt,
      };
      aiAutopilotSettingsRef.current = optimistic;
      setAiAutopilotSettings(optimistic);
      try {
        const {
          resetKijiweniPublishCooldown,
          resetLiveNewsFeedCacheOnly,
          syncMNewsConfigToBackend,
        } = await import('./services/aiAutoPublishService');
        if (mnewsSourcesChanged) {
          resetLiveNewsFeedCacheOnly();
        } else if (!wasKijiweniActive && isKijiweniNowActive) {
          resetKijiweniPublishCooldown();
        }
        await updateAiAutopilotSettings(user.uid, next);
        if (mnewsSourcesChanged) {
          try {
            const idToken = await user.getIdToken();
            await syncMNewsConfigToBackend({
              idToken,
              disabledIds: next.disabledMnewsSourceIds || [],
              customSources: next.customMnewsSources || [],
              refresh: true,
            });
          } catch {
            // non-fatal on static hosting
          }
        }
        showToast(
          mnewsSourcesChanged
            ? tr(
                'Vyanzo vya habari vya M-NEWS vimesasishwa!',
                'M-NEWS sources updated!'
              )
            : tr(
                'Mipangilio ya mzunguko wa habari imehifadhiwa.',
                'Live news sync settings saved.'
              )
        );
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuhifadhi mipangilio ya AI.', 'Failed to save AI Autopilot settings.'),
          'error'
        );
      }
    },
    [user, isAdmin, showToast, tr]
  );

  const handleUpdateOwnerAllowedModules = useCallback(
    async (modules: AppModuleId[]) => {
      if (!user || (!isAdmin && !isAiNewsAssistantEmail(user.email))) return;
      const cleaned = sanitizeEnabledModules(modules) || ['kijiweni'];
      setOwnerAllowedModules(cleaned);
      setHideVideoTabForUsers(!cleaned.includes('video'));
      try {
        await updateSiteNavSettings(user.uid, {
          ownerAllowedModules: cleaned,
        });
        showToast(
          tr(
            'Maamuzi ya vipengele vinavyoonekana kwa watumiaji yamehifadhiwa!',
            'Owner module visibility permissions saved!'
          )
        );
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuhifadhi ruhusa za vipengele.', 'Failed to update allowed modules.'),
          'error'
        );
      }
    },
    [user, isAdmin, showToast, tr]
  );

  const handleRunAiAutopublishNow = useCallback(
    async (board: 'Kijiweni' | 'Makala') => {
      if (!user || (!isAdmin && !isAiNewsAssistantEmail(user.email)) || aiAutopilotInFlightRef.current) return;
      aiAutopilotInFlightRef.current = true;
      setAiAutopilotRunningBoard(board);
      try {
        const { runAutopublishCycle } = await import('./services/aiAutoPublishService');
        const res = await runAutopublishCycle({
          user,
          authorDisplayName: userProfile?.displayName || user.displayName || 'Mwanachama',
          settings: aiAutopilotSettingsRef.current,
          existingTopics: topicsRef.current,
          isSuspended: false,
          isBanned: false,
          manualBoard: board,
          batchCount:
            board === 'Kijiweni'
              ? Math.max(1, Math.min(20, aiAutopilotSettingsRef.current.kijiweniBatchSize ?? 15))
              : 1,
        });
        if (res.status === 'published') {
          const publishedCount =
            res.results?.filter((r) => r.status === 'published').length ?? 1;
          showToast(
            publishedCount > 1
              ? tr(
                  `${board}: habari mpya ${publishedCount} zimechapishwa Kijiweni.`,
                  `${board}: ${publishedCount} fresh news items published.`
                )
              : tr(
                  `${board} imechapishwa: "${res.title || ''}"${res.hasImage ? ' (na picha halisi)' : ''}.`,
                  `${board} published: "${res.title || ''}"${res.hasImage ? ' (with event photo)' : ''}.`
                )
          );
        } else {
          showToast(
            res.reason ||
              tr('Hakuna habari mpya isiyorudiwa kwa sasa.', 'No fresh non-duplicate news available right now.'),
            res.status === 'error' ? 'error' : 'success'
          );
        }
      } catch (err) {
        showToast(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kuchapisha habari sasa.', 'Failed to auto-publish now.'),
          'error'
        );
      } finally {
        aiAutopilotInFlightRef.current = false;
        setAiAutopilotRunningBoard(null);
      }
    },
    [user, isAdmin, userProfile?.displayName, showToast, tr]
  );

  const applyPurgedTopicIdsToState = useCallback((purgedIds: string[]) => {
    const nowMs = Date.now();
    const purgedSet = new Set(purgedIds);
    setBaseTopics((prev) => {
      const next = prev.filter((t) => !purgedSet.has(t.id) && !isTopicExpiredAtMidnight30(t, nowMs));
      if (next.length !== prev.length) {
        writeCachedTopics(next);
      }
      return next;
    });
    setOlderArchiveTopics((prev) =>
      prev.filter((t) => !purgedSet.has(t.id) && !isTopicExpiredAtMidnight30(t, nowMs))
    );
    setPopularArchiveTopics((prev) =>
      prev.filter((t) => !purgedSet.has(t.id) && !isTopicExpiredAtMidnight30(t, nowMs))
    );
    const cache = topicsBoardCacheRef.current;
    cache.publicTopics = cache.publicTopics.filter(
      (t) => !purgedSet.has(t.id) && !isTopicExpiredAtMidnight30(t, nowMs)
    );
    cache.makalaTopics = cache.makalaTopics.filter(
      (t) => !purgedSet.has(t.id) && !isTopicExpiredAtMidnight30(t, nowMs)
    );
    cache.fursaTopics = cache.fursaTopics.filter(
      (t) => !purgedSet.has(t.id) && !isTopicExpiredAtMidnight30(t, nowMs)
    );
    cache.ownTopics = cache.ownTopics.filter(
      (t) => !purgedSet.has(t.id) && !isTopicExpiredAtMidnight30(t, nowMs)
    );
    if (purgedIds.length > 0) {
      setDeletedTopicIds((prev) => {
        const next = new Set(prev);
        purgedIds.forEach((id) => next.add(id));
        return next;
      });
    }
    setNowTickMs(nowMs);
  }, []);

  const announceFreshAiNews = useCallback(
    (newCount: number, _sampleTopic?: Topic | string) => {
      if (newCount <= 0) return;
      const now = Date.now();
      // Rate-limit live sound alerts cleanly; X-style pill & tab badge remain active with zero popup toast.
      if (now - lastAiNewsNotifAtRef.current < 28 * 1000) return;
      lastAiNewsNotifAtRef.current = now;

      playIncomingMessageSound();
      void updateAppBadgeCount(Math.max(1, totalAppUnreadCountRef.current + newCount));
    },
    []
  );

  // Real-time Kijiweni Firestore listener (always active while signed in, streams every second/minute with automatic fallback)
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      isBanned ||
      !hasKijiweniModule ||
      isFirestoreQuotaCooldownActive()
    ) {
      return;
    }

    let cancelled = false;
    let initialized = false;
    let fallbackUnsub: (() => void) | null = null;
    const seenIds = new Set<string>();

    const hasDocUpdated = (prev: Topic | undefined, next: Topic): boolean => {
      if (!prev) return true;
      if ((prev.createdAt?.toMillis() ?? 0) !== (next.createdAt?.toMillis() ?? 0)) return true;
      if ((prev.updatedAt?.toMillis() ?? 0) !== (next.updatedAt?.toMillis() ?? 0)) return true;
      if ((prev.coverImage || '') !== (next.coverImage || '')) return true;
      if ((prev.repliesCount || 0) !== (next.repliesCount || 0)) return true;
      if ((prev.upvotesCount || 0) !== (next.upvotesCount || 0)) return true;
      if ((prev.sharesCount || 0) !== (next.sharesCount || 0)) return true;
      if (prev.title !== next.title || prev.status !== next.status) return true;
      return false;
    };

    const handleLiveSnapshot = (snap: QuerySnapshot<DocumentData>, isFullList: boolean) => {
      if (cancelled) return;
      const nowMs = Date.now();
      const incoming = snap.docs
        .map((d) => mapTopicSnapshotDoc(d))
        .filter(
          (item) =>
            !deletedTopicIdsRef.current.has(item.id) &&
            item.status !== 'archived' &&
            item.status !== 'private' &&
            !isTopicExpiredAtMidnight30(item, nowMs)
        );

      const removedIds = new Set<string>();
      for (const change of snap.docChanges()) {
        if (change.type === 'removed') {
          const removedTopic = mapTopicSnapshotDoc(change.doc);
          // Never drop active today-cycle posts on transient unordered snapshot window shifts;
          // only remove posts that are explicitly deleted, archived/private, or expired past 00:30 AM EAT.
          if (
            deletedTopicIdsRef.current.has(removedTopic.id) ||
            removedTopic.status === 'archived' ||
            removedTopic.status === 'private' ||
            isTopicExpiredAtMidnight30(removedTopic, nowMs)
          ) {
            removedIds.add(removedTopic.id);
          }
        }
      }

      const newlyArrivedLive: Topic[] = [];
      for (const item of incoming) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          if (initialized && (item.isAiNews || item.newsSource || item.authorId !== user.uid)) {
            newlyArrivedLive.push(item);
          }
        }
      }
      const wasInitialized = initialized;
      initialized = true;

      if (incoming.length === 0 && removedIds.size === 0) return;

      const cache = topicsBoardCacheRef.current;
      const cacheMap = new Map(cache.publicTopics.map((t) => [t.id, t]));
      let cacheChanged = false;
      for (const rid of removedIds) {
        if (cacheMap.delete(rid)) cacheChanged = true;
      }
      for (const item of incoming) {
        const existing = cacheMap.get(item.id);
        if (hasDocUpdated(existing, item)) {
          cacheMap.set(item.id, item);
          cacheChanged = true;
        }
      }
      if (cacheChanged) {
        cache.publicTopics = Array.from(cacheMap.values()).sort((a, b) => {
          const msA = a.createdAt ? a.createdAt.toMillis() : nowMs;
          const msB = b.createdAt ? b.createdAt.toMillis() : nowMs;
          return msB - msA;
        });
      }

      if (cacheChanged || !wasInitialized) {
        setBaseTopics((prev) => {
          const byId = new Map(prev.map((t) => [t.id, t]));
          let changed = false;
          for (const rid of removedIds) {
            if (byId.delete(rid)) changed = true;
          }
          for (const item of incoming) {
            const existing = byId.get(item.id);
            if (hasDocUpdated(existing, item)) {
              byId.set(item.id, item);
              changed = true;
            }
          }
          if (!changed) return prev;
          const next = Array.from(byId.values()).sort((a, b) => {
            const msA = a.createdAt ? a.createdAt.toMillis() : nowMs;
            const msB = b.createdAt ? b.createdAt.toMillis() : nowMs;
            return msB - msA;
          });
          hasLoadedInitialTopicsRef.current = true;
          writeCachedTopics(next);
          return next;
        });
      }

      if (newlyArrivedLive.length > 0) {
        pushXNewPostNotice(
          newlyArrivedLive.map((it) => ({
            id: it.id,
            authorName: it.newsSource || it.authorName || 'Habari',
            authorPhoto: it.coverImage || it.images?.[0] || '',
            timestampMs: it.createdAt ? it.createdAt.toMillis() : nowMs,
          }))
        );
        announceFreshAiNews(newlyArrivedLive.length, newlyArrivedLive[0]);
      }
    };

    // Use single-field status query without composite index requirement so real-time listener NEVER fails across accounts
    const liveQuery = query(
      collection(db, 'topics'),
      where('status', 'in', ['open', 'locked']),
      limit(1350)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snap) => handleLiveSnapshot(snap, true),
      (err) => {
        if (isQuotaExceededError(err)) {
          markFirestoreQuotaExceeded(err);
          return;
        }
        if (!cancelled && !fallbackUnsub) {
          const safeQuery = query(
            collection(db, 'topics'),
            where('status', 'in', ['open', 'locked']),
            limit(800)
          );
          fallbackUnsub = onSnapshot(
            safeQuery,
            (snap) => handleLiveSnapshot(snap, false),
            (err2) => {
              if (isQuotaExceededError(err2)) markFirestoreQuotaExceeded(err2);
            }
          );
        }
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
      fallbackUnsub?.();
    };
  }, [
    authReady,
    user?.uid,
    isBanned,
    hasKijiweniModule,
    pushXNewPostNotice,
    announceFreshAiNews,
  ]);

  // Cycle day / 00:30 AM EAT midnight watcher (Firestore + UI purge, never pulls raw RSS for readers)
  useEffect(() => {
    if (!authReady) return;
    if (!hasKijiweniModule) {
      setLiveNewsRawItems([]);
      setLiveNewsBannerCount(0);
      setXNewPostsBanner(null);
      setLoadingLiveNews(false);
      return;
    }
    if (!user) {
      if (authResolvedRef.current || !cachedSession) {
        setLiveNewsRawItems([]);
        setLiveNewsBannerCount(0);
        setXNewPostsBanner(null);
      }
      setLoadingLiveNews(false);
      return;
    }
    setLoadingLiveNews(false);
    const checkCycleRollover = () => {
      const cycleNow = getAiNewsCycleDayKey();
      if (lastKnownCycleDayRef.current !== cycleNow) {
        lastKnownCycleDayRef.current = cycleNow;
        clearStaleDailyNewsPools(cycleNow);
        applyPurgedTopicIdsToState([]);
        liveNewsSeenIdsRef.current = new Set();
        liveNewsInitializedRef.current = false;
        liveNewsRawItemsCountRef.current = 0;
        setLiveNewsRawItems([]);
        setLiveNewsBannerCount(0);
        setXNewPostsBanner(null);
        setNowTickMs(Date.now());
        if (user && (isAdmin || isAiNewsAssistantEmail(user.email)) && !platformLock.isLocked) {
          void (async () => {
            try {
              const { resetAutopublishCycleCooldowns, runAutopublishCycle } = await import(
                './services/aiAutoPublishService'
              );
              resetAutopublishCycleCooldowns();
              await purgeExpiredAiNewsAtMidnight30(topicsRef.current, user, isAdmin, {
                forceScan: true,
                onPurgedIds: applyPurgedTopicIdsToState,
              });
              if (!aiAutopilotInFlightRef.current) {
                aiAutopilotInFlightRef.current = true;
                try {
                  await runAutopublishCycle({
                    user,
                    authorDisplayName:
                      userProfile?.displayName || user.displayName || 'Msaidizi wa Habari',
                    settings: aiAutopilotSettingsRef.current,
                    existingTopics: [],
                    isAdmin,
                    isSuspended,
                    isBanned,
                    batchCount: Math.max(
                      1,
                      Math.min(20, aiAutopilotSettingsRef.current.kijiweniBatchSize ?? 15)
                    ),
                  });
                } finally {
                  aiAutopilotInFlightRef.current = false;
                }
              }
            } catch {
              // Auto-publisher polling will continue seamlessly
            }
          })();
        }
      }
    };
    const midnightWatcherId = window.setInterval(checkCycleRollover, 15 * 1000);
    return () => {
      window.clearInterval(midnightWatcherId);
    };
  }, [authReady, user?.uid, cachedSession, hasKijiweniModule, user, isAdmin, isSuspended, isBanned, userProfile?.displayName, platformLock.isLocked, applyPurgedTopicIdsToState]);

  const handleRefreshKijiweniNews = useCallback(async () => {
    if (refreshingKijiweniNews || !user) return;
    setRefreshingKijiweniNews(true);
    try {
      setNowTickMs(Date.now());
      persistKijiweniXAckMs(Date.now());
      setLiveNewsBannerCount(0);
      setXNewPostsBanner(null);
      setFocusedNewPostIds([]);
      applyPurgedTopicIdsToState([]);
      const cache = topicsBoardCacheRef.current;
      cache.ts = 0;
      cache.publicLoaded = false;
      cache.publicPageRequested = 0;
      cache.lastPublicDoc = null;
      setTopicsRefreshTick((prev) => prev + 1);
      if (user && (isAdmin || isAiNewsAssistantEmail(user.email)) && !platformLock.isLocked) {
        await purgeExpiredAiNewsAtMidnight30(topicsRef.current, user, isAdmin, {
          forceScan: true,
          onPurgedIds: applyPurgedTopicIdsToState,
        });
      }
      if (
        user &&
        (isAdmin || isAiNewsAssistantEmail(user.email)) &&
        !isSuspended &&
        !isBanned &&
        !platformLock.isLocked
      ) {
        // Wait briefly if a background cycle is already in progress instead of silently skipping
        for (let waitStep = 0; waitStep < 10 && aiAutopilotInFlightRef.current; waitStep += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 450));
        }
        if (!aiAutopilotInFlightRef.current) {
          aiAutopilotInFlightRef.current = true;
          try {
            const { runAutopublishCycle } = await import('./services/aiAutoPublishService');
            const res = await runAutopublishCycle({
              user,
              authorDisplayName: userProfile?.displayName || user.displayName || 'Msaidizi wa Habari',
              settings: aiAutopilotSettingsRef.current,
              existingTopics: topicsRef.current,
              isAdmin,
              isSuspended,
              isBanned,
              manualBoard: 'Kijiweni',
              batchCount: Math.max(
                1,
                Math.min(20, aiAutopilotSettingsRef.current.kijiweniBatchSize ?? 15)
              ),
            });
            if (res.status === 'published') {
              cache.ts = 0;
              cache.publicLoaded = false;
              cache.publicPageRequested = 0;
              cache.lastPublicDoc = null;
              setTopicsRefreshTick((prev) => prev + 1);
              const count = res.results?.filter((r) => r.status === 'published').length ?? 1;
              showToast(
                tr(
                  `Habari mpya ${count} zimehifadhiwa Cloudinary & Firestore!`,
                  `${count} fresh Kijiweni news posts saved to Cloudinary & Firestore!`
                )
              );
              return;
            }
            if (res.status === 'error') {
              showToast(
                res.reason || tr('Imeshindwa kuvuta habari mpya sasa.', 'Failed to fetch fresh news right now.'),
                'error'
              );
              return;
            }
            if (res.status === 'skipped' && res.reason) {
              showToast(res.reason);
              return;
            }
          } finally {
            aiAutopilotInFlightRef.current = false;
          }
        }
      }
      if (!isFirestoreQuotaCooldownActive()) {
        try {
          const snap = await getDocs(
            query(
              collection(db, 'topics'),
              where('status', 'in', ['open', 'locked']),
              limit(250)
            )
          );
          const nowMs = Date.now();
          const freshDocs = snap.docs
            .map((d) => mapTopicSnapshotDoc(d))
            .filter(
              (item) =>
                !deletedTopicIdsRef.current.has(item.id) &&
                item.status !== 'archived' &&
                item.status !== 'private' &&
                !isTopicExpiredAtMidnight30(item, nowMs)
            );
          if (freshDocs.length > 0) {
            const cacheMap = new Map(cache.publicTopics.map((t) => [t.id, t]));
            freshDocs.forEach((docItem) => cacheMap.set(docItem.id, docItem));
            cache.publicTopics = Array.from(cacheMap.values()).sort((a, b) => {
              const msA = a.createdAt ? a.createdAt.toMillis() : nowMs;
              const msB = b.createdAt ? b.createdAt.toMillis() : nowMs;
              return msB - msA;
            });
            setBaseTopics((prev) => {
              const byId = new Map(prev.map((t) => [t.id, t]));
              freshDocs.forEach((docItem) => byId.set(docItem.id, docItem));
              const next = Array.from(byId.values()).sort((a, b) => {
                const msA = a.createdAt ? a.createdAt.toMillis() : nowMs;
                const msB = b.createdAt ? b.createdAt.toMillis() : nowMs;
                return msB - msA;
              });
              writeCachedTopics(next);
              return next;
            });
          }
        } catch {
          // Non-fatal fallback
        }
      }
      showToast(tr('Machapisho kutoka Firestore yamesasishwa!', 'Firestore feed refreshed!'));
    } catch {
      showToast(tr('Imeshindwa kusasisha habari sasa.', 'Failed to refresh news right now.'), 'error');
    } finally {
      setRefreshingKijiweniNews(false);
    }
  }, [
    refreshingKijiweniNews,
    user,
    isAdmin,
    isSuspended,
    isBanned,
    platformLock.isLocked,
    userProfile?.displayName,
    showToast,
    tr,
    applyPurgedTopicIdsToState,
  ]);

  // Automatic 00:30 AM EAT (saa sita na nusu usiku) purge of expired AI & Kijiweni posts from Firestore + UI
  useEffect(() => {
    if (!authReady || loadingTopics || !user || (!isAdmin && !isAiNewsAssistantEmail(user.email))) {
      return;
    }
    const runMidnight30Purge = () => {
      setNowTickMs(Date.now());
      void purgeExpiredAiNewsAtMidnight30(topicsRef.current, user, isAdmin, {
        onPurgedIds: applyPurgedTopicIdsToState,
      });
    };
    const startupTimer = window.setTimeout(runMidnight30Purge, 2000);
    const intervalId = window.setInterval(runMidnight30Purge, 5 * 60 * 1000);
    return () => {
      window.clearTimeout(startupTimer);
      window.clearInterval(intervalId);
    };
  }, [authReady, loadingTopics, user, isAdmin, applyPurgedTopicIdsToState]);

  // Lightweight reconnect recovery sync alongside real-time onSnapshot (never polls on a tight interval)
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      isBanned ||
      !hasKijiweniModule ||
      aiAutopilotSettings.alwaysSpinningRefresh === false ||
      isFirestoreQuotaCooldownActive()
    ) {
      return;
    }

    let cancelled = false;
    const knownFeedIds = new Set<string>(topicsRef.current.map((t) => t.id));
    let inFlight = false;
    let lastRecoveryAt = 0;
    const RECOVERY_COOLDOWN_MS = 60 * 1000;

    const syncLatestDatabasePosts = async () => {
      if (cancelled || inFlight || isFirestoreQuotaCooldownActive()) return;
      const nowAttempt = Date.now();
      if (nowAttempt - lastRecoveryAt < RECOVERY_COOLDOWN_MS) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      lastRecoveryAt = nowAttempt;
      inFlight = true;
      try {
        const snap = await getDocs(
          query(
            collection(db, 'topics'),
            where('status', 'in', ['open', 'locked']),
            limit(200)
          )
        );
        if (cancelled) return;
        const nowMs = Date.now();
        const incoming = snap.docs
          .map((d) => mapTopicSnapshotDoc(d))
          .filter(
            (item) =>
              !deletedTopicIdsRef.current.has(item.id) &&
              item.status !== 'archived' &&
              item.status !== 'private' &&
              !isTopicExpiredAtMidnight30(item, nowMs)
          );
        if (incoming.length === 0) return;

        const newlyDiscovered: Topic[] = [];
        for (const item of incoming) {
          if (!knownFeedIds.has(item.id)) {
            knownFeedIds.add(item.id);
            if (item.isAiNews || item.newsSource || item.authorId !== user.uid) {
              newlyDiscovered.push(item);
            }
          }
        }

        const cache = topicsBoardCacheRef.current;
        const cacheMap = new Map(cache.publicTopics.map((t) => [t.id, t]));
        let changedAny = false;
        for (const item of incoming) {
          const prev = cacheMap.get(item.id);
          if (
            !prev ||
            (prev.updatedAt?.toMillis() ?? 0) !== (item.updatedAt?.toMillis() ?? 0) ||
            (prev.coverImage || '') !== (item.coverImage || '') ||
            (prev.repliesCount || 0) !== (item.repliesCount || 0)
          ) {
            cacheMap.set(item.id, item);
            changedAny = true;
          }
        }
        if (changedAny) {
          cache.publicTopics = Array.from(cacheMap.values()).sort((a, b) => {
            const msA = a.createdAt ? a.createdAt.toMillis() : nowMs;
            const msB = b.createdAt ? b.createdAt.toMillis() : nowMs;
            return msB - msA;
          });
          setBaseTopics((prev) => {
            const byId = new Map(prev.map((t) => [t.id, t]));
            let localChanged = false;
            for (const item of incoming) {
              const ex = byId.get(item.id);
              if (
                !ex ||
                (ex.updatedAt?.toMillis() ?? 0) !== (item.updatedAt?.toMillis() ?? 0) ||
                (ex.coverImage || '') !== (item.coverImage || '') ||
                (ex.repliesCount || 0) !== (item.repliesCount || 0)
              ) {
                byId.set(item.id, item);
                localChanged = true;
              }
            }
            if (!localChanged) return prev;
            const next = Array.from(byId.values()).sort((a, b) => {
              const msA = a.createdAt ? a.createdAt.toMillis() : nowMs;
              const msB = b.createdAt ? b.createdAt.toMillis() : nowMs;
              return msB - msA;
            });
            writeCachedTopics(next);
            return next;
          });
        }

        if (newlyDiscovered.length > 0) {
          pushXNewPostNotice(
            newlyDiscovered.map((it) => ({
              id: it.id,
              authorName: it.newsSource || it.authorName || 'Habari',
              authorPhoto: it.coverImage || it.images?.[0] || '',
              timestampMs: it.createdAt ? it.createdAt.toMillis() : nowMs,
            }))
          );
          announceFreshAiNews(newlyDiscovered.length, newlyDiscovered[0]);
        }
      } catch (err) {
        if (isQuotaExceededError(err)) {
          markFirestoreQuotaExceeded(err);
        }
      } finally {
        inFlight = false;
      }
    };

    const handleReconnectSync = () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void syncLatestDatabasePosts();
    };
    window.addEventListener('online', handleReconnectSync);
    window.addEventListener('focus', handleReconnectSync);

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleReconnectSync);
      window.removeEventListener('focus', handleReconnectSync);
    };
  }, [
    authReady,
    user?.uid,
    isBanned,
    hasKijiweniModule,
    aiAutopilotSettings.alwaysSpinningRefresh,
    pushXNewPostNotice,
    announceFreshAiNews,
  ]);

  // Background M-Ai Kijiweni & Makala Auto-Publisher (strictly obeys Owner/Assistant schedule settings, including on static Firebase Hosting)
  useEffect(() => {
    const kijiweniActive =
      aiAutopilotSettings.enabled !== false &&
      aiAutopilotSettings.kijiweniEnabled !== false &&
      aiAutopilotSettings.alwaysSpinningRefresh !== false;
    const makalaActive = Boolean(
      aiAutopilotSettings.enabled &&
        aiAutopilotSettings.makalaEnabled &&
        aiAutopilotSettings.maxMakalaPerDay > 0
    );
    if (
      !authReady ||
      !aiAutopilotLoaded ||
      !user ||
      isSuspended ||
      isBanned ||
      (!isAdmin && !isAiNewsAssistantEmail(user.email)) ||
      (!kijiweniActive && !makalaActive) ||
      aiAutopilotSettings.blockedUids.includes(user.uid) ||
      platformLock.isLocked
    ) {
      return;
    }

    let cancelled = false;
    let nextTimer: number | null = null;

    const scheduleNextRun = async (overrideDelayMs?: number) => {
      if (cancelled) return;
      if (nextTimer !== null) {
        window.clearTimeout(nextTimer);
        nextTimer = null;
      }
      let delayMs = overrideDelayMs;
      if (typeof delayMs !== 'number') {
        try {
          const {
            getKijiweniNextScheduledRunMs,
            resolveKijiweniIntervalSeconds,
            isKijiweniAutoPublishActive,
          } = await import('./services/aiAutoPublishService');
          if (cancelled) return;
          const currentSettings = aiAutopilotSettingsRef.current;
          if (isKijiweniAutoPublishActive(currentSettings)) {
            const nextAt = getKijiweniNextScheduledRunMs(currentSettings);
            delayMs = Math.max(400, nextAt - Date.now());
          } else {
            // Only Makala is active — poll gently every 60 seconds
            delayMs = 60_000;
          }
          if (!Number.isFinite(delayMs)) {
            delayMs = resolveKijiweniIntervalSeconds(currentSettings) * 1000;
          }
        } catch {
          delayMs = 15_000;
        }
      }
      if (cancelled) return;
      nextTimer = window.setTimeout(() => {
        void executeCycle();
      }, Math.max(400, Math.min(delayMs, 3600 * 1000)));
    };

    const executeCycle = async () => {
      if (cancelled || aiAutopilotInFlightRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        void scheduleNextRun(15_000);
        return;
      }
      aiAutopilotInFlightRef.current = true;
      let retryDelayMs: number | undefined;
      try {
        const { runAutopublishCycle, resolveKijiweniIntervalSeconds } = await import(
          './services/aiAutoPublishService'
        );
        const currentSettings = aiAutopilotSettingsRef.current;
        const res = await runAutopublishCycle({
          user,
          authorDisplayName: userProfile?.displayName || user.displayName || 'Msaidizi wa Habari',
          settings: currentSettings,
          existingTopics: topicsRef.current,
          isAdmin,
          isSuspended,
          isBanned,
        });
        if (res.status === 'published') {
          topicsBoardCacheRef.current.ts = 0;
          setTopicsRefreshTick((prev) => prev + 1);
        }
        const configuredCap = Math.max(
          20,
          Math.min(2000, Number(currentSettings.maxKijiweniPerDay || 1200))
        );
        const configuredMs = resolveKijiweniIntervalSeconds(currentSettings) * 1000;
        if (
          !cancelled &&
          firestoreAiNewsTodayCountRef.current < configuredCap &&
          res.status === 'error'
        ) {
          retryDelayMs = Math.min(configuredMs, 25_000);
        }
      } catch {
        // Non-fatal background helper; retries cleanly on next window
        retryDelayMs = 25_000;
      } finally {
        aiAutopilotInFlightRef.current = false;
        if (!cancelled) {
          void scheduleNextRun(retryDelayMs);
        }
      }
    };

    void scheduleNextRun();

    const handleResumeTrigger = () => {
      if (cancelled || aiAutopilotInFlightRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void (async () => {
        try {
          const { getKijiweniNextScheduledRunMs, isKijiweniAutoPublishActive } = await import(
            './services/aiAutoPublishService'
          );
          if (cancelled || aiAutopilotInFlightRef.current) return;
          const currentSettings = aiAutopilotSettingsRef.current;
          if (!isKijiweniAutoPublishActive(currentSettings)) return;
          if (Date.now() >= getKijiweniNextScheduledRunMs(currentSettings)) {
            void executeCycle();
          } else {
            void scheduleNextRun();
          }
        } catch {
          // ignore
        }
      })();
    };
    window.addEventListener('focus', handleResumeTrigger);
    window.addEventListener('online', handleResumeTrigger);
    document.addEventListener('visibilitychange', handleResumeTrigger);

    return () => {
      cancelled = true;
      if (nextTimer !== null) window.clearTimeout(nextTimer);
      window.removeEventListener('focus', handleResumeTrigger);
      window.removeEventListener('online', handleResumeTrigger);
      document.removeEventListener('visibilitychange', handleResumeTrigger);
    };
  }, [
    authReady,
    aiAutopilotLoaded,
    user,
    isAdmin,
    userProfile?.displayName,
    isSuspended,
    isBanned,
    aiAutopilotSettings.enabled,
    aiAutopilotSettings.kijiweniEnabled,
    aiAutopilotSettings.makalaEnabled,
    aiAutopilotSettings.alwaysSpinningRefresh,
    aiAutopilotSettings.intervalSeconds,
    aiAutopilotSettings.kijiweniBatchSize,
    aiAutopilotSettings.intervalMinutes,
    aiAutopilotSettings.makalaIntervalMinutes,
    aiAutopilotSettings.maxKijiweniPerDay,
    aiAutopilotSettings.maxMakalaPerDay,
    aiAutopilotSettings.blockedUids,
    platformLock.isLocked,
  ]);

  // Clamp active tab to enabled modules and enforce owner-hidden & owner-locked module rules
  useEffect(() => {
    if (activeTab === 'auth' || activeTab === 'safety') return;
    const allowed = isNavTabAllowedForModules(activeTab, activeEnabledModules, {
      hideVideo: hideVideoTabForCurrentUser,
      hideMpoll: false,
      isSuspended,
      ownerAllowedModules,
      isAdmin,
    });
    if (!allowed) {
      setActiveTab(firstEnabledTab);
      setSelectedTopicId(null);
      setInitialVideoId(null);
      setSelectedCategory(
        firstEnabledTab === 'kijiweni'
          ? 'Kijiweni'
          : firstEnabledTab === 'fursa'
            ? 'Fursa'
            : firstEnabledTab === 'makala'
              ? 'Makala'
              : 'all'
      );
    }
  }, [activeTab, activeEnabledModules, hideVideoTabForCurrentUser, isSuspended, ownerAllowedModules, isAdmin, firstEnabledTab]);

  const unreadSignupCount = useMemo(() => {
    if (!isAdmin) return 0;
    const cutoff = Math.max(adminSignupLastSeenMs, todayStartMs);
    return adminRecentSignups.filter((u) => {
      if (user?.uid && u.uid === user.uid) return false;
      const ms = u.createdAt ? u.createdAt.toMillis() : 0;
      return ms >= todayStartMs && ms > cutoff;
    }).length;
  }, [isAdmin, adminRecentSignups, adminSignupLastSeenMs, user?.uid, todayStartMs]);

  const markAdminSignupsSeen = useCallback(() => {
    const now = Date.now();
    setAdminSignupLastSeenMs(now);
    try {
      window.localStorage.setItem(ADMIN_SIGNUP_LAST_SEEN_KEY, String(now));
    } catch {
      // Ignore storage error
    }
  }, []);

  const totalAppUnreadCount =
    unreadCounts.kijiweni +
    (hideVideoTabForCurrentUser ? 0 : unreadCounts.video || 0) +
    unreadCounts.fursa +
    unreadCounts.makala +
    unreadCounts.chat +
    (unreadCounts.votes || 0) +
    unreadRepliesModCount +
    unreadSignupCount;

  totalAppUnreadCountRef.current = totalAppUnreadCount;
  isAppVisibleRef.current = isAppVisible;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const handleVisibility = () => {
      const visible = document.visibilityState === 'visible';
      setIsAppVisible(visible);
      isAppVisibleRef.current = visible;
      if (visible) {
        void dismissPhoneNotifications('malosha-unread-summary');
        if (totalAppUnreadCountRef.current <= 0) {
          void dismissPhoneNotifications(undefined, { clearBadge: true });
        }
      }
    };
    const handleFocusOrShow = () => {
      setIsAppVisible(true);
      isAppVisibleRef.current = true;
      void dismissPhoneNotifications('malosha-unread-summary');
      if (totalAppUnreadCountRef.current <= 0) {
        void dismissPhoneNotifications(undefined, { clearBadge: true });
      }
    };
    const handleHide = () => {
      setIsAppVisible(false);
      isAppVisibleRef.current = false;
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocusOrShow);
    window.addEventListener('pageshow', handleFocusOrShow);
    window.addEventListener('pagehide', handleHide);

    if (document.visibilityState === 'visible') {
      void dismissPhoneNotifications('malosha-unread-summary');
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocusOrShow);
      window.removeEventListener('pageshow', handleFocusOrShow);
      window.removeEventListener('pagehide', handleHide);
    };
  }, []);

  // Auto-register FCM Web Push device token when permission is granted (Android PWA & browser)
  useEffect(() => {
    if (!authReady) return;
    if (getNotificationPermission() !== 'granted' || !isPhoneAlertsEnabled()) return;
    void registerFcmDeviceToken(user?.uid || null);
  }, [authReady, user?.uid]);

  // Foreground FCM push listener & Service Worker notification click deep-linking
  useEffect(() => {
    const mapPushToPopItem = (payload: ParsedPushPayload): NotificationPopItem => {
      const now = Date.now();
      if (payload.chatId) {
        return {
          id: `fcm:dm:${payload.chatId}`,
          source: 'mchart_dm',
          platform: 'whatsapp',
          title: payload.title,
          sourceLabel: 'Mchat · Direct',
          body: payload.body.slice(0, 140),
          avatarName: payload.title,
          thumbnailUrl: payload.image,
          timestampMs: now,
          target: {
            tab: 'chat',
            chatId: payload.chatId,
            mchartSubTab: 'direct',
          },
        };
      }
      if (payload.tab === 'chat' || payload.tab === 'mchart') {
        const subTab =
          payload.view === 'notes'
            ? 'notes'
            : payload.view === 'diary'
              ? 'diary'
              : 'messages';
        return {
          id: `fcm:${subTab}`,
          source: subTab === 'notes' ? 'mchart_note' : 'mchart_group',
          platform: 'whatsapp',
          title: payload.title,
          sourceLabel: subTab === 'notes' ? 'Mchat · Status' : 'Mchat',
          body: payload.body.slice(0, 140),
          avatarName: payload.title,
          thumbnailUrl: payload.image,
          timestampMs: now,
          target: {
            tab: 'chat',
            mchartSubTab: subTab,
          },
        };
      }
      if (payload.pollId || payload.tab === 'votes' || payload.tab === 'mpoll') {
        return {
          id: payload.pollId ? `fcm:poll:${payload.pollId}` : 'fcm:mpoll',
          source: 'mpoll',
          platform: 'facebook',
          title: payload.title,
          sourceLabel: 'Mpoll',
          body: payload.body.slice(0, 140),
          avatarName: payload.title,
          thumbnailUrl: payload.image,
          timestampMs: now,
          target: {
            tab: 'votes',
            pollId: payload.pollId,
          },
        };
      }
      if (payload.videoId || payload.tab === 'video') {
        return {
          id: payload.videoId ? `fcm:video:${payload.videoId}` : 'fcm:video',
          source: 'video',
          platform: 'facebook',
          title: payload.title,
          sourceLabel: 'Video Reels',
          body: payload.body.slice(0, 140),
          avatarName: payload.title,
          thumbnailUrl: payload.image,
          timestampMs: now,
          target: {
            tab: 'video',
            videoId: payload.videoId,
          },
        };
      }
      if (payload.tab === 'fursa') {
        return {
          id: payload.topicId ? `fcm:fursa:${payload.topicId}` : 'fcm:fursa',
          source: 'fursa',
          platform: 'facebook',
          title: payload.title,
          sourceLabel: 'Fursa',
          body: payload.body.slice(0, 140),
          avatarName: payload.title,
          thumbnailUrl: payload.image,
          timestampMs: now,
          target: {
            tab: 'fursa',
            topicId: payload.topicId,
          },
        };
      }
      if (payload.tab === 'makala') {
        return {
          id: payload.topicId ? `fcm:makala:${payload.topicId}` : 'fcm:makala',
          source: 'makala',
          platform: 'facebook',
          title: payload.title,
          sourceLabel: 'Makala',
          body: payload.body.slice(0, 140),
          avatarName: payload.title,
          thumbnailUrl: payload.image,
          timestampMs: now,
          target: {
            tab: 'makala',
            topicId: payload.topicId,
          },
        };
      }
      if (payload.tab === 'profile' || payload.tab === 'safety') {
        return {
          id: 'fcm:safety',
          source: 'moderation',
          platform: 'facebook',
          title: payload.title,
          sourceLabel: 'Malosha Forums',
          body: payload.body.slice(0, 140),
          avatarName: payload.title,
          thumbnailUrl: payload.image,
          timestampMs: now,
          target: {
            tab: 'safety',
          },
        };
      }
      return {
        id: payload.topicId ? `fcm:topic:${payload.topicId}` : 'fcm:kijiweni',
        source: 'kijiweni',
        platform: 'facebook',
        title: payload.title,
        sourceLabel: 'Kijiweni',
        body: payload.body.slice(0, 140),
        avatarName: payload.title,
        thumbnailUrl: payload.image,
        timestampMs: now,
        target: {
          tab: 'kijiweni',
          topicId: payload.topicId,
        },
      };
    };

    const unsubForeground = subscribeForegroundPushMessages(
      (payload) => {
        playIncomingMessageSound();
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          upsertPopNotification(mapPushToPopItem(payload));
        }
      },
      () => {
        if (getNotificationPermission() === 'granted' && isPhoneAlertsEnabled()) {
          void registerFcmDeviceToken(user?.uid || null);
        }
      }
    );

    const unsubClicks = subscribeNotificationClicks((clickData: ParsedPushClickData) => {
      void dismissPhoneNotifications('malosha-unread-summary');

      if (clickData.topicId) {
        const targetTab: NavTab =
          clickData.tab === 'fursa'
            ? 'fursa'
            : clickData.tab === 'makala'
              ? 'makala'
              : 'kijiweni';
        const targetBoard: PrimaryBoard =
          targetTab === 'fursa' ? 'Fursa' : targetTab === 'makala' ? 'Makala' : 'Kijiweni';
        setActiveTab(targetTab);
        setSelectedCategory(targetBoard);
        setOnlyMine(false);
        setSearchQuery('');
        setResetKijiweniFilterSignal((n) => n + 1);
        setSelectedPollId(null);
        setActiveDirectChatId(null);
        setSelectedTopicId(clickData.topicId);
      } else if (clickData.pollId || clickData.tab === 'votes' || clickData.tab === 'mpoll') {
        setSelectedTopicId(null);
        setSelectedCategory('all');
        setActiveDirectChatId(null);
        setSelectedPollId(clickData.pollId || null);
        setActiveTab('votes');
      } else if (clickData.chatId) {
        setSelectedTopicId(null);
        setSelectedCategory('all');
        setSelectedPollId(null);
        setActiveTab('chat');
        setMchartSubTab('direct');
        setActiveDirectChatId(clickData.chatId);
      } else if (clickData.videoId || clickData.tab === 'video' || clickData.tab === 'videos') {
        setSelectedTopicId(null);
        setSelectedCategory('all');
        setSelectedPollId(null);
        setActiveDirectChatId(null);
        setInitialVideoId(clickData.videoId || null);
        setActiveTab('video');
      } else if (clickData.tab === 'chat' || clickData.tab === 'mchart') {
        setSelectedTopicId(null);
        setSelectedCategory('all');
        setSelectedPollId(null);
        setActiveDirectChatId(null);
        setActiveTab('chat');
        setMchartSubTab(
          clickData.view === 'notes'
            ? 'notes'
            : clickData.view === 'diary'
              ? 'diary'
              : clickData.view === 'messages' || clickData.view === 'group'
                ? 'messages'
                : 'direct'
        );
      } else if (clickData.tab === 'fursa') {
        setSelectedTopicId(null);
        setSelectedPollId(null);
        setActiveDirectChatId(null);
        setActiveTab('fursa');
        setSelectedCategory('Fursa');
      } else if (clickData.tab === 'makala') {
        setSelectedTopicId(null);
        setSelectedPollId(null);
        setActiveDirectChatId(null);
        setActiveTab('makala');
        setSelectedCategory('Makala');
      } else if (clickData.tab === 'safety' || clickData.tab === 'profile') {
        setSelectedTopicId(null);
        setSelectedCategory('all');
        setSelectedPollId(null);
        setActiveDirectChatId(null);
        setActiveTab('safety');
      } else {
        setSelectedTopicId(null);
        setSelectedPollId(null);
        setActiveDirectChatId(null);
        setActiveTab('kijiweni');
        setSelectedCategory('Kijiweni');
      }

      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    });

    return () => {
      unsubForeground();
      unsubClicks();
    };
  }, [user?.uid, upsertPopNotification]);

  // Always keep App Icon numeric count badge synced to actual unread notifications (both mobile PWA & desktop)
  useEffect(() => {
    if (!authReady || storageHydratedForUid !== (user?.uid || null)) return;
    if (totalAppUnreadCount <= 0) {
      void updateAppBadgeCount(0);
      void dismissPhoneNotifications(undefined, { clearBadge: true });
      if (user?.uid) {
        void syncPushBadgeToServer(0);
      }
      return;
    }
    void updateAppBadgeCount(totalAppUnreadCount);
    if (user?.uid) {
      void syncPushBadgeToServer(totalAppUnreadCount);
    }
  }, [authReady, storageHydratedForUid, user?.uid, totalAppUnreadCount]);

  // Phone + toast notification when a new video is posted today by another member
  useEffect(() => {
    if (loadingVideos) return;
    if (!initialVideosLoadedRef.current) {
      knownVideoIdsRef.current = new Set(videos.map((v) => v.id));
      initialVideosLoadedRef.current = true;
      return;
    }

    const videoCutoff = Math.max(todayStartMsRef.current, videosLastSeenMsRef.current);
    const newestVideo = videos.find((v) => {
      if (knownVideoIdsRef.current.has(v.id)) return false;
      if (v.isArchived || v.authorId === user?.uid) return false;
      if (hasNotifiedEventId(`video:${v.id}`)) return false;
      const vidMs = v.createdAt ? v.createdAt.toMillis() : Date.now();
      return vidMs >= todayStartMsRef.current && vidMs > videoCutoff;
    });
    knownVideoIdsRef.current = new Set(videos.map((v) => v.id));

    if (newestVideo && !hideVideoTabForCurrentUser) {
      markNotifiedEventId(`video:${newestVideo.id}`);
      const isViewingVideoFeed =
        activeTabRef.current === 'video' &&
        !selectedTopicIdRef.current &&
        typeof document !== 'undefined' &&
        !document.hidden;

      if (!isViewingVideoFeed) {
        playIncomingMessageSound();
        const alertTitle = tr('Video Mpya · Malosha Reels', 'New Video · Malosha Reels');
        const alertBody =
          newestVideo.caption.trim() ||
          tr(
            `${newestVideo.authorName} amepakia video mpya`,
            `${newestVideo.authorName} posted a new video`
          );
        const vidMs = newestVideo.createdAt ? newestVideo.createdAt.toMillis() : Date.now();
        if (typeof document !== 'undefined' && !document.hidden) {
          upsertPopNotification({
            id: 'pop:video',
            source: 'video',
            platform: 'facebook',
            title: newestVideo.authorName || 'Malosha Reels',
            sourceLabel: 'Video Reels',
            body: alertBody.slice(0, 140),
            avatarName: newestVideo.authorName || 'Mwanachama',
            avatarPhoto: newestVideo.authorPhoto || '',
            actorUid: newestVideo.authorId || undefined,
            thumbnailUrl: newestVideo.thumbnailUrl || newestVideo.photoUrls?.[0] || undefined,
            timestampMs: vidMs,
            target: {
              tab: 'video',
              videoId: newestVideo.id,
            },
          });
        }
        void sendPhoneNotification({
          title: alertTitle,
          body: alertBody.slice(0, 140),
          url: `/?tab=video&v=${encodeURIComponent(newestVideo.id)}`,
          tag: `malosha-video-${newestVideo.id}`,
          timestampMs: vidMs,
          badgeCount: Math.max(1, totalAppUnreadCountRef.current + 1),
        });
      }
    }
  }, [loadingVideos, videos, user?.uid, hideVideoTabForCurrentUser, tr, upsertPopNotification, hasNotifiedEventId, markNotifiedEventId]);

  // Owner-Only Real-time Listener for Newly Registered Members
  const initialAdminSignupsLoadedRef = useRef(false);
  const knownAdminSignupIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    initialAdminSignupsLoadedRef.current = false;
    knownAdminSignupIdsRef.current.clear();

    if (!authReady || !user || !isAdmin) {
      setAdminRecentSignups([]);
      return;
    }

    const cachedSignups = readCachedAdminRecentSignups(user.uid);
    if (cachedSignups) {
      setAdminRecentSignups(cachedSignups);
      knownAdminSignupIdsRef.current = new Set(cachedSignups.map((u) => u.uid));
      initialAdminSignupsLoadedRef.current = true;
      return;
    }

    if (isFirestoreQuotaCooldownActive()) return;
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(15));
    let cancelled = false;
    void getDocs(q)
      .then((snapshot) => {
        if (cancelled) return;
        const list: UserProfile[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: String(data.uid || d.id),
            displayName: String(data.displayName || 'Mwanachama'),
            photoURL: String(data.photoURL || ''),
            bio: String(data.bio || ''),
            role: data.role === 'moderator' ? 'moderator' : 'member',
            verificationBadge: normalizeVerificationBadge(data.verificationBadge),
            accountStatus: normalizeAccountStatus(data.accountStatus),
            suspendedReason: typeof data.suspendedReason === 'string' ? data.suspendedReason : '',
            suspendedRuleNumber: Number(data.suspendedRuleNumber || 0),
            topicsCount: Number(data.topicsCount || 0),
            repliesCount: Number(data.repliesCount || 0),
            followersCount: Number(data.followersCount || 0),
            createdAt: data.createdAt || null,
            updatedAt: data.updatedAt || null,
          };
        });
        setAdminRecentSignups(list);
        writeCachedAdminRecentSignups(user.uid, list);
        knownAdminSignupIdsRef.current = new Set(list.map((u) => u.uid));
        initialAdminSignupsLoadedRef.current = true;
      })
      .catch((error) => {
        if (isQuotaExceededError(error)) {
          markFirestoreQuotaExceeded(error);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, isAdmin]);

  // Real-time Facebook-style reply & comment notifications for the signed-in user
  useEffect(() => {
    initialUserNotifsLoadedRef.current = false;
    knownUserNotifIdsRef.current.clear();

    if (!authReady || !user || isBanned || isFirestoreQuotaCooldownActive()) {
      setUserNotifications([]);
      return;
    }

    const uid = user.uid;
    const path = `users/${uid}/notifications`;
    const q = query(collection(db, path), where('recipientId', '==', uid), limit(25));
    let disposed = false;
    let cleanupTimer: number | null = null;

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        if (disposed) return;
        const nowMs = Date.now();
        const allList: UserNotification[] = snapshot.docs.map((d) => {
          const data = d.data();
          const rawType = String(data.type || 'comment_reply');
          const nType: UserNotificationType =
            rawType === 'post_comment' ||
            rawType === 'account_moderation' ||
            rawType === 'video_moderation' ||
            rawType === 'post_moderation'
              ? rawType
              : 'comment_reply';
          return {
            id: d.id,
            recipientId: String(data.recipientId || uid),
            actorId: String(data.actorId || ''),
            actorName: String(data.actorName || 'Mwanachama'),
            actorPhoto: String(data.actorPhoto || ''),
            type: nType,
            topicId: String(data.topicId || ''),
            topicTitle: String(data.topicTitle || ''),
            topicCategory: normalizeBoardCategory(String(data.topicCategory || 'Kijiweni')),
            replyId: String(data.replyId || ''),
            parentReplyId: String(data.parentReplyId || ''),
            replyPreview: String(data.replyPreview || ''),
            ruleNumber: Number(data.ruleNumber || 0),
            ruleTitle: String(data.ruleTitle || ''),
            isRead: Boolean(data.isRead),
            createdAt: data.createdAt || null,
            readAt: data.readAt || null,
          };
        });

        // Auto-delete READ notifications older than 24h from Firestore; keep UNREAD notifications until read
        const expiredRead = allList.filter((n) => {
          if (!n.isRead) return false;
          if (cleaningNotifIdsRef.current.has(n.id)) return false;
          const readMs = n.readAt
            ? n.readAt.toMillis()
            : n.createdAt
              ? n.createdAt.toMillis()
              : 0;
          return readMs > 0 && nowMs - readMs >= READ_NOTIFICATION_TTL_MS;
        });

        if (expiredRead.length > 0) {
          expiredRead.forEach((n) => cleaningNotifIdsRef.current.add(n.id));
          if (cleanupTimer !== null) {
            window.clearTimeout(cleanupTimer);
          }
          cleanupTimer = window.setTimeout(() => {
            cleanupTimer = null;
            if (disposed) return;
            void cleanupExpiredReadNotifications(uid, expiredRead).finally(() => {
              expiredRead.forEach((n) => cleaningNotifIdsRef.current.delete(n.id));
            });
          }, 1500);
        }

        const activeList = allList.filter((n) => {
          if (!n.isRead) return true;
          const readMs = n.readAt
            ? n.readAt.toMillis()
            : n.createdAt
              ? n.createdAt.toMillis()
              : 0;
          return readMs === 0 || nowMs - readMs < READ_NOTIFICATION_TTL_MS;
        });

        activeList.sort((a, b) => {
          const am = a.createdAt ? a.createdAt.toMillis() : Date.now();
          const bm = b.createdAt ? b.createdAt.toMillis() : Date.now();
          return bm - am;
        });

        // Never drop unread notifications: keep all unread plus recent read up to 60 total
        const unreadItems = activeList.filter((n) => !n.isRead);
        const recentReadItems = activeList.filter((n) => n.isRead).slice(0, Math.max(0, 60 - unreadItems.length));
        const visibleList = [...unreadItems, ...recentReadItems].sort((a, b) => {
          const am = a.createdAt ? a.createdAt.toMillis() : Date.now();
          const bm = b.createdAt ? b.createdAt.toMillis() : Date.now();
          return bm - am;
        });
        setUserNotifications(visibleList);

        if (!initialUserNotifsLoadedRef.current) {
          knownUserNotifIdsRef.current = new Set(visibleList.map((n) => n.id));
          initialUserNotifsLoadedRef.current = true;
          return;
        }

        const newestUnread = visibleList.find((n) => {
          if (n.isRead || optimisticReadUserNotifIdsRef.current.has(n.id)) return false;
          if (knownUserNotifIdsRef.current.has(n.id)) return false;
          if (hasNotifiedEventId(`reply:${n.id}`)) return false;
          const nMs = n.createdAt ? n.createdAt.toMillis() : Date.now();
          return nMs >= todayStartMsRef.current;
        });
        visibleList.forEach((n) => knownUserNotifIdsRef.current.add(n.id));

        if (newestUnread) {
          markNotifiedEventId(`reply:${newestUnread.id}`, uid);
          const isModerationAlert =
            newestUnread.type === 'account_moderation' ||
            newestUnread.type === 'video_moderation' ||
            newestUnread.type === 'post_moderation';
          const isViewingSameTopic =
            !isModerationAlert &&
            selectedTopicIdRef.current === newestUnread.topicId &&
            typeof document !== 'undefined' &&
            !document.hidden;

          if (isViewingSameTopic) {
            markUserNotifIdsReadOptimistic([newestUnread.id]);
            void markUserNotificationRead(uid, newestUnread.id);
          } else {
            playIncomingMessageSound();
            const tFn = trRef.current;
            const actionText = isModerationAlert
              ? newestUnread.topicTitle || tFn('Taarifa ya Usalama', 'Safety Moderation Notice')
              : newestUnread.type === 'comment_reply'
                ? tFn(
                    `${newestUnread.actorName} amejibu maoni yako`,
                    `${newestUnread.actorName} replied to your comment`
                  )
                : tFn(
                    `${newestUnread.actorName} ametoa maoni kwenye chapisho lako`,
                    `${newestUnread.actorName} commented on your post`
                  );
            const topicLabel = isModerationAlert
              ? newestUnread.ruleNumber
                ? ` · Kanuni #${newestUnread.ruleNumber}`
                : ''
              : newestUnread.topicTitle
                ? ` · ${newestUnread.topicTitle.slice(0, 50)}`
                : '';
            const notifMs = newestUnread.createdAt ? newestUnread.createdAt.toMillis() : Date.now();
            void sendPhoneNotification({
              title: `${actionText}${topicLabel}`,
              body: newestUnread.replyPreview.slice(0, 140),
              topicId: isModerationAlert ? '' : newestUnread.topicId,
              tag: `malosha-reply-${newestUnread.id}`,
              timestampMs: notifMs,
              badgeCount: Math.max(1, totalAppUnreadCountRef.current + 1),
            });
          }
        }
      },
      (error) => {
        if ((error as { code?: string })?.code === 'permission-denied') {
          handleFirestoreError(error, OperationType.LIST, path);
        }
      }
    );

    return () => {
      disposed = true;
      if (cleanupTimer !== null) {
        window.clearTimeout(cleanupTimer);
      }
      unsub();
    };
  }, [authReady, user?.uid, isBanned]);

  // Periodic 60s sweep so read notifications get deleted right when their 24h window expires
  useEffect(() => {
    if (!authReady || !user) return;
    const sweepExpiredRead = () => {
      const now = Date.now();
      const expired = userNotifications.filter((n) => {
        if (!n.isRead || cleaningNotifIdsRef.current.has(n.id)) return false;
        const readMs = n.readAt
          ? n.readAt.toMillis()
          : n.createdAt
            ? n.createdAt.toMillis()
            : 0;
        return readMs > 0 && now - readMs >= READ_NOTIFICATION_TTL_MS;
      });
      if (expired.length === 0) return;
      expired.forEach((n) => cleaningNotifIdsRef.current.add(n.id));
      void cleanupExpiredReadNotifications(user.uid, expired).finally(() => {
        expired.forEach((n) => cleaningNotifIdsRef.current.delete(n.id));
      });
    };

    const timer = window.setInterval(sweepExpiredRead, 60_000);
    return () => window.clearInterval(timer);
  }, [authReady, user, userNotifications]);

  const currentNavOverlay: NavOverlayType = confirmState
    ? 'confirm'
    : reportTarget
      ? 'report'
      : composerOpen
        ? 'composer'
        : profileModalTarget
          ? 'profile'
          : installGuideOpen
            ? 'install'
            : null;

  const navHistoryInitializedRef = useRef(false);
  const lastNavSnapshotRef = useRef<NavHistorySnapshot | null>(null);
  const lastNavKeyRef = useRef<string>('');
  const pendingPopStateKeyRef = useRef<string | null>(null);

  const buildUrlForNavSnapshot = useCallback(
    (snap: NavHistorySnapshot): string => {
      const url = new URL(window.location.href);

      if (!snap.selectedTopicId && (url.searchParams.has('mada') || url.searchParams.has('m'))) {
        url.searchParams.delete('mada');
        url.searchParams.delete('m');
      }
      if (!snap.selectedTopicId && /^\/m\/[^/]+\/?$/.test(url.pathname)) {
        url.pathname = '/';
      }
      if (
        !pendingGroupInvite &&
        !pendingGroupInviteCode &&
        (url.searchParams.has('g') || url.searchParams.get('join') === 'group' || /^\/g\/[^/]+\/?$/.test(url.pathname))
      ) {
        url.searchParams.delete('g');
        if (url.searchParams.get('join') === 'group') url.searchParams.delete('join');
        if (/^\/g\/[^/]+\/?$/.test(url.pathname)) url.pathname = '/';
      }
      if (!pendingChatUsername && (url.searchParams.has('u') || /^\/u\/[^/]+\/?$/.test(url.pathname))) {
        url.searchParams.delete('u');
        if (/^\/u\/[^/]+\/?$/.test(url.pathname)) url.pathname = '/';
      }
      if (/^\/(ai|m-ai|malosha-ai)\/?$/i.test(url.pathname) && snap.activeTab !== 'ai') {
        url.pathname = '/';
      }

      if (snap.selectedTopicId) {
        url.searchParams.set('mada', snap.selectedTopicId);
        url.searchParams.delete('tab');
        url.searchParams.delete('view');
        url.searchParams.delete('chat');
        url.searchParams.delete('v');
        url.searchParams.delete('poll');
        url.searchParams.delete('p');
      } else if (snap.activeTab === 'chat') {
        url.searchParams.set('tab', 'mchart');
        if (snap.mchartSubTab === 'notes' || snap.mchartSubTab === 'messages' || snap.mchartSubTab === 'diary') {
          url.searchParams.set('view', snap.mchartSubTab);
        } else {
          url.searchParams.delete('view');
        }
        if (snap.activeDirectChatId) {
          url.searchParams.set('chat', snap.activeDirectChatId);
        } else {
          url.searchParams.delete('chat');
        }
        url.searchParams.delete('v');
        url.searchParams.delete('poll');
        url.searchParams.delete('p');
      } else if (snap.activeTab === 'video') {
        url.searchParams.set('tab', 'video');
        url.searchParams.delete('view');
        url.searchParams.delete('chat');
        url.searchParams.delete('poll');
        url.searchParams.delete('p');
      } else if (snap.activeTab === 'votes') {
        url.searchParams.delete('poll');
        if (snap.selectedPollId) {
          url.searchParams.set('p', snap.selectedPollId);
          url.searchParams.delete('tab');
        } else {
          url.searchParams.delete('p');
          url.searchParams.set('tab', 'mpoll');
        }
        url.searchParams.delete('view');
        url.searchParams.delete('chat');
        url.searchParams.delete('v');
      } else if (snap.activeTab === 'fursa' || snap.activeTab === 'makala' || snap.activeTab === 'ai' || snap.activeTab === 'safety') {
        url.searchParams.set('tab', snap.activeTab === 'safety' ? 'profile' : snap.activeTab);
        url.searchParams.delete('view');
        url.searchParams.delete('chat');
        url.searchParams.delete('v');
        url.searchParams.delete('poll');
        url.searchParams.delete('p');
      } else {
        url.searchParams.delete('tab');
        url.searchParams.delete('view');
        url.searchParams.delete('chat');
        url.searchParams.delete('v');
        if (snap.activeTab !== 'auth') {
          url.searchParams.delete('poll');
          url.searchParams.delete('p');
        }
      }

      return url.toString();
    },
    [pendingGroupInvite, pendingGroupInviteCode, pendingChatUsername]
  );

  // Mobile Back button & edge-swipe history handler (never reload or bounce signed-in user to login)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = (event: PopStateEvent) => {
      const raw = event.state as Partial<NavHistorySnapshot> | null;
      const isSignedIn = Boolean(user || cachedSession);

      if (raw && raw.__maloshaNav === true) {
        const safeTab: NavTab = isSignedIn && raw.activeTab === 'auth' ? 'kijiweni' : (raw.activeTab || 'kijiweni');
        const targetSnap: NavHistorySnapshot = {
          __maloshaNav: true,
          activeTab: safeTab,
          selectedCategory: safeTab === 'kijiweni' ? 'Kijiweni' : (raw.selectedCategory || 'all'),
          selectedTopicId: raw.selectedTopicId || null,
          mchartSubTab: raw.mchartSubTab || 'direct',
          activeDirectChatId: raw.activeDirectChatId || null,
          selectedPollId: raw.selectedPollId || null,
          overlay: raw.overlay || null,
        };
        const targetKey = serializeNavSnapshotKey(targetSnap);
        pendingPopStateKeyRef.current = targetKey;

        const wasTopicOpen = Boolean(selectedTopicIdRef.current);
        if (!targetSnap.overlay) {
          setConfirmState(null);
          setReportTarget(null);
          setComposerOpen(false);
          setProfileModalTarget(null);
          setInstallGuideOpen(false);
        }

        setActiveTab(targetSnap.activeTab);
        setSelectedCategory(targetSnap.selectedCategory);
        setSelectedTopicId(targetSnap.selectedTopicId);
        setMchartSubTab(targetSnap.mchartSubTab);
        setActiveDirectChatId(targetSnap.activeDirectChatId);
        setSelectedPollId(targetSnap.selectedPollId);

        if (wasTopicOpen && !targetSnap.selectedTopicId) {
          const restoreY = feedScrollYRef.current;
          window.requestAnimationFrame(() => {
            window.scrollTo({ top: restoreY, behavior: 'auto' });
          });
        }
        return;
      }

      // Browser popped to a null/non-app state while user was inside a subview, modal, or secondary tab
      const last = lastNavSnapshotRef.current;
      const hasOpenView =
        Boolean(last?.overlay) ||
        Boolean(last?.selectedTopicId) ||
        Boolean(last?.activeDirectChatId) ||
        Boolean(last?.selectedPollId) ||
        (last?.activeTab && last.activeTab !== 'kijiweni');

      if (hasOpenView) {
        const homeKey = serializeNavSnapshotKey(ROOT_HOME_SNAPSHOT);
        pendingPopStateKeyRef.current = homeKey;
        setConfirmState(null);
        setReportTarget(null);
        setComposerOpen(false);
        setProfileModalTarget(null);
        setInstallGuideOpen(false);
        setSelectedTopicId(null);
        setActiveDirectChatId(null);
        setSelectedPollId(null);
        setMchartSubTab('direct');
        setActiveTab('kijiweni');
        setSelectedCategory('Kijiweni');
        window.history.pushState(ROOT_HOME_SNAPSHOT, '', buildUrlForNavSnapshot(ROOT_HOME_SNAPSHOT));
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user, cachedSession, buildUrlForNavSnapshot]);

  // Synchronize every tab/subview/topic/modal transition into browser history without full page loads
  useEffect(() => {
    if (typeof window === 'undefined' || standaloneSharedNoteId) return;

    const isSignedIn = Boolean(user || cachedSession);
    const effectiveTab: NavTab = isSignedIn && activeTab === 'auth' ? 'kijiweni' : activeTab;

    const nextSnapshot: NavHistorySnapshot = {
      __maloshaNav: true,
      activeTab: effectiveTab,
      selectedCategory,
      selectedTopicId,
      mchartSubTab,
      activeDirectChatId,
      selectedPollId,
      overlay: currentNavOverlay,
    };
    const nextKey = serializeNavSnapshotKey(nextSnapshot);
    const nextUrl = buildUrlForNavSnapshot(nextSnapshot);

    if (!navHistoryInitializedRef.current) {
      navHistoryInitializedRef.current = true;
      const isDeepEntry =
        nextSnapshot.activeTab !== 'kijiweni' ||
        Boolean(nextSnapshot.selectedTopicId) ||
        Boolean(nextSnapshot.selectedPollId) ||
        Boolean(nextSnapshot.activeDirectChatId) ||
        Boolean(nextSnapshot.overlay);

      if (isDeepEntry) {
        window.history.replaceState(ROOT_HOME_SNAPSHOT, '', buildUrlForNavSnapshot(ROOT_HOME_SNAPSHOT));
        window.history.pushState(nextSnapshot, '', nextUrl);
      } else {
        window.history.replaceState(nextSnapshot, '', nextUrl);
      }
      lastNavSnapshotRef.current = nextSnapshot;
      lastNavKeyRef.current = nextKey;
      return;
    }

    if (pendingPopStateKeyRef.current === nextKey) {
      pendingPopStateKeyRef.current = null;
      lastNavSnapshotRef.current = nextSnapshot;
      lastNavKeyRef.current = nextKey;
      return;
    }
    pendingPopStateKeyRef.current = null;

    if (nextKey === lastNavKeyRef.current) {
      return;
    }

    const prevTab = lastNavSnapshotRef.current?.activeTab;
    if (prevTab === 'auth' && nextSnapshot.activeTab !== 'auth') {
      window.history.replaceState(nextSnapshot, '', nextUrl);
    } else {
      window.history.pushState(nextSnapshot, '', nextUrl);
    }

    lastNavSnapshotRef.current = nextSnapshot;
    lastNavKeyRef.current = nextKey;
  }, [
    standaloneSharedNoteId,
    user,
    cachedSession,
    activeTab,
    selectedCategory,
    selectedTopicId,
    mchartSubTab,
    activeDirectChatId,
    selectedPollId,
    currentNavOverlay,
    buildUrlForNavSnapshot,
  ]);

  useEffect(() => {
    if (!authReady || !selectedTopicId) {
      setSharedTopicFallback(null);
      setLoadingSharedTopic(false);
      return;
    }

    if (topics.some((t) => t.id === selectedTopicId)) {
      setSharedTopicFallback(null);
      setLoadingSharedTopic(false);
      return;
    }

    if (selectedTopicId.startsWith('live_news_')) {
      const matchedLive = buildLiveNewsTopicsFromFeed(
        liveNewsRawItems,
        [],
        Math.max(260, liveNewsRawItems.length),
        user?.uid || null
      ).find((item) => item.id === selectedTopicId);
      if (matchedLive) {
        setSharedTopicFallback({
          ...matchedLive,
          upvotesCount: Math.max(matchedLive.upvotesCount || 0, liveNewsLikesSet.has(matchedLive.id) ? 1 : 0),
          sharesCount: Math.max(matchedLive.sharesCount || 0, liveNewsSharesMap[matchedLive.id] || 0),
          repliesCount: Math.max(matchedLive.repliesCount || 0, liveNewsRepliesMap[matchedLive.id] || 0),
        });
        setLoadingSharedTopic(false);
        return;
      }
      const rawMatched = liveNewsRawItems.find(
        (it) => buildLiveNewsTopicId(it.link || it.id, it.title) === selectedTopicId
      );
      if (rawMatched) {
        const pubMs = Math.min(Date.parse(rawMatched.publishedAt || '') || Date.now(), Date.now());
        setSharedTopicFallback({
          id: selectedTopicId,
          title: (rawMatched.title || '').trim(),
          body: rawMatched.summary || rawMatched.title || '',
          category: 'Kijiweni',
          tags: [rawMatched.beat.toLowerCase().replace(/\s+/g, ''), rawMatched.region],
          authorId: 'malosha_live_wire',
          authorName: rawMatched.source || 'Malosha Wire',
          authorPhoto: '',
          status: 'open',
          acceptedReplyId: '',
          isPinned: false,
          isAiNews: true,
          newsCategory: rawMatched.beat,
          newsSource: rawMatched.source,
          newsAuthor: (rawMatched.author || rawMatched.source || '').trim(),
          newsPublishedAtMs: pubMs,
          references: rawMatched.link ? [{ label: rawMatched.source, url: rawMatched.link }] : [],
          ...(rawMatched.imageUrl ? { coverImage: rawMatched.imageUrl, images: [rawMatched.imageUrl] } : {}),
          repliesCount: liveNewsRepliesMap[selectedTopicId] || 0,
          upvotesCount: liveNewsLikesSet.has(selectedTopicId) ? 1 : 0,
          sharesCount: liveNewsSharesMap[selectedTopicId] || 0,
          viewsCount: 0,
          createdAt: Timestamp.fromMillis(pubMs),
          updatedAt: Timestamp.fromMillis(pubMs),
          lastActivityAt: Timestamp.fromMillis(pubMs),
        });
        setLoadingSharedTopic(false);
        return;
      }
    }

    let cancelled = false;
    setLoadingSharedTopic(true);

    getDoc(doc(db, 'topics', selectedTopicId))
      .then((snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          setSharedTopicFallback(null);
          setSelectedTopicId(null);
          setActiveTab('kijiweni');
          setSelectedCategory('Kijiweni');
          return;
        }
        const data = snap.data();
        if (isSuspended && normalizeBoardCategory(String(data.category || '')) !== 'Kijiweni') {
          setSharedTopicFallback(null);
          setSelectedTopicId(null);
          setActiveTab('kijiweni');
          setSelectedCategory('Kijiweni');
          return;
        }
        const isAuthorViewingOwnPrivate =
          Boolean(user?.uid) && data.authorId === user?.uid && data.status === 'private';
        const isPublicStatus = data.status === 'open' || data.status === 'locked';
        const isAdminNonPrivate = isAdmin && data.status !== 'private';
        if (!isPublicStatus && !isAuthorViewingOwnPrivate && !isAdminNonPrivate) {
          setSharedTopicFallback(null);
          setSelectedTopicId(null);
          setActiveTab('kijiweni');
          setSelectedCategory('Kijiweni');
          return;
        }
        setSharedTopicFallback({
          id: snap.id,
          title: data.title,
          body: data.body,
          category: data.category,
          tags: Array.isArray(data.tags) ? data.tags : [],
          authorId: data.authorId,
          authorName: data.authorName,
          authorPhoto: data.authorPhoto || '',
          status: data.status,
          isPinned: Boolean(data.isPinned),
          repliesCount: Number(data.repliesCount || 0),
          upvotesCount: Number(data.upvotesCount || 0),
          sharesCount: Number(data.sharesCount || 0),
          viewsCount: Number(data.viewsCount || 0),
          acceptedReplyId: data.acceptedReplyId || '',
          company: data.company || '',
          location: data.location || '',
          jobType: data.jobType || '',
          deadline: data.deadline || '',
          applyInfo: data.applyInfo || '',
          coverImage: data.coverImage || '',
          images: Array.isArray(data.images) ? data.images.map(String).filter(Boolean) : [],
          bodyFontStyle: normalizeKijiweniFontStyle(data.bodyFontStyle),
          createdAt: data.createdAt || null,
          updatedAt: data.updatedAt || null,
          lastActivityAt: data.lastActivityAt || data.createdAt || null,
        });
      })
      .catch((err) => {
        if (!cancelled) {
          console.error(err);
          setSharedTopicFallback(null);
          setSelectedTopicId(null);
          setActiveTab('kijiweni');
          setSelectedCategory('Kijiweni');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSharedTopic(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    selectedTopicId,
    topics,
    isAdmin,
    user?.uid,
    isSuspended,
    liveNewsRawItems,
    liveNewsLikesSet,
    liveNewsSharesMap,
    liveNewsRepliesMap,
  ]);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      isBanned ||
      activeTab !== 'safety' ||
      !reportsRequested ||
      isFirestoreQuotaCooldownActive()
    ) {
      if (!user || isBanned) setReports([]);
      return;
    }

    const path = 'reports';
    const q = isAdmin
      ? query(collection(db, 'reports'), limit(25))
      : query(collection(db, 'reports'), where('reporterId', '==', user.uid), limit(20));

    let cancelled = false;
    void getDocs(q)
      .then((snapshot) => {
        if (cancelled) return;
        const list: Report[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            reporterId: data.reporterId,
            targetType: data.targetType,
            targetId: data.targetId,
            topicId: data.topicId,
            reason: data.reason,
            details: data.details || '',
            status: data.status,
            createdAt: data.createdAt || null,
          };
        });
        list.sort((a, b) => {
          const am = a.createdAt ? a.createdAt.toMillis() : Date.now();
          const bm = b.createdAt ? b.createdAt.toMillis() : Date.now();
          return bm - am;
        });
        setReports(list);
      })
      .catch((error) => {
        if (!cancelled) {
          handleSnapshotObserverError(error, OperationType.LIST, path);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, isAdmin, isBanned, activeTab, reportsRequested]);

  const selectedTopic = useMemo(
    () =>
      topics.find((t) => t.id === selectedTopicId) ||
      (sharedTopicFallback?.id === selectedTopicId && !deletedTopicIds.has(sharedTopicFallback.id)
        ? sharedTopicFallback
        : null),
    [topics, selectedTopicId, sharedTopicFallback, deletedTopicIds]
  );

  const handleShareTopicAction = useCallback(
    (t: Topic) => {
      void shareTopic(t, (msg) => showToast(msg), lang).then((sharedOk) => {
        if (!sharedOk) return;
        if (t.id.startsWith('live_news_')) {
          setLiveNewsSharesMap((prev) => {
            const nextCount = (prev[t.id] || 0) + 1;
            const next = { ...prev, [t.id]: nextCount };
            try {
              window.localStorage.setItem('malosha_live_news_shares_v1', JSON.stringify(next));
            } catch {
              // ignore storage errors
            }
            return next;
          });
        }
        patchTopicCountsInState(t.id, (item) => ({
          ...item,
          sharesCount: (item.sharesCount || 0) + 1,
        }));
        if (user && !user.isAnonymous) {
          if (t.id.startsWith('live_news_')) {
            void ensureLiveNewsTopicPersisted(t)
              .then(() => incrementTopicShareCount(t.id))
              .catch(() => {});
          } else {
            void incrementTopicShareCount(t.id);
          }
        }
      });
    },
    [lang, showToast, patchTopicCountsInState, user]
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const origin = window.location.origin;

    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const upsertCanonical = (href: string) => {
      let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', 'canonical');
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    };

    if (selectedTopic) {
      const payload = buildMakalaSocialPayload(selectedTopic, origin, lang);
      const pageTitle = `${payload.title} | Malosha Forums`;
      const desc =
        payload.excerpt ||
        `Soma makala kamili na ${payload.authorName} kwenye Malosha Forums.`;

      document.title = pageTitle;
      upsertCanonical(payload.shareUrl);
      upsertMeta('name', 'description', desc);
      upsertMeta('property', 'og:type', 'article');
      upsertMeta('property', 'og:url', payload.shareUrl);
      upsertMeta('property', 'og:title', pageTitle);
      upsertMeta('property', 'og:description', desc);
      upsertMeta('property', 'og:image', payload.imageUrl);
      upsertMeta('property', 'og:image:secure_url', payload.imageUrl);
      upsertMeta('property', 'og:image:alt', payload.title);
      upsertMeta('name', 'twitter:card', 'summary_large_image');
      upsertMeta('name', 'twitter:title', pageTitle);
      upsertMeta('name', 'twitter:description', desc);
      upsertMeta('name', 'twitter:image', payload.imageUrl);
    } else {
      const fallbackUrl = `${origin}${window.location.pathname || '/'}`;
      const defaultTitle =
        lang === 'en'
          ? 'Malosha Forums — Community Discussion Platform'
          : 'Malosha Forums — Jukwaa la Mijadala';
      const defaultDesc =
        'Mfumo wa kisasa wa mijadala, makala, fursa, video fupi, na Mchat kwa usalama na ufanisi.';
      const defaultImage = `${origin}/pwa-512x512.png`;

      document.title = defaultTitle;
      upsertCanonical(fallbackUrl);
      upsertMeta('name', 'description', defaultDesc);
      upsertMeta('property', 'og:type', 'website');
      upsertMeta('property', 'og:url', fallbackUrl);
      upsertMeta('property', 'og:title', defaultTitle);
      upsertMeta('property', 'og:description', defaultDesc);
      upsertMeta('property', 'og:image', defaultImage);
      upsertMeta('property', 'og:image:secure_url', defaultImage);
      upsertMeta('name', 'twitter:title', defaultTitle);
      upsertMeta('name', 'twitter:description', defaultDesc);
      upsertMeta('name', 'twitter:image', defaultImage);
    }
  }, [selectedTopic, lang]);

  const handleSignIn = useCallback(
    (reason?: AuthPromptReason | unknown) => {
      if (user || (!authReady && cachedSession)) return;
      const normalizedReason: AuthPromptReason | null =
        reason === 'comment' ||
        reason === 'like' ||
        reason === 'post' ||
        reason === 'chat' ||
        reason === 'vote'
          ? reason
          : null;
      if (activeTab !== 'auth') {
        returnDestinationRef.current = {
          tab: activeTab,
          topicId: selectedTopicId,
          pollId: selectedPollId,
          standaloneNoteId: standaloneSharedNoteId,
        };
      }
      setAuthPromptReason(normalizedReason);
      setSelectedTopicId(null);
      setActiveTab('auth');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [user, authReady, cachedSession, activeTab, selectedTopicId, selectedPollId, standaloneSharedNoteId]
  );

  useEffect(() => {
    if (user && activeTab === 'auth') {
      const dest = returnDestinationRef.current;
      const uidMods = resolveActiveEnabledModules(
        userProfile,
        user.uid,
        ownerAllowedModules,
        { isAdmin }
      );
      const fallbackTab = resolveFirstEnabledTab(uidMods, {
        hideVideo: hideVideoTabForCurrentUser,
        hideMpoll: false,
        isSuspended,
        ownerAllowedModules,
        isAdmin,
      });
      setAuthPromptReason(null);
      if (
        dest.standaloneNoteId &&
        isNavTabAllowedForModules('chat', uidMods, {
          isSuspended,
          ownerAllowedModules,
          isAdmin,
        })
      ) {
        setStandaloneSharedNoteId(dest.standaloneNoteId);
        setActiveTab('chat');
        setSelectedCategory('all');
        setSelectedTopicId(null);
      } else if (dest.topicId) {
        const candidate = dest.tab === 'auth' || dest.tab === 'all' ? 'kijiweni' : dest.tab;
        const allowed = isNavTabAllowedForModules(candidate, uidMods, {
          hideVideo: hideVideoTabForCurrentUser,
          hideMpoll: false,
          isSuspended,
          ownerAllowedModules,
          isAdmin,
        });
        const nextTab = allowed ? candidate : fallbackTab;
        setActiveTab(nextTab);
        setSelectedCategory(
          nextTab === 'kijiweni'
            ? 'Kijiweni'
            : nextTab === 'fursa'
              ? 'Fursa'
              : nextTab === 'makala'
                ? 'Makala'
                : 'all'
        );
        setSelectedTopicId(allowed ? dest.topicId : null);
      } else if (
        dest.tab === 'votes' &&
        isNavTabAllowedForModules('votes', uidMods, {
          isSuspended,
          ownerAllowedModules,
          isAdmin,
        })
      ) {
        setActiveTab('votes');
        setSelectedCategory('all');
        setSelectedTopicId(null);
        setSelectedPollId(dest.pollId);
      } else if (
        dest.tab === 'chat' &&
        isNavTabAllowedForModules('chat', uidMods, {
          isSuspended,
          ownerAllowedModules,
          isAdmin,
        })
      ) {
        setActiveTab('chat');
        setSelectedCategory('all');
        setSelectedTopicId(null);
      } else {
        setActiveTab(fallbackTab);
        setSelectedCategory(
          fallbackTab === 'kijiweni'
            ? 'Kijiweni'
            : fallbackTab === 'fursa'
              ? 'Fursa'
              : fallbackTab === 'makala'
                ? 'Makala'
                : 'all'
        );
        setSelectedTopicId(null);
      }
    }
  }, [user, activeTab, userProfile, hideVideoTabForCurrentUser, isSuspended, ownerAllowedModules, isAdmin]);

  const activePresenceArea: PresenceArea = useMemo(() => {
    if (activeTab === 'chat') return 'mchart';
    if (activeTab === 'kijiweni') return 'kijiweni';
    if (activeTab === 'video') return 'video';
    if (activeTab === 'fursa') return 'fursa';
    if (activeTab === 'makala') return 'makala';
    if (activeTab === 'votes') return 'votes';
    if (activeTab === 'safety') return 'profile';
    return 'forum';
  }, [activeTab]);

  const handleSignOut = async () => {
    const uidToClear = user?.uid || cachedSession?.uid || null;
    clearCachedAuthSession();
    clearCachedUserProfile(uidToClear);
    clearResumeAppState();
    setCachedSession(null);
    setUserProfile(null);
    if (user) {
      await writeUserPresence(user.uid, {
        displayName: userProfile?.displayName || user.displayName || 'Mwanachama',
        isOnline: false,
        isTypingInMchart: false,
        replyingToName: '',
        activeArea: activePresenceArea,
      }).catch(() => {});
    }
    await unregisterFcmDeviceToken(uidToClear).catch(() => {});
    await signOut(auth);
    setOnlyMine(false);
    setLang('sw');
    showToast('Umetoka kwenye akaunti yako.');
  };

  const handleToggleHideVideoTab = useCallback(async () => {
    if (!user || !isAdmin) return;
    const next = !hideVideoTabForUsers;
    try {
      await updateHideVideoTabForUsers(user.uid, next);
      showToast(
        next
          ? tr(
              'Kipengele cha Video kimefichwa kwa watumiaji wengine.',
              'Video tab is now hidden from other users.'
            )
          : tr(
              'Kipengele cha Video kimewekwa wazi kwa watumiaji wote.',
              'Video tab is now visible to everyone.'
            )
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kubadilisha uonekano wa Video.', 'Failed to update Video visibility.'),
        'error'
      );
    }
  }, [user, isAdmin, hideVideoTabForUsers, showToast, tr]);

  const handleToggleHideMpollTab = useCallback(async () => {
    if (!user || !isAdmin) return;
    const next = !hideMpollTabForUsers;
    try {
      await updateSiteNavSettings(user.uid, {
        hideMpollTabForUsers: next,
      });
      showToast(
        next
          ? tr(
              'Kitufe cha "Tengeneza Mpoll Mpya" kimefichwa kwa watumiaji wengine (wanaweza kupiga kura tu).',
              '"Create New Mpoll" button is now hidden from other users (voting remains open).'
            )
          : tr(
              'Kitufe cha "Tengeneza Mpoll Mpya" kimewekwa wazi kwa watumiaji wote.',
              '"Create New Mpoll" button is now visible to everyone.'
            )
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kubadilisha uonekano wa kitufe cha Mpoll.', 'Failed to update Mpoll button visibility.'),
        'error'
      );
    }
  }, [user, isAdmin, hideMpollTabForUsers, showToast, tr]);

  const handleToggleHideGoogleSignIn = useCallback(async () => {
    if (!user || !isAdmin) return;
    const next = !hideGoogleSignInForUsers;
    try {
      await updateSiteNavSettings(user.uid, {
        hideGoogleSignInForUsers: next,
      });
      setHideGoogleSignInForUsers(next);
      try {
        window.localStorage.setItem(MALOSHA_HIDE_GOOGLE_CACHE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      showToast(
        next
          ? tr(
              'Icon ya kuingia kwa Google imefichwa. Watumiaji watatumia Email na Password.',
              'Google Sign-In button is now hidden. Users will use Email and Password.'
            )
          : tr(
              'Icon ya kuingia kwa Google imefunguliwa tena kwa watumiaji wote.',
              'Google Sign-In button is now visible again.'
            )
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kubadilisha mpangilio wa Google Sign-In.', 'Failed to update Google Sign-In visibility.'),
        'error'
      );
    }
  }, [user, isAdmin, hideGoogleSignInForUsers, showToast, tr]);

  const handleOpenAdminMembers = useCallback(() => {
    setAuthPromptReason(null);
    setSelectedTopicId(null);
    setActiveTab('safety');
    setSelectedCategory('all');
    setOpenAdminMembersSignal((s) => s + 1);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleLockPlatform = useCallback(
    async (reason: string) => {
      if (!user || !isAdmin) {
        throw new Error(tr('Mmiliki pekee ndiye anayeweza kufunga jukwaa.', 'Owner only.'));
      }
      const res = await lockEntirePlatform(user, reason);
      if (res.sent) {
        showToast(
          tr(
            `Jukwaa lote limefungwa na email ya kufungua imetumwa kwenda ${res.recipient}.`,
            `Entire platform locked and unlock email sent to ${res.recipient}.`
          )
        );
      } else {
        showToast(
          tr(
            'Jukwaa lote limefungwa! Tumia kitufe cha Email kilichoonyeshwa kutuma kiungo cha kufungua.',
            'Entire platform locked! Use the email button shown to send your unlock link.'
          )
        );
      }
      return res;
    },
    [user, isAdmin, showToast, tr]
  );

  const handleUnlockPlatform = useCallback(async () => {
    if (!user || !isAdmin) {
      throw new Error(tr('Mmiliki pekee ndiye anayeweza kufungua jukwaa.', 'Owner only.'));
    }
    await unlockEntirePlatform(user);
    showToast(
      tr(
        'Jukwaa limefunguliwa kikamilifu! Watumiaji wote sasa wanaweza kulitumia.',
        'Platform unlocked! Everyone can use the platform again.'
      )
    );
  }, [user, isAdmin, showToast, tr]);

  const handleSaveEnabledModules = useCallback(
    async (modules: AppModuleId[]) => {
      if (!user) throw new Error(tr('Ingia kwanza.', 'Please sign in first.'));
      const rawCleaned = sanitizeEnabledModules(modules) || ['kijiweni'];
      const cleaned =
        applyOwnerModuleLock(rawCleaned, ownerAllowedModules, { isAdmin }) || ['kijiweni'];
      await updateUserEnabledModules(user.uid, cleaned);
      writeCachedUserModules(user.uid, cleaned);
      setUserProfile((prev) => {
        if (!prev) return prev;
        const updated = { ...prev, enabledModules: cleaned };
        writeCachedUserProfile(updated);
        return updated;
      });
      setModuleOverrideTick((t) => t + 1);
      if (
        activeTabRef.current !== 'safety' &&
        !isNavTabAllowedForModules(activeTabRef.current, cleaned, {
          hideVideo: hideVideoTabForCurrentUser,
          hideMpoll: false,
          isSuspended,
          ownerAllowedModules,
          isAdmin,
        })
      ) {
        const nextTab = resolveFirstEnabledTab(cleaned, {
          hideVideo: hideVideoTabForCurrentUser,
          hideMpoll: false,
          isSuspended,
          ownerAllowedModules,
          isAdmin,
        });
        setActiveTab(nextTab);
        setSelectedTopicId(null);
        setSelectedCategory(
          nextTab === 'kijiweni'
            ? 'Kijiweni'
            : nextTab === 'fursa'
              ? 'Fursa'
              : nextTab === 'makala'
                ? 'Makala'
                : 'all'
        );
      }
      showToast(
        tr(
          'Vipengele vyako vimehifadhiwa! Mfumo umebadilika papo hapo.',
          'Your selected modules are saved! Platform updated immediately.'
        )
      );
    },
    [user, ownerAllowedModules, isAdmin, hideVideoTabForCurrentUser, isSuspended, showToast, tr]
  );

  const handleSelectTab = (tab: NavTab) => {
    if (isSuspended && tab !== 'kijiweni' && tab !== 'safety' && tab !== 'auth') {
      showToast(
        tr(
          'Akaunti yako imefungwa. Unaweza kusoma Kijiweni pekee (bila kuandika chochote).',
          'Your account is closed. You can only read Kijiweni (read-only).'
        ),
        'error'
      );
      setActiveTab('kijiweni');
      setSelectedCategory('Kijiweni');
      setSelectedTopicId(null);
      return;
    }
    if (tab === 'video' && hideVideoTabForCurrentUser) {
      return;
    }
    if (
      !isNavTabAllowedForModules(tab, activeEnabledModules, {
        hideVideo: hideVideoTabForCurrentUser,
        hideMpoll: false,
        isSuspended,
        ownerAllowedModules,
        isAdmin,
      })
    ) {
      return;
    }
    setAuthPromptReason(null);
    if (tab === 'chat' && activeTab !== 'chat') {
      setMchartSubTab('direct');
      setActiveDirectChatId(null);
    }
    if (tab !== 'video') {
      setInitialVideoId(null);
    }
    if (tab !== 'votes') {
      setSelectedPollId(null);
    }
    if (tab === 'kijiweni') {
      markBoardSeen('Kijiweni');
    } else if (tab === 'fursa') {
      markBoardSeen('Fursa');
    } else if (tab === 'makala') {
      markBoardSeen('Makala');
    } else if (tab === 'votes') {
      markVotesSeen();
    } else if (tab === 'video') {
      markVideosSeen();
    }
    setActiveTab(tab);
    setSelectedTopicId(null);
    if (tab === 'kijiweni') {
      setSelectedCategory('Kijiweni');
      setKijiweniEntryToken((n) => n + 1);
    } else if (tab === 'fursa') {
      setSelectedCategory('Fursa');
    } else if (tab === 'makala') {
      setSelectedCategory('Makala');
      setSortMode('newest');
      setMakalaEntryToken((n) => n + 1);
    } else {
      setSelectedCategory('all');
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
      });
    }
  };

  const handleSelectBoard = (board: TopicCategory) => {
    const normalized = normalizeBoardCategory(board);
    if (isSuspended && normalized !== 'Kijiweni') {
      showToast(
        tr(
          'Akaunti yako imefungwa. Unaweza kusoma Kijiweni pekee.',
          'Your account is closed. You can only read Kijiweni.'
        ),
        'error'
      );
      setSelectedCategory('Kijiweni');
      setSelectedTopicId(null);
      setActiveTab('kijiweni');
      return;
    }
    const boardTab: NavTab =
      normalized === 'Fursa' ? 'fursa' : normalized === 'Makala' ? 'makala' : 'kijiweni';
    if (
      !isNavTabAllowedForModules(boardTab, activeEnabledModules, {
        hideVideo: hideVideoTabForCurrentUser,
        hideMpoll: false,
        isSuspended,
        ownerAllowedModules,
        isAdmin,
      })
    ) {
      handleSelectTab(firstEnabledTab);
      return;
    }
    markBoardSeen(normalized);
    setSelectedCategory(normalized);
    setSelectedTopicId(null);
    if (normalized === 'Kijiweni') {
      setActiveTab('kijiweni');
      setKijiweniEntryToken((n) => n + 1);
    } else if (normalized === 'Fursa') {
      setActiveTab('fursa');
    } else {
      setActiveTab('makala');
      setSortMode('newest');
      setMakalaEntryToken((n) => n + 1);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'auto' });
      });
    }
  };

  const latestMakala = useMemo(() => {
    if (isSuspended) return [];
    return topics
      .filter(
        (t) =>
          normalizeBoardCategory(t.category) === 'Makala' &&
          t.status !== 'private' &&
          t.status !== 'archived'
      )
      .sort((a, b) => {
        const am = a.createdAt ? a.createdAt.toMillis() : Date.now();
        const bm = b.createdAt ? b.createdAt.toMillis() : Date.now();
        return bm - am;
      });
  }, [topics, isSuspended]);

  const openTopicFromFeed = useCallback(
    (topicId: string) => {
      if (isSuspended) {
        const match = topics.find((t) => t.id === topicId);
        if (match && normalizeBoardCategory(match.category) !== 'Kijiweni') {
          showToast(
            tr(
              'Akaunti yako imefungwa. Unaweza kusoma Kijiweni pekee.',
              'Your account is closed. Only Kijiweni reading is allowed.'
            ),
            'error'
          );
          return;
        }
      }
      markTopicRead(topicId);
      setOnlyMine(false);
      setSearchQuery('');
      setResetKijiweniFilterSignal((n) => n + 1);
      if (typeof window !== 'undefined') {
        feedScrollYRef.current = window.scrollY || window.pageYOffset || 0;
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      setSelectedTopicId(topicId);
    },
    [markTopicRead, isSuspended, topics, showToast, tr]
  );

  // Clamp active section & open topics strictly to Kijiweni (or safety profile) when suspended, or allowed modules
  useEffect(() => {
    if (isSuspended) {
      if (activeTab !== 'kijiweni' && activeTab !== 'safety' && activeTab !== 'auth') {
        setActiveTab('kijiweni');
        setSelectedCategory('Kijiweni');
        setSelectedTopicId(null);
      }
      if (selectedTopic && normalizeBoardCategory(selectedTopic.category) !== 'Kijiweni') {
        setSelectedTopicId(null);
        setSharedTopicFallback(null);
      }
      return;
    }
    if (selectedTopic && activeEnabledModules !== null) {
      const board = normalizeBoardCategory(selectedTopic.category);
      const boardAllowed =
        board === 'Makala'
          ? hasMakalaModule
          : board === 'Fursa'
            ? hasFursaModule
            : hasKijiweniModule;
      if (!boardAllowed) {
        setSelectedTopicId(null);
        setSharedTopicFallback(null);
      }
    }
  }, [
    isSuspended,
    activeTab,
    selectedTopic,
    activeEnabledModules,
    hasKijiweniModule,
    hasFursaModule,
    hasMakalaModule,
  ]);

  // When a topic detail is open (e.g. via deep link or notification), mark topic + its reply alerts read
  useEffect(() => {
    if (!selectedTopicId) return;
    markTopicRead(selectedTopicId);
    if (!user?.uid) return;
    const matchingUnreadIds = userNotifications
      .filter((n) => !n.isRead && !optimisticReadUserNotifIds.has(n.id) && n.topicId === selectedTopicId)
      .map((n) => n.id);
    if (matchingUnreadIds.length > 0) {
      markUserNotifIdsReadOptimistic(matchingUnreadIds);
      void markAllUserNotificationsRead(user.uid, matchingUnreadIds);
      matchingUnreadIds.forEach((id) => {
        void dismissPhoneNotifications(`malosha-reply-${id}`);
      });
    }
  }, [selectedTopicId, user?.uid, userNotifications, optimisticReadUserNotifIds, markTopicRead, markUserNotifIdsReadOptimistic]);

  const handleMarkNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!user?.uid) return;
      markUserNotifIdsReadOptimistic([notificationId]);
      await markUserNotificationRead(user.uid, notificationId);
      void dismissPhoneNotifications(`malosha-reply-${notificationId}`);
    },
    [user?.uid, markUserNotifIdsReadOptimistic]
  );

  const handleMarkAllNotificationsRead = useCallback(
    async (notificationIds: string[]) => {
      if (!user?.uid || notificationIds.length === 0) return;
      markUserNotifIdsReadOptimistic(notificationIds);
      await markAllUserNotificationsRead(user.uid, notificationIds);
      notificationIds.forEach((id) => {
        void dismissPhoneNotifications(`malosha-reply-${id}`);
      });
    },
    [user?.uid, markUserNotifIdsReadOptimistic]
  );

  const returnToFeed = useCallback(() => {
    setSelectedTopicId(null);
    if (typeof window !== 'undefined') {
      const restoreY = feedScrollYRef.current;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: restoreY, behavior: 'auto' });
      });
    }
  }, []);

  useEffect(() => {
    if (loadingTopics) return;
    if (!initialTopicsLoadedRef.current) {
      knownTopicIdsRef.current = new Set(topics.map((t) => t.id));
      initialTopicsLoadedRef.current = true;
      return;
    }

    if (suppressNextTopicsAlertRef.current) {
      knownTopicIdsRef.current = new Set(topics.map((t) => t.id));
      suppressNextTopicsAlertRef.current = false;
      return;
    }

    const newlyPublishedList = topics.filter((t) => {
      if (knownTopicIdsRef.current.has(t.id) || t.status === 'private' || t.status === 'archived') return false;
      if (readTopicIdsRef.current.has(t.id)) return false;
      if (hasNotifiedEventId(`topic:${t.id}`)) return false;
      const createdMs = t.createdAt ? t.createdAt.toMillis() : Date.now();
      return createdMs >= todayStartMsRef.current;
    });
    knownTopicIdsRef.current = new Set(topics.map((t) => t.id));

    const latestByBoard = new Map<PrimaryBoard, Topic>();
    const kijiweniNewEntries: Array<{
      id?: string;
      authorName: string;
      authorPhoto?: string;
      timestampMs?: number;
    }> = [];
    for (const candidate of newlyPublishedList) {
      if (candidate.authorId === user?.uid || candidate.status === 'private') continue;
      markNotifiedEventId(`topic:${candidate.id}`);
      const board = normalizeBoardCategory(candidate.category);
      if (isSuspended && board !== 'Kijiweni') continue;
      const createdMs = candidate.createdAt ? candidate.createdAt.toMillis() : Date.now();
      if (board === 'Kijiweni') {
        kijiweniNewEntries.push({
          id: candidate.id,
          authorName: candidate.authorName || candidate.newsSource || 'Mwanachama',
          authorPhoto: candidate.authorPhoto || candidate.coverImage || candidate.images?.[0] || '',
          timestampMs: createdMs,
        });
      }
      if (!latestByBoard.has(board)) {
        latestByBoard.set(board, candidate);
      }
    }

    if (kijiweniNewEntries.length > 0) {
      pushXNewPostNotice(kijiweniNewEntries);
      setLiveNewsBannerCount((prev) => prev + kijiweniNewEntries.length);
    }

    if (latestByBoard.size > 0) {
      playIncomingMessageSound();
      latestByBoard.forEach((newlyPublished, board) => {
        const alertTitle =
          board === 'Makala'
            ? tr('Habari Mpya · Makala', 'Breaking News · Makala')
            : board === 'Fursa'
              ? tr('Fursa Mpya · Malosha', 'New Opportunity · Fursa')
              : tr('Chapisho Jipya · Kijiweni', 'New Post · Kijiweni');
        const alertBody = newlyPublished.title.trim() || newlyPublished.body.slice(0, 100);
        const popSource: NotificationPopSource =
          board === 'Makala' ? 'makala' : board === 'Fursa' ? 'fursa' : 'kijiweni';
        const targetTab: NavTab =
          board === 'Makala' ? 'makala' : board === 'Fursa' ? 'fursa' : 'kijiweni';
        const coverUrl =
          board === 'Makala'
            ? resolveMakalaCover(newlyPublished.coverImage || newlyPublished.images?.[0]) || undefined
            : newlyPublished.coverImage || newlyPublished.images?.[0] || undefined;
        const createdMs = newlyPublished.createdAt ? newlyPublished.createdAt.toMillis() : Date.now();

        upsertPopNotification({
          id: `pop:board:${board}`,
          source: popSource,
          platform: 'facebook',
          title: `${newlyPublished.authorName} · ${board}`,
          sourceLabel: board,
          body: alertBody.slice(0, 140),
          avatarName: newlyPublished.authorName || 'Mwanachama',
          avatarPhoto: newlyPublished.authorPhoto || '',
          ...(board === 'Kijiweni' && kijiweniNewEntries.length > 1
            ? {
                extraAvatars: kijiweniNewEntries.slice(0, 3).map((e) => ({
                  name: e.authorName,
                  photo: e.authorPhoto,
                })),
                unreadCount: kijiweniNewEntries.length,
              }
            : {}),
          actorUid: newlyPublished.authorId || undefined,
          thumbnailUrl: coverUrl,
          timestampMs: createdMs,
          target: {
            tab: targetTab,
            topicId: newlyPublished.id,
          },
        });
        if (board !== 'Kijiweni') {
          void sendPhoneNotification({
            title: alertTitle,
            body: alertBody,
            topicId: newlyPublished.id,
            timestampMs: createdMs,
            badgeCount: Math.max(1, totalAppUnreadCountRef.current + 1),
          });
        } else {
          void updateAppBadgeCount(Math.max(1, totalAppUnreadCountRef.current + kijiweniNewEntries.length));
        }
      });
    }
  }, [loadingTopics, topics, user?.uid, isSuspended, tr, upsertPopNotification, pushXNewPostNotice, hasNotifiedEventId, markNotifiedEventId]);

  // Seed initial X-style new posts notification & matching Kijiweni pop notification on load for unread today posts
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      storageHydratedForUid !== user.uid ||
      !hasKijiweniModule ||
      isBanned ||
      activeTab === 'auth' ||
      initialKijiweniXSeededRef.current
    ) {
      return;
    }

    const ackCutoff = kijiweniXAckMsRef.current;
    const nowCap = Date.now();
    const getItemEffectiveMs = (t: Topic) =>
      Math.min(
        t.newsPublishedAtMs && t.newsPublishedAtMs > 0
          ? t.newsPublishedAtMs
          : t.createdAt
            ? t.createdAt.toMillis()
            : 0,
        nowCap
      );
    const freshKijiweni = topics
      .filter((t) => {
        if (t.status === 'private' || t.status === 'archived') return false;
        if (normalizeBoardCategory(t.category) !== 'Kijiweni') return false;
        if (t.authorId === user.uid) return false;
        if (readTopicIdsRef.current.has(t.id)) return false;
        const ms = getItemEffectiveMs(t);
        if (ms < todayStartMs) return false;
        if (ackCutoff > 0 && ms <= ackCutoff) return false;
        return true;
      })
      .sort((a, b) => getItemEffectiveMs(b) - getItemEffectiveMs(a));

    if (freshKijiweni.length === 0) {
      if (!loadingTopics && !loadingLiveNews) {
        initialKijiweniXSeededRef.current = true;
      }
      return;
    }

    initialKijiweniXSeededRef.current = true;
    const seedEntries = freshKijiweni.map((t) => ({
      id: t.id,
      authorName: t.authorName || t.newsSource || 'Kijiweni',
      authorPhoto: t.authorPhoto || t.coverImage || t.images?.[0] || '',
      timestampMs: Math.min(
        t.newsPublishedAtMs && t.newsPublishedAtMs > 0
          ? t.newsPublishedAtMs
          : t.createdAt
            ? t.createdAt.toMillis()
            : Date.now(),
        nowCap
      ),
    }));

    setLiveNewsBannerCount(seedEntries.length);
    pushXNewPostNotice(seedEntries);
  }, [
    authReady,
    user,
    storageHydratedForUid,
    hasKijiweniModule,
    isBanned,
    activeTab,
    topics,
    todayStartMs,
    loadingTopics,
    loadingLiveNews,
    pushXNewPostNotice,
    upsertPopNotification,
  ]);

  // Seed initial WhatsApp/Facebook pop notifications once on load ONLY for today's remaining unread items
  useEffect(() => {
    if (
      !authReady ||
      storageHydratedForUid !== (user?.uid || null) ||
      isSuspended ||
      activeTab === 'auth'
    ) {
      return;
    }

    if (
      hasChatModule &&
      !loadingChat &&
      user &&
      !isKickedFromGroup &&
      !seededPopSourcesRef.current.has('mchart_group')
    ) {
      seededPopSourcesRef.current.add('mchart_group');
      const chatCutoff = Math.max(effectiveGroupReadMs, todayStartMs);
      const unreadGroupMsgs = chatMessages.filter((m) => {
        if (m.isDeleted || m.senderId === user.uid) return false;
        if (m.deletedForUids && m.deletedForUids.includes(user.uid)) return false;
        const ms = m.createdAt ? m.createdAt.toMillis() : Date.now();
        return ms >= todayStartMs && ms > chatCutoff;
      });
      if (unreadGroupMsgs.length > 0 && !(activeTab === 'chat' && mchartSubTab === 'messages')) {
        const latest = unreadGroupMsgs[0];
        const preview =
          latest.text.trim() ||
          (latest.attachmentType === 'audio'
            ? tr('Ujumbe wa sauti', 'Voice note')
            : latest.attachmentType === 'image'
              ? tr('Alituma picha', 'Sent a photo')
              : `📄 ${latest.attachmentName || tr('Nyaraka', 'Document')}`);
        upsertPopNotification({
          id: 'pop:mchart_group',
          source: 'mchart_group',
          platform: 'whatsapp',
          title: `${latest.senderName} · ${mchartGroupSettings.groupName || 'Mchat Group'}`,
          sourceLabel: 'Mchat Group',
          body: preview.slice(0, 140),
          avatarName: latest.senderName,
          avatarPhoto: latest.senderPhoto || '',
          actorUid: latest.senderId || undefined,
          timestampMs: latest.createdAt ? latest.createdAt.toMillis() : Date.now(),
          unreadCount: unreadGroupMsgs.length,
          target: { tab: 'chat', mchartSubTab: 'messages' },
        });
      }
    }

    if (hasChatModule && user && directChats.length > 0 && !seededPopSourcesRef.current.has('mchart_dm')) {
      seededPopSourcesRef.current.add('mchart_dm');
      directChats.forEach((t) => {
        const unread = user.uid === t.participantA ? t.unreadCountA : t.unreadCountB;
        if (unread <= 0) return;
        const msgMs = t.lastMessageAt
          ? t.lastMessageAt.toMillis()
          : t.updatedAt
            ? t.updatedAt.toMillis()
            : 0;
        if (msgMs < todayStartMs) return;
        if (activeTab === 'chat' && mchartSubTab === 'direct' && activeDirectChatId === t.chatId) return;
        const otherIsA = t.participantA !== user.uid;
        const otherName = otherIsA ? t.participantAName : t.participantBName;
        const otherPhoto = otherIsA ? t.participantAPhoto : t.participantBPhoto;
        const otherUid = otherIsA ? t.participantA : t.participantB;
        upsertPopNotification({
          id: `pop:mchart_dm:${t.chatId}`,
          source: 'mchart_dm',
          platform: 'whatsapp',
          title: otherName,
          sourceLabel: 'Mchat DM',
          body: (t.lastMessageText || tr('Ujumbe mpya wa siri', 'New private message')).slice(0, 140),
          avatarName: otherName,
          avatarPhoto: otherPhoto || '',
          actorUid: otherUid || undefined,
          timestampMs: msgMs,
          unreadCount: unread,
          target: { tab: 'chat', mchartSubTab: 'direct', chatId: t.chatId },
        });
      });
    }

    if (hasChatModule && !loadingNotes && user && !seededPopSourcesRef.current.has('mchart_note')) {
      seededPopSourcesRef.current.add('mchart_note');
      const notesCutoff = Math.max(lastSeenNotesMs, todayStartMs);
      const unreadNotes = mchartNotes.filter((n) => {
        if (n.isArchived || n.visibility === 'private' || n.authorId === user.uid) return false;
        if (readNoteIds.has(n.id)) return false;
        const ms = n.createdAt ? n.createdAt.toMillis() : Date.now();
        return ms >= todayStartMs && ms > notesCutoff;
      });
      if (unreadNotes.length > 0 && !(activeTab === 'chat' && mchartSubTab === 'notes')) {
        const latest = unreadNotes[0];
        upsertPopNotification({
          id: 'pop:mchart_note',
          source: 'mchart_note',
          platform: 'whatsapp',
          title: latest.title,
          sourceLabel: 'Mchat Slide',
          body: latest.summary || latest.body.slice(0, 130) || tr('Slide mpya ipo tayari.', 'New slide ready.'),
          avatarName: latest.authorName || 'Mmiliki',
          actorUid: latest.authorId || undefined,
          timestampMs: latest.createdAt ? latest.createdAt.toMillis() : Date.now(),
          unreadCount: unreadNotes.length,
          target: { tab: 'chat', mchartSubTab: 'notes' },
        });
      }
    }

    if (needTopicsFeed && !loadingTopics && !seededPopSourcesRef.current.has('boards')) {
      seededPopSourcesRef.current.add('boards');
      (['Kijiweni', 'Makala', 'Fursa'] as PrimaryBoard[]).forEach((board) => {
        if (board === 'Kijiweni' && !hasKijiweniModule) return;
        if (board === 'Makala' && !hasMakalaModule) return;
        if (board === 'Fursa' && !hasFursaModule) return;
        const cutoff = Math.max(boardLastSeen[board] || 0, todayStartMs);
        const unreadForBoard = topics.filter((t) => {
          if (t.status === 'private' || t.status === 'archived') return false;
          if (normalizeBoardCategory(t.category) !== board) return false;
          if (user?.uid && t.authorId === user.uid) return false;
          if (readTopicIds.has(t.id)) return false;
          const ms = t.createdAt ? t.createdAt.toMillis() : Date.now();
          return ms >= todayStartMs && ms > cutoff;
        });
        if (unreadForBoard.length > 0) {
          const latest = unreadForBoard[0];
          const popSource: NotificationPopSource =
            board === 'Makala' ? 'makala' : board === 'Fursa' ? 'fursa' : 'kijiweni';
          const targetTab: NavTab =
            board === 'Makala' ? 'makala' : board === 'Fursa' ? 'fursa' : 'kijiweni';
          const coverUrl =
            board === 'Makala'
              ? resolveMakalaCover(latest.coverImage || latest.images?.[0]) || undefined
              : latest.coverImage || latest.images?.[0] || undefined;
          upsertPopNotification({
            id: `pop:board:${board}`,
            source: popSource,
            platform: 'facebook',
            title: `${latest.authorName} · ${board}`,
            sourceLabel: board,
            body: (latest.title || latest.body).slice(0, 140),
            avatarName: latest.authorName || 'Mwanachama',
            avatarPhoto: latest.authorPhoto || '',
            actorUid: latest.authorId || undefined,
            thumbnailUrl: coverUrl,
            timestampMs: latest.createdAt ? latest.createdAt.toMillis() : Date.now(),
            unreadCount: unreadForBoard.length,
            target: { tab: targetTab, topicId: latest.id },
          });
        }
      });
    }

    if (hasVotesModule && !loadingPolls && !seededPopSourcesRef.current.has('mpoll')) {
      seededPopSourcesRef.current.add('mpoll');
      const votesCutoff = Math.max(votesLastSeenMs, todayStartMs);
      const unreadPolls = polls.filter((p) => {
        if (isPollHiddenFromPublic(p)) return false;
        if (!isPollEffectivelyOpen(p)) return false;
        if (user?.uid && (userPollBallots[p.id] || p.createdBy === user.uid)) return false;
        if (readPollIds.has(p.id)) return false;
        const ms = p.createdAt ? p.createdAt.toMillis() : Date.now();
        return ms >= todayStartMs && ms > votesCutoff;
      });
      if (unreadPolls.length > 0) {
        const latest = unreadPolls[0];
        upsertPopNotification({
          id: 'pop:mpoll',
          source: 'mpoll',
          platform: 'facebook',
          title: (latest.question || 'Mpoll').slice(0, 90),
          sourceLabel: 'Mpoll',
          body: `${latest.createdByName || 'Malosha'} · ${tr('Kura ipo wazi, gusa kupiga kura.', 'Poll is open, tap to vote.')}`,
          avatarName: latest.createdByName || 'Malosha Mpoll',
          avatarPhoto: latest.createdByPhoto || '',
          actorUid: latest.createdBy || undefined,
          timestampMs: latest.createdAt ? latest.createdAt.toMillis() : Date.now(),
          unreadCount: unreadPolls.length,
          target: { tab: 'votes', pollId: latest.id },
        });
      }
    }

    if (user && userNotifications.length > 0 && !seededPopSourcesRef.current.has('replies')) {
      seededPopSourcesRef.current.add('replies');
      const unreadNotifs = userNotifications.filter((n) => {
        if (n.isRead || optimisticReadUserNotifIds.has(n.id)) return false;
        const ms = n.createdAt ? n.createdAt.toMillis() : Date.now();
        return ms >= todayStartMs;
      });
      if (unreadNotifs.length > 0) {
        const latest = unreadNotifs[0];
        const isModerationAlert =
          latest.type === 'account_moderation' ||
          latest.type === 'video_moderation' ||
          latest.type === 'post_moderation';
        upsertPopNotification({
          id: `pop:reply:${latest.id}`,
          source: isModerationAlert ? 'moderation' : 'reply',
          platform: 'facebook',
          title: isModerationAlert
            ? latest.topicTitle || tr('Taarifa ya Usalama', 'Safety Notice')
            : latest.type === 'comment_reply'
              ? tr(`${latest.actorName} amejibu maoni yako`, `${latest.actorName} replied to your comment`)
              : tr(`${latest.actorName} ametoa maoni kwenye chapisho lako`, `${latest.actorName} commented on your post`),
          sourceLabel: isModerationAlert ? tr('Usalama', 'Safety') : latest.topicCategory || 'Kijiweni',
          body: isModerationAlert
            ? latest.replyPreview.slice(0, 120)
            : `${latest.topicTitle ? `${latest.topicTitle.slice(0, 48)} · ` : ''}"${latest.replyPreview.slice(0, 95)}"`,
          avatarName: latest.actorName || 'Malosha',
          avatarPhoto: latest.actorPhoto || '',
          actorUid: latest.actorId || undefined,
          timestampMs: latest.createdAt ? latest.createdAt.toMillis() : Date.now(),
          unreadCount: unreadNotifs.length,
          target: {
            tab: isModerationAlert ? 'safety' : 'kijiweni',
            topicId: isModerationAlert ? undefined : latest.topicId || undefined,
            notificationId: latest.id,
          },
        });
      }
    }
  }, [
    authReady,
    storageHydratedForUid,
    todayStartMs,
    isSuspended,
    activeTab,
    mchartSubTab,
    activeDirectChatId,
    user,
    isKickedFromGroup,
    loadingChat,
    chatMessages,
    effectiveGroupReadMs,
    mchartGroupSettings.groupName,
    directChats,
    loadingNotes,
    mchartNotes,
    readNoteIds,
    lastSeenNotesMs,
    loadingTopics,
    topics,
    boardLastSeen,
    readTopicIds,
    loadingPolls,
    polls,
    userPollBallots,
    readPollIds,
    votesLastSeenMs,
    userNotifications,
    optimisticReadUserNotifIds,
    tr,
    upsertPopNotification,
    hasChatModule,
    hasKijiweniModule,
    hasMakalaModule,
    hasFursaModule,
    hasVotesModule,
    needTopicsFeed,
  ]);

  // Keep NotificationPopStack synchronized when unread counts become zero via reading
  useEffect(() => {
    const unreadNotifIds = new Set(
      userNotifications
        .filter((n) => {
          if (n.isRead || optimisticReadUserNotifIds.has(n.id)) return false;
          const ms = n.createdAt ? n.createdAt.toMillis() : Date.now();
          return ms >= todayStartMs;
        })
        .map((n) => n.id)
    );
    removePopsWhere((pop) => {
      if (pop.timestampMs > 0 && pop.timestampMs < todayStartMs) return true;
      if (pop.source === 'mchart_group' && unreadChatCount === 0) return true;
      if (pop.source === 'mchart_note' && unreadNotesCount === 0) return true;
      if (pop.source === 'kijiweni') {
        return Boolean(pop.target.topicId && readTopicIds.has(pop.target.topicId));
      }
      if (pop.source === 'fursa' && unreadCounts.fursa === 0) return true;
      if (pop.source === 'makala' && unreadCounts.makala === 0) return true;
      if (pop.source === 'mpoll' && (unreadCounts.votes || 0) === 0) return true;
      if (pop.source === 'video' && (unreadCounts.video || 0) === 0) return true;
      if (pop.source === 'mchart_dm' && pop.target.chatId && user) {
        const thread = directChats.find((t) => t.chatId === pop.target.chatId);
        if (!thread) return true;
        const c = user.uid === thread.participantA ? thread.unreadCountA : thread.unreadCountB;
        if (c <= 0) return true;
      }
      if ((pop.source === 'reply' || pop.source === 'moderation') && pop.target.notificationId) {
        if (!unreadNotifIds.has(pop.target.notificationId)) return true;
      }
      return false;
    });
  }, [
    unreadChatCount,
    unreadNotesCount,
    unreadCounts,
    readTopicIds,
    directChats,
    user,
    userNotifications,
    optimisticReadUserNotifIds,
    todayStartMs,
    removePopsWhere,
  ]);

  const handleOpenPollFromAlert = useCallback(
    (pollId?: string) => {
      markVotesSeen();
      if (pollId) markPollRead(pollId);
      setSelectedTopicId(null);
      setSelectedCategory('all');
      setSelectedPollId(pollId || null);
      setActiveTab('votes');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [markVotesSeen, markPollRead]
  );

  const handleOpenMchartFromAlert = useCallback(
    (subTab: 'direct' | 'messages' | 'notes' | 'diary') => {
      if (subTab === 'messages') markGroupMessagesSeen();
      if (subTab === 'notes') markNotesSeen();
      setSelectedTopicId(null);
      setSelectedCategory('all');
      setActiveDirectChatId(null);
      setActiveTab('chat');
      setMchartSubTab(subTab);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [markGroupMessagesSeen, markNotesSeen]
  );

  const clearAllAlertsFromBell = useCallback(() => {
    markBoardSeen('Kijiweni');
    markBoardSeen('Makala');
    markBoardSeen('Fursa');
    markVotesSeen();
    markVideosSeen();
    markGroupMessagesSeen();
    markNotesSeen();
    markAdminSignupsSeen();
    if (user?.uid) {
      const unreadIds = userNotifications
        .filter((n) => !n.isRead && !optimisticReadUserNotifIds.has(n.id))
        .map((n) => n.id);
      if (unreadIds.length > 0) {
        markUserNotifIdsReadOptimistic(unreadIds);
        void markAllUserNotificationsRead(user.uid, unreadIds);
      }
      directChats.forEach((t) => {
        const unread = user.uid === t.participantA ? t.unreadCountA : t.unreadCountB;
        if (unread > 0) {
          void markDirectChatRead(t.chatId, user.uid, t.participantA);
        }
      });
      void syncPushBadgeToServer(0);
    }
    void dismissPhoneNotifications(undefined, { clearBadge: true });
    void updateAppBadgeCount(0);
  }, [
    markBoardSeen,
    markVotesSeen,
    markVideosSeen,
    markGroupMessagesSeen,
    markNotesSeen,
    markAdminSignupsSeen,
    user?.uid,
    userNotifications,
    optimisticReadUserNotifIds,
    markUserNotifIdsReadOptimistic,
    directChats,
  ]);

  const blockIfSuspended = useCallback(() => {
    if (!isSuspended) return false;
    showToast(
      tr(
        'Akaunti yako imefungwa na mmiliki wa jukwaa. Huwezi kufanya hatua hii.',
        'Your account has been closed by the platform owner. This action is blocked.'
      ),
      'error'
    );
    return true;
  }, [isSuspended, showToast, tr]);

  const handleOpenNewTopic = () => {
    if (!user) {
      showToast(
        tr(
          'Tengeneza akaunti au ingia (kwa Google au Jisajili kawaida) ili kuchapisha mada.',
          'Create an account or sign in (Google or Register) to create a post.'
        ),
        'error'
      );
      handleSignIn('post');
      return;
    }
    if (blockIfSuspended()) return;
    const viewingInlineBoard =
      !selectedTopicId &&
      (activeTab === 'kijiweni' ||
        activeTab === 'fursa' ||
        activeTab === 'makala' ||
        (activeTab === 'all' &&
          (selectedCategory === 'Kijiweni' ||
            selectedCategory === 'Fursa' ||
            selectedCategory === 'Makala')));

    if (viewingInlineBoard) {
      setInlineExpandRequest((n) => n + 1);
      return;
    }
    setEditingTopic(null);
    setComposerOpen(true);
  };

  const handleSaveTopic = async (
    data: {
      title: string;
      body: string;
      category: TopicCategory;
      tags: string[];
      company?: string;
      location?: string;
      jobType?: string;
      deadline?: string;
      applyInfo?: string;
      coverImage?: string;
      images?: string[];
      bodyFontStyle?: KijiweniFontStyle;
    },
    options?: { silent?: boolean; stayOnFeed?: boolean }
  ) => {
    if (!user || blockIfSuspended()) return;
    if (editingTopic) {
      await editTopic(editingTopic.id, data);
      if (!options?.silent) {
        showToast(tr('Mabadiliko yamehifadhiwa.', 'Changes saved.'));
      }
      topicsBoardCacheRef.current.ts = 0;
      setTopicsRefreshTick((prev) => prev + 1);
    } else {
      const newId = await createTopic(
        user,
        userProfile?.displayName || user.displayName || 'Mwanachama',
        data
      );
      topicsBoardCacheRef.current.ts = 0;
      setTopicsRefreshTick((prev) => prev + 1);
      if (!options?.silent) {
        if (!options?.stayOnFeed) {
          setSelectedTopicId(newId);
        }
        showToast(tr('Chapisho lako jipya limewekwa hewani!', 'Your new post is now live!'));
      }
    }
  };

  const handleCreateKijiweniPost = async (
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
  ) => {
    if (!user) {
      showToast(
        tr(
          'Tengeneza akaunti au ingia (kwa Google au Jisajili kawaida) ili kuchapisha.',
          'Create an account or sign in (Google or Register) to post.'
        ),
        'error'
      );
      handleSignIn('post');
      return;
    }
    if (blockIfSuspended()) return;
    await createTopic(
      user,
      userProfile?.displayName || user.displayName || 'Mwanachama',
      {
        title: data.title,
        body: data.body,
        category: 'Kijiweni',
        tags: data.tags,
        ...(data.coverImage ? { coverImage: data.coverImage } : {}),
        ...(data.images && data.images.length > 0 ? { images: data.images } : {}),
        ...(data.bodyFontStyle ? { bodyFontStyle: data.bodyFontStyle } : {}),
        ...(data.status === 'private' ? { status: 'private' } : {}),
      }
    );
    topicsBoardCacheRef.current.ts = 0;
    setTopicsRefreshTick((prev) => prev + 1);
    if (!options?.silent) {
      showToast(
        data.status === 'private'
          ? tr(
              'Chapisho lako limehifadhiwa kwa faragha (linaonekana kwenye akaunti yako tu).',
              'Your post was saved privately (visible only in your account).'
            )
          : tr('Chapisho lako limewekwa Kijiweni!', 'Your post is now live in Kijiweni!')
      );
    }
  };

  const handleCreateFursaPost = async (data: {
    title: string;
    body: string;
    tags: string[];
    company?: string;
    location?: string;
    jobType?: string;
    deadline?: string;
    applyInfo?: string;
    coverImage?: string;
  }) => {
    if (!user) {
      showToast(
        tr(
          'Tengeneza akaunti au ingia (kwa Google au Jisajili kawaida) ili kuchapisha fursa.',
          'Create an account or sign in (Google or Register) to post an opportunity.'
        ),
        'error'
      );
      handleSignIn('post');
      return;
    }
    if (blockIfSuspended()) return;
    await createTopic(
      user,
      userProfile?.displayName || user.displayName || 'Mwanachama',
      {
        title: data.title,
        body: data.body,
        category: 'Fursa',
        tags: data.tags,
        company: data.company,
        location: data.location,
        jobType: data.jobType,
        deadline: data.deadline,
        applyInfo: data.applyInfo,
        ...(data.coverImage ? { coverImage: data.coverImage } : {}),
      }
    );
    topicsBoardCacheRef.current.ts = 0;
    setTopicsRefreshTick((prev) => prev + 1);
    showToast(tr('Tangazo lako la fursa limewekwa hewani!', 'Your opportunity listing is live!'));
  };

  const handleCreateMakalaPost = async (data: {
    title: string;
    body: string;
    tags: string[];
    coverImage?: string;
    references?: Array<{ label: string; url: string }>;
  }): Promise<string | void> => {
    if (!user) {
      showToast(
        tr(
          'Tengeneza akaunti au ingia (kwa Google au Jisajili kawaida) ili kuchapisha makala.',
          'Create an account or sign in (Google or Register) to publish an article.'
        ),
        'error'
      );
      handleSignIn('post');
      return;
    }
    if (blockIfSuspended()) return;
    const createdId = await createTopic(
      user,
      userProfile?.displayName || user.displayName || 'Mwanachama',
      {
        title: data.title,
        body: data.body,
        category: 'Makala',
        tags: data.tags,
        ...(data.coverImage ? { coverImage: data.coverImage } : {}),
        ...(data.references && data.references.length > 0 ? { references: data.references } : {}),
      }
    );
    topicsBoardCacheRef.current.ts = 0;
    setTopicsRefreshTick((prev) => prev + 1);
    showToast(
      tr(
        'Makala yako imechapishwa kwenye chumba cha habari!',
        'Your article has been published to the newsroom!'
      )
    );
    return createdId;
  };

  // Keep per-account & global deleted/hidden AI posts synced across auth switches & tabs
  useEffect(() => {
    setHiddenAiTopicIds(readHiddenAiTopicIds(user?.uid || null));
    setDeletedAiRevision((v) => v + 1);
  }, [user?.uid]);

  useEffect(() => {
    return subscribeKijiweniStudioChange(() => {
      setHiddenAiTopicIds(readHiddenAiTopicIds(activeUidRef.current));
      setDeletedAiRevision((v) => v + 1);
    });
  }, []);

  // Quietly preload Profile bundle during browser idle time (Mchat, Mpoll & M-Ai are bundled directly for 0ms instant switching)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const warm = () => {
      void preloadSafetyGuidelines().catch(() => {});
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warm, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warm, 1400);
    return () => window.clearTimeout(timer);
  }, []);

  const handleSendKijiweniPostToStudio = useCallback(
    (topic: Topic) => {
      const scopeUid = user?.uid || null;
      saveLikedKijiweniPostForStudio(scopeUid, topic);
      setPendingStudioKijiweniImport(scopeUid, topic);
      setSelectedTopicId(null);
      setActiveTab('safety');
      setOpenPosterStudioSignal((n) => n + 1);
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      showToast(
        tr(
          'Inafungua Malosha Studio na kichwa & picha ya Kijiweni (mipangilio yako itabaki ilivyo)!',
          'Opening Malosha Studio with Kijiweni headline & photo (your settings stay intact)!'
        )
      );
    },
    [user?.uid, showToast, tr]
  );

  const handleHideAiTopicForMe = useCallback(
    (topic: Topic) => {
      const scopeUid = user?.uid || null;
      setConfirmState({
        title: tr('Futa Chapisho Hili Kwako?', 'Delete This Post for You?'),
        message: tr(
          'Chapisho hili la AI litafutika kabisa kwenye akaunti yako na halitaonekana tena hata ukirudia kufungua au kwenye arifa.',
          'This AI post will be permanently removed from your account and notifications.'
        ),
        confirmLabel: tr('Ndiyo, Futa Kwangu', 'Yes, Delete for Me'),
        destructive: true,
        action: async () => {
          const next = hideAiTopicForAccount(scopeUid, topic.id, topic, false);
          setHiddenAiTopicIds(new Set(next));
          setDeletedAiRevision((v) => v + 1);
          pruneTopicFromXBanner(topic.id);
          const reg = readDeletedAiRegistry(scopeUid);
          setLiveNewsRawItems((prev) =>
            prev.filter((it) => {
              const tid = buildLiveNewsTopicId(it.link || it.id, it.originalTitle || it.title);
              return !isRawAiNewsItemDeletedOrHidden(it, tid, reg);
            })
          );
          if (selectedTopicId === topic.id) {
            setSelectedTopicId(null);
          }
          showToast(
            tr(
              'Chapisho limefutwa kwenye akaunti yako pekee.',
              'Post deleted from your account only.'
            )
          );
        },
      });
    },
    [user?.uid, selectedTopicId, showToast, tr, pruneTopicFromXBanner]
  );

  const handleToggleTopicVote = async (topic: Topic) => {
    const isKijiweniPost = normalizeBoardCategory(topic.category) === 'Kijiweni';
    if (topic.id.startsWith('live_news_')) {
      const willLike = !liveNewsLikesSet.has(topic.id);
      recordKijiweniEngagement(user?.uid || null, topic, willLike ? 'like' : 'unlike');
      if (isKijiweniPost) {
        if (willLike) saveLikedKijiweniPostForStudio(user?.uid || null, topic);
        else removeLikedKijiweniPostForStudio(user?.uid || null, topic.id);
      }
      setLiveNewsLikesSet((prev) => {
        const next = new Set(prev);
        if (willLike) next.add(topic.id);
        else next.delete(topic.id);
        try {
          window.localStorage.setItem('malosha_live_news_likes_v1', JSON.stringify(Array.from(next).slice(-250)));
        } catch {
          // ignore storage quota
        }
        return next;
      });
      patchTopicCountsInState(topic.id, (item) => ({
        ...item,
        upvotesCount: Math.max(0, (item.upvotesCount || 0) + (willLike ? 1 : -1)),
      }));
      setKijiweniLikesVersion((v) => v + 1);
      if (user && !user.isAnonymous) {
        void ensureLiveNewsTopicPersisted(topic)
          .then(() => toggleTopicVote(topic.id, user.uid, !willLike))
          .catch(() => {});
      }
      return;
    }
    if (!user) {
      showToast(
        tr(
          'Tengeneza akaunti au ingia (kwa Google au Jisajili kawaida) ili kupenda chapisho.',
          'Create an account or sign in (Google or Register) to like this post.'
        ),
        'error'
      );
      handleSignIn('like');
      return;
    }
    if (blockIfSuspended()) return;
    const hasVoted = votedTopicIds.has(topic.id);
    recordKijiweniEngagement(user.uid, topic, hasVoted ? 'unlike' : 'like');
    if (isKijiweniPost) {
      if (!hasVoted) saveLikedKijiweniPostForStudio(user.uid, topic);
      else removeLikedKijiweniPostForStudio(user.uid, topic.id);
    }
    checkedVoteKeysRef.current.add(`${user.uid}:${topic.id}`);
    setVotedTopicIds((prev) => {
      const next = new Set(prev);
      if (hasVoted) next.delete(topic.id);
      else next.add(topic.id);
      writeCachedVotedTopicIds(user.uid, next);
      return next;
    });
    patchTopicCountsInState(topic.id, (item) => ({
      ...item,
      upvotesCount: Math.max(0, (item.upvotesCount || 0) + (hasVoted ? -1 : 1)),
    }));
    setKijiweniLikesVersion((v) => v + 1);
    try {
      await toggleTopicVote(topic.id, user.uid, hasVoted);
      const checkMap = readCachedVoteCheckMap(user.uid);
      checkMap[topic.id] = Date.now();
      writeCachedVoteCheckMap(user.uid, checkMap);
    } catch (err) {
      // Revert optimistic vote update on failure
      if (isKijiweniPost) {
        if (hasVoted) saveLikedKijiweniPostForStudio(user.uid, topic);
        else removeLikedKijiweniPostForStudio(user.uid, topic.id);
      }
      setVotedTopicIds((prev) => {
        const next = new Set(prev);
        if (hasVoted) next.add(topic.id);
        else next.delete(topic.id);
        writeCachedVotedTopicIds(user.uid, next);
        return next;
      });
      patchTopicCountsInState(topic.id, (item) => ({
        ...item,
        upvotesCount: Math.max(0, (item.upvotesCount || 0) + (hasVoted ? 1 : -1)),
      }));
      throw err;
    }
  };

  const handleToggleLock = async (topic: Topic) => {
    if (blockIfSuspended()) return;
    const nextStatus = topic.status === 'locked' ? 'open' : 'locked';
    await updateTopicStatus(topic.id, nextStatus);
    showToast(
      nextStatus === 'locked'
        ? tr(
            'Mjadala umefungwa. Majibu mapya yamesitishwa.',
            'Discussion locked. New replies are disabled.'
          )
        : tr('Mjadala umefunguliwa tena.', 'Discussion reopened.')
    );
  };

  const handleTogglePrivateTopic = async (topic: Topic) => {
    if (!user || topic.authorId !== user.uid || blockIfSuspended()) return;
    if (topic.status === 'archived') return;
    const nextStatus = topic.status === 'private' ? 'open' : 'private';
    await updateTopicStatus(topic.id, nextStatus);
    const isMakala = normalizeBoardCategory(topic.category) === 'Makala';
    showToast(
      nextStatus === 'private'
        ? isMakala
          ? tr(
              'Makala imeondolewa kwa wengine — bado inaonekana kwako tu.',
              'Article hidden from others — still visible to you only.'
            )
          : tr(
              'Chapisho limefungwa na sasa linaonekana kwenye akaunti yako tu.',
              'Post locked to private and visible only in your account.'
            )
        : isMakala
          ? tr(
              'Makala imerejeshwa na sasa inaonekana kwa wote.',
              'Article restored and now visible to everyone.'
            )
          : tr(
              'Chapisho limefunguliwa tena na sasa linaonekana kwa wote.',
              'Post unlocked and now visible to everyone.'
            )
    );
  };

  const handleToggleArchive = async (topic: Topic) => {
    if (!isAdmin) return;
    const nextStatus = topic.status === 'archived' ? 'open' : 'archived';
    await updateTopicStatus(topic.id, nextStatus);
    const isMakala = normalizeBoardCategory(topic.category) === 'Makala';
    if (nextStatus === 'archived') {
      if (!isMakala) {
        setSelectedTopicId(null);
      }
      showToast(
        isMakala
          ? tr(
              'Makala imeondolewa kwa wengine — bado inaonekana kwako tu.',
              'Article hidden from others — still visible to you only.'
            )
          : tr(
              'Chapisho limefungwa na kuondolewa kwa watumiaji wengine.',
              'Post closed and removed from public view.'
            )
      );
    } else {
      showToast(
        isMakala
          ? tr('Makala imerejeshwa kwa watumiaji wote.', 'Article restored for everyone.')
          : tr('Chapisho limerejeshwa hewani.', 'Post restored to public view.')
      );
    }
  };

  const handleTogglePin = async (topic: Topic) => {
    if (blockIfSuspended()) return;
    try {
      await toggleTopicPin(topic.id, !topic.isPinned);
      showToast(
        !topic.isPinned
          ? tr('Mada imebandikwa juu.', 'Post pinned to top.')
          : tr('Bandiko limeondolewa.', 'Post unpinned.')
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : tr('Imeshindwa kubadili bandiko.', 'Failed to toggle pin.'),
        'error'
      );
    }
  };

  const handleDeleteTopic = (topic: Topic) => {
    if (blockIfSuspended()) return;
    const activeUid = user?.uid || auth.currentUser?.uid || null;
    if (!activeUid) {
      handleSignIn('post');
      return;
    }
    if (!isAdmin && isAiKijiweniPost(topic)) {
      handleHideAiTopicForMe(topic);
      return;
    }
    if (!isAdmin && topic.authorId !== activeUid) {
      showToast(
        tr(
          'Huna ruhusa ya kufuta chapisho la mtu mwingine.',
          'You can only delete your own posts.'
        ),
        'error'
      );
      return;
    }
    setConfirmState({
      title: tr('Futa Mada Hii?', 'Delete This Post?'),
      message: tr(
        'Je, una uhakika unataka kufuta mada hii kabisa? Hatua hii haiwezi kubatilishwa.',
        'Are you sure you want to permanently delete this post? This action cannot be undone.'
      ),
      confirmLabel: tr('Ndiyo, Futa Mada', 'Yes, Delete Post'),
      destructive: true,
      action: async () => {
        const targetId = topic.id;
        const isAiPost = isAiKijiweniPost(topic);
        const isVirtualLiveNews = targetId.startsWith('live_news_');

        deletedTopicIdsRef.current.add(targetId);
        setDeletedTopicIds((prev) => {
          const next = new Set(prev);
          next.add(targetId);
          return next;
        });

        if (isAiPost) {
          const nextHidden = hideAiTopicForAccount(activeUid, targetId, topic, true);
          setHiddenAiTopicIds(new Set(nextHidden));
          setDeletedAiRevision((v) => v + 1);
          const reg = readDeletedAiRegistry(activeUid);
          setLiveNewsRawItems((prev) =>
            prev.filter((it) => {
              const tid = buildLiveNewsTopicId(it.link || it.id, it.originalTitle || it.title);
              return !isRawAiNewsItemDeletedOrHidden(it, tid, reg);
            })
          );
        }

        pruneTopicFromXBanner(targetId);
        setBaseTopics((prev) => {
          const next = prev.filter((item) => item.id !== targetId);
          writeCachedTopics(next);
          return next;
        });
        setOlderArchiveTopics((prev) => prev.filter((item) => item.id !== targetId));
        setPopularArchiveTopics((prev) => prev.filter((item) => item.id !== targetId));
        setSharedTopicFallback((prev) => (prev?.id === targetId ? null : prev));

        if (isVirtualLiveNews) {
          // Virtual syndicated news may also have a persisted copy if someone liked/replied; attempt silent cleanup without ever restoring
          void deleteTopic(targetId, { isAdmin }).catch(() => {});
          topicsBoardCacheRef.current.ts = 0;
          setSelectedTopicId((prev) => (prev === targetId ? null : prev));
          showToast(tr('Chapisho la AI limefutwa kabisa.', 'AI post permanently deleted.'));
          return;
        }

        try {
          await deleteTopic(targetId, { isAdmin });
          topicsBoardCacheRef.current.ts = 0;
          setSelectedTopicId((prev) => (prev === targetId ? null : prev));
          showToast(tr('Mada imefutwa kabisa.', 'Post permanently deleted.'));
        } catch (err) {
          if (isAiPost) {
            // Even if remote doc was already gone, keep persistent AI signature deleted so it never returns
            topicsBoardCacheRef.current.ts = 0;
            setSelectedTopicId((prev) => (prev === targetId ? null : prev));
            showToast(tr('Chapisho la AI limefutwa kabisa.', 'AI post permanently deleted.'));
            return;
          }
          deletedTopicIdsRef.current.delete(targetId);
          setDeletedTopicIds((prev) => {
            const next = new Set(prev);
            next.delete(targetId);
            return next;
          });
          setBaseTopics((prev) => {
            if (prev.some((item) => item.id === targetId)) return prev;
            const restored = [topic, ...prev].sort((a, b) => {
              const msA = a.createdAt ? a.createdAt.toMillis() : Date.now();
              const msB = b.createdAt ? b.createdAt.toMillis() : Date.now();
              return msB - msA;
            });
            writeCachedTopics(restored);
            return restored;
          });
          const rawMsg = err instanceof Error ? err.message : '';
          showToast(
            rawMsg && !rawMsg.startsWith('{')
              ? rawMsg
              : tr(
                  'Imeshindwa kufuta chapisho hili. Tafadhali hakikisha umeingia na akaunti yako kisha jaribu tena.',
                  'Failed to delete this post. Please make sure you are signed in and try again.'
                ),
            'error'
          );
        }
      },
    });
  };

  const handleSubmitReport = async (reason: ReportReason, details: string) => {
    if (!user || !reportTarget || blockIfSuspended()) return;
    await submitReport(
      user.uid,
      reportTarget.targetType,
      reportTarget.targetId,
      reportTarget.topicId,
      reason,
      details
    );
    showToast(
      tr(
        'Ripoti yako imepokelewa na itakaguliwa kwa usalama wa jukwaa.',
        'Your report was received and will be reviewed for community safety.'
      )
    );
  };

  const handleSeedStarterTopics = async () => {
    if (!user || blockIfSuspended()) return;
    setSeeding(true);
    try {
      await seedStarterTopics(
        user,
        userProfile?.displayName || user.displayName || 'Mwanachama'
      );
      showToast(
        tr(
          'Maudhui ya mfano ya Kijiweni, Fursa, na Makala yamepakiwa.',
          'Starter posts for Kijiweni, Opportunities, and Articles loaded.'
        )
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveProfile = async (
    displayName: string,
    bio: string,
    phoneNumber?: string
  ) => {
    if (!user || blockIfSuspended()) return;
    const saved = await updateUserProfile(user.uid, displayName, bio);
    const cleanName = saved.displayName;
    setUserProfile((prev) =>
      prev
        ? {
            ...prev,
            displayName: cleanName,
            bio: bio.trim(),
            ...(saved.nameChangedAtMs ? { nameChangedAtMs: saved.nameChangedAtMs } : {}),
            ...(saved.previousNames ? { previousNames: saved.previousNames } : {}),
          }
        : prev
    );
    setLocalUserIdentity(user.uid, { displayName: cleanName });
    await updateProfile(user, { displayName: cleanName }).catch(() => {});
    if (phoneNumber !== undefined) {
      await updatePrivatePhoneNumber(user.uid, phoneNumber);
      setUserPhone(phoneNumber.trim());
    }
    await propagateUserIdentityAcrossAccount(user.uid, { displayName: cleanName }).catch(() => {});
  };

  const handleUpdateProfilePhoto = async (photoURL: string) => {
    if (!user || blockIfSuspended()) return;
    const cleanUrl = await updateUserProfilePhoto(
      user.uid,
      photoURL,
      userProfile?.displayName || user.displayName || 'Mwanachama'
    );
    setUserProfile((prev) => (prev ? { ...prev, photoURL: cleanUrl } : prev));
    setLocalUserIdentity(user.uid, { photoURL: cleanUrl });
    await updateProfile(user, { photoURL: cleanUrl || null }).catch(() => {});
    await propagateUserIdentityAcrossAccount(user.uid, { photoURL: cleanUrl }).catch(() => {});
  };

  const handleToggleProfileDetailsPublic = async (isPublic: boolean) => {
    if (!user || blockIfSuspended()) return;
    const saved = await updateUserProfileDetailsVisibility(user.uid, isPublic);
    setUserProfile((prev) => (prev ? { ...prev, profileDetailsPublic: saved } : prev));
    showToast(
      saved
        ? tr(
            'Taarifa za wasifu sasa zinaonekana kwa wanachama wengine.',
            'Profile details are now visible to other members.'
          )
        : tr(
            'Taarifa za wasifu zimefichwa kwa wengine. Picha ya profile bado inaonekana.',
            'Profile details are now hidden from others. Profile photo stays visible.'
          )
    );
  };

  const composerDefaultCategory: TopicCategory | 'all' =
    activeTab === 'kijiweni'
      ? 'Kijiweni'
      : activeTab === 'fursa'
        ? 'Fursa'
        : activeTab === 'makala'
          ? 'Makala'
          : selectedCategory;

  const activeIdentityUid = user?.uid || (!authReady ? cachedSession?.uid : null) || null;
  const modulesHydratedForCurrentUser =
    !activeIdentityUid ||
    profileModulesResolvedUid === activeIdentityUid ||
    Boolean(readCachedUserModules(activeIdentityUid)) ||
    Boolean(readCachedUserProfile(activeIdentityUid));
  const navVisibilityReady = siteNavLoaded && modulesHydratedForCurrentUser;
  const appReady = (authReady || Boolean(cachedSession)) && navVisibilityReady;
  const isMchartView = activeTab === 'chat' && !selectedTopic && !selectedTopicId;
  const isVideoView = activeTab === 'video' && !selectedTopic && !selectedTopicId;
  const isMpollView = activeTab === 'votes' && !selectedTopic && !selectedTopicId;
  const isAiView = activeTab === 'ai' && !selectedTopic && !selectedTopicId;
  const isMpollDarkBlue = isMpollView && mpollBgTheme === 'darkblue';
  const isAuthView = !user && !cachedSession;
  const isFullStageView = isMchartView || isVideoView || isAiView;
  const isKijiweniView =
    !isFullStageView &&
    !isAuthView &&
    (selectedTopic
      ? normalizeBoardCategory(selectedTopic.category) === 'Kijiweni'
      : activeTab === 'kijiweni' ||
        (activeTab === 'all' && selectedCategory === 'Kijiweni'));
  const isKijiweniFeedRoot =
    isKijiweniView && !selectedTopic && !selectedTopicId;
  const isKijiweniFullScreen = Boolean(
    isKijiweniFeedRoot && kijiweniAppearance.fullScreenFeed
  );
  const moveMobileNavUnderHeader = Boolean(
    kijiweniAppearance.moveMobileNavUnderHeader
  );
  const isMakalaView =
    !isFullStageView &&
    !isAuthView &&
    (selectedTopic
      ? normalizeBoardCategory(selectedTopic.category) === 'Makala'
      : activeTab === 'makala' ||
        (activeTab === 'all' && selectedCategory === 'Makala'));
  const lockViewportToScreen = isFullStageView || isAuthView;
  const { isKeyboardOpen: mobileKeyboardOpen, keyboardHeight } = useMobileKeyboardState();

  // Always land at the exact top of Kijiweni feed whenever entering Kijiweni (without affecting feed mixing)
  useEffect(() => {
    if (!isKijiweniFeedRoot || typeof window === 'undefined') return;
    window.scrollTo({ top: 0, behavior: 'auto' });
    const raf = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
    const timer = window.setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }, 60);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [kijiweniEntryToken, isKijiweniFeedRoot]);

  useEffect(() => {
    if (!lockViewportToScreen || typeof window === 'undefined') {
      return;
    }

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    window.scrollTo(0, 0);

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [lockViewportToScreen]);

  if (isBanned) {
    const activeDisplayName =
      userProfile?.displayName || user?.displayName || cachedSession?.displayName || '';
    const activeEmail = user?.email || cachedSession?.email || '';
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1A050A] via-[#2B0912] to-[#0F172A] px-4 py-10 flex items-center justify-center text-slate-900">
        <div className="w-full max-w-lg rounded-2xl border border-rose-500/30 bg-white p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-3.5">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 ring-1 ring-rose-300">
              <Ban className="h-7 w-7" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-extrabold tracking-widest text-rose-700 uppercase">
                Malosha Forums
              </p>
              <h1 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
                {tr('Akaunti Yako Imebaniwa', 'Your Account Has Been Banned')}
              </h1>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-700">
            {tr(
              'Akaunti yako imebaniwa na kufutwa matumizi yake na mmiliki wa mfumo. Huwezi kuona chapisho, mazungumzo (Mchat), video wala kipengele chochote kwenye jukwaa hili.',
              'Your account has been banned by the platform owner. You cannot view posts, Mchat messages, videos, or any sections of this platform.'
            )}
          </p>

          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50/90 p-4">
            <p className="text-[11px] font-extrabold tracking-wide text-rose-800 uppercase">
              {tr('Sababu ya Kubaniwa', 'Ban Reason')}
            </p>
            <p className="mt-1.5 text-sm font-semibold whitespace-pre-wrap text-slate-900">
              {userProfile?.bannedReason ||
                tr(
                  'Ukiukaji mkubwa wa masharti ya Malosha Forums.',
                  'Serious violation of platform terms.'
                )}
            </p>
          </div>

          {(activeDisplayName || activeEmail) && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <span className="text-slate-500">{tr('Akaunti:', 'Account:')}</span>{' '}
              <strong className="text-slate-900">
                {activeDisplayName || activeEmail}
                {activeDisplayName && activeEmail ? ` (${activeEmail})` : ''}
              </strong>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-500">
              {tr('Wasiliana na mmiliki wa jukwaa kwa msaada.', 'Contact the platform owner for assistance.')}
            </span>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-rose-800"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Ondoka / Badili Akaunti', 'Sign Out')}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (platformLock.isLocked && !isAdmin) {
    if (activeTab === 'auth' && !user) {
      return (
        <div className="min-h-screen bg-slate-950 flex flex-col">
          <div className="border-b border-red-800/50 bg-red-950/90 px-4 py-2.5 text-center text-xs font-semibold text-red-100">
            {pendingPlatformUnlockToken
              ? tr(
                  `Ingia kama Mmiliki (${ADMIN_EMAIL}) kuthibitisha kiungo cha kufungua jukwaa.`,
                  `Sign in as Owner (${ADMIN_EMAIL}) to verify the platform unlock link.`
                )
              : tr(
                  `Jukwaa limefungwa kwa muda — Ingia kama Mmiliki (${ADMIN_EMAIL}) pekee.`,
                  `Platform is locked — Owner sign-in (${ADMIN_EMAIL}) only.`
                )}
          </div>
          <div className="flex-1 overflow-hidden">
            <Suspense fallback={null}>
              <AuthView
                promptReason={null}
                hideGoogleSignIn={hideGoogleSignInForUsers}
                hideVideoTab={hideVideoTabForUsers}
                hideMpollTab={false}
                ownerAllowedModules={ownerAllowedModules}
                onBack={() => setActiveTab('kijiweni')}
                onSuccess={() => {
                  setActiveTab('kijiweni');
                }}
              />
            </Suspense>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-gradient-to-br from-[#061322] via-[#0E2640] to-[#163A5F] px-4 py-10 flex items-center justify-center text-slate-900">
        <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-white p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-700 ring-1 ring-red-200">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[11px] font-extrabold tracking-widest text-red-700 uppercase">
                Malosha Forums
              </p>
              <h1 className="font-display text-xl font-bold text-slate-900 sm:text-2xl">
                {tr('Jukwaa Limefungwa Kwa Muda', 'Platform Temporarily Locked')}
              </h1>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            {tr(
              'Mmiliki wa mfumo amefunga jukwaa lote kwa muda. Hakuna mtumiaji anayeweza kusoma au kutumia kipengele chochote hadi lifunguliwe tena.',
              'The platform owner has temporarily locked the entire platform. All sections are unavailable until the owner reopens it.'
            )}
          </p>

          <div className="mt-4 rounded-xl border border-red-200 bg-red-50/70 p-4">
            <p className="text-[11px] font-extrabold tracking-wide text-red-800 uppercase">
              {tr('Sababu kutoka kwa Mmiliki', 'Reason from Platform Owner')}
            </p>
            <p className="mt-1.5 text-sm font-semibold whitespace-pre-wrap text-slate-900">
              {platformLock.reason || tr('Matengenezo ya mfumo.', 'System maintenance.')}
            </p>
          </div>

          {pendingPlatformUnlockToken && (
            <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-sky-950">
              <p className="font-bold">
                {tr(
                  'Kiungo cha kufungua jukwaa kutoka email kimetambuliwa!',
                  'Platform unlock link from email detected!'
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-sky-800">
                {tr(
                  `Bofya kitufe hapa chini uingie na akaunti ya mmiliki (${ADMIN_EMAIL}) ili kulifungua jukwaa papo hapo.`,
                  `Sign in with the owner account (${ADMIN_EMAIL}) below to immediately unlock the platform.`
                )}
              </p>
            </div>
          )}

          {user && !isAdmin && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <span className="truncate">
                {tr('Umeingia kama:', 'Signed in as:')}{' '}
                <strong className="text-slate-900">{user.email || user.displayName}</strong>
              </span>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Toka', 'Sign Out')}</span>
              </button>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <span className="text-xs text-slate-500">
              {unlockingPlatformBusy
                ? tr('Inafungua jukwaa...', 'Unlocking platform...')
                : tr('Mmiliki pekee anaweza kufungua.', 'Only the owner can unlock.')}
            </span>
            {!user && (
              <button
                type="button"
                onClick={() => setActiveTab('auth')}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0E2640] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#163A5F]"
              >
                <Lock className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span>
                  {pendingPlatformUnlockToken
                    ? tr('Ingia kama Mmiliki & Fungua', 'Owner Sign-In & Unlock')
                    : tr('Mmiliki? Ingia Kufungua', 'Owner? Sign In to Unlock')}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (standaloneResearchId && !isAuthView) {
    return (
      <Suspense fallback={null}>
        <StandaloneSharedResearchView reportId={standaloneResearchId} />
      </Suspense>
    );
  }

  if (standaloneSharedNoteId && !isAuthView) {
    return (
      <Suspense fallback={null}>
        <StandaloneSharedNoteView
          noteId={standaloneSharedNoteId}
          currentUser={user}
          currentProfile={userProfile}
          isAdmin={isAdmin}
          onRequestSignIn={() => handleSignIn('comment')}
          onSwitchNoteId={(nid) => {
            setStandaloneSharedNoteId(nid);
            if (typeof window !== 'undefined') {
              window.history.pushState(null, '', `/n/${encodeURIComponent(nid)}`);
            }
          }}
          onExitToPlatform={
            user
              ? () => {
                  setStandaloneSharedNoteId(null);
                  setActiveTab('chat');
                  setMchartSubTab('notes');
                  if (typeof window !== 'undefined') {
                    window.history.replaceState(null, '', '/?tab=mchart&view=notes');
                  }
                }
              : undefined
          }
        />
      </Suspense>
    );
  }

  return (
    <UserPresenceProvider
      authReady={authReady}
      userUid={user?.uid || null}
      displayName={userProfile?.displayName || user?.displayName || 'Mwanachama'}
      activeArea={activePresenceArea}
      isSuspended={isSuspended}
    >
    <div
      className={`min-h-screen w-full max-w-full overflow-x-clip flex flex-col text-slate-900 transition-colors duration-300 ${
        isMpollDarkBlue
          ? 'bg-gradient-to-b from-[#041024] via-[#081D3A] to-[#0D2B54]'
          : isKijiweniView
            ? 'bg-[#E5E9EF]'
            : 'bg-[#F1F4F8]'
      }`}
    >
      <AppLaunchLoader
        ready={appReady}
        instant={Boolean((cachedSession || user) && navVisibilityReady)}
      />
      <OfflineIndicator />

      {!isAuthView && navVisibilityReady && (
        <div
          className={
            isMchartView || isAiView || isKijiweniFullScreen
              ? 'hidden'
              : isVideoView
                ? 'hidden md:block'
                : ''
          }
        >
          <Header
            activeTab={activeTab}
            onSelectTab={handleSelectTab}
            onPreloadTab={preloadTabChunk}
            onOpenTopic={openTopicFromFeed}
            topics={topics}
            videos={videos}
            userUid={user?.uid || (!authReady ? cachedSession?.uid || null : null)}
            userProfile={userProfile}
            userDisplayName={
              userProfile?.displayName ||
              user?.displayName ||
              (!authReady ? cachedSession?.displayName : '') ||
              'Mwanachama'
            }
            userPhoto={
              userProfile
                ? userProfile.photoURL
                : user?.photoURL || (!authReady ? cachedSession?.photoURL || '' : '')
            }
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            authBusy={authBusy}
            onToast={showToast}
            unreadCounts={unreadCounts}
            unreadChatCount={unreadChatCount}
            groupUnreadCount={unreadChatCount}
            unreadDirectCount={unreadDirectCount}
            unreadNotesCount={unreadNotesCount}
            polls={polls}
            readTopicIds={readTopicIds}
            readPollIds={readPollIds}
            boardLastSeen={boardLastSeen}
            votesLastSeenMs={votesLastSeenMs}
            userNotifications={effectiveUserNotifications}
            onMarkNotificationRead={handleMarkNotificationRead}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onOpenPoll={handleOpenPollFromAlert}
            onOpenMchart={handleOpenMchartFromAlert}
            onMarkTopicBellRead={markTopicRead}
            onMarkPollBellRead={markPollRead}
            onClearAllBellAlerts={clearAllAlertsFromBell}
            hideVideoTab={hideVideoTabForCurrentUser}
            hideMpollTab={false}
            enabledModules={activeEnabledModules}
            ownerAllowedModules={ownerAllowedModules}
            recentSignups={adminRecentSignups}
            unreadSignupCount={unreadSignupCount}
            signupLastSeenMs={adminSignupLastSeenMs}
            onMarkSignupsSeen={markAdminSignupsSeen}
            onOpenAdminMembers={handleOpenAdminMembers}
            totalUsersCount={totalUsersCount}
            loadingUsersCount={loadingUsersCount}
            onRefreshTotalUsersCount={() => void refreshPlatformUsersCount()}
            headerTheme={headerTheme}
            moveMobileNavUnderHeader={moveMobileNavUnderHeader}
          />
        </div>
      )}

      {firestoreQuotaExceeded && !quotaBannerDismissed && (
        <div
          role="status"
          className="fixed bottom-16 md:bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md z-[65] rounded-2xl border border-amber-300 bg-amber-50/95 px-4 py-3 text-xs text-amber-950 shadow-lg backdrop-blur-xs"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
            <div className="flex-1 min-w-0 leading-relaxed">
              <p className="font-bold text-amber-950">
                {tr(
                  'Kikomo cha matumizi ya bure ya hifadhidata (Spark Free Quota) kimefikiwa kwa leo',
                  'Daily free database quota reached for today'
                )}
              </p>
              <p className="mt-0.5 text-[11px] text-amber-900">
                {tr(
                  'Unaendelea kuona machapisho yaliyohifadhiwa. Kikomo hujiweka upya usiku wa manane (Midnight PT) au unaweza kuongeza mpango:',
                  'Showing cached posts safely. Quota resets daily at midnight PT or upgrade plan:'
                )}{' '}
                <a
                  href="https://console.firebase.google.com/project/revida-social-network/firestore/databases/ai-studio-3424bd97-b7f6-47ad-860c-3a66747d5928/data?openUpgradeDialog=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline text-amber-950 hover:text-amber-800"
                >
                  Firebase Console
                </a>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQuotaBannerDismissed(true)}
              aria-label={tr('Funga taarifa', 'Dismiss notice')}
              className="rounded-lg p-1 text-amber-800 hover:bg-amber-200/60"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <main
        style={
          mobileKeyboardOpen && keyboardHeight > 0 && !isFullStageView && !isAuthView
            ? { paddingBottom: `${keyboardHeight + 24}px` }
            : undefined
        }
        className={`w-full min-w-0 max-w-full flex-1 overflow-x-clip ${
          isAuthView
            ? 'min-h-[100dvh]'
            : isAiView
              ? 'pt-0'
              : isMchartView || isKijiweniFullScreen
                ? `pt-0 ${moveMobileNavUnderHeader || isMchartView ? '' : 'pb-16 md:pb-0'}`
                : isVideoView
                  ? 'pt-0 md:pt-[var(--malosha-header-h,118px)]'
                  : `pt-[var(--malosha-header-h,118px)] ${
                      isFullStageView || moveMobileNavUnderHeader ? '' : 'pb-16 md:pb-0'
                    }`
        }`}
      >
        {platformLock.isLocked && isAdmin && !isFullStageView && !isAuthView && (
          <div className="border-b border-red-300 bg-red-700 px-4 py-2.5 text-white">
            <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2 text-xs sm:text-sm">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <div>
                  <span className="font-extrabold">
                    {tr(
                      'JUKWAA LOTE LIMEFUNGWA KWA WATUMIAJI WOTE:',
                      'ENTIRE PLATFORM LOCKED FOR ALL USERS:'
                    )}
                  </span>{' '}
                  <span className="text-red-100">{platformLock.reason}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleUnlockPlatform()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-extrabold text-red-800 shadow-sm hover:bg-red-50"
              >
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tr('Fungua Jukwaa Sasa', 'Unlock Platform Now')}</span>
              </button>
            </div>
          </div>
        )}

        {isSuspended && !isFullStageView && !isAuthView && (
          <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-red-900">
            <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5 text-xs sm:text-sm">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                <div>
                  <span className="font-bold">
                    {tr('Akaunti Yako Imefungwa:', 'Your Account Is Closed:')}
                  </span>{' '}
                  {Boolean(userProfile?.suspendedRuleNumber) && (() => {
                    const rule = findCommunityRule(userProfile?.suspendedRuleNumber);
                    return rule ? (
                      <span className="mr-1 font-bold text-red-950">
                        [{tr(`Kanuni #${rule.number}`, `Rule #${rule.number}`)}: {tr(rule.titleSw, rule.titleEn)}]
                      </span>
                    ) : null;
                  })()}
                  <span>
                    {tr(
                      'Makala, Fursa, Mchat na Mpoll zimefichwa. Unaweza kusoma Kijiweni pekee bila kuandika chochote.',
                      'Articles, Opportunities, Mchat, and Mpoll are hidden. You can only read Kijiweni in read-only mode.'
                    )}
                  </span>
                  {userProfile?.suspendedReason && (
                    <span className="font-medium"> ({userProfile.suspendedReason})</span>
                  )}
                </div>
              </div>
              {activeTab !== 'safety' && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('safety')}
                  className="shrink-0 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
                >
                  {tr('Tazama Wasifu', 'View Profile')}
                </button>
              )}
            </div>
          </div>
        )}

        <Suspense fallback={null}>
        {!appReady ? (
          <div className="min-h-[100dvh]" />
        ) : isAuthView ? (
          <AuthView
            promptReason={authPromptReason}
            hideGoogleSignIn={hideGoogleSignInForUsers}
            hideVideoTab={hideVideoTabForUsers}
            hideMpollTab={false}
            ownerAllowedModules={ownerAllowedModules}
            hideBackButton
            onBack={() => {
              const dest = returnDestinationRef.current;
              setAuthPromptReason(null);
              if (dest.standaloneNoteId) {
                setStandaloneSharedNoteId(dest.standaloneNoteId);
                setActiveTab('kijiweni');
                return;
              }
              const fallbackTab =
                dest.tab === 'auth' || dest.tab === 'all' ? 'kijiweni' : dest.tab;
              setActiveTab(fallbackTab);
              setSelectedCategory(
                fallbackTab === 'kijiweni'
                  ? 'Kijiweni'
                  : fallbackTab === 'fursa'
                    ? 'Fursa'
                    : fallbackTab === 'makala'
                      ? 'Makala'
                      : 'all'
              );
              if (dest.topicId) {
                setSelectedTopicId(dest.topicId);
              }
              if (fallbackTab === 'votes' && dest.pollId) {
                setSelectedPollId(dest.pollId);
              }
            }}
            onSuccess={(signedInUser, isNewUser, phoneFromReg, regModules) => {
              if (phoneFromReg) {
                setUserPhone(phoneFromReg);
              }
              const isEmailAdmin =
                (signedInUser?.email || '').toLowerCase() === ADMIN_EMAIL;
              const latestNav = readCachedSiteNavSettings().settings;
              const lockedRegModules =
                regModules && regModules.length > 0
                  ? applyOwnerModuleLock(regModules, latestNav.ownerAllowedModules, {
                      isAdmin: isEmailAdmin,
                    })
                  : null;
              if (lockedRegModules && lockedRegModules.length > 0 && signedInUser?.uid) {
                writeCachedUserModules(signedInUser.uid, lockedRegModules);
                setProfileModulesResolvedUid(signedInUser.uid);
                setUserProfile((prev) =>
                  prev ? { ...prev, enabledModules: lockedRegModules } : prev
                );
                setModuleOverrideTick((t) => t + 1);
              }
              const effectiveMods =
                lockedRegModules && lockedRegModules.length > 0
                  ? lockedRegModules
                  : resolveActiveEnabledModules(
                      userProfile,
                      signedInUser?.uid,
                      latestNav.ownerAllowedModules,
                      { isAdmin: isEmailAdmin }
                    );
              const hideVidNow = latestNav.hideVideoTabForUsers && !isEmailAdmin;
              const firstModTab = resolveFirstEnabledTab(effectiveMods, {
                hideVideo: hideVidNow,
                hideMpoll: false,
                isSuspended: false,
                ownerAllowedModules: latestNav.ownerAllowedModules,
                isAdmin: isEmailAdmin,
              });
              const dest = returnDestinationRef.current;
              setAuthPromptReason(null);
              if (
                dest.standaloneNoteId &&
                isNavTabAllowedForModules('chat', effectiveMods, {
                  ownerAllowedModules: latestNav.ownerAllowedModules,
                  isAdmin: isEmailAdmin,
                })
              ) {
                setStandaloneSharedNoteId(dest.standaloneNoteId);
                setActiveTab('chat');
                setSelectedCategory('all');
                setSelectedTopicId(null);
              } else if (
                dest.tab === 'votes' &&
                isNavTabAllowedForModules('votes', effectiveMods, {
                  ownerAllowedModules: latestNav.ownerAllowedModules,
                  isAdmin: isEmailAdmin,
                })
              ) {
                setActiveTab('votes');
                setSelectedCategory('all');
                setSelectedTopicId(null);
                setSelectedPollId(dest.pollId);
              } else if (dest.topicId && !isNewUser) {
                const candidateTab =
                  dest.tab === 'auth' || dest.tab === 'all' ? 'kijiweni' : dest.tab;
                const allowed = isNavTabAllowedForModules(candidateTab, effectiveMods, {
                  hideVideo: hideVidNow,
                  ownerAllowedModules: latestNav.ownerAllowedModules,
                  isAdmin: isEmailAdmin,
                });
                const targetTab = allowed ? candidateTab : firstModTab;
                setActiveTab(targetTab);
                setSelectedCategory(
                  targetTab === 'kijiweni'
                    ? 'Kijiweni'
                    : targetTab === 'fursa'
                      ? 'Fursa'
                      : targetTab === 'makala'
                        ? 'Makala'
                        : 'all'
                );
                setSelectedTopicId(allowed ? dest.topicId : null);
              } else if (
                (dest.tab === 'chat' ||
                  Boolean(pendingChatUsername) ||
                  pendingGroupInvite ||
                  Boolean(pendingGroupInviteCode)) &&
                isNavTabAllowedForModules('chat', effectiveMods, {
                  ownerAllowedModules: latestNav.ownerAllowedModules,
                  isAdmin: isEmailAdmin,
                })
              ) {
                setActiveTab('chat');
                setSelectedCategory('all');
                setSelectedTopicId(null);
              } else {
                setActiveTab(firstModTab);
                setSelectedCategory(
                  firstModTab === 'kijiweni'
                    ? 'Kijiweni'
                    : firstModTab === 'fursa'
                      ? 'Fursa'
                      : firstModTab === 'makala'
                        ? 'Makala'
                        : 'all'
                );
                setSelectedTopicId(null);
              }
              showToast(
                isNewUser
                  ? tr(
                      'Akaunti yako imesajiliwa kikamilifu! Karibu Malosha.',
                      'Your account has been created! Welcome to Malosha.'
                    )
                  : tr(
                      'Karibu tena! Umeingia kikamilifu.',
                      'Welcome back! You are signed in.'
                    )
              );
            }}
          />
        ) : selectedTopic && (!isSuspended || normalizeBoardCategory(selectedTopic.category) === 'Kijiweni') ? (
          <TopicDetail
            topic={selectedTopic}
            latestMakala={isSuspended ? [] : latestMakala}
            onOpenTopic={openTopicFromFeed}
            userUid={user?.uid || null}
            userDisplayName={userProfile?.displayName || user?.displayName || 'Mwanachama'}
            userPhoto={userProfile ? userProfile.photoURL : user?.photoURL || ''}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            hasVotedTopic={
              selectedTopic.id.startsWith('live_news_')
                ? liveNewsLikesSet.has(selectedTopic.id)
                : votedTopicIds.has(selectedTopic.id)
            }
            onBack={returnToFeed}
            onSelectBoard={handleSelectBoard}
            onToggleTopicVote={handleToggleTopicVote}
            onShareTopic={handleShareTopicAction}
            onEditTopic={(t) => {
              if (blockIfSuspended()) return;
              setEditingTopic(t);
              setComposerOpen(true);
            }}
            onToggleLock={handleToggleLock}
            onTogglePin={handleTogglePin}
            onToggleArchive={handleToggleArchive}
            onTogglePrivate={handleTogglePrivateTopic}
            onDeleteTopic={handleDeleteTopic}
            onOpenReport={(targetType, targetId) => {
              if (blockIfSuspended()) return;
              setReportTarget({ targetType, targetId, topicId: selectedTopic.id });
            }}
            onAuthorClick={(author) => setProfileModalTarget(author)}
            onSignIn={handleSignIn}
            onToast={showToast}
            onRequestConfirm={(opts) => setConfirmState(opts)}
            businessAds={activeBusinessAds}
            hideBusinessIcon={businessShowcaseSettings.hideBusinessIcon}
            hasUnseenBusinessAds={hasUnseenBusinessAds}
            unseenBusinessAdsCount={unseenBusinessAdsCount}
            onMarkBusinessAdsSeen={handleMarkBusinessAdsSeen}
            onSendToPosterStudio={handleSendKijiweniPostToStudio}
            onHideAiPostForUser={handleHideAiTopicForMe}
            onTopicReplyCountSync={handleSyncTopicReplyCount}
          />
        ) : activeTab === 'safety' ? (
          <SafetyGuidelinesView
            userUid={user?.uid || null}
            userEmail={user?.email || null}
            userEmailVerified={Boolean(user?.emailVerified)}
            userCreationTime={user?.metadata?.creationTime || ''}
            userLastSignInTime={user?.metadata?.lastSignInTime || ''}
            userProviders={user?.providerData?.map((p) => p.providerId) || []}
            userPhone={userPhone}
            userProfile={userProfile}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            myReports={reports}
            topics={topics}
            videos={videos}
            friendsCount={directChats.length}
            userNotifications={userNotifications}
            onSaveProfile={handleSaveProfile}
            onUpdateProfilePhoto={handleUpdateProfilePhoto}
            onToggleProfileDetailsPublic={handleToggleProfileDetailsPublic}
            onPublishPosterTopic={async (data) => {
              if (!user) throw new Error('Ingia kwanza.');
              return await createTopic(
                user,
                userProfile?.displayName || user.displayName || 'Mwanachama',
                data
              );
            }}
            onSelectBoard={handleSelectBoard}
            onSignIn={() => handleSignIn()}
            onUpdateReportStatus={async (id, status) => {
              await updateReportStatus(id, status);
              showToast(tr('Hali ya ripoti imesasishwa.', 'Report status updated.'));
            }}
            onOpenTopic={openTopicFromFeed}
            onOpenVideo={(videoId) => {
              setInitialVideoId(videoId);
              setSelectedTopicId(null);
              setActiveTab('video');
            }}
            onToast={showToast}
            hideVideoTabForUsers={hideVideoTabForUsers}
            onToggleHideVideoTab={isAdmin ? handleToggleHideVideoTab : undefined}
            hideMpollTabForUsers={hideMpollTabForUsers}
            onToggleHideMpollTab={isAdmin ? handleToggleHideMpollTab : undefined}
            hideGoogleSignInForUsers={hideGoogleSignInForUsers}
            onToggleHideGoogleSignIn={isAdmin ? handleToggleHideGoogleSignIn : undefined}
            retentionSettings={retentionSettings}
            retentionProgress={retentionProgress}
            onUpdateRetentionSettings={isAdmin ? handleUpdateRetentionSettings : undefined}
            onRunRetentionNow={
              isAdmin
                ? (target) => void runContentRetentionSweep(target, undefined, true)
                : undefined
            }
            aiAutopilotSettings={aiAutopilotSettings}
            aiAutopilotRunningBoard={aiAutopilotRunningBoard}
            aiDailyCount={firestoreAiNewsTodayCount}
            aiDailyTarget={
              aiAutopilotSettings.alwaysSpinningRefresh !== false &&
              (aiAutopilotSettings.maxKijiweniPerDay || 1200) <= 800
                ? 1200
                : Math.max(1000, aiAutopilotSettings.maxKijiweniPerDay || 1200)
            }
            onUpdateAiAutopilotSettings={
              isAdmin || isAiNewsAssistantEmail(user?.email)
                ? handleUpdateAiAutopilotSettings
                : undefined
            }
            onRunAiAutopublishNow={isAdmin ? handleRunAiAutopublishNow : undefined}
            openAdminMembersSignal={openAdminMembersSignal}
            signupLastSeenMs={adminSignupLastSeenMs}
            platformLock={platformLock}
            onLockPlatform={isAdmin ? handleLockPlatform : undefined}
            onUnlockPlatform={isAdmin ? handleUnlockPlatform : undefined}
            notificationSoundSettings={notificationSoundSettings}
            onUpdateNotificationSound={isAdmin ? handleUpdateNotificationSound : undefined}
            headerTheme={headerTheme}
            onPublishHeaderTheme={isAdmin ? handlePublishHeaderTheme : undefined}
            onResetHeaderTheme={isAdmin ? handleResetHeaderTheme : undefined}
            businessAds={businessAds}
            hideBusinessIcon={businessShowcaseSettings.hideBusinessIcon}
            hideBusinessIconInMchart={businessShowcaseSettings.hideBusinessIconInMchart}
            onToggleHideBusinessIcon={isAdmin ? handleToggleHideBusinessIcon : undefined}
            onToggleHideBusinessIconInMchart={
              isAdmin ? handleToggleHideBusinessIconInMchart : undefined
            }
            onSetAllBusinessIconsHidden={isAdmin ? handleSetAllBusinessIconsHidden : undefined}
            onCreateBusinessAd={isAdmin ? handleCreateBusinessAd : undefined}
            onUpdateBusinessAd={isAdmin ? handleUpdateBusinessAd : undefined}
            onToggleBusinessAdActive={isAdmin ? handleToggleBusinessAdActive : undefined}
            onDeleteBusinessAd={isAdmin ? handleDeleteBusinessAd : undefined}
            kijiweniAppearance={kijiweniAppearance}
            onSaveKijiweniAppearance={isAdmin ? handleSaveKijiweniAppearance : undefined}
            onResetKijiweniAppearance={isAdmin ? handleResetKijiweniAppearance : undefined}
            enabledModules={activeEnabledModules}
            ownerAllowedModules={ownerAllowedModules}
            onUpdateOwnerAllowedModules={
              isAdmin || isAiNewsAssistantEmail(user?.email)
                ? handleUpdateOwnerAllowedModules
                : undefined
            }
            hideVideoTab={hideVideoTabForCurrentUser}
            hideMpollTab={false}
            onSaveEnabledModules={handleSaveEnabledModules}
            onReturnToPlatform={() => handleSelectTab(firstEnabledTab)}
            openPosterStudioSignal={openPosterStudioSignal}
            openAiAccessSignal={openAiAccessSignal}
            aiAccessSettings={aiAccessSettings}
            onRequestReports={() => setReportsRequested(true)}
            onRefreshKijiweniNews={handleRefreshKijiweniNews}
            refreshingKijiweniNews={refreshingKijiweniNews}
          />
        ) : activeTab === 'chat' && !isSuspended && hasChatModule ? (
          <ForumChatView
            messages={chatMessages}
            loading={loadingChat}
            directChats={directChats}
            unreadDirectCount={unreadDirectCount}
            statuses={mchartStatuses}
            loadingStatuses={loadingStatuses}
            memberCandidates={memberDirectoryCandidates}
            onRequestMemberDirectory={() => setMemberDirectoryRequested(true)}
            notes={mchartNotes}
            loadingNotes={loadingNotes}
            unreadNotesCount={unreadNotesCount}
            readNoteIds={readNoteIds}
            onMarkNoteRead={markNoteRead}
            onClearedAllChats={() => setRawChatMessages([])}
            subTab={mchartSubTab}
            onChangeSubTab={setMchartSubTab}
            activeDirectChatId={activeDirectChatId}
            onChangeActiveDirectChatId={setActiveDirectChatId}
            user={user}
            userDisplayName={userProfile?.displayName || user?.displayName || 'Mwanachama'}
            userPhoto={userProfile ? userProfile.photoURL : user?.photoURL || ''}
            userUsername={userProfile?.username || ''}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            keyboardOpen={isMchartView && mobileKeyboardOpen}
            groupSettings={mchartGroupSettings}
            groupReadCursors={groupReadCursors}
            groupUnreadCount={unreadChatCount}
            onMarkGroupRead={markGroupMessagesSeen}
            showBackToForum={hasNonChatFeedTab}
            onBackToForum={() => handleSelectTab(firstEnabledTab)}
            onOpenAccountSettings={() => handleSelectTab('safety')}
            pendingGroupInvite={pendingGroupInvite}
            pendingGroupInviteCode={pendingGroupInviteCode}
            onDismissGroupInvite={() => {
              setPendingGroupInvite(false);
              setPendingGroupInviteCode(null);
            }}
            activeCustomGroupId={activeCustomGroupId}
            onChangeActiveCustomGroupId={setActiveCustomGroupId}
            businessAds={activeBusinessAds}
            hideBusinessIconInMchart={businessShowcaseSettings.hideBusinessIconInMchart}
            hasUnseenBusinessAds={hasUnseenBusinessAds}
            unseenBusinessAdsCount={unseenBusinessAdsCount}
            onMarkBusinessAdsSeen={handleMarkBusinessAdsSeen}
            onSignIn={handleSignIn}
            onToast={showToast}
            onRequestConfirm={(opts) => setConfirmState(opts)}
          />
        ) : activeTab === 'video' && !isSuspended ? (
          <VideosFeedView
            videos={videos}
            loading={loadingVideos}
            likedVideoIds={likedVideoIds}
            onVideoLikedChange={(videoId, isLiked) => {
              setLikedVideoIds((prev) => {
                const next = new Set(prev);
                if (isLiked) next.add(videoId);
                else next.delete(videoId);
                return next;
              });
            }}
            user={user}
            userDisplayName={userProfile?.displayName || user?.displayName || 'Mwanachama'}
            userPhoto={userProfile ? userProfile.photoURL : user?.photoURL || ''}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            initialVideoId={initialVideoId}
            onBack={() => handleSelectTab('kijiweni')}
            onAuthorClick={(author) => setProfileModalTarget(author)}
            onSignIn={() => handleSignIn()}
            onToast={showToast}
            onRequestConfirm={(opts) => setConfirmState(opts)}
          />
        ) : activeTab === 'votes' && !isSuspended ? (
          <VotingPollsView
            polls={polls}
            loading={loadingPolls}
            userBallots={userPollBallots}
            onBallotSaved={(pollId, ballot) => {
              setUserPollBallots((prev) => ({ ...prev, [pollId]: ballot }));
              markPollRead(pollId);
            }}
            user={user}
            userDisplayName={userProfile?.displayName || user?.displayName || 'Mwanachama'}
            userPhoto={userProfile ? userProfile.photoURL : user?.photoURL || ''}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            hideCreateForUsers={hideCreateMpollForCurrentUser}
            selectedPollId={selectedPollId}
            onClearSelectedPoll={() => setSelectedPollId(null)}
            mpollBgTheme={mpollBgTheme}
            onToggleMpollBgTheme={handleToggleMpollBgTheme}
            onBack={() => handleSelectTab(firstEnabledTab)}
            onSignIn={handleSignIn}
            onToast={showToast}
            onRequestConfirm={(opts) => setConfirmState(opts)}
          />
        ) : activeTab === 'ai' && !isSuspended && hasAiModule ? (
          <MaloshaAiView
            user={user}
            userDisplayName={userProfile?.displayName || user?.displayName || 'Mwanachama'}
            hasAiAccess={hasUserMaloshaAiAccess(user?.email, user?.uid, aiAccessSettings, isAdmin)}
            isAiManager={Boolean(user && (isAdmin || isAiNewsAssistantEmail(user.email)))}
            aiAccessLockedGlobally={aiAccessSettings.lockForOthers}
            myAiAccessRequest={myAiAccessRequest}
            onSubmitAiAccessRequest={async (reason) => {
              if (!user) throw new Error('Ingia kwanza.');
              await submitAiAccessRequest(
                user,
                userProfile?.displayName || user.displayName || 'Mwanachama',
                userProfile?.photoURL || user.photoURL || '',
                reason
              );
            }}
            onOpenAiAccessManager={() => {
              setOpenAiAccessSignal((prev) => prev + 1);
              handleSelectTab('safety');
            }}
            onBack={() => handleSelectTab(firstEnabledTab)}
            onOpenAccountSettings={() => handleSelectTab('safety')}
            onSignIn={() => handleSignIn()}
            onToast={showToast}
          />
        ) : (
          <>
            {(xNewPostsBanner?.count || liveNewsBannerCount) > 0 && isKijiweniFeedRoot && (
              <div
                className={`pointer-events-none fixed inset-x-0 z-[65] flex justify-center px-3 ${
                  isKijiweniFullScreen
                    ? 'top-3'
                    : 'top-[calc(var(--malosha-header-h,106px)+10px)]'
                }`}
              >
                <div className="pointer-events-auto inline-flex items-center rounded-full bg-[#1D9BF0] text-xs font-extrabold text-white shadow-[0_10px_28px_rgba(29,155,240,0.48)] ring-1 ring-white/35 backdrop-blur-xs">
                  <button
                    type="button"
                    onClick={() => {
                      const ackMs = Math.max(xNewPostsBanner?.latestTimestampMs || 0, Date.now());
                      const bannerTopicIds = (xNewPostsBanner?.topicIds || []).filter(Boolean);
                      const fallbackLimit = Math.max(
                        1,
                        xNewPostsBanner?.count || liveNewsBannerCount || 12
                      );
                      const targetIds =
                        bannerTopicIds.length > 0
                          ? bannerTopicIds
                          : topics
                              .filter((t) => {
                                if (t.status === 'private' || t.status === 'archived') return false;
                                if (normalizeBoardCategory(t.category) !== 'Kijiweni') return false;
                                if (isTopicExpiredAtMidnight30(t)) return false;
                                return Boolean(t.coverImage || (t.images && t.images.length > 0));
                              })
                              .sort((a, b) => {
                                const ma =
                                  a.createdAt?.toMillis() ?? a.newsPublishedAtMs ?? 0;
                                const mb =
                                  b.createdAt?.toMillis() ?? b.newsPublishedAtMs ?? 0;
                                return mb - ma;
                              })
                              .slice(0, fallbackLimit)
                              .map((t) => t.id);

                      persistKijiweniXAckMs(ackMs);
                      setXNewPostsBanner(null);
                      setLiveNewsBannerCount(0);
                      setSelectedTopicId(null);
                      setActiveTab('kijiweni');
                      setSelectedCategory('Kijiweni');
                      setSortMode('newest');
                      setOnlyMine(false);
                      setSearchQuery('');
                      setFocusedNewPostIds(targetIds);
                      setFocusNewPostsSignal((n) => n + 1);
                      if (typeof window !== 'undefined') {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-l-full py-2 pl-3.5 pr-2.5 transition-colors hover:bg-[#1A8CD8] active:scale-[0.98]"
                  >
                    <ArrowUp className="h-3.5 w-3.5 shrink-0 stroke-[2.75]" aria-hidden="true" />
                    {xNewPostsBanner && xNewPostsBanner.avatars.length > 0 && (
                      <span className="flex items-center -space-x-1.5">
                        {xNewPostsBanner.avatars.slice(0, 3).map((av, idx) =>
                          av.photo ? (
                            <img
                              key={`${av.name}-${idx}`}
                              src={av.photo}
                              alt={av.name}
                              referrerPolicy="no-referrer"
                              className="h-5 w-5 rounded-full bg-[#0E2640] object-cover ring-2 ring-[#1D9BF0]"
                            />
                          ) : (
                            <span
                              key={`${av.name}-${idx}`}
                              className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0E2640] text-[9px] font-bold text-white ring-2 ring-[#1D9BF0]"
                            >
                              {(av.name || 'K').slice(0, 1).toUpperCase()}
                            </span>
                          )
                        )}
                      </span>
                    )}
                    <span>
                      {(() => {
                        const totalNew = xNewPostsBanner?.count || liveNewsBannerCount;
                        return totalNew === 1
                          ? tr('Chapisho 1 jipya · Fungua', '1 new post · Open')
                          : tr(`Machapisho ${totalNew} mapya · Fungua`, `${totalNew} new posts · Open`);
                      })()}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={tr('Funga arifa hii', 'Dismiss notification')}
                    onClick={() => {
                      persistKijiweniXAckMs(
                        Math.max(xNewPostsBanner?.latestTimestampMs || 0, Date.now())
                      );
                      setXNewPostsBanner(null);
                      setLiveNewsBannerCount(0);
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-r-full pr-1 text-white/80 transition-colors hover:bg-[#1787D4] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
            <TopicList
              topics={topics}
              loading={
                activeTab === 'kijiweni'
                  ? false
                  : loadingTopics || (!authReady && Boolean(cachedSession))
              }
              activeTab={activeTab}
              onSelectTab={handleSelectTab}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              sortMode={sortMode}
              onChangeSort={setSortMode}
              searchQuery={searchQuery}
              onChangeSearch={setSearchQuery}
              onlyMine={onlyMine}
              onToggleOnlyMine={() => setOnlyMine((prev) => !prev)}
              userUid={user?.uid || null}
              userDisplayName={userProfile?.displayName || user?.displayName || 'Mwanachama'}
              userPhoto={userProfile ? userProfile.photoURL : user?.photoURL || ''}
              isAdmin={isAdmin}
              isSuspended={isSuspended}
              votedTopicIds={
                liveNewsLikesSet.size > 0
                  ? new Set([...votedTopicIds, ...liveNewsLikesSet])
                  : votedTopicIds
              }
              onToggleVote={handleToggleTopicVote}
              onShareTopic={handleShareTopicAction}
              onOpenTopic={openTopicFromFeed}
            onOpenComposer={handleOpenNewTopic}
            onCreateKijiweniPost={handleCreateKijiweniPost}
            onCreateFursaPost={handleCreateFursaPost}
            onCreateMakalaPost={async (data) => {
              await handleCreateMakalaPost(data);
            }}
            inlineExpandRequest={inlineExpandRequest}
            sharedKijiweniPayload={sharedKijiweniPayload}
            onClearSharedKijiweniPayload={(id) =>
              setSharedKijiweniPayload((curr) => (curr && curr.id === id ? null : curr))
            }
            onEditTopic={(t) => {
              if (blockIfSuspended()) return;
              setEditingTopic(t);
              setComposerOpen(true);
            }}
            onTogglePrivate={handleTogglePrivateTopic}
            onToggleLock={handleToggleLock}
            onToggleArchive={handleToggleArchive}
            onTogglePin={handleTogglePin}
            onDeleteTopic={handleDeleteTopic}
            onOpenReport={(targetType, targetId, topicId) => {
              if (blockIfSuspended()) return;
              setReportTarget({
                targetType,
                targetId,
                topicId,
              });
            }}
            onAuthorClick={(author) => setProfileModalTarget(author)}
            onSignIn={handleSignIn}
            onToast={showToast}
            onRequestConfirm={(opts) => setConfirmState(opts)}
            onSeedStarterTopics={handleSeedStarterTopics}
            seeding={seeding}
            onVisibleTopicIdsChange={setVisibleTopicIds}
            unreadCounts={unreadCounts}
            hideMpollTab={false}
            hasMoreCloudTopics={hasMoreCloudTopics}
            loadingMoreCloudTopics={loadingMoreCloudTopics}
            onLoadMoreCloudTopics={handleLoadMoreCloudTopics}
            kijiweniEntryToken={kijiweniEntryToken}
            makalaEntryToken={makalaEntryToken}
            initialVisibleCount={
              isKijiweniFeedRoot
                ? 24
                : initialResumeRef.current?.scrollY
                  ? Math.min(36, Math.max(24, Math.ceil(initialResumeRef.current.scrollY / 420)))
                  : 24
            }
            businessAds={activeBusinessAds}
            hideBusinessIcon={businessShowcaseSettings.hideBusinessIcon}
            hasUnseenBusinessAds={hasUnseenBusinessAds}
            unseenBusinessAdsCount={unseenBusinessAdsCount}
            onMarkBusinessAdsSeen={handleMarkBusinessAdsSeen}
            kijiweniAppearance={kijiweniAppearance}
            hideVideoTab={hideVideoTabForCurrentUser}
            enabledModules={activeEnabledModules}
            ownerAllowedModules={ownerAllowedModules}
            userSignedIn={Boolean(user || cachedSession)}
            onOpenProfile={() => handleSelectTab('safety')}
            onRefreshKijiweniNews={handleRefreshKijiweniNews}
            refreshingKijiweniNews={refreshingKijiweniNews}
            alwaysSpinningRefresh={aiAutopilotSettings.alwaysSpinningRefresh !== false}
            loadingLiveNews={
              activeTab === 'kijiweni'
                ? false
                : loadingLiveNews || (!authReady && Boolean(cachedSession))
            }
            resetKijiweniFilterSignal={resetKijiweniFilterSignal}
            focusedNewPostIds={focusedNewPostIds}
            focusNewPostsSignal={focusNewPostsSignal}
            onClearFocusedNewPosts={() => setFocusedNewPostIds([])}
            onTopicReplyCountSync={handleSyncTopicReplyCount}
            onSendToPosterStudio={handleSendKijiweniPostToStudio}
            onHideAiPostForUser={handleHideAiTopicForMe}
          />
          </>
        )}
        </Suspense>
      </main>

      {!isFullStageView && !isAuthView && navVisibilityReady && !isKijiweniFullScreen && !mobileKeyboardOpen && (
        <footer
          className={`w-full max-w-full overflow-x-clip border-t py-6 ${moveMobileNavUnderHeader ? 'pb-6' : 'pb-20'} md:pb-6 transition-colors duration-300 ${
            isMpollDarkBlue
              ? 'border-[#1D4E89]/40 bg-[#041226] text-slate-300'
              : isKijiweniView
                ? 'border-[#D0D8E2] bg-[#EAEEF3] text-slate-600'
                : 'border-slate-200 bg-white text-slate-500'
          }`}
        >
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs sm:flex-row sm:px-6">
            <p>© {new Date().getFullYear()} Malosha Forums.</p>
            <div className="flex flex-wrap items-center justify-center gap-5">
              {hasKijiweniModule && (
                <button
                  type="button"
                  onClick={() => handleSelectTab('kijiweni')}
                  className={isMpollDarkBlue ? 'hover:text-white hover:underline' : 'hover:text-slate-900 hover:underline'}
                >
                  Kijiweni
                </button>
              )}
              {!isSuspended && (
                <>
                  {hasVideoModule && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('video')}
                      className={isMpollDarkBlue ? 'hover:text-white hover:underline' : 'hover:text-slate-900 hover:underline'}
                    >
                      Video
                    </button>
                  )}
                  {hasFursaModule && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('fursa')}
                      className={isMpollDarkBlue ? 'hover:text-white hover:underline' : 'hover:text-slate-900 hover:underline'}
                    >
                      {tr('Fursa', 'Opportunities')}
                    </button>
                  )}
                  {hasMakalaModule && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('makala')}
                      className={isMpollDarkBlue ? 'hover:text-white hover:underline' : 'hover:text-slate-900 hover:underline'}
                    >
                      {tr('Makala', 'Articles')}
                    </button>
                  )}
                  {hasChatModule && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('chat')}
                      className={isMpollDarkBlue ? 'hover:text-white hover:underline' : 'hover:text-slate-900 hover:underline'}
                    >
                      Mchat
                    </button>
                  )}
                  {hasVotesModule && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('votes')}
                      className={isMpollDarkBlue ? 'hover:text-white hover:underline' : 'hover:text-slate-900 hover:underline'}
                    >
                      Mpoll
                    </button>
                  )}
                  {hasAiModule && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('ai')}
                      className={isMpollDarkBlue ? 'hover:text-white hover:underline' : 'hover:text-slate-900 hover:underline'}
                    >
                      M-Ai
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => handleSelectTab('safety')}
                className={isMpollDarkBlue ? 'hover:text-white hover:underline' : 'hover:text-slate-900 hover:underline'}
              >
                {tr('Vipengele & Usalama', 'Features & Safety')}
              </button>
            </div>
          </div>
        </footer>
      )}

      {!isAuthView && navVisibilityReady && (
        <MobileBottomNav
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          unreadCounts={unreadCounts}
          hidden={
            mobileKeyboardOpen ||
            (moveMobileNavUnderHeader && !isVideoView) ||
            isAiView ||
            (isMchartView && (mchartSubTab === 'notes' || mchartSubTab === 'diary'))
          }
          darkTheme={isVideoView}
          hideVideoTab={hideVideoTabForCurrentUser}
          hideMpollTab={false}
          enabledModules={activeEnabledModules}
          ownerAllowedModules={ownerAllowedModules}
          isSuspended={isSuspended}
          isAdmin={isAdmin}
        />
      )}

      {!isFullStageView && !isAuthView && (
        <FloatingScrollButton
          resetKey={`${activeTab}:${selectedTopicId || ''}`}
          hasBottomRightFab={false}
          bottomNavHidden={moveMobileNavUnderHeader}
        />
      )}

      {/* Modals */}

      {composerOpen && (
        <Suspense fallback={null}>
          <TopicComposerModal
            isOpen={composerOpen}
            editingTopic={editingTopic}
            defaultCategory={composerDefaultCategory}
            onClose={() => setComposerOpen(false)}
            onSubmit={handleSaveTopic}
            onToast={showToast}
          />
        </Suspense>
      )}

      <ReportModal
        isOpen={reportTarget !== null}
        targetType={reportTarget?.targetType || 'topic'}
        onClose={() => setReportTarget(null)}
        onSubmit={handleSubmitReport}
      />

      <ConfirmDialog
        isOpen={confirmState !== null}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Thibitisha'}
        destructive={confirmState?.destructive}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          if (confirmState) {
            const fn = confirmState.action;
            setConfirmState(null);
            try {
              await fn();
            } catch (err) {
              const rawMsg = err instanceof Error ? err.message : '';
              showToast(
                rawMsg && !rawMsg.startsWith('{')
                  ? rawMsg
                  : tr('Hatua imeshindwa. Tafadhali jaribu tena.', 'Action failed. Please try again.'),
                'error'
              );
            }
          }
        }}
      />

      {profileModalTarget && (
        <Suspense fallback={null}>
          <MemberProfileModal
            memberUid={profileModalTarget?.uid || null}
            fallbackName={profileModalTarget?.displayName}
            fallbackPhoto={profileModalTarget?.photoURL}
            currentUser={user}
            currentUserDisplayName={userProfile?.displayName || user?.displayName || 'Mwanachama'}
            currentUserPhoto={userProfile ? userProfile.photoURL : user?.photoURL || ''}
            topics={topics}
            videos={videos}
            isAdmin={isAdmin}
            isSuspended={isSuspended}
            onClose={() => setProfileModalTarget(null)}
            onSignIn={handleSignIn}
            onStartPrivateChat={async (target) => {
              if (!user) {
                handleSignIn('chat');
                return;
              }
              if (blockIfSuspended()) return;
              const thread = await ensureDirectChatThread(
                user,
                userProfile?.displayName || user.displayName || 'Mwanachama',
                userProfile?.photoURL || user.photoURL || '',
                target
              );
              setActiveTab('chat');
              setMchartSubTab('direct');
              setActiveDirectChatId(thread.chatId);
              setSelectedTopicId(null);
            }}
            onOpenTopic={openTopicFromFeed}
            onFilterOnlyMyPosts={() => {
              setSelectedTopicId(null);
              setSelectedCategory('all');
              setActiveTab('kijiweni');
              setOnlyMine(true);
            }}
            onToast={showToast}
          />
        </Suspense>
      )}

      <PWAInstallBanner
        isInstalled={pwa.isInstalled}
        isInstallable={pwa.isInstallable}
        isIOS={pwa.isIOS}
        isMobile={pwa.isMobile}
        isAndroidInAppBrowser={pwa.isAndroidInAppBrowser}
        isDismissed={pwa.isDismissed}
        installing={pwa.installing}
        splashReady={appReady}
        externalGuideOpen={installGuideOpen}
        onCloseExternalGuide={() => setInstallGuideOpen(false)}
        onInstall={pwa.install}
        onOpenInChrome={pwa.openInChrome}
        onDismiss={pwa.dismissPrompt}
        onToast={showToast}
      />

      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className={`animate-malosha-toast-in fixed top-3 right-3 z-[95] w-[min(calc(100vw-24px),372px)] overflow-hidden rounded-2xl border shadow-[0_18px_42px_rgba(14,38,64,0.2)] backdrop-blur-md sm:top-4 sm:right-5 ${
            toast.kind === 'error'
              ? 'border-red-200 bg-white/97 text-slate-900'
              : 'border-slate-200/90 bg-[#0E2640]/96 text-white'
          }`}
        >
          <div className="flex items-start gap-3 px-3.5 py-3">
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                toast.kind === 'error'
                  ? 'bg-red-100 text-red-600'
                  : 'bg-[#25D366]/18 text-[#25D366]'
              }`}
              aria-hidden="true"
            >
              {toast.kind === 'error' ? (
                <AlertCircle className="h-4.5 w-4.5" />
              ) : (
                <Bell className="h-4.5 w-4.5" />
              )}
            </span>

            <div className="min-w-0 flex-1 pt-0.5">
              <p
                className={`text-[10.5px] font-bold tracking-wide uppercase ${
                  toast.kind === 'error' ? 'text-red-700' : 'text-amber-300'
                }`}
              >
                {toast.kind === 'error'
                  ? tr('Tahadhari', 'Notice')
                  : tr('Arifa Mpya', 'Notification')}
              </p>
              <p
                className={`mt-0.5 text-[13px] leading-snug font-medium break-words ${
                  toast.kind === 'error' ? 'text-slate-800' : 'text-white/95'
                }`}
              >
                {toast.text}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label={tr('Funga arifa', 'Dismiss notification')}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
                toast.kind === 'error'
                  ? 'text-slate-400 hover:bg-red-50 hover:text-red-700'
                  : 'text-white/60 hover:bg-white/10 hover:text-white'
              }`}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          <div
            className={`h-[2.5px] w-full ${
              toast.kind === 'error' ? 'bg-red-100' : 'bg-white/10'
            }`}
          >
            <div
              className={`animate-malosha-toast-progress h-full w-full ${
                toast.kind === 'error' ? 'bg-red-500' : 'bg-[#25D366]'
              }`}
            />
          </div>
        </div>
      )}
    </div>
    </UserPresenceProvider>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <ErrorBoundary>
        <UserBadgesProvider>
          <ForumShell />
        </UserBadgesProvider>
      </ErrorBoundary>
    </LanguageProvider>
  );
}
