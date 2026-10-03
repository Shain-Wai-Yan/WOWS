import { createHash } from 'crypto';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'source',
  'cmpid',
  'fbclid',
  'gclid',
  'ncid',
  '_hsenc',
  '_hsmi',
  'mc_cid',
  'mc_eid',
]);

/**
 * Normalizes a URL by stripping tracking parameters, hash fragments,
 * and trailing slashes.
 */
export function normalizeUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl.trim());
    parsed.hash = '';

    // Strip tracking query parameters
    const keysToDelete: string[] = [];
    parsed.searchParams.forEach((_, key) => {
      if (TRACKING_PARAMS.has(key.toLowerCase()) || key.startsWith('utm_')) {
        keysToDelete.push(key);
      }
    });
    for (const key of keysToDelete) {
      parsed.searchParams.delete(key);
    }

    let clean = parsed.toString();
    if (clean.endsWith('/') && parsed.pathname !== '/') {
      clean = clean.slice(0, -1);
    }
    return clean;
  } catch {
    // If URL parsing fails, strip hash and clean trailing whitespace
    return rawUrl.split('#')[0].trim();
  }
}

/**
 * Computes a deterministic SHA-1 article identifier.
 */
export function generateArticleId(canonicalUrl: string, headline?: string): string {
  const content = canonicalUrl || headline || String(Date.now());
  return 'art_' + createHash('sha1').update(content.toLowerCase().trim()).digest('hex').slice(0, 16);
}
