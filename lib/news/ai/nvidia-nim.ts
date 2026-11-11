import {
  extractJson,
  findItemEnrichment,
  sanitizeEnrichmentPayload,
  type NewsAIProvider,
  type NewsEnrichmentInput,
  type NewsAiEnrichment,
  type NewsDisambiguationInput,
  type NewsDisambiguationResult,
} from './provider.ts';
import { isValidTickerSymbol } from '../entity-resolver.ts';
import { GeminiNewsAIProvider } from './gemini-provider.ts';

/**
 * Resilient Multi-Provider AI Wrapper.
 * Tries the primary provider first, and automatically falls back to secondary
 * providers if the primary returns an error, times out, or fails to extract enrichments.
 */
export class ResilientNewsAIProvider implements NewsAIProvider {
  private readonly providers: { name: string; provider: NewsAIProvider }[];

  constructor(providers: { name: string; provider: NewsAIProvider }[]) {
    this.providers = providers;
  }

  async enrichStories(inputs: NewsEnrichmentInput[], signal?: AbortSignal): Promise<Map<string, NewsAiEnrichment>> {
    for (const { name, provider } of this.providers) {
      try {
        const results = await provider.enrichStories(inputs, signal);
        if (results && results.size > 0) {
          return results;
        }
        console.warn(`[NewsAI] Provider ${name} returned 0 valid enrichments, attempting fallback...`);
      } catch (err) {
        console.warn(`[NewsAI] Provider ${name} encountered an unhandled exception, falling back:`, err);
      }
    }
    return new Map();
  }

  async disambiguateStory(input: NewsDisambiguationInput, signal?: AbortSignal): Promise<NewsDisambiguationResult> {
    for (const { name, provider } of this.providers) {
      try {
        const result = await provider.disambiguateStory(input, signal);
        if (result && (result.stockTickers.length > 0 || result.isCrypto)) {
          return result;
        }
      } catch (err) {
        console.warn(`[NewsAI] Disambiguation failed with ${name}, attempting fallback:`, err);
      }
    }
    return { stockTickers: [], isCrypto: false };
  }
}

/**
 * Pluggable NVIDIA NIM AI Enrichment Provider.
 *
 * Uses the OpenAI-compatible chat completion endpoint exposed by hosted NIM endpoints.
 * Automatically falls back if an obsolete or EOL model identifier is provided.
 */
export class NvidiaNimProvider implements NewsAIProvider {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly timeoutMs: number;

  constructor() {
    this.baseUrl = (process.env.NEWS_AI_BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, '');
    this.apiKey = process.env.NEWS_AI_API_KEY || process.env.NVIDIA_NIM_API_KEY || '';

    let configuredModel = process.env.NEWS_AI_MODEL || 'nvidia/nemotron-3.5-bolt-e4b';
    // Retired NVIDIA NIM models (HTTP 410 Gone) automatically upgrade to nvidia/nemotron-3.5-bolt-e4b
    if (
      configuredModel === 'nvidia/nemotron-3-super-120b-a12b' ||
      configuredModel === 'meta/llama-3.2-11b-vision-instruct' ||
      configuredModel === 'meta/llama-3.1-8b-instruct' ||
      configuredModel === 'meta/llama-3.3-70b-instruct'
    ) {
      configuredModel = 'nvidia/nemotron-3.5-bolt-e4b';
    }
    this.model = configuredModel;
    this.timeoutMs = Number(process.env.NEWS_AI_TIMEOUT_MS) || 12000;
  }

  async enrichStories(inputs: NewsEnrichmentInput[], signal?: AbortSignal): Promise<Map<string, NewsAiEnrichment>> {
    const results = new Map<string, NewsAiEnrichment>();
    if (!this.apiKey || inputs.length === 0) {
      return results;
    }

    const startTime = Date.now();
    const promptItems = inputs.map((item) => ({
      id: item.storyId,
      headline: item.headline,
      summary: item.summary.slice(0, 300),
      authority: item.primaryAuthority,
    }));

    const systemPrompt = `You are a financial market intelligence classifier for an institutional trading desk.
Analyze the provided news items and return a JSON object where each key is the item id, and the value is a JSON object with:
- eventCategory: one of ["MONETARY_POLICY", "REGULATORY", "EARNINGS", "MACRO_ECONOMY", "GEOPOLITICS_TRADE", "ENERGY_COMMODITIES", "TECH_INNOVATION", "CRYPTO_MARKETS", "MARKET_ACTION"]
- importance: one of ["CRITICAL", "HIGH", "MEDIUM", "LOW"]
- affectedTickers: string array of up to 6 stock ticker symbols directly impacted (e.g. ["NVDA", "AAPL", "7974.T", "NTDOY"]).
  * NEVER include monetary prices, currency amounts, or numerical figures (e.g. "$85", "$120M", "$1B", "100"). ONLY legitimate stock or cryptocurrency ticker symbols.
  * For pure cryptocurrency stories (like Filecoin, Dogecoin, Bitcoin updates): affectedTickers MUST NOT include unrelated tech stocks like GOOGL or AAPL.
  * For Nintendo: use ["7974.T", "NTDOY"].
  * For Ubisoft: use ["UBI.PA", "UBSFY"].
  * For SpaceX: use ["SPCX"].
- macroAssets: string array of broad asset proxies impacted (e.g. ["SPY", "QQQ", "TLT", "DXY", "GLD", "BTC"])
- direction: one of ["BULLISH", "BEARISH", "MIXED_VOLATILE", "NEUTRAL"]
- confidence: number between 0.0 and 1.0
- impactSummary: institutional market impact analysis explaining the transmission mechanism, financial impact, and affected business fundamentals (2 to 3 concise, information-dense sentences)
- tradingImplication: tactical takeaway for institutional traders or portfolio managers (e.g. sectors impacted, valuation risk, key catalysts or levels to monitor next)

Output ONLY valid raw JSON with no Markdown backticks, explanations, or thinking. Start directly with { and end with }.`;

    const effectiveSignal = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(this.timeoutMs)])
      : AbortSignal.timeout(this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.1,
          max_tokens: 4096,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'user', content: `${systemPrompt}\n\nHere are the news items to analyze:\n${JSON.stringify(promptItems)}` },
          ],
        }),
        signal: effectiveSignal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        console.warn(`[NewsAI:NVIDIA-NIM] API returned HTTP ${response.status}: ${errorText.slice(0, 150)}`);
        return results;
      }

      const data = await response.json();
      const rawContent = data.choices?.[0]?.message?.content;
      if (!rawContent) return results;

      const parsedJson = extractJson(rawContent);
      if (!parsedJson || typeof parsedJson !== 'object') {
        console.warn('[NewsAI:NVIDIA-NIM] Failed to parse JSON from response:', rawContent.slice(0, 150));
        return results;
      }

      const isSingle = inputs.length === 1;
      for (const item of inputs) {
        const itemEnrichment = findItemEnrichment(parsedJson, item, isSingle);
        if (itemEnrichment) {
          const sanitized = sanitizeEnrichmentPayload(itemEnrichment);
          if (sanitized) {
            results.set(item.storyId, sanitized);
          }
        }
      }

      console.log(
        `[NewsAI:NVIDIA-NIM] Enriched ${results.size}/${inputs.length} stories using ${this.model} in ${Date.now() - startTime}ms`
      );
    } catch (err) {
      console.warn('[NewsAI:NVIDIA-NIM] Enrichment failed, falling back:', err);
    }

    return results;
  }

  async disambiguateStory(input: NewsDisambiguationInput, signal?: AbortSignal): Promise<NewsDisambiguationResult> {
    if (!this.apiKey) {
      return { stockTickers: [], isCrypto: false };
    }

    const prompt = `You are a Wall Street institutional equity ticker tagging engine.
Analyze this financial article headline and summary:
Headline: "${input.headline}"
Summary: "${input.summary.slice(0, 300)}"

Task:
1. Identify if this article is primarily about cryptocurrency, tokens, or blockchain (isCrypto: true/false).
2. Identify which publicly-traded stock or equity tickers are DIRECTLY and MATERIALLY affected or discussed.
   - For Alphabet / Google / YouTube / Waymo: return ["GOOGL", "GOOG"].
   - For Nintendo: return ["7974.T", "NTDOY"].
   - For Ubisoft: return ["UBI.PA", "UBSFY"].
   - For SpaceX / private Space exploration proxies: return ["SPCX"].
   - For Tesla / Elon Musk electric vehicle news: return ["TSLA"].
   - For crypto-only coins (like Filecoin, Dogecoin, Solana, Bitcoin, crypto price predictions, exchange launches): stockTickers MUST BE []. DO NOT tag GOOGL, AAPL, or MSFT unless the tech giant is specifically the main subject of the story.
   - For broad macro news (G7 fuel, UK diesel, Social Security): stockTickers MUST BE [].

Return ONLY a valid JSON object matching this schema:
{
  "stockTickers": ["TICKER1", "TICKER2"],
  "isCrypto": false
}
Do not include markdown fences or explanation.`;

    const effectiveSignal = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(this.timeoutMs)])
      : AbortSignal.timeout(this.timeoutMs);

    try {
      const response = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.1,
          max_tokens: 500,
          messages: [{ role: 'user', content: prompt }],
        }),
        signal: effectiveSignal,
      });

      if (!response.ok) return { stockTickers: [], isCrypto: false };
      const data = await response.json();
      const raw = data.choices?.[0]?.message?.content || '';
      const parsed = extractJson(raw);
      if (parsed && typeof parsed === 'object') {
        const rawTickers = Array.isArray(parsed.stockTickers) ? parsed.stockTickers : [];
        const cleanTickers = rawTickers
          .map((t: unknown) => String(t).trim().toUpperCase())
          .filter(isValidTickerSymbol);
        return {
          stockTickers: cleanTickers,
          isCrypto: Boolean(parsed.isCrypto),
        };
      }
    } catch (err) {
      console.warn('[NewsAI:NVIDIA-NIM] Disambiguation failed:', err);
    }

    return { stockTickers: [], isCrypto: false };
  }
}

/**
 * Provider factory that returns an instance of the configured AI provider,
 * with automatic fallback chaining between providers.
 *
 * Supports:
 * - NEWS_AI_ENABLED=true/false (defaults to true if an API key is present)
 * - NEWS_AI_PROVIDER="nvidia" | "gemini" (sets the primary provider)
 * - Automatic multi-tier failover between NVIDIA NIM and Gemini
 */
export function getNewsAIProvider(): NewsAIProvider | null {
  if (process.env.NEWS_AI_ENABLED === 'false') {
    return null;
  }

  const preferredProvider = (process.env.NEWS_AI_PROVIDER || '').toLowerCase();
  const nvidiaKey = process.env.NEWS_AI_API_KEY || process.env.NVIDIA_NIM_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;

  const chain: { name: string; provider: NewsAIProvider }[] = [];

  if (preferredProvider === 'nvidia' || preferredProvider === 'nim' || preferredProvider === 'nvidia-nim') {
    if (nvidiaKey) chain.push({ name: 'NvidiaNim', provider: new NvidiaNimProvider() });
    if (geminiKey) chain.push({ name: 'Gemini', provider: new GeminiNewsAIProvider(geminiKey) });
  } else if (preferredProvider === 'gemini') {
    if (geminiKey) chain.push({ name: 'Gemini', provider: new GeminiNewsAIProvider(geminiKey) });
    if (nvidiaKey) chain.push({ name: 'NvidiaNim', provider: new NvidiaNimProvider() });
  } else {
    // Default priority: Gemini (fastest ~800ms) -> NVIDIA NIM
    if (geminiKey) chain.push({ name: 'Gemini', provider: new GeminiNewsAIProvider(geminiKey) });
    if (nvidiaKey) chain.push({ name: 'NvidiaNim', provider: new NvidiaNimProvider() });
  }

  if (chain.length === 0) {
    return null;
  }

  if (chain.length === 1) {
    return chain[0].provider;
  }

  return new ResilientNewsAIProvider(chain);
}
