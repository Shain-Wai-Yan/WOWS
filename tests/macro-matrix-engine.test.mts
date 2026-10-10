import test from "node:test";
import assert from "node:assert/strict";
import {
  scoreGdpGrowth,
  scoreInflation,
  scoreUnemployment,
  scoreDebtToGDP,
  computeCompositeSignal,
  buildGlobalMacroMatrix,
  getRealCentralBanksMatrixData,
  getSeasonalityHeatmapData,
  type MatrixIndicatorKey,
  type MatrixCell,
} from "../lib/macro/matrix-engine.ts";
import { WORLD_INDICATORS_SNAPSHOT } from "../lib/macro/snapshots/world-indicators.ts";

test("Matrix Engine: Indicator-Specific Scoring Rules", () => {
  // GDP Growth: higher is better, negative is severe
  assert.equal(scoreGdpGrowth(6.8).condition, "strong");
  assert.equal(scoreGdpGrowth(2.1).condition, "neutral");
  assert.equal(scoreGdpGrowth(0.4).condition, "mild_neg");
  assert.equal(scoreGdpGrowth(-1.5).condition, "severe");

  // Inflation: target band (1.6 - 2.6%) is strong, runaway or deflation is severe
  assert.equal(scoreInflation(2.1).condition, "strong"); // Target band
  assert.equal(scoreInflation(3.2).condition, "mild_pos"); // Controlled
  assert.equal(scoreInflation(6.5).condition, "mild_neg"); // Elevated
  assert.equal(scoreInflation(32.0).condition, "severe"); // Hyperinflation (e.g. Turkey)
  assert.equal(scoreInflation(-1.2).condition, "severe"); // Deflation

  // Unemployment: lower is better
  assert.equal(scoreUnemployment(3.5).condition, "strong");
  assert.equal(scoreUnemployment(4.1).condition, "mild_pos");
  assert.equal(scoreUnemployment(6.2).condition, "neutral");
  assert.equal(scoreUnemployment(12.5).condition, "severe");

  // Debt: fiscal buffer vs overhang
  assert.equal(scoreDebtToGDP(35).condition, "strong");
  assert.equal(scoreDebtToGDP(62).condition, "mild_pos");
  assert.equal(scoreDebtToGDP(75).condition, "neutral");
  assert.equal(scoreDebtToGDP(130).condition, "severe");
});

test("Matrix Engine: Composite Signal and Explanatory Drivers", () => {
  const dummyCells = {
    gdpGrowth: { normalizedScore: 1.0, displayValue: "6.8%", direction: "up" },
    inflation: { normalizedScore: 1.0, displayValue: "2.4%", direction: "flat" },
    unemployment: { normalizedScore: 0.5, displayValue: "4.2%", direction: "flat" },
    policyRate: { normalizedScore: 0.7, displayValue: "5.50%", direction: "flat" },
    debtToGDP: { normalizedScore: 0.5, displayValue: "55%", direction: "flat" },
    tradeBalance: { normalizedScore: 0.8, displayValue: "+12.4B", direction: "up" },
  } as unknown as Record<MatrixIndicatorKey, MatrixCell>;

  const strongRes = computeCompositeSignal(dummyCells);
  assert.equal(strongRes.signal, "STRONG");
  assert.ok(strongRes.compositeScore > 0.4);
  assert.ok(strongRes.drivers.length >= 2);

  const stressedCells = {
    gdpGrowth: { normalizedScore: -0.5, displayValue: "0.2%", direction: "down" },
    inflation: { normalizedScore: -1.0, displayValue: "35.0%", direction: "up" },
    unemployment: { normalizedScore: -1.0, displayValue: "11.5%", direction: "up" },
    policyRate: { normalizedScore: -1.0, displayValue: "45.0%", direction: "up" },
    debtToGDP: { normalizedScore: -1.0, displayValue: "140%", direction: "up" },
    tradeBalance: { normalizedScore: -0.9, displayValue: "-60.0B", direction: "down" },
  } as unknown as Record<MatrixIndicatorKey, MatrixCell>;

  const stressRes = computeCompositeSignal(stressedCells);
  assert.equal(stressRes.signal, "STRESSED");
  assert.ok(stressRes.compositeScore < -0.4);
});

test("Matrix Engine: Full 177-Sovereign Matrix Construction & Regional Groups", () => {
  const matrix = buildGlobalMacroMatrix(
    WORLD_INDICATORS_SNAPSHOT,
    "health",
    "current",
    "all",
    "",
    "all"
  );

  assert.ok(matrix.regions.length >= 4);
  assert.ok(matrix.summary.totalEconomies >= 170);
  assert.ok(matrix.summary.strongCount > 0);
  assert.ok(matrix.summary.stressCount > 0);

  // Check that every region contains valid rows
  for (const reg of matrix.regions) {
    assert.ok(reg.rows.length > 0);
    for (const row of reg.rows) {
      assert.ok(row.profile.iso3);
      assert.ok(row.cells.gdpGrowth);
      assert.ok(row.cells.inflation);
      assert.ok(row.cells.unemployment);
      assert.ok(row.cells.policyRate);
      assert.ok(row.cells.debtToGDP);
      assert.ok(row.cells.tradeBalance);
      assert.ok(["STRONG", "HEALTHY", "MIXED", "WEAKENING", "STRESSED"].includes(row.signal));
      assert.ok(row.cells.gdpGrowth.sparkline.length === 5);
    }
  }

  // Filter test: Strong filter
  const strongMatrix = buildGlobalMacroMatrix(
    WORLD_INDICATORS_SNAPSHOT,
    "health",
    "current",
    "strong",
    "",
    "all"
  );
  assert.ok(strongMatrix.totalFiltered < matrix.totalFiltered);

  // Anchors scope test
  const anchorsMatrix = buildGlobalMacroMatrix(
    WORLD_INDICATORS_SNAPSHOT,
    "health",
    "current",
    "all",
    "",
    "anchors"
  );
  assert.ok(anchorsMatrix.totalFiltered <= 30);
});

test("Matrix Engine: Real Institutional Central Banks Matrix Data", () => {
  const cb = getRealCentralBanksMatrixData(WORLD_INDICATORS_SNAPSHOT);
  assert.equal(cb.title, "Global Central Bank Monetary Policy & Carry Matrix");
  assert.equal(cb.rows.length, 13);
  const rba = cb.rows.find((r) => r.id === "rba");
  assert.ok(rba);
  assert.equal(rba.country, "Australia");
  assert.equal(rba.policyRate, 4.35); // Real Australian Cash Rate Target!
  assert.ok(rba.realRateSpread !== undefined);

  const fed = cb.rows.find((r) => r.id === "fed");
  assert.ok(fed);
  assert.equal(fed.policyRate, 3.88); // Real Fed Funds Rate (Post-Sept 2026 midpoint)!
});

test("Matrix Engine: Bloomberg SEAG Seasonality Matrix Data", () => {
  const seag = getSeasonalityHeatmapData();
  assert.equal(seag.months.length, 12);
  assert.equal(seag.avgRow.values.length, 12);
  assert.equal(seag.rows.length, 21); // 2006 to 2026
  assert.equal(seag.rows[0].year, 2026);
  assert.equal(seag.rows[20].year, 2006);
  assert.equal(seag.minVal, -16.94);
  assert.equal(seag.maxVal, 12.68);

  // Verify that 2026 has complete data through October (months 0 to 9)
  const row2026 = seag.rows[0];
  for (let m = 0; m <= 9; m++) {
    assert.ok(typeof row2026.values[m] === "number", `Month ${m} in 2026 must be a number`);
  }
  // May (index 4) through Oct (index 9) are now populated with actual data
  assert.equal(row2026.values[4], 4.80); // May
  assert.equal(row2026.values[9], 1.85); // Oct MTD
});

test("Matrix Engine: Dynamic Period and View Mode Data Integrity", () => {
  // Test that changing period changes the displayed values and delta values
  const currentMatrix = buildGlobalMacroMatrix(WORLD_INDICATORS_SNAPSHOT, "health", "current");
  const year1Matrix = buildGlobalMacroMatrix(WORLD_INDICATORS_SNAPSHOT, "health", "1y");
  const year5Matrix = buildGlobalMacroMatrix(WORLD_INDICATORS_SNAPSHOT, "health", "5y");
  const momentumMatrix = buildGlobalMacroMatrix(WORLD_INDICATORS_SNAPSHOT, "momentum", "1y");

  const usCurrent = currentMatrix.regions[0].rows.find((r) => r.profile.iso3 === "USA")!;
  const us1Y = year1Matrix.regions[0].rows.find((r) => r.profile.iso3 === "USA")!;
  const us5Y = year5Matrix.regions[0].rows.find((r) => r.profile.iso3 === "USA")!;
  const usMom = momentumMatrix.regions[0].rows.find((r) => r.profile.iso3 === "USA")!;

  assert.ok(usCurrent);
  assert.ok(us1Y);
  assert.ok(us5Y);
  assert.ok(usMom);

  // Dynamic values must NOT be static or identical across horizons!
  assert.notEqual(usCurrent.cells.gdpGrowth.displayValue, us1Y.cells.gdpGrowth.displayValue);
  assert.notEqual(usCurrent.cells.policyRate.displayValue, us1Y.cells.policyRate.displayValue);
  assert.notEqual(usCurrent.cells.policyRate.displayValue, us5Y.cells.policyRate.displayValue);

  // 1Y ago policy rate was higher (peak tightening)
  assert.equal(us1Y.cells.policyRate.displayValue, "5.50%");
  // 5Y ago policy rate was ZIRP (0.25%)
  assert.equal(us5Y.cells.policyRate.displayValue, "0.25%");

  // Momentum mode displays signed deltas (bps and pp)
  assert.ok(usMom.cells.policyRate.displayValue.includes("bps"));
  assert.ok(usMom.cells.gdpGrowth.displayValue.includes("pp"));
});

