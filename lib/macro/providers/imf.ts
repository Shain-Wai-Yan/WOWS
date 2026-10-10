import type { CountryMacroProfile, IndicatorCoverageStatus, MacroDataPoint } from "../types.ts";
import type { MacroIndicatorKey, MacroProvider, MacroProviderMetadata } from "./types.ts";

const IMF_WEO_INDICATOR_MAP: Record<
  MacroIndicatorKey,
  { code: string; unit: string; name: string } | null
> = {
  gdpGrowthYoY: { code: "NGDP_RPCH", unit: "%", name: "Real GDP Growth (Annual % Change)" },
  inflationCPI: { code: "PCPIPCH", unit: "%", name: "Inflation, Consumer Prices (Annual % Change)" },
  debtToGDP: { code: "GGXWDG_NGDP", unit: "%", name: "General Government Gross Debt (% of GDP)" },
  gdpNominal: { code: "NGDPD", unit: "T USD", name: "Gross Domestic Product, Current Prices" },
  tradeBalance: { code: "BCA_NGDPD", unit: "%", name: "Current Account Balance (% of GDP)" },
  unemploymentRate: { code: "LUR", unit: "%", name: "Unemployment Rate (% of Labor Force)" },
  policyRate: null,
  sovereign10YYield: null,
};

interface CacheEntry {
  data: MacroDataPoint<number>;
  expiresAt: number;
}

export class ImfProvider implements MacroProvider {
  readonly metadata: MacroProviderMetadata = {
    id: "imf",
    name: "International Monetary Fund (IMF WEO SDMX)",
    priority: 70,
    rateLimitPerMin: 60,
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
   * Fetch a single indicator from the official IMF SDMX 2.1 API.
   * Dimension order: COUNTRY.INDICATOR.FREQUENCY (e.g. USA.NGDP_RPCH.A)
   */
  async fetchIndicator(
    iso3: string,
    indicator: MacroIndicatorKey
  ): Promise<MacroDataPoint<number> | null> {
    const mapping = IMF_WEO_INDICATOR_MAP[indicator];
    if (!mapping) return null;

    const normalizedIso3 = iso3.toUpperCase();
    const cacheKey = `${normalizedIso3}:${indicator}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    try {
      const url = `https://api.imf.org/external/sdmx/2.1/data/WEO/${encodeURIComponent(
        normalizedIso3
      )}.${encodeURIComponent(mapping.code)}.A`;

      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; WOWSMacroEngine/2.0)" },
        signal: AbortSignal.timeout(this.fetchTimeoutMs),
      });

      if (!res.ok) return null;

      const xmlText = await res.text();
      const obsTagRegex = /<Obs\b([^>]*)\/?>/gi;
      const observations: Array<{ year: number; value: number }> = [];

      let tagMatch;
      while ((tagMatch = obsTagRegex.exec(xmlText)) !== null) {
        const attrs = tagMatch[1];
        const timeMatch = /TIME_PERIOD="(\d+)"/i.exec(attrs);
        const valMatch = /OBS_VALUE="([^"]+)"/i.exec(attrs);
        if (timeMatch && valMatch) {
          const year = parseInt(timeMatch[1], 10);
          const value = parseFloat(valMatch[1]);
          if (!isNaN(year) && !isNaN(value)) {
            observations.push({ year, value });
          }
        }
      }

      if (observations.length === 0) return null;

      // Filter observations: IMF WEO publishes forward projections up to 5 years out.
      // We pick the latest observation that is <= current calendar year to ensure historical fidelity.
      const currentYear = new Date().getUTCFullYear();
      const historicalOrCurrent = observations.filter((obs) => obs.year <= currentYear);

      // If no observation <= current year, pick earliest available
      const latest = historicalOrCurrent.length > 0
        ? historicalOrCurrent[historicalOrCurrent.length - 1]
        : observations[0];

      let finalValue = latest.value;
      const unit = mapping.unit;

      // Normalize nominal GDP from Billions USD to Trillion USD
      if (indicator === "gdpNominal") {
        finalValue = Number((finalValue / 1000).toFixed(3));
      } else {
        finalValue = Number(finalValue.toFixed(2));
      }

      const status: IndicatorCoverageStatus =
        currentYear - latest.year > 2 ? "stale_historical" : "official_reported";

      const point: MacroDataPoint<number> = {
        value: finalValue,
        status,
        unit,
        period: `${latest.year} (Annual)`,
        observationDate: `${latest.year}-12-31`,
        publishedAt: new Date().toISOString(),
        retrievedAt: new Date().toISOString(),
        source: `IMF World Economic Outlook (${mapping.name})`,
        sourceUrl: `https://data.imf.org/en/datasets/IMF.RES:WEO`,
        revision: "final",
      };

      this.cache.set(cacheKey, {
        data: point,
        expiresAt: Date.now() + this.defaultTtlMs,
      });

      return point;
    } catch (err) {
      console.warn(`[ImfProvider] Fetch failed for ${normalizedIso3}.${indicator}:`, err);
      return null;
    }
  }

  /**
   * Fetch partial profile containing all supported IMF indicators.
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
