import { fetchBarsCached } from '../analytics/cache.ts';
import { normalizeBars } from '../analytics/normalize.ts';
import { calculateScreenerTechnicals } from './tracked-screener.ts';
import { chunkScreenerSymbols } from './screener-symbols.ts';
import { yieldScreenerWork } from './screener-work.ts';

type Technicals = ReturnType<typeof calculateScreenerTechnicals>;
const DAY = 86400;

/** Warm batches first, then at most four live history requests at a time. */
export async function loadStockHeatmapHistory(
  symbols: string[],
  { signal, onResult, nowMs = Date.now(), budgetMs = 30000 }: {
    signal: AbortSignal;
    onResult: (symbol: string, technicals: Technicals) => void;
    nowMs?: number;
    budgetMs?: number;
  },
): Promise<void> {
  if (signal.aborted) return;
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), budgetMs);
  const activeSignal = AbortSignal.any([signal, deadline.signal]);
  const to = Math.floor(nowMs / 1000 / 300) * 300;
  const from = to - 70 * DAY; // Enough completed sessions for 1M returns and RSI.
  const fulfilled = new Set<string>();
  const publish = (symbol: string, bars: Parameters<typeof calculateScreenerTechnicals>[0]) => {
    if (activeSignal.aborted || bars.length === 0) return;
    const technicals = calculateScreenerTechnicals(bars, { symbol, nowMs });
    if (technicals.perf1M != null && technicals.rsi14 != null) fulfilled.add(symbol);
    if (technicals.perf1M != null || technicals.rsi14 != null) onResult(symbol, technicals);
  };
  try {
    await Promise.all(chunkScreenerSymbols(symbols).map(async (batch) => {
      try {
        const params = new URLSearchParams({ symbols: batch.join(','), from: String(from), to: String(to) });
        const response = await fetch(`/api/markets/screener-history?${params}`, {
          signal: AbortSignal.any([activeSignal, AbortSignal.timeout(4000)]),
        });
        if (!response.ok) return;
        const payload = await response.json();
        for (let index = 0; index < batch.length && !activeSignal.aborted; index++) {
          if (index % 8 === 0) await yieldScreenerWork(activeSignal);
          const symbol = batch[index];
          publish(symbol, normalizeBars(payload?.series?.[symbol]));
        }
      } catch { /* A missing, slow or unavailable warm store falls back below. */ }
    }));
    const missing = symbols.filter((symbol) => !fulfilled.has(symbol));
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(4, missing.length) }, async () => {
      while (!activeSignal.aborted && cursor < missing.length) {
        const symbol = missing[cursor++];
        try {
          await yieldScreenerWork(activeSignal);
          const requestSignal = AbortSignal.any([activeSignal, AbortSignal.timeout(8000)]);
          const bars = await fetchBarsCached(symbol, 'D', from, to, requestSignal);
          publish(symbol, bars);
        } catch { /* Remaining symbols stay explicitly unavailable, never zero. */ }
      }
    }));
  } finally {
    clearTimeout(timer);
    deadline.abort();
  }
}
