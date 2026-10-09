import test from "node:test";
import assert from "node:assert/strict";
import {
  generateGlobalMacroCalendar,
  GLOBAL_MACRO_CALENDAR_BASELINE,
  G10_ISO3_CODES,
} from "../lib/macro/calendar-engine.ts";
import { CENTRAL_BANK_METADATA_REGISTRY } from "../lib/macro/registry/central-banks.ts";
import { WORLD_INDICATORS_SNAPSHOT } from "../lib/macro/snapshots/world-indicators.ts";

test("Global Macro Calendar Engine: Comprehensive Sovereign and Central Bank Coverage", () => {
  const events = generateGlobalMacroCalendar(
    WORLD_INDICATORS_SNAPSHOT,
    CENTRAL_BANK_METADATA_REGISTRY
  );

  // 1. Should have rich global volume (70+ events across the world)
  assert.ok(
    events.length >= 70,
    `Expected at least 70 macro calendar events, got ${events.length}`
  );

  // 2. All 39 statutory central banks must have meeting events scheduled
  const cbEventIds = events
    .filter((e) => e.category === "monetary")
    .map((e) => e.id);

  for (const cb of CENTRAL_BANK_METADATA_REGISTRY) {
    const hasEvent = cbEventIds.some((id) => id.startsWith(`${cb.id}_decision_`));
    assert.ok(
      hasEvent,
      `Expected statutory meeting scheduled for central bank ${cb.name} (${cb.id})`
    );
  }

  // 3. Spans all 5 economic regions
  const regions = new Set(events.map((e) => e.region));
  assert.ok(regions.has("Americas"), "Must cover Americas");
  assert.ok(regions.has("Europe"), "Must cover Europe");
  assert.ok(regions.has("Asia-Pacific"), "Must cover Asia-Pacific");
  assert.ok(regions.has("Middle East"), "Must cover Middle East");
  assert.ok(regions.has("Africa"), "Must cover Africa");

  // 4. Covers key macroeconomic categories
  const categories = new Set(events.map((e) => e.category));
  assert.ok(categories.has("monetary"), "Must cover central bank monetary decisions");
  assert.ok(categories.has("inflation"), "Must cover inflation / CPI");
  assert.ok(categories.has("gdp"), "Must cover GDP");
  assert.ok(categories.has("labor"), "Must cover labor / employment");
  assert.ok(categories.has("trade"), "Must cover trade");
  assert.ok(categories.has("activity"), "Must cover PMI activity");

  // 5. Covers both G10 and global emerging sovereign nations
  const uniqueCountries = new Set(events.map((e) => e.country));
  assert.ok(
    uniqueCountries.size >= 35,
    `Expected events across at least 35 unique countries, got ${uniqueCountries.size}`
  );

  // Check specific emerging markets
  assert.ok(uniqueCountries.has("Brazil"), "Must include Brazil");
  assert.ok(uniqueCountries.has("India"), "Must include India");
  assert.ok(uniqueCountries.has("South Africa"), "Must include South Africa");
  assert.ok(uniqueCountries.has("Saudi Arabia"), "Must include Saudi Arabia");
  assert.ok(uniqueCountries.has("Mexico"), "Must include Mexico");
  assert.ok(uniqueCountries.has("Indonesia"), "Must include Indonesia");

  // 6. Chronological ordering ascending
  for (let i = 1; i < events.length; i++) {
    const prevTime = new Date(events[i - 1].date).getTime();
    const currTime = new Date(events[i].date).getTime();
    assert.ok(
      currTime >= prevTime,
      `Events must be sorted ascending by date: ${events[i - 1].date} <= ${events[i].date}`
    );
  }

  // 7. Every event must have valid required fields
  for (const ev of events) {
    assert.ok(ev.id, "Event must have id");
    assert.ok(ev.country, "Event must have country name");
    assert.ok(ev.flag, "Event must have emoji flag");
    assert.ok(ev.event, "Event must have event title");
    assert.ok(ev.date, "Event must have valid ISO date string");
    assert.ok(["high", "medium", "low"].includes(ev.impact), "Valid impact");
    assert.ok(ev.source, "Event must attribute official source");
  }
});

test("Global Macro Calendar Engine: Baseline Fail-Open Consistency", () => {
  assert.ok(
    GLOBAL_MACRO_CALENDAR_BASELINE.length >= 70,
    "Baseline must be pre-computed with 70+ events"
  );

  // Check G10 codes mapping
  assert.ok(G10_ISO3_CODES.has("USA"), "G10 has USA");
  assert.ok(G10_ISO3_CODES.has("DEU"), "G10 has DEU");
  assert.ok(G10_ISO3_CODES.has("JPN"), "G10 has JPN");
  assert.ok(G10_ISO3_CODES.has("GBR"), "G10 has GBR");
  assert.ok(!G10_ISO3_CODES.has("BRA"), "G10 does not have BRA (Brazil is Emerging)");
});
