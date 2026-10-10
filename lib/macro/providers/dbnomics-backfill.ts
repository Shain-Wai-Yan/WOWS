import type { CountryMacroProfile, IndicatorCoverageStatus, MacroDataPoint } from "../types.ts";
import type { MacroIndicatorKey, MacroProvider, MacroProviderMetadata } from "./types.ts";

const DBNOMICS_SERIES_MAP: Record<MacroIndicatorKey, { code: string; unit: string; name: string } | null> = {
  gdpGrowthYoY: { code: "NGDP_RPCH", unit: "%", name: "Real GDP Growth Rate" },
  inflationCPI: { code: "PCPIPCH", unit: "%", name: "CPI Inflation YoY" },
  debtToGDP: { code: "GGXWDG_NGDP", unit: "%", name: "General Government Debt % GDP" },
  gdpNominal: { code: "NGDPD", unit: "T USD", name: "Gross Domestic Product" },
  tradeBalance: { code: "BCA_NGDPD", unit: "%", name: "Current Account Balance % GDP" },
  unemploymentRate: { code: "LUR", unit: "%", name: "Unemployment Rate" },
  policyRate: null,
  sovereign10YYield: null,
};

interface CacheEntry {
  data: MacroDataPoint<number>;
  expiresAt: number;
}

export class DbnomicsBackfillProvider implements MacroProvider {
  readonly metadata: MacroProviderMetadata = {
    id: "dbnomics",
    name: "DBnomics Auxiliary Backfill Adapter",
    priority: 20,
    rateLimitPerMin: 60,
    isAuxiliaryBackfill: true,
    supportedIndicators: [
      "gdpGrowthYoY",
      "inflationCPI",
      "debtToGDP",
      "gdpNominal",
      "tradeBalance",
      "unemploymentRate",
    ],
    supportedCountries: "ALL",
  };

  private cache = new Map<string, CacheEntry>();
  private readonly defaultTtlMs = 60 * 60 * 1000; // 1 hour in-memory cache
  private readonly fetchTimeoutMs = 8000;

  /**
   * Fetch an indicator via DBnomics REST API (IMF WEO dataset bridge).
   */
  async fetchIndicator(
    iso3: string,
    indicator: MacroIndicatorKey
  ): Promise<MacroDataPoint<number> | null> {
    const mapping = DBNOMICS_SERIES_MAP[indicator];
    if (!mapping) return null;

    const normalizedIso3 = iso3.toUpperCase();
    const cacheKey = `${normalizedIso3}:${indicator}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    try {
      const url = `https://api.db.nomics.world/v22/series/IMF/WEO:latest/${encodeURIComponent(
        normalizedIso3
      )}.${encodeURIComponent(mapping.code)}?observations=1`;

      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; WOWSMacroEngine/2.0)" },
        redirect: "follow",
        signal: AbortSignal.timeout(this.fetchTimeoutMs),
      });

      if (!res.ok) return null;

      const data = await res.json();
      const doc = data?.series?.docs?.[0];
      if (!doc || !Array.isArray(doc.period) || !Array.isArray(doc.value)) {
        return null;
      }

      const periods: string[] = doc.period;
      const values: (number | null)[] = doc.value;

      const currentYear = new Date().getUTCFullYear();
      let bestIndex = -1;

      // Find the most recent observation <= current calendar year
      for (let i = periods.length - 1; i >= 0; i--) {
        const year = parseInt(periods[i], 10);
        const val = values[i];
        if (!isNaN(year) && year <= currentYear && val !== null && typeof val === "number" && !isNaN(val)) {
          bestIndex = i;
          break;
        }
      }

      // If no past/current observation found, pick latest valid entry
      if (bestIndex === -1) {
        for (let i = periods.length - 1; i >= 0; i--) {
          const val = values[i];
          if (val !== null && typeof val === "number" && !isNaN(val)) {
            bestIndex = i;
            break;
          }
        }
      }

      if (bestIndex === -1) return null;

      let finalValue = values[bestIndex] as number;
      const periodStr = periods[bestIndex];
      const obsYear = parseInt(periodStr, 10);

      // Normalize nominal GDP from Billions to Trillions
      if (indicator === "gdpNominal") {
        finalValue = Number((finalValue / 1000).toFixed(3));
      } else {
        finalValue = Number(finalValue.toFixed(2));
      }

      const status: IndicatorCoverageStatus =
        !isNaN(obsYear) && currentYear - obsYear > 2 ? "stale_historical" : "official_reported";

      const point: MacroDataPoint<number> = {
        value: finalValue,
        status,
        unit: mapping.unit,
        period: `${periodStr} (Annual)`,
        observationDate: `${periodStr}-12-31`,
        publishedAt: new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        source: `DBnomics Bridge (${mapping.name})`,
        sourceUrl: `https://db.nomics.world/IMF/WEO:latest/${normalizedIso3}.${mapping.code}`,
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
      console.warn(`[DbnomicsBackfill] Fetch failed for ${normalizedIso3}.${indicator}:`, err);
      return null;
    }
  }

  /**
   * Fetch partial profile containing all supported backfill indicators.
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
}
