import { createHash } from 'node:crypto';
import type { AnalystContextPlan } from '@/lib/ai-analyst/context-intent';
import { getRedis } from './client';

const CONTEXT_TTL_SECONDS = 30;
const VERSION_TTL_SECONDS = 30 * 24 * 60 * 60;

function userHash(userId: string): string {
  return createHash('sha256').update(userId).digest('hex').slice(0, 20);
}

function planHash(plan: AnalystContextPlan): string {
  return createHash('sha256')
    .update(JSON.stringify({
      scope: plan.scope,
      includeNews: plan.includeNews,
      includeWatchlist: plan.includeWatchlist,
      includePortfolio: plan.includePortfolio,
      newsSymbols: plan.newsSymbols,
    }))
    .digest('hex')
    .slice(0, 20);
}

function versionKey(userId: string): string {
  return `ai:context:version:${userHash(userId)}`;
}

async function cacheKey(userId: string, plan: AnalystContextPlan): Promise<string | null> {
  const redis = getRedis();
  if (!redis) return null;

  const version = await redis.get<number>(versionKey(userId)).catch(() => 0) || 0;
  return `ai:context:${userHash(userId)}:${version}:${planHash(plan)}`;
}

export async function getCachedAiContext(
  userId: string,
  plan: AnalystContextPlan,
): Promise<string | null> {
  const redis = getRedis();
  if (!redis) return null;

  const key = await cacheKey(userId, plan);
  if (!key) return null;
  return redis.get<string>(key).catch(() => null);
}

export async function setCachedAiContext(
  userId: string,
  plan: AnalystContextPlan,
  context: string,
): Promise<void> {
  const redis = getRedis();
  if (!redis || !context) return;

  const key = await cacheKey(userId, plan);
  if (!key) return;
  await redis.set(key, context, { ex: CONTEXT_TTL_SECONDS }).catch(() => {});
}

/** Invalidate all context scopes for one user without scanning Redis keys. */
export async function invalidateAiContextCache(userId: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  await redis
    .incr(versionKey(userId))
    .then(() => redis.expire(versionKey(userId), VERSION_TTL_SECONDS))
    .catch(() => {});
}
