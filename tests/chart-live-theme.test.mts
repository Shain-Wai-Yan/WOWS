import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createLiveChartTheme } from "../lib/chart/live-theme.ts";
import { chartingLibraryOverrides } from "../lib/widget-theme.ts";

describe("Live chart theme updates", () => {
  it("changes appearance in place without creating a chart undo step", async () => {
    const calls: unknown[] = [];
    const widget = { changeTheme: async (...args: unknown[]) => { calls.push(args); }, applyOverrides: (value: unknown) => { calls.push(value); } };
    const controller = createLiveChartTheme(widget, "dark", assert.fail);
    await controller.setTheme("light");
    assert.deepEqual(calls, [["light", { disableUndo: true }], chartingLibraryOverrides("light")]);
    await controller.setTheme("light"); assert.equal(calls.length, 2);
  });

  it("serializes in-flight updates and skips obsolete queued choices", async () => {
    let release!: () => void;
    const wait = new Promise<void>((resolve) => { release = resolve; });
    const calls: string[] = [];
    const overrides: unknown[] = [];
    const controller = createLiveChartTheme({ changeTheme: async (theme) => { calls.push(theme); if (calls.length === 1) await wait; }, applyOverrides: (value) => { overrides.push(value); } }, "dark", assert.fail);
    const first = controller.setTheme("light");
    await Promise.resolve();
    void controller.setTheme("dark"); void controller.setTheme("light");
    const final = controller.setTheme("dark");
    assert.deepEqual(calls, ["light"]);
    release(); await first; await final;
    assert.deepEqual(calls, ["light", "dark"]);
    assert.deepEqual(overrides, [chartingLibraryOverrides("dark")]);
  });

  it("does not apply stale overrides or start queued work after disposal", async () => {
    let release!: () => void;
    const wait = new Promise<void>((resolve) => { release = resolve; });
    const calls: string[] = [];
    const controller = createLiveChartTheme({ changeTheme: async (theme) => { calls.push(theme); await wait; }, applyOverrides: () => assert.fail("Disposed widget received overrides") }, "dark", assert.fail);
    void controller.setTheme("light"); await Promise.resolve();
    const final = controller.setTheme("dark"); controller.dispose(); release(); await final;
    assert.deepEqual(calls, ["light"]);
  });

  it("reports failures and lets the next choice retry without rebuilding", async () => {
    const errors: unknown[] = []; let calls = 0;
    const controller = createLiveChartTheme({ changeTheme: async () => { if (++calls === 1) throw new Error("theme unavailable"); }, applyOverrides: () => {} }, "dark", (error) => errors.push(error));
    await controller.setTheme("light"); await controller.setTheme("light");
    assert.equal(errors.length, 1); assert.equal(calls, 2);
  });
});
