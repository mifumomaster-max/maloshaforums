import { Timestamp } from 'firebase/firestore';
import {
  ChatGroupMemberRole,
  ChatGroupMemberStatus,
  ChatMessage,
  DirectChatThread,
  MchartNote,
  MchartStatus,
  MemberDirectoryCandidate,
  Poll,
  PollBallot,
  PollTournament,
  StatusPrivacyMode,
  UserGroupMembershipIndex,
  normalizeVerificationBadge,
} from '../types';

const POLLS_CACHE_KEY = 'malosha_polls_cache_v1';
const POLL_TOURNAMENTS_CACHE_KEY = 'malosha_poll_tournaments_v1';
const USER_BALLOTS_CACHE_PREFIX = 'malosha_user_ballots_v1:';
const CHAT_MESSAGES_CACHE_PREFIX = 'malosha_chat_msgs_v1:';
const DIRECT_CHATS_CACHE_PREFIX = 'malosha_direct_chats_v1:';
const MCHART_NOTES_CACHE_PREFIX = 'malosha_mchart_notes_v1:';
const MCHART_STATUSES_CACHE_PREFIX = 'malosha_mchart_statuses_v1:';
const MEMBER_DIRECTORY_CACHE_PREFIX = 'malosha_member_dir_v1:';
const GROUP_MEMBERSHIPS_CACHE_PREFIX = 'malosha_group_memberships_v1:';

function tsToMs(ts: Timestamp | null | undefined): number {
  return ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
}

function msToTs(ms: unknown): Timestamp | null {
  const num = Number(ms);
  return Number.isFinite(num) && num > 0 ? Timestamp.fromMillis(num) : null;
}

function safeReadJson<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function readCachedPolls(): Poll[] {
  const parsed = safeReadJson<Array<Record<string, unknown>>>(POLLS_CACHE_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (d) =>
        d &&
        typeof d.id === 'string' &&
        d.visibility !== 'private' &&
        d.status !== 'private' &&
        d.status !== 'draft'
    )
    .map((d) => ({
      ...(d as unknown as Poll),
      visibility: d.visibility === 'private' ? 'private' : 'public',
      createdAt: msToTs(d.createdAtMs),
      updatedAt: msToTs(d.updatedAtMs),
      endsAt: msToTs(d.endsAtMs),
    }));
}

export function writeCachedPolls(polls: Poll[]): void {
  const compact = polls
    .filter((p) => p.visibility !== 'private' && p.status !== 'private' && p.status !== 'draft')
    .slice(0, 35)
    .map((p) => ({
      ...p,
      createdAt: null,
      updatedAt: null,
      endsAt: null,
      createdAtMs: tsToMs(p.createdAt),
      updatedAtMs: tsToMs(p.updatedAt),
      endsAtMs: tsToMs(p.endsAt),
    }));
  if (!safeWriteJson(POLLS_CACHE_KEY, compact)) {
    safeWriteJson(POLLS_CACHE_KEY, compact.slice(0, 15));
  }
}

export function readCachedPollTournaments(): PollTournament[] {
  const parsed = safeReadJson<Array<Record<string, unknown>>>(POLL_TOURNAMENTS_CACHE_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((d) => d && typeof d.id === 'string')
    .map((d) => ({
      ...(d as unknown as PollTournament),
      createdAt: msToTs(d.createdAtMs),
      updatedAt: msToTs(d.updatedAtMs),
    }));
}

export function writeCachedPollTournaments(tournaments: PollTournament[]): void {
  const compact = tournaments.slice(0, 15).map((t) => ({
    ...t,
    createdAt: null,
    updatedAt: null,
    createdAtMs: tsToMs(t.createdAt),
    updatedAtMs: tsToMs(t.updatedAt),
  }));
  safeWriteJson(POLL_TOURNAMENTS_CACHE_KEY, compact);
}

export function readCachedUserBallots(uid?: string | null): Record<string, PollBallot> {
  if (!uid) return {};
  const parsed = safeReadJson<Record<string, Record<string, unknown>>>(`${USER_BALLOTS_CACHE_PREFIX}${uid}`);
  if (!parsed || typeof parsed !== 'object') return {};
  const result: Record<string, PollBallot> = {};
  Object.entries(parsed).forEach(([pollId, b]) => {
    if (!b || typeof b !== 'object') return;
    result[pollId] = {
      ...(b as unknown as PollBallot),
      pollId: String(b.pollId || pollId),
      userId: String(b.userId || uid),
      createdAt: msToTs(b.createdAtMs),
      updatedAt: msToTs(b.updatedAtMs),
    };
  });
  return result;
}

export function writeCachedUserBallots(
  uid: string | null | undefined,
  ballots: Record<string, PollBallot>
): void {
  if (!uid) return;
  const compact: Record<string, unknown> = {};
  Object.entries(ballots)
    .slice(0, 60)
    .forEach(([pollId, b]) => {
      compact[pollId] = {
        ...b,
        createdAt: null,
        updatedAt: null,
        createdAtMs: tsToMs(b.createdAt),
        updatedAtMs: tsToMs(b.updatedAt),
      };
    });
  safeWriteJson(`${USER_BALLOTS_CACHE_PREFIX}${uid}`, compact);
}

export function readCachedChatMessages(uid?: string | null): ChatMessage[] {
  if (!uid) return [];
  const parsed = safeReadJson<Array<Record<string, unknown>>>(`${CHAT_MESSAGES_CACHE_PREFIX}${uid}`);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((d) => d && typeof d.id === 'string')
    .map((d) => ({
      ...(d as unknown as ChatMessage),
      createdAt: msToTs(d.createdAtMs),
      updatedAt: msToTs(d.updatedAtMs),
    }));
}

export function writeCachedChatMessages(uid: string | null | undefined, msgs: ChatMessage[]): void {
  if (!uid) return;
  const compact = msgs.slice(0, 45).map((m) => ({
    ...m,
    createdAt: null,
    updatedAt: null,
    createdAtMs: tsToMs(m.createdAt),
    updatedAtMs: tsToMs(m.updatedAt),
  }));
  if (!safeWriteJson(`${CHAT_MESSAGES_CACHE_PREFIX}${uid}`, compact)) {
    safeWriteJson(`${CHAT_MESSAGES_CACHE_PREFIX}${uid}`, compact.slice(0, 20));
  }
}

export function readCachedDirectChats(uid?: string | null): DirectChatThread[] {
  if (!uid) return [];
  const parsed = safeReadJson<Array<Record<string, unknown>>>(`${DIRECT_CHATS_CACHE_PREFIX}${uid}`);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((d) => d && typeof d.chatId === 'string')
    .map((d) => ({
      ...(d as unknown as DirectChatThread),
      lastMessageAt: msToTs(d.lastMessageAtMs),
      lastReadAtA: msToTs(d.lastReadAtAMs),
      lastReadAtB: msToTs(d.lastReadAtBMs),
      createdAt: msToTs(d.createdAtMs),
      updatedAt: msToTs(d.updatedAtMs),
    }));
}

export function writeCachedDirectChats(
  uid: string | null | undefined,
  threads: DirectChatThread[]
): void {
  if (!uid) return;
  const compact = threads.slice(0, 40).map((t) => ({
    ...t,
    lastMessageAt: null,
    lastReadAtA: null,
    lastReadAtB: null,
    createdAt: null,
    updatedAt: null,
    lastMessageAtMs: tsToMs(t.lastMessageAt),
    lastReadAtAMs: tsToMs(t.lastReadAtA),
    lastReadAtBMs: tsToMs(t.lastReadAtB),
    createdAtMs: tsToMs(t.createdAt),
    updatedAtMs: tsToMs(t.updatedAt),
  }));
  if (!safeWriteJson(`${DIRECT_CHATS_CACHE_PREFIX}${uid}`, compact)) {
    safeWriteJson(`${DIRECT_CHATS_CACHE_PREFIX}${uid}`, compact.slice(0, 20));
  }
}

export function readCachedMchartNotes(uid?: string | null): MchartNote[] {
  if (!uid) return [];
  const parsed = safeReadJson<Array<Record<string, unknown>>>(`${MCHART_NOTES_CACHE_PREFIX}${uid}`);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((d) => d && typeof d.id === 'string')
    .map((d) => ({
      ...(d as unknown as MchartNote),
      createdAt: msToTs(d.createdAtMs),
      updatedAt: msToTs(d.updatedAtMs),
    }));
}

export function writeCachedMchartNotes(uid: string | null | undefined, notes: MchartNote[]): void {
  if (!uid) return;
  const compact = notes.slice(0, 25).map((n) => ({
    ...n,
    createdAt: null,
    updatedAt: null,
    createdAtMs: tsToMs(n.createdAt),
    updatedAtMs: tsToMs(n.updatedAt),
  }));
  if (!safeWriteJson(`${MCHART_NOTES_CACHE_PREFIX}${uid}`, compact)) {
    const trimmed = compact.slice(0, 15).map((n) => ({
      ...n,
      body: typeof n.body === 'string' ? n.body.slice(0, 800) : '',
    }));
    safeWriteJson(`${MCHART_NOTES_CACHE_PREFIX}${uid}`, trimmed);
  }
}

export function readCachedMchartStatuses(uid?: string | null): MchartStatus[] {
  if (!uid) return [];
  const parsed = safeReadJson<Array<Record<string, unknown>>>(`${MCHART_STATUSES_CACHE_PREFIX}${uid}`);
  if (!Array.isArray(parsed)) return [];
  const now = Date.now();
  return parsed
    .filter((d) => d && typeof d.id === 'string')
    .map((d) => ({
      ...(d as unknown as MchartStatus),
      mediaType: (d.mediaType === 'video' ? 'video' : 'image') as MchartStatus['mediaType'],
      privacy: (d.privacy === 'selected' ? 'selected' : 'members') as StatusPrivacyMode,
      createdAt: msToTs(d.createdAtMs),
      expiresAt: msToTs(d.expiresAtMs),
    }))
    .filter((s) => !s.expiresAt || s.expiresAt.toMillis() > now);
}

export function writeCachedMchartStatuses(
  uid: string | null | undefined,
  statuses: MchartStatus[]
): void {
  if (!uid) return;
  const now = Date.now();
  const compact = statuses
    .filter((s) => !s.expiresAt || s.expiresAt.toMillis() > now)
    .slice(0, 30)
    .map((s) => ({
      ...s,
      createdAt: null,
      expiresAt: null,
      createdAtMs: tsToMs(s.createdAt),
      expiresAtMs: tsToMs(s.expiresAt),
    }));
  safeWriteJson(`${MCHART_STATUSES_CACHE_PREFIX}${uid}`, compact);
}

export function readCachedMemberDirectory(uid?: string | null): MemberDirectoryCandidate[] {
  if (!uid) return [];
  const parsed = safeReadJson<Array<Record<string, unknown>>>(`${MEMBER_DIRECTORY_CACHE_PREFIX}${uid}`);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((d) => d && typeof d.uid === 'string')
    .map((d) => ({
      uid: String(d.uid),
      displayName: String(d.displayName || 'Mwanachama'),
      photoURL: typeof d.photoURL === 'string' ? d.photoURL : '',
      verificationBadge: normalizeVerificationBadge(d.verificationBadge),
    }));
}

export function writeCachedMemberDirectory(
  uid: string | null | undefined,
  list: MemberDirectoryCandidate[]
): void {
  if (!uid) return;
  const compact = list.slice(0, 200).map((m) => ({
    uid: m.uid,
    displayName: m.displayName,
    photoURL: m.photoURL,
    verificationBadge: m.verificationBadge || 'none',
  }));
  if (!safeWriteJson(`${MEMBER_DIRECTORY_CACHE_PREFIX}${uid}`, compact)) {
    safeWriteJson(`${MEMBER_DIRECTORY_CACHE_PREFIX}${uid}`, compact.slice(0, 80));
  }
}

export function readCachedGroupMemberships(uid?: string | null): UserGroupMembershipIndex[] {
  if (!uid) return [];
  const parsed = safeReadJson<Array<Record<string, unknown>>>(
    `${GROUP_MEMBERSHIPS_CACHE_PREFIX}${uid}`
  );
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((d) => d && typeof d.groupId === 'string')
    .map((d) => ({
      groupId: String(d.groupId),
      userId: String(d.userId || uid),
      groupName: String(d.groupName || 'Group'),
      groupPhotoUrl: String(d.groupPhotoUrl || ''),
      description: String(d.description || ''),
      inviteCode: String(d.inviteCode || ''),
      role: (d.role as ChatGroupMemberRole) || 'member',
      status: (d.status as ChatGroupMemberStatus) || 'active',
      hiddenFromList: Boolean(d.hiddenFromList),
      lastMessageText: String(d.lastMessageText || ''),
      lastSenderName: String(d.lastSenderName || ''),
      lastMessageAt: msToTs(d.lastMessageAtMs),
      unreadCount: Number(d.unreadCount || 0),
      updatedAt: msToTs(d.updatedAtMs),
    }));
}

export function writeCachedGroupMemberships(
  uid: string | null | undefined,
  list: UserGroupMembershipIndex[]
): void {
  if (!uid) return;
  const compact = list.slice(0, 30).map((m) => ({
    ...m,
    lastMessageAt: null,
    updatedAt: null,
    lastMessageAtMs: tsToMs(m.lastMessageAt),
    updatedAtMs: tsToMs(m.updatedAt),
  }));
  safeWriteJson(`${GROUP_MEMBERSHIPS_CACHE_PREFIX}${uid}`, compact);
}
