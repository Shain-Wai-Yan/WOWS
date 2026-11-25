/**
 * Turns a search result into the symbol `/stocks/[symbol]` expects.
 *
 * Search returns TradingView-style exchanges (`LSE`, `XETRA`, …) while the
 * stock page and the quote APIs key off Yahoo suffixes (`.L`, `.DE`, …). US
 * listings carry no suffix at all.
 *
 * Lives here rather than inside `SearchCommand` because the `/search` page
 * needs exactly the same mapping — two copies of this table would drift, and
 * the symptom would be a working ⌘K result and a broken page result for the
 * same stock.
 */

// TradingView exchange -> Yahoo suffix.
const TV_TO_YAHOO_SUFFIX: Record<string, string> = {
  EURONEXT: '.PA', XETRA: '.DE', FWB: '.F', LSE: '.L', VIE: '.VI', HKEX: '.HK',
  TSE: '.T', TSX: '.TO', TSXV: '.V', BOVESPA: '.SA', BMV: '.MX', SGX: '.SI',
  SSE: '.SS', SZSE: '.SZ', IDX: '.JK', KRX: '.KS', TWSE: '.TW', TASE: '.TA',
  STO: '.ST', NSE: '.NS', BSE: '.BO', ATHEN: '.EL', BURSA: '.KL', SET: '.BK',
  SIX: '.SW', MALTA: '.MT', BYMA: '.BA', BVCR: '.CR', ISE: '.IS', CPH: '.CO',
  HEL: '.HE', ICE: '.IC', BVCV: '.PR', MVB: '.UR', ASX: '.AX',
};

const US_EXCHANGES = ['NASDAQ', 'NYSE', 'ARCA', 'AMEX', 'BATS', 'OTC'];

export function toNavigationSymbol(stock: { symbol: string; exchange: string }): string {
  if (US_EXCHANGES.includes(stock.exchange)) return stock.symbol;
  const suffix = TV_TO_YAHOO_SUFFIX[stock.exchange] || '';
  return suffix && !stock.symbol.toUpperCase().endsWith(suffix) ? `${stock.symbol}${suffix}` : stock.symbol;
}
