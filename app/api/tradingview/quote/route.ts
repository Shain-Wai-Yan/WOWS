import { NextResponse } from 'next/server';

/**
 * Lightweight quote endpoint backed by Yahoo's v8 chart API.
 * (Yahoo's old v7 /finance/quote now requires auth and 404s for us.)
 *
 * - `?symbol=BTC`            → single quote object
 * - `?symbols=BTC,ETH,SOL`   → array of quote objects
 *
 * Crypto callers use the default normalization. `asset=market` preserves
 * equity/index tickers for the small market-context panel.
 */

/** Upstream is a third party — never wait on it indefinitely. */
const UPSTREAM_TIMEOUT_MS = 5000;
/**
 * Each ticker costs one upstream request, so an uncapped `?symbols=` list is an
 * amplifier. The real callers ask for at most 10.
 */
const MAX_SYMBOLS_PER_REQUEST = 25;
/**
 * Quotes move constantly, but repeats within a few seconds can be served without
 * another round trip. Matches the 10s server-side revalidate below.
 */
const QUOTE_CACHE_CONTROL = 'public, max-age=10, s-maxage=15, stale-while-revalidate=60';

const CRYPTO_NAMES: Record<string, string> = {
  BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', BNB: 'BNB', XRP: 'XRP',
  ADA: 'Cardano', DOGE: 'Dogecoin', TRX: 'TRON', LINK: 'Chainlink', AVAX: 'Avalanche',
};

function toYahooTicker(raw: string, marketMode = false): string {
  let t = raw.toUpperCase().trim().replace(/^(BINANCE|BITSTAMP|COINBASE):/g, '');
  if (marketMode) return t === 'BTC' || t === 'BTCUSD' ? 'BTC-USD' : t;
  if (t.endsWith('USDT')) t = t.slice(0, -4);
  if (!t.includes('-')) t = `${t}-USD`;
  return t;
}

async function fetchQuote(ticker: string) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=2d`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      next: { revalidate: 10 },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!res.ok) return null;

    const data = await res.json();
    const result = data?.chart?.result?.[0];
    const meta = result?.meta;
    if (!meta) return null;

    const quote = result?.indicators?.quote?.[0] ?? {};
    const closes: number[] = (quote.close ?? []).filter((c: number | null) => c != null);

    const price = meta.regularMarketPrice ?? closes[closes.length - 1];
    const previousClose = meta.chartPreviousClose ?? meta.previousClose ?? closes[closes.length - 2] ?? price;
    if (price == null) return null;

    const change = price - previousClose;
    const changePercent = previousClose ? (change / previousClose) * 100 : 0;
    const base = ticker.replace('-USD', '');

    // No `image` field. This used to emit a cryptologos.cc URL built from a
    // hand-maintained symbol→name slug map, which meant a data route decided
    // how a logo looked and any coin outside the map rendered as initials.
    // Logos are now derived from the ticker by `lib/symbol-logo.ts` at the
    // point of display.
    return {
      symbol: ticker,
      price,
      change,
      changePercent,
      high: meta.regularMarketDayHigh ?? Math.max(...closes, price),
      low: meta.regularMarketDayLow ?? Math.min(...closes, price),
      volume: meta.regularMarketVolume ?? 0,
      name: meta.shortName || CRYPTO_NAMES[base] || base,
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const single = searchParams.get('symbol');
  const multi = searchParams.get('symbols');
  const marketMode = searchParams.get('asset') === 'market';
  const raw = single || multi || '';

  if (!raw) {
    return NextResponse.json({ s: 'error', errmsg: 'no symbol provided' }, { status: 400 });
  }

  // Dedupe before fanning out: each ticker is one upstream request, and the cap
  // keeps a long `?symbols=` list from turning into a request amplifier.
  const tickers = [...new Set(
    raw.split(',').map((s) => s.trim()).filter(Boolean).map(symbol => toYahooTicker(symbol, marketMode)),
  )].slice(0, MAX_SYMBOLS_PER_REQUEST);

  if (tickers.length === 0) {
    return NextResponse.json({ s: 'error', errmsg: 'no symbol provided' }, { status: 400 });
  }

  const quotes = await Promise.all(tickers.map(fetchQuote));

  // Plural form → array (skip any that failed). Singular → single object.
  if (multi && !single) {
    return NextResponse.json(quotes.filter(Boolean), {
      headers: { 'Cache-Control': QUOTE_CACHE_CONTROL },
    });
  }

  const quote = quotes[0];
  if (!quote) {
    return NextResponse.json({ s: 'error', errmsg: 'Symbol not found' }, { status: 404 });
  }
  return NextResponse.json(quote, { headers: { 'Cache-Control': QUOTE_CACHE_CONTROL } });
}
