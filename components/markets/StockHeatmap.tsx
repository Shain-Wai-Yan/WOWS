'use client';

import { useState, useEffect, useCallback, useRef, startTransition } from 'react';
import { useRouter } from 'next/navigation';
import ScreenerHeatmap from '@/components/markets/ScreenerHeatmap';
import {
  SCREENER_CURATED_SYMBOLS,
  CURATED_BASELINE_MARKET_CAPS,
} from '@/lib/markets/screener-universe';
import { SYMBOL_DIRECTORY, SECTORS as DIRECTORY_SECTORS } from '@/lib/seo/symbol-universe';
import { chunkScreenerSymbols } from '@/lib/markets/screener-symbols';
import type { ScreenerResult } from '@/lib/markets/tracked-screener';
import { loadStockHeatmapHistory } from '@/lib/markets/stock-heatmap-history';
import {
  normalizeStockSector,
  type HeatmapMetric,
  type HeatmapSizeMetric,
  type HeatmapUniverseSize,
} from '@/lib/market-engine/stock-heatmap-engine';

const DIRECTORY_BY_SYMBOL = new Map(SYMBOL_DIRECTORY.map((entry) => [entry.symbol, entry]));
const SECTOR_MAP: Record<string, string> = Object.fromEntries(
  DIRECTORY_SECTORS.map((sector) => [sector.id, sector.label])
);

function createInitialStockRows(): ScreenerResult[] {
  return SCREENER_CURATED_SYMBOLS.map((symbol) => {
    const dir = DIRECTORY_BY_SYMBOL.get(symbol);
    const sector = dir ? SECTOR_MAP[dir.sector] ?? 'Unknown' : 'Unknown';
    return {
      symbol,
      name: dir?.name ?? symbol,
      source: 'curated',
      instrumentType: 'stock',
      price: null,
      change: null,
      changePercent: null,
      volume: null,
      relativeVolume: null,
      rsi14: null,
      sma50: null,
      sma200: null,
      smaRelationship: 'unavailable',
      freshCrossover: null,
      distanceFrom52WeekHigh: null,
      distanceFrom52WeekLow: null,
      marketCap: CURATED_BASELINE_MARKET_CAPS[symbol] ?? null,
      peRatio: null,
      eps: null,
      epsGrowthYoY: null,
      dividendYield: null,
      sector,
      exchange: dir?.exchange ?? 'NASDAQ',
      currency: 'USD',
      perf1W: null,
      perf1M: null,
      perf3M: null,
      perf6M: null,
      perf1Y: null,
      volatility: null,
      technicalRating: 'Unavailable',
      completedThrough: null,
      freshness: 'missing',
    };
  });
}

export interface StockHeatmapProps {
  embedded?: boolean;
  onSelectSymbol?: (symbol: string) => void;
  customHeight?: number;
  hideHeaderTitle?: boolean;
  hideFullscreenButton?: boolean;
  className?: string;
  initialMetric?: HeatmapMetric;
  initialSizeBy?: HeatmapSizeMetric;
  initialUniverseSize?: HeatmapUniverseSize;
}

/**
 * Self-contained stock market heatmap console.
 * Pre-seeded with baseline institutional valuations on frame 0 for instant layout,
 * then hydrates live quotes, server-cached fundamentals, and technical indicators.
 */
export default function StockHeatmap({
  embedded = false,
  onSelectSymbol,
  customHeight,
  hideHeaderTitle = false,
  hideFullscreenButton = false,
  className,
  initialMetric = 'overview',
  initialSizeBy = 'marketCap',
  initialUniverseSize = 'all',
}: StockHeatmapProps) {
  const router = useRouter();
  const [rows, setRows] = useState<ScreenerResult[]>(() => createInitialStockRows());
  const [sampleData, setSampleData] = useState(false);
  const [quotesUnavailable, setQuotesUnavailable] = useState(false);
  const [quotesRetrying, setQuotesRetrying] = useState(false);
  const [quoteAttempt, setQuoteAttempt] = useState(0);
  const [metric, setMetric] = useState(initialMetric);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const completedHistory = useRef(new Set<string>());
  const needsHistory = metric === 'performance' || metric === 'technicals';

  useEffect(() => {
    if (!needsHistory) { setHistoryLoading(false); return; }
    const controller = new AbortController();
    const symbols = SCREENER_CURATED_SYMBOLS.filter((symbol) => !completedHistory.current.has(symbol))
      .sort((a, b) => (CURATED_BASELINE_MARKET_CAPS[b] ?? 0) - (CURATED_BASELINE_MARKET_CAPS[a] ?? 0));
    if (!symbols.length) { setHistoryLoading(false); return; }
    setHistoryLoading(true);
    void loadStockHeatmapHistory(symbols, {
      signal: controller.signal,
      onResult: (symbol, technicals) => {
        if (controller.signal.aborted) return;
        if (technicals.perf1M != null && technicals.rsi14 != null) completedHistory.current.add(symbol);
        startTransition(() => setRows((current) => controller.signal.aborted ? current : current.map((row) => row.symbol !== symbol ? row : {
          ...row, rsi14: technicals.rsi14 ?? row.rsi14, perf1M: technicals.perf1M ?? row.perf1M,
          perf1W: technicals.perf1W ?? row.perf1W,
        })));
      },
    }).finally(() => { if (!controller.signal.aborted) setHistoryLoading(false); });
    return () => controller.abort();
  }, [needsHistory, historyAttempt]);

  const historyCoverage = rows.filter((row) => metric === 'performance' ? row.perf1M != null : row.rsi14 != null).length;
  const historyLabel = metric === 'performance' ? '1M' : 'RSI';

  const handleOpen = useCallback(
    (symbol: string) => {
      if (onSelectSymbol) return onSelectSymbol(symbol);
      router.push(`/stocks/${encodeURIComponent(symbol)}`);
    },
    [router, onSelectSymbol]
  );

  useEffect(() => {
    const controller = new AbortController();

    const quoteBatches = chunkScreenerSymbols(SCREENER_CURATED_SYMBOLS);
    void Promise.allSettled(quoteBatches.map(async (batch) => {
      const params = new URLSearchParams({ symbols: batch.join(',') });
      const response = await fetch(`/api/markets/screener-quotes?${params}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`Heatmap quote request failed (${response.status})`);
      const { quotes } = await response.json();
      if (controller.signal.aborted) return;
      if (!quotes || !batch.some((symbol) => Number.isFinite(quotes[symbol]?.price) && quotes[symbol].price > 0)) {
        throw new Error('Heatmap quote batch contained no quotes');
      }
      if (response.headers.get('X-WOWS-Market-Data') === 'sample') setSampleData(true);
      setRows((current) => current.map((row) => {
        const quote = quotes[row.symbol];
        if (!quote) return row;
        return {
          ...row,
          price: quote.price ?? row.price,
          change: quote.change ?? row.change,
          changePercent: quote.changePercent ?? row.changePercent,
          volume: quote.volume ?? row.volume,
        };
      }));
    })).then((results) => {
      if (!controller.signal.aborted) {
        setQuotesUnavailable(results.some((result) => result.status === 'rejected'));
        setQuotesRetrying(false);
      }
    });

    return () => controller.abort();
  }, [quoteAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    const fundBatches = chunkScreenerSymbols(SCREENER_CURATED_SYMBOLS);
    fundBatches.forEach((batch) => {
      const params = new URLSearchParams({ symbols: batch.join(',') });
      fetch(`/api/markets/screener-fundamentals?${params}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((payload) => {
          if (controller.signal.aborted || !payload?.fundamentals) return;
          setRows((current) =>
            current.map((row) => {
              const fund = payload.fundamentals[row.symbol];
              if (!fund) return row;
              return {
                ...row,
                marketCap: fund.marketCap ?? row.marketCap,
                peRatio: fund.peRatio ?? row.peRatio,
                eps: fund.eps ?? row.eps,
                epsGrowthYoY: fund.epsGrowthYoY ?? row.epsGrowthYoY,
                dividendYield: fund.dividendYield ?? row.dividendYield,
                sector:
                  row.sector && row.sector !== 'Unknown'
                    ? row.sector
                    : fund.industry
                      ? normalizeStockSector(fund.industry)
                      : row.sector,
              };
            })
          );
        })
        .catch(() => {});
    });

    return () => controller.abort();
  }, []);

  return (
    <ScreenerHeatmap
      embedded={embedded}
      rows={rows}
      sampleData={sampleData}
      onOpen={handleOpen}
      customHeight={customHeight}
      hideHeaderTitle={hideHeaderTitle}
      hideFullscreenButton={hideFullscreenButton}
      className={className}
      metric={metric}
      onMetricChange={setMetric}
      dataStatus={needsHistory ? {
        message: historyLoading ? `Loading ${historyLabel} · ${historyCoverage}/${rows.length}` : `${historyLabel} ${historyCoverage}/${rows.length} available`,
        loading: historyLoading,
        onRetry: !historyLoading && historyCoverage < rows.length ? () => setHistoryAttempt((attempt) => attempt + 1) : undefined,
      } : quotesUnavailable ? {
        message: quotesRetrying ? 'Retrying quotes…' : 'Some quotes are unavailable. Showing available data.',
        loading: quotesRetrying,
        onRetry: quotesRetrying ? undefined : () => {
          setQuotesRetrying(true);
          setQuoteAttempt((attempt) => attempt + 1);
        },
        retryLabel: 'Retry heatmap quotes',
      } : undefined}
      initialSizeBy={initialSizeBy}
      initialUniverseSize={initialUniverseSize}
    />
  );
}
