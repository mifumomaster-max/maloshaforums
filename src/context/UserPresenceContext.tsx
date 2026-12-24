import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreQuotaCooldownActive,
  isQuotaExceededError,
  markFirestoreQuotaExceeded,
  OperationType,
  whenFirestoreConnected,
} from '../firebase';
import { writeUserPresence } from '../services/forumService';
import { PresenceArea, UserPresence } from '../types';

const ONLINE_TTL_MS = 260_000;
const TYPING_TTL_MS = 10_000;
const HEARTBEAT_INTERVAL_MS = 180_000;

interface UserPresenceContextValue {
  onlineUsers: UserPresence[];
  onlineCount: number;
  isUserOnline: (uid?: string | null) => boolean;
  typingUsersInMchart: UserPresence[];
  getDirectPartnerTyping: (partnerUid?: string | null, chatId?: string | null) => boolean;
  getTopicCommentTypingUsers: (topicId?: string | null) => UserPresence[];
  setMchartTyping: (isTyping: boolean, replyingToName?: string, typingChatId?: string) => void;
  markOfflineNow: () => Promise<void>;
}

const UserPresenceContext = createContext<UserPresenceContextValue>({
  onlineUsers: [],
  onlineCount: 0,
  isUserOnline: () => false,
  typingUsersInMchart: [],
  getDirectPartnerTyping: () => false,
  getTopicCommentTypingUsers: () => [],
  setMchartTyping: () => {},
  markOfflineNow: async () => {},
});

interface UserPresenceProviderProps {
  authReady: boolean;
  userUid: string | null;
  displayName: string;
  activeArea: PresenceArea;
  isSuspended?: boolean;
  children: React.ReactNode;
}

export const UserPresenceProvider: React.FC<UserPresenceProviderProps> = ({
  authReady,
  userUid,
  displayName,
  activeArea,
  isSuspended = false,
  children,
}) => {
  const [rawOnlineDocs, setRawOnlineDocs] = useState<UserPresence[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const typingStateRef = useRef<{
    active: boolean;
    replyingToName: string;
    typingChatId: string;
    lastSentAt: number;
  }>({
    active: false,
    replyingToName: '',
    typingChatId: '',
    lastSentAt: 0,
  });
  const lastParamsRef = useRef({ userUid, displayName, activeArea, isSuspended });

  useEffect(() => {
    lastParamsRef.current = { userUid, displayName, activeArea, isSuspended };
  }, [userUid, displayName, activeArea, isSuspended]);

  // Periodic clock tick to expire stale online / typing markers cleanly
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 5_000);
    return () => window.clearInterval(timer);
  }, []);

  // Single real-time subscription to currently online members (ONLY when inside Mchat to preserve Spark reads)
  useEffect(() => {
    if (!authReady || !userUid || activeArea !== 'mchart' || isFirestoreQuotaCooldownActive()) {
      setRawOnlineDocs([]);
      return;
    }
    const path = 'user_presence';
    const q = query(collection(db, path), where('isOnline', '==', true), limit(50));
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

    const startSubscription = () => {
      if (disposed) return;
      clearRetry();
      if (activeUnsub) {
        activeUnsub();
        activeUnsub = null;
      }
      activeUnsub = onSnapshot(
        q,
        (snapshot) => {
          retryCount = 0;
          const list: UserPresence[] = snapshot.docs.map((d) => {
            const data = d.data();
            return {
              uid: String(data.uid || d.id),
              displayName: String(data.displayName || 'Mwanachama'),
              photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
              isOnline: Boolean(data.isOnline),
              isTypingInMchart: Boolean(data.isTypingInMchart),
              typingChatId: typeof data.typingChatId === 'string' ? data.typingChatId : '',
              replyingToName: typeof data.replyingToName === 'string' ? data.replyingToName : '',
              activeArea:
                data.activeArea === 'kijiweni' ||
                data.activeArea === 'video' ||
                data.activeArea === 'fursa' ||
                data.activeArea === 'makala' ||
                data.activeArea === 'mchart' ||
                data.activeArea === 'votes' ||
                data.activeArea === 'profile'
                  ? data.activeArea
                  : 'forum',
              lastSeenAt: data.lastSeenAt || null,
              typingUpdatedAt: data.typingUpdatedAt || null,
              updatedAt: data.updatedAt || null,
            };
          });
          setRawOnlineDocs(list);
          setNowMs(Date.now());
        },
        (error) => {
          if (disposed) return;
          if (isQuotaExceededError(error)) {
            markFirestoreQuotaExceeded(error);
            return;
          }
          if (error && (error as { code?: string }).code === 'permission-denied') {
            handleFirestoreError(error, OperationType.LIST, path);
            return;
          }
          retryCount = Math.min(retryCount + 1, 5);
          const delayMs = Math.min(30_000, 2000 * Math.pow(2, retryCount - 1));
          clearRetry();
          retryTimer = window.setTimeout(() => {
            startSubscription();
          }, delayMs);
        }
      );
    };

    startSubscription();

    const handleResume = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        if (isFirestoreQuotaCooldownActive()) return;
        if (!activeUnsub || retryTimer !== null) {
          retryCount = 0;
          startSubscription();
        }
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
  }, [authReady, userUid, activeArea]);

  // Heartbeat + visibility presence writer for signed-in active user
  useEffect(() => {
    if (!authReady || !userUid) return;
    let cancelled = false;

    const canWriteAsUser = () =>
      Boolean(auth.currentUser && auth.currentUser.uid === userUid && !auth.currentUser.isAnonymous);

    let resumeTimer: number | null = null;
    let lastWrittenSig = '';
    let lastWrittenAt = 0;

    const syncOnline = (force = false) => {
      if (cancelled || !canWriteAsUser()) return;
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const shouldBeOnline = !isSuspended && !hidden && !offline;

      if (!shouldBeOnline) {
        typingStateRef.current.active = false;
        typingStateRef.current.replyingToName = '';
        typingStateRef.current.typingChatId = '';
      }

      const keepTopicTyping = typingStateRef.current.typingChatId.startsWith('topic:');
      const isTypingNow =
        shouldBeOnline &&
        typingStateRef.current.active &&
        (activeArea === 'mchart' || keepTopicTyping);
      const typingChatIdNow = shouldBeOnline ? typingStateRef.current.typingChatId : '';
      const replyingNow = shouldBeOnline ? typingStateRef.current.replyingToName : '';
      const nextSig = `${shouldBeOnline ? 1 : 0}|${isTypingNow ? 1 : 0}|${typingChatIdNow}|${replyingNow}|${activeArea}`;
      const now = Date.now();
      if (!force && nextSig === lastWrittenSig && now - lastWrittenAt < HEARTBEAT_INTERVAL_MS - 10_000) {
        return;
      }
      lastWrittenSig = nextSig;
      lastWrittenAt = now;

      void writeUserPresence(userUid, {
        displayName,
        isOnline: shouldBeOnline,
        isTypingInMchart: isTypingNow,
        typingChatId: typingChatIdNow,
        replyingToName: replyingNow,
        activeArea,
      }).catch(() => {});
    };

    const scheduleSyncOnline = (delayMs = 700) => {
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        resumeTimer = null;
        syncOnline(false);
      }, delayMs);
    };

    void whenFirestoreConnected.then(() => {
      if (!cancelled) {
        syncOnline(true);
      }
    });

    const heartbeat = window.setInterval(() => {
      if (
        lastParamsRef.current.activeArea === 'mchart' &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        syncOnline(true);
      }
    }, HEARTBEAT_INTERVAL_MS);

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        if (resumeTimer !== null) {
          window.clearTimeout(resumeTimer);
          resumeTimer = null;
        }
        syncOnline(false);
      } else {
        scheduleSyncOnline(700);
      }
    };
    const handleOnline = () => scheduleSyncOnline(1000);
    const handleOffline = () => {
      if (resumeTimer !== null) {
        window.clearTimeout(resumeTimer);
        resumeTimer = null;
      }
      typingStateRef.current.active = false;
      typingStateRef.current.typingChatId = '';
      lastWrittenSig = '';
      if (!canWriteAsUser()) return;
      void writeUserPresence(userUid, {
        displayName,
        isOnline: false,
        isTypingInMchart: false,
        typingChatId: '',
        replyingToName: '',
        activeArea,
      }).catch(() => {});
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      cancelled = true;
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [authReady, userUid, displayName, activeArea, isSuspended]);

  // Immediate Mchart typing signal setter (throttled when staying true)
  const setMchartTyping = useCallback(
    (isTyping: boolean, replyingToName = '', typingChatId = 'group') => {
      const { userUid: uid, displayName: name, activeArea: area, isSuspended: susp } =
        lastParamsRef.current;
      if (!uid || susp) return;
      if (!auth.currentUser || auth.currentUser.uid !== uid || auth.currentUser.isAnonymous) return;

      const now = Date.now();
      const cleanReply = isTyping ? replyingToName.trim() : '';
      const cleanChatId = isTyping ? (typingChatId || 'group').trim() : '';
      const changed =
        typingStateRef.current.active !== isTyping ||
        typingStateRef.current.replyingToName !== cleanReply ||
        typingStateRef.current.typingChatId !== cleanChatId;

      // Throttle repeated "still typing" refreshes to once per 2.2s
      if (!changed && isTyping && now - typingStateRef.current.lastSentAt < 2200) {
        return;
      }

      typingStateRef.current = {
        active: isTyping,
        replyingToName: cleanReply,
        typingChatId: cleanChatId,
        lastSentAt: now,
      };

      void writeUserPresence(uid, {
        displayName: name,
        isOnline: true,
        isTypingInMchart: isTyping,
        typingChatId: cleanChatId,
        replyingToName: cleanReply,
        activeArea: area,
      }).catch(() => {});
    },
    []
  );

  const markOfflineNow = useCallback(async () => {
    const { userUid: uid, displayName: name, activeArea: area } = lastParamsRef.current;
    typingStateRef.current = { active: false, replyingToName: '', typingChatId: '', lastSentAt: 0 };
    if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || auth.currentUser.isAnonymous) {
      return;
    }
    await writeUserPresence(uid, {
      displayName: name,
      isOnline: false,
      isTypingInMchart: false,
      typingChatId: '',
      replyingToName: '',
      activeArea: area,
    }).catch(() => {});
  }, []);

  const onlineUsers = useMemo(() => {
    return rawOnlineDocs.filter((p) => {
      if (!p.isOnline) return false;
      const seenMs = p.lastSeenAt ? p.lastSeenAt.toMillis() : nowMs;
      return nowMs - seenMs <= ONLINE_TTL_MS;
    });
  }, [rawOnlineDocs, nowMs]);

  const onlineUidSet = useMemo(() => {
    const set = new Set<string>();
    onlineUsers.forEach((u) => set.add(u.uid));
    if (
      userUid &&
      !isSuspended &&
      typeof navigator !== 'undefined' &&
      navigator.onLine !== false &&
      (typeof document === 'undefined' || document.visibilityState === 'visible')
    ) {
      set.add(userUid);
    }
    return set;
  }, [onlineUsers, userUid, isSuspended]);

  const isUserOnline = useCallback(
    (uid?: string | null) => {
      if (!uid) return false;
      return onlineUidSet.has(uid);
    },
    [onlineUidSet]
  );

  const typingUsersInMchart = useMemo(() => {
    return onlineUsers.filter((p) => {
      if (!p.isTypingInMchart) return false;
      if (userUid && p.uid === userUid) return false;
      if (p.typingChatId && p.typingChatId !== 'group') return false;
      const typedMs = p.typingUpdatedAt ? p.typingUpdatedAt.toMillis() : nowMs;
      return nowMs - typedMs <= TYPING_TTL_MS;
    });
  }, [onlineUsers, userUid, nowMs]);

  const getDirectPartnerTyping = useCallback(
    (partnerUid?: string | null, chatId?: string | null): boolean => {
      if (!partnerUid || !chatId) return false;
      const docMatch = onlineUsers.find((p) => p.uid === partnerUid);
      if (!docMatch || !docMatch.isTypingInMchart) return false;
      if (docMatch.typingChatId !== chatId) return false;
      const typedMs = docMatch.typingUpdatedAt ? docMatch.typingUpdatedAt.toMillis() : nowMs;
      return nowMs - typedMs <= TYPING_TTL_MS;
    },
    [onlineUsers, nowMs]
  );

  const getTopicCommentTypingUsers = useCallback(
    (topicId?: string | null): UserPresence[] => {
      if (!topicId) return [];
      const expectedChatId = `topic:${topicId}`;
      return onlineUsers.filter((p) => {
        if (!p.isTypingInMchart) return false;
        if (userUid && p.uid === userUid) return false;
        if (p.typingChatId !== expectedChatId) return false;
        const typedMs = p.typingUpdatedAt ? p.typingUpdatedAt.toMillis() : nowMs;
        return nowMs - typedMs <= TYPING_TTL_MS;
      });
    },
    [onlineUsers, userUid, nowMs]
  );

  const value = useMemo<UserPresenceContextValue>(
    () => ({
      onlineUsers,
      onlineCount: onlineUidSet.size,
      isUserOnline,
      typingUsersInMchart,
      getDirectPartnerTyping,
      getTopicCommentTypingUsers,
      setMchartTyping,
      markOfflineNow,
    }),
    [
      onlineUsers,
      onlineUidSet.size,
      isUserOnline,
      typingUsersInMchart,
      getDirectPartnerTyping,
      getTopicCommentTypingUsers,
      setMchartTyping,
      markOfflineNow,
    ]
  );

  return <UserPresenceContext.Provider value={value}>{children}</UserPresenceContext.Provider>;
};

export function useUserPresence(): UserPresenceContextValue {
  return useContext(UserPresenceContext);
}

export function useUserOnline(uid?: string | null): boolean {
  const { isUserOnline } = useContext(UserPresenceContext);
  return isUserOnline(uid);
}
