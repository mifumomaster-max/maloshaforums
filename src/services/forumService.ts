import { User } from 'firebase/auth';
import {
  DocumentData,
  DocumentReference,
  Query,
  QueryDocumentSnapshot,
  QuerySnapshot,
  Timestamp,
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  handleFirestoreError,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  isTransientFirestoreError,
  markFirestoreQuotaExceeded,
  OperationType,
  runFirestoreWithRetry,
} from '../firebase';
import { isFirestoreChatFileUrl } from './chatFileStorage';
import {
  AccountStatus,
  AiAccessRequest,
  AiAccessRequestStatus,
  AiAccessSettings,
  AiAutopilotSettings,
  BusinessAd,
  BusinessShowcaseSettings,
  CertificateCourseResult,
  ChatAttachmentType,
  ContentRetentionPeriod,
  ContentRetentionSettings,
  CourseFolderColor,
  CourseLevelLockConfig,
  DEFAULT_AI_ACCESS_SETTINGS,
  DEFAULT_AI_AUTOPILOT_SETTINGS,
  DirectChatThread,
  HeaderThemeSettings,
  KijiweniAppearanceSettings,
  KijiweniFontStyle,
  MAKALA_COVERS,
  MchartCourse,
  MchartCourseLevelAccess,
  MchartGroupReadCursor,
  MchartGroupSettings,
  MchartNote,
  MchartNoteAccess,
  MchartNoteContent,
  MchartNotesSettings,
  MchartStatus,
  MchartUserReadSummary,
  MemberDirectoryCandidate,
  MemberIdRecord,
  MemberIdVerificationResult,
  NoteLessonSlotKind,
  NotePptxThemeId,
  NoteQuizAttemptRecord,
  NoteQuizConfig,
  NoteQuizQuestionProgress,
  NoteTitleAlign,
  NotificationSoundSettings,
  OwnerCustomIdCardData,
  OwnerPhotoFolder,
  OwnerPrivatePhoto,
  PlatformLockEmailResult,
  PlatformLockSettings,
  PresenceArea,
  ReportReason,
  SlideCreationAccessMode,
  SlideProgressSummary,
  StatusPrivacyMode,
  Topic,
  TopicCategory,
  TopicReference,
  TopicStatus,
  TrainingCertificateData,
  UserNotification,
  UserNotificationType,
  UserProfile,
  VerificationBadgeType,
  computeMemberControlSerial,
  findCommunityRule,
  formatMemberCode,
  isAiNewsAssistantEmail,
  normalizeAccountStatus,
  normalizeBoardCategory,
  normalizeKijiweniFontStyle,
  normalizeVerificationBadge,
} from '../types';
import {
  extractCloudinaryUrlsFromTopic,
  getAiNewsCycleDayKey,
  getAiNewsCycleStartMs,
  getLastPurgedAiNewsCycle,
  isTopicExpiredAtMidnight30,
  markAiNewsCyclePurged,
} from '../utils/kijiweniNewsPrefs';
import { sanitizeNoteQuizConfig, sanitizeNoteTitleAlign } from '../utils/noteQuizEngine';
import { sanitizeNotePptxTheme } from '../utils/pptxThemes';
import {
  DEFAULT_HEADER_THEME_SETTINGS,
  sanitizeHeaderThemeSettings,
} from '../utils/headerThemePresets';
import {
  DEFAULT_KIJIWENI_APPEARANCE,
  sanitizeKijiweniAppearance,
  writeCachedKijiweniAppearance,
} from '../utils/kijiweniAppearance';
import {
  AppModuleId,
  DEFAULT_OWNER_ALLOWED_MODULES,
  sanitizeEnabledModules,
} from '../utils/userModules';
import { sanitizeTextInput } from '../utils/formatters';
import {
  normalizeNameForRegistry,
  normalizePhoneForRegistry,
  sha256Hex,
} from '../utils/authSecurity';
import { dispatchBackgroundPush } from './fcmService';

export async function fetchActiveKijiweniTopicsMetaForDedupe(
  maxDocs = 1350
): Promise<
  Array<{
    id: string;
    title: string;
    newsOriginalTitle: string;
    body: string;
    coverImage: string;
    images: string[];
    references: Array<{ url?: string }>;
    isAiNews: boolean;
    newsSource: string;
    category: string;
    aiCycleDayKey: string;
  }>
> {
  if (isFirestoreQuotaCooldownActive()) return [];
  const results: Array<{
    id: string;
    title: string;
    newsOriginalTitle: string;
    body: string;
    coverImage: string;
    images: string[];
    references: Array<{ url?: string }>;
    isAiNews: boolean;
    newsSource: string;
    category: string;
    aiCycleDayKey: string;
  }> = [];
  const PAGE_SIZE = 250;
  let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  try {
    while (results.length < maxDocs) {
      const q: Query<DocumentData> = lastDoc
        ? query(
            collection(db, 'topics'),
            where('status', 'in', ['open', 'locked']),
            startAfter(lastDoc),
            limit(PAGE_SIZE)
          )
        : query(
            collection(db, 'topics'),
            where('status', 'in', ['open', 'locked']),
            limit(PAGE_SIZE)
          );
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        const data = d.data() as Record<string, unknown>;
        results.push({
          id: d.id,
          title: String(data.title || ''),
          newsOriginalTitle: String(data.newsOriginalTitle || ''),
          body: String(data.body || '').slice(0, 800),
          coverImage: String(data.coverImage || ''),
          images: Array.isArray(data.images)
            ? (data.images as unknown[]).map((v) => String(v || '')).filter(Boolean).slice(0, 4)
            : [],
          references: Array.isArray(data.references)
            ? (data.references as Array<{ url?: string }>)
            : [],
          isAiNews: Boolean(data.isAiNews),
          newsSource: String(data.newsSource || ''),
          category: String(data.category || ''),
          aiCycleDayKey: String(data.aiCycleDayKey || ''),
        });
      }
      if (snap.docs.length < PAGE_SIZE) break;
      lastDoc = snap.docs[snap.docs.length - 1];
    }
  } catch (error) {
    if (isQuotaExceededError(error)) {
      markFirestoreQuotaExceeded(error);
    }
  }
  return results;
}
export class UniqueIdentityConflictError extends Error {
  field: 'name' | 'phone';
  constructor(field: 'name' | 'phone', message: string) {
    super(message);
    this.name = 'UniqueIdentityConflictError';
    this.field = field;
  }
}

const IDENTITY_SYNC_KEY_PREFIX = 'malosha_id_res_v1_';

function isIgnorableReservationError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code || '';
  return (
    code === 'permission-denied' ||
    code === 'unavailable' ||
    msg.includes('offline') ||
    msg.includes('Missing or insufficient permissions')
  );
}

export async function claimUniqueIdentityOnRegister(
  uid: string,
  fullName: string,
  phoneNumber: string
): Promise<void> {
  const normName = normalizeNameForRegistry(fullName);
  const normPhone = normalizePhoneForRegistry(phoneNumber);
  if (!uid || !normName || !normPhone) return;

  const [nameHash, phoneHash] = await Promise.all([
    sha256Hex(`name:${normName}`),
    sha256Hex(`phone:${normPhone}`),
  ]);

  const nameRef = doc(db, 'unique_names', nameHash);
  const phoneRef = doc(db, 'unique_phones', phoneHash);

  await runTransaction(db, async (tx) => {
    const [nameSnap, phoneSnap] = await Promise.all([tx.get(nameRef), tx.get(phoneRef)]);
    if (nameSnap.exists() && nameSnap.data()?.uid !== uid) {
      throw new UniqueIdentityConflictError(
        'name',
        'Jina hili tayari limeshasajiliwa na mwanachama mwingine. Tafadhali tumia jina lako lingine au ongeza jina la tatu.'
      );
    }
    if (phoneSnap.exists() && phoneSnap.data()?.uid !== uid) {
      throw new UniqueIdentityConflictError(
        'phone',
        'Namba hii ya simu tayari imeshasajiliwa kwenye akaunti nyingine. Tafadhali ingia (Login) au tumia namba nyingine.'
      );
    }
    if (!nameSnap.exists()) {
      tx.set(nameRef, { uid, createdAt: serverTimestamp() });
    }
    if (!phoneSnap.exists()) {
      tx.set(phoneRef, { uid, createdAt: serverTimestamp() });
    }
  });
}

async function syncExistingUniqueIdentityOnce(
  uid: string,
  fullName?: string,
  phoneNumber?: string
): Promise<void> {
  if (!uid || typeof window === 'undefined') return;
  const cacheKey = `${IDENTITY_SYNC_KEY_PREFIX}${uid}`;
  try {
    if (window.localStorage.getItem(cacheKey) === '1') return;
  } catch {
    return;
  }

  const normName = fullName && fullName !== 'Mwanachama' ? normalizeNameForRegistry(fullName) : '';
  const normPhone = phoneNumber ? normalizePhoneForRegistry(phoneNumber) : '';
  if (!normName && !normPhone) return;

  try {
    if (normName) {
      const nameHash = await sha256Hex(`name:${normName}`);
      const nameRef = doc(db, 'unique_names', nameHash);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(nameRef);
        if (!snap.exists()) {
          tx.set(nameRef, { uid, createdAt: serverTimestamp() });
        }
      });
    }
    if (normPhone && normPhone.length >= 9) {
      const phoneHash = await sha256Hex(`phone:${normPhone}`);
      const phoneRef = doc(db, 'unique_phones', phoneHash);
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(phoneRef);
        if (!snap.exists()) {
          tx.set(phoneRef, { uid, createdAt: serverTimestamp() });
        }
      });
    }
    try {
      window.localStorage.setItem(cacheKey, '1');
    } catch {
      // Ignore quota errors
    }
  } catch (err) {
    if (!isIgnorableReservationError(err)) {
      console.warn('Unique identity sync skipped:', err);
    }
  }
}

const syncQueueByUid = new Map<string, Promise<void>>();
const docWriteInFlight = new Map<string, Promise<void>>();
const docWriteQueued = new Map<string, { task: () => Promise<void>; minIntervalMs: number }>();
const docWriteLastAt = new Map<string, number>();

async function enqueueCoalescedWrite(
  key: string,
  task: () => Promise<void>,
  minIntervalMs = 0
): Promise<void> {
  if (docWriteInFlight.has(key)) {
    docWriteQueued.set(key, { task, minIntervalMs });
    return docWriteInFlight.get(key);
  }

  const runner = (async () => {
    let next: { task: () => Promise<void>; minIntervalMs: number } | undefined = {
      task,
      minIntervalMs,
    };
    while (next) {
      const { task: runTask, minIntervalMs: waitMs } = next;
      docWriteQueued.delete(key);
      if (waitMs > 0) {
        const elapsed = Date.now() - (docWriteLastAt.get(key) || 0);
        if (elapsed < waitMs) {
          await new Promise<void>((resolve) => setTimeout(resolve, waitMs - elapsed));
        }
      }
      // If a newer write replaced this key while sleeping, run the newer one instead
      const superseded = docWriteQueued.get(key);
      if (superseded) {
        next = superseded;
        continue;
      }
      docWriteLastAt.set(key, Date.now());
      try {
        await runTask();
      } catch {
        // Non-blocking background write errors are handled by task
      }
      next = docWriteQueued.get(key);
    }
  })().finally(() => {
    docWriteInFlight.delete(key);
  });

  docWriteInFlight.set(key, runner);
  return runner;
}

async function commitWithRetry<T>(task: () => Promise<T>, maxRetries = 3): Promise<T> {
  return runFirestoreWithRetry(task, maxRetries);
}

const pendingRegMetaByEmail = new Map<
  string,
  { displayName?: string; phoneNumber?: string; photoURL?: string; enabledModules?: string[] }
>();

export function setPendingRegistrationMeta(
  email: string,
  meta: { displayName?: string; phoneNumber?: string; photoURL?: string; enabledModules?: string[] }
): void {
  const key = email.trim().toLowerCase();
  if (!key) return;
  pendingRegMetaByEmail.set(key, meta);
}

export function clearPendingRegistrationMeta(email: string): void {
  const key = email.trim().toLowerCase();
  if (!key) return;
  pendingRegMetaByEmail.delete(key);
}

async function upsertMemberDirectoryEntry(
  uid: string,
  data: {
    displayName: string;
    username?: string;
    photoURL?: string;
    verificationBadge?: VerificationBadgeType;
    isActive?: boolean;
  }
): Promise<void> {
  if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return;
  const cleanName = sanitizeTextInput(data.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const cleanUsername =
    typeof data.username === 'string' && /^[a-z0-9_]{3,24}$/.test(data.username.trim().toLowerCase())
      ? data.username.trim().toLowerCase()
      : undefined;
  const cleanPhoto = sanitizeTextInput(data.photoURL || '', 500);
  const badge = normalizeVerificationBadge(data.verificationBadge);
  const isActive = data.isActive !== false;
  try {
    await setDoc(
      doc(db, 'member_directory', uid),
      {
        uid,
        displayName: cleanName,
        ...(cleanUsername ? { username: cleanUsername } : {}),
        photoURL: cleanPhoto,
        verificationBadge: badge,
        isActive,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-fatal mirror sync
  }
}

async function runSyncUserProfile(
  user: User,
  extra?: { displayName?: string; phoneNumber?: string; photoURL?: string; enabledModules?: string[] }
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');

  const emailKey = (user.email || '').trim().toLowerCase();
  const pendingMeta = emailKey ? pendingRegMetaByEmail.get(emailKey) : undefined;
  const effectiveDisplayName = extra?.displayName || pendingMeta?.displayName || user.displayName;
  const effectivePhone = extra?.phoneNumber || pendingMeta?.phoneNumber;
  const effectivePhoto = extra?.photoURL || pendingMeta?.photoURL || user.photoURL || '';
  const effectiveModules = Array.isArray(extra?.enabledModules) && extra.enabledModules.length > 0
    ? extra.enabledModules
    : Array.isArray(pendingMeta?.enabledModules) && pendingMeta.enabledModules.length > 0
      ? pendingMeta.enabledModules
      : undefined;

  const safeName =
    sanitizeTextInput(effectiveDisplayName || 'Mwanachama', 80) || 'Mwanachama';
  const safePhoto = sanitizeTextInput(effectivePhoto, 500);
  const safeEmail = sanitizeTextInput(user.email || 'unknown@example.com', 200);
  const safePhone = effectivePhone ? sanitizeTextInput(effectivePhone, 30) : '';
  const isPlatformOwner = (user.email || '').toLowerCase() === ADMIN_EMAIL;

  let dirDisplayName = safeName;
  let dirPhoto = safePhoto;
  let dirBadge: VerificationBadgeType = isPlatformOwner ? 'owner' : 'none';
  let dirIsActive = true;
  let isSuspendedAccount = false;

  let snap;
  let privSnap;
  try {
    [snap, privSnap] = await Promise.all([
      runFirestoreWithRetry(() => getDoc(userRef), 2),
      runFirestoreWithRetry(() => getDoc(privateRef), 2),
    ]);
  } catch (error) {
    if (isTransientFirestoreError(error)) {
      console.warn(
        `Skipping profile sync while Firestore is temporarily unreachable (${userPath}).`
      );
      return;
    }
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const writeTasks: Promise<unknown>[] = [];

  if (!snap.exists()) {
    writeTasks.push(
      setDoc(userRef, {
        uid: user.uid,
        displayName: safeName,
        photoURL: safePhoto,
        bio: '',
        role: isPlatformOwner ? 'moderator' : 'member',
        verificationBadge: isPlatformOwner ? 'owner' : 'none',
        accountStatus: 'active',
        topicsCount: 0,
        repliesCount: 0,
        ...(effectiveModules ? { enabledModules: effectiveModules } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(async (error) => {
        if (isTransientFirestoreError(error)) {
          return;
        }
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: unknown }).code || '').toLowerCase()
            : '';
        // Multi-tab race: if another tab created the user doc a moment earlier, skip instead of failing
        if (code === 'permission-denied') {
          try {
            const recheck = await getDoc(userRef);
            if (recheck.exists()) {
              return;
            }
          } catch {
            // Fall through to structured error handler below
          }
        }
        handleFirestoreError(error, OperationType.WRITE, userPath);
      })
    );
    writeTasks.push(
      setDoc(
        doc(db, 'site_settings', 'community_stats'),
        {
          totalUsersCount: increment(1),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {})
    );
  } else {
    const existingData = snap.data();
    isSuspendedAccount =
      existingData.accountStatus === 'suspended' || existingData.accountStatus === 'banned';
    const hasExplicitDisplayName = Boolean(extra?.displayName || pendingMeta?.displayName);
    const hasExplicitPhoto = Boolean(extra?.photoURL || pendingMeta?.photoURL);
    const existingName =
      typeof existingData.displayName === 'string' ? existingData.displayName.trim() : '';
    const existingPhoto =
      typeof existingData.photoURL === 'string' ? existingData.photoURL.trim() : '';
    const wasPhotoCleared = existingData.photoCleared === true;

    const updates: Record<string, unknown> = {};
    if (
      isPlatformOwner &&
      (!existingData.verificationBadge || existingData.verificationBadge === 'none')
    ) {
      updates.verificationBadge = 'owner';
    }
    if (
      !isSuspendedAccount &&
      effectiveDisplayName &&
      existingName !== safeName &&
      (hasExplicitDisplayName || !existingName || existingName === 'Mwanachama')
    ) {
      updates.displayName = safeName;
    }
    if (
      !isSuspendedAccount &&
      safePhoto &&
      (hasExplicitPhoto || (!wasPhotoCleared && !existingPhoto))
    ) {
      updates.photoURL = safePhoto;
      updates.photoCleared = false;
    }
    if (Object.keys(updates).length > 0) {
      updates.updatedAt = serverTimestamp();
      writeTasks.push(
        updateDoc(userRef, updates).catch((error) =>
          handleFirestoreError(error, OperationType.UPDATE, userPath)
        )
      );
    }
    dirDisplayName =
      (typeof updates.displayName === 'string' && updates.displayName) ||
      (typeof existingData.displayName === 'string' && existingData.displayName) ||
      safeName;
    dirPhoto =
      (typeof updates.photoURL === 'string' && updates.photoURL) ||
      (typeof existingData.photoURL === 'string' ? existingData.photoURL : '') ||
      safePhoto;
    dirBadge = normalizeVerificationBadge(
      (updates.verificationBadge as string) || (existingData.verificationBadge as string)
    );
    dirIsActive = !isSuspendedAccount;
  }

  if (dirIsActive) {
    writeTasks.push(
      upsertMemberDirectoryEntry(user.uid, {
        displayName: dirDisplayName,
        photoURL: dirPhoto,
        verificationBadge: dirBadge,
        isActive: true,
      })
    );
  }

  if (!privSnap.exists()) {
    writeTasks.push(
      setDoc(privateRef, {
        uid: user.uid,
        email: safeEmail,
        ...(safePhone ? { phoneNumber: safePhone } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((error) => handleFirestoreError(error, OperationType.WRITE, privatePath))
    );
  } else if (!isSuspendedAccount) {
    const privUpdates: Record<string, unknown> = {};
    if (privSnap.data().email !== safeEmail) {
      privUpdates.email = safeEmail;
    }
    if (safePhone && privSnap.data().phoneNumber !== safePhone) {
      privUpdates.phoneNumber = safePhone;
    }
    if (Object.keys(privUpdates).length > 0) {
      privUpdates.updatedAt = serverTimestamp();
      writeTasks.push(
        updateDoc(privateRef, privUpdates).catch((error) =>
          handleFirestoreError(error, OperationType.UPDATE, privatePath)
        )
      );
    }
  }

  if (writeTasks.length > 0) {
    await Promise.all(writeTasks);
  }

  if (emailKey && pendingMeta) {
    pendingRegMetaByEmail.delete(emailKey);
  }

  const syncName = extra?.displayName || pendingMeta?.displayName || user.displayName || '';
  const syncPhone = extra?.phoneNumber || pendingMeta?.phoneNumber || user.phoneNumber || '';
  void syncExistingUniqueIdentityOnce(user.uid, syncName, syncPhone);
}

export async function syncUserProfile(
  user: User,
  extra?: { displayName?: string; phoneNumber?: string; photoURL?: string; enabledModules?: string[] }
): Promise<void> {
  const prev = syncQueueByUid.get(user.uid) || Promise.resolve();
  const next = prev.catch(() => undefined).then(() => runSyncUserProfile(user, extra));
  syncQueueByUid.set(user.uid, next);
  try {
    await next;
  } finally {
    if (syncQueueByUid.get(user.uid) === next) {
      syncQueueByUid.delete(user.uid);
    }
  }
}

export async function updateUserEnabledModules(
  uid: string,
  enabledModules: string[]
): Promise<string[]> {
  const cleaned = Array.from(
    new Set(
      enabledModules
        .filter((m): m is string => typeof m === 'string')
        .map((m) => m.trim().toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 10);
  if (cleaned.length === 0) {
    throw new Error('Chagua angalau kipengele kimoja.');
  }
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      enabledModules: cleaned,
      updatedAt: serverTimestamp(),
    });
    return cleaned;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function getPrivateUserInfo(
  uid: string
): Promise<{ email: string; phoneNumber: string } | null> {
  const privatePath = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      email: typeof data.email === 'string' ? data.email : '',
      phoneNumber: typeof data.phoneNumber === 'string' ? data.phoneNumber : '',
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('offline') || msg.includes('unavailable') || msg.includes('Could not reach Cloud Firestore')) {
      return null;
    }
    handleFirestoreError(error, OperationType.GET, privatePath);
  }
}

export async function updatePrivatePhoneNumber(
  uid: string,
  phoneNumber: string
): Promise<void> {
  const privatePath = `users/${uid}/private/info`;
  const cleanPhone = sanitizeTextInput(phoneNumber, 30);
  const newNorm = normalizePhoneForRegistry(cleanPhone);
  try {
    const privateRef = doc(db, 'users', uid, 'private', 'info');
    const prevSnap = await getDoc(privateRef).catch(() => null);
    const prevPhone = prevSnap && prevSnap.exists() ? String(prevSnap.data()?.phoneNumber || '') : '';
    const prevNorm = normalizePhoneForRegistry(prevPhone);

    if (newNorm && newNorm !== prevNorm && newNorm.length >= 9) {
      const newHash = await sha256Hex(`phone:${newNorm}`);
      const prevHash = prevNorm && prevNorm.length >= 9 ? await sha256Hex(`phone:${prevNorm}`) : '';
      await runTransaction(db, async (tx) => {
        const newRef = doc(db, 'unique_phones', newHash);
        const newSnap = await tx.get(newRef);
        if (newSnap.exists() && newSnap.data()?.uid !== uid) {
          throw new UniqueIdentityConflictError(
            'phone',
            'Namba hii ya simu tayari inatumika na akaunti nyingine.'
          );
        }
        const prevRef = prevHash ? doc(db, 'unique_phones', prevHash) : null;
        const prevResSnap = prevRef ? await tx.get(prevRef) : null;
        if (!newSnap.exists()) {
          tx.set(newRef, { uid, createdAt: serverTimestamp() });
        }
        if (prevRef && prevResSnap && prevResSnap.exists() && prevResSnap.data()?.uid === uid) {
          tx.delete(prevRef);
        }
        tx.update(privateRef, {
          phoneNumber: cleanPhone,
          updatedAt: serverTimestamp(),
        });
      });
      return;
    }

    await updateDoc(privateRef, {
      phoneNumber: cleanPhone,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof UniqueIdentityConflictError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, privatePath);
  }
}

export async function updateUserProfile(
  uid: string,
  displayName: string,
  bio: string
): Promise<{
  displayName: string;
  nameChangedAtMs?: number;
  previousNames?: Array<{ name: string; changedAtMs: number }>;
}> {
  const path = `users/${uid}`;
  const cleanName = sanitizeTextInput(displayName, 80);
  const cleanBio = sanitizeTextInput(bio, 300);

  if (cleanName.length < 1) {
    throw new Error('Jina haliwezi kuwa tupu.');
  }

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    const existingData = snap.exists() ? snap.data() : {};
    const existingName =
      typeof existingData.displayName === 'string' ? existingData.displayName.trim() : '';
    const existingPrevNames: Array<{ name: string; changedAtMs: number }> = Array.isArray(
      existingData.previousNames
    )
      ? existingData.previousNames
          .filter(
            (item: unknown): item is { name: string; changedAtMs: number } =>
              Boolean(item && typeof item === 'object' && 'name' in item)
          )
          .slice(0, 19)
      : [];

    const nameDidChange = Boolean(existingName && cleanName !== existingName);
    const payload: Record<string, unknown> = {
      bio: cleanBio,
      updatedAt: serverTimestamp(),
    };

    let nextNameChangedAtMs: number | undefined;
    let nextPreviousNames = existingPrevNames;

    if (nameDidChange) {
      const existingChangedAt: Timestamp | null =
        existingData.nameChangedAt && typeof existingData.nameChangedAt.toMillis === 'function'
          ? (existingData.nameChangedAt as Timestamp)
          : null;
      const existingChangedMs = existingChangedAt
        ? existingChangedAt.toMillis()
        : Number(existingData.nameChangedAtMs || 0);
      const cooldownMs = 60 * 24 * 60 * 60 * 1000;
      if (existingChangedMs > 0) {
        const remainingMs = existingChangedMs + cooldownMs - Date.now();
        if (remainingMs > 0) {
          const daysLeft = Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
          const unlockDate = new Date(existingChangedMs + cooldownMs).toLocaleDateString('sw-TZ', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
          });
          throw new Error(
            `Ulishabadilisha jina hivi karibuni. Unaweza kubadilisha jina tena baada ya siku ${daysLeft} (${unlockDate}).`
          );
        }
      }

      const nowMs = Date.now();
      nextNameChangedAtMs = nowMs;
      if (existingName && existingName !== 'Mwanachama') {
        nextPreviousNames = [
          { name: existingName, changedAtMs: nowMs },
          ...existingPrevNames.filter((p) => p.name !== existingName),
        ].slice(0, 20);
      }
      payload.displayName = cleanName;
      payload.nameChangedAt = serverTimestamp();
      payload.nameChangedAtMs = nowMs;
      payload.previousNames = nextPreviousNames;
      const newNormName = normalizeNameForRegistry(cleanName);
      const oldNormName = normalizeNameForRegistry(existingName);
      if (newNormName && newNormName !== oldNormName) {
        const newNameHash = await sha256Hex(`name:${newNormName}`);
        const oldNameHash =
          oldNormName && oldNormName !== 'mwanachama'
            ? await sha256Hex(`name:${oldNormName}`)
            : '';
        await runTransaction(db, async (tx) => {
          const newRef = doc(db, 'unique_names', newNameHash);
          const newSnap = await tx.get(newRef);
          if (newSnap.exists() && newSnap.data()?.uid !== uid) {
            throw new UniqueIdentityConflictError(
              'name',
              'Jina hili tayari linatumika na mwanachama mwingine. Tafadhali chagua jina jingine.'
            );
          }
          const oldRef = oldNameHash ? doc(db, 'unique_names', oldNameHash) : null;
          const oldSnap = oldRef ? await tx.get(oldRef) : null;
          if (!newSnap.exists()) {
            tx.set(newRef, { uid, createdAt: serverTimestamp() });
          }
          if (oldRef && oldSnap && oldSnap.exists() && oldSnap.data()?.uid === uid) {
            tx.delete(oldRef);
          }
          tx.update(userRef, payload);
        });
      } else {
        await updateDoc(userRef, payload);
      }
    } else {
      payload.displayName = cleanName;
      await updateDoc(userRef, payload);
    }

    const cardId = formatMemberCode(uid);
    const [idSnap, dirSnap] = await Promise.all([
      getDoc(doc(db, 'member_ids', cardId)).catch(() => null),
      getDoc(doc(db, 'member_directory', uid)).catch(() => null),
    ]);

    const mirrorWrites: Promise<unknown>[] = [];
    if (nameDidChange) {
      if (idSnap && idSnap.exists()) {
        mirrorWrites.push(
          updateDoc(doc(db, 'member_ids', cardId), {
            displayName: cleanName,
            updatedAt: serverTimestamp(),
          }).catch(() => {})
        );
      }
      if (dirSnap && dirSnap.exists()) {
        mirrorWrites.push(
          updateDoc(doc(db, 'member_directory', uid), {
            displayName: cleanName,
            updatedAt: serverTimestamp(),
          }).catch(() => {})
        );
      }
      mirrorWrites.push(
        setDoc(
          doc(db, 'user_presence', uid),
          {
            uid,
            displayName: cleanName,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {})
      );
      const existingUsername =
        typeof existingData.username === 'string' ? existingData.username.trim().toLowerCase() : '';
      if (existingUsername) {
        mirrorWrites.push(
          updateDoc(doc(db, 'usernames', existingUsername), {
            displayName: cleanName,
            photoURL: typeof existingData.photoURL === 'string' ? existingData.photoURL : '',
            updatedAt: serverTimestamp(),
          }).catch(() => {})
        );
      }
    }
    await Promise.all(mirrorWrites);
    return {
      displayName: cleanName,
      ...(nextNameChangedAtMs ? { nameChangedAtMs: nextNameChangedAtMs } : {}),
      previousNames: nextPreviousNames,
    };
  } catch (error) {
    if (
      error instanceof UniqueIdentityConflictError ||
      (error instanceof Error &&
        error.message.includes('Ulishabadilisha jina hivi karibuni'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileDetailsVisibility(
  uid: string,
  profileDetailsPublic: boolean
): Promise<boolean> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      profileDetailsPublic: Boolean(profileDetailsPublic),
      updatedAt: serverTimestamp(),
    });
    return Boolean(profileDetailsPublic);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfilePhoto(
  uid: string,
  photoURL: string,
  displayName?: string
): Promise<string> {
  const path = `users/${uid}`;
  const cleanPhoto = sanitizeTextInput(photoURL, 500);
  if (cleanPhoto && !cleanPhoto.startsWith('https://')) {
    throw new Error('Kiungo cha picha si sahihi.');
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      photoURL: cleanPhoto,
      photoCleared: cleanPhoto === '',
      updatedAt: serverTimestamp(),
    });

    const cardId = formatMemberCode(uid);
    const [idSnap, dirSnap] = await Promise.all([
      getDoc(doc(db, 'member_ids', cardId)).catch(() => null),
      getDoc(doc(db, 'member_directory', uid)).catch(() => null),
    ]);

    const cleanName = displayName ? sanitizeTextInput(displayName, 80) : '';
    const mirrorWrites: Promise<unknown>[] = [];

    if (idSnap && idSnap.exists()) {
      const updates: Record<string, unknown> = {
        photoURL: cleanPhoto,
        updatedAt: serverTimestamp(),
      };
      if (cleanName) updates.displayName = cleanName;
      mirrorWrites.push(updateDoc(doc(db, 'member_ids', cardId), updates).catch(() => {}));
    }

    if (dirSnap && dirSnap.exists()) {
      const dirUpdates: Record<string, unknown> = {
        photoURL: cleanPhoto,
        updatedAt: serverTimestamp(),
      };
      if (cleanName) dirUpdates.displayName = cleanName;
      mirrorWrites.push(updateDoc(doc(db, 'member_directory', uid), dirUpdates).catch(() => {}));
    }

    mirrorWrites.push(
      setDoc(
        doc(db, 'user_presence', uid),
        {
          uid,
          ...(cleanName ? { displayName: cleanName } : {}),
          photoURL: cleanPhoto,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {})
    );

    await Promise.all(mirrorWrites);
    return cleanPhoto;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function commitBatchedDocUpdates(
  targets: Array<{ ref: DocumentReference; data: Record<string, unknown> }>
): Promise<void> {
  if (targets.length === 0) return;
  const CHUNK_SIZE = 350;
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const slice = targets.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    slice.forEach((item) => {
      batch.update(item.ref, item.data);
    });
    try {
      await batch.commit();
    } catch {
      // Fallback per-doc update if any legacy record hits a constraint
      await Promise.all(slice.map((item) => updateDoc(item.ref, item.data).catch(() => {})));
    }
  }
}

export async function propagateUserIdentityAcrossAccount(
  uid: string,
  patch: { displayName?: string; photoURL?: string }
): Promise<void> {
  if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return;

  const hasName = patch.displayName !== undefined;
  const hasPhoto = patch.photoURL !== undefined;
  if (!hasName && !hasPhoto) return;

  const cleanName = hasName ? sanitizeTextInput(patch.displayName || '', 80) : '';
  const cleanPhoto = hasPhoto ? sanitizeTextInput(patch.photoURL || '', 500) : '';
  if (hasName && !cleanName) return;

  const updateTargets: Array<{ ref: DocumentReference; data: Record<string, unknown> }> = [];

  const [topicsSnap, videosSnap, chatSnap, statusSnap, pollsSnap, directChatsSnap] =
    await Promise.all([
      getDocs(query(collection(db, 'topics'), where('authorId', '==', uid))).catch(() => null),
      getDocs(query(collection(db, 'videos'), where('authorId', '==', uid))).catch(() => null),
      getDocs(query(collection(db, 'forum_chat_messages'), where('senderId', '==', uid))).catch(
        () => null
      ),
      getDocs(query(collection(db, 'mchart_statuses'), where('authorId', '==', uid))).catch(
        () => null
      ),
      getDocs(query(collection(db, 'polls'), where('createdBy', '==', uid))).catch(() => null),
      getDocs(
        query(collection(db, 'direct_chats'), where('participants', 'array-contains', uid))
      ).catch(() => null),
    ]);

  if (topicsSnap) {
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (hasName) data.authorName = cleanName;
    if (hasPhoto) data.authorPhoto = cleanPhoto;
    topicsSnap.forEach((d) => {
      updateTargets.push({ ref: d.ref, data });
    });
  }

  if (videosSnap) {
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (hasName) data.authorName = cleanName;
    if (hasPhoto) data.authorPhoto = cleanPhoto;
    videosSnap.forEach((d) => {
      updateTargets.push({ ref: d.ref, data });
    });
  }

  if (chatSnap) {
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (hasName) data.senderName = cleanName;
    if (hasPhoto) data.senderPhoto = cleanPhoto;
    chatSnap.forEach((d) => {
      updateTargets.push({ ref: d.ref, data });
    });
  }

  if (statusSnap) {
    const data: Record<string, unknown> = {};
    if (hasName) data.authorName = cleanName;
    if (hasPhoto) data.authorPhoto = cleanPhoto;
    statusSnap.forEach((d) => {
      updateTargets.push({ ref: d.ref, data });
    });
  }

  if (pollsSnap) {
    const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (hasName) data.createdByName = cleanName;
    if (hasPhoto) data.createdByPhoto = cleanPhoto;
    pollsSnap.forEach((d) => {
      updateTargets.push({ ref: d.ref, data });
    });
  }

  if (directChatsSnap) {
    directChatsSnap.forEach((d) => {
      const raw = d.data();
      const data: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (raw.participantA === uid) {
        if (hasName) data.participantAName = cleanName;
        if (hasPhoto) data.participantAPhoto = cleanPhoto;
      }
      if (raw.participantB === uid) {
        if (hasName) data.participantBName = cleanName;
        if (hasPhoto) data.participantBPhoto = cleanPhoto;
      }
      if (Object.keys(data).length > 1) {
        updateTargets.push({ ref: d.ref, data });
      }
    });
  }

  await commitBatchedDocUpdates(updateTargets);
}

export async function updateUserVerificationBadge(
  targetUid: string,
  badge: VerificationBadgeType
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      verificationBadge: badge,
      updatedAt: serverTimestamp(),
    });
    const cardId = formatMemberCode(targetUid);
    const idSnap = await getDoc(doc(db, 'member_ids', cardId)).catch(() => null);
    if (idSnap && idSnap.exists()) {
      await updateDoc(doc(db, 'member_ids', cardId), {
        verificationBadge: badge,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    const dirRef = doc(db, 'member_directory', targetUid);
    const dirSnap = await getDoc(dirRef).catch(() => null);
    if (dirSnap && dirSnap.exists()) {
      await updateDoc(dirRef, {
        verificationBadge: badge,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserAccountStatus(
  targetUid: string,
  status: AccountStatus,
  reason = '',
  ruleNumber?: number
): Promise<void> {
  const path = `users/${targetUid}`;
  const cleanRuleNum =
    status === 'suspended' && ruleNumber && Number.isFinite(ruleNumber)
      ? Math.max(0, Math.min(13, Math.round(ruleNumber)))
      : 0;
  const matchedRule = cleanRuleNum > 0 ? findCommunityRule(cleanRuleNum) : null;
  const cleanReason =
    status === 'suspended'
      ? sanitizeTextInput(
          reason || (matchedRule ? `${matchedRule.titleSw}: ${matchedRule.summarySw}` : ''),
          300
        )
      : '';
  const cleanBannedReason =
    status === 'banned'
      ? sanitizeTextInput(
          reason || 'Akaunti imefutwa na kubaniwa na mmiliki wa jukwaa.',
          300
        )
      : '';
  try {
    const profilePatch: Record<string, unknown> = {
      accountStatus: status,
      suspendedReason: cleanReason,
      suspendedRuleNumber: cleanRuleNum,
      updatedAt: serverTimestamp(),
    };
    if (status === 'banned') {
      profilePatch.bannedReason = cleanBannedReason;
      profilePatch.bannedAt = serverTimestamp();
    } else {
      profilePatch.bannedReason = '';
      profilePatch.bannedAt = null;
    }
    await updateDoc(doc(db, 'users', targetUid), profilePatch);
    const cardId = formatMemberCode(targetUid);
    const idSnap = await getDoc(doc(db, 'member_ids', cardId)).catch(() => null);
    if (idSnap && idSnap.exists()) {
      await updateDoc(doc(db, 'member_ids', cardId), {
        accountStatus: status,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    const dirRef = doc(db, 'member_directory', targetUid);
    const dirSnap = await getDoc(dirRef).catch(() => null);
    if (dirSnap && dirSnap.exists()) {
      await updateDoc(dirRef, {
        isActive: status === 'active',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    const adminUser = auth.currentUser;
    if (adminUser && adminUser.uid !== targetUid && /^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
      const notifRef = doc(collection(db, 'users', targetUid, 'notifications'));
      const ruleTitleText = matchedRule
        ? `Kanuni #${matchedRule.number}: ${matchedRule.titleSw}`
        : status === 'banned'
          ? 'Akaunti Imebaniwa na Mmiliki'
          : status === 'suspended'
            ? 'Ukiukaji wa Sheria za Jukwaa'
            : 'Akaunti Imefunguliwa';
      const preview =
        status === 'banned'
          ? sanitizeTextInput(`Akaunti yako imebaniwa. Sababu: ${cleanBannedReason}`, 200)
          : status === 'suspended'
            ? sanitizeTextInput(
                matchedRule
                  ? `Akaunti yako imefungwa kwa kukiuka Kanuni #${matchedRule.number} (${matchedRule.titleSw}). ${cleanReason}`
                  : `Akaunti yako imefungwa. Sababu: ${cleanReason || 'Ukiukaji wa kanuni.'}`,
                200
              )
            : 'Hongera! Akaunti yako imefunguliwa tena na sasa unaweza kushiriki kama kawaida.';

      await setDoc(notifRef, {
        recipientId: targetUid,
        actorId: adminUser.uid,
        actorName: sanitizeTextInput(adminUser.displayName || 'Msimamizi Malosha', 80) || 'Msimamizi Malosha',
        actorPhoto: sanitizeTextInput(adminUser.photoURL || '', 500),
        type: 'account_moderation',
        topicId: targetUid,
        topicTitle: sanitizeTextInput(
          status === 'banned'
            ? 'Akaunti Imebaniwa'
            : status === 'suspended'
              ? 'Akaunti Imefungwa'
              : 'Akaunti Imefunguliwa',
          140
        ),
        topicCategory: 'Kijiweni',
        replyId: 'account',
        parentReplyId: '',
        replyPreview: preview,
        ...(cleanRuleNum > 0 ? { ruleNumber: cleanRuleNum, ruleTitle: sanitizeTextInput(ruleTitleText, 140) } : {}),
        isRead: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getAdminUserPrivateDetails(
  uids: string[]
): Promise<Record<string, { email: string; phoneNumber: string }>> {
  const result: Record<string, { email: string; phoneNumber: string }> = {};
  const batchSize = 20;
  for (let i = 0; i < uids.length; i += batchSize) {
    const chunk = uids.slice(i, i + batchSize);
    await Promise.all(
      chunk.map(async (uid) => {
        try {
          const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
          if (snap.exists()) {
            const data = snap.data();
            result[uid] = {
              email: typeof data.email === 'string' ? data.email : '',
              phoneNumber: typeof data.phoneNumber === 'string' ? data.phoneNumber : '',
            };
          } else {
            result[uid] = { email: '', phoneNumber: '' };
          }
        } catch {
          result[uid] = { email: '', phoneNumber: '' };
        }
      })
    );
  }
  return result;
}

export interface CreateTopicInput {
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
  status?: 'open' | 'private';
  isAiNews?: boolean;
  newsCategory?: string;
  newsSource?: string;
  newsAuthor?: string;
  newsPublishedAtMs?: number;
  newsOriginalTitle?: string;
  newsOriginalBody?: string;
  aiCycleDayKey?: string;
  references?: TopicReference[];
}

export async function createTopic(
  user: User,
  displayName: string,
  input: CreateTopicInput
): Promise<string> {
  const title = sanitizeTextInput(input.title, 140);
  const body = sanitizeTextInput(input.body, input.category === 'Makala' ? 900000 : 8000);
  const cleanImages = Array.isArray(input.images)
    ? input.images
        .map((url) => sanitizeTextInput(url, 2000))
        .filter((url) => url.length >= 10 && url.startsWith('https://'))
        .slice(0, 300)
    : [];
  const rawCover = input.coverImage ? sanitizeTextInput(input.coverImage, 2000) : '';
  const coverImage = rawCover || cleanImages[0] || '';
  const isKijiweni = input.category === 'Kijiweni';
  const hasKijiweniImages =
    isKijiweni && (coverImage.length >= 10 || cleanImages.length > 0);
  const tags = input.tags.map((t) => sanitizeTextInput(t, 30)).filter(Boolean).slice(0, 5);

  if (isKijiweni) {
    if (!title && !body && !hasKijiweniImages) {
      throw new Error(
        'Huwezi kuchapisha chapisho tupu Kijiweni. Weka kichwa, maelezo au picha angalau moja.'
      );
    }
  } else {
    if (title.length < 5) {
      throw new Error('Kichwa cha mada lazima kiwe na herufi angalau 5.');
    }
    if (body.length < 10) {
      throw new Error('Maelezo ya mada lazima yawe na herufi angalau 10.');
    }
  }

  const topicRef = doc(collection(db, 'topics'));
  const userRef = doc(db, 'users', user.uid);
  const path = `topics/${topicRef.id}`;

  const payload: Record<string, unknown> = {
    title,
    body,
    category: input.category,
    tags,
    authorId: user.uid,
    authorName: sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80),
    authorPhoto: sanitizeTextInput(user.photoURL || '', 500),
    status: input.status === 'private' ? 'private' : 'open',
    isPinned: false,
    repliesCount: 0,
    upvotesCount: 0,
    sharesCount: 0,
    viewsCount: 0,
    acceptedReplyId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  };

  if (input.company) payload.company = sanitizeTextInput(input.company, 100);
  if (input.location) payload.location = sanitizeTextInput(input.location, 100);
  if (input.jobType) payload.jobType = sanitizeTextInput(input.jobType, 40);
  if (input.deadline) payload.deadline = sanitizeTextInput(input.deadline, 60);
  if (input.applyInfo) payload.applyInfo = sanitizeTextInput(input.applyInfo, 300);
  if (coverImage) payload.coverImage = coverImage;
  if (cleanImages.length > 0) payload.images = cleanImages;
  if (input.bodyFontStyle !== undefined) {
    payload.bodyFontStyle = normalizeKijiweniFontStyle(input.bodyFontStyle);
  }
  if (Array.isArray(input.references) && input.references.length > 0) {
    const cleanRefs = input.references
      .filter((r) => r && typeof r.url === 'string' && /^https?:\/\//i.test(r.url.trim()))
      .slice(0, 10)
      .map((r) => ({
        label: sanitizeTextInput(r.label || r.url, 120),
        url: sanitizeTextInput(r.url, 500),
      }));
    if (cleanRefs.length > 0) {
      payload.references = cleanRefs;
    }
  }

  try {
    const batch = writeBatch(db);
    batch.set(topicRef, payload);

    batch.update(userRef, {
      topicsCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    if (payload.status !== 'private') {
      const board = normalizeBoardCategory(input.category);
      const tab = board === 'Makala' ? 'makala' : board === 'Fursa' ? 'fursa' : 'kijiweni';
      const senderLabel = sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
      void dispatchBackgroundPush({
        eventId: `topic:${topicRef.id}`,
        scope: 'broadcast',
        title: `${senderLabel} · ${board}`,
        body: (title || body || (coverImage ? 'Ametuma picha mpya Kijiweni' : '')).slice(0, 180),
        url: `/?mada=${encodeURIComponent(topicRef.id)}`,
        tag: `malosha-topic-${topicRef.id}`,
        topicId: topicRef.id,
        tab,
        ...(coverImage ? { image: coverImage } : {}),
      });
    }

    return topicRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function editTopic(
  topicId: string,
  input: CreateTopicInput
): Promise<void> {
  const title = sanitizeTextInput(input.title, 140);
  const body = sanitizeTextInput(input.body, input.category === 'Makala' ? 900000 : 8000);
  const cleanImages = Array.isArray(input.images)
    ? input.images
        .map((url) => sanitizeTextInput(url, 2000))
        .filter((url) => url.length >= 10 && url.startsWith('https://'))
        .slice(0, 300)
    : undefined;
  const rawCover = input.coverImage !== undefined ? sanitizeTextInput(input.coverImage, 2000) : undefined;
  const coverImage = rawCover ?? (cleanImages && cleanImages.length > 0 ? cleanImages[0] : '');
  const isKijiweni = input.category === 'Kijiweni';
  const hasKijiweniImages =
    isKijiweni &&
    (coverImage.length >= 10 || (Array.isArray(cleanImages) && cleanImages.length > 0));
  const tags = input.tags.map((t) => sanitizeTextInput(t, 30)).filter(Boolean).slice(0, 5);

  if (isKijiweni) {
    if (!title && !body && !hasKijiweniImages) {
      throw new Error(
        'Huwezi kuhifadhi chapisho tupu Kijiweni. Weka kichwa, maelezo au picha angalau moja.'
      );
    }
  } else {
    if (title.length < 5) {
      throw new Error('Kichwa cha mada lazima kiwe na herufi angalau 5.');
    }
    if (body.length < 10) {
      throw new Error('Maelezo ya mada lazima yawe na herufi angalau 10.');
    }
  }

  const updatePayload: Record<string, unknown> = {
    title,
    body,
    category: input.category,
    tags,
    updatedAt: serverTimestamp(),
  };

  if (input.company !== undefined) updatePayload.company = sanitizeTextInput(input.company, 100);
  if (input.location !== undefined) updatePayload.location = sanitizeTextInput(input.location, 100);
  if (input.jobType !== undefined) updatePayload.jobType = sanitizeTextInput(input.jobType, 40);
  if (input.deadline !== undefined) updatePayload.deadline = sanitizeTextInput(input.deadline, 60);
  if (input.applyInfo !== undefined) updatePayload.applyInfo = sanitizeTextInput(input.applyInfo, 300);
  if (rawCover !== undefined) updatePayload.coverImage = rawCover;
  if (cleanImages !== undefined) updatePayload.images = cleanImages;
  if (input.bodyFontStyle !== undefined) {
    updatePayload.bodyFontStyle = normalizeKijiweniFontStyle(input.bodyFontStyle);
  }

  const path = `topics/${topicId}`;
  try {
    await updateDoc(doc(db, 'topics', topicId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTopicStatus(
  topicId: string,
  status: TopicStatus
): Promise<void> {
  const path = `topics/${topicId}`;
  try {
    await updateDoc(doc(db, 'topics', topicId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTopicPin(
  topicId: string,
  isPinned: boolean
): Promise<void> {
  const path = `topics/${topicId}`;
  try {
    await updateDoc(doc(db, 'topics', topicId), {
      isPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTopic(
  topicId: string,
  options?: { isAdmin?: boolean }
): Promise<void> {
  const path = `topics/${topicId}`;
  try {
    if (options?.isAdmin) {
      try {
        const subRefs: ReturnType<typeof doc>[] = [];
        const repliesSnap = await getDocs(collection(db, 'topics', topicId, 'replies'));
        for (const replyDoc of repliesSnap.docs) {
          const replyVotesSnap = await getDocs(
            collection(db, 'topics', topicId, 'replies', replyDoc.id, 'votes')
          );
          replyVotesSnap.docs.forEach((v) => subRefs.push(v.ref));
          subRefs.push(replyDoc.ref);
        }
        const topicVotesSnap = await getDocs(collection(db, 'topics', topicId, 'votes'));
        topicVotesSnap.docs.forEach((v) => subRefs.push(v.ref));
        if (subRefs.length > 0) {
          await deleteDocRefsInBatches(subRefs);
        }
      } catch {
        // Best-effort subcollection cleanup; never block deleting the parent topic
      }
    }

    await commitWithRetry(() => deleteDoc(doc(db, 'topics', topicId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface ReplyNotificationContext {
  topicTitle: string;
  topicCategory: string;
  topicAuthorId: string;
  targetReplyAuthorId?: string;
  rootReplyAuthorId?: string;
  replyActorPhoto?: string;
}

export async function ensureLiveNewsTopicPersisted(topic: Topic): Promise<void> {
  if (!topic?.id || !topic.id.startsWith('live_news_')) return;
  const topicRef = doc(db, 'topics', topic.id);

  try {
    const existing = await getDoc(topicRef);
    if (existing.exists()) return;
  } catch {
    // Proceed to create if initial read fails or races
  }

  const safeTitle = sanitizeTextInput(topic.title || 'Habari', 300) || 'Habari';
  const safeBody = sanitizeTextInput(topic.body || safeTitle, 50000) || safeTitle;
  const safeSource = sanitizeTextInput(topic.newsSource || topic.authorName || 'Malosha Wire', 120) || 'Malosha Wire';
  const safeAuthor = sanitizeTextInput(topic.newsAuthor || safeSource, 120);
  const safeCategoryLabel = sanitizeTextInput(topic.newsCategory || '', 60);
  const safeCycle = sanitizeTextInput(topic.aiCycleDayKey || '', 20);
  const safeTags = Array.isArray(topic.tags)
    ? Array.from(new Set(topic.tags.map((t) => sanitizeTextInput(String(t), 40)).filter(Boolean))).slice(0, 6)
    : [];
  const safeRefs = Array.isArray(topic.references)
    ? topic.references
        .filter((r) => r && typeof r.url === 'string' && /^https?:\/\//i.test(r.url))
        .slice(0, 10)
        .map((r) => ({
          label: sanitizeTextInput(r.label || safeSource, 120) || safeSource,
          url: sanitizeTextInput(r.url, 600),
        }))
    : [];
  const safeCover =
    typeof topic.coverImage === 'string' && /^https?:\/\//i.test(topic.coverImage.trim())
      ? sanitizeTextInput(topic.coverImage.trim(), 900)
      : '';
  const safeImages = Array.isArray(topic.images)
    ? topic.images
        .filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u.trim()))
        .slice(0, 4)
        .map((u) => sanitizeTextInput(u.trim(), 900))
    : safeCover
      ? [safeCover]
      : [];

  const payload: Record<string, unknown> = {
    title: safeTitle,
    body: safeBody,
    category: 'Kijiweni',
    tags: safeTags,
    authorId: 'malosha_live_wire',
    authorName: safeSource,
    authorPhoto: '',
    status: 'open',
    acceptedReplyId: '',
    isPinned: false,
    isAiNews: true,
    newsCategory: safeCategoryLabel,
    newsSource: safeSource,
    newsAuthor: safeAuthor,
    newsPublishedAtMs:
      typeof topic.newsPublishedAtMs === 'number' && topic.newsPublishedAtMs > 0
        ? topic.newsPublishedAtMs
        : Date.now(),
    aiCycleDayKey: safeCycle,
    references: safeRefs,
    ...(safeCover ? { coverImage: safeCover } : {}),
    ...(safeImages.length > 0 ? { images: safeImages } : {}),
    repliesCount: 0,
    upvotesCount: 0,
    sharesCount: 0,
    viewsCount: 0,
    createdAt: topic.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  };

  try {
    await setDoc(topicRef, payload);
  } catch (error) {
    // If another reader raced to persist this live_news doc milliseconds earlier, verify existence before throwing
    try {
      const checkAfter = await getDoc(topicRef);
      if (checkAfter.exists()) return;
    } catch {
      // Ignore secondary check failure
    }
    handleFirestoreError(error, OperationType.WRITE, `topics/${topic.id}`);
  }
}

export async function createReply(
  user: User,
  displayName: string,
  topicId: string,
  bodyRaw: string,
  parentReplyId = '',
  notifyContext?: ReplyNotificationContext
): Promise<string> {
  const body = sanitizeTextInput(bodyRaw, 4000);
  if (body.length < 2) {
    throw new Error('Jibu lazima liwe na herufi angalau 2.');
  }

  const replyRef = doc(collection(db, 'topics', topicId, 'replies'));
  const topicRef = doc(db, 'topics', topicId);
  const userRef = doc(db, 'users', user.uid);
  const path = `topics/${topicId}/replies/${replyRef.id}`;
  const safeAuthorName =
    sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safeActorPhoto = sanitizeTextInput(notifyContext?.replyActorPhoto || user.photoURL || '', 500);
  const cleanParentReplyId = sanitizeTextInput(parentReplyId, 128);

  try {
    const batch = writeBatch(db);
    batch.set(replyRef, {
      topicId,
      authorId: user.uid,
      authorName: safeAuthorName,
      authorPhoto: safeActorPhoto,
      body,
      parentReplyId: cleanParentReplyId,
      isAcceptedAnswer: false,
      upvotesCount: 0,
      isDeleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(topicRef, {
      repliesCount: increment(1),
      lastActivityAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (notifyContext) {
      const recipients = new Map<string, UserNotificationType>();
      const validId = (id?: string): id is string =>
        Boolean(
          id &&
            /^[a-zA-Z0-9_\-]{1,128}$/.test(id) &&
            id !== user.uid &&
            id !== 'malosha_live_wire'
        );

      if (validId(notifyContext.targetReplyAuthorId)) {
        recipients.set(notifyContext.targetReplyAuthorId, 'comment_reply');
      }
      if (validId(notifyContext.rootReplyAuthorId) && !recipients.has(notifyContext.rootReplyAuthorId)) {
        recipients.set(notifyContext.rootReplyAuthorId, 'comment_reply');
      }
      if (validId(notifyContext.topicAuthorId) && !recipients.has(notifyContext.topicAuthorId)) {
        recipients.set(notifyContext.topicAuthorId, 'post_comment');
      }

      const safeTitle = sanitizeTextInput(notifyContext.topicTitle || '', 140);
      const safeBoard = normalizeBoardCategory(notifyContext.topicCategory);
      const safePreview = sanitizeTextInput(body, 200) || 'Maoni mapya';

      recipients.forEach((notifType, recipientId) => {
        const notifRef = doc(collection(db, 'users', recipientId, 'notifications'));
        batch.set(notifRef, {
          recipientId,
          actorId: user.uid,
          actorName: safeAuthorName,
          actorPhoto: safeActorPhoto,
          type: notifType,
          topicId,
          topicTitle: safeTitle,
          topicCategory: safeBoard,
          replyId: replyRef.id,
          parentReplyId: cleanParentReplyId,
          replyPreview: safePreview,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      });
    }

    await batch.commit();

    // Update commenter's personal repliesCount in best-effort non-blocking call so missing user docs never fail comments
    void updateDoc(userRef, {
      repliesCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    if (notifyContext) {
      const recipients: string[] = [];
      const validUid = (id?: string): id is string =>
        Boolean(id && /^[a-zA-Z0-9_\-]{1,128}$/.test(id) && id !== user.uid);
      if (validUid(notifyContext.targetReplyAuthorId)) recipients.push(notifyContext.targetReplyAuthorId);
      if (validUid(notifyContext.rootReplyAuthorId) && !recipients.includes(notifyContext.rootReplyAuthorId)) {
        recipients.push(notifyContext.rootReplyAuthorId);
      }
      if (validUid(notifyContext.topicAuthorId) && !recipients.includes(notifyContext.topicAuthorId)) {
        recipients.push(notifyContext.topicAuthorId);
      }
      if (recipients.length > 0) {
        const board = normalizeBoardCategory(notifyContext.topicCategory);
        const tab = board === 'Makala' ? 'makala' : board === 'Fursa' ? 'fursa' : 'kijiweni';
        void dispatchBackgroundPush({
          eventId: `reply:${replyRef.id}`,
          scope: 'users',
          recipientIds: recipients,
          title: `${safeAuthorName} · ${notifyContext.topicTitle ? notifyContext.topicTitle.slice(0, 50) : board}`,
          body: body.slice(0, 180),
          url: `/?mada=${encodeURIComponent(topicId)}`,
          tag: `malosha-reply-${replyRef.id}`,
          topicId,
          tab,
        });
      }
    }

    return replyRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export const READ_NOTIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

export async function markUserNotificationRead(
  uid: string,
  notificationId: string
): Promise<void> {
  if (!uid || !notificationId) return;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      isRead: true,
      readAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if already deleted or offline
  }
}

export async function markAllUserNotificationsRead(
  uid: string,
  notificationIds: string[]
): Promise<void> {
  if (!uid || notificationIds.length === 0) return;
  try {
    for (let i = 0; i < notificationIds.length; i += 450) {
      const chunk = notificationIds.slice(i, i + 450);
      const batch = writeBatch(db);
      chunk.forEach((nid) => {
        batch.update(doc(db, 'users', uid, 'notifications', nid), {
          isRead: true,
          readAt: serverTimestamp(),
        });
      });
      await batch.commit();
    }
  } catch {
    // Non-fatal
  }
}

export async function cleanupExpiredReadNotifications(
  uid: string,
  notifications: UserNotification[]
): Promise<string[]> {
  if (!uid || notifications.length === 0) return [];
  const now = Date.now();
  const expiredIds = notifications
    .filter((n) => {
      if (!n.isRead) return false;
      const readMs = n.readAt
        ? n.readAt.toMillis()
        : n.createdAt
          ? n.createdAt.toMillis()
          : 0;
      return readMs > 0 && now - readMs >= READ_NOTIFICATION_TTL_MS;
    })
    .map((n) => n.id);

  if (expiredIds.length === 0) return [];

  const deleted: string[] = [];
  for (let i = 0; i < expiredIds.length; i += 450) {
    const chunk = expiredIds.slice(i, i + 450);
    try {
      const batch = writeBatch(db);
      chunk.forEach((nid) => {
        batch.delete(doc(db, 'users', uid, 'notifications', nid));
      });
      await batch.commit();
      deleted.push(...chunk);
    } catch {
      // Fallback per-doc delete if one fails
      for (const nid of chunk) {
        try {
          await deleteDoc(doc(db, 'users', uid, 'notifications', nid));
          deleted.push(nid);
        } catch {
          // Ignore individual failures
        }
      }
    }
  }
  return deleted;
}

export async function editReply(
  topicId: string,
  replyId: string,
  bodyRaw: string
): Promise<void> {
  const body = sanitizeTextInput(bodyRaw, 4000);
  if (body.length < 2) {
    throw new Error('Jibu lazima liwe na herufi angalau 2.');
  }

  const path = `topics/${topicId}/replies/${replyId}`;
  try {
    await updateDoc(doc(db, 'topics', topicId, 'replies', replyId), {
      body,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteReply(
  topicId: string,
  replyId: string,
  topicStatus: TopicStatus
): Promise<void> {
  const replyRef = doc(db, 'topics', topicId, 'replies', replyId);
  const topicRef = doc(db, 'topics', topicId);
  const path = `topics/${topicId}/replies/${replyId}`;

  try {
    const batch = writeBatch(db);
    batch.update(replyRef, {
      isDeleted: true,
      body: '[Jibu hili limefutwa na mwandishi]',
      updatedAt: serverTimestamp(),
    });

    if (topicStatus === 'open') {
      batch.update(topicRef, {
        repliesCount: increment(-1),
        lastActivityAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleAcceptReply(
  topicId: string,
  replyId: string,
  currentlyAccepted: boolean,
  previousAcceptedReplyId: string
): Promise<void> {
  const topicRef = doc(db, 'topics', topicId);
  const targetReplyRef = doc(db, 'topics', topicId, 'replies', replyId);
  const path = `topics/${topicId}`;

  try {
    const batch = writeBatch(db);
    if (currentlyAccepted) {
      batch.update(topicRef, {
        acceptedReplyId: '',
        updatedAt: serverTimestamp(),
      });
      batch.update(targetReplyRef, {
        isAcceptedAnswer: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      if (previousAcceptedReplyId && previousAcceptedReplyId !== replyId) {
        const prevRef = doc(db, 'topics', topicId, 'replies', previousAcceptedReplyId);
        batch.update(prevRef, {
          isAcceptedAnswer: false,
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(topicRef, {
        acceptedReplyId: replyId,
        updatedAt: serverTimestamp(),
      });
      batch.update(targetReplyRef, {
        isAcceptedAnswer: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTopicVote(
  topicId: string,
  userId: string,
  hasVoted: boolean
): Promise<void> {
  const voteRef = doc(db, 'topics', topicId, 'votes', userId);
  const topicRef = doc(db, 'topics', topicId);
  const path = `topics/${topicId}/votes/${userId}`;

  try {
    let currentlyVoted = hasVoted;
    try {
      const snap = await getDoc(voteRef);
      currentlyVoted = snap.exists();
    } catch {
      currentlyVoted = hasVoted;
    }

    const batch = writeBatch(db);
    if (currentlyVoted) {
      batch.delete(voteRef);
      batch.update(topicRef, {
        upvotesCount: increment(-1),
      });
    } else {
      batch.set(voteRef, {
        userId,
        createdAt: serverTimestamp(),
      });
      batch.update(topicRef, {
        upvotesCount: increment(1),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleReplyVote(
  topicId: string,
  replyId: string,
  userId: string,
  hasVoted: boolean
): Promise<void> {
  const voteRef = doc(db, 'topics', topicId, 'replies', replyId, 'votes', userId);
  const replyRef = doc(db, 'topics', topicId, 'replies', replyId);
  const path = `topics/${topicId}/replies/${replyId}/votes/${userId}`;

  try {
    const batch = writeBatch(db);
    if (hasVoted) {
      batch.delete(voteRef);
      batch.update(replyRef, {
        upvotesCount: increment(-1),
      });
    } else {
      batch.set(voteRef, {
        userId,
        createdAt: serverTimestamp(),
      });
      batch.update(replyRef, {
        upvotesCount: increment(1),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function incrementTopicShareCount(topicId: string): Promise<void> {
  if (!topicId) return;
  if (!auth.currentUser || auth.currentUser.isAnonymous) return;
  const topicRef = doc(db, 'topics', topicId);
  try {
    await updateDoc(topicRef, {
      sharesCount: increment(1),
    });
  } catch {
    // Non-fatal: share action already succeeded locally
  }
}

const VIEWED_TOPICS_STORAGE_KEY_PREFIX = 'malosha_viewed_topics_v2_';
const viewedTopicsSessionSet = new Set<string>();
const viewingTopicsInFlightSet = new Set<string>();

function topicViewScopedKey(topicId: string, uid: string): string {
  return `${uid}:${topicId}`;
}

export function hasRecordedTopicView(topicId: string, uid?: string | null): boolean {
  const cleanUid = (uid || auth.currentUser?.uid || '').trim();
  if (!topicId || !cleanUid) return false;
  if (viewedTopicsSessionSet.has(topicViewScopedKey(topicId, cleanUid))) return true;
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(`${VIEWED_TOPICS_STORAGE_KEY_PREFIX}${cleanUid}`);
    if (!raw) return false;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) && arr.includes(topicId);
  } catch {
    return false;
  }
}

export async function incrementTopicViewCount(topicId: string): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!topicId || !currentUser || currentUser.isAnonymous) return false;
  const uid = currentUser.uid;
  const scopedKey = topicViewScopedKey(topicId, uid);
  if (hasRecordedTopicView(topicId, uid) || viewingTopicsInFlightSet.has(scopedKey)) {
    return false;
  }

  viewingTopicsInFlightSet.add(scopedKey);
  try {
    await updateDoc(doc(db, 'topics', topicId), {
      viewsCount: increment(1),
    });
    viewedTopicsSessionSet.add(scopedKey);
    if (typeof window !== 'undefined') {
      try {
        const storageKey = `${VIEWED_TOPICS_STORAGE_KEY_PREFIX}${uid}`;
        const raw = window.localStorage.getItem(storageKey);
        const parsed = raw ? JSON.parse(raw) : [];
        const arr = Array.isArray(parsed)
          ? parsed.filter((x): x is string => typeof x === 'string' && x !== topicId)
          : [];
        arr.unshift(topicId);
        window.localStorage.setItem(storageKey, JSON.stringify(arr.slice(0, 600)));
      } catch {
        // Ignore storage quota errors
      }
    }
    return true;
  } catch {
    return false;
  } finally {
    viewingTopicsInFlightSet.delete(scopedKey);
  }
}

export async function submitReport(
  reporterId: string,
  targetType: 'topic' | 'reply' | 'video',
  targetId: string,
  topicId: string,
  reason: ReportReason,
  detailsRaw: string,
  ruleNumber?: number
): Promise<void> {
  const reportRef = doc(collection(db, 'reports'));
  const path = `reports/${reportRef.id}`;
  const cleanRuleNum =
    ruleNumber && Number.isFinite(ruleNumber)
      ? Math.max(0, Math.min(13, Math.round(ruleNumber)))
      : 0;
  try {
    await setDoc(reportRef, {
      reporterId,
      targetType,
      targetId,
      topicId,
      reason,
      ...(cleanRuleNum > 0 ? { ruleNumber: cleanRuleNum } : {}),
      details: sanitizeTextInput(detailsRaw, 500),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReportStatus(
  reportId: string,
  status: 'reviewed' | 'dismissed'
): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function seedStarterTopics(user: User, displayName: string): Promise<void> {
  const starters: CreateTopicInput[] = [
    // Kijiweni social posts
    {
      title: 'Kijiweni Leo: Siri gani ndogo ya maisha imekusaidia sana mwaka huu?',
      body: `Wakati mwingine mambo makubwa maishani yanaanza na maamuzi madogo ya kila siku.\n\nBinafsi nimejifunza kupanga ratiba ya asubuhi mapema na kuepuka mitandao saa ya kwanza baada ya kuamka. Wewe ni jambo gani jema limebadilisha siku zako?\n\nPenda chapisho, toa maoni, na ushiriki na marafiki!`,
      category: 'Kijiweni',
      tags: ['kijiweni', 'maisha', 'gumzo'],
    },
    {
      title: 'Mechi ya wikendi hii: Nani atashinda vita ya kiungo katikati ya uwanja?',
      body: `Mashabiki wa soka wamegawanyika kuhusu mbinu za makocha kuelekea mchezo mkubwa wa wikendi.\n\nTuachie utabiri wako hapa chini na utuelezee mchezaji mmoja unayemwamini kuamua matokeo.`,
      category: 'Kijiweni',
      tags: ['kijiweni', 'soka', 'michezo'],
    },
    // Fursa — Matangazo ya Ajira za Vijana
    {
      title: 'Afisa Masoko wa Kidijitali (Vijana) — Dar es Salaam',
      body: `Tunatafuta kijana mbunifu na mwenye uzoefu wa kuendesha kampeni za mitandao ya kijamii, uandishi wa maudhui ya Kiswahili na Kiingereza, pamoja na uchambuzi wa takwimu za wateja.\n\n**Majukumu Makuu:**\n- Kuandaa ratiba ya maudhui ya kila wiki\n- Kusimamia matangazo ya kidijitali na majibu kwa wateja\n- Kushirikiana na timu ya mauzo kuongeza wateja wapya\n\n**Sifa Zinazohitajika:**\n- Shahada au Stashahada ya Masoko, Mawasiliano, au fani inayofanana\n- Uzoefu wa angalau mwaka 1 au sampuli za kazi zilizokamilika`,
      category: 'Fursa',
      tags: ['ajira', 'masoko', 'vijana'],
      company: 'Swahili Digital Hub Ltd',
      location: 'Dar es Salaam (Mseto / Hybrid)',
      jobType: 'Ajira Kamili',
      deadline: '30 Novemba 2026',
      applyInfo: 'Tuma CV na barua ya maombi kupitia ajira@swahilidigital.example au tovuti ya kampuni.',
    },
    {
      title: 'Mafunzo kwa Vitendo (Internship): Mhandisi wa Programu (Frontend & Mobile)',
      body: `Programu ya miezi 6 kwa wahitimu vijana wanaopenda teknolojia ya React, TypeScript, na ujenzi wa mifumo ya simu.\n\nWashiriki watapata posho ya kila mwezi, ushauri wa karibu kutoka kwa wahandisi wazoefu, na nafasi ya ajira ya kudumu baada ya kuhitimu mafunzo.`,
      category: 'Fursa',
      tags: ['internship', 'teknolojia', 'vijana'],
      company: 'Kilimanjaro Tech Labs',
      location: 'Arusha / Kazi Mtandaoni',
      jobType: 'Mafunzo (Internship)',
      deadline: '15 Desemba 2026',
      applyInfo: 'Wasilisha kiungo cha GitHub na maelezo mafupi ya miradi yako kupitia careers@ktech.example.',
    },
    {
      title: 'Ruzuku ya Mtaji kwa Vijana Wajasiriamali wa Kilimo-Biashara',
      body: `Mfuko wa kukuza ubunifu wa vijana unakaribisha maombi ya miradi ya kilimo cha kisasa, uhifadhi wa mazao, na usindikaji.\n\nVikundi vya vijana wenye umri wa miaka 18–35 vinaweza kuomba ufadhili wa vifaa na mafunzo ya usimamizi wa biashara.`,
      category: 'Fursa',
      tags: ['fursa', 'kilimo', 'ruzuku'],
      company: 'Mpango wa Vijana AgriFund',
      location: 'Mikoa Yote (Tanzania & Kenya)',
      jobType: 'Ufadhili & Ruzuku',
      deadline: '20 Desemba 2026',
      applyInfo: 'Pakua fomu ya maombi na uambatanishe mpango mfupi wa biashara wa kurasa 3.',
    },
    // Makala — BBC Swahili style
    {
      title: 'Kwa nini uchumi wa kidijitali Afrika Mashariki unavutia kizazi kipya cha wabunifu',
      body: `Katika mitaa yenye pilikapilika ya Dar es Salaam, Nairobi, na Kampala, kizazi kipya cha wahandisi vijana kinabadilisha namna huduma za kifedha, biashara ndogo, na elimu zinavyofanya kazi.\n\nTofauti na muongo uliopita ambapo kampuni nyingi zilitegemea teknolojia kutoka nje, sasa wabunifu wa ndani wanaunda mifumo inayojibu changamoto halisi za jamii zao — kuanzia malipo ya papo hapo kwa simu hadi majukwaa ya kuunganisha wakulima na masoko.\n\n> Tunajenga suluhu tukielewa mazingira ya mtumiaji wa kawaida anayetumia simu yenye bando dogo.\n\nWachambuzi wa uchumi wanasema ukuaji huu unahitaji uwekezaji thabiti katika nishati ya uhakika, sera zinazolinda faragha ya data, na mafunzo ya vitendo vyuoni ili kuendeleza kasi iliyopo.`,
      category: 'Makala',
      tags: ['makala', 'teknolojia', 'uchumi'],
      coverImage: MAKALA_COVERS[0].path,
    },
    {
      title: 'Kilimo cha vitalu (greenhouse) na umwagiliaji wa matone vyabadilisha maisha ya wakulima vijana',
      body: `Mabadiliko ya tabianchi yamewafanya wakulima wengi kutafuta mbinu mbadala za kulinda mavuno yao dhidi ya ukame.\n\nKupitia teknolojia ya umwagiliaji wa matone na vitalu vya kisasa, wakulima vijana wanazalisha mbogamboga na matunda mwaka mzima kwa kutumia maji kidogo zaidi kuliko kilimo cha kawaida.\n\nWataalamu wa kilimo wanashauri kuanza na kipande kidogo cha ardhi chenye mpango wa soko kabla ya kupanua mradi.`,
      category: 'Makala',
      tags: ['makala', 'kilimo', 'tabianchi'],
      coverImage: MAKALA_COVERS[1].path,
    },
    {
      title: 'Nishati ya jua vijijini: Mwanga mpya kwa zahanati, shule, na biashara ndogo',
      body: `Upatikanaji wa umeme wa jua kupitia mifumo midogo ya jamii (mini-grids) umeleta mabadiliko makubwa katika maeneo yaliyo mbali na gridi kuu ya taifa.\n\nZahanati zinahifadhi chanjo kwa usalama, wanafunzi wanasoma saa za jioni, na mafundi wa ndani wanapata ajira za kutunza mitambo hiyo.`,
      category: 'Makala',
      tags: ['makala', 'nishati', 'maendeleo'],
      coverImage: MAKALA_COVERS[2].path,
    },
    {
      title: 'Jinsi maktaba za kidijitali zinavyofungua milango ya tafiti kwa wanafunzi wa vyuo vikuu',
      body: `Upatikanaji wa vitabu vya kisasa na majarida ya kitaaluma mtandaoni unapunguza pengo la maarifa kati ya vyuo vya mijini na mikoani.\n\nWahadhiri wanasisitiza umuhimu wa kufundisha wanafunzi mbinu bora za utafiti na uhakiki wa vyanzo vya habari ili kuepuka taarifa potofu.`,
      category: 'Makala',
      tags: ['makala', 'elimu', 'utafiti'],
      coverImage: MAKALA_COVERS[3].path,
    },
  ];

  for (const item of starters) {
    await createTopic(user, displayName, item);
  }
}

export interface SendChatMessageInput {
  customId?: string;
  text?: string;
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
  viewOnce?: boolean;
}

export function generateChatMessageId(): string {
  return doc(collection(db, 'forum_chat_messages')).id;
}

export async function sendChatMessage(
  user: User,
  displayName: string,
  input: SendChatMessageInput
): Promise<string> {
  const text = sanitizeTextInput(input.text || '', 2000);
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
  const forwardedFromName = input.forwardedFromName
    ? sanitizeTextInput(input.forwardedFromName, 80)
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
      ? doc(db, 'forum_chat_messages', input.customId)
      : doc(collection(db, 'forum_chat_messages'));
  const path = `forum_chat_messages/${msgRef.id}`;

  try {
    await commitWithRetry(() =>
      setDoc(msgRef, {
        senderId: user.uid,
        senderName: sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama',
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
        ...(forwardedFromName ? { forwardedFromName } : {}),
        isDeleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    const senderLabel =
      sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
    const preview =
      text ||
      (attachmentType === 'audio'
        ? '🎤 Ujumbe wa sauti'
        : attachmentType === 'image'
          ? '📷 Alituma picha mpya'
          : `📄 ${attachmentName || 'Alituma nyaraka'}`);
    void dispatchBackgroundPush({
      eventId: `gchat:${msgRef.id}`,
      scope: 'broadcast',
      title: `${senderLabel} · Mchat Group`,
      body: preview.slice(0, 180),
      url: '/?tab=mchart&view=messages',
      tag: 'malosha-chat-msg',
      tab: 'mchart',
      view: 'messages',
      ...(attachmentType === 'image' && attachmentUrl.startsWith('https://')
        ? { image: attachmentUrl }
        : {}),
    });

    return msgRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function editChatMessage(messageId: string, newText: string): Promise<void> {
  const cleanText = sanitizeTextInput(newText, 2000);
  if (!cleanText) {
    throw new Error('Ujumbe hauwezi kuwa mtupu.');
  }
  const path = `forum_chat_messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'forum_chat_messages', messageId), {
      text: cleanText,
      isEdited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleChatMessageReaction(
  messageId: string,
  emoji: string,
  uid: string,
  currentReactions?: Record<string, string[]>
): Promise<void> {
  if (!uid || !emoji) return;
  const path = `forum_chat_messages/${messageId}`;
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
  try {
    await updateDoc(doc(db, 'forum_chat_messages', messageId), {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteChatMessage(messageId: string): Promise<void> {
  const path = `forum_chat_messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'forum_chat_messages', messageId), {
      isDeleted: true,
      text: '[Ujumbe huu umefutwa]',
      attachmentType: 'none',
      attachmentUrl: '',
      attachmentName: '',
      attachmentSize: 0,
      attachmentMime: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChatMessageForMe(messageId: string, uid: string): Promise<void> {
  if (!uid) return;
  const path = `forum_chat_messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'forum_chat_messages', messageId), {
      deletedForUids: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clearAllChatMessages(): Promise<number> {
  const path = 'forum_chat_messages';
  try {
    const snap = await getDocs(collection(db, path));
    if (snap.empty) return 0;

    const docs = snap.docs;
    for (let i = 0; i < docs.length; i += 450) {
      const chunk = docs.slice(i, i + 450);
      const batch = writeBatch(db);
      chunk.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    return docs.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const DEFAULT_MCHART_GROUP_SETTINGS: MchartGroupSettings = {
  groupName: 'Malosha Forums · Kundi Kuu',
  groupPhotoUrl: '',
  description:
    'Kundi rasmi la mijadala, taarifa za haraka, nyaraka, picha na sauti za wanachama wote wa Malosha Forums.',
  isLocked: false,
  disappearAfterSeconds: 86400,
  kickedUids: [],
  inviteCode: 'malosha',
  updatedBy: '',
  updatedAt: null,
};

function parseGroupSettingsDoc(data: Record<string, unknown> | undefined): MchartGroupSettings {
  if (!data) return DEFAULT_MCHART_GROUP_SETTINGS;
  return {
    groupName:
      typeof data.groupName === 'string' && data.groupName.trim().length >= 2
        ? data.groupName.trim()
        : DEFAULT_MCHART_GROUP_SETTINGS.groupName,
    groupPhotoUrl: typeof data.groupPhotoUrl === 'string' ? data.groupPhotoUrl : '',
    description:
      typeof data.description === 'string'
        ? data.description
        : DEFAULT_MCHART_GROUP_SETTINGS.description,
    isLocked: Boolean(data.isLocked),
    disappearAfterSeconds:
      typeof data.disappearAfterSeconds === 'number' && data.disappearAfterSeconds >= 0
        ? Math.min(2592000, Math.floor(data.disappearAfterSeconds))
        : DEFAULT_MCHART_GROUP_SETTINGS.disappearAfterSeconds,
    kickedUids: Array.isArray(data.kickedUids)
      ? data.kickedUids.filter((u): u is string => typeof u === 'string').slice(0, 200)
      : [],
    inviteCode:
      typeof data.inviteCode === 'string' && /^[a-zA-Z0-9_\-]{3,40}$/.test(data.inviteCode)
        ? data.inviteCode
        : DEFAULT_MCHART_GROUP_SETTINGS.inviteCode,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    updatedAt: (data.updatedAt as Timestamp | null) || null,
  };
}

const SETTINGS_READ_CACHE_TTL_MS = 30 * 60 * 1000;
const TRANSIENT_SETTINGS_CACHE_TTL_MS = 5 * 60 * 1000;
const SETTINGS_LS_PREFIX = 'malosha_fs_setting_v1:';
const settingsReadCache = new Map<string, { ts: number; data: unknown }>();

function isPersistentSettingKey(key: string): boolean {
  return (
    key.startsWith('site_settings/') ||
    key === 'business_ads/active'
  );
}

function readCachedSettingEntry<T>(key: string): T | null {
  const ttl = isPersistentSettingKey(key)
    ? SETTINGS_READ_CACHE_TTL_MS
    : TRANSIENT_SETTINGS_CACHE_TTL_MS;
  const hit = settingsReadCache.get(key);
  if (hit && Date.now() - hit.ts < ttl) {
    return hit.data as T;
  }
  if (isPersistentSettingKey(key) && typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${SETTINGS_LS_PREFIX}${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { ts: number; data: T };
        if (parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts < ttl) {
          settingsReadCache.set(key, parsed);
          return parsed.data;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  return null;
}

function writeCachedSettingEntry(key: string, data: unknown): void {
  const entry = { ts: Date.now(), data };
  settingsReadCache.set(key, entry);
  if (isPersistentSettingKey(key) && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${SETTINGS_LS_PREFIX}${key}`, JSON.stringify(entry));
    } catch {
      // ignore storage quota errors
    }
  }
}

function clearCachedSettingEntry(key: string): void {
  settingsReadCache.delete(key);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(`${SETTINGS_LS_PREFIX}${key}`);
    } catch {
      // ignore storage errors
    }
  }
}

export function subscribeMchartGroupSettings(
  onChange: (settings: MchartGroupSettings) => void
): () => void {
  const cacheKey = 'site_settings/mchart_group';
  const cached = readCachedSettingEntry<MchartGroupSettings>(cacheKey);
  if (cached) {
    onChange(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    onChange(DEFAULT_MCHART_GROUP_SETTINGS);
    return () => {};
  }
  let cancelled = false;
  void getDoc(doc(db, 'site_settings', 'mchart_group'))
    .then((snap) => {
      if (cancelled) return;
      const val = snap.exists() ? parseGroupSettingsDoc(snap.data()) : DEFAULT_MCHART_GROUP_SETTINGS;
      writeCachedSettingEntry(cacheKey, val);
      onChange(val);
    })
    .catch((err) => {
      if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
      if (!cancelled) onChange(DEFAULT_MCHART_GROUP_SETTINGS);
    });
  return () => {
    cancelled = true;
  };
}

export async function fetchMchartGroupSettings(): Promise<MchartGroupSettings> {
  try {
    const snap = await getDoc(doc(db, 'site_settings', 'mchart_group'));
    return snap.exists() ? parseGroupSettingsDoc(snap.data()) : DEFAULT_MCHART_GROUP_SETTINGS;
  } catch {
    return DEFAULT_MCHART_GROUP_SETTINGS;
  }
}

export async function updateMchartGroupSettings(
  user: User,
  current: MchartGroupSettings,
  patch: Partial<Omit<MchartGroupSettings, 'updatedBy' | 'updatedAt'>>
): Promise<MchartGroupSettings> {
  const path = 'site_settings/mchart_group';
  const mergedGroupName =
    sanitizeTextInput(patch.groupName ?? current.groupName, 80) ||
    DEFAULT_MCHART_GROUP_SETTINGS.groupName;
  const mergedPhoto = sanitizeTextInput(patch.groupPhotoUrl ?? current.groupPhotoUrl, 500);
  const mergedDescription = sanitizeTextInput(patch.description ?? current.description, 400);
  const mergedIsLocked = patch.isLocked !== undefined ? Boolean(patch.isLocked) : current.isLocked;
  const rawDisappear =
    patch.disappearAfterSeconds !== undefined
      ? patch.disappearAfterSeconds
      : current.disappearAfterSeconds;
  const mergedDisappear = Math.max(0, Math.min(2592000, Math.floor(Number(rawDisappear) || 0)));
  const mergedKicked = Array.from(
    new Set((patch.kickedUids ?? current.kickedUids).filter((u) => /^[a-zA-Z0-9_\-]{1,128}$/.test(u)))
  ).slice(0, 200);
  const rawInvite = sanitizeTextInput(patch.inviteCode ?? current.inviteCode, 40);
  const mergedInvite = /^[a-zA-Z0-9_\-]{3,40}$/.test(rawInvite)
    ? rawInvite
    : DEFAULT_MCHART_GROUP_SETTINGS.inviteCode;

  try {
    await setDoc(doc(db, 'site_settings', 'mchart_group'), {
      groupName: mergedGroupName,
      groupPhotoUrl: mergedPhoto.startsWith('https://') ? mergedPhoto : '',
      description: mergedDescription,
      isLocked: mergedIsLocked,
      disappearAfterSeconds: mergedDisappear,
      kickedUids: mergedKicked,
      inviteCode: mergedInvite,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    return {
      groupName: mergedGroupName,
      groupPhotoUrl: mergedPhoto.startsWith('https://') ? mergedPhoto : '',
      description: mergedDescription,
      isLocked: mergedIsLocked,
      disappearAfterSeconds: mergedDisappear,
      kickedUids: mergedKicked,
      inviteCode: mergedInvite,
      updatedBy: user.uid,
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pruneExpiredGroupMessages(disappearAfterSeconds: number): Promise<number> {
  if (!disappearAfterSeconds || disappearAfterSeconds <= 0) return 0;
  try {
    const cutoffTs = Timestamp.fromMillis(Date.now() - disappearAfterSeconds * 1000);
    const snap = await getDocs(
      query(
        collection(db, 'forum_chat_messages'),
        where('createdAt', '<=', cutoffTs),
        limit(200)
      )
    );
    if (snap.empty) return 0;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return snap.size;
  } catch {
    return 0;
  }
}

export function subscribeMchartGroupReadCursors(
  onChange: (cursors: MchartGroupReadCursor[]) => void
): () => void {
  const cacheKey = 'mchart_group_reads';
  const cached = readCachedSettingEntry<MchartGroupReadCursor[]>(cacheKey);
  if (cached) {
    onChange(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    onChange([]);
    return () => {};
  }
  let cancelled = false;
  const q = query(collection(db, 'mchart_group_reads'), limit(40));
  void getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const list: MchartGroupReadCursor[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Mwanachama'),
          photoURL: String(data.photoURL || ''),
          lastReadAt: (data.lastReadAt as Timestamp | null) || null,
        };
      });
      writeCachedSettingEntry(cacheKey, list);
      onChange(list);
    })
    .catch((err) => {
      if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
      if (!cancelled) onChange([]);
    });
  return () => {
    cancelled = true;
  };
}

export async function markGroupChatRead(
  user: User,
  displayName: string,
  photoURL: string
): Promise<void> {
  if (!user.uid) return;
  const cleanName =
    sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const cleanPhoto = sanitizeTextInput(photoURL || user.photoURL || '', 500);
  await enqueueCoalescedWrite(
    `groupread:${user.uid}`,
    async () => {
      try {
        await setDoc(doc(db, 'mchart_group_reads', user.uid), {
          uid: user.uid,
          displayName: cleanName,
          photoURL: cleanPhoto,
          lastReadAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking read receipt sync
      }
    },
    1800
  );
}

export interface FormattedNoteResult {
  title: string;
  subtitle: string;
  body: string;
  summary: string;
  wordCount: number;
  fileName: string;
}

const MAX_FIRESTORE_NOTE_CHARS = 900_000;

function splitDenseParagraphForMobile(paragraph: string): string[] {
  if (paragraph.length <= 420) return [paragraph];
  // Never split inside inline color/bg/underline/link markup
  if (/\[(?:color|bg)=#[0-9a-fA-F]{3,6}\]/i.test(paragraph)) {
    return [paragraph];
  }
  const sentences = paragraph.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [paragraph];
  const chunks: string[] = [];
  let current = '';
  for (const s of sentences) {
    const cleanS = s.trim();
    if (!cleanS) continue;
    if (current && current.length + cleanS.length > 340) {
      chunks.push(current);
      current = cleanS;
    } else {
      current = current ? `${current} ${cleanS}` : cleanS;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [paragraph];
}

const CLI_COMMAND_REGEX =
  /^(?:\$\s+|sudo\s+|npm\s+|npx\s+|yarn\s+|pnpm\s+|bun\s+|pip3?\s+|python3?\s+|node\s+|tsx\s+|ts-node\s+|git\s+|docker(?:-compose)?\s+|kubectl\s+|helm\s+|curl\s+|wget\s+|ssh\s+|scp\s+|rsync\s+|firebase\s+|gcloud\s+|aws\s+|az\s+|terraform\s+|ansible\s+|systemctl\s+|service\s+|journalctl\s+|apt(?:-get)?\s+|yum\s+|dnf\s+|brew\s+|apk\s+|pkg\s+|termux-[\w-]+\s+|adb\s+|fastboot\s+|ffmpeg\s+|openssl\s+|chmod\s+|chown\s+|mkdir\s+|cd\s+|ls(?:\s+-[\w-]+|\s+\S*[/.])|rm\s+-|cp\s+|mv\s+|cat\s+\S*[/.~]|touch\s+|tail\s+-|head\s+-|grep\s+|sed\s+|awk\s+|tar\s+|unzip\s+|pm2\s+|nginx\s+|psql\s+|mysql\s+|sqlite3\s+|redis-cli\s+|export\s+[A-Z0-9_]+=)/i;

function detectCodeLanguage(codeLines: string[]): string {
  const joined = codeLines.join('\n');
  if (
    CLI_COMMAND_REGEX.test(joined.trim()) ||
    /^\s*(?:\$\s+)?(?:npm|npx|yarn|pnpm|bun|pip3?|git|docker|kubectl|curl|wget|sudo|cd|mkdir|chmod|firebase|gcloud|aws|apt|apt-get|brew|pkg|python3?|node|tsx|systemctl|ssh|export)\b/m.test(
      joined
    )
  ) {
    return 'bash';
  }
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE TABLE|ALTER TABLE|DROP TABLE)\b/im.test(joined)) {
    return 'sql';
  }
  if (/<\/?[a-zA-Z][a-zA-Z0-9-]*(\s|>|\/>)/.test(joined) && !/=>/.test(joined)) {
    return 'html';
  }
  if (/^\s*(def |class .*:|from .+ import |elif\b|print\()/m.test(joined)) {
    return 'python';
  }
  if (/^\s*(interface |type \w+\s*=|:\s*(string|number|boolean)\b)/m.test(joined)) {
    return 'typescript';
  }
  if (
    /^\s*(const|let|var|function|export|import|async\s+function|console\.log)\b/m.test(joined) ||
    /=>/.test(joined)
  ) {
    return 'javascript';
  }
  if (/^\s*[\[{]/.test(joined) && /"[\w-]+"\s*:/.test(joined)) {
    return 'json';
  }
  if (/^\s*([.#]?[a-zA-Z][\w-]*)\s*\{[^}]*:\s*[^}]+\}/m.test(joined)) {
    return 'css';
  }
  return 'code';
}

function isStrongSingleCodeLine(trimmed: string): boolean {
  if (!trimmed || trimmed.length > 340) return false;
  // Never misclassify Markdown links, media tokens, headings, or blockquotes as code
  if (
    /^#{1,4}\s+/.test(trimmed) ||
    trimmed.startsWith('>') ||
    /^!\[[^\]]*\]\(/i.test(trimmed) ||
    /^@\[video/i.test(trimmed) ||
    /^\[(?:color|bg)=/i.test(trimmed)
  ) {
    return false;
  }
  if (
    CLI_COMMAND_REGEX.test(trimmed) ||
    /^[A-Z][A-Z0-9_]{2,}=\S+/.test(trimmed) ||
    /^(SELECT|INSERT INTO|UPDATE\s+\w+\s+SET|DELETE FROM|CREATE TABLE|ALTER TABLE)\b/i.test(
      trimmed
    ) ||
    /^(const|let|var|import|export|async\s+function|function)\s+\S+/.test(trimmed) ||
    /^console\.(log|error|warn)\(.*\);?$/.test(trimmed) ||
    /^<\/?[a-zA-Z][a-zA-Z0-9-]*(\s[^>]*)?>$/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

function extractInlineLabeledCommand(
  trimmed: string
): { label: string; command: string } | null {
  const match = trimmed.match(
    /^([A-Za-z0-9\u00C0-\u024F\s()_-]{2,55}):\s+(.+)$/
  );
  if (!match) return null;
  const label = match[1].trim();
  const candidate = match[2].trim();
  if (/^https?$/i.test(label)) return null;
  const strippedBackticks =
    candidate.startsWith('`') && candidate.endsWith('`') && candidate.length >= 4
      ? candidate.slice(1, -1).trim()
      : candidate;
  if (isStrongSingleCodeLine(strippedBackticks)) {
    return { label, command: strippedBackticks };
  }
  return null;
}

function isLikelyCodeContinuation(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) return false;
  if (
    /^#{1,4}\s+/.test(trimmed) ||
    trimmed.startsWith('>') ||
    /^!\[[^\]]*\]\(/i.test(trimmed) ||
    /^@\[video/i.test(trimmed)
  ) {
    return false;
  }
  if (
    /^(\s{2,}|\t+)/.test(rawLine) &&
    !/^[-•*]\s+/.test(trimmed) &&
    !/^\d{1,2}[.)]\s+/.test(trimmed)
  ) {
    return true;
  }
  if (isStrongSingleCodeLine(trimmed)) return true;
  if (
    /^(\{|\}|\[|\]|\);?|\};?)$/.test(trimmed) ||
    /^(if|else|for|while|switch|try|catch|finally|return|def|class|elif|from|public|private)\b/.test(
      trimmed
    ) ||
    /;\s*$/.test(trimmed) ||
    /=>/.test(trimmed) ||
    /^[a-zA-Z_][a-zA-Z0-9_.]*\s*=\s*[^=]/.test(trimmed) ||
    /^\/\/\s*/.test(trimmed) ||
    /^<\/?[a-zA-Z][a-zA-Z0-9-]*[\s>/]/.test(trimmed)
  ) {
    return true;
  }
  return false;
}

export function formatRawTextAsStructuredNote(
  rawTextInput: string,
  optionalTitle?: string,
  optionalSubtitle?: string
): FormattedNoteResult {
  const normalizedRaw = rawTextInput.replace(/\r\n/g, '\n').trim();
  const lines = normalizedRaw.split('\n').map((l) => l.trimEnd());

  let title = sanitizeTextInput(optionalTitle || '', 160);
  let subtitle = sanitizeTextInput(optionalSubtitle || '', 220);
  let cursor = 0;

  // Find first non-empty line
  while (cursor < lines.length && !lines[cursor].trim()) {
    cursor++;
  }

  // Extract Title if not explicitly provided
  if (!title && cursor < lines.length) {
    const firstTrim = lines[cursor].trim();
    const isFence = firstTrim.startsWith('```') || firstTrim.startsWith('~~~');
    const isMediaToken =
      /^!\[[^\]]*\]\(https:\/\/[^\s)]+\)$/i.test(firstTrim) ||
      /^@\[video(?:\|[^\]]*)?\]\(https:\/\/[^\s)]+\)$/i.test(firstTrim);
    const isQuizMarker = /^\[\[QUIZ(?::[a-zA-Z0-9_-]+)?\]\]$/i.test(firstTrim);
    if (!isFence && !isMediaToken && !isQuizMarker && !isStrongSingleCodeLine(firstTrim)) {
      const firstClean = firstTrim
        .replace(/^#{1,4}\s*/, '')
        .replace(/^(title|kichwa)\s*:\s*/i, '')
        .replace(/^[•\-*▪✓✔►➢]+\s*/, '')
        .replace(/:$/, '')
        .trim();

      if (firstClean.length >= 2 && firstClean.length <= 95) {
        title = firstClean;
        const hasMoreContent = lines.slice(cursor + 1).some((l) => l.trim().length > 0);
        if (hasMoreContent) {
          cursor++;
        }
      } else if (firstClean.length > 95) {
        const sentenceEnd = firstClean.search(/[.!?]\s/);
        title =
          sentenceEnd > 12 && sentenceEnd <= 90
            ? firstClean.slice(0, sentenceEnd)
            : `${firstClean.slice(0, 75).trim()}...`;
      }
    }
  }

  // Advance past blanks
  while (cursor < lines.length && !lines[cursor].trim()) {
    cursor++;
  }

  // Extract Subtitle if not explicitly provided
  if (!subtitle && cursor < lines.length) {
    const nextTrim = lines[cursor].trim();
    const explicitSubMatch = nextTrim.match(/^(?:subtitle|kichwa kidogo|muhtasari mfupi)\s*:\s*(.+)$/i);
    if (explicitSubMatch) {
      subtitle = sanitizeTextInput(explicitSubMatch[1], 220);
      const hasMoreAfterSub = lines.slice(cursor + 1).some((l) => l.trim().length > 0);
      if (hasMoreAfterSub) cursor++;
    } else {
      const isBulletOrNum =
        /^[•·–—▪‣✓✔➢►*-]\s+/.test(nextTrim) || /^\d{1,2}[.)]\s+/.test(nextTrim);
      const isFence = nextTrim.startsWith('```') || nextTrim.startsWith('~~~');
      const isHeading = /^#{1,3}\s+/.test(nextTrim) || nextTrim.endsWith(':') || nextTrim.startsWith('>');
      const isMediaToken =
        /^!\[[^\]]*\]\(https:\/\/[^\s)]+\)$/i.test(nextTrim) ||
        /^@\[video(?:\|[^\]]*)?\]\(https:\/\/[^\s)]+\)$/i.test(nextTrim);
      const isQuizMarker = /^\[\[QUIZ(?::[a-zA-Z0-9_-]+)?\]\]$/i.test(nextTrim);
      const hasMoreAfterSub = lines.slice(cursor + 1).some((l) => l.trim().length > 0);
      if (
        hasMoreAfterSub &&
        !isBulletOrNum &&
        !isFence &&
        !isHeading &&
        !isMediaToken &&
        !isQuizMarker &&
        !isStrongSingleCodeLine(nextTrim) &&
        !extractInlineLabeledCommand(nextTrim) &&
        nextTrim.length >= 10 &&
        nextTrim.length <= 150
      ) {
        subtitle = sanitizeTextInput(nextTrim, 220);
        cursor++;
      }
    }
  }

  if (title.length < 2) {
    title = 'Notes za Malosha Forums';
  }

  const formattedLines: string[] = [];
  let prevBlank = true;
  let i = cursor;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      if (!prevBlank) {
        formattedLines.push('');
        prevBlank = true;
      }
      i++;
      continue;
    }

    // 0. Preserve standalone Inline Image or Video Media Token
    if (
      /^!\[[^\]]*\]\(https:\/\/[^\s)]+\)$/i.test(trimmed) ||
      /^@\[video(?:\|[^\]]*)?\]\(https:\/\/[^\s)]+\)$/i.test(trimmed)
    ) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push(trimmed);
      formattedLines.push('');
      prevBlank = true;
      i++;
      continue;
    }

    // 0a. Preserve standalone Inline Quiz Checkpoint Token [[QUIZ:id]]
    if (/^\[\[QUIZ(?::[a-zA-Z0-9_-]+)?\]\]$/i.test(trimmed)) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push(trimmed);
      formattedLines.push('');
      prevBlank = true;
      i++;
      continue;
    }

    // 0b. Horizontal divider
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push('---');
      formattedLines.push('');
      prevBlank = true;
      i++;
      continue;
    }

    // 1. Explicit Markdown Fenced Code Block (``` or ~~~)
    const fenceMatch = trimmed.match(/^(```|~~~)([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      const fenceDelim = fenceMatch[1];
      const langHint = (fenceMatch[2] || '').toLowerCase();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length) {
        if (lines[i].trim().startsWith(fenceDelim)) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      const detectedLang = langHint || detectCodeLanguage(codeLines);
      formattedLines.push(`\`\`\`${detectedLang}`);
      codeLines.forEach((cl) => formattedLines.push(cl));
      formattedLines.push('```');
      formattedLines.push('');
      prevBlank = true;
      continue;
    }

    // 2. Unfenced Pasted Code or CLI Command Detection (single strong command or 2+ consecutive code lines)
    if (isLikelyCodeContinuation(raw)) {
      const probeLines: string[] = [raw];
      let j = i + 1;
      let braceBalance =
        (raw.match(/\{/g) || []).length - (raw.match(/\}/g) || []).length;

      while (j < lines.length) {
        const nextRaw = lines[j];
        const nextTrim = nextRaw.trim();
        if (!nextTrim) {
          // Keep blank lines inside an open brace block or if code continues right after
          const lookAhead = j + 1 < lines.length ? lines[j + 1] : '';
          if (braceBalance > 0 || isLikelyCodeContinuation(lookAhead)) {
            probeLines.push('');
            j++;
            continue;
          }
          break;
        }
        if (nextTrim.startsWith('```') || nextTrim.startsWith('~~~')) break;
        if (braceBalance > 0 || isLikelyCodeContinuation(nextRaw)) {
          probeLines.push(nextRaw);
          braceBalance +=
            (nextRaw.match(/\{/g) || []).length - (nextRaw.match(/\}/g) || []).length;
          j++;
        } else {
          break;
        }
      }

      const nonEmptyProbe = probeLines.filter((l) => l.trim().length > 0);
      if (
        nonEmptyProbe.length >= 2 ||
        (nonEmptyProbe.length === 1 && isStrongSingleCodeLine(nonEmptyProbe[0].trim()))
      ) {
        if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
          formattedLines.push('');
        }
        const detectedLang = detectCodeLanguage(nonEmptyProbe);
        formattedLines.push(`\`\`\`${detectedLang}`);
        probeLines.forEach((cl) => formattedLines.push(cl));
        formattedLines.push('```');
        formattedLines.push('');
        prevBlank = true;
        i = j;
        continue;
      }
    }

    // 2b. Isolate labeled command lines (e.g. "Amri: npm install firebase") so commands don't sit as plain notes
    const labeledCmd = extractInlineLabeledCommand(trimmed);
    if (labeledCmd) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push(`**${labeledCmd.label}:**`);
      formattedLines.push(`\`\`\`${detectCodeLanguage([labeledCmd.command])}`);
      formattedLines.push(labeledCmd.command);
      formattedLines.push('```');
      formattedLines.push('');
      prevBlank = true;
      i++;
      continue;
    }

    prevBlank = false;

    // 3. Markdown Subheading (### or ##)
    if (/^###\s+/.test(trimmed)) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push(`### ${trimmed.replace(/^###\s+/, '').trim()}`);
      i++;
      continue;
    }

    if (/^#{1,2}\s+/.test(trimmed)) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push(`## ${trimmed.replace(/^#{1,2}\s+/, '').trim()}`);
      i++;
      continue;
    }

    // 3b. Blockquote preservation (> quote)
    if (trimmed.startsWith('>')) {
      const qText = trimmed.replace(/^>\s*/, '').trim();
      if (qText) {
        formattedLines.push(`> ${qText}`);
      }
      i++;
      continue;
    }

    // 4. Bullet item normalization (isolate command-only bullets into copyable bash blocks!)
    if (/^[•·–—▪‣✓✔➢►*]\s+/.test(trimmed) || /^-\s+/.test(trimmed)) {
      const itemText = trimmed.replace(/^[•·–—▪‣✓✔➢►*-]\s+/, '').trim();
      const itemCmd = extractInlineLabeledCommand(itemText);
      if (itemCmd) {
        formattedLines.push(`- **${itemCmd.label}:**`);
        formattedLines.push(`\`\`\`${detectCodeLanguage([itemCmd.command])}`);
        formattedLines.push(itemCmd.command);
        formattedLines.push('```');
      } else if (isStrongSingleCodeLine(itemText.replace(/^`|`$/g, '').trim())) {
        const cleanCmd = itemText.replace(/^`|`$/g, '').trim();
        formattedLines.push(`\`\`\`${detectCodeLanguage([cleanCmd])}`);
        formattedLines.push(cleanCmd);
        formattedLines.push('```');
      } else if (itemText) {
        formattedLines.push(`- ${itemText}`);
      }
      i++;
      continue;
    }

    // 5. Numbered list normalization (isolate command-only steps into copyable bash blocks!)
    const numMatch = trimmed.match(/^(\d{1,2})[.)]\s+(.+)$/);
    if (numMatch) {
      const itemText = numMatch[2].trim();
      const itemCmd = extractInlineLabeledCommand(itemText);
      if (itemCmd) {
        formattedLines.push(`${numMatch[1]}. **${itemCmd.label}:**`);
        formattedLines.push(`\`\`\`${detectCodeLanguage([itemCmd.command])}`);
        formattedLines.push(itemCmd.command);
        formattedLines.push('```');
      } else if (isStrongSingleCodeLine(itemText.replace(/^`|`$/g, '').trim())) {
        const cleanCmd = itemText.replace(/^`|`$/g, '').trim();
        formattedLines.push(`${numMatch[1]}. Amri ya kutekeleza:`);
        formattedLines.push(`\`\`\`${detectCodeLanguage([cleanCmd])}`);
        formattedLines.push(cleanCmd);
        formattedLines.push('```');
      } else {
        formattedLines.push(`${numMatch[1]}. ${itemText}`);
      }
      i++;
      continue;
    }

    // 6. Auto-detected Section Titles, Subheadings, and Unbulleted Scholarly Lists
    const looksLikeUrl = /https?:\/\//i.test(trimmed);
    const hasInlineMarkup = /^\[(?:color|bg)=/i.test(trimmed) || /^\*\*[^*]+\*\*/.test(trimmed);
    const lettersOnly = trimmed.replace(/[^a-zA-Z]/g, '');
    const isAllCapsHeading =
      !hasInlineMarkup &&
      lettersOnly.length >= 3 &&
      lettersOnly === lettersOnly.toUpperCase() &&
      trimmed.length <= 75;
    const isColonHeading =
      !looksLikeUrl &&
      !hasInlineMarkup &&
      trimmed.endsWith(':') &&
      trimmed.length >= 4 &&
      trimmed.length <= 85;
    const isSubTopicHeading =
      !hasInlineMarkup &&
      !looksLikeUrl &&
      /^\d{1,2}\.\d{1,2}(?:\.\d{1,2})?\.?\s+\S+/.test(trimmed) &&
      trimmed.length <= 90;
    const isNamedSection =
      !hasInlineMarkup &&
      /^(sehemu|somo|chapter|part|unit|module|mada|topiki|topic|lesson|hatua|muhtasari|utangulizi|hitimisho|kumbuka|zingatia|faida|hasara|umuhimu|aina|sababu|madhara|utaratibu|vipengele|mifano|maana)\b/i.test(
        trimmed
      ) && trimmed.length <= 85;

    const formatStructuredBulletLine = (candidateLine: string): string => {
      const cleaned = candidateLine
        .replace(/^(?:[•·–—▪‣✓✔➢►*-]|\(?[a-zA-Z0-9]{1,2}\)|[a-zA-Z]\.)\s+/, '')
        .trim();
      const kv = !/https?:\/\//i.test(cleaned)
        ? cleaned.match(/^([^:]{2,48}):\s+(.+)$/)
        : null;
      if (kv && !kv[1].includes('.')) {
        return `- **${kv[1].replace(/^\*\*|\*\*$/g, '').trim()}:** ${kv[2].trim()}`;
      }
      return `- ${cleaned}`;
    };

    const isItemizableShortLine = (candidate: string): boolean => {
      const c = candidate.trim();
      if (!c || c.length > 165) return false;
      if (
        /^#{1,4}\s+/.test(c) ||
        c.startsWith('```') ||
        c.startsWith('~~~') ||
        c.startsWith('>') ||
        /^\[\[QUIZ/i.test(c) ||
        /^!\[[^\]]*\]\(https:\/\//i.test(c) ||
        /^@\[video/i.test(c) ||
        c.endsWith(':')
      ) {
        return false;
      }
      if (/^[•·–—▪‣✓✔➢►*-]\s+/.test(c) || /^\d{1,2}[.)]\s+/.test(c) || /^\(?[a-zA-Z]\)\s+/.test(c)) {
        return true;
      }
      // Key: explanation line or concise non-multi-sentence item
      const sentenceDots = (c.match(/[.!?]\s+[A-Z]/g) || []).length;
      if (sentenceDots >= 1) return false;
      return true;
    };

    if (isAllCapsHeading || isNamedSection) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push(`## ${trimmed.replace(/:$/, '').trim()}`);
      i++;
      continue;
    }

    if (isSubTopicHeading) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push(`### ${trimmed.replace(/:$/, '').trim()}`);
      i++;
      continue;
    }

    if (isColonHeading) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      const cleanHeading = trimmed.replace(/:$/, '').trim();
      if (cleanHeading.length <= 58) {
        formattedLines.push(`### ${cleanHeading}`);
      } else {
        formattedLines.push(`**${trimmed}**`);
      }
      // Check if following lines form an unbulleted itemized list and convert them into bullets
      let probe = i + 1;
      while (probe < lines.length && !lines[probe].trim()) probe++;
      const listRun: string[] = [];
      let scanIdx = probe;
      while (scanIdx < lines.length && isItemizableShortLine(lines[scanIdx])) {
        listRun.push(lines[scanIdx].trim());
        scanIdx++;
      }
      if (listRun.length >= 2) {
        formattedLines.push('');
        listRun.forEach((entry) => formattedLines.push(formatStructuredBulletLine(entry)));
        formattedLines.push('');
        prevBlank = true;
        i = scanIdx;
        continue;
      }
      i++;
      continue;
    }

    // 6b. Detect standalone unbulleted list runs (e.g. consecutive "Term: Explanation" or "a) Item" or short standalone phrases)
    const isLetteredItem = /^\(?[a-hA-H][.)]\s+\S+/.test(trimmed);
    const isColonKvLine =
      !looksLikeUrl &&
      !hasInlineMarkup &&
      /^([^:.]{2,45}):\s+\S+/.test(trimmed) &&
      !extractInlineLabeledCommand(trimmed);

    if (isLetteredItem || isColonKvLine) {
      const kvRun: string[] = [trimmed];
      let j = i + 1;
      while (j < lines.length) {
        const nextT = lines[j].trim();
        if (!nextT) break;
        if (
          /^\(?[a-hA-H][.)]\s+\S+/.test(nextT) ||
          (!/https?:\/\//i.test(nextT) && /^([^:.]{2,45}):\s+\S+/.test(nextT)) ||
          /^[•·–—▪‣✓✔➢►*-]\s+/.test(nextT)
        ) {
          kvRun.push(nextT);
          j++;
        } else {
          break;
        }
      }
      if (kvRun.length >= 2 || isLetteredItem) {
        if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
          formattedLines.push('');
        }
        kvRun.forEach((entry) => formattedLines.push(formatStructuredBulletLine(entry)));
        formattedLines.push('');
        prevBlank = true;
        i = j;
        continue;
      }
    }

    // 6c. Standalone short subheading followed by a longer explanatory paragraph
    const nextNonEmptyIdx = (() => {
      let k = i + 1;
      while (k < lines.length && !lines[k].trim()) k++;
      return k;
    })();
    const nextNonEmpty = nextNonEmptyIdx < lines.length ? lines[nextNonEmptyIdx].trim() : '';
    const looksLikeStandaloneSubheading =
      !hasInlineMarkup &&
      !looksLikeUrl &&
      trimmed.length >= 4 &&
      trimmed.length <= 62 &&
      trimmed.split(/\s+/).length <= 8 &&
      !/[.,;!?]$/.test(trimmed) &&
      /^[A-Z0-9"'(]/.test(trimmed) &&
      nextNonEmpty.length >= trimmed.length + 18 &&
      !/^[•·–—▪‣✓✔➢►*-]\s+/.test(nextNonEmpty);

    if (looksLikeStandaloneSubheading) {
      if (formattedLines.length > 0 && formattedLines[formattedLines.length - 1] !== '') {
        formattedLines.push('');
      }
      formattedLines.push(`### ${trimmed}`);
      i++;
      continue;
    }

    // 7. Prose Paragraph (wrapped smoothly for mobile)
    const mobileChunks = splitDenseParagraphForMobile(trimmed);
    for (let c = 0; c < mobileChunks.length; c++) {
      formattedLines.push(mobileChunks[c]);
      if (c < mobileChunks.length - 1) {
        formattedLines.push('');
      }
    }
    i++;
  }

  let body = formattedLines.join('\n').trim();
  if (body.length < 5) {
    body = normalizedRaw.slice(0, MAX_FIRESTORE_NOTE_CHARS);
  }
  body = sanitizeTextInput(body, MAX_FIRESTORE_NOTE_CHARS);

  const plainForSummary = body
    .replace(/\[\[QUIZ(?::[a-zA-Z0-9_-]+)?\]\]/gi, ' ')
    .replace(/!\[[^\]]*\]\(https:\/\/[^\s)]+\)/gi, ' [Picha] ')
    .replace(/@\[video(?:\|[^\]]*)?\]\(https:\/\/[^\s)]+\)/gi, ' [Video] ')
    .replace(/```[\s\S]*?```/g, ' [Code/Amri] ')
    .replace(/\[(?:color|bg)=#[0-9a-fA-F]{3,6}\]/gi, '')
    .replace(/\[\/(?:color|bg|u)\]/gi, '')
    .replace(/\[u\]/gi, '')
    .replace(/^#{2,3}\s+/gm, '')
    .replace(/^>\s*/gm, '')
    .replace(/^[-*]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  const summary = sanitizeTextInput(
    plainForSummary.length > 200 ? `${plainForSummary.slice(0, 197)}...` : plainForSummary,
    240
  );

  const words = plainForSummary.split(/\s+/).filter(Boolean);
  const wordCount = Math.max(1, words.length);

  const now = new Date();
  const datePart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'notes';
  const fileName = `malosha-${datePart}-${slug}.pdf`.slice(0, 120);

  return {
    title: sanitizeTextInput(title, 160),
    subtitle: sanitizeTextInput(subtitle, 220),
    body,
    summary,
    wordCount,
    fileName,
  };
}

const VALID_COURSE_COLORS: CourseFolderColor[] = [
  'emerald',
  'navy',
  'amber',
  'crimson',
  'teal',
  'plum',
];

function sanitizeCourseColorTheme(color?: unknown): CourseFolderColor | undefined {
  if (typeof color === 'string' && VALID_COURSE_COLORS.includes(color as CourseFolderColor)) {
    return color as CourseFolderColor;
  }
  return undefined;
}

function sanitizeCourseSlotMeta(input: {
  courseId?: string;
  courseTitle?: string;
  levelNumber?: number;
  sessionNumber?: number;
  lessonSlotKind?: NoteLessonSlotKind | '';
}) {
  const courseId = sanitizeTextInput(input.courseId || '', 128);
  const courseTitle = sanitizeTextInput(input.courseTitle || '', 160);
  const rawLevel = Number(input.levelNumber || 0);
  const levelNumber =
    courseId && Number.isFinite(rawLevel) && rawLevel >= 1
      ? Math.min(30, Math.floor(rawLevel))
      : 0;
  const lessonSlotKind: NoteLessonSlotKind | '' =
    courseId &&
    (input.lessonSlotKind === 'session' ||
      input.lessonSlotKind === 'level_exam' ||
      input.lessonSlotKind === 'carry_exam' ||
      input.lessonSlotKind === 'final_exam')
      ? input.lessonSlotKind
      : courseId
        ? 'session'
        : '';
  const rawSession = Number(input.sessionNumber || 0);
  const sessionNumber =
    courseId && lessonSlotKind === 'session' && Number.isFinite(rawSession) && rawSession >= 1
      ? Math.min(5, Math.floor(rawSession))
      : 0;

  return {
    courseId,
    courseTitle: courseId ? courseTitle : '',
    levelNumber:
      lessonSlotKind === 'final_exam' || lessonSlotKind === 'carry_exam' ? 0 : levelNumber,
    sessionNumber,
    lessonSlotKind,
  };
}

function sanitizeCourseLockedLevels(raw: unknown): Record<string, CourseLevelLockConfig> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, CourseLevelLockConfig> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const lvlNum = Number(k);
    if (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 30) continue;
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const item = v as Record<string, unknown>;
    if (!item.isLocked) continue;
    const rawPrice = Number(item.price || 0);
    out[String(lvlNum)] = {
      levelNumber: lvlNum,
      isLocked: true,
      price: Number.isFinite(rawPrice) && rawPrice > 0 ? Math.floor(rawPrice) : 0,
      currency:
        typeof item.currency === 'string' && item.currency.trim()
          ? sanitizeTextInput(item.currency.trim().toUpperCase(), 8)
          : 'TZS',
      paymentInstructions:
        typeof item.paymentInstructions === 'string'
          ? sanitizeTextInput(item.paymentInstructions, 400)
          : '',
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeCourseDateIso(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, 32);
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function mapMchartCourseDoc(id: string, d: Record<string, unknown>): MchartCourse {
  const rawLevels = Number(d.totalLevels || 5);
  const totalLevels = Number.isFinite(rawLevels) ? Math.max(1, Math.min(30, Math.floor(rawLevels))) : 5;
  const rawSessions = Number(d.sessionsPerLevel || 5);
  const sessionsPerLevel = Number.isFinite(rawSessions)
    ? Math.max(1, Math.min(10, Math.floor(rawSessions)))
    : 5;
  const colorTheme = sanitizeCourseColorTheme(d.colorTheme);
  const lockedLevels = sanitizeCourseLockedLevels(d.lockedLevels);
  const sortOrder =
    typeof d.sortOrder === 'number' && Number.isFinite(d.sortOrder)
      ? Math.round(d.sortOrder)
      : undefined;
  const startDate = sanitizeCourseDateIso(d.startDate);
  const endDate = sanitizeCourseDateIso(d.endDate);
  return {
    id,
    title: String(d.title || 'Course'),
    code: typeof d.code === 'string' ? d.code : '',
    description: typeof d.description === 'string' ? d.description : '',
    totalLevels,
    sessionsPerLevel,
    ...(colorTheme ? { colorTheme } : {}),
    ...(lockedLevels ? { lockedLevels } : {}),
    ...(sortOrder !== undefined ? { sortOrder } : {}),
    ...(startDate ? { startDate } : {}),
    ...(endDate ? { endDate } : {}),
    authorId: String(d.authorId || ''),
    authorName: String(d.authorName || 'Mwalimu'),
    visibility: d.visibility === 'private' ? 'private' : 'public',
    isArchived: Boolean(d.isArchived),
    createdAt: (d.createdAt as Timestamp | null) || null,
    updatedAt: (d.updatedAt as Timestamp | null) || null,
  };
}

function compareCoursesByOrder(a: MchartCourse, b: MchartCourse): number {
  const aHas = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder);
  const bHas = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder);
  if (aHas && bHas && a.sortOrder !== b.sortOrder) {
    return (a.sortOrder as number) - (b.sortOrder as number);
  }
  if (aHas && !bHas) return -1;
  if (!aHas && bHas) return 1;
  const ma = a.createdAt ? a.createdAt.toMillis() : Number.MAX_SAFE_INTEGER;
  const mb = b.createdAt ? b.createdAt.toMillis() : Number.MAX_SAFE_INTEGER;
  return mb - ma;
}

export function subscribeMchartCourses(
  userId: string | null | undefined,
  isAdmin: boolean,
  onUpdate: (courses: MchartCourse[]) => void
): () => void {
  const path = 'mchart_courses';
  if (!userId) {
    onUpdate([]);
    return () => {};
  }

  if (isAdmin) {
    const qAdmin = query(collection(db, path), orderBy('createdAt', 'desc'), limit(80));
    return onSnapshot(
      qAdmin,
      (snap) => {
        const list = snap.docs
          .map((docSnap) => mapMchartCourseDoc(docSnap.id, docSnap.data()))
          .sort(compareCoursesByOrder);
        onUpdate(list);
      },
      () => {
        onUpdate([]);
      }
    );
  }

  let publicCourses: MchartCourse[] = [];
  let ownCourses: MchartCourse[] = [];
  let pubReady = false;
  let ownReady = false;

  const publish = () => {
    if (!pubReady && !ownReady) return;
    const byId = new Map<string, MchartCourse>();
    publicCourses.forEach((c) => byId.set(c.id, c));
    ownCourses.forEach((c) => byId.set(c.id, c));
    const list = Array.from(byId.values()).sort(compareCoursesByOrder);
    onUpdate(list);
  };

  const unsubPub = onSnapshot(
    query(collection(db, path), where('visibility', '==', 'public')),
    (snap) => {
      publicCourses = snap.docs.map((docSnap) => mapMchartCourseDoc(docSnap.id, docSnap.data()));
      pubReady = true;
      publish();
    },
    () => {
      pubReady = true;
      publish();
    }
  );

  const unsubOwn = onSnapshot(
    query(collection(db, path), where('authorId', '==', userId)),
    (snap) => {
      ownCourses = snap.docs.map((docSnap) => mapMchartCourseDoc(docSnap.id, docSnap.data()));
      ownReady = true;
      publish();
    },
    () => {
      ownReady = true;
      publish();
    }
  );

  return () => {
    unsubPub();
    unsubOwn();
  };
}

export async function createMchartCourse(
  user: User,
  displayName: string,
  input: {
    title: string;
    code?: string;
    description?: string;
    totalLevels?: number;
    colorTheme?: CourseFolderColor;
    visibility?: 'public' | 'private';
    startDate?: string;
    endDate?: string;
  }
): Promise<MchartCourse> {
  const cleanTitle = sanitizeTextInput(input.title || '', 160);
  if (cleanTitle.length < 2) {
    throw new Error('Jina la Course lazima liwe na herufi angalau 2.');
  }
  const cleanCode = sanitizeTextInput(input.code || '', 32).toUpperCase();
  const cleanDesc = sanitizeTextInput(input.description || '', 2000);
  const rawLevels = Number(input.totalLevels || 5);
  const totalLevels = Number.isFinite(rawLevels) ? Math.max(1, Math.min(30, Math.floor(rawLevels))) : 5;
  const colorTheme = sanitizeCourseColorTheme(input.colorTheme);
  const visibility: 'public' | 'private' = input.visibility === 'private' ? 'private' : 'public';
  const safeAuthor = sanitizeTextInput(displayName || user.displayName || 'Mwalimu', 80) || 'Mwalimu';
  const startDate = sanitizeCourseDateIso(input.startDate);
  const endDate = sanitizeCourseDateIso(input.endDate);

  const ref = doc(collection(db, 'mchart_courses'));
  const path = `mchart_courses/${ref.id}`;
  try {
    await commitWithRetry(() =>
      setDoc(ref, {
        title: cleanTitle,
        code: cleanCode,
        description: cleanDesc,
        totalLevels,
        sessionsPerLevel: 5,
        ...(colorTheme ? { colorTheme } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
        authorId: user.uid,
        authorName: safeAuthor,
        visibility,
        isArchived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    const nowTs = Timestamp.now();
    return {
      id: ref.id,
      title: cleanTitle,
      code: cleanCode,
      description: cleanDesc,
      totalLevels,
      sessionsPerLevel: 5,
      ...(colorTheme ? { colorTheme } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      authorId: user.uid,
      authorName: safeAuthor,
      visibility,
      isArchived: false,
      createdAt: nowTs,
      updatedAt: nowTs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMchartCourse(
  courseId: string,
  updates: {
    title?: string;
    code?: string;
    description?: string;
    totalLevels?: number;
    colorTheme?: CourseFolderColor;
    visibility?: 'public' | 'private';
    isArchived?: boolean;
    startDate?: string;
    endDate?: string;
  },
  syncOptions?: {
    childNotes?: { id: string; authorId?: string; visibility?: 'public' | 'private' }[];
    actorUid?: string | null;
    isAdmin?: boolean;
  }
): Promise<void> {
  const path = `mchart_courses/${courseId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.title !== undefined) {
    const cleanTitle = sanitizeTextInput(updates.title, 160);
    if (cleanTitle.length < 2) {
      throw new Error('Jina la Course lazima liwe na herufi angalau 2.');
    }
    payload.title = cleanTitle;
  }
  if (updates.code !== undefined) {
    payload.code = sanitizeTextInput(updates.code, 32).toUpperCase();
  }
  if (updates.description !== undefined) {
    payload.description = sanitizeTextInput(updates.description, 2000);
  }
  if (updates.totalLevels !== undefined && Number.isFinite(updates.totalLevels)) {
    payload.totalLevels = Math.max(1, Math.min(30, Math.floor(updates.totalLevels)));
  }
  const nextColor = sanitizeCourseColorTheme(updates.colorTheme);
  if (nextColor) {
    payload.colorTheme = nextColor;
  }
  if (updates.visibility === 'public' || updates.visibility === 'private') {
    payload.visibility = updates.visibility;
  }
  if (updates.isArchived !== undefined) {
    payload.isArchived = Boolean(updates.isArchived);
  }
  if (updates.startDate !== undefined) {
    const cleanStart = sanitizeCourseDateIso(updates.startDate);
    payload.startDate = cleanStart || '';
  }
  if (updates.endDate !== undefined) {
    const cleanEnd = sanitizeCourseDateIso(updates.endDate);
    payload.endDate = cleanEnd || '';
  }
  try {
    await commitWithRetry(() => updateDoc(doc(db, 'mchart_courses', courseId), payload));

    if (
      (updates.visibility === 'public' || updates.visibility === 'private') &&
      syncOptions?.childNotes &&
      syncOptions.childNotes.length > 0
    ) {
      const targetVis = updates.visibility;
      const eligibleNotes = syncOptions.childNotes.filter((n) => {
        if (n.visibility === targetVis) return false;
        if (syncOptions.isAdmin) return true;
        return Boolean(syncOptions.actorUid && n.authorId === syncOptions.actorUid);
      });

      const chunkSize = 400;
      for (let i = 0; i < eligibleNotes.length; i += chunkSize) {
        const chunk = eligibleNotes.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        for (const n of chunk) {
          batch.update(doc(db, 'mchart_notes', n.id), {
            visibility: targetVis,
            updatedAt: serverTimestamp(),
          });
        }
        await commitWithRetry(() => batch.commit());
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderMchartCoursesBatch(
  updates: { courseId: string; sortOrder: number }[]
): Promise<void> {
  if (!updates.length) return;
  try {
    await commitWithRetry(async () => {
      const batch = writeBatch(db);
      for (const item of updates) {
        if (!item.courseId) continue;
        batch.update(doc(db, 'mchart_courses', item.courseId), {
          sortOrder: Math.round(item.sortOrder),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'mchart_courses');
  }
}

export async function deleteMchartCourse(
  courseId: string,
  options?: {
    deleteNotes?: boolean;
    notesInCourse?: MchartNote[];
    isAdmin?: boolean;
    currentUid?: string;
  }
): Promise<{ deletedNotesCount: number; detachedNotesCount: number }> {
  const path = `mchart_courses/${courseId}`;
  let deletedNotesCount = 0;
  let detachedNotesCount = 0;

  if (options?.notesInCourse && options.notesInCourse.length > 0) {
    const canTouchNote = (n: MchartNote) =>
      Boolean(
        options.isAdmin ||
          (options.currentUid && n.authorId === options.currentUid && !n.isLocked)
      );

    if (options.deleteNotes) {
      const results = await Promise.allSettled(
        options.notesInCourse.filter(canTouchNote).map(async (n) => {
          await commitWithRetry(async () => {
            await deleteDoc(doc(db, 'mchart_notes', n.id, 'content', 'full')).catch(() => {});
            await deleteDoc(doc(db, 'mchart_notes', n.id));
          });
          return n.id;
        })
      );
      deletedNotesCount = results.filter((r) => r.status === 'fulfilled').length;
    } else {
      const results = await Promise.allSettled(
        options.notesInCourse.filter(canTouchNote).map(async (n) => {
          await commitWithRetry(() =>
            updateDoc(doc(db, 'mchart_notes', n.id), {
              courseId: '',
              courseTitle: '',
              levelNumber: 0,
              sessionNumber: 0,
              lessonSlotKind: '',
              updatedAt: serverTimestamp(),
            })
          );
          return n.id;
        })
      );
      detachedNotesCount = results.filter((r) => r.status === 'fulfilled').length;
    }
  }

  try {
    await commitWithRetry(async () => {
      const courseRef = doc(db, 'mchart_courses', courseId);
      const snap = await getDoc(courseRef).catch(() => null);
      if (snap && !snap.exists()) return;
      try {
        await deleteDoc(courseRef);
      } catch (delErr) {
        const code =
          delErr && typeof delErr === 'object' && 'code' in delErr
            ? String((delErr as { code?: unknown }).code || '')
            : '';
        if (code !== 'not-found') {
          throw delErr;
        }
      }
    });
    return { deletedNotesCount, detachedNotesCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMchartNote(
  user: User,
  displayName: string,
  input: {
    rawText?: string;
    title?: string;
    titleAlign?: NoteTitleAlign;
    subtitle?: string;
    presentationMode?: 'standard' | 'pptx';
    pptxTheme?: NotePptxThemeId;
    sortOrder?: number;
    prerequisiteNoteId?: string;
    courseId?: string;
    courseTitle?: string;
    levelNumber?: number;
    sessionNumber?: number;
    lessonSlotKind?: NoteLessonSlotKind | '';
    quiz?: NoteQuizConfig | null;
    isPinned?: boolean;
    isArchived?: boolean;
    pdfUrl?: string;
    pdfFileName?: string;
    pdfSize?: number;
    isLocked?: boolean;
    lockedTargetMode?: 'all' | 'selected';
    lockPrice?: number;
    lockCurrency?: string;
    paymentInstructions?: string;
    lockedUsers?: { uid: string; displayName: string }[];
    visibility?: 'public' | 'private';
  }
): Promise<string> {
  const cleanPdfUrl = sanitizeTextInput(input.pdfUrl || '', 500);
  const hasPdf = cleanPdfUrl.startsWith('https://') || isFirestoreChatFileUrl(cleanPdfUrl);
  const cleanPdfName = hasPdf
    ? sanitizeTextInput(input.pdfFileName || 'malosha-slide.pdf', 140)
    : '';
  const cleanPdfSize = hasPdf
    ? Math.max(0, Math.min(Math.floor(Number(input.pdfSize || 0)), 20_971_520))
    : 0;

  const rawTextClean = (input.rawText || '').trim();
  const hasText = rawTextClean.length >= 5;
  const cleanQuiz = input.quiz ? sanitizeNoteQuizConfig(input.quiz) : null;
  const hasQuiz = Boolean(cleanQuiz?.enabled && cleanQuiz.questions.length > 0);

  if (!hasText && !hasPdf && !hasQuiz) {
    throw new Error('Weka maudhui ya Slide, maswali ya mtihani, au pakia faili la PDF kabla ya kuchapisha.');
  }

  const isQuizOnly = hasQuiz && !hasText && !hasPdf;

  const derivedTitle =
    sanitizeTextInput(input.title || '', 160) ||
    (isQuizOnly
      ? cleanQuiz?.title?.trim() || 'Mtihani & Maswali ya Slide'
      : hasPdf && !hasText
      ? cleanPdfName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim()
      : '');

  const fallbackPdfBody = `## Faili la PDF la Kusoma\n\nFaili "${cleanPdfName}" limepakiwa kwa ajili ya kusoma moja kwa moja kwenye simu au kupakua kama PDF.`;

  const formatted = isQuizOnly
    ? {
        title: derivedTitle || 'Maswali ya Kupima Uelewa',
        subtitle: sanitizeTextInput(input.subtitle || '', 220),
        body: '',
        summary: `Mtihani wa maswali ${cleanQuiz!.questions.length} · Pass mark ${cleanQuiz!.passMarks}.`,
        wordCount: 0,
        fileName: `malosha-quiz-${Date.now().toString().slice(-6)}.pdf`.slice(0, 120),
      }
    : formatRawTextAsStructuredNote(
        hasText ? rawTextClean : fallbackPdfBody,
        derivedTitle,
        input.subtitle
      );

  const noteType: 'text' | 'pdf' | 'mixed' | 'quiz' =
    isQuizOnly
      ? 'quiz'
      : hasPdf && hasText
      ? 'mixed'
      : hasPdf
      ? 'pdf'
      : 'text';

  const isLocked = Boolean(input.isLocked);
  const lockedTargetMode: 'all' | 'selected' =
    input.lockedTargetMode === 'selected' ? 'selected' : 'all';
  const lockPrice = isLocked
    ? Math.max(0, Math.min(Math.floor(Number(input.lockPrice || 0)), 100_000_000))
    : 0;
  const lockCurrency = sanitizeTextInput(input.lockCurrency || 'TZS', 10) || 'TZS';
  const paymentInstructions = sanitizeTextInput(
    input.paymentInstructions || '',
    500
  );

  const noteRef = doc(collection(db, 'mchart_notes'));
  const path = `mchart_notes/${noteRef.id}`;

  const lockedPlaceholderBody =
    'Maudhui ya note hii yamefungwa na msimamizi. Haiwezi kusomwa mpaka uwe na ruhusa au malipo yathibitishwe.';
  const lockedPlaceholderSummary =
    lockPrice > 0
      ? `Imefungwa kwa malipo (${lockCurrency} ${lockPrice.toLocaleString()}). Lipia au omba ruhusa ya msimamizi kusoma.`
      : 'Imefungwa na msimamizi — haiwezi kusomwa mpaka upate ruhusa ya msimamizi.';

  const visibility: 'public' | 'private' =
    input.visibility === 'private' ? 'private' : 'public';

  const cleanTitleAlign = sanitizeNoteTitleAlign(input.titleAlign);
  const cleanPrereqId = sanitizeTextInput(input.prerequisiteNoteId || '', 128);
  const cleanSortOrder =
    typeof input.sortOrder === 'number' && Number.isFinite(input.sortOrder)
      ? Math.round(input.sortOrder)
      : Date.now();
  const cleanCourseMeta = sanitizeCourseSlotMeta({
    courseId: input.courseId,
    courseTitle: input.courseTitle,
    levelNumber: input.levelNumber,
    sessionNumber: input.sessionNumber,
    lessonSlotKind: input.lessonSlotKind,
  });

  try {
    await commitWithRetry(async () => {
      await setDoc(noteRef, {
        authorId: user.uid,
        authorName:
          sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama',
        title: formatted.title,
        titleAlign: cleanTitleAlign,
        subtitle: formatted.subtitle,
        presentationMode: input.presentationMode === 'pptx' ? 'pptx' : 'standard',
        pptxTheme: sanitizeNotePptxTheme(input.pptxTheme),
        body: isLocked ? lockedPlaceholderBody : formatted.body,
        summary: isLocked ? lockedPlaceholderSummary : formatted.summary,
        fileName: hasPdf && !hasText ? cleanPdfName.slice(0, 120) : formatted.fileName,
        wordCount: formatted.wordCount,
        sortOrder: cleanSortOrder,
        ...(cleanPrereqId ? { prerequisiteNoteId: cleanPrereqId } : { prerequisiteNoteId: '' }),
        courseId: cleanCourseMeta.courseId,
        courseTitle: cleanCourseMeta.courseTitle,
        levelNumber: cleanCourseMeta.levelNumber,
        sessionNumber: cleanCourseMeta.sessionNumber,
        lessonSlotKind: cleanCourseMeta.lessonSlotKind,
        ...(cleanQuiz ? { quiz: cleanQuiz } : { quiz: null }),
        isArchived: Boolean(input.isArchived),
        isPinned: Boolean(input.isPinned),
        pdfUrl: isLocked ? '' : cleanPdfUrl,
        pdfFileName: cleanPdfName,
        pdfSize: cleanPdfSize,
        noteType,
        isLocked,
        lockedTargetMode,
        lockPrice,
        lockCurrency,
        paymentInstructions,
        visibility,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (isLocked) {
        await setDoc(doc(db, 'mchart_notes', noteRef.id, 'content', 'full'), {
          noteId: noteRef.id,
          body: formatted.body,
          pdfUrl: cleanPdfUrl,
          pdfFileName: cleanPdfName,
          pdfSize: cleanPdfSize,
          updatedAt: serverTimestamp(),
        });

        if (lockedTargetMode === 'selected' && input.lockedUsers?.length) {
          await Promise.all(
            input.lockedUsers.map((u) =>
              setDoc(doc(db, 'mchart_notes', noteRef.id, 'access', u.uid), {
                noteId: noteRef.id,
                userId: u.uid,
                userName: sanitizeTextInput(u.displayName || 'Mwanachama', 80) || 'Mwanachama',
                status: 'locked',
                paymentReference: '',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              })
            )
          );
        }
      }
    });

    if (visibility !== 'private' && !input.isArchived) {
      void dispatchBackgroundPush({
        eventId: `note:${noteRef.id}`,
        scope: 'broadcast',
        title: 'Slide Mpya · Mchat',
        body: formatted.title.slice(0, 180),
        url: '/?tab=mchart&view=notes',
        tag: 'malosha-mchart-note',
        tab: 'mchart',
        view: 'notes',
      });
    }

    return noteRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMchartNote(
  noteId: string,
  updates: {
    title?: string;
    titleAlign?: NoteTitleAlign;
    subtitle?: string;
    presentationMode?: 'standard' | 'pptx';
    pptxTheme?: NotePptxThemeId;
    rawText?: string;
    sortOrder?: number;
    prerequisiteNoteId?: string;
    courseId?: string;
    courseTitle?: string;
    levelNumber?: number;
    sessionNumber?: number;
    lessonSlotKind?: NoteLessonSlotKind | '';
    quiz?: NoteQuizConfig | null;
    isArchived?: boolean;
    isPinned?: boolean;
    visibility?: 'public' | 'private';
  }
): Promise<{ updatedBody?: string }> {
  const path = `mchart_notes/${noteId}`;
  const noteRef = doc(db, 'mchart_notes', noteId);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  let updatedBody: string | undefined;

  try {
    const cleanQuizUpdate = updates.quiz !== undefined ? (updates.quiz ? sanitizeNoteQuizConfig(updates.quiz) : null) : undefined;
    if (updates.rawText !== undefined) {
      const existingSnap = await commitWithRetry(() => getDoc(noteRef));
      const existingData = existingSnap.exists() ? existingSnap.data() : {};
      const isCurrentlyLocked = Boolean(existingData?.isLocked);
      const existingHasPdf = Boolean(existingData?.pdfUrl);
      const effectiveQuiz =
        cleanQuizUpdate !== undefined
          ? cleanQuizUpdate
          : existingData?.quiz
          ? sanitizeNoteQuizConfig(existingData.quiz)
          : null;
      const hasEffectiveQuiz = Boolean(effectiveQuiz?.enabled && effectiveQuiz.questions.length > 0);

      if (!updates.rawText.trim() && hasEffectiveQuiz && !existingHasPdf) {
        const cleanTitle =
          sanitizeTextInput(updates.title || '', 160) ||
          effectiveQuiz?.title?.trim() ||
          String(existingData?.title || 'Maswali ya Kupima Uelewa');
        payload.title = cleanTitle.length >= 2 ? cleanTitle : 'Maswali ya Slide';
        if (updates.subtitle !== undefined) {
          payload.subtitle = sanitizeTextInput(updates.subtitle, 220);
        }
        payload.wordCount = 0;
        payload.noteType = 'quiz';
        updatedBody = '';
        if (!isCurrentlyLocked) {
          payload.body = '';
          payload.summary = `Mtihani wa maswali ${effectiveQuiz!.questions.length} · Pass mark ${effectiveQuiz!.passMarks}.`;
        }
      } else {
        const formatted = formatRawTextAsStructuredNote(
          updates.rawText,
          updates.title,
          updates.subtitle
        );
        payload.title = formatted.title;
        payload.subtitle = formatted.subtitle;
        payload.wordCount = formatted.wordCount;
        payload.fileName = formatted.fileName;
        if (!existingHasPdf) {
          payload.noteType = 'text';
        }
        updatedBody = formatted.body;

        if (isCurrentlyLocked) {
          await setDoc(
            doc(db, 'mchart_notes', noteId, 'content', 'full'),
            {
              noteId,
              body: formatted.body,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } else {
          payload.body = formatted.body;
          payload.summary = formatted.summary;
        }
      }
    } else {
      if (updates.title !== undefined) {
        const cleanTitle = sanitizeTextInput(updates.title, 160);
        if (cleanTitle.length < 2) {
          throw new Error('Kichwa cha note lazima kiwe na herufi angalau 2.');
        }
        payload.title = cleanTitle;
      }
      if (updates.subtitle !== undefined) {
        payload.subtitle = sanitizeTextInput(updates.subtitle, 220);
      }
    }

    if (updates.titleAlign !== undefined) {
      payload.titleAlign = sanitizeNoteTitleAlign(updates.titleAlign);
    }
    if (updates.presentationMode === 'pptx' || updates.presentationMode === 'standard') {
      payload.presentationMode = updates.presentationMode;
    }
    if (updates.pptxTheme !== undefined) {
      payload.pptxTheme = sanitizeNotePptxTheme(updates.pptxTheme);
    }
    if (updates.sortOrder !== undefined && Number.isFinite(updates.sortOrder)) {
      payload.sortOrder = Math.round(updates.sortOrder);
    }
    if (updates.prerequisiteNoteId !== undefined) {
      const cleanPrereq = sanitizeTextInput(updates.prerequisiteNoteId, 128);
      payload.prerequisiteNoteId = cleanPrereq === noteId ? '' : cleanPrereq;
    }
    if (
      updates.courseId !== undefined ||
      updates.courseTitle !== undefined ||
      updates.levelNumber !== undefined ||
      updates.sessionNumber !== undefined ||
      updates.lessonSlotKind !== undefined
    ) {
      const cleanCourseMeta = sanitizeCourseSlotMeta({
        courseId: updates.courseId,
        courseTitle: updates.courseTitle,
        levelNumber: updates.levelNumber,
        sessionNumber: updates.sessionNumber,
        lessonSlotKind: updates.lessonSlotKind,
      });
      payload.courseId = cleanCourseMeta.courseId;
      payload.courseTitle = cleanCourseMeta.courseTitle;
      payload.levelNumber = cleanCourseMeta.levelNumber;
      payload.sessionNumber = cleanCourseMeta.sessionNumber;
      payload.lessonSlotKind = cleanCourseMeta.lessonSlotKind;
    }
    if (updates.quiz !== undefined) {
      payload.quiz = updates.quiz ? sanitizeNoteQuizConfig(updates.quiz) : null;
    }
    if (updates.isArchived !== undefined) {
      payload.isArchived = Boolean(updates.isArchived);
    }
    if (updates.isPinned !== undefined) {
      payload.isPinned = Boolean(updates.isPinned);
    }
    if (updates.visibility === 'public' || updates.visibility === 'private') {
      payload.visibility = updates.visibility;
    }

    await commitWithRetry(() => updateDoc(noteRef, payload));
    return { updatedBody };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function configureMchartNoteLock(
  note: MchartNote,
  config: {
    isLocked: boolean;
    lockedTargetMode: 'all' | 'selected';
    lockPrice: number;
    lockCurrency: string;
    paymentInstructions: string;
  }
): Promise<void> {
  const notePath = `mchart_notes/${note.id}`;
  const contentPath = `mchart_notes/${note.id}/content/full`;
  const noteRef = doc(db, 'mchart_notes', note.id);
  const contentRef = doc(db, 'mchart_notes', note.id, 'content', 'full');

  const safePrice = Math.max(0, Math.min(Math.floor(Number(config.lockPrice || 0)), 100_000_000));
  const safeCurrency = sanitizeTextInput(config.lockCurrency || 'TZS', 10) || 'TZS';
  const safeInstructions = sanitizeTextInput(config.paymentInstructions || '', 500);
  const safeMode = config.lockedTargetMode === 'selected' ? 'selected' : 'all';

  try {
    await commitWithRetry(async () => {
      if (config.isLocked) {
        // Preserve real full content inside protected subdocument before hiding on parent doc
        let fullBody = note.body;
        let fullPdfUrl = note.pdfUrl || '';
        let fullPdfName = note.pdfFileName || '';
        let fullPdfSize = Number(note.pdfSize || 0);

        const existingProtected = await getDoc(contentRef);
        if (existingProtected.exists()) {
          const pd = existingProtected.data();
          fullBody = String(pd.body || fullBody);
          fullPdfUrl = String(pd.pdfUrl || fullPdfUrl);
          fullPdfName = String(pd.pdfFileName || fullPdfName);
          fullPdfSize = Number(pd.pdfSize || fullPdfSize);
        }

        await setDoc(contentRef, {
          noteId: note.id,
          body: fullBody.length >= 5 ? fullBody : 'Maudhui ya note.',
          pdfUrl: fullPdfUrl,
          pdfFileName: fullPdfName,
          pdfSize: fullPdfSize,
          updatedAt: serverTimestamp(),
        });

        await updateDoc(noteRef, {
          isLocked: true,
          lockedTargetMode: safeMode,
          lockPrice: safePrice,
          lockCurrency: safeCurrency,
          paymentInstructions: safeInstructions,
          body:
            safePrice > 0
              ? 'Maudhui ya note hii yamefungwa kwa malipo. Lipia kiasi kilichowekwa ili kufungua na kusoma.'
              : 'Maudhui ya note hii yamefungwa kabisa na msimamizi. Haiwezi kusomwa bila ruhusa ya msimamizi.',
          summary:
            safePrice > 0
              ? `Imefungwa kwa malipo (${safeCurrency} ${safePrice.toLocaleString()}).`
              : 'Imefungwa kabisa na msimamizi — haiwezi kusomwa.',
          pdfUrl: '',
          updatedAt: serverTimestamp(),
        });
      } else {
        // Unlock note globally and restore protected content back to the public note doc
        let restoredBody = note.body;
        let restoredPdfUrl = note.pdfUrl || '';
        let restoredPdfName = note.pdfFileName || '';
        let restoredPdfSize = Number(note.pdfSize || 0);

        const existingProtected = await getDoc(contentRef);
        if (existingProtected.exists()) {
          const pd = existingProtected.data();
          if (typeof pd.body === 'string' && pd.body.length >= 5) {
            restoredBody = pd.body;
          }
          restoredPdfUrl = typeof pd.pdfUrl === 'string' ? pd.pdfUrl : '';
          restoredPdfName = typeof pd.pdfFileName === 'string' ? pd.pdfFileName : '';
          restoredPdfSize = Number(pd.pdfSize || 0);
        }

        const restoredPlain = restoredBody
          .replace(/```[\s\S]*?```/g, ' ')
          .replace(/#{1,3}\s+/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        const restoredSummary = sanitizeTextInput(
          restoredPlain.slice(0, 220) || note.subtitle || 'Notes za Malosha Forums.',
          240
        );

        await updateDoc(noteRef, {
          isLocked: false,
          lockedTargetMode: 'all',
          lockPrice: 0,
          paymentInstructions: safeInstructions,
          body: restoredBody,
          summary: restoredSummary,
          pdfUrl: restoredPdfUrl,
          pdfFileName: restoredPdfName,
          pdfSize: restoredPdfSize,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, existingOpPath(notePath, contentPath));
  }
}

function existingOpPath(a: string, _b: string): string {
  return a;
}

export async function fetchProtectedNoteContent(
  noteId: string
): Promise<MchartNoteContent | null> {
  const path = `mchart_notes/${noteId}/content/full`;
  try {
    const snap = await commitWithRetry(() =>
      getDoc(doc(db, 'mchart_notes', noteId, 'content', 'full'))
    );
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      noteId: String(d.noteId || noteId),
      body: String(d.body || ''),
      pdfUrl: String(d.pdfUrl || ''),
      pdfFileName: String(d.pdfFileName || ''),
      pdfSize: Number(d.pdfSize || 0),
      updatedAt: d.updatedAt || null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserNoteAccess(
  noteId: string,
  userId: string
): Promise<MchartNoteAccess | null> {
  const path = `mchart_notes/${noteId}/access/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'mchart_notes', noteId, 'access', userId));
    if (!snap.exists()) return null;
    const d = snap.data();
    const status =
      d.status === 'unlocked' || d.status === 'locked' || d.status === 'pending'
        ? d.status
        : 'pending';
    return {
      noteId: String(d.noteId || noteId),
      userId: String(d.userId || userId),
      userName: String(d.userName || 'Mwanachama'),
      status,
      paymentReference: String(d.paymentReference || ''),
      createdAt: d.createdAt || null,
      updatedAt: d.updatedAt || null,
    };
  } catch {
    return null;
  }
}

export async function submitNotePaymentRequest(
  noteId: string,
  user: User,
  displayName: string,
  paymentReference: string
): Promise<void> {
  const path = `mchart_notes/${noteId}/access/${user.uid}`;
  const accessRef = doc(db, 'mchart_notes', noteId, 'access', user.uid);
  const safeName =
    sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safeRef = sanitizeTextInput(paymentReference || '', 240);

  try {
    await commitWithRetry(async () => {
      const existingSnap = await getDoc(accessRef);
      if (existingSnap.exists()) {
        await updateDoc(accessRef, {
          status: 'pending',
          userName: safeName,
          paymentReference: safeRef,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(accessRef, {
          noteId,
          userId: user.uid,
          userName: safeName,
          status: 'pending',
          paymentReference: safeRef,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setNoteMemberAccess(
  noteId: string,
  targetUid: string,
  targetName: string,
  status: 'unlocked' | 'locked' | 'pending',
  paymentReference = ''
): Promise<void> {
  const path = `mchart_notes/${noteId}/access/${targetUid}`;
  const noteRef = doc(db, 'mchart_notes', noteId);
  const contentRef = doc(db, 'mchart_notes', noteId, 'content', 'full');
  const accessRef = doc(db, 'mchart_notes', noteId, 'access', targetUid);
  const safeName = sanitizeTextInput(targetName || 'Mwanachama', 80) || 'Mwanachama';
  const safeRef = sanitizeTextInput(paymentReference || '', 240);

  try {
    await commitWithRetry(async () => {
      // If admin locks a specific user on a currently unlocked note, automatically move
      // full body & PDF into /content/full and lock the parent doc in 'selected' mode
      if (status === 'locked') {
        const noteSnap = await getDoc(noteRef);
        if (noteSnap.exists()) {
          const nd = noteSnap.data();
          if (nd.isLocked !== true) {
            const existingContentSnap = await getDoc(contentRef);
            const fullBody =
              existingContentSnap.exists() && typeof existingContentSnap.data().body === 'string'
                ? String(existingContentSnap.data().body)
                : String(nd.body || 'Maudhui ya note.');
            const fullPdfUrl =
              existingContentSnap.exists() && typeof existingContentSnap.data().pdfUrl === 'string'
                ? String(existingContentSnap.data().pdfUrl)
                : String(nd.pdfUrl || '');
            const fullPdfName =
              existingContentSnap.exists() && typeof existingContentSnap.data().pdfFileName === 'string'
                ? String(existingContentSnap.data().pdfFileName)
                : String(nd.pdfFileName || '');
            const fullPdfSize =
              existingContentSnap.exists()
                ? Number(existingContentSnap.data().pdfSize || 0)
                : Number(nd.pdfSize || 0);

            await setDoc(contentRef, {
              noteId,
              body: fullBody.length >= 5 ? fullBody : 'Maudhui ya note.',
              pdfUrl: fullPdfUrl,
              pdfFileName: fullPdfName,
              pdfSize: fullPdfSize,
              updatedAt: serverTimestamp(),
            });

            await updateDoc(noteRef, {
              isLocked: true,
              lockedTargetMode: 'selected',
              lockPrice: Number(nd.lockPrice || 0),
              lockCurrency: String(nd.lockCurrency || 'TZS'),
              body: 'Maudhui ya note hii yamefungwa na msimamizi kwa baadhi ya watumiaji.',
              summary: 'Imefungwa na msimamizi — baadhi ya watumiaji hawana ruhusa ya kusoma.',
              pdfUrl: '',
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      const existingSnap = await getDoc(accessRef);
      if (existingSnap.exists()) {
        await updateDoc(accessRef, {
          status,
          userName: safeName,
          ...(paymentReference ? { paymentReference: safeRef } : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(accessRef, {
          noteId,
          userId: targetUid,
          userName: safeName,
          status,
          paymentReference: safeRef,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeNoteMemberAccess(
  noteId: string,
  targetUid: string
): Promise<void> {
  const path = `mchart_notes/${noteId}/access/${targetUid}`;
  try {
    await commitWithRetry(() => deleteDoc(doc(db, 'mchart_notes', noteId, 'access', targetUid)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteMchartNote(noteId: string): Promise<void> {
  const path = `mchart_notes/${noteId}`;
  try {
    await commitWithRetry(async () => {
      await deleteDoc(doc(db, 'mchart_notes', noteId, 'content', 'full')).catch(() => {});
      await deleteDoc(doc(db, 'mchart_notes', noteId));
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteMchartNotesBatch(noteIds: string[]): Promise<number> {
  let deleted = 0;
  for (const noteId of noteIds) {
    if (!noteId) continue;
    await deleteMchartNote(noteId);
    deleted += 1;
  }
  return deleted;
}

export async function reorderMchartNotesBatch(
  updates: { noteId: string; sortOrder: number }[]
): Promise<void> {
  if (!updates.length) return;
  try {
    await commitWithRetry(async () => {
      const batch = writeBatch(db);
      for (const item of updates) {
        if (!item.noteId) continue;
        batch.update(doc(db, 'mchart_notes', item.noteId), {
          sortOrder: Math.round(item.sortOrder),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'mchart_notes');
  }
}

export async function fetchSingleMchartNoteForShare(
  noteId: string
): Promise<MchartNote | null> {
  const cleanId = sanitizeTextInput(noteId, 128);
  if (!cleanId) return null;
  const path = `mchart_notes/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'mchart_notes', cleanId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      authorId: String(d.authorId || ''),
      authorName: String(d.authorName || 'Mmiliki'),
      title: String(d.title || 'Notes za Mafunzo'),
      titleAlign: sanitizeNoteTitleAlign(d.titleAlign),
      subtitle: typeof d.subtitle === 'string' ? d.subtitle : '',
      presentationMode: d.presentationMode === 'pptx' ? 'pptx' : 'standard',
      pptxTheme: sanitizeNotePptxTheme(d.pptxTheme),
      body: String(d.body || ''),
      summary: String(d.summary || ''),
      fileName: String(d.fileName || 'malosha-notes.pdf'),
      wordCount: Number(d.wordCount || 0),
      sortOrder: typeof d.sortOrder === 'number' ? d.sortOrder : undefined,
      prerequisiteNoteId: typeof d.prerequisiteNoteId === 'string' ? d.prerequisiteNoteId : '',
      ...(typeof d.courseId === 'string' && d.courseId ? { courseId: d.courseId } : {}),
      ...(typeof d.courseTitle === 'string' && d.courseTitle ? { courseTitle: d.courseTitle } : {}),
      ...(typeof d.levelNumber === 'number' && d.levelNumber >= 1 ? { levelNumber: d.levelNumber } : {}),
      ...(typeof d.sessionNumber === 'number' && d.sessionNumber >= 1 ? { sessionNumber: d.sessionNumber } : {}),
      ...(d.lessonSlotKind === 'session' ||
      d.lessonSlotKind === 'level_exam' ||
      d.lessonSlotKind === 'carry_exam' ||
      d.lessonSlotKind === 'final_exam'
        ? { lessonSlotKind: d.lessonSlotKind }
        : {}),
      quiz: d.quiz ? sanitizeNoteQuizConfig(d.quiz) : null,
      isArchived: Boolean(d.isArchived),
      isPinned: Boolean(d.isPinned),
      pdfUrl: typeof d.pdfUrl === 'string' ? d.pdfUrl : '',
      pdfFileName: typeof d.pdfFileName === 'string' ? d.pdfFileName : '',
      pdfSize: Number(d.pdfSize || 0),
      noteType:
        d.noteType === 'pdf' || d.noteType === 'mixed' || d.noteType === 'quiz'
          ? d.noteType
          : 'text',
      isLocked: Boolean(d.isLocked),
      lockedTargetMode: d.lockedTargetMode === 'selected' ? 'selected' : 'all',
      lockPrice: Number(d.lockPrice || 0),
      lockCurrency: typeof d.lockCurrency === 'string' ? d.lockCurrency : 'TZS',
      paymentInstructions: typeof d.paymentInstructions === 'string' ? d.paymentInstructions : '',
      visibility: d.visibility === 'private' ? 'private' : 'public',
      createdAt: d.createdAt || null,
      updatedAt: d.updatedAt || null,
    };
  } catch (error) {
    if (isTransientFirestoreError(error)) return null;
    throw error;
  }
}

export async function fetchNoteQuizAttempt(
  noteId: string,
  userId: string
): Promise<NoteQuizAttemptRecord | null> {
  if (!noteId || !userId) return null;
  try {
    const snap = await getDoc(doc(db, 'mchart_notes', noteId, 'quiz_attempts', userId));
    if (!snap.exists()) return null;
    const d = snap.data();
    const rawStates =
      d.questionStates && typeof d.questionStates === 'object'
        ? (d.questionStates as Record<string, NoteQuizQuestionProgress>)
        : {};
    const rawCheckpointStates =
      d.checkpointStates && typeof d.checkpointStates === 'object'
        ? (d.checkpointStates as Record<string, NoteQuizAttemptRecord['checkpointStates'] extends Record<string, infer V> | undefined ? V : never>)
        : undefined;
    return {
      id: snap.id,
      noteId: String(d.noteId || noteId),
      noteTitle: String(d.noteTitle || ''),
      noteAuthorId: String(d.noteAuthorId || ''),
      userId: String(d.userId || userId),
      userName: String(d.userName || 'Mwanafunzi'),
      status: d.status === 'passed' || d.status === 'failed' ? d.status : 'in_progress',
      rawAttemptMarks: Number(d.rawAttemptMarks || 0),
      certifiedMarks: Number(d.certifiedMarks || 0),
      totalPossibleMarks: Number(d.totalPossibleMarks || 0),
      passMarks: Number(d.passMarks || 0),
      unlockedMidway: Boolean(d.unlockedMidway),
      unlockedBody: Boolean(d.unlockedBody),
      carryUntilMs: Number(d.carryUntilMs || 0),
      pendingQuestionCount: Number(d.pendingQuestionCount || 0),
      awaitingTeacherKey: Boolean(d.awaitingTeacherKey),
      ...(d.assessmentRole === 'practice' ||
      d.assessmentRole === 'ca_exercise' ||
      d.assessmentRole === 'final_exam'
        ? { assessmentRole: d.assessmentRole }
        : {}),
      questionStates: rawStates,
      ...(rawCheckpointStates ? { checkpointStates: rawCheckpointStates } : {}),
      lastAttemptAt: d.lastAttemptAt || null,
      passedAt: d.passedAt || null,
      updatedAt: d.updatedAt || null,
    };
  } catch {
    return null;
  }
}

export async function saveNoteQuizAttemptAndProgress(input: {
  note: MchartNote;
  user: User;
  userName: string;
  status: 'in_progress' | 'passed' | 'failed';
  rawAttemptMarks: number;
  certifiedMarks: number;
  totalPossibleMarks: number;
  passMarks: number;
  unlockedMidway: boolean;
  unlockedBody: boolean;
  carryUntilMs: number;
  pendingQuestionCount?: number;
  awaitingTeacherKey?: boolean;
  questionStates: Record<string, NoteQuizQuestionProgress>;
  checkpointStates?: NoteQuizAttemptRecord['checkpointStates'];
}): Promise<NoteQuizAttemptRecord> {
  const { note, user } = input;
  const progressId = `${user.uid}_${note.id}`;
  const attemptPath = `mchart_notes/${note.id}/quiz_attempts/${user.uid}`;
  const safeName = sanitizeTextInput(input.userName || user.displayName || 'Mwanafunzi', 80) || 'Mwanafunzi';
  const safeTitle = sanitizeTextInput(note.title || 'Slide', 160) || 'Slide';
  const safeRaw = Math.max(0, Math.round(input.rawAttemptMarks * 100) / 100);
  const safeCertified = Math.min(safeRaw, Math.max(0, Math.round(input.certifiedMarks * 100) / 100));
  const safeTotal = Math.max(0, Math.round(input.totalPossibleMarks * 100) / 100);
  const safePass = Math.max(0, Math.round(input.passMarks * 100) / 100);
  const safePending = Math.max(0, Math.floor(input.pendingQuestionCount || 0));
  const safeAwaiting = Boolean(input.awaitingTeacherKey);
  const nowTs = Timestamp.now();
  const nowMs = Date.now();

  try {
    const resolvedRole =
      note.quiz?.assessmentRole === 'practice' ||
      note.quiz?.assessmentRole === 'ca_exercise' ||
      note.quiz?.assessmentRole === 'ca_resit' ||
      note.quiz?.assessmentRole === 'final_exam'
        ? note.quiz.assessmentRole
        : note.lessonSlotKind === 'carry_exam'
          ? 'ca_resit'
          : 'ca_exercise';

    const hasCarryOverResit = Boolean(
      input.carryUntilMs > 0 ||
        safeCertified < safeRaw ||
        resolvedRole === 'ca_resit' ||
        Object.values(input.questionStates || {}).some(
          (st) => Boolean(st?.hadWrongAttempt || (st?.wrongCount || 0) > 0 || (st?.carryUntilMs || 0) > 0)
        )
    );

    const attemptPayload = {
      noteId: note.id,
      noteTitle: safeTitle,
      noteAuthorId: note.authorId || user.uid,
      userId: user.uid,
      userName: safeName,
      status: input.status,
      rawAttemptMarks: safeRaw,
      certifiedMarks: safeCertified,
      totalPossibleMarks: safeTotal,
      passMarks: safePass,
      unlockedMidway: Boolean(input.unlockedMidway),
      unlockedBody: Boolean(input.unlockedBody),
      carryUntilMs: Math.max(0, Math.floor(input.carryUntilMs || 0)),
      pendingQuestionCount: safePending,
      awaitingTeacherKey: safeAwaiting,
      assessmentRole: resolvedRole,
      questionStates: input.questionStates,
      ...(input.checkpointStates ? { checkpointStates: input.checkpointStates } : {}),
      lastAttemptAt: serverTimestamp(),
      ...(input.status === 'passed' ? { passedAt: serverTimestamp() } : { passedAt: null }),
      updatedAt: serverTimestamp(),
    };

    const courseMeta = sanitizeCourseSlotMeta({
      courseId: note.courseId,
      courseTitle: note.courseTitle,
      levelNumber: note.levelNumber,
      sessionNumber: note.sessionNumber,
      lessonSlotKind: note.lessonSlotKind,
    });

    const summaryPayload = {
      progressId,
      userId: user.uid,
      userName: safeName,
      noteId: note.id,
      noteTitle: safeTitle,
      noteAuthorId: note.authorId || user.uid,
      status: input.status,
      rawAttemptMarks: safeRaw,
      certifiedMarks: safeCertified,
      totalPossibleMarks: safeTotal,
      passMarks: safePass,
      unlockedMidway: Boolean(input.unlockedMidway),
      unlockedBody: Boolean(input.unlockedBody),
      carryUntilMs: Math.max(0, Math.floor(input.carryUntilMs || 0)),
      hasCarryOverResit,
      pendingQuestionCount: safePending,
      awaitingTeacherKey: safeAwaiting,
      assessmentRole: resolvedRole,
      ...(courseMeta.courseId ? { courseId: courseMeta.courseId } : {}),
      ...(courseMeta.courseTitle ? { courseTitle: courseMeta.courseTitle } : {}),
      ...(courseMeta.levelNumber >= 1 ? { levelNumber: courseMeta.levelNumber } : {}),
      ...(courseMeta.sessionNumber >= 1 ? { sessionNumber: courseMeta.sessionNumber } : {}),
      ...(courseMeta.lessonSlotKind ? { lessonSlotKind: courseMeta.lessonSlotKind } : {}),
      lastAttemptAtMs: nowMs,
      ...(input.status === 'passed' ? { passedAtMs: nowMs } : {}),
      updatedAt: serverTimestamp(),
    };

    await commitWithRetry(async () => {
      const batch = writeBatch(db);
      batch.set(doc(db, 'mchart_notes', note.id, 'quiz_attempts', user.uid), attemptPayload);
      batch.set(doc(db, 'slide_progress', progressId), summaryPayload, { merge: true });
      await batch.commit();
    });

    return {
      id: user.uid,
      noteId: note.id,
      noteTitle: safeTitle,
      noteAuthorId: note.authorId || user.uid,
      userId: user.uid,
      userName: safeName,
      status: input.status,
      rawAttemptMarks: safeRaw,
      certifiedMarks: safeCertified,
      totalPossibleMarks: safeTotal,
      passMarks: safePass,
      unlockedMidway: Boolean(input.unlockedMidway),
      unlockedBody: Boolean(input.unlockedBody),
      carryUntilMs: Math.max(0, Math.floor(input.carryUntilMs || 0)),
      pendingQuestionCount: safePending,
      awaitingTeacherKey: safeAwaiting,
      assessmentRole: resolvedRole,
      questionStates: input.questionStates,
      ...(input.checkpointStates ? { checkpointStates: input.checkpointStates } : {}),
      lastAttemptAt: nowTs,
      passedAt: input.status === 'passed' ? nowTs : null,
      updatedAt: nowTs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, attemptPath);
  }
}

function mapSlideProgressDoc(id: string, d: Record<string, unknown>): SlideProgressSummary {
  return {
    id,
    progressId: String(d.progressId || id),
    userId: String(d.userId || ''),
    userName: String(d.userName || 'Mwanafunzi'),
    noteId: String(d.noteId || ''),
    noteTitle: String(d.noteTitle || 'Slide'),
    noteAuthorId: String(d.noteAuthorId || ''),
    status: d.status === 'passed' || d.status === 'failed' ? d.status : 'in_progress',
    rawAttemptMarks: Number(d.rawAttemptMarks || 0),
    certifiedMarks: Number(d.certifiedMarks || 0),
    totalPossibleMarks: Number(d.totalPossibleMarks || 0),
    passMarks: Number(d.passMarks || 0),
    unlockedMidway: Boolean(d.unlockedMidway),
    unlockedBody: Boolean(d.unlockedBody),
    carryUntilMs: Number(d.carryUntilMs || 0),
    hasCarryOverResit: Boolean(d.hasCarryOverResit),
    pendingQuestionCount: Number(d.pendingQuestionCount || 0),
    awaitingTeacherKey: Boolean(d.awaitingTeacherKey),
    ...(d.assessmentRole === 'practice' ||
    d.assessmentRole === 'ca_exercise' ||
    d.assessmentRole === 'ca_resit' ||
    d.assessmentRole === 'final_exam'
      ? { assessmentRole: d.assessmentRole }
      : {}),
    ...(typeof d.courseId === 'string' && d.courseId ? { courseId: d.courseId } : {}),
    ...(typeof d.courseTitle === 'string' && d.courseTitle ? { courseTitle: d.courseTitle } : {}),
    ...(typeof d.levelNumber === 'number' && d.levelNumber >= 1 ? { levelNumber: d.levelNumber } : {}),
    ...(typeof d.sessionNumber === 'number' && d.sessionNumber >= 1 ? { sessionNumber: d.sessionNumber } : {}),
    ...(d.lessonSlotKind === 'session' ||
    d.lessonSlotKind === 'level_exam' ||
    d.lessonSlotKind === 'carry_exam' ||
    d.lessonSlotKind === 'final_exam'
      ? { lessonSlotKind: d.lessonSlotKind }
      : {}),
    lastAttemptAtMs: Number(d.lastAttemptAtMs || 0),
    passedAtMs: typeof d.passedAtMs === 'number' ? d.passedAtMs : undefined,
    updatedAt: (d.updatedAt as Timestamp | null) || null,
  };
}

export async function listUserSlideProgress(userId: string): Promise<SlideProgressSummary[]> {
  if (!auth.currentUser || !userId) return [];
  try {
    const q = query(collection(db, 'slide_progress'), where('userId', '==', userId));
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => mapSlideProgressDoc(docSnap.id, docSnap.data()))
      .sort((a, b) => (b.lastAttemptAtMs || 0) - (a.lastAttemptAtMs || 0));
  } catch {
    return [];
  }
}

export async function listAllSlideProgressForOwner(): Promise<SlideProgressSummary[]> {
  if (!auth.currentUser) return [];
  try {
    const snap = await getDocs(collection(db, 'slide_progress'));
    return snap.docs
      .map((docSnap) => mapSlideProgressDoc(docSnap.id, docSnap.data()))
      .sort((a, b) => (b.lastAttemptAtMs || 0) - (a.lastAttemptAtMs || 0));
  } catch {
    return [];
  }
}

export async function syncMemberIdRecord(profile: UserProfile): Promise<MemberIdRecord> {
  const cardNumber = formatMemberCode(profile.uid);
  const controlSerial = computeMemberControlSerial(profile.uid);
  const path = `member_ids/${cardNumber}`;
  const ref = doc(db, 'member_ids', cardNumber);

  const safeName = sanitizeTextInput(profile.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safePhoto = sanitizeTextInput(profile.photoURL || '', 500);
  const role: 'member' | 'moderator' = profile.role === 'moderator' ? 'moderator' : 'member';
  const badge = normalizeVerificationBadge(profile.verificationBadge);
  const accountStatus = normalizeAccountStatus(profile.accountStatus);

  const issuedTs = profile.createdAt || Timestamp.now();
  const issuedDate = issuedTs.toDate();
  const expiryDate = new Date(
    issuedDate.getFullYear() + 10,
    issuedDate.getMonth(),
    issuedDate.getDate()
  );
  const expiresTs = Timestamp.fromDate(expiryDate);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        cardNumber,
        controlSerial,
        uid: profile.uid,
        displayName: safeName,
        photoURL: safePhoto,
        role,
        verificationBadge: badge,
        accountStatus,
        issuedAt: issuedTs,
        expiresAt: expiresTs,
        updatedAt: serverTimestamp(),
      });
      return {
        cardNumber,
        controlSerial,
        uid: profile.uid,
        displayName: safeName,
        photoURL: safePhoto,
        role,
        verificationBadge: badge,
        accountStatus,
        issuedAt: issuedTs,
        expiresAt: expiresTs,
        updatedAt: Timestamp.now(),
      };
    }

    const existing = snap.data();
    const needsSync =
      existing.displayName !== safeName ||
      existing.photoURL !== safePhoto;

    if (needsSync && accountStatus === 'active') {
      await updateDoc(ref, {
        displayName: safeName,
        photoURL: safePhoto,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    return {
      cardNumber: String(existing.cardNumber || cardNumber),
      controlSerial: String(existing.controlSerial || controlSerial),
      uid: String(existing.uid || profile.uid),
      displayName: safeName,
      photoURL: safePhoto,
      role: existing.role === 'moderator' ? 'moderator' : role,
      verificationBadge: normalizeVerificationBadge(existing.verificationBadge ?? badge),
      accountStatus: normalizeAccountStatus(existing.accountStatus ?? accountStatus),
      issuedAt: existing.issuedAt || issuedTs,
      expiresAt: existing.expiresAt || expiresTs,
      updatedAt: existing.updatedAt || Timestamp.now(),
    };
  } catch (error) {
    // Graceful fallback if suspended or banned user tries initial write; read-only view still works
    if (accountStatus !== 'active') {
      return {
        cardNumber,
        controlSerial,
        uid: profile.uid,
        displayName: safeName,
        photoURL: safePhoto,
        role,
        verificationBadge: badge,
        accountStatus,
        issuedAt: issuedTs,
        expiresAt: expiresTs,
        updatedAt: Timestamp.now(),
      };
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function verifyMemberIdByInput(
  rawCardQuery: string,
  rawControlSerial = ''
): Promise<MemberIdVerificationResult> {
  const trimmed = rawCardQuery.trim().toUpperCase().replace(/[\s.]+/g, '');
  const cleanSerialInput = rawControlSerial.trim().replace(/\s+/g, '');

  if (!trimmed) {
    return { authentic: false, reason: 'not_found', record: null, source: 'none' };
  }

  let candidateCardId = '';
  let serialQuery = '';

  if (/^[0-9]{8}$/.test(trimmed)) {
    serialQuery = trimmed;
  } else if (trimmed.startsWith('MLF-')) {
    candidateCardId = trimmed;
  } else if (trimmed.startsWith('MLF') && trimmed.length > 3) {
    candidateCardId = `MLF-${trimmed.slice(3)}`;
  } else if (/^[A-Z0-9]{6,16}$/.test(trimmed)) {
    candidateCardId = `MLF-${trimmed}`;
  } else {
    return { authentic: false, reason: 'not_found', record: null, source: 'none' };
  }

  let matchedRecord: MemberIdRecord | null = null;
  let source: MemberIdVerificationResult['source'] = 'none';

  // 1. Direct exact lookup in member_ids registry
  if (candidateCardId && /^[A-Z0-9_\-]+$/.test(candidateCardId)) {
    const path = `member_ids/${candidateCardId}`;
    try {
      const snap = await getDoc(doc(db, 'member_ids', candidateCardId));
      if (snap.exists()) {
        const d = snap.data();
        matchedRecord = {
          cardNumber: String(d.cardNumber || candidateCardId),
          controlSerial: String(d.controlSerial || ''),
          uid: String(d.uid || ''),
          displayName: String(d.displayName || 'Mwanachama'),
          photoURL: String(d.photoURL || ''),
          role: d.role === 'moderator' ? 'moderator' : 'member',
          verificationBadge: normalizeVerificationBadge(d.verificationBadge),
          accountStatus: normalizeAccountStatus(d.accountStatus),
          issuedAt: d.issuedAt || null,
          expiresAt: d.expiresAt || null,
          updatedAt: d.updatedAt || null,
        };
        source = 'registry';
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  // 2. Lookup by 8-digit control serial if entered directly
  if (!matchedRecord && serialQuery) {
    const path = 'member_ids';
    try {
      const q = query(
        collection(db, 'member_ids'),
        where('controlSerial', '==', serialQuery),
        limit(1)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const d = snap.docs[0].data();
        matchedRecord = {
          cardNumber: String(d.cardNumber || snap.docs[0].id),
          controlSerial: String(d.controlSerial || serialQuery),
          uid: String(d.uid || ''),
          displayName: String(d.displayName || 'Mwanachama'),
          photoURL: String(d.photoURL || ''),
          role: d.role === 'moderator' ? 'moderator' : 'member',
          verificationBadge: normalizeVerificationBadge(d.verificationBadge),
          accountStatus: normalizeAccountStatus(d.accountStatus),
          issuedAt: d.issuedAt || null,
          expiresAt: d.expiresAt || null,
          updatedAt: d.updatedAt || null,
        };
        source = 'registry';
      }
    } catch {
      // Non-admin cannot list; proceed to fallback check below
    }
  }

  // 3. Fallback: Admin can check /users collection in case member never opened Profile tab yet
  if (!matchedRecord) {
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      for (const uDoc of usersSnap.docs) {
        const uData = uDoc.data();
        const uid = String(uData.uid || uDoc.id);
        const generatedCode = formatMemberCode(uid);
        const generatedSerial = computeMemberControlSerial(uid);
        const matchesCode = candidateCardId !== '' && generatedCode === candidateCardId;
        const matchesSerial = serialQuery !== '' && generatedSerial === serialQuery;
        if (matchesCode || matchesSerial) {
          const issuedTs: Timestamp = uData.createdAt || Timestamp.now();
          const idDate = issuedTs.toDate();
          const expTs = Timestamp.fromDate(
            new Date(idDate.getFullYear() + 10, idDate.getMonth(), idDate.getDate())
          );
          matchedRecord = {
            cardNumber: generatedCode,
            controlSerial: generatedSerial,
            uid,
            displayName: String(uData.displayName || 'Mwanachama'),
            photoURL: String(uData.photoURL || ''),
            role: uData.role === 'moderator' ? 'moderator' : 'member',
            verificationBadge: normalizeVerificationBadge(uData.verificationBadge),
            accountStatus: normalizeAccountStatus(uData.accountStatus),
            issuedAt: issuedTs,
            expiresAt: expTs,
            updatedAt: uData.updatedAt || issuedTs,
          };
          source = 'users_fallback';
          break;
        }
      }
    } catch {
      // Non-admins cannot list /users; ignore cleanly
    }
  }

  if (!matchedRecord) {
    return { authentic: false, reason: 'not_found', record: null, source: 'none' };
  }

  // Always cross-check live /users/{uid} record so displayName, photo, badge & suspension state are fresh
  try {
    const liveUserSnap = await getDoc(doc(db, 'users', matchedRecord.uid));
    if (liveUserSnap.exists()) {
      const ud = liveUserSnap.data();
      matchedRecord = {
        ...matchedRecord,
        displayName: String(ud.displayName || matchedRecord.displayName),
        photoURL: String(ud.photoURL ?? matchedRecord.photoURL),
        role: ud.role === 'moderator' ? 'moderator' : matchedRecord.role,
        verificationBadge: normalizeVerificationBadge(ud.verificationBadge),
        accountStatus: normalizeAccountStatus(ud.accountStatus),
      };
    }
  } catch {
    // Keep matchedRecord if /users fetch fails
  }

  if (cleanSerialInput && matchedRecord.controlSerial !== cleanSerialInput) {
    return {
      authentic: false,
      reason: 'serial_mismatch',
      record: matchedRecord,
      source,
    };
  }

  if (matchedRecord.accountStatus === 'banned') {
    return {
      authentic: false,
      reason: 'banned',
      record: matchedRecord,
      source,
    };
  }

  if (matchedRecord.accountStatus === 'suspended') {
    return {
      authentic: false,
      reason: 'suspended',
      record: matchedRecord,
      source,
    };
  }

  return {
    authentic: true,
    reason: 'valid',
    record: matchedRecord,
    source,
  };
}

export async function writeUserPresence(
  uid: string,
  input: {
    displayName: string;
    photoURL?: string;
    isOnline: boolean;
    isTypingInMchart?: boolean;
    typingChatId?: string;
    replyingToName?: string;
    activeArea?: PresenceArea;
  }
): Promise<void> {
  if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return;
  const activeUser = auth.currentUser;
  if (!activeUser || activeUser.uid !== uid || activeUser.isAnonymous) return;

  const path = `user_presence/${uid}`;
  const cleanName = sanitizeTextInput(input.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const rawPhoto = input.photoURL ?? activeUser.photoURL ?? '';
  const cleanPhoto = sanitizeTextInput(rawPhoto, 500);
  const cleanReply = input.isTypingInMchart
    ? sanitizeTextInput(input.replyingToName || '', 80)
    : '';
  const cleanTypingChatId = input.isTypingInMchart
    ? sanitizeTextInput(input.typingChatId || 'group', 128)
    : '';
  const area: PresenceArea =
    input.activeArea === 'kijiweni' ||
    input.activeArea === 'video' ||
    input.activeArea === 'fursa' ||
    input.activeArea === 'makala' ||
    input.activeArea === 'mchart' ||
    input.activeArea === 'votes' ||
    input.activeArea === 'profile'
      ? input.activeArea
      : 'forum';

  await enqueueCoalescedWrite(
    `presence:${uid}`,
    async () => {
      try {
        await setDoc(doc(db, 'user_presence', uid), {
          uid,
          displayName: cleanName,
          photoURL: cleanPhoto,
          isOnline: Boolean(input.isOnline),
          isTypingInMchart: Boolean(input.isOnline && input.isTypingInMchart),
          typingChatId: input.isOnline && input.isTypingInMchart ? cleanTypingChatId : '',
          replyingToName: cleanReply,
          activeArea: area,
          lastSeenAt: serverTimestamp(),
          typingUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        const current = auth.currentUser;
        if (!current || current.uid !== uid || current.isAnonymous || !input.isOnline) {
          return;
        }
        if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
          console.warn(`Presence update skipped for ${path}:`, error.message);
        }
      }
    },
    input.isOnline ? 400 : 0
  );
}

export function getDeterministicDmId(uid1: string, uid2: string): string {
  const [a, b] = [uid1, uid2].sort();
  return `${a}__${b}`;
}

export function generateDirectMessageId(chatId: string): string {
  return doc(collection(db, 'direct_chats', chatId, 'messages')).id;
}

export async function lookupMemberProfileByIdOrCard(
  rawQuery: string
): Promise<MemberDirectoryCandidate | null> {
  const cleaned = rawQuery.trim();
  if (!cleaned) return null;

  const upper = cleaned.toUpperCase().replace(/[\s.]+/g, '');
  let cardId = '';
  if (upper.startsWith('MLF-')) {
    cardId = upper;
  } else if (/^MLF[A-Z0-9]{4,}$/.test(upper)) {
    cardId = `MLF-${upper.slice(3)}`;
  }

  if (cardId && /^[A-Z0-9_-]{4,64}$/.test(cardId)) {
    try {
      const cardSnap = await getDoc(doc(db, 'member_ids', cardId));
      if (cardSnap.exists()) {
        const d = cardSnap.data();
        if (d.accountStatus !== 'suspended' && d.accountStatus !== 'banned') {
          return {
            uid: String(d.uid || ''),
            displayName: String(d.displayName || 'Mwanachama'),
            photoURL: String(d.photoURL || ''),
          };
        }
      }
    } catch {
      // Fall through to direct UID check
    }
  }

  if (/^[a-zA-Z0-9_-]{6,128}$/.test(cleaned)) {
    try {
      const userSnap = await getDoc(doc(db, 'users', cleaned));
      if (userSnap.exists()) {
        const d = userSnap.data();
        if (d.accountStatus !== 'suspended' && d.accountStatus !== 'banned') {
          return {
            uid: String(d.uid || userSnap.id),
            displayName: String(d.displayName || 'Mwanachama'),
            photoURL: String(d.photoURL || ''),
          };
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

export async function ensureDirectChatThread(
  user: User,
  selfDisplayName: string,
  selfPhoto: string,
  target: { uid: string; displayName: string; photoURL?: string }
): Promise<DirectChatThread> {
  if (!target.uid || target.uid === user.uid) {
    throw new Error('Huwezi kuanzisha mazungumzo binafsi na wewe mwenyewe.');
  }
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(target.uid)) {
    throw new Error('Kitambulisho cha mwanachama si sahihi.');
  }

  const [participantA, participantB] = [user.uid, target.uid].sort();
  const chatId = `${participantA}__${participantB}`;
  const path = `direct_chats/${chatId}`;
  const threadRef = doc(db, 'direct_chats', chatId);

  const selfIsA = user.uid === participantA;
  const safeSelfName = sanitizeTextInput(selfDisplayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safeSelfPhoto = sanitizeTextInput(selfPhoto || user.photoURL || '', 500);
  const safeTargetName = sanitizeTextInput(target.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safeTargetPhoto = sanitizeTextInput(target.photoURL || '', 500);

  // Pull fresher profile if target name/photo looks sparse
  let resolvedTargetName = safeTargetName;
  let resolvedTargetPhoto = safeTargetPhoto;
  if (!resolvedTargetPhoto || resolvedTargetName === 'Mwanachama') {
    try {
      const targetSnap = await getDoc(doc(db, 'users', target.uid));
      if (targetSnap.exists()) {
        const td = targetSnap.data();
        if (typeof td.displayName === 'string' && td.displayName.trim()) {
          resolvedTargetName = sanitizeTextInput(td.displayName, 80);
        }
        if (typeof td.photoURL === 'string' && td.photoURL.trim()) {
          resolvedTargetPhoto = sanitizeTextInput(td.photoURL, 500);
        }
      }
    } catch {
      // Keep provided target fields
    }
  }

  const participantAName = selfIsA ? safeSelfName : resolvedTargetName;
  const participantAPhoto = selfIsA ? safeSelfPhoto : resolvedTargetPhoto;
  const participantBName = selfIsA ? resolvedTargetName : safeSelfName;
  const participantBPhoto = selfIsA ? resolvedTargetPhoto : safeSelfPhoto;

  try {
    await setDoc(threadRef, {
      chatId,
      participantA,
      participantB,
      participants: [participantA, participantB],
      participantAName,
      participantAPhoto,
      participantBName,
      participantBPhoto,
      lastMessageText: '',
      lastSenderId: '',
      lastMessageAt: serverTimestamp(),
      unreadCountA: 0,
      unreadCountB: 0,
      lastReadAtA: serverTimestamp(),
      lastReadAtB: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (createError) {
    // If thread already exists, allow create denies because doc exists; read the existing thread cleanly
    try {
      const existingSnap = await getDoc(threadRef);
      if (existingSnap.exists()) {
        const d = existingSnap.data();
        return {
          chatId: existingSnap.id,
          participantA: String(d.participantA || participantA),
          participantB: String(d.participantB || participantB),
          participants: [
            String(d.participantA || participantA),
            String(d.participantB || participantB),
          ],
          participantAName: String(d.participantAName || participantAName),
          participantAPhoto: String(d.participantAPhoto || participantAPhoto),
          participantBName: String(d.participantBName || participantBName),
          participantBPhoto: String(d.participantBPhoto || participantBPhoto),
          lastMessageText: String(d.lastMessageText || ''),
          lastSenderId: String(d.lastSenderId || ''),
          lastMessageAt: d.lastMessageAt || null,
          unreadCountA: Number(d.unreadCountA || 0),
          unreadCountB: Number(d.unreadCountB || 0),
          lastReadAtA: d.lastReadAtA || null,
          lastReadAtB: d.lastReadAtB || null,
          createdAt: d.createdAt || null,
          updatedAt: d.updatedAt || null,
        };
      }
    } catch (getError) {
      handleFirestoreError(getError, OperationType.GET, path);
    }
    handleFirestoreError(createError, OperationType.CREATE, path);
  }

  return {
    chatId,
    participantA,
    participantB,
    participants: [participantA, participantB],
    participantAName,
    participantAPhoto,
    participantBName,
    participantBPhoto,
    lastMessageText: '',
    lastSenderId: '',
    lastMessageAt: Timestamp.now(),
    unreadCountA: 0,
    unreadCountB: 0,
    lastReadAtA: Timestamp.now(),
    lastReadAtB: Timestamp.now(),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };
}

export async function sendDirectMessage(
  user: User,
  displayName: string,
  selfPhoto: string,
  thread: DirectChatThread,
  input: SendChatMessageInput
): Promise<string> {
  const text = sanitizeTextInput(input.text || '', 2000);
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
  const forwardedFromName = input.forwardedFromName
    ? sanitizeTextInput(input.forwardedFromName, 80)
    : undefined;

  if (
    text.length === 0 &&
    (attachmentType === 'none' ||
      (!attachmentUrl.startsWith('https://') && !isFirestoreChatFileUrl(attachmentUrl)))
  ) {
    throw new Error('Andika ujumbe au ambatanisha picha/sauti/nyaraka kabla ya kutuma.');
  }

  if (Array.isArray(thread.blockedByUids) && thread.blockedByUids.length > 0) {
    throw new Error(
      thread.blockedByUids.includes(user.uid)
        ? 'Umemzuia mtu huyu. Ondoa kizuizi kwanza ili uweze kutuma ujumbe.'
        : 'Huwezi kutuma ujumbe kwa mtumiaji huyu kwa sasa.'
    );
  }

  const chatId = thread.chatId;
  const msgRef =
    input.customId && /^[a-zA-Z0-9_\-]+$/.test(input.customId)
      ? doc(db, 'direct_chats', chatId, 'messages', input.customId)
      : doc(collection(db, 'direct_chats', chatId, 'messages'));
  const threadRef = doc(db, 'direct_chats', chatId);
  const path = `direct_chats/${chatId}/messages/${msgRef.id}`;

  const safeName = sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safePhoto = sanitizeTextInput(selfPhoto || user.photoURL || '', 500);
  const senderIsA = user.uid === thread.participantA;
  const isViewOnce = Boolean(input.viewOnce && attachmentType === 'image');
  const previewText = sanitizeTextInput(
    text ||
      (attachmentType === 'image'
        ? isViewOnce
          ? '👁️ Picha ya Mara Moja (1x)'
          : '📷 Picha'
        : attachmentType === 'audio'
          ? '🎤 Ujumbe wa sauti'
          : `📄 ${attachmentName || 'Nyaraka'}`),
    200
  );

  try {
    await commitWithRetry(async () => {
      const batch = writeBatch(db);
      batch.set(msgRef, {
        chatId,
        participants: thread.participants,
        senderId: user.uid,
        senderName: safeName,
        senderPhoto: safePhoto,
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
        ...(forwardedFromName ? { forwardedFromName } : {}),
        isDeleted: false,
        ...(isViewOnce ? { viewOnce: true, viewOnceConsumed: false, viewOnceOpenedAt: null } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(threadRef, {
        lastMessageText: previewText,
        lastSenderId: user.uid,
        lastMessageAt: serverTimestamp(),
        [senderIsA ? 'unreadCountA' : 'unreadCountB']: 0,
        [senderIsA ? 'unreadCountB' : 'unreadCountA']: increment(1),
        [senderIsA ? 'lastReadAtA' : 'lastReadAtB']: serverTimestamp(),
        [senderIsA ? 'participantAName' : 'participantBName']: safeName,
        [senderIsA ? 'participantAPhoto' : 'participantBPhoto']: safePhoto,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    });

    const recipientUid = senderIsA ? thread.participantB : thread.participantA;
    if (recipientUid && recipientUid !== user.uid) {
      void dispatchBackgroundPush({
        eventId: `dm:${chatId}:${msgRef.id}`,
        scope: 'users',
        recipientIds: [recipientUid],
        title: `${safeName} · Mchat`,
        body: previewText.slice(0, 180),
        url: `/?tab=mchart&chat=${encodeURIComponent(chatId)}`,
        tag: `malosha-dm-${chatId}`,
        chatId,
        tab: 'mchart',
        view: 'direct',
        ...(attachmentType === 'image' && !isViewOnce && attachmentUrl.startsWith('https://')
          ? { image: attachmentUrl }
          : {}),
      });
    }

    return msgRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleBlockDirectChatUser(
  chatId: string,
  uid: string,
  shouldBlock: boolean
): Promise<void> {
  if (!chatId || !uid) return;
  const path = `direct_chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'direct_chats', chatId), {
      blockedByUids: shouldBlock ? arrayUnion(uid) : arrayRemove(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function editDirectMessage(
  chatId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const cleanText = sanitizeTextInput(newText, 2000);
  if (!cleanText) {
    throw new Error('Ujumbe hauwezi kuwa mtupu.');
  }
  const path = `direct_chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'direct_chats', chatId, 'messages', messageId), {
      text: cleanText,
      isEdited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleDirectMessageReaction(
  chatId: string,
  messageId: string,
  emoji: string,
  uid: string,
  currentReactions?: Record<string, string[]>
): Promise<void> {
  if (!uid || !emoji) return;
  const path = `direct_chats/${chatId}/messages/${messageId}`;
  const nextReactions: Record<string, string[]> = {};
  if (currentReactions && typeof currentReactions === 'object') {
    Object.entries(currentReactions).forEach(([k, arr]) => {
      if (Array.isArray(arr) && arr.length > 0) {
        const filtered = arr.filter((id) => id !== uid);
        if (filtered.length > 0) nextReactions[k] = filtered.slice(0, 10);
      }
    });
  }
  const alreadySame = Boolean(currentReactions?.[emoji]?.includes(uid));
  if (!alreadySame) {
    nextReactions[emoji] = [...(nextReactions[emoji] || []), uid].slice(0, 10);
  }
  try {
    await updateDoc(doc(db, 'direct_chats', chatId, 'messages', messageId), {
      reactions: nextReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markDirectViewOnceConsumed(
  chatId: string,
  messageId: string
): Promise<void> {
  const path = `direct_chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'direct_chats', chatId, 'messages', messageId), {
      viewOnceConsumed: true,
      viewOnceOpenedAt: serverTimestamp(),
      attachmentUrl: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteDirectMessage(
  chatId: string,
  messageId: string
): Promise<void> {
  const path = `direct_chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'direct_chats', chatId, 'messages', messageId), {
      isDeleted: true,
      text: '[Ujumbe huu umefutwa]',
      attachmentType: 'none',
      attachmentUrl: '',
      attachmentName: '',
      attachmentSize: 0,
      attachmentMime: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDirectMessageForMe(
  chatId: string,
  messageId: string,
  uid: string
): Promise<void> {
  if (!uid) return;
  const path = `direct_chats/${chatId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'direct_chats', chatId, 'messages', messageId), {
      deletedForUids: arrayUnion(uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markDirectChatRead(
  chatId: string,
  uid: string,
  participantA: string
): Promise<void> {
  if (!chatId || !uid) return;
  const selfIsA = uid === participantA;
  await enqueueCoalescedWrite(
    `dmread:${chatId}:${uid}`,
    async () => {
      try {
        await updateDoc(doc(db, 'direct_chats', chatId), {
          [selfIsA ? 'unreadCountA' : 'unreadCountB']: 0,
          [selfIsA ? 'lastReadAtA' : 'lastReadAtB']: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
          console.warn(`DM read receipt skipped for direct_chats/${chatId}:`, error.message);
        }
      }
    },
    1200
  );
}

export async function createMchartStatus(
  user: User,
  displayName: string,
  selfPhoto: string,
  input: {
    mediaType?: 'image' | 'video';
    imageUrl: string;
    videoUrl?: string;
    durationSec?: number;
    caption?: string;
    privacy: StatusPrivacyMode;
    allowedViewerIds?: string[];
  }
): Promise<string> {
  const mediaType: 'image' | 'video' = input.mediaType === 'video' ? 'video' : 'image';
  const videoUrl = mediaType === 'video' ? sanitizeTextInput(input.videoUrl || '', 500) : '';
  if (mediaType === 'video' && (!videoUrl.startsWith('https://') || videoUrl.length < 10)) {
    throw new Error('Kiungo cha video ya Status hakiko sahihi.');
  }

  let imageUrl = sanitizeTextInput(input.imageUrl || '', 500);
  if ((!imageUrl.startsWith('https://') || imageUrl.length < 10) && mediaType === 'video') {
    imageUrl = 'https://res.cloudinary.com/demo/image/upload/w_720,f_jpg/sample.jpg';
  }
  if (!imageUrl.startsWith('https://') || imageUrl.length < 10) {
    throw new Error('Kiungo cha picha ya Status hakiko sahihi.');
  }

  const durationSec =
    mediaType === 'video'
      ? Math.max(0, Math.min(300, Math.round(Number(input.durationSec || 0))))
      : 0;
  const caption = sanitizeTextInput(input.caption || '', 280);
  const privacy: StatusPrivacyMode = input.privacy === 'selected' ? 'selected' : 'members';
  const cleanedAllowed =
    privacy === 'selected'
      ? Array.from(
          new Set(
            (input.allowedViewerIds || [])
              .filter((id) => id && id !== user.uid && /^[a-zA-Z0-9_-]{1,128}$/.test(id))
          )
        ).slice(0, 50)
      : [];

  const audienceTokens =
    privacy === 'members' ? ['__MEMBERS__'] : [user.uid, ...cleanedAllowed];

  const statusRef = doc(collection(db, 'mchart_statuses'));
  const path = `mchart_statuses/${statusRef.id}`;
  const expiresAtTs = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);

  try {
    await setDoc(statusRef, {
      authorId: user.uid,
      authorName: sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama',
      authorPhoto: sanitizeTextInput(selfPhoto || user.photoURL || '', 500),
      mediaType,
      imageUrl,
      ...(mediaType === 'video' ? { videoUrl, durationSec } : {}),
      caption,
      privacy,
      allowedViewerIds: cleanedAllowed,
      audienceTokens,
      viewsCount: 0,
      createdAt: serverTimestamp(),
      expiresAt: expiresAtTs,
    });
    return statusRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMchartStatus(statusId: string): Promise<void> {
  const path = `mchart_statuses/${statusId}`;
  try {
    await deleteDoc(doc(db, 'mchart_statuses', statusId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function markStatusViewed(
  status: MchartStatus,
  viewer: User,
  viewerDisplayName: string,
  viewerPhoto: string
): Promise<void> {
  if (!status.id || status.authorId === viewer.uid) return;
  if (status.expiresAt && status.expiresAt.toMillis() <= Date.now()) return;

  const viewRef = doc(db, 'mchart_statuses', status.id, 'views', viewer.uid);
  const statusRef = doc(db, 'mchart_statuses', status.id);
  const path = `mchart_statuses/${status.id}/views/${viewer.uid}`;

  try {
    const existing = await getDoc(viewRef);
    if (existing.exists()) return;

    const batch = writeBatch(db);
    batch.set(viewRef, {
      statusId: status.id,
      statusAuthorId: status.authorId,
      viewerId: viewer.uid,
      viewerName: sanitizeTextInput(viewerDisplayName || viewer.displayName || 'Mwanachama', 80) || 'Mwanachama',
      viewerPhoto: sanitizeTextInput(viewerPhoto || viewer.photoURL || '', 500),
      viewedAt: serverTimestamp(),
    });
    batch.update(statusRef, {
      viewsCount: increment(1),
    });
    await batch.commit();
  } catch (error) {
    // Non-fatal if status expired between check and commit
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function fetchMemberPublicProfile(targetUid: string): Promise<UserProfile | null> {
  if (!targetUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) return null;
  try {
    const snap = await getDoc(doc(db, 'users', targetUid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || snap.id),
      displayName: String(d.displayName || 'Mwanachama'),
      username: typeof d.username === 'string' && d.username ? d.username : undefined,
      nameChangedAt: d.nameChangedAt || null,
      nameChangedAtMs: d.nameChangedAt && typeof d.nameChangedAt.toMillis === 'function'
        ? d.nameChangedAt.toMillis()
        : Number(d.nameChangedAtMs || 0) || undefined,
      previousNames: Array.isArray(d.previousNames)
        ? d.previousNames.filter(
            (item: unknown): item is { name: string; changedAtMs: number } =>
              Boolean(item && typeof item === 'object' && 'name' in item)
          )
        : undefined,
      photoURL: String(d.photoURL || ''),
      bio: String(d.bio || ''),
      profileDetailsPublic: Boolean(d.profileDetailsPublic),
      role: d.role === 'moderator' ? 'moderator' : 'member',
      verificationBadge: normalizeVerificationBadge(d.verificationBadge),
      accountStatus: normalizeAccountStatus(d.accountStatus),
      suspendedReason: typeof d.suspendedReason === 'string' ? d.suspendedReason : '',
      suspendedRuleNumber: Number(d.suspendedRuleNumber || 0),
      bannedReason: typeof d.bannedReason === 'string' ? d.bannedReason : '',
      bannedAt: d.bannedAt || null,
      topicsCount: Number(d.topicsCount || 0),
      repliesCount: Number(d.repliesCount || 0),
      followersCount: Number(d.followersCount || 0),
      createdAt: d.createdAt || null,
      updatedAt: d.updatedAt || null,
    };
  } catch {
    return null;
  }
}

export async function checkIsFollowingUser(
  targetUid: string,
  viewerUid: string
): Promise<boolean> {
  if (!targetUid || !viewerUid || targetUid === viewerUid) return false;
  try {
    const snap = await getDoc(doc(db, 'users', targetUid, 'followers', viewerUid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleFollowUser(
  targetUid: string,
  viewer: User,
  viewerDisplayName: string,
  viewerPhoto: string,
  currentlyFollowing: boolean
): Promise<boolean> {
  if (!targetUid || targetUid === viewer.uid) {
    throw new Error('Huwezi kujifuata wewe mwenyewe.');
  }
  const followerRef = doc(db, 'users', targetUid, 'followers', viewer.uid);
  const targetUserRef = doc(db, 'users', targetUid);
  const path = `users/${targetUid}/followers/${viewer.uid}`;
  const isVirtualAuthor = targetUid === 'malosha_live_wire';

  const followerPayload = {
    followerId: viewer.uid,
    followerName:
      sanitizeTextInput(viewerDisplayName || viewer.displayName || 'Mwanachama', 80) ||
      'Mwanachama',
    followerPhoto: sanitizeTextInput(viewerPhoto || viewer.photoURL || '', 500),
    createdAt: serverTimestamp(),
  };

  try {
    let canUpdateTargetUser = false;
    if (!isVirtualAuthor) {
      try {
        const targetSnap = await getDoc(targetUserRef);
        canUpdateTargetUser = targetSnap.exists();
      } catch {
        canUpdateTargetUser = false;
      }
    }

    if (!canUpdateTargetUser) {
      if (currentlyFollowing) {
        await deleteDoc(followerRef);
        return false;
      } else {
        await setDoc(followerRef, followerPayload);
        return true;
      }
    }

    const batch = writeBatch(db);
    if (currentlyFollowing) {
      batch.delete(followerRef);
      batch.update(targetUserRef, {
        followersCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return false;
    } else {
      batch.set(followerRef, followerPayload);
      batch.update(targetUserRef, {
        followersCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CreateVideoPostInput {
  mediaType?: 'video' | 'photo';
  videoUrl?: string;
  photoUrls?: string[];
  audioUrl?: string;
  cloudinaryPublicId?: string;
  thumbnailUrl?: string;
  caption: string;
  soundName?: string;
  tags: string[];
  durationSec: number;
  allowComments?: boolean;
  allowDownload?: boolean;
  allowLikes?: boolean;
  showLikeCount?: boolean;
  autoReplyEnabled?: boolean;
  autoReplyMessage?: string;
  autoReplyTrigger?: 'all' | 'keyword';
  autoReplyKeyword?: string;
}

export async function createVideoPost(
  user: User,
  displayName: string,
  authorPhoto: string,
  input: CreateVideoPostInput
): Promise<string> {
  const mediaType: 'video' | 'photo' = input.mediaType === 'photo' ? 'photo' : 'video';
  const rawVideoUrl = sanitizeTextInput(input.videoUrl || '', 500);
  const cleanedPhotoUrls = (input.photoUrls || [])
    .map((u) => sanitizeTextInput(u, 500))
    .filter((u) => u.startsWith('https://'))
    .slice(0, 10);

  if (mediaType === 'video' && !rawVideoUrl.startsWith('https://')) {
    throw new Error('Kiungo cha video si sahihi.');
  }
  if (mediaType === 'photo' && cleanedPhotoUrls.length === 0) {
    throw new Error('Chagua angalau picha 1 kabla ya kuchapisha.');
  }

  const audioUrl = sanitizeTextInput(input.audioUrl || '', 500);
  const safeAudioUrl = audioUrl.startsWith('https://') ? audioUrl : '';
  const publicId = sanitizeTextInput(input.cloudinaryPublicId || '', 240);
  const rawThumb = sanitizeTextInput(input.thumbnailUrl || '', 500);
  const thumbnailUrl =
    rawThumb.startsWith('https://')
      ? rawThumb
      : mediaType === 'photo'
        ? cleanedPhotoUrls[0] || ''
        : '';
  const caption = sanitizeTextInput(input.caption || '', 600);
  const safeAuthorName =
    sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safePhoto = sanitizeTextInput(authorPhoto || user.photoURL || '', 500);
  const soundName =
    sanitizeTextInput(input.soundName || '', 120) ||
    (mediaType === 'photo' && !safeAudioUrl
      ? ''
      : sanitizeTextInput(`Sauti Halisi - ${safeAuthorName}`, 120) || 'Sauti Halisi');
  const tags = (input.tags || [])
    .map((t) => sanitizeTextInput(t.replace(/^#/, ''), 30))
    .filter(Boolean)
    .slice(0, 5);
  const durationSec = Math.max(0, Math.min(1200, Math.round(Number(input.durationSec || 0))));

  const autoReplyMessage = sanitizeTextInput(input.autoReplyMessage || '', 300);
  const autoReplyEnabled = Boolean(input.autoReplyEnabled && autoReplyMessage.length >= 1);
  const autoReplyTrigger: 'all' | 'keyword' =
    input.autoReplyTrigger === 'keyword' ? 'keyword' : 'all';
  const autoReplyKeyword = sanitizeTextInput(input.autoReplyKeyword || '', 60);

  const videoRef = doc(collection(db, 'videos'));
  const path = `videos/${videoRef.id}`;

  try {
    await setDoc(videoRef, {
      authorId: user.uid,
      authorName: safeAuthorName,
      authorPhoto: safePhoto,
      mediaType,
      videoUrl: mediaType === 'video' ? rawVideoUrl : '',
      photoUrls: mediaType === 'photo' ? cleanedPhotoUrls : [],
      audioUrl: safeAudioUrl,
      cloudinaryPublicId: publicId,
      thumbnailUrl,
      caption,
      soundName,
      tags,
      durationSec,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isArchived: false,
      allowComments: input.allowComments !== false,
      allowDownload: input.allowDownload !== false,
      allowLikes: input.allowLikes !== false,
      showLikeCount: input.showLikeCount !== false,
      autoReplyEnabled,
      autoReplyMessage,
      autoReplyTrigger,
      autoReplyKeyword,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    void dispatchBackgroundPush({
      eventId: `video:${videoRef.id}`,
      scope: 'broadcast',
      title: 'Video Mpya · Malosha Reels',
      body: (caption || `${safeAuthorName} amepakia video mpya`).slice(0, 180),
      url: `/?tab=video&v=${encodeURIComponent(videoRef.id)}`,
      tag: `malosha-video-${videoRef.id}`,
      videoId: videoRef.id,
      tab: 'video',
      ...(thumbnailUrl ? { image: thumbnailUrl } : {}),
    });

    return videoRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface UpdateVideoSettingsInput {
  caption?: string;
  soundName?: string;
  tags?: string[];
  isArchived?: boolean;
  allowComments?: boolean;
  allowDownload?: boolean;
  allowLikes?: boolean;
  showLikeCount?: boolean;
  autoReplyEnabled?: boolean;
  autoReplyMessage?: string;
  autoReplyTrigger?: 'all' | 'keyword';
  autoReplyKeyword?: string;
}

export async function updateVideoSettings(
  videoId: string,
  updates: UpdateVideoSettingsInput
): Promise<void> {
  const path = `videos/${videoId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.caption !== undefined) {
    payload.caption = sanitizeTextInput(updates.caption, 600);
  }
  if (updates.soundName !== undefined) {
    const cleanSound = sanitizeTextInput(updates.soundName, 120);
    if (cleanSound) payload.soundName = cleanSound;
  }
  if (updates.tags !== undefined) {
    payload.tags = updates.tags
      .map((t) => sanitizeTextInput(t.replace(/^#/, ''), 30))
      .filter(Boolean)
      .slice(0, 5);
  }
  if (updates.isArchived !== undefined) {
    payload.isArchived = Boolean(updates.isArchived);
  }
  if (updates.allowComments !== undefined) {
    payload.allowComments = Boolean(updates.allowComments);
  }
  if (updates.allowDownload !== undefined) {
    payload.allowDownload = Boolean(updates.allowDownload);
  }
  if (updates.allowLikes !== undefined) {
    payload.allowLikes = Boolean(updates.allowLikes);
  }
  if (updates.showLikeCount !== undefined) {
    payload.showLikeCount = Boolean(updates.showLikeCount);
  }
  if (updates.autoReplyMessage !== undefined) {
    payload.autoReplyMessage = sanitizeTextInput(updates.autoReplyMessage, 300);
  }
  if (updates.autoReplyEnabled !== undefined) {
    payload.autoReplyEnabled = Boolean(updates.autoReplyEnabled);
  }
  if (updates.autoReplyTrigger !== undefined) {
    payload.autoReplyTrigger = updates.autoReplyTrigger === 'keyword' ? 'keyword' : 'all';
  }
  if (updates.autoReplyKeyword !== undefined) {
    payload.autoReplyKeyword = sanitizeTextInput(updates.autoReplyKeyword, 60);
  }

  try {
    await updateDoc(doc(db, 'videos', videoId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moderateVideoPost(
  video: { id: string; authorId: string; caption?: string },
  options: { isArchived: boolean; ruleNumber?: number; reason?: string }
): Promise<void> {
  const path = `videos/${video.id}`;
  const cleanRuleNum =
    options.isArchived && options.ruleNumber && Number.isFinite(options.ruleNumber)
      ? Math.max(0, Math.min(13, Math.round(options.ruleNumber)))
      : 0;
  const matchedRule = cleanRuleNum > 0 ? findCommunityRule(cleanRuleNum) : null;
  const cleanReason = options.isArchived
    ? sanitizeTextInput(
        options.reason ||
          (matchedRule ? `${matchedRule.titleSw}: ${matchedRule.summarySw}` : 'Ukiukaji wa kanuni za jukwaa.'),
        300
      )
    : '';

  try {
    await updateDoc(doc(db, 'videos', video.id), {
      isArchived: Boolean(options.isArchived),
      moderationRuleNumber: cleanRuleNum,
      moderationReason: cleanReason,
      updatedAt: serverTimestamp(),
    });

    const adminUser = auth.currentUser;
    if (
      adminUser &&
      video.authorId &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(video.authorId)
    ) {
      const notifRef = doc(collection(db, 'users', video.authorId, 'notifications'));
      const ruleTitleText = matchedRule
        ? `Kanuni #${matchedRule.number}: ${matchedRule.titleSw}`
        : options.isArchived
          ? 'Video Imefungiwa'
          : 'Video Imerejeshwa';
      const preview = options.isArchived
        ? sanitizeTextInput(
            matchedRule
              ? `Video yako imefungiwa kwa kukiuka Kanuni #${matchedRule.number} (${matchedRule.titleSw}). ${cleanReason}`
              : `Video yako imefungiwa kwa sababu: ${cleanReason}`,
            200
          )
        : 'Video yako imerejeshwa hewani na sasa inaonekana kwa wanachama wote.';

      await setDoc(notifRef, {
        recipientId: video.authorId,
        actorId: adminUser.uid,
        actorName: sanitizeTextInput(adminUser.displayName || 'Msimamizi Malosha', 80) || 'Msimamizi Malosha',
        actorPhoto: sanitizeTextInput(adminUser.photoURL || '', 500),
        type: 'video_moderation',
        topicId: video.id,
        topicTitle: sanitizeTextInput(video.caption || 'Chapisho la Video', 140) || 'Chapisho la Video',
        topicCategory: 'Kijiweni',
        replyId: video.id,
        parentReplyId: '',
        replyPreview: preview,
        ...(cleanRuleNum > 0 ? { ruleNumber: cleanRuleNum, ruleTitle: sanitizeTextInput(ruleTitleText, 140) } : {}),
        isRead: false,
        createdAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVideoPost(videoId: string): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    await deleteDoc(doc(db, 'videos', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleVideoLike(
  videoId: string,
  userId: string,
  hasLiked: boolean
): Promise<boolean> {
  const likeRef = doc(db, 'videos', videoId, 'likes', userId);
  const videoRef = doc(db, 'videos', videoId);
  const path = `videos/${videoId}/likes/${userId}`;

  try {
    let currentlyLiked = hasLiked;
    try {
      const snap = await getDoc(likeRef);
      currentlyLiked = snap.exists();
    } catch {
      currentlyLiked = hasLiked;
    }

    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(videoRef, {
        likesCount: increment(-1),
      });
    } else {
      batch.set(likeRef, {
        userId,
        createdAt: serverTimestamp(),
      });
      batch.update(videoRef, {
        likesCount: increment(1),
      });
    }
    await batch.commit();
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkUserVideoLikesBatch(
  videoIds: string[],
  userId: string
): Promise<Record<string, boolean>> {
  const entries = await Promise.all(
    videoIds.map(async (vid) => {
      try {
        const snap = await getDoc(doc(db, 'videos', vid, 'likes', userId));
        return [vid, snap.exists()] as const;
      } catch {
        return [vid, false] as const;
      }
    })
  );
  return Object.fromEntries(entries);
}

export async function incrementVideoShareCount(videoId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      sharesCount: increment(1),
    });
  } catch {
    // Non-fatal
  }
}

export async function addVideoComment(
  videoId: string,
  user: User,
  displayName: string,
  authorPhoto: string,
  bodyRaw: string,
  options?: {
    parentCommentId?: string;
    replyToAuthorName?: string;
    postContext?: {
      authorId: string;
      authorName: string;
      authorPhoto: string;
      autoReplyEnabled?: boolean;
      autoReplyMessage?: string;
      autoReplyTrigger?: 'all' | 'keyword';
      autoReplyKeyword?: string;
    };
  }
): Promise<string> {
  const body = sanitizeTextInput(bodyRaw, 1000);
  if (body.length < 1) {
    throw new Error('Andika maoni kabla ya kutuma.');
  }

  const commentRef = doc(collection(db, 'videos', videoId, 'comments'));
  const videoRef = doc(db, 'videos', videoId);
  const path = `videos/${videoId}/comments/${commentRef.id}`;
  const safeAuthorName =
    sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const safePhoto = sanitizeTextInput(authorPhoto || user.photoURL || '', 500);
  const parentCommentId = sanitizeTextInput(options?.parentCommentId || '', 128);
  const replyToAuthorName = sanitizeTextInput(options?.replyToAuthorName || '', 80);

  // Check if creator Auto-Reply should trigger automatically
  const ctx = options?.postContext;
  const autoMsg = sanitizeTextInput(ctx?.autoReplyMessage || '', 300);
  const keywordClean = (ctx?.autoReplyKeyword || '').trim().toLowerCase();
  const keywordMatch =
    ctx?.autoReplyTrigger !== 'keyword' ||
    !keywordClean ||
    body.toLowerCase().includes(keywordClean);
  const shouldAutoReply = Boolean(
    ctx &&
      ctx.authorId &&
      ctx.authorId !== user.uid &&
      ctx.autoReplyEnabled === true &&
      autoMsg.length >= 1 &&
      keywordMatch
  );

  try {
    const batch = writeBatch(db);
    batch.set(commentRef, {
      videoId,
      authorId: user.uid,
      authorName: safeAuthorName,
      authorPhoto: safePhoto,
      body,
      parentCommentId,
      replyToAuthorName,
      isAutoReply: false,
      isDeleted: false,
      createdAt: serverTimestamp(),
    });

    if (shouldAutoReply && ctx) {
      const autoReplyRef = doc(collection(db, 'videos', videoId, 'comments'));
      batch.set(autoReplyRef, {
        videoId,
        authorId: ctx.authorId,
        authorName: sanitizeTextInput(ctx.authorName || 'Mwandishi', 80) || 'Mwandishi',
        authorPhoto: sanitizeTextInput(ctx.authorPhoto || '', 500),
        body: autoMsg,
        parentCommentId: commentRef.id,
        replyToAuthorName: safeAuthorName,
        isAutoReply: true,
        isDeleted: false,
        createdAt: serverTimestamp(),
      });
    }

    batch.update(videoRef, {
      commentsCount: increment(shouldAutoReply ? 2 : 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return commentRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteVideoComment(videoId: string, commentId: string): Promise<void> {
  const commentRef = doc(db, 'videos', videoId, 'comments', commentId);
  const videoRef = doc(db, 'videos', videoId);
  const path = `videos/${videoId}/comments/${commentId}`;

  try {
    const batch = writeBatch(db);
    batch.update(commentRef, {
      isDeleted: true,
    });
    batch.update(videoRef, {
      commentsCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface ResolvedSiteNavSettings {
  ownerAllowedModules: AppModuleId[];
  hideVideoTabForUsers: boolean;
  hideMpollTabForUsers: boolean;
  hideGoogleSignInForUsers: boolean;
}

const SITE_NAV_PERSISTENT_CACHE_KEY = 'malosha_site_nav_cache_v2';

function normalizeSiteNavSettingsData(
  data?: Record<string, unknown> | null
): ResolvedSiteNavSettings {
  const hasExplicitOwnerList = Array.isArray(data?.ownerAllowedModules);
  const parsedAllowed = hasExplicitOwnerList
    ? sanitizeEnabledModules(data?.ownerAllowedModules)
    : null;
  const legacyHideVideo = Boolean(data?.hideVideoTabForUsers);
  const ownerAllowedModules = hasExplicitOwnerList
    ? parsedAllowed && parsedAllowed.length > 0
      ? parsedAllowed
      : (['kijiweni'] as AppModuleId[])
    : legacyHideVideo
      ? DEFAULT_OWNER_ALLOWED_MODULES.filter((id) => id !== 'video')
      : [...DEFAULT_OWNER_ALLOWED_MODULES];

  return {
    ownerAllowedModules,
    hideVideoTabForUsers: !ownerAllowedModules.includes('video'),
    hideMpollTabForUsers: Boolean(data?.hideMpollTabForUsers),
    hideGoogleSignInForUsers: Boolean(data?.hideGoogleSignInForUsers),
  };
}

export function readCachedSiteNavSettings(): {
  settings: ResolvedSiteNavSettings;
  hasCached: boolean;
} {
  const def = normalizeSiteNavSettingsData(null);
  if (typeof window === 'undefined') {
    return { settings: def, hasCached: false };
  }
  try {
    const raw = window.localStorage.getItem(SITE_NAV_PERSISTENT_CACHE_KEY);
    if (!raw) return { settings: def, hasCached: false };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      settings: normalizeSiteNavSettingsData(parsed),
      hasCached: true,
    };
  } catch {
    return { settings: def, hasCached: false };
  }
}

export function writeCachedSiteNavSettings(settings: ResolvedSiteNavSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SITE_NAV_PERSISTENT_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function subscribeSiteNavSettings(
  onUpdate: (settings: ResolvedSiteNavSettings) => void
): () => void {
  const cacheKey = 'site_settings/navigation';
  const cachedInfo = readCachedSiteNavSettings();
  if (cachedInfo.hasCached) {
    onUpdate(cachedInfo.settings);
  }
  if (isFirestoreQuotaCooldownActive()) {
    if (!cachedInfo.hasCached) {
      onUpdate(cachedInfo.settings);
    }
    return () => {};
  }

  let settled = cachedInfo.hasCached;
  const fallbackTimer =
    typeof window !== 'undefined' && !settled
      ? window.setTimeout(() => {
          if (!settled) {
            settled = true;
            onUpdate(cachedInfo.settings);
          }
        }, 1600)
      : null;

  const unsub = onSnapshot(
    doc(db, 'site_settings', 'navigation'),
    (snap) => {
      if (fallbackTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimer);
      }
      settled = true;
      const val = snap.exists()
        ? normalizeSiteNavSettingsData(snap.data() as Record<string, unknown>)
        : normalizeSiteNavSettingsData(null);
      writeCachedSiteNavSettings(val);
      writeCachedSettingEntry(cacheKey, val);
      onUpdate(val);
    },
    (err) => {
      if (fallbackTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(fallbackTimer);
      }
      if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
      if (!settled) {
        settled = true;
        onUpdate(cachedInfo.settings);
      }
    }
  );

  return () => {
    if (fallbackTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(fallbackTimer);
    }
    unsub();
  };
}

export async function updateSiteNavSettings(
  ownerUid: string,
  settings: {
    ownerAllowedModules?: AppModuleId[];
    hideVideoTabForUsers?: boolean;
    hideMpollTabForUsers?: boolean;
    hideGoogleSignInForUsers?: boolean;
  }
): Promise<void> {
  const path = 'site_settings/navigation';
  try {
    const current = readCachedSiteNavSettings().settings;
    let nextAllowed = [...current.ownerAllowedModules];
    let nextHideVideo = current.hideVideoTabForUsers;

    if (settings.ownerAllowedModules !== undefined) {
      const cleaned = sanitizeEnabledModules(settings.ownerAllowedModules);
      nextAllowed = cleaned && cleaned.length > 0 ? cleaned : ['kijiweni'];
      nextHideVideo = !nextAllowed.includes('video');
    } else if (settings.hideVideoTabForUsers !== undefined) {
      nextHideVideo = Boolean(settings.hideVideoTabForUsers);
      if (nextHideVideo) {
        const filtered = nextAllowed.filter((id) => id !== 'video');
        nextAllowed = filtered.length > 0 ? filtered : ['kijiweni'];
      } else if (!nextAllowed.includes('video')) {
        nextAllowed = [...nextAllowed, 'video'];
      }
    }

    const nextHideMpoll =
      settings.hideMpollTabForUsers !== undefined
        ? Boolean(settings.hideMpollTabForUsers)
        : current.hideMpollTabForUsers;
    const nextHideGoogle =
      settings.hideGoogleSignInForUsers !== undefined
        ? Boolean(settings.hideGoogleSignInForUsers)
        : current.hideGoogleSignInForUsers;

    const resolved: ResolvedSiteNavSettings = {
      ownerAllowedModules: nextAllowed,
      hideVideoTabForUsers: nextHideVideo,
      hideMpollTabForUsers: nextHideMpoll,
      hideGoogleSignInForUsers: nextHideGoogle,
    };

    const payload: Record<string, unknown> = {
      ownerAllowedModules: resolved.ownerAllowedModules,
      hideVideoTabForUsers: resolved.hideVideoTabForUsers,
      updatedBy: ownerUid,
      updatedAt: serverTimestamp(),
    };
    if (settings.hideMpollTabForUsers !== undefined) {
      payload.hideMpollTabForUsers = nextHideMpoll;
    }
    if (settings.hideGoogleSignInForUsers !== undefined) {
      payload.hideGoogleSignInForUsers = nextHideGoogle;
    }

    writeCachedSiteNavSettings(resolved);
    writeCachedSettingEntry('site_settings/navigation', resolved);
    await setDoc(doc(db, 'site_settings', 'navigation'), payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateHideVideoTabForUsers(
  ownerUid: string,
  hideVideoTabForUsers: boolean
): Promise<void> {
  await updateSiteNavSettings(ownerUid, {
    hideVideoTabForUsers,
  });
}

export const DEFAULT_NOTIFICATION_SOUND_SETTINGS: NotificationSoundSettings = {
  soundUrl: '',
  soundName: '',
  durationSec: 0,
  updatedBy: '',
  updatedAt: null,
};

export function subscribeNotificationSoundSettings(
  onUpdate: (settings: NotificationSoundSettings) => void
): () => void {
  const cacheKey = 'site_settings/notification_sound';
  const cached = readCachedSettingEntry<NotificationSoundSettings>(cacheKey);
  if (cached) {
    onUpdate(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    onUpdate(DEFAULT_NOTIFICATION_SOUND_SETTINGS);
    return () => {};
  }
  let cancelled = false;
  void getDoc(doc(db, 'site_settings', 'notification_sound'))
    .then((snap) => {
      if (cancelled) return;
      if (!snap.exists()) {
        writeCachedSettingEntry(cacheKey, DEFAULT_NOTIFICATION_SOUND_SETTINGS);
        onUpdate(DEFAULT_NOTIFICATION_SOUND_SETTINGS);
        return;
      }
      const data = snap.data();
      const rawUrl = typeof data?.soundUrl === 'string' ? data.soundUrl.trim() : '';
      const validUrl = rawUrl.startsWith('https://') ? rawUrl.slice(0, 500) : '';
      const val: NotificationSoundSettings = {
        soundUrl: validUrl,
        soundName: typeof data?.soundName === 'string' ? data.soundName.slice(0, 140) : '',
        durationSec: Math.max(0, Number(data?.durationSec || 0)),
        updatedBy: typeof data?.updatedBy === 'string' ? data.updatedBy : '',
        updatedAt: (data?.updatedAt as Timestamp | null) || null,
      };
      writeCachedSettingEntry(cacheKey, val);
      onUpdate(val);
    })
    .catch((err) => {
      if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
      if (!cancelled) onUpdate(DEFAULT_NOTIFICATION_SOUND_SETTINGS);
    });
  return () => {
    cancelled = true;
  };
}

export async function updateNotificationSoundSettings(
  ownerUid: string,
  payload: {
    soundUrl: string;
    soundName: string;
    durationSec?: number;
  }
): Promise<void> {
  const path = 'site_settings/notification_sound';
  const cleanUrl =
    typeof payload.soundUrl === 'string' && payload.soundUrl.trim().startsWith('https://')
      ? payload.soundUrl.trim().slice(0, 500)
      : '';
  const cleanName = cleanUrl ? sanitizeTextInput(payload.soundName || 'Sauti Maalum', 140) : '';
  const cleanDuration = cleanUrl
    ? Math.max(0, Math.min(1200, Math.round(Number(payload.durationSec || 0))))
    : 0;

  try {
    await setDoc(doc(db, 'site_settings', 'notification_sound'), {
      soundUrl: cleanUrl,
      soundName: cleanName,
      durationSec: cleanDuration,
      updatedBy: ownerUid,
      updatedAt: serverTimestamp(),
    });
    clearCachedSettingEntry('site_settings/notification_sound');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const AI_AUTOPILOT_CACHE_KEY = 'malosha_ai_autopilot_cache_v2';

function sanitizeAiAutopilotSettings(data: Record<string, unknown> | undefined): AiAutopilotSettings {
  if (!data) return { ...DEFAULT_AI_AUTOPILOT_SETTINGS };
  const clampInt = (val: unknown, fallback: number, min: number, max: number) => {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  };
  const cleanUidArray = (raw: unknown): string[] =>
    Array.isArray(raw)
      ? Array.from(
          new Set(
            raw
              .map((v) => String(v || '').trim())
              .filter((v) => /^[a-zA-Z0-9_-]{1,128}$/.test(v))
          )
        ).slice(0, 200)
      : [];

  const allowedUids = cleanUidArray(data.allowedUids);
  const blockedUids = cleanUidArray(data.blockedUids);

  const intervalMinutes = clampInt(
    data.intervalMinutes,
    DEFAULT_AI_AUTOPILOT_SETTINGS.intervalMinutes,
    1,
    1440
  );
  const derivedIntervalSeconds =
    data.intervalSeconds !== undefined
      ? clampInt(data.intervalSeconds, DEFAULT_AI_AUTOPILOT_SETTINGS.intervalSeconds ?? 10, 8, 86400)
      : intervalMinutes <= 1
        ? 10
        : intervalMinutes * 60;
  const kijiweniBatchSize = clampInt(
    data.kijiweniBatchSize,
    DEFAULT_AI_AUTOPILOT_SETTINGS.kijiweniBatchSize ?? 15,
    1,
    20
  );

  const cleanDisabledMnewsSourceIds = Array.isArray(data.disabledMnewsSourceIds)
    ? Array.from(
        new Set(
          data.disabledMnewsSourceIds
            .map((v) => String(v || '').trim())
            .filter((v) => /^[a-zA-Z0-9_-]{2,80}$/.test(v))
        )
      ).slice(0, 120)
    : [];

  const cleanCustomMnewsSources = Array.isArray(data.customMnewsSources)
    ? data.customMnewsSources
        .map((entry) => {
          if (!entry || typeof entry !== 'object') return null;
          const obj = entry as Record<string, unknown>;
          const id = String(obj.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
          const name = String(obj.name || '').trim().slice(0, 80);
          const feedUrl = String(obj.feedUrl || '').trim().slice(0, 500);
          const siteUrl = String(obj.siteUrl || feedUrl).trim().slice(0, 500);
          if (!id || !name || !/^https?:\/\//i.test(feedUrl)) return null;
          const regionRaw = String(obj.region || 'international');
          const region =
            regionRaw === 'tanzania' ||
            regionRaw === 'east_africa' ||
            regionRaw === 'africa' ||
            regionRaw === 'international' ||
            regionRaw === 'tech_ai'
              ? regionRaw
              : 'international';
          const continentRaw = String(obj.continent || 'Afrika');
          const continent =
            continentRaw === 'Afrika' ||
            continentRaw === 'Asia' ||
            continentRaw === 'Ulaya' ||
            continentRaw === 'Amerika Kaskazini' ||
            continentRaw === 'Amerika Kusini' ||
            continentRaw === 'Australia & Oceania'
              ? continentRaw
              : 'Afrika';
          const transportRaw = String(obj.transport || 'rss');
          const transport =
            transportRaw === 'rss' ||
            transportRaw === 'atom' ||
            transportRaw === 'wp_json' ||
            transportRaw === 'json_api'
              ? transportRaw
              : 'rss';
          const catRaw = String(obj.defaultCategory || 'world');
          const validCats = new Set([
            'tanzania',
            'magazeti',
            'education_tz',
            'tech',
            'politics',
            'economy',
            'money_psychology',
            'motivation',
            'sports_tz',
            'sports',
            'science',
            'world',
          ]);
          const defaultCategory = (validCats.has(catRaw) ? catRaw : 'world') as NonNullable<
            AiAutopilotSettings['customMnewsSources']
          >[number]['defaultCategory'];
          const language =
            obj.language === 'sw' || obj.language === 'fr' ? obj.language : 'en';
          return {
            id,
            name,
            siteUrl,
            feedUrl,
            region,
            continent,
            country: String(obj.country || continent).trim().slice(0, 60) || continent,
            defaultCategory,
            transport,
            language,
            enabled: obj.enabled !== false,
          } as NonNullable<AiAutopilotSettings['customMnewsSources']>[number];
        })
        .filter((x): x is NonNullable<AiAutopilotSettings['customMnewsSources']>[number] => Boolean(x))
        .slice(0, 80)
    : [];

  return {
    enabled: data.enabled !== undefined ? Boolean(data.enabled) : DEFAULT_AI_AUTOPILOT_SETTINGS.enabled,
    kijiweniEnabled:
      data.kijiweniEnabled !== undefined
        ? Boolean(data.kijiweniEnabled)
        : DEFAULT_AI_AUTOPILOT_SETTINGS.kijiweniEnabled,
    makalaEnabled:
      data.makalaEnabled !== undefined
        ? Boolean(data.makalaEnabled)
        : DEFAULT_AI_AUTOPILOT_SETTINGS.makalaEnabled,
    alwaysSpinningRefresh:
      data.alwaysSpinningRefresh !== undefined
        ? Boolean(data.alwaysSpinningRefresh)
        : true,
    intervalSeconds: derivedIntervalSeconds,
    kijiweniBatchSize,
    intervalMinutes,
    makalaIntervalMinutes: clampInt(
      data.makalaIntervalMinutes,
      DEFAULT_AI_AUTOPILOT_SETTINGS.makalaIntervalMinutes,
      15,
      2880
    ),
    maxKijiweniPerDay: clampInt(
      data.maxKijiweniPerDay,
      DEFAULT_AI_AUTOPILOT_SETTINGS.maxKijiweniPerDay,
      0,
      2000
    ),
    maxMakalaPerDay: clampInt(
      data.maxMakalaPerDay,
      DEFAULT_AI_AUTOPILOT_SETTINGS.maxMakalaPerDay,
      0,
      12
    ),
    allowedUids,
    blockedUids,
    disabledMnewsSourceIds: cleanDisabledMnewsSourceIds,
    customMnewsSources: cleanCustomMnewsSources,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    updatedAt: (data.updatedAt as Timestamp | null) || null,
  };
}

export function readCachedAiAutopilotSettings(): AiAutopilotSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_AI_AUTOPILOT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(AI_AUTOPILOT_CACHE_KEY);
    if (!raw) return { ...DEFAULT_AI_AUTOPILOT_SETTINGS };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return sanitizeAiAutopilotSettings(parsed);
  } catch {
    return { ...DEFAULT_AI_AUTOPILOT_SETTINGS };
  }
}

export function writeCachedAiAutopilotSettings(settings: AiAutopilotSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      AI_AUTOPILOT_CACHE_KEY,
      JSON.stringify({
        enabled: settings.enabled,
        kijiweniEnabled: settings.kijiweniEnabled,
        makalaEnabled: settings.makalaEnabled,
        alwaysSpinningRefresh: settings.alwaysSpinningRefresh !== false,
        intervalSeconds: settings.intervalSeconds ?? 10,
        kijiweniBatchSize: settings.kijiweniBatchSize ?? 15,
        intervalMinutes: settings.intervalMinutes,
        makalaIntervalMinutes: settings.makalaIntervalMinutes,
        maxKijiweniPerDay: settings.maxKijiweniPerDay,
        maxMakalaPerDay: settings.maxMakalaPerDay,
        allowedUids: settings.allowedUids,
        blockedUids: settings.blockedUids,
        disabledMnewsSourceIds: settings.disabledMnewsSourceIds ?? [],
        customMnewsSources: settings.customMnewsSources ?? [],
        updatedBy: settings.updatedBy,
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function subscribeAiAutopilotSettings(
  onUpdate: (settings: AiAutopilotSettings) => void
): () => void {
  const cacheKey = 'site_settings/ai_autopilot';
  const localCached = readCachedAiAutopilotSettings();
  onUpdate(localCached);

  if (isFirestoreQuotaCooldownActive()) {
    return () => {};
  }

  const unsub = onSnapshot(
    doc(db, 'site_settings', 'ai_autopilot'),
    (snap) => {
      const next = snap.exists()
        ? sanitizeAiAutopilotSettings(snap.data())
        : { ...DEFAULT_AI_AUTOPILOT_SETTINGS };
      writeCachedAiAutopilotSettings(next);
      writeCachedSettingEntry(cacheKey, next);
      onUpdate(next);
    },
    (error) => {
      if (isQuotaExceededError(error)) {
        markFirestoreQuotaExceeded(error);
      }
      onUpdate(readCachedAiAutopilotSettings());
    }
  );
  return () => {
    unsub();
  };
}

export async function updateAiAutopilotSettings(
  ownerUid: string,
  next: AiAutopilotSettings
): Promise<AiAutopilotSettings> {
  const path = 'site_settings/ai_autopilot';
  const clean = sanitizeAiAutopilotSettings(next as unknown as Record<string, unknown>);
  const cachedNext: AiAutopilotSettings = { ...clean, updatedBy: ownerUid };
  writeCachedAiAutopilotSettings(cachedNext);
  try {
    await setDoc(doc(db, 'site_settings', 'ai_autopilot'), {
      enabled: clean.enabled,
      kijiweniEnabled: clean.kijiweniEnabled,
      makalaEnabled: clean.makalaEnabled,
      alwaysSpinningRefresh: clean.alwaysSpinningRefresh !== false,
      intervalSeconds: clean.intervalSeconds ?? 10,
      kijiweniBatchSize: clean.kijiweniBatchSize ?? 15,
      intervalMinutes: clean.intervalMinutes,
      makalaIntervalMinutes: clean.makalaIntervalMinutes,
      maxKijiweniPerDay: clean.maxKijiweniPerDay,
      maxMakalaPerDay: clean.maxMakalaPerDay,
      allowedUids: clean.allowedUids,
      blockedUids: clean.blockedUids,
      disabledMnewsSourceIds: clean.disabledMnewsSourceIds ?? [],
      customMnewsSources: clean.customMnewsSources ?? [],
      updatedBy: ownerUid,
      updatedAt: serverTimestamp(),
    });
    writeCachedSettingEntry('site_settings/ai_autopilot', cachedNext);
    return cachedNext;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function checkAiAutopublishLedgerEntry(
  entryId: string
): Promise<'exists' | 'missing' | 'unavailable'> {
  if (isFirestoreQuotaCooldownActive()) return 'unavailable';
  const cleanId = sanitizeTextInput(entryId, 128).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanId) return 'unavailable';
  try {
    const snap = await getDoc(doc(db, 'ai_autopublish_ledger', cleanId));
    return snap.exists() ? 'exists' : 'missing';
  } catch (error) {
    if (isQuotaExceededError(error)) {
      markFirestoreQuotaExceeded(error);
    }
    return 'unavailable';
  }
}

export async function hasAiAutopublishLedgerEntry(entryId: string): Promise<boolean> {
  const status = await checkAiAutopublishLedgerEntry(entryId);
  return status !== 'missing';
}

export async function publishAutopilotTopicAtomic(params: {
  user: User;
  displayName: string;
  input: CreateTopicInput;
  deterministicId?: string;
  articleLedgerId?: string;
  slotLedgerId?: string;
  dayKey?: string;
  sourceUrl?: string;
  suppressErrorLog?: boolean;
  ignoreQuotaCooldown?: boolean;
}): Promise<string> {
  const {
    user,
    displayName,
    input,
    deterministicId,
    suppressErrorLog = false,
    ignoreQuotaCooldown = false,
  } = params;
  if (!ignoreQuotaCooldown && isFirestoreQuotaCooldownActive()) {
    throw new Error('AUTOPUBLISH_QUOTA_COOLDOWN');
  }
  const title = sanitizeTextInput(input.title, 140);
  const body = sanitizeTextInput(input.body, input.category === 'Makala' ? 900000 : 8000);
  const cleanImages = Array.isArray(input.images)
    ? input.images
        .map((url) => sanitizeTextInput(url, 500))
        .filter((url) => url.length >= 10 && url.startsWith('https://'))
        .slice(0, 12)
    : [];
  const rawCover = input.coverImage ? sanitizeTextInput(input.coverImage, 500) : '';
  const coverImage = rawCover || cleanImages[0] || '';
  const tags = input.tags.map((t) => sanitizeTextInput(t, 30)).filter(Boolean).slice(0, 5);
  const board: 'Kijiweni' | 'Makala' = input.category === 'Makala' ? 'Makala' : 'Kijiweni';

  if (board === 'Makala' && (title.length < 5 || body.length < 10)) {
    throw new Error('Makala inahitaji kichwa na maelezo kamili.');
  }
  if (board === 'Kijiweni' && !title && !body) {
    throw new Error('Habari ya Kijiweni inahitaji maelezo.');
  }
  if (
    board === 'Kijiweni' &&
    (!coverImage || !coverImage.startsWith('https://')) &&
    cleanImages.length === 0
  ) {
    throw new Error('Habari ya Kijiweni lazima iwe na picha halali.');
  }

  const senderLabel = sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const cleanRefs = Array.isArray(input.references)
    ? input.references
        .filter((r) => r && typeof r.url === 'string' && r.url.startsWith('http'))
        .map((r) => ({
          label: sanitizeTextInput(r.label || 'Chanzo', 80) || 'Chanzo',
          url: sanitizeTextInput(r.url, 1500),
        }))
        .slice(0, 6)
    : [];

  const topicPayload: Record<string, unknown> = {
    title,
    body,
    category: board,
    tags,
    authorId: user.uid,
    authorName: senderLabel,
    authorPhoto: sanitizeTextInput(user.photoURL || '', 500),
    status: 'open',
    isPinned: false,
    repliesCount: 0,
    upvotesCount: 0,
    sharesCount: 0,
    viewsCount: 0,
    acceptedReplyId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastActivityAt: serverTimestamp(),
  };
  if (coverImage) topicPayload.coverImage = coverImage;
  if (cleanImages.length > 0) topicPayload.images = cleanImages;
  if (input.isAiNews) topicPayload.isAiNews = true;
  if (input.newsCategory) topicPayload.newsCategory = sanitizeTextInput(input.newsCategory, 48);
  if (input.newsSource) topicPayload.newsSource = sanitizeTextInput(input.newsSource, 80);
  if (input.newsAuthor) topicPayload.newsAuthor = sanitizeTextInput(input.newsAuthor, 80);
  if (typeof input.newsPublishedAtMs === 'number' && input.newsPublishedAtMs > 0) {
    topicPayload.newsPublishedAtMs = Math.round(input.newsPublishedAtMs);
  }
  if (input.newsOriginalTitle) {
    topicPayload.newsOriginalTitle = sanitizeTextInput(input.newsOriginalTitle, 140);
  }
  if (input.newsOriginalBody) {
    topicPayload.newsOriginalBody = sanitizeTextInput(input.newsOriginalBody, 5000);
  }
  if (input.aiCycleDayKey) topicPayload.aiCycleDayKey = sanitizeTextInput(input.aiCycleDayKey, 20);
  if (cleanRefs.length > 0) topicPayload.references = cleanRefs;

  let createdTopicId = '';
  const safeDeterministicId =
    typeof deterministicId === 'string' && /^[a-zA-Z0-9_-]{8,110}$/.test(deterministicId)
      ? deterministicId
      : '';
  try {
    if (safeDeterministicId) {
      // Atomic database-level dedupe: prevents duplicates across tabs, devices, or cleared caches
      const topicRef = doc(db, 'topics', safeDeterministicId);
      await runTransaction(db, async (tx) => {
        const existingSnap = await tx.get(topicRef);
        if (existingSnap.exists()) {
          throw new Error('AUTOPUBLISH_ALREADY_EXISTS');
        }
        tx.set(topicRef, topicPayload);
      });
      createdTopicId = safeDeterministicId;
    } else {
      const createdRef = await addDoc(collection(db, 'topics'), topicPayload);
      createdTopicId = createdRef.id;
    }
  } catch (error) {
    if (error instanceof Error && error.message === 'AUTOPUBLISH_ALREADY_EXISTS') {
      throw error;
    }
    if (isQuotaExceededError(error)) {
      markFirestoreQuotaExceeded(error);
      throw new Error('AUTOPUBLISH_QUOTA_COOLDOWN');
    }
    if (!suppressErrorLog) {
      handleFirestoreError(error, OperationType.WRITE, 'topics');
    }
    throw error;
  }

  const tab = board === 'Makala' ? 'makala' : 'kijiweni';
  void dispatchBackgroundPush({
    eventId: `topic:${createdTopicId}`,
    scope: 'broadcast',
    title: `${senderLabel} · ${board}`,
    body: (title || body || 'Habari mpya Kijiweni').slice(0, 180),
    url: `/?mada=${encodeURIComponent(createdTopicId)}`,
    tag: `malosha-topic-${createdTopicId}`,
    topicId: createdTopicId,
    tab,
    ...(coverImage ? { image: coverImage } : {}),
  });

  return createdTopicId;
}

async function requestCloudinaryCleanup(user: User, urls: string[]): Promise<void> {
  if (typeof window === 'undefined' || urls.length === 0) return;
  const host = window.location.hostname.toLowerCase();
  if (host.endsWith('.web.app') || host.endsWith('.firebaseapp.com')) return;
  try {
    const token = await user.getIdToken();
    if (!token) return;
    await fetch('/api/cloudinary/cleanup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ urls: Array.from(new Set(urls)).slice(0, 120) }),
    });
  } catch {
    // Best-effort Cloudinary cleanup; Firestore deletion must still succeed
  }
}

/**
 * Clears ALL expired Kijiweni posts (both member posts and AI Habari za Leo) plus any AI cycle news
 * whose cycle day key or timestamps precede 00:30 AM EAT ("saa sita na nusu usiku") from Firestore & Cloudinary
 * so expired posts are completely deleted and never reappear.
 * Non-AI Makala articles and Fursa listings are never touched.
 */
export async function purgeExpiredAiNewsAtMidnight30(
  topicsInMemory: Topic[],
  user: User | null,
  isAdmin: boolean,
  options?: { forceScan?: boolean; onPurgedIds?: (ids: string[]) => void }
): Promise<number> {
  if (!user || (!isAdmin && !isAiNewsAssistantEmail(user.email))) return 0;
  if (isFirestoreQuotaCooldownActive()) return 0;

  const nowMs = Date.now();
  const currentCycle = getAiNewsCycleDayKey(nowMs);
  const cycleStartMs = getAiNewsCycleStartMs(nowMs);
  const expiredInMemory = topicsInMemory.filter((t) => isTopicExpiredAtMidnight30(t, nowMs));
  const alreadyPurgedCycle = getLastPurgedAiNewsCycle() === currentCycle;
  const shouldScanFirestore = Boolean(options?.forceScan) || !alreadyPurgedCycle || expiredInMemory.length > 0;

  if (!shouldScanFirestore) {
    return 0;
  }

  // Clear local caches from older cycle days at midnight30 rollover
  if (typeof window !== 'undefined' && (!alreadyPurgedCycle || expiredInMemory.length > 0)) {
    try {
      window.localStorage.removeItem('malosha_ai_autonews_cache_v6');
      window.localStorage.removeItem('malosha_ai_autonews_cache_v7');
      window.localStorage.removeItem('malosha_ai_autonews_cache_v8');
      window.localStorage.removeItem('malosha_ai_autonews_cache_v9');
      window.localStorage.removeItem('malosha_ai_posted_titles_v1');
      window.localStorage.removeItem('malosha_ai_local_ledger_v1');
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (
          k &&
          (k.startsWith('malosha_daily_news_pool_v2:') ||
            k.startsWith('malosha_daily_news_pool_v3:') ||
            k.startsWith('malosha_daily_news_pool_v4:')) &&
          !k.endsWith(`:${currentCycle}`)
        ) {
          keysToRemove.push(k);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // ignore storage errors
    }
  }

  const targets = new Map<string, { hasSubcollections: boolean }>();
  const cloudinaryUrls = new Set<string>();
  for (const t of expiredInMemory) {
    targets.set(t.id, {
      hasSubcollections: (t.repliesCount || 0) > 0 || (t.upvotesCount || 0) > 0,
    });
    for (const url of extractCloudinaryUrlsFromTopic(t)) {
      cloudinaryUrls.add(url);
    }
  }

  const isDocDataExpired = (data: Record<string, unknown>): boolean => {
    const board = normalizeBoardCategory(String(data.category || ''));
    const isKijiweniBoard = board === 'Kijiweni';
    const isAiTopic = Boolean(data.isAiNews || data.aiCycleDayKey);
    if (!isKijiweniBoard && !isAiTopic) return false;

    const cycleKey = typeof data.aiCycleDayKey === 'string' ? data.aiCycleDayKey : '';
    if (cycleKey) {
      if (cycleKey < currentCycle) return true;
      if (cycleKey >= currentCycle) return false;
    }

    const createdTs = data.createdAt as Timestamp | null | undefined;
    if (createdTs && typeof createdTs.toMillis === 'function') {
      return createdTs.toMillis() < cycleStartMs;
    }

    const pubMs = Number(data.newsPublishedAtMs || 0);
    if (Number.isFinite(pubMs) && pubMs > 0) {
      return pubMs < cycleStartMs;
    }

    return false;
  };

  let hitPageCap = false;
  try {
    const PAGE_SIZE = 250;
    const MAX_PAGES = 8;
    let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const pageQuery: Query<DocumentData> = lastDoc
        ? query(
            collection(db, 'topics'),
            where('category', '==', 'Kijiweni'),
            startAfter(lastDoc),
            limit(PAGE_SIZE)
          )
        : query(
            collection(db, 'topics'),
            where('category', '==', 'Kijiweni'),
            limit(PAGE_SIZE)
          );
      const snap: QuerySnapshot<DocumentData> = await getDocs(pageQuery);
      for (const docSnap of snap.docs) {
        const data = docSnap.data() as Record<string, unknown>;
        if (isDocDataExpired(data)) {
          targets.set(docSnap.id, {
            hasSubcollections:
              Number(data.repliesCount || 0) > 0 || Number(data.upvotesCount || 0) > 0,
          });
          for (const url of extractCloudinaryUrlsFromTopic({
            coverImage: typeof data.coverImage === 'string' ? data.coverImage : '',
            images: Array.isArray(data.images) ? data.images.map(String) : [],
            body: typeof data.body === 'string' ? data.body : '',
          })) {
            cloudinaryUrls.add(url);
          }
        }
      }
      if (snap.docs.length < PAGE_SIZE) {
        break;
      }
      lastDoc = snap.docs[snap.docs.length - 1];
      if (page === MAX_PAGES - 1) {
        hitPageCap = true;
      }
    }

    // Also inspect any AI-tagged posts outside Kijiweni (single bounded query)
    const aiSnap = await getDocs(
      query(collection(db, 'topics'), where('isAiNews', '==', true), limit(250))
    );
    for (const docSnap of aiSnap.docs) {
      const data = docSnap.data() as Record<string, unknown>;
      if (isDocDataExpired(data)) {
        targets.set(docSnap.id, {
          hasSubcollections:
            Number(data.repliesCount || 0) > 0 || Number(data.upvotesCount || 0) > 0,
        });
        for (const url of extractCloudinaryUrlsFromTopic({
          coverImage: typeof data.coverImage === 'string' ? data.coverImage : '',
          images: Array.isArray(data.images) ? data.images.map(String) : [],
          body: typeof data.body === 'string' ? data.body : '',
        })) {
          cloudinaryUrls.add(url);
        }
      }
    }
  } catch (err) {
    if (isQuotaExceededError(err)) {
      markFirestoreQuotaExceeded(err);
    }
    hitPageCap = true;
  }

  if (targets.size === 0) {
    if (!hitPageCap) {
      markAiNewsCyclePurged(currentCycle);
    }
    return 0;
  }

  if (cloudinaryUrls.size > 0) {
    void requestCloudinaryCleanup(user, Array.from(cloudinaryUrls));
  }

  let deletedCount = 0;
  let hadDeleteError = false;
  const deletedIds: string[] = [];
  const directBatchRefs: Array<{ id: string; ref: ReturnType<typeof doc> }> = [];
  const cascadeIds: string[] = [];

  for (const [topicId, info] of targets.entries()) {
    if (info.hasSubcollections) {
      cascadeIds.push(topicId);
    } else {
      directBatchRefs.push({ id: topicId, ref: doc(db, 'topics', topicId) });
    }
  }

  try {
    if (directBatchRefs.length > 0) {
      await deleteDocRefsInBatches(directBatchRefs.map((d) => d.ref));
      deletedCount += directBatchRefs.length;
      directBatchRefs.forEach((d) => deletedIds.push(d.id));
    }
    for (const id of cascadeIds) {
      try {
        await deleteTopic(id, { isAdmin: true });
        deletedCount += 1;
        deletedIds.push(id);
      } catch (err) {
        hadDeleteError = true;
        if (isQuotaExceededError(err)) {
          markFirestoreQuotaExceeded(err);
          break;
        }
      }
    }
    if (deletedIds.length > 0) {
      options?.onPurgedIds?.(deletedIds);
    }
    if (!hitPageCap && !hadDeleteError) {
      markAiNewsCyclePurged(currentCycle);
    }
  } catch (err) {
    if (isQuotaExceededError(err)) {
      markFirestoreQuotaExceeded(err);
    }
  }

  return deletedCount;
}

export function subscribeHeaderThemeSettings(
  onUpdate: (settings: HeaderThemeSettings) => void
): () => void {
  const cacheKey = 'site_settings/header_theme';
  const cached = readCachedSettingEntry<HeaderThemeSettings>(cacheKey);
  if (cached) {
    onUpdate(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    onUpdate({ ...DEFAULT_HEADER_THEME_SETTINGS });
    return () => {};
  }
  let cancelled = false;
  void getDoc(doc(db, 'site_settings', 'header_theme'))
    .then((snap) => {
      if (cancelled) return;
      const val = snap.exists()
        ? sanitizeHeaderThemeSettings(snap.data())
        : { ...DEFAULT_HEADER_THEME_SETTINGS };
      writeCachedSettingEntry(cacheKey, val);
      onUpdate(val);
    })
    .catch((err) => {
      if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
      if (!cancelled) onUpdate({ ...DEFAULT_HEADER_THEME_SETTINGS });
    });
  return () => {
    cancelled = true;
  };
}

export async function saveHeaderThemeSettings(
  ownerUid: string,
  settings: HeaderThemeSettings
): Promise<HeaderThemeSettings> {
  const path = 'site_settings/header_theme';
  const clean = sanitizeHeaderThemeSettings(settings);
  const payload = {
    enabled: clean.enabled,
    presetId: clean.presetId,
    occasion: clean.occasion,
    occasionBadgeText: clean.occasionBadgeText,
    topKickerText: clean.topKickerText,
    welcomePrefixSw: clean.welcomePrefixSw,
    welcomePrefixEn: clean.welcomePrefixEn,
    taglineText: clean.taglineText,
    layoutStyle: clean.layoutStyle,
    surfaceStyle: clean.surfaceStyle,
    fontStyle: clean.fontStyle,
    accentStyle: clean.accentStyle,
    topStripBgFrom: clean.topStripBgFrom,
    topStripBgVia: clean.topStripBgVia,
    topStripBgTo: clean.topStripBgTo,
    mainBgFrom: clean.mainBgFrom,
    mainBgVia: clean.mainBgVia,
    mainBgTo: clean.mainBgTo,
    bottomStripBg: clean.bottomStripBg,
    kickerColor: clean.kickerColor,
    textColor: clean.textColor,
    accentColor: clean.accentColor,
    borderColor: clean.borderColor,
    backgroundImageUrl: clean.backgroundImageUrl,
    backgroundImageOpacity: clean.backgroundImageOpacity,
    backgroundScrimOpacity: clean.backgroundScrimOpacity,
    backgroundImageBlur: clean.backgroundImageBlur,
    backgroundImagePosition: clean.backgroundImagePosition,
    animationEffect: clean.animationEffect,
    animationSpeed: clean.animationSpeed,
    animationIntensity: clean.animationIntensity,
    peopleScene: clean.peopleScene,
    showDateStrip: clean.showDateStrip,
    brandMarkGlow: clean.brandMarkGlow,
    wordmarkDoodleStyle: clean.wordmarkDoodleStyle,
    wordmarkCustomText: clean.wordmarkCustomText,
    wordmarkAnimation: clean.wordmarkAnimation,
    letterColors: clean.letterColors,
    letterDecor: clean.letterDecor,
    customDoodleLogoUrl: clean.customDoodleLogoUrl,
    doodleStoryTitle: clean.doodleStoryTitle,
    doodleStoryBody: clean.doodleStoryBody,
    marqueeEnabled: clean.marqueeEnabled,
    marqueeText: clean.marqueeText,
    stickers: clean.stickers,
    updatedBy: ownerUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'site_settings', 'header_theme'), payload);
    const saved = { ...clean, updatedBy: ownerUid };
    writeCachedSettingEntry('site_settings/header_theme', saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function resetHeaderThemeSettings(ownerUid: string): Promise<HeaderThemeSettings> {
  return saveHeaderThemeSettings(ownerUid, { ...DEFAULT_HEADER_THEME_SETTINGS });
}

export const DEFAULT_PLATFORM_LOCK_SETTINGS: PlatformLockSettings = {
  isLocked: false,
  reason: '',
  lockedByUid: '',
  lockedByEmail: '',
  lockedByName: '',
  lockedAt: null,
  unlockedAt: null,
  updatedAt: null,
};

async function sha256HexClient(input: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return input;
}

function generatePlatformUnlockToken(): string {
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(24);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2).padEnd(16, '0')}`;
}

export function subscribePlatformLockSettings(
  onUpdate: (settings: PlatformLockSettings) => void
): () => void {
  const cacheKey = 'site_settings/platform_lock';
  const cached = readCachedSettingEntry<PlatformLockSettings>(cacheKey);
  if (cached) {
    onUpdate(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    onUpdate(DEFAULT_PLATFORM_LOCK_SETTINGS);
    return () => {};
  }
  let cancelled = false;
  void getDoc(doc(db, 'site_settings', 'platform_lock'))
    .then((snap) => {
      if (cancelled) return;
      if (!snap.exists()) {
        writeCachedSettingEntry(cacheKey, DEFAULT_PLATFORM_LOCK_SETTINGS);
        onUpdate(DEFAULT_PLATFORM_LOCK_SETTINGS);
        return;
      }
      const data = snap.data();
      const val: PlatformLockSettings = {
        isLocked: Boolean(data?.isLocked),
        reason: typeof data?.reason === 'string' ? data.reason : '',
        lockedByUid: typeof data?.lockedByUid === 'string' ? data.lockedByUid : '',
        lockedByEmail: typeof data?.lockedByEmail === 'string' ? data.lockedByEmail : '',
        lockedByName: typeof data?.lockedByName === 'string' ? data.lockedByName : '',
        lockedAt: (data?.lockedAt as Timestamp | null) || null,
        unlockedAt: (data?.unlockedAt as Timestamp | null) || null,
        updatedAt: (data?.updatedAt as Timestamp | null) || null,
      };
      writeCachedSettingEntry(cacheKey, val);
      onUpdate(val);
    })
    .catch((err) => {
      if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
      if (!cancelled) onUpdate(DEFAULT_PLATFORM_LOCK_SETTINGS);
    });
  return () => {
    cancelled = true;
  };
}

export async function lockEntirePlatform(
  user: User,
  reason: string
): Promise<PlatformLockEmailResult> {
  const cleanReason = sanitizeTextInput(reason, 1000).trim();
  if (!cleanReason) {
    throw new Error('Tafadhali andika sababu ya kufunga jukwaa lote.');
  }
  if ((user.email || '').toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Mmiliki wa mfumo pekee ndiye anayeweza kufunga jukwaa lote.');
  }

  const unlockToken = generatePlatformUnlockToken();
  const unlockTokenHash = await sha256HexClient(unlockToken);

  try {
    await setDoc(doc(db, 'site_settings', 'platform_lock_secret'), {
      unlockTokenHash,
      updatedBy: user.uid,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'site_settings', 'platform_lock'), {
      isLocked: true,
      reason: cleanReason,
      lockedByUid: user.uid,
      lockedByEmail: user.email || ADMIN_EMAIL,
      lockedByName: user.displayName || 'Mmiliki wa Mfumo',
      lockedAt: serverTimestamp(),
      unlockedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'site_settings/platform_lock');
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const fallbackUnlockUrl = `${origin}/?unlock_platform=${encodeURIComponent(unlockToken)}`;
  const subject = 'Malosha Forums: Jukwaa Limefungwa — Kiungo cha Kufungua';
  const bodyText = [
    'Habari Mmiliki wa Malosha Forums,',
    '',
    'Jukwaa lote la Malosha Forums limefungwa.',
    `Sababu: ${cleanReason}`,
    '',
    'Bofya kiungo hiki kufungua jukwaa liendelee kufanya kazi:',
    fallbackUnlockUrl,
  ].join('\n');
  const fallbackMailtoUrl = `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(bodyText)}`;

  try {
    const idToken = await user.getIdToken();
    const res = await fetch('/api/platform-lock-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        reason: cleanReason,
        unlockToken,
        origin,
      }),
    });
    if (!res.ok) {
      return {
        ok: false,
        sent: false,
        configured: false,
        recipient: ADMIN_EMAIL,
        mailtoUrl: fallbackMailtoUrl,
        unlockUrl: fallbackUnlockUrl,
        errorDetail: `HTTP ${res.status}`,
      };
    }
    const payload = (await res.json()) as PlatformLockEmailResult;
    return payload;
  } catch (err) {
    return {
      ok: false,
      sent: false,
      configured: false,
      recipient: ADMIN_EMAIL,
      mailtoUrl: fallbackMailtoUrl,
      unlockUrl: fallbackUnlockUrl,
      errorDetail: err instanceof Error ? err.message : 'Network error',
    };
  }
}

export async function unlockEntirePlatform(
  user: User,
  urlToken?: string
): Promise<{ unlocked: boolean; tokenVerified: boolean }> {
  if ((user.email || '').toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
    throw new Error('Mmiliki wa mfumo pekee ndiye anayeweza kufungua jukwaa.');
  }

  let tokenVerified = true;
  if (urlToken && urlToken.trim()) {
    try {
      const secretSnap = await getDoc(doc(db, 'site_settings', 'platform_lock_secret'));
      if (secretSnap.exists()) {
        const expectedHash = String(secretSnap.data()?.unlockTokenHash || '');
        if (expectedHash) {
          const actualHash = await sha256HexClient(urlToken.trim());
          tokenVerified = actualHash === expectedHash;
        }
      }
    } catch {
      tokenVerified = true;
    }
  }

  try {
    await setDoc(
      doc(db, 'site_settings', 'platform_lock'),
      {
        isLocked: false,
        reason: '',
        unlockedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await setDoc(
      doc(db, 'site_settings', 'platform_lock_secret'),
      {
        unlockTokenHash: '',
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'site_settings/platform_lock');
  }

  return { unlocked: true, tokenVerified };
}

const PLATFORM_USERS_COUNT_CACHE_KEY = 'malosha_platform_users_count_cache_v1';
const PLATFORM_USERS_COUNT_TTL_MS = 6 * 60 * 60 * 1000;

export async function fetchPlatformUsersCount(isAdmin: boolean): Promise<number> {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(PLATFORM_USERS_COUNT_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { count: number; ts: number };
        if (
          parsed &&
          typeof parsed.count === 'number' &&
          parsed.count > 0 &&
          typeof parsed.ts === 'number' &&
          Date.now() - parsed.ts < PLATFORM_USERS_COUNT_TTL_MS
        ) {
          return parsed.count;
        }
      }
    } catch {
      // ignore storage read errors
    }
  }

  const saveCountCache = (val: number) => {
    if (typeof window !== 'undefined' && val > 0) {
      try {
        window.localStorage.setItem(
          PLATFORM_USERS_COUNT_CACHE_KEY,
          JSON.stringify({ count: val, ts: Date.now() })
        );
      } catch {
        // ignore storage quota
      }
    }
  };

  if (isAdmin && auth.currentUser) {
    try {
      const agg = await getCountFromServer(collection(db, 'users'));
      const total = Math.max(0, Number(agg.data().count || 0));
      setDoc(doc(db, 'site_settings', 'community_stats'), {
        totalUsersCount: total,
        updatedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      saveCountCache(total);
      return total;
    } catch {
      // Fall through to aggregate/stats fallback
    }
  }

  let statsCount = 0;
  let dirCount = 0;

  try {
    const statsSnap = await getDoc(doc(db, 'site_settings', 'community_stats'));
    if (statsSnap.exists()) {
      const raw = Number(statsSnap.data()?.totalUsersCount || 0);
      if (Number.isFinite(raw) && raw > 0) {
        statsCount = Math.round(raw);
      }
    }
  } catch {
    // Non-fatal stats read fallback
  }

  if (statsCount <= 0 && auth.currentUser) {
    try {
      const dirAgg = await getCountFromServer(
        query(collection(db, 'member_directory'), where('isActive', '==', true))
      );
      const rawDir = Number(dirAgg.data().count || 0);
      if (Number.isFinite(rawDir) && rawDir > 0) {
        dirCount = Math.round(rawDir);
      }
    } catch {
      // Non-fatal directory count fallback
    }
  }

  const resolved = Math.max(statsCount, dirCount);
  saveCountCache(resolved);
  return resolved;
}

export async function fetchOwnerCustomIdCard(
  cardId = 'primary'
): Promise<OwnerCustomIdCardData | null> {
  const path = `owner_id_cards/${cardId}`;
  try {
    const snap = await getDoc(doc(db, 'owner_id_cards', cardId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      cardId: String(d.cardId || cardId),
      ownerUid: String(d.ownerUid || ''),
      headerTopLeftSw: String(d.headerTopLeftSw || ''),
      headerTopLeftEn: String(d.headerTopLeftEn || ''),
      headerTopRightSw: String(d.headerTopRightSw || ''),
      headerTopRightEn: String(d.headerTopRightEn || ''),
      idNumberLabel: String(d.idNumberLabel || ''),
      idNumber: String(d.idNumber || ''),
      surnameLabel: String(d.surnameLabel || ''),
      surname: String(d.surname || ''),
      givenNamesLabel: String(d.givenNamesLabel || ''),
      givenNames: String(d.givenNames || ''),
      dobLabel: String(d.dobLabel || ''),
      dateOfBirth: String(d.dateOfBirth || ''),
      sexLabel: String(d.sexLabel || ''),
      sex: String(d.sex || ''),
      nationalityLabel: String(d.nationalityLabel || ''),
      nationality: String(d.nationality || ''),
      signatureLabel: String(d.signatureLabel || ''),
      signatureText: String(d.signatureText || ''),
      signaturePath: String(d.signaturePath || ''),
      portraitUrl: String(d.portraitUrl || ''),
      hologramPhotoUrl: String(d.hologramPhotoUrl || ''),
      showSpecimenStamp: Boolean(d.showSpecimenStamp),
      specimenText: String(d.specimenText || ''),
      showRightEmblem: Boolean(d.showRightEmblem),
      createdAt: d.createdAt || null,
      updatedAt: d.updatedAt || null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveOwnerCustomIdCard(
  ownerUid: string,
  payload: Omit<OwnerCustomIdCardData, 'cardId' | 'ownerUid' | 'createdAt' | 'updatedAt'>,
  cardId = 'primary'
): Promise<void> {
  const path = `owner_id_cards/${cardId}`;
  const docRef = doc(db, 'owner_id_cards', cardId);

  const cleanPayload = {
    headerTopLeftSw: sanitizeTextInput(payload.headerTopLeftSw, 100),
    headerTopLeftEn: sanitizeTextInput(payload.headerTopLeftEn, 100),
    headerTopRightSw: sanitizeTextInput(payload.headerTopRightSw, 100),
    headerTopRightEn: sanitizeTextInput(payload.headerTopRightEn, 100),
    idNumberLabel: sanitizeTextInput(payload.idNumberLabel, 80),
    idNumber: sanitizeTextInput(payload.idNumber, 60),
    surnameLabel: sanitizeTextInput(payload.surnameLabel, 80),
    surname: sanitizeTextInput(payload.surname, 80),
    givenNamesLabel: sanitizeTextInput(payload.givenNamesLabel, 80),
    givenNames: sanitizeTextInput(payload.givenNames, 120),
    dobLabel: sanitizeTextInput(payload.dobLabel, 80),
    dateOfBirth: sanitizeTextInput(payload.dateOfBirth, 60),
    sexLabel: sanitizeTextInput(payload.sexLabel, 80),
    sex: sanitizeTextInput(payload.sex, 30),
    nationalityLabel: sanitizeTextInput(payload.nationalityLabel, 80),
    nationality: sanitizeTextInput(payload.nationality, 80),
    signatureLabel: sanitizeTextInput(payload.signatureLabel, 80),
    signatureText: sanitizeTextInput(payload.signatureText, 80),
    signaturePath: String(payload.signaturePath || '').slice(0, 4000),
    portraitUrl: sanitizeTextInput(payload.portraitUrl, 500),
    hologramPhotoUrl: sanitizeTextInput(payload.hologramPhotoUrl, 500),
    showSpecimenStamp: Boolean(payload.showSpecimenStamp),
    specimenText: sanitizeTextInput(payload.specimenText, 40),
    showRightEmblem: Boolean(payload.showRightEmblem),
  };

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        cardId,
        ownerUid,
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function sanitizeCourseResultsList(raw: unknown): CertificateCourseResult[] {
  if (!Array.isArray(raw)) return [];
  const results: CertificateCourseResult[] = [];
  for (let i = 0; i < Math.min(raw.length, 24); i++) {
    const item = raw[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const courseName = sanitizeTextInput(String(item.courseName || ''), 160);
    const grade = sanitizeTextInput(String(item.grade || ''), 24);
    const remark = sanitizeTextInput(String(item.remark || ''), 40);
    if (!courseName) continue;
    const id =
      sanitizeTextInput(String(item.id || `course_${i + 1}`), 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
      `course_${i + 1}`;
    results.push({
      id,
      courseName,
      grade: grade || 'C',
      remark,
    });
  }
  return results;
}

function hydrateCertificateDoc(id: string, d: Record<string, unknown>): TrainingCertificateData {
  return {
    certId: String(d.certId || id),
    serialNumber: String(d.serialNumber || id),
    issuerUid: String(d.issuerUid || ''),
    certificateFormat:
      d.certificateFormat === 'academic_transcript'
        ? 'academic_transcript'
        : d.certificateFormat === 'executive_diploma'
          ? 'executive_diploma'
          : Array.isArray(d.courseResults) && d.courseResults.length > 0
            ? 'academic_transcript'
            : 'executive_diploma',
    orientation: d.orientation === 'portrait' ? 'portrait' : 'landscape',
    theme:
      d.theme === 'bronze_gold' ||
      d.theme === 'emerald_gold' ||
      d.theme === 'burgundy_gold'
        ? d.theme
        : 'navy_gold',
    institutionName: String(d.institutionName || ''),
    institutionSubtitle: String(d.institutionSubtitle || ''),
    institutionLogoUrl: String(d.institutionLogoUrl || ''),
    kickerText: String(d.kickerText || ''),
    certificateTitle: String(d.certificateTitle || ''),
    certificateSubtitle: String(d.certificateSubtitle || ''),
    introLine: String(d.introLine || ''),
    recipientUid: String(d.recipientUid || ''),
    recipientName: String(d.recipientName || ''),
    recipientPhotoUrl: String(d.recipientPhotoUrl || ''),
    indexNumber: String(d.indexNumber || ''),
    completionLine: String(d.completionLine || ''),
    courseTitle: String(d.courseTitle || ''),
    courseDetails: String(d.courseDetails || ''),
    durationText: String(d.durationText || ''),
    gpaText: String(d.gpaText || ''),
    gradeText: String(d.gradeText || ''),
    courseResults: sanitizeCourseResultsList(d.courseResults),
    issueDateText: String(d.issueDateText || ''),
    issueLocation: String(d.issueLocation || ''),
    signatory1Name: String(d.signatory1Name || ''),
    signatory1Title: String(d.signatory1Title || ''),
    signatory1SigText: String(d.signatory1SigText || ''),
    signatory1SigPath: String(d.signatory1SigPath || ''),
    showSignatory2: Boolean(d.showSignatory2),
    signatory2Name: String(d.signatory2Name || ''),
    signatory2Title: String(d.signatory2Title || ''),
    signatory2SigText: String(d.signatory2SigText || ''),
    signatory2SigPath: String(d.signatory2SigPath || ''),
    sealText: String(d.sealText || ''),
    watermarkText: String(d.watermarkText || ''),
    hasCarryOverResit: Boolean(d.hasCarryOverResit),
    isReleasedToStudent: Boolean(d.isReleasedToStudent),
    releasedAt: (d.releasedAt as Timestamp | null) || null,
    createdAt: (d.createdAt as Timestamp | null) || null,
    updatedAt: (d.updatedAt as Timestamp | null) || null,
  };
}

export async function listTrainingCertificates(): Promise<TrainingCertificateData[]> {
  if (!auth.currentUser) return [];
  const path = 'training_certificates';
  try {
    const snap = await getDocs(collection(db, 'training_certificates'));
    const list: TrainingCertificateData[] = snap.docs.map((docSnap) =>
      hydrateCertificateDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    return list.sort((a, b) => {
      const aMs = a.updatedAt ? a.updatedAt.toMillis() : 0;
      const bMs = b.updatedAt ? b.updatedAt.toMillis() : 0;
      return bMs - aMs;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listMyIssuedCertificates(
  recipientUid: string
): Promise<TrainingCertificateData[]> {
  if (!auth.currentUser || !recipientUid) return [];
  try {
    const q = query(
      collection(db, 'training_certificates'),
      where('recipientUid', '==', recipientUid),
      where('isReleasedToStudent', '==', true)
    );
    const snap = await getDocs(q);
    const list: TrainingCertificateData[] = snap.docs.map((docSnap) =>
      hydrateCertificateDoc(docSnap.id, docSnap.data() as Record<string, unknown>)
    );
    return list.sort((a, b) => {
      const aMs = a.updatedAt ? a.updatedAt.toMillis() : 0;
      const bMs = b.updatedAt ? b.updatedAt.toMillis() : 0;
      return bMs - aMs;
    });
  } catch {
    return [];
  }
}

export async function saveTrainingCertificate(
  issuerUid: string,
  payload: Omit<TrainingCertificateData, 'issuerUid' | 'createdAt' | 'updatedAt'>
): Promise<TrainingCertificateData> {
  const safeCertId = payload.certId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!safeCertId) {
    throw new Error('Namba ya utambulisho wa cheti si sahihi.');
  }
  const cleanRecipient = sanitizeTextInput(payload.recipientName, 120);
  const cleanCourse = sanitizeTextInput(payload.courseTitle, 180);
  if (!cleanRecipient) {
    throw new Error('Weka jina kamili la mshiriki / mhitimu.');
  }
  if (!cleanCourse) {
    throw new Error('Weka jina la mafunzo au kozi.');
  }

  const path = `training_certificates/${safeCertId}`;
  const docRef = doc(db, 'training_certificates', safeCertId);
  const isReleasedToStudent = Boolean(payload.isReleasedToStudent);

  const cleanFields = {
    serialNumber: sanitizeTextInput(payload.serialNumber || safeCertId, 64) || safeCertId,
    certificateFormat:
      payload.certificateFormat === 'academic_transcript'
        ? ('academic_transcript' as const)
        : ('executive_diploma' as const),
    orientation: payload.orientation === 'portrait' ? ('portrait' as const) : ('landscape' as const),
    theme:
      payload.theme === 'bronze_gold' ||
      payload.theme === 'emerald_gold' ||
      payload.theme === 'burgundy_gold'
        ? payload.theme
        : ('navy_gold' as const),
    institutionName: sanitizeTextInput(payload.institutionName, 140),
    institutionSubtitle: sanitizeTextInput(payload.institutionSubtitle, 180),
    institutionLogoUrl: sanitizeTextInput(payload.institutionLogoUrl, 500),
    kickerText: sanitizeTextInput(payload.kickerText, 120),
    certificateTitle: sanitizeTextInput(payload.certificateTitle, 120),
    certificateSubtitle: sanitizeTextInput(payload.certificateSubtitle, 140),
    introLine: sanitizeTextInput(payload.introLine, 140),
    recipientUid: sanitizeTextInput(payload.recipientUid, 128),
    recipientName: cleanRecipient,
    recipientPhotoUrl: sanitizeTextInput(payload.recipientPhotoUrl || '', 500),
    indexNumber: sanitizeTextInput(payload.indexNumber || '', 64),
    completionLine: sanitizeTextInput(payload.completionLine, 180),
    courseTitle: cleanCourse,
    courseDetails: sanitizeTextInput(payload.courseDetails, 500),
    durationText: sanitizeTextInput(payload.durationText, 80),
    gpaText: sanitizeTextInput(payload.gpaText || '', 40),
    gradeText: sanitizeTextInput(payload.gradeText, 80),
    courseResults: sanitizeCourseResultsList(payload.courseResults),
    issueDateText: sanitizeTextInput(payload.issueDateText, 80),
    issueLocation: sanitizeTextInput(payload.issueLocation, 100),
    signatory1Name: sanitizeTextInput(payload.signatory1Name, 100),
    signatory1Title: sanitizeTextInput(payload.signatory1Title, 100),
    signatory1SigText: sanitizeTextInput(payload.signatory1SigText, 80),
    signatory1SigPath: String(payload.signatory1SigPath || '').slice(0, 4000),
    showSignatory2: Boolean(payload.showSignatory2),
    signatory2Name: sanitizeTextInput(payload.signatory2Name, 100),
    signatory2Title: sanitizeTextInput(payload.signatory2Title, 100),
    signatory2SigText: sanitizeTextInput(payload.signatory2SigText, 80),
    signatory2SigPath: String(payload.signatory2SigPath || '').slice(0, 4000),
    sealText: sanitizeTextInput(payload.sealText, 80),
    watermarkText: sanitizeTextInput(payload.watermarkText, 100),
    hasCarryOverResit: Boolean(payload.hasCarryOverResit),
    isReleasedToStudent,
  };

  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        ...cleanFields,
        releasedAt: isReleasedToStudent ? serverTimestamp() : null,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        certId: safeCertId,
        issuerUid,
        ...cleanFields,
        releasedAt: isReleasedToStudent ? serverTimestamp() : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      certId: safeCertId,
      issuerUid,
      ...cleanFields,
      releasedAt: isReleasedToStudent ? Timestamp.now() : null,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setCertificateReleaseStatus(
  certId: string,
  release: boolean
): Promise<void> {
  const path = `training_certificates/${certId}`;
  try {
    await updateDoc(doc(db, 'training_certificates', certId), {
      isReleasedToStudent: release,
      releasedAt: release ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTrainingCertificate(certId: string): Promise<void> {
  const path = `training_certificates/${certId}`;
  try {
    await deleteDoc(doc(db, 'training_certificates', certId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchForumMembersDirectory(): Promise<MemberDirectoryCandidate[]> {
  try {
    const snap = await getDocs(collection(db, 'users'));
    const members: MemberDirectoryCandidate[] = snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: String(d.uid || docSnap.id),
          displayName: String(d.displayName || 'Mwanachama'),
          photoURL: String(d.photoURL || ''),
          verificationBadge: normalizeVerificationBadge(d.verificationBadge),
        };
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'sw'));
    return members;
  } catch {
    return [];
  }
}

export async function computeFileSha256(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buf);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic 64-hex hash if crypto.subtle unavailable
  const bytes = new Uint8Array(buf);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  let h3 = 0x9e3779b9;
  let h4 = 0x85ebca6b;
  for (let i = 0; i < bytes.length; i++) {
    const v = bytes[i];
    h1 = Math.imul(h1 ^ v, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (v + i), 0x85ebca6b) >>> 0;
    h3 = Math.imul(h3 ^ (v * 31), 0xc2b2ae35) >>> 0;
    h4 = Math.imul(h4 ^ (i & 255), 0x27d4eb2f) >>> 0;
  }
  const seg = (n: number) => n.toString(16).padStart(8, '0');
  return `${seg(h1)}${seg(h2)}${seg(h3)}${seg(h4)}${seg(h1 ^ h3)}${seg(h2 ^ h4)}${seg(bytes.length >>> 0)}${seg((h1 + h2 + h3 + h4) >>> 0)}`;
}

export function ownerPhotoIdFromHash(fileHash: string): string {
  const cleanHash = fileHash.toLowerCase().replace(/[^a-f0-9]/g, '');
  return `ph_${cleanHash.slice(0, 40)}`;
}

export async function listOwnerPrivatePhotos(): Promise<OwnerPrivatePhoto[]> {
  if (!auth.currentUser) return [];
  const path = 'owner_private_photos';
  try {
    const snap = await getDocs(collection(db, 'owner_private_photos'));
    const list: OwnerPrivatePhoto[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        photoId: String(d.photoId || docSnap.id),
        ownerUid: String(d.ownerUid || ''),
        fileHash: String(d.fileHash || ''),
        fileName: String(d.fileName || 'picha.jpg'),
        mimeType: String(d.mimeType || 'image/jpeg'),
        fileSize: Number(d.fileSize || 0),
        width: Number(d.width || 0),
        height: Number(d.height || 0),
        imageUrl: String(d.imageUrl || ''),
        album: String(d.album || 'Binafsi'),
        caption: String(d.caption || ''),
        createdAt: d.createdAt || null,
        updatedAt: d.updatedAt || null,
      };
    });
    return list.sort((a, b) => {
      const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
      return bMs - aMs;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ownerPrivatePhotoExists(fileHash: string): Promise<boolean> {
  const photoId = ownerPhotoIdFromHash(fileHash);
  if (!/^ph_[a-f0-9]{40}$/.test(photoId)) return false;
  try {
    const snap = await getDoc(doc(db, 'owner_private_photos', photoId));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function saveOwnerPrivatePhotoRecord(
  ownerUid: string,
  payload: {
    fileHash: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    width: number;
    height: number;
    imageUrl: string;
    album: string;
    caption: string;
  }
): Promise<{ status: 'saved' | 'duplicate'; photo: OwnerPrivatePhoto }> {
  const cleanHash = payload.fileHash.toLowerCase().replace(/[^a-f0-9]/g, '');
  if (cleanHash.length !== 64) {
    throw new Error('Alama ya utambulisho wa picha (SHA-256) si sahihi.');
  }
  const photoId = ownerPhotoIdFromHash(cleanHash);
  const path = `owner_private_photos/${photoId}`;
  const docRef = doc(db, 'owner_private_photos', photoId);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      const d = existingSnap.data();
      return {
        status: 'duplicate',
        photo: {
          photoId: String(d.photoId || photoId),
          ownerUid: String(d.ownerUid || ownerUid),
          fileHash: String(d.fileHash || cleanHash),
          fileName: String(d.fileName || payload.fileName),
          mimeType: String(d.mimeType || payload.mimeType),
          fileSize: Number(d.fileSize || payload.fileSize),
          width: Number(d.width || payload.width),
          height: Number(d.height || payload.height),
          imageUrl: String(d.imageUrl || payload.imageUrl),
          album: String(d.album || payload.album),
          caption: String(d.caption || payload.caption),
          createdAt: d.createdAt || null,
          updatedAt: d.updatedAt || null,
        },
      };
    }

    const cleanName = sanitizeTextInput(payload.fileName || 'picha.jpg', 140) || 'picha.jpg';
    const cleanMime = sanitizeTextInput(payload.mimeType || 'image/jpeg', 60) || 'image/jpeg';
    const cleanAlbum = sanitizeTextInput(payload.album || 'Binafsi', 40) || 'Binafsi';
    const cleanCaption = sanitizeTextInput(payload.caption || '', 240);
    const cleanUrl = String(payload.imageUrl || '').trim().slice(0, 500);
    const cleanSize = Math.max(0, Math.min(30_000_000, Math.round(payload.fileSize || 0)));
    const cleanW = Math.max(0, Math.min(20_000, Math.round(payload.width || 0)));
    const cleanH = Math.max(0, Math.min(20_000, Math.round(payload.height || 0)));

    await setDoc(docRef, {
      photoId,
      ownerUid,
      fileHash: cleanHash,
      fileName: cleanName,
      mimeType: cleanMime,
      fileSize: cleanSize,
      width: cleanW,
      height: cleanH,
      imageUrl: cleanUrl,
      album: cleanAlbum,
      caption: cleanCaption,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      status: 'saved',
      photo: {
        photoId,
        ownerUid,
        fileHash: cleanHash,
        fileName: cleanName,
        mimeType: cleanMime,
        fileSize: cleanSize,
        width: cleanW,
        height: cleanH,
        imageUrl: cleanUrl,
        album: cleanAlbum,
        caption: cleanCaption,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOwnerPrivatePhotoMeta(
  photoId: string,
  album: string,
  caption: string
): Promise<void> {
  const path = `owner_private_photos/${photoId}`;
  try {
    await updateDoc(doc(db, 'owner_private_photos', photoId), {
      album: sanitizeTextInput(album || 'Binafsi', 40) || 'Binafsi',
      caption: sanitizeTextInput(caption || '', 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOwnerPrivatePhoto(photoId: string): Promise<void> {
  const path = `owner_private_photos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'owner_private_photos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listOwnerPhotoFolders(): Promise<OwnerPhotoFolder[]> {
  if (!auth.currentUser) return [];
  const path = 'owner_photo_folders';
  try {
    const snap = await getDocs(collection(db, 'owner_photo_folders'));
    const folders: OwnerPhotoFolder[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        folderId: String(d.folderId || docSnap.id),
        ownerUid: String(d.ownerUid || ''),
        name: String(d.name || 'Faili'),
        parentId: String(d.parentId || ''),
        pinHash: String(d.pinHash || ''),
        createdAt: d.createdAt || null,
        updatedAt: d.updatedAt || null,
      };
    });
    return folders.sort((a, b) => {
      const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
      return aMs - bMs;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createOwnerPhotoFolder(
  ownerUid: string,
  payload: { name: string; parentId?: string; pinHash?: string }
): Promise<OwnerPhotoFolder> {
  const cleanName = sanitizeTextInput(payload.name || '', 40);
  if (!cleanName) {
    throw new Error('Andika jina la faili.');
  }
  const cleanParentId = String(payload.parentId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 40);
  const cleanPinHash = String(payload.pinHash || '')
    .toLowerCase()
    .replace(/[^a-f0-9]/g, '');
  if (cleanPinHash && cleanPinHash.length !== 64) {
    throw new Error('PIN hash si sahihi.');
  }
  const randSuffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const folderId = `fld_${randSuffix}`.slice(0, 40);
  const path = `owner_photo_folders/${folderId}`;
  try {
    await setDoc(doc(db, 'owner_photo_folders', folderId), {
      folderId,
      ownerUid,
      name: cleanName,
      parentId: cleanParentId,
      pinHash: cleanPinHash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      folderId,
      ownerUid,
      name: cleanName,
      parentId: cleanParentId,
      pinHash: cleanPinHash,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function renameOwnerPhotoFolder(
  folderId: string,
  name: string,
  parentId?: string
): Promise<void> {
  const cleanName = sanitizeTextInput(name || '', 40);
  if (!cleanName) {
    throw new Error('Andika jina jipya la faili.');
  }
  const path = `owner_photo_folders/${folderId}`;
  try {
    const patch: Record<string, unknown> = {
      name: cleanName,
      updatedAt: serverTimestamp(),
    };
    if (typeof parentId === 'string') {
      patch.parentId = parentId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
    }
    await updateDoc(doc(db, 'owner_photo_folders', folderId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOwnerPhotoFolderPin(
  folderId: string,
  pinHash: string
): Promise<void> {
  const cleanPinHash = String(pinHash || '')
    .toLowerCase()
    .replace(/[^a-f0-9]/g, '');
  if (cleanPinHash && cleanPinHash.length !== 64) {
    throw new Error('PIN hash si sahihi.');
  }
  const path = `owner_photo_folders/${folderId}`;
  try {
    await updateDoc(doc(db, 'owner_photo_folders', folderId), {
      pinHash: cleanPinHash,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOwnerPhotoFolder(folderId: string): Promise<void> {
  const path = `owner_photo_folders/${folderId}`;
  try {
    await deleteDoc(doc(db, 'owner_photo_folders', folderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const CONTENT_RETENTION_PERIOD_MS: Record<ContentRetentionPeriod, number> = {
  '1w': 7 * 86_400_000,
  '3m': 90 * 86_400_000,
  '6m': 180 * 86_400_000,
  '1y': 365 * 86_400_000,
  '5y': 5 * 365 * 86_400_000,
  '10y': 10 * 365 * 86_400_000,
};

export const DEFAULT_CONTENT_RETENTION_SETTINGS: ContentRetentionSettings = {
  kijiweniEnabled: false,
  kijiweniPeriod: '1y',
  videoEnabled: false,
  videoPeriod: '1y',
  updatedBy: '',
  updatedAt: null,
};

export function normalizeRetentionPeriod(raw: unknown): ContentRetentionPeriod {
  if (
    raw === '1w' ||
    raw === '3m' ||
    raw === '6m' ||
    raw === '1y' ||
    raw === '5y' ||
    raw === '10y'
  ) {
    return raw;
  }
  return '1y';
}

export function subscribeContentRetentionSettings(
  onUpdate: (settings: ContentRetentionSettings) => void
): () => void {
  const cacheKey = 'site_settings/retention';
  const cached = readCachedSettingEntry<ContentRetentionSettings>(cacheKey);
  if (cached) {
    onUpdate(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    onUpdate({ ...DEFAULT_CONTENT_RETENTION_SETTINGS });
    return () => {};
  }
  let cancelled = false;
  void getDoc(doc(db, 'site_settings', 'retention'))
    .then((snap) => {
      if (cancelled) return;
      if (!snap.exists()) {
        const def = { ...DEFAULT_CONTENT_RETENTION_SETTINGS };
        writeCachedSettingEntry(cacheKey, def);
        onUpdate(def);
        return;
      }
      const data = snap.data();
      const val: ContentRetentionSettings = {
        kijiweniEnabled: Boolean(data?.kijiweniEnabled),
        kijiweniPeriod: normalizeRetentionPeriod(data?.kijiweniPeriod),
        videoEnabled: Boolean(data?.videoEnabled),
        videoPeriod: normalizeRetentionPeriod(data?.videoPeriod),
        updatedBy: String(data?.updatedBy || ''),
        updatedAt: (data?.updatedAt as Timestamp | null) || null,
      };
      writeCachedSettingEntry(cacheKey, val);
      onUpdate(val);
    })
    .catch((err) => {
      if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
      if (!cancelled) onUpdate({ ...DEFAULT_CONTENT_RETENTION_SETTINGS });
    });
  return () => {
    cancelled = true;
  };
}

export async function updateContentRetentionSettings(
  ownerUid: string,
  payload: {
    kijiweniEnabled: boolean;
    kijiweniPeriod: ContentRetentionPeriod;
    videoEnabled: boolean;
    videoPeriod: ContentRetentionPeriod;
  }
): Promise<void> {
  const path = 'site_settings/retention';
  try {
    await setDoc(doc(db, 'site_settings', 'retention'), {
      kijiweniEnabled: Boolean(payload.kijiweniEnabled),
      kijiweniPeriod: normalizeRetentionPeriod(payload.kijiweniPeriod),
      videoEnabled: Boolean(payload.videoEnabled),
      videoPeriod: normalizeRetentionPeriod(payload.videoPeriod),
      updatedBy: ownerUid,
      updatedAt: serverTimestamp(),
    });
    clearCachedSettingEntry('site_settings/retention');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function deleteDocRefsInBatches(refs: ReturnType<typeof doc>[]): Promise<void> {
  for (let i = 0; i < refs.length; i += 400) {
    const chunk = refs.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

export async function deleteTopicCascade(topicId: string): Promise<void> {
  const path = `topics/${topicId}`;
  try {
    const subRefs: ReturnType<typeof doc>[] = [];

    const repliesSnap = await getDocs(collection(db, 'topics', topicId, 'replies'));
    for (const replyDoc of repliesSnap.docs) {
      const replyVotesSnap = await getDocs(
        collection(db, 'topics', topicId, 'replies', replyDoc.id, 'votes')
      );
      replyVotesSnap.docs.forEach((v) => subRefs.push(v.ref));
      subRefs.push(replyDoc.ref);
    }

    const topicVotesSnap = await getDocs(collection(db, 'topics', topicId, 'votes'));
    topicVotesSnap.docs.forEach((v) => subRefs.push(v.ref));

    if (subRefs.length > 0) {
      await deleteDocRefsInBatches(subRefs);
    }

    await deleteDoc(doc(db, 'topics', topicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteVideoCascade(videoId: string): Promise<void> {
  const path = `videos/${videoId}`;
  try {
    const subRefs: ReturnType<typeof doc>[] = [];

    const commentsSnap = await getDocs(collection(db, 'videos', videoId, 'comments'));
    commentsSnap.docs.forEach((c) => subRefs.push(c.ref));

    const likesSnap = await getDocs(collection(db, 'videos', videoId, 'likes'));
    likesSnap.docs.forEach((l) => subRefs.push(l.ref));

    if (subRefs.length > 0) {
      await deleteDocRefsInBatches(subRefs);
    }

    await deleteDoc(doc(db, 'videos', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function runKijiweniRetentionCleanup(
  period: ContentRetentionPeriod,
  options?: {
    onProgress?: (deleted: number, total: number, currentLabel: string) => void;
    shouldContinue?: () => boolean;
  }
): Promise<{ deletedCount: number; totalMatched: number }> {
  const cutoffMs = Date.now() - CONTENT_RETENTION_PERIOD_MS[period];
  const q = query(
    collection(db, 'topics'),
    where('status', 'in', ['open', 'locked', 'archived']),
    limit(1000)
  );
  const snap = await getDocs(q);
  const matched = snap.docs
    .filter((d) => {
      const data = d.data();
      if (normalizeBoardCategory(String(data.category || '')) !== 'Kijiweni') return false;
      const createdTs = data.createdAt as Timestamp | null | undefined;
      const ms = createdTs ? createdTs.toMillis() : Date.now();
      return ms <= cutoffMs;
    })
    .sort((a, b) => {
      const am = (a.data().createdAt as Timestamp | null | undefined)?.toMillis() ?? 0;
      const bm = (b.data().createdAt as Timestamp | null | undefined)?.toMillis() ?? 0;
      return am - bm;
    });

  let deletedCount = 0;
  const totalMatched = matched.length;
  for (let i = 0; i < totalMatched; i += 1) {
    if (options?.shouldContinue && !options.shouldContinue()) {
      break;
    }
    const item = matched[i];
    const label = String(item.data().title || item.data().body || item.id).slice(0, 60);
    await deleteTopicCascade(item.id);
    deletedCount += 1;
    options?.onProgress?.(deletedCount, totalMatched, label);
    await new Promise((resolve) => setTimeout(resolve, 90));
  }
  return { deletedCount, totalMatched };
}

export async function runVideoRetentionCleanup(
  period: ContentRetentionPeriod,
  options?: {
    onProgress?: (deleted: number, total: number, currentLabel: string) => void;
    shouldContinue?: () => boolean;
  }
): Promise<{ deletedCount: number; totalMatched: number }> {
  const cutoffTs = Timestamp.fromMillis(Date.now() - CONTENT_RETENTION_PERIOD_MS[period]);
  const q = query(
    collection(db, 'videos'),
    where('createdAt', '<=', cutoffTs),
    orderBy('createdAt', 'asc'),
    limit(500)
  );
  const snap = await getDocs(q);
  const matched = snap.docs;

  let deletedCount = 0;
  const totalMatched = matched.length;
  for (let i = 0; i < totalMatched; i += 1) {
    if (options?.shouldContinue && !options.shouldContinue()) {
      break;
    }
    const item = matched[i];
    const label = String(item.data().caption || item.data().soundName || item.id).slice(0, 60);
    await deleteVideoCascade(item.id);
    deletedCount += 1;
    options?.onProgress?.(deletedCount, totalMatched, label);
    await new Promise((resolve) => setTimeout(resolve, 90));
  }
  return { deletedCount, totalMatched };
}

export type StudioCloudDraftType = 'poster' | 'cartoon' | 'poster_presets';

function sanitizeStudioCloudValue(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === undefined) return undefined;
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string') {
    if (value.startsWith('blob:') || value.startsWith('data:')) {
      return '';
    }
    return value.length > 200000 ? value.slice(0, 200000) : value;
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) return undefined;
  if (typeof File !== 'undefined' && value instanceof File) return undefined;
  if (typeof value === 'function') return undefined;
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (let i = 0; i < value.length && i < 200; i += 1) {
      const cleaned = sanitizeStudioCloudValue(value[i], depth + 1);
      if (cleaned !== undefined) out.push(cleaned);
    }
    return out;
  }
  if (typeof value === 'object') {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(src)) {
      if (
        key === 'img' ||
        key === 'avatarImg' ||
        key === 'objectUrl' ||
        key === 'avatarUrl' ||
        key.endsWith('Blob')
      ) {
        continue;
      }
      const cleaned = sanitizeStudioCloudValue(val, depth + 1);
      if (cleaned !== undefined) {
        out[key] = cleaned;
      }
    }
    return out;
  }
  return undefined;
}

export async function loadUserStudioDraftCloud<T extends Record<string, unknown>>(
  uid: string,
  draftId: StudioCloudDraftType
): Promise<{ payload: T; savedAtMs: number } | null> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || auth.currentUser?.uid !== cleanUid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', cleanUid, 'studio_drafts', draftId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (data.ownerId !== cleanUid || data.draftType !== draftId) return null;
    const payload = data.payload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const savedAtMs =
      typeof data.savedAtMs === 'number' && Number.isFinite(data.savedAtMs)
        ? Math.max(0, Math.round(data.savedAtMs))
        : 0;
    return {
      payload: payload as T,
      savedAtMs,
    };
  } catch (error) {
    if (!isTransientFirestoreError(error)) {
      console.warn('Studio cloud draft load skipped:', error);
    }
    return null;
  }
}

export async function saveUserStudioDraftCloud(
  uid: string,
  draftId: StudioCloudDraftType,
  rawPayload: Record<string, unknown>,
  savedAtMs: number
): Promise<void> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || auth.currentUser?.uid !== cleanUid) return;
  const sanitized = sanitizeStudioCloudValue(rawPayload);
  if (!sanitized || typeof sanitized !== 'object' || Array.isArray(sanitized)) return;
  const payloadMap = sanitized as Record<string, unknown>;
  try {
    if (JSON.stringify(payloadMap).length > 820000) {
      return;
    }
  } catch {
    return;
  }
  const safeSavedAtMs = Math.max(0, Math.round(Number.isFinite(savedAtMs) ? savedAtMs : Date.now()));

  await enqueueCoalescedWrite(
    `studio_draft:${cleanUid}:${draftId}`,
    async () => {
      if (auth.currentUser?.uid !== cleanUid) return;
      try {
        await setDoc(doc(db, 'users', cleanUid, 'studio_drafts', draftId), {
          ownerId: cleanUid,
          draftType: draftId,
          payload: payloadMap,
          savedAtMs: safeSavedAtMs,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        if (!isTransientFirestoreError(error)) {
          console.warn('Studio cloud draft save skipped (local IndexedDB copy kept):', error);
        }
      }
    },
    1000
  );
}

export async function clearUserStudioDraftCloud(
  uid: string,
  draftId: StudioCloudDraftType
): Promise<void> {
  const cleanUid = (uid || '').trim();
  if (!cleanUid || auth.currentUser?.uid !== cleanUid) return;
  try {
    await deleteDoc(doc(db, 'users', cleanUid, 'studio_drafts', draftId));
  } catch (error) {
    if (!isTransientFirestoreError(error)) {
      console.warn('Studio cloud draft delete skipped:', error);
    }
  }
}

export const DEFAULT_BUSINESS_SHOWCASE_SETTINGS: BusinessShowcaseSettings = {
  hideBusinessIcon: false,
  hideBusinessIconInMchart: false,
  updatedBy: '',
  updatedAt: null,
};

function sanitizeBusinessExternalUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

function sanitizeBusinessHttpsMediaUrl(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('https://') ? trimmed.slice(0, 500) : '';
}

const BUSINESS_SHOWCASE_CACHE_KEY = 'malosha_business_showcase_cache_v1';

export function readCachedBusinessShowcaseSettings(): BusinessShowcaseSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_BUSINESS_SHOWCASE_SETTINGS };
  try {
    const raw = window.localStorage.getItem(BUSINESS_SHOWCASE_CACHE_KEY);
    if (!raw) return { ...DEFAULT_BUSINESS_SHOWCASE_SETTINGS };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      hideBusinessIcon: Boolean(parsed?.hideBusinessIcon),
      hideBusinessIconInMchart: Boolean(parsed?.hideBusinessIconInMchart),
      updatedBy: typeof parsed?.updatedBy === 'string' ? parsed.updatedBy : '',
      updatedAt: null,
    };
  } catch {
    return { ...DEFAULT_BUSINESS_SHOWCASE_SETTINGS };
  }
}

export function writeCachedBusinessShowcaseSettings(
  settings: Pick<BusinessShowcaseSettings, 'hideBusinessIcon' | 'hideBusinessIconInMchart'> & {
    updatedBy?: string;
  }
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      BUSINESS_SHOWCASE_CACHE_KEY,
      JSON.stringify({
        hideBusinessIcon: Boolean(settings.hideBusinessIcon),
        hideBusinessIconInMchart: Boolean(settings.hideBusinessIconInMchart),
        updatedBy: typeof settings.updatedBy === 'string' ? settings.updatedBy : '',
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function subscribeBusinessShowcaseSettings(
  onUpdate: (settings: BusinessShowcaseSettings) => void
): () => void {
  const cacheKey = 'site_settings/business_showcase';
  const cached = readCachedSettingEntry<BusinessShowcaseSettings>(cacheKey);
  if (cached) {
    onUpdate(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    onUpdate(readCachedBusinessShowcaseSettings());
    return () => {};
  }
  let cancelled = false;
  void getDoc(doc(db, 'site_settings', 'business_showcase'))
    .then((snap) => {
      if (cancelled) return;
      if (!snap.exists()) {
        const def = { ...DEFAULT_BUSINESS_SHOWCASE_SETTINGS };
        writeCachedBusinessShowcaseSettings(def);
        writeCachedSettingEntry(cacheKey, def);
        onUpdate(def);
        return;
      }
      const data = snap.data();
      const next: BusinessShowcaseSettings = {
        hideBusinessIcon: Boolean(data?.hideBusinessIcon),
        hideBusinessIconInMchart: Boolean(data?.hideBusinessIconInMchart),
        updatedBy: typeof data?.updatedBy === 'string' ? data.updatedBy : '',
        updatedAt: (data?.updatedAt as Timestamp | null) || null,
      };
      writeCachedBusinessShowcaseSettings(next);
      writeCachedSettingEntry(cacheKey, next);
      onUpdate(next);
    })
    .catch((error) => {
      if (isQuotaExceededError(error)) {
        markFirestoreQuotaExceeded(error);
      }
    });
  return () => {
    cancelled = true;
  };
}

export async function updateBusinessShowcaseSettings(
  ownerUid: string,
  nextSettings: {
    hideBusinessIcon: boolean;
    hideBusinessIconInMchart: boolean;
  }
): Promise<void> {
  const path = 'site_settings/business_showcase';
  writeCachedBusinessShowcaseSettings({
    hideBusinessIcon: Boolean(nextSettings.hideBusinessIcon),
    hideBusinessIconInMchart: Boolean(nextSettings.hideBusinessIconInMchart),
    updatedBy: ownerUid,
  });
  try {
    await setDoc(
      doc(db, 'site_settings', 'business_showcase'),
      {
        hideBusinessIcon: Boolean(nextSettings.hideBusinessIcon),
        hideBusinessIconInMchart: Boolean(nextSettings.hideBusinessIconInMchart),
        updatedBy: ownerUid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    clearCachedSettingEntry('site_settings/business_showcase');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeBusinessAds(
  isAdmin: boolean,
  onUpdate: (ads: BusinessAd[]) => void
): () => void {
  const cacheKey = isAdmin ? 'business_ads/admin' : 'business_ads/active';
  const cached = readCachedSettingEntry<BusinessAd[]>(cacheKey);
  if (cached) {
    onUpdate(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    onUpdate([]);
    return () => {};
  }
  let cancelled = false;
  const colRef = collection(db, 'business_ads');
  const q = isAdmin
    ? query(colRef, limit(20))
    : query(colRef, where('isActive', '==', true), limit(15));

  void getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const items: BusinessAd[] = snap.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const rawTheme = String(data.xMaoniTheme || 'dark');
          const rawVerify = String(data.xMaoniVerify || 'blue');
          return {
            adId: String(data.adId || d.id),
            ownerUid: String(data.ownerUid || ''),
            title: String(data.title || '').slice(0, 120),
            badgeLabel: String(data.badgeLabel || '').slice(0, 40),
            description: String(data.description || '').slice(0, 2000),
            imageUrl: sanitizeBusinessHttpsMediaUrl(String(data.imageUrl || '')),
            logoImageUrl: sanitizeBusinessHttpsMediaUrl(String(data.logoImageUrl || '')),
            logoSize: clampBusinessLogoSize(typeof data.logoSize === 'number' ? data.logoSize : undefined),
            logoOnCanvas: data.logoOnCanvas !== false,
            logoPosX: clampBusinessPct(typeof data.logoPosX === 'number' ? data.logoPosX : undefined, 14),
            logoPosY: clampBusinessPct(typeof data.logoPosY === 'number' ? data.logoPosY : undefined, 18),
            xMaoniEnabled: Boolean(data.xMaoniEnabled),
            xMaoniText: String(data.xMaoniText || '').slice(0, 280),
            xMaoniAuthorName: String(data.xMaoniAuthorName || '').slice(0, 60),
            xMaoniHandle: String(data.xMaoniHandle || '').slice(0, 40),
            xMaoniTheme: normalizeXMaoniTheme(rawTheme),
            xMaoniVerify: normalizeXMaoniVerify(rawVerify),
            xMaoniPosX: clampBusinessPct(
              typeof data.xMaoniPosX === 'number' ? data.xMaoniPosX : undefined,
              50
            ),
            xMaoniPosY: clampBusinessPct(
              typeof data.xMaoniPosY === 'number' ? data.xMaoniPosY : undefined,
              78
            ),
            xMaoniWidthPct: clampBusinessWidthPct(
              typeof data.xMaoniWidthPct === 'number' ? data.xMaoniWidthPct : undefined
            ),
            videoUrl: sanitizeBusinessHttpsMediaUrl(String(data.videoUrl || '')),
            linkUrl: sanitizeBusinessExternalUrl(String(data.linkUrl || '')),
            ctaLabel: String(data.ctaLabel || '').slice(0, 50),
            contactInfo: String(data.contactInfo || '').slice(0, 60),
            whatsappNumber: String(data.whatsappNumber || '').slice(0, 40),
            isActive: data.isActive !== false,
            createdAt: (data.createdAt as Timestamp | null) || null,
            updatedAt: (data.updatedAt as Timestamp | null) || null,
          };
        })
        .sort((a, b) => {
          const bMs = b.createdAt ? b.createdAt.toMillis() : 0;
          const aMs = a.createdAt ? a.createdAt.toMillis() : 0;
          return bMs - aMs;
        });
      writeCachedSettingEntry(cacheKey, items);
      onUpdate(items);
    })
    .catch((error) => {
      if (isQuotaExceededError(error)) markFirestoreQuotaExceeded(error);
      console.warn('[BusinessAds] fetch error:', error);
      if (!cancelled) onUpdate([]);
    });

  return () => {
    cancelled = true;
  };
}

export interface BusinessAdInput {
  title: string;
  badgeLabel?: string;
  description?: string;
  imageUrl?: string;
  logoImageUrl?: string;
  logoSize?: number;
  logoOnCanvas?: boolean;
  logoPosX?: number;
  logoPosY?: number;
  xMaoniEnabled?: boolean;
  xMaoniText?: string;
  xMaoniAuthorName?: string;
  xMaoniHandle?: string;
  xMaoniTheme?: 'light' | 'dim' | 'dark';
  xMaoniVerify?: 'blue' | 'gold' | 'gray' | 'none';
  xMaoniPosX?: number;
  xMaoniPosY?: number;
  xMaoniWidthPct?: number;
  videoUrl?: string;
  linkUrl?: string;
  ctaLabel?: string;
  contactInfo?: string;
  whatsappNumber?: string;
  isActive?: boolean;
}

function clampBusinessLogoSize(raw?: number): number {
  const num = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 76;
  return Math.max(48, Math.min(160, num));
}

function clampBusinessPct(raw: number | undefined, fallback: number): number {
  const num = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : fallback;
  return Math.max(0, Math.min(100, num));
}

function clampBusinessWidthPct(raw?: number): number {
  const num = typeof raw === 'number' && Number.isFinite(raw) ? Math.round(raw) : 84;
  return Math.max(44, Math.min(96, num));
}

function normalizeXMaoniTheme(raw?: string): 'light' | 'dim' | 'dark' {
  return raw === 'light' || raw === 'dim' || raw === 'dark' ? raw : 'dark';
}

function normalizeXMaoniVerify(raw?: string): 'blue' | 'gold' | 'gray' | 'none' {
  return raw === 'blue' || raw === 'gold' || raw === 'gray' || raw === 'none' ? raw : 'blue';
}

export async function createBusinessAd(ownerUid: string, input: BusinessAdInput): Promise<string> {
  const adRef = doc(collection(db, 'business_ads'));
  const path = `business_ads/${adRef.id}`;
  const cleanTitle = sanitizeTextInput(input.title, 120);
  if (!cleanTitle) {
    throw new Error('Weka jina au kichwa cha biashara.');
  }
  const payload = {
    adId: adRef.id,
    ownerUid,
    title: cleanTitle,
    badgeLabel: sanitizeTextInput(input.badgeLabel || 'Biashara Rasmi', 40),
    description: sanitizeTextInput(input.description || '', 2000),
    imageUrl: sanitizeBusinessHttpsMediaUrl(input.imageUrl || ''),
    logoImageUrl: sanitizeBusinessHttpsMediaUrl(input.logoImageUrl || ''),
    logoSize: clampBusinessLogoSize(input.logoSize),
    logoOnCanvas: input.logoOnCanvas !== false,
    logoPosX: clampBusinessPct(input.logoPosX, 14),
    logoPosY: clampBusinessPct(input.logoPosY, 18),
    xMaoniEnabled: Boolean(input.xMaoniEnabled),
    xMaoniText: sanitizeTextInput(input.xMaoniText || '', 280),
    xMaoniAuthorName: sanitizeTextInput(input.xMaoniAuthorName || '', 60),
    xMaoniHandle: sanitizeTextInput(input.xMaoniHandle || '', 40),
    xMaoniTheme: normalizeXMaoniTheme(input.xMaoniTheme),
    xMaoniVerify: normalizeXMaoniVerify(input.xMaoniVerify),
    xMaoniPosX: clampBusinessPct(input.xMaoniPosX, 50),
    xMaoniPosY: clampBusinessPct(input.xMaoniPosY, 78),
    xMaoniWidthPct: clampBusinessWidthPct(input.xMaoniWidthPct),
    videoUrl: sanitizeBusinessHttpsMediaUrl(input.videoUrl || ''),
    linkUrl: sanitizeBusinessExternalUrl(input.linkUrl || ''),
    ctaLabel: sanitizeTextInput(input.ctaLabel || '', 50),
    contactInfo: sanitizeTextInput(input.contactInfo || '', 60),
    whatsappNumber: sanitizeTextInput(input.whatsappNumber || '', 40),
    isActive: input.isActive !== false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(adRef, payload);
    clearCachedSettingEntry('business_ads/active');
    clearCachedSettingEntry('business_ads/admin');
    return adRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBusinessAd(
  ownerUid: string,
  adId: string,
  input: BusinessAdInput
): Promise<void> {
  const path = `business_ads/${adId}`;
  const cleanTitle = sanitizeTextInput(input.title, 120);
  if (!cleanTitle) {
    throw new Error('Weka jina au kichwa cha biashara.');
  }
  try {
    await updateDoc(doc(db, 'business_ads', adId), {
      adId,
      ownerUid,
      title: cleanTitle,
      badgeLabel: sanitizeTextInput(input.badgeLabel || 'Biashara Rasmi', 40),
      description: sanitizeTextInput(input.description || '', 2000),
      imageUrl: sanitizeBusinessHttpsMediaUrl(input.imageUrl || ''),
      logoImageUrl: sanitizeBusinessHttpsMediaUrl(input.logoImageUrl || ''),
      logoSize: clampBusinessLogoSize(input.logoSize),
      logoOnCanvas: input.logoOnCanvas !== false,
      logoPosX: clampBusinessPct(input.logoPosX, 14),
      logoPosY: clampBusinessPct(input.logoPosY, 18),
      xMaoniEnabled: Boolean(input.xMaoniEnabled),
      xMaoniText: sanitizeTextInput(input.xMaoniText || '', 280),
      xMaoniAuthorName: sanitizeTextInput(input.xMaoniAuthorName || '', 60),
      xMaoniHandle: sanitizeTextInput(input.xMaoniHandle || '', 40),
      xMaoniTheme: normalizeXMaoniTheme(input.xMaoniTheme),
      xMaoniVerify: normalizeXMaoniVerify(input.xMaoniVerify),
      xMaoniPosX: clampBusinessPct(input.xMaoniPosX, 50),
      xMaoniPosY: clampBusinessPct(input.xMaoniPosY, 78),
      xMaoniWidthPct: clampBusinessWidthPct(input.xMaoniWidthPct),
      videoUrl: sanitizeBusinessHttpsMediaUrl(input.videoUrl || ''),
      linkUrl: sanitizeBusinessExternalUrl(input.linkUrl || ''),
      ctaLabel: sanitizeTextInput(input.ctaLabel || '', 50),
      contactInfo: sanitizeTextInput(input.contactInfo || '', 60),
      whatsappNumber: sanitizeTextInput(input.whatsappNumber || '', 40),
      isActive: input.isActive !== false,
      updatedAt: serverTimestamp(),
    });
    clearCachedSettingEntry('business_ads/active');
    clearCachedSettingEntry('business_ads/admin');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleBusinessAdActive(
  ownerUid: string,
  adId: string,
  isActive: boolean
): Promise<void> {
  const path = `business_ads/${adId}`;
  try {
    await updateDoc(doc(db, 'business_ads', adId), {
      ownerUid,
      isActive: Boolean(isActive),
      updatedAt: serverTimestamp(),
    });
    clearCachedSettingEntry('business_ads/active');
    clearCachedSettingEntry('business_ads/admin');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBusinessAd(adId: string): Promise<void> {
  const path = `business_ads/${adId}`;
  try {
    await deleteDoc(doc(db, 'business_ads', adId));
    clearCachedSettingEntry('business_ads/active');
    clearCachedSettingEntry('business_ads/admin');
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeKijiweniAppearanceSettings(
  onUpdate: (settings: KijiweniAppearanceSettings) => void
): () => void {
  const cacheKey = 'site_settings/kijiweni_appearance';
  const cached = readCachedSettingEntry<KijiweniAppearanceSettings>(cacheKey);
  if (cached) {
    onUpdate(cached);
    return () => {};
  }
  if (isFirestoreQuotaCooldownActive()) {
    return () => {};
  }
  let cancelled = false;
  void getDoc(doc(db, 'site_settings', 'kijiweni_appearance'))
    .then((snap) => {
      if (cancelled) return;
      if (!snap.exists()) {
        const def = { ...DEFAULT_KIJIWENI_APPEARANCE };
        writeCachedKijiweniAppearance(def);
        writeCachedSettingEntry(cacheKey, def);
        onUpdate(def);
        return;
      }
      const sanitized = sanitizeKijiweniAppearance(snap.data());
      writeCachedKijiweniAppearance(sanitized);
      writeCachedSettingEntry(cacheKey, sanitized);
      onUpdate(sanitized);
    })
    .catch((err) => {
      if (isQuotaExceededError(err)) markFirestoreQuotaExceeded(err);
    });

  return () => {
    cancelled = true;
  };
}

export async function saveKijiweniAppearanceSettings(
  ownerUid: string,
  settings: KijiweniAppearanceSettings
): Promise<KijiweniAppearanceSettings> {
  const path = 'site_settings/kijiweni_appearance';
  const effectiveUid = auth.currentUser?.uid || ownerUid;
  const clean = sanitizeKijiweniAppearance(settings);
  const payload = {
    enabled: clean.enabled,
    presetId: clean.presetId,
    moveMobileNavUnderHeader: clean.moveMobileNavUnderHeader,
    fullScreenFeed: clean.fullScreenFeed,
    imageHeightPreset: clean.imageHeightPreset,
    imageBackdropStyle: clean.imageBackdropStyle,
    imageCornerStyle: clean.imageCornerStyle,
    imageFitPresentation: clean.imageFitPresentation,
    albumDefaultMode: clean.albumDefaultMode,
    albumAutoSlide: clean.albumAutoSlide,
    feedHorizontalMargin: clean.feedHorizontalMargin,
    postGapSize: clean.postGapSize,
    postCardRadius: clean.postCardRadius,
    cardSurfaceTheme: clean.cardSurfaceTheme,
    accentBorderStyle: clean.accentBorderStyle,
    postDensity: clean.postDensity,
    actionBarStyle: clean.actionBarStyle,
    showReadingBadge: clean.showReadingBadge,
    showCategoryPill: clean.showCategoryPill,
    scholarlyEditorialMode: clean.scholarlyEditorialMode !== false,
    postTypographyScale: clean.postTypographyScale || 'scholarly',
    customFeedMixingEnabled: Boolean(clean.customFeedMixingEnabled),
    freshPostPinMinutes: clean.freshPostPinMinutes ?? 30,
    feedMixStrategy: clean.feedMixStrategy || 'default_zigzag',
    feedMixBatchSize: clean.feedMixBatchSize ?? 3,
    updatedBy: effectiveUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await commitWithRetry(
      () => setDoc(doc(db, 'site_settings', 'kijiweni_appearance'), payload),
      2
    );
    const saved = { ...clean, updatedBy: effectiveUid };
    writeCachedKijiweniAppearance(saved);
    writeCachedSettingEntry('site_settings/kijiweni_appearance', saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function resetKijiweniAppearanceSettings(
  ownerUid: string
): Promise<KijiweniAppearanceSettings> {
  return saveKijiweniAppearanceSettings(ownerUid, { ...DEFAULT_KIJIWENI_APPEARANCE });
}

export interface OwnerPlatformStatsSnapshot {
  fetchedAtMs: number;
  users: {
    total: number;
    verified: number;
    suspended: number;
    banned: number;
    createdMs: number[];
  };
  topics: {
    exactTotal: number | null;
    kijiweniPosts: number;
    kijiweniPhotoPosts: number;
    kijiweniTotalPhotos: number;
    kijiweniViews: number;
    kijiweniLikes: number;
    kijiweniComments: number;
    kijiweniShares: number;
    fursaPosts: number;
    fursaViews: number;
    fursaLikes: number;
    fursaComments: number;
    makalaPosts: number;
    makalaViews: number;
    makalaLikes: number;
    makalaComments: number;
    kijiweniCreatedMs: number[];
    kijiweniPhotosByPost: { ts: number; photos: number }[];
    fursaCreatedMs: number[];
    makalaCreatedMs: number[];
  };
  videos: {
    exactTotal: number | null;
    sampledCount: number;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    createdMs: number[];
  };
  polls: {
    total: number;
    openCount: number;
    closedCount: number;
    totalBallots: number;
    commentsCount: number;
    createdMs: number[];
  };
  mchart: {
    chatMessagesExactTotal: number | null;
    chatMessagesSampled: number;
    chatCreatedMs: number[];
    notesTotal: number;
    notesPublic: number;
    notesPrivate: number;
    notesLocked: number;
    notesCreatedMs: number[];
    statusesTotal: number;
    statusesCreatedMs: number[];
  };
  reports: {
    total: number;
    pending: number;
    reviewed: number;
    dismissed: number;
    createdMs: number[];
  };
  businessAds: {
    total: number;
    active: number;
    createdMs: number[];
  };
  warnings: string[];
}

function extractDocMillis(value: unknown): number | null {
  if (!value) return null;
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (typeof value === 'object' && value !== null) {
    const maybe = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      try {
        const ms = maybe.toMillis();
        return Number.isFinite(ms) && ms > 0 ? ms : null;
      } catch {
        return null;
      }
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export async function fetchOwnerPlatformStatistics(): Promise<OwnerPlatformStatsSnapshot> {
  const warnings: string[] = [];

  const safeQueryDocs = async (
    label: string,
    primaryQuery: ReturnType<typeof query>,
    fallbackQuery?: ReturnType<typeof query>
  ) => {
    try {
      return await getDocs(primaryQuery);
    } catch (err) {
      if (fallbackQuery) {
        try {
          return await getDocs(fallbackQuery);
        } catch {
          warnings.push(label);
          return null;
        }
      }
      if (!isTransientFirestoreError(err)) {
        warnings.push(label);
      } else {
        warnings.push(label);
      }
      return null;
    }
  };

  const safeCount = async (targetQuery: ReturnType<typeof query>): Promise<number | null> => {
    try {
      const snap = await getCountFromServer(targetQuery);
      return snap.data().count;
    } catch {
      return null;
    }
  };

  const topicsBaseQuery = query(collection(db, 'topics'), where('status', 'in', ['open', 'locked']));
  const pollsBaseQuery = query(collection(db, 'polls'), where('status', 'in', ['open', 'closed']));

  const [
    usersSnap,
    topicsExactTotal,
    topicsSnap,
    videosExactTotal,
    videosSnap,
    pollsSnap,
    notesSnap,
    chatExactTotal,
    chatSnap,
    statusesSnap,
    reportsSnap,
    adsSnap,
  ] = await Promise.all([
    safeQueryDocs('users', query(collection(db, 'users'), limit(3000))),
    safeCount(topicsBaseQuery),
    safeQueryDocs(
      'topics',
      query(topicsBaseQuery, orderBy('createdAt', 'desc'), limit(2500)),
      query(topicsBaseQuery, limit(2500))
    ),
    safeCount(query(collection(db, 'videos'))),
    safeQueryDocs(
      'videos',
      query(collection(db, 'videos'), orderBy('createdAt', 'desc'), limit(1500)),
      query(collection(db, 'videos'), limit(1500))
    ),
    safeQueryDocs('polls', query(pollsBaseQuery, limit(1000))),
    safeQueryDocs('mchart_notes', query(collection(db, 'mchart_notes'), limit(1500))),
    safeCount(query(collection(db, 'forum_chat_messages'))),
    safeQueryDocs(
      'forum_chat_messages',
      query(collection(db, 'forum_chat_messages'), orderBy('createdAt', 'desc'), limit(2000)),
      query(collection(db, 'forum_chat_messages'), limit(2000))
    ),
    safeQueryDocs('mchart_statuses', query(collection(db, 'mchart_statuses'), limit(1000))),
    safeQueryDocs('reports', query(collection(db, 'reports'), limit(1000))),
    safeQueryDocs('business_ads', query(collection(db, 'business_ads'), limit(500))),
  ]);

  // Users
  let usersTotal = 0;
  let usersVerified = 0;
  let usersSuspended = 0;
  let usersBanned = 0;
  const usersCreatedMs: number[] = [];
  if (usersSnap) {
    usersTotal = usersSnap.size;
    usersSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const badge = normalizeVerificationBadge(data.verificationBadge);
      if (badge !== 'none') usersVerified += 1;
      const st = normalizeAccountStatus(data.accountStatus);
      if (st === 'suspended') usersSuspended += 1;
      if (st === 'banned') usersBanned += 1;
      const ts = extractDocMillis(data.createdAt);
      if (ts) usersCreatedMs.push(ts);
    });
  }

  // Topics breakdown (Kijiweni, Fursa, Makala) + total Kijiweni photos
  let kijiweniPosts = 0;
  let kijiweniPhotoPosts = 0;
  let kijiweniTotalPhotos = 0;
  let kijiweniViews = 0;
  let kijiweniLikes = 0;
  let kijiweniComments = 0;
  let kijiweniShares = 0;
  let fursaPosts = 0;
  let fursaViews = 0;
  let fursaLikes = 0;
  let fursaComments = 0;
  let makalaPosts = 0;
  let makalaViews = 0;
  let makalaLikes = 0;
  let makalaComments = 0;
  const kijiweniCreatedMs: number[] = [];
  const kijiweniPhotosByPost: { ts: number; photos: number }[] = [];
  const fursaCreatedMs: number[] = [];
  const makalaCreatedMs: number[] = [];

  if (topicsSnap) {
    topicsSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const board = normalizeBoardCategory(typeof data.category === 'string' ? data.category : 'Kijiweni');
      const views = typeof data.viewsCount === 'number' ? data.viewsCount : 0;
      const likes = typeof data.upvotesCount === 'number' ? data.upvotesCount : 0;
      const comments = typeof data.repliesCount === 'number' ? data.repliesCount : 0;
      const shares = typeof data.sharesCount === 'number' ? data.sharesCount : 0;
      const ts = extractDocMillis(data.createdAt);

      if (board === 'Fursa') {
        fursaPosts += 1;
        fursaViews += views;
        fursaLikes += likes;
        fursaComments += comments;
        if (ts) fursaCreatedMs.push(ts);
      } else if (board === 'Makala') {
        makalaPosts += 1;
        makalaViews += views;
        makalaLikes += likes;
        makalaComments += comments;
        if (ts) makalaCreatedMs.push(ts);
      } else {
        kijiweniPosts += 1;
        kijiweniViews += views;
        kijiweniLikes += likes;
        kijiweniComments += comments;
        kijiweniShares += shares;
        const arr = Array.isArray(data.images)
          ? data.images.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
          : [];
        const cover = typeof data.coverImage === 'string' && data.coverImage.trim().length > 0 ? data.coverImage.trim() : '';
        const photoCount = arr.length > 0 ? arr.length : cover ? 1 : 0;
        if (photoCount > 0) {
          kijiweniPhotoPosts += 1;
          kijiweniTotalPhotos += photoCount;
        }
        if (ts) {
          kijiweniCreatedMs.push(ts);
          if (photoCount > 0) {
            kijiweniPhotosByPost.push({ ts, photos: photoCount });
          }
        }
      }
    });
  }

  // Videos
  let videosSampledCount = 0;
  let videosViews = 0;
  let videosLikes = 0;
  let videosComments = 0;
  let videosShares = 0;
  const videosCreatedMs: number[] = [];
  if (videosSnap) {
    videosSampledCount = videosSnap.size;
    videosSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      videosViews += typeof data.viewsCount === 'number' ? data.viewsCount : 0;
      videosLikes += typeof data.likesCount === 'number' ? data.likesCount : 0;
      videosComments += typeof data.commentsCount === 'number' ? data.commentsCount : 0;
      videosShares += typeof data.sharesCount === 'number' ? data.sharesCount : 0;
      const ts = extractDocMillis(data.createdAt);
      if (ts) videosCreatedMs.push(ts);
    });
  }

  // Polls
  let pollsTotal = 0;
  let pollsOpen = 0;
  let pollsClosed = 0;
  let pollsBallots = 0;
  let pollsComments = 0;
  const pollsCreatedMs: number[] = [];
  if (pollsSnap) {
    pollsTotal = pollsSnap.size;
    pollsSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      if (data.status === 'closed') pollsClosed += 1;
      else pollsOpen += 1;
      pollsBallots += typeof data.totalBallots === 'number' ? data.totalBallots : 0;
      pollsComments += typeof data.commentsCount === 'number' ? data.commentsCount : 0;
      const ts = extractDocMillis(data.createdAt);
      if (ts) pollsCreatedMs.push(ts);
    });
  }

  // Mchart notes / slides
  let notesTotal = 0;
  let notesPublic = 0;
  let notesPrivate = 0;
  let notesLocked = 0;
  const notesCreatedMs: number[] = [];
  if (notesSnap) {
    notesTotal = notesSnap.size;
    notesSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      if (data.visibility === 'private') notesPrivate += 1;
      else notesPublic += 1;
      if (data.isLocked === true) notesLocked += 1;
      const ts = extractDocMillis(data.createdAt);
      if (ts) notesCreatedMs.push(ts);
    });
  }

  // Mchart messages
  let chatMessagesSampled = 0;
  const chatCreatedMs: number[] = [];
  if (chatSnap) {
    chatMessagesSampled = chatSnap.size;
    chatSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const ts = extractDocMillis(data.createdAt);
      if (ts) chatCreatedMs.push(ts);
    });
  }

  // Statuses
  let statusesTotal = 0;
  const statusesCreatedMs: number[] = [];
  if (statusesSnap) {
    statusesTotal = statusesSnap.size;
    statusesSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const ts = extractDocMillis(data.createdAt);
      if (ts) statusesCreatedMs.push(ts);
    });
  }

  // Reports
  let reportsTotal = 0;
  let reportsPending = 0;
  let reportsReviewed = 0;
  let reportsDismissed = 0;
  const reportsCreatedMs: number[] = [];
  if (reportsSnap) {
    reportsTotal = reportsSnap.size;
    reportsSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      if (data.status === 'reviewed') reportsReviewed += 1;
      else if (data.status === 'dismissed') reportsDismissed += 1;
      else reportsPending += 1;
      const ts = extractDocMillis(data.createdAt);
      if (ts) reportsCreatedMs.push(ts);
    });
  }

  // Business Ads
  let adsTotal = 0;
  let adsActive = 0;
  const adsCreatedMs: number[] = [];
  if (adsSnap) {
    adsTotal = adsSnap.size;
    adsSnap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      if (data.isActive !== false) adsActive += 1;
      const ts = extractDocMillis(data.createdAt);
      if (ts) adsCreatedMs.push(ts);
    });
  }

  return {
    fetchedAtMs: Date.now(),
    users: {
      total: usersTotal,
      verified: usersVerified,
      suspended: usersSuspended,
      banned: usersBanned,
      createdMs: usersCreatedMs,
    },
    topics: {
      exactTotal: topicsExactTotal,
      kijiweniPosts,
      kijiweniPhotoPosts,
      kijiweniTotalPhotos,
      kijiweniViews,
      kijiweniLikes,
      kijiweniComments,
      kijiweniShares,
      fursaPosts,
      fursaViews,
      fursaLikes,
      fursaComments,
      makalaPosts,
      makalaViews,
      makalaLikes,
      makalaComments,
      kijiweniCreatedMs,
      kijiweniPhotosByPost,
      fursaCreatedMs,
      makalaCreatedMs,
    },
    videos: {
      exactTotal: videosExactTotal,
      sampledCount: videosSampledCount,
      views: videosViews,
      likes: videosLikes,
      comments: videosComments,
      shares: videosShares,
      createdMs: videosCreatedMs,
    },
    polls: {
      total: pollsTotal,
      openCount: pollsOpen,
      closedCount: pollsClosed,
      totalBallots: pollsBallots,
      commentsCount: pollsComments,
      createdMs: pollsCreatedMs,
    },
    mchart: {
      chatMessagesExactTotal: chatExactTotal,
      chatMessagesSampled,
      chatCreatedMs,
      notesTotal,
      notesPublic,
      notesPrivate,
      notesLocked,
      notesCreatedMs,
      statusesTotal,
      statusesCreatedMs,
    },
    reports: {
      total: reportsTotal,
      pending: reportsPending,
      reviewed: reportsReviewed,
      dismissed: reportsDismissed,
      createdMs: reportsCreatedMs,
    },
    businessAds: {
      total: adsTotal,
      active: adsActive,
      createdMs: adsCreatedMs,
    },
    warnings,
  };
}

const MCHART_NOTES_SETTINGS_CACHE_KEY = 'malosha_notes_settings_cache_v1';

export const DEFAULT_INSTITUTE_NAME = 'Malosha Development Academy Institute (MDAI)';

export const DEFAULT_MCHART_NOTES_SETTINGS: MchartNotesSettings = {
  notesBgColor: '#F6F4EC',
  notesPaperColor: '#FFFFFF',
  slideCreationMode: 'all',
  allowedCreatorUids: [],
  allowedCreatorEmails: [],
  instituteName: DEFAULT_INSTITUTE_NAME,
  updatedBy: '',
  updatedAt: null,
};

export function sanitizeHexColorValue(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function isColorDarkHex(hex: string): boolean {
  const clean = sanitizeHexColorValue(hex, '#FFFFFF').slice(1);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum < 0.54;
}

export function sanitizeInstituteNameValue(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_INSTITUTE_NAME;
  const trimmed = value.trim().replace(/\s+/g, ' ').slice(0, 140);
  return trimmed.length >= 2 ? trimmed : DEFAULT_INSTITUTE_NAME;
}

export function sanitizeMchartNotesSettings(raw: unknown): MchartNotesSettings {
  const data = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const modeRaw = data.slideCreationMode;
  const slideCreationMode: SlideCreationAccessMode =
    modeRaw === 'owner_only' || modeRaw === 'selected' ? modeRaw : 'all';
  const allowedCreatorUids = Array.isArray(data.allowedCreatorUids)
    ? Array.from(
        new Set(
          data.allowedCreatorUids
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 128)
            .map((v) => v.trim())
        )
      ).slice(0, 200)
    : [];
  const allowedCreatorEmails = Array.from(
    new Set(
      (Array.isArray(data.allowedCreatorEmails) ? data.allowedCreatorEmails : [])
        .filter((v): v is string => typeof v === 'string' && v.trim().length >= 3 && v.trim().length <= 200)
        .map((v) => v.trim().toLowerCase())
    )
  ).slice(0, 200);

  return {
    notesBgColor: sanitizeHexColorValue(
      data.notesBgColor,
      DEFAULT_MCHART_NOTES_SETTINGS.notesBgColor
    ),
    notesPaperColor: sanitizeHexColorValue(
      data.notesPaperColor,
      DEFAULT_MCHART_NOTES_SETTINGS.notesPaperColor
    ),
    slideCreationMode,
    allowedCreatorUids,
    allowedCreatorEmails,
    instituteName: sanitizeInstituteNameValue(data.instituteName),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : '',
    updatedAt: (data.updatedAt as Timestamp | null) || null,
  };
}

export function readCachedMchartNotesSettings(): MchartNotesSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_MCHART_NOTES_SETTINGS };
  try {
    const raw = window.localStorage.getItem(MCHART_NOTES_SETTINGS_CACHE_KEY);
    if (!raw) return { ...DEFAULT_MCHART_NOTES_SETTINGS };
    return sanitizeMchartNotesSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_MCHART_NOTES_SETTINGS };
  }
}

function writeCachedMchartNotesSettings(settings: MchartNotesSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      MCHART_NOTES_SETTINGS_CACHE_KEY,
      JSON.stringify({
        notesBgColor: settings.notesBgColor,
        notesPaperColor: settings.notesPaperColor,
        slideCreationMode: settings.slideCreationMode,
        allowedCreatorUids: settings.allowedCreatorUids,
        allowedCreatorEmails: settings.allowedCreatorEmails,
        instituteName: sanitizeInstituteNameValue(settings.instituteName),
        updatedBy: settings.updatedBy || '',
      })
    );
  } catch {
    // Ignore storage error
  }
}

export function subscribeMchartNotesSettings(
  onUpdate: (settings: MchartNotesSettings) => void
): () => void {
  const ref = doc(db, 'site_settings', 'notes_settings');
  let unsubscribed = false;

  const unsub = onSnapshot(
    ref,
    (snap) => {
      if (unsubscribed) return;
      if (!snap.exists()) {
        if (snap.metadata.fromCache) return;
        const def = { ...DEFAULT_MCHART_NOTES_SETTINGS };
        writeCachedMchartNotesSettings(def);
        onUpdate(def);
        return;
      }
      const clean = sanitizeMchartNotesSettings(snap.data());
      writeCachedMchartNotesSettings(clean);
      onUpdate(clean);
    },
    () => {
      // Keep cached settings on transient error
    }
  );

  return () => {
    unsubscribed = true;
    unsub();
  };
}

export async function saveMchartNotesSettings(
  ownerUid: string,
  next: MchartNotesSettings
): Promise<MchartNotesSettings> {
  const path = 'site_settings/notes_settings';
  const effectiveUid = auth.currentUser?.uid || ownerUid;
  const clean = sanitizeMchartNotesSettings(next);
  const payload = {
    notesBgColor: clean.notesBgColor,
    notesPaperColor: clean.notesPaperColor,
    slideCreationMode: clean.slideCreationMode,
    allowedCreatorUids: clean.allowedCreatorUids,
    allowedCreatorEmails: clean.allowedCreatorEmails,
    instituteName: sanitizeInstituteNameValue(clean.instituteName),
    updatedBy: effectiveUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await commitWithRetry(
      () => setDoc(doc(db, 'site_settings', 'notes_settings'), payload),
      2
    );
    const saved = { ...clean, updatedBy: effectiveUid };
    writeCachedMchartNotesSettings(saved);
    return saved;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function configureCourseLevelLocks(
  courseId: string,
  lockedLevels: Record<string, CourseLevelLockConfig>
): Promise<void> {
  const path = `mchart_courses/${courseId}`;
  const cleanMap = sanitizeCourseLockedLevels(lockedLevels) || {};
  try {
    await commitWithRetry(() =>
      updateDoc(doc(db, 'mchart_courses', courseId), {
        lockedLevels: cleanMap,
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeCourseLevelAccess(
  courseId: string,
  userId: string | null | undefined,
  isAdmin: boolean,
  onUpdate: (records: MchartCourseLevelAccess[]) => void
): () => void {
  if (!courseId || !userId) {
    onUpdate([]);
    return () => {};
  }
  const colRef = collection(db, 'mchart_courses', courseId, 'level_access');
  const q = isAdmin
    ? query(colRef, limit(400))
    : query(colRef, where('userId', '==', userId));

  return onSnapshot(
    q,
    (snap) => {
      const list: MchartCourseLevelAccess[] = snap.docs.map((d) => {
        const data = d.data();
        const st =
          data.status === 'unlocked' || data.status === 'locked' || data.status === 'pending'
            ? data.status
            : 'pending';
        return {
          id: d.id,
          courseId: String(data.courseId || courseId),
          levelNumber: Math.max(1, Math.min(30, Number(data.levelNumber) || 1)),
          userId: String(data.userId || ''),
          userName: String(data.userName || 'Mwanafunzi'),
          status: st,
          paymentReference: String(data.paymentReference || ''),
          createdAt: (data.createdAt as Timestamp | null) || null,
          updatedAt: (data.updatedAt as Timestamp | null) || null,
        };
      });
      onUpdate(list);
    },
    () => {
      onUpdate([]);
    }
  );
}

export async function submitCourseLevelPaymentRequest(
  courseId: string,
  levelNumber: number,
  userId: string,
  userName: string,
  paymentReference: string
): Promise<void> {
  const safeLevel = Math.max(1, Math.min(30, Math.floor(levelNumber)));
  const effectiveUid = auth.currentUser?.uid || userId;
  const accessId = `${safeLevel}_${effectiveUid}`;
  const path = `mchart_courses/${courseId}/level_access/${accessId}`;
  const ref = doc(db, 'mchart_courses', courseId, 'level_access', accessId);
  try {
    await commitWithRetry(() =>
      setDoc(
        ref,
        {
          courseId,
          levelNumber: safeLevel,
          userId: effectiveUid,
          userName: sanitizeTextInput(userName || 'Mwanafunzi', 80) || 'Mwanafunzi',
          status: 'pending',
          paymentReference: sanitizeTextInput(paymentReference, 240),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setCourseLevelMemberAccess(
  courseId: string,
  levelNumber: number,
  userId: string,
  userName: string,
  status: 'unlocked' | 'locked' | 'pending',
  paymentReference?: string
): Promise<void> {
  const safeLevel = Math.max(1, Math.min(30, Math.floor(levelNumber)));
  const accessId = `${safeLevel}_${userId}`;
  const path = `mchart_courses/${courseId}/level_access/${accessId}`;
  const ref = doc(db, 'mchart_courses', courseId, 'level_access', accessId);
  try {
    await commitWithRetry(() =>
      setDoc(
        ref,
        {
          courseId,
          levelNumber: safeLevel,
          userId,
          userName: sanitizeTextInput(userName || 'Mwanafunzi', 80) || 'Mwanafunzi',
          status,
          ...(paymentReference !== undefined
            ? { paymentReference: sanitizeTextInput(paymentReference, 240) }
            : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function recordMchartNoteReadReceipt(
  userId: string,
  userName: string,
  note: MchartNote
): Promise<void> {
  const effectiveUid = auth.currentUser?.uid || userId;
  if (!effectiveUid || !note?.id) return;
  const ref = doc(db, 'mchart_user_reads', effectiveUid);
  const payload: Record<string, unknown> = {
    userId: effectiveUid,
    userName: sanitizeTextInput(userName || 'Mwanafunzi', 80) || 'Mwanafunzi',
    readNoteIds: arrayUnion(note.id),
    lastNoteId: note.id,
    lastNoteTitle: sanitizeTextInput(note.title || 'Slide', 160),
    updatedAt: serverTimestamp(),
  };
  if (note.courseId) {
    payload.lastCourseId = note.courseId;
    payload.lastCourseTitle = sanitizeTextInput(note.courseTitle || 'Course', 160);
    if (typeof note.levelNumber === 'number' && note.levelNumber > 0) {
      payload.lastLevelNumber = Math.floor(note.levelNumber);
    }
    if (typeof note.sessionNumber === 'number' && note.sessionNumber > 0) {
      payload.lastSessionNumber = Math.floor(note.sessionNumber);
    }
  }
  try {
    await setDoc(ref, payload, { merge: true });
  } catch {
    // Non-blocking telemetry receipt — never interrupt reading
  }
}

export async function listAllUserReadReceiptsForOwner(): Promise<MchartUserReadSummary[]> {
  const path = 'mchart_user_reads';
  try {
    const snap = await commitWithRetry(() => getDocs(query(collection(db, path), limit(500))));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        userId: String(data.userId || d.id),
        userName: String(data.userName || 'Mwanafunzi'),
        readNoteIds: Array.isArray(data.readNoteIds)
          ? data.readNoteIds.filter((x): x is string => typeof x === 'string')
          : [],
        lastNoteId: typeof data.lastNoteId === 'string' ? data.lastNoteId : undefined,
        lastNoteTitle: typeof data.lastNoteTitle === 'string' ? data.lastNoteTitle : undefined,
        lastCourseId: typeof data.lastCourseId === 'string' ? data.lastCourseId : undefined,
        lastCourseTitle: typeof data.lastCourseTitle === 'string' ? data.lastCourseTitle : undefined,
        lastLevelNumber: typeof data.lastLevelNumber === 'number' ? data.lastLevelNumber : undefined,
        lastSessionNumber: typeof data.lastSessionNumber === 'number' ? data.lastSessionNumber : undefined,
        updatedAt: (data.updatedAt as Timestamp | null) || null,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ============================================================================
// M-Ai Access Lock, Member Whitelist & Request Management (Owner & Assistant)
// ============================================================================

const AI_ACCESS_CACHE_KEY = 'malosha_ai_access_cache_v1';

function sanitizeAiAccessSettings(raw: unknown): AiAccessSettings {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const lockForOthers = typeof data.lockForOthers === 'boolean' ? data.lockForOthers : true;
  const rawAllowed = Array.isArray(data.allowedUids) ? data.allowedUids : [];
  const allowedSet = new Set<string>();
  for (const item of rawAllowed) {
    if (typeof item === 'string' && item.trim() && item.trim().length <= 128) {
      allowedSet.add(item.trim());
    }
    if (allowedSet.size >= 500) break;
  }
  return {
    lockForOthers,
    allowedUids: Array.from(allowedSet),
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy.slice(0, 128) : 'system',
    updatedAt: (data.updatedAt as Timestamp | null) || null,
  };
}

function readCachedAiAccessSettings(): AiAccessSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_AI_ACCESS_SETTINGS };
  try {
    const raw = window.localStorage.getItem(AI_ACCESS_CACHE_KEY);
    if (!raw) return { ...DEFAULT_AI_ACCESS_SETTINGS };
    return sanitizeAiAccessSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AI_ACCESS_SETTINGS };
  }
}

function writeCachedAiAccessSettings(settings: AiAccessSettings) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      AI_ACCESS_CACHE_KEY,
      JSON.stringify({
        lockForOthers: settings.lockForOthers,
        allowedUids: settings.allowedUids,
        updatedBy: settings.updatedBy,
      })
    );
  } catch {
    // ignore storage quota
  }
}

let sharedAiAccessCurrent: AiAccessSettings = readCachedAiAccessSettings();
const sharedAiAccessSubscribers = new Set<(settings: AiAccessSettings) => void>();
let sharedAiAccessUnsub: (() => void) | null = null;

function broadcastAiAccessSettings(next: AiAccessSettings) {
  sharedAiAccessCurrent = next;
  writeCachedAiAccessSettings(next);
  writeCachedSettingEntry('site_settings/ai_access', next);
  sharedAiAccessSubscribers.forEach((cb) => {
    try {
      cb(next);
    } catch {
      // isolate subscriber errors
    }
  });
}

function ensureSharedAiAccessListener() {
  if (sharedAiAccessUnsub || isFirestoreQuotaCooldownActive()) return;
  sharedAiAccessUnsub = onSnapshot(
    doc(db, 'site_settings', 'ai_access'),
    (snap) => {
      const next = snap.exists()
        ? sanitizeAiAccessSettings(snap.data())
        : { ...DEFAULT_AI_ACCESS_SETTINGS };
      broadcastAiAccessSettings(next);
    },
    (error) => {
      if (isQuotaExceededError(error)) {
        markFirestoreQuotaExceeded(error);
      }
      broadcastAiAccessSettings(readCachedAiAccessSettings());
    }
  );
}

export function subscribeAiAccessSettings(
  onUpdate: (settings: AiAccessSettings) => void
): () => void {
  sharedAiAccessSubscribers.add(onUpdate);
  try {
    onUpdate(sharedAiAccessCurrent);
  } catch {
    // ignore
  }
  ensureSharedAiAccessListener();
  return () => {
    sharedAiAccessSubscribers.delete(onUpdate);
    if (sharedAiAccessSubscribers.size === 0 && sharedAiAccessUnsub) {
      sharedAiAccessUnsub();
      sharedAiAccessUnsub = null;
    }
  };
}

export async function updateAiAccessSettings(
  actorUid: string,
  next: Pick<AiAccessSettings, 'lockForOthers' | 'allowedUids'>
): Promise<AiAccessSettings> {
  const path = 'site_settings/ai_access';
  const clean = sanitizeAiAccessSettings({
    lockForOthers: next.lockForOthers,
    allowedUids: next.allowedUids,
    updatedBy: actorUid,
  });
  const cachedNext: AiAccessSettings = { ...clean, updatedBy: actorUid };
  broadcastAiAccessSettings(cachedNext);
  try {
    await commitWithRetry(() =>
      setDoc(doc(db, 'site_settings', 'ai_access'), {
        lockForOthers: clean.lockForOthers,
        allowedUids: clean.allowedUids.slice(0, 500),
        updatedBy: sanitizeTextInput(actorUid, 128),
        updatedAt: serverTimestamp(),
      })
    );
    return cachedNext;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function toggleMemberAiAccess(
  actorUid: string,
  memberUid: string,
  enable: boolean
): Promise<AiAccessSettings> {
  const cleanMemberUid = sanitizeTextInput(memberUid, 128);
  if (!cleanMemberUid) throw new Error('Kitambulisho cha mwanachama hakipo.');
  const base = sharedAiAccessCurrent || readCachedAiAccessSettings();
  const nextSet = new Set(base.allowedUids || []);
  if (enable) nextSet.add(cleanMemberUid);
  else nextSet.delete(cleanMemberUid);
  return await updateAiAccessSettings(actorUid, {
    lockForOthers: base.lockForOthers,
    allowedUids: Array.from(nextSet).slice(0, 500),
  });
}

function mapAiAccessRequestDoc(id: string, raw: Record<string, unknown>): AiAccessRequest {
  const rawStatus = raw.status;
  const status: AiAccessRequestStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';
  return {
    uid: typeof raw.uid === 'string' && raw.uid ? raw.uid : id,
    displayName: sanitizeTextInput(String(raw.displayName || 'Mwanachama'), 80) || 'Mwanachama',
    photoURL: typeof raw.photoURL === 'string' ? raw.photoURL.slice(0, 500) : '',
    status,
    reason: typeof raw.reason === 'string' ? raw.reason.slice(0, 240) : '',
    requestedAt: (raw.requestedAt as Timestamp | null) || null,
    updatedAt: (raw.updatedAt as Timestamp | null) || null,
    reviewedBy: typeof raw.reviewedBy === 'string' ? raw.reviewedBy.slice(0, 128) : '',
  };
}

export function subscribeMyAiAccessRequest(
  uid: string,
  onUpdate: (req: AiAccessRequest | null) => void
): () => void {
  const cleanUid = sanitizeTextInput(uid, 128);
  if (!cleanUid || isFirestoreQuotaCooldownActive()) {
    onUpdate(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'ai_access_requests', cleanUid),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      onUpdate(mapAiAccessRequestDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      if (isQuotaExceededError(error)) markFirestoreQuotaExceeded(error);
      onUpdate(null);
    }
  );
}

export async function submitAiAccessRequest(
  user: User,
  displayName: string,
  photoURL: string,
  reason = ''
): Promise<void> {
  const path = `ai_access_requests/${user.uid}`;
  const cleanName = sanitizeTextInput(displayName || user.displayName || 'Mwanachama', 80) || 'Mwanachama';
  const cleanPhoto = sanitizeTextInput(photoURL || user.photoURL || '', 500);
  const cleanReason = sanitizeTextInput(reason, 240);
  try {
    await commitWithRetry(() =>
      setDoc(doc(db, 'ai_access_requests', user.uid), {
        uid: user.uid,
        displayName: cleanName,
        photoURL: cleanPhoto,
        status: 'pending',
        reason: cleanReason,
        reviewedBy: '',
        requestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export function subscribeAllAiAccessRequests(
  onUpdate: (list: AiAccessRequest[]) => void
): () => void {
  const path = 'ai_access_requests';
  if (isFirestoreQuotaCooldownActive()) {
    onUpdate([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, path), limit(150)),
    (snap) => {
      const list = snap.docs.map((d) =>
        mapAiAccessRequestDoc(d.id, d.data() as Record<string, unknown>)
      );
      list.sort((a, b) => {
        const orderA = a.status === 'pending' ? 0 : a.status === 'approved' ? 1 : 2;
        const orderB = b.status === 'pending' ? 0 : b.status === 'approved' ? 1 : 2;
        if (orderA !== orderB) return orderA - orderB;
        const ta = a.updatedAt ? a.updatedAt.toMillis() : 0;
        const tb = b.updatedAt ? b.updatedAt.toMillis() : 0;
        return tb - ta;
      });
      onUpdate(list);
    },
    (error) => {
      if (isQuotaExceededError(error)) markFirestoreQuotaExceeded(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function resolveAiAccessRequest(
  requestUid: string,
  reviewerUid: string,
  decision: 'approved' | 'rejected'
): Promise<void> {
  const cleanUid = sanitizeTextInput(requestUid, 128);
  const cleanReviewer = sanitizeTextInput(reviewerUid, 128);
  if (!cleanUid || !cleanReviewer) return;
  const path = `ai_access_requests/${cleanUid}`;
  try {
    await commitWithRetry(() =>
      updateDoc(doc(db, 'ai_access_requests', cleanUid), {
        status: decision,
        reviewedBy: cleanReviewer,
        updatedAt: serverTimestamp(),
      })
    );
    await toggleMemberAiAccess(cleanReviewer, cleanUid, decision === 'approved');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export function subscribeMembersForAccessControl(
  onUpdate: (members: UserProfile[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'users';
  if (isFirestoreQuotaCooldownActive()) {
    onUpdate([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, path), limit(350)),
    (snapshot) => {
      const list: UserProfile[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Mwanachama'),
          username: typeof data.username === 'string' ? data.username : undefined,
          photoURL: String(data.photoURL || ''),
          bio: String(data.bio || ''),
          role: (data.role as UserProfile['role']) || 'member',
          verificationBadge: normalizeVerificationBadge(data.verificationBadge),
          accountStatus: normalizeAccountStatus(data.accountStatus),
          suspendedReason: typeof data.suspendedReason === 'string' ? data.suspendedReason : '',
          suspendedRuleNumber: Number(data.suspendedRuleNumber || 0),
          bannedReason: typeof data.bannedReason === 'string' ? data.bannedReason : '',
          topicsCount: Number(data.topicsCount || 0),
          repliesCount: Number(data.repliesCount || 0),
          followersCount: Number(data.followersCount || 0),
          profileDetailsPublic: Boolean(data.profileDetailsPublic),
          createdAt: (data.createdAt as Timestamp | null) || null,
          updatedAt: (data.updatedAt as Timestamp | null) || null,
        };
      });
      list.sort((a, b) => a.displayName.localeCompare(b.displayName));
      onUpdate(list);
    },
    (error) => {
      if (isQuotaExceededError(error)) markFirestoreQuotaExceeded(error);
      onError?.(error);
    }
  );
}

