import type { CountryMacroProfile, MacroDataPoint } from "../types.ts";
import type { MacroIndicatorKey, MacroProvider, MacroProviderMetadata } from "./types.ts";

const FRED_SERIES_MAP: Record<MacroIndicatorKey, { seriesId: string; unit: string; name: string } | null> = {
  sovereign10YYield: { seriesId: "DGS10", unit: "%", name: "10-Year Treasury Constant Maturity Rate" },
  policyRate: { seriesId: "FEDFUNDS", unit: "%", name: "Federal Funds Effective Rate" },
  unemploymentRate: { seriesId: "UNRATE", unit: "%", name: "U.S. Civilian Unemployment Rate" },
  inflationCPI: { seriesId: "CPIAUCSL", unit: "%", name: "Consumer Price Index for All Urban Consumers" },
  gdpGrowthYoY: { seriesId: "A191RL1Q225SBEA", unit: "%", name: "Real GDP Growth (Annualized)" },
  gdpNominal: { seriesId: "GDP", unit: "T USD", name: "Gross Domestic Product" },
  debtToGDP: { seriesId: "GFDEGDQ188S", unit: "%", name: "Federal Debt: Total Public Debt as Percent of GDP" },
  tradeBalance: { seriesId: "BOPB9", unit: "B USD", name: "U.S. Balance on Goods and Services" },
};

interface CacheEntry {
  data: MacroDataPoint<number>;
  expiresAt: number;
}

export class FredProvider implements MacroProvider {
  readonly metadata: MacroProviderMetadata = {
    id: "fred",
    name: "Federal Reserve Economic Data (FRED)",
    priority: 100,
    rateLimitPerMin: 120,
    supportedIndicators: [
      "sovereign10YYield",
      "policyRate",
      "unemploymentRate",
      "inflationCPI",
      "gdpGrowthYoY",
      "gdpNominal",
      "debtToGDP",
      "tradeBalance",
    ],
    supportedCountries: ["USA"],
  };

  private cache = new Map<string, CacheEntry>();
  private readonly defaultTtlMs = 15 * 60 * 1000; // 15 minutes
  private readonly fetchTimeoutMs = 6000;

  /**
   * Fetch a single indicator for a sovereign nation (USA only for primary FRED).
   */
  async fetchIndicator(
    iso3: string,
    indicator: MacroIndicatorKey
  ): Promise<MacroDataPoint<number> | null> {
    if (iso3.toUpperCase() !== "USA") return null;

    const mapping = FRED_SERIES_MAP[indicator];
    if (!mapping) return null;

    const cacheKey = `USA:${indicator}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const latest = await this.fetchSeries(mapping.seriesId);
    if (!latest) return null;

    let finalValue = latest.value;
    const unit = mapping.unit;

    // FRED GDP is reported in Billions USD; normalize to Trillion USD
    if (indicator === "gdpNominal") {
      finalValue = Number((finalValue / 1000).toFixed(2));
    }

    const dataPoint: MacroDataPoint<number> = {
      value: finalValue,
      status: "official_reported",
      unit,
      period: latest.date,
      observationDate: latest.date,
      publishedAt: new Date().toISOString(),
      retrievedAt: new Date().toISOString(),
      source: `Federal Reserve Bank of St. Louis (${mapping.name})`,
      sourceUrl: `https://fred.stlouisfed.org/series/${mapping.seriesId}`,
      revision: "preliminary",
    };

    this.cache.set(cacheKey, {
      data: dataPoint,
      expiresAt: Date.now() + this.defaultTtlMs,
    });

    return dataPoint;
  }

  /**
   * Fetch all supported indicators for USA.
   */
  async fetchCountryProfile(iso3: string): Promise<Partial<CountryMacroProfile> | null> {
    if (iso3.toUpperCase() !== "USA") return null;

    const [yield10Y, rate, unemp, cpi, gdpGrowth, gdpNominal, debt, trade] = await Promise.all([
      this.fetchIndicator("USA", "sovereign10YYield"),
      this.fetchIndicator("USA", "policyRate"),
      this.fetchIndicator("USA", "unemploymentRate"),
      this.fetchIndicator("USA", "inflationCPI"),
      this.fetchIndicator("USA", "gdpGrowthYoY"),
      this.fetchIndicator("USA", "gdpNominal"),
      this.fetchIndicator("USA", "debtToGDP"),
      this.fetchIndicator("USA", "tradeBalance"),
    ]);

    const result: Partial<CountryMacroProfile> = {};
    if (yield10Y) result.sovereign10YYield = yield10Y;
    if (rate) result.policyRate = rate;
    if (unemp) result.unemploymentRate = unemp;
    if (cpi) result.inflationCPI = cpi;
    if (gdpGrowth) result.gdpGrowthYoY = gdpGrowth;
    if (gdpNominal) result.gdpNominal = gdpNominal;
    if (debt) result.debtToGDP = debt;
    if (trade) result.tradeBalance = trade;

    return result;
  }

  /**
   * Direct CSV stream fetcher for FRED series.
   */
  private async fetchSeries(seriesId: string): Promise<{ date: string; value: number } | null> {
    try {
      const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(
        seriesId
      )}`;
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; WOWSTerminal/1.0)" },
        signal: AbortSignal.timeout(this.fetchTimeoutMs),
      });

      if (!res.ok) return null;

      const text = await res.text();
      const lines = text.trim().split("\n");
      if (lines.length < 2) return null;

      // Scan backwards from the end to find the most recent valid observation
      for (let i = lines.length - 1; i >= 1; i--) {
        const parts = lines[i].split(",");
        if (parts.length >= 2) {
          const date = parts[0].trim();
          const rawVal = parts[1].trim();
          const val = parseFloat(rawVal);
          if (!isNaN(val) && rawVal !== ".") {
            return { date, value: val };
          }
        }
      }
      return null;
    } catch (err) {
      console.warn(`[FredProvider] Fetch failed for series ${seriesId}:`, err);
      return null;
    }
  }
}
