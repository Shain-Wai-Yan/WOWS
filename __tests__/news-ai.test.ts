import { describe, it, expect, vi } from 'vitest';
import {
  extractJson,
  findItemEnrichment,
  sanitizeEnrichmentPayload,
  normalizeDirection,
  normalizeImportance,
  normalizeCategory,
  normalizeConfidence,
  type NewsAIProvider,
  type NewsEnrichmentInput,
} from '../lib/news/ai/provider.ts';
import { ResilientNewsAIProvider } from '../lib/news/ai/nvidia-nim.ts';

describe('News AI - Robust JSON Extraction', () => {
  it('parses standard JSON object cleanly', () => {
    const raw = '{"status": "ok", "confidence": 0.9}';
    const parsed = extractJson(raw);
    expect(parsed.status).toBe('ok');
    expect(parsed.confidence).toBe(0.9);
  });

  it('extracts JSON from markdown code fences with trailing text or python explanation', () => {
    const raw = `\`\`\`json
{
  "eventCategory": "EARNINGS",
  "direction": "BULLISH",
  "confidence": 0.95
}
\`\`\`

Here is how you can use Python to parse this:
\`\`\`python
import json
print("done")
\`\`\``;
    const parsed = extractJson(raw);
    expect(parsed.eventCategory).toBe('EARNINGS');
    expect(parsed.direction).toBe('BULLISH');
    expect(parsed.confidence).toBe(0.95);
  });

  it('handles trailing commas before closing braces', () => {
    const raw = '{"eventCategory": "MARKET_ACTION", "confidence": 0.85,}';
    const parsed = extractJson(raw);
    expect(parsed.eventCategory).toBe('MARKET_ACTION');
    expect(parsed.confidence).toBe(0.85);
  });

  it('returns empty object gracefully for completely malformed input', () => {
    expect(extractJson('')).toEqual({});
    expect(extractJson('Sorry, as an AI model I cannot help with that.')).toEqual({});
  });
});

describe('News AI - Item Enrichment Lookup', () => {
  const item: NewsEnrichmentInput = {
    storyId: 'adhoc_story',
    headline: 'Nvidia releases new AI architecture',
    summary: 'Surging demand in enterprise cloud compute.',
    primaryAuthority: 'Reuters',
  };

  it('matches by exact storyId', () => {
    const json = {
      adhoc_story: { eventCategory: 'TECH_INNOVATION', direction: 'BULLISH' },
    };
    const matched = findItemEnrichment(json, item, false);
    expect(matched?.eventCategory).toBe('TECH_INNOVATION');
  });

  it('matches by headline if storyId is missing', () => {
    const json = {
      'Nvidia releases new AI architecture': { eventCategory: 'TECH_INNOVATION', direction: 'BULLISH' },
    };
    const matched = findItemEnrichment(json, item, false);
    expect(matched?.eventCategory).toBe('TECH_INNOVATION');
  });

  it('extracts root payload when single-story input returns un-nested object', () => {
    const rootJson = {
      eventCategory: 'TECH_INNOVATION',
      importance: 'HIGH',
      direction: 'BULLISH',
      confidence: 0.9,
      impactSummary: 'Breakthrough chips accelerate enterprise datacenter buildouts.',
    };
    const matched = findItemEnrichment(rootJson, item, true);
    expect(matched?.eventCategory).toBe('TECH_INNOVATION');
    expect(matched?.importance).toBe('HIGH');
  });

  it('extracts nested payload wrapped under single arbitrary key (e.g. analysis or result)', () => {
    const wrappedJson = {
      analysis: {
        eventCategory: 'TECH_INNOVATION',
        importance: 'HIGH',
        direction: 'BULLISH',
        impactSummary: 'GPU compute demand rises.',
      },
    };
    const matched = findItemEnrichment(wrappedJson, item, true);
    expect(matched?.eventCategory).toBe('TECH_INNOVATION');
  });
});

describe('News AI - Normalization & Schema Sanitization', () => {
  it('normalizes direction to uppercase enum', () => {
    expect(normalizeDirection('bullish')).toBe('BULLISH');
    expect(normalizeDirection('Very positive/up')).toBe('BULLISH');
    expect(normalizeDirection('negative downside')).toBe('BEARISH');
    expect(normalizeDirection('volatile swing')).toBe('MIXED_VOLATILE');
    expect(normalizeDirection('neutral')).toBe('NEUTRAL');
  });

  it('normalizes importance correctly', () => {
    expect(normalizeImportance('critical')).toBe('CRITICAL');
    expect(normalizeImportance('high')).toBe('HIGH');
    expect(normalizeImportance('low')).toBe('LOW');
    expect(normalizeImportance('moderate')).toBe('MEDIUM');
  });

  it('normalizes category to standard event categories', () => {
    expect(normalizeCategory('earnings report')).toBe('EARNINGS');
    expect(normalizeCategory('regulatory lawsuit')).toBe('REGULATORY');
    expect(normalizeCategory('fed interest rate cut')).toBe('MONETARY_POLICY');
    expect(normalizeCategory('cryptocurrency market')).toBe('CRYPTO_MARKETS');
  });

  it('normalizes confidence percentages and strings', () => {
    expect(normalizeConfidence(85)).toBe(0.85);
    expect(normalizeConfidence(0.92)).toBe(0.92);
    expect(normalizeConfidence('0.78')).toBe(0.78);
    expect(normalizeConfidence('95')).toBe(0.95);
    expect(normalizeConfidence(undefined)).toBe(0.85);
  });

  it('sanitizes and validates full enrichment payload, rejecting money figures as tickers', () => {
    const raw = {
      eventCategory: 'earnings',
      importance: 'high',
      direction: 'bullish',
      confidence: 90,
      affectedTickers: ['NVDA', '$120M', '$85', 'AAPL', '0'],
      macroAssets: ['SPY', 'QQQ'],
      impactSummary: 'Record quarterly revenue surge across cloud datacenters.',
      tradingImplication: 'Accumulate on pullbacks near support.',
    };

    const sanitized = sanitizeEnrichmentPayload(raw);
    expect(sanitized).not.toBeNull();
    expect(sanitized?.eventCategory).toBe('EARNINGS');
    expect(sanitized?.importance).toBe('HIGH');
    expect(sanitized?.direction).toBe('BULLISH');
    expect(sanitized?.confidence).toBe(0.9);
    // Must contain legitimate tickers and strictly filter out money figures ($120M, $85, 0)
    expect(sanitized?.affectedTickers).toContain('NVDA');
    expect(sanitized?.affectedTickers).toContain('AAPL');
    expect(sanitized?.affectedTickers).not.toContain('$120M');
    expect(sanitized?.affectedTickers).not.toContain('$85');
    expect(sanitized?.affectedTickers).not.toContain('0');
  });
});

describe('News AI - Resilient Provider Fallback', () => {
  it('falls back to secondary provider if primary returns 0 enrichments', async () => {
    const mockPrimary: NewsAIProvider = {
      enrichStories: vi.fn().mockResolvedValue(new Map()),
      disambiguateStory: vi.fn().mockResolvedValue({ stockTickers: [], isCrypto: false }),
    };
    const fallbackResult = new Map([
      ['story_1', {
        eventCategory: 'EARNINGS' as const,
        importance: 'HIGH' as const,
        affectedTickers: ['MSFT'],
        macroAssets: ['QQQ'],
        direction: 'BULLISH' as const,
        confidence: 0.9,
        impactSummary: 'Microsoft cloud revenue beats estimates.',
      }],
    ]);
    const mockSecondary: NewsAIProvider = {
      enrichStories: vi.fn().mockResolvedValue(fallbackResult),
      disambiguateStory: vi.fn().mockResolvedValue({ stockTickers: ['MSFT'], isCrypto: false }),
    };

    const resilient = new ResilientNewsAIProvider([
      { name: 'Primary', provider: mockPrimary },
      { name: 'Secondary', provider: mockSecondary },
    ]);

    const result = await resilient.enrichStories([{
      storyId: 'story_1',
      headline: 'MSFT beats earnings',
      summary: 'Revenue grew 16%',
      primaryAuthority: 'Bloomberg',
    }]);

    expect(mockPrimary.enrichStories).toHaveBeenCalledTimes(1);
    expect(mockSecondary.enrichStories).toHaveBeenCalledTimes(1);
    expect(result.size).toBe(1);
    expect(result.get('story_1')?.affectedTickers).toEqual(['MSFT']);
  });

  it('falls back to secondary provider if primary throws error', async () => {
    const mockPrimary: NewsAIProvider = {
      enrichStories: vi.fn().mockRejectedValue(new Error('HTTP 410 Gone')),
      disambiguateStory: vi.fn().mockRejectedValue(new Error('HTTP 410 Gone')),
    };
    const fallbackResult = new Map([
      ['story_2', {
        eventCategory: 'TECH_INNOVATION' as const,
        importance: 'MEDIUM' as const,
        affectedTickers: ['NVDA'],
        macroAssets: ['QQQ'],
        direction: 'BULLISH' as const,
        confidence: 0.85,
        impactSummary: 'New chip architecture announced.',
      }],
    ]);
    const mockSecondary: NewsAIProvider = {
      enrichStories: vi.fn().mockResolvedValue(fallbackResult),
      disambiguateStory: vi.fn().mockResolvedValue({ stockTickers: ['NVDA'], isCrypto: false }),
    };

    const resilient = new ResilientNewsAIProvider([
      { name: 'NvidiaNim', provider: mockPrimary },
      { name: 'Gemini', provider: mockSecondary },
    ]);

    const result = await resilient.enrichStories([{
      storyId: 'story_2',
      headline: 'Nvidia announces Blackwell Ultra',
      summary: 'Performance upgrade',
      primaryAuthority: 'Reuters',
    }]);

    expect(result.size).toBe(1);
    expect(result.get('story_2')?.affectedTickers).toEqual(['NVDA']);
  });

  it('resiliently falls back for entity disambiguation across providers', async () => {
    const mockPrimary: NewsAIProvider = {
      enrichStories: vi.fn().mockResolvedValue(new Map()),
      disambiguateStory: vi.fn().mockRejectedValue(new Error('API rate limit 429')),
    };
    const mockSecondary: NewsAIProvider = {
      enrichStories: vi.fn().mockResolvedValue(new Map()),
      disambiguateStory: vi.fn().mockResolvedValue({ stockTickers: ['7974.T', 'NTDOY'], isCrypto: false }),
    };

    const resilient = new ResilientNewsAIProvider([
      { name: 'NvidiaNim', provider: mockPrimary },
      { name: 'Gemini', provider: mockSecondary },
    ]);

    const result = await resilient.disambiguateStory({
      headline: 'Nintendo announces Switch 2 launch window',
      summary: 'Next generation console details shared.',
    });

    expect(mockPrimary.disambiguateStory).toHaveBeenCalledTimes(1);
    expect(mockSecondary.disambiguateStory).toHaveBeenCalledTimes(1);
    expect(result.stockTickers).toEqual(['7974.T', 'NTDOY']);
    expect(result.isCrypto).toBe(false);
  });
});
