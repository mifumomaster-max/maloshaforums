import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Ban,
  Banknote,
  CheckCircle2,
  Circle,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  History,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquarePlus,
  ShieldCheck,
  Sparkles,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
  Video as VideoIcon,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { useLanguage } from '../context/LanguageContext';
import {
  checkIsFollowingUser,
  fetchMemberPublicProfile,
  toggleFollowUser,
  updateUserAccountStatus,
  updateUserProfileDetailsVisibility,
} from '../services/forumService';
import {
  AuthPromptReason,
  MONETIZATION_PAYOUT_RATES,
  MONETIZATION_REQUIREMENTS,
  Topic,
  UserProfile,
  VideoPost,
  computeAuthorMetrics,
  formatMemberCode,
  normalizeBoardCategory,
} from '../types';
import { Avatar, OnlineStatusPill } from './Avatar';
import { StudioAccordion } from './StudioUiPrimitives';
import { VerificationBadge } from './VerificationBadge';
import {
  isFollowingNewsSource,
  isNewsSourceVirtualUid,
  normalizeNewsSourceKey,
  setFollowingMemberUid,
  subscribeKijiweniPrefsChange,
  toggleFollowedNewsSource,
} from '../utils/kijiweniNewsPrefs';

interface MemberProfileModalProps {
  memberUid: string | null;
  fallbackName?: string;
  fallbackPhoto?: string;
  currentUser: User | null;
  currentUserDisplayName: string;
  currentUserPhoto: string;
  topics: Topic[];
  videos?: VideoPost[];
  isAdmin?: boolean;
  isSuspended?: boolean;
  onClose: () => void;
  onSignIn: (reason?: AuthPromptReason) => void;
  onStartPrivateChat?: (target: {
    uid: string;
    displayName: string;
    photoURL?: string;
  }) => Promise<void> | void;
  onOpenTopic?: (topicId: string) => void;
  onFilterOnlyMyPosts?: () => void;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

export const MemberProfileModal: React.FC<MemberProfileModalProps> = ({
  memberUid,
  fallbackName = 'Mwanachama',
  fallbackPhoto = '',
  currentUser,
  currentUserDisplayName,
  currentUserPhoto,
  topics,
  videos = [],
  isAdmin = false,
  isSuspended = false,
  onClose,
  onSignIn,
  onStartPrivateChat,
  onOpenTopic,
  onFilterOnlyMyPosts,
  onToast,
}) => {
  const { tr, formatTime, getBoardLabel, getBadgeLabel } = useLanguage();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [startingChat, setStartingChat] = useState(false);
  const [followersDelta, setFollowersDelta] = useState(0);
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState<'overview' | 'posts'>('overview');
  const [postBoardFilter, setPostBoardFilter] = useState<'all' | 'Kijiweni' | 'Fursa' | 'Makala'>('all');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const [banBusy, setBanBusy] = useState(false);
  const [banPromptOpen, setBanPromptOpen] = useState(false);
  const [banReasonDraft, setBanReasonDraft] = useState('');

  const isNewsSourceProfile = isNewsSourceVirtualUid(memberUid);

  useEffect(() => {
    setActiveModalTab('overview');
    setPostBoardFilter('all');
    setOpenSections({});
    setBanPromptOpen(false);
    setBanReasonDraft('');
    if (!memberUid) {
      setProfile(null);
      setFollowing(false);
      setFollowersDelta(0);
      return;
    }

    if (isNewsSourceProfile) {
      setProfile(null);
      setFollowersDelta(0);
      setFollowing(isFollowingNewsSource(currentUser?.uid, fallbackName));
      setLoading(false);
      return subscribeKijiweniPrefsChange(() => {
        setFollowing(isFollowingNewsSource(currentUser?.uid, fallbackName));
      });
    }

    let cancelled = false;
    setLoading(true);
    setFollowersDelta(0);

    void Promise.all([
      fetchMemberPublicProfile(memberUid),
      currentUser && currentUser.uid !== memberUid
        ? checkIsFollowingUser(memberUid, currentUser.uid)
        : Promise.resolve(false),
    ]).then(([loadedProfile, isFollowing]) => {
      if (cancelled) return;
      setProfile(loadedProfile);
      setFollowing(isFollowing);
      if (currentUser?.uid) {
        setFollowingMemberUid(currentUser.uid, memberUid, isFollowing);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [memberUid, currentUser, isNewsSourceProfile, fallbackName]);

  const isSelf = currentUser?.uid === memberUid;
  const effectiveName = profile?.displayName || fallbackName || 'Mwanachama';
  const effectivePhoto = profile?.photoURL || fallbackPhoto || '';
  const effectiveBadge =
    isNewsSourceProfile && (!profile?.verificationBadge || profile.verificationBadge === 'none')
      ? 'organization'
      : profile?.verificationBadge || 'none';
  const isDetailsPublic = Boolean(profile?.profileDetailsPublic);
  const canViewDetails = isSelf || isAdmin || isDetailsPublic;
  const effectiveFollowersCount = Math.max(
    0,
    (profile?.followersCount || 0) + followersDelta
  );

  const metrics = useMemo(
    () =>
      memberUid
        ? computeAuthorMetrics(topics, memberUid, effectiveFollowersCount, videos, 0, {
            repliesGivenCount: profile?.repliesCount || 0,
            accountCreatedAt: profile?.createdAt || null,
            verificationBadge: profile?.verificationBadge || 'none',
            accountStatus: profile?.accountStatus || 'active',
            hasProfilePhoto: Boolean(effectivePhoto),
            bioLength: (profile?.bio || '').trim().length,
          })
        : computeAuthorMetrics([], '', 0, [], 0),
    [topics, videos, memberUid, effectiveFollowersCount, profile, effectivePhoto]
  );

  const isRestrictedSuspended = Boolean(isSuspended && !isAdmin);

  const allMemberPosts = useMemo(() => {
    if (!memberUid) return [];
    const targetSourceKey = isNewsSourceProfile ? normalizeNewsSourceKey(effectiveName) : '';
    return topics
      .filter((t) => {
        if (t.status === 'archived') return false;
        const matchesAuthor = isNewsSourceProfile
          ? (targetSourceKey && normalizeNewsSourceKey(t.newsSource || t.authorName) === targetSourceKey) ||
            (memberUid === 'malosha_live_wire' && (t.authorId === 'malosha_live_wire' || t.isAiNews))
          : t.authorId === memberUid;
        if (!matchesAuthor) return false;
        if (t.status === 'private' && !isSelf) return false;
        if (isRestrictedSuspended && normalizeBoardCategory(t.category) !== 'Kijiweni') {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const am = a.createdAt ? a.createdAt.toMillis() : Date.now();
        const bm = b.createdAt ? b.createdAt.toMillis() : Date.now();
        return bm - am;
      });
  }, [topics, memberUid, isNewsSourceProfile, effectiveName, isSelf, isRestrictedSuspended]);

  const filteredMemberPosts = useMemo(() => {
    if (postBoardFilter === 'all') return allMemberPosts;
    return allMemberPosts.filter((t) => normalizeBoardCategory(t.category) === postBoardFilter);
  }, [allMemberPosts, postBoardFilter]);

  const recentPosts = useMemo(() => allMemberPosts.slice(0, 5), [allMemberPosts]);

  if (!memberUid) return null;

  const isTargetSuspended = profile?.accountStatus === 'suspended';
  const isTargetBanned = profile?.accountStatus === 'banned';

  const handleToggleFollow = async () => {
    if (isNewsSourceProfile) {
      if (isSelf || followBusy) return;
      const next = toggleFollowedNewsSource(currentUser?.uid, effectiveName);
      setFollowing(next);
      setFollowersDelta((d) => d + (next ? 1 : -1));
      onToast(
        next
          ? tr(
              `Umeanza kumfuata ${effectiveName}. Utapata habari zake zaidi!`,
              `You are now following ${effectiveName}.`
            )
          : tr(
              `Umeacha kumfuata ${effectiveName}.`,
              `Unfollowed ${effectiveName}.`
            )
      );
      return;
    }
    if (!currentUser) {
      onToast(
        tr(
          'Ingia kwenye akaunti yako ili kuweza kufuatilia wanachama.',
          'Sign in to follow community members.'
        ),
        'error'
      );
      onClose();
      onSignIn();
      return;
    }
    if (isSelf || followBusy) return;
    if (isSuspended) {
      onToast(
        tr('Akaunti yako imefungwa.', 'Your account is suspended.'),
        'error'
      );
      return;
    }

    setFollowBusy(true);
    const prevFollowing = following;
    try {
      const next = await toggleFollowUser(
        memberUid,
        currentUser,
        currentUserDisplayName,
        currentUserPhoto,
        prevFollowing
      );
      setFollowing(next);
      setFollowingMemberUid(currentUser.uid, memberUid, next);
      setFollowersDelta((d) => d + (next ? 1 : -1));
      onToast(
        next
          ? tr(`Umeanza kumfuata ${effectiveName}.`, `You are now following ${effectiveName}.`)
          : tr(`Umeacha kumfuata ${effectiveName}.`, `Unfollowed ${effectiveName}.`)
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kusasisha ufuatiliaji.', 'Failed to update follow status.'),
        'error'
      );
    } finally {
      setFollowBusy(false);
    }
  };

  const handleToggleProfileDetailsVisibility = async () => {
    if (!isSelf || !memberUid || togglingVisibility) return;
    const nextPublic = !isDetailsPublic;
    setTogglingVisibility(true);
    try {
      const saved = await updateUserProfileDetailsVisibility(memberUid, nextPublic);
      setProfile((prev) => (prev ? { ...prev, profileDetailsPublic: saved } : prev));
      onToast(
        saved
          ? tr(
              'Taarifa za wasifu wako sasa zimewekwa wazi kwa wanachama wengine.',
              'Your profile details are now visible to other members.'
            )
          : tr(
              'Taarifa za wasifu wako sasa zimefichwa (Faragha).',
              'Your profile details are now private.'
            )
      );
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kubadilisha faragha ya wasifu.', 'Failed to update profile visibility.'),
        'error'
      );
    } finally {
      setTogglingVisibility(false);
    }
  };

  const handleStartDm = async () => {
    if (!onStartPrivateChat || startingChat || isSelf) return;
    if (!currentUser) {
      onClose();
      onSignIn('chat');
      return;
    }
    if (isSuspended) {
      onToast(
        tr('Akaunti yako imefungwa.', 'Your account is suspended.'),
        'error'
      );
      return;
    }
    setStartingChat(true);
    try {
      await onStartPrivateChat({
        uid: memberUid,
        displayName: effectiveName,
        photoURL: effectivePhoto,
      });
      onClose();
    } catch (err) {
      onToast(
        err instanceof Error
          ? err.message
          : tr('Imeshindwa kufungua mazungumzo.', 'Failed to start chat.'),
        'error'
      );
    } finally {
      setStartingChat(false);
    }
  };

  const criteriaItems = [
    {
      label: tr('Wafuasi (Followers)', 'Followers'),
      currentText: metrics.followersCount.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minFollowers.toLocaleString(),
      met: metrics.followersCount >= MONETIZATION_REQUIREMENTS.minFollowers,
    },
    {
      label: tr('Marafiki (Friends)', 'Friends'),
      currentText: metrics.friendsCount.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minFriends.toLocaleString(),
      met: metrics.friendsCount >= MONETIZATION_REQUIREMENTS.minFriends,
    },
    {
      label: tr('Machapisho Yote (Posts)', 'Total Posts'),
      currentText: metrics.postsCount.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minPosts.toLocaleString(),
      met: metrics.postsCount >= MONETIZATION_REQUIREMENTS.minPosts,
    },
    {
      label: tr('Makala za Kina', 'Makala Articles'),
      currentText: metrics.articlesCount.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minArticles.toLocaleString(),
      met: metrics.articlesCount >= MONETIZATION_REQUIREMENTS.minArticles,
    },
    {
      label: tr('Video Zilizopakiwa', 'Videos Posted'),
      currentText: metrics.videosCount.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minVideos.toLocaleString(),
      met: metrics.videosCount >= MONETIZATION_REQUIREMENTS.minVideos,
    },
    {
      label: tr('Likes Zilizopokelewa', 'Likes Received'),
      currentText: metrics.totalLikesReceived.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minLikes.toLocaleString(),
      met: metrics.totalLikesReceived >= MONETIZATION_REQUIREMENTS.minLikes,
    },
    {
      label: tr('Maoni Yaliyopokelewa', 'Comments Received'),
      currentText: metrics.totalCommentsReceived.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minComments.toLocaleString(),
      met: metrics.totalCommentsReceived >= MONETIZATION_REQUIREMENTS.minComments,
    },
    {
      label: tr('Shares Zilizopokelewa', 'Shares Received'),
      currentText: metrics.totalSharesReceived.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minShares.toLocaleString(),
      met: metrics.totalSharesReceived >= MONETIZATION_REQUIREMENTS.minShares,
    },
    {
      label: tr('Majibu Aliyoandika', 'Replies Written'),
      currentText: metrics.repliesGivenCount.toLocaleString(),
      targetText: MONETIZATION_REQUIREMENTS.minRepliesGiven.toLocaleString(),
      met: metrics.repliesGivenCount >= MONETIZATION_REQUIREMENTS.minRepliesGiven,
    },
    {
      label: tr('Umri wa Akaunti (Siku)', 'Account Age (Days)'),
      currentText: `${metrics.accountAgeDays.toLocaleString()} ${tr('siku', 'd')}`,
      targetText: `${MONETIZATION_REQUIREMENTS.minAccountDays.toLocaleString()} ${tr('siku', 'd')}`,
      met: metrics.accountAgeDays >= MONETIZATION_REQUIREMENTS.minAccountDays,
    },
    {
      label: tr('Beji ya Uthibitisho', 'Verification Badge'),
      currentText: metrics.hasVerificationBadge
        ? getBadgeLabel(profile?.verificationBadge || 'none', true)
        : tr('Hana', 'None'),
      targetText: tr('Lazima', 'Required'),
      met: metrics.hasVerificationBadge,
    },
    {
      label: tr('Wasifu Kamili & Rekodi Safi', 'Complete Profile & Clean Standing'),
      currentText: metrics.hasCleanVerifiedAccount
        ? tr('Safi', 'Clean')
        : tr('Bado', 'Incomplete'),
      targetText: tr('Kamili', '100%'),
      met: metrics.hasCleanVerifiedAccount,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr(`Wasifu wa ${effectiveName}`, `${effectiveName}'s Profile`)}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-950/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[#F4F6F9] shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-2xl sm:rounded-2xl sm:border sm:border-[#D5DCE4]"
      >
        {/* Single Scroll Container so cover header + centered avatar overlap never clip */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {/* Sticky Top Bar */}
          <div className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-white/10 bg-[#0F1419]/95 px-4 text-white backdrop-blur-md sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <span className="truncate text-sm font-bold tracking-tight text-white">
                {tr('Wasifu wa Mwanachama', 'Member Profile')}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr('Funga wasifu', 'Close profile')}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-200 transition-colors hover:bg-white/15 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Facebook-Style Cover Banner Header */}
          <div className="relative h-32 w-full overflow-hidden bg-gradient-to-br from-[#0F1419] via-[#163A5F] to-[#1D4E89] sm:h-40">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(125,211,252,0.22),transparent_55%),radial-gradient(circle_at_bottom_left,rgba(15,23,42,0.5),transparent_60%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/25 to-transparent"
            />
          </div>

          {/* Profile Body */}
          <div className="px-4 pb-6 sm:px-6">
            {/* Centered Large Circular Avatar + Name + Handle + Bio + Actions */}
            <div className="relative z-10 -mt-14 flex flex-col items-center text-center sm:-mt-16">
              <div className="rounded-full bg-[#F4F6F9] p-1.5 shadow-lg ring-1 ring-black/5">
                <Avatar
                  name={effectiveName}
                  photoURL={effectivePhoto}
                  uid={memberUid}
                  showOnlineIndicator
                  size="2xl"
                />
              </div>

              <div className="mt-3 flex max-w-full min-w-0 flex-nowrap items-center justify-center gap-1.5">
                <h2 className="min-w-0 truncate whitespace-nowrap font-sans text-xl font-extrabold tracking-tight text-[#0F1419] sm:text-2xl">
                  {effectiveName}
                </h2>
                {effectiveBadge !== 'none' && (
                  <span className="inline-flex shrink-0 items-center">
                    <VerificationBadge
                      badge={effectiveBadge}
                      size="md"
                    />
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#536471]">
                {profile?.username ? (
                  <span className="rounded bg-emerald-50 px-2 py-0.5 font-mono text-[12px] font-bold text-[#075E54]">
                    @{profile.username}
                  </span>
                ) : (
                  <span className="font-mono text-[12px] text-[#536471]">
                    @{formatMemberCode(memberUid).toLowerCase()}
                  </span>
                )}
                {effectiveBadge !== 'none' && (
                  <span className="font-medium text-[#1D4E89]">
                    · {isNewsSourceProfile ? tr('Chanzo cha Habari Kilichothibitishwa', 'Verified News Source') : getBadgeLabel(effectiveBadge, true)}
                  </span>
                )}
                <OnlineStatusPill uid={memberUid} />
              </div>

              {loading ? (
                <div className="mt-3 flex items-center justify-center gap-2 text-xs text-[#536471]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#1D4E89]" aria-hidden="true" />
                  <span>{tr('Inapakia taarifa za akaunti...', 'Loading profile details...')}</span>
                </div>
              ) : (
                <>
                  {isTargetBanned && (
                    <div className="mt-3 flex w-full flex-col items-center justify-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900">
                      <span className="inline-flex items-center gap-1.5">
                        <Ban className="h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                        <span>{tr('Akaunti hii imebaniwa na kufutwa na mmiliki.', 'This account is banned.')}</span>
                      </span>
                      {profile?.bannedReason && (
                        <span className="text-[11px] font-medium text-rose-800">
                          {profile.bannedReason}
                        </span>
                      )}
                    </div>
                  )}
                  {isTargetSuspended && (
                    <div className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
                      <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{tr('Akaunti hii imefungwa na msimamizi.', 'This account is suspended.')}</span>
                    </div>
                  )}

                  {canViewDetails && profile?.bio && (
                    <p className="mx-auto mt-2.5 max-w-lg text-[13.5px] leading-relaxed text-[#0F1419]">
                      {profile.bio}
                    </p>
                  )}

                  {canViewDetails && profile?.previousNames && profile.previousNames.length > 0 && (
                    <div className="mx-auto mt-2.5 inline-flex max-w-lg flex-wrap items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-700">
                        <History className="h-3 w-3 text-[#1D4E89]" aria-hidden="true" />
                        {tr('Majina ya awali:', 'Previously known as:')}
                      </span>
                      {profile.previousNames.map((entry, idx) => (
                        <span
                          key={`${entry.name}-${entry.changedAtMs}-${idx}`}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-700"
                        >
                          {entry.name}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}

              {!isSelf && (
                <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    disabled={followBusy}
                    onClick={() => void handleToggleFollow()}
                    className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold transition-colors disabled:opacity-60 ${
                      following
                        ? 'border border-[#CFD9DE] bg-white text-[#0F1419] hover:border-red-300 hover:bg-red-50 hover:text-red-700'
                        : 'bg-[#1D4E89] text-white hover:bg-[#163A5F]'
                    }`}
                  >
                    {followBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : following ? (
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {following ? tr('Acha kufuata', 'Unfollow') : tr('Fuata', 'Follow')}
                    </span>
                  </button>

                  {onStartPrivateChat && !isNewsSourceProfile && (
                    <button
                      type="button"
                      disabled={startingChat}
                      onClick={() => void handleStartDm()}
                      aria-label={tr('Ujumbe Binafsi', 'Private Chat')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[#CFD9DE] bg-white px-5 py-2 text-xs font-bold text-[#0F1419] transition-colors hover:bg-[#E7ECEF] disabled:opacity-60"
                    >
                      {startingChat ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <MessageSquarePlus className="h-3.5 w-3.5 text-[#075E54]" aria-hidden="true" />
                      )}
                      <span>{tr('Ujumbe', 'Message')}</span>
                    </button>
                  )}

                  {isAdmin && profile && (
                    isTargetBanned || isTargetSuspended ? (
                      <button
                        type="button"
                        disabled={banBusy}
                        onClick={() => {
                          setBanBusy(true);
                          void updateUserAccountStatus(profile.uid, 'active', '')
                            .then(() => {
                              setProfile((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      accountStatus: 'active',
                                      bannedReason: '',
                                      suspendedReason: '',
                                      suspendedRuleNumber: 0,
                                    }
                                  : prev
                              );
                              onToast(
                                tr(
                                  `Akaunti ya ${effectiveName} imerejeshwa tena!`,
                                  `${effectiveName}'s account has been restored!`
                                )
                              );
                            })
                            .catch((err) => {
                              onToast(
                                err instanceof Error ? err.message : tr('Imeshindwa kurejesha.', 'Failed to restore.'),
                                'error'
                              );
                            })
                            .finally(() => setBanBusy(false));
                        }}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{banBusy ? '...' : tr('Rejesha Akaunti', 'Unban Account')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={banBusy}
                        onClick={() => setBanPromptOpen((open) => !open)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-rose-800 disabled:opacity-60"
                      >
                        <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Bani / Futa Akaunti', 'Ban Account')}</span>
                      </button>
                    )
                  )}
                </div>
              )}

              {isAdmin && !isSelf && profile && banPromptOpen && !isTargetBanned && (
                <div className="mt-3 w-full max-w-md rounded-xl border border-rose-300 bg-rose-50 p-3 text-left">
                  <label className="block text-[11px] font-bold text-rose-950">
                    {tr(
                      `Bani akaunti ya ${effectiveName}? Akiingia hataona chochote bali ujumbe wa kubaniwa.`,
                      `Ban ${effectiveName}'s account?`
                    )}
                  </label>
                  <input
                    type="text"
                    maxLength={250}
                    value={banReasonDraft}
                    onChange={(e) => setBanReasonDraft(e.target.value)}
                    placeholder={tr('Sababu ya kubaniwa (hiari)...', 'Ban reason (optional)...')}
                    className="mt-1.5 min-h-[38px] w-full rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-rose-500"
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={banBusy}
                      onClick={() => {
                        setBanBusy(true);
                        const reason =
                          banReasonDraft.trim() ||
                          tr(
                            'Akaunti imefutwa na kubaniwa na mmiliki wa jukwaa.',
                            'Banned by the platform owner.'
                          );
                        void updateUserAccountStatus(profile.uid, 'banned', reason)
                          .then(() => {
                            setProfile((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    accountStatus: 'banned',
                                    bannedReason: reason,
                                  }
                                : prev
                            );
                            setBanPromptOpen(false);
                            setBanReasonDraft('');
                            onToast(
                              tr(
                                `Akaunti ya ${effectiveName} imebaniwa kabisa!`,
                                `${effectiveName}'s account has been banned!`
                              )
                            );
                          })
                          .catch((err) => {
                            onToast(
                              err instanceof Error ? err.message : tr('Imeshindwa kubani.', 'Ban failed.'),
                              'error'
                            );
                          })
                          .finally(() => setBanBusy(false));
                      }}
                      className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-60"
                    >
                      {banBusy ? tr('Inabani...', 'Banning...') : tr('Thibitisha Bani', 'Confirm Ban')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBanPromptOpen(false);
                        setBanReasonDraft('');
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {tr('Ghairi', 'Cancel')}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Account Owner Quick Toggle to Hide/Publish Profile Details — Collapsed Accordion */}
            {isSelf && profile && (
              <div className="mt-4">
                <StudioAccordion
                  title={
                    isDetailsPublic
                      ? tr('Faragha ya Wasifu: Ipo Wazi', 'Profile Privacy: Public')
                      : tr('Faragha ya Wasifu: Imefichwa', 'Profile Privacy: Private')
                  }
                  subtitle={tr(
                    'Gusa kufungua au kufunga taarifa zako kwa wengine',
                    'Tap to manage who sees your stats & details'
                  )}
                  icon={
                    isDetailsPublic ? (
                      <Eye className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <EyeOff className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                    )
                  }
                  tone="white"
                  open={Boolean(openSections.privacy)}
                  onToggle={(next) => setOpenSections((prev) => ({ ...prev, privacy: next }))}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11.5px] leading-snug text-[#536471]">
                        {isDetailsPublic
                          ? tr(
                              'Wengine wanaona bio, takwimu zako (Wafuasi, Video, Post, Likes, Maoni) na machapisho yako. Taarifa za malipo hubaki siri.',
                              'Others can view your bio, stats (Followers, Videos, Posts, Likes, Comments), and posts. Payouts stay private.'
                            )
                          : tr(
                              'Wengine wanaona picha ya wasifu na jina lako tu; taarifa za kina na takwimu zimefichwa.',
                              'Others only see your profile photo and name; detailed stats and bio are hidden.'
                            )}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={togglingVisibility}
                      onClick={() => void handleToggleProfileDetailsVisibility()}
                      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-60 ${
                        isDetailsPublic
                          ? 'border border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                          : 'bg-[#1D4E89] text-white hover:bg-[#163A5F]'
                      }`}
                    >
                      {togglingVisibility ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : isDetailsPublic ? (
                        <EyeOff className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <Eye className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>
                        {isDetailsPublic
                          ? tr('Ficha Taarifa', 'Hide Details')
                          : tr('Weka Wazi', 'Make Public')}
                      </span>
                    </button>
                  </div>
                </StudioAccordion>
              </div>
            )}

            {/* Modal Tab Switcher: Wasifu & Sifa za Kulipwa vs Post Zangu Tu */}
            {canViewDetails && !loading && (
              <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl border border-[#D5DCE4] bg-white p-1">
                <button
                  type="button"
                  onClick={() => setActiveModalTab('overview')}
                  className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    activeModalTab === 'overview'
                      ? 'bg-[#0E2640] text-white shadow-xs'
                      : 'text-[#536471] hover:bg-slate-100 hover:text-[#0F1419]'
                  }`}
                >
                  {isSelf || isAdmin
                    ? tr('Wasifu & Sifa za Kulipwa', 'Profile & Payout Criteria')
                    : tr('Wasifu & Takwimu', 'Profile & Stats')}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveModalTab('posts')}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    activeModalTab === 'posts'
                      ? 'bg-[#1D4E89] text-white shadow-xs'
                      : 'text-[#536471] hover:bg-slate-100 hover:text-[#0F1419]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isSelf
                      ? tr(`Post Zangu Tu (${allMemberPosts.length})`, `My Posts Only (${allMemberPosts.length})`)
                      : tr(`Machapisho (${allMemberPosts.length})`, `Posts (${allMemberPosts.length})`)}
                  </span>
                </button>
              </div>
            )}

          {/* Privacy Lock Card When Other User Keeps Profile Details Private */}
          {!loading && !canViewDetails && (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#CBD5E1] bg-white p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[#1D4E89]">
                <Lock className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-[#0F1419]">
                  {tr(
                    'Taarifa za Kina za Wasifu Zimefichwa (Faragha)',
                    'Detailed Profile Information is Private'
                  )}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#536471]">
                  {tr(
                    'Mwenye akaunti hii hajachagua kuweka wazi taarifa zake za kina, takwimu za akaunti na maelezo binafsi. Unaweza kuendelea kumfuata au kumtumia ujumbe binafsi.',
                    'This account owner has kept their detailed stats, bio, and profile activity private. You can still follow them or send a private message.'
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Dedicated Posts Tab: View ONLY Member / Own Posts */}
          {canViewDetails && !loading && activeModalTab === 'posts' && (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5">
                <div className="min-w-0">
                  <h3 className="text-xs font-extrabold text-[#0F1419]">
                    {isSelf
                      ? tr(
                          `Post Zako Tu Ulizopost (${filteredMemberPosts.length})`,
                          `Your Own Posts Only (${filteredMemberPosts.length})`
                        )
                      : tr(
                          `Machapisho ya ${effectiveName} (${filteredMemberPosts.length})`,
                          `${effectiveName}'s Posts (${filteredMemberPosts.length})`
                        )}
                  </h3>
                  <p className="text-[11px] text-[#536471]">
                    {isSelf
                      ? tr(
                          'Hapa unaona machapisho yako tu (pamoja na ya faragha). Gusa chapisho lolote kulifungua.',
                          'Showing only your own posts (including private ones). Tap any post to open it.'
                        )
                      : tr(
                          'Machapisho yote yaliyo wazi ya mwanachama huyu.',
                          'All public posts published by this member.'
                        )}
                  </p>
                </div>

                {isSelf && onFilterOnlyMyPosts && (
                  <button
                    type="button"
                    onClick={() => {
                      onFilterOnlyMyPosts();
                      onClose();
                    }}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#163A5F]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tr('Chuja Kwenye Kijiweni', 'Filter on Kijiweni')}</span>
                  </button>
                )}
              </div>

              {/* Board Filter Chips */}
              {!isRestrictedSuspended && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['all', 'Kijiweni', 'Fursa', 'Makala'] as const).map((boardKey) => {
                    const count =
                      boardKey === 'all'
                        ? allMemberPosts.length
                        : allMemberPosts.filter(
                            (p) => normalizeBoardCategory(p.category) === boardKey
                          ).length;
                    const active = postBoardFilter === boardKey;
                    return (
                      <button
                        key={boardKey}
                        type="button"
                        onClick={() => setPostBoardFilter(boardKey)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                          active
                            ? 'border-[#1D4E89] bg-[#1D4E89] text-white'
                            : 'border-[#D5DCE4] bg-white text-[#536471] hover:bg-slate-50 hover:text-[#0F1419]'
                        }`}
                      >
                        {boardKey === 'all' ? tr('Zote', 'All') : getBoardLabel(boardKey)} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredMemberPosts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-white px-4 py-8 text-center">
                  <Sparkles className="mx-auto h-6 w-6 text-slate-400" aria-hidden="true" />
                  <p className="mt-2 text-xs font-bold text-slate-700">
                    {isSelf
                      ? tr('Bado hujapost chapisho kwenye kipengele hiki.', 'You have no posts in this filter yet.')
                      : tr('Hakuna machapisho kwenye kipengele hiki.', 'No posts found in this filter.')}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {filteredMemberPosts.map((post) => {
                    const board = normalizeBoardCategory(post.category);
                    const thumb = post.images?.[0] || post.coverImage || '';
                    const titleText =
                      post.title.trim() ||
                      post.body.trim().slice(0, 90) ||
                      tr('Chapisho la picha', 'Photo post');
                    const excerptText = post.title.trim() ? post.body.trim().slice(0, 110) : '';
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => {
                          onOpenTopic?.(post.id);
                          onClose();
                        }}
                        className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-slate-50"
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt=""
                            loading="lazy"
                            className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-xs font-bold text-slate-900">
                              {titleText}
                            </p>
                            {post.status === 'private' && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                <span>{tr('Binafsi', 'Private')}</span>
                              </span>
                            )}
                          </div>
                          {excerptText && (
                            <p className="mt-0.5 truncate text-[11px] text-slate-600">
                              {excerptText}
                            </p>
                          )}
                          <p className="mt-1 text-[10.5px] text-slate-500">
                            {getBoardLabel(board)} · {formatTime(post.createdAt)} ·{' '}
                            {post.upvotesCount} likes · {post.repliesCount}{' '}
                            {tr('maoni', 'comments')}
                          </p>
                        </div>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* KPI Summary Cards — Collapsed Accordion */}
          {canViewDetails && !loading && activeModalTab === 'overview' && (
            <div className="mt-4 space-y-2.5">
              <StudioAccordion
                title={tr('Takwimu za Akaunti (Wafuasi, Video, Post, Likes)', 'Account Stats (Followers, Videos, Posts, Likes)')}
                subtitle={`${metrics.followersCount.toLocaleString()} ${tr('Wafuasi', 'Followers')} · ${allMemberPosts.length.toLocaleString()} ${tr('Post', 'Posts')} · ${metrics.totalLikesReceived.toLocaleString()} ${tr('Likes', 'Likes')}`}
                icon={<Users className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
                tone="white"
                open={Boolean(openSections.stats)}
                onToggle={(next) => setOpenSections((prev) => ({ ...prev, stats: next }))}
              >
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  <div className="rounded-xl border border-[#D5DCE4] bg-white p-3 text-center">
                    <Users className="mx-auto h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
                    <p className="mt-1 font-sans text-lg font-bold text-[#0F1419] tabular-nums">
                      {metrics.followersCount.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-medium text-[#536471]">
                      {tr('Wafuasi', 'Followers')}
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center">
                    <VideoIcon className="mx-auto h-4 w-4 text-purple-600" aria-hidden="true" />
                    <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                      {metrics.videosCount.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-medium text-slate-600">
                      {tr('Video', 'Videos')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveModalTab('posts')}
                    className="rounded-xl border border-[#1D4E89]/30 bg-sky-50/60 p-3 text-center transition-colors hover:border-[#1D4E89] hover:bg-sky-50"
                  >
                    <Sparkles className="mx-auto h-4 w-4 text-amber-600" aria-hidden="true" />
                    <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                      {allMemberPosts.length.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-bold text-[#1D4E89]">
                      {isSelf ? tr('Post Zangu', 'My Posts') : tr('Post', 'Posts')}
                    </p>
                  </button>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center">
                    <Heart className="mx-auto h-4 w-4 text-rose-600" aria-hidden="true" />
                    <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                      {metrics.totalLikesReceived.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-medium text-slate-600">
                      {tr('Likes', 'Likes')}
                    </p>
                  </div>

                  <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center sm:col-span-1">
                    <MessageCircle className="mx-auto h-4 w-4 text-emerald-700" aria-hidden="true" />
                    <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                      {metrics.totalCommentsReceived.toLocaleString()}
                    </p>
                    <p className="text-[11px] font-medium text-slate-600">
                      {tr('Maoni', 'Comments')}
                    </p>
                  </div>
                </div>
              </StudioAccordion>

              {/* Creator Monetization Eligibility & Rules — Collapsed Accordion */}
              {(isSelf || isAdmin) && (
                <StudioAccordion
                  title={tr('Masharti 12 Magumu ya Kulipwa', '12 Strict Payout Criteria')}
                  subtitle={
                    metrics.isEligibleForMonetization
                      ? tr('Amekidhi 12/12!', 'Eligible 12/12!')
                      : `${metrics.metCriteriaCount}/${metrics.totalCriteriaCount} · ${metrics.progressPercent}%`
                  }
                  icon={<Award className="h-4 w-4 text-amber-700" aria-hidden="true" />}
                  tone="amber"
                  open={Boolean(openSections.payouts)}
                  onToggle={(next) => setOpenSections((prev) => ({ ...prev, payouts: next }))}
                >
                  <div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-amber-100">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          metrics.isEligibleForMonetization ? 'bg-emerald-600' : 'bg-amber-500'
                        }`}
                        style={{ width: `${metrics.progressPercent}%` }}
                      />
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {criteriaItems.map((item) => (
                        <div
                          key={item.label}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <span className="flex min-w-0 items-center gap-1.5 text-slate-700">
                            {item.met ? (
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
                            <span className="truncate">{item.label}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-bold text-slate-900 tabular-nums">
                            {item.currentText}/{item.targetText}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Monthly Payout Amount Section: Unlocked only at 12/12 or for Owner */}
                    <div className="mt-3.5 rounded-lg border border-slate-200 bg-white p-3">
                      {isAdmin || metrics.isEligibleForMonetization ? (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-900 uppercase">
                              <Banknote className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                              <span>
                                {isAdmin && !metrics.isEligibleForMonetization
                                  ? tr(
                                      'Muonekano wa Mmiliki — Makadirio ya Malipo (Kabla Hajafuzu)',
                                      'Owner View — Monthly Payout Estimate (Pre-Qualification)'
                                    )
                                  : tr('Malipo ya Mwezi Huu (TZS)', 'Monthly Payout (TZS)')}
                              </span>
                            </span>
                            <span className="font-mono text-xs font-extrabold text-emerald-800 tabular-nums">
                              TZS{' '}
                              {(metrics.isEligibleForMonetization
                                ? metrics.monthlyTotalPayoutTzs
                                : metrics.projectedMonthlyWithBaseTzs
                              ).toLocaleString()}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[10.5px] text-slate-600 tabular-nums">
                            <div>
                              <span className="block text-slate-400">{tr('Shughuli Mwezi Huu', 'This Month')}</span>
                              <strong className="font-mono text-slate-900">
                                TZS {metrics.monthlyEngagementPayoutTzs.toLocaleString()}
                              </strong>
                            </div>
                            <div>
                              <span className="block text-slate-400">{tr('Posho ya Mwezi', 'Monthly Base')}</span>
                              <strong className="font-mono text-slate-900">
                                TZS {MONETIZATION_PAYOUT_RATES.monthlyBaseAllowanceTzs.toLocaleString()}
                              </strong>
                            </div>
                            <div>
                              <span className="block text-slate-400">{tr('Thamani Yote', 'Lifetime Est.')}</span>
                              <strong className="font-mono text-[#1D4E89]">
                                TZS {metrics.lifetimeEstimatedValueTzs.toLocaleString()}
                              </strong>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-[11px] text-slate-600">
                          <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                          <span>
                            {tr(
                              `Malipo ya mwezi (Posho TZS ${MONETIZATION_PAYOUT_RATES.monthlyBaseAllowanceTzs.toLocaleString()}+ na shughuli) yamefungwa mpaka vigezo vyote 12 vitimie.`,
                              `Monthly payouts (TZS ${MONETIZATION_PAYOUT_RATES.monthlyBaseAllowanceTzs.toLocaleString()}+ base & activity) unlock only after all 12 criteria are met.`
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </StudioAccordion>
              )}

              {/* Recent Posts by Member — Collapsed Accordion */}
              {recentPosts.length > 0 && (
                <StudioAccordion
                  title={
                    isSelf
                      ? tr(`Machapisho Yangu ya Hivi Karibuni (${allMemberPosts.length})`, `My Recent Posts (${allMemberPosts.length})`)
                      : tr(`Machapisho ya Hivi Karibuni (${allMemberPosts.length})`, `Recent Posts (${allMemberPosts.length})`)
                  }
                  subtitle={tr('Gusa kufungua orodha ya machapisho ya hivi karibuni', 'Tap to expand recent posts')}
                  icon={<History className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />}
                  tone="white"
                  open={Boolean(openSections.recentPosts)}
                  onToggle={(next) => setOpenSections((prev) => ({ ...prev, recentPosts: next }))}
                >
                  <div className="space-y-2">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setActiveModalTab('posts')}
                        className="text-[11px] font-bold text-[#1D4E89] hover:underline"
                      >
                        {isSelf
                          ? tr(`Ona Post Zangu Zote (${allMemberPosts.length}) →`, `View All My Posts (${allMemberPosts.length}) →`)
                          : tr(`Ona Zote (${allMemberPosts.length}) →`, `View All (${allMemberPosts.length}) →`)}
                      </button>
                    </div>
                    <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      {recentPosts.map((post) => {
                        const board = normalizeBoardCategory(post.category);
                        const label =
                          post.title.trim() ||
                          post.body.trim().slice(0, 72) ||
                          tr('Chapisho la picha', 'Photo post');
                        return (
                          <button
                            key={post.id}
                            type="button"
                            onClick={() => {
                              onOpenTopic?.(post.id);
                              onClose();
                            }}
                            className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {label}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {getBoardLabel(board)} · {formatTime(post.createdAt)} ·{' '}
                                {post.upvotesCount} likes · {post.repliesCount}{' '}
                                {tr('maoni', 'comments')}
                              </p>
                            </div>
                            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </StudioAccordion>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
