import { cache } from 'react';

export interface YahooCompanyProfile {
  symbol: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
}

interface YahooSearchQuote {
  symbol?: unknown;
  longname?: unknown;
  shortname?: unknown;
  sector?: unknown;
  industry?: unknown;
}

/** Selects only the exact listing; Yahoo search may include similarly named securities. */
export function parseYahooCompanyProfile(
  requestedSymbol: string,
  payload: unknown,
): YahooCompanyProfile | null {
  if (!payload || typeof payload !== 'object') return null;
  const quotes = (payload as { quotes?: unknown }).quotes;
  if (!Array.isArray(quotes)) return null;
  const symbol = requestedSymbol.trim().toUpperCase();
  const match = (quotes as YahooSearchQuote[]).find(
    (quote) => typeof quote.symbol === 'string' && quote.symbol.toUpperCase() === symbol,
  );
  if (!match) return null;
  const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
  return {
    symbol,
    name: text(match.longname) ?? text(match.shortname),
    sector: text(match.sector),
    industry: text(match.industry),
  };
}

/** Cached profile metadata for exchange-suffixed and Finnhub-missing listings. */
export const getYahooCompanyProfile = cache(async (rawSymbol: string): Promise<YahooCompanyProfile | null> => {
  const symbol = rawSymbol.trim().toUpperCase();
  if (!/^[A-Z0-9.^=-]{1,24}$/.test(symbol)) return null;
  try {
    const params = new URLSearchParams({ q: symbol, quotesCount: '5', newsCount: '0' });
    const response = await fetch(`https://query2.finance.yahoo.com/v1/finance/search?${params}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      next: { revalidate: 24 * 3600 },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    return parseYahooCompanyProfile(symbol, await response.json());
  } catch {
    return null;
  }
});

