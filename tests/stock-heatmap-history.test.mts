import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStockHeatmapHistory } from '../lib/markets/stock-heatmap-history.ts';

const originalFetch = globalThis.fetch;
const nowMs = Date.UTC(2026, 9, 25, 12);
const times = Array.from({ length: 70 }, (_, index) => nowMs / 1000 - (71 - index) * 86400)
  .filter((time) => ![0, 6].includes(new Date(time * 1000).getUTCDay())).slice(-45);
const closes = times.map((_, index) => 100 + index);
const series = { s: 'ok', t: times, o: closes, h: closes, l: closes, c: closes, v: closes };
afterEach(() => { globalThis.fetch = originalFetch; });

test('uses warm bars immediately, calculates real 1M returns and avoids provider requests', async () => {
  const calls: string[] = []; const results: number[] = [];
  globalThis.fetch = (async (input: string) => {
    calls.push(input);
    return Response.json({ series: { WARM: series } });
  }) as typeof fetch;
  await loadStockHeatmapHistory(['WARM'], { signal: new AbortController().signal, nowMs, onResult: (_, row) => results.push(row.perf1M!) });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes('screener-history'));
  assert.equal(results.length, 1);
  assert.equal(results[0], Number((((144 - 123) / 123) * 100).toFixed(2)));
});

test('missing warm history falls back with four workers and publishes without waiting for a slow symbol', async () => {
  let active = 0; let peak = 0; let release!: () => void;
  const published: string[] = []; const live: string[] = [];
  globalThis.fetch = (async (input: string) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname.endsWith('screener-history')) return Response.json({ series: {} });
    const symbol = url.searchParams.get('symbol')!;
    live.push(symbol); active++; peak = Math.max(peak, active);
    if (symbol === 'SLOW') await new Promise<void>((resolve) => { release = resolve; });
    else await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return Response.json(series);
  }) as typeof fetch;
  const pending = loadStockHeatmapHistory(['SLOW', 'FAST1', 'FAST2', 'FAST3', 'FAST4', 'FAST5'], {
    signal: new AbortController().signal, nowMs, onResult: (symbol) => published.push(symbol),
  });
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.ok(published.includes('FAST5'), 'fast symbols must advance while the slow request remains open');
  assert.ok(!published.includes('SLOW'));
  release(); await pending;
  assert.ok(peak <= 4); assert.equal(live.length, 6); assert.equal(published.length, 6);
});

test('failed providers finish at the overall deadline instead of loading forever', async () => {
  let published = 0; let aborted = 0;
  globalThis.fetch = ((input: string, init?: RequestInit) => {
    if (input.includes('screener-history')) return Promise.resolve(Response.json({ series: {} }));
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => { aborted++; reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
    });
  }) as typeof fetch;
  await loadStockHeatmapHistory(['DEAD1', 'DEAD2', 'DEAD3', 'DEAD4', 'DEAD5'], {
    signal: new AbortController().signal, nowMs, budgetMs: 40, onResult: () => published++,
  });
  assert.equal(published, 0); assert.equal(aborted, 4);
});

test('already hidden panels do not start history work', async () => {
  let calls = 0;
  globalThis.fetch = (async () => { calls++; return Response.json({}); }) as typeof fetch;
  const controller = new AbortController(); controller.abort();
  await loadStockHeatmapHistory(['HIDDEN'], { signal: controller.signal, onResult: () => assert.fail('late result') });
  assert.equal(calls, 0);
});
