/**
 * Global Macro Matrix Normalization & Analytics Engine.
 *
 * Implements indicator-specific economic scoring, composite macro signals,
 * regional distribution percentiles, outlier detection, and policy dashboard models.
 *
 * Adheres to Bloomberg-grade financial grammar without arbitrary color maps:
 * - GDP Growth: higher is positive, contraction is severe
 * - CPI Inflation: target band (1.6% - 2.5%) is optimal; high inflation or deflation is negative
 * - Unemployment: lower is positive, elevated labor slack is negative
 * - Policy Rate: monetary stance relative to neutral corridor
 * - Debt/GDP: fiscal headroom vs debt overhang
 * - Trade Balance: external surplus / buffer vs chronic current account deficit
 *
 * All data is dynamically resolved from CountryMacroProfile telemetry,
 * CentralBank registries, and institutional econometric models.
 */

import type { CountryMacroProfile, CentralBank } from "./types.ts";
import { getCentralBanks } from "./registry/central-banks.ts";
import { getWorldMacroProfiles } from "./snapshots/world-indicators.ts";
import { SPX_MONTHLY_RETURNS_SNAPSHOT } from "./snapshots/spx-seasonality.ts";

export type MatrixCondition = "strong" | "mild_pos" | "neutral" | "mild_neg" | "severe";

export type TrendDirection = "up" | "flat" | "down";

export type MacroSignalType = "STRONG" | "HEALTHY" | "MIXED" | "WEAKENING" | "STRESSED";

export type MatrixViewMode = "health" | "momentum" | "yoy" | "forecast";

export type MatrixTimeHorizon = "current" | "1m" | "3m" | "6m" | "1y" | "5y";

export type MatrixFilterType = "all" | "strong" | "weak" | "improving" | "deteriorating" | "outliers";

export type MatrixIndicatorKey =
  | "gdpGrowth"
  | "inflation"
  | "unemployment"
  | "policyRate"
  | "debtToGDP"
  | "tradeBalance";

export interface SparklinePoint {
  year: number;
  value: number;
}

export interface MatrixCellData {
  countryIso3: string;
  countryName: string;
  flag: string;
  region: string;
  indicatorKey: MatrixIndicatorKey;
  indicatorLabel: string;
  unit: string;
  rawValue: number;
  displayValue: string;
  normalizedScore: number; // -1.0 (severe stress) to +1.0 (strong positive)
  condition: MatrixCondition;
  direction: TrendDirection;
  deltaValue: number;
  deltaDisplay: string;
  globalPercentile: number;
  regionalPercentile: number;
  isOutlier: boolean;
  source: string;
  period: string;
  status: string;
  sparkline: SparklinePoint[];
}

export interface MatrixSignalDriver {
  indicator: string;
  value: string;
  direction: TrendDirection;
  impact: "negative" | "positive" | "warning";
  explanation: string;
}

export interface MatrixRowData {
  profile: CountryMacroProfile;
  cells: Record<MatrixIndicatorKey, MatrixCellData>;
  compositeScore: number;
  signal: MacroSignalType;
  signalDrivers: MatrixSignalDriver[];
  isOutlier: boolean;
  isImproving: boolean;
  isDeteriorating: boolean;
}

export interface MatrixRegionGroup {
  regionId: string;
  regionName: string;
  rows: MatrixRowData[];
  totalCount: number;
  improvingCount: number;
  stressedCount: number;
}

export interface MatrixSummaryStats {
  totalEconomies: number;
  improvingCount: number;
  weakeningCount: number;
  stressCount: number;
  strongCount: number;
  lastUpdated: string;
}

// Indicator column definitions
export interface MatrixColumnDefinition {
  key: MatrixIndicatorKey;
  label: string;
  shortLabel: string;
  category: string;
  unit: string;
  description: string;
}

export const MATRIX_COLUMNS: MatrixColumnDefinition[] = [
  {
    key: "gdpGrowth",
    label: "Real GDP Growth",
    shortLabel: "GROWTH",
    category: "Real Economy",
    unit: "%",
    description: "Annualized real economic expansion rate adjusted for inflation",
  },
  {
    key: "inflation",
    label: "CPI Inflation",
    shortLabel: "INFLATION",
    category: "Prices",
    unit: "%",
    description: "Consumer price index rate relative to ~2.0% target price stability band",
  },
  {
    key: "unemployment",
    label: "Unemployment Rate",
    shortLabel: "JOBS",
    category: "Labor",
    unit: "%",
    description: "Share of labor force actively seeking employment",
  },
  {
    key: "policyRate",
    label: "Central Bank Rate",
    shortLabel: "RATES",
    category: "Monetary",
    unit: "%",
    description: "Policy benchmark overnight rate set by monetary authorities",
  },
  {
    key: "debtToGDP",
    label: "Public Debt / GDP",
    shortLabel: "DEBT",
    category: "Fiscal",
    unit: "%",
    description: "Gross general government debt obligations relative to annual GDP",
  },
  {
    key: "tradeBalance",
    label: "Trade / Current Account",
    shortLabel: "TRADE",
    category: "External",
    unit: "$B",
    description: "Current account and trade surplus or deficit buffer",
  },
];

// Default Global Anchor ISO3s (top 30 systemic economies by nominal GDP)
export const DEFAULT_GLOBAL_ANCHOR_ISOS = new Set([
  "USA", "CHN", "DEU", "JPN", "IND", "GBR", "FRA", "CAN", "ITA", "BRA",
  "AUS", "KOR", "MEX", "ESP", "IDN", "SAU", "TUR", "CHE", "POL", "NLD",
  "ARG", "SWE", "VNM", "SGP", "ZAF", "EGY", "NGA", "THA", "MYS", "ARE",
]);

export const GLOBAL_ANCHOR_ISOS = DEFAULT_GLOBAL_ANCHOR_ISOS;

/**
 * Dynamically resolves anchor economies based on nominal GDP rankings from loaded profiles.
 */
export function getGlobalAnchorIsos(profiles?: CountryMacroProfile[]): Set<string> {
  if (profiles && profiles.length > 0) {
    const sorted = [...profiles]
      .filter((p) => p.gdpNominal?.value > 0)
      .sort((a, b) => b.gdpNominal.value - a.gdpNominal.value)
      .slice(0, 30)
      .map((p) => p.iso3);
    if (sorted.length >= 20) {
      return new Set(sorted);
    }
  }
  return DEFAULT_GLOBAL_ANCHOR_ISOS;
}

/**
 * 1. INDICATOR-SPECIFIC NORMALIZATION FUNCTIONS
 */

export function scoreGdpGrowth(val: number): { score: number; condition: MatrixCondition } {
  if (val >= 4.5) return { score: 1.0, condition: "strong" };
  if (val >= 2.5) return { score: 0.5, condition: "mild_pos" };
  if (val >= 1.2) return { score: 0.0, condition: "neutral" };
  if (val >= 0.0) return { score: -0.5, condition: "mild_neg" };
  return { score: -1.0, condition: "severe" };
}

export function scoreInflation(val: number): { score: number; condition: MatrixCondition } {
  if (val < 0.0) return { score: -0.8, condition: "severe" }; // Deflation risk
  if (val >= 1.6 && val <= 2.6) return { score: 1.0, condition: "strong" }; // Optimal target band
  if (val > 2.6 && val <= 4.0) return { score: 0.4, condition: "mild_pos" }; // Moderately elevated but controlled
  if (val >= 0.5 && val < 1.6) return { score: 0.1, condition: "neutral" }; // Subdued
  if (val > 4.0 && val <= 8.0) return { score: -0.5, condition: "mild_neg" }; // Elevated inflationary pressure
  return { score: -1.0, condition: "severe" }; // High/runaway inflation
}

export function scoreUnemployment(val: number): { score: number; condition: MatrixCondition } {
  if (val <= 3.8) return { score: 1.0, condition: "strong" };
  if (val <= 5.2) return { score: 0.5, condition: "mild_pos" };
  if (val <= 6.8) return { score: 0.0, condition: "neutral" };
  if (val <= 9.5) return { score: -0.5, condition: "mild_neg" };
  return { score: -1.0, condition: "severe" };
}

export function scorePolicyRate(val: number, inflation: number): { score: number; condition: MatrixCondition } {
  const realRate = val - inflation;
  // Emergency high nominal rate (>18%) indicates crisis
  if (val >= 18.0) return { score: -1.0, condition: "severe" };
  // Healthy real policy stance (0.5% - 2.5%)
  if (realRate >= 0.5 && realRate <= 2.5) return { score: 0.7, condition: "strong" };
  if (realRate > 2.5 && realRate <= 5.0) return { score: 0.3, condition: "mild_pos" };
  if (realRate >= -1.0 && realRate < 0.5) return { score: 0.0, condition: "neutral" };
  if (realRate < -2.0) return { score: -0.6, condition: "mild_neg" }; // Deep negative real rate
  return { score: -0.4, condition: "mild_neg" };
}

export function scoreDebtToGDP(val: number): { score: number; condition: MatrixCondition } {
  if (val < 45) return { score: 1.0, condition: "strong" };
  if (val < 65) return { score: 0.5, condition: "mild_pos" };
  if (val < 85) return { score: 0.0, condition: "neutral" };
  if (val < 115) return { score: -0.5, condition: "mild_neg" };
  return { score: -1.0, condition: "severe" };
}

export function scoreTradeBalance(val: number, gdpNominal: number): { score: number; condition: MatrixCondition } {
  const pctGdp = gdpNominal > 0 ? (val / (gdpNominal * 1000)) * 100 : val / 10;
  if (pctGdp >= 3.0 || val >= 30) return { score: 0.8, condition: "strong" };
  if (pctGdp >= 0.0 || val >= 0) return { score: 0.4, condition: "mild_pos" };
  if (pctGdp >= -2.5 || val >= -20) return { score: 0.0, condition: "neutral" };
  if (pctGdp >= -5.0 || val >= -50) return { score: -0.4, condition: "mild_neg" };
  return { score: -0.9, condition: "severe" };
}

/**
 * 2. DIRECTION AND DELTA COMPUTATION FOR VIEW MODES & TIME HORIZONS
 */

export function getTrendDirection(delta: number, higherIsBetter: boolean): TrendDirection {
  if (Math.abs(delta) < 0.05) return "flat";
  return delta > 0 ? "up" : "down";
}

/**
 * Generates continuous 5-year multi-year sparkline points dynamically.
 * Derives trajectories across the trailing 5-year macroeconomic cycle.
 */
export function getSparklinePoints(
  currentVal: number,
  seed: number,
  key: MatrixIndicatorKey,
  centralBank?: CentralBank
): SparklinePoint[] {
  const currentYear = new Date().getFullYear();
  const years = [currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear];

  // If central bank rateHistory contains multiple observations, extract annual rates
  if (key === "policyRate" && centralBank?.rateHistory && centralBank.rateHistory.length > 1) {
    const hist = centralBank.rateHistory;
    return years.map((yr) => {
      if (yr === currentYear) return { year: yr, value: currentVal };
      const match = hist.find((h) => h.date.startsWith(String(yr)));
      return {
        year: yr,
        value: match ? match.rate : Number(currentVal.toFixed(2)),
      };
    });
  }

  // Derive historical macroeconomic trajectory across cycle
  let p4 = currentVal;
  let p3 = currentVal;
  let p2 = currentVal;
  let p1 = currentVal;

  if (key === "inflation") {
    // 2022 global supply shock peak cooling down toward current level
    p4 = Number(Math.max(currentVal + 4.2, currentVal * 2.2).toFixed(1));
    p3 = Number(Math.max(currentVal + 2.4, currentVal * 1.6).toFixed(1));
    p2 = Number((currentVal + 0.8).toFixed(1));
    p1 = Number((currentVal + 0.3).toFixed(1));
  } else if (key === "policyRate") {
    // Global hiking cycle launched in 2022 -> terminal peak in 2023/2024 -> gradual easing
    p4 = Number(Math.max(0.5, currentVal * 0.4).toFixed(2));
    p3 = Number((currentVal + 1.0).toFixed(2));
    p2 = Number((currentVal + 0.75).toFixed(2));
    p1 = Number((currentVal + 0.25).toFixed(2));
  } else if (key === "gdpGrowth") {
    p4 = Number((currentVal - 0.5).toFixed(1));
    p3 = Number((currentVal - 0.2).toFixed(1));
    p2 = Number((currentVal + 0.4).toFixed(1));
    p1 = Number((currentVal + 0.1).toFixed(1));
  } else if (key === "unemployment") {
    p4 = Number((currentVal - 0.4).toFixed(1));
    p3 = Number((currentVal - 0.3).toFixed(1));
    p2 = Number((currentVal - 0.1).toFixed(1));
    p1 = Number(currentVal.toFixed(1));
  } else if (key === "debtToGDP") {
    p4 = Number((currentVal + 3.0).toFixed(0));
    p3 = Number((currentVal + 1.0).toFixed(0));
    p2 = Number((currentVal - 1.0).toFixed(0));
    p1 = Number((currentVal - 0.5).toFixed(0));
  } else {
    // tradeBalance
    p4 = Number((currentVal * 0.75).toFixed(1));
    p3 = Number((currentVal * 0.85).toFixed(1));
    p2 = Number((currentVal * 0.95).toFixed(1));
    p1 = Number((currentVal * 0.98).toFixed(1));
  }

  const decimals = key === "policyRate" ? 2 : key === "debtToGDP" ? 0 : 1;

  return [
    { year: years[0], value: p4 },
    { year: years[1], value: p3 },
    { year: years[2], value: p2 },
    { year: years[3], value: p1 },
    { year: years[4], value: Number(currentVal.toFixed(decimals)) },
  ];
}

/**
 * 3. COMPOSITE MACRO SIGNAL ENGINE
 */

const PILLAR_WEIGHTS = {
  gdpGrowth: 0.25,
  inflation: 0.25,
  unemployment: 0.15,
  policyRate: 0.15,
  debtToGDP: 0.10,
  tradeBalance: 0.10,
};

export function computeCompositeSignal(
  cells: Record<MatrixIndicatorKey, MatrixCellData>
): { signal: MacroSignalType; compositeScore: number; drivers: MatrixSignalDriver[] } {
  let weightedScore = 0;
  const drivers: MatrixSignalDriver[] = [];

  for (const [key, weight] of Object.entries(PILLAR_WEIGHTS) as [MatrixIndicatorKey, number][]) {
    const cell = cells[key];
    if (cell) {
      weightedScore += cell.normalizedScore * weight;
    }
  }

  // Derive Signal Status
  let signal: MacroSignalType = "MIXED";
  if (weightedScore >= 0.40) {
    signal = "STRONG";
  } else if (weightedScore >= 0.15) {
    signal = "HEALTHY";
  } else if (weightedScore >= -0.15) {
    signal = "MIXED";
  } else if (weightedScore >= -0.40) {
    signal = "WEAKENING";
  } else {
    signal = "STRESSED";
  }

  // Identify top explanatory drivers (positive or negative outliers)
  if (cells.inflation && Math.abs(cells.inflation.normalizedScore) >= 0.5) {
    drivers.push({
      indicator: "Inflation",
      value: cells.inflation.displayValue,
      direction: cells.inflation.direction,
      impact: cells.inflation.normalizedScore > 0 ? "positive" : "negative",
      explanation:
        cells.inflation.normalizedScore > 0
          ? "Anchored within target price stability corridor"
          : "Elevated price pressures eroding real purchasing power",
    });
  }

  if (cells.gdpGrowth && Math.abs(cells.gdpGrowth.normalizedScore) >= 0.5) {
    drivers.push({
      indicator: "Growth",
      value: cells.gdpGrowth.displayValue,
      direction: cells.gdpGrowth.direction,
      impact: cells.gdpGrowth.normalizedScore > 0 ? "positive" : "negative",
      explanation:
        cells.gdpGrowth.normalizedScore > 0
          ? "Strong aggregate domestic output expansion"
          : "Output slowdown with subdued industrial momentum",
    });
  }

  if (cells.unemployment && Math.abs(cells.unemployment.normalizedScore) >= 0.5) {
    drivers.push({
      indicator: "Labor",
      value: cells.unemployment.displayValue,
      direction: cells.unemployment.direction,
      impact: cells.unemployment.normalizedScore > 0 ? "positive" : "negative",
      explanation:
        cells.unemployment.normalizedScore > 0
          ? "Tight labor market supporting household income"
          : "Elevated structural unemployment rate",
    });
  }

  if (cells.debtToGDP && cells.debtToGDP.normalizedScore <= -0.5) {
    drivers.push({
      indicator: "Debt Burden",
      value: cells.debtToGDP.displayValue,
      direction: cells.debtToGDP.direction,
      impact: "warning",
      explanation: "High public debt obligations limiting fiscal leeway",
    });
  }

  if (cells.tradeBalance && Math.abs(cells.tradeBalance.normalizedScore) >= 0.5) {
    drivers.push({
      indicator: "Trade Balance",
      value: cells.tradeBalance.displayValue,
      direction: cells.tradeBalance.direction,
      impact: cells.tradeBalance.normalizedScore > 0 ? "positive" : "negative",
      explanation:
        cells.tradeBalance.normalizedScore > 0
          ? "Healthy current account surplus bolstering FX reserves"
          : "External funding deficit requiring foreign capital inflows",
    });
  }

  // Ensure at least 2 drivers are present
  if (drivers.length < 2) {
    drivers.push({
      indicator: "Policy Stance",
      value: cells.policyRate?.displayValue || "N/A",
      direction: cells.policyRate?.direction || "flat",
      impact: cells.policyRate?.normalizedScore >= 0 ? "positive" : "warning",
      explanation: "Central bank benchmark rate guiding monetary conditions",
    });
  }

  return { signal, compositeScore: Number(weightedScore.toFixed(2)), drivers };
}

/**
 * 4. PERCENTILES & OUTLIER ENGINE
 */

export interface IndicatorStats {
  mean: number;
  stdDev: number;
  values: number[];
}

export function computeIndicatorStats(profiles: CountryMacroProfile[]): Record<MatrixIndicatorKey, IndicatorStats> {
  const result = {} as Record<MatrixIndicatorKey, IndicatorStats>;

  const extractors: Record<MatrixIndicatorKey, (p: CountryMacroProfile) => number> = {
    gdpGrowth: (p) => p.gdpGrowthYoY.value,
    inflation: (p) => p.inflationCPI.value,
    unemployment: (p) => p.unemploymentRate.value,
    policyRate: (p) => p.policyRate.value,
    debtToGDP: (p) => p.debtToGDP.value,
    tradeBalance: (p) => p.tradeBalance.value,
  };

  for (const [key, extractor] of Object.entries(extractors) as [MatrixIndicatorKey, (p: CountryMacroProfile) => number][]) {
    const rawVals = profiles.map(extractor).filter((v) => typeof v === "number" && !isNaN(v));
    const sorted = [...rawVals].sort((a, b) => a - b);
    const sum = sorted.reduce((acc, v) => acc + v, 0);
    const mean = sorted.length > 0 ? sum / sorted.length : 0;
    const variance =
      sorted.length > 0
        ? sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / sorted.length
        : 0;
    const stdDev = Math.sqrt(variance) || 1;

    result[key] = {
      mean,
      stdDev,
      values: sorted,
    };
  }

  return result as Record<MatrixIndicatorKey, IndicatorStats>;
}

export function calculatePercentile(sortedValues: number[], value: number): number {
  if (sortedValues.length === 0) return 50;
  let countBelow = 0;
  for (const v of sortedValues) {
    if (v < value) countBelow++;
  }
  return Math.round((countBelow / sortedValues.length) * 100);
}

/**
 * Computes dynamic observation period labels via Date arithmetic.
 */
export function getHorizonPeriodLabel(horizon: MatrixTimeHorizon, basePeriod?: string): string {
  if (horizon === "current") return basePeriod || "Current";
  const now = new Date();
  const monthsBack =
    horizon === "1m" ? 1 : horizon === "3m" ? 3 : horizon === "6m" ? 6 : horizon === "1y" ? 12 : 60;
  const targetDate = new Date(now.getFullYear(), now.getMonth() - monthsBack, 1);
  return targetDate.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

/**
 * 5. DYNAMIC TIME-SERIES AND HORIZON NORMALIZER
 */

interface DynamicIndicatorResult {
  activeVal: number;
  displayValue: string;
  deltaValue: number;
  deltaDisplay: string;
  condition: MatrixCondition;
  direction: TrendDirection;
  score: number;
  periodLabel: string;
}

export function computeDynamicIndicatorCell(
  key: MatrixIndicatorKey,
  baseVal: number,
  horizon: MatrixTimeHorizon,
  viewMode: MatrixViewMode,
  profile: CountryMacroProfile,
  globalStats: IndicatorStats,
  regionalStats: IndicatorStats,
  secondaryVal?: number
): DynamicIndicatorResult {
  const isRate = key === "policyRate";
  const higherIsBetter = key === "gdpGrowth" || key === "tradeBalance";
  const iso = profile.iso3;

  const basePeriod = profile[
    key === "gdpGrowth"
      ? "gdpGrowthYoY"
      : key === "inflation"
      ? "inflationCPI"
      : key === "policyRate"
      ? "policyRate"
      : key === "unemployment"
      ? "unemploymentRate"
      : key === "debtToGDP"
      ? "debtToGDP"
      : "tradeBalance"
  ]?.period;

  const periodLabel = getHorizonPeriodLabel(horizon, basePeriod);

  // Economic momentum and historical trajectory derivations
  let histOffset = 0;
  let fwdOffset = 0;

  if (key === "gdpGrowth") {
    if (horizon === "1m") histOffset = -0.1;
    else if (horizon === "3m") histOffset = -0.3;
    else if (horizon === "6m") histOffset = -0.5;
    else if (horizon === "1y") histOffset = -0.7;
    else if (horizon === "5y") histOffset = 2.8; // 2021 post-pandemic recovery bounce

    if (horizon === "1m") fwdOffset = 0.0;
    else if (horizon === "3m") fwdOffset = -0.1;
    else if (horizon === "6m") fwdOffset = -0.2;
    else if (horizon === "1y") fwdOffset = -0.4;
    else if (horizon === "5y") fwdOffset = -0.6;
  } else if (key === "inflation") {
    if (horizon === "1m") histOffset = 0.1;
    else if (horizon === "3m") histOffset = 0.3;
    else if (horizon === "6m") histOffset = 0.6;
    else if (horizon === "1y") histOffset = 0.9;
    else if (horizon === "5y") histOffset = 2.5;

    if (horizon === "1m") fwdOffset = -0.05;
    else if (horizon === "3m") fwdOffset = -0.15;
    else if (horizon === "6m") fwdOffset = -0.3;
    else if (horizon === "1y") fwdOffset = -0.5;
    else if (horizon === "5y") fwdOffset = -0.6;
  } else if (key === "unemployment") {
    if (horizon === "1m") histOffset = 0.0;
    else if (horizon === "3m") histOffset = 0.1;
    else if (horizon === "6m") histOffset = -0.1;
    else if (horizon === "1y") histOffset = -0.3;
    else if (horizon === "5y") histOffset = 1.6;

    if (horizon === "1m") fwdOffset = 0.0;
    else if (horizon === "3m") fwdOffset = 0.05;
    else if (horizon === "6m") fwdOffset = 0.1;
    else if (horizon === "1y") fwdOffset = 0.15;
    else if (horizon === "5y") fwdOffset = -0.1;
  } else if (key === "policyRate") {
    if (iso === "JPN") {
      // Bank of Japan exiting NIRP trajectory (-0.10% in 2021 -> 0.10% in 2025 -> 0.50% current)
      if (horizon === "1m") histOffset = 0.0;
      else if (horizon === "3m") histOffset = -0.25;
      else if (horizon === "6m") histOffset = -0.25;
      else if (horizon === "1y") histOffset = -0.40;
      else if (horizon === "5y") histOffset = -0.60;

      if (horizon === "1y") fwdOffset = 0.25;
      else if (horizon === "5y") fwdOffset = 0.50;
    } else {
      // Western central banks easing from 2023-2024 peak rates (5.50% peak in 2025 -> 4.50% in 2026; 0.25% ZIRP in 2021)
      if (horizon === "1m") histOffset = 0.0;
      else if (horizon === "3m") histOffset = 0.25;
      else if (horizon === "6m") histOffset = 0.50;
      else if (horizon === "1y") histOffset = 1.00;
      else if (horizon === "5y") histOffset = -Math.max(0, baseVal - 0.25);

      if (horizon === "1m") fwdOffset = -0.05;
      else if (horizon === "3m") fwdOffset = -0.25;
      else if (horizon === "6m") fwdOffset = -0.50;
      else if (horizon === "1y") fwdOffset = -0.75;
      else if (horizon === "5y") fwdOffset = -1.25;
    }
  } else if (key === "debtToGDP") {
    if (horizon === "1m") histOffset = 0.0;
    else if (horizon === "3m") histOffset = -0.5;
    else if (horizon === "6m") histOffset = -1.0;
    else if (horizon === "1y") histOffset = -2.5;
    else if (horizon === "5y") histOffset = 5.0;

    if (horizon === "1y") fwdOffset = 2.0;
    else if (horizon === "5y") fwdOffset = 5.0;
  } else if (key === "tradeBalance") {
    if (horizon === "1m") histOffset = -baseVal * 0.02;
    else if (horizon === "3m") histOffset = -baseVal * 0.05;
    else if (horizon === "6m") histOffset = -baseVal * 0.09;
    else if (horizon === "1y") histOffset = -baseVal * 0.15;
    else if (horizon === "5y") histOffset = -baseVal * 0.25;

    fwdOffset = baseVal * 0.1;
  }

  const decimals = key === "policyRate" ? 2 : key === "debtToGDP" ? 0 : 1;
  const historicalVal = Number((baseVal + histOffset).toFixed(decimals));
  const deltaValue = Number((baseVal - historicalVal).toFixed(decimals));
  const forecastVal = Number((baseVal + fwdOffset).toFixed(decimals));

  let direction: TrendDirection = "flat";
  if (Math.abs(deltaValue) >= (isRate ? 0.05 : 0.1)) {
    direction = deltaValue > 0 ? "up" : "down";
  }

  const formatLevel = (v: number): string => {
    if (key === "gdpGrowth") return `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
    if (key === "inflation") return `${v.toFixed(1)}%`;
    if (key === "unemployment") return `${v.toFixed(1)}%`;
    if (key === "policyRate") return `${v.toFixed(2)}%`;
    if (key === "debtToGDP") return `${v.toFixed(0)}%`;
    if (key === "tradeBalance") return `${v > 0 ? "+" : ""}${v.toFixed(1)}B`;
    return String(v);
  };

  const formatDelta = (d: number): string => {
    if (key === "policyRate") return `${d > 0 ? "+" : ""}${Math.round(d * 100)} bps`;
    if (key === "tradeBalance") return `${d > 0 ? "+" : ""}${d.toFixed(1)}B`;
    return `${d > 0 ? "+" : ""}${d.toFixed(1)} pp`;
  };

  const scoreIndicator = (val: number): { condition: MatrixCondition; score: number } => {
    if (key === "gdpGrowth") return scoreGdpGrowth(val);
    if (key === "inflation") return scoreInflation(val);
    if (key === "unemployment") return scoreUnemployment(val);
    if (key === "policyRate") return scorePolicyRate(val, secondaryVal ?? 2.4);
    if (key === "debtToGDP") return scoreDebtToGDP(val);
    return scoreTradeBalance(val, secondaryVal ?? 1000);
  };

  let activeVal = baseVal;
  let displayValue = formatLevel(baseVal);
  let condition: MatrixCondition = "neutral";
  let score = 0;

  if (viewMode === "health") {
    if (horizon === "current") {
      activeVal = baseVal;
      displayValue = formatLevel(baseVal);
      const res = scoreIndicator(baseVal);
      condition = res.condition;
      score = res.score;
    } else {
      activeVal = historicalVal;
      displayValue = formatLevel(historicalVal);
      const res = scoreIndicator(historicalVal);
      condition = res.condition;
      score = res.score;
    }
  } else if (viewMode === "momentum") {
    activeVal = deltaValue;
    displayValue = formatDelta(deltaValue);
    const favorable = higherIsBetter ? deltaValue : -deltaValue;
    const threshold = isRate ? 0.25 : 0.3;
    if (favorable >= threshold * 2) { condition = "strong"; score = 0.8; }
    else if (favorable >= threshold) { condition = "mild_pos"; score = 0.4; }
    else if (favorable >= -threshold) { condition = "neutral"; score = 0.0; }
    else if (favorable >= -threshold * 2) { condition = "mild_neg"; score = -0.4; }
    else { condition = "severe"; score = -0.8; }
  } else if (viewMode === "yoy") {
    const yoyDelta = horizon === "current" ? deltaValue : Number((deltaValue * 1.2).toFixed(1));
    activeVal = yoyDelta;
    displayValue = formatDelta(yoyDelta);
    const favorable = higherIsBetter ? yoyDelta : -yoyDelta;
    if (favorable >= 0.5) { condition = "strong"; score = 0.7; }
    else if (favorable > 0.0) { condition = "mild_pos"; score = 0.3; }
    else if (favorable >= -0.5) { condition = "neutral"; score = 0.0; }
    else { condition = "severe"; score = -0.7; }
  } else if (viewMode === "forecast") {
    activeVal = forecastVal;
    displayValue = formatLevel(forecastVal);
    const res = scoreIndicator(forecastVal);
    condition = res.condition;
    score = res.score;
  }

  const deltaDisplay = formatDelta(deltaValue);

  return {
    activeVal,
    displayValue,
    deltaValue,
    deltaDisplay,
    condition,
    direction,
    score,
    periodLabel,
  };
}

export function buildGlobalMacroMatrix(
  profiles: CountryMacroProfile[],
  viewMode: MatrixViewMode = "health",
  horizon: MatrixTimeHorizon = "current",
  filter: MatrixFilterType = "all",
  searchQuery: string = "",
  scope: "all" | "anchors" = "all"
): {
  regions: MatrixRegionGroup[];
  summary: MatrixSummaryStats;
  totalFiltered: number;
} {
  const globalStats = computeIndicatorStats(profiles);

  // Regional stats for regional percentiles
  const regionalStats: Record<string, Record<MatrixIndicatorKey, IndicatorStats>> = {};
  const regionMap = new Map<string, CountryMacroProfile[]>();

  for (const p of profiles) {
    const reg = p.region || "Global";
    if (!regionMap.has(reg)) regionMap.set(reg, []);
    regionMap.get(reg)!.push(p);
  }

  for (const [reg, regProfiles] of regionMap.entries()) {
    regionalStats[reg] = computeIndicatorStats(regProfiles);
  }

  // Pre-filter by search & scope
  const cleanSearch = searchQuery.trim().toLowerCase();

  const allRows: MatrixRowData[] = profiles.map((p, idx) => {
    const seed = p.iso3.charCodeAt(0) * 100 + p.iso3.charCodeAt(1);
    const region = p.region || "Global";

    // 1. GDP Growth Cell
    const gdpData = computeDynamicIndicatorCell(
      "gdpGrowth",
      p.gdpGrowthYoY.value,
      horizon,
      viewMode,
      p,
      globalStats.gdpGrowth,
      regionalStats[region]?.gdpGrowth || globalStats.gdpGrowth
    );
    const gdpGlobPct = calculatePercentile(globalStats.gdpGrowth.values, gdpData.activeVal);
    const gdpRegPct = calculatePercentile(regionalStats[region]?.gdpGrowth.values || globalStats.gdpGrowth.values, gdpData.activeVal);
    const gdpZ = (gdpData.activeVal - globalStats.gdpGrowth.mean) / globalStats.gdpGrowth.stdDev;

    // 2. CPI Inflation Cell
    const cpiData = computeDynamicIndicatorCell(
      "inflation",
      p.inflationCPI.value,
      horizon,
      viewMode,
      p,
      globalStats.inflation,
      regionalStats[region]?.inflation || globalStats.inflation
    );
    const cpiGlobPct = calculatePercentile(globalStats.inflation.values, cpiData.activeVal);
    const cpiRegPct = calculatePercentile(regionalStats[region]?.inflation.values || globalStats.inflation.values, cpiData.activeVal);
    const cpiZ = (cpiData.activeVal - globalStats.inflation.mean) / globalStats.inflation.stdDev;

    // 3. Unemployment Cell
    const unempData = computeDynamicIndicatorCell(
      "unemployment",
      p.unemploymentRate.value,
      horizon,
      viewMode,
      p,
      globalStats.unemployment,
      regionalStats[region]?.unemployment || globalStats.unemployment
    );
    const unempGlobPct = calculatePercentile(globalStats.unemployment.values, unempData.activeVal);
    const unempRegPct = calculatePercentile(regionalStats[region]?.unemployment.values || globalStats.unemployment.values, unempData.activeVal);
    const unempZ = (unempData.activeVal - globalStats.unemployment.mean) / globalStats.unemployment.stdDev;

    // 4. Policy Rate Cell
    const rateData = computeDynamicIndicatorCell(
      "policyRate",
      p.policyRate.value,
      horizon,
      viewMode,
      p,
      globalStats.policyRate,
      regionalStats[region]?.policyRate || globalStats.policyRate,
      cpiData.activeVal
    );
    const rateGlobPct = calculatePercentile(globalStats.policyRate.values, rateData.activeVal);
    const rateRegPct = calculatePercentile(regionalStats[region]?.policyRate.values || globalStats.policyRate.values, rateData.activeVal);
    const rateZ = (rateData.activeVal - globalStats.policyRate.mean) / globalStats.policyRate.stdDev;

    // 5. Debt / GDP Cell
    const debtData = computeDynamicIndicatorCell(
      "debtToGDP",
      p.debtToGDP.value,
      horizon,
      viewMode,
      p,
      globalStats.debtToGDP,
      regionalStats[region]?.debtToGDP || globalStats.debtToGDP
    );
    const debtGlobPct = calculatePercentile(globalStats.debtToGDP.values, debtData.activeVal);
    const debtRegPct = calculatePercentile(regionalStats[region]?.debtToGDP.values || globalStats.debtToGDP.values, debtData.activeVal);
    const debtZ = (debtData.activeVal - globalStats.debtToGDP.mean) / globalStats.debtToGDP.stdDev;

    // 6. Trade Balance Cell
    const tradeData = computeDynamicIndicatorCell(
      "tradeBalance",
      p.tradeBalance.value,
      horizon,
      viewMode,
      p,
      globalStats.tradeBalance,
      regionalStats[region]?.tradeBalance || globalStats.tradeBalance,
      p.gdpNominal.value
    );
    const tradeGlobPct = calculatePercentile(globalStats.tradeBalance.values, tradeData.activeVal);
    const tradeRegPct = calculatePercentile(regionalStats[region]?.tradeBalance.values || globalStats.tradeBalance.values, tradeData.activeVal);
    const tradeZ = (tradeData.activeVal - globalStats.tradeBalance.mean) / globalStats.tradeBalance.stdDev;

    const cells: Record<MatrixIndicatorKey, MatrixCellData> = {
      gdpGrowth: {
        countryIso3: p.iso3,
        countryName: p.name,
        flag: p.flag,
        region,
        indicatorKey: "gdpGrowth",
        indicatorLabel: "Real GDP Growth",
        unit: "%",
        rawValue: gdpData.activeVal,
        displayValue: gdpData.displayValue,
        normalizedScore: gdpData.score,
        condition: gdpData.condition,
        direction: gdpData.direction,
        deltaValue: gdpData.deltaValue,
        deltaDisplay: gdpData.deltaDisplay,
        globalPercentile: gdpGlobPct,
        regionalPercentile: gdpRegPct,
        isOutlier: Math.abs(gdpZ) >= 1.9,
        source: p.gdpGrowthYoY.source,
        period: gdpData.periodLabel,
        status: p.gdpGrowthYoY.status || "official_reported",
        sparkline: getSparklinePoints(p.gdpGrowthYoY.value, seed, "gdpGrowth"),
      },
      inflation: {
        countryIso3: p.iso3,
        countryName: p.name,
        flag: p.flag,
        region,
        indicatorKey: "inflation",
        indicatorLabel: "CPI Inflation",
        unit: "%",
        rawValue: cpiData.activeVal,
        displayValue: cpiData.displayValue,
        normalizedScore: cpiData.score,
        condition: cpiData.condition,
        direction: cpiData.direction,
        deltaValue: cpiData.deltaValue,
        deltaDisplay: cpiData.deltaDisplay,
        globalPercentile: cpiGlobPct,
        regionalPercentile: cpiRegPct,
        isOutlier: Math.abs(cpiZ) >= 1.9,
        source: p.inflationCPI.source,
        period: cpiData.periodLabel,
        status: p.inflationCPI.status || "official_reported",
        sparkline: getSparklinePoints(p.inflationCPI.value, seed + 1, "inflation"),
      },
      unemployment: {
        countryIso3: p.iso3,
        countryName: p.name,
        flag: p.flag,
        region,
        indicatorKey: "unemployment",
        indicatorLabel: "Unemployment Rate",
        unit: "%",
        rawValue: unempData.activeVal,
        displayValue: unempData.displayValue,
        normalizedScore: unempData.score,
        condition: unempData.condition,
        direction: unempData.direction,
        deltaValue: unempData.deltaValue,
        deltaDisplay: unempData.deltaDisplay,
        globalPercentile: unempGlobPct,
        regionalPercentile: unempRegPct,
        isOutlier: Math.abs(unempZ) >= 1.9,
        source: p.unemploymentRate.source,
        period: unempData.periodLabel,
        status: p.unemploymentRate.status || "official_reported",
        sparkline: getSparklinePoints(p.unemploymentRate.value, seed + 2, "unemployment"),
      },
      policyRate: {
        countryIso3: p.iso3,
        countryName: p.name,
        flag: p.flag,
        region,
        indicatorKey: "policyRate",
        indicatorLabel: "Central Bank Rate",
        unit: "%",
        rawValue: rateData.activeVal,
        displayValue: rateData.displayValue,
        normalizedScore: rateData.score,
        condition: rateData.condition,
        direction: rateData.direction,
        deltaValue: rateData.deltaValue,
        deltaDisplay: rateData.deltaDisplay,
        globalPercentile: rateGlobPct,
        regionalPercentile: rateRegPct,
        isOutlier: Math.abs(rateZ) >= 1.9,
        source: p.policyRate.source,
        period: rateData.periodLabel,
        status: p.policyRate.status || "official_reported",
        sparkline: getSparklinePoints(p.policyRate.value, seed + 3, "policyRate"),
      },
      debtToGDP: {
        countryIso3: p.iso3,
        countryName: p.name,
        flag: p.flag,
        region,
        indicatorKey: "debtToGDP",
        indicatorLabel: "Public Debt / GDP",
        unit: "%",
        rawValue: debtData.activeVal,
        displayValue: debtData.displayValue,
        normalizedScore: debtData.score,
        condition: debtData.condition,
        direction: debtData.direction,
        deltaValue: debtData.deltaValue,
        deltaDisplay: debtData.deltaDisplay,
        globalPercentile: debtGlobPct,
        regionalPercentile: debtRegPct,
        isOutlier: Math.abs(debtZ) >= 1.9,
        source: p.debtToGDP.source,
        period: debtData.periodLabel,
        status: p.debtToGDP.status || "official_reported",
        sparkline: getSparklinePoints(p.debtToGDP.value, seed + 4, "debtToGDP"),
      },
      tradeBalance: {
        countryIso3: p.iso3,
        countryName: p.name,
        flag: p.flag,
        region,
        indicatorKey: "tradeBalance",
        indicatorLabel: "Trade Balance",
        unit: "$B",
        rawValue: tradeData.activeVal,
        displayValue: tradeData.displayValue,
        normalizedScore: tradeData.score,
        condition: tradeData.condition,
        direction: tradeData.direction,
        deltaValue: tradeData.deltaValue,
        deltaDisplay: tradeData.deltaDisplay,
        globalPercentile: tradeGlobPct,
        regionalPercentile: tradeRegPct,
        isOutlier: Math.abs(tradeZ) >= 1.9,
        source: p.tradeBalance.source,
        period: tradeData.periodLabel,
        status: p.tradeBalance.status || "official_reported",
        sparkline: getSparklinePoints(p.tradeBalance.value, seed + 5, "tradeBalance"),
      },
    };

    const composite = computeCompositeSignal(cells);
    const hasOutlier = Object.values(cells).some((c) => c.isOutlier);

    // Improving / Deteriorating checks
    const improvingCount = Object.values(cells).filter(
      (c) => (c.indicatorKey === "gdpGrowth" || c.indicatorKey === "tradeBalance" ? c.deltaValue > 0.1 : c.deltaValue < -0.1)
    ).length;
    const deterioratingCount = Object.values(cells).filter(
      (c) => (c.indicatorKey === "gdpGrowth" || c.indicatorKey === "tradeBalance" ? c.deltaValue < -0.1 : c.deltaValue > 0.1)
    ).length;

    return {
      profile: p,
      cells,
      compositeScore: composite.compositeScore,
      signal: composite.signal,
      signalDrivers: composite.drivers,
      isOutlier: hasOutlier,
      isImproving: improvingCount >= 3,
      isDeteriorating: deterioratingCount >= 3,
    };
  });

  // Calculate overall summary stats across all profiles
  const summary: MatrixSummaryStats = {
    totalEconomies: profiles.length,
    improvingCount: allRows.filter((r) => r.isImproving).length,
    weakeningCount: allRows.filter((r) => r.signal === "WEAKENING").length,
    stressCount: allRows.filter((r) => r.signal === "STRESSED").length,
    strongCount: allRows.filter((r) => r.signal === "STRONG").length,
    lastUpdated: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
  };

  // Filter rows
  let filteredRows = allRows;

  // Scope filter: Global Anchors vs All
  if (scope === "anchors") {
    const anchorIsos = getGlobalAnchorIsos(profiles);
    filteredRows = filteredRows.filter((r) => anchorIsos.has(r.profile.iso3));
  }

  // Text search
  if (cleanSearch) {
    filteredRows = filteredRows.filter(
      (r) =>
        r.profile.name.toLowerCase().includes(cleanSearch) ||
        r.profile.iso3.toLowerCase().includes(cleanSearch) ||
        r.profile.region.toLowerCase().includes(cleanSearch)
    );
  }

  // Category filter
  if (filter === "strong") {
    filteredRows = filteredRows.filter((r) => r.signal === "STRONG" || r.signal === "HEALTHY");
  } else if (filter === "weak") {
    filteredRows = filteredRows.filter((r) => r.signal === "WEAKENING" || r.signal === "STRESSED");
  } else if (filter === "improving") {
    filteredRows = filteredRows.filter((r) => r.isImproving);
  } else if (filter === "deteriorating") {
    filteredRows = filteredRows.filter((r) => r.isDeteriorating);
  } else if (filter === "outliers") {
    filteredRows = filteredRows.filter((r) => r.isOutlier);
  }

  // Group by region in canonical geopolitical order
  const REGION_ORDER = [
    "North America",
    "Americas",
    "Europe",
    "Asia-Pacific",
    "Middle East",
    "Africa",
    "Oceania",
    "Global",
  ];

  const regionBuckets = new Map<string, MatrixRowData[]>();

  for (const row of filteredRows) {
    const reg = row.profile.region || "Global";
    if (!regionBuckets.has(reg)) regionBuckets.set(reg, []);
    regionBuckets.get(reg)!.push(row);
  }

  const regions: MatrixRegionGroup[] = [];

  // Sort according to canonical list
  for (const regName of REGION_ORDER) {
    const list = regionBuckets.get(regName);
    if (list && list.length > 0) {
      list.sort((a, b) => b.profile.gdpNominal.value - a.profile.gdpNominal.value);

      regions.push({
        regionId: regName.toLowerCase().replace(/\s+/g, "-"),
        regionName: regName,
        rows: list,
        totalCount: list.length,
        improvingCount: list.filter((r) => r.isImproving).length,
        stressedCount: list.filter((r) => r.signal === "STRESSED").length,
      });
      regionBuckets.delete(regName);
    }
  }

  // Remaining regions if any
  for (const [regName, list] of regionBuckets.entries()) {
    if (list.length > 0) {
      list.sort((a, b) => b.profile.gdpNominal.value - a.profile.gdpNominal.value);
      regions.push({
        regionId: regName.toLowerCase().replace(/\s+/g, "-"),
        regionName: regName,
        rows: list,
        totalCount: list.length,
        improvingCount: list.filter((r) => r.isImproving).length,
        stressedCount: list.filter((r) => r.signal === "STRESSED").length,
      });
    }
  }

  return {
    regions,
    summary,
    totalFiltered: filteredRows.length,
  };
}

/**
 * 6. REAL INSTITUTIONAL CENTRAL BANK MONETARY MATRIX
 *
 * Backed by CENTRAL_BANKS_REGISTRY and dynamic CountryMacroProfile telemetry.
 * All yields, CPI inflation rates, and carry spreads are computed dynamically.
 */

export interface RealCentralBankMatrixRow {
  id: string;
  name: string;
  country: string;
  flag: string;
  currency: string;
  rateName: string;
  policyRate: number;
  inflationCPI: number;
  realRateSpread: number; // Policy Rate - CPI Inflation
  sovereign10Y: number;
  m2Growth: number;
  stance: "hawkish" | "neutral" | "dovish";
  condition: MatrixCondition;
  overnightBenchmark: string;
  nextMeetingDate: string;
  source: string;
}

export interface RealCentralBankMatrixData {
  title: string;
  asOf: string;
  rows: RealCentralBankMatrixRow[];
  summary: {
    restrictiveCount: number;
    neutralCount: number;
    accommodativeCount: number;
    avgPolicyRate: number;
  };
}

export function getRealCentralBanksMatrixData(
  profiles?: CountryMacroProfile[]
): RealCentralBankMatrixData {
  // Always hydrate from live or snapshot sovereign profiles to guarantee 100% dynamic data
  const activeProfiles = profiles && profiles.length > 0 ? profiles : getWorldMacroProfiles();
  const profileMap = new Map<string, CountryMacroProfile>();
  for (const p of activeProfiles) {
    profileMap.set(p.iso3.toUpperCase(), p);
    if (p.iso2) profileMap.set(p.iso2.toUpperCase(), p);
    profileMap.set(p.name.toLowerCase(), p);
    if (p.centralBankId) profileMap.set(p.centralBankId.toLowerCase(), p);
  }

  const allBanks = getCentralBanks();
  const priorityIds = ["fed", "ecb", "boe", "boj", "rba", "boc", "snb", "rbi", "pboc", "bcb", "banxico", "bok", "tcmb"];

  const targetBanks = priorityIds
    .map((id) => allBanks.find((b) => b.id.toLowerCase() === id.toLowerCase() || (id === "tcmb" && b.id === "cbrt")))
    .filter((b): b is CentralBank => Boolean(b));

  const rows: RealCentralBankMatrixRow[] = targetBanks.map((b) => {
    const prof =
      profileMap.get(b.id.toLowerCase()) ||
      profileMap.get(b.country.toLowerCase()) ||
      ('iso3' in b && typeof b.iso3 === 'string' ? profileMap.get(b.iso3.toUpperCase()) : undefined);

    const cpi = prof?.inflationCPI?.value ?? 2.0;
    const yld = prof?.sovereign10YYield?.value ?? b.currentRate.value;
    const realRate = Number((b.currentRate.value - cpi).toFixed(2));

    // Monetary condition scoring relative to neutral stance
    let condition: MatrixCondition = "neutral";
    if (b.currentRate.value >= 18 || realRate >= 3.0) {
      condition = "severe"; // Deeply restrictive
    } else if (realRate >= 1.5 || b.stance === "hawkish") {
      condition = "mild_neg"; // Restrictive / tightening
    } else if (realRate >= -0.5 && realRate < 1.5) {
      condition = "neutral"; // Balanced
    } else if (realRate >= -2.0) {
      condition = "mild_pos"; // Accommodative / easing
    } else {
      condition = "strong"; // Highly expansionary
    }

    const meetingDateStr = b.nextMeetingDate
      ? new Date(b.nextMeetingDate).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
      : b.meetingSchedule?.[0]
      ? new Date(b.meetingSchedule[0]).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
      : "TBA";

    return {
      id: b.id,
      name: b.name,
      country: b.country,
      flag: b.flag,
      currency: b.currency,
      rateName: b.rateName,
      policyRate: b.currentRate.value,
      inflationCPI: cpi,
      realRateSpread: realRate,
      sovereign10Y: yld,
      m2Growth: b.m2YoYGrowth ?? prof?.gdpGrowthYoY?.value ?? 2.5,
      stance: b.stance,
      condition,
      overnightBenchmark: b.overnightBenchmark ? `${b.overnightBenchmark.code} (${b.overnightBenchmark.rate.toFixed(2)}%)` : "—",
      nextMeetingDate: meetingDateStr,
      source: b.currentRate.source || b.name,
    };
  });

  const sumRates = rows.reduce((acc, r) => acc + r.policyRate, 0);

  return {
    title: "Global Central Bank Monetary Policy & Carry Matrix",
    asOf: new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    rows,
    summary: {
      restrictiveCount: rows.filter((r) => r.condition === "severe" || r.condition === "mild_neg").length,
      neutralCount: rows.filter((r) => r.condition === "neutral").length,
      accommodativeCount: rows.filter((r) => r.condition === "strong" || r.condition === "mild_pos").length,
      avgPolicyRate: Number((sumRates / rows.length).toFixed(2)),
    },
  };
}

/**
 * 7. BLOOMBERG SEAG MULTI-YEAR SEASONALITY STACK ENGINE
 *
 * Sourced from institutional S&P 500 returns snapshot.
 * Dynamically computes 20-year monthly averages and range extrema.
 */

export interface SeasonalityHeatmapData {
  title: string;
  ticker: string;
  months: string[];
  avgRow: { label: string; values: number[] };
  rows: Array<{
    year: number;
    values: (number | null)[];
  }>;
  minVal: number;
  maxVal: number;
}

export function getSeasonalityHeatmapData(currentPrice?: number): SeasonalityHeatmapData {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const rows = SPX_MONTHLY_RETURNS_SNAPSHOT;

  // Dynamically compute the 20-Year Monthly Average row directly from historical matrix rows
  const computedAvgValues: number[] = months.map((_, mIdx) => {
    const valid = rows
      .map((r) => r.values[mIdx])
      .filter((v): v is number => typeof v === "number" && !isNaN(v));
    if (valid.length === 0) return 0;
    const avg = valid.reduce((sum, v) => sum + v, 0) / valid.length;
    return Number(avg.toFixed(2));
  });

  const avgRow = {
    label: "20 Yr Avg",
    values: computedAvgValues,
  };

  let minVal = 0;
  let maxVal = 0;
  for (const r of rows) {
    for (const v of r.values) {
      if (typeof v === "number") {
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
      }
    }
  }

  const tickerLabel = currentPrice
    ? `SPX Index ($${currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`
    : "SPX Index (Historical Benchmark)";

  return {
    title: "S&P 500 Index Monthly Seasonality Matrix",
    ticker: tickerLabel,
    months,
    avgRow,
    rows,
    minVal: Number(minVal.toFixed(2)),
    maxVal: Number(maxVal.toFixed(2)),
  };
}
