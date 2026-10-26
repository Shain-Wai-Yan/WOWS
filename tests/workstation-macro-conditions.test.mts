import assert from "node:assert/strict";
import { test } from "node:test";
import type { CountryMacroProfile, MacroDataPoint } from "../lib/macro/types.ts";
import { conditionMedian, conditionValue, sortConditions } from "../lib/workstation/macro-conditions.ts";

function profile(name: string, value: number, status: MacroDataPoint<number>["status"] = "official_reported"): CountryMacroProfile {
  const point = { value, status, period: "2026", publishedAt: "2026-01-01", retrievedAt: "2026-01-02", source: "Test statistical office" };
  return { name, iso3: name, gdpGrowthYoY: point, inflationCPI: point, policyRate: point, sovereign10YYield: point } as CountryMacroProfile;
}

test("reported medians exclude estimates, historical, discontinued and unavailable observations", () => {
  const profiles = [profile("A", 2), profile("B", 4), profile("Estimate", 900, "modeled_estimate"), profile("Old", 600, "stale_historical"), profile("Missing", 0, "not_available"), profile("Stopped", 42, "discontinued")];
  assert.deepEqual(conditionMedian(profiles, "gdpGrowthYoY"), { value: 3, count: 2 });
  assert.deepEqual(conditionMedian([], "gdpGrowthYoY"), { value: null, count: 0 });
});

test("unknown values stay missing while a reported zero is preserved", () => {
  assert.equal(conditionValue(profile("Zero", 0).policyRate), 0);
  assert.equal(conditionValue(profile("NaN", NaN).policyRate), null);
  assert.equal(conditionValue(undefined), null);
  assert.equal(conditionValue(profile("Missing", 0, "not_available").policyRate), null);
});

test("country sorting is immutable, deterministic, and keeps missing observations last", () => {
  const profiles = [profile("Missing", 0, "not_available"), profile("B", 4), profile("A", 2), profile("C", 4)];
  assert.deepEqual(sortConditions(profiles, "gdpGrowthYoY", true).map((row) => row.name), ["A", "B", "C", "Missing"]);
  assert.deepEqual(sortConditions(profiles, "gdpGrowthYoY", false).map((row) => row.name), ["B", "C", "A", "Missing"]);
  assert.equal(profiles[0].name, "Missing");
});
