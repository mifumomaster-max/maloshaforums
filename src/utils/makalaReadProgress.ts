export interface MakalaReadProgressEntry {
  topicId: string;
  title: string;
  coverImage?: string;
  section?: string;
  scrollY: number;
  progressPct: number;
  updatedAtMs: number;
}

const MAKALA_PROGRESS_PREFIX = 'malosha_makala_read_progress_v1__';
const MAX_SAVED_ARTICLES = 25;

function storageKeyForUser(userUid: string | null | undefined): string {
  return `${MAKALA_PROGRESS_PREFIX}${userUid || 'guest'}`;
}

export function loadAllMakalaReadProgress(
  userUid: string | null | undefined
): MakalaReadProgressEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKeyForUser(userUid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MakalaReadProgressEntry =>
          Boolean(item) &&
          typeof item.topicId === 'string' &&
          typeof item.scrollY === 'number' &&
          item.scrollY > 0
      )
      .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
  } catch {
    return [];
  }
}

export function getLatestMakalaReadProgress(
  userUid: string | null | undefined
): MakalaReadProgressEntry | null {
  const list = loadAllMakalaReadProgress(userUid);
  return list[0] || null;
}

export function getMakalaTopicReadProgress(
  userUid: string | null | undefined,
  topicId: string
): MakalaReadProgressEntry | null {
  if (!topicId) return null;
  const list = loadAllMakalaReadProgress(userUid);
  return list.find((item) => item.topicId === topicId) || null;
}

export function saveMakalaReadProgress(
  userUid: string | null | undefined,
  entry: MakalaReadProgressEntry
): void {
  if (typeof window === 'undefined' || !entry.topicId) return;
  if (!Number.isFinite(entry.scrollY) || entry.scrollY < 90) return;

  try {
    const existing = loadAllMakalaReadProgress(userUid).filter(
      (item) => item.topicId !== entry.topicId
    );
    const next: MakalaReadProgressEntry[] = [
      {
        topicId: entry.topicId,
        title: (entry.title || '').slice(0, 220),
        coverImage: entry.coverImage || '',
        section: entry.section || '',
        scrollY: Math.round(entry.scrollY),
        progressPct: Math.min(100, Math.max(1, Math.round(entry.progressPct || 1))),
        updatedAtMs: entry.updatedAtMs || Date.now(),
      },
      ...existing,
    ].slice(0, MAX_SAVED_ARTICLES);
    window.localStorage.setItem(storageKeyForUser(userUid), JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearMakalaReadProgress(
  userUid: string | null | undefined,
  topicId?: string
): void {
  if (typeof window === 'undefined') return;
  try {
    if (!topicId) {
      window.localStorage.removeItem(storageKeyForUser(userUid));
      return;
    }
    const filtered = loadAllMakalaReadProgress(userUid).filter(
      (item) => item.topicId !== topicId
    );
    window.localStorage.setItem(storageKeyForUser(userUid), JSON.stringify(filtered));
  } catch {
    // Ignore
  }
}
