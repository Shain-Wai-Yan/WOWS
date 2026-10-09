import test from "node:test";
import assert from "node:assert/strict";
import {
  CENTRAL_BANKS_REGISTRY,
  getCentralBank,
  getCentralBanks,
  getRateDifferentials,
  hydrateCentralBank,
} from "../lib/macro/registry/central-banks.ts";
import { buildSovereignPolicyDashboard } from "../lib/macro/policy-dashboard-engine.ts";
import { getCountryMacroProfile } from "../lib/macro/snapshots/world-indicators.ts";

test("Central Bank Registry: Clean Institutional Metadata & Dynamic Hydration", () => {
  assert.ok(
    CENTRAL_BANKS_REGISTRY.length >= 35,
    "Registry must contain statutory central bank metadata definitions"
  );

  const rba = getCentralBank("rba");
  assert.ok(rba, "RBA must be registered");
  assert.equal(rba.country, "Australia");
  assert.equal(rba.currency, "AUD");
  assert.equal(rba.rateName, "Cash Rate Target");
  assert.equal(rba.overnightBenchmark?.code, "AONIA");

  // Verify dynamic hydration updates rates, deltas, and stance
  const initialRate = rba.currentRate.value;
  hydrateCentralBank(rba, {
    point: {
      value: 4.35,
      unit: "%",
      period: "2026-10",
      publishedAt: new Date().toISOString(),
      retrievedAt: new Date().toISOString(),
      source: "Reserve Bank of Australia Board",
    },
    history: [
      { date: "2024-09", rate: 4.10 },
      { date: "2024-10", rate: 4.35 },
    ],
  });

  assert.equal(rba.currentRate.value, 4.35);
  assert.equal(rba.previousRate, 4.10);
  assert.equal(rba.changeBps, 25);
  assert.equal(rba.stance, "hawkish");
  assert.ok(rba.lastDecisionSummary.includes("raised the Cash Rate Target by 25 bps"));
});

test("Rate Differentials: Computed Dynamically with Zero Hardcoded Spreads", () => {
  const differentials = getRateDifferentials();
  assert.ok(differentials.length >= 10, "Must calculate major G10/EM FX carry pairs");

  for (const diff of differentials) {
    assert.ok(diff.pairSymbol, "Must define pairSymbol");
    assert.ok(typeof diff.baseRate === "number", "baseRate must be numeric");
    assert.ok(typeof diff.quoteRate === "number", "quoteRate must be numeric");
    assert.equal(
      diff.spread,
      Number((diff.baseRate - diff.quoteRate).toFixed(2)),
      "Spread must be exact mathematical difference between base and quote rates"
    );
    assert.ok(
      diff.commentary.includes(`${diff.spread >= 0 ? "+" : ""}${diff.spread.toFixed(2)}%`),
      "Commentary must dynamically incorporate calculated spread"
    );
  }
});

test("Sovereign Policy Dashboard Engine: Real Profile Telemetry & Exact Mathematical Spreads", () => {
  const ausProfile = getCountryMacroProfile("AUS");
  assert.ok(ausProfile, "AUS sovereign profile must exist");

  const rba = getCentralBank("rba");
  assert.ok(rba, "RBA must exist");

  const dashboard = buildSovereignPolicyDashboard(ausProfile, rba);
  assert.equal(dashboard.countryName, "Australia");
  assert.equal(dashboard.countryIso3, "AUS");
  assert.equal(dashboard.centralBankName, "Reserve Bank of Australia");
  assert.equal(dashboard.rateName, "Cash Rate Target");

  // Mathematical Spreads
  const expectedRealCarry = Number((dashboard.currentRate - ausProfile.inflationCPI.value).toFixed(2));
  assert.equal(dashboard.realCarrySpread, expectedRealCarry, "Real carry must equal Policy Rate - Headline CPI");

  const expectedSlope = Number((ausProfile.sovereign10YYield.value - dashboard.currentRate).toFixed(2));
  assert.equal(dashboard.yieldCurveSlope, expectedSlope, "Yield curve slope must equal 10Y Yield - Policy Rate");

  // 4 Super-Pillars represented in indicators
  const categories = new Set(dashboard.indicators.map((i) => i.category));
  assert.ok(categories.has("WAGES & PRICES"));
  assert.ok(categories.has("SUPPLY & DEMAND"));
  assert.ok(categories.has("FINANCIAL CONDITIONS"));
  assert.ok(categories.has("EXTERNAL & FISCAL"));

  // Check condition assignments have valid Bloomberg condition keys
  const validConditions = new Set(["strong", "mild_pos", "neutral", "mild_neg", "severe", "extreme"]);
  for (const ind of dashboard.indicators) {
    assert.ok(validConditions.has(ind.condition), `Condition ${ind.condition} must be a valid Bloomberg condition`);
    assert.ok(ind.source, "Must have provenance source");
    assert.ok(ind.period, "Must have period");
  }
});
