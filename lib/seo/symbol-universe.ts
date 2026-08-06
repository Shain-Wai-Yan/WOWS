import { POPULAR_STOCK_SYMBOLS } from '@/lib/constants';

/**
 * The curated set of symbols `/stocks/[symbol]` pre-renders and lists in the
 * sitemap. Every other symbol still works — the page has no allowlist check,
 * `formatForTVWidgets` handles anything — it just renders `noindex` and isn't
 * pre-built.
 *
 * That split is deliberate. Yahoo and Finnhub between them resolve tens of
 * thousands of tickers, and Google explicitly treats "pages generated
 * automatically... with no manual review" as a form of scaled content abuse
 * when they don't carry enough unique value per page. A curated core that
 * Google can crawl, index and trust is worth far more than the same content
 * spread across an unbounded, un-vetted long tail — see the discussion this
 * file's companion, `/data-sources`, links to.
 *
 * WHY THIS LIST IS SHORTER THAN THE "300-500 symbols" TARGET IN THE SEO PLAN:
 * hand-writing several hundred ticker/exchange pairs from memory risks
 * shipping wrong ones — a curated, *indexed* universe is exactly the wrong
 * place for an unverified ticker, since it would sitemap a page Google
 * crawls and finds broken. This starts from `POPULAR_STOCK_SYMBOLS` (already
 * relied on elsewhere for search defaults) and adds a modest, high-confidence
 * set of index/blue-chip names across sectors it doesn't cover. Extend it by
 * appending verified symbols — each one earns a page in the sitemap, so
 * confirm it resolves via `getCompanyProfile`/`getStockQuote` before adding it.
 *
 * International coverage is intentionally ADR-only for now (TSM, BABA, ASML,
 * …) rather than exchange-suffixed tickers like `SAP.DE` — the ADR trades on
 * a US exchange under a plain ticker, which is far easier to verify from
 * outside a live market-data feed than confirming a foreign suffix by hand.
 */
const CROSS_SECTOR_BLUE_CHIPS = [
  // Financials
  'JPM', 'BAC', 'WFC', 'C', 'GS', 'MS', 'V', 'MA', 'AXP', 'BLK', 'SPGI', 'SCHW',
  // Healthcare
  'JNJ', 'UNH', 'PFE', 'MRK', 'ABBV', 'LLY', 'TMO', 'ABT', 'BMY', 'AMGN', 'GILD', 'CVS',
  // Consumer staples & discretionary
  'WMT', 'PG', 'KO', 'PEP', 'COST', 'MCD', 'NKE', 'SBUX', 'HD', 'LOW', 'TGT', 'DIS',
  // Industrials
  'BA', 'CAT', 'GE', 'MMM', 'HON', 'RTX', 'LMT', 'UPS', 'FDX', 'DE',
  // Energy & materials
  'XOM', 'CVX', 'COP', 'LIN', 'NEM', 'FCX',
  // Telecom & utilities
  'T', 'VZ', 'TMUS', 'NEE', 'DUK', 'SO',
  // Broader tech / semis not already in POPULAR_STOCK_SYMBOLS
  'AVGO', 'TXN', 'QCOM', 'MU', 'AMAT', 'LRCX', 'KLAC', 'IBM', 'CSCO', 'NOW', 'INTU', 'ADP',
  // Major international names that trade as US-listed ADRs
  'TSM', 'ASML', 'NVO', 'SAP', 'TM', 'SONY', 'UL', 'BP', 'HSBC', 'DEO',
] as const;

const universe = new Set<string>([
  ...POPULAR_STOCK_SYMBOLS.map((s) => s.toUpperCase()),
  ...CROSS_SECTOR_BLUE_CHIPS,
]);

export const SYMBOL_UNIVERSE: readonly string[] = Array.from(universe).sort();

/** Whether a symbol should be indexed and appear in the sitemap. */
export function isCuratedSymbol(symbol: string): boolean {
  return universe.has(symbol.toUpperCase());
}
