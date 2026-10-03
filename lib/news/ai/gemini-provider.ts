import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText } from 'ai';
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

export class GeminiNewsAIProvider implements NewsAIProvider {
  private readonly apiKey: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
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
  * NEVER include monetary prices, dollar figures, or numbers (e.g. "$85", "$120M", "$1B", "100"). ONLY legitimate stock or cryptocurrency ticker symbols.
  * For pure cryptocurrency stories (like Filecoin, Dogecoin, Bitcoin updates): affectedTickers MUST NOT include unrelated tech stocks like GOOGL or AAPL.
  * For Nintendo: use ["7974.T", "NTDOY"].
  * For Ubisoft: use ["UBI.PA", "UBSFY"].
  * For SpaceX: use ["SPCX"].
- macroAssets: string array of broad asset proxies impacted (e.g. ["SPY", "QQQ", "TLT", "DXY", "GLD", "BTC"])
- direction: one of ["BULLISH", "BEARISH", "MIXED_VOLATILE", "NEUTRAL"]
- confidence: number between 0.0 and 1.0
- impactSummary: institutional market impact analysis explaining the transmission mechanism, financial impact, and affected business fundamentals (2 to 3 concise, information-dense sentences)
- tradingImplication: tactical takeaway for institutional traders or portfolio managers (e.g. sectors impacted, valuation risk, key catalysts or levels to monitor next)

Output ONLY valid raw JSON with no Markdown backticks, explanations, or wrapping.`;

    const effectiveSignal = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(8_000)])
      : AbortSignal.timeout(8_000);

    try {
      const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
      const response = await generateText({
        model: google('gemini-2.5-flash'),
        system: systemPrompt,
        prompt: JSON.stringify(promptItems),
        abortSignal: effectiveSignal,
      });

      const parsedJson = extractJson(response.text);
      if (!parsedJson || typeof parsedJson !== 'object') {
        console.warn('[GeminiNewsAI] Failed to parse JSON from response:', response.text.slice(0, 150));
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
        `[NewsAI:Gemini] Enriched ${results.size}/${inputs.length} stories in ${Date.now() - startTime}ms`
      );
    } catch (err) {
      console.warn('[GeminiNewsAI] Enrichment timed out or failed, falling back:', err);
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
      ? AbortSignal.any([signal, AbortSignal.timeout(4_000)])
      : AbortSignal.timeout(4_000);

    try {
      const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
      const response = await generateText({
        model: google('gemini-2.5-flash'),
        prompt,
        abortSignal: effectiveSignal,
      });

      const parsed = extractJson(response.text);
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
      console.warn('[GeminiNewsAI] Disambiguation timed out or failed:', err);
    }

    return { stockTickers: [], isCrypto: false };
  }
}
