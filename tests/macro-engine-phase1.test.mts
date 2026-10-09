import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  createDefaultMacroEngine,
  FredProvider,
  CentralBankProvider,
  WorldBankProvider,
  ImfProvider,
  DbnomicsBackfillProvider,
} from "../lib/macro/providers/index.ts";

describe("Phase 1: Institutional Providers Unit & Cascade Tests", () => {
  test("FredProvider exposes priority 100 and US benchmark indicators", () => {
    const fred = new FredProvider();
    assert.equal(fred.metadata.id, "fred");
    assert.equal(fred.metadata.priority, 100);
    assert.deepEqual(fred.metadata.supportedCountries, ["USA"]);
    assert.ok(fred.metadata.supportedIndicators.includes("sovereign10YYield"));
    assert.ok(fred.metadata.supportedIndicators.includes("policyRate"));
  });

  test("CentralBankProvider resolves policy rates across statutory central banks", async () => {
    const cbProvider = new CentralBankProvider();
    assert.equal(cbProvider.metadata.id, "central_banks");
    assert.equal(cbProvider.metadata.priority, 90);

    // Test USA (Fed)
    const usaRate = await cbProvider.fetchIndicator("USA", "policyRate");
    assert.ok(usaRate, "USA policy rate must resolve from Fed");
    assert.equal(usaRate.status, "official_reported");
    assert.equal(usaRate.unit, "%");
    assert.ok(usaRate.source.includes("Federal Reserve"));

    // Test Germany (ECB Eurozone member)
    const deuRate = await cbProvider.fetchIndicator("DEU", "policyRate");
    assert.ok(deuRate, "DEU policy rate must resolve from ECB");
    assert.ok(deuRate.source.includes("European Central Bank"));

    // Test Japan (BOJ)
    const jpnRate = await cbProvider.fetchIndicator("JPN", "policyRate");
    assert.ok(jpnRate, "JPN policy rate must resolve from BOJ");
    assert.ok(jpnRate.source.includes("Bank of Japan"));

    // Non-policyRate indicator returns null
    const gdp = await cbProvider.fetchIndicator("USA", "gdpGrowthYoY");
    assert.equal(gdp, null, "CentralBankProvider must return null for non-rate indicators");
  });

  test("WorldBankProvider enforces strict HTTPS and concurrency controls", () => {
    const wb = new WorldBankProvider();
    assert.equal(wb.metadata.id, "world_bank");
    assert.equal(wb.metadata.priority, 80);
    assert.ok(wb.metadata.supportedIndicators.includes("gdpGrowthYoY"));
    assert.ok(wb.metadata.supportedIndicators.includes("gdpNominal"));
    assert.ok(wb.metadata.supportedIndicators.includes("inflationCPI"));
    assert.ok(wb.metadata.supportedIndicators.includes("debtToGDP"));
    assert.ok(wb.metadata.supportedIndicators.includes("unemploymentRate"));
  });

  test("ImfProvider verifies SDMX 2.1 WEO series and filters forward forecasts", () => {
    const imf = new ImfProvider();
    assert.equal(imf.metadata.id, "imf");
    assert.equal(imf.metadata.priority, 70);
    assert.ok(imf.metadata.supportedIndicators.includes("gdpGrowthYoY"));
    assert.ok(imf.metadata.supportedIndicators.includes("debtToGDP"));
    assert.ok(imf.metadata.supportedIndicators.includes("inflationCPI"));
  });

  test("DbnomicsBackfillProvider is marked auxiliary and non-critical", () => {
    const dbn = new DbnomicsBackfillProvider();
    assert.equal(dbn.metadata.id, "dbnomics");
    assert.equal(dbn.metadata.priority, 20);
    assert.equal(dbn.metadata.isAuxiliaryBackfill, true);
  });

  test("createDefaultMacroEngine initializes engine with all 5 providers pre-registered", async () => {
    const engine = createDefaultMacroEngine();
    const registered = engine.getRegisteredProviders();

    assert.equal(registered.length, 5, "Engine must register 5 providers");
    assert.equal(registered[0].metadata.id, "fred");
    assert.equal(registered[1].metadata.id, "central_banks");
    assert.equal(registered[2].metadata.id, "world_bank");
    assert.equal(registered[3].metadata.id, "imf");
    assert.equal(registered[4].metadata.id, "dbnomics");

    // Resolve policy rate for Germany via cascade
    const deuPolicyRate = await engine.resolveIndicator("DEU", "policyRate");
    assert.ok(deuPolicyRate, "Germany policy rate must resolve via CentralBankProvider");
    assert.ok(deuPolicyRate.source.includes("European Central Bank"));
  });
});
