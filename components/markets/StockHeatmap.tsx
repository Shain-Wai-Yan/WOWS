'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import ScreenerHeatmap from '@/components/markets/ScreenerHeatmap';
import {
  SCREENER_CURATED_SYMBOLS,
  CURATED_BASELINE_MARKET_CAPS,
} from '@/lib/markets/screener-universe';
import { SYMBOL_DIRECTORY, SECTORS as DIRECTORY_SECTORS } from '@/lib/seo/symbol-universe';
import { chunkScreenerSymbols } from '@/lib/markets/screener-symbols';
import { normalizeBars } from '@/lib/analytics/normalize';
import { calculateScreenerTechnicals, type ScreenerResult } from '@/lib/markets/tracked-screener';
import {
  normalizeStockSector,
  type HeatmapMetric,
  type HeatmapSizeMetric,
  type HeatmapUniverseSize,
} from '@/lib/market-engine/stock-heatmap-engine';

const SECTOR_MAP: Record<string, string> = Object.fromEntries(
  DIRECTORY_SECTORS.map((sector) => [sector.id, sector.label])
);

function createInitialStockRows(): ScreenerResult[] {
  return SCREENER_CURATED_SYMBOLS.map((symbol) => {
    const dir = SYMBOL_DIRECTORY.find((e) => e.symbol === symbol);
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

  const handleOpen = useCallback(
    (symbol: string) => {
      router.push(`/stocks/${encodeURIComponent(symbol)}`);
    },
    [router]
  );

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    const symbols = SCREENER_CURATED_SYMBOLS;

    // 1. Fetch live quotes (price, change, changePercent, volume)
    const quoteBatches = chunkScreenerSymbols(symbols);
    quoteBatches.forEach((batch) => {
      const params = new URLSearchParams({ symbols: batch.join(',') });
      fetch(`/api/markets/screener-quotes?${params}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((payload) => {
          if (cancelled || !payload?.quotes) return;
          setRows((current) =>
            current.map((row) => {
              const quote = payload.quotes[row.symbol];
              if (!quote) return row;
              return {
                ...row,
                price: quote.price ?? row.price,
                change: quote.change ?? row.change,
                changePercent: quote.changePercent ?? row.changePercent,
                volume: quote.volume ?? row.volume,
              };
            })
          );
        })
        .catch(() => {});
    });

    // 2. Fetch live fundamentals (server in-memory cached with 1-hr TTL)
    const fundBatches = chunkScreenerSymbols(symbols);
    fundBatches.forEach((batch) => {
      const params = new URLSearchParams({ symbols: batch.join(',') });
      fetch(`/api/markets/screener-fundamentals?${params}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((payload) => {
          if (cancelled || !payload?.fundamentals) return;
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

    // 3. Fetch history for RSI 14 and 1M performance from Turso cache
    const now = Math.floor(Date.now() / 1000);
    const historyBatches = chunkScreenerSymbols(symbols);
    historyBatches.forEach((batch) => {
      const params = new URLSearchParams({
        symbols: batch.join(','),
        from: String(now - 400 * 86400),
        to: String(now),
      });
      fetch(`/api/markets/screener-history?${params}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((payload) => {
          if (cancelled || !payload?.series) return;
          setRows((current) =>
            current.map((row) => {
              const bars = payload.series[row.symbol];
              if (!bars || !Array.isArray(bars.t) || bars.t.length === 0) return row;
              const normalized = normalizeBars(bars);
              const tech = calculateScreenerTechnicals(normalized, {
                symbol: row.symbol,
                nowMs: now * 1000,
              });
              return {
                ...row,
                rsi14: tech.rsi14 ?? row.rsi14,
                perf1M: tech.perf1M ?? row.perf1M,
                perf1W: tech.perf1W ?? row.perf1W,
                perf1Y: tech.perf1Y ?? row.perf1Y,
              };
            })
          );
        })
        .catch(() => {});
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  return (
    <ScreenerHeatmap
      rows={rows}
      onOpen={handleOpen}
      customHeight={customHeight}
      hideHeaderTitle={hideHeaderTitle}
      hideFullscreenButton={hideFullscreenButton}
      className={className}
      initialMetric={initialMetric}
      initialSizeBy={initialSizeBy}
      initialUniverseSize={initialUniverseSize}
    />
  );
}
