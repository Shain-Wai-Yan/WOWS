import { afterEach, expect, it, vi } from 'vitest';
import { fetchRssFeed } from '../lib/news/ingestion/rss-fetcher.ts';
import { NEWS_SOURCES } from '../lib/news/sources.ts';

afterEach(() => vi.unstubAllGlobals());

it('rejects oversized declared feeds before reading the body', async () => {
  let cancelled = false;
  const body = new ReadableStream({ cancel() { cancelled = true; } });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body, { headers: { 'content-length': String(3 * 1024 * 1024) } })));
  expect(await fetchRssFeed({ ...NEWS_SOURCES[0], id: 'oversized-declared' })).toEqual([]);
  expect(cancelled).toBe(true);
});
it('bounds streamed feeds even when content-length is missing', async () => {
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(2 * 1024 * 1024 + 1)); },
    cancel() { cancelled = true; },
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body)));
  expect(await fetchRssFeed({ ...NEWS_SOURCES[0], id: 'oversized-stream' })).toEqual([]);
  expect(cancelled).toBe(true);
});
it('caps per-source article processing', async () => {
  const items = Array.from({ length: 200 }, (_, i) => `<item><title>Financial markets publish economic forecast report number ${i}</title><link>https://example.test/${i}</link></item>`).join('');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(`<rss><channel>${items}</channel></rss>`)));
  expect(await fetchRssFeed({ ...NEWS_SOURCES[0], id: 'bounded-items' })).toHaveLength(100);
});
it('propagates the overall collection deadline to an in-flight provider request', async () => {
  const controller = new AbortController();
  let requestSignal: AbortSignal | undefined;
  vi.stubGlobal('fetch', vi.fn((_input, init: RequestInit) => new Promise((_resolve, reject) => {
    requestSignal = init.signal as AbortSignal;
    requestSignal.addEventListener('abort', () => reject(requestSignal?.reason), { once: true });
  })));
  const result = fetchRssFeed({ ...NEWS_SOURCES[0], id: 'collection-abort' }, controller.signal);
  controller.abort();
  expect(await result).toEqual([]);
  expect(requestSignal?.aborted).toBe(true);
});
