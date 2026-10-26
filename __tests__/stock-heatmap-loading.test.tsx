// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { normalizeBars } from '../lib/analytics/normalize';

const state = vi.hoisted(() => ({ fetch: vi.fn(), providersFail: false }));
vi.mock('../lib/analytics/cache.ts', () => ({ fetchBarsCached: async (symbol: string) => {
  const response = await state.fetch(`/api/tradingview/history?symbol=${symbol}`);
  return response.ok ? normalizeBars(await response.json()) : [];
} }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/lib/markets/screener-universe', () => ({ SCREENER_CURATED_SYMBOLS: ['AAPL', 'MSFT', 'NVDA'], CURATED_BASELINE_MARKET_CAPS: { NVDA: 3, AAPL: 2, MSFT: 1 } }));
vi.mock('@/lib/seo/symbol-universe', () => ({ SYMBOL_DIRECTORY: [], SECTORS: [] }));
vi.mock('@/components/markets/ScreenerHeatmap', () => ({ default: (props: {
  onMetricChange: (metric: string) => void; rows: { symbol: string; perf1M: number | null }[];
  dataStatus?: { message: string; onRetry?: () => void };
}) => <div><button onClick={() => props.onMetricChange('performance')}>1M Perf</button><output>{props.rows.map((row) => `${row.symbol}:${row.perf1M ?? 'missing'}`).join(',')}</output><span role="status">{props.dataStatus?.message}</span>{props.dataStatus?.onRetry && <button onClick={props.dataStatus.onRetry}>Retry</button>}</div> }));
import StockHeatmap from '../components/markets/StockHeatmap';

let root: Root; let host: HTMLDivElement;
const now = Date.now() / 1000;
const times = Array.from({ length: 60 }, (_, index) => now - (61 - index) * 86400).filter((time) => ![0, 6].includes(new Date(time * 1000).getUTCDay()));
const closes = times.map((_, index) => 100 + index);
const series = { s: 'ok', t: times, o: closes, h: closes, l: closes, c: closes, v: closes };
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); state.providersFail = false; state.fetch.mockReset();
  state.fetch.mockImplementation(async (input: string) => {
    const url = new URL(input, 'http://localhost');
    if (url.pathname.endsWith('screener-quotes')) return Response.json({ quotes: {} });
    if (url.pathname.endsWith('screener-fundamentals')) return Response.json({ fundamentals: {} });
    if (url.pathname.endsWith('screener-history')) return Response.json({ series: { NVDA: series } });
    if (url.pathname.endsWith('/history')) return state.providersFail ? new Response('', { status: 503 }) : Response.json(series);
    throw new Error(input);
  });
  vi.stubGlobal('fetch', state.fetch);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
async function settle() {
  for (let attempt = 0; attempt < 50; attempt++) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
    if (!host.querySelector('[role="status"]')?.textContent?.includes('Loading')) return;
  }
  expect(host.querySelector('[role="status"]')?.textContent).not.toContain('Loading');
}

it('loads history only for a historical metric and fills warm and missing stocks progressively', async () => {
  await act(async () => root.render(<StockHeatmap embedded />));
  expect(state.fetch.mock.calls.some(([url]) => url.includes('history'))).toBe(false);
  await act(async () => host.querySelector('button')!.click()); await settle();
  expect(host.querySelector('output')!.textContent).not.toContain('missing');
  expect(host.querySelector('[role="status"]')!.textContent).toContain('3/3 available');
  const liveRequests = state.fetch.mock.calls.filter(([url]) => url.startsWith('/api/tradingview/history'));
  expect(liveRequests).toHaveLength(2);
  expect(liveRequests.some(([url]) => url.includes('symbol=NVDA'))).toBe(false);
});

it('shows retry after failed history and retries only the remaining stocks', async () => {
  state.providersFail = true;
  await act(async () => root.render(<StockHeatmap embedded initialMetric="performance" />)); await settle();
  expect(host.querySelector('[role="status"]')!.textContent).toContain('1/3 available');
  const retry = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Retry')!;
  expect(retry).toBeTruthy(); state.providersFail = false;
  await act(async () => retry.click()); await settle();
  expect(host.querySelector('[role="status"]')!.textContent).toContain('3/3 available');
  expect(host.querySelector('output')!.textContent).not.toContain('missing');
  expect(Array.from(host.querySelectorAll('button')).some((button) => button.textContent === 'Retry')).toBe(false);
});
