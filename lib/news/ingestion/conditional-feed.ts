import { getRedis } from '../../redis/client.ts';
import { readBoundedResponseText } from './bounded-response.ts';
import { fetchFeedResultOnce, type FeedCache } from './feed-cache.ts';

export const CONDITIONAL_CACHE_SECONDS = 6 * 3600;
export const DEFAULT_RSS_USER_AGENT = 'Mozilla/5.0 (compatible; WOWSTerminal/1.0; +https://wows.finance)';
export const DEFAULT_RSS_ACCEPT = 'application/rss+xml, application/xml, text/xml, application/atom+xml, */*';
export const DEFAULT_SHARED_UPSTREAM_TIMEOUT_MS = 8000;
export const DEFAULT_REDIS_TIMEOUT_MS = 1500;
const SHARED_STREAM_MAX_BYTES = 2 * 1024 * 1024;

export interface ConditionalValidators {
  etag?: string;
  lastModified?: string;
}

export interface ConditionalFeedResult<TCached> {
  cached: TCached | null;
  xmlText: string | null;
  save: (buildPayload: (validators: ConditionalValidators) => TCached) => Promise<void>;
}

export type ConditionalFetchInit = Omit<RequestInit, 'headers' | 'signal'> & {
  next?: { revalidate?: number | false; tags?: string[] };
};

export function isConditionalRssEnabled(sourceId: string): boolean {
  return (process.env.NEWS_CONDITIONAL_RSS_SOURCE_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
    .includes(sourceId);
}

function abortReason(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('The operation was aborted', 'AbortError');
}

function awaitWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    promise.catch(() => undefined);
    return Promise.reject(abortReason(signal));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      promise.catch(() => undefined);
      reject(abortReason(signal));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

async function runBoundedRedisOp<T>(
  run: () => Promise<T>,
  fallback: T,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<T> {
  if (signal.aborted) throw abortReason(signal);
  let settled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const opPromise = Promise.resolve().then(run);
  // Prevent late rejections after timeout or caller cancellation from leaking unhandledRejection.
  opPromise.catch(() => undefined);

  return new Promise<T>((resolve, reject) => {
    const cleanup = () => {
      if (timer !== undefined) clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(abortReason(signal));
    };

    signal.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(fallback);
    }, timeoutMs);

    opPromise.then(
      (value) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(fallback);
      },
    );
  });
}

function buildRequestSignature(
  url: string,
  headers: Record<string, string>,
  fetchInit: ConditionalFetchInit | undefined,
  cached?: ConditionalValidators | null,
): string {
  const normalizedHeaders = Object.entries(headers)
    .filter(([key]) => {
      const lower = key.toLowerCase();
      return lower !== 'if-none-match' && lower !== 'if-modified-since';
    })
    .map(([key, value]) => [key.toLowerCase(), value] as const)
    .sort(([a], [b]) => a.localeCompare(b));

  const normalizedInit = {
    cache: fetchInit?.cache ?? null,
    credentials: fetchInit?.credentials ?? null,
    mode: fetchInit?.mode ?? null,
    redirect: fetchInit?.redirect ?? null,
    next: fetchInit?.next ?? null,
  };

  const validatorSig = cached
    ? `cond:${cached.etag ?? ''}\0${cached.lastModified ?? ''}`
    : 'cold';

  return JSON.stringify([url, normalizedHeaders, normalizedInit, validatorSig]);
}

async function refreshRedisTtl(
  redis: NonNullable<ReturnType<typeof getRedis>>,
  redisKey: string,
  ttlSeconds: number,
  signal: AbortSignal,
  redisTimeoutMs: number,
): Promise<void> {
  if (typeof redis.expire !== 'function') return;
  // Never fall back to SET after an EXPIRE miss/error: a concurrent writer may have stored a newer ETag.
  await runBoundedRedisOp(
    () => redis.expire(redisKey, ttlSeconds),
    0,
    signal,
    redisTimeoutMs,
  );
}

export async function fetchConditionalFeed<TCached extends ConditionalValidators>(options: {
  sourceId: string;
  url: string;
  redisKey: string;
  feedCache?: FeedCache;
  headers: Record<string, string>;
  signal: AbortSignal;
  fetchInit?: ConditionalFetchInit;
  maxBytes?: number;
  sizeLimitMessage?: string;
  validateCached: (stored: unknown) => stored is TCached;
  ttlSeconds?: number;
  upstreamTimeoutMs?: number;
  redisTimeoutMs?: number;
}): Promise<ConditionalFeedResult<TCached>> {
  const {
    sourceId,
    url,
    redisKey,
    feedCache,
    headers,
    signal,
    fetchInit,
    maxBytes = SHARED_STREAM_MAX_BYTES,
    sizeLimitMessage = 'Feed exceeds size limit',
    validateCached,
    ttlSeconds = CONDITIONAL_CACHE_SECONDS,
    upstreamTimeoutMs = DEFAULT_SHARED_UPSTREAM_TIMEOUT_MS,
    redisTimeoutMs = DEFAULT_REDIS_TIMEOUT_MS,
  } = options;

  const pilot = isConditionalRssEnabled(sourceId);
  const redis = pilot ? getRedis() : null;
  const noopSave = async () => undefined;

  const stored = redis
    ? await runBoundedRedisOp(
        () => redis.get<TCached>(redisKey),
        null,
        signal,
        redisTimeoutMs,
      )
    : null;
  const cached = validateCached(stored) ? stored : null;
  signal.throwIfAborted();

  const effectiveTimeoutMs = upstreamTimeoutMs;
  const streamMaxBytes = feedCache ? Math.max(maxBytes, SHARED_STREAM_MAX_BYTES) : maxBytes;
  const flightKey = buildRequestSignature(url, headers, fetchInit, cached);

  const sharedPromise = fetchFeedResultOnce(feedCache, flightKey, async () => {
    const upstreamController = new AbortController();
    const timer = setTimeout(
      () => upstreamController.abort(new DOMException('The operation was aborted', 'TimeoutError')),
      effectiveTimeoutMs,
    );
    const fetchSignal = feedCache
      ? upstreamController.signal
      : AbortSignal.any([signal, upstreamController.signal]);

    const doFetch = (validators?: ConditionalValidators | null) =>
      fetch(url, {
        ...fetchInit,
        headers: {
          ...headers,
          ...(validators?.etag ? { 'If-None-Match': validators.etag } : {}),
          ...(validators?.lastModified ? { 'If-Modified-Since': validators.lastModified } : {}),
        },
        signal: fetchSignal,
      });

    try {
      const response = await doFetch(cached);
      if (response.status === 304 && cached) {
        return { status: 304, xmlText: null };
      }
      const finalResponse = response.status === 304 ? await doFetch() : response;
      if (!finalResponse.ok) {
        throw new Error(
          `HTTP ${finalResponse.status}${finalResponse.statusText ? ` ${finalResponse.statusText}` : ''}`,
        );
      }
      const etag = finalResponse.headers?.get('etag') || undefined;
      const lastModified = finalResponse.headers?.get('last-modified') || undefined;
      const xmlText = await readBoundedResponseText(finalResponse, streamMaxBytes);
      return { status: 200, xmlText, etag, lastModified };
    } finally {
      clearTimeout(timer);
    }
  });

  const outcome = await awaitWithAbort(sharedPromise, signal);

  if (outcome.status === 304 && cached && redis) {
    await refreshRedisTtl(redis, redisKey, ttlSeconds, signal, redisTimeoutMs);
    return { cached, xmlText: null, save: noopSave };
  }

  const xmlText = outcome.xmlText ?? '';
  if (Buffer.byteLength(xmlText, 'utf8') > maxBytes) {
    throw new Error(sizeLimitMessage);
  }

  const validators: ConditionalValidators | undefined =
    outcome.etag || outcome.lastModified
      ? { etag: outcome.etag, lastModified: outcome.lastModified }
      : undefined;

  return {
    cached: null,
    xmlText,
    save: async (buildPayload) => {
      if (!redis || !validators) return;
      await runBoundedRedisOp(
        () => redis.set(redisKey, buildPayload(validators), { ex: ttlSeconds }),
        undefined,
        signal,
        redisTimeoutMs,
      );
    },
  };
}
