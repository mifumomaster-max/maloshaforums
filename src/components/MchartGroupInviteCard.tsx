import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Flame, Users } from 'lucide-react';
import {
  checkUserMembershipInCustomGroup,
  fetchGroupInvitePreview,
} from '../services/chatGroupService';
import { GroupInvitePreview } from '../types';
import { useLanguage } from '../context/LanguageContext';

export function extractGroupInviteCodeFromText(text?: string): string | null {
  if (!text) return null;
  const queryMatch = text.match(/(?:https?:\/\/[^\s]+|[/?&])g=([a-zA-Z0-9_-]{3,40})/i);
  if (queryMatch && queryMatch[1]) {
    return queryMatch[1];
  }
  const pathMatch = text.match(/(?:https?:\/\/[^\s]+)?\/g\/([a-zA-Z0-9_-]{3,40})/i);
  if (pathMatch && pathMatch[1]) {
    return pathMatch[1];
  }
  return null;
}

const groupInvitePreviewCache = new Map<string, GroupInvitePreview | null>();
const groupInviteStatusCache = new Map<string, 'active' | 'left' | 'kicked' | 'pending' | 'none'>();

interface MchartGroupInviteMessageCardProps {
  inviteCode: string;
  currentUid?: string | null;
  isCommunityJoined?: boolean;
  communityPreview?: GroupInvitePreview;
  onOpenInvite: (inviteCode: string) => void;
  onOpenJoinedGroup: (groupId: string) => void;
}

export const MchartGroupInviteMessageCard: React.FC<MchartGroupInviteMessageCardProps> = ({
  inviteCode,
  currentUid,
  isCommunityJoined = false,
  communityPreview,
  onOpenInvite,
  onOpenJoinedGroup,
}) => {
  const { tr } = useLanguage();
  const normalizedCode = inviteCode.trim();
  const isCommunity = normalizedCode.toLowerCase() === 'malosha';
  const statusCacheKey = `${normalizedCode}::${currentUid || ''}`;

  const [preview, setPreview] = useState<GroupInvitePreview | null>(() => {
    if (isCommunity) return communityPreview || null;
    return groupInvitePreviewCache.get(normalizedCode) ?? null;
  });
  const [memberStatus, setMemberStatus] = useState<'active' | 'left' | 'kicked' | 'pending' | 'none'>(() => {
    if (isCommunity) return isCommunityJoined ? 'active' : 'left';
    return groupInviteStatusCache.get(statusCacheKey) ?? 'none';
  });
  const [loaded, setLoaded] = useState(() =>
    isCommunity ? true : groupInvitePreviewCache.has(normalizedCode)
  );

  const communityName = communityPreview?.groupName || '';
  const communityDesc = communityPreview?.description || '';
  const communityPhoto = communityPreview?.photoURL || '';
  const communityMembersCount = communityPreview?.membersCount ?? 0;

  useEffect(() => {
    if (isCommunity) {
      setPreview(
        communityPreview || {
          inviteCode: 'malosha',
          groupId: 'malosha',
          groupName: communityName || 'Malosha Mchat',
          description: communityDesc,
          photoURL: communityPhoto,
          membersCount: communityMembersCount,
          approveNewMembers: false,
        }
      );
      setMemberStatus(isCommunityJoined ? 'active' : 'left');
      setLoaded(true);
      return;
    }

    const cachedPreview = groupInvitePreviewCache.get(normalizedCode);
    const cachedStatus = groupInviteStatusCache.get(statusCacheKey);
    if (cachedPreview !== undefined) {
      setPreview(cachedPreview);
      if (cachedStatus !== undefined) {
        setMemberStatus(cachedStatus);
      }
      setLoaded(true);
    }

    let cancelled = false;
    void fetchGroupInvitePreview(normalizedCode)
      .then(async (res) => {
        if (cancelled) return;
        groupInvitePreviewCache.set(normalizedCode, res);
        setPreview(res);
        if (res?.groupId && currentUid) {
          const st = await checkUserMembershipInCustomGroup(res.groupId, currentUid);
          if (!cancelled) {
            groupInviteStatusCache.set(statusCacheKey, st);
            setMemberStatus(st);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });

    return () => {
      cancelled = true;
    };
  }, [
    normalizedCode,
    statusCacheKey,
    currentUid,
    isCommunity,
    isCommunityJoined,
    communityName,
    communityDesc,
    communityPhoto,
    communityMembersCount,
  ]);

  if (!loaded || !preview) {
    return null;
  }

  const isAlreadyMember = memberStatus === 'active';
  const isPending = memberStatus === 'pending';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteUrl = `${origin}/?g=${encodeURIComponent(preview.inviteCode)}`;

  const handleAction = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isAlreadyMember && preview.groupId) {
      onOpenJoinedGroup(preview.groupId);
      return;
    }
    onOpenInvite(preview.inviteCode);
  };

  return (
    <div
      data-message-menu-trigger="true"
      onClick={(e) => e.stopPropagation()}
      className="mb-1.5 overflow-hidden rounded-2xl border border-slate-200/90 bg-white text-slate-900 shadow-xs"
    >
      {/* Top Group Emblem / Photo Banner matching WhatsApp invite card */}
      <div className="relative flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-slate-100/80 px-4 pt-4 pb-3">
        <div className="h-24 w-24 overflow-hidden rounded-full border-4 border-[#075E54] bg-[#075E54] shadow-md">
          {preview.photoURL ? (
            <img
              src={preview.photoURL}
              alt={preview.groupName}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-white">
              <Users className="h-10 w-10 text-[#25D366]" aria-hidden="true" />
            </div>
          )}
        </div>
      </div>

      {/* Group Title + Subtitle + Neatly Formatted Description */}
      <div className="border-t border-slate-100 bg-slate-50/75 px-3.5 py-2.5 text-left">
        <p className="truncate text-sm font-extrabold tracking-tight text-slate-900">
          {preview.groupName}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
          <span>{tr('Mwaliko wa kundi · Group chat invite', 'Group chat invite')}</span>
          <span>·</span>
          <span>
            {tr(`Wanachama ${preview.membersCount}`, `${preview.membersCount} members`)}
          </span>
        </p>
        {preview.isBurned ? (
          <div className="mt-2 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] font-semibold text-rose-800">
            <p className="inline-flex items-center gap-1 font-extrabold text-rose-900">
              <Flame className="h-3.5 w-3.5 text-orange-600" aria-hidden="true" />
              <span>{tr('Kundi Hili Limefungwa (Burn ❤️‍🔥)', 'Group Burned / Closed ❤️‍🔥')}</span>
            </p>
            {preview.burnedReason && (
              <p className="mt-0.5 text-[10.5px] font-medium text-rose-700">
                {tr('Sababu:', 'Reason:')} {preview.burnedReason}
              </p>
            )}
          </div>
        ) : (
          preview.description && (
            <div className="mt-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2 text-[11.5px] leading-relaxed text-slate-700 whitespace-pre-line">
              {preview.description}
            </div>
          )
        )}
      </div>

      {/* Invite Link Text */}
      <button
        type="button"
        data-message-menu-trigger="true"
        onClick={handleAction}
        className="block w-full px-3.5 py-2 text-left text-[11.5px] leading-snug text-slate-600 transition-colors hover:bg-slate-50"
      >
        <span className="block font-medium text-slate-500">
          {tr('Gusa kiungo kujiunga na kundi:', 'Follow this link to join group:')}
        </span>
        <span className="mt-0.5 block truncate font-medium text-[#007B5F] underline">
          {inviteUrl}
        </span>
      </button>

      {/* Bottom Full-Width WhatsApp CTA Button (Join group OR View group) */}
      <button
        type="button"
        data-message-menu-trigger="true"
        disabled={Boolean(preview.isBurned && !isAlreadyMember)}
        onClick={handleAction}
        className="flex min-h-[42px] w-full items-center justify-center gap-1.5 border-t border-slate-100 bg-white px-3 py-2 text-xs font-extrabold text-[#008F6F] transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:bg-rose-50 disabled:text-rose-700"
      >
        {preview.isBurned && !isAlreadyMember ? (
          <>
            <Flame className="h-4 w-4 text-orange-600" aria-hidden="true" />
            <span>{tr('Kundi Limefungwa (Burn ❤️‍🔥)', 'Group Closed (Burned)')}</span>
          </>
        ) : isAlreadyMember ? (
          <>
            <CheckCircle2 className="h-4 w-4 text-[#00A884]" aria-hidden="true" />
            <span>{tr('Fungua Kundi (View group)', 'View group')}</span>
          </>
        ) : isPending ? (
          <>
            <ExternalLink className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span className="text-amber-700">
              {tr('Ombi linasubiri idhini', 'Pending approval')}
            </span>
          </>
        ) : preview.approveNewMembers ? (
          <>
            <ExternalLink className="h-4 w-4 text-[#00A884]" aria-hidden="true" />
            <span>{tr('Omba Kujiunga (Join group)', 'Request to join group')}</span>
          </>
        ) : (
          <span>{tr('Jiunge na Kundi (Join group)', 'Join group')}</span>
        )}
      </button>
    </div>
  );
};
