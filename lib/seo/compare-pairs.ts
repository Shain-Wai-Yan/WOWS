/**
 * Symbol-set parsing and the query-string <-> pretty-path conversion shared
 * by `/compare` (query form), `/compare/[pair]` (pretty form) and `proxy.ts`
 * (the redirect between them).
 *
 * `proxy.ts` runs on the edge runtime, which is why this file stays
 * dependency-free — no server actions, no database, nothing that would drag
 * Node-only APIs into a bundle that has to run there.
 */

export const MAX_COMPARE_SYMBOLS = 4;

const TICKER_PATTERN = /^[A-Z0-9.\-=]{1,15}$/;

/**
 * Parses a comma-separated `?symbols=` value into validated, deduplicated,
 * capped tickers. The pattern permits the dot and dash used by international
 * and crypto tickers (`VOD.L`, `BTC-USD`) but nothing that could reshape a
 * provider URL if it ended up interpolated into one downstream.
 */
export function parseSymbolsParam(raw: string | undefined | null): string[] {
  if (!raw) return [];

  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => TICKER_PATTERN.test(s)),
    ),
  ).slice(0, MAX_COMPARE_SYMBOLS);
}

/**
 * The canonical slug for a symbol set: lowercased, alphabetically sorted, and
 * joined with `-vs-`. Sorting is what keeps `aapl-vs-msft` and
 * `msft-vs-aapl` from being two different indexable URLs for the same
 * comparison — order carries no meaning here, so it must not carry a second
 * canonical form either.
 *
 * `-vs-` rather than a bare `-` as the separator: several real tickers
 * already contain a hyphen (`BTC-USD`, `TSXV`-listed names), and `-vs-` is
 * specific enough as a literal substring that `"btc-usd-vs-eth-usd".split
 * ("-vs-")` still splits in exactly the two right places.
 */
export function pairSlugFor(symbols: string[]): string {
  return [...symbols]
    .map((s) => s.trim().toUpperCase())
    .filter((s) => TICKER_PATTERN.test(s))
    .sort((a, b) => a.localeCompare(b))
    .map((s) => s.toLowerCase())
    .join('-vs-');
}

/**
 * Parses a `/compare/[pair]` slug back into validated, uppercased tickers, or
 * `null` if the slug is not a well-formed comparison — fewer than two
 * symbols, more than `MAX_COMPARE_SYMBOLS`, or a segment that fails the
 * ticker pattern. A single-symbol slug is deliberately invalid here: that is
 * what `/stocks/[symbol]` is for, and admitting it would give one comparison
 * two different canonical URLs depending on which route a visitor landed on.
 */
export function parsePairSlug(slug: string): string[] | null {
  const parts = slug
    .split('-vs-')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  if (parts.length < 2 || parts.length > MAX_COMPARE_SYMBOLS) return null;
  if (!parts.every((s) => TICKER_PATTERN.test(s))) return null;

  return parts;
}

/**
 * Popular pairings worth a sitemap entry and a pre-rendered page. Hand-picked
 * rather than a cross-product of the symbol universe — every stock compared
 * against every other stock is thousands of combinations nobody searches
 * for, and Google treats a large set of near-duplicate auto-generated pages
 * as scaled-content abuse. Every ticker here is already in
 * `SYMBOL_UNIVERSE`, so the pairing is guaranteed to resolve.
 *
 * Slugs are derived with `pairSlugFor` rather than written by hand, so a
 * transposed pair here can never disagree with what the route itself
 * considers canonical.
 */
const CURATED_PAIR_SYMBOLS: ReadonlyArray<readonly [string, string]> = [
  ['AAPL', 'MSFT'],
  ['AAPL', 'GOOGL'],
  ['GOOGL', 'META'],
  ['AMZN', 'WMT'],
  ['TSLA', 'RIVN'],
  ['TSLA', 'NIO'],
  ['KO', 'PEP'],
  ['V', 'MA'],
  ['JPM', 'BAC'],
  ['NVDA', 'AMD'],
  ['NVDA', 'INTC'],
  ['UBER', 'LYFT'],
  ['DIS', 'NFLX'],
  // Block trades as XYZ, not SQ — it renamed the ticker in January 2025, and
  // `SQ` had been sitting here (and in the symbol universe) pointing at a
  // page that could only render empty.
  ['PYPL', 'XYZ'],
  ['SHOP', 'AMZN'],
  ['BABA', 'JD'],
  ['XOM', 'CVX'],
  ['HD', 'LOW'],
  ['MCD', 'SBUX'],
  ['NKE', 'LULU'],
  ['SNAP', 'PINS'],
  ['CRM', 'NOW'],
  ['ADBE', 'ORCL'],
  ['COIN', 'MSTR'],
  ['BA', 'CAT'],
];

export const CURATED_PAIRS: readonly string[] = CURATED_PAIR_SYMBOLS.map(([a, b]) =>
  pairSlugFor([a, b]),
);

export function isCuratedPair(slug: string): boolean {
  return CURATED_PAIRS.includes(slug);
}
