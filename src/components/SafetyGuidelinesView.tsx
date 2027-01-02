import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import {
  AlertTriangle,
  AtSign,
  Award,
  Banknote,
  BarChart3,
  BellRing,
  BookOpen,
  Bot,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  History,
  Images,
  KeyRound,
  LayoutTemplate,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Music,
  PenTool,
  Play,
  RefreshCw,
  RotateCcw,
  Rss,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Type,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Video as VideoIcon,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { ADMIN_EMAIL, auth, reauthenticateWithGooglePopup } from '../firebase';
import { KijiweniScheduleCountdown } from './KijiweniScheduleCountdown';
import { uploadAudioToCloudinary, uploadImageToCloudinary } from '../services/cloudinaryService';
import {
  buildUsernameShareUrl,
  claimUsername,
  isValidUsernameFormat,
  normalizeUsernameInput,
} from '../services/chatGroupService';
import {
  PhoneNotificationPermission,
  getNotificationPermission,
  isNotificationSupported,
  isPhoneAlertsEnabled,
  requestPhoneNotificationPermission,
  sendPhoneNotification,
  setPhoneAlertsEnabled,
} from '../services/notificationService';
import {
  registerFcmDeviceToken,
  syncFcmTokenEnabledState,
} from '../services/fcmService';
import {
  AiAccessSettings,
  AiAutopilotSettings,
  BusinessAd,
  COMMUNITY_SAFETY_RULES,
  ContentRetentionPeriod,
  ContentRetentionSettings,
  HeaderThemeSettings,
  KijiweniAppearanceSettings,
  MONETIZATION_PAYOUT_RATES,
  MONETIZATION_REQUIREMENTS,
  NotificationSoundSettings,
  PlatformLockEmailResult,
  PlatformLockSettings,
  PrimaryBoard,
  Report,
  Topic,
  TopicCategory,
  UserNotification,
  VERIFICATION_BADGE_META,
  VerificationBadgeType,
  VideoPost,
  UserProfile,
  computeAuthorMetrics,
  computeMemberControlSerial,
  findCommunityRule,
  formatMemberCode,
  getDisplayNameCooldownInfo,
  isAiNewsAssistantEmail,
} from '../types';
import type { BusinessAdInput } from '../services/forumService';
import { DEFAULT_HEADER_THEME_SETTINGS } from '../utils/headerThemePresets';
import { DEFAULT_KIJIWENI_APPEARANCE } from '../utils/kijiweniAppearance';
import {
  ALL_SELECTABLE_MODULES,
  AppModuleId,
  DEFAULT_OWNER_ALLOWED_MODULES,
  getAvailableSelectableModules,
  getDefaultRegistrationModules,
  sanitizeEnabledModules,
} from '../utils/userModules';
import {
  isChatSoundMuted,
  playIncomingMessageSound,
  setChatSoundMuted,
} from '../utils/chatSound';
import {
  USER_FONT_CHOICES,
  resetKijiweniUserTypography,
  useKijiweniUserTypography,
  writeKijiweniUserTypography,
} from '../utils/kijiweniUserTypography';
import { Avatar, OnlineStatusPill } from './Avatar';
import { ImageResizeModal } from './ImageResizeModal';
import { MemberIdCard } from './MemberIdCard';
import { MemberIdVerifier } from './MemberIdVerifier';
import { OwnerEditableIdCard } from './OwnerEditableIdCard';
import { OwnerPrivatePhotoVault } from './OwnerPrivatePhotoVault';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { VerificationBadge } from './VerificationBadge';

const BreakingNewsPosterStudio = lazyWithRetry(() =>
  import('./BreakingNewsPosterStudio').then((m) => ({ default: m.BreakingNewsPosterStudio }))
);
const EditorialCartoonStudio = lazyWithRetry(() =>
  import('./EditorialCartoonStudio').then((m) => ({ default: m.EditorialCartoonStudio }))
);
const HeaderThemeStudio = lazyWithRetry(() =>
  import('./HeaderThemeStudio').then((m) => ({ default: m.HeaderThemeStudio }))
);
const ModerationView = lazyWithRetry(() =>
  import('./ModerationView').then((m) => ({ default: m.ModerationView }))
);
const TrainingCertificateStudio = lazyWithRetry(() =>
  import('./TrainingCertificateStudio').then((m) => ({ default: m.TrainingCertificateStudio }))
);
const OwnerBusinessAdsManager = lazyWithRetry(() =>
  import('./OwnerBusinessAdsManager').then((m) => ({ default: m.OwnerBusinessAdsManager }))
);
const OwnerStatisticsPanel = lazyWithRetry(() =>
  import('./OwnerStatisticsPanel').then((m) => ({ default: m.OwnerStatisticsPanel }))
);
const KijiweniAppearanceStudio = lazyWithRetry(() =>
  import('./KijiweniAppearanceStudio').then((m) => ({ default: m.KijiweniAppearanceStudio }))
);
const StudentProgressPanel = lazyWithRetry(() =>
  import('./studio/StudentProgressPanel').then((m) => ({ default: m.StudentProgressPanel }))
);
const MNewsSourcesDashboard = lazyWithRetry(() =>
  import('./MNewsSourcesDashboard').then((m) => ({ default: m.MNewsSourcesDashboard }))
);
const AiAccessManagerPanel = lazyWithRetry(() =>
  import('./AiAccessManagerPanel').then((m) => ({ default: m.AiAccessManagerPanel }))
);
const AiKnowledgeTrainerPanel = lazyWithRetry(() =>
  import('./AiKnowledgeTrainerPanel').then((m) => ({ default: m.AiKnowledgeTrainerPanel }))
);
const AiResearchStudioPanel = lazyWithRetry(() =>
  import('./AiResearchStudioPanel').then((m) => ({ default: m.AiResearchStudioPanel }))
);

interface SafetyGuidelinesViewProps {
  userUid: string | null;
  userEmail: string | null;
  userEmailVerified?: boolean;
  userCreationTime?: string;
  userLastSignInTime?: string;
  userProviders?: string[];
  userPhone?: string;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  isSuspended?: boolean;
  myReports: Report[];
  topics?: Topic[];
  videos?: VideoPost[];
  friendsCount?: number;
  userNotifications?: UserNotification[];
  onSaveProfile: (displayName: string, bio: string, phoneNumber?: string) => Promise<void>;
  onUpdateProfilePhoto?: (photoURL: string) => Promise<void>;
  onToggleProfileDetailsPublic?: (isPublic: boolean) => Promise<void>;
  onPublishPosterTopic?: (data: {
    title: string;
    body: string;
    category: TopicCategory;
    tags: string[];
    coverImage: string;
  }) => Promise<string>;
  onSelectBoard?: (board: PrimaryBoard) => void;
  onSignIn: () => void;
  onUpdateReportStatus: (reportId: string, status: 'reviewed' | 'dismissed') => Promise<void>;
  onOpenTopic: (topicId: string) => void;
  onOpenVideo?: (videoId: string) => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
  hideVideoTabForUsers?: boolean;
  onToggleHideVideoTab?: () => void | Promise<void>;
  hideMpollTabForUsers?: boolean;
  onToggleHideMpollTab?: () => void | Promise<void>;
  hideGoogleSignInForUsers?: boolean;
  onToggleHideGoogleSignIn?: () => void | Promise<void>;
  retentionSettings?: ContentRetentionSettings;
  retentionProgress?: {
    runningKijiweni: boolean;
    runningVideo: boolean;
    kijiweniDeleted: number;
    kijiweniTotal: number;
    videoDeleted: number;
    videoTotal: number;
    currentLabel: string;
  };
  onUpdateRetentionSettings?: (patch: {
    kijiweniEnabled?: boolean;
    kijiweniPeriod?: ContentRetentionPeriod;
    videoEnabled?: boolean;
    videoPeriod?: ContentRetentionPeriod;
  }) => Promise<void>;
  onRunRetentionNow?: (target: 'kijiweni' | 'video' | 'both') => void;
  aiAutopilotSettings?: AiAutopilotSettings;
  aiAutopilotRunningBoard?: 'Kijiweni' | 'Makala' | null;
  aiDailyCount?: number;
  aiDailyTarget?: number;
  onUpdateAiAutopilotSettings?: (next: AiAutopilotSettings) => Promise<void>;
  onRunAiAutopublishNow?: (board: 'Kijiweni' | 'Makala') => Promise<void>;
  openAdminMembersSignal?: number;
  signupLastSeenMs?: number;
  platformLock?: PlatformLockSettings;
  onLockPlatform?: (reason: string) => Promise<PlatformLockEmailResult>;
  onUnlockPlatform?: () => Promise<void>;
  notificationSoundSettings?: NotificationSoundSettings;
  onUpdateNotificationSound?: (payload: {
    soundUrl: string;
    soundName: string;
    durationSec?: number;
  }) => Promise<void>;
  headerTheme?: HeaderThemeSettings;
  onPublishHeaderTheme?: (theme: HeaderThemeSettings) => Promise<void>;
  onResetHeaderTheme?: () => Promise<void>;
  businessAds?: BusinessAd[];
  hideBusinessIcon?: boolean;
  hideBusinessIconInMchart?: boolean;
  onToggleHideBusinessIcon?: () => Promise<void>;
  onToggleHideBusinessIconInMchart?: () => Promise<void>;
  onSetAllBusinessIconsHidden?: (hideAll: boolean) => Promise<void>;
  onCreateBusinessAd?: (input: BusinessAdInput) => Promise<void>;
  onUpdateBusinessAd?: (adId: string, input: BusinessAdInput) => Promise<void>;
  onToggleBusinessAdActive?: (adId: string, nextActive: boolean) => Promise<void>;
  onDeleteBusinessAd?: (adId: string) => Promise<void>;
  kijiweniAppearance?: KijiweniAppearanceSettings;
  onSaveKijiweniAppearance?: (settings: KijiweniAppearanceSettings) => Promise<void>;
  onResetKijiweniAppearance?: () => Promise<void>;
  enabledModules?: AppModuleId[] | null;
  ownerAllowedModules?: AppModuleId[] | null;
  onUpdateOwnerAllowedModules?: (modules: AppModuleId[]) => Promise<void>;
  hideVideoTab?: boolean;
  hideMpollTab?: boolean;
  onSaveEnabledModules?: (modules: AppModuleId[]) => Promise<void>;
  onReturnToPlatform?: () => void;
  openPosterStudioSignal?: number;
  openAiAccessSignal?: number;
  aiAccessSettings?: AiAccessSettings;
  onRequestReports?: () => void;
  onRefreshKijiweniNews?: () => Promise<void> | void;
  refreshingKijiweniNews?: boolean;
}

const BADGE_LEGEND_ORDER: VerificationBadgeType[] = [
  'owner',
  'black',
  'white',
  'gray',
  'gold',
  'silver',
  'copper',
  'government',
  'organization',
  'journalist',
  'educator',
  'creator',
  'individual',
];

export const SafetyGuidelinesView: React.FC<SafetyGuidelinesViewProps> = ({
  userUid,
  userEmail,
  userEmailVerified = false,
  userCreationTime = '',
  userLastSignInTime = '',
  userProviders = [],
  userPhone = '',
  userProfile,
  isAdmin,
  isSuspended = false,
  myReports,
  topics = [],
  videos = [],
  friendsCount = 0,
  userNotifications = [],
  onSaveProfile,
  onUpdateProfilePhoto,
  onToggleProfileDetailsPublic,
  onPublishPosterTopic,
  onSelectBoard,
  onSignIn,
  onUpdateReportStatus,
  onOpenTopic,
  onOpenVideo,
  onToast,
  hideVideoTabForUsers = false,
  onToggleHideVideoTab,
  hideMpollTabForUsers = false,
  onToggleHideMpollTab,
  hideGoogleSignInForUsers = false,
  onToggleHideGoogleSignIn,
  retentionSettings,
  retentionProgress,
  onUpdateRetentionSettings,
  onRunRetentionNow,
  aiAutopilotSettings,
  aiAutopilotRunningBoard = null,
  aiDailyCount = 0,
  aiDailyTarget = 1200,
  onUpdateAiAutopilotSettings,
  onRunAiAutopublishNow,
  openAdminMembersSignal = 0,
  signupLastSeenMs = 0,
  platformLock,
  onLockPlatform,
  onUnlockPlatform,
  notificationSoundSettings,
  onUpdateNotificationSound,
  headerTheme,
  onPublishHeaderTheme,
  onResetHeaderTheme,
  businessAds = [],
  hideBusinessIcon = false,
  hideBusinessIconInMchart = false,
  onToggleHideBusinessIcon,
  onToggleHideBusinessIconInMchart,
  onSetAllBusinessIconsHidden,
  onCreateBusinessAd,
  onUpdateBusinessAd,
  onToggleBusinessAdActive,
  onDeleteBusinessAd,
  kijiweniAppearance,
  onSaveKijiweniAppearance,
  onResetKijiweniAppearance,
  enabledModules = null,
  ownerAllowedModules = null,
  onUpdateOwnerAllowedModules,
  hideVideoTab = false,
  hideMpollTab = false,
  onSaveEnabledModules,
  onReturnToPlatform,
  openPosterStudioSignal = 0,
  openAiAccessSignal = 0,
  aiAccessSettings,
  onRequestReports,
  onRefreshKijiweniNews,
  refreshingKijiweniNews = false,
}) => {
  const { lang, setLang, tr, formatTime, getReportReasonLabel, getBadgeLabel, getBadgeDescription } =
    useLanguage();
  const userTypography = useKijiweniUserTypography(userUid);
  const hasCustomKijiweniFont =
    userTypography.titleFont !== 'auto' || userTypography.bodyFont !== 'auto';
  const [displayName, setDisplayName] = useState(userProfile?.displayName || '');
  const [usernameInput, setUsernameInput] = useState(userProfile?.username || '');
  const [savingUsername, setSavingUsername] = useState(false);
  const [copiedUsernameLink, setCopiedUsernameLink] = useState(false);
  const [bio, setBio] = useState(userProfile?.bio || '');
  const [phone, setPhone] = useState(userPhone || '');
  const [saving, setSaving] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');
  const [notifPerm, setNotifPerm] = useState<PhoneNotificationPermission>(() =>
    getNotificationPermission()
  );
  const [phoneAlertsOn, setPhoneAlertsOn] = useState<boolean>(() => isPhoneAlertsEnabled());

  // Profile Photo Upload + Crop State
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [togglingDetailsPrivacy, setTogglingDetailsPrivacy] = useState(false);
  const [privacyDetailsOpen, setPrivacyDetailsOpen] = useState(false);

  // Notification Sound State (Local Mute + Owner Database Custom Audio Upload)
  const [appSoundMuted, setAppSoundMuted] = useState<boolean>(() => isChatSoundMuted());
  const soundFileInputRef = useRef<HTMLInputElement>(null);
  const [soundUploadProgress, setSoundUploadProgress] = useState<number>(0);
  const [soundSaving, setSoundSaving] = useState<boolean>(false);

  // Password Update / Setup State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [copiedUid, setCopiedUid] = useState(false);
  const [passwordLinkedNow, setPasswordLinkedNow] = useState(false);
  const [profileTab, setProfileTab] = useState<'profile' | 'poster' | 'cartoon' | 'header'>(() =>
    openPosterStudioSignal > 0 ? 'poster' : 'profile'
  );
  const lastHandledPosterSignalRef = useRef<number>(openPosterStudioSignal > 0 ? openPosterStudioSignal : 0);
  const [headerStudioSubTab, setHeaderStudioSubTab] = useState<'header' | 'kijiweni'>('header');
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({});
  const [openPayoutsSignal, setOpenPayoutsSignal] = useState(0);
  const [platformLockReasonDraft, setPlatformLockReasonDraft] = useState(
    () => platformLock?.reason || ''
  );
  const [platformLockBusy, setPlatformLockBusy] = useState(false);
  const [platformLockEmailResult, setPlatformLockEmailResult] =
    useState<PlatformLockEmailResult | null>(null);
  const [copiedUnlockUrl, setCopiedUnlockUrl] = useState(false);

  const isStudioTab = Boolean(profileTab !== 'profile');
  const isOwnerOrAssistant = Boolean(
    userUid && (isAdmin || isAiNewsAssistantEmail(userEmail))
  );
  const [savingLiveSyncSwitch, setSavingLiveSyncSwitch] = useState(false);
  const [savingOwnerModulesInline, setSavingOwnerModulesInline] = useState(false);
  const effectiveOwnerAllowedForUser = isAdmin ? null : ownerAllowedModules;
  const availablePlatformModules = useMemo(
    () =>
      getAvailableSelectableModules({
        hideVideo: hideVideoTab,
        hideMpoll: hideMpollTab,
        ownerAllowedModules: effectiveOwnerAllowedForUser,
      }),
    [hideVideoTab, hideMpollTab, effectiveOwnerAllowedForUser]
  );
  const allowedAvailableIdSet = useMemo(
    () => new Set(availablePlatformModules.map((m) => m.id)),
    [availablePlatformModules]
  );
  const [moduleDraft, setModuleDraft] = useState<AppModuleId[]>(() => {
    const initial =
      enabledModules && enabledModules.length > 0
        ? enabledModules
        : getDefaultRegistrationModules({
            hideVideo: hideVideoTab,
            hideMpoll: hideMpollTab,
            ownerAllowedModules: effectiveOwnerAllowedForUser,
          });
    const allowedSet = new Set(
      getAvailableSelectableModules({
        hideVideo: hideVideoTab,
        hideMpoll: hideMpollTab,
        ownerAllowedModules: effectiveOwnerAllowedForUser,
      }).map((m) => m.id)
    );
    const filtered = initial.filter((id) => allowedSet.has(id));
    return filtered.length > 0
      ? filtered
      : getDefaultRegistrationModules({
          hideVideo: hideVideoTab,
          hideMpoll: hideMpollTab,
          ownerAllowedModules: effectiveOwnerAllowedForUser,
        });
  });
  const [savingModules, setSavingModules] = useState(false);

  useEffect(() => {
    const defaults = getDefaultRegistrationModules({
      hideVideo: hideVideoTab,
      hideMpoll: hideMpollTab,
      ownerAllowedModules: effectiveOwnerAllowedForUser,
    });
    const nextRaw =
      enabledModules && enabledModules.length > 0 ? enabledModules : defaults;
    const filtered = nextRaw.filter((id) => allowedAvailableIdSet.has(id));
    setModuleDraft(filtered.length > 0 ? filtered : defaults);
  }, [enabledModules, hideVideoTab, hideMpollTab, effectiveOwnerAllowedForUser, allowedAvailableIdSet]);

  const handleToggleModuleDraft = (modId: AppModuleId) => {
    if (!allowedAvailableIdSet.has(modId)) return;
    setModuleDraft((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const handleSaveModulesClick = async () => {
    if (!onSaveEnabledModules || savingModules) return;
    const rawCleaned = sanitizeEnabledModules(moduleDraft);
    const cleaned = rawCleaned
      ? rawCleaned.filter((id) => allowedAvailableIdSet.has(id))
      : null;
    if (!cleaned || cleaned.length === 0) {
      onToast(
        tr(
          'Chagua angalau kipengele kimoja kabla ya kuhifadhi.',
          'Please tick at least one module before saving.'
        ),
        'error'
      );
      return;
    }
    setSavingModules(true);
    try {
      await onSaveEnabledModules(cleaned);
    } finally {
      setSavingModules(false);
    }
  };

  const quickHeaderStats = useMemo(() => {
    if (!userUid) return { totalPosts: 0, totalLikes: 0 };
    let totalPosts = 0;
    let totalLikes = 0;
    for (let i = 0; i < topics.length; i += 1) {
      const t = topics[i];
      if (t.authorId === userUid) {
        totalPosts += 1;
        totalLikes += t.upvotesCount || 0;
      }
    }
    for (let i = 0; i < videos.length; i += 1) {
      const v = videos[i];
      if (v.authorId === userUid) {
        totalPosts += 1;
        totalLikes += v.likesCount || 0;
      }
    }
    return { totalPosts, totalLikes };
  }, [topics, videos, userUid]);

  const ownMetrics = useMemo(() => {
    if (!userUid || !userProfile || !openAccordions.stats_monetization) return null;
    return computeAuthorMetrics(
      topics,
      userUid,
      userProfile.followersCount || 0,
      videos,
      friendsCount,
      {
        repliesGivenCount: userProfile.repliesCount || 0,
        accountCreatedAt: userProfile.createdAt,
        verificationBadge: userProfile.verificationBadge,
        accountStatus: userProfile.accountStatus,
        emailVerified: userEmailVerified,
        hasProfilePhoto: Boolean(userProfile.photoURL),
        bioLength: (userProfile.bio || '').trim().length,
      }
    );
  }, [topics, videos, userUid, userProfile, friendsCount, userEmailVerified, openAccordions.stats_monetization]);

  const selectProfileTab = (next: 'profile' | 'poster' | 'cartoon' | 'header') => {
    setProfileTab(next);
    setPrivacyDetailsOpen(false);
  };

  const toggleAccordion = (key: string) => {
    setOpenAccordions((prev) => {
      const nextOpen = !prev[key];
      if (key === 'profile_edit' && !nextOpen) {
        setPrivacyDetailsOpen(false);
      }
      if (nextOpen && (key === 'my_reports' || key === 'admin_moderation')) {
        onRequestReports?.();
      }
      return {
        ...prev,
        [key]: nextOpen,
      };
    });
  };

  useEffect(() => {
    setPasswordLinkedNow(false);
    setOpenAccordions({});
  }, [userUid]);

  useEffect(() => {
    if (!isAdmin && profileTab === 'header') {
      setProfileTab('profile');
    }
  }, [isAdmin, profileTab]);

  useEffect(() => {
    if (openPosterStudioSignal > 0 && openPosterStudioSignal !== lastHandledPosterSignalRef.current) {
      lastHandledPosterSignalRef.current = openPosterStudioSignal;
      setProfileTab('poster');
      setPrivacyDetailsOpen(false);
    }
  }, [openPosterStudioSignal]);

  useEffect(() => {
    if (openAdminMembersSignal > 0 && isAdmin) {
      setProfileTab('profile');
      onRequestReports?.();
      setOpenAccordions((prev) => ({
        ...prev,
        admin_moderation: true,
      }));
    }
  }, [openAdminMembersSignal, isAdmin, onRequestReports]);

  useEffect(() => {
    if (openAiAccessSignal > 0 && isOwnerOrAssistant) {
      setProfileTab('profile');
      setOpenAccordions((prev) => ({
        ...prev,
        admin_ai_access: true,
      }));
    }
  }, [openAiAccessSignal, isOwnerOrAssistant]);

  const hasPasswordProvider = useMemo(
    () => userProviders.includes('password') || passwordLinkedNow,
    [userProviders, passwordLinkedNow]
  );
  const hasGoogleProvider = useMemo(
    () => userProviders.includes('google.com'),
    [userProviders]
  );
  const memberCode = useMemo(
    () => (userUid ? formatMemberCode(userUid) : ''),
    [userUid]
  );
  const controlSerial = useMemo(
    () => (userUid ? computeMemberControlSerial(userUid) : ''),
    [userUid]
  );

  const formatFullDate = (ts?: { toDate: () => Date } | null, isoFallback?: string): string => {
    const d = ts ? ts.toDate() : isoFallback ? new Date(isoFallback) : null;
    if (!d || Number.isNaN(d.getTime())) return tr('Haijarekodiwa', 'Not recorded');
    try {
      return new Intl.DateTimeFormat(lang === 'sw' ? 'sw-TZ' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(d);
    } catch {
      return d.toLocaleString();
    }
  };

  const handleTogglePhoneAlerts = async () => {
    if (!isNotificationSupported()) {
      onToast(
        tr(
          'Kivinjari au kifaa hiki hakiauni arifa za simu.',
          'This device or browser does not support notifications.'
        ),
        'error'
      );
      return;
    }

    if (notifPerm === 'granted') {
      const next = !phoneAlertsOn;
      setPhoneAlertsEnabled(next);
      setPhoneAlertsOn(next);
      void syncFcmTokenEnabledState(userUid, next);
      if (next) {
        void registerFcmDeviceToken(userUid);
      }
      onToast(
        next
          ? tr('Arifa za simu zimewashwa!', 'Phone notifications enabled!')
          : tr('Arifa za simu zimezimwa.', 'Phone notifications muted.')
      );
      return;
    }

    const res = await requestPhoneNotificationPermission();
    setNotifPerm(res);
    if (res === 'granted') {
      setPhoneAlertsOn(true);
      void registerFcmDeviceToken(userUid);
      onToast(
        tr(
          'Arifa za simu zimewashwa! Utapata ujumbe mpya wa taarifa papo hapo.',
          'Phone alerts active! You will receive new updates immediately.'
        )
      );
    } else if (res === 'denied') {
      onToast(
        tr(
          'Ruhusa imezuiwa. Fungua Settings ya App au Browser ili kuwezesha Notifications.',
          'Permission blocked. Open App/Browser Settings to enable Notifications.'
        ),
        'error'
      );
    }
  };

  const handleSendTestAlert = async () => {
    const ok = await sendPhoneNotification({
      title: 'Malosha Forums',
      body: tr(
        'Jaribio la arifa limefanikiwa! Taarifa mpya zitaonekana hapa kwenye simu yako.',
        'Notification test successful! New updates will appear on your phone.'
      ),
      tag: 'malosha-test-alert',
    });
    if (ok) {
      onToast(tr('Arifa ya majaribio imetumwa!', 'Test notification sent!'));
    } else {
      onToast(
        tr('Washa ruhusa ya arifa kwanza kabla ya kujaribu.', 'Enable notification permission first.'),
        'error'
      );
    }
  };

  const isUnverifiedOwner =
    Boolean(userUid) &&
    !isAdmin &&
    (userEmail || '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();

  const handleSendOwnerVerification = async () => {
    if (!auth.currentUser) return;
    setSendingVerify(true);
    try {
      await sendEmailVerification(auth.currentUser);
      onToast(
        tr(
          'Kiungo cha uthibitisho kimetumwa kwenye mifumomaster@gmail.com. Thibitisha kisha fanya refresh au ingia kwa Google.',
          'Verification link sent to mifumomaster@gmail.com. Verify and refresh, or sign in with Google.'
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kutuma barua pepe ya uthibitisho.', 'Failed to send verification email.'),
        'error'
      );
    } finally {
      setSendingVerify(false);
    }
  };

  const nameCooldown = useMemo(() => getDisplayNameCooldownInfo(userProfile), [userProfile]);

  useEffect(() => {
    if (userProfile) {
      setDisplayName(userProfile.displayName || '');
      setUsernameInput(userProfile.username || '');
      setBio(userProfile.bio || '');
    }
  }, [userProfile]);

  useEffect(() => {
    setPhone(userPhone || '');
  }, [userPhone]);

  const handleSaveUsername = async () => {
    if (!auth.currentUser || isSuspended) return;
    const clean = normalizeUsernameInput(usernameInput);
    if (!isValidUsernameFormat(clean)) {
      onToast(
        tr(
          'Username lazima iwe herufi/namba/underscore 3–24 pekee (mfano: juma_tz).',
          'Username must be 3–24 letters, numbers or underscores only.'
        ),
        'error'
      );
      return;
    }
    setSavingUsername(true);
    try {
      const claimed = await claimUsername(auth.currentUser, clean, userProfile);
      setUsernameInput(claimed);
      onToast(
        tr(
          `Username @${claimed} imehifadhiwa! Unaweza kuishiriki marafiki wakuchati.`,
          `Username @${claimed} saved! Share it for direct Mchat.`
        )
      );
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      const effectiveDisplayName = nameCooldown.locked
        ? userProfile?.displayName || displayName
        : displayName;
      await onSaveProfile(effectiveDisplayName, bio, phone);
      const msg = tr(
        'Wasifu wako umehifadhiwa na kubadilishwa kwenye akaunti yako yote.',
        'Your profile has been saved and updated across your entire account.'
      );
      setSavedNotice(msg);
      onToast(msg);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kuhifadhi wasifu.', 'Failed to save profile.')
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSelectPhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onToast(
        tr('Tafadhali chagua faili la picha pekee.', 'Please choose an image file only.'),
        'error'
      );
      return;
    }
    setPendingPhotoFile(file);
  };

  const handleConfirmPhotoCrop = async (resizedFile: File) => {
    setPendingPhotoFile(null);
    if (!onUpdateProfilePhoto) return;
    setUploadingPhoto(true);
    try {
      const uploadedUrl = await uploadImageToCloudinary(resizedFile);
      await onUpdateProfilePhoto(uploadedUrl);
      onToast(
        tr(
          'Picha ya wasifu na kitambulisho chako zimebadilishwa papo hapo!',
          'Your profile and member ID card photo have been updated!'
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kupakia picha mpya.', 'Failed to upload new photo.'),
        'error'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleRemoveProfilePhoto = async () => {
    if (!onUpdateProfilePhoto) return;
    setUploadingPhoto(true);
    try {
      await onUpdateProfilePhoto('');
      onToast(
        tr(
          'Picha imeondolewa kwenye wasifu na kitambulisho chako.',
          'Photo removed from your profile and ID card.'
        )
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kuondoa picha.', 'Failed to remove photo.'),
        'error'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');

    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      setPasswordError(
        tr('Barua pepe ya akaunti haikupatikana.', 'Account email address is unavailable.')
      );
      return;
    }

    if (hasPasswordProvider && currentPassword.length < 1) {
      setPasswordError(
        tr('Tafadhali ingiza nenosiri lako la sasa.', 'Please enter your current password.')
      );
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError(
        tr(
          'Nenosiri jipya lazima liwe na angalau herufi 6.',
          'New password must be at least 6 characters long.'
        )
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError(
        tr(
          'Nenosiri jipya na uthibitisho havifanani.',
          'New password and confirmation do not match.'
        )
      );
      return;
    }

    if (hasPasswordProvider && currentPassword === newPassword) {
      setPasswordError(
        tr(
          'Nenosiri jipya haliwezi kufanana na la sasa.',
          'New password cannot be the same as your current password.'
        )
      );
      return;
    }

    setPasswordBusy(true);
    try {
      if (hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(currentUser, cred);
        await updatePassword(currentUser, newPassword);
        setPasswordSuccess(
          tr(
            'Nenosiri lako la kuingia limebadilishwa kikamilifu.',
            'Your login password has been updated successfully.'
          )
        );
      } else {
        const cred = EmailAuthProvider.credential(currentUser.email, newPassword);
        try {
          await linkWithCredential(currentUser, cred);
        } catch (linkErr) {
          const linkCode =
            typeof linkErr === 'object' && linkErr !== null && 'code' in linkErr
              ? String((linkErr as { code?: unknown }).code || '')
              : '';
          if (linkCode === 'auth/requires-recent-login') {
            await reauthenticateWithGooglePopup(currentUser);
            await linkWithCredential(currentUser, cred);
          } else {
            throw linkErr;
          }
        }
        setPasswordLinkedNow(true);
        setPasswordSuccess(
          tr(
            'Nenosiri lako limewekwa! Sasa unaweza kuingia pia kwa barua pepe na nenosiri.',
            'Password set! You can now also sign in with your email and password.'
          )
        );
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onToast(
        tr('Nenosiri limehifadhiwa kikamilifu!', 'Password saved successfully!')
      );
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (
        code === 'auth/wrong-password' ||
        code === 'auth/invalid-credential'
      ) {
        setPasswordError(
          tr(
            'Nenosiri la sasa si sahihi. Hakikisha umeandika kwa usahihi au tumia chaguo la kutuma kiungo kwa Email.',
            'Current password is incorrect. Double-check it or use the email reset link option.'
          )
        );
      } else if (code === 'auth/weak-password') {
        setPasswordError(
          tr(
            'Nenosiri jipya ni dhaifu sana. Tumia mchanganyiko wa herufi na namba angalau 6.',
            'New password is too weak. Use at least 6 characters.'
          )
        );
      } else if (code === 'auth/too-many-requests') {
        setPasswordError(
          tr(
            'Majaribio mengi yameshindikana. Subiri kidogo kisha jaribu tena.',
            'Too many failed attempts. Please wait a moment and try again.'
          )
        );
      } else if (code === 'auth/operation-not-allowed') {
        setPasswordError(
          tr(
            'Kuingia kwa Email/Password hakujawashwa kwenye Firebase Auth.',
            'Email/Password authentication is not enabled in Firebase Auth.'
          )
        );
      } else if (code === 'auth/requires-recent-login') {
        setPasswordError(
          tr(
            'Kwa usalama, toka kisha uingie tena ili kubadilisha nenosiri.',
            'For security, please sign out and sign back in to change your password.'
          )
        );
      } else {
        setPasswordError(
          err instanceof Error
            ? err.message
            : tr('Imeshindwa kubadilisha nenosiri.', 'Failed to update password.')
        );
      }
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleSendPasswordResetEmail = async () => {
    const targetEmail = auth.currentUser?.email || userEmail;
    if (!targetEmail) return;
    setPasswordError('');
    setPasswordSuccess('');
    setPasswordBusy(true);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      setPasswordSuccess(
        tr(
          `Kiungo cha kubadilisha nenosiri kimetumwa kwenda ${targetEmail}. Angalia Inbox au Spam.`,
          `Password reset link sent to ${targetEmail}. Check your Inbox or Spam.`
        )
      );
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kutuma barua pepe ya nenosiri.', 'Failed to send password reset email.')
      );
    } finally {
      setPasswordBusy(false);
    }
  };

  const handleCopyUid = async () => {
    if (!userUid) return;
    try {
      await navigator.clipboard.writeText(userUid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      onToast(userUid, 'success');
    }
  };

  return (
    <div
      className={`mx-auto ${
        isStudioTab
          ? 'max-w-[1440px] space-y-3 px-0 py-0 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8'
          : 'max-w-4xl space-y-6 px-3 py-5 sm:px-6 sm:py-8'
      }`}
    >
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleSelectPhotoFile}
        className="sr-only"
      />

      <ImageResizeModal
        file={pendingPhotoFile}
        defaultPreset="1:1"
        onCancel={() => setPendingPhotoFile(null)}
        onConfirm={(resizedFile) => void handleConfirmPhotoCrop(resizedFile)}
      />

      <div
        className={`border-b border-slate-200 ${
          isStudioTab ? 'px-3 pt-3 pb-3 sm:px-0 sm:pt-0 sm:pb-5' : 'pb-5'
        }`}
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 sm:text-3xl [text-wrap:balance]">
              {tr('Wasifu wa Akaunti na Usalama', 'Account Profile & Safety')}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
              {isAdmin
                ? tr(
                    'Simamia taarifa zako binafsi, picha, nenosiri, kitambulisho, wanachama na usalama wa mfumo.',
                    'Manage your profile, photo, password, ID card, members, and platform safety.'
                  )
                : tr(
                    'Hariri taarifa zako, badilisha picha ya profile na kitambulisho, badilisha nenosiri, na angalia taarifa zote za usajili wako.',
                    'Edit your profile, update your profile & ID photo, change your password, and view all registration details.'
                  )}
            </p>
          </div>

          {userUid && userProfile && (
            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shrink-0">
              <div className="relative shrink-0">
                <Avatar
                  name={userProfile.displayName}
                  photoURL={userProfile.photoURL}
                  size="lg"
                  uid={userUid}
                  showOnlineIndicator
                />
                {!isSuspended && (
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    title={tr('Badilisha Picha', 'Change Photo')}
                    aria-label={tr('Badilisha Picha ya Wasifu', 'Change Profile Photo')}
                    className="absolute -bottom-1 -left-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#1D4E89] text-white shadow-xs transition-colors hover:bg-[#0E2640] disabled:opacity-60"
                  >
                    {uploadingPhoto ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-start gap-1.5">
                  <span className="min-w-0 break-words text-sm font-bold leading-snug text-[#0F1419]">
                    {userProfile.displayName}
                  </span>
                  <span className="mt-0.5 inline-flex shrink-0 items-center">
                    <VerificationBadge badge={userProfile.verificationBadge} size="sm" />
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                  <OnlineStatusPill uid={userUid} />
                  <span>
                    {tr('Jumla ya Post', 'Total Posts')}{' '}
                    <strong className="font-semibold text-slate-800">
                      {quickHeaderStats.totalPosts.toLocaleString()}
                    </strong>{' '}
                    · {tr('Jumla ya Likes', 'Total Likes')}{' '}
                    <strong className="font-semibold text-slate-800">
                      {quickHeaderStats.totalLikes.toLocaleString()}
                    </strong>
                    {isAdmin && (
                      <span className="font-semibold text-[#1D4E89]">
                        {' '}
                        · {tr('Msimamizi', 'Admin')}
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Dedicated Horizontal Studio & Profile Tab Bar (Open to All Users for Poster & Cartoon Studios; Header Studio Owner-Only) */}
        <div
          role="tablist"
          aria-label={tr('Sehemu za Wasifu na Studio', 'Profile & Studio Sections')}
          className={`mt-5 grid gap-1.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1.5 sm:gap-2 ${
            userUid && isAdmin && onPublishHeaderTheme ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'profile'}
            aria-label={tr('Wasifu & Akaunti', 'Profile & Account')}
            title={tr('Wasifu & Akaunti', 'Profile & Account')}
            onClick={() => selectProfileTab('profile')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-bold transition-all sm:px-3 sm:text-sm ${
              profileTab === 'profile'
                ? 'bg-[#0E2640] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/75 hover:text-slate-900'
            }`}
          >
            <UserCheck className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span className="hidden truncate sm:inline">{tr('Wasifu & Akaunti', 'Profile & Account')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'poster'}
            aria-label={tr('Studio ya Poster', 'Poster Studio')}
            title={tr('Studio ya Poster', 'Poster Studio')}
            onClick={() => selectProfileTab('poster')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-bold transition-all sm:px-3 sm:text-sm ${
              profileTab === 'poster'
                ? 'bg-gradient-to-r from-[#B91C1C] to-[#991B1B] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/75 hover:text-slate-900'
            }`}
          >
            <LayoutTemplate className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span className="hidden truncate sm:inline">{tr('Studio ya Poster', 'Poster Studio')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={profileTab === 'cartoon'}
            aria-label={tr('Studio ya Katuni', 'Cartoon Studio')}
            title={tr('Studio ya Katuni', 'Cartoon Studio')}
            onClick={() => selectProfileTab('cartoon')}
            className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-bold transition-all sm:px-3 sm:text-sm ${
              profileTab === 'cartoon'
                ? 'bg-gradient-to-r from-[#B45309] to-[#D97706] text-white shadow-sm'
                : 'text-slate-700 hover:bg-white/75 hover:text-slate-900'
            }`}
          >
            <PenTool className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span className="hidden truncate sm:inline">{tr('Studio ya Katuni', 'Cartoon Studio')}</span>
          </button>

          {userUid && isAdmin && onPublishHeaderTheme && (
            <button
              type="button"
              role="tab"
              aria-selected={profileTab === 'header'}
              aria-label={tr('Studio ya Header', 'Header Studio')}
              title={tr('Studio ya Header', 'Header Studio')}
              onClick={() => selectProfileTab('header')}
              className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-2 py-2 text-xs font-bold transition-all sm:px-3 sm:text-sm ${
                profileTab === 'header'
                  ? 'bg-gradient-to-r from-[#0E2640] to-[#1D4E89] text-amber-300 shadow-sm'
                  : 'text-slate-700 hover:bg-white/75 hover:text-slate-900'
              }`}
            >
              <Wand2 className="h-5 w-5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="hidden truncate sm:inline">{tr('Studio ya Header', 'Header Studio')}</span>
            </button>
          )}
        </div>
      </div>

      {profileTab === 'poster' ? (
        <Suspense
          fallback={
            <div className="flex min-h-[260px] items-center justify-center bg-white text-xs font-semibold text-slate-500">
              {tr('Inafungua Studio ya Poster...', 'Opening Poster Studio...')}
            </div>
          }
        >
          <BreakingNewsPosterStudio
            key={`poster-studio-${userUid || 'guest'}`}
            userUid={userUid}
            onPublishToPlatform={async (data) => {
              if (!userUid) {
                onSignIn();
                throw new Error(tr('Ingia kwanza ili kuchapisha kwenye jukwaa (unaweza kupakua picha moja kwa moja).', 'Sign in first to publish (you can still download PNG freely).'));
              }
              if (isSuspended && !isAdmin) {
                throw new Error(tr('Akaunti yako imefungwa — huwezi kuchapisha kwa sasa.', 'Your account is suspended from publishing.'));
              }
              if (!onPublishPosterTopic) {
                throw new Error(tr('Huduma ya kuchapisha haipo kwa sasa.', 'Publishing is unavailable right now.'));
              }
              return await onPublishPosterTopic(data);
            }}
            onOpenPublishedTopic={onOpenTopic}
            onNavigateBoard={(board) => {
              if (onSelectBoard) onSelectBoard(board);
            }}
            onToast={onToast}
          />
        </Suspense>
      ) : profileTab === 'cartoon' ? (
        <Suspense
          fallback={
            <div className="flex min-h-[260px] items-center justify-center bg-white text-xs font-semibold text-slate-500">
              {tr('Inafungua Studio ya Katuni...', 'Opening Cartoon Studio...')}
            </div>
          }
        >
          <EditorialCartoonStudio
            key={`cartoon-studio-${userUid || 'guest'}`}
            userUid={userUid}
            onPublishToPlatform={async (data) => {
              if (!userUid) {
                onSignIn();
                throw new Error(tr('Ingia kwanza ili kuchapisha kwenye jukwaa (unaweza kupakua katuni moja kwa moja).', 'Sign in first to publish (you can still download PNG freely).'));
              }
              if (isSuspended && !isAdmin) {
                throw new Error(tr('Akaunti yako imefungwa — huwezi kuchapisha kwa sasa.', 'Your account is suspended from publishing.'));
              }
              if (!onPublishPosterTopic) {
                throw new Error(tr('Huduma ya kuchapisha haipo kwa sasa.', 'Publishing is unavailable right now.'));
              }
              return await onPublishPosterTopic(data);
            }}
            onOpenPublishedTopic={onOpenTopic}
            onNavigateBoard={(board) => {
              if (onSelectBoard) onSelectBoard(board);
            }}
            onToast={onToast}
            defaultSignature={userProfile?.displayName || tr('Mwanachama', 'Member')}
          />
        </Suspense>
      ) : userUid && isAdmin && profileTab === 'header' && onPublishHeaderTheme && onResetHeaderTheme ? (
        <div className="space-y-3">
          {onSaveKijiweniAppearance && onResetKijiweniAppearance && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setHeaderStudioSubTab('header')}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition-colors sm:text-sm ${
                  headerStudioSubTab === 'header'
                    ? 'bg-[#0E2640] text-amber-300 shadow-xs'
                    : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <Wand2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tr('Muonekano wa Header', 'Header & Doodle')}</span>
              </button>
              <button
                type="button"
                onClick={() => setHeaderStudioSubTab('kijiweni')}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-extrabold transition-colors sm:text-sm ${
                  headerStudioSubTab === 'kijiweni'
                    ? 'bg-[#1D4E89] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <LayoutTemplate className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tr('Muonekano Wote wa Kijiweni', 'Kijiweni Appearance Studio')}</span>
              </button>
            </div>
          )}

          <Suspense
            fallback={
              <div className="flex min-h-[260px] items-center justify-center bg-white text-xs font-semibold text-slate-500">
                {tr('Inafungua Studio...', 'Opening Studio...')}
              </div>
            }
          >
            {headerStudioSubTab === 'kijiweni' &&
            onSaveKijiweniAppearance &&
            onResetKijiweniAppearance ? (
              <KijiweniAppearanceStudio
                currentSettings={kijiweniAppearance || DEFAULT_KIJIWENI_APPEARANCE}
                onSaveSettings={onSaveKijiweniAppearance}
                onResetSettings={onResetKijiweniAppearance}
                onToast={onToast}
              />
            ) : (
              <HeaderThemeStudio
                currentTheme={headerTheme || DEFAULT_HEADER_THEME_SETTINGS}
                userDisplayName={userProfile?.displayName || 'Mifumo Master'}
                onPublishTheme={onPublishHeaderTheme}
                onResetTheme={onResetHeaderTheme}
                onToast={onToast}
              />
            )}
          </Suspense>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Urgent Account Banners (Always Visible When Applicable) */}
          {isSuspended && !isAdmin && (() => {
            const suspendedRule = userProfile?.suspendedRuleNumber
              ? findCommunityRule(userProfile.suspendedRuleNumber)
              : null;
            return (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <div className="space-y-1.5">
                    <p className="text-sm font-bold">
                      {tr('Akaunti Yako Imefungwa na Mmiliki wa Jukwaa', 'Your Account Has Been Closed by the Platform Owner')}
                    </p>
                    <p className="leading-relaxed">
                      {tr(
                        'Huwezi kupost mada, ku-comment, kupenda (like), kuripoti, au kubadilisha taarifa za akaunti kwa sasa.',
                        'You cannot create posts, comment, like, report, or edit account details while your account is closed.'
                      )}
                    </p>
                    {suspendedRule && (
                      <div className="rounded-lg border border-red-200 bg-white/80 px-3 py-2 text-red-900">
                        <p className="font-bold">
                          {tr(`Sheria Iliyokiukwa — Kanuni #${suspendedRule.number}`, `Violated Rule — #${suspendedRule.number}`)}:{' '}
                          {tr(suspendedRule.titleSw, suspendedRule.titleEn)}
                        </p>
                        <p className="mt-0.5 text-[11px] text-red-800">
                          {tr(suspendedRule.summarySw, suspendedRule.summaryEn)}
                        </p>
                      </div>
                    )}
                    {userProfile?.suspendedReason && (
                      <p className="font-semibold">
                        {tr('Sababu', 'Reason')}: {userProfile.suspendedReason}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Video & Account Rule-Violation Moderation Notices */}
          {userUid && (() => {
            const moderationAlerts = userNotifications.filter(
              (n) =>
                n.type === 'account_moderation' ||
                n.type === 'video_moderation' ||
                n.type === 'post_moderation'
            );
            const blockedOwnVideos = videos.filter(
              (v) => v.authorId === userUid && v.isArchived && (v.moderationRuleNumber || v.moderationReason)
            );
            if (moderationAlerts.length === 0 && blockedOwnVideos.length === 0) return null;

            return (
              <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-950">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-sm font-bold text-amber-950">
                      {tr(
                        'Taarifa za Usalama & Ukiukaji wa Sheria za Jukwaa',
                        'Account & Video Moderation Notices'
                      )}
                    </p>
                    {blockedOwnVideos.map((vid) => {
                      const r = vid.moderationRuleNumber
                        ? findCommunityRule(vid.moderationRuleNumber)
                        : null;
                      return (
                        <div
                          key={`blocked-vid-${vid.id}`}
                          className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-slate-800"
                        >
                          <p className="font-bold text-rose-800">
                            {tr('Video Yako Imefungiwa:', 'Your Video Was Blocked:')}{' '}
                            <span className="text-slate-900">
                              {vid.caption?.slice(0, 60) || vid.soundName || vid.id}
                            </span>
                          </p>
                          {r && (
                            <p className="mt-0.5 font-semibold text-rose-700">
                              {tr(`Kanuni #${r.number}`, `Rule #${r.number}`)}:{' '}
                              {tr(r.titleSw, r.titleEn)}
                            </p>
                          )}
                          {vid.moderationReason && (
                            <p className="mt-0.5 text-[11px] text-slate-600">{vid.moderationReason}</p>
                          )}
                        </div>
                      );
                    })}
                    {moderationAlerts.slice(0, 5).map((alert) => {
                      const r = alert.ruleNumber ? findCommunityRule(alert.ruleNumber) : null;
                      return (
                        <div
                          key={alert.id}
                          className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-slate-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <p className="font-bold text-slate-900">{alert.topicTitle}</p>
                            {alert.createdAt && (
                              <span className="text-[10px] text-slate-400">
                                {formatTime(alert.createdAt)}
                              </span>
                            )}
                          </div>
                          {r && (
                            <p className="mt-0.5 text-[11px] font-bold text-rose-700">
                              {tr(`Kanuni #${r.number}`, `Rule #${r.number}`)}:{' '}
                              {tr(r.titleSw, r.titleEn)}
                            </p>
                          )}
                          {alert.replyPreview && (
                            <p className="mt-0.5 text-[11px] text-slate-600">{alert.replyPreview}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()}

          {isUnverifiedOwner && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950">
              <p className="text-sm font-bold">
                {tr('Thibitisha Barua Pepe ya Mmiliki (mifumomaster@gmail.com)', 'Verify Owner Email (mifumomaster@gmail.com)')}
              </p>
              <p className="mt-1 leading-relaxed text-amber-900">
                {tr(
                  'Kwa usalama wa mfumo, jopo la mmiliki linafunguka mara tu barua pepe ya mifumomaster@gmail.com ikithibitishwa (au ukiingia kwa Google).',
                  'For platform security, owner controls unlock once mifumomaster@gmail.com is verified (or when signing in with Google).'
                )}
              </p>
              <button
                type="button"
                disabled={sendingVerify}
                onClick={() => void handleSendOwnerVerification()}
                className="mt-3 inline-flex min-h-[40px] items-center rounded-lg bg-[#0E2640] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#163A5F] disabled:opacity-60"
              >
                {sendingVerify
                  ? tr('Inatuma kiungo...', 'Sending link...')
                  : tr('Tuma Barua Pepe ya Uthibitisho', 'Send Verification Email')}
              </button>
            </div>
          )}

          {!userUid && (
            <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center">
              <p className="text-sm text-slate-600">
                {tr(
                  'Ingia kwenye akaunti yako ili kuhariri jina lako la hadhara, kupata kitambulisho, kubadilisha lugha, na kuona historia ya ripoti ulizotuma.',
                  'Sign in to your account to edit your public name, access your ID card, change language, and view your submitted safety reports.'
                )}
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[44px] shrink-0 rounded-lg bg-[#1D4E89] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163A5F]"
              >
                {tr('Ingia / Jisajili', 'Sign in / Register')}
              </button>
            </div>
          )}

          {/* Owner & Assistant Exclusive Control Accordion (Collapsed by default like other Profile sections) */}
          {isOwnerOrAssistant && (onUpdateAiAutopilotSettings || onUpdateOwnerAllowedModules) && (
            <section className="overflow-hidden rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50/75 via-white to-sky-50/60">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.owner_live_sync)}
                onClick={() => toggleAccordion('owner_live_sync')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#075E54] text-white shadow-2xs">
                    <RefreshCw
                      className={`h-5 w-5 ${
                        aiAutopilotSettings?.alwaysSpinningRefresh !== false ? 'animate-spin' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold tracking-wider text-emerald-800 uppercase">
                      {tr('Mmiliki & Msaidizi Pekee', 'Owner & Assistant Only')}
                    </p>
                    <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr(
                        'Kusasisha Habari Muda Wote (24/7 Live Sync)',
                        'Continuous 24/7 Live News Refresh'
                      )}
                    </h2>
                    <p className="truncate text-xs text-slate-600">
                      {aiAutopilotSettings?.alwaysSpinningRefresh !== false
                        ? tr(
                            `Iko ON · Inavuta Habari… · Leo: ${aiDailyCount.toLocaleString()} / ${aiDailyTarget.toLocaleString()}+${
                              ownerAllowedModules
                                ? ` · Vipengele ${ownerAllowedModules.length}/${DEFAULT_OWNER_ALLOWED_MODULES.length}`
                                : ''
                            }`,
                            `ON · Pulling News… · Today: ${aiDailyCount.toLocaleString()} / ${aiDailyTarget.toLocaleString()}+${
                              ownerAllowedModules
                                ? ` · Modules ${ownerAllowedModules.length}/${DEFAULT_OWNER_ALLOWED_MODULES.length}`
                                : ''
                            }`
                          )
                        : tr(
                            `Imesimamishwa · Leo: ${aiDailyCount.toLocaleString()} / ${aiDailyTarget.toLocaleString()}+${
                              ownerAllowedModules
                                ? ` · Vipengele ${ownerAllowedModules.length}/${DEFAULT_OWNER_ALLOWED_MODULES.length}`
                                : ''
                            }`,
                            `Paused · Today: ${aiDailyCount.toLocaleString()} / ${aiDailyTarget.toLocaleString()}+${
                              ownerAllowedModules
                                ? ` · Modules ${ownerAllowedModules.length}/${DEFAULT_OWNER_ALLOWED_MODULES.length}`
                                : ''
                            }`
                          )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.owner_live_sync ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {Boolean(openAccordions.owner_live_sync) && (
                <div className="border-t border-emerald-200/70 px-4 py-4 sm:px-5 sm:py-5">
                  <div className="mb-3 rounded-lg border border-emerald-200/80 bg-white/85 px-3 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-800">
                        {tr('Habari Zilizovutwa Leo (Automatic)', 'Stories Pulled Today (Automatic)')}
                      </span>
                      <span className="font-extrabold text-[#075E54] tabular-nums">
                        {aiDailyCount.toLocaleString()} / {aiDailyTarget.toLocaleString()}+
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
                      <div
                        className="h-full rounded-full bg-[#075E54] transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.round((aiDailyCount / Math.max(1, aiDailyTarget)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs leading-snug text-slate-600">
                      {aiAutopilotSettings?.alwaysSpinningRefresh !== false
                        ? tr(
                            `Iko ON — inazunguka muda wote na kuvuta machapisho mapya automatic (${aiDailyCount.toLocaleString()} yameingia leo).`,
                            `Currently ON — spinning 24/7 and streaming fresh posts automatically (${aiDailyCount.toLocaleString()} pulled today).`
                          )
                        : tr(
                            `Imesimamishwa — mzunguko wa kusasisha habari muda wote umezimwa (${aiDailyCount.toLocaleString()} leo).`,
                            `Paused — continuous 24/7 background spinning sync is stopped (${aiDailyCount.toLocaleString()} today).`
                          )}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {onRefreshKijiweniNews && (
                        <button
                          type="button"
                          disabled={refreshingKijiweniNews}
                          onClick={() => void onRefreshKijiweniNews()}
                          className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-bold shadow-2xs transition-colors disabled:opacity-75 ${
                            aiAutopilotSettings?.alwaysSpinningRefresh !== false
                              ? 'border-emerald-500 bg-emerald-50 text-[#075E54] hover:bg-[#075E54] hover:text-white'
                              : 'border-emerald-400/80 bg-white text-[#075E54] hover:bg-[#075E54] hover:text-white'
                          }`}
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 shrink-0 ${
                              aiAutopilotSettings?.alwaysSpinningRefresh !== false || refreshingKijiweniNews
                                ? 'animate-spin'
                                : ''
                            }`}
                            aria-hidden="true"
                          />
                          <span>
                            {aiAutopilotSettings?.alwaysSpinningRefresh !== false || refreshingKijiweniNews
                              ? tr(
                                  `Inavuta Habari… (${aiDailyCount.toLocaleString()})`,
                                  `Pulling News… (${aiDailyCount.toLocaleString()})`
                                )
                              : tr(
                                  `Inasasisha Live (${aiDailyCount.toLocaleString()})`,
                                  `Sync Live Now (${aiDailyCount.toLocaleString()})`
                                )}
                          </span>
                        </button>
                      )}

                      {onUpdateAiAutopilotSettings && aiAutopilotSettings && (() => {
                        const isSpinSwitchOn =
                          aiAutopilotSettings.enabled !== false &&
                          aiAutopilotSettings.kijiweniEnabled !== false &&
                          aiAutopilotSettings.alwaysSpinningRefresh !== false;
                        return (
                          <button
                            type="button"
                            role="switch"
                            disabled={savingLiveSyncSwitch}
                            aria-checked={isSpinSwitchOn}
                            onClick={() => {
                              const nextVal = !isSpinSwitchOn;
                              setSavingLiveSyncSwitch(true);
                              void onUpdateAiAutopilotSettings({
                                ...aiAutopilotSettings,
                                enabled: nextVal ? true : aiAutopilotSettings.enabled,
                                kijiweniEnabled: nextVal,
                                alwaysSpinningRefresh: nextVal,
                              }).finally(() => setSavingLiveSyncSwitch(false));
                            }}
                            className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-bold text-white shadow-2xs transition-colors disabled:opacity-60 ${
                              isSpinSwitchOn
                                ? 'bg-rose-700 hover:bg-rose-800'
                                : 'bg-emerald-700 hover:bg-emerald-800'
                            }`}
                          >
                            {isSpinSwitchOn ? (
                              <span>{tr('Simamisha Mzunguko (Stop)', 'Stop Live Spin')}</span>
                            ) : (
                              <>
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{tr('Washa Mzunguko (24/7 ON)', 'Start Live Spin')}</span>
                              </>
                            )}
                          </button>
                        );
                      })()}
                    </div>
                  </div>

                  {onUpdateAiAutopilotSettings && aiAutopilotSettings && (() => {
                    const activeIntervalSec =
                      typeof aiAutopilotSettings.intervalSeconds === 'number' &&
                      aiAutopilotSettings.intervalSeconds > 0
                        ? Math.max(8, Math.round(aiAutopilotSettings.intervalSeconds))
                        : (aiAutopilotSettings.intervalMinutes || 1) <= 1
                          ? 10
                          : Math.max(60, Math.round(aiAutopilotSettings.intervalMinutes * 60));
                    const activeBatch = Math.max(
                      1,
                      Math.min(20, aiAutopilotSettings.kijiweniBatchSize ?? 15)
                    );
                    const activeTarget = Math.max(
                      20,
                      Math.min(2000, aiAutopilotSettings.maxKijiweniPerDay || 1200)
                    );
                    const cyclesPerDay = Math.floor(86400 / Math.max(8, activeIntervalSec));
                    const estimatedDailyCapacity = cyclesPerDay * activeBatch;
                    const meets1000Goal = estimatedDailyCapacity >= 1000;

                    return (
                      <div className="mt-3.5 rounded-lg border border-emerald-200/90 bg-white/90 p-3">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <Clock className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                          <span>
                            {tr(
                              'Panga Muda wa Kuingia Post Mpya (Lengo 1,000+ / Siku)',
                              'Schedule New Post Arrival Cadence (1,000+ / Day Goal)'
                            )}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              {tr('Baada ya Muda Gani Post Mpya Ije:', 'New Posts Arrive Every:')}
                            </label>
                            <select
                              disabled={savingLiveSyncSwitch}
                              value={activeIntervalSec}
                              onChange={(e) => {
                                const nextSec = Math.max(8, Number(e.target.value) || 10);
                                const nextMin = Math.max(1, Math.round(nextSec / 60));
                                setSavingLiveSyncSwitch(true);
                                void onUpdateAiAutopilotSettings({
                                  ...aiAutopilotSettings,
                                  intervalSeconds: nextSec,
                                  intervalMinutes: nextMin,
                                }).finally(() => setSavingLiveSyncSwitch(false));
                              }}
                              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#075E54] focus:outline-none disabled:opacity-60"
                            >
                              <option value={10}>{tr('Kila Sekunde 10 (Kasi Zaidi)', 'Every 10 seconds (Fastest)')}</option>
                              <option value={20}>{tr('Kila Sekunde 20 (Haraka Sana)', 'Every 20 seconds (Very Fast)')}</option>
                              <option value={30}>{tr('Kila Sekunde 30 (Haraka)', 'Every 30 seconds (Fast)')}</option>
                              <option value={60}>{tr('Kila Dakika 1', 'Every 1 minute')}</option>
                              <option value={120}>{tr('Kila Dakika 2', 'Every 2 minutes')}</option>
                              <option value={300}>{tr('Kila Dakika 5', 'Every 5 minutes')}</option>
                              <option value={600}>{tr('Kila Dakika 10', 'Every 10 minutes')}</option>
                              <option value={900}>{tr('Kila Dakika 15', 'Every 15 minutes')}</option>
                              <option value={1800}>{tr('Kila Dakika 30', 'Every 30 minutes')}</option>
                              <option value={3600}>{tr('Kila Saa 1', 'Every 1 hour')}</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              {tr('Idadi Kila Mzunguko:', 'Posts Per Wave:')}
                            </label>
                            <select
                              disabled={savingLiveSyncSwitch}
                              value={activeBatch}
                              onChange={(e) => {
                                const nextBatch = Math.max(1, Math.min(20, Number(e.target.value) || 15));
                                setSavingLiveSyncSwitch(true);
                                void onUpdateAiAutopilotSettings({
                                  ...aiAutopilotSettings,
                                  kijiweniBatchSize: nextBatch,
                                }).finally(() => setSavingLiveSyncSwitch(false));
                              }}
                              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#075E54] focus:outline-none disabled:opacity-60"
                            >
                              <option value={5}>{tr('Post 5 / mzunguko', '5 posts / wave')}</option>
                              <option value={10}>{tr('Post 10 / mzunguko', '10 posts / wave')}</option>
                              <option value={15}>{tr('Post 15 / mzunguko (Bora)', '15 posts / wave (Best)')}</option>
                              <option value={20}>{tr('Post 20 / mzunguko (Kasi Zaidi)', '20 posts / wave (Max)')}</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700">
                              {tr('Lengo la Masasisho Kwa Siku:', 'Daily Update Target:')}
                            </label>
                            <select
                              disabled={savingLiveSyncSwitch}
                              value={activeTarget}
                              onChange={(e) => {
                                const nextTarget = Math.max(600, Math.min(2000, Number(e.target.value) || 1200));
                                setSavingLiveSyncSwitch(true);
                                void onUpdateAiAutopilotSettings({
                                  ...aiAutopilotSettings,
                                  maxKijiweniPerDay: nextTarget,
                                }).finally(() => setSavingLiveSyncSwitch(false));
                              }}
                              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 tabular-nums focus:border-[#075E54] focus:outline-none disabled:opacity-60"
                            >
                              <option value={600}>{tr('Post 600 / siku', '600 / day')}</option>
                              <option value={1000}>{tr('Post 1,000 / siku', '1,000 / day')}</option>
                              <option value={1200}>{tr('Post 1,200 / siku (1000+)', '1,200 / day (1000+)')}</option>
                              <option value={1500}>{tr('Post 1,500 / siku', '1,500 / day')}</option>
                              <option value={2000}>{tr('Post 2,000 / siku (Turbo)', '2,000 / day (Turbo)')}</option>
                            </select>
                          </div>
                        </div>
                        <p
                          className={`mt-2 text-[11px] font-medium ${
                            meets1000Goal ? 'text-emerald-800' : 'text-amber-700'
                          }`}
                        >
                          {meets1000Goal
                            ? tr(
                                `Kasi ya sasa ina uwezo wa hadi ~${Math.min(activeTarget, estimatedDailyCapacity).toLocaleString()} post leo (inafikisha lengo la 1,000+ kabla ya siku kuisha).`,
                                `Current pace can deliver up to ~${Math.min(activeTarget, estimatedDailyCapacity).toLocaleString()} posts today (meets the 1,000+ daily goal).`
                              )
                            : tr(
                                `Tahadhari: Muda huu unatoa takriban post ~${estimatedDailyCapacity.toLocaleString()}/siku. Chagua muda mfupi zaidi (Sekunde 10 – Dakika 10) au Post 15–20/mzunguko kufikia 1,000+ leo.`,
                                `Note: This interval yields ~${estimatedDailyCapacity.toLocaleString()} posts/day. Choose a faster interval (10s – 10m) or 15–20 posts/wave to reach 1,000+ today.`
                              )}
                        </p>
                        <KijiweniScheduleCountdown settings={aiAutopilotSettings} tr={tr} />
                      </div>
                    );
                  })()}

                  {onUpdateOwnerAllowedModules && ownerAllowedModules && (
                    <div className="mt-4 border-t border-emerald-200/70 pt-3.5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {tr(
                              'Maamuzi ya Kwanza — Vipengele Vinavyoonekana kwa Watumiaji',
                              'First Authority — Modules Allowed for Users'
                            )}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {tr(
                              'Ukitoa tick hapa, watumiaji hawataona kipengele hicho wala hawataweza kukiweka tick.',
                              'Unchecked modules stay hidden from users and cannot be enabled in their profiles.'
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={savingOwnerModulesInline}
                          onClick={() => {
                            const allIds = [...DEFAULT_OWNER_ALLOWED_MODULES];
                            const next =
                              ownerAllowedModules.length === allIds.length
                                ? (['kijiweni'] as AppModuleId[])
                                : allIds;
                            setSavingOwnerModulesInline(true);
                            void onUpdateOwnerAllowedModules(next).finally(() =>
                              setSavingOwnerModulesInline(false)
                            );
                          }}
                          className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                        >
                          {ownerAllowedModules.length === DEFAULT_OWNER_ALLOWED_MODULES.length
                            ? tr('Baki Kijiweni Tu', 'Kijiweni Only')
                            : tr('Ruhusu Zote', 'Allow All')}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {ALL_SELECTABLE_MODULES.map((mod) => {
                          const checked = ownerAllowedModules.includes(mod.id);
                          const isOnlyLeft = checked && ownerAllowedModules.length <= 1;
                          return (
                            <label
                              key={`profile-owner-mod-${mod.id}`}
                              className={`flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                                checked
                                  ? 'border-[#075E54] bg-white font-bold text-slate-900'
                                  : 'border-rose-200 bg-rose-50/70 text-slate-500'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={savingOwnerModulesInline || isOnlyLeft}
                                onChange={() => {
                                  const next = checked
                                    ? ownerAllowedModules.filter((id) => id !== mod.id)
                                    : [...ownerAllowedModules, mod.id];
                                  if (next.length === 0) return;
                                  setSavingOwnerModulesInline(true);
                                  void onUpdateOwnerAllowedModules(next).finally(() =>
                                    setSavingOwnerModulesInline(false)
                                  );
                                }}
                                className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#075E54] focus:ring-[#075E54]"
                              />
                              <span className="truncate">
                                {lang === 'en' ? mod.labelEn : mod.labelSw}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* M-NEWS Global & Local Source Management Dashboard Accordion (Owner & Assistant Only, Collapsed by default) */}
          {isOwnerOrAssistant && onUpdateAiAutopilotSettings && aiAutopilotSettings && (
            <section className="overflow-hidden rounded-xl border border-emerald-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.mnews_sources)}
                onClick={() => toggleAccordion('mnews_sources')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#075E54] ring-1 ring-emerald-200">
                    <Rss className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold tracking-wider text-emerald-800 uppercase">
                      {tr('Dashibodi ya Vyanzo · M-NEWS', 'M-NEWS Source Control')}
                    </p>
                    <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr(
                        'Simamia Vyanzo vya Habari (Tanzania, Afrika & Dunia)',
                        'Manage Verified News Sources (TZ, Africa & Global)'
                      )}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Ongeza, futa, washa/zima na kagua RSS/API za vyombo vya habari katika mabara yote 6',
                        'Add, delete, enable/disable and monitor RSS/API feeds across all 6 continents'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.mnews_sources ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {Boolean(openAccordions.mnews_sources) && (
                <div className="border-t border-slate-100 px-4 py-4 sm:px-5 sm:py-5">
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center py-8 text-xs text-slate-500">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#075E54]" aria-hidden="true" />
                        <span>{tr('Inapakia dashibodi ya M-NEWS...', 'Loading M-NEWS dashboard...')}</span>
                      </div>
                    }
                  >
                    <MNewsSourcesDashboard
                      aiAutopilotSettings={aiAutopilotSettings}
                      onUpdateAiAutopilotSettings={onUpdateAiAutopilotSettings}
                      onToast={onToast}
                    />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Post-login Selectable Platform Modules Accordion (Collapsed by default to save space) */}
          {userUid && onSaveEnabledModules && (
            <section className="overflow-hidden rounded-xl border border-sky-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.modules)}
                onClick={() => toggleAccordion('modules')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#1D4E89] ring-1 ring-sky-200">
                    <LayoutTemplate className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Vipengele Vya Mfumo Unavyotumia', 'Your Active Platform Modules')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        `Umechagua vipengele ${moduleDraft.length} kati ya ${availablePlatformModules.length} · Bonyeza kuweka tick`,
                        `${moduleDraft.length} of ${availablePlatformModules.length} modules ticked · Tap to customize`
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.modules ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {Boolean(openAccordions.modules) && (
                <div className="border-t border-slate-100 px-4 py-4 sm:px-5 sm:py-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Weka tick vipengele unavyopenda kuvitumia tu. Vipengele visivyowekwa tick havitapakia data wala kuonekana.',
                        'Tick only the modules you want to use. Unticked modules stay hidden and save reads.'
                      )}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const allIds = availablePlatformModules.map((m) => m.id);
                          setModuleDraft((prev) =>
                            prev.length === allIds.length ? [allIds[0]] : allIds
                          );
                        }}
                        className="inline-flex min-h-[36px] items-center rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {moduleDraft.length === availablePlatformModules.length
                          ? tr('Punguza', 'Minimal')
                          : tr('Chagua Zote', 'Select All')}
                      </button>
                      {onReturnToPlatform && (
                        <button
                          type="button"
                          onClick={onReturnToPlatform}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 text-xs font-bold text-[#1D4E89] hover:bg-sky-100"
                        >
                          <span>{tr('Fungua Mfumo Wangu', 'Open My View')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {availablePlatformModules.map((mod) => {
                      const checked = moduleDraft.includes(mod.id);
                      return (
                        <label
                          key={`settings-mod-${mod.id}`}
                          className={`flex min-h-[48px] cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 transition-colors ${
                            checked
                              ? 'border-[#1D4E89] bg-sky-50/70 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={savingModules}
                            onChange={() => handleToggleModuleDraft(mod.id)}
                            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-[#1D4E89] focus:ring-[#1D4E89]"
                          />
                          <span className="min-w-0 leading-tight">
                            <span className="block text-xs font-bold">
                              {lang === 'en' ? mod.labelEn : mod.labelSw}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-slate-500">
                              {lang === 'en' ? mod.shortDescEn : mod.shortDescSw}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <p className="text-xs font-medium text-slate-600">
                      {tr(
                        `Umechagua vipengele ${moduleDraft.length} kati ya ${availablePlatformModules.length}`,
                        `${moduleDraft.length} of ${availablePlatformModules.length} modules selected`
                      )}
                    </p>
                    <button
                      type="button"
                      disabled={savingModules}
                      onClick={() => void handleSaveModulesClick()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#0E2640] px-5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-[#163A5F] disabled:opacity-60"
                    >
                      {savingModules ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Check className="h-4 w-4 text-amber-300" aria-hidden="true" />
                      )}
                      <span>
                        {savingModules
                          ? tr('Inahifadhi...', 'Saving...')
                          : tr('Hifadhi Vipengele', 'Save Modules')}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Mwandiko wa Kijiweni (Hidden cleanly inside Profile) */}
          {userUid && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.kijiweni_typography)}
                onClick={() => toggleAccordion('kijiweni_typography')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#1D4E89] ring-1 ring-slate-200">
                    <Type className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Mwandiko wa Kijiweni', 'Kijiweni Typography (Fonts)')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {hasCustomKijiweniFont
                        ? tr(
                            'Umechagua mwandiko maalum wa vichwa na maelezo',
                            'Custom headline & description font active'
                          )
                        : tr(
                            'Chagua mwandiko wa vichwa vya habari na maelezo Kijiweni',
                            'Choose font style for Kijiweni titles & descriptions'
                          )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.kijiweni_typography ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {Boolean(openAccordions.kijiweni_typography) && (
                <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-4 text-xs sm:px-5 sm:py-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11.5px] text-slate-600">
                      {tr(
                        'Mabadiliko yanahifadhiwa moja kwa moja kwenye akaunti yako hadi ubadilishe mwenyewe.',
                        'Your font choices stay saved until you change or reset them.'
                      )}
                    </p>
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

                  <div className="space-y-3">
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
                            key={`profile-title-font-${opt.id}`}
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
                            key={`profile-body-font-${opt.id}`}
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
            </section>
          )}

          {/* Accordion 1: Official Tanzania Member ID Card */}
          {userUid && userProfile && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.id_card)}
                onClick={() => toggleAccordion('id_card')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                    <CreditCard className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Kitambulisho Rasmi cha Mwanachama (Tanzania)', 'Official Tanzania Member ID Card')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Kitambulisho chenye Mlima Kilimanjaro, Twiga, pakua au shiriki PNG',
                        'Tanzania ID card with Kilimanjaro & Twiga watermark, download or share PNG'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.id_card ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.id_card && (
                <div className="border-t border-slate-100 px-3.5 pb-5 pt-2 sm:px-5">
                  <MemberIdCard
                    profile={userProfile}
                    isAdmin={isAdmin}
                    onToast={onToast}
                  />
                </div>
              )}
            </section>
          )}

          {/* Accordion 1B (Owner Only): Second Editable Specimen ID Card */}
          {userUid && isAdmin && userProfile && (
            <section className="overflow-hidden rounded-xl border border-sky-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.owner_custom_id)}
                onClick={() => toggleAccordion('owner_custom_id')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-sky-50/40 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#1245A8] ring-1 ring-sky-200">
                    <CreditCard className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr(
                        'Kitambulisho cha Pili (Mmiliki — Kinachohaririwa)',
                        'Second Editable ID Card (Owner Only)'
                      )}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Hariri picha, majina, namba, saini, na vichwa vyote kisha pakua PNG',
                        'Edit all fields, portrait, hologram, signature & headers, then export PNG'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.owner_custom_id ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.owner_custom_id && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <OwnerEditableIdCard
                    ownerUid={userUid}
                    ownerPhotoUrl={userProfile.photoURL}
                    ownerDisplayName={userProfile.displayName}
                    onToast={onToast}
                  />
                </div>
              )}
            </section>
          )}

          {/* Accordion 2: Profile Photo & Details Editor */}
          {userUid && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.profile_edit)}
                onClick={() => toggleAccordion('profile_edit')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#1D4E89] ring-1 ring-sky-200">
                    <UserCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Taarifa za Wasifu & Picha', 'Profile Details & Photo')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Badilisha picha ya akaunti/kitambulisho, jina, simu na utambulisho mfupi',
                        'Update profile & ID photo, display name, phone number, and bio'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.profile_edit ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.profile_edit && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  {userProfile && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                      {userProfile.verificationBadge !== 'none' ? (
                        <VerificationBadge
                          badge={userProfile.verificationBadge}
                          size="md"
                          showLabel
                          fullLabel
                        />
                      ) : (
                        <span className="text-xs text-slate-500">
                          {tr(
                            'Akaunti ya Kawaida (Haijathibitishwa kwa beji)',
                            'Standard Account (No verification badge)'
                          )}
                        </span>
                      )}
                      {isSuspended && !isAdmin && (
                        <span className="inline-flex items-center gap-1 rounded bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>{tr('Akaunti Imefungwa', 'Account Closed')}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {userProfile && (
                    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-3.5">
                        <Avatar
                          name={userProfile.displayName}
                          photoURL={userProfile.photoURL}
                          size="lg"
                          uid={userUid}
                          showOnlineIndicator
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {tr('Picha ya Wasifu na Kitambulisho', 'Profile & ID Card Photo')}
                          </p>
                          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                            {tr(
                              'Ukibadilisha picha hapa, picha ya akaunti yako na Kitambulisho chako cha Mwanachama hubadilika papo hapo.',
                              'Updating your photo here immediately updates both your account avatar and Member ID Card.'
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={uploadingPhoto || isSuspended}
                          onClick={() => photoInputRef.current?.click()}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A5F] disabled:opacity-60"
                        >
                          {uploadingPhoto ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Camera className="h-4 w-4 text-amber-400" aria-hidden="true" />
                          )}
                          <span>
                            {uploadingPhoto
                              ? tr('Inapakia Picha...', 'Uploading...')
                              : tr('Badilisha Picha', 'Change Photo')}
                          </span>
                        </button>

                        {userProfile.photoURL && (
                          <button
                            type="button"
                            disabled={uploadingPhoto || isSuspended}
                            onClick={() => void handleRemoveProfilePhoto()}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-60"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
                            <span>{tr('Ondoa', 'Remove')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {userProfile && onToggleProfileDetailsPublic && (
                    <div
                      className={`mt-4 overflow-hidden rounded-xl border transition-colors ${
                        userProfile.profileDetailsPublic
                          ? 'border-emerald-200 bg-emerald-50/70'
                          : 'border-amber-200 bg-amber-50/70'
                      }`}
                    >
                      <button
                        type="button"
                        aria-expanded={privacyDetailsOpen}
                        onClick={() => setPrivacyDetailsOpen((prev) => !prev)}
                        className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-black/[0.02]"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                              userProfile.profileDetailsPublic
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-900 text-amber-300'
                            }`}
                          >
                            {userProfile.profileDetailsPublic ? (
                              <Eye className="h-4.5 w-4.5" aria-hidden="true" />
                            ) : (
                              <Lock className="h-4.5 w-4.5" aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-sm font-bold text-slate-900">
                                {tr(
                                  'Faragha ya Taarifa za Kina za Wasifu',
                                  'Profile Details Privacy'
                                )}
                              </p>
                              <span
                                className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-bold ${
                                  userProfile.profileDetailsPublic
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {userProfile.profileDetailsPublic
                                  ? tr('Wazi kwa Wote', 'Public')
                                  : tr('Zimefichwa (Faragha)', 'Private')}
                              </span>
                            </div>
                            {!privacyDetailsOpen && (
                              <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                                {tr(
                                  'Imefungwa kwa usalama — gusa hapa kufungua mipangilio ya faragha',
                                  'Locked by default — tap to open privacy settings'
                                )}
                              </p>
                            )}
                          </div>
                        </div>

                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300/80 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 shadow-2xs whitespace-nowrap">
                          <span>
                            {privacyDetailsOpen
                              ? tr('Funga', 'Close')
                              : tr('Fungua', 'Open')}
                          </span>
                          {privacyDetailsOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      {privacyDetailsOpen && (
                        <div className="flex flex-col justify-between gap-3 border-t border-slate-200/70 bg-white/55 px-4 py-3.5 sm:flex-row sm:items-center">
                          <p className="min-w-0 text-xs leading-relaxed text-slate-600">
                            {userProfile.profileDetailsPublic
                              ? tr(
                                  'Wanachama wengine wanaweza kuona bio, takwimu (Wafuasi, Video, Post, Likes, Maoni), na machapisho yako ya hivi karibuni wakigusa jina lako. Picha ya profile itaendelea kuonekana.',
                                  'Other members can see your bio, stats, and recent posts when clicking your profile. Profile photo is always visible.'
                                )
                              : tr(
                                  'Picha yako ya profile inaonekana, lakini bio, takwimu (Wafuasi, Video, Post, Likes, Maoni) na machapisho ya wasifu yamefichwa kwa wengine mpaka uweke wazi.',
                                  'Your profile photo stays visible, while your bio, stats, and recent posts remain hidden from other members until you make them public.'
                                )}
                          </p>

                          <button
                            type="button"
                            disabled={togglingDetailsPrivacy || isSuspended}
                            onClick={async () => {
                              if (togglingDetailsPrivacy) return;
                              setTogglingDetailsPrivacy(true);
                              try {
                                await onToggleProfileDetailsPublic(!userProfile.profileDetailsPublic);
                              } finally {
                                setTogglingDetailsPrivacy(false);
                              }
                            }}
                            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-60 whitespace-nowrap ${
                              userProfile.profileDetailsPublic
                                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-100'
                                : 'bg-[#0E2640] text-white hover:bg-[#163A5F]'
                            }`}
                          >
                            {togglingDetailsPrivacy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : userProfile.profileDetailsPublic ? (
                              <EyeOff className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                            ) : (
                              <Eye className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                            )}
                            <span>
                              {userProfile.profileDetailsPublic
                                ? tr('Ficha Taarifa', 'Hide Details')
                                : tr('Weka Wazi Kwa Wote', 'Make Details Public')}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Unique @username & Shareable Direct Chat Link */}
                  {userProfile && (
                    <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <AtSign className="h-4 w-4 text-[#075E54]" aria-hidden="true" />
                          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                            {tr('Username yako ya Mchat (@username)', 'Your Mchat Username (@username)')}
                          </h3>
                        </div>
                        {userProfile.username && (
                          <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-[11px] font-bold text-[#075E54]">
                            @{userProfile.username}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">
                        {tr(
                          'Mtu akigusa username au kiungo chako ataweza kuanza kuchati nawe moja kwa moja (kama hajajiunga atajisajili kwanza).',
                          'Anyone tapping your @username or share link opens a direct chat with you immediately (or registers first if logged out).'
                        )}
                      </p>

                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <div className="relative flex-1">
                          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm font-bold text-slate-500">
                            @
                          </span>
                          <input
                            type="text"
                            maxLength={24}
                            disabled={savingUsername || isSuspended}
                            value={usernameInput}
                            onChange={(e) => setUsernameInput(normalizeUsernameInput(e.target.value))}
                            placeholder="mfano_juma"
                            className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-7 font-mono text-sm text-slate-900 outline-none focus:border-[#00A884] disabled:bg-slate-100"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={savingUsername || isSuspended}
                          onClick={() => void handleSaveUsername()}
                          className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#075E54] px-4 text-xs font-bold text-white hover:bg-[#064E46] disabled:opacity-60"
                        >
                          {savingUsername ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{tr('Hifadhi @username', 'Save Username')}</span>
                        </button>
                      </div>

                      {userProfile.username && (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white px-3 py-2 text-[11px]">
                          <span className="min-w-0 flex-1 truncate font-mono text-[#075E54]">
                            {buildUsernameShareUrl(userProfile.username)}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const url = buildUsernameShareUrl(userProfile.username || '');
                                void navigator.clipboard?.writeText(url).then(() => {
                                  setCopiedUsernameLink(true);
                                  onToast(tr('Kiungo cha username kimenakiliwa!', 'Username link copied!'));
                                  window.setTimeout(() => setCopiedUsernameLink(false), 2200);
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 font-bold text-[#075E54] hover:bg-emerald-100"
                            >
                              {copiedUsernameLink ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                              <span>{copiedUsernameLink ? tr('Imenakiliwa', 'Copied') : tr('Nakili Link', 'Copy Link')}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="profile-name"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            {tr('Jina Linaloonekana Hadharani', 'Public Display Name')}
                          </label>
                          {nameCooldown.locked && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              {tr(`Siku ${nameCooldown.daysRemaining} zimebaki`, `${nameCooldown.daysRemaining}d lock`)}
                            </span>
                          )}
                        </div>
                        <input
                          id="profile-name"
                          type="text"
                          required
                          minLength={1}
                          maxLength={80}
                          disabled={saving || isSuspended || nameCooldown.locked}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                        />
                        {nameCooldown.locked ? (
                          <p className="mt-1.5 text-[11px] leading-snug font-medium text-amber-800">
                            {tr(
                              `Umebadilisha jina hivi karibuni. Kwa usalama, huwezi kubadilisha tena jina hadi zipite siku 60 (${nameCooldown.daysRemaining} zimebaki${
                                nameCooldown.unlockAtMs
                                  ? ` · tarehe ${new Date(nameCooldown.unlockAtMs).toLocaleDateString()}`
                                  : ''
                              }).`,
                              `Name was changed recently. Locked for 60 days (${nameCooldown.daysRemaining} days remaining).`
                            )}
                          </p>
                        ) : (
                          <p className="mt-1 text-[11px] text-slate-500">
                            {tr(
                              'Ukibadilisha jina, litafungwa kwa siku 60 kabla ya kulibadilisha tena.',
                              'Changing your display name locks further changes for 60 days.'
                            )}
                          </p>
                        )}
                        {userProfile?.previousNames && userProfile.previousNames.length > 0 && (
                          <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
                            <p className="flex items-center gap-1 text-[10.5px] font-bold text-slate-600">
                              <History className="h-3 w-3" aria-hidden="true" />
                              <span>{tr('Majina uliyowahi kutumia awali:', 'Previously used names:')}</span>
                            </p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {userProfile.previousNames.map((entry, idx) => (
                                <span
                                  key={`${entry.name}-${entry.changedAtMs}-${idx}`}
                                  className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700"
                                >
                                  {entry.name}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-slate-700">
                          {tr(
                            'Barua Pepe (Binafsi — Haionekani Hadharani)',
                            'Email Address (Private — Never Shown Publicly)'
                          )}
                        </span>
                        <p className="mt-1.5 flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-600">
                          {userEmail || tr('Imefichwa', 'Hidden')}
                        </p>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="profile-phone" className="block text-xs font-semibold text-slate-700">
                        {tr(
                          'Namba ya Simu (Binafsi — Haionekani Hadharani)',
                          'Phone Number (Private — Never Shown Publicly)'
                        )}
                      </label>
                      <input
                        id="profile-phone"
                        type="tel"
                        maxLength={30}
                        disabled={saving || isSuspended}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={tr('Mfano: +255 712 345 678', 'e.g. +255 712 345 678')}
                        className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 sm:max-w-sm"
                      />
                    </div>

                    <div>
                      <label htmlFor="profile-bio" className="block text-xs font-semibold text-slate-700">
                        {tr('Utambulisho Mfupi (Hiari)', 'Short Bio (Optional)')}
                      </label>
                      <textarea
                        id="profile-bio"
                        rows={3}
                        maxLength={300}
                        disabled={saving || isSuspended}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder={tr(
                          'Mfano: Mhandisi wa programu anayependa usalama wa mitandao...',
                          'Example: Software engineer passionate about digital communities...'
                        )}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
                      />
                    </div>

                    {error && <p className="text-xs font-medium text-red-700">{error}</p>}
                    {savedNotice && <p className="text-xs font-medium text-emerald-800">{savedNotice}</p>}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={saving || isSuspended}
                        className="min-h-[44px] rounded-lg bg-[#1D4E89] px-5 py-2 text-sm font-semibold text-white hover:bg-[#163A5F] disabled:opacity-60"
                      >
                        {saving
                          ? tr('Inahifadhi...', 'Saving...')
                          : tr('Hifadhi Wasifu', 'Save Profile')}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </section>
          )}

          {/* Accordion 3: Creator Metrics, Hard Monetization Rules & Monthly Payouts */}
          {userUid && userProfile && (() => {
            const criteria = ownMetrics
              ? [
                  {
                    label: tr('Wafuasi (Followers)', 'Followers'),
                    currentText: ownMetrics.followersCount.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minFollowers.toLocaleString(),
                    met: ownMetrics.followersCount >= MONETIZATION_REQUIREMENTS.minFollowers,
                  },
                  {
                    label: tr('Marafiki (Friends / DM)', 'Friends / Direct Contacts'),
                    currentText: ownMetrics.friendsCount.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minFriends.toLocaleString(),
                    met: ownMetrics.friendsCount >= MONETIZATION_REQUIREMENTS.minFriends,
                  },
                  {
                    label: tr('Machapisho Yote (Posts)', 'Total Posts'),
                    currentText: ownMetrics.postsCount.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minPosts.toLocaleString(),
                    met: ownMetrics.postsCount >= MONETIZATION_REQUIREMENTS.minPosts,
                  },
                  {
                    label: tr('Makala za Kina (Articles)', 'In-Depth Articles (Makala)'),
                    currentText: ownMetrics.articlesCount.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minArticles.toLocaleString(),
                    met: ownMetrics.articlesCount >= MONETIZATION_REQUIREMENTS.minArticles,
                  },
                  {
                    label: tr('Video Zilizopakiwa', 'Videos Posted'),
                    currentText: ownMetrics.videosCount.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minVideos.toLocaleString(),
                    met: ownMetrics.videosCount >= MONETIZATION_REQUIREMENTS.minVideos,
                  },
                  {
                    label: tr('Likes Ulizopokea', 'Likes Received'),
                    currentText: ownMetrics.totalLikesReceived.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minLikes.toLocaleString(),
                    met: ownMetrics.totalLikesReceived >= MONETIZATION_REQUIREMENTS.minLikes,
                  },
                  {
                    label: tr('Maoni Uliyopokea', 'Comments Received'),
                    currentText: ownMetrics.totalCommentsReceived.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minComments.toLocaleString(),
                    met: ownMetrics.totalCommentsReceived >= MONETIZATION_REQUIREMENTS.minComments,
                  },
                  {
                    label: tr('Shares / Kushirikiwa', 'Shares Received'),
                    currentText: ownMetrics.totalSharesReceived.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minShares.toLocaleString(),
                    met: ownMetrics.totalSharesReceived >= MONETIZATION_REQUIREMENTS.minShares,
                  },
                  {
                    label: tr('Majibu Uliyoandika (Replies)', 'Replies Written'),
                    currentText: ownMetrics.repliesGivenCount.toLocaleString(),
                    targetText: MONETIZATION_REQUIREMENTS.minRepliesGiven.toLocaleString(),
                    met: ownMetrics.repliesGivenCount >= MONETIZATION_REQUIREMENTS.minRepliesGiven,
                  },
                  {
                    label: tr('Umri wa Akaunti (Siku)', 'Account Age (Days)'),
                    currentText: `${ownMetrics.accountAgeDays.toLocaleString()} ${tr('siku', 'd')}`,
                    targetText: `${MONETIZATION_REQUIREMENTS.minAccountDays.toLocaleString()} ${tr('siku', 'd')}`,
                    met: ownMetrics.accountAgeDays >= MONETIZATION_REQUIREMENTS.minAccountDays,
                  },
                  {
                    label: tr('Beji Rasmi ya Uthibitisho', 'Official Verification Badge'),
                    currentText: ownMetrics.hasVerificationBadge
                      ? getBadgeLabel(userProfile.verificationBadge, true)
                      : tr('Hana', 'None'),
                    targetText: tr('Inahitajika', 'Required'),
                    met: ownMetrics.hasVerificationBadge,
                  },
                  {
                    label: tr('Email Verified, Picha, Bio & Rekodi Safi', 'Verified Email, Profile & Clean Standing'),
                    currentText: ownMetrics.hasCleanVerifiedAccount
                      ? tr('Kamili', 'Verified')
                      : tr('Haijakamilika', 'Incomplete'),
                    targetText: tr('Kamili (100%)', '100% Clean'),
                    met: ownMetrics.hasCleanVerifiedAccount,
                  },
                ]
              : [];

            const canSeeMonthlyPayout = Boolean(
              isAdmin || (ownMetrics && ownMetrics.isEligibleForMonetization)
            );

            return (
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <button
                  type="button"
                  aria-expanded={Boolean(openAccordions.stats_monetization)}
                  onClick={() => toggleAccordion('stats_monetization')}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200">
                      <Award className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                        {tr('Masharti Magumu ya Kulipwa & Kiasi cha Pesa', 'Creator Payout Criteria & Monthly Earnings')}
                      </h2>
                      <p className="truncate text-xs text-slate-500 tabular-nums">
                        {!ownMetrics
                          ? tr(
                              'Fungua kuona vigezo 12 vya kulipwa, takwimu & makadirio yako',
                              'Expand to view all 12 payout criteria & earnings'
                            )
                          : ownMetrics.isEligibleForMonetization
                            ? tr(
                                `Umefuzu vigezo vyote ${ownMetrics.totalCriteriaCount}/${ownMetrics.totalCriteriaCount} · Malipo ya Mwezi: TZS ${ownMetrics.monthlyTotalPayoutTzs.toLocaleString()}`,
                                `All ${ownMetrics.totalCriteriaCount}/${ownMetrics.totalCriteriaCount} met · Monthly Payout: TZS ${ownMetrics.monthlyTotalPayoutTzs.toLocaleString()}`
                              )
                            : isAdmin
                              ? tr(
                                  `Vigezo ${ownMetrics.metCriteriaCount}/${ownMetrics.totalCriteriaCount} (${ownMetrics.progressPercent}%) · Muonekano wa Mmiliki: Makadirio TZS ${ownMetrics.projectedMonthlyWithBaseTzs.toLocaleString()}/mwezi`,
                                  `Criteria ${ownMetrics.metCriteriaCount}/${ownMetrics.totalCriteriaCount} (${ownMetrics.progressPercent}%) · Owner View: Est. TZS ${ownMetrics.projectedMonthlyWithBaseTzs.toLocaleString()}/mo`
                                )
                              : tr(
                                  `Vigezo ${ownMetrics.metCriteriaCount}/${ownMetrics.totalCriteriaCount} (${ownMetrics.progressPercent}%) · Malipo ya mwezi yamefungwa mpaka ukamilishe vyote 12`,
                                  `${ownMetrics.metCriteriaCount}/${ownMetrics.totalCriteriaCount} criteria (${ownMetrics.progressPercent}%) · Monthly payouts locked until all 12 met`
                                )}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                      openAccordions.stats_monetization ? 'rotate-180 text-[#0E2640]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {openAccordions.stats_monetization && ownMetrics && (
                  <div className="space-y-4 border-t border-slate-100 p-4 sm:p-5">
                    {/* Header Progress & Status */}
                    <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50/70 via-white to-sky-50/40 p-4 sm:p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                            {tr(
                              'Masharti 12 Magumu ya Kuanza Kulipwa',
                              '12 Strict Creator Payout Requirements'
                            )}
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-600">
                            {tr(
                              'Lazima ukamilishe vigezo vyote 12 kwa asilimia 100% ili mfumo uanze kuhesabu na kuonyesha malipo yako ya mwezi.',
                              'All 12 strict thresholds must reach 100% before monthly payouts unlock and become visible.'
                            )}
                          </p>
                        </div>
                        <span
                          className={`rounded-md px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                            ownMetrics.isEligibleForMonetization
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {ownMetrics.isEligibleForMonetization
                            ? tr('Amekidhi Vigezo Vyote 12/12!', 'Eligible 12/12 Complete!')
                            : `${ownMetrics.metCriteriaCount}/${ownMetrics.totalCriteriaCount} · ${ownMetrics.progressPercent}%`}
                        </span>
                      </div>

                      {/* Top KPI Row */}
                      <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                          <Users className="mx-auto h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                          <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
                            {ownMetrics.followersCount.toLocaleString()}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-600">{tr('Wafuasi', 'Followers')}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                          <UserPlus className="mx-auto h-4 w-4 text-sky-600" aria-hidden="true" />
                          <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
                            {ownMetrics.friendsCount.toLocaleString()}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-600">{tr('Marafiki', 'Friends')}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                          <Sparkles className="mx-auto h-4 w-4 text-amber-600" aria-hidden="true" />
                          <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
                            {ownMetrics.postsCount.toLocaleString()}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-600">{tr('Post', 'Posts')}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                          <FileText className="mx-auto h-4 w-4 text-indigo-600" aria-hidden="true" />
                          <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
                            {ownMetrics.articlesCount.toLocaleString()}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-600">{tr('Makala', 'Articles')}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                          <VideoIcon className="mx-auto h-4 w-4 text-purple-600" aria-hidden="true" />
                          <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
                            {ownMetrics.videosCount.toLocaleString()}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-600">{tr('Video', 'Videos')}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                          <Heart className="mx-auto h-4 w-4 text-rose-600" aria-hidden="true" />
                          <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
                            {ownMetrics.totalLikesReceived.toLocaleString()}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-600">{tr('Likes', 'Likes')}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                          <MessageCircle className="mx-auto h-4 w-4 text-emerald-700" aria-hidden="true" />
                          <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
                            {ownMetrics.totalCommentsReceived.toLocaleString()}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-600">{tr('Maoni', 'Comments')}</p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-center">
                          <Share2 className="mx-auto h-4 w-4 text-cyan-700" aria-hidden="true" />
                          <p className="mt-1 font-display text-base font-bold text-slate-900 tabular-nums">
                            {ownMetrics.totalSharesReceived.toLocaleString()}
                          </p>
                          <p className="text-[10.5px] font-medium text-slate-600">{tr('Shares', 'Shares')}</p>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-amber-100">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            ownMetrics.isEligibleForMonetization ? 'bg-emerald-600' : 'bg-amber-500'
                          }`}
                          style={{ width: `${ownMetrics.progressPercent}%` }}
                        />
                      </div>

                      {/* All 12 Criteria Grid */}
                      <div className="mt-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {criteria.map((c) => (
                          <div
                            key={c.label}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-3 py-2 text-xs"
                          >
                            <span className="flex min-w-0 items-center gap-1.5 text-slate-700">
                              {c.met ? (
                                <CheckCircle2
                                  className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Circle
                                  className="h-3.5 w-3.5 shrink-0 text-slate-300"
                                  aria-hidden="true"
                                />
                              )}
                              <span className="truncate">{c.label}</span>
                            </span>
                            <span className="shrink-0 font-mono text-[11px] font-bold text-slate-900 tabular-nums">
                              {c.currentText} / {c.targetText}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Published Payout Schedule (Rates in TZS) */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Banknote className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                          <h3 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                            {tr(
                              'Viwango Rasmi vya Malipo Baada ya Kufuzu (TZS)',
                              'Official Creator Payout Rates Upon Qualification (TZS)'
                            )}
                          </h3>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                          {tr('Kima cha Chini cha Kutoa:', 'Min. Payout:')}{' '}
                          <strong className="text-slate-900">
                            TZS {MONETIZATION_PAYOUT_RATES.minWithdrawalTzs.toLocaleString()}
                          </strong>
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                        {[
                          {
                            label: tr('Posho ya Mwezi', 'Monthly Base'),
                            amount: `TZS ${MONETIZATION_PAYOUT_RATES.monthlyBaseAllowanceTzs.toLocaleString()}`,
                          },
                          {
                            label: tr('Kila Makala', 'Per Article'),
                            amount: `TZS ${MONETIZATION_PAYOUT_RATES.perArticleTzs.toLocaleString()}`,
                          },
                          {
                            label: tr('Kila Video', 'Per Video'),
                            amount: `TZS ${MONETIZATION_PAYOUT_RATES.perVideoTzs.toLocaleString()}`,
                          },
                          {
                            label: tr('Kila Post', 'Per Post'),
                            amount: `TZS ${MONETIZATION_PAYOUT_RATES.perPostTzs.toLocaleString()}`,
                          },
                          {
                            label: tr('Likes 100', '100 Likes'),
                            amount: `TZS ${(MONETIZATION_PAYOUT_RATES.perLikeTzs * 100).toLocaleString()}`,
                          },
                          {
                            label: tr('Maoni 10', '10 Comments'),
                            amount: `TZS ${(MONETIZATION_PAYOUT_RATES.perCommentTzs * 10).toLocaleString()}`,
                          },
                          {
                            label: tr('Shares 10', '10 Shares'),
                            amount: `TZS ${(MONETIZATION_PAYOUT_RATES.perShareTzs * 10).toLocaleString()}`,
                          },
                        ].map((rate) => (
                          <div
                            key={rate.label}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-2"
                          >
                            <p className="text-[10.5px] font-medium text-slate-500">{rate.label}</p>
                            <p className="mt-0.5 font-mono text-xs font-bold text-emerald-800 tabular-nums">
                              {rate.amount}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Monthly Earnings Panel — Locked for non-eligible users; Always full for Owner */}
                    {canSeeMonthlyPayout ? (
                      <div className="rounded-xl border border-emerald-300 bg-emerald-50/55 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Banknote className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                            <h3 className="text-xs font-bold tracking-wide text-emerald-950 uppercase">
                              {isAdmin && !ownMetrics.isEligibleForMonetization
                                ? tr(
                                    'Muonekano wa Mmiliki — Hesabu Zote za Malipo (Kabla ya Kufuzu)',
                                    'Owner Full Visibility — All Payout Calculations (Pre-Qualification)'
                                  )
                                : tr('Malipo Yako ya Mwezi Huu', 'Your Monthly Payout Summary')}
                            </h3>
                          </div>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenAccordions((prev) => ({ ...prev, admin_moderation: true }));
                                setOpenPayoutsSignal((n) => n + 1);
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#163A5F]"
                            >
                              <Banknote className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                              <span>
                                {tr(
                                  'Angalia Malipo ya Wanachama Wote',
                                  'View All Members Payout Ledger'
                                )}
                              </span>
                            </button>
                          )}
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="rounded-lg border border-emerald-200 bg-white p-3">
                            <p className="text-[11px] font-semibold text-slate-500">
                              {ownMetrics.isEligibleForMonetization
                                ? tr('Malipo Halisi ya Mwezi Huu', 'Unlocked Monthly Payout')
                                : tr('Makadirio ya Shughuli za Mwezi (Bila Posho)', 'This Month Activity Value')}
                            </p>
                            <p className="mt-1 font-mono text-lg font-extrabold text-emerald-800 tabular-nums">
                              TZS{' '}
                              {(ownMetrics.isEligibleForMonetization
                                ? ownMetrics.monthlyTotalPayoutTzs
                                : ownMetrics.monthlyEngagementPayoutTzs
                              ).toLocaleString()}
                            </p>
                          </div>

                          <div className="rounded-lg border border-emerald-200 bg-white p-3">
                            <p className="text-[11px] font-semibold text-slate-500">
                              {tr('Malipo ya Mwezi + Posho (Ukifuzu)', 'Projected Monthly Total (+Base)')}
                            </p>
                            <p className="mt-1 font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                              TZS {ownMetrics.projectedMonthlyWithBaseTzs.toLocaleString()}
                            </p>
                          </div>

                          <div className="rounded-lg border border-emerald-200 bg-white p-3">
                            <p className="text-[11px] font-semibold text-slate-500">
                              {tr('Thamani ya Jumla ya Maudhui Yote', 'Cumulative Engagement Value')}
                            </p>
                            <p className="mt-1 font-mono text-lg font-extrabold text-[#1D4E89] tabular-nums">
                              TZS {ownMetrics.lifetimeEstimatedValueTzs.toLocaleString()}
                            </p>
                          </div>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-emerald-950 tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Calendar className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                            <span>{tr('Mwezi Huu:', 'This Month:')}</span>
                          </span>
                          <span>
                            {tr('Post', 'Posts')}: <strong>{ownMetrics.monthlyPostsCount}</strong>
                          </span>
                          <span>
                            {tr('Makala', 'Articles')}: <strong>{ownMetrics.monthlyArticlesCount}</strong>
                          </span>
                          <span>
                            {tr('Video', 'Videos')}: <strong>{ownMetrics.monthlyVideosCount}</strong>
                          </span>
                          <span>
                            {tr('Likes', 'Likes')}: <strong>{ownMetrics.monthlyLikesReceived.toLocaleString()}</strong>
                          </span>
                          <span>
                            {tr('Maoni', 'Comments')}: <strong>{ownMetrics.monthlyCommentsReceived.toLocaleString()}</strong>
                          </span>
                          <span>
                            {tr('Shares', 'Shares')}: <strong>{ownMetrics.monthlySharesReceived.toLocaleString()}</strong>
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-100/80 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-start gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                            <Lock className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              {tr(
                                'Malipo Yako ya Mwezi Bado Yamefungwa',
                                'Your Monthly Payouts Are Currently Locked'
                              )}
                            </p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                              {tr(
                                `Malipo yataanza na kiasi chako cha mwezi kitaanza kuonekana hapa mara tu utakapotimiza vigezo vyote ${ownMetrics.totalCriteriaCount}. Kwa sasa umetimiza ${ownMetrics.metCriteriaCount}/${ownMetrics.totalCriteriaCount} (${ownMetrics.progressPercent}%).`,
                                `Monthly earnings begin and unlock here only after all ${ownMetrics.totalCriteriaCount} strict criteria are fulfilled (currently ${ownMetrics.metCriteriaCount}/${ownMetrics.totalCriteriaCount} · ${ownMetrics.progressPercent}%).`
                              )}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-bold text-slate-700 tabular-nums">
                          {ownMetrics.metCriteriaCount} / {ownMetrics.totalCriteriaCount}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })()}

          {/* Accordion 4: Complete Registration Records */}
          {userUid && userProfile && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.registration_summary)}
                onClick={() => toggleAccordion('registration_summary')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 ring-1 ring-slate-200">
                    <ClipboardList className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Kumbukumbu Kamili za Usajili', 'Complete Registration Records')}
                    </h2>
                    <p className="truncate text-xs text-slate-500 tabular-nums">
                      {tr(
                        `ID: ${memberCode} · Serial: ${controlSerial}`,
                        `ID: ${memberCode} · Serial: ${controlSerial}`
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.registration_summary ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.registration_summary && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <p className="text-xs text-slate-600">
                      {tr(
                        'Muhtasari wa kumbukumbu zote zilizosajiliwa kwenye akaunti yako ya Malosha Forums.',
                        'Full record of your registered account details on Malosha Forums.'
                      )}
                    </p>
                    {!userEmailVerified && userEmail && (
                      <button
                        type="button"
                        disabled={sendingVerify}
                        onClick={() => void handleSendOwnerVerification()}
                        className="min-h-[38px] rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                      >
                        {sendingVerify
                          ? tr('Inatuma...', 'Sending...')
                          : tr('Thibitisha Email Yako', 'Verify Email')}
                      </button>
                    )}
                  </div>

                  <dl className="grid grid-cols-1 divide-y divide-slate-200 border-y border-slate-200 text-xs sm:grid-cols-2 sm:gap-x-8 sm:divide-y-0">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Jina Kamili la Usajili', 'Registered Name')}
                      </dt>
                      <dd className="truncate font-semibold text-slate-900">
                        {userProfile.displayName}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Barua Pepe (Email)', 'Email Address')}
                      </dt>
                      <dd className="truncate font-semibold text-slate-900">
                        {userEmail || tr('Haijawekwa', 'Not set')}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Uthibitisho wa Email', 'Email Verification')}
                      </dt>
                      <dd
                        className={`font-semibold ${
                          userEmailVerified ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {userEmailVerified
                          ? tr('Imethibitishwa', 'Verified')
                          : tr('Haijathibitishwa', 'Not verified')}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Namba ya Simu', 'Phone Number')}
                      </dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {userPhone || tr('Haijawekwa', 'Not set')}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Namba ya Kitambulisho', 'Member ID No.')}
                      </dt>
                      <dd className="font-mono font-bold text-[#0E2640] tabular-nums">
                        {memberCode}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Namba ya Usalama (Serial)', 'Security Serial')}
                      </dt>
                      <dd className="font-mono font-bold text-[#0E2640] tabular-nums">
                        {controlSerial}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Njia ya Kuingia', 'Sign-In Method')}
                      </dt>
                      <dd className="font-semibold text-slate-900">
                        {[
                          hasGoogleProvider ? 'Google' : null,
                          hasPasswordProvider ? tr('Barua Pepe & Nenosiri', 'Email & Password') : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || tr('Akaunti ya Malosha', 'Malosha Account')}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Wadhifa & Beji', 'Role & Badge')}
                      </dt>
                      <dd className="font-semibold text-slate-900">
                        {isAdmin
                          ? tr('Mmiliki wa Mfumo', 'Platform Owner')
                          : userProfile.role === 'moderator'
                            ? tr('Msimamizi', 'Moderator')
                            : tr('Mwanachama', 'Member')}{' '}
                        · {getBadgeLabel(userProfile.verificationBadge)}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Tarehe ya Kusajiliwa', 'Registered On')}
                      </dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatFullDate(userProfile.createdAt, userCreationTime)}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Mara ya Mwisho Kuingia', 'Last Sign-In')}
                      </dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatFullDate(null, userLastSignInTime)}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Hali ya Akaunti', 'Account Status')}
                      </dt>
                      <dd
                        className={`font-semibold ${
                          isSuspended && !isAdmin ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {isSuspended && !isAdmin
                          ? tr('Imefungwa', 'Closed')
                          : tr('Hai / Active', 'Active')}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-3">
                      <dt className="font-medium text-slate-500">
                        {tr('Namba ya Akaunti (UID)', 'Account UID')}
                      </dt>
                      <dd className="flex min-w-0 items-center gap-1.5">
                        <span className="max-w-[140px] truncate font-mono text-[11px] font-semibold text-slate-700">
                          {userUid}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyUid()}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {copiedUid ? (
                            <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3 w-3 text-slate-500" aria-hidden="true" />
                          )}
                          <span>{copiedUid ? tr('Imenakiliwa', 'Copied') : tr('Nakili', 'Copy')}</span>
                        </button>
                      </dd>
                    </div>
                  </dl>
                </div>
              )}
            </section>
          )}

          {/* Accordion 5: Password & Security */}
          {userUid && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.security_password)}
                onClick={() => toggleAccordion('security_password')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200">
                    <KeyRound className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {hasPasswordProvider
                        ? tr('Usalama & Badilisha Nenosiri', 'Security & Change Password')
                        : tr('Usalama & Weka Nenosiri', 'Security & Set Login Password')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Sasisha nenosiri lako la kuingia au tuma kiungo cha kurejesha nenosiri',
                        'Update your login password or request a password reset link'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.security_password ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.security_password && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className="text-xs leading-relaxed text-slate-600">
                      {hasPasswordProvider
                        ? tr(
                            'Imarisha usalama wa akaunti yako kwa kuweka nenosiri jipya lenye angalau herufi 6.',
                            'Update your login password anytime using at least 6 characters.'
                          )
                        : tr(
                            'Akaunti yako iliingia kupitia Google. Weka nenosiri hapa ili uweze kuingia pia kwa Barua Pepe na Nenosiri.',
                            'You signed in with Google. Set a password here so you can also sign in using Email & Password.'
                          )}
                    </p>

                    {hasPasswordProvider && userEmail && (
                      <button
                        type="button"
                        disabled={passwordBusy}
                        onClick={() => void handleSendPasswordResetEmail()}
                        className="text-xs font-semibold text-[#1D4E89] hover:underline disabled:opacity-60"
                      >
                        {tr('Umesahau nenosiri la sasa? Tuma kwa Email', 'Forgot current password? Send reset email')}
                      </button>
                    )}
                  </div>

                  <form onSubmit={handlePasswordSubmit} className="mt-4 space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      {hasPasswordProvider && (
                        <div>
                          <label
                            htmlFor="profile-current-password"
                            className="block text-xs font-semibold text-slate-700"
                          >
                            {tr('Nenosiri la Sasa', 'Current Password')}
                          </label>
                          <div className="relative mt-1.5">
                            <input
                              id="profile-current-password"
                              type={showCurrentPw ? 'text' : 'password'}
                              required
                              autoComplete="current-password"
                              disabled={passwordBusy}
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              placeholder={tr('Weka nenosiri la sasa', 'Enter current password')}
                              className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pr-10 pl-3.5 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none disabled:bg-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => setShowCurrentPw((p) => !p)}
                              aria-label={
                                showCurrentPw
                                  ? tr('Ficha nenosiri', 'Hide password')
                                  : tr('Onyesha nenosiri', 'Show password')
                              }
                              className="absolute top-1/2 right-1 flex min-h-[36px] min-w-[36px] -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:text-slate-800"
                            >
                              {showCurrentPw ? (
                                <EyeOff className="h-4 w-4" aria-hidden="true" />
                              ) : (
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      <div>
                        <label
                          htmlFor="profile-new-password"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          {tr('Nenosiri Jipya', 'New Password')}
                        </label>
                        <div className="relative mt-1.5">
                          <input
                            id="profile-new-password"
                            type={showNewPw ? 'text' : 'password'}
                            required
                            minLength={6}
                            autoComplete="new-password"
                            disabled={passwordBusy}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder={tr('Angalau herufi 6', 'At least 6 characters')}
                            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pr-10 pl-3.5 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none disabled:bg-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => setShowNewPw((p) => !p)}
                            aria-label={
                              showNewPw
                                ? tr('Ficha nenosiri', 'Hide password')
                                : tr('Onyesha nenosiri', 'Show password')
                            }
                            className="absolute top-1/2 right-1 flex min-h-[36px] min-w-[36px] -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:text-slate-800"
                          >
                            {showNewPw ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="profile-confirm-password"
                          className="block text-xs font-semibold text-slate-700"
                        >
                          {tr('Thibitisha Nenosiri Jipya', 'Confirm New Password')}
                        </label>
                        <input
                          id="profile-confirm-password"
                          type={showNewPw ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          disabled={passwordBusy}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder={tr('Rudia nenosiri jipya', 'Repeat new password')}
                          className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1D4E89] focus:outline-none disabled:bg-slate-100"
                        />
                      </div>
                    </div>

                    {passwordError && (
                      <p className="text-xs font-medium text-red-700">{passwordError}</p>
                    )}
                    {passwordSuccess && (
                      <p className="text-xs font-medium text-emerald-800">{passwordSuccess}</p>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={passwordBusy}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0E2640] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#163A5F] disabled:opacity-60 sm:text-sm"
                      >
                        {passwordBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Lock className="h-4 w-4 text-amber-400" aria-hidden="true" />
                        )}
                        <span>
                          {passwordBusy
                            ? tr('Inasasisha Nenosiri...', 'Updating Password...')
                            : hasPasswordProvider
                              ? tr('Badilisha Nenosiri', 'Update Password')
                              : tr('Weka Nenosiri', 'Set Password')}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </section>
          )}

          {/* Accordion 6: Language & Phone Notifications */}
          {(userUid || isNotificationSupported()) && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.preferences_alerts)}
                onClick={() => toggleAccordion('preferences_alerts')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#D97706] ring-1 ring-amber-200">
                    <BellRing className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Lugha & Arifa za Simu', 'Language & Phone Notifications')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        `Lugha: ${lang === 'sw' ? 'Kiswahili' : 'English'} · Mipangilio ya arifa za simu`,
                        `Language: ${lang === 'sw' ? 'Swahili' : 'English'} · App alert settings`
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.preferences_alerts ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.preferences_alerts && (
                <div className="space-y-4 border-t border-slate-100 p-4 sm:p-5">
                  <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2.5">
                      <Globe className="h-4 w-4 shrink-0 text-[#1D4E89]" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {tr('Lugha ya Akaunti Yako', 'Your Account Language')}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {tr(
                            'Chagua lugha unayopendelea kutumia ndani ya Malosha Forums.',
                            'Choose your preferred display language across Malosha Forums.'
                          )}
                        </p>
                      </div>
                    </div>

                    <div
                      role="group"
                      aria-label={tr('Badilisha lugha', 'Switch language')}
                      className="inline-flex shrink-0 rounded-lg border border-slate-300 bg-white p-1"
                    >
                      <button
                        type="button"
                        onClick={() => setLang('sw')}
                        className={`min-h-[38px] rounded-md px-3.5 py-1 text-xs font-semibold transition-colors ${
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
                        className={`min-h-[38px] rounded-md px-3.5 py-1 text-xs font-semibold transition-colors ${
                          lang === 'en'
                            ? 'bg-[#1D4E89] text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        English
                      </button>
                    </div>
                  </div>

                  {isNotificationSupported() && (
                    <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 sm:flex-row sm:items-center">
                      <div className="flex items-start gap-2.5">
                        <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            {tr('Arifa za Simu (App Notifications)', 'Phone Notifications (PWA Alerts)')}
                          </p>
                          <p className="text-[11px] text-slate-600">
                            {notifPerm === 'granted' && phoneAlertsOn
                              ? tr(
                                  'Imewashwa (Web Push / FCM) — utapokea arifa mpya hata app ikiwa imefungwa.',
                                  'Active (Web Push / FCM) — you will receive alerts even when the PWA is closed.'
                                )
                              : notifPerm === 'denied'
                                ? tr(
                                    'Imezuiwa na kivinjari/simu. Ruhusu Notifications kupitia Settings ya kifaa.',
                                    'Blocked by device/browser. Enable Notifications in device Settings.'
                                  )
                                : tr(
                                    'Washa ili upate taarifa za Web Push (FCM) papo hapo simu yako ikiwa imeweka app ya Malosha.',
                                    'Enable to get instant Web Push (FCM) alerts when Malosha is installed on your phone.'
                                  )}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {notifPerm === 'granted' && phoneAlertsOn && (
                          <button
                            type="button"
                            onClick={() => void handleSendTestAlert()}
                            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {tr('Jaribu Arifa', 'Test Alert')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleTogglePhoneAlerts()}
                          className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                            notifPerm === 'granted' && phoneAlertsOn
                              ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'bg-[#0E2640] text-white hover:bg-[#163A5F]'
                          }`}
                        >
                          {notifPerm === 'granted'
                            ? phoneAlertsOn
                              ? tr('Zimewashwa · Zima', 'Enabled · Mute')
                              : tr('Zimezimwa · Washa', 'Muted · Enable')
                            : tr('Washa Arifa za Simu', 'Enable Phone Alerts')}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Notification & Mchart Audio Toggle + Loud Preview */}
                  <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3.5 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-2.5">
                      {appSoundMuted ? (
                        <VolumeX className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
                      ) : (
                        <Volume2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                      )}
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {tr('Sauti ya Arifa (Mchat & Kengele)', 'Alert Sound (Mchat & Bell)')}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {notificationSoundSettings?.soundUrl
                            ? tr(
                                `Sauti ya jukwaa: ${notificationSoundSettings.soundName || 'Sauti Maalum'}`,
                                `Platform tone: ${notificationSoundSettings.soundName || 'Custom Tone'}`
                              )
                            : tr(
                                'Sauti ya juu ya Malosha inatumika kwenye Mchat na Kengele ya Arifa.',
                                'High-volume Malosha chime active on Mchat and Notification Bell.'
                              )}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => playIncomingMessageSound(true)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Play className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                        <span>{tr('Jaribu Sauti', 'Test Sound')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !appSoundMuted;
                          setChatSoundMuted(next);
                          setAppSoundMuted(next);
                          if (!next) playIncomingMessageSound(true);
                          onToast(
                            next
                              ? tr('Sauti ya arifa imezimwa.', 'Alert sound muted.')
                              : tr('Sauti ya arifa imewashwa.', 'Alert sound enabled.')
                          );
                        }}
                        className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                          !appSoundMuted
                            ? 'border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'bg-[#0E2640] text-white hover:bg-[#163A5F]'
                        }`}
                      >
                        {appSoundMuted
                          ? tr('Imezimwa · Washa', 'Muted · Enable')
                          : tr('Imewashwa · Zima', 'Active · Mute')}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Accordion 6B: Student Academic Progress & Issued Certificates (All Signed-In Users) */}
          {userUid && (
            <section className="overflow-hidden rounded-xl border border-amber-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.student_academic_progress)}
                onClick={() => toggleAccordion('student_academic_progress')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-amber-50/40 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#0E2640] ring-1 ring-amber-200">
                    <GraduationCap className="h-5 w-5 text-amber-700" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Maendeleo ya Masomo & Vyeti (Slide)', 'Academic Progress & Certificates')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Tazama alama zako za maswali ya Slide, Carry, na pakua vyeti vyako vya A4',
                        'View your Slide quiz scores, carries, and download issued A4 certificates'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.student_academic_progress ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.student_academic_progress && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <Suspense
                    fallback={
                      <div className="py-6 text-center text-xs font-semibold text-slate-500">
                        {tr('Inapakia maendeleo yako...', 'Loading your academic progress...')}
                      </div>
                    }
                  >
                    <StudentProgressPanel
                      currentUserId={userUid}
                      currentDisplayName={userProfile?.displayName || ''}
                      isAdmin={isAdmin}
                      onClose={() => toggleAccordion('student_academic_progress')}
                    />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Accordion 7: User's Safety Reports (Loaded lazily on expand to save Firestore reads) */}
          {userUid && !isAdmin && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.my_reports)}
                onClick={() => toggleAccordion('my_reports')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700 ring-1 ring-rose-200">
                    <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base tabular-nums">
                      {myReports.length > 0
                        ? tr(`Ripoti Zako za Usalama (${myReports.length})`, `Your Safety Reports (${myReports.length})`)
                        : tr('Ripoti Zako za Usalama', 'Your Safety Reports')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr('Fuatilia hali ya ukaguzi wa ripoti ulizotuma', 'Track review status of your submitted reports')}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.my_reports ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.my_reports && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  {myReports.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {tr(
                        'Hakuna ripoti za usalama ulizotuma hadi sasa.',
                        'You have not submitted any safety reports yet.'
                      )}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                      {myReports.map((rep) => (
                        <div
                          key={rep.id}
                          className="flex items-center justify-between gap-4 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-medium text-slate-800">
                              {getReportReasonLabel(rep.reason)}
                            </p>
                            <p className="mt-0.5 text-slate-500">
                              {rep.targetType === 'topic'
                                ? tr('Mada', 'Post')
                                : tr('Jibu', 'Comment')}{' '}
                              · {formatTime(rep.createdAt)}
                            </p>
                          </div>
                          <span
                            className={`font-medium ${
                              rep.status === 'reviewed'
                                ? 'text-emerald-800'
                                : rep.status === 'dismissed'
                                  ? 'text-slate-500'
                                  : 'text-amber-800'
                            }`}
                          >
                            {rep.status === 'reviewed'
                              ? tr('Imekaguliwa', 'Reviewed')
                              : rep.status === 'dismissed'
                                ? tr('Imepuuzwa', 'Dismissed')
                                : tr('Inasubiri Ukaguzi', 'Pending Review')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Accordion 7A-STATS (Owner): Platform Statistics & Growth Dashboard */}
          {userUid && isAdmin && (
            <section className="overflow-hidden rounded-xl border border-emerald-300 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_platform_stats)}
                onClick={() => toggleAccordion('admin_platform_stats')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300">
                    <BarChart3 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                        {tr(
                          'Takwimu za Jukwaa & Mwenendo (Mmiliki)',
                          'Platform Statistics & Growth Trends (Owner)'
                        )}
                      </h2>
                      <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-900 uppercase">
                        {tr('Siku · Wiki · Mwezi · Mwaka', 'Day · Week · Month · Year')}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Kagua kupanda au kushuka kwa watumiaji, Kijiweni, picha zote, Video, Mchat, Slide na Mpoll',
                        'Track growth or decline across users, Kijiweni, all photos, Video, Mchat, Slides & Polls'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_platform_stats ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_platform_stats && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin text-[#1D4E89]" />
                        <span>{tr('Inapakia takwimu za jukwaa...', 'Loading platform statistics...')}</span>
                      </div>
                    }
                  >
                    <OwnerStatisticsPanel />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Accordion 7A-BIZ (Owner): Business Showcase Ads Manager */}
          {userUid &&
            isAdmin &&
            onToggleHideBusinessIcon &&
            onToggleHideBusinessIconInMchart &&
            onCreateBusinessAd &&
            onUpdateBusinessAd &&
            onToggleBusinessAdActive &&
            onDeleteBusinessAd && (
              <section className="overflow-hidden rounded-xl border border-amber-300 bg-white">
                <button
                  type="button"
                  aria-expanded={Boolean(openAccordions.admin_business_ads)}
                  onClick={() => toggleAccordion('admin_business_ads')}
                  className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-amber-50/50 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 ring-1 ring-amber-300">
                      <Store className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                          {tr(
                            'Matangazo ya Biashara Kijiweni & Mchart (Mmiliki)',
                            'Business Ads Showcase — Kijiweni & Mchart (Owner)'
                          )}
                        </h2>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[10.5px] font-extrabold uppercase ${
                            hideBusinessIcon && hideBusinessIconInMchart
                              ? 'bg-amber-200 text-amber-950'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {hideBusinessIcon && hideBusinessIconInMchart
                            ? tr('Icon Zimefichwa', 'All Icons Hidden')
                            : tr(`${businessAds.length} Matangazo`, `${businessAds.length} Ads`)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {tr(
                          'Tangaza biashara nyingi (picha, video, link, maelezo), futa au ficha icon Kijiweni au Mchart',
                          'Publish multiple business ads (photo, video, link, copy), delete ads, or hide icons on Kijiweni or Mchart'
                        )}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                      openAccordions.admin_business_ads ? 'rotate-180 text-[#0E2640]' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {openAccordions.admin_business_ads && (
                  <div className="border-t border-slate-100 p-4 sm:p-5">
                    <Suspense
                      fallback={
                        <div className="flex items-center justify-center gap-2 py-6 text-xs font-semibold text-slate-500">
                          <Loader2 className="h-4 w-4 animate-spin text-[#1D4E89]" />
                          <span>{tr('Inapakia sehemu ya biashara...', 'Loading business ads studio...')}</span>
                        </div>
                      }
                    >
                      <OwnerBusinessAdsManager
                        ads={businessAds}
                        hideBusinessIcon={hideBusinessIcon}
                        hideBusinessIconInMchart={hideBusinessIconInMchart}
                        onToggleHideBusinessIcon={onToggleHideBusinessIcon}
                        onToggleHideBusinessIconInMchart={onToggleHideBusinessIconInMchart}
                        onSetAllBusinessIconsHidden={onSetAllBusinessIconsHidden}
                        onCreateAd={onCreateBusinessAd}
                        onUpdateAd={onUpdateBusinessAd}
                        onToggleAdActive={onToggleBusinessAdActive}
                        onDeleteAd={onDeleteBusinessAd}
                        onToast={onToast}
                      />
                    </Suspense>
                  </div>
                )}
              </section>
            )}

          {/* Accordion 7A-KIJ (Owner): Kijiweni Appearance Studio */}
          {userUid && isAdmin && onSaveKijiweniAppearance && onResetKijiweniAppearance && (
            <section className="overflow-hidden rounded-xl border border-sky-300 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_kijiweni_studio)}
                onClick={() => toggleAccordion('admin_kijiweni_studio')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-sky-50/60 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-[#1D4E89] ring-1 ring-sky-300">
                    <LayoutTemplate className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                        {tr(
                          'Studio ya Muonekano wa Kijiweni (Mmiliki)',
                          'Kijiweni Appearance Studio (Owner)'
                        )}
                      </h2>
                      <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10.5px] font-extrabold text-[#163A5F] uppercase">
                        {kijiweniAppearance?.fullScreenFeed
                          ? tr('Full Screen', 'Fullscreen')
                          : kijiweniAppearance?.moveMobileNavUnderHeader
                            ? tr('Icons Juu', 'Top Nav')
                            : tr('Kisasa', 'Modern')}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Hamisha button icons chini ya header, weka Kijiweni full screen, na moderate size ya post & picha za watumiaji wote',
                        'Move nav icons under header, enable Mchat-style full screen, and customize Kijiweni post & photo sizes globally'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_kijiweni_studio ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_kijiweni_studio && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <Suspense
                    fallback={
                      <div className="flex items-center justify-center gap-2 py-6 text-xs font-semibold text-slate-500">
                        <Loader2 className="h-4 w-4 animate-spin text-[#1D4E89]" />
                        <span>{tr('Inapakia Studio ya Kijiweni...', 'Loading Kijiweni studio...')}</span>
                      </div>
                    }
                  >
                    <KijiweniAppearanceStudio
                      currentSettings={kijiweniAppearance || DEFAULT_KIJIWENI_APPEARANCE}
                      onSaveSettings={onSaveKijiweniAppearance}
                      onResetSettings={onResetKijiweniAppearance}
                      onToast={onToast}
                    />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Accordion 7A-0 (Owner): Global Notification Sound (Mchart & Notification Bell) */}
          {userUid && isAdmin && onUpdateNotificationSound && (
            <section className="overflow-hidden rounded-xl border border-indigo-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_notification_sound)}
                onClick={() => toggleAccordion('admin_notification_sound')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-indigo-50/40 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-[#1D4E89] ring-1 ring-indigo-200">
                    <Music className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                        {tr(
                          'Sauti ya Arifa za Jukwaa (Mchat & Kengele · Mmiliki)',
                          'Global Notification Sound (Mchat & Bell · Owner)'
                        )}
                      </h2>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10.5px] font-extrabold uppercase ${
                          notificationSoundSettings?.soundUrl
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-sky-100 text-[#163A5F]'
                        }`}
                      >
                        {notificationSoundSettings?.soundUrl
                          ? tr('Sauti Maalum (DB)', 'Custom DB Sound')
                          : tr('Sauti ya Juu Chaguomsingi', 'Default Loud Chime')}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Weka sauti yako kutoka kwenye kifaa ihifadhiwe kwenye database na itumike Mchat & Kengele ya Arifa',
                        'Upload custom audio saved to database and played across Mchat & Notification Bell'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_notification_sound ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_notification_sound && (
                <div className="space-y-4 border-t border-slate-100 p-4 sm:p-5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs leading-relaxed text-slate-700">
                    <p>
                      {tr(
                        'Sauti utakayochagua hapa itahifadhiwa moja kwa moja kwenye hifadhidata (database) na kusikika kwa sauti kubwa kwenye Mchat (group, private chat, slide) pamoja na Icon ya Arifa (Kenye kengele) kwa watumiaji wote.',
                        'The audio selected here is saved directly in the database and plays loudly across Mchat and the Notification Bell for all members.'
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                        {tr('Sauti Inayotumika Sasa', 'Currently Active Sound')}
                      </p>
                      <p className="mt-0.5 truncate text-sm font-extrabold text-[#0E2640]">
                        {notificationSoundSettings?.soundUrl
                          ? notificationSoundSettings.soundName || tr('Sauti Maalum ya Mmiliki', 'Owner Custom Sound')
                          : tr('Malosha Loud Chime (Sauti Kubwa ya Juu)', 'Malosha Loud Chime (Default)')}
                      </p>
                      {notificationSoundSettings?.soundUrl && notificationSoundSettings.durationSec > 0 && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {tr('Muda:', 'Duration:')} {notificationSoundSettings.durationSec}s
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => playIncomingMessageSound(true)}
                      className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#1D4E89] bg-sky-50 px-4 py-2 text-xs font-bold text-[#163A5F] transition-colors hover:bg-sky-100"
                    >
                      <Volume2 className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                      <span>{tr('Sikiliza / Jaribu Sauti', 'Preview Sound')}</span>
                    </button>
                  </div>

                  <input
                    ref={soundFileInputRef}
                    type="file"
                    accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg,.webm,.flac"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (file.size > 10 * 1024 * 1024) {
                        onToast(
                          tr(
                            'Faili la sauti ni kubwa sana. Chagua sauti fupi isiyozidi MB 10.',
                            'Audio file is too large. Choose a notification tone under 10 MB.'
                          ),
                          'error'
                        );
                        return;
                      }
                      setSoundSaving(true);
                      setSoundUploadProgress(5);
                      try {
                        const uploaded = await uploadAudioToCloudinary(file, (pct) =>
                          setSoundUploadProgress(pct)
                        );
                        await onUpdateNotificationSound({
                          soundUrl: uploaded.secureUrl,
                          soundName: file.name.slice(0, 140),
                          durationSec: uploaded.durationSec,
                        });
                        window.setTimeout(() => playIncomingMessageSound(true), 180);
                      } catch (err) {
                        onToast(
                          err instanceof Error
                            ? err.message
                            : tr('Imeshindwa kupakia na kuhifadhi sauti.', 'Failed to upload and save sound.'),
                          'error'
                        );
                      } finally {
                        setSoundSaving(false);
                        setSoundUploadProgress(0);
                      }
                    }}
                  />

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={soundSaving}
                      onClick={() => soundFileInputRef.current?.click()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0E2640] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#163A5F] disabled:opacity-60 sm:text-sm"
                    >
                      {soundSaving ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Upload className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      )}
                      <span>
                        {soundSaving
                          ? tr(`Inapakia (${soundUploadProgress}%)...`, `Uploading (${soundUploadProgress}%)...`)
                          : tr('Pakia Sauti Yako (.mp3, .m4a, .wav)', 'Upload Custom Sound (.mp3, .m4a, .wav)')}
                      </span>
                    </button>

                    {notificationSoundSettings?.soundUrl && (
                      <button
                        type="button"
                        disabled={soundSaving}
                        onClick={async () => {
                          setSoundSaving(true);
                          try {
                            await onUpdateNotificationSound({
                              soundUrl: '',
                              soundName: '',
                              durationSec: 0,
                            });
                            window.setTimeout(() => playIncomingMessageSound(true), 150);
                          } catch (err) {
                            onToast(
                              err instanceof Error
                                ? err.message
                                : tr('Imeshindwa kurejesha sauti ya kawaida.', 'Failed to reset sound.'),
                              'error'
                            );
                          } finally {
                            setSoundSaving(false);
                          }
                        }}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        <span>{tr('Rejesha Sauti ya Kawaida', 'Reset to Default Sound')}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Accordion 7A (Owner): Global Platform Lock & Email Recovery */}
          {userUid && isAdmin && onLockPlatform && onUnlockPlatform && (
            <section
              className={`overflow-hidden rounded-xl border bg-white ${
                platformLock?.isLocked ? 'border-red-300 ring-1 ring-red-200' : 'border-rose-200'
              }`}
            >
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_platform_lock)}
                onClick={() => toggleAccordion('admin_platform_lock')}
                className={`flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors sm:px-5 ${
                  platformLock?.isLocked ? 'bg-red-50/70 hover:bg-red-50' : 'hover:bg-rose-50/40'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ${
                      platformLock?.isLocked
                        ? 'bg-red-600 text-white ring-red-700'
                        : 'bg-rose-50 text-rose-700 ring-rose-200'
                    }`}
                  >
                    {platformLock?.isLocked ? (
                      <Lock className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                        {tr('Funga Jukwaa Lote (Mmiliki Pekee)', 'Global Platform Lock (Owner Only)')}
                      </h2>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10.5px] font-extrabold uppercase ${
                          platformLock?.isLocked
                            ? 'bg-red-600 text-white'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {platformLock?.isLocked
                          ? tr('Jukwaa Limefungwa', 'Platform Locked')
                          : tr('Jukwaa Liko Wazi', 'Platform Active')}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        `Funga jukwaa lote na utumiwe ujumbe wa kufungua kwenda ${ADMIN_EMAIL}`,
                        `Lock entire platform with reason & send unlock link to ${ADMIN_EMAIL}`
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_platform_lock ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_platform_lock && (
                <div className="space-y-4 border-t border-slate-100 p-4 sm:p-5">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs leading-relaxed text-slate-700">
                    <p>
                      {tr(
                        'Ukifunga jukwaa lote, hakuna mtu yeyote (isipokuwa wewe mmiliki) atakayeweza kusoma au kutumia kipengele chochote cha Malosha Forums. Utaandika sababu itakayoonekana kwa watumiaji wote, kisha ujumbe wenye kiungo cha kufungua utatumwa kwenda:',
                        'When locked, no one except you (the owner) can access any part of Malosha Forums. Visitors will see your reason, and an unlock link will be sent to:'
                      )}{' '}
                      <strong className="font-mono text-[#0E2640]">{ADMIN_EMAIL}</strong>
                    </p>
                  </div>

                  {platformLock?.isLocked ? (
                    <div className="space-y-4 rounded-xl border border-red-200 bg-red-50/60 p-4">
                      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                        <div className="space-y-1">
                          <p className="text-xs font-extrabold tracking-wide text-red-800 uppercase">
                            {tr('Sababu Iliyowekwa Kwa Watumiaji', 'Active Lock Reason Shown to Users')}
                          </p>
                          <p className="text-sm font-semibold whitespace-pre-wrap text-slate-900">
                            {platformLock.reason}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {tr('Lilifungwa:', 'Locked:')}{' '}
                            {formatFullDate(platformLock.lockedAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={platformLockBusy}
                          onClick={async () => {
                            setPlatformLockBusy(true);
                            try {
                              await onUnlockPlatform();
                              setPlatformLockEmailResult(null);
                              setPlatformLockReasonDraft('');
                            } catch (err) {
                              onToast(
                                err instanceof Error
                                  ? err.message
                                  : tr('Imeshindwa kufungua jukwaa.', 'Failed to unlock platform.'),
                                'error'
                              );
                            } finally {
                              setPlatformLockBusy(false);
                            }
                          }}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-800 disabled:opacity-60 sm:text-sm"
                        >
                          {platformLockBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Unlock className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>
                            {platformLockBusy
                              ? tr('Inafungua...', 'Unlocking...')
                              : tr('Fungua Jukwaa Lote Sasa', 'Unlock Entire Platform Now')}
                          </span>
                        </button>
                      </div>

                      {platformLockEmailResult && (
                        <div
                          className={`rounded-xl border p-3.5 text-xs ${
                            platformLockEmailResult.sent
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                              : 'border-amber-200 bg-amber-50 text-amber-950'
                          }`}
                        >
                          {platformLockEmailResult.sent ? (
                            <div className="flex items-start gap-2.5">
                              <CheckCircle2
                                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                                aria-hidden="true"
                              />
                              <div>
                                <p className="font-bold">
                                  {tr(
                                    `Email ya kufungua jukwaa imetumwa kwenda ${platformLockEmailResult.recipient}!`,
                                    `Unlock email sent to ${platformLockEmailResult.recipient}!`
                                  )}
                                </p>
                                <p className="mt-0.5 text-[11px] opacity-85">
                                  {tr(
                                    'Ukibofya kiungo ndani ya email yako, jukwaa litafunguka na kuendelea kufanya kazi.',
                                    'Clicking the link in your email will unlock and restore the platform.'
                                  )}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              <div className="flex items-start gap-2">
                                <Mail
                                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
                                  aria-hidden="true"
                                />
                                <div>
                                  <p className="font-bold">
                                    {tr(
                                      'Jukwaa limefungwa! Tuma/Hifadhi ujumbe wa kufungua kwenye email yako:',
                                      'Platform locked! Send/save the unlock link to your email:'
                                    )}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-amber-900">
                                    {platformLockEmailResult.configured
                                      ? tr(
                                          `Utumaji otomatiki ulipata hitilafu (${platformLockEmailResult.errorDetail || 'SMTP'}). Tumia kitufe hapa chini kutuma kwenda ${platformLockEmailResult.recipient}.`,
                                          `Automatic dispatch failed (${platformLockEmailResult.errorDetail || 'SMTP'}). Use the button below to email ${platformLockEmailResult.recipient}.`
                                        )
                                      : tr(
                                          `Ili mfumo utume email kiotomatiki bila kubofya, weka RESEND_API_KEY au GMAIL_USER & GMAIL_APP_PASSWORD kwenye .env. Kwa sasa tumia kitufe hapa chini kutuma kwenda ${platformLockEmailResult.recipient}.`,
                                          `To auto-send emails without clicking, set RESEND_API_KEY or GMAIL_USER & GMAIL_APP_PASSWORD in .env. Meanwhile click below to send directly to ${platformLockEmailResult.recipient}.`
                                        )}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <a
                                  href={platformLockEmailResult.mailtoUrl}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0E2640] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#163A5F]"
                                >
                                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>
                                    {tr(
                                      `Tuma Email kwenda ${platformLockEmailResult.recipient}`,
                                      `Send Email to ${platformLockEmailResult.recipient}`
                                    )}
                                  </span>
                                  <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                                </a>

                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(
                                        platformLockEmailResult.unlockUrl
                                      );
                                      setCopiedUnlockUrl(true);
                                      onToast(
                                        tr(
                                          'Kiungo cha kufungua jukwaa kimenakiliwa!',
                                          'Platform unlock link copied!'
                                        )
                                      );
                                      window.setTimeout(() => setCopiedUnlockUrl(false), 2500);
                                    } catch {
                                      onToast(
                                        tr('Imeshindwa kunakili kiungo.', 'Failed to copy link.'),
                                        'error'
                                      );
                                    }
                                  }}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
                                >
                                  {copiedUnlockUrl ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                                  ) : (
                                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span>
                                    {copiedUnlockUrl
                                      ? tr('Imenakiliwa', 'Copied')
                                      : tr('Nakili Kiungo cha Kufungua', 'Copy Unlock Link')}
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const clean = platformLockReasonDraft.trim();
                        if (!clean) {
                          onToast(
                            tr(
                              'Tafadhali andika sababu ya kufunga jukwaa lote.',
                              'Please enter a reason for locking the entire platform.'
                            ),
                            'error'
                          );
                          return;
                        }
                        setPlatformLockBusy(true);
                        try {
                          const res = await onLockPlatform(clean);
                          setPlatformLockEmailResult(res);
                        } catch (err) {
                          onToast(
                            err instanceof Error
                              ? err.message
                              : tr('Imeshindwa kufunga jukwaa.', 'Failed to lock platform.'),
                            'error'
                          );
                        } finally {
                          setPlatformLockBusy(false);
                        }
                      }}
                      className="space-y-3"
                    >
                      <div>
                        <label
                          htmlFor="platform-lock-reason-input"
                          className="block text-xs font-bold text-slate-800"
                        >
                          {tr(
                            'Sababu ya Kufunga Jukwaa Lote (Itaonekana kwa watumiaji wote)',
                            'Reason for Locking Entire Platform (Visible to all users)'
                          )}
                        </label>
                        <textarea
                          id="platform-lock-reason-input"
                          rows={3}
                          required
                          maxLength={1000}
                          disabled={platformLockBusy}
                          value={platformLockReasonDraft}
                          onChange={(e) => setPlatformLockReasonDraft(e.target.value)}
                          placeholder={tr(
                            'Mfano: Mfumo upo kwenye matengenezo makubwa ya kiusalama na maboresho. Tutarejea hewani hivi punde.',
                            'Example: Platform is undergoing scheduled maintenance and security upgrades. We will be back soon.'
                          )}
                          className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-red-600 focus:outline-none disabled:bg-slate-100"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                          <Mail className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                          <span>
                            {tr(
                              `Kiungo cha kufungua kitatumwa kwa ${ADMIN_EMAIL}`,
                              `Unlock link will be sent to ${ADMIN_EMAIL}`
                            )}
                          </span>
                        </span>
                        <button
                          type="submit"
                          disabled={platformLockBusy || !platformLockReasonDraft.trim()}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                        >
                          {platformLockBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Lock className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>
                            {platformLockBusy
                              ? tr('Inafunga Jukwaa & Kutuma Email...', 'Locking & Sending Email...')
                              : tr('Funga Jukwaa Lote & Tuma Email', 'Lock Entire Platform & Send Email')}
                          </span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Accordion 7B (Owner): A4 Institutional Training Certificate Studio */}
          {userUid && isAdmin && (
            <section className="overflow-hidden rounded-xl border border-amber-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_training_certificates)}
                onClick={() => toggleAccordion('admin_training_certificates')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-amber-50/40 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-[#B48224] ring-1 ring-amber-200">
                    <Award className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr(
                        'Tengeneza Cheti cha Mafunzo (A4 · Mmiliki)',
                        'A4 Training Certificate Studio (Owner)'
                      )}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Tengeneza vyeti vya kiofisi vya A4 vyenye watermark, pakua PDF au picha (PNG)',
                        'Issue institutional A4 certificates with watermarks, download PDF or PNG'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_training_certificates ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_training_certificates && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <Suspense
                    fallback={
                      <div className="py-6 text-center text-xs font-semibold text-slate-500">
                        {tr('Inapakia studio ya vyeti...', 'Loading certificate studio...')}
                      </div>
                    }
                  >
                    <TrainingCertificateStudio
                      ownerUid={userUid}
                      ownerDisplayName={userProfile?.displayName}
                      onToast={onToast}
                    />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Accordion 8 (Owner): Anti-Fake Member ID Checker */}
          {userUid && isAdmin && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_id_verifier)}
                onClick={() => toggleAccordion('admin_id_verifier')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#0E2640] ring-1 ring-sky-200">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Hakiki Kitambulisho cha Mwanachama (Mmiliki)', 'Verify Member ID Card (Owner)')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Kagua namba ya kitambulisho na serial kuzuia vitambulisho bandia',
                        'Verify card numbers and security serials against registry'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_id_verifier ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_id_verifier && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <MemberIdVerifier />
                </div>
              )}
            </section>
          )}

          {/* Accordion 8B (Owner & Assistant): M-Ai Member Access Lock & Requests */}
          {userUid && isOwnerOrAssistant && (
            <section className="overflow-hidden rounded-xl border border-[#008069]/30 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_ai_access)}
                onClick={() => toggleAccordion('admin_ai_access')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/40 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#008069] ring-1 ring-emerald-200">
                    <Bot className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                        {tr('Udhibiti wa M-Ai Kwa Wanachama (Mmiliki & Msaidizi)', 'M-Ai Member Access Control (Owner & Assistant)')}
                      </h2>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          aiAccessSettings?.lockForOthers !== false
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {aiAccessSettings?.lockForOthers !== false
                          ? tr('IMEFUNGWA', 'LOCKED')
                          : tr('WAZI', 'OPEN')}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Funga M-Ai kwa watumiaji wengine, ruhusu kwa jina la mwanachama, na jibu maombi ya ruhusa',
                        'Lock M-Ai for others, enable access by member name, and approve access requests'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_ai_access ? 'rotate-180 text-[#008069]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_ai_access && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <Suspense
                    fallback={
                      <div className="py-6 text-center text-xs font-semibold text-slate-500">
                        {tr('Inapakia udhibiti wa M-Ai...', 'Loading M-Ai access control...')}
                      </div>
                    }
                  >
                    <AiAccessManagerPanel
                      actorUid={userUid}
                      aiAccessSettings={
                        aiAccessSettings || {
                          lockForOthers: true,
                          allowedUids: [],
                          updatedBy: 'system',
                          updatedAt: null,
                        }
                      }
                      onToast={onToast}
                    />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Accordion 8C (Owner & Assistant): Kujifunza AI (Global Knowledge Base) */}
          {userUid && isOwnerOrAssistant && (
            <section className="overflow-hidden rounded-xl border border-emerald-300/60 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_ai_knowledge)}
                onClick={() => toggleAccordion('admin_ai_knowledge')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/40 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                    <BookOpen className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr(
                        'Kujifunza AI — Maarifa ya M-Ai',
                        'Train M-Ai — Global Knowledge Base'
                      )}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Ongeza ukweli, FAQ na maelekezo — M-Ai itayatumia kujibu popote pale',
                        'Add facts, FAQs and guidelines — M-Ai uses them anywhere users ask'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_ai_knowledge ? 'rotate-180 text-emerald-700' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_ai_knowledge && (
                <div className="border-t border-slate-100 p-3 sm:p-4">
                  <Suspense
                    fallback={
                      <div className="py-6 text-center text-xs font-semibold text-slate-500">
                        {tr('Inapakia Kujifunza AI...', 'Loading AI Knowledge Trainer...')}
                      </div>
                    }
                  >
                    <AiKnowledgeTrainerPanel
                      authorUid={userUid}
                      authorName={userProfile?.displayName || 'Msimamizi'}
                    />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Accordion 8D (Owner & Assistant): Utafiti wa AI (Multi-Agent Scholarly Research Studio) */}
          {userUid && isOwnerOrAssistant && auth.currentUser && (
            <section className="overflow-hidden rounded-xl border border-teal-300/60 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_ai_research)}
                onClick={() => toggleAccordion('admin_ai_research')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-teal-50/40 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-800 ring-1 ring-teal-200">
                    <BarChart3 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr(
                        'Utafiti wa AI — Ripoti, Michoro 12+ & PDF',
                        'AI Research Studio — Reports, 12+ Charts & PDF'
                      )}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Panga muda wa utafiti, mawakala 6, maktaba ya PDF na link za kushare tafiti pekee',
                        'Schedule multi-agent research, save PDF reports, and share read-only links'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_ai_research ? 'rotate-180 text-teal-700' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_ai_research && (
                <div className="border-t border-slate-100 p-3 sm:p-4">
                  <Suspense
                    fallback={
                      <div className="py-6 text-center text-xs font-semibold text-slate-500">
                        {tr('Inapakia Studio ya Utafiti...', 'Loading AI Research Studio...')}
                      </div>
                    }
                  >
                    <AiResearchStudioPanel
                      user={auth.currentUser}
                      authorName={userProfile?.displayName || 'Msimamizi'}
                    />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Accordion 9 (Owner): Member Moderation & Platform Controls */}
          {userUid && isAdmin && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_moderation)}
                onClick={() => toggleAccordion('admin_moderation')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200">
                    <Users className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr('Usimamizi wa Wanachama & Ripoti (Mmiliki)', 'Member Management & Reports (Owner)')}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Toa beji za uthibitisho, funga/fungua akaunti, na kagua ripoti',
                        'Grant verification badges, manage accounts, and review reports'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_moderation ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_moderation && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <Suspense
                    fallback={
                      <div className="py-8 text-center text-xs font-semibold text-slate-500">
                        {tr('Inapakia usimamizi...', 'Loading moderation...')}
                      </div>
                    }
                  >
                    <ModerationView
                      embedded
                      reports={myReports}
                      currentUserUid={userUid}
                      onUpdateStatus={onUpdateReportStatus}
                      onOpenTopic={onOpenTopic}
                      onOpenVideo={onOpenVideo}
                      onToast={onToast}
                      ownerAllowedModules={ownerAllowedModules || DEFAULT_OWNER_ALLOWED_MODULES}
                      onUpdateOwnerAllowedModules={onUpdateOwnerAllowedModules}
                      hideVideoTabForUsers={hideVideoTabForUsers}
                      onToggleHideVideoTab={onToggleHideVideoTab}
                      hideMpollTabForUsers={hideMpollTabForUsers}
                      onToggleHideMpollTab={onToggleHideMpollTab}
                      hideGoogleSignInForUsers={hideGoogleSignInForUsers}
                      onToggleHideGoogleSignIn={onToggleHideGoogleSignIn}
                      retentionSettings={retentionSettings}
                      retentionProgress={retentionProgress}
                      onUpdateRetentionSettings={onUpdateRetentionSettings}
                      onRunRetentionNow={onRunRetentionNow}
                      aiAutopilotSettings={aiAutopilotSettings}
                      aiAutopilotRunningBoard={aiAutopilotRunningBoard}
                      onUpdateAiAutopilotSettings={onUpdateAiAutopilotSettings}
                      onRunAiAutopublishNow={onRunAiAutopublishNow}
                      signupLastSeenMs={signupLastSeenMs}
                      openPayoutsSignal={openPayoutsSignal}
                    />
                  </Suspense>
                </div>
              )}
            </section>
          )}

          {/* Accordion 10: Verification Badge Tiers Legend */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              aria-expanded={Boolean(openAccordions.badges_legend)}
              onClick={() => toggleAccordion('badges_legend')}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 ring-1 ring-amber-200">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                    {tr('Alama (Beji) za Uthibitisho wa Akaunti', 'Account Verification Badges')}
                  </h2>
                  <p className="truncate text-xs text-slate-500">
                    {tr(
                      'Daraja 13 za rangi na madini (Black, White, Kijivu, Gold, Silver, Copper na zaidi)',
                      '13 official badge tiers (Black, White, Gray, Gold, Silver, Copper, and role colors)'
                    )}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                  openAccordions.badges_legend ? 'rotate-180 text-[#0E2640]' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {openAccordions.badges_legend && (
              <div className="border-t border-slate-100 p-4 sm:p-5">
                <p className="text-xs leading-relaxed text-slate-600">
                  {tr(
                    'Ili kuongeza uaminifu na kuwatambua wanachama wa madaraja yote (Black, White, Kijivu, Gold, Silver, Copper na taasisi), Malosha Forums linatumia rangi 13 rasmi za uthibitisho:',
                    'To recognize community trust and creator tiers (including Black, White, Gray, Gold, Silver, Copper, and official roles), Malosha Forums supports 13 verification badge tiers:'
                  )}
                </p>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {BADGE_LEGEND_ORDER.map((tier) => {
                    const meta = VERIFICATION_BADGE_META[tier];
                    return (
                      <div
                        key={tier}
                        className={`flex items-start gap-3 rounded-lg border p-3.5 ${meta.borderClass} ${meta.softBgClass}`}
                      >
                        <div className="shrink-0 pt-0.5">
                          <VerificationBadge badge={tier} size="md" />
                        </div>
                        <div className="min-w-0">
                          <p className={`text-xs font-bold ${meta.textClass}`}>
                            {getBadgeLabel(tier)}
                          </p>
                          <p className="mt-0.5 text-xs leading-snug text-slate-700">
                            {getBadgeDescription(tier)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* Accordion 11: Safety Pillars & 13 Social Media Community Rules */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <button
              type="button"
              aria-expanded={Boolean(openAccordions.safety_rules)}
              onClick={() => toggleAccordion('safety_rules')}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-slate-50 sm:px-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#1D4E89] ring-1 ring-slate-200">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                    {tr('Usalama wa Akaunti & Sheria 13 za Jukwaa', 'Account Safety & 13 Platform Rules')}
                  </h2>
                  <p className="truncate text-xs text-slate-500">
                    {tr(
                      'Sheria 13 rasmi za mitandao ya kijamii na ulinzi wa akaunti yako',
                      '13 official social media safety rules & enforcement notice policy'
                    )}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                  openAccordions.safety_rules ? 'rotate-180 text-[#0E2640]' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {openAccordions.safety_rules && (
              <div className="space-y-5 border-t border-slate-100 p-4 sm:p-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <UserCheck className="h-5 w-5 text-[#1D4E89]" aria-hidden="true" />
                    <h3 className="mt-2.5 font-display text-base font-semibold text-slate-900">
                      {tr('1. Akaunti Zilizothibitishwa', '1. Verified Accounts')}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {tr(
                        'Kila chapisho na jibu huthibitishwa na akaunti halali (Google au Barua Pepe) ili kuzuia akaunti bandia na ujumbe wa taka.',
                        'Every post and reply is backed by valid account authentication (Google or Email) to deter fake accounts and spam.'
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <Lock className="h-5 w-5 text-[#1D4E89]" aria-hidden="true" />
                    <h3 className="mt-2.5 font-display text-base font-semibold text-slate-900">
                      {tr('2. Faragha ya Taarifa Binafsi', '2. Personal Privacy')}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {tr(
                        'Barua pepe na namba yako ya simu huhifadhiwa kwenye mkusanyiko maalum wa siri unaoweza kusomwa na wewe pekee.',
                        'Your email address and phone number are stored in a private collection accessible only to you.'
                      )}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <ShieldCheck className="h-5 w-5 text-[#1D4E89]" aria-hidden="true" />
                    <h3 className="mt-2.5 font-display text-base font-semibold text-slate-900">
                      {tr('3. Udhibiti & Arifa za Sheria', '3. Rule Enforcement & Alerts')}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {tr(
                        'Akaunti ikifungwa au video ikifungiwa kwa kukiuka mojawapo ya sheria hizi 13, mhusika hupokea ujumbe rasmi ukibainisha sheria aliyovunja.',
                        'Whenever an account is suspended or a video is blocked, the owner receives a clear in-account notice citing the exact rule broken.'
                      )}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {tr(
                        'Sheria 13 Zinazoongoza Mitandao ya Kijamii (Malosha Forums)',
                        '13 Standard Social Media Rules (Malosha Forums)'
                      )}
                    </h3>
                    <span className="rounded-md bg-[#0E2640] px-2 py-0.5 text-[11px] font-bold text-white">
                      {tr('Kanuni 13 Rasmi', '13 Official Rules')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {tr(
                      'Zingatia kanuni hizi ili kulinda akaunti yako na kubaki kwenye vigezo vya kulipwa. Ukiuka wowote hufungia video au kufunga akaunti kwa kutaja namba ya kanuni:',
                      'Follow these 13 community standards to protect your account and payout eligibility:'
                    )}
                  </p>

                  <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                    {COMMUNITY_SAFETY_RULES.map((rule) => (
                      <div
                        key={rule.number}
                        className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0E2640] font-mono text-xs font-extrabold text-white">
                          {rule.number}
                        </span>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-slate-900 sm:text-[13px]">
                            {tr(rule.titleSw, rule.titleEn)}
                          </h4>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                            {tr(rule.summarySw, rule.summaryEn)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Accordion 12 (Owner): Private Personal Photo Vault (Bottom of Profile below 13 Rules) */}
          {userUid && isAdmin && (
            <section className="overflow-hidden rounded-xl border border-emerald-200 bg-white">
              <button
                type="button"
                aria-expanded={Boolean(openAccordions.admin_private_photos)}
                onClick={() => toggleAccordion('admin_private_photos')}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-emerald-50/40 sm:px-5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                    <Images className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-sm font-bold text-slate-900 sm:text-base">
                      {tr(
                        'Kabati la Picha Binafsi (Mmiliki Pekee)',
                        'Owner Private Photo Vault (Owner Only)'
                      )}
                    </h2>
                    <p className="truncate text-xs text-slate-500">
                      {tr(
                        'Mafile ya siri (PIN), 0 MB cache, mpangilio wa Google Photos & upakiaji wenye asilimia unaoendelea simu ikizima',
                        'Locked secret folders, 0 MB cache, Google Photos grid & resumable upload queue'
                      )}
                    </p>
                  </div>
                </div>
                <ChevronDown
                  className={`h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 ${
                    openAccordions.admin_private_photos ? 'rotate-180 text-[#0E2640]' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {openAccordions.admin_private_photos && (
                <div className="border-t border-slate-100 p-4 sm:p-5">
                  <OwnerPrivatePhotoVault
                    ownerUid={userUid}
                    onToast={onToast}
                  />
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
};

