import { getRedis } from "../redis/client.ts";
import { fetchFredLatest } from "./live-fetcher.ts";
import type { CountryMacroProfile, YieldCurveSpread } from "./types.ts";

export interface SovereignBondYield {
  country: string;
  flag: string;
  currency: string;
  bondName: string;
  yieldPercent: number;
  spreadVsUS: number;                       // Yield - US Yield (bps)
  trend1M: "rising" | "flat" | "falling";
}

const REDIS_SPREADS_KEY = "wows:macro:yield_spreads:v2";
const CACHE_TTL_SECONDS = 3600; // 1 hour

/**
 * Committed Institutional Yield Curve Spread Baseline.
 * Serves as instantaneous fail-open fallback with zero network delay.
 */
export const BASELINE_YIELD_CURVE_SPREADS: YieldCurveSpread[] = [
  {
    id: "us_10y_2y",
    name: "US 10Y - 2Y Treasury Yield Spread",
    shortName: "10Y - 2Y",
    spreadPercent: 0.47,
    spreadBps: 47,
    status: "steepening",
    period: "2026-10-06",
    seriesId: "FRED: T10Y2Y",
    historicalInterpretation:
      "Curve has un-inverted / re-steepened. Typically signals late-cycle policy easing or term premium expansion.",
  },
  {
    id: "us_10y_3m",
    name: "US 10Y - 3M Treasury Yield Spread",
    shortName: "10Y - 3M",
    spreadPercent: 1.09,
    spreadBps: 109,
    status: "normal",
    period: "2026-10-06",
    seriesId: "FRED: T10Y3M",
    historicalInterpretation:
      "Spread is positive as short-term policy easing expectations take hold.",
  },
];

/**
 * Retrieves real-time US Treasury Yield Curve Spreads.
 * Guaranteed zero-upstream request execution during SSR:
 * Checks Redis hot tier; if cold/offline, returns baseline immediately.
 */
export async function getLiveYieldCurveSpreads(): Promise<YieldCurveSpread[]> {
  const redis = getRedis();
  if (redis) {
    try {
      const cached = await redis.get<YieldCurveSpread[]>(REDIS_SPREADS_KEY);
      if (cached && Array.isArray(cached) && cached.length > 0) {
        return cached;
      }
    } catch (err) {
      console.warn("[YieldCurves] Redis read failed, using baseline:", err);
    }
  }

  return BASELINE_YIELD_CURVE_SPREADS;
}

/**
 * Asynchronous worker refresh function: pulls fresh FRED spreads and updates hot cache.
 * Intended for the background cadence worker, NOT for user request SSR.
 */
export async function refreshYieldCurveSpreads(): Promise<YieldCurveSpread[]> {
  try {
    const [spread10Y2Y, spread10Y3M] = await Promise.allSettled([
      fetchFredLatest("T10Y2Y"),
      fetchFredLatest("T10Y3M"),
    ]);

    const val10Y2Y =
      spread10Y2Y.status === "fulfilled" && spread10Y2Y.value
        ? spread10Y2Y.value.value
        : 0.47;
    const date10Y2Y =
      spread10Y2Y.status === "fulfilled" && spread10Y2Y.value
        ? spread10Y2Y.value.date
        : "Latest Close";

    const val10Y3M =
      spread10Y3M.status === "fulfilled" && spread10Y3M.value
        ? spread10Y3M.value.value
        : 1.09;
    const date10Y3M =
      spread10Y3M.status === "fulfilled" && spread10Y3M.value
        ? spread10Y3M.value.date
        : "Latest Close";

    const updatedSpreads: YieldCurveSpread[] = [
      {
        id: "us_10y_2y",
        name: "US 10Y - 2Y Treasury Yield Spread",
        shortName: "10Y - 2Y",
        spreadPercent: val10Y2Y,
        spreadBps: Math.round(val10Y2Y * 100),
        status: val10Y2Y < 0 ? "inverted" : val10Y2Y < 0.15 ? "flat" : "steepening",
        period: date10Y2Y,
        seriesId: "FRED: T10Y2Y",
        historicalInterpretation:
          val10Y2Y < 0
            ? "Curve is inverted. Historically precedes economic recessions by 6 to 18 months."
            : "Curve has un-inverted / re-steepened. Typically signals late-cycle policy easing or term premium expansion.",
      },
      {
        id: "us_10y_3m",
        name: "US 10Y - 3M Treasury Yield Spread",
        shortName: "10Y - 3M",
        spreadPercent: val10Y3M,
        spreadBps: Math.round(val10Y3M * 100),
        status: val10Y3M < 0 ? "inverted" : "normal",
        period: date10Y3M,
        seriesId: "FRED: T10Y3M",
        historicalInterpretation:
          val10Y3M < 0
            ? "Deep inversion favored by Federal Reserve researchers as the most reliable recession predictor."
            : "Spread is positive as short-term policy easing expectations take hold.",
      },
    ];

    const redis = getRedis();
    if (redis) {
      await redis.set(REDIS_SPREADS_KEY, updatedSpreads, { ex: CACHE_TTL_SECONDS }).catch(() => {});
    }

    return updatedSpreads;
  } catch (err) {
    console.warn("[YieldCurves] Refresh failed, returning baseline:", err);
    return BASELINE_YIELD_CURVE_SPREADS;
  }
}

/**
 * Benchmark 10-Year Sovereign Yield Matrix & Spreads against US Treasuries.
 * Dynamically resolves real yields from loaded CountryMacroProfile telemetry when available.
 */
export function getSovereignYieldMatrix(
  usYield = 4.42,
  profiles?: CountryMacroProfile[]
): SovereignBondYield[] {
  const sovereigns = [
    { country: "United States", iso3: "USA", flag: "🇺🇸", currency: "USD", bondName: "10Y Treasury Note", baselineYield: usYield, trend1M: "rising" as const },
    { country: "Germany", iso3: "DEU", flag: "🇩🇪", currency: "EUR", bondName: "10Y Federal Bund", baselineYield: 2.36, trend1M: "flat" as const },
    { country: "United Kingdom", iso3: "GBR", flag: "🇬🇧", currency: "GBP", bondName: "10Y Sovereign Gilt", baselineYield: 4.47, trend1M: "rising" as const },
    { country: "Japan", iso3: "JPN", flag: "🇯🇵", currency: "JPY", bondName: "10Y Japanese Govt Bond (JGB)", baselineYield: 1.07, trend1M: "rising" as const },
    { country: "France", iso3: "FRA", flag: "🇫🇷", currency: "EUR", bondName: "10Y French OAT", baselineYield: 3.14, trend1M: "flat" as const },
    { country: "Italy", iso3: "ITA", flag: "🇮🇹", currency: "EUR", bondName: "10Y Buoni del Tesoro (BTP)", baselineYield: 3.65, trend1M: "flat" as const },
    { country: "Spain", iso3: "ESP", flag: "🇪🇸", currency: "EUR", bondName: "10Y Bonos del Estado", baselineYield: 3.10, trend1M: "flat" as const },
    { country: "Australia", iso3: "AUS", flag: "🇦🇺", currency: "AUD", bondName: "10Y Australian Treasury", baselineYield: 4.58, trend1M: "rising" as const },
    { country: "Canada", iso3: "CAN", flag: "🇨🇦", currency: "CAD", bondName: "10Y Government of Canada", baselineYield: 3.28, trend1M: "falling" as const },
    { country: "Switzerland", iso3: "CHE", flag: "🇨🇭", currency: "CHF", bondName: "10Y Eidgenossenschaft", baselineYield: 0.45, trend1M: "falling" as const },
    { country: "China", iso3: "CHN", flag: "🇨🇳", currency: "CNY", bondName: "10Y China Govt Bond", baselineYield: 2.11, trend1M: "falling" as const },
    { country: "India", iso3: "IND", flag: "🇮🇳", currency: "INR", bondName: "10Y Government Security (G-Sec)", baselineYield: 6.82, trend1M: "falling" as const },
    { country: "South Korea", iso3: "KOR", flag: "🇰🇷", currency: "KRW", bondName: "10Y Korea Treasury Bond (KTB)", baselineYield: 3.05, trend1M: "falling" as const },
    { country: "Brazil", iso3: "BRA", flag: "🇧🇷", currency: "BRL", bondName: "10Y NTN-F Sovereign Bond", baselineYield: 12.85, trend1M: "rising" as const },
    { country: "Mexico", iso3: "MEX", flag: "🇲🇽", currency: "MXN", bondName: "10Y Mbono Sovereign", baselineYield: 9.95, trend1M: "falling" as const },
    { country: "South Africa", iso3: "ZAF", flag: "🇿🇦", currency: "ZAR", bondName: "10Y South Africa SAGB", baselineYield: 10.45, trend1M: "falling" as const },
    { country: "Netherlands", iso3: "NLD", flag: "🇳🇱", currency: "EUR", bondName: "10Y Dutch State Loan (DSL)", baselineYield: 2.58, trend1M: "flat" as const },
    { country: "Belgium", iso3: "BEL", flag: "🇧🇪", currency: "EUR", bondName: "10Y Belgian OLO", baselineYield: 3.02, trend1M: "flat" as const },
    { country: "Austria", iso3: "AUT", flag: "🇦🇹", currency: "EUR", bondName: "10Y Austrian RAGB", baselineYield: 2.88, trend1M: "flat" as const },
    { country: "Ireland", iso3: "IRL", flag: "🇮🇪", currency: "EUR", bondName: "10Y Irish Sovereign Bond", baselineYield: 2.72, trend1M: "flat" as const },
    { country: "Portugal", iso3: "PRT", flag: "🇵🇹", currency: "EUR", bondName: "10Y Portuguese OT", baselineYield: 3.08, trend1M: "flat" as const },
    { country: "Greece", iso3: "GRC", flag: "🇬🇷", currency: "EUR", bondName: "10Y Greek GGB", baselineYield: 3.32, trend1M: "flat" as const },
    { country: "Poland", iso3: "POL", flag: "🇵🇱", currency: "PLN", bondName: "10Y Polish Govt Bond (DS1034)", baselineYield: 5.68, trend1M: "rising" as const },
    { country: "Czech Republic", iso3: "CZE", flag: "🇨🇿", currency: "CZK", bondName: "10Y Czech Govt Bond", baselineYield: 3.98, trend1M: "falling" as const },
    { country: "Denmark", iso3: "DNK", flag: "🇩🇰", currency: "DKK", bondName: "10Y Danish Benchmark", baselineYield: 2.24, trend1M: "flat" as const },
    { country: "Hungary", iso3: "HUN", flag: "🇭🇺", currency: "HUF", bondName: "10Y Hungarian Govt Bond", baselineYield: 6.62, trend1M: "rising" as const },
    { country: "Sweden", iso3: "SWE", flag: "🇸🇪", currency: "SEK", bondName: "10Y Swedish SGB", baselineYield: 2.12, trend1M: "falling" as const },
    { country: "Norway", iso3: "NOR", flag: "🇳🇴", currency: "NOK", bondName: "10Y Norwegian Govt Bond", baselineYield: 3.52, trend1M: "flat" as const },
    { country: "New Zealand", iso3: "NZL", flag: "🇳🇿", currency: "NZD", bondName: "10Y New Zealand NZGB", baselineYield: 4.42, trend1M: "falling" as const },
    { country: "Singapore", iso3: "SGP", flag: "🇸🇬", currency: "SGD", bondName: "10Y Singapore SGS", baselineYield: 2.82, trend1M: "falling" as const },
    { country: "Taiwan", iso3: "TWN", flag: "🇹🇼", currency: "TWD", bondName: "10Y Taiwan Govt Bond", baselineYield: 1.62, trend1M: "flat" as const },
    { country: "Hong Kong", iso3: "HKG", flag: "🇭🇰", currency: "HKD", bondName: "10Y HK Exchange Fund Note", baselineYield: 3.55, trend1M: "falling" as const },
    { country: "Israel", iso3: "ISR", flag: "🇮🇱", currency: "ILS", bondName: "10Y Shahar Bond", baselineYield: 4.88, trend1M: "rising" as const },
    { country: "Turkey", iso3: "TUR", flag: "🇹🇷", currency: "TRY", bondName: "10Y Turkish Govt Bond", baselineYield: 28.50, trend1M: "falling" as const },
    { country: "Indonesia", iso3: "IDN", flag: "🇮🇩", currency: "IDR", bondName: "10Y Indonesia Sovereign FR", baselineYield: 6.78, trend1M: "falling" as const },
    { country: "Malaysia", iso3: "MYS", flag: "🇲🇾", currency: "MYR", bondName: "10Y Malaysian MGS", baselineYield: 3.85, trend1M: "flat" as const },
    { country: "Thailand", iso3: "THA", flag: "🇹🇭", currency: "THB", bondName: "10Y Thai Govt Bond", baselineYield: 2.45, trend1M: "falling" as const },
    { country: "Philippines", iso3: "PHL", flag: "🇵🇭", currency: "PHP", bondName: "10Y Philippine FXTN", baselineYield: 5.85, trend1M: "falling" as const },
    { country: "Saudi Arabia", iso3: "SAU", flag: "🇸🇦", currency: "SAR", bondName: "10Y Saudi Intl Sukuk", baselineYield: 5.15, trend1M: "rising" as const },
    { country: "Chile", iso3: "CHL", flag: "🇨🇱", currency: "CLP", bondName: "10Y Chilean BCP", baselineYield: 5.48, trend1M: "falling" as const },
    { country: "Colombia", iso3: "COL", flag: "🇨🇴", currency: "COP", bondName: "10Y Colombian TES", baselineYield: 10.42, trend1M: "falling" as const },
    { country: "Peru", iso3: "PER", flag: "🇵🇪", currency: "PEN", bondName: "10Y Peruvian Sovereign Sol", baselineYield: 6.05, trend1M: "falling" as const },
    { country: "Egypt", iso3: "EGY", flag: "🇪🇬", currency: "EGP", bondName: "10Y Egyptian Treasury Bond", baselineYield: 25.10, trend1M: "rising" as const },
    { country: "Pakistan", iso3: "PAK", flag: "🇵🇰", currency: "PKR", bondName: "10Y Pakistan PIB", baselineYield: 13.80, trend1M: "falling" as const },
  ];

  const profileMap = new Map<string, CountryMacroProfile>();
  if (profiles && profiles.length > 0) {
    for (const p of profiles) {
      profileMap.set(p.iso3.toUpperCase(), p);
      profileMap.set(p.name.toLowerCase(), p);
    }
  }

  const effectiveUsYield =
    profileMap.get("USA")?.sovereign10YYield?.value ?? usYield;

  return sovereigns.map((s) => {
    const prof = profileMap.get(s.iso3) || profileMap.get(s.country.toLowerCase());
    const dynamicYield =
      s.iso3 === "USA"
        ? effectiveUsYield
        : prof?.sovereign10YYield?.value != null && prof.sovereign10YYield.value > 0
        ? prof.sovereign10YYield.value
        : s.baselineYield;

    const delta = dynamicYield - s.baselineYield;
    const trend: "rising" | "flat" | "falling" =
      delta > 0.05 ? "rising" : delta < -0.05 ? "falling" : s.trend1M;

    return {
      country: s.country,
      flag: s.flag,
      currency: s.currency,
      bondName: s.bondName,
      yieldPercent: dynamicYield,
      spreadVsUS: Math.round((dynamicYield - effectiveUsYield) * 100),
      trend1M: trend,
    };
  });
}
