import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  auth,
  db,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  isTransientFirestoreError,
  markFirestoreQuotaExceeded,
  whenFirestoreConnected,
} from '../firebase';
import {
  AccountStatus,
  VerificationBadgeType,
  normalizeAccountStatus,
  normalizeVerificationBadge,
} from '../types';
import { isNewsSourceVirtualUid } from '../utils/kijiweniNewsPrefs';

export interface UserIdentitySnapshot {
  displayName: string;
  photoURL: string;
  loaded: boolean;
}

interface UserBadgesContextValue {
  badges: Record<string, VerificationBadgeType>;
  statuses: Record<string, AccountStatus>;
  profiles: Record<string, UserIdentitySnapshot>;
  subscribeUser: (uid: string) => void;
  refreshUser: (uid: string) => void;
  setLocalUserIdentity: (
    uid: string,
    patch: {
      displayName?: string;
      photoURL?: string;
      verificationBadge?: VerificationBadgeType;
      accountStatus?: AccountStatus;
    }
  ) => void;
}

const UserBadgesContext = createContext<UserBadgesContextValue>({
  badges: {},
  statuses: {},
  profiles: {},
  subscribeUser: () => {},
  refreshUser: () => {},
  setLocalUserIdentity: () => {},
});

const VALID_UID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const BADGES_CACHE_KEY = 'malosha_user_badges_cache_v1';
const BADGES_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

interface CachedBadgeEntry {
  displayName: string;
  photoURL: string;
  badge: VerificationBadgeType;
  status: AccountStatus;
  ts: number;
}

function readCachedBadgeEntries(): Record<string, CachedBadgeEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BADGES_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedBadgeEntry>;
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const fresh: Record<string, CachedBadgeEntry> = {};
    for (const [uid, entry] of Object.entries(parsed)) {
      if (entry && typeof entry.ts === 'number' && now - entry.ts < BADGES_CACHE_TTL_MS) {
        fresh[uid] = entry;
      }
    }
    return fresh;
  } catch {
    return {};
  }
}

function writeCachedBadgeEntry(uid: string, entry: CachedBadgeEntry): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readCachedBadgeEntries();
    current[uid] = entry;
    const keys = Object.keys(current);
    if (keys.length > 120) {
      keys
        .sort((a, b) => (current[a]?.ts || 0) - (current[b]?.ts || 0))
        .slice(0, keys.length - 120)
        .forEach((k) => delete current[k]);
    }
    window.localStorage.setItem(BADGES_CACHE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
}

export const UserBadgesProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const initialCacheRef = useRef<Record<string, CachedBadgeEntry> | null>(null);
  if (initialCacheRef.current === null) {
    initialCacheRef.current = readCachedBadgeEntries();
  }
  const [badges, setBadges] = useState<Record<string, VerificationBadgeType>>(() => {
    const map: Record<string, VerificationBadgeType> = {};
    for (const [uid, entry] of Object.entries(initialCacheRef.current || {})) {
      map[uid] = entry.badge;
    }
    return map;
  });
  const [statuses, setStatuses] = useState<Record<string, AccountStatus>>(() => {
    const map: Record<string, AccountStatus> = {};
    for (const [uid, entry] of Object.entries(initialCacheRef.current || {})) {
      map[uid] = entry.status;
    }
    return map;
  });
  const [profiles, setProfiles] = useState<Record<string, UserIdentitySnapshot>>(() => {
    const map: Record<string, UserIdentitySnapshot> = {};
    for (const [uid, entry] of Object.entries(initialCacheRef.current || {})) {
      map[uid] = { displayName: entry.displayName, photoURL: entry.photoURL, loaded: true };
    }
    return map;
  });
  const fetchedRef = useRef<Set<string>>(new Set(Object.keys(initialCacheRef.current || {})));

  const fetchUserRecord = useCallback((uid: string) => {
    if (!uid || !VALID_UID_PATTERN.test(uid) || isNewsSourceVirtualUid(uid)) return;
    if (!auth.currentUser || isFirestoreQuotaCooldownActive()) {
      fetchedRef.current.delete(uid);
      return;
    }
    const path = `users/${uid}`;
    void whenFirestoreConnected
      .then(() => {
        if (!auth.currentUser || isFirestoreQuotaCooldownActive()) {
          fetchedRef.current.delete(uid);
          return null;
        }
        return getDoc(doc(db, 'users', uid));
      })
      .then((snap) => {
        if (!snap) return;
        const data = snap.exists() ? snap.data() : null;
        const badge = data
          ? normalizeVerificationBadge(data.verificationBadge)
          : 'none';
        const status = data
          ? normalizeAccountStatus(data.accountStatus)
          : 'active';
        const nextName =
          data && typeof data.displayName === 'string' ? data.displayName.trim() : '';
        const nextPhoto =
          data && typeof data.photoURL === 'string' ? data.photoURL.trim() : '';
        writeCachedBadgeEntry(uid, {
          displayName: nextName,
          photoURL: nextPhoto,
          badge,
          status,
          ts: Date.now(),
        });
        setBadges((prev) => {
          if (prev[uid] === badge) return prev;
          return { ...prev, [uid]: badge };
        });
        setStatuses((prev) => {
          if (prev[uid] === status) return prev;
          return { ...prev, [uid]: status };
        });
        if (data) {
          setProfiles((prev) => {
            const existing = prev[uid];
            if (
              existing &&
              existing.loaded &&
              existing.displayName === nextName &&
              existing.photoURL === nextPhoto
            ) {
              return prev;
            }
            return {
              ...prev,
              [uid]: {
                displayName: nextName,
                photoURL: nextPhoto,
                loaded: true,
              },
            };
          });
        }
      })
      .catch((error) => {
        if (isQuotaExceededError(error)) {
          markFirestoreQuotaExceeded(error);
          return;
        }
        if (isTransientFirestoreError(error)) {
          fetchedRef.current.delete(uid);
          return;
        }
        console.warn(`Background badge fetch skipped (${path}):`, error);
      });
  }, []);

  const subscribeUser = useCallback(
    (uid: string) => {
      if (!uid || !VALID_UID_PATTERN.test(uid) || isNewsSourceVirtualUid(uid)) return;
      if (!auth.currentUser) return;
      if (fetchedRef.current.has(uid)) return;
      fetchedRef.current.add(uid);
      fetchUserRecord(uid);
    },
    [fetchUserRecord]
  );

  const refreshUser = useCallback(
    (uid: string) => {
      if (!uid || !VALID_UID_PATTERN.test(uid) || isNewsSourceVirtualUid(uid)) return;
      fetchedRef.current.add(uid);
      fetchUserRecord(uid);
    },
    [fetchUserRecord]
  );

  const setLocalUserIdentity = useCallback(
    (
      uid: string,
      patch: {
        displayName?: string;
        photoURL?: string;
        verificationBadge?: VerificationBadgeType;
        accountStatus?: AccountStatus;
      }
    ) => {
      if (!uid || !VALID_UID_PATTERN.test(uid)) return;
      fetchedRef.current.add(uid);

      if (patch.verificationBadge !== undefined) {
        const badge = normalizeVerificationBadge(patch.verificationBadge);
        setBadges((prev) => (prev[uid] === badge ? prev : { ...prev, [uid]: badge }));
      }
      if (patch.accountStatus !== undefined) {
        const status = normalizeAccountStatus(patch.accountStatus);
        setStatuses((prev) => (prev[uid] === status ? prev : { ...prev, [uid]: status }));
      }
      if (patch.displayName !== undefined || patch.photoURL !== undefined) {
        setProfiles((prev) => {
          const existing = prev[uid] || {
            displayName: '',
            photoURL: '',
            loaded: true,
          };
          const nextName =
            patch.displayName !== undefined
              ? patch.displayName.trim()
              : existing.displayName;
          const nextPhoto =
            patch.photoURL !== undefined ? patch.photoURL.trim() : existing.photoURL;
          if (
            existing.loaded &&
            existing.displayName === nextName &&
            existing.photoURL === nextPhoto
          ) {
            return prev;
          }
          return {
            ...prev,
            [uid]: {
              displayName: nextName,
              photoURL: nextPhoto,
              loaded: true,
            },
          };
        });
      }
    },
    []
  );

  return (
    <UserBadgesContext.Provider
      value={{
        badges,
        statuses,
        profiles,
        subscribeUser,
        refreshUser,
        setLocalUserIdentity,
      }}
    >
      {children}
    </UserBadgesContext.Provider>
  );
};

export function useUserBadges(): UserBadgesContextValue {
  return useContext(UserBadgesContext);
}

export function useAuthorBadge(uid?: string | null): VerificationBadgeType {
  const { badges, subscribeUser } = useContext(UserBadgesContext);

  useEffect(() => {
    if (uid) {
      subscribeUser(uid);
    }
  }, [uid, subscribeUser]);

  if (!uid) return 'none';
  return badges[uid] || 'none';
}

export function useAuthorAccountStatus(uid?: string | null): AccountStatus {
  const { statuses, subscribeUser } = useContext(UserBadgesContext);

  useEffect(() => {
    if (uid) {
      subscribeUser(uid);
    }
  }, [uid, subscribeUser]);

  if (!uid) return 'active';
  return statuses[uid] || 'active';
}

export function useAuthorIdentity(
  uid?: string | null,
  fallbackName = 'Mwanachama',
  fallbackPhoto = ''
): { displayName: string; photoURL: string } {
  const { profiles, subscribeUser } = useContext(UserBadgesContext);

  useEffect(() => {
    if (uid) {
      subscribeUser(uid);
    }
  }, [uid, subscribeUser]);

  if (!uid) {
    return {
      displayName: fallbackName || 'Mwanachama',
      photoURL: fallbackPhoto || '',
    };
  }

  const live = profiles[uid];
  if (!live || !live.loaded) {
    return {
      displayName: fallbackName || 'Mwanachama',
      photoURL: fallbackPhoto || '',
    };
  }

  return {
    displayName: live.displayName || fallbackName || 'Mwanachama',
    photoURL: live.photoURL,
  };
}
