import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createJsonPoller } from "../lib/json-poller.ts";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe("JSON polling lifecycle", () => {
  it("does not overlap requests and resumes after a slow response", async () => {
    const pending = deferred<Response>();
    const data: unknown[] = [];
    let calls = 0;
    const poller = createJsonPoller({ url: "/slow", intervalMs: 60_000, hidden: () => false, onData: (value) => data.push(value), onError: assert.fail, fetcher: async () => ++calls === 1 ? pending.promise : Response.json({ price: 43 }) });
    const first = poller.run();
    await poller.run(); await poller.run(true);
    assert.equal(calls, 1);
    pending.resolve(Response.json({ price: 42 }));
    await first;
    await poller.run();
    assert.equal(calls, 2);
    assert.equal(data.length, 2);
    poller.dispose();
  });

  it("aborts on disposal and ignores late results even if a transport ignores abort", async () => {
    const pending = deferred<Response>();
    let signal: AbortSignal | null = null;
    const poller = createJsonPoller({ url: "/old-symbol", intervalMs: 60_000, hidden: () => false, onData: () => assert.fail("Disposed request published data"), onError: assert.fail, fetcher: async (_url, options) => { signal = options?.signal ?? null; return pending.promise; } });
    const work = poller.run();
    poller.dispose();
    assert.equal((signal as AbortSignal | null)?.aborted, true);
    pending.resolve(Response.json({ symbol: "old" }));
    await work;
    await poller.run();
  });

  it("does not let a disposed lifecycle interfere with a replacement", async () => {
    const pending = deferred<Response>();
    const values: unknown[] = [];
    const config = { intervalMs: 60_000, hidden: () => false, onData: (value: unknown) => values.push(value), onError: assert.fail };
    const old = createJsonPoller({ ...config, url: "/old", fetcher: async () => pending.promise });
    const work = old.run(); old.dispose();
    const next = createJsonPoller({ ...config, url: "/new", fetcher: async () => Response.json("new") });
    await next.run();
    pending.resolve(Response.json("old")); await work;
    assert.deepEqual(values, ["new"]);
    next.dispose();
  });

  it("pauses hidden documents and rate-limits visibility catch-up", async () => {
    let hidden = true; let now = 100_000; let calls = 0;
    const poller = createJsonPoller({ url: "/data", intervalMs: 60_000, hidden: () => hidden, now: () => now, onData: () => {}, onError: assert.fail, fetcher: async () => { calls++; return Response.json({}); } });
    await poller.run(); assert.equal(calls, 0);
    hidden = false; await poller.run(true); assert.equal(calls, 1);
    now += 100; await poller.run(true); assert.equal(calls, 1);
    now += 15_000; await poller.run(true); assert.equal(calls, 2);
    poller.dispose();
  });

  it("reports failures and recovers on a subsequent poll", async () => {
    const errors: string[] = []; const data: unknown[] = []; let calls = 0;
    const poller = createJsonPoller({ url: "/data", intervalMs: 60_000, hidden: () => false, onData: (value) => data.push(value), onError: (error) => errors.push(error), fetcher: async () => ++calls === 1 ? new Response(null, { status: 503 }) : Response.json("recovered") });
    await poller.run(); await poller.run();
    assert.deepEqual(errors, ["HTTP 503"]); assert.deepEqual(data, ["recovered"]);
    poller.dispose();
  });
});
