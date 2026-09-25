import { isCryptoVenue, type CryptoVenue } from './types.ts';

export type SparklineWindowName = '1h' | '24h' | '7d';
export type CandlePoint = [timestamp: number, close: number];

export const SPARKLINE_WINDOWS: Record<SparklineWindowName, {
  limit: number;
  binance: string;
  okx: string;
  bybit: string;
  bitget: string;
  kraken: number;
}> = {
  '1h': { limit: 13, binance: '5m', okx: '5m', bybit: '5', bitget: '5min', kraken: 5 },
  '24h': { limit: 25, binance: '1h', okx: '1H', bybit: '60', bitget: '1h', kraken: 60 },
  '7d': { limit: 43, binance: '4h', okx: '4H', bybit: '240', bitget: '4h', kraken: 240 },
};

export interface SparklineRequest {
  venue: CryptoVenue;
  base: string;
  quote: string;
  windowName: SparklineWindowName;
}

export function parseSparklineRequest(requestUrl: string): SparklineRequest | null {
  const params = new URL(requestUrl).searchParams;
  const venue = params.get('venue')?.trim().toLowerCase() ?? '';
  const base = params.get('base')?.trim().toUpperCase() ?? '';
  const quote = params.get('quote')?.trim().toUpperCase() ?? '';
  const windowName = params.get('window')?.trim() ?? '24h';
  const assetPattern = /^[A-Z0-9]{1,15}$/;

  if (!isCryptoVenue(venue) || !['binance', 'okx', 'bybit', 'bitget', 'kraken'].includes(venue)) return null;
  if (!assetPattern.test(base) || !assetPattern.test(quote)) return null;
  if (!(windowName in SPARKLINE_WINDOWS)) return null;
  return { venue, base, quote, windowName: windowName as SparklineWindowName };
}

export function closeSeries(points: CandlePoint[], limit: number): number[] {
  const byTimestamp = new Map<number, number>();
  for (const [timestamp, close] of points) byTimestamp.set(timestamp, close);
  return [...byTimestamp.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(-limit)
    .map(([, close]) => close);
}
