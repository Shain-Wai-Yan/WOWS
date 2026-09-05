/**
 * Sliding-window rate limiter for the Schema Ai route.
 *
 * Uses a simple INCR + EXPIRE pattern:
 *   - On every request, increment the user's counter key.
 *   - If the key didn't exist yet (count === 1), set a 60-second TTL.
 *   - If the count exceeds the limit, block the request.
 *
 * This is intentionally a leaky design: the window resets hard at TTL
 * expiry rather than sliding per-second. For a 60-second AI rate limit
 * that is perfectly accurate enough and avoids the complexity of a true
 * sliding window (which would need a sorted set per user).
 *
 * Fail-open: if Redis is unconfigured or unreachable, isAiRateLimited()
 * returns false and the request proceeds normally. Redis should never be
 * a hard dependency for a feature that worked before it existed.
 */
import { getRedis } from './client.ts';
import { createHash } from 'node:crypto';

/** Max Schema requests per user per window. */
const AI_RATE_LIMIT = 10;
/** Window length in seconds. */
const WINDOW_SECONDS = 60;
const NEWS_RATE_LIMIT = 12;

/**
 * Returns true if this user has exceeded the AI request rate limit and
 * should receive a 429 response. Returns false when Redis is unavailable
 * (fail-open).
 */
export async function isAiRateLimited(userId: string): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  const key = `rl:ai:${userId}`;

  try {
    const count = await redis.incr(key);
    // Only set the TTL on the first request in a window — EXPIRE on every
    // request would reset the window clock, which is wrong.
    if (count === 1) {
      await redis.expire(key, WINDOW_SECONDS);
    }
    return count > AI_RATE_LIMIT;
  } catch {
    // Redis error — fail open, do not block the request.
    return false;
  }
}

/**
 * Protects the public workstation-news proxy from turning one browser into a
 * fan-out against Finnhub. The key is hashed so proxy-derived client identity
 * never appears in Redis key names.
 */
export async function isWorkstationNewsRateLimited(clientKey: string): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  const identity = createHash('sha256').update(clientKey || 'unknown').digest('hex').slice(0, 24);
  const key = `rl:workstation-news:${identity}`;

  try {
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, WINDOW_SECONDS);
    return count > NEWS_RATE_LIMIT;
  } catch {
    return false;
  }
}

/**
 * Limits how often verification emails can be resent to the same address
 * to prevent email bombing via Server Actions.
 */
export async function isVerificationEmailRateLimited(email: string): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;

  const identity = createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 24);
  const key = `rl:verify-email:${identity}`;

  try {
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, WINDOW_SECONDS);
    return count > 3; // Max 3 requests per minute (matches Better Auth internal rate limit)
  } catch {
    return false;
  }
}
