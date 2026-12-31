import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Clock,
  Lock,
  Search,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  resolveAiAccessRequest,
  subscribeAllAiAccessRequests,
  subscribeMembersForAccessControl,
  toggleMemberAiAccess,
  updateAiAccessSettings,
} from '../services/forumService';
import {
  AiAccessRequest,
  AiAccessSettings,
  DEFAULT_AI_ACCESS_SETTINGS,
  OWNER_ADMIN_EMAIL,
  UserProfile,
} from '../types';
import { Avatar } from './Avatar';
import { VerificationBadge } from './VerificationBadge';

interface AiAccessManagerPanelProps {
  actorUid: string;
  aiAccessSettings: AiAccessSettings;
  onToast: (message: string, kind?: 'success' | 'error') => void;
}

export const AiAccessManagerPanel: React.FC<AiAccessManagerPanelProps> = ({
  actorUid,
  aiAccessSettings,
  onToast,
}) => {
  const { tr } = useLanguage();
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [requests, setRequests] = useState<AiAccessRequest[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'allowed' | 'locked'>('all');
  const [busyLockToggle, setBusyLockToggle] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const effectiveSettings = aiAccessSettings || DEFAULT_AI_ACCESS_SETTINGS;
  const allowedSet = useMemo(
    () => new Set(effectiveSettings.allowedUids || []),
    [effectiveSettings.allowedUids]
  );

  useEffect(() => {
    setLoadingMembers(true);
    const unsubMembers = subscribeMembersForAccessControl(
      (list) => {
        setMembers(list);
        setLoadingMembers(false);
      },
      () => {
        setLoadingMembers(false);
      }
    );
    const unsubRequests = subscribeAllAiAccessRequests((list) => {
      setRequests(list);
    });
    return () => {
      unsubMembers();
      unsubRequests();
    };
  }, []);

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests]
  );

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      const isAllowed = allowedSet.has(m.uid);
      if (filterMode === 'allowed' && !isAllowed) return false;
      if (filterMode === 'locked' && isAllowed) return false;
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        (m.username || '').toLowerCase().includes(q) ||
        m.uid.toLowerCase().includes(q)
      );
    });
  }, [members, searchQuery, filterMode, allowedSet]);

  const handleToggleGlobalLock = async () => {
    if (busyLockToggle) return;
    setBusyLockToggle(true);
    try {
      const nextLock = !effectiveSettings.lockForOthers;
      await updateAiAccessSettings(actorUid, {
        lockForOthers: nextLock,
        allowedUids: effectiveSettings.allowedUids || [],
      });
      onToast(
        nextLock
          ? tr(
              'M-Ai sasa imefungwa kwa wanachama wengine (isipokuwa walioruhusiwa, Mmiliki na Msaidizi).',
              'M-Ai is now locked for other members (except approved users, Owner & Assistant).'
            )
          : tr(
              'M-Ai sasa imefunguliwa kwa wanachama wote walioingia.',
              'M-Ai is now unlocked for all signed-in members.'
            )
      );
    } catch {
      onToast(tr('Imeshindwa kusasisha kufuli la M-Ai.', 'Failed to update M-Ai lock.'), 'error');
    } finally {
      setBusyLockToggle(false);
    }
  };

  const handleToggleMember = async (member: UserProfile) => {
    if (busyUid) return;
    setBusyUid(member.uid);
    const nextEnable = !allowedSet.has(member.uid);
    try {
      await toggleMemberAiAccess(actorUid, member.uid, nextEnable);
      onToast(
        nextEnable
          ? tr(
              `M-Ai imewashwa kwa ${member.displayName}.`,
              `M-Ai enabled for ${member.displayName}.`
            )
          : tr(
              `M-Ai imefungwa kwa ${member.displayName}.`,
              `M-Ai locked for ${member.displayName}.`
            )
      );
    } catch {
      onToast(tr('Imeshindwa kubadilisha ruhusa ya mwanachama.', 'Failed to update member permission.'), 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleResolveRequest = async (req: AiAccessRequest, decision: 'approved' | 'rejected') => {
    if (busyUid) return;
    setBusyUid(req.uid);
    try {
      await resolveAiAccessRequest(req.uid, actorUid, decision);
      onToast(
        decision === 'approved'
          ? tr(`Umeruhusu ${req.displayName} kutumia M-Ai.`, `Approved M-Ai access for ${req.displayName}.`)
          : tr(`Ombi la ${req.displayName} limekataliwa.`, `Rejected M-Ai request from ${req.displayName}.`)
      );
    } catch {
      onToast(tr('Imeshindwa kushughulikia ombi.', 'Failed to process request.'), 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Master Lock Card */}
      <div
        className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          effectiveSettings.lockForOthers
            ? 'border-amber-300 bg-amber-50/70'
            : 'border-emerald-300 bg-emerald-50/70'
        }`}
      >
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                effectiveSettings.lockForOthers
                  ? 'bg-amber-200/80 text-amber-950'
                  : 'bg-emerald-200/80 text-emerald-950'
              }`}
            >
              {effectiveSettings.lockForOthers ? (
                <>
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('IMEFUNGWA KWA WENGINE', 'LOCKED FOR OTHERS')}</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('IMEFUNGULIWA KWA WOTE', 'OPEN TO ALL MEMBERS')}</span>
                </>
              )}
            </span>
            <span className="text-[11px] font-semibold text-slate-600">
              {tr(
                `Walioruhusiwa maalum: ${allowedSet.size}`,
                `Specifically approved: ${allowedSet.size}`
              )}
            </span>
          </div>
          <p className="text-sm font-bold text-slate-900">
            {tr(
              'Funga M-Ai kwa Wanachama Wengine (Ibaki kwa Mmiliki & Msaidizi pekee)',
              'Lock M-Ai for Other Members (Keep Active for Owner & Assistant Only)'
            )}
          </p>
          <p className="text-xs text-slate-600">
            {tr(
              `Mmiliki (${OWNER_ADMIN_EMAIL}) na Msaidizi huendelea kutumia M-Ai muda wote. Wanachama wengine huona kitufe cha kuomba ruhusa au unaweza kuwasha majina yao hapa chini.`,
              'Owner and Official Assistant always retain full M-Ai access. Other members see an access request prompt until unlocked individually or globally.'
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={busyLockToggle}
          onClick={() => void handleToggleGlobalLock()}
          className={`inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors disabled:opacity-60 ${
            effectiveSettings.lockForOthers
              ? 'bg-emerald-700 hover:bg-emerald-800'
              : 'bg-amber-700 hover:bg-amber-800'
          }`}
        >
          {effectiveSettings.lockForOthers ? (
            <>
              <Unlock className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Fungua Kwa Wote', 'Unlock for Everyone')}</span>
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{tr('Funga Kwa Wengine', 'Lock for Others')}</span>
            </>
          )}
        </button>
      </div>

      {/* Access Requests Inbox */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">
              {tr('Maombi ya Ruhusa ya M-Ai', 'M-Ai Access Requests')}
            </h3>
          </div>
          {pendingRequests.length > 0 && (
            <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[11px] font-extrabold text-white">
              {pendingRequests.length} {tr('yanasubiri', 'pending')}
            </span>
          )}
        </div>

        {requests.length === 0 ? (
          <p className="mt-2.5 text-xs text-slate-500">
            {tr(
              'Hakuna maombi yaliyowasilishwa bado. Mwanachama akiomba ruhusa kwenye M-Ai itaonekana hapa.',
              'No member access requests yet. Requests submitted from locked M-Ai screens will appear here.'
            )}
          </p>
        ) : (
          <div className="mt-3 space-y-2 max-h-72 overflow-y-auto pr-1">
            {requests.map((req) => {
              const busy = busyUid === req.uid;
              const isAllowedNow = allowedSet.has(req.uid);
              return (
                <div
                  key={req.uid}
                  className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={req.displayName} photoURL={req.photoURL} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {req.displayName}
                        </span>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            req.status === 'pending'
                              ? 'bg-amber-100 text-amber-800'
                              : req.status === 'approved' || isAllowedNow
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {req.status === 'pending'
                            ? tr('Inasubiri', 'Pending')
                            : req.status === 'approved' || isAllowedNow
                              ? tr('Ameruhusiwa', 'Approved')
                              : tr('Imekataliwa', 'Rejected')}
                        </span>
                      </div>
                      {req.reason && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                          “{req.reason}”
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {(!isAllowedNow || req.status !== 'approved') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResolveRequest(req, 'approved')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{tr('Ruhusu', 'Approve')}</span>
                      </button>
                    )}
                    {(req.status === 'pending' || isAllowedNow) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResolveRequest(req, 'rejected')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isAllowedNow ? tr('Funga', 'Revoke') : tr('Kataa', 'Reject')}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Member Search & Individual Toggle */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
              <UserCheck className="h-4 w-4 text-[#008069]" aria-hidden="true" />
              <span>{tr('Washa / Funga M-Ai Kwa Jina la Mwanachama', 'Enable / Lock M-Ai by Member Name')}</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              {tr(
                'Tafuta jina la mwanachama kisha gusa kitufe kumwashia au kumfungia M-Ai.',
                'Search a member name and tap the switch to enable or lock their M-Ai access.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {(['all', 'allowed', 'locked'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilterMode(mode)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  filterMode === mode
                    ? 'bg-[#0E2640] text-white'
                    : 'text-slate-600 hover:bg-white'
                }`}
              >
                {mode === 'all'
                  ? tr('Wote', 'All')
                  : mode === 'allowed'
                    ? tr('Walioruhusiwa', 'Allowed')
                    : tr('Waliofungwa', 'Locked')}
              </button>
            ))}
          </div>
        </div>

        <div className="relative mt-3">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr(
              'Andika jina la mwanachama hapa...',
              'Type member name here...'
            )}
            className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:outline-none"
          />
        </div>

        {loadingMembers ? (
          <div className="py-6 text-center text-xs text-slate-500">
            {tr('Inapakia orodha ya wanachama...', 'Loading members directory...')}
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            {tr('Hakuna mwanachama aliyepatikana kwa jina hilo.', 'No member matched your search.')}
          </div>
        ) : (
          <div className="mt-3 max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {filteredMembers.slice(0, 100).map((member) => {
              const isAllowed = allowedSet.has(member.uid);
              const busy = busyUid === member.uid;
              return (
                <div
                  key={member.uid}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={member.displayName} photoURL={member.photoURL} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-bold text-slate-900">
                          {member.displayName}
                        </span>
                        {member.verificationBadge !== 'none' && (
                          <VerificationBadge badge={member.verificationBadge} size="sm" />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-slate-500">
                        {member.username ? `@${member.username} · ` : ''}
                        {isAllowed
                          ? tr('Ana ruhusa ya M-Ai', 'M-Ai enabled')
                          : effectiveSettings.lockForOthers
                            ? tr('Amefungiwa M-Ai', 'M-Ai locked')
                            : tr('Wazi kwa wote', 'Open globally')}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleMember(member)}
                    className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-60 ${
                      isAllowed
                        ? 'bg-[#008069] text-white hover:bg-[#016c58]'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isAllowed
                        ? tr('M-Ai: Wazi', 'M-Ai: ON')
                        : tr('Washa M-Ai', 'Enable M-Ai')}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
