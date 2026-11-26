// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import WorkstationNews from '@/components/watchlist/WorkstationNews';

vi.mock('@/components/MediaLogo', () => ({ default: () => null }));
vi.mock('@/components/MarketNewsReaderModal', () => ({ default: () => null }));
vi.mock('@/components/crypto/CryptoNewsReaderModal', () => ({ CryptoNewsReaderModal: () => null }));

function news(symbol: string) {
  return Response.json({
    articles: [{
      id: symbol, symbol, headline: `Latest ${symbol} headline`, source: 'Fixture',
      url: 'https://example.test', publishedAt: Date.now(), articleType: 'broad',
    }],
  });
}

it('pauses news while hidden and rejects a superseded response on reopen', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  let finishApple!: (response: Response) => void;
  const slowApple = new Promise<Response>((resolve) => { finishApple = resolve; });
  const fetchNews = vi.fn<typeof fetch>((url) => String(url).includes('AAPL')
    ? slowApple : Promise.resolve(news('MSFT')));
  vi.stubGlobal('fetch', fetchNews);

  const render = (symbol: string, active: boolean) => act(async () => {
    root.render(<WorkstationNews symbols={[symbol]} active={active} />);
  });
  try {
    await render('AAPL', true);
    expect(fetchNews).toHaveBeenCalledTimes(1);
    await render('MSFT', false);
    expect(fetchNews).toHaveBeenCalledTimes(1);
    expect(fetchNews.mock.calls[0][1]?.signal?.aborted).toBe(true);

    await render('MSFT', true);
    expect(fetchNews).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain('Latest MSFT headline');
    await act(async () => finishApple(news('AAPL')));
    expect(host.textContent).toContain('Latest MSFT headline');
    expect(host.textContent).not.toContain('Latest AAPL headline');

    await render('MSFT', false);
    await render('MSFT', true);
    expect(fetchNews).toHaveBeenCalledTimes(2);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});

it('shows a news outage with a retry and clears it after recovery', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  const root = createRoot(host);
  const fetchNews = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(news('AAPL'));
  vi.stubGlobal('fetch', fetchNews);
  try {
    await act(async () => root.render(<WorkstationNews symbols={['AAPL']} />));
    expect(host.querySelector('[role="status"]')?.textContent).toBe('News is temporarily unavailable.');
    expect(host.textContent).not.toContain('No headlines for open symbols');
    const retry = [...host.querySelectorAll('button')].find((button) => button.textContent === 'Try again');
    expect(retry).toBeDefined();
    await act(async () => retry?.click());
    expect(host.querySelector('[role="status"]')).toBeNull();
    expect(host.textContent).toContain('Latest AAPL headline');
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
