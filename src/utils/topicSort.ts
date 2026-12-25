import { KijiweniFeedMixStrategy, SortMode, Topic } from '../types';

export interface KijiweniSortMixOptions {
  customEnabled?: boolean;
  freshWindowMinutes?: number;
  strategy?: KijiweniFeedMixStrategy;
  batchSize?: number;
}

const KIJIWENI_SEEN_STORAGE_PREFIX = 'malosha_kijiweni_seen_ids_v1:';
const KIJIWENI_SEEN_MAX_IDS = 1500;
const THIRTY_MINUTES_MS = 30 * 60 * 1000;

function seenStorageKey(uid?: string | null): string {
  return `${KIJIWENI_SEEN_STORAGE_PREFIX}${uid || 'anon'}`;
}

function readSeenListRaw(uid?: string | null): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(seenStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
  } catch {
    return [];
  }
}

function writeSeenListRaw(uid: string | null | undefined, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      seenStorageKey(uid),
      JSON.stringify(ids.slice(-KIJIWENI_SEEN_MAX_IDS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function readKijiweniSeenIds(uid?: string | null): Set<string> {
  return new Set(readSeenListRaw(uid));
}

export function markKijiweniPostSeen(
  uid: string | null | undefined,
  postId: string
): void {
  if (!postId || typeof window === 'undefined') return;
  const current = readSeenListRaw(uid);
  if (current[current.length - 1] === postId) return;
  const deduped = current.filter((id) => id !== postId);
  deduped.push(postId);
  writeSeenListRaw(uid, deduped);
}

export function resetKijiweniSeenIdsKeepingRecent(
  uid: string | null | undefined,
  keepIds: string[] = []
): Set<string> {
  const cleaned = keepIds.filter((id): id is string => Boolean(id)).slice(-5);
  writeSeenListRaw(uid, cleaned);
  return new Set(cleaned);
}

function getCreatedMillis(topic: Topic, preferNewsPublishedAt = false): number {
  const createdMs = topic.createdAt ? topic.createdAt.toMillis() : 0;
  const pubMs =
    typeof topic.newsPublishedAtMs === 'number' && topic.newsPublishedAtMs > 0
      ? Math.min(topic.newsPublishedAtMs, Date.now())
      : 0;
  if (preferNewsPublishedAt && pubMs > 0) {
    return pubMs;
  }
  return createdMs > 0 ? createdMs : pubMs || Date.now();
}

function getActivityMillis(topic: Topic, preferNewsPublishedAt = false): number {
  return topic.lastActivityAt
    ? topic.lastActivityAt.toMillis()
    : getCreatedMillis(topic, preferNewsPublishedAt);
}

function sortNewestFirst(
  list: Topic[],
  preferNewsPublishedAt = false
): Topic[] {
  return [...list].sort((a, b) => {
    const ca = getCreatedMillis(a, preferNewsPublishedAt);
    const cb = getCreatedMillis(b, preferNewsPublishedAt);
    const diff = cb - ca;
    if (diff !== 0) return diff;
    const pubDiff = (b.newsPublishedAtMs || 0) - (a.newsPublishedAtMs || 0);
    if (pubDiff !== 0) return pubDiff;
    const actDiff = getActivityMillis(b, preferNewsPublishedAt) - getActivityMillis(a, preferNewsPublishedAt);
    return actDiff !== 0 ? actDiff : b.id.localeCompare(a.id);
  });
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function spreadAdjacentAuthors(list: Topic[]): Topic[] {
  if (list.length <= 2) return list;
  const result = [...list];
  for (let i = 1; i < result.length - 1; i += 1) {
    if (result[i].authorId && result[i].authorId === result[i - 1].authorId) {
      let swapIdx = -1;
      for (let j = i + 1; j < Math.min(result.length, i + 6); j += 1) {
        if (result[j].authorId !== result[i - 1].authorId) {
          swapIdx = j;
          break;
        }
      }
      if (swapIdx !== -1) {
        const tmp = result[i];
        result[i] = result[swapIdx];
        result[swapIdx] = tmp;
      }
    }
  }
  return result;
}

function zigzagArrangeBandPool(
  pool: Topic[],
  mixSeed: number,
  avoidTopId?: string,
  batchSize = 1
): Topic[] {
  if (pool.length <= 1) return [...pool];

  const newestFirst = [...pool].sort((a, b) => {
    const diff = getCreatedMillis(b) - getCreatedMillis(a);
    if (diff !== 0) return diff;
    const actDiff = getActivityMillis(b) - getActivityMillis(a);
    return actDiff !== 0 ? actDiff : b.id.localeCompare(a.id);
  });

  const n = newestFirst.length;
  let mixed: Topic[];

  if (n <= 3) {
    mixed = [...newestFirst].sort(
      (a, b) => stableHash(`${a.id}:${mixSeed}`) - stableHash(`${b.id}:${mixSeed}`)
    );
  } else {
    const q1 = Math.max(1, Math.floor(n * 0.25));
    const q2 = Math.max(q1 + 1, Math.floor(n * 0.5));
    const q3 = Math.max(q2 + 1, Math.floor(n * 0.75));

    const newestBand = newestFirst.slice(0, q1);
    const midNewBand = newestFirst.slice(q1, q2);
    const midOldBand = newestFirst.slice(q2, q3);
    // Oldest posts reversed so the very oldest posts get a real comeback turn early
    const oldestBand = newestFirst.slice(q3).reverse();

    const shuffleBand = (band: Topic[]) => {
      if (band.length <= 1) return band;
      return [...band].sort(
        (a, b) => stableHash(`${a.id}:${mixSeed}`) - stableHash(`${b.id}:${mixSeed}`)
      );
    };

    const buckets = [
      shuffleBand(newestBand),
      shuffleBand(oldestBand),
      shuffleBand(midNewBand),
      shuffleBand(midOldBand),
    ].filter((b) => b.length > 0);

    const chunk = Math.max(1, Math.min(100, Math.round(batchSize)));
    mixed = [];
    const offsets = buckets.map(() => 0);
    while (mixed.length < n) {
      let added = false;
      for (let bIdx = 0; bIdx < buckets.length; bIdx += 1) {
        const bucket = buckets[bIdx];
        const start = offsets[bIdx];
        if (start < bucket.length) {
          const end = Math.min(bucket.length, start + chunk);
          for (let k = start; k < end; k += 1) {
            mixed.push(bucket[k]);
          }
          offsets[bIdx] = end;
          added = true;
        }
      }
      if (!added) break;
    }
    mixed = spreadAdjacentAuthors(mixed);
  }

  if (avoidTopId && mixed.length > 1 && mixed[0].id === avoidTopId) {
    const swapIdx = mixed.findIndex((item, idx) => idx > 0 && item.id !== avoidTopId);
    if (swapIdx > 0) {
      const first = mixed[0];
      mixed[0] = mixed[swapIdx];
      mixed[swapIdx] = first;
    }
  }

  return mixed;
}

function arrangeCustomKijiweniPool(
  pool: Topic[],
  mixSeed: number,
  strategy: KijiweniFeedMixStrategy,
  batchSize: number,
  avoidTopId?: string
): Topic[] {
  if (pool.length <= 1) return [...pool];
  const chunk = Math.max(1, Math.min(100, Math.round(batchSize)));

  const newestFirst = [...pool].sort((a, b) => {
    const diff = getCreatedMillis(b) - getCreatedMillis(a);
    if (diff !== 0) return diff;
    const actDiff = getActivityMillis(b) - getActivityMillis(a);
    return actDiff !== 0 ? actDiff : b.id.localeCompare(a.id);
  });

  if (strategy === 'newest_only') {
    return newestFirst;
  }

  if (strategy === 'default_zigzag') {
    return zigzagArrangeBandPool(newestFirst, mixSeed, avoidTopId, chunk);
  }

  let mixed: Topic[] = [];

  if (strategy === 'alternate_new_old' || strategy === 'oldest_comeback_first') {
    const splitIdx = Math.ceil(newestFirst.length / 2);
    const newerHalf = newestFirst.slice(0, splitIdx);
    const olderHalf = newestFirst.slice(splitIdx).reverse();
    const firstPool = strategy === 'oldest_comeback_first' ? olderHalf : newerHalf;
    const secondPool = strategy === 'oldest_comeback_first' ? newerHalf : olderHalf;

    let i = 0;
    let j = 0;
    while (i < firstPool.length || j < secondPool.length) {
      for (let c = 0; c < chunk && i < firstPool.length; c += 1) {
        mixed.push(firstPool[i++]);
      }
      for (let c = 0; c < chunk && j < secondPool.length; c += 1) {
        mixed.push(secondPool[j++]);
      }
    }
  } else if (strategy === 'engagement_interleave') {
    const usedIds = new Set<string>();
    const byEngagement = [...newestFirst].sort((a, b) => {
      const scoreA = (a.upvotesCount || 0) * 2 + (a.repliesCount || 0) * 3;
      const scoreB = (b.upvotesCount || 0) * 2 + (b.repliesCount || 0) * 3;
      if (scoreB !== scoreA) return scoreB - scoreA;
      return getCreatedMillis(b) - getCreatedMillis(a);
    });
    let newsIdx = 0;
    let engIdx = 0;
    while (mixed.length < newestFirst.length) {
      let taken = 0;
      while (newsIdx < newestFirst.length && taken < chunk) {
        const candidate = newestFirst[newsIdx++];
        if (!usedIds.has(candidate.id)) {
          usedIds.add(candidate.id);
          mixed.push(candidate);
          taken += 1;
        }
      }
      while (engIdx < byEngagement.length) {
        const hot = byEngagement[engIdx++];
        if (!usedIds.has(hot.id)) {
          usedIds.add(hot.id);
          mixed.push(hot);
          break;
        }
      }
    }
  } else {
    // batch_rotation: rotate chunks across newest/mid/oldest bands shifted by mixSeed
    const bands = [
      newestFirst.slice(0, Math.max(1, Math.ceil(newestFirst.length / 3))),
      newestFirst.slice(
        Math.max(1, Math.ceil(newestFirst.length / 3)),
        Math.max(2, Math.ceil((newestFirst.length * 2) / 3))
      ),
      newestFirst.slice(Math.max(2, Math.ceil((newestFirst.length * 2) / 3))).reverse(),
    ].filter((b) => b.length > 0);
    const startBand = bands.length > 0 ? mixSeed % bands.length : 0;
    const rotated = [
      ...bands.slice(startBand),
      ...bands.slice(0, startBand),
    ].map((b) =>
      [...b].sort((a, b2) => stableHash(`${a.id}:${mixSeed}`) - stableHash(`${b2.id}:${mixSeed}`))
    );
    const ptrs = rotated.map(() => 0);
    while (mixed.length < newestFirst.length) {
      let progress = false;
      for (let bIdx = 0; bIdx < rotated.length; bIdx += 1) {
        const band = rotated[bIdx];
        for (let k = 0; k < chunk && ptrs[bIdx] < band.length; k += 1) {
          mixed.push(band[ptrs[bIdx]++]);
          progress = true;
        }
      }
      if (!progress) break;
    }
  }

  mixed = spreadAdjacentAuthors(mixed);

  if (avoidTopId && mixed.length > 1 && mixed[0].id === avoidTopId) {
    const swapIdx = mixed.findIndex((item, idx) => idx > 0 && item.id !== avoidTopId);
    if (swapIdx > 0) {
      const first = mixed[0];
      mixed[0] = mixed[swapIdx];
      mixed[swapIdx] = first;
    }
  }

  return mixed;
}

function sortTopicsCore(
  list: Topic[],
  sortMode: SortMode,
  mixSeed = 1,
  previousTopId?: string,
  isKijiweni = false,
  seenIds?: Set<string>,
  mixOptions?: KijiweniSortMixOptions,
  affinityScorer?: (topic: Topic) => number
): Topic[] {
  if (sortMode === 'votes') {
    return [...list].sort((a, b) => {
      const likesDiff = (b.upvotesCount || 0) - (a.upvotesCount || 0);
      if (likesDiff !== 0) {
        return likesDiff;
      }
      const repliesDiff = (b.repliesCount || 0) - (a.repliesCount || 0);
      if (repliesDiff !== 0) {
        return repliesDiff;
      }
      const diff = getCreatedMillis(b) - getCreatedMillis(a);
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });
  }

  if (sortMode === 'oldest') {
    return [...list].sort((a, b) => {
      const diff = getCreatedMillis(a) - getCreatedMillis(b);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });
  }

  // Strictly newest-first on 'newest' sort or Kijiweni feed so latest today posts always appear at the very top
  if (sortMode === 'newest' || isKijiweni) {
    return sortNewestFirst(list, isKijiweni);
  }

  const newestFirst = sortNewestFirst(list, isKijiweni);
  if (sortMode !== 'mixed' || newestFirst.length <= 1) {
    return newestFirst;
  }

  return zigzagArrangeBandPool(newestFirst, mixSeed, previousTopId);
}

export function sortTopicsList(
  list: Topic[],
  sortMode: SortMode,
  mixSeed = 1,
  previousTopId?: string,
  isKijiweni = false,
  seenIds?: Set<string>,
  mixOptions?: KijiweniSortMixOptions,
  affinityScorer?: (topic: Topic) => number
): Topic[] {
  // On Kijiweni, strict chronological newest-first overrides old pinned posts so Today's latest stays #1 at the top
  if (sortMode !== 'newest' || isKijiweni) {
    return sortTopicsCore(
      list,
      sortMode,
      mixSeed,
      previousTopId,
      isKijiweni,
      seenIds,
      mixOptions,
      affinityScorer
    );
  }
  const pinned: Topic[] = [];
  const regular: Topic[] = [];
  for (const t of list) {
    if (t.isPinned) {
      pinned.push(t);
    } else {
      regular.push(t);
    }
  }
  if (pinned.length === 0) {
    return sortTopicsCore(
      list,
      sortMode,
      mixSeed,
      previousTopId,
      isKijiweni,
      seenIds,
      mixOptions,
      affinityScorer
    );
  }
  const sortedPinned = sortNewestFirst(pinned, isKijiweni);
  const sortedRegular = sortTopicsCore(
    regular,
    sortMode,
    mixSeed,
    previousTopId,
    isKijiweni,
    seenIds,
    mixOptions,
    affinityScorer
  );
  return [...sortedPinned, ...sortedRegular];
}
