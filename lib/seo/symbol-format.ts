/**
 * API symbol (Yahoo-style, exchange-suffixed) <-> TradingView widget symbol
 * (`EXCHANGE:TICKER`) conversion.
 *
 * Extracted out of `app/(root)/stocks/[symbol]/page.tsx`, where it started as
 * a page-local helper for feeding the embedded TradingView widgets. Once
 * `generateMetadata` on that same route needed the TradingView exchange code
 * too — to look up session hours and to build the `FinancialProduct` JSON-LD
 * — a page component was the wrong place for it to live: `generateMetadata`
 * and the page body are two separate function exports that both need the same
 * logic, and metadata files elsewhere (the future `/compare/[pair]`) need it
 * as well.
 */

/** International exchange suffix -> TradingView exchange code. */
const SUFFIX_TO_TV_EXCHANGE: Record<string, string> = {
  // Europe
  '.PA': 'EURONEXT', '.AS': 'EURONEXT', '.BR': 'EURONEXT', '.LS': 'EURONEXT',
  '.MI': 'MIL', '.OL': 'EURONEXT', '.L': 'LSE', '.DE': 'XETR', '.F': 'FWB',
  '.VI': 'VIE', '.ST': 'STO', '.SW': 'SIX', '.CO': 'CPH', '.HE': 'HEL',
  // Asia
  '.T': 'TSE', '.HK': 'HKEX', '.SS': 'SSE', '.SZ': 'SZSE', '.KS': 'KRX',
  '.TW': 'TWSE', '.SI': 'SGX', '.BK': 'SET', '.KL': 'BURSA', '.JK': 'IDX',
  // Americas
  '.TO': 'TSX', '.V': 'TSXV', '.SA': 'BOVESPA', '.MX': 'BMV', '.BA': 'BYMA',
  // Other
  '.NS': 'NSE', '.BO': 'BSE', '.TA': 'TASE', '.AX': 'ASX', '.MT': 'MALTA',
};

/** Longest suffix first, so `.SS` isn't shadowed by a hypothetical `.S`. */
const SUFFIXES_BY_LENGTH = Object.keys(SUFFIX_TO_TV_EXCHANGE).sort((a, b) => b.length - a.length);

const FUTURES_TV_MAPPING: Record<string, string> = {
  'GC=F': 'COMEX:GC1!', // Gold
  'SI=F': 'COMEX:SI1!', // Silver
  'HG=F': 'COMEX:HG1!', // Copper
  'CL=F': 'NYMEX:CL1!', // Crude Oil
  'BZ=F': 'NYMEX:BZ1!', // Brent
  'NG=F': 'NYMEX:NG1!', // Natural Gas
  'ZC=F': 'CBOT:ZC1!',  // Corn
  'ZW=F': 'CBOT:ZW1!',  // Wheat
  'ZS=F': 'CBOT:ZS1!',  // Soybeans
  'YM=F': 'CBOT:YM1!',  // Dow mini
  'ES=F': 'CME:ES1!',   // S&P 500 mini
  'NQ=F': 'CME:NQ1!',   // Nasdaq 100 mini
  'RTY=F': 'CME:RTY1!', // Russell 2000 mini
};

/**
 * Converts an API symbol (`UBI.PA`) to TradingView widget format
 * (`EURONEXT:UBI`). US stocks carry no suffix and pass through unchanged.
 */
export function formatForTVWidgets(symbol: string): string {
  const s = symbol.toUpperCase();

  if (FUTURES_TV_MAPPING[s]) {
    return FUTURES_TV_MAPPING[s];
  }

  for (const suffix of SUFFIXES_BY_LENGTH) {
    if (s.endsWith(suffix)) {
      const exchange = SUFFIX_TO_TV_EXCHANGE[suffix];
      let ticker = s.slice(0, -suffix.length);

      // Hong Kong stock codes are five digits zero-padded at Yahoo (`0700.HK`)
      // and unpadded at TradingView (`HKEX:700`). Without this, every HK
      // symbol produced `HKEX:0700`, which TradingView's own symbol search
      // returns zero results for — so all five widgets on the page rendered
      // "invalid symbol" while the server-side price panel above them showed
      // Tencent perfectly well.
      //
      // Deliberately HKEX-only. Korea pads too and TradingView *keeps* the
      // padding there (`KRX:005930` resolves; `KRX:5930` does not), so a
      // blanket strip would break Seoul to fix Hong Kong.
      if (exchange === 'HKEX') ticker = ticker.replace(/^0+(?=\d)/, '');

      // London quotes a three-character TIDM, and a two-letter one is padded
      // to length with a trailing dot: BP is `BP.`, Rolls-Royce `RR.`, BAE
      // `BA.`, National Grid `NG.`. Yahoo drops that padding (`BP.L`), so
      // stripping the suffix leaves `LSE:BP`, which TradingView's symbol
      // search returns nothing for while Yahoo happily prices the stock —
      // the same half-rendered page the Hong Kong padding bug above caused.
      //
      // Every London name already in the directory has a three-or-more
      // character TIDM, which is why this stayed invisible until BP, BAE,
      // Rolls-Royce and National Grid were added. Confirmed against the
      // search endpoint on the general rule, not just those four: `SN.` is
      // Smith & Nephew and `JD.` is JD Sports, while three-letter codes like
      // `CNA` and `SVT` take no dot.
      if (exchange === 'LSE' && ticker.length === 2) ticker += '.';

      return `${exchange}:${ticker}`;
    }
  }

  // US share classes: Yahoo separates them with a hyphen (`BRK-B`) and
  // TradingView with a dot (`BRK.B`). Anchored to a trailing single letter so
  // it only ever rewrites a class suffix, and reached only for symbols that
  // matched no exchange suffix above — so an international ticker that
  // legitimately contains a hyphen never gets here.
  return s.replace(/-([A-Z])$/, '.$1');
}

/**
 * The TradingView exchange code alone (`EURONEXT`, `NASDAQ`), for callers that
 * need to key into `lib/exchange-metadata.ts` rather than build a widget
 * symbol string.
 */
export function exchangeCodeFor(symbol: string): string {
  const widgetSymbol = formatForTVWidgets(symbol);
  const [exchange, ticker] = widgetSymbol.split(':');
  // No colon means `formatForTVWidgets` passed the symbol through unchanged —
  // a US stock, which the rest of this codebase treats NASDAQ as the default
  // primary listing for (see `YAHOO_EXCH_DISP_TO_TV`'s fallback).
  return ticker ? exchange : 'NASDAQ';
}

/** The bare ticker without its exchange suffix, for display (`UBI.PA` -> `UBI`). */
export function tickerFor(symbol: string): string {
  const widgetSymbol = formatForTVWidgets(symbol);
  const [exchange, ticker] = widgetSymbol.split(':');
  return ticker ?? exchange;
}

/**
 * A human display name for the exchange code — what the description
 * paragraph and JSON-LD say rather than the bare TradingView prefix.
 * Deliberately a small, separate map from `lib/exchange-metadata.ts`: that
 * file's keys are chosen to match upstream API vocabulary for session-hours
 * lookups, this one is chosen to read naturally in a sentence.
 */
const EXCHANGE_DISPLAY_NAME: Record<string, string> = {
  NASDAQ: 'the Nasdaq', NYSE: 'the NYSE', ARCA: 'NYSE Arca', AMEX: 'the NYSE American',
  EURONEXT: 'Euronext', MIL: 'Borsa Italiana', LSE: 'the London Stock Exchange', XETR: 'Deutsche Börse Xetra',
  FWB: 'the Frankfurt Stock Exchange', VIE: 'the Vienna Stock Exchange',
  STO: 'Nasdaq Stockholm', SIX: 'the SIX Swiss Exchange', CPH: 'Nasdaq Copenhagen',
  HEL: 'Nasdaq Helsinki', TSE: 'the Tokyo Stock Exchange', HKEX: 'the Hong Kong Stock Exchange',
  SSE: 'the Shanghai Stock Exchange', SZSE: 'the Shenzhen Stock Exchange',
  KRX: 'the Korea Exchange', TWSE: 'the Taiwan Stock Exchange', SGX: 'the Singapore Exchange',
  SET: 'the Stock Exchange of Thailand', BURSA: 'Bursa Malaysia', IDX: 'the Indonesia Stock Exchange',
  TSX: 'the Toronto Stock Exchange', TSXV: 'the TSX Venture Exchange',
  BOVESPA: 'B3 (Brazil)', BMV: 'the Mexican Stock Exchange', BYMA: 'BYMA (Argentina)',
  NSE: 'the National Stock Exchange of India', BSE: 'the Bombay Stock Exchange',
  TASE: 'the Tel Aviv Stock Exchange', ASX: 'the Australian Securities Exchange',
  MALTA: 'the Malta Stock Exchange',
};

export function exchangeDisplayName(tvExchangeCode: string): string {
  return EXCHANGE_DISPLAY_NAME[tvExchangeCode] ?? tvExchangeCode;
}
