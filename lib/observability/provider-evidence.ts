export const OBSERVED_PROVIDERS = [
  'finnhub',
  'yahoo_finance',
  'alpaca',
  'binance',
  'coingecko',
  'cloudflare',
  'inngest',
  'resend',
  'gemini',
  'groq',
  'turso',
  'redis',
] as const;

export type ObservedProvider = (typeof OBSERVED_PROVIDERS)[number];
export type ProviderHealth = 1 | 0 | -1 | -2;
export type QuotaConfidence = 'reported' | 'estimated' | 'unavailable';

export type ProviderEvidence = {
  configured: boolean;
  lastAttemptSeconds?: number;
  lastSuccessSeconds?: number;
  lastFailureSeconds?: number;
  reportedQuotaAtSeconds?: number;
  estimatedRequests?: number;
};

const PROVIDER_LABELS = new Set<string>([...OBSERVED_PROVIDERS, 'ai_cache', 'none', 'cache']);
const QUOTA_KINDS = new Set([
  'emails_daily_email',
  'emails_daily_e_mail',
  'emails_monthly_email',
  'emails_monthly_e_mail',
  'requests_per_second_email',
  'requests_per_second_e_mail',
]);

export function normalizeProvider(value: string): string {
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
  return PROVIDER_LABELS.has(normalized) ? normalized : 'other';
}

export function normalizeQuotaKind(value: string): string {
  const normalized = value.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_');
  return QUOTA_KINDS.has(normalized) ? normalized : 'other';
}

const DEFAULT_HEALTH_FRESHNESS_SECONDS = 15 * 60;
const DEFAULT_REPORTED_QUOTA_FRESHNESS_SECONDS = 36 * 60 * 60;

function fresh(timestamp: number | undefined, nowSeconds: number, maximumAgeSeconds: number): boolean {
  return typeof timestamp === 'number'
    && timestamp <= nowSeconds + 60
    && nowSeconds - timestamp <= maximumAgeSeconds;
}

/**
 * Converts durable, bounded provider evidence into the public metrics contract.
 * A missing observation never becomes a fabricated success.
 */
export function resolveProviderEvidence(
  evidence: ProviderEvidence,
  nowSeconds = Date.now() / 1_000,
  healthFreshnessSeconds = DEFAULT_HEALTH_FRESHNESS_SECONDS,
  quotaFreshnessSeconds = DEFAULT_REPORTED_QUOTA_FRESHNESS_SECONDS,
): { health: ProviderHealth; quotaConfidence: QuotaConfidence } {
  const successIsLatest = (evidence.lastSuccessSeconds ?? -Infinity) >= (evidence.lastFailureSeconds ?? -Infinity);
  const failureIsLatest = (evidence.lastFailureSeconds ?? -Infinity) > (evidence.lastSuccessSeconds ?? -Infinity);

  let health: ProviderHealth;
  if (successIsLatest && fresh(evidence.lastSuccessSeconds, nowSeconds, healthFreshnessSeconds)) {
    health = 1;
  } else if (failureIsLatest && fresh(evidence.lastAttemptSeconds, nowSeconds, healthFreshnessSeconds)) {
    health = 0;
  } else if (evidence.configured || evidence.lastAttemptSeconds !== undefined) {
    health = -1;
  } else {
    health = -2;
  }

  const quotaConfidence: QuotaConfidence = fresh(evidence.reportedQuotaAtSeconds, nowSeconds, quotaFreshnessSeconds)
    ? 'reported'
    : evidence.estimatedRequests !== undefined
      ? 'estimated'
      : 'unavailable';

  return { health, quotaConfidence };
}

export function numericHeader(headers: Record<string, string> | null | undefined, name: string): number | undefined {
  if (!headers) return undefined;
  const raw = Object.entries(headers).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
  if (raw === undefined || raw.trim() === '') return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}
