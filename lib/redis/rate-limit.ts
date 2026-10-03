/**
 * Fixed-window rate limiter for the Schema Ai route.
 *
 * Uses atomic INCR + EXPIRE in Redis:
 *   - On every request, increment the user's counter key.
 *   - If the key didn't exist yet (count === 1), set a 60-second TTL.
 *   - If the count exceeds the limit, block the request.
 *
 * This is intentionally a leaky design: the window resets hard at TTL
 * expiry rather than sliding per-second. For a 60-second AI rate limit
 * that is perfectly accurate enough and avoids the complexity of a true
 * sliding window (which would need a sorted set per user).
 *
 * If Redis is unavailable, AI requests use a bounded per-process fallback.
 * Public news and verification helpers retain their existing fail-open policy.
 */
import { getRedis } from './client.ts';
import { createHash } from 'node:crypto';
import { LocalRateLimiter } from './local-rate-limit.ts';

/** Max Schema requests per user per window. */
const AI_RATE_LIMIT = 10;
/** Window length in seconds. */
const WINDOW_SECONDS = 60;
const NEWS_RATE_LIMIT = 12;
const PAPER_ORDER_RATE_LIMIT = 30;
const fallback = new LocalRateLimiter();
const INCREMENT_WITH_EXPIRY = `
local count = redis.call('INCR', KEYS[1])
if count == 1 or redis.call('TTL', KEYS[1]) < 0 then
  redis.call('EXPIRE', KEYS[1], ARGV[1])
end
return count`;

function localLimit(key: string, limit: number): boolean {
  return fallback.isLimited(key, limit);
}

async function increment(redis: NonNullable<ReturnType<typeof getRedis>>, key: string): Promise<number> {
  return Number(await redis.eval(INCREMENT_WITH_EXPIRY, [key], [String(WINDOW_SECONDS)]));
}

/**
 * Returns true if this user has exceeded the AI request rate limit and
 * should receive a 429 response. Uses a local limit when Redis is unavailable.
 */
export async function isAiRateLimited(userId: string): Promise<boolean> {
  const redis = getRedis();
  const key = `rl:ai:${userId}`;
  if (!redis) return localLimit(key, AI_RATE_LIMIT);

  try {
    const count = await increment(redis, key);
    return count > AI_RATE_LIMIT;
  } catch {
    return localLimit(key, AI_RATE_LIMIT);
  }
}

/**
 * Paper orders fan out to several market-data venues before touching the
 * ledger. Limit submission attempts per account so one authenticated client
 * cannot exhaust exchange quotas or server sockets. Idempotent UI retries are
 * comfortably below this ceiling.
 */
export async function isPaperOrderRateLimited(userId: string): Promise<boolean> {
  const redis = getRedis();
  const key = `rl:paper-order:${userId}`;
  if (!redis) return localLimit(key, PAPER_ORDER_RATE_LIMIT);

  try {
    const count = await increment(redis, key);
    return count > PAPER_ORDER_RATE_LIMIT;
  } catch {
    return localLimit(key, PAPER_ORDER_RATE_LIMIT);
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
    const count = await increment(redis, key);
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
    const count = await increment(redis, key);
    return count > 3; // Max 3 requests per minute (matches Better Auth internal rate limit)
  } catch {
    return false;
  }
}

/**
 * Limits ad-hoc AI news enrichment requests to prevent token drain and quota abuse.
 */
export async function isNewsEnrichRateLimited(clientKey: string): Promise<boolean> {
  const redis = getRedis();
  const identity = createHash('sha256').update(clientKey || 'unknown').digest('hex').slice(0, 24);
  const key = `rl:news-enrich:${identity}`;
  if (!redis) return localLimit(key, AI_RATE_LIMIT);

  try {
    const count = await increment(redis, key);
    return count > AI_RATE_LIMIT;
  } catch {
    return localLimit(key, AI_RATE_LIMIT);
  }
}
