"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  AreaSeries,
  LineSeries,
  LineStyle,
  ColorType,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import type { PublicPerformancePoint } from "@/lib/paper-trading/types";
import { fmtPct, pnlColor } from "@/components/trade/format";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import { Activity, Zap } from "lucide-react";

const RANGES = [
  { key: "1D", label: "1D", ms: 24 * 3600 * 1000 },
  { key: "1W", label: "1W", ms: 7 * 24 * 3600 * 1000 },
  { key: "1M", label: "1M", ms: 30 * 24 * 3600 * 1000 },
  { key: "3M", label: "3M", ms: 90 * 24 * 3600 * 1000 },
  { key: "ALL", label: "ALL", ms: Infinity },
] as const;

type RangeKey = (typeof RANGES)[number]["key"];

interface TraderPerformanceChartProps {
  points: PublicPerformancePoint[];
  startingCash: number;
}

export default function TraderPerformanceChart({
  points,
  startingCash,
}: TraderPerformanceChartProps) {
  const [range, setRange] = useState<RangeKey>("ALL");
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const areaSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const peakSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);

  const theme = useResolvedTheme();
  const isDark = theme === "dark";

  // Filter points by selected range
  const filteredPoints = useMemo(() => {
    if (!points || points.length === 0) return [];
    if (range === "ALL") return points;
    const selectedRange = RANGES.find((r) => r.key === range);
    if (!selectedRange || selectedRange.ms === Infinity) return points;

    const cutoff = Date.now() - selectedRange.ms;
    const subset = points.filter((p) => p.t >= cutoff);
    if (subset.length < 2 && points.length >= 2) {
      return points.slice(-Math.min(points.length, 10));
    }
    return subset;
  }, [points, range]);

  const currentEquity = points.at(-1)?.equity ?? startingCash;
  const startEquity = filteredPoints[0]?.equity ?? startingCash;
  const rangeDelta = currentEquity - startEquity;
  const rangeDeltaPct = startEquity > 0 ? (rangeDelta / startEquity) * 100 : 0;
  const pnlTone = pnlColor(rangeDeltaPct);

  // Peak calculation for high-water mark line
  const peakEquity = useMemo(
    () => (filteredPoints.length ? Math.max(...filteredPoints.map((p) => p.equity)) : startingCash),
    [filteredPoints, startingCash]
  );

  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: isDark ? "#A6ADB9" : "#64748B",
        fontSize: 11,
        fontFamily: "var(--font-mono, monospace)",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: isDark ? "rgba(255, 255, 255, 0.04)" : "rgba(0, 0, 0, 0.05)" },
        horzLines: { color: isDark ? "rgba(255, 255, 255, 0.04)" : "rgba(0, 0, 0, 0.05)" },
      },
      crosshair: {
        vertLine: {
          color: "#f59e0b",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#1c1917" : "#ffffff",
        },
        horzLine: {
          color: "#f59e0b",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#1c1917" : "#ffffff",
        },
      },
      rightPriceScale: {
        borderColor: isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.08)",
        scaleMargins: { top: 0.15, bottom: 0.1 },
      },
      timeScale: {
        borderColor: isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.08)",
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: true,
      handleScale: true,
    });

    chartRef.current = chart;

    // Equity Area Series with vibrant colors
    const isProfit = rangeDeltaPct >= 0;
    const topColor = isProfit ? "rgba(16, 185, 129, 0.32)" : "rgba(244, 63, 94, 0.32)";
    const bottomColor = isProfit ? "rgba(16, 185, 129, 0.0)" : "rgba(244, 63, 94, 0.0)";
    const lineColor = isProfit ? "#10b981" : "#f43f5e";

    const areaSeries = chart.addSeries(AreaSeries, {
      topColor,
      bottomColor,
      lineColor,
      lineWidth: 2,
      priceFormat: {
        type: "price",
        precision: 2,
        minMove: 0.01,
      },
    });
    areaSeriesRef.current = areaSeries;

    // High Water Mark Peak Line (Gold/Amber)
    const peakSeries = chart.addSeries(LineSeries, {
      color: "#f59e0b",
      lineWidth: 1,
      lineStyle: LineStyle.Dotted,
      priceLineVisible: false,
      lastValueVisible: false,
    });
    peakSeriesRef.current = peakSeries;

    // Populate data
    const chartData = filteredPoints.map((p) => ({
      time: Math.floor(p.t / 1000) as UTCTimestamp,
      value: p.equity,
    }));

    // Deduplicate timestamps if any
    const uniqueData: { time: UTCTimestamp; value: number }[] = [];
    const seenTimes = new Set<number>();
    for (const d of chartData) {
      if (!seenTimes.has(d.time)) {
        seenTimes.add(d.time);
        uniqueData.push(d);
      }
    }
    uniqueData.sort((a, b) => (a.time as number) - (b.time as number));

    if (uniqueData.length > 0) {
      areaSeries.setData(uniqueData);

      // Running peak data
      let currentMax = uniqueData[0].value;
      const peakData = uniqueData.map((d) => {
        if (d.value > currentMax) currentMax = d.value;
        return { time: d.time, value: currentMax };
      });
      peakSeries.setData(peakData);

      chart.timeScale().fitContent();
    }

    // Resize observer
    const handleResize = () => {
      if (containerRef.current && chartRef.current) {
        chartRef.current.applyOptions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };

    window.addEventListener("resize", handleResize);
    handleResize();

    return () => {
      window.removeEventListener("resize", handleResize);
      chart.remove();
      chartRef.current = null;
    };
  }, [filteredPoints, isDark, rangeDeltaPct]);

  return (
    <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-5 sm:p-6 shadow-sm h-full flex flex-col">
      {/* ── Header & Range Controls ── */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--neu-rim-dark)]/25 pb-4 mb-4 shrink-0">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-text-muted font-bold">
              Realtime Equity Telemetry
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <h3 className="text-xl sm:text-3xl font-black font-mono tracking-tight text-text-primary">
              {currentEquity.toLocaleString(undefined, { style: "currency", currency: "USD" })}
            </h3>
            <span className={`text-xs sm:text-sm font-mono font-bold ${pnlTone}`}>
              {rangeDelta >= 0 ? "+" : ""}
              {rangeDelta.toLocaleString(undefined, { style: "currency", currency: "USD" })} ({fmtPct(rangeDeltaPct)})
            </span>
          </div>
        </div>

        {/* Range Buttons & High Water Mark Label */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-mono font-semibold text-amber-500">
            <Zap className="h-3.5 w-3.5" />
            <span>Peak: {peakEquity.toLocaleString(undefined, { style: "currency", currency: "USD" })}</span>
          </div>

          {/* Segmented Range Controls */}
          <div className="flex items-center rounded-xl border border-[var(--neu-rim)]/50 bg-[var(--neu-surface-raised)]/70 p-1 gap-1">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRange(r.key)}
                className={`px-3 py-1 text-xs font-mono font-semibold rounded-lg transition-all cursor-pointer ${
                  range === r.key
                    ? "bg-[var(--neu-surface)] text-amber-500 font-bold shadow-xs"
                    : "text-text-muted hover:text-text-primary hover:bg-[var(--neu-surface)]/40"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Chart Canvas Area ── */}
      <div className="flex-1 min-h-[300px] w-full relative">
        <style>{`
          .tv-lightweight-charts-watermark, a[title="TradingView"], #tv-attr-logo {
            display: none !important;
          }
        `}</style>
        <div ref={containerRef} className="h-full w-full" />

        {/* Zero state fallback if account has only 1 sample */}
        {filteredPoints.length <= 1 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[var(--neu-surface)]/80 backdrop-blur-xs text-center p-4">
            <Activity className="h-8 w-8 text-amber-500 mb-2 animate-pulse" />
            <div className="text-sm font-bold text-text-primary">Awaiting Execution Data</div>
            <p className="text-xs text-text-muted mt-1 max-w-xs font-mono">
              A continuous return curve is synthesized as real executed orders are recorded.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
