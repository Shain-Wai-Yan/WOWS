import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  clampDockSize,
  cloneDefaultWorkstationDockLayout,
  moveDockPanel,
  parseWorkstationDockLayout,
} from "../lib/workstation/dock-layout.ts";

describe("Workstation dock layout", () => {
  it("moves the tools rail only between the left and right edges", () => {
    const layout = cloneDefaultWorkstationDockLayout();
    const moved = moveDockPanel(layout, "tools", "left");

    assert.equal(moved.positions.tools, "left");
    assert.equal(moved.positions.tape, "bottom");
    assert.equal(layout.positions.tools, "right", "the previous state remains immutable");
  });

  it("moves the live tape to every workstation edge", () => {
    const layout = cloneDefaultWorkstationDockLayout();

    for (const position of ["top", "bottom", "left", "right"] as const) {
      const moved = moveDockPanel(layout, "tape", position);
      assert.deepEqual(moved.positions, { tape: position, tools: "right" });
    }
  });

  it("rejects vertical targets for workstation tools at runtime", () => {
    const layout = cloneDefaultWorkstationDockLayout();
    const moved = moveDockPanel(layout, "tools", "top" as never);

    assert.equal(moved, layout);
  });

  it("rejects old or invalid persisted layouts", () => {
    const oldVersion = parseWorkstationDockLayout({
      version: 1,
      positions: { tape: "left", tools: "top" },
      sizes: { tape: 40, tools: 40 },
    });
    const invalidEdges = parseWorkstationDockLayout({
      version: 2,
      positions: { tape: "center", tools: "bottom" },
      sizes: { tape: 40, tools: 40 },
    });

    assert.deepEqual(oldVersion.positions, { tape: "bottom", tools: "right" });
    assert.deepEqual(invalidEdges.positions, { tape: "bottom", tools: "right" });
  });

  it("keeps valid positions while repairing unsafe split percentages", () => {
    const parsed = parseWorkstationDockLayout({
      version: 2,
      positions: { tape: "top", tools: "left" },
      sizes: { tape: 99, tools: -1 },
    });

    assert.deepEqual(parsed.positions, { tape: "top", tools: "left" });
    assert.deepEqual(parsed.sizes, { tape: 65, tools: 18 });
  });

  it("clamps split sizes without allowing a panel to consume the workspace", () => {
    assert.equal(clampDockSize("tools", 10), 18);
    assert.equal(clampDockSize("tools", 90), 45);
    assert.equal(clampDockSize("tape", 10), 20);
    assert.equal(clampDockSize("tape", 90), 65);
  });
});
