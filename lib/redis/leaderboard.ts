/**
 * Paper-trading leaderboard backed by a Redis Sorted Set.
 *
 * Sorted Sets are Redis's native leaderboard primitive: scores are kept
 * ordered automatically, ZADD is idempotent (overwrites the previous score
 * for a member), and ZRANGE with REV returns the top-N in O(log N + N).
 *
 * Score is the user's total return percent (e.g. +24.5 or -3.2). Negative
 * returns are fully supported — Sorted Sets handle floating-point scores
 * including negatives.
 *
 * No TTL on the key: the leaderboard persists until explicitly cleared or
 * the Upstash database is reset. Scores are refreshed on every paper-trading
 * sweep, so the set always reflects the most recent completed sweep per user.
 *
 * Fail-open: all functions are silent no-ops when Redis is unavailable.
 */
import { getRedis } from './client.ts';

const KEY = 'leaderboard:paper';

/** Upsert a user's total return percent into the leaderboard. */
export async function updateLeaderboardScore(
  userId: string,
  totalReturnPercent: number,
): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await redis.zadd(KEY, { score: totalReturnPercent, member: userId }).catch(() => {});
}

/**
 * Returns up to `count` entries, highest return first.
 * Each entry is { userId, score }.
 */
export async function getTopLeaderboard(
  count = 100,
): Promise<Array<{ userId: string; score: number }>> {
  const redis = getRedis();
  if (!redis) return [];

  // ZRANGE with REV:true and WITHSCORES:true returns alternating [member, score, ...]
  // @upstash/redis returns typed tuples when withScores is passed.
  const results = await redis
    .zrange<string[]>(KEY, 0, count - 1, { rev: true, withScores: true })
    .catch(() => [] as string[]);

  const out: Array<{ userId: string; score: number }> = [];
  for (let i = 0; i + 1 < results.length; i += 2) {
    out.push({ userId: results[i], score: Number(results[i + 1]) });
  }
  return out;
}

/**
 * Returns the user's 1-indexed rank (1 = best), or null when Redis is
 * unavailable or the user has no score yet.
 */
export async function getUserRank(userId: string): Promise<number | null> {
  const redis = getRedis();
  if (!redis) return null;
  // ZREVRANK: 0 = highest score (best return), so add 1 for 1-indexed display.
  const rank = await redis.zrevrank(KEY, userId).catch(() => null);
  return rank !== null ? rank + 1 : null;
}

/** Remove a user from the leaderboard (e.g. on account deletion). */
export async function removeFromLeaderboard(userId: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await redis.zrem(KEY, userId).catch(() => {});
}
