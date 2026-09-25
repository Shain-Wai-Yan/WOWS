'use client';

import React, { useMemo } from 'react';
import type { CryptoVenue } from '../../lib/market-engine/types';
import { useOrderBook } from '../../hooks/useOrderBook';

export interface MarketDepthVisualizerProps {
  venue: CryptoVenue;
  symbol: string;
  className?: string;
}

function formatAxisPrice(val: number): string {
  if (val >= 1000) return `${(val / 1000).toFixed(1)}K`;
  return val.toFixed(1);
}

export const MarketDepthVisualizer: React.FC<MarketDepthVisualizerProps> = ({
  venue,
  symbol,
  className = '',
}) => {
  const { snapshot, status } = useOrderBook({ venue, symbol, depthLimit: 20 });

  // Calculate cumulative stepped curves for bids and asks
  const chartData = useMemo(() => {
    if (!snapshot || (snapshot.bids.length === 0 && snapshot.asks.length === 0)) {
      return null;
    }

    // Sort bids ascending by price so it draws from far-left (lowest bid, highest cumulative) to center (highest bid, lowest cumulative)
    const bidsSorted = [...snapshot.bids].sort((a, b) => a.price - b.price);
    // Sort asks ascending by price so it draws from center (lowest ask, lowest cumulative) to far-right (highest ask, highest cumulative)
    const asksSorted = [...snapshot.asks].sort((a, b) => a.price - b.price);

    const maxCumulative = Math.max(
      ...snapshot.bids.map((b) => b.cumulative),
      ...snapshot.asks.map((a) => a.cumulative),
      1,
    );

    const minPrice = bidsSorted.length > 0 ? bidsSorted[0].price : snapshot.midPrice * 0.99;
    const maxPrice = asksSorted.length > 0 ? asksSorted[asksSorted.length - 1].price : snapshot.midPrice * 1.01;
    const priceRange = maxPrice - minPrice || 1;

    return {
      bids: bidsSorted,
      asks: asksSorted,
      midPrice: snapshot.midPrice,
      spread: snapshot.spread,
      spreadPercent: snapshot.spreadPercent,
      maxCumulative,
      minPrice,
      maxPrice,
      priceRange,
    };
  }, [snapshot]);

  if (!chartData || status === 'platform_restricted' || status === 'geo_blocked') {
    return (
      <div className={`flex flex-col items-center justify-center p-8 text-text-secondary gap-2 h-full bg-surface-1 font-mono text-xs ${className}`}>
        {status === 'platform_restricted' ? (
          <>
            <span className="text-[10px] px-2 py-0.5 rounded bg-surface-3 text-text-secondary border border-hairline uppercase font-semibold">
              Desktop Only
            </span>
            <span className="text-text-secondary text-[11px]">Depth chart unavailable for browser Coinbase</span>
          </>
        ) : status === 'geo_blocked' ? (
          <>
            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 uppercase font-semibold">
              Geo Restricted
            </span>
            <span className="text-text-secondary text-[11px]">Depth stream blocked by regional restriction</span>
          </>
        ) : (
          <>
            <span className="animate-pulse text-text-primary font-medium">Aggregating L2 Market Depth...</span>
            <span className="text-[10px] text-text-secondary font-mono">{venue.toUpperCase()} · {symbol}</span>
          </>
        )}
      </div>
    );
  }

  // ViewBox dimensions
  const width = 800;
  const height = 300;
  const paddingBottom = 30;
  const paddingLeft = 45;
  const paddingTop = 25;
  const plotWidth = width - paddingLeft - 20;
  const plotHeight = height - paddingTop - paddingBottom;

  const toX = (price: number) => {
    return paddingLeft + ((price - chartData.minPrice) / chartData.priceRange) * plotWidth;
  };

  const toY = (cum: number) => {
    return paddingTop + plotHeight - (cum / chartData.maxCumulative) * plotHeight;
  };

  const midX = toX(chartData.midPrice);

  // Build Stepped SVG path for Bids
  let bidsPath = `M ${paddingLeft} ${paddingTop + plotHeight} `;
  let prevX = paddingLeft;
  let prevY = paddingTop + plotHeight;

  for (const b of chartData.bids) {
    const x = toX(b.price);
    const y = toY(b.cumulative);
    bidsPath += `L ${prevX} ${y} L ${x} ${y} `;
    prevX = x;
    prevY = y;
  }
  bidsPath += `L ${midX} ${paddingTop + plotHeight} Z`;

  // Build Stepped SVG path for Asks
  let asksPath = `M ${midX} ${paddingTop + plotHeight} `;
  prevX = midX;
  prevY = paddingTop + plotHeight;

  for (const a of chartData.asks) {
    const x = toX(a.price);
    const y = toY(a.cumulative);
    asksPath += `L ${x} ${prevY} L ${x} ${y} `;
    prevX = x;
    prevY = y;
  }
  asksPath += `L ${toX(chartData.maxPrice)} ${paddingTop + plotHeight} Z`;

  // Axis grid ticks
  const yTicks = [0, 0.25, 0.5, 0.75, 1.0].map((frac) => ({
    val: chartData.maxCumulative * frac,
    y: paddingTop + plotHeight - frac * plotHeight,
  }));

  const xTicks = [
    chartData.minPrice,
    chartData.minPrice + chartData.priceRange * 0.25,
    chartData.midPrice,
    chartData.minPrice + chartData.priceRange * 0.75,
    chartData.maxPrice,
  ];

  return (
    <div className={`relative flex flex-col h-full bg-surface-1 text-text-primary select-none overflow-hidden font-mono ${className}`}>
      {/* ── Top Header Spread Pill (Matching Image 2: 5.0300 (0.006%)) ── */}
      <div className="absolute top-2 inset-x-0 flex items-center justify-center pointer-events-none z-10">
        <div className="text-[11px] font-bold text-text-primary bg-surface-1 px-3 py-0.5 rounded border border-hairline shadow-xs">
          <span>{chartData.spread.toFixed(4)}</span>{' '}
          <span className="text-text-secondary font-medium">({chartData.spreadPercent.toFixed(3)}%)</span>
        </div>
      </div>

      {/* ── SVG Depth Chart ── */}
      <div className="flex-1 w-full h-full min-h-0">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full" preserveAspectRatio="none">
          <defs>
            {/* Green gradient fill for bids */}
            <linearGradient id="bidsGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
            {/* Red gradient fill for asks */}
            <linearGradient id="asksGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#ef4444" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Horizontal grid lines and Y-axis labels */}
          {yTicks.map((t, idx) => (
            <g key={`y-${idx}`}>
              <line
                x1={paddingLeft}
                y1={t.y}
                x2={width - 20}
                y2={t.y}
                className="stroke-line"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <text
                x={paddingLeft - 8}
                y={t.y + 3}
                fontSize="9"
                textAnchor="end"
                className="font-mono fill-text-secondary"
              >
                {t.val >= 1000 ? `${(t.val / 1000).toFixed(0)}K` : t.val.toFixed(1)}
              </text>
            </g>
          ))}

          {/* Stepped Area Fill: Bids */}
          <path d={bidsPath} fill="url(#bidsGradient)" />
          {/* Stepped Stroke Outline: Bids */}
          <path
            d={bidsPath.replace(/Z$/, '')}
            fill="none"
            className="stroke-emerald-600 dark:stroke-emerald-400"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Stepped Area Fill: Asks */}
          <path d={asksPath} fill="url(#asksGradient)" />
          {/* Stepped Stroke Outline: Asks */}
          <path
            d={asksPath.replace(/Z$/, '')}
            fill="none"
            className="stroke-rose-600 dark:stroke-rose-400"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          {/* Mid price center vertical dashed line */}
          <line
            x1={midX}
            y1={paddingTop}
            x2={midX}
            y2={paddingTop + plotHeight}
            className="stroke-line-strong"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Bottom X-axis price labels */}
          {xTicks.map((p, idx) => {
            const x = toX(p);
            return (
              <text
                key={`x-${idx}`}
                x={x}
                y={height - 8}
                fontSize="9"
                textAnchor="middle"
                className="font-mono fill-text-secondary"
              >
                {formatAxisPrice(p)}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export default MarketDepthVisualizer;
