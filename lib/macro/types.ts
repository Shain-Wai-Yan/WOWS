/**
 * Macroeconomic and sovereign telemetry data contracts for WOWS.
 *
 * Designed with strict institutional provenance from Day 1:
 * Every data point retains its reporting agency, period, publication date,
 * and reference URL to ensure institutional credibility.
 */

export type IndicatorCoverageStatus =
  | "official_reported"     // Direct national or multilateral statistical release
  | "modeled_estimate"      // Multilateral benchmark model (e.g. ILO modeled unemployment)
  | "stale_historical"      // Last reported > 2 years ago (e.g. conflict states)
  | "not_available"         // No market or statistical collection exists (e.g. no 10Y bond for microstates)
  | "discontinued";         // Series ceased by reporting agency

export interface MacroDataPoint<T = number> {
  value: T;
  status?: IndicatorCoverageStatus;
  unit?: string;               // e.g. "%", "T USD", "B USD", "bps"
  period: string;             // e.g. "Q2 2026", "Sep 2026", "2025"
  observationDate?: string;   // ISO date e.g. "2026-06-30"
  publishedAt: string;        // ISO date string
  retrievedAt: string;        // ISO date string of verification
  source: string;             // e.g. "U.S. Bureau of Labor Statistics", "World Bank"
  sourceUrl?: string;         // e.g. "https://www.bls.gov/cpi"
  revision?: "preliminary" | "revised" | "final";
  nextReleaseEstimatedAt?: string; // Estimated next release date
}

export type EconomicRegion = "Americas" | "Europe" | "Asia-Pacific" | "Middle East" | "Africa" | "Global";

export interface CountryMacroProfile {
  iso3: string;               // ISO 3166-1 alpha-3 (e.g. "USA", "CHN", "JPN")
  iso2: string;               // ISO 3166-1 alpha-2 (e.g. "US", "CN", "JP")
  name: string;
  flag: string;
  region: EconomicRegion;
  gdpNominal: MacroDataPoint<number>;       // In Trillion USD
  gdpGrowthYoY: MacroDataPoint<number>;     // Annual percent change %
  inflationCPI: MacroDataPoint<number>;     // Consumer price index YoY %
  policyRate: MacroDataPoint<number>;       // Benchmark central bank rate %
  sovereign10YYield: MacroDataPoint<number>;// 10-Year Government Bond Yield %
  unemploymentRate: MacroDataPoint<number>; // % of labor force
  debtToGDP: MacroDataPoint<number>;        // General government debt % of GDP
  tradeBalance: MacroDataPoint<number>;     // Current account / trade balance in Billion USD
  currency: string;                         // e.g. "USD", "EUR", "JPY"
  benchmarkIndex: {
    symbol: string;
    name: string;
    change24h?: number;
  };
  centralBankId?: string;
  keyCommodities?: string[];
}

export type MonetaryStance = "hawkish" | "neutral" | "dovish";

export interface CentralBank {
  id: string;                               // e.g. "fed", "ecb", "boj", "boe", "pboc"
  name: string;                             // e.g. "Federal Reserve"
  country: string;                          // "United States"
  flag: string;                             // "🇺🇸"
  currency: string;                         // "USD"
  rateName: string;                         // e.g. "Fed Funds Target Rate"
  currentRate: MacroDataPoint<number>;      // Current upper bound or policy rate %
  previousRate: number;
  changeBps: number;                        // Change in basis points vs prior meeting
  stance: MonetaryStance;
  lastDecisionDate: string;                 // ISO date
  lastDecisionSummary: string;
  nextMeetingDate: string;                  // ISO date
  meetingSchedule: string[];                // Scheduled meeting dates
  rateHistory: Array<{ date: string; rate: number }>;
  overnightBenchmark?: {
    code: string;                           // "SOFR", "€STR", "SONIA", "TONAR", "SARON", "CORRA"
    rate: number;                           // 4.82%
    name: string;                           // "Secured Overnight Financing Rate"
    spreadVsTargetBps: number;              // -8 bps
  };
  m2YoYGrowth?: number;                     // e.g. 2.4%
  balanceSheetTrillions?: number;           // e.g. 7.15 ($T)
}

export interface RateDifferential {
  baseCurrency: string;                     // e.g. "USD"
  quoteCurrency: string;                    // e.g. "JPY"
  baseRate: number;                         // e.g. 4.50
  quoteRate: number;                        // e.g. 0.50
  spread: number;                           // baseRate - quoteRate e.g. +4.00%
  pairSymbol: string;                       // "USDJPY"
  carryDirection: "long_base" | "neutral" | "short_base";
  commentary: string;
}

export interface GlobalPulse {
  growth: {
    score: number;                          // 0 - 100
    status: "robust" | "moderate" | "cooling" | "contracting";
  };
  inflation: {
    score: number;                          // 0 - 100
    status: "elevated" | "sticky" | "easing" | "target";
  };
  policy: {
    score: number;                          // 0 - 100
    status: "restrictive" | "neutral" | "accommodative";
  };
  liquidity: {
    score: number;                          // 0 - 100
    status: "expanding" | "neutral" | "tightening";
  };
  risk: {
    score: number;                          // 0 - 100
    status: "low" | "moderate" | "elevated" | "high";
  };
  headline: string;
  narrative: string;
  asOf: string;
}

export interface MacroTransmissionChain {
  id: string;
  title: string;
  triggerEvent: string;
  category: "rates" | "inflation" | "energy" | "liquidity" | "fx";
  transmissionNodes: Array<{
    step: number;
    title: string;
    impact: "positive" | "negative" | "neutral";
    description: string;
  }>;
  winners: Array<{
    symbol: string;
    name: string;
    sector: string;
    rationale: string;
  }>;
  losers: Array<{
    symbol: string;
    name: string;
    sector: string;
    rationale: string;
  }>;
  aiPromptContext: string;
}

export const MACRO_CALENDAR_PREVIEW_LIMIT = 6;

export interface MacroCalendarEvent {
  id: string;
  country: string;
  flag: string;
  event: string;
  date: string;                             // ISO datetime
  impact: "high" | "medium" | "low";
  actual?: number;
  estimate?: number;
  previous?: number;
  unit?: string;
  surprise?: "beat" | "miss" | "in_line";
  source: string;
  region?: EconomicRegion;
  iso3?: string;
  currency?: string;
  category?: "monetary" | "inflation" | "gdp" | "labor" | "trade" | "activity";
}

export interface YieldCurveSpread {
  id: string;
  name: string;                             // e.g. "US 10Y - 2Y Spread"
  shortName: string;                        // "10Y - 2Y"
  spreadBps: number;                        // e.g. 47 (bps)
  spreadPercent: number;                    // e.g. 0.47%
  status: "inverted" | "flat" | "steepening" | "normal";
  period: string;
  seriesId: string;
  historicalInterpretation: string;
}

export interface CommodityFlow {
  id: string;
  name: string;                             // e.g. "Brent Crude Oil"
  category: "Energy" | "Industrial Metals" | "Precious Metals" | "Agriculture" | "Maritime Shipping";
  priceIndicator: string;                   // e.g. "$74.29 / bbl"
  unit?: string;
  symbol?: string;
  priceNumeric?: number;
  change24h?: number;
  netExporters: Array<{ country: string; flag: string; share: string }>;
  netImporters: Array<{ country: string; flag: string; share: string }>;
  macroImpact: string;
  strategicChokepoint?: string;             // e.g. "Strait of Hormuz (21M bbl/day)"
  source?: string;
  sourceUrl?: string;
}
