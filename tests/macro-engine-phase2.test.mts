import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  getR2Client,
  getLatestReleasePointer,
  getR2Json,
} from "../lib/macro/storage/r2.ts";
import {
  getHotTop50Profiles,
  getHotGlobalPulse,
  getHotReleasePointer,
} from "../lib/macro/storage/redis.ts";
import {
  getMacroProfilesData,
  getSovereignDossier,
  getWorldEconomyDashboardData,
} from "../lib/macro/service.ts";

describe("Phase 2: Tiered Storage & Resilient Service Layer Tests", () => {
  test("Cloudflare R2 client fails open gracefully when credentials are not configured", () => {
    // When environment variables are missing, getR2Client returns null without throwing
    const r2 = getR2Client();
    if (!process.env.MACRO_R2_BUCKET && !process.env.BACKUP_R2_BUCKET) {
      assert.equal(r2, null, "getR2Client must return null when credentials are unset");
    }
  });

  test("R2 JSON readers return null cleanly when bucket is unreachable", async () => {
    const pointer = await getLatestReleasePointer();
    // In local dev without live R2, pointer returns null cleanly
    assert.ok(pointer === null || typeof pointer === "object");

    const missingObj = await getR2Json("non_existent_key_123.json");
    assert.equal(missingObj, null, "Reading missing R2 object must return null without throwing");
  });

  test("Upstash Redis hot tier fails open cleanly without crashing", async () => {
    const hotProfiles = await getHotTop50Profiles();
    assert.ok(hotProfiles === null || Array.isArray(hotProfiles));

    const hotPulse = await getHotGlobalPulse();
    assert.ok(hotPulse === null || typeof hotPulse === "object");

    const hotPointer = await getHotReleasePointer();
    assert.ok(hotPointer === null || typeof hotPointer === "object");
  });

  test("getMacroProfilesData provides instantaneous snapshot fallback under zero-upstream conditions", async () => {
    const start = performance.now();
    const profiles = await getMacroProfilesData();
    const elapsed = performance.now() - start;

    assert.ok(Array.isArray(profiles), "Profiles must be an array");
    assert.ok(profiles.length >= 50, `Expected at least 50 profiles, got ${profiles.length}`);
    assert.ok(elapsed < 100, `Expected local execution < 100ms, took ${elapsed}ms`);

    const usa = profiles.find((p) => p.iso3 === "USA");
    assert.ok(usa, "USA must be present in returned profiles");
    assert.ok(usa.inflationCPI && typeof usa.inflationCPI.value === "number");
    assert.ok(usa.sovereign10YYield && typeof usa.sovereign10YYield.value === "number");
    assert.ok(usa.policyRate && typeof usa.policyRate.value === "number");
  });

  test("getSovereignDossier resolves country deep-dive without external network blocks", async () => {
    const usaDossier = await getSovereignDossier("USA");
    assert.ok(usaDossier, "USA dossier must resolve");
    assert.equal(usaDossier.name, "United States");

    const jpnDossier = await getSovereignDossier("JPN");
    assert.ok(jpnDossier, "Japan dossier must resolve");
    assert.equal(jpnDossier.name, "Japan");

    // Case-insensitivity test
    const deuDossier = await getSovereignDossier("deu");
    assert.ok(deuDossier, "Germany dossier must resolve case-insensitively");
    assert.equal(deuDossier.iso3, "DEU");
  });

  test("getWorldEconomyDashboardData loads complete workstation state in parallel", async () => {
    const start = performance.now();
    const data = await getWorldEconomyDashboardData();
    const elapsed = performance.now() - start;

    assert.ok(data.profiles.length > 0, "Profiles must be loaded");
    assert.ok(data.centralBanks.length > 0, "Central banks must be loaded");
    assert.ok(data.pulse, "Global pulse must be computed");
    assert.ok(data.differentials.length > 0, "Rate differentials must be present");
    assert.ok(data.transmissions.length > 0, "Transmission chains must be present");
    assert.ok(data.calendar.length > 0, "Economic calendar must be loaded");
    assert.ok(data.sovereignBonds.length > 0, "Sovereign bonds must be computed");
    assert.ok(data.commodityFlows.length > 0, "Commodity flows must be present");

    assert.ok(elapsed < 200, `Expected parallel loading < 200ms, took ${elapsed}ms`);
  });
});
