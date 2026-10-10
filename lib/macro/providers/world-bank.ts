import type { CountryMacroProfile, IndicatorCoverageStatus, MacroDataPoint } from "../types.ts";
import type { MacroIndicatorKey, MacroProvider, MacroProviderMetadata } from "./types.ts";

const WB_INDICATOR_MAP: Record<
  MacroIndicatorKey,
  { code: string; unit: string; name: string; isModeled?: boolean } | null
> = {
  gdpGrowthYoY: { code: "NY.GDP.MKTP.KD.ZG", unit: "%", name: "GDP growth (annual %)" },
  gdpNominal: { code: "NY.GDP.MKTP.CD", unit: "T USD", name: "GDP (current US$)" },
  inflationCPI: { code: "FP.CPI.TOTL.ZG", unit: "%", name: "Inflation, consumer prices (annual %)" },
  unemploymentRate: { code: "SL.UEM.TOTL.ZS", unit: "%", name: "Unemployment, total (% of total labor force)", isModeled: true },
  debtToGDP: { code: "GC.DOD.TOTL.GD.ZS", unit: "%", name: "Central government debt, total (% of GDP)" },
  policyRate: null,
  sovereign10YYield: null,
  tradeBalance: { code: "BN.CAB.XOKA.CD", unit: "B USD", name: "Current account balance (BoP, current US$)" },
};

interface CacheEntry {
  data: MacroDataPoint<number>;
  expiresAt: number;
}

export class WorldBankProvider implements MacroProvider {
  readonly metadata: MacroProviderMetadata = {
    id: "world_bank",
    name: "World Bank Indicators API v2",
    priority: 80,
    rateLimitPerMin: 120,
    supportedIndicators: [
      "gdpGrowthYoY",
      "gdpNominal",
      "inflationCPI",
      "unemploymentRate",
      "debtToGDP",
      "tradeBalance",
    ],
    supportedCountries: "ALL",
  };

  private cache = new Map<string, CacheEntry>();
  private readonly defaultTtlMs = 60 * 60 * 1000; // 1 hour in-memory cache
  private readonly fetchTimeoutMs = 8000;
  private readonly maxConcurrency = 5;
  private activeRequests = 0;
  private queue: Array<() => void> = [];

  /**
   * Acquire a concurrency slot in the token bucket queue.
   */
  private async acquireSlot(): Promise<void> {
    if (this.activeRequests < this.maxConcurrency) {
      this.activeRequests++;
      return;
    }
    return new Promise<void>((resolve) => {
      this.queue.push(() => {
        this.activeRequests++;
        resolve();
      });
    });
  }

  /**
   * Release a concurrency slot and dispatch the next queued request.
   */
  private releaseSlot(): void {
    this.activeRequests--;
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      if (next) next();
    }
  }

  /**
   * Fetch a single indicator for a given sovereign ISO-3 code.
   */
  async fetchIndicator(
    iso3: string,
    indicator: MacroIndicatorKey
  ): Promise<MacroDataPoint<number> | null> {
    const mapping = WB_INDICATOR_MAP[indicator];
    if (!mapping) return null;

    const normalizedIso3 = iso3.toUpperCase();
    const cacheKey = `${normalizedIso3}:${indicator}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    await this.acquireSlot();
    try {
      // Strict HTTPS requirement
      const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(
        normalizedIso3
      )}/indicator/${encodeURIComponent(mapping.code)}?format=json&per_page=5`;

      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; WOWSMacroEngine/2.0)" },
        signal: AbortSignal.timeout(this.fetchTimeoutMs),
      });

      if (!res.ok) return null;

      const data = await res.json();
      if (!Array.isArray(data) || !Array.isArray(data[1])) return null;

      const records = data[1];
      const latest = records.find(
        (r: { value: number | null }) => r?.value !== null && typeof r?.value === "number"
      );

      if (!latest || typeof latest.value !== "number") {
        return null;
      }

      let finalValue = latest.value;
      const unit = mapping.unit;

      // Normalize nominal GDP from Raw USD to Trillion USD
      if (indicator === "gdpNominal") {
        finalValue = Number((finalValue / 1e12).toFixed(3));
      } else if (indicator === "tradeBalance") {
        finalValue = Number((finalValue / 1e9).toFixed(2));
      } else {
        finalValue = Number(finalValue.toFixed(2));
      }

      const observationYear = parseInt(latest.date, 10);
      const currentYear = new Date().getUTCFullYear();
      let status: IndicatorCoverageStatus = "official_reported";

      if (mapping.isModeled) {
        status = "modeled_estimate";
      } else if (!isNaN(observationYear) && currentYear - observationYear > 2) {
        status = "stale_historical";
      }

      const point: MacroDataPoint<number> = {
        value: finalValue,
        status,
        unit,
        period: latest.date,
        observationDate: `${latest.date}-12-31`,
        publishedAt: new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        source: `World Bank (${mapping.name})`,
        sourceUrl: `https://data.worldbank.org/indicator/${mapping.code}?locations=${normalizedIso3}`,
        revision: "final",
      };

      if (this.cache.size >= 1000) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) this.cache.delete(oldestKey);
      }

      this.cache.set(cacheKey, {
        data: point,
        expiresAt: Date.now() + this.defaultTtlMs,
      });

      return point;
    } catch (err) {
      console.warn(`[WorldBankProvider] Fetch failed for ${normalizedIso3}.${indicator}:`, err);
      return null;
    } finally {
      this.releaseSlot();
    }
  }

  /**
   * Fetch all supported World Bank indicators for a sovereign country.
   */
  async fetchCountryProfile(iso3: string): Promise<Partial<CountryMacroProfile> | null> {
    const supported = this.metadata.supportedIndicators;
    const results = await Promise.all(
      supported.map(async (ind) => {
        const point = await this.fetchIndicator(iso3, ind);
        return [ind, point] as const;
      })
    );

    const profile: Partial<CountryMacroProfile> = {};
    for (const [ind, point] of results) {
      if (point) {
        (profile as Record<string, unknown>)[ind] = point;
      }
    }

    return Object.keys(profile).length > 0 ? profile : null;
  }

  /**
   * Batch fetch an indicator across multiple countries respecting concurrency limits.
   */
  async fetchIndicatorBatch(
    iso3List: string[],
    indicator: MacroIndicatorKey
  ): Promise<Map<string, MacroDataPoint<number>>> {
    const results = new Map<string, MacroDataPoint<number>>();
    await Promise.all(
      iso3List.map(async (iso3) => {
        const point = await this.fetchIndicator(iso3, indicator);
        if (point) results.set(iso3, point);
      })
    );
    return results;
  }
}
