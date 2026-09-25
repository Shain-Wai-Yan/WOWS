import { DEFAULT_HEADERS } from '../state';

export interface MultiTimeframeChanges {
  map1h: Map<string, number>;
  map7d: Map<string, number>;
}

/**
 * Multi-timeframe rolling window (Binance 1h and 7d tickers).
 * Fetches authentic exchange kline/ticker changes without fabricating percentages.
 */
export async function getBinanceMultiTimeframe(symbols: string[]): Promise<MultiTimeframeChanges> {
  const map1h = new Map<string, number>();
  const map7d = new Map<string, number>();
  if (symbols.length === 0) return { map1h, map7d };

  const validSymbols = symbols.slice(0, 100).map(s => {
    const upper = s.toUpperCase();
    return upper.endsWith('USDT') || upper.endsWith('USDC') ? upper : `${upper}USDT`;
  });
  const encoded = encodeURIComponent(JSON.stringify(validSymbols));

  try {
    const [res1h, res7d] = await Promise.allSettled([
      fetch(`https://data-api.binance.vision/api/v3/ticker?symbols=${encoded}&windowSize=1h`, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(4500),
      }).then(async (r) => {
        if (!r.ok) throw new Error(`Binance 1h ticker returned HTTP ${r.status}`);
        return r.json();
      }),
      fetch(`https://data-api.binance.vision/api/v3/ticker?symbols=${encoded}&windowSize=7d`, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(4500),
      }).then(async (r) => {
        if (!r.ok) throw new Error(`Binance 7d ticker returned HTTP ${r.status}`);
        return r.json();
      }),
    ]);

    const extractBase = (sym: string): string => {
      if (sym.endsWith('USDT')) return sym.slice(0, -4);
      if (sym.endsWith('USDC')) return sym.slice(0, -4);
      return sym;
    };

    if (res1h.status === 'fulfilled' && Array.isArray(res1h.value)) {
      for (const item of res1h.value) {
        const val = parseFloat(item.priceChangePercent);
        if (Number.isFinite(val)) {
          const base = extractBase(item.symbol);
          map1h.set(base, Number(val.toFixed(2)));
        }
      }
    }
    if (res7d.status === 'fulfilled' && Array.isArray(res7d.value)) {
      for (const item of res7d.value) {
        const val = parseFloat(item.priceChangePercent);
        if (Number.isFinite(val)) {
          const base = extractBase(item.symbol);
          map7d.set(base, Number(val.toFixed(2)));
        }
      }
    }
  } catch {}

  return { map1h, map7d };
}
