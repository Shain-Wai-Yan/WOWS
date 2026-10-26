import type { Exchange } from 'ccxt';
import type { CryptoVenue } from '../market-engine/types.ts';
import { resolveMarketSymbol, synthesizeMarketSeed } from '../market-engine/market-resolver.ts';
import { normalizeBars, type BarData } from './yahoo-history.ts';

// These venues supplement the route's existing Binance, OKX and Bitget clients.
const clients = new Map<CryptoVenue, Promise<Exchange>>();

async function historyClient(venue: CryptoVenue): Promise<Exchange> {
  const cached = clients.get(venue);
  if (cached) return cached;
  const pending = (async () => {
    const Client = await (async () => {
      switch (venue) {
        case 'bybit': return (await import('../../node_modules/ccxt/js/src/bybit.js')).default;
        case 'kraken': return (await import('../../node_modules/ccxt/js/src/kraken.js')).default;
        case 'htx': return (await import('../../node_modules/ccxt/js/src/htx.js')).default;
        case 'cryptocom': return (await import('../../node_modules/ccxt/js/src/cryptocom.js')).default;
        case 'bitvavo': return (await import('../../node_modules/ccxt/js/src/bitvavo.js')).default;
        case 'upbit': return (await import('../../node_modules/ccxt/js/src/upbit.js')).default;
        default: throw new Error(`Unsupported history venue: ${venue}`);
      }
    })();
    return new Client({ timeout: 8_000, enableRateLimit: true, options: { defaultType: 'spot' } });
  })();
  clients.set(venue, pending);
  try { return await pending; } catch (error) { clients.delete(venue); throw error; }
}

/** Fetch only this venue's spot candles; never substitute another exchange. */
export async function fetchVenueHistory(
  venue: CryptoVenue, symbol: string, timeframe: string, from: number, to: number,
): Promise<BarData[]> {
  const client = await historyClient(venue);
  const pair = resolveMarketSymbol(venue, symbol);
  // Like the browser runtime, seed the exact spot market without waiting for
  // a venue-wide REST catalog (which can require private or blocked endpoints).
  if (!client.markets?.[pair]) {
    client.setMarkets([...Object.values(client.markets ?? {}).slice(-199), synthesizeMarketSeed(venue, pair)]);
  }
  // Kraken has no calendar-month endpoint. Aggregate its daily candles instead.
  const monthly = timeframe === '1M' && !client.timeframes?.[timeframe];
  const nativeTimeframe = monthly ? '1d' : timeframe;
  const duration = client.parseTimeframe(nativeTimeframe);
  const limit = venue === 'upbit' ? 200 : venue === 'cryptocom' ? 300 : 500;
  const start = Math.max(from, Math.floor(to / duration) * duration - (limit - 1) * duration);
  const rows = await client.fetchOHLCV(pair, nativeTimeframe, start * 1000, limit, {
    until: to * 1000,
    ...(venue === 'upbit' ? { to: new Date(to * 1000).toISOString() } : {}),
  });
  let bars = normalizeBars(rows.map((row) => ({
    time: Number(row[0]) / 1000, open: Number(row[1]), high: Number(row[2]),
    low: Number(row[3]), close: Number(row[4]), volume: Number(row[5] ?? 0),
  })));
  if (monthly) {
    const months = new Map<number, BarData>();
    for (const bar of bars) {
      const date = new Date(bar.time * 1000);
      const time = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000;
      const previous = months.get(time);
      months.set(time, previous ? {
        ...previous, high: Math.max(previous.high, bar.high), low: Math.min(previous.low, bar.low),
        close: bar.close, volume: previous.volume + bar.volume,
      } : { ...bar, time });
    }
    // The first month may have been truncated by the endpoint's candle limit.
    bars = [...months.values()].filter((bar) => bar.time >= start);
  }
  return bars.filter((bar) => bar.time >= from && bar.time <= to);
}
