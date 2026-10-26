import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { allPanes, createDeskPreset, createLayoutHistory, layoutHistoryReducer, MAX_LAYOUT_HISTORY, openWorkspacePanel, normalizePanelLayout, panelLayoutReducer, parsePanelLayout, type PanelLayout, type Placement, type WorkspacePanelType } from "../lib/workstation/panel-layout.ts";

function canvas(): PanelLayout {
  const desk = createDeskPreset("chart");
  return { version: 1, columns: [{ ...desk.columns[0], size: 100 }] };
}

function researchDesk(): PanelLayout {
  const desk = canvas();
  let next = place(desk, "stock-heatmap", "right");
  next = place(next, "screener", "tab", next.columns[1].cells[0].id);
  return next;
}

function place(layout: PanelLayout, type: WorkspacePanelType, placement: Placement, target = layout.columns[0].cells[0].id) {
  const pane = allPanes(layout).find((pane) => pane.type === type) ?? { id: `new:${type}`, type };
  return panelLayoutReducer(layout, { type: "place", pane, cellId: target, placement, newCellId: `cell:${type}`, newColumnId: `col:${type}` });
}

function assertValid(layout: PanelLayout) {
  assert.deepEqual(parsePanelLayout(JSON.parse(JSON.stringify(layout))), normalizePanelLayout(layout));
  assert.ok(Math.abs(layout.columns.reduce((sum, col) => sum + col.size, 0) - 100) < .001);
  for (const column of layout.columns) {
    assert.ok(Math.abs(column.cells.reduce((sum, cell) => sum + cell.size, 0) - 100) < .001);
    for (const cell of column.cells) assert.ok(cell.panes.some((pane) => pane.id === cell.active));
  }
}

describe("Customizable workstation panels", () => {
  it("gives the default desk a chart and a single companion cell", () => {
    const desk = createDeskPreset("chart");
    assert.deepEqual(desk.columns[0].cells[0].panes.map((pane) => pane.type), ["chart"]);
    assert.deepEqual(desk.columns[1].cells[0].panes.map((pane) => pane.type), ["watchlist", "news"]);
  });

  it("uses one instance per tool across launcher, catalog and saved tabs", () => {
    let desk = canvas();
    desk = openWorkspacePanel(desk, "news", "launch-news");
    assert.equal(desk.columns.length, 2);
    desk = openWorkspacePanel(desk, "schema", "launch-ai");
    assert.equal(desk.columns.length, 2);
    assert.equal(desk.columns[1].cells[0].panes.length, 2);
    desk = openWorkspacePanel(desk, "news", "ignored-id");
    assert.equal(allPanes(desk).filter((pane) => pane.type === "news").length, 1);
    assert.equal(desk.columns[1].cells[0].active, "launch-news");
    assertValid(desk);
  });


  it("matches the three-column Markets desk reference", () => {
    const desk = createDeskPreset("markets");
    assert.deepEqual(desk.columns.map((column) => column.size), [42, 33, 25]);
    assert.deepEqual(desk.columns.map((column) => column.cells.map((cell) => cell.panes.map((pane) => pane.type))), [
      [["chart"]], [["stock-heatmap", "screener"]], [["watchlist", "news", "schema"]],
    ]);
    assert.deepEqual(desk.columns.map((column) => column.cells[0].active), ["markets:chart", "markets:stock-heatmap", "markets:watchlist"]);
    assert.equal(allPanes(desk).length, 6);
    assertValid(desk);
  });

  it("matches the four-column Crypto desk reference with eight tools and five visible groups", () => {
    const desk = createDeskPreset("crypto");
    assert.deepEqual(desk.columns.map((col) => col.size), [36, 22, 21, 21]);
    assert.deepEqual(desk.columns.map((col) => col.cells.map((cell) => cell.panes.map((pane) => pane.type))), [
      [["chart", "screener", "macro-matrix"]], [["stock-heatmap", "crypto-heatmap"]], [["market"]], [["tape"], ["depth"]],
    ]);
    assert.equal(desk.columns[1].cells[0].active, "crypto:crypto-heatmap");
    assert.equal(allPanes(desk).length, 8);
    assert.deepEqual(desk.columns[3].cells.map((cell) => cell.size), [50, 50]);
    assertValid(desk);
  });

  it("round-trips every built-in desk and gives every cell a valid active panel", () => {
    for (const name of ["chart", "markets", "crypto", "macro"] as const) assertValid(createDeskPreset(name));
  });

  it("replaces the main chart with a heatmap without changing its cell", () => {
    const layout = canvas();
    const replaced = panelLayoutReducer(layout, { type: "replace", paneId: "chart:chart", panelType: "stock-heatmap" });
    assert.equal(replaced.columns[0].cells[0].id, layout.columns[0].cells[0].id);
    assert.equal(allPanes(replaced)[0].type, "stock-heatmap");
    assert.equal(allPanes(layout)[0].type, "chart");
    assertValid(replaced);
  });

  it("supports tabs and all four split directions", () => {
    for (const placement of ["tab", "above", "below", "left", "right"] as const) {
      const next = place(canvas(), "economy", placement);
      assert.equal(allPanes(next).length, 2);
      assert.equal(next.columns.length, placement === "left" || placement === "right" ? 2 : 1);
      if (placement === "tab") assert.equal(next.columns[0].cells[0].active, "new:economy");
      assertValid(next);
    }
  });

  it("moves panels between cells and prunes empty columns", () => {
    let layout = place(canvas(), "stock-heatmap", "right");
    layout = place(layout, "stock-heatmap", "tab", layout.columns[0].cells[0].id);
    assert.equal(layout.columns.length, 1);
    assert.equal(layout.columns[0].cells[0].panes.length, 2);
    assert.equal(layout.columns[0].cells[0].active, "new:stock-heatmap");
    assertValid(layout);
  });

  it("prunes an emptied row when its panel is moved into another row", () => {
    let layout = place(canvas(), "news", "below");
    layout = place(layout, "news", "tab");
    assert.equal(layout.columns[0].cells.length, 1);
    assertValid(layout);
  });

  it("keeps a remaining tab active when the current tab closes", () => {
    const layout = place(canvas(), "news", "tab");
    const next = panelLayoutReducer(layout, { type: "remove", paneId: "new:news" });
    assert.equal(next.columns[0].cells[0].active, "chart:chart");
    assertValid(next);
  });

  it("never closes the last panel or duplicates a singleton", () => {
    const layout = canvas();
    assert.equal(panelLayoutReducer(layout, { type: "remove", paneId: "chart:chart" }), layout);
    const duplicate = panelLayoutReducer(layout, { type: "place", pane: { id: "duplicate", type: "chart" }, cellId: layout.columns[0].cells[0].id, placement: "right", newCellId: "unused-cell", newColumnId: "unused-col" });
    assert.equal(allPanes(duplicate).length, 1);
    assertValid(duplicate);
  });

  it("focuses an existing panel rather than replacing another with a duplicate", () => {
    const layout = researchDesk();
    const next = panelLayoutReducer(layout, { type: "replace", paneId: "chart:chart", panelType: "screener" });
    assert.ok(allPanes(next).some((pane) => pane.type === "chart"));
    assert.equal(next.columns[1].cells[0].active, "new:screener");
    assertValid(next);
  });

  it("normalizes resize percentages and ignores non-finite sizes", () => {
    const layout = researchDesk();
    const next = panelLayoutReducer(layout, { type: "resize-columns", sizes: { [layout.columns[0].id]: 70, [layout.columns[1].id]: 30 } });
    assert.equal(next.columns[0].size, 70);
    assertValid(next);
    const invalid = panelLayoutReducer(next, { type: "resize-columns", sizes: { [next.columns[0].id]: NaN } });
    assert.equal(invalid.columns[0].size, 70);
  });

  it("does not feed equivalent resize measurements back into the panel library", () => {
    const layout = createDeskPreset("crypto");
    const sizes = Object.fromEntries(layout.columns.map((col) => [col.id, col.size + 0.000001]));
    assert.equal(panelLayoutReducer(layout, { type: "resize-columns", sizes }), layout);
    const column = layout.columns[0];
    assert.equal(panelLayoutReducer(layout, { type: "resize-cells", columnId: column.id, sizes: Object.fromEntries(column.cells.map((cell) => [cell.id, cell.size])) }), layout);
  });

  it("ignores measurements from a previous desk's panel registrations", () => {
    const desk = createDeskPreset("crypto");
    assert.equal(panelLayoutReducer(desk, { type: "resize-columns", sizes: { "old:a": 36, "old:b": 22, "old:c": 21, "old:d": 21 } }), desk);
    const column = desk.columns[0];
    assert.equal(panelLayoutReducer(desk, { type: "resize-cells", columnId: column.id, sizes: { [column.cells[0].id]: 50 } }), desk);
    const stale = { [column.cells[0].id]: 50, replaced: 50 };
    assert.equal(panelLayoutReducer(desk, { type: "resize-cells", columnId: column.id, sizes: stale }), desk);
  });

  it("bounds the number of rows and columns", () => {
    let layout = canvas();
    for (const type of ["news", "economy", "stock-heatmap"] as const) layout = place(layout, type, "right");
    assert.equal(place(layout, "crypto-heatmap", "right"), layout);
    let rows = canvas();
    for (const type of ["news", "economy", "stock-heatmap"] as const) rows = place(rows, type, "below");
    assert.equal(place(rows, "crypto-heatmap", "below"), rows);
    assertValid(layout); assertValid(rows);
  });

  it("rejects malformed, unknown, duplicated and excessive imported structures", () => {
    for (const input of [null, {}, { version: 2, columns: [] }, { version: 1, columns: [null] }]) assert.equal(parsePanelLayout(input), null);
    const duplicate = researchDesk(); duplicate.columns[1].id = duplicate.columns[0].id;
    assert.equal(parsePanelLayout(duplicate), null);
    const unknown = canvas(); unknown.columns[0].cells[0].panes[0].type = "untrusted" as WorkspacePanelType;
    assert.equal(parsePanelLayout(unknown), null);
    const oversized = canvas(); oversized.columns[0].cells[0].size = Infinity;
    assert.equal(parsePanelLayout(oversized), null);
    const duplicateType = canvas(); duplicateType.columns[0].cells[0].panes.push({ id: "duplicate-type", type: "chart" });
    assert.equal(parsePanelLayout(duplicateType), null);
  });

  it("repairs a missing active tab and discards unknown imported fields", () => {
    const layout = canvas(); layout.columns[0].cells[0].active = "missing";
    const imported = parsePanelLayout({ ...layout, untrusted: "discard" });
    assert.equal(imported?.columns[0].cells[0].active, "chart:chart");
    assert.equal("untrusted" in imported!, false);
  });
});

describe("Workspace editing and recovery", () => {
  it("reorders tabs without losing the active panel or accepting out-of-bounds moves", () => {
    const original = createDeskPreset("chart");
    const next = panelLayoutReducer(original, { type: "reorder", paneId: "chart:news", direction: -1 });
    assert.deepEqual(next.columns[1].cells[0].panes.map((pane) => pane.type), ["news", "watchlist"]);
    assert.equal(next.columns[1].cells[0].active, "chart:watchlist");
    assert.equal(panelLayoutReducer(next, { type: "reorder", paneId: "chart:news", direction: -1 }), next);
    assertValid(next); assertValid(original);
  });

  it("balances all groups and returns the original object when already balanced", () => {
    const next = panelLayoutReducer(createDeskPreset("crypto"), { type: "balance" });
    assert.deepEqual(next.columns.map((col) => col.size), [25, 25, 25, 25]);
    assert.deepEqual(next.columns[3].cells.map((cell) => cell.size), [50, 50]);
    assert.equal(panelLayoutReducer(next, { type: "balance" }), next);
    assertValid(next);
  });

  it("supports multiple undo and redo steps, including replacing the whole desk", () => {
    const start = createDeskPreset("chart");
    let history = createLayoutHistory(start);
    history = layoutHistoryReducer(history, { type: "edit", action: { type: "replace", paneId: "chart:chart", panelType: "economy" } });
    const second = history.present;
    history = layoutHistoryReducer(history, { type: "replace", layout: createDeskPreset("crypto") });
    const third = history.present;
    history = layoutHistoryReducer(history, { type: "undo" }); assert.equal(history.present, second);
    history = layoutHistoryReducer(history, { type: "undo" }); assert.equal(history.present, start);
    history = layoutHistoryReducer(history, { type: "redo" }); assert.equal(history.present, second);
    history = layoutHistoryReducer(history, { type: "redo" }); assert.equal(history.present, third);
  });

  it("keeps history bounded and discards redo only for new edits", () => {
    let history = createLayoutHistory(createDeskPreset("chart"));
    for (let i = 0; i < 50; i++) history = layoutHistoryReducer(history, { type: "replace", layout: createDeskPreset(i % 2 ? "crypto" : "macro") });
    assert.equal(history.past.length, MAX_LAYOUT_HISTORY);
    history = layoutHistoryReducer(history, { type: "undo" });
    history = layoutHistoryReducer(history, { type: "sync", action: { type: "activate", paneId: "macro:macro-matrix" } });
    assert.equal(history.future.length, 1);
    history = layoutHistoryReducer(history, { type: "edit", action: { type: "balance" } });
    assert.equal(history.future.length, 0);
  });

  it("records one resize checkpoint and preserves redo through constraint measurements", () => {
    const start = createDeskPreset("chart");
    let history = createLayoutHistory(start);
    history = layoutHistoryReducer(history, { type: "checkpoint" });
    history = layoutHistoryReducer(history, { type: "sync", action: { type: "resize-columns", sizes: { [start.columns[0].id]: 60, [start.columns[1].id]: 40 } } });
    history = layoutHistoryReducer(history, { type: "undo" });
    assert.equal(history.present, start);
    history = layoutHistoryReducer(history, { type: "sync", action: { type: "resize-columns", sizes: { [start.columns[0].id]: 71.9, [start.columns[1].id]: 28.1 } } });
    assert.equal(history.future.length, 1);
    history = layoutHistoryReducer(history, { type: "redo" });
    assert.equal(history.present.columns[0].size, 60);
  });

  it("ignores no-op edits and resize gestures without movement", () => {
    let history = createLayoutHistory(canvas());
    assert.equal(layoutHistoryReducer(history, { type: "edit", action: { type: "remove", paneId: "chart:chart" } }), history);
    assert.equal(layoutHistoryReducer(history, { type: "sync", action: { type: "activate", paneId: "chart:chart" } }), history);
    history = layoutHistoryReducer(history, { type: "checkpoint" });
    assert.equal(layoutHistoryReducer(history, { type: "undo" }), history);
    history = layoutHistoryReducer(history, { type: "restore", layout: createDeskPreset("macro") });
    assert.equal(history.past.length, 0); assert.equal(history.future.length, 0);
  });
});
