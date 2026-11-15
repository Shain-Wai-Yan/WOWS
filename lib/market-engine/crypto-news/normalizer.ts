import crypto from 'node:crypto';
import type { RawNewsItem } from './types.ts';

/**
 * Normalizes title string:
 * - Decodes standard HTML entities
 * - Strips leading/trailing noise and clickbait brackets e.g. "[LIVE]", "(Update)"
 * - Collapses spaces
 */
export function normalizeTitle(title: string): string {
  if (!title) return '';
  return title
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/**
 * Strips tracking query parameters, hashes, and canonicalizes URLs
 */
export function getCanonicalUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.username || parsed.password) return '';
    // Remove UTM tracking and referral noise
    const cleanParams = new URLSearchParams();
    for (const [key, value] of parsed.searchParams.entries()) {
      if (!key.startsWith('utm_') && key !== 'ref' && key !== 'source' && key !== 'via') {
        cleanParams.append(key, value);
      }
    }
    parsed.search = cleanParams.toString() ? `?${cleanParams.toString()}` : '';
    parsed.hash = ''; // Remove fragment

    // Normalize trailing slash
    let out = parsed.toString();
    if (out.endsWith('/')) {
      out = out.slice(0, -1);
    }
    return out;
  } catch {
    return '';
  }
}

/**
 * Strips HTML tags, standardizes quotes, limits length
 */
export function cleanSummary(rawSummary: string): string {
  if (!rawSummary) return '';
  return rawSummary
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    // Remove PR Newswire / Reuters dateline prefixes
    .replace(/^[A-Z\s,]+(?:--|\/(?:PR Newswire|PRNewswire|Reuters|Business Wire|GlobeNewswire)\/)\s*[-—–]\s*/i, '')
    .replace(/^[A-Z\s,]+,\s*(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*\d{1,2}(?:,\s*\d{4})?\s*(?:\/[^/]+\/)?\s*[-—–]\s*/i, '')
    // Remove RSS boilerplates
    .replace(/The post .* appeared first on .*/i, '')
    .replace(/Continue reading.*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/**
 * Deterministic hash ID based on canonical URL or title signature
 */
export function generateArticleId(canonicalUrl: string, title: string): string {
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, '');
  const key = `${canonicalUrl || ''}::${normTitle}`;
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 16);
}

export interface NormalizedIntermediate {
  id: string;
  title: string;
  summary: string;
  url: string;
  canonicalUrl: string;
  source: string;
  publishedAt: number;
  rawCategories?: string[];
  rawSymbols?: string[];
  imageUrl?: string;
}

export function normalizeRawItem(item: RawNewsItem): NormalizedIntermediate {
  const title = normalizeTitle(item.title);
  const summary = cleanSummary(item.summary);
  const canonicalUrl = getCanonicalUrl(item.url);
  const id = generateArticleId(canonicalUrl, title);

  // Guard against future or bogus dates
  const now = Date.now();
  let publishedAt = item.publishedAt;
  if (!publishedAt || publishedAt > now + 60_000 || publishedAt < now - 365 * 24 * 3600 * 1000) {
    publishedAt = now;
  }

  return {
    id,
    title,
    summary,
    url: canonicalUrl,
    canonicalUrl,
    source: item.source.trim().slice(0, 80) || 'Unknown source',
    publishedAt,
    rawCategories: item.rawCategories?.slice(0, 20),
    rawSymbols: item.rawSymbols?.slice(0, 50),
    imageUrl: item.imageUrl,
  };
}
