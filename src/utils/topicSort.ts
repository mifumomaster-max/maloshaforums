import { SortMode, Topic } from '../types';

function getCreatedMillis(topic: Topic): number {
  return topic.createdAt ? topic.createdAt.toMillis() : Date.now();
}

function getActivityMillis(topic: Topic): number {
  return topic.lastActivityAt ? topic.lastActivityAt.toMillis() : getCreatedMillis(topic);
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function sortTopicsList(
  list: Topic[],
  sortMode: SortMode,
  mixSeed = 1,
  _previousTopId?: string,
  isKijiweni = false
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

  if (isKijiweni) {
    const thirtyMinutesMs = 30 * 60 * 1000;
    const now = Date.now();
    const freshPinned: Topic[] = [];
    const olderPool: Topic[] = [];

    for (const t of list) {
      const created = getCreatedMillis(t);
      if (now - created <= thirtyMinutesMs) {
        freshPinned.push(t);
      } else {
        olderPool.push(t);
      }
    }

    freshPinned.sort((a, b) => {
      const diff = getCreatedMillis(b) - getCreatedMillis(a);
      return diff !== 0 ? diff : b.id.localeCompare(a.id);
    });

    const arrangedOlder = [...olderPool].sort((a, b) => {
      const hashA = stableHash(`${a.id}:${mixSeed}`);
      const hashB = stableHash(`${b.id}:${mixSeed}`);
      return hashA - hashB;
    });

    return [...freshPinned, ...arrangedOlder];
  }

  const newestFirst = [...list].sort((a, b) => {
    const diff = getCreatedMillis(b) - getCreatedMillis(a);
    if (diff !== 0) return diff;
    const actDiff = getActivityMillis(b) - getActivityMillis(a);
    return actDiff !== 0 ? actDiff : b.id.localeCompare(a.id);
  });

  if (sortMode !== 'mixed' || newestFirst.length <= 3) {
    return newestFirst;
  }

  const n = newestFirst.length;
  const q1 = Math.max(1, Math.floor(n * 0.25));
  const q2 = Math.max(q1 + 1, Math.floor(n * 0.5));
  const q3 = Math.max(q2 + 1, Math.floor(n * 0.75));

  const newestBand = newestFirst.slice(0, q1);
  const midNewBand = newestFirst.slice(q1, q2);
  const midOldBand = newestFirst.slice(q2, q3);
  const oldestBand = newestFirst.slice(q3).reverse();

  const arrangeBand = (band: Topic[]) => {
    if (mixSeed <= 1 || band.length <= 1) return band;
    return [...band].sort(
      (a, b) => stableHash(`${a.id}:${mixSeed}`) - stableHash(`${b.id}:${mixSeed}`)
    );
  };

  const buckets = [
    arrangeBand(newestBand),
    arrangeBand(oldestBand),
    arrangeBand(midNewBand),
    arrangeBand(midOldBand),
  ].filter((b) => b.length > 0);

  const mixed: Topic[] = [];
  let round = 0;
  while (mixed.length < n) {
    let addedInRound = false;
    for (const bucket of buckets) {
      if (round < bucket.length) {
        mixed.push(bucket[round]);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return mixed;
}
