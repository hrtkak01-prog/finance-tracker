import type { BucketId } from './types';

/** Change one bucket by `delta` points and take it from (or give it to) another so the total stays 100. */
export function adjustSplit(split: Record<BucketId, number>, id: BucketId, delta: number): Record<BucketId, number> {
  const next = { ...split };
  const room = delta > 0 ? 100 - next[id] : next[id];
  const d = Math.sign(delta) * Math.min(Math.abs(delta), room);
  if (!d) return split;
  const others = (Object.keys(next) as BucketId[]).filter((k) => k !== id);
  if (d > 0) {
    // take from the biggest other bucket
    let left = d;
    for (const k of others.sort((x, y) => next[y] - next[x])) {
      const t = Math.min(left, next[k]);
      next[k] -= t;
      left -= t;
      if (left <= 0) break;
    }
    next[id] += d - left;
  } else {
    next[id] += d;
    next[id === 'sav' ? 'buf' : 'sav'] -= d;
  }
  return next;
}
