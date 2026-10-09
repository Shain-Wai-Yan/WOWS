import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  calculateScenarioTelemetry,
  resolveInstrumentMacroSensitivity,
  SCENARIO_DEFINITIONS,
} from "../lib/macro/scenario-engine.ts";
import type {
  CentralBank,
  RateDifferential,
  MacroCalendarEvent,
  CommodityFlow,
} from "../lib/macro/types.ts";
import type { SovereignBondYield } from "../lib/macro/yield-curves.ts";

describe("WOWS Macro Scenario Engine (SCEN)", () => {
  const mockCentralBanks: CentralBank[] = [
    {
      id: "fed",
      name: "Federal Reserve",
      country: "United States",
      flag: "🇺🇸",
      currency: "USD",
      rateName: "Fed Funds Target Rate",
      currentRate: { value: 4.50, date: "2026-10-01", isForecast: false, source: "FRED" },
      previousRate: 4.75,
      changeBps: -25,
      stance: "neutral",
      lastDecisionDate: "2026-09-18",
      lastDecisionSummary: "Target rate lowered 25 bps.",
      nextMeetingDate: "2026-11-06",
      meetingSchedule: [],
      rateHistory: [],
    },
    {
      id: "boj",
      name: "Bank of Japan",
      country: "Japan",
      flag: "🇯🇵",
      currency: "JPY",
      rateName: "Uncollateralized Overnight Call Rate",
      currentRate: { value: 0.50, date: "2026-10-01", isForecast: false, source: "BoJ" },
      previousRate: 0.25,
      changeBps: 25,
      stance: "hawkish",
      lastDecisionDate: "2026-09-20",
      lastDecisionSummary: "Target rate raised to 0.50%.",
      nextMeetingDate: "2026-10-30",
      meetingSchedule: [],
      rateHistory: [],
    },
  ];

  const mockDifferentials: RateDifferential[] = [
    {
      baseCurrency: "USD",
      quoteCurrency: "JPY",
      baseRate: 4.50,
      quoteRate: 0.50,
      spread: 4.00,
      pairSymbol: "USDJPY",
      carryDirection: "long_base",
      commentary: "Long USD/JPY carries +4.00% annualized interest rate differential.",
    },
  ];

  const mockBonds: SovereignBondYield[] = [
    {
      country: "United States",
      flag: "🇺🇸",
      currency: "USD",
      bondName: "US 10-Year Treasury",
      yieldPercent: 4.25,
      spreadVsUS: 0,
      trend1M: "flat",
    },
    {
      country: "Japan",
      flag: "🇯🇵",
      currency: "JPY",
      bondName: "Japan 10-Year JGB",
      yieldPercent: 1.05,
      spreadVsUS: -320,
      trend1M: "rising",
    },
  ];

  const mockCommodities: CommodityFlow[] = [
    {
      id: "brent",
      name: "Brent Crude Oil",
      category: "Energy",
      priceIndicator: "$78.50 / bbl",
      priceNumeric: 78.50,
      symbol: "BRENT",
      netExporters: [],
      netImporters: [],
      macroImpact: "Global energy benchmark.",
    },
  ];

  const mockCalendar: MacroCalendarEvent[] = [
    {
      id: "ev1",
      country: "USA",
      flag: "🇺🇸",
      event: "FOMC Rate Decision",
      date: "2026-11-06T18:00:00Z",
      impact: "high",
      estimate: 4.25,
      previous: 4.50,
      source: "Fed",
    },
    {
      id: "ev2",
      country: "JPN",
      flag: "🇯🇵",
      event: "Bank of Japan Policy Decision",
      date: "2026-10-30T03:30:00Z",
      impact: "high",
      estimate: 0.50,
      previous: 0.50,
      source: "BoJ",
    },
  ];

  test("calculates deterministic policy differential compression for USD/JPY", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
      userWatchlistSymbols: ["7203.T", "NVDA"],
    });

    assert.equal(telemetry.scenarioId, "SCEN-USDJPY_FED_-25BP_BOJ_+25BP");
    assert.match(telemetry.title, /USD\/JPY Policy Differential Compression/);

    // Verify mathematical deltas
    const spreadShock = telemetry.calculatedShocks.find((s) => s.label === "Bilateral Policy Spread");
    assert.ok(spreadShock, "Must calculate bilateral policy spread shock");
    assert.equal(spreadShock.baseline, "+400 bps");
    assert.equal(spreadShock.scenario, "+350 bps");
    assert.equal(spreadShock.delta, "-50 bps");

    // Verify confidence levels on transmission: Phase 2 carry trade is CONDITIONAL
    assert.equal(telemetry.transmissionFlow.length, 4);
    assert.equal(telemetry.transmissionFlow[0].confidence, "HIGH CONFIDENCE");
    assert.equal(telemetry.transmissionFlow[1].confidence, "CONDITIONAL");

    // Verify historical analogs presence and empirical median (-5.1%)
    assert.ok(telemetry.historicalAnalogs.episodes.length >= 3);
    assert.match(telemetry.historicalAnalogs.observedMedianOutcome, /USD\/JPY: -5\.1%/);

    // Verify watchlist mapping identifies user symbols
    const toyota = telemetry.instrumentSensitivities.find((s) => s.symbol === "7203.T");
    assert.ok(toyota, "Toyota must be in sensitivities");
    assert.equal(toyota.isWatchlistItem, true);
    assert.equal(toyota.sensitivity, "NEGATIVE");

    const nvda = telemetry.instrumentSensitivities.find((s) => s.symbol === "NVDA");
    assert.ok(nvda, "NVDA must be evaluated when in user watchlist");
    assert.equal(nvda.isWatchlistItem, true);
  });

  test("calculates deterministic crude oil supply shock telemetry", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "oil_supply_shock",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    assert.equal(telemetry.scenarioId, "oil_supply_shock");
    const brentShock = telemetry.currentState.find((s) => s.label === "Brent Crude Spot");
    assert.ok(brentShock);
    assert.equal(brentShock.baseline, "$78.50");
    assert.equal(brentShock.scenario, "$98.13");
    assert.equal(brentShock.delta, "+$19.63");
  });

  // ──────────────────────────────────────────────────────────────────────────
  // ANTI-HARDCODING VERIFICATION TESTS
  // ──────────────────────────────────────────────────────────────────────────

  test("Anti-Hardcoding Test 1: Change Fed from 4.50% to 5.00% -> Expected spread changes from +400 to +450 bps", () => {
    const modifiedFedBanks: CentralBank[] = [
      {
        ...mockCentralBanks[0]!,
        currentRate: { value: 5.00, date: "2026-10-01", isForecast: false, source: "FRED" },
      },
      mockCentralBanks[1]!,
    ];

    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: modifiedFedBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    const spreadShock = telemetry.calculatedShocks.find((s) => s.label === "Bilateral Policy Spread");
    assert.ok(spreadShock);
    assert.equal(spreadShock.baseline, "+450 bps", "Spread must start at 5.00% - 0.50% = +450 bps");
    assert.equal(spreadShock.scenario, "+400 bps", "Spread after -25bp Fed cut & +25bp BoJ hike must be 4.75% - 0.75% = +400 bps");
    assert.equal(spreadShock.delta, "-50 bps");
  });

  test("Anti-Hardcoding Test 2: Change BoJ from 0.50% to 1.00% -> Expected spread changes from +400 to +350 bps", () => {
    const modifiedBojBanks: CentralBank[] = [
      mockCentralBanks[0]!,
      {
        ...mockCentralBanks[1]!,
        currentRate: { value: 1.00, date: "2026-10-01", isForecast: false, source: "BoJ" },
      },
    ];

    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: modifiedBojBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    const spreadShock = telemetry.calculatedShocks.find((s) => s.label === "Bilateral Policy Spread");
    assert.ok(spreadShock);
    assert.equal(spreadShock.baseline, "+350 bps", "Spread must start at 4.50% - 1.00% = +350 bps");
    assert.equal(spreadShock.scenario, "+300 bps", "Spread after -25bp Fed cut & +25bp BoJ hike must be 4.25% - 1.25% = +300 bps");
    assert.equal(spreadShock.delta, "-50 bps");
  });

  test("Anti-Hardcoding Test 3: Change USDJPY baseline from 151.80 to 160.00 -> Historical-implied output changes", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
      fxRates: {
        USDJPY: {
          rate: 160.00,
          source: "Live Market Tick: USDJPY=X",
          asOf: "2026-10-08",
        },
      },
    });

    const usdJpyShock = telemetry.calculatedShocks.find((s) => s.label === "Historical analog-implied USD/JPY");
    assert.ok(usdJpyShock);
    assert.equal(usdJpyShock.baseline, "160.00");
    // 160 * (1 - 0.051) = 151.84
    assert.equal(usdJpyShock.scenario, "~151.84");
    assert.equal(usdJpyShock.derivationMethod, "analog_empirical_median");
  });

  test("Anti-Hardcoding Test 4: Remove historical analog dataset -> Engine reports insufficient analogs instead of inventing a result", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
      customHistoricalAnalogs: [], // Empty dataset
    });

    assert.equal(telemetry.historicalAnalogs.isAvailable, false);
    assert.equal(telemetry.historicalAnalogs.episodes.length, 0);
    assert.equal(telemetry.historicalAnalogs.observedMedianOutcome, "Insufficient empirical analog data");

    const usdJpyShock = telemetry.calculatedShocks.find((s) => s.label === "Historical analog-implied USD/JPY");
    assert.ok(usdJpyShock);
    assert.equal(usdJpyShock.scenario, "Unavailable");
  });

  test("Anti-Hardcoding Test 5: Remove calendar provider -> Catalyst section reports unavailable", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: [], // Empty calendar
    });

    assert.equal(telemetry.scheduledCatalysts.length, 0);
    assert.equal(telemetry.scheduledCatalystsSummary.isAvailable, false);
    assert.match(telemetry.scheduledCatalystsSummary.notes!, /No upcoming statutory catalysts/);
  });

  test("Anti-Hardcoding Test 6: Remove primary telemetry with requireLiveTelemetry -> Engine fails explicitly instead of faking data", () => {
    assert.throws(
      () => {
        calculateScenarioTelemetry({
          scenarioId: "usdjpy_divergence",
          centralBanks: [], // Missing Fed & BoJ
          differentials: [],
          sovereignBonds: [],
          commodityFlows: [],
          calendar: [],
          requireLiveTelemetry: true,
        });
      },
      /TelemetryUnavailableError/
    );
  });

  test("Regression Test Bug 1: Parse 'The Fed cuts rates by 50 bps while the BoJ keeps rates unchanged.'", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      customQuery: "The Fed cuts rates by 50 bps while the BoJ keeps rates unchanged.",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
      userWatchlistSymbols: ["BTC", "ADBE"],
    });

    // 1. Validation Report must confirm exact user intent
    assert.equal(telemetry.scenarioValidation.matchStatus, "parsed_query");
    assert.equal(telemetry.scenarioValidation.requested.fedDeltaBps, -50);
    assert.equal(telemetry.scenarioValidation.requested.bojDeltaBps, 0);
    assert.equal(telemetry.scenarioValidation.applied.fedDeltaBps, -50);
    assert.equal(telemetry.scenarioValidation.applied.bojDeltaBps, 0);
    assert.equal(telemetry.scenarioValidation.applied.netSpreadDeltaBps, -50);

    // 2. Scenario Archetype & Identification
    assert.equal(telemetry.scenarioId, "SCEN-USDJPY_FED_-50BP_BOJ_+0BP");
    assert.match(telemetry.title, /Unilateral Fed Easing \(-50 bps\)/);
    assert.match(telemetry.triggerStatement, /Federal Reserve cuts policy rate by -50 bps/);
    assert.match(telemetry.triggerStatement, /Bank of Japan holds policy rate unchanged/);

    // 3. Transmission Metadata must reflect unilateral easing, not bilateral hike
    assert.equal(telemetry.transmissionFlow[0].title, "Unilateral US Monetary Easing");
    assert.match(telemetry.transmissionFlow[0].mechanism, /unilateral US easing compresses the US-Japan policy spread by -50 bps without domestic Japanese monetary tightening/);

    // 4. Historical Analog Similarity: 2019 must be primary analog (94 similarity score)
    const primaryAnalog = telemetry.historicalAnalogs.episodes[0];
    assert.match(primaryAnalog.episode, /2019 Fed Easing Pivot/);
    assert.equal(primaryAnalog.similarityRating, "HIGH SIMILARITY (PRIMARY)");
    assert.equal(primaryAnalog.similarityScore, 94);

    const lowerAnalog = telemetry.historicalAnalogs.episodes.find((e) => e.episode.includes("2016"));
    assert.ok(lowerAnalog);
    assert.equal(lowerAnalog.similarityRating, "LOWER-SIMILARITY ANALOG");

    // 5. Watchlist: Crypto must be labeled CONDITIONAL, not deterministic
    const btcSensitivity = telemetry.instrumentSensitivities.find((s) => s.symbol === "BTC");
    assert.ok(btcSensitivity);
    assert.equal(btcSensitivity.confidence, "CONDITIONAL");
    assert.match(btcSensitivity.rationale, /carry positions may be reduced/);

    // 6. Treasury yield change in basis points, not -4.8%
    const us10YMetric = telemetry.currentState.find((m) => m.label.includes("US 10Y"));
    assert.ok(us10YMetric);
    assert.match(String(us10YMetric.delta), /Δ -28 bps/);
    assert.doesNotMatch(String(us10YMetric.delta), /-4\.8%/);
  });

  test("Regression Test Bug 1: Parse 'The Fed cuts 25 bps and the BoJ hikes 25 bps.'", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      customQuery: "The Fed cuts 25 bps and the BoJ hikes 25 bps.",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
      userWatchlistSymbols: ["BTC", "ADBE"],
    });

    // 1. Validation Report must confirm exact bilateral divergence
    assert.equal(telemetry.scenarioValidation.matchStatus, "parsed_query");
    assert.equal(telemetry.scenarioValidation.requested.fedDeltaBps, -25);
    assert.equal(telemetry.scenarioValidation.requested.bojDeltaBps, 25);
    assert.equal(telemetry.scenarioValidation.applied.fedDeltaBps, -25);
    assert.equal(telemetry.scenarioValidation.applied.bojDeltaBps, 25);
    assert.equal(telemetry.scenarioValidation.applied.netSpreadDeltaBps, -50);

    // 2. Scenario Archetype
    assert.equal(telemetry.scenarioId, "SCEN-USDJPY_FED_-25BP_BOJ_+25BP");
    assert.match(telemetry.title, /Bilateral Policy Divergence/);

    // 3. Transmission Metadata must reflect bilateral divergence
    assert.equal(telemetry.transmissionFlow[0].title, "Bilateral Spread Compression Shock");

    // 4. Historical Analog Similarity: August 2024 must be primary analog (92 similarity score)
    const primaryAnalog = telemetry.historicalAnalogs.episodes[0];
    assert.match(primaryAnalog.episode, /August 2024 Carry Unwind/);
    assert.equal(primaryAnalog.similarityRating, "HIGH SIMILARITY (PRIMARY)");
    assert.equal(primaryAnalog.similarityScore, 92);
  });

  test("Regression Test: Both scenarios produce -50 bps spread but have distinct IDs and transmission flow", () => {
    const unilateral = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      customQuery: "The Fed cuts rates by 50 bps while the BoJ keeps rates unchanged.",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    const bilateral = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      customQuery: "The Fed cuts 25 bps and the BoJ hikes 25 bps.",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    // Identical spread change (-50 bps)
    assert.equal(unilateral.scenarioValidation.applied.netSpreadDeltaBps, -50);
    assert.equal(bilateral.scenarioValidation.applied.netSpreadDeltaBps, -50);

    // BUT different scenario IDs
    assert.notEqual(unilateral.scenarioId, bilateral.scenarioId);
    assert.equal(unilateral.scenarioId, "SCEN-USDJPY_FED_-50BP_BOJ_+0BP");
    assert.equal(bilateral.scenarioId, "SCEN-USDJPY_FED_-25BP_BOJ_+25BP");

    // AND different transmission flow Phase 1
    assert.notEqual(unilateral.transmissionFlow[0].title, bilateral.transmissionFlow[0].title);

    // AND different primary historical analog episode
    assert.notEqual(unilateral.historicalAnalogs.episodes[0].episode, bilateral.historicalAnalogs.episodes[0].episode);
  });

  test("Regression Test Bug 2: Canonical USD/JPY observation is consistent across provenance and currentState", () => {
    const customFxRate = 158.19;
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
      fxRates: {
        USDJPY: {
          rate: customFxRate,
          source: "Tokyo EBS Spot Live",
          asOf: "2026-10-08T18:00:00Z",
          isFallback: false,
        },
      },
    });

    // Provenance canonical observation
    assert.equal(telemetry.provenance.canonicalUsdJpy.value, customFxRate);
    assert.equal(telemetry.provenance.canonicalUsdJpy.source, "Tokyo EBS Spot Live");

    // Current state spot baseline
    const spotMetric = telemetry.currentState.find((m) => m.label.includes("USD / JPY"));
    assert.ok(spotMetric);
    assert.equal(spotMetric.baseline, "158.19");

    // Calculated shock baseline
    const shockMetric = telemetry.calculatedShocks.find((m) => m.label.includes("USD/JPY"));
    assert.ok(shockMetric);
    assert.equal(shockMetric.baseline, "158.19");
  });

  test("Regression Test Bug 5: No rate differential is mislabeled as Covered Interest Parity (CIP)", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    const cipShock = telemetry.calculatedShocks.find((s) => s.label.includes("Covered Interest Parity (CIP) Drag"));
    assert.equal(cipShock, undefined, "Must NOT label unhedged rate differential as Covered Interest Parity (CIP) Drag");

    const properShock = telemetry.calculatedShocks.find((s) => s.label.includes("Policy Rate Differential"));
    assert.ok(properShock, "Must label as Policy Rate Differential (Unhedged Carry Differential)");
  });

  test("Shared Instrument Integration: dynamically resolves arbitrary watchlist tickers without isolated mock dictionaries", () => {
    const shockContext = {
      type: "usdjpy_spread" as const,
      fedDeltaBps: -50,
      bojDeltaBps: 0,
      netSpreadDeltaBps: -50,
      isBilateralDivergence: false,
      isUnilateralBojHike: false,
      isUnilateralFedCut: true,
    };

    // 1. Bank (Financials) from master symbol directory
    const jpm = resolveInstrumentMacroSensitivity("JPM", shockContext, true);
    assert.equal(jpm.symbol, "JPM");
    assert.match(jpm.name, /JPMorgan Chase/);
    assert.match(jpm.exposureChannel, /Net Interest Margin/);
    assert.equal(jpm.isWatchlistItem, true);

    // 2. Crypto base from shared crypto catalog
    const sui = resolveInstrumentMacroSensitivity("SUI", shockContext, true);
    assert.equal(sui.symbol, "SUI");
    assert.equal(sui.name, "Sui");
    assert.match(sui.exposureChannel, /Global USD Liquidity/);
    assert.equal(sui.direction, "NEGATIVE");
    assert.equal(sui.confidence, "CONDITIONAL");
    assert.equal(sui.isWatchlistItem, true);

    const kas = resolveInstrumentMacroSensitivity("KAS", shockContext, true);
    assert.equal(kas.symbol, "KAS");
    assert.equal(kas.name, "Kaspa");
    assert.match(kas.exposureChannel, /Global USD Liquidity/);
    assert.equal(kas.isWatchlistItem, true);

    // 3. Healthcare from master symbol directory
    const lly = resolveInstrumentMacroSensitivity("LLY", shockContext, true);
    assert.equal(lly.symbol, "LLY");
    assert.match(lly.name, /Eli Lilly/);
    assert.match(lly.exposureChannel, /Defensive Dividend Yield/);
    assert.equal(lly.isWatchlistItem, true);

    // 4. Industrials from master symbol directory
    const cat = resolveInstrumentMacroSensitivity("CAT", shockContext, true);
    assert.equal(cat.symbol, "CAT");
    assert.match(cat.name, /Caterpillar/);
    assert.match(cat.exposureChannel, /Corporate Capex Hurdle/);
    assert.equal(cat.isWatchlistItem, true);

    // 5. ETF classification
    const tlt = resolveInstrumentMacroSensitivity("TLT", shockContext, true);
    assert.equal(tlt.symbol, "TLT");
    assert.match(tlt.name, /Treasury/);
    assert.match(tlt.exposureChannel, /Duration Curve/);
    assert.equal(tlt.direction, "POSITIVE");
    assert.equal(tlt.isWatchlistItem, true);
  });

  test("Dynamic Watchlist Integration: user watchlist symbols are prioritized and highlighted with ★ WATCHLIST", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
      userWatchlistSymbols: ["JPM", "SUI", "LLY", "CAT", "NVDA"],
    });

    const symbols = telemetry.instrumentSensitivities.map((s) => s.symbol);
    assert.ok(symbols.includes("JPM"), "Must contain user watchlist symbol JPM");
    assert.ok(symbols.includes("SUI"), "Must contain user watchlist symbol SUI");
    assert.ok(symbols.includes("LLY"), "Must contain user watchlist symbol LLY");
    assert.ok(symbols.includes("CAT"), "Must contain user watchlist symbol CAT");
    assert.ok(symbols.includes("NVDA"), "Must contain user watchlist symbol NVDA");

    // All user watchlist items must have isWatchlistItem = true
    const userItems = telemetry.instrumentSensitivities.filter((s) =>
      ["JPM", "SUI", "LLY", "CAT", "NVDA"].includes(s.symbol)
    );
    assert.equal(userItems.length, 5);
    userItems.forEach((item) => {
      assert.equal(item.isWatchlistItem, true, `${item.symbol} must be marked as watchlist item`);
      assert.notEqual(item.name, item.symbol, `${item.symbol} must have real company name resolved`);
    });
  });

  test("Regression Test 6: Distinct Parameterized Scenario IDs for Fed -50 / BoJ +25 vs Fed -25 / BoJ +50 (both -75 bps spread delta)", () => {
    const scenA = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      customQuery: "The Fed cuts rates by 50 bps and the BoJ hikes by 25 bps.",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    const scenB = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      customQuery: "The Fed cuts rates by 25 bps and the BoJ hikes by 50 bps.",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    // Both produce identical -75 bps spread change
    assert.equal(scenA.scenarioValidation.applied.netSpreadDeltaBps, -75);
    assert.equal(scenB.scenarioValidation.applied.netSpreadDeltaBps, -75);

    // BUT must have unique, deterministic parameterized scenario IDs
    assert.equal(scenA.scenarioId, "SCEN-USDJPY_FED_-50BP_BOJ_+25BP");
    assert.equal(scenB.scenarioId, "SCEN-USDJPY_FED_-25BP_BOJ_+50BP");
    assert.notEqual(scenA.scenarioId, scenB.scenarioId);
  });

  test("Regression Test 7: Market Expectation Pricing vs Statutory Policy Action (-75 bps forward curve repricing with policy hold)", () => {
    const query =
      "Markets suddenly price an additional 75 bps of Fed cuts over the next six months, but the Fed does not change its current policy rate. What happens to the US 2Y, US 10Y, USDJPY, and Nasdaq?";

    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      customQuery: query,
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
      userWatchlistSymbols: ["QQQ"],
    });

    // 1. Must recognize market expectation pricing with statutory Fed hold
    assert.equal(telemetry.scenarioValidation.marketExpectationOnly, true);
    assert.equal(telemetry.scenarioValidation.applied.fedDeltaBps, 0); // Statutory Fed rate change is 0!
    assert.equal(telemetry.scenarioValidation.marketImpliedDeltaBps, -75);
    assert.equal(telemetry.scenarioId, "SCEN-USDJPY_MKT_PRICED_-75BP_POLICY_HOLD");

    // 2. Current State: FOMC Target Range is held, but forward path and 2Y yield are explicitly displayed
    const targetRange = telemetry.currentState.find((m) => m.label === "FOMC Target Range");
    assert.ok(targetRange);
    assert.match(String(targetRange.delta), /0 bps/);

    const mktPath = telemetry.currentState.find((m) => m.label.includes("Market-Priced 6M Fed"));
    assert.ok(mktPath, "Must include market-priced 6M Fed forward path metric");
    assert.equal(mktPath.delta, "-75 bps");

    const us2Y = telemetry.currentState.find((m) => m.label.includes("US 2Y"));
    assert.ok(us2Y, "Must include US 2Y Treasury Yield metric");
    assert.match(String(us2Y.delta), /Δ -65 bps/);

    const us10Y = telemetry.currentState.find((m) => m.label.includes("US 10Y"));
    assert.ok(us10Y);
    assert.match(String(us10Y.delta), /Δ -25 bps/);

    // 3. Transmission Flow distinguishes front-end rally from statutory cuts
    assert.equal(telemetry.transmissionFlow[0].title, "Forward Curve Shift & Front-End Rally");
    assert.match(telemetry.transmissionFlow[0].mechanism, /US 2Y/);
    assert.equal(telemetry.transmissionFlow[3].title, "Tech Multiple Support vs Growth Discounting");
    assert.match(telemetry.transmissionFlow[3].mechanism, /Nasdaq/);
  });

  test("Regression Test 8: Qualitative Inflation Shock (Option B: upside surprise without inventing arbitrary numbers)", () => {
    const query =
      "The Fed cuts rates by 50 bps, the BoJ hikes by 25 bps, and US inflation unexpectedly accelerates at the same time.";

    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      customQuery: query,
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    // 1. Shocks applied
    assert.equal(telemetry.scenarioValidation.applied.fedDeltaBps, -50);
    assert.equal(telemetry.scenarioValidation.applied.bojDeltaBps, 25);
    assert.equal(telemetry.scenarioValidation.applied.netSpreadDeltaBps, -75);

    // 2. Qualitative Shock parsed cleanly without inventing a number
    assert.ok(telemetry.scenarioValidation.qualitativeShocks);
    assert.equal(telemetry.scenarioValidation.qualitativeShocks.length, 1);
    const infShock = telemetry.scenarioValidation.qualitativeShocks[0];
    assert.match(infShock.variable, /Inflation/);
    assert.equal(infShock.surprise, "upside");
    assert.equal(infShock.magnitude, "unspecified");

    // 3. Current State includes qualitative inflation shock row
    const infState = telemetry.currentState.find((m) => m.label.includes("Inflation"));
    assert.ok(infState, "Current state must include qualitative inflation row");
    assert.match(String(infState.delta), /UPSIDE SURPRISE/);

    // 4. Transmission Flow includes Phase 5 stagflation friction
    const phase5 = telemetry.transmissionFlow.find((p) => p.phase === 5);
    assert.ok(phase5, "Must include Phase 5 transmission node for inflation surprise");
    assert.equal(phase5.title, "Inflation Surprise & Stagflation Friction");
  });

  test("Regression Test 9: Statutory BoJ MPM Catalyst Date adheres to October 30, 2026 schedule and EFFR trades within Target Range corridor", () => {
    const telemetry = calculateScenarioTelemetry({
      scenarioId: "usdjpy_divergence",
      centralBanks: mockCentralBanks,
      differentials: mockDifferentials,
      sovereignBonds: mockBonds,
      commodityFlows: mockCommodities,
      calendar: mockCalendar,
    });

    // 1. BoJ catalyst date must be Oct 30, 2026
    const bojCatalyst = telemetry.scheduledCatalysts.find((c) => c.country === "JPN");
    assert.ok(bojCatalyst);
    assert.match(bojCatalyst.date, /Oct 30, 2026/);

    // 2. Target Range Corridor check: EFFR trades within corridor
    const targetRange = telemetry.currentState.find((m) => m.label === "FOMC Target Range");
    const effr = telemetry.currentState.find((m) => m.label.includes("EFFR"));
    assert.ok(targetRange);
    assert.ok(effr);
    // Baseline Fed rate is 4.50%, corridor is 4.50%–4.75%
    assert.match(targetRange.baseline, /4\.50% – 4\.75%/);
    assert.match(effr.baseline, /4\.50%/);
  });
});


