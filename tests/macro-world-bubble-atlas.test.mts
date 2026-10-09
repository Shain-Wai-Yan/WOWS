import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { COUNTRY_CENTROIDS, getCountryCentroid } from "../lib/markets/country-centroids.ts";
import { SOVEREIGN_REGISTRY } from "../lib/macro/registry/sovereigns.ts";
import { WORLD_MAP_WIDTH, WORLD_MAP_HEIGHT } from "../lib/markets/world-map.ts";

describe("Macro World Bubble Atlas & Centroids Validation", () => {
  test("all 177 sovereign entities in SOVEREIGN_REGISTRY have valid projected centroids", () => {
    let mappedCount = 0;
    const missing: string[] = [];

    for (const sovereign of SOVEREIGN_REGISTRY) {
      const centroid = getCountryCentroid(sovereign.iso3);
      if (centroid) {
        mappedCount++;
        // Centroid coordinates must be within 2000x986 Miller projection viewport
        assert.ok(
          centroid.x >= 0 && centroid.x <= WORLD_MAP_WIDTH,
          `${sovereign.iso3} centroid.x (${centroid.x}) out of bounds [0, ${WORLD_MAP_WIDTH}]`
        );
        assert.ok(
          centroid.y >= 0 && centroid.y <= WORLD_MAP_HEIGHT,
          `${sovereign.iso3} centroid.y (${centroid.y}) out of bounds [0, ${WORLD_MAP_HEIGHT}]`
        );
      } else {
        missing.push(sovereign.iso3);
      }
    }

    assert.equal(missing.length, 0, `Missing centroids for: ${missing.join(", ")}`);
    assert.equal(mappedCount, SOVEREIGN_REGISTRY.length);
  });

  test("anchors for major financial hubs and microstates are precisely positioned", () => {
    const usa = getCountryCentroid("USA");
    assert.ok(usa);
    assert.equal(usa.x, 490); // US Lower 48 centroid
    assert.equal(usa.y, 412);

    const chn = getCountryCentroid("CHN");
    assert.ok(chn);
    assert.ok(chn.x > 1500 && chn.x < 1700);

    const sgp = getCountryCentroid("SGP");
    assert.ok(sgp);
    assert.equal(sgp.x, 1577);
    assert.equal(sgp.y, 630);

    const hkg = getCountryCentroid("HKG");
    assert.ok(hkg);
    assert.equal(hkg.x, 1634);
    assert.equal(hkg.y, 511);
  });

  test("total registered centroids cover all global economies", () => {
    const totalCentroids = Object.keys(COUNTRY_CENTROIDS).length;
    assert.ok(totalCentroids >= 177, `Expected at least 177 centroids, found ${totalCentroids}`);
  });

  test("adaptive bubble radius expands for Top 15 and dampens when all 177 data points are big", async () => {
    const { calculateAdaptiveRadius } = await import(
      "../lib/macro/bubble-scaling.ts"
    );

    // 1. Top 15 scope: Big data (USA GDP = $28.7T) expands to prominent size
    const rUsaTop15 = calculateAdaptiveRadius(
      28.78,
      "gdpNominal",
      28.78,
      0.5,
      4.2,
      15,
      "balanced"
    );
    assert.ok(
      rUsaTop15 >= 35.0,
      `Expected USA GDP bubble to be prominent (>= 35px) in Top 15, got ${rUsaTop15}`
    );

    // 2. All 177 scope with GDP: USA stays clearly distinguishable from long tail
    const rUsaAll177 = calculateAdaptiveRadius(
      28.78,
      "gdpNominal",
      28.78,
      0.01,
      0.65,
      177,
      "balanced"
    );
    const rSmallAll177 = calculateAdaptiveRadius(
      0.05,
      "gdpNominal",
      28.78,
      0.01,
      0.65,
      177,
      "balanced"
    );
    assert.ok(
      rUsaAll177 > 20.0,
      `Expected USA GDP bubble to remain distinguishable (> 20px) in 177 view, got ${rUsaAll177}`
    );
    assert.ok(
      rSmallAll177 <= 6.0,
      `Expected small nation to be a compact dot (<= 6.0px) in 177 view, got ${rSmallAll177}`
    );
    assert.ok(
      rUsaAll177 / rSmallAll177 > 4.5,
      "Expected strong proportional ratio between USA superpower and micro-sovereign"
    );

    // 3. All 177 scope with Growth YoY:
    // Balanced: Leaders are clearly visible (~24px), average countries are crisp (~13px)
    const rGrowthLeaderBalanced = calculateAdaptiveRadius(
      7.4,
      "gdpGrowthYoY",
      7.4,
      -1.5,
      3.5,
      177,
      "balanced"
    );
    const rGrowthAvgBalanced = calculateAdaptiveRadius(
      3.2,
      "gdpGrowthYoY",
      7.4,
      -1.5,
      3.5,
      177,
      "balanced"
    );
    assert.ok(
      rGrowthLeaderBalanced >= 20.0 && rGrowthLeaderBalanced <= 26.0,
      `Expected balanced growth leader to be between 20-26px, got ${rGrowthLeaderBalanced}`
    );
    assert.ok(
      rGrowthAvgBalanced >= 10.0 && rGrowthAvgBalanced <= 15.0,
      `Expected balanced avg growth country to be between 10-15px, got ${rGrowthAvgBalanced}`
    );

    // 4. Large (prominent) density with 177 sovereigns:
    // User requested that on Large density with 170+ sovereigns, bubbles are noticeably bigger!
    const rGrowthLeaderLarge = calculateAdaptiveRadius(
      7.4,
      "gdpGrowthYoY",
      7.4,
      -1.5,
      3.5,
      177,
      "prominent"
    );
    const rGrowthAvgLarge = calculateAdaptiveRadius(
      3.2,
      "gdpGrowthYoY",
      7.4,
      -1.5,
      3.5,
      177,
      "prominent"
    );
    assert.ok(
      rGrowthLeaderLarge >= 28.0,
      `Expected Large density growth leader to be prominent (>= 28px), got ${rGrowthLeaderLarge}`
    );
    assert.ok(
      rGrowthAvgLarge >= 15.0,
      `Expected Large density avg growth country to be well-proportioned (>= 15px), got ${rGrowthAvgLarge}`
    );

    // 5. Same Growth YoY data in Top 15:
    const rGrowthLeaderTop15 = calculateAdaptiveRadius(
      7.4,
      "gdpGrowthYoY",
      7.4,
      -1.5,
      4.5,
      15,
      "balanced"
    );
    assert.ok(
      rGrowthLeaderTop15 > rGrowthLeaderBalanced,
      `Expected Top 15 growth leader to be larger than All 177 balanced view`
    );
  });
});
