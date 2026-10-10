import { z } from 'zod';
import type { EventCategory } from '../types.ts';
import { isValidTickerSymbol } from '../entity-resolver.ts';

export const NewsAiEnrichmentSchema = z.object({
  eventCategory: z.enum([
    'MONETARY_POLICY',
    'REGULATORY',
    'EARNINGS',
    'MACRO_ECONOMY',
    'GEOPOLITICS_TRADE',
    'ENERGY_COMMODITIES',
    'TECH_INNOVATION',
    'CRYPTO_MARKETS',
    'MARKET_ACTION',
  ]),
  importance: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']),
  affectedTickers: z.array(z.string().regex(/^[A-Z0-9.-]{1,10}$/)).max(8),
  macroAssets: z.array(z.string()).max(8),
  direction: z.enum(['BULLISH', 'BEARISH', 'MIXED_VOLATILE', 'NEUTRAL']),
  confidence: z.number().min(0).max(1),
  impactSummary: z.string().max(500),
  tradingImplication: z.string().max(400).optional(),
});

export type NewsAiEnrichment = z.infer<typeof NewsAiEnrichmentSchema>;

export interface NewsEnrichmentInput {
  storyId: string;
  headline: string;
  summary: string;
  primaryAuthority: string;
}

export interface NewsDisambiguationInput {
  headline: string;
  summary: string;
}

export interface NewsDisambiguationResult {
  stockTickers: string[];
  isCrypto: boolean;
}

export interface NewsAIProvider {
  enrichStories(inputs: NewsEnrichmentInput[], signal?: AbortSignal): Promise<Map<string, NewsAiEnrichment>>;
  disambiguateStory(input: NewsDisambiguationInput, signal?: AbortSignal): Promise<NewsDisambiguationResult>;
}

/**
 * Robust JSON extraction handling:
 * 1. Markdown code fences (```json ... ```) with trailing text or chatter
 * 2. Raw JSON strings
 * 3. Trailing commas before brackets
 * 4. Substring extraction between { and }
 */
export function extractJson(raw: string): Record<string, unknown> {
  if (!raw || typeof raw !== 'string') return {};
  const trimmed = raw.trim();

  // 1. If wrapped in markdown code fence, grab content inside the first code fence
  const codeBlockMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = (codeBlockMatch ? codeBlockMatch[1] : trimmed).trim();

  // 2. Direct JSON.parse
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, unknown>;
  } catch (_) {}

  // 3. Find outer braces
  try {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const parsed = JSON.parse(candidate.substring(firstBrace, lastBrace + 1));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}

  // 4. Sanitize trailing commas before closing braces
  try {
    const sanitized = candidate.replace(/,\s*([}\]])/g, '$1');
    const firstBrace = sanitized.indexOf('{');
    const lastBrace = sanitized.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const parsed = JSON.parse(sanitized.substring(firstBrace, lastBrace + 1));
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch (_) {}

  // 5. Fallback: extract individual key-value story JSON blocks
  const results: Record<string, unknown> = {};
  const itemPattern = /"([^"\\]+)":\s*(\{[\s\S]*?\n\s*\})/g;
  let match;
  while ((match = itemPattern.exec(candidate)) !== null) {
    try {
      const sanitizedItem = match[2].replace(/,\s*([}\]])/g, '$1');
      const itemParsed = JSON.parse(sanitizedItem);
      if (itemParsed && typeof itemParsed === 'object') {
        results[match[1]] = itemParsed as Record<string, unknown>;
      }
    } catch (_) {}
  }

  if (Object.keys(results).length > 0) {
    return results;
  }

  return {};
}

/**
 * Matches an item from the LLM parsed JSON structure.
 * Handles:
 * - Direct lookup by storyId
 * - Direct lookup by headline
 * - Case-insensitive key lookup
 * - Single-item root object fallback (when the LLM returns the payload directly at root)
 * - Single-item wrapped in single key (e.g. { "analysis": { ... } } or { "0": { ... } })
 */
export function findItemEnrichment(
  parsedJson: Record<string, unknown>,
  item: NewsEnrichmentInput,
  isSingleInput: boolean
): Record<string, unknown> | null {
  if (!parsedJson || typeof parsedJson !== 'object') return null;

  // 1. Direct match by storyId
  if (parsedJson[item.storyId] && typeof parsedJson[item.storyId] === 'object') {
    return parsedJson[item.storyId] as Record<string, unknown>;
  }

  // 2. Direct match by headline
  if (parsedJson[item.headline] && typeof parsedJson[item.headline] === 'object') {
    return parsedJson[item.headline] as Record<string, unknown>;
  }

  // 3. Case-insensitive key lookup
  const lowerStoryId = item.storyId.toLowerCase();
  for (const [key, val] of Object.entries(parsedJson)) {
    if (key.toLowerCase() === lowerStoryId && val && typeof val === 'object') {
      return val as Record<string, unknown>;
    }
  }

  // 4. Single-input fallback (e.g. ad-hoc /api/news/enrich modal requests)
  if (isSingleInput) {
    // If the LLM returned the payload directly at root
    if (
      parsedJson.eventCategory ||
      parsedJson.impactSummary ||
      parsedJson.direction ||
      parsedJson.importance
    ) {
      return parsedJson;
    }

    // If wrapped under a single key e.g. { "analysis": { ... } } or { "result": { ... } }
    const values = Object.values(parsedJson);
    if (values.length === 1 && values[0] && typeof values[0] === 'object') {
      const candidate = values[0] as Record<string, unknown>;
      if (candidate.eventCategory || candidate.impactSummary || candidate.direction) {
        return candidate;
      }
    }
  }

  return null;
}

export function normalizeDirection(dir: unknown): 'BULLISH' | 'BEARISH' | 'MIXED_VOLATILE' | 'NEUTRAL' {
  if (typeof dir !== 'string') return 'NEUTRAL';
  const u = dir.toUpperCase();
  if (u.includes('BULL') || u.includes('POS') || u.includes('UP')) return 'BULLISH';
  if (u.includes('BEAR') || u.includes('NEG') || u.includes('DOWN')) return 'BEARISH';
  if (u.includes('VOL') || u.includes('MIX')) return 'MIXED_VOLATILE';
  return 'NEUTRAL';
}

export function normalizeImportance(imp: unknown): 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' {
  if (typeof imp !== 'string') return 'MEDIUM';
  const u = imp.toUpperCase();
  if (u.includes('CRIT')) return 'CRITICAL';
  if (u.includes('HIGH')) return 'HIGH';
  if (u.includes('LOW')) return 'LOW';
  return 'MEDIUM';
}

export function normalizeCategory(cat: unknown): EventCategory {
  if (typeof cat !== 'string') return 'MARKET_ACTION';
  const u = cat.toUpperCase();
  if (u.includes('MONETARY') || u.includes('FED') || u.includes('RATE')) return 'MONETARY_POLICY';
  if (u.includes('REGULAT') || u.includes('LEGAL') || u.includes('LAW')) return 'REGULATORY';
  if (u.includes('EARN') || u.includes('REVENUE') || u.includes('CORPORATE')) return 'EARNINGS';
  if (u.includes('MACRO') || u.includes('ECONOM')) return 'MACRO_ECONOMY';
  if (u.includes('GEOPOLIT') || u.includes('TRADE') || u.includes('WAR')) return 'GEOPOLITICS_TRADE';
  if (u.includes('ENERGY') || u.includes('COMMODIT') || u.includes('OIL')) return 'ENERGY_COMMODITIES';
  if (u.includes('TECH') || u.includes('INNOVAT') || u.includes('AI')) return 'TECH_INNOVATION';
  if (u.includes('CRYPTO') || u.includes('BLOCKCHAIN')) return 'CRYPTO_MARKETS';
  return 'MARKET_ACTION';
}

export function normalizeConfidence(conf: unknown): number {
  if (typeof conf === 'number') {
    if (isNaN(conf)) return 0.85;
    if (conf > 1) return Math.min(Math.max(Number((conf / 100).toFixed(2)), 0.05), 0.99);
    return Math.min(Math.max(Number(conf.toFixed(2)), 0.05), 0.99);
  }
  if (typeof conf === 'string') {
    const num = parseFloat(conf);
    if (!isNaN(num)) {
      return normalizeConfidence(num);
    }
  }
  return 0.85;
}

/**
 * Sanitizes and validates an enrichment payload against NewsAiEnrichmentSchema.
 * Automatically cleans tickers, clamps lengths, and applies safe defaults.
 */
export function sanitizeEnrichmentPayload(raw: unknown): NewsAiEnrichment | null {
  if (!raw || typeof raw !== 'object') return null;
  const rawObj = raw as Record<string, unknown>;

  const rawTickers = Array.isArray(rawObj.affectedTickers) ? rawObj.affectedTickers : [];
  const cleanTickers = rawTickers
    .map((t: unknown) => String(t).trim().toUpperCase().replace(/^\$/, ''))
    .filter(isValidTickerSymbol)
    .slice(0, 8);

  const rawMacro = Array.isArray(rawObj.macroAssets) ? rawObj.macroAssets : [];
  const cleanMacro = rawMacro
    .map((m: unknown) => String(m).trim().toUpperCase().replace(/^\$/, ''))
    .filter((m: string) => /^[A-Z0-9.-]{1,10}$/.test(m))
    .slice(0, 8);

  const rawSummary = String(rawObj.impactSummary || rawObj.summary || '').trim();
  const impactSummary = rawSummary.slice(0, 480) || 'Market transmission analysis pending verification.';

  const rawTrading = rawObj.tradingImplication ? String(rawObj.tradingImplication).trim().slice(0, 380) : undefined;

  const normalized = {
    eventCategory: normalizeCategory(rawObj.eventCategory),
    importance: normalizeImportance(rawObj.importance),
    direction: normalizeDirection(rawObj.direction),
    confidence: normalizeConfidence(rawObj.confidence),
    affectedTickers: cleanTickers,
    macroAssets: cleanMacro,
    impactSummary,
    tradingImplication: rawTrading || undefined,
  };

  const validated = NewsAiEnrichmentSchema.safeParse(normalized);
  if (validated.success) {
    return validated.data;
  }
  console.warn('[NewsAI] Normalization validation failed:', validated.error.issues);
  return null;
}
