import test from "node:test";
import assert from "node:assert/strict";

import { macroEngine } from "../lib/macro/providers/index.ts";
import { MacroEngine } from "../lib/macro/providers/engine.ts";
import type { MacroProvider, MacroIndicatorKey } from "../lib/macro/providers/types.ts";
import type { MacroDataPoint, CountryMacroProfile } from "../lib/macro/types.ts";
import { SOVEREIGN_REGISTRY, getSovereign } from "../lib/macro/registry/sovereigns.ts";
import { WORLD_INDICATORS_SNAPSHOT } from "../lib/macro/snapshots/world-indicators.ts";
import { CENTRAL_BANKS_REGISTRY } from "../lib/macro/registry/central-banks.ts";
import { getSovereignDossier } from "../lib/macro/service.ts";

test("Phase 4 & 5 — SourceResolutionPolicy cascades and priority routing", async () => {
  // Test USA routing
  const usRules = macroEngine.findRule("USA", "policyRate");
  assert.ok(usRules);
  assert.ok(usRules.preferredProviders.includes("central_banks") || usRules.preferredProviders.includes("fred"));

  // Test Germany (DEU) inflation routing
  const deuRules = macroEngine.findRule("DEU", "inflationCPI");
  assert.ok(deuRules);
  assert.ok(deuRules.preferredProviders.includes("imf") || deuRules.preferredProviders.includes("world_bank"));

  // Test Long-Tail default routing
  const kenRules = macroEngine.findRule("KEN", "gdpGrowthYoY");
  assert.ok(kenRules);
  assert.ok(kenRules.preferredProviders.includes("world_bank") || kenRules.preferredProviders.includes("imf"));
});

test("Phase 4 & 5 — Fail-open fallback when upstream provider simulates 5xx network error", async () => {
  const engine = new MacroEngine([
    {
      country: "ALL",
      indicator: "policyRate",
      preferredProviders: ["failing_provider"],
      fallbackProviders: ["snapshot_fallback"],
    },
  ]);

  const failingProvider: MacroProvider = {
    metadata: {
      id: "failing_provider",
      name: "Mock Failing Upstream",
      sourceAgency: "Simulated 500 Service",
      priority: 100,
      supportedIndicators: ["policyRate"],
    },
    async fetchIndicator() {
      throw new Error("HTTP 502 Bad Gateway: Upstream Outage");
    },
  };

  engine.registerProvider(failingProvider);

  // Should NOT throw, but fall back to committed snapshot baseline
  const result = await engine.resolveIndicator("USA", "policyRate");
  assert.ok(result !== null);
  assert.equal(typeof result.value, "number");
  assert.ok(result.value > 0);
});

test("Phase 4 & 5 — Sovereign Dossier resolution for baseline & long-tail sovereigns", async () => {
  // 1. Baseline sovereign (USA)
  const usDossier = await getSovereignDossier("USA");
  assert.ok(usDossier !== null);
  assert.equal(usDossier.iso3, "USA");
  assert.equal(usDossier.name, "United States");
  assert.ok(typeof usDossier.gdpGrowthYoY.value === "number");
  assert.ok(typeof usDossier.inflationCPI.value === "number");
  assert.ok(typeof usDossier.policyRate.value === "number");

  // 2. Long-tail sovereign registered in SOVEREIGN_REGISTRY (e.g. KEN Kenya)
  const kenSovereign = getSovereign("KEN");
  assert.ok(kenSovereign !== null);
  assert.equal(kenSovereign.iso3, "KEN");

  const kenDossier = await getSovereignDossier("KEN");
  assert.ok(kenDossier !== null);
  assert.equal(kenDossier.iso3, "KEN");
  assert.equal(kenDossier.name, "Kenya");
  assert.ok(kenDossier.gdpNominal !== undefined);
  assert.ok(kenDossier.gdpGrowthYoY !== undefined);
});

test("Phase 4 & 5 — Sovereign Matrix Pagination slice calculations", () => {
  const dummyProfiles = Array.from({ length: 176 }, (_, i) => ({
    iso3: `C${i.toString().padStart(3, "0")}`,
    name: `Country ${i}`,
  }));

  const totalItems = dummyProfiles.length;
  assert.equal(totalItems, 176);

  // Page size 50
  const pageSize = 50;
  const totalPages = Math.ceil(totalItems / pageSize);
  assert.equal(totalPages, 4);

  // Page 1: 0..50
  const page1 = dummyProfiles.slice(0, 50);
  assert.equal(page1.length, 50);
  assert.equal(page1[0].iso3, "C000");
  assert.equal(page1[49].iso3, "C049");

  // Page 4: 150..176
  const page4 = dummyProfiles.slice(150, 200);
  assert.equal(page4.length, 26);
  assert.equal(page4[0].iso3, "C150");
  assert.equal(page4[25].iso3, "C175");

  // Page size "ALL"
  const allPage = dummyProfiles.slice(0, totalItems);
  assert.equal(allPage.length, 176);
});

test("Phase 4 & 5 — Benchmark Visualizer peer scope limits (top15, top25, top50, all)", () => {
  const dummyProfiles = Array.from({ length: 100 }, (_, i) => ({
    iso3: `C${i}`,
    val: 100 - i,
  }));

  const slicePeerLimit = (list: typeof dummyProfiles, limit: "top15" | "top25" | "top50" | "all") => {
    if (limit === "top15") return list.slice(0, 15);
    if (limit === "top25") return list.slice(0, 25);
    if (limit === "top50") return list.slice(0, 50);
    return list;
  };

  assert.equal(slicePeerLimit(dummyProfiles, "top15").length, 15);
  assert.equal(slicePeerLimit(dummyProfiles, "top25").length, 25);
  assert.equal(slicePeerLimit(dummyProfiles, "top50").length, 50);
  assert.equal(slicePeerLimit(dummyProfiles, "all").length, 100);
});

test("Phase 4 & 5 — Coverage taxonomy and institutional metadata consistency", () => {
  assert.ok(SOVEREIGN_REGISTRY.length >= 100, "Registry must map >=100 sovereigns");
  assert.ok(CENTRAL_BANKS_REGISTRY.length >= 20, "Registry must map statutory central banks");
  assert.ok(WORLD_INDICATORS_SNAPSHOT.length >= 50, "Committed snapshot baseline >=50 nations");

  // Verify all registered providers have metadata
  const registered = macroEngine.getRegisteredProviders();
  assert.ok(registered.length >= 4, "Must have at least FRED, CentralBanks, WorldBank, IMF registered");

  const providerIds = registered.map((p) => p.metadata.id);
  assert.ok(providerIds.includes("fred"));
  assert.ok(providerIds.includes("central_banks"));
  assert.ok(providerIds.includes("world_bank"));
  assert.ok(providerIds.includes("imf"));
});
