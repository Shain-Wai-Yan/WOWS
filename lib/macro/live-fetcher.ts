import type { CentralBank, CountryMacroProfile } from "./types.ts";
import { WORLD_INDICATORS_SNAPSHOT } from "./snapshots/world-indicators.ts";
import { CENTRAL_BANKS_REGISTRY } from "./registry/central-banks.ts";

const FETCH_TIMEOUT_MS = 6000;

/**
 * Fetches the latest published data point for a FRED economic series.
 * (UNRATE = US Unemployment, FEDFUNDS = Effective Fed Funds, DGS10 = 10Y Treasury).
 */
export async function fetchFredLatest(
  seriesId: string
): Promise<{ date: string; value: number } | null> {
  try {
    const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(
      seriesId
    )}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; WOWSTerminal/1.0)" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: 3600 },
    });

    if (!res.ok) return null;

    const text = await res.text();
    const lines = text.trim().split("\n");
    if (lines.length < 2) return null;

    // Scan backwards from the end to find the most recent non-empty, valid entry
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
    console.warn(`[MacroFetcher] FRED fetch failed for ${seriesId}:`, err);
    return null;
  }
}

/**
 * Fetches the latest available value for an indicator from the World Bank Indicators API.
 */
export async function fetchWorldBankLatest(
  countryIso3: string,
  indicatorId: string
): Promise<{ date: string; value: number } | null> {
  try {
    const url = `https://api.worldbank.org/v2/country/${encodeURIComponent(
      countryIso3
    )}/indicator/${encodeURIComponent(indicatorId)}?format=json&per_page=5`;

    const res = await fetch(url, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      next: { revalidate: 86400 },
    });

    if (!res.ok) return null;

    const data = await res.json();
    if (!Array.isArray(data) || !Array.isArray(data[1])) return null;

    const records = data[1];
    const latest = records.find(
      (r: { value: number | null }) => r?.value !== null && typeof r?.value === "number"
    );

    if (latest && typeof latest.value === "number") {
      return { date: latest.date, value: latest.value };
    }
    return null;
  } catch (err) {
    return null;
  }
}

/**
 * Utility: executes promises in small batches to respect public API rate limits.
 */
async function runInBatches<T, R>(
  items: T[],
  batchSize: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkResults = await Promise.all(chunk.map(fn));
    results.push(...chunkResults);
  }
  return results;
}

/**
 * Dynamically overlays live readings from FRED and the World Bank
 * onto the baseline sovereign profiles.
 */
export async function fetchLiveMacroProfiles(): Promise<CountryMacroProfile[]> {
  const profiles = JSON.parse(
    JSON.stringify(WORLD_INDICATORS_SNAPSHOT)
  ) as CountryMacroProfile[];

  // 1. Live US Macro from FRED
  const [usUnemployment, fedFundsRate, us10YYield] = await Promise.allSettled([
    fetchFredLatest("UNRATE"),
    fetchFredLatest("FEDFUNDS"),
    fetchFredLatest("DGS10"),
  ]);

  const usProfile = profiles.find((p) => p.iso3 === "USA");
  if (usProfile) {
    if (usUnemployment.status === "fulfilled" && usUnemployment.value) {
      usProfile.unemploymentRate.value = usUnemployment.value.value;
      usProfile.unemploymentRate.period = usUnemployment.value.date;
      usProfile.unemploymentRate.retrievedAt = new Date().toISOString();
      usProfile.unemploymentRate.source = "U.S. Bureau of Labor Statistics (via FRED UNRATE)";
    }

    if (fedFundsRate.status === "fulfilled" && fedFundsRate.value) {
      usProfile.policyRate.value = fedFundsRate.value.value;
      usProfile.policyRate.period = fedFundsRate.value.date;
      usProfile.policyRate.retrievedAt = new Date().toISOString();
      usProfile.policyRate.source = "Federal Reserve Board (via FRED FEDFUNDS)";
    }

    if (us10YYield.status === "fulfilled" && us10YYield.value) {
      usProfile.sovereign10YYield.value = us10YYield.value.value;
      usProfile.sovereign10YYield.period = us10YYield.value.date;
      usProfile.sovereign10YYield.retrievedAt = new Date().toISOString();
      usProfile.sovereign10YYield.source = "U.S. Treasury (via FRED DGS10)";
    }
  }

  // 2. Refresh priority global economies with live World Bank telemetry concurrently
  const priorityIsos = new Set(["CHN", "JPN", "DEU", "GBR", "IND", "FRA", "CAN"]);
  const priorityProfiles = profiles.filter((p) => priorityIsos.has(p.iso3));

  await Promise.allSettled(
    priorityProfiles.map(async (profile) => {
      try {
        const [gdpGrowth, unemployment] = await Promise.all([
          fetchWorldBankLatest(profile.iso3, "NY.GDP.MKTP.KD.ZG"),
          fetchWorldBankLatest(profile.iso3, "SL.UEM.TOTL.ZS"),
        ]);

        if (gdpGrowth) {
          profile.gdpGrowthYoY.value = Number(gdpGrowth.value.toFixed(2));
          profile.gdpGrowthYoY.period = gdpGrowth.date;
          profile.gdpGrowthYoY.retrievedAt = new Date().toISOString();
          profile.gdpGrowthYoY.source = "World Bank (NY.GDP.MKTP.KD.ZG)";
        }

        if (unemployment) {
          profile.unemploymentRate.value = Number(unemployment.value.toFixed(2));
          profile.unemploymentRate.period = unemployment.date;
          profile.unemploymentRate.retrievedAt = new Date().toISOString();
          profile.unemploymentRate.source = "World Bank / ILO (SL.UEM.TOTL.ZS)";
        }
      } catch {
        // Retain verified institutional baseline values
      }
    })
  );

  return profiles;
}

/**
 * Dynamically updates Central Bank policy rates with live feeds.
 */
export async function fetchLiveCentralBanks(): Promise<CentralBank[]> {
  const centralBanks = JSON.parse(
    JSON.stringify(CENTRAL_BANKS_REGISTRY)
  ) as CentralBank[];

  const fedFunds = await fetchFredLatest("FEDFUNDS");
  if (fedFunds) {
    const fed = centralBanks.find((cb) => cb.id === "fed");
    if (fed) {
      fed.currentRate.value = fedFunds.value;
      fed.currentRate.period = `Effective Rate (${fedFunds.date})`;
      fed.currentRate.retrievedAt = new Date().toISOString();
      fed.currentRate.source = "Federal Reserve Board (via FRED FEDFUNDS)";
    }
  }

  return centralBanks;
}
