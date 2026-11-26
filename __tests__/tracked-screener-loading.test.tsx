// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ symbols: ["AAPL", "MSFT", "SPY"], fetch: vi.fn(), fetchBars: vi.fn(), alternateRenders: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => { state.alternateRenders(); return null; } }));
vi.mock('@/components/trade/SymbolIcon', () => ({ default: () => null }));
vi.mock('@/lib/actions/watchlist.actions', () => ({ addToWatchlist: vi.fn() }));
vi.mock('@/lib/actions/screenerPreset.actions', () => ({ listScreenerPresets: async () => [], saveScreenerPreset: vi.fn() }));
vi.mock('@/lib/analytics/cache', () => ({ fetchBarsCached: state.fetchBars }));
vi.mock('@/lib/markets/screener-universe', () => ({ SCREENER_CURATED_SYMBOLS: state.symbols, CURATED_BASELINE_MARKET_CAPS: {} }));
vi.mock('@/lib/seo/symbol-universe', () => ({ SECTORS: [], SYMBOL_DIRECTORY: [] }));
vi.mock('@/lib/market-engine/stock-heatmap-engine', () => ({ normalizeStockSector: (value: string) => value }));

import TrackedScreener from "../components/markets/TrackedScreener";

let root: Root; let host: HTMLDivElement;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); state.symbols.splice(0, state.symbols.length, "AAPL", "MSFT", "SPY");
  state.fetch.mockReset(); state.alternateRenders.mockClear();
  state.fetchBars.mockReset().mockResolvedValue([]);
  state.fetch.mockImplementation(async (input: string) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname === '/api/screener-presets') return Response.json([]);
    const symbols = url.searchParams.get('symbols')!.split(',');
    if (url.pathname.endsWith('screener-quotes')) return Response.json({ quotes: Object.fromEntries(symbols.map((symbol) => [symbol, { price: 100, changePercent: 1 }])) });
    if (url.pathname.endsWith('screener-history')) return Response.json({ series: Object.fromEntries(symbols.map((symbol) => [symbol, []])) });
    if (url.pathname.endsWith('screener-fundamentals')) return Response.json({ fundamentals: {} });
    throw new Error(`Unexpected request: ${input}`);
  });
  vi.stubGlobal('fetch', state.fetch);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

async function render(symbols?: string[]) {
  await act(async () => { root.render(<TrackedScreener embedded {...(symbols ? { watchlistSymbols: symbols } : {})} />); await new Promise((resolve) => setTimeout(resolve, 30)); });
}

it("loads only once when holdings are omitted and equivalent symbol arrays arrive on later renders", async () => {
  await render(["AMD"]);
  await vi.waitFor(() => expect(state.fetch).toHaveBeenCalledTimes(4));
  await render(["AMD"]); await render(["amd", "AMD"]); await render(["AMD"]);
  expect(state.fetch).toHaveBeenCalledTimes(4);
  expect(state.alternateRenders).not.toHaveBeenCalled();
  await render(["NVDA", "AMD"]);
  expect(state.fetch).toHaveBeenCalledTimes(7);
  await render(["AMD", "NVDA"]); expect(state.fetch).toHaveBeenCalledTimes(7);
});

it("does not restart a default-universe load after state updates", async () => {
  await render(); await render(); await render();
  expect(state.fetch).toHaveBeenCalledTimes(4);
});

it("shares warm history request URLs throughout a UTC day", async () => {
  const now = vi.spyOn(Date, 'now');
  const historyUrls = () => state.fetch.mock.calls
    .map(([url]) => url as string)
    .filter((url) => url.startsWith('/api/markets/screener-history?'));
  try {
    for (const time of ['2026-11-26T00:00:00Z', '2026-11-26T23:59:59Z', '2026-11-27T00:00:00Z']) {
      now.mockReturnValue(Date.parse(time));
      await act(async () => root.render(null));
      await render();
    }
    const [start, end, nextDay] = historyUrls();
    expect(historyUrls()).toHaveLength(3);
    expect(start).toBe(end);
    expect(nextDay).not.toBe(start);
    const boundary = new URL(start, 'http://localhost').searchParams;
    expect(Number(boundary.get('to'))).toBe(Date.parse('2026-11-26T00:00:00Z') / 1000 - 1);
  } finally {
    now.mockRestore();
  }
});

it("keeps successful fundamentals when a later batch fails", async () => {
  state.symbols.splice(0, state.symbols.length, ...Array.from({ length: 101 }, (_, index) => `SYM${index}`));
  const originalFetch = state.fetch.getMockImplementation()!;
  state.fetch.mockImplementation(async (input: string, init: RequestInit) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname.endsWith('screener-fundamentals')) {
      return url.searchParams.get('symbols') === 'SYM100'
        ? new Response(null, { status: 503 })
        : Response.json({ fundamentals: { SYM0: { marketCap: 9_876_000_000, industry: 'Technology' } } });
    }
    return originalFetch(input, init);
  });
  await render();
  await vi.waitFor(() => {
    const row = [...host.querySelectorAll('tbody tr')].find((entry) => entry.textContent?.includes('SYM0'));
    expect(row?.textContent).toContain('9.88 B');
    expect(row?.textContent).toContain('Technology');
  });
});

it("reports empty quotes and bounds the history fallback during a cache outage", async () => {
  state.symbols.splice(0, state.symbols.length, ...Array.from({ length: 40 }, (_, index) => `SYM${index}`));
  const originalFetch = state.fetch.getMockImplementation()!;
  state.fetch.mockImplementation(async (input: string, init: RequestInit) => {
    if (input.includes('/api/markets/screener-quotes?')) return Response.json({ quotes: {} });
    return originalFetch(input, init);
  });
  await render(['WATCHED']);
  await vi.waitFor(async () => {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(host.textContent).toContain('Technical history is incomplete');
  });
  expect(host.textContent).toContain('Some quotes are unavailable');
  expect(state.fetchBars).toHaveBeenCalledTimes(16);
  expect(state.fetchBars.mock.calls.map(([symbol]) => symbol)).toContain('WATCHED');
});

it("limits table DOM to forty rows and keeps every symbol accessible through pages", async () => {
  state.symbols.splice(0, state.symbols.length, ...Array.from({ length: 85 }, (_, index) => `SYM${index}`));
  await render();
  expect(host.querySelectorAll('tbody tr')).toHaveLength(40);
  const next = host.querySelector<HTMLButtonElement>('[aria-label="Next stocks"]')!;
  await act(async () => next.click()); expect(host.querySelectorAll('tbody tr')).toHaveLength(40);
  await act(async () => next.click()); expect(host.querySelectorAll('tbody tr')).toHaveLength(5);
  expect(next.disabled).toBe(true);
});

it("shows the first quote batch without waiting for a slow later batch", async () => {
  state.symbols.splice(0, state.symbols.length, ...Array.from({ length: 205 }, (_, index) => `SYM${index}`));
  const originalFetch = state.fetch.getMockImplementation()!;
  let release!: () => void;
  state.fetch.mockImplementation(async (input: string, init: RequestInit) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname.endsWith('screener-quotes') && url.searchParams.get('symbols')?.startsWith('SYM100,')) {
      return new Promise<Response>((resolve, reject) => {
        release = () => resolve(Response.json({ quotes: {} }));
        init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      });
    }
    return originalFetch(input);
  });
  await render();
  await vi.waitFor(async () => {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(host.querySelector('table')?.getAttribute('aria-busy')).toBe('false');
  });
  expect(host.querySelector('tbody tr')?.textContent).toContain('100.00');
  await act(async () => { release(); await new Promise((resolve) => setTimeout(resolve, 30)); });
});

it("cancels preset reads when a workspace Activity hides and safely reloads on reveal", async () => {
  const renderActivity = async (mode: 'visible' | 'hidden') => {
    await act(async () => { root.render(<React.Activity mode={mode}><TrackedScreener embedded /></React.Activity>); });
  };
  await renderActivity('visible');
  const reads = () => state.fetch.mock.calls.filter(([input]) => input === '/api/screener-presets');
  expect(reads()).toHaveLength(1);
  const signal = reads()[0][1].signal as AbortSignal;
  await renderActivity('hidden');
  expect(signal.aborted).toBe(true);
  await renderActivity('visible');
  expect(reads()).toHaveLength(2);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
  expect(reads()).toHaveLength(2);
});
