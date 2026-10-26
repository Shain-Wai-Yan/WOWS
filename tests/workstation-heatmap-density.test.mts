import assert from "node:assert/strict";
import { test } from "node:test";
import { heatmapDensity } from "../lib/workstation/heatmap-density.ts";

test("small treemaps prioritize legible assets over sector subdivisions", () => {
  assert.deepEqual(heatmapDensity(320, 180, 100, true), { grouped: false, count: 25, compact: true });
  assert.equal(heatmapDensity(900, 170, 200, true).grouped, false, "short panels also flatten even on wide monitors");
});

test("expanding restores the selected universe and grouping", () => {
  assert.deepEqual(heatmapDensity(900, 600, 200, true), { grouped: true, count: 200, compact: false });
  assert.equal(heatmapDensity(900, 600, 50, false).count, 50);
  assert.equal(heatmapDensity(900, 600, 50, false).grouped, false);
});

test("density never adds assets beyond the available or selected universe", () => {
  for (const count of [0, 3, 25, 50, 100, 214]) {
    assert.ok(heatmapDensity(220, 120, count, true).count <= count);
  }
});
