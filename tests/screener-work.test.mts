import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeScreenerInChunks, screenerSymbolsKey, yieldScreenerWork } from "../lib/markets/screener-work.ts";

describe("Screener work scheduling", () => {
  it("treats new array references, reordering, duplicates and casing as the same universe", () => {
    assert.equal(screenerSymbolsKey(["aapl", " MSFT ", "AAPL"]), screenerSymbolsKey(["MSFT", "AAPL"]));
    assert.notEqual(screenerSymbolsKey(["AAPL"]), screenerSymbolsKey(["AAPL", "NVDA"]));
    assert.equal(screenerSymbolsKey([]), "");
  });
  it("allows another browser task to run before processing the full universe", async () => {
    const events: (number | string)[] = [];
    const work = normalizeScreenerInChunks(Array.from({ length: 24 }, (_, index) => index), (index) => { events.push(index); return index * 2; });
    setTimeout(() => events.push("input"), 0);
    const result = await work;
    assert.equal(result.length, 24);
    assert.ok(events.indexOf("input") < events.indexOf(23));
    assert.deepEqual(result, Array.from({ length: 24 }, (_, index) => index * 2));
  });
  it("stops processing immediately after cancellation", async () => {
    const controller = new AbortController(); const visited: number[] = [];
    await assert.rejects(normalizeScreenerInChunks([0, 1, 2, 3, 4, 5], (value) => {
      visited.push(value); if (value === 2) controller.abort(); return value;
    }, controller.signal), { name: "AbortError" });
    assert.deepEqual(visited, [0, 1, 2]);
  });
  it("cancels a pending yield without running another batch", async () => {
    const controller = new AbortController();
    const work = yieldScreenerWork(controller.signal); controller.abort();
    await assert.rejects(work, { name: "AbortError" });
  });
});
