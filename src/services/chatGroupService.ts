import { User } from 'firebase/auth';
import {
  Timestamp,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  handleSnapshotObserverError,
  OperationType,
} from '../firebase';
import {
  ChatAttachmentType,
  ChatGroup,
  ChatGroupJoinRequest,
  ChatGroupMember,
  ChatGroupMemberRole,
  ChatGroupPermissions,
  ChatMessage,
  DEFAULT_CHAT_GROUP_PERMISSIONS,
  GroupInvitePreview,
  MemberDirectoryCandidate,
  UserGroupMembershipIndex,
  UserMchatPrefs,
  UserProfile,
} from '../types';
import { sanitizeTextInput } from '../utils/formatters';
import {
  DEFAULT_MCHAT_THEME_ID,
  readLocalUserMchatTheme,
  writeLocalUserMchatTheme,
} from '../utils/mchatThemes';
import { isFirestoreChatFileUrl } from './chatFileStorage';

export const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;

export function normalizeUsernameInput(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '');
}

export function isValidUsernameFormat(raw: string): boolean {
  return USERNAME_REGEX.test(normalizeUsernameInput(raw));
}

export function buildUsernameShareUrl(username: string): string {
  const clean = normalizeUsernameInput(username);
  if (!clean) return typeof window !== 'undefined' ? window.location.origin : '';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?u=${encodeURIComponent(clean)}`;
}

export function buildGroupInviteUrl(inviteCode: string): string {
  const clean = (inviteCode || '').trim();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?g=${encodeURIComponent(clean || 'malosha')}`;
}

export function generateGroupInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let out = 'mlf_';
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function isUsernameAvailable(
  rawUsername: string,
  currentUid?: string
): Promise<boolean> {
  const clean = normalizeUsernameInput(rawUsername);
  if (!USERNAME_REGEX.test(clean)) return false;
  const snap = await getDoc(doc(db, 'usernames', clean));
  if (!snap.exists()) return true;
  return Boolean(currentUid && snap.data().uid === currentUid);
}

export async function claimUsername(
  user: User,
  rawUsername: string,
  currentProfile?: UserProfile | null
): Promise<string> {
  const clean = normalizeUsernameInput(rawUsername);
  if (!USERNAME_REGEX.test(clean)) {
    throw new Error(
      'Username lazima iwe na herufi ndogo, namba au (_) kati ya herufi 3 hadi 24 (mfano: juma_255).'
    );
  }

  const targetRef = doc(db, 'usernames', clean);
  const existingSnap = await getDoc(targetRef);
  if (existingSnap.exists() && existingSnap.data().uid !== user.uid) {
    throw new Error(`@${clean} tayari inatumiwa na mtu mwingine. Jaribu nyingine.`);
  }

  const displayName =
    sanitizeTextInput(currentProfile?.displayName || user.displayName || 'Mwanachama', 80) ||
    'Mwanachama';
  const photoURL = sanitizeTextInput(
    currentProfile?.photoURL || user.photoURL || '',
    500
  );
  const oldUsername = normalizeUsernameInput(currentProfile?.username || '');

  const batch = writeBatch(db);
  if (!existingSnap.exists()) {
    batch.set(targetRef, {
      username: clean,
      uid: user.uid,
      displayName,
      photoURL,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(targetRef, {
      displayName,
      photoURL,
      updatedAt: serverTimestamp(),
    });
  }

  if (oldUsername && oldUsername !== clean) {
    batch.delete(doc(db, 'usernames', oldUsername));
  }

  batch.update(doc(db, 'users', user.uid), {
    username: clean,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  // Best-effort sync to member_directory
  try {
    const dirSnap = await getDoc(doc(db, 'member_directory', user.uid));
    if (dirSnap.exists()) {
      await updateDoc(doc(db, 'member_directory', user.uid), {
        username: clean,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal mirror sync
  }

  return clean;
}

export async function resolveUsernameToMember(
  rawUsername: string
): Promise<MemberDirectoryCandidate | null> {
  const clean = normalizeUsernameInput(rawUsername);
  if (!USERNAME_REGEX.test(clean)) return null;
  try {
    const snap = await getDoc(doc(db, 'usernames', clean));
    if (!snap.exists()) return null;
    const d = snap.data();
    const uid = String(d.uid || '').trim();
    if (!uid) return null;
    let displayName = String(d.displayName || 'Mwanachama');
    let photoURL = String(d.photoURL || '');
    let verificationBadge: MemberDirectoryCandidate['verificationBadge'];
    try {
      const userSnap = await getDoc(doc(db, 'users', uid));
      if (userSnap.exists()) {
        const ud = userSnap.data();
        if (typeof ud.displayName === 'string' && ud.displayName.trim()) {
          displayName = ud.displayName.trim();
        }
        if (typeof ud.photoURL === 'string') {
          photoURL = ud.photoURL;
        }
        verificationBadge = ud.verificationBadge;
      }
    } catch {
      // Non-fatal enrichment
    }
    return {
      uid,
      displayName,
      username: clean,
      photoURL,
      verificationBadge,
    };
  } catch {
    return null;
  }
}

const PRIVATE_CHAT_LOCK_STORAGE_PREFIX = 'malosha_mchat_dm_lock_v1_';

function readLocalPrivateChatLock(uid?: string | null): { enabled: boolean; hash: string } {
  if (!uid || typeof window === 'undefined') return { enabled: false, hash: '' };
  try {
    const raw = window.localStorage.getItem(`${PRIVATE_CHAT_LOCK_STORAGE_PREFIX}${uid}`);
    if (!raw) return { enabled: false, hash: '' };
    const parsed = JSON.parse(raw) as { enabled?: unknown; hash?: unknown };
    const hash = typeof parsed.hash === 'string' && /^[a-f0-9]{64}$/.test(parsed.hash) ? parsed.hash : '';
    const enabled = Boolean(parsed.enabled) && hash.length === 64;
    return { enabled, hash };
  } catch {
    return { enabled: false, hash: '' };
  }
}

function writeLocalPrivateChatLock(uid: string | undefined | null, enabled: boolean, hash: string): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    const cleanHash = /^[a-f0-9]{64}$/.test(hash) ? hash : '';
    window.localStorage.setItem(
      `${PRIVATE_CHAT_LOCK_STORAGE_PREFIX}${uid}`,
      JSON.stringify({ enabled: Boolean(enabled) && cleanHash.length === 64, hash: cleanHash })
    );
  } catch {
    // ignore storage errors
  }
}

export async function hashPrivateChatPassword(password: string, uid: string): Promise<string> {
  const clean = password.trim();
  if (!clean || !uid) return '';
  const encoder = new TextEncoder();
  const data = encoder.encode(`malosha_dm_lock_v1:${uid}:${clean}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic 64-hex fallback when crypto.subtle is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < data.length; i += 1) {
    h1 ^= data[i];
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= data[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const partA = h1.toString(16).padStart(8, '0');
  const partB = h2.toString(16).padStart(8, '0');
  return `${partA}${partB}${partA}${partB}${partA}${partB}${partA}${partB}`.slice(0, 64);
}

export function subscribeUserMchatPrefs(
  uid: string,
  onChange: (prefs: UserMchatPrefs) => void
): () => void {
  const localTheme = readLocalUserMchatTheme(uid);
  const localLock = readLocalPrivateChatLock(uid);
  const ref = doc(db, 'users', uid, 'private', 'mchat_prefs');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange({
          themeId: localTheme || DEFAULT_MCHAT_THEME_ID,
          hideCommunityGroup: false,
          leftCommunityGroup: false,
          privateChatLockEnabled: localLock.enabled,
          privateChatLockHash: localLock.hash,
        });
        return;
      }
      const d = snap.data();
      const themeId = typeof d.themeId === 'string' && d.themeId ? d.themeId : localTheme;
      writeLocalUserMchatTheme(uid, themeId);
      const lockHash =
        typeof d.privateChatLockHash === 'string' && /^[a-f0-9]{64}$/.test(d.privateChatLockHash)
          ? d.privateChatLockHash
          : '';
      const lockEnabled = Boolean(d.privateChatLockEnabled) && lockHash.length === 64;
      writeLocalPrivateChatLock(uid, lockEnabled, lockHash);
      onChange({
        themeId,
        hideCommunityGroup: Boolean(d.hideCommunityGroup),
        leftCommunityGroup: Boolean(d.leftCommunityGroup),
        privateChatLockEnabled: lockEnabled,
        privateChatLockHash: lockHash,
        updatedAt: d.updatedAt || null,
      });
    },
    () => {
      onChange({
        themeId: localTheme || DEFAULT_MCHAT_THEME_ID,
        hideCommunityGroup: false,
        leftCommunityGroup: false,
        privateChatLockEnabled: localLock.enabled,
        privateChatLockHash: localLock.hash,
      });
    }
  );
}

export async function savePrivateChatLock(
  uid: string,
  opts: { enabled: boolean; passwordHash: string }
): Promise<void> {
  if (!uid) return;
  const themeId = readLocalUserMchatTheme(uid) || DEFAULT_MCHAT_THEME_ID;
  const cleanHash =
    opts.enabled && /^[a-f0-9]{64}$/.test(opts.passwordHash) ? opts.passwordHash : '';
  const enabled = Boolean(opts.enabled) && cleanHash.length === 64;
  writeLocalPrivateChatLock(uid, enabled, cleanHash);
  await setDoc(
    doc(db, 'users', uid, 'private', 'mchat_prefs'),
    {
      themeId,
      privateChatLockEnabled: enabled,
      privateChatLockHash: cleanHash,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function saveUserMchatTheme(uid: string, themeId: string): Promise<void> {
  if (!uid) return;
  writeLocalUserMchatTheme(uid, themeId);
  await setDoc(
    doc(db, 'users', uid, 'private', 'mchat_prefs'),
    {
      themeId: sanitizeTextInput(themeId, 48) || DEFAULT_MCHAT_THEME_ID,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function setCommunityGroupLeaveState(
  uid: string,
  opts: { leftCommunityGroup: boolean; hideCommunityGroup: boolean }
): Promise<void> {
  if (!uid) return;
  const themeId = readLocalUserMchatTheme(uid) || DEFAULT_MCHAT_THEME_ID;
  await setDoc(
    doc(db, 'users', uid, 'private', 'mchat_prefs'),
    {
      themeId,
      leftCommunityGroup: Boolean(opts.leftCommunityGroup),
      hideCommunityGroup: Boolean(opts.hideCommunityGroup),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

function parseChatGroupDoc(id: string, d: Record<string, unknown>): ChatGroup {
  const permsRaw = (d.permissions && typeof d.permissions === 'object' ? d.permissions : {}) as Record<
    string,
    unknown
  >;
  return {
    groupId: String(d.groupId || id),
    name: String(d.name || 'Kundi Jipya'),
    description: typeof d.description === 'string' ? d.description : '',
    photoURL: typeof d.photoURL === 'string' ? d.photoURL : '',
    inviteCode: String(d.inviteCode || id),
    creatorId: String(d.creatorId || ''),
    creatorName: String(d.creatorName || 'Mwanachama'),
    disappearAfterSeconds: Math.max(0, Number(d.disappearAfterSeconds || 0)),
    permissions: {
      editInfo: permsRaw.editInfo === 'all' ? 'all' : 'admins',
      sendMessages: permsRaw.sendMessages === 'admins' ? 'admins' : 'all',
      addMembers: permsRaw.addMembers === 'all' ? 'all' : 'admins',
      approveNewMembers: Boolean(permsRaw.approveNewMembers),
    },
    membersCount: Math.max(1, Number(d.membersCount || 1)),
    lastMessageText: typeof d.lastMessageText === 'string' ? d.lastMessageText : '',
    lastSenderName: typeof d.lastSenderName === 'string' ? d.lastSenderName : '',
    lastSenderId: typeof d.lastSenderId === 'string' ? d.lastSenderId : '',
    lastMessageAt: (d.lastMessageAt as Timestamp | null) || null,
    isBurned: Boolean(d.isBurned),
    burnedReason: typeof d.burnedReason === 'string' ? d.burnedReason : '',
    burnedAt: (d.burnedAt as Timestamp | null) || null,
    burnedBy: typeof d.burnedBy === 'string' ? d.burnedBy : '',
    createdAt: (d.createdAt as Timestamp | null) || null,
    updatedAt: (d.updatedAt as Timestamp | null) || null,
  };
}

export function subscribeAllChatGroupsForOwner(
  onChange: (groups: ChatGroup[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'chat_groups';
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      onChange(snap.docs.map((d) => parseChatGroupDoc(d.id, d.data())));
    },
    (err) => {
      handleSnapshotObserverError(err, OperationType.LIST, path, onError);
    }
  );
}

export async function burnChatGroup(
  group: ChatGroup,
  adminUid: string,
  reason: string
): Promise<void> {
  const cleanReason = sanitizeTextInput(reason, 300);
  if (!cleanReason || cleanReason.length < 3) {
    throw new Error('Tafadhali andika sababu ya kufunga (Burn ❤️‍🔥) kundi hili.');
  }
  const batch = writeBatch(db);
  batch.update(doc(db, 'chat_groups', group.groupId), {
    isBurned: true,
    burnedReason: cleanReason,
    burnedAt: serverTimestamp(),
    burnedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
  if (group.inviteCode && group.inviteCode.toLowerCase() !== 'malosha') {
    batch.set(
      doc(db, 'group_invites', group.inviteCode),
      {
        inviteCode: group.inviteCode,
        groupId: group.groupId,
        groupName: group.name,
        description: group.description,
        photoURL: group.photoURL,
        membersCount: group.membersCount,
        approveNewMembers: group.permissions.approveNewMembers,
        creatorName: group.creatorName,
        isBurned: true,
        burnedReason: cleanReason,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }
  await batch.commit();
}

export async function unburnChatGroup(group: ChatGroup): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'chat_groups', group.groupId), {
    isBurned: false,
    burnedReason: '',
    burnedAt: null,
    burnedBy: '',
    updatedAt: serverTimestamp(),
  });
  if (group.inviteCode && group.inviteCode.toLowerCase() !== 'malosha') {
    batch.set(
      doc(db, 'group_invites', group.inviteCode),
      {
        inviteCode: group.inviteCode,
        groupId: group.groupId,
        groupName: group.name,
        description: group.description,
        photoURL: group.photoURL,
        membersCount: group.membersCount,
        approveNewMembers: group.permissions.approveNewMembers,
        creatorName: group.creatorName,
        isBurned: false,
        burnedReason: '',
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }
  await batch.commit();
}

export async function createChatGroup(
  user: User,
  creatorDisplayName: string,
  creatorPhotoURL: string,
  input: {
    name: string;
    description: string;
    photoURL?: string;
    permissions?: Partial<ChatGroupPermissions>;
    initialMembers?: MemberDirectoryCandidate[];
    username?: string;
  }
): Promise<ChatGroup> {
  const cleanName = sanitizeTextInput(input.name, 100);
  if (cleanName.length < 2) {
    throw new Error('Jina la kundi lazima liwe na angalau herufi 2.');
  }
  const cleanDesc = sanitizeTextInput(input.description || '', 600);
  const cleanPhoto = sanitizeTextInput(input.photoURL || '', 500);
  const cleanCreatorName = sanitizeTextInput(creatorDisplayName || 'Mwanachama', 80) || 'Mwanachama';
  const cleanCreatorPhoto = sanitizeTextInput(creatorPhotoURL || '', 500);
  const inviteCode = generateGroupInviteCode();
  const groupRef = doc(collection(db, 'chat_groups'));
  const groupId = groupRef.id;

  const permissions: ChatGroupPermissions = {
    editInfo: input.permissions?.editInfo === 'all' ? 'all' : 'admins',
    sendMessages: input.permissions?.sendMessages === 'admins' ? 'admins' : 'all',
    addMembers: input.permissions?.addMembers === 'all' ? 'all' : 'admins',
    approveNewMembers: Boolean(input.permissions?.approveNewMembers),
  };

  const batch = writeBatch(db);
  batch.set(groupRef, {
    groupId,
    name: cleanName,
    description: cleanDesc,
    photoURL: cleanPhoto,
    inviteCode,
    creatorId: user.uid,
    creatorName: cleanCreatorName,
    disappearAfterSeconds: 0,
    permissions,
    membersCount: 1,
    lastMessageText: `${cleanCreatorName} ameunda kundi hili`,
    lastSenderName: cleanCreatorName,
    lastSenderId: user.uid,
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'chat_groups', groupId, 'members', user.uid), {
    groupId,
    userId: user.uid,
    displayName: cleanCreatorName,
    ...(input.username ? { username: normalizeUsernameInput(input.username) } : {}),
    photoURL: cleanCreatorPhoto,
    role: 'owner' as ChatGroupMemberRole,
    status: 'active',
    hiddenFromList: false,
    joinedAt: serverTimestamp(),
    lastReadAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'users', user.uid, 'group_memberships', groupId), {
    groupId,
    userId: user.uid,
    groupName: cleanName,
    groupPhotoUrl: cleanPhoto,
    description: cleanDesc,
    inviteCode,
    role: 'owner' as ChatGroupMemberRole,
    status: 'active',
    hiddenFromList: false,
    lastMessageText: `${cleanCreatorName} ameunda kundi hili`,
    lastSenderName: cleanCreatorName,
    lastMessageAt: serverTimestamp(),
    unreadCount: 0,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'group_invites', inviteCode), {
    inviteCode,
    groupId,
    groupName: cleanName,
    description: cleanDesc,
    photoURL: cleanPhoto,
    membersCount: 1,
    approveNewMembers: permissions.approveNewMembers,
    creatorName: cleanCreatorName,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  const createdGroup: ChatGroup = {
    groupId,
    name: cleanName,
    description: cleanDesc,
    photoURL: cleanPhoto,
    inviteCode,
    creatorId: user.uid,
    creatorName: cleanCreatorName,
    disappearAfterSeconds: 0,
    permissions,
    membersCount: 1,
    lastMessageText: `${cleanCreatorName} ameunda kundi hili`,
    lastSenderName: cleanCreatorName,
    lastSenderId: user.uid,
    lastMessageAt: null,
    createdAt: null,
    updatedAt: null,
  };

  if (input.initialMembers && input.initialMembers.length > 0) {
    const others = input.initialMembers.filter((m) => m.uid && m.uid !== user.uid);
    if (others.length > 0) {
      await addMembersToChatGroup(createdGroup, others);
      createdGroup.membersCount = 1 + others.length;
    }
  }

  return createdGroup;
}

export function subscribeUserGroupMemberships(
  uid: string,
  onChange: (items: UserGroupMembershipIndex[]) => void
): () => void {
  const q = query(collection(db, 'users', uid, 'group_memberships'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: UserGroupMembershipIndex[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            groupId: String(data.groupId || d.id),
            userId: String(data.userId || uid),
            groupName: String(data.groupName || 'Kundi'),
            groupPhotoUrl: typeof data.groupPhotoUrl === 'string' ? data.groupPhotoUrl : '',
            description: typeof data.description === 'string' ? data.description : '',
            inviteCode: String(data.inviteCode || ''),
            role: (data.role as ChatGroupMemberRole) || 'member',
            status:
              data.status === 'left' || data.status === 'kicked' ? data.status : 'active',
            hiddenFromList: Boolean(data.hiddenFromList),
            lastMessageText:
              typeof data.lastMessageText === 'string' ? data.lastMessageText : '',
            lastSenderName:
              typeof data.lastSenderName === 'string' ? data.lastSenderName : '',
            lastMessageAt: (data.lastMessageAt as Timestamp | null) || null,
            unreadCount: Number(data.unreadCount || 0),
            updatedAt: (data.updatedAt as Timestamp | null) || null,
          };
        })
        .filter((item) => !item.hiddenFromList && item.status !== 'kicked');

      list.sort((a, b) => {
        const msA = a.lastMessageAt ? a.lastMessageAt.toMillis() : a.updatedAt ? a.updatedAt.toMillis() : 0;
        const msB = b.lastMessageAt ? b.lastMessageAt.toMillis() : b.updatedAt ? b.updatedAt.toMillis() : 0;
        return msB - msA;
      });
      onChange(list);
    },
    () => onChange([])
  );
}

export function subscribeChatGroup(
  groupId: string,
  onChange: (group: ChatGroup | null) => void
): () => void {
  return onSnapshot(
    doc(db, 'chat_groups', groupId),
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(parseChatGroupDoc(snap.id, snap.data()));
    },
    () => onChange(null)
  );
}

export function subscribeChatGroupMembers(
  groupId: string,
  onChange: (members: ChatGroupMember[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'chat_groups', groupId, 'members'),
    (snap) => {
      const list: ChatGroupMember[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          groupId: String(data.groupId || groupId),
          userId: String(data.userId || d.id),
          displayName: String(data.displayName || 'Mwanachama'),
          username: typeof data.username === 'string' ? data.username : undefined,
          photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
          role:
            data.role === 'owner' || data.role === 'admin' ? data.role : 'member',
          status:
            data.status === 'left' || data.status === 'kicked' ? data.status : 'active',
          hiddenFromList: Boolean(data.hiddenFromList),
          joinedAt: (data.joinedAt as Timestamp | null) || null,
          lastReadAt: (data.lastReadAt as Timestamp | null) || null,
          updatedAt: (data.updatedAt as Timestamp | null) || null,
        };
      });
      list.sort((a, b) => {
        const rank = (r: ChatGroupMemberRole) => (r === 'owner' ? 0 : r === 'admin' ? 1 : 2);
        const diff = rank(a.role) - rank(b.role);
        return diff !== 0 ? diff : a.displayName.localeCompare(b.displayName);
      });
      onChange(list);
    },
    () => onChange([])
  );
}

export function subscribeChatGroupJoinRequests(
  groupId: string,
  onChange: (reqs: ChatGroupJoinRequest[]) => void
): () => void {
  const q = query(
    collection(db, 'chat_groups', groupId, 'join_requests'),
    where('status', '==', 'pending')
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatGroupJoinRequest[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          groupId: String(data.groupId || groupId),
          userId: String(data.userId || d.id),
          displayName: String(data.displayName || 'Mwanachama'),
          photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
          note: typeof data.note === 'string' ? data.note : '',
          status: 'pending',
          createdAt: (data.createdAt as Timestamp | null) || null,
          updatedAt: (data.updatedAt as Timestamp | null) || null,
        };
      });
      onChange(list);
    },
    () => onChange([])
  );
}

export function subscribeChatGroupMessages(
  groupId: string,
  onChange: (msgs: ChatMessage[]) => void
): () => void {
  const q = query(
    collection(db, 'chat_groups', groupId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(180)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ChatMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderId: String(data.senderId || ''),
            senderName: String(data.senderName || 'Mwanachama'),
            senderPhoto: typeof data.senderPhoto === 'string' ? data.senderPhoto : '',
            text: typeof data.text === 'string' ? data.text : '',
            attachmentType: (data.attachmentType as ChatAttachmentType) || 'none',
            attachmentUrl: typeof data.attachmentUrl === 'string' ? data.attachmentUrl : '',
            attachmentName: typeof data.attachmentName === 'string' ? data.attachmentName : '',
            attachmentSize: Number(data.attachmentSize || 0),
            attachmentMime: typeof data.attachmentMime === 'string' ? data.attachmentMime : '',
            audioDurationSec:
              data.audioDurationSec !== undefined ? Number(data.audioDurationSec) : undefined,
            replyToId: typeof data.replyToId === 'string' ? data.replyToId : '',
            replyToSenderName:
              typeof data.replyToSenderName === 'string' ? data.replyToSenderName : '',
            replyToPreview: typeof data.replyToPreview === 'string' ? data.replyToPreview : '',
            reactions:
              data.reactions && typeof data.reactions === 'object' ? data.reactions : undefined,
            isEdited: Boolean(data.isEdited),
            forwardedFromName:
              typeof data.forwardedFromName === 'string' ? data.forwardedFromName : undefined,
            isDeleted: Boolean(data.isDeleted),
            deletedForUids: Array.isArray(data.deletedForUids) ? data.deletedForUids : undefined,
            createdAt: (data.createdAt as Timestamp | null) || null,
            updatedAt: (data.updatedAt as Timestamp | null) || null,
          };
        })
        .reverse();
      onChange(list);
    },
    () => onChange([])
  );
}

export function generateCustomGroupMessageId(groupId: string): string {
  return doc(collection(db, 'chat_groups', groupId, 'messages')).id;
}

export async function sendGroupChatMessage(
  groupId: string,
  user: User,
  displayName: string,
  input: {
    customId?: string;
    text: string;
    attachmentType?: ChatAttachmentType;
    attachmentUrl?: string;
    attachmentName?: string;
    attachmentSize?: number;
    attachmentMime?: string;
    audioDurationSec?: number;
    replyToId?: string;
    replyToSenderName?: string;
    replyToPreview?: string;
    forwardedFromName?: string;
  }
): Promise<string> {
  const text = sanitizeTextInput(input.text, 2000);
  const attachmentType: ChatAttachmentType =
    input.attachmentType === 'image' ||
    input.attachmentType === 'document' ||
    input.attachmentType === 'audio'
      ? input.attachmentType
      : 'none';
  const attachmentUrl =
    attachmentType === 'none' ? '' : sanitizeTextInput(input.attachmentUrl || '', 500);
  const attachmentName =
    attachmentType === 'none' ? '' : sanitizeTextInput(input.attachmentName || '', 140);
  const attachmentSize =
    attachmentType === 'none'
      ? 0
      : Math.max(0, Math.min(Math.floor(Number(input.attachmentSize || 0)), 15_728_640));
  const attachmentMime =
    attachmentType === 'none' ? '' : sanitizeTextInput(input.attachmentMime || '', 120);
  const audioDurationSec =
    attachmentType === 'audio'
      ? Math.max(0, Math.min(Math.round(Number(input.audioDurationSec || 0)), 600))
      : undefined;

  if (
    text.length === 0 &&
    (attachmentType === 'none' ||
      (!attachmentUrl.startsWith('https://') && !isFirestoreChatFileUrl(attachmentUrl)))
  ) {
    throw new Error('Andika ujumbe au ambatanisha picha/sauti/nyaraka kabla ya kutuma.');
  }

  const msgRef =
    input.customId && /^[a-zA-Z0-9_\-]+$/.test(input.customId)
      ? doc(db, 'chat_groups', groupId, 'messages', input.customId)
      : doc(collection(db, 'chat_groups', groupId, 'messages'));
  const senderLabel =
    sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const preview =
    text ||
    (attachmentType === 'audio'
      ? '🎤 Ujumbe wa sauti'
      : attachmentType === 'image'
        ? '📷 Picha'
        : `📄 ${attachmentName || 'Nyaraka'}`);

  const batch = writeBatch(db);
  batch.set(msgRef, {
    senderId: user.uid,
    senderName: senderLabel,
    senderPhoto: sanitizeTextInput(user.photoURL || '', 500),
    text,
    attachmentType,
    attachmentUrl,
    attachmentName,
    attachmentSize,
    attachmentMime,
    ...(audioDurationSec !== undefined ? { audioDurationSec } : {}),
    replyToId: sanitizeTextInput(input.replyToId || '', 128),
    replyToSenderName: sanitizeTextInput(input.replyToSenderName || '', 80),
    replyToPreview: sanitizeTextInput(input.replyToPreview || '', 160),
    ...(input.forwardedFromName
      ? { forwardedFromName: sanitizeTextInput(input.forwardedFromName, 80) }
      : {}),
    isDeleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'chat_groups', groupId), {
    lastMessageText: preview.slice(0, 220),
    lastSenderName: senderLabel,
    lastSenderId: user.uid,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'users', user.uid, 'group_memberships', groupId),
    {
      groupId,
      userId: user.uid,
      lastMessageText: preview.slice(0, 220),
      lastSenderName: senderLabel,
      lastMessageAt: serverTimestamp(),
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();
  return msgRef.id;
}

export async function editGroupChatMessage(
  groupId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const cleanText = sanitizeTextInput(newText, 2000);
  if (!cleanText) throw new Error('Ujumbe hauwezi kuwa mtupu.');
  await updateDoc(doc(db, 'chat_groups', groupId, 'messages', messageId), {
    text: cleanText,
    isEdited: true,
    updatedAt: serverTimestamp(),
  });
}

export async function softDeleteGroupChatMessage(
  groupId: string,
  messageId: string
): Promise<void> {
  await updateDoc(doc(db, 'chat_groups', groupId, 'messages', messageId), {
    isDeleted: true,
    text: '[Ujumbe huu umefutwa]',
    attachmentType: 'none',
    attachmentUrl: '',
    attachmentName: '',
    attachmentSize: 0,
    attachmentMime: '',
    updatedAt: serverTimestamp(),
  });
}

export async function deleteGroupChatMessageForMe(
  groupId: string,
  messageId: string,
  uid: string
): Promise<void> {
  if (!uid) return;
  await updateDoc(doc(db, 'chat_groups', groupId, 'messages', messageId), {
    deletedForUids: arrayUnion(uid),
    updatedAt: serverTimestamp(),
  });
}

export async function toggleGroupChatReaction(
  groupId: string,
  messageId: string,
  emoji: string,
  uid: string,
  currentReactions?: Record<string, string[]>
): Promise<void> {
  if (!uid || !emoji) return;
  const nextReactions: Record<string, string[]> = {};
  if (currentReactions && typeof currentReactions === 'object') {
    Object.entries(currentReactions).forEach(([k, arr]) => {
      if (Array.isArray(arr) && arr.length > 0) {
        const filtered = arr.filter((id) => id !== uid);
        if (filtered.length > 0) nextReactions[k] = filtered.slice(0, 200);
      }
    });
  }
  const alreadySame = Boolean(currentReactions?.[emoji]?.includes(uid));
  if (!alreadySame) {
    nextReactions[emoji] = [...(nextReactions[emoji] || []), uid].slice(0, 200);
  }
  await updateDoc(doc(db, 'chat_groups', groupId, 'messages', messageId), {
    reactions: nextReactions,
    updatedAt: serverTimestamp(),
  });
}

export async function markCustomGroupRead(groupId: string, uid: string): Promise<void> {
  if (!groupId || !uid) return;
  try {
    await Promise.all([
      updateDoc(doc(db, 'chat_groups', groupId, 'members', uid), {
        lastReadAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      updateDoc(doc(db, 'users', uid, 'group_memberships', groupId), {
        unreadCount: 0,
        updatedAt: serverTimestamp(),
      }),
    ]);
  } catch {
    // Non-fatal read cursor update
  }
}

export async function clearAllCustomGroupMessages(groupId: string): Promise<number> {
  const snap = await getDocs(collection(db, 'chat_groups', groupId, 'messages'));
  if (snap.empty) return 0;
  const docs = snap.docs;
  for (let i = 0; i < docs.length; i += 450) {
    const batch = writeBatch(db);
    docs.slice(i, i + 450).forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  return docs.length;
}

export async function updateChatGroupDetails(
  group: ChatGroup,
  patch: {
    name?: string;
    description?: string;
    photoURL?: string;
    disappearAfterSeconds?: number;
  },
  actorUid?: string
): Promise<void> {
  if (group.isBurned) {
    throw new Error(
      `Kundi hili limefungwa (Burn ❤️‍🔥): ${group.burnedReason || 'Limezimwa na mmiliki.'}`
    );
  }
  const nextName =
    patch.name !== undefined ? sanitizeTextInput(patch.name, 100) || group.name : group.name;
  const nextDesc =
    patch.description !== undefined
      ? sanitizeTextInput(patch.description, 600)
      : group.description;
  const nextPhoto =
    patch.photoURL !== undefined ? sanitizeTextInput(patch.photoURL, 500) : group.photoURL;
  const nextDisappear =
    patch.disappearAfterSeconds !== undefined
      ? Math.max(0, Math.min(2592000, Math.floor(patch.disappearAfterSeconds)))
      : group.disappearAfterSeconds;

  const batch = writeBatch(db);
  batch.update(doc(db, 'chat_groups', group.groupId), {
    name: nextName,
    description: nextDesc,
    photoURL: nextPhoto,
    disappearAfterSeconds: nextDisappear,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'group_invites', group.inviteCode),
    {
      inviteCode: group.inviteCode,
      groupId: group.groupId,
      groupName: nextName,
      description: nextDesc,
      photoURL: nextPhoto,
      membersCount: group.membersCount,
      approveNewMembers: group.permissions.approveNewMembers,
      creatorName: group.creatorName,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  if (actorUid) {
    batch.set(
      doc(db, 'users', actorUid, 'group_memberships', group.groupId),
      {
        groupId: group.groupId,
        userId: actorUid,
        groupName: nextName,
        groupPhotoUrl: nextPhoto,
        description: nextDesc,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }
  await batch.commit();
}

export async function updateChatGroupPermissions(
  group: ChatGroup,
  permissions: ChatGroupPermissions
): Promise<void> {
  if (group.isBurned) {
    throw new Error(
      `Kundi hili limefungwa (Burn ❤️‍🔥): ${group.burnedReason || 'Limezimwa na mmiliki.'}`
    );
  }
  const cleanPerms: ChatGroupPermissions = {
    editInfo: permissions.editInfo === 'all' ? 'all' : 'admins',
    sendMessages: permissions.sendMessages === 'admins' ? 'admins' : 'all',
    addMembers: permissions.addMembers === 'all' ? 'all' : 'admins',
    approveNewMembers: Boolean(permissions.approveNewMembers),
  };

  const batch = writeBatch(db);
  batch.update(doc(db, 'chat_groups', group.groupId), {
    permissions: cleanPerms,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'group_invites', group.inviteCode),
    {
      inviteCode: group.inviteCode,
      groupId: group.groupId,
      groupName: group.name,
      description: group.description,
      photoURL: group.photoURL,
      membersCount: group.membersCount,
      approveNewMembers: cleanPerms.approveNewMembers,
      creatorName: group.creatorName,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  await batch.commit();
}

export async function setGroupMemberAdminRole(
  groupId: string,
  targetUid: string,
  makeAdmin: boolean
): Promise<void> {
  const nextRole: ChatGroupMemberRole = makeAdmin ? 'admin' : 'member';
  const batch = writeBatch(db);
  batch.update(doc(db, 'chat_groups', groupId, 'members', targetUid), {
    role: nextRole,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'users', targetUid, 'group_memberships', groupId),
    {
      groupId,
      userId: targetUid,
      role: nextRole,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  await batch.commit();
}

export async function kickGroupMember(
  groupId: string,
  targetUid: string,
  restore = false
): Promise<void> {
  const nextStatus = restore ? 'active' : 'kicked';
  const batch = writeBatch(db);
  batch.update(doc(db, 'chat_groups', groupId, 'members', targetUid), {
    status: nextStatus,
    hiddenFromList: !restore,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'users', targetUid, 'group_memberships', groupId),
    {
      groupId,
      userId: targetUid,
      status: nextStatus,
      hiddenFromList: !restore,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  batch.update(doc(db, 'chat_groups', groupId), {
    membersCount: increment(restore ? 1 : -1),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
}

export async function addMembersToChatGroup(
  group: ChatGroup,
  candidates: MemberDirectoryCandidate[]
): Promise<number> {
  if (group.isBurned) {
    throw new Error(
      `Kundi hili limefungwa (Burn ❤️‍🔥): ${group.burnedReason || 'Limezimwa na mmiliki.'}`
    );
  }
  const unique = candidates.filter((c) => Boolean(c.uid));
  if (unique.length === 0) return 0;

  let addedCount = 0;
  for (let i = 0; i < unique.length; i += 20) {
    const chunk = unique.slice(i, i + 20);
    const existingChecks = await Promise.all(
      chunk.map((c) => getDoc(doc(db, 'chat_groups', group.groupId, 'members', c.uid)))
    );

    const batch = writeBatch(db);
    let chunkAdds = 0;
    chunk.forEach((candidate, idx) => {
      const snap = existingChecks[idx];
      const safeName = sanitizeTextInput(candidate.displayName || 'Mwanachama', 80) || 'Mwanachama';
      const safePhoto = sanitizeTextInput(candidate.photoURL || '', 500);
      const memberRef = doc(db, 'chat_groups', group.groupId, 'members', candidate.uid);
      const indexRef = doc(db, 'users', candidate.uid, 'group_memberships', group.groupId);

      if (snap.exists()) {
        const curStatus = snap.data().status;
        if (curStatus === 'active') return;
        batch.update(memberRef, {
          status: 'active',
          hiddenFromList: false,
          displayName: safeName,
          photoURL: safePhoto,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(memberRef, {
          groupId: group.groupId,
          userId: candidate.uid,
          displayName: safeName,
          ...(candidate.username ? { username: candidate.username } : {}),
          photoURL: safePhoto,
          role: 'member' as ChatGroupMemberRole,
          status: 'active',
          hiddenFromList: false,
          joinedAt: serverTimestamp(),
          lastReadAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(
        indexRef,
        {
          groupId: group.groupId,
          userId: candidate.uid,
          groupName: group.name,
          groupPhotoUrl: group.photoURL,
          description: group.description,
          inviteCode: group.inviteCode,
          role: snap.exists() && snap.data().role === 'admin' ? 'admin' : 'member',
          status: 'active',
          hiddenFromList: false,
          lastMessageText: group.lastMessageText,
          lastSenderName: group.lastSenderName,
          lastMessageAt: group.lastMessageAt || serverTimestamp(),
          unreadCount: 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      chunkAdds += 1;
    });

    if (chunkAdds > 0) {
      batch.update(doc(db, 'chat_groups', group.groupId), {
        membersCount: increment(chunkAdds),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      addedCount += chunkAdds;
    }
  }
  return addedCount;
}

export async function fetchGroupInvitePreview(
  inviteCode: string
): Promise<GroupInvitePreview | null> {
  const clean = (inviteCode || '').trim();
  if (!clean) return null;
  if (clean.toLowerCase() === 'malosha') {
    return null; // Handled directly by community flagship settings
  }
  try {
    const snap = await getDoc(doc(db, 'group_invites', clean));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      inviteCode: String(d.inviteCode || clean),
      groupId: String(d.groupId || ''),
      groupName: String(d.groupName || 'Kundi la Mchat'),
      description: typeof d.description === 'string' ? d.description : '',
      photoURL: typeof d.photoURL === 'string' ? d.photoURL : '',
      membersCount: Math.max(1, Number(d.membersCount || 1)),
      approveNewMembers: Boolean(d.approveNewMembers),
      creatorName: typeof d.creatorName === 'string' ? d.creatorName : undefined,
      isBurned: Boolean(d.isBurned),
      burnedReason: typeof d.burnedReason === 'string' ? d.burnedReason : '',
    };
  } catch {
    return null;
  }
}

export async function checkUserMembershipInCustomGroup(
  groupId: string,
  uid: string
): Promise<'active' | 'left' | 'kicked' | 'none'> {
  if (!groupId || !uid) return 'none';
  try {
    const snap = await getDoc(doc(db, 'chat_groups', groupId, 'members', uid));
    if (!snap.exists()) return 'none';
    const st = snap.data().status;
    return st === 'active' || st === 'left' || st === 'kicked' ? st : 'none';
  } catch {
    return 'none';
  }
}

export async function joinChatGroupViaInvite(
  inviteCode: string,
  user: User,
  displayName: string,
  photoURL: string,
  username?: string
): Promise<{
  outcome: 'joined' | 'already_active' | 'pending_approval';
  groupId: string;
}> {
  const preview = await fetchGroupInvitePreview(inviteCode);
  if (!preview || !preview.groupId) {
    throw new Error('Kiungo hiki cha mwaliko hakipatikani au kimeisha muda.');
  }

  const groupSnap = await getDoc(doc(db, 'chat_groups', preview.groupId));
  if (!groupSnap.exists()) {
    throw new Error('Kundi hili halipo tena.');
  }
  const group = parseChatGroupDoc(groupSnap.id, groupSnap.data());
  if (group.isBurned) {
    throw new Error(
      `Kundi hili limefungwa (Burn ❤️‍🔥) na mmiliki: ${group.burnedReason || 'Haliruhusiwi tena.'}`
    );
  }

  const memberRef = doc(db, 'chat_groups', group.groupId, 'members', user.uid);
  const memberSnap = await getDoc(memberRef);

  if (memberSnap.exists()) {
    const existingStatus = memberSnap.data().status;
    if (existingStatus === 'kicked') {
      throw new Error('Umeondolewa kwenye kundi hili na msimamizi.');
    }
    if (existingStatus === 'active') {
      if (memberSnap.data().hiddenFromList) {
        const batch = writeBatch(db);
        batch.update(memberRef, {
          hiddenFromList: false,
          updatedAt: serverTimestamp(),
        });
        batch.set(
          doc(db, 'users', user.uid, 'group_memberships', group.groupId),
          {
            groupId: group.groupId,
            userId: user.uid,
            hiddenFromList: false,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        await batch.commit();
      }
      return { outcome: 'already_active', groupId: group.groupId };
    }
  }

  const safeName = sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safePhoto = sanitizeTextInput(photoURL || user.photoURL || '', 500);

  if (group.permissions.approveNewMembers) {
    await setDoc(doc(db, 'chat_groups', group.groupId, 'join_requests', user.uid), {
      groupId: group.groupId,
      userId: user.uid,
      displayName: safeName,
      photoURL: safePhoto,
      note: '',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { outcome: 'pending_approval', groupId: group.groupId };
  }

  const batch = writeBatch(db);
  if (memberSnap.exists()) {
    batch.update(memberRef, {
      status: 'active',
      hiddenFromList: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(memberRef, {
      groupId: group.groupId,
      userId: user.uid,
      displayName: safeName,
      ...(username ? { username: normalizeUsernameInput(username) } : {}),
      photoURL: safePhoto,
      role: 'member' as ChatGroupMemberRole,
      status: 'active',
      hiddenFromList: false,
      joinedAt: serverTimestamp(),
      lastReadAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(
    doc(db, 'users', user.uid, 'group_memberships', group.groupId),
    {
      groupId: group.groupId,
      userId: user.uid,
      groupName: group.name,
      groupPhotoUrl: group.photoURL,
      description: group.description,
      inviteCode: group.inviteCode,
      role: memberSnap.exists() && memberSnap.data().role ? memberSnap.data().role : 'member',
      status: 'active',
      hiddenFromList: false,
      lastMessageText: group.lastMessageText,
      lastSenderName: group.lastSenderName,
      lastMessageAt: group.lastMessageAt || serverTimestamp(),
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  batch.update(doc(db, 'chat_groups', group.groupId), {
    membersCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return { outcome: 'joined', groupId: group.groupId };
}

export async function approveOrRejectJoinRequest(
  group: ChatGroup,
  req: ChatGroupJoinRequest,
  approve: boolean
): Promise<void> {
  if (group.isBurned && approve) {
    throw new Error(
      `Kundi hili limefungwa (Burn ❤️‍🔥): ${group.burnedReason || 'Limezimwa na mmiliki.'}`
    );
  }
  const reqRef = doc(db, 'chat_groups', group.groupId, 'join_requests', req.userId);
  const batch = writeBatch(db);
  batch.update(reqRef, {
    status: approve ? 'approved' : 'rejected',
    updatedAt: serverTimestamp(),
  });

  if (approve) {
    const memberRef = doc(db, 'chat_groups', group.groupId, 'members', req.userId);
    const existingMemberSnap = await getDoc(memberRef);
    if (existingMemberSnap.exists()) {
      batch.update(memberRef, {
        status: 'active',
        hiddenFromList: false,
        displayName: req.displayName,
        photoURL: req.photoURL,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(memberRef, {
        groupId: group.groupId,
        userId: req.userId,
        displayName: req.displayName,
        photoURL: req.photoURL,
        role: 'member' as ChatGroupMemberRole,
        status: 'active',
        hiddenFromList: false,
        joinedAt: serverTimestamp(),
        lastReadAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(
      doc(db, 'users', req.userId, 'group_memberships', group.groupId),
      {
        groupId: group.groupId,
        userId: req.userId,
        groupName: group.name,
        groupPhotoUrl: group.photoURL,
        description: group.description,
        inviteCode: group.inviteCode,
        role: 'member',
        status: 'active',
        hiddenFromList: false,
        lastMessageText: group.lastMessageText,
        lastSenderName: group.lastSenderName,
        lastMessageAt: group.lastMessageAt || serverTimestamp(),
        unreadCount: 0,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    batch.update(doc(db, 'chat_groups', group.groupId), {
      membersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  await batch.commit();
}

export async function leaveChatGroup(
  groupId: string,
  uid: string,
  opts: { deleteFromList: boolean }
): Promise<void> {
  const path = `chat_groups/${groupId}/members/${uid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'chat_groups', groupId, 'members', uid), {
      status: 'left',
      hiddenFromList: Boolean(opts.deleteFromList),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'users', uid, 'group_memberships', groupId),
      {
        groupId,
        userId: uid,
        status: 'left',
        hiddenFromList: Boolean(opts.deleteFromList),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    batch.update(doc(db, 'chat_groups', groupId), {
      membersCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function hideLeftChatGroupFromList(groupId: string, uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'chat_groups', groupId, 'members', uid), {
    hiddenFromList: true,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    doc(db, 'users', uid, 'group_memberships', groupId),
    {
      groupId,
      userId: uid,
      hiddenFromList: true,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
  await batch.commit();
}

export { DEFAULT_CHAT_GROUP_PERMISSIONS };
