import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { runInNewContext } from 'node:vm';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock('@/components/MediaLogo', () => ({ default: () => null }));
vi.mock('@/components/MarketNewsReaderModal', () => ({ default: () => null }));
vi.mock('@/lib/news/html-decode', () => ({ decodeHtmlEntities: (text: string) => text }));
vi.mock('@/lib/news/entity-resolver', () => ({ isValidTickerSymbol: () => true }));

import DashboardTopStories from '../components/home/DashboardTopStories';
import InterfaceStyleBoot from '../components/InterfaceStyleBoot';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('keeps the first news render identical when hydration crosses a minute boundary', () => {
  const initialNow = Date.UTC(2026, 9, 24, 12);
  const articles = [{
    id: 1, datetime: initialNow / 1000 - 12 * 60 - 59,
    headline: 'Markets update', source: 'Wire', url: 'https://example.com/news',
    category: 'general', image: '', related: '', summary: '',
  }];
  vi.spyOn(Date, 'now').mockReturnValue(initialNow);
  const serverHTML = renderToStaticMarkup(<DashboardTopStories articles={articles} initialNow={initialNow} />);
  vi.mocked(Date.now).mockReturnValue(initialNow + 2_000);
  const firstClientHTML = renderToStaticMarkup(<DashboardTopStories articles={articles} initialNow={initialNow} />);
  expect(serverHTML).toContain('12m ago');
  expect(firstClientHTML).toBe(serverHTML);
});

it('makes the preference script executable in server HTML and inert on client renders', () => {
  expect(renderToStaticMarkup(<InterfaceStyleBoot />)).toContain('type="text/javascript"');
  vi.stubGlobal('window', {});
  expect(renderToStaticMarkup(<InterfaceStyleBoot />)).toContain('type="text/plain"');
});

it('restores the saved interface style before paint and falls back safely', () => {
  const html = renderToStaticMarkup(<InterfaceStyleBoot />);
  const script = html.match(/<script[^>]*>([\s\S]*)<\/script>/)?.[1];
  expect(script).toBeTruthy();
  for (const [cookie, stored, expected] of [
    ['wows-interface-style=tactical', 'standard', 'tactical'],
    ['', 'standard', 'standard'],
    ['', 'invalid', 'tactile'],
  ]) {
    const setAttribute = vi.fn();
    runInNewContext(script!, {
      document: { cookie, documentElement: { setAttribute } },
      localStorage: { getItem: () => stored },
    });
    expect(setAttribute).toHaveBeenCalledWith('data-style', expected);
  }
});
