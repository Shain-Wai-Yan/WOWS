export const ALLOWED_METRIC_LABELS = [
  'service',
  'feature',
  'provider',
  'model_family',
  'status',
  'outcome',
  'quota_confidence',
  'window',
  'category',
  'kind',
  'component',
  'version',
  // Prometheus histogram bucket boundary. This is bounded by the fixed bucket
  // list in code, never by request data.
  'le',
] as const;

export type AllowedMetricLabel = (typeof ALLOWED_METRIC_LABELS)[number];
export type MetricLabels = Partial<Record<AllowedMetricLabel, string>>;

export const PROHIBITED_TELEMETRY_KEYS = [
  'user_id', 'userid', 'user.id', 'email', 'account_id', 'accountid', 'symbol',
  'order_id', 'orderid', 'request_id', 'requestid', 'prompt', 'request_body',
  'response_body', 'portfolio', 'watchlist', 'authorization', 'auth_token',
  'http.url', 'url.full', 'http.target', 'error.message', 'exception.message',
] as const;

const MODEL_FAMILIES: Array<[RegExp, string]> = [
  [/gemini/i, 'gemini'],
  [/gpt-oss|groq/i, 'groq-gpt-oss'],
  [/gpt/i, 'openai-gpt'],
  [/claude/i, 'anthropic-claude'],
];

export function normalizeModelFamily(value: string): string {
  return MODEL_FAMILIES.find(([pattern]) => pattern.test(value))?.[1] ?? 'other';
}

export function normalizeMetricLabels(labels: MetricLabels = {}): Record<string, string> {
  const normalized: Record<string, string> = {};
  for (const key of ALLOWED_METRIC_LABELS) {
    const value = labels[key];
    if (typeof value !== 'string' || !value) continue;
    normalized[key] = value.slice(0, 80).toLowerCase().replace(/[^a-z0-9_.:-]+/g, '_');
  }
  return normalized;
}

export function isProhibitedTelemetryKey(key: string): boolean {
  const normalized = key.trim().toLowerCase();
  return PROHIBITED_TELEMETRY_KEYS.some((candidate) => normalized === candidate || normalized.endsWith(`.${candidate}`));
}
