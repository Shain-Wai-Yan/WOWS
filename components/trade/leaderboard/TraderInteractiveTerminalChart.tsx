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

interface TraderInteractiveTerminalChartProps {
  points: PublicPerformancePoint[];
  startingCash: number;
}

export default function TraderInteractiveTerminalChart({
  points,
  startingCash,
}: TraderInteractiveTerminalChartProps) {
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
        textColor: isDark ? "#A6ADB9" : "#5A6472",
        fontSize: 11,
        fontFamily: "var(--font-mono, monospace)",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: isDark ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.04)" },
        horzLines: { color: isDark ? "rgba(255, 255, 255, 0.03)" : "rgba(0, 0, 0, 0.04)" },
      },
      crosshair: {
        vertLine: {
          color: "#f59e0b",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#18181b" : "#ffffff",
        },
        horzLine: {
          color: "#f59e0b",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#18181b" : "#ffffff",
        },
      },
      rightPriceScale: {
        borderColor: isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.06)",
        scaleMargins: { top: 0.15, bottom: 0.1 },
      },
      timeScale: {
        borderColor: isDark ? "rgba(255, 255, 255, 0.06)" : "rgba(0, 0, 0, 0.06)",
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: true,
      handleScale: true,
    });

    chartRef.current = chart;

    // Equity Area Series
    const isProfit = rangeDeltaPct >= 0;
    const topColor = isProfit ? "rgba(16, 185, 129, 0.28)" : "rgba(244, 63, 94, 0.28)";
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

    // High Water Mark Peak Line
    const peakSeries = chart.addSeries(LineSeries, {
      color: "#eab308",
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
    <div className="rounded-3xl border border-hairline/80 bg-surface-1/75 backdrop-blur-xl p-4 sm:p-5 shadow-xs h-full flex flex-col">
      {/* Header & Range Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline/70 pb-3.5 mb-3.5 shrink-0">
        <div>
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-zinc-400 dark:text-zinc-500 font-medium">
              Realtime Equity Telemetry
            </span>
          </div>
          <div className="flex items-baseline gap-2 sm:gap-2.5">
            <h3 className="text-xl sm:text-2xl font-bold font-mono tracking-tight text-foreground">
              {currentEquity.toLocaleString(undefined, { style: "currency", currency: "USD" })}
            </h3>
            <span className={`text-xs font-mono font-semibold ${pnlTone}`}>
              {rangeDelta >= 0 ? "+" : ""}
              {rangeDelta.toLocaleString(undefined, { style: "currency", currency: "USD" })} ({fmtPct(rangeDeltaPct)})
            </span>
          </div>
        </div>

        {/* Range Buttons & High Water Mark Label */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-2/60 border border-hairline text-[11px] font-mono text-zinc-400">
            <Zap className="h-3 w-3 text-amber-500" />
            <span>Peak: {peakEquity.toLocaleString(undefined, { style: "currency", currency: "USD" })}</span>
          </div>

          {/* Apple-style Segmented Range Controls */}
          <div className="flex items-center rounded-xl bg-surface-2/80 p-0.5 border border-hairline/80">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRange(r.key)}
                className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-lg transition-all cursor-pointer ${
                  range === r.key
                    ? "bg-surface-1 text-foreground shadow-xs"
                    : "text-zinc-400 hover:text-foreground"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart Canvas Area */}
      <div className="flex-1 min-h-[280px] w-full relative">
        <style>{`
          .tv-lightweight-charts-watermark, a[title="TradingView"], #tv-attr-logo {
            display: none !important;
          }
        `}</style>
        <div ref={containerRef} className="h-full w-full" />

        {/* Zero state fallback if account has only 1 sample */}
        {filteredPoints.length <= 1 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-1/60 backdrop-blur-xs text-center p-4">
            <Activity className="h-8 w-8 text-amber-500 mb-2 animate-pulse" />
            <div className="text-sm font-bold text-foreground">Awaiting Execution Data</div>
            <p className="text-xs text-zinc-400 mt-1 max-w-xs">
              A continuous return curve is synthesized as real executed orders are recorded.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
