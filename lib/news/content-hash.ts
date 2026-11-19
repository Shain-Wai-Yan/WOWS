import { createHash } from 'node:crypto';

/** Compare content, independently of refresh clocks and provider completion order. */
export function newsContentHash(id: 'latest' | 'crypto', payload: unknown): string {
  const normalize = (value: unknown, depth = 0): unknown => {
    if (Array.isArray(value)) return value.map(v => normalize(v, depth + 1))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b), 'en'));
    if (value && typeof value === 'object') {
      const generatedId = id === 'latest' && depth === 1
        && 'id' in value && /^story_\d+_\d+_[a-z0-9]+$/.test(String(value.id));
      return Object.fromEntries(Object.entries(value).filter(([key]) =>
        !(id === 'crypto' && depth === 0 && key === 'publishedAt')
        // Source reportedAt values retain authoritative publication times;
        // lastUpdatedAt repeats their maximum, while generated IDs contain an
        // ordering-dependent cluster index rather than content identity.
        && !(id === 'latest' && depth === 1 && key === 'lastUpdatedAt')
        && !(generatedId && key === 'id'))
        .sort(([a], [b]) => a.localeCompare(b, 'en'))
        .map(([key, item]) => [key, normalize(item, depth + 1)]));
    }
    return value;
  };
  return (id === 'latest' ? 'v2:' : 'v1:') + createHash('sha256').update(JSON.stringify(normalize(payload))).digest('hex');
}
