import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  runHighFrequencySync,
  runDailyRatesSync,
} from "../services/macro-engine-worker/src/index.ts";

describe("Phase 3: Macro Worker Jobs & Zero-Vercel Ingestion Tests", () => {
  test("runHighFrequencySync executes without errors and updates spreads", async () => {
    const res = await runHighFrequencySync();
    assert.equal(res.success, true);
    assert.ok(res.spreadsCount >= 2, `Expected at least 2 spreads, got ${res.spreadsCount}`);
    assert.ok(res.commoditiesCount >= 5, `Expected at least 5 commodities, got ${res.commoditiesCount}`);
  });

  test("runDailyRatesSync calculates statutory central banks and rate differentials", async () => {
    const res = await runDailyRatesSync();
    assert.equal(res.success, true);
    assert.ok(res.cbCount >= 20, `Expected at least 20 central banks, got ${res.cbCount}`);
    assert.ok(res.diffCount >= 10, `Expected at least 10 FX carry differentials, got ${res.diffCount}`);
  });
});
