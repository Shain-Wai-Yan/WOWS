import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  SOVEREIGN_REGISTRY,
  getSovereign,
  getSovereignsByRegion,
  getSovereignUniverseCount,
} from "../lib/macro/registry/sovereigns.ts";
import { MacroEngine } from "../lib/macro/providers/engine.ts";
import type { MacroProvider, MacroIndicatorKey } from "../lib/macro/providers/types.ts";
import type { MacroDataPoint } from "../lib/macro/types.ts";

describe("Macro Sovereign Registry (Phase 0)", () => {
  test("sovereign registry contains comprehensive global coverage (> 100 sovereigns)", () => {
    const count = getSovereignUniverseCount();
    assert.ok(count >= 100, `Expected at least 100 sovereigns in registry, got ${count}`);
  });

  test("lookup by ISO-3 and ISO-2 works symmetrically", () => {
    const usa = getSovereign("USA");
    assert.ok(usa, "USA should be present in sovereign registry");
    assert.equal(usa.iso2, "US");
    assert.equal(usa.currency, "USD");
    assert.equal(usa.centralBankId, "fed");

    const usaByIso2 = getSovereign("us");
    assert.deepEqual(usa, usaByIso2, "getSovereign should match case-insensitively across ISO-2 and ISO-3");
  });

  test("microstate hubs (SGP, HKG) retain projected map coordinates", () => {
    const sgp = getSovereign("SGP");
    assert.ok(sgp, "Singapore should be registered");
    assert.equal(sgp.hasSvgPath, false, "Singapore is rendered as microstate radar hub, not SVG path");
    assert.ok(sgp.mapCoordinates, "Singapore should have mapCoordinates defined");
    assert.equal(sgp.mapCoordinates[0], 1577);
    assert.equal(sgp.mapCoordinates[1], 630);

    const hkg = getSovereign("HKG");
    assert.ok(hkg, "Hong Kong should be registered");
    assert.ok(hkg.mapCoordinates, "Hong Kong should have mapCoordinates defined");
    assert.equal(hkg.mapCoordinates[0], 1634);
    assert.equal(hkg.mapCoordinates[1], 511);
  });

  test("filtering by region segments sovereign universe properly", () => {
    const americas = getSovereignsByRegion("Americas");
    const europe = getSovereignsByRegion("Europe");
    const apac = getSovereignsByRegion("Asia-Pacific");

    assert.ok(americas.length > 10, "Americas should have >10 sovereign entities");
    assert.ok(europe.length > 20, "Europe should have >20 sovereign entities");
    assert.ok(apac.length > 15, "Asia-Pacific should have >15 sovereign entities");
  });
});

describe("MacroEngine & SourceResolutionPolicy (Phase 0)", () => {
  test("engine falls back cleanly to committed snapshot baseline when no external providers registered", async () => {
    const engine = new MacroEngine();

    // Query US CPI with 0 external providers
    const cpi = await engine.resolveIndicator("USA", "inflationCPI");
    assert.ok(cpi, "US CPI should fall back cleanly to snapshot baseline");
    assert.ok(typeof cpi.value === "number" && !isNaN(cpi.value));
    assert.ok(cpi.source.includes("Bureau of Labor Statistics") || cpi.source.includes("BEA"));
    assert.equal(cpi.unit, "%");
  });

  test("engine prioritizes preferred provider over fallback when rule matches", async () => {
    const engine = new MacroEngine();

    const mockFred: MacroProvider = {
      metadata: {
        id: "fred",
        name: "FRED Mock Provider",
        priority: 100,
        rateLimitPerMin: 120,
        supportedIndicators: ["sovereign10YYield"],
        supportedCountries: "ALL",
      },
      async fetchIndicator(iso3: string, indicator: MacroIndicatorKey) {
        if (iso3 === "USA" && indicator === "sovereign10YYield") {
          return {
            value: 4.35,
            status: "official_reported",
            unit: "%",
            period: "Today",
            publishedAt: new Date().toISOString(),
            retrievedAt: new Date().toISOString(),
            source: "Federal Reserve Economic Data (FRED)",
            sourceUrl: "https://fred.stlouisfed.org",
            revision: "preliminary",
          };
        }
        return null;
      },
      async fetchCountryProfile() {
        return null;
      },
    };

    engine.registerProvider(mockFred);

    const yield10Y = await engine.resolveIndicator("USA", "sovereign10YYield");
    assert.ok(yield10Y);
    assert.equal(yield10Y.value, 4.35);
    assert.equal(yield10Y.source, "Federal Reserve Economic Data (FRED)");
    assert.equal(yield10Y.status, "official_reported");
  });

  test("engine falls back to next provider if preferred provider returns null", async () => {
    const engine = new MacroEngine();

    const mockFailingPrimary: MacroProvider = {
      metadata: {
        id: "fred",
        name: "Failing FRED Mock",
        priority: 100,
        rateLimitPerMin: 120,
        supportedIndicators: ["inflationCPI"],
        supportedCountries: "ALL",
      },
      async fetchIndicator() {
        return null; // Simulated missing series
      },
      async fetchCountryProfile() {
        return null;
      },
    };

    const mockSecondaryImf: MacroProvider = {
      metadata: {
        id: "imf",
        name: "IMF Mock Provider",
        priority: 70,
        rateLimitPerMin: 60,
        supportedIndicators: ["inflationCPI"],
        supportedCountries: "ALL",
      },
      async fetchIndicator(iso3: string, indicator: MacroIndicatorKey) {
        if (iso3 === "USA" && indicator === "inflationCPI") {
          return {
            value: 2.5,
            status: "official_reported",
            unit: "%",
            period: "Sep 2026",
            publishedAt: new Date().toISOString(),
            retrievedAt: new Date().toISOString(),
            source: "IMF World Economic Outlook (WEO)",
            sourceUrl: "https://www.imf.org",
            revision: "final",
          };
        }
        return null;
      },
      async fetchCountryProfile() {
        return null;
      },
    };

    engine.registerProvider(mockFailingPrimary);
    engine.registerProvider(mockSecondaryImf);

    const cpi = await engine.resolveIndicator("USA", "inflationCPI");
    assert.ok(cpi);
    assert.equal(cpi.value, 2.5);
    assert.equal(cpi.source, "IMF World Economic Outlook (WEO)");
  });

  test("resolveCountryProfile produces complete CountryMacroProfile with 8 indicators", async () => {
    const engine = new MacroEngine();

    const profile = await engine.resolveCountryProfile("USA");
    assert.ok(profile, "Profile for USA should resolve");
    assert.equal(profile.iso3, "USA");
    assert.equal(profile.iso2, "US");
    assert.equal(profile.name, "United States");
    assert.equal(profile.currency, "USD");

    // All 8 core indicators must be present
    assert.ok(profile.gdpNominal && typeof profile.gdpNominal.value === "number");
    assert.ok(profile.gdpGrowthYoY && typeof profile.gdpGrowthYoY.value === "number");
    assert.ok(profile.inflationCPI && typeof profile.inflationCPI.value === "number");
    assert.ok(profile.policyRate && typeof profile.policyRate.value === "number");
    assert.ok(profile.sovereign10YYield && typeof profile.sovereign10YYield.value === "number");
    assert.ok(profile.unemploymentRate && typeof profile.unemploymentRate.value === "number");
    assert.ok(profile.debtToGDP && typeof profile.debtToGDP.value === "number");
    assert.ok(profile.tradeBalance && typeof profile.tradeBalance.value === "number");
  });
});
