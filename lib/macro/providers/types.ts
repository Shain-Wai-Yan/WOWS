import type { CountryMacroProfile, IndicatorCoverageStatus, MacroDataPoint } from "../types.ts";

/**
 * Standard macroeconomic indicators supported across the WOWS Sovereign Telemetry Engine.
 */
export type MacroIndicatorKey =
  | "gdpNominal"
  | "gdpGrowthYoY"
  | "inflationCPI"
  | "policyRate"
  | "sovereign10YYield"
  | "unemploymentRate"
  | "debtToGDP"
  | "tradeBalance";

export const MACRO_INDICATOR_KEYS: readonly MacroIndicatorKey[] = [
  "gdpNominal",
  "gdpGrowthYoY",
  "inflationCPI",
  "policyRate",
  "sovereign10YYield",
  "unemploymentRate",
  "debtToGDP",
  "tradeBalance",
] as const;

/**
 * Metadata contract for a registered macro data provider.
 */
export interface MacroProviderMetadata {
  id: string;                       // e.g. "fred", "central_banks", "world_bank", "imf", "dbnomics"
  name: string;                     // e.g. "Federal Reserve Economic Data (FRED)"
  priority: number;                 // Base global tiebreaker priority (1-100)
  rateLimitPerMin: number;          // Safe throttle rate per minute
  supportedIndicators: MacroIndicatorKey[];
  supportedCountries: "ALL" | string[]; // "ALL" or array of ISO-3 sovereign codes
  isAuxiliaryBackfill?: boolean;    // When true, provider is strictly an auxiliary backfill (not in primary path)
}

/**
 * Canonical contract for all external and institutional data providers.
 * Follows OpenBB / CCXT provider abstraction principles.
 */
export interface MacroProvider {
  readonly metadata: MacroProviderMetadata;
  fetchIndicator(iso3: string, indicator: MacroIndicatorKey): Promise<MacroDataPoint<number> | null>;
  fetchCountryProfile(iso3: string): Promise<Partial<CountryMacroProfile> | null>;
  fetchIndicatorBatch?(iso3List: string[], indicator: MacroIndicatorKey): Promise<Map<string, MacroDataPoint<number>>>;
}

/**
 * Granular Source Resolution Rule.
 * Determines preferred and fallback provider adapters per (country, indicator).
 */
export interface SourceResolutionRule {
  country: string | "ALL";          // Specific ISO-3 code (e.g. "USA", "DEU", "JPN") or "ALL" default
  indicator: MacroIndicatorKey;
  preferredProviders: string[];     // Array of provider IDs in descending precedence order
  fallbackProviders: string[];      // Auxiliary fallbacks if preferred providers yield no data
}

/**
 * Lightweight pointer stored at `latest.json` on Cloudflare R2 / CDN.
 * Directs clients and Vercel SSR to the active immutable release snapshot.
 */
export interface ReleasePointer {
  activeReleaseId: string;          // e.g. "2026-10-07T120000Z"
  timestamp: string;               // ISO date string of atomic pointer update
  countryCount: number;            // Number of countries cataloged in active release
  generatedBy: string;             // Worker identifier e.g. "wows-macro-worker-v1"
}

/**
 * Manifest file cataloging coverage across all sovereign entities in an immutable release.
 */
export interface ImmutableReleaseManifest {
  releaseId: string;
  generatedAt: string;
  countryCount: number;
  activeIndicatorKeys: MacroIndicatorKey[];
  coverageMatrix: Record<string, Partial<Record<MacroIndicatorKey, IndicatorCoverageStatus>>>;
  provenanceSummary: Record<string, string>; // Provider ID -> number of observations provided
}

/**
 * Decoupled Historical Time Series observation record.
 * Stored at `releases/{releaseId}/countries/{iso3}/series/{indicator}.json`.
 */
export interface CountryHistoricalSeries {
  iso3: string;
  countryName: string;
  indicator: MacroIndicatorKey;
  unit: string;
  frequency: "daily" | "monthly" | "quarterly" | "annual";
  lastUpdated: string;
  observations: Array<{
    date: string;                  // Observation date e.g. "2026-06-30"
    period: string;                // e.g. "Q2 2026", "2025"
    value: number | null;
    status: IndicatorCoverageStatus;
    revision?: "preliminary" | "revised" | "final";
  }>;
}
