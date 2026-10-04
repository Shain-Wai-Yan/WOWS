"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  createChart,
  AreaSeries,
  LineStyle,
  ColorType,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
  type Time,
  type IPriceLine,
  createSeriesMarkers,
  type ISeriesMarkersPluginApi,
  HistogramSeries,
  LineSeries,
  type HistogramData,
  type LineData,
  type SeriesMarker,
} from "lightweight-charts";
import type { EquityPoint, TradeDTO } from "@/lib/paper-trading/types";
import { fmtUSD, fmtPct, pnlColor } from "@/components/trade/format";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import { TrendingUp, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchBarsCached } from "@/lib/analytics/cache";
import { buildBenchmarkSeries, type BenchmarkSeries } from "@/lib/analytics/benchmark";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const RANGES = [
  { key: "1D", label: "1D", ms: 24 * 3600 * 1000 },
  { key: "1W", label: "1W", ms: 7 * 24 * 3600 * 1000 },
  { key: "1M", label: "1M", ms: 30 * 24 * 3600 * 1000 },
  { key: "3M", label: "3M", ms: 90 * 24 * 3600 * 1000 },
  { key: "1Y", label: "1Y", ms: 365 * 24 * 3600 * 1000 },
  { key: "ALL", label: "ALL", ms: Infinity },
] as const;

type RangeKey = (typeof RANGES)[number]["key"];

interface EquityCurveProps {
  points: EquityPoint[];
  startingCash: number;
  trades?: TradeDTO[];
  onOpenTicket?: () => void;
}

export default function EquityCurve({
  points,
  startingCash,
  trades = [],
  onOpenTicket,
}: EquityCurveProps) {
  const [range, setRange] = useState<RangeKey>("ALL");
  const [showTradeMarkers, setShowTradeMarkers] = useState(false);
  const [chartGeneration, setChartGeneration] = useState(0);
  const [benchmark, setBenchmark] = useState<'' | 'SPY' | 'QQQ' | 'BTCUSDT'>('');
  const [benchmarkData, setBenchmarkData] = useState<BenchmarkSeries | null>(null);
  const [benchmarkLoading, setBenchmarkLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const smaSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const peakSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const benchmarkSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const histogramSeriesRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const baselineRef = useRef<IPriceLine | null>(null);

  const theme = useResolvedTheme() ?? "dark";
  const isDark = theme === "dark";

  // Normalize before handing data to lightweight-charts. Refreshes can briefly
  // combine old and new snapshots, so sorting and second-level de-duplication
  // keeps every redraw valid and deterministic.
  const normalizedPoints = useMemo(() => {
    const bySecond = new Map<number, EquityPoint>();
    for (const point of points ?? []) {
      if (!Number.isFinite(point.t) || !Number.isFinite(point.equity)) continue;
      bySecond.set(Math.floor(point.t / 1000), point);
    }
    return [...bySecond.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, point]) => point);
  }, [points]);

  // Prepare the complete local series once. Range buttons select a slice of
  // this data below instead of zooming over unrelated all-time points.
  const allFormattedPoints = useMemo(() => {
    if (normalizedPoints.length === 0) return [];

    let formatted = normalizedPoints.map((point) => ({
      time: Math.floor(point.t / 1000) as UTCTimestamp,
      value: point.equity,
    }));

    // lightweight-charts needs at least 2 points to draw a line. If all points
    // happened in the exact same second, we get 1 point and the chart is blank.
    if (formatted.length === 1) {
      formatted = [
        { time: (formatted[0].time - 60) as UTCTimestamp, value: startingCash },
        formatted[0]
      ];
    }
    
    return formatted;
  }, [normalizedPoints, startingCash]);
  const latestPointsRef = useRef(allFormattedPoints);
  latestPointsRef.current = allFormattedPoints;

  const hasChartData = allFormattedPoints.length >= 2;

  const lastPoint = normalizedPoints[normalizedPoints.length - 1];
  const currentEquity = lastPoint?.equity ?? startingCash;
  const currentPnl = currentEquity - startingCash;
  const currentReturnPct = startingCash > 0 ? (currentPnl / startingCash) * 100 : 0;
  const isProfitable = currentEquity >= startingCash;
  const profitabilityRef = useRef(isProfitable);
  const benchmarkDataRef = useRef<BenchmarkSeries | null>(null);
  benchmarkDataRef.current = benchmarkData;
  useEffect(() => {
    profitabilityRef.current = isProfitable;
  }, [isProfitable]);

  const [hoverState, setHoverState] = useState<{
    equity: number;
    pnl: number;
    returnPct: number;
    tradePnl?: number;
    matchingTrades?: TradeDTO[];
    time: string;
  } | null>(null);

  const tradesRef = useRef(trades);
  useEffect(() => {
    tradesRef.current = trades;
  }, [trades]);

  useEffect(() => {
    if (!benchmark || normalizedPoints.length < 2) {
      setBenchmarkData(null);
      setBenchmarkLoading(false);
      return;
    }
    let active = true;
    setBenchmarkLoading(true);
    const from = Math.floor(normalizedPoints[0].t / 1000) - 86_400;
    const to = Math.floor(Date.now() / 1000);
    fetchBarsCached(benchmark, '1D', from, to)
      .then((bars) => { if (active) setBenchmarkData(buildBenchmarkSeries(normalizedPoints, bars, benchmark)); })
      .catch(() => { if (active) setBenchmarkData(null); })
      .finally(() => { if (active) setBenchmarkLoading(false); });
    return () => { active = false; };
  }, [benchmark, normalizedPoints]);

  // Initialize and mount chart
  useEffect(() => {
    if (!containerRef.current || !hasChartData) return;

    const bg = "transparent";
    const textColor = isDark ? "#71717A" : "#71717A"; 
    const gridColor = isDark ? "#1E2028" : "#E4E4E7"; 
    const crosshairColor = isDark ? "#52525B" : "#A1A1AA";
    const lineColor = profitabilityRef.current ? "#10B981" : "#F43F5E";
    const topColor = profitabilityRef.current ? "rgba(16, 185, 129, 0.28)" : "rgba(244, 63, 94, 0.28)";
    const bottomColor = profitabilityRef.current ? "rgba(16, 185, 129, 0.0)" : "rgba(244, 63, 94, 0.0)";

    const chart = createChart(containerRef.current, {
      width: containerRef.current.clientWidth,
      height: 400,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: textColor,
        fontSize: 11,
        fontFamily: "var(--font-geist-mono), monospace",
        attributionLogo: false,
      },
      grid: {
        vertLines: { color: gridColor, style: LineStyle.Dotted },
        horzLines: { color: gridColor, style: LineStyle.Dotted },
      },
      crosshair: {
        mode: 1, // CrosshairMode.Magnet
        vertLine: {
          color: crosshairColor,
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#27272A" : "#E4E4E7",
        },
        horzLine: {
          color: crosshairColor,
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: isDark ? "#27272A" : "#E4E4E7",
        },
      },
      rightPriceScale: {
        borderColor: gridColor,
        scaleMargins: { top: 0.15, bottom: 0.15 },
        borderVisible: false,
      },
      timeScale: {
        borderColor: gridColor,
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
      kineticScroll: { touch: true, mouse: true },
    });

    const series = chart.addSeries(AreaSeries, {
      lineColor: lineColor,
      topColor: topColor,
      bottomColor: bottomColor,
      lineWidth: 2,
      priceFormat: {
        type: "custom",
        formatter: (price: number) => fmtUSD(price),
      },
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 4,
      crosshairMarkerBorderColor: lineColor,
      crosshairMarkerBackgroundColor: isDark ? "#09090B" : "#FFFFFF",
    });

    const histogramSeries = chart.addSeries(HistogramSeries, {
      priceScaleId: "histogram",
      priceFormat: {
        type: "custom",
        formatter: (price: number) => fmtUSD(price),
      },
    });

    // Strategy Report Histogram Overlay (for individual trade PnL)
    chart.priceScale("histogram").applyOptions({
      scaleMargins: {
        top: 0.75, // Keeps it strictly in the bottom 25% of the chart
        bottom: 0,
      },
      borderVisible: false,
    });

    const smaSeries = chart.addSeries(LineSeries, {
      color: "rgba(234, 179, 8, 0.7)", // yellow-500
      lineWidth: 1,
      lineStyle: LineStyle.Solid,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const peakSeries = chart.addSeries(LineSeries, {
      color: isDark ? "rgba(244, 63, 94, 0.5)" : "rgba(244, 63, 94, 0.5)", // rose-500
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    });

    const benchmarkSeries = chart.addSeries(LineSeries, {
      color: "#3b82f6",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      visible: false,
      priceFormat: { type: 'custom', formatter: (value: number) => `${value >= 0 ? '+' : ''}${value.toFixed(2)}%` },
    });

    if (startingCash > 0) {
      baselineRef.current = series.createPriceLine({
        price: startingCash,
        color: isDark ? "rgba(113, 113, 122, 0.4)" : "rgba(161, 161, 170, 0.4)",
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: "Baseline",
      });
    }

    chart.subscribeCrosshairMove((param) => {
      if (
        !param.time ||
        param.point === undefined ||
        param.point.x < 0 ||
        param.point.x > containerRef.current!.clientWidth ||
        param.point.y < 0 ||
        param.point.y > containerRef.current!.clientHeight
      ) {
        setHoverState(null);
        return;
      }

      // Check main Area series
      const dataPoint = param.seriesData.get(series) as LineData<Time> | undefined;
      // Also check histogram series if needed
      const histPoint = param.seriesData.get(histogramSeries) as HistogramData<Time> | undefined;

      if (dataPoint && typeof dataPoint.value === "number") {
        const comparison = benchmarkDataRef.current;
        const alignedEquity = comparison?.portfolioEquity.find((point) => point.time === (param.time as number))?.value;
        const val = alignedEquity ?? dataPoint.value;
        const pnl = val - startingCash;
        const returnPct = startingCash > 0 ? (pnl / startingCash) * 100 : 0;
        const dateObj = new Date((param.time as number) * 1000);
        
        let tradePnl = 0;
        if (histPoint && typeof histPoint.value === "number") {
          tradePnl = histPoint.value;
        }

        const matchingTrades = tradesRef.current.filter(
          (t) => Math.floor(new Date(t.executedAt).getTime() / 1000) === (param.time as number)
        );

        setHoverState({
          equity: val,
          pnl,
          returnPct,
          tradePnl,
          matchingTrades,
          time: dateObj.toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      }
    });

    chartRef.current = chart;
    seriesRef.current = series;
    smaSeriesRef.current = smaSeries;
    peakSeriesRef.current = peakSeries;
    benchmarkSeriesRef.current = benchmarkSeries;
    histogramSeriesRef.current = histogramSeries;
    setChartGeneration((generation) => generation + 1);

    const resizeObserver = new ResizeObserver((entries) => {
      if (entries[0] && chartRef.current) {
        chartRef.current.applyOptions({
          width: entries[0].contentRect.width,
          height: entries[0].contentRect.height,
        });
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      smaSeriesRef.current = null;
      peakSeriesRef.current = null;
      benchmarkSeriesRef.current = null;
      histogramSeriesRef.current = null;
      markersPluginRef.current = null;
      baselineRef.current = null;
    };
  }, [hasChartData, isDark, startingCash]);

  // Apply theme and profitability styles dynamically without destroying chart
  useEffect(() => {
    if (!chartRef.current || !seriesRef.current) return;

    const bg = "transparent";
    const textColor = isDark ? "#71717A" : "#71717A"; 
    const gridColor = isDark ? "#1E2028" : "#E4E4E7"; 
    const crosshairColor = isDark ? "#52525B" : "#A1A1AA";
    const lineColor = isProfitable ? "#10B981" : "#F43F5E"; 
    const topColor = isProfitable ? "rgba(16, 185, 129, 0.28)" : "rgba(244, 63, 94, 0.28)";
    const bottomColor = isProfitable ? "rgba(16, 185, 129, 0.0)" : "rgba(244, 63, 94, 0.0)";

    chartRef.current.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: textColor,
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      crosshair: {
        vertLine: { color: crosshairColor, labelBackgroundColor: isDark ? "#27272A" : "#E4E4E7" },
        horzLine: { color: crosshairColor, labelBackgroundColor: isDark ? "#27272A" : "#E4E4E7" },
      },
      rightPriceScale: { borderColor: gridColor },
      timeScale: { borderColor: gridColor },
    });

    seriesRef.current.applyOptions({
      lineColor: lineColor,
      topColor: topColor,
      bottomColor: bottomColor,
      crosshairMarkerBackgroundColor: isDark ? "#09090B" : "#FFFFFF",
    });

    if (baselineRef.current) {
      baselineRef.current.applyOptions({
        price: startingCash,
        color: isDark ? "rgba(113, 113, 122, 0.4)" : "rgba(161, 161, 170, 0.4)",
      });
    }
  }, [isDark, isProfitable, startingCash]);

  // Keep the complete series in the chart. The range selector controls the
  // opening viewport below; retaining older points is what makes horizontal
  // scrolling and zooming possible after choosing 1D or 1W.
  useEffect(() => {
    if (!seriesRef.current || !chartRef.current) return;

    const histogramSeries = histogramSeriesRef.current;
    const comparison = benchmarkData;
    if (comparison && baselineRef.current) {
      seriesRef.current.removePriceLine(baselineRef.current);
      baselineRef.current = null;
    } else if (!comparison && !baselineRef.current && startingCash > 0) {
      baselineRef.current = seriesRef.current.createPriceLine({
        price: startingCash, color: "rgba(113, 113, 122, 0.4)", lineWidth: 1,
        lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: "Baseline",
      });
    }
    seriesRef.current.setData(comparison ? comparison.portfolio.map((point) => ({ time: point.time as UTCTimestamp, value: point.value })) : allFormattedPoints);
    seriesRef.current.applyOptions({
      priceFormat: comparison
        ? { type: 'custom', formatter: (value: number) => `${value >= 0 ? '+' : ''}${value.toFixed(2)}%` }
        : { type: 'custom', formatter: (price: number) => fmtUSD(price) },
    });
    benchmarkSeriesRef.current?.setData(comparison ? comparison.benchmarkPoints.map((point) => ({ time: point.time as UTCTimestamp, value: point.value })) : []);
    benchmarkSeriesRef.current?.applyOptions({ visible: Boolean(comparison) });
    smaSeriesRef.current?.setData([]);
    peakSeriesRef.current?.setData([]);
    histogramSeries?.setData([]);

    if (allFormattedPoints.length > 0) {
      const smaData: LineData<UTCTimestamp>[] = [];
      const PERIOD = 20;
      for (let i = 0; i < allFormattedPoints.length; i++) {
        const lookback = Math.min(i + 1, PERIOD);
        let sum = 0;
        for (let j = 0; j < lookback; j++) sum += allFormattedPoints[i - j].value;
        smaData.push({ time: allFormattedPoints[i].time, value: sum / lookback });
      }
      smaSeriesRef.current?.setData(smaData);

      let maxPeak = startingCash;
      peakSeriesRef.current?.setData(allFormattedPoints.map((point) => {
        if (point.value > maxPeak) maxPeak = point.value;
        return { time: point.time, value: maxPeak };
      }));

      const minTimeSec = allFormattedPoints[0].time as number;
      const maxTimeSec = allFormattedPoints[allFormattedPoints.length - 1].time as number;
      const histData = trades.flatMap((trade) => {
        if (trade.realizedPnl == null) return [];
        const timeSec = Math.floor(new Date(trade.executedAt).getTime() / 1000);
        if (timeSec < minTimeSec || timeSec > maxTimeSec) return [];
        return [{
          time: timeSec as UTCTimestamp,
          value: trade.realizedPnl,
          color: trade.realizedPnl >= 0 ? "rgba(16, 185, 129, 0.7)" : "rgba(244, 63, 94, 0.7)",
        }];
      });

      if (histData.length > 0 && histogramSeries) {
        const byTime = new Map<number, { value: number; color: string }>();
        for (const point of histData) {
          const time = point.time as number;
          const value = (byTime.get(time)?.value ?? 0) + point.value;
          byTime.set(time, {
            value,
            color: value >= 0 ? "rgba(16, 185, 129, 0.7)" : "rgba(244, 63, 94, 0.7)",
          });
        }
        histogramSeries.setData([...byTime.keys()].sort((a, b) => a - b).map((time) => ({
          time: time as UTCTimestamp,
          value: byTime.get(time)!.value,
          color: byTime.get(time)!.color,
        })));
      }

      const markers = trades.flatMap((trade): SeriesMarker<UTCTimestamp>[] => {
        const timeSec = Math.floor(new Date(trade.executedAt).getTime() / 1000);
        if (timeSec < minTimeSec || timeSec > maxTimeSec) return [];
        const isBuy = trade.side === "buy";
        return [{
          time: timeSec as UTCTimestamp,
          position: (isBuy ? "belowBar" : "aboveBar") as "belowBar" | "aboveBar",
          color: isBuy ? "#10B981" : "#F43F5E",
          shape: (isBuy ? "arrowUp" : "arrowDown") as "arrowUp" | "arrowDown",
          text: `${trade.side.toUpperCase()} ${trade.symbol}`,
          size: 1,
        }];
      });

      if (showTradeMarkers && markers.length > 0) {
        markers.sort((a, b) => (a.time as number) - (b.time as number));
        if (!markersPluginRef.current) {
          markersPluginRef.current = createSeriesMarkers(seriesRef.current, markers);
        } else {
          markersPluginRef.current.setMarkers(markers);
        }
      } else if (markersPluginRef.current) {
        markersPluginRef.current.setMarkers([]);
      }
      if (comparison) {
        smaSeriesRef.current?.setData([]);
        peakSeriesRef.current?.setData([]);
        histogramSeries?.setData([]);
        markersPluginRef.current?.setMarkers([]);
      }
    } else if (markersPluginRef.current) {
      markersPluginRef.current.setMarkers([]);
    }
  }, [allFormattedPoints, benchmarkData, chartGeneration, startingCash, trades, showTradeMarkers]);

  // Set the selected opening viewport, while keeping the complete series
  // available for scrolling beyond that range.
  useEffect(() => {
    if (!chartRef.current || !hasChartData) return;

    const frame = window.requestAnimationFrame(() => {
      try {
        const timeScale = chartRef.current?.timeScale();
        if (!timeScale) return;

        if (range === "ALL") {
          timeScale.fitContent();
          return;
        }

        const rangeConfig = RANGES.find((item) => item.key === range);
        if (!rangeConfig) return;

        const latestPoints = latestPointsRef.current;
        if (latestPoints.length === 0) return;
        const firstTime = latestPoints[0].time as number;
        const latestTime = latestPoints[latestPoints.length - 1].time as number;
        const from = Math.max(firstTime, latestTime - rangeConfig.ms / 1000);
        timeScale.setVisibleRange({
          from: from as UTCTimestamp,
          to: latestTime as UTCTimestamp,
        });
      } catch (err) {
        console.warn("Failed to set equity range:", err);
      }
    });

    return () => window.cancelAnimationFrame(frame);
  }, [chartGeneration, hasChartData, range]);

  const displayEquity = hoverState ? hoverState.equity : currentEquity;
  const displayPnl = hoverState ? hoverState.pnl : currentPnl;
  const displayReturnPct = hoverState ? hoverState.returnPct : currentReturnPct;

  return (
    <div className="rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-3 sm:p-5 shadow-sm neu-card">
      {/* 
        This style block completely hides the TradingView watermark <a> tag 
        that lightweight-charts automatically injects into the container.
      */}
      <style>{`
        .tv-lightweight-charts a {
          display: none !important;
          opacity: 0 !important;
          pointer-events: none !important;
        }
        .tv-lightweight-charts table {
          border-collapse: collapse;
        }
      `}</style>
      
      <div className="mb-3 flex flex-col gap-3 border-b border-[var(--neu-rim-dark)] pb-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-text-muted">
              Account Equity
            </span>
            {hoverState ? (
              <span className="rounded-lg neu-inset-sm px-2 py-0.5 font-mono text-[10px] text-text-secondary">
                {hoverState.time}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-lg neu-inset-sm px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                LIVE
              </span>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
            <span className="font-mono text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
              {fmtUSD(displayEquity)}
            </span>
            <div
              className={`inline-flex items-center gap-1 font-mono text-xs font-semibold sm:text-sm ${pnlColor(
                displayPnl
              )}`}
            >
              <span>{displayPnl >= 0 ? `+${fmtUSD(displayPnl)}` : `-${fmtUSD(Math.abs(displayPnl))}`}</span>
              <span>({fmtPct(displayReturnPct)})</span>
            </div>
            {hoverState?.matchingTrades && hoverState.matchingTrades.length > 0 && (
              <div className="ml-2 flex items-center gap-2 border-l border-[var(--neu-rim-dark)] pl-3">
                {hoverState.matchingTrades.map((t, i) => (
                  <span key={i} className={`text-[11px] font-bold ${t.side === 'buy' ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {t.side.toUpperCase()} {t.symbol} 
                    {t.realizedPnl != null ? ` (${t.realizedPnl >= 0 ? '+' : ''}${fmtUSD(t.realizedPnl)})` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:gap-2.5">
          {/* Benchmark Compare */}
          <Select
            value={benchmark || "NONE"}
            onValueChange={(val) => setBenchmark(val === "NONE" ? "" : (val as typeof benchmark))}
          >
            <SelectTrigger
              className="h-8 w-auto min-w-[95px] inline-flex items-center justify-between gap-1.5 rounded-xl neu-btn border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-2.5 text-[10px] sm:text-xs font-semibold text-text-secondary hover:text-text-primary transition-all active:scale-[0.98] shadow-xs cursor-pointer focus:ring-0 [&>svg]:size-3 [&>svg]:text-text-muted shrink-0"
              aria-label="Compare portfolio performance"
            >
              <SelectValue placeholder="No benchmark" />
            </SelectTrigger>
            <SelectContent className="border border-[var(--neu-rim-dark)] bg-surface-1 neu-card rounded-2xl text-text-primary shadow-2xl p-1.5 min-w-[9.5rem] z-[100]">
              <SelectGroup>
                <SelectItem value="NONE" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-all">
                  No benchmark
                </SelectItem>
                <SelectItem value="SPY" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-all">
                  vs SPY (S&P 500)
                </SelectItem>
                <SelectItem value="QQQ" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-all">
                  vs QQQ (Nasdaq)
                </SelectItem>
                <SelectItem value="BTCUSDT" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-all">
                  vs BTC (Bitcoin)
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>

          {/* Trade Markers Toggle */}
          <button
            type="button"
            onClick={() => setShowTradeMarkers(!showTradeMarkers)}
            className={`h-8 shrink-0 rounded-xl px-2.5 py-1 text-[10px] sm:text-xs font-semibold transition-all ${
              showTradeMarkers
                ? "neu-convex text-amber-500 dark:text-amber-400 border border-amber-500/50 shadow-xs font-bold"
                : "neu-btn text-text-muted hover:text-text-primary"
            }`}
          >
            <span className="sm:hidden">{showTradeMarkers ? "Markers on" : "Markers off"}</span>
            <span className="hidden sm:inline">{showTradeMarkers ? "Hide Markers" : "Show Markers"}</span>
          </button>

          {/* Timeframe Range Selector */}
          <div className="flex min-w-0 items-center rounded-xl neu-inset-sm p-1 gap-0.5">
            {RANGES.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRange(r.key)}
                className={`min-w-0 px-2 sm:px-2.5 py-1 text-[10px] sm:text-xs font-bold transition-all rounded-lg ${
                  range === r.key
                    ? "neu-convex text-text-primary shadow-xs"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {benchmark && (
        <div className="mb-3 flex flex-wrap gap-4 rounded-xl neu-inset-sm px-3.5 py-2 text-xs text-text-secondary">
          {benchmarkLoading ? <span className="text-text-muted">Loading benchmark…</span> : benchmarkData ? (
            <>
              <span>Portfolio <strong className={pnlColor(benchmarkData.portfolioReturn)}>{fmtPct(benchmarkData.portfolioReturn)}</strong></span>
              <span>{benchmark === 'BTCUSDT' ? 'BTC' : benchmark} <strong className={pnlColor(benchmarkData.benchmarkReturn)}>{fmtPct(benchmarkData.benchmarkReturn)}</strong></span>
              <span>Excess <strong className={pnlColor(benchmarkData.excessReturn)}>{fmtPct(benchmarkData.excessReturn)}</strong></span>
              <span className="text-text-muted">{benchmarkData.portfolio.length} shared daily observations</span>
            </>
          ) : <span className="text-amber-500 font-medium">Not enough shared daily history for this comparison.</span>}
        </div>
      )}

      {allFormattedPoints.length < 2 ? (
        <div className="flex h-[260px] flex-col items-center justify-center rounded-2xl neu-well px-4 text-center sm:h-[400px]">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl neu-btn text-amber-500">
            <TrendingUp className="h-6 w-6 text-accent-ink" />
          </div>
          <h4 className="text-sm font-bold text-text-primary">No Performance Data Yet</h4>
          <p className="mt-1 max-w-xs text-xs text-text-muted leading-relaxed">
            Your simulated $100,000 portfolio is ready. Place your first paper trade to start plotting your performance curve.
          </p>
          {onOpenTicket && (
            <button
              type="button"
              onClick={onOpenTicket}
              className="mt-4 h-8.5 px-3.5 rounded-xl neu-btn bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-xs font-bold text-stone-950 shadow-md flex items-center gap-1.5 transition-all active:scale-[0.98]"
            >
              <Plus className="h-3.5 w-3.5" /> Place First Trade
            </button>
          )}
        </div>
      ) : (
        <div ref={containerRef} className="tv-lightweight-charts relative h-[260px] w-full sm:h-[400px]" />
      )}
    </div>
  );
}
