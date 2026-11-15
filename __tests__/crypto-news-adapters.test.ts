import { afterEach, expect, it, vi } from 'vitest';
import { fetchFinnhubCryptoNews } from '../lib/market-engine/crypto-news/adapters/finnhub-adapter.ts';
import { fetchPublisherFeeds } from '../lib/market-engine/crypto-news/adapters/publisher-feed-adapter.ts';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('bounds Finnhub items per category and ignores malformed provider items', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([
    null, { headline: 123, url: 'https://test/' },
    ...Array.from({ length: 200 }, (_, i) => ({ headline: `Bitcoin report ${i}`, url: `https://test/${i}`, source: 123, summary: {}, related: [] })),
  ])));
  const result = await fetchFinnhubCryptoNews('test-key');
  expect(result).toHaveLength(196); // 100 per category minus two invalid records.
  expect(result.every((a) => a.summary === '' && a.source === 'Finnhub News')).toBe(true);
});
it('cancels oversized streamed publisher bodies instead of reading them into memory', async () => {
  const cancelled = vi.fn();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(1_500_001)); }, cancel: cancelled,
  }))));
  expect(await fetchPublisherFeeds()).toEqual([]);
  expect(cancelled).toHaveBeenCalledTimes(5);
});
it('propagates the collection deadline to every in-flight request and does not log API keys', async () => {
  const controller = new AbortController();
  const signals: AbortSignal[] = [];
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn((_input, options: RequestInit) => new Promise((_resolve, reject) => {
    const signal = options.signal as AbortSignal; signals.push(signal);
    signal.addEventListener('abort', () => reject(new Error('https://finnhub.io?token=private-key')), { once: true });
  })));
  const work = fetchFinnhubCryptoNews('private-key', controller.signal);
  controller.abort();
  expect(await work).toEqual([]);
  expect(signals).toHaveLength(2); expect(signals.every((s) => s.aborted)).toBe(true);
  expect(JSON.stringify(warning.mock.calls)).not.toContain('private-key');
});
