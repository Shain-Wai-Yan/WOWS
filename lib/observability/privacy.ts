import { normalizeModelFamily } from './contracts.ts';

const SAFE_ATTRIBUTE_KEYS = new Set([
  'service.name',
  'service.version',
  'deployment.environment.name',
  'cloud.provider',
  'cloud.region',
  'process.runtime.name',
  'http.request.method',
  'http.method',
  'http.response.status_code',
  'http.status_code',
  'http.route',
  'next.route',
  'next.span_type',
  'next.page',
  'server.address',
  'network.protocol.version',
  'error.type',
  'exception.type',
  'otel.status_code',
  'rpc.system',
  'db.system.name',
  'gen_ai.system',
  'gen_ai.request.model',
]);

type AttributeValue = string | number | boolean | Array<string | number | boolean>;
export type TelemetryAttributes = Record<string, AttributeValue | undefined>;

function safeString(key: string, value: string): string {
  if (key === 'gen_ai.request.model') return normalizeModelFamily(value);
  if (key === 'server.address') return value.toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 120);
  return value.slice(0, 160);
}

export function sanitizeTelemetryAttributes(attributes: TelemetryAttributes): Record<string, AttributeValue> {
  const safe: Record<string, AttributeValue> = {};
  for (const [key, value] of Object.entries(attributes)) {
    if (!SAFE_ATTRIBUTE_KEYS.has(key) || value === undefined) continue;
    if (typeof value === 'string') safe[key] = safeString(key, value);
    else if (typeof value === 'number' || typeof value === 'boolean') safe[key] = value;
    else safe[key] = value.slice(0, 10).map((item) => typeof item === 'string' ? safeString(key, item) : item);
  }
  return safe;
}

export function safeSpanName(
  currentName: string,
  attributes: Record<string, AttributeValue>,
): string {
  const method = String(attributes['http.request.method'] ?? attributes['http.method'] ?? '').toUpperCase();
  const route = attributes['next.route'] ?? attributes['http.route'];
  if (method && route) return `${method} ${String(route).slice(0, 120)}`;
  if (/fetch|http/i.test(currentName)) {
    const host = String(attributes['server.address'] ?? 'external');
    return `fetch ${host}`;
  }
  return currentName.replace(/[?#].*$/, '').replace(/[a-f0-9]{16,}/gi, ':id').slice(0, 120);
}
