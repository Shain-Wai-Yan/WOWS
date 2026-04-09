"use client";

import { useEffect, useRef, useMemo, useState } from "react";
import { UDFDatafeed } from "@/lib/udf-datafeed";

// ── Config ──────────────────────────────────────────────────────────────────
const CHART_CONFIG = {
  VOLUME_INDICATOR_ENABLED: true,
  THEME: "dark",
  BACKGROUND_COLOR: "#131722",
  TEXT_COLOR: "#ccc",
};

interface AdvancedStockChartProps {
  symbol: string;
  /** Fixed pixel height. If omitted the chart fills its container via CSS. */
  height?: number;
  style?: number; // 1=candle, 2=line, 3=area, 4=baseline, 5=renko, 6=bars
  containerId?: string;
  /** Label shown in the card header, e.g. "Candlestick" */
  label?: string;
  className?: string;
}

// ── Singleton library loader ─────────────────────────────────────────────────
let isLibraryLoaded = false;
let libraryLoadPromise: Promise<void> | null = null;

const loadChartingLibrary = (): Promise<void> => {
  if (isLibraryLoaded) return Promise.resolve();
  if (libraryLoadPromise) return libraryLoadPromise;

  libraryLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/charting_library/charting_library.standalone.js";
    script.async = true;
    script.onload = () => { isLibraryLoaded = true; resolve(); };
    script.onerror = () => { libraryLoadPromise = null; reject(new Error("Failed to load TradingView library")); };
    document.head.appendChild(script);
  });

  return libraryLoadPromise;
};

// ── Component ────────────────────────────────────────────────────────────────
const AdvancedStockChart = ({
  symbol,
  height,        // optional — if omitted, chart fills CSS height of wrapper
  style = 1,
  containerId,
  label,
  className = "",
}: AdvancedStockChartProps) => {
  const containerRef   = useRef<HTMLDivElement>(null);
  const widgetRef      = useRef<any>(null);
  const chartReadyRef  = useRef<boolean>(false);
  const [loaded, setLoaded] = useState(false);

  const stableContainerId = useMemo(
    () => containerId || `tv_chart_${Math.random().toString(36).substring(2, 9)}`,
    [containerId],
  );

  useEffect(() => {
    let isMounted = true;

    const applyStyle = () => {
      if (!widgetRef.current || !chartReadyRef.current) return;
      try {
        const chart = widgetRef.current.chart?.();
        if (chart && typeof chart.setChartType === "function") chart.setChartType(style);
      } catch { /* silent */ }
    };

    const init = async () => {
      try {
        await loadChartingLibrary();
        if (!isMounted || !containerRef.current) return;

        const container = containerRef.current;

        // Clean up previous instance
        if (widgetRef.current) {
          try { widgetRef.current.remove?.(); } catch { /* silent */ }
          widgetRef.current = null;
        }
        container.innerHTML = "";
        chartReadyRef.current = false;

        if (typeof (window as any).TradingView === "undefined") {
          throw new Error("TradingView not available");
        }

        const datafeed = new UDFDatafeed("/api/tradingview");

        // When height prop is omitted we let autosize fill the CSS container
        const useAutosize = height === undefined;

        const widgetConfig: any = {
          symbol: symbol.toUpperCase(),
          interval: "D",
          container,
          theme: "dark",
          style,
          datafeed,
          library_path: "/charting_library/",
          client_id: `client_${stableContainerId}`,
          user_id:   `user_${stableContainerId}`,
          charts_storage_el_id: stableContainerId,
          load_last_chart: false,

          // Sizing
          autosize: useAutosize,
          ...(useAutosize ? {} : { width: "100%", height }),

          disabled_features: [
            "use_localstorage_for_settings",
            "header_saveload",
            "header_settings",
            "header_chart_type",
            "save_chart_properties_to_local_storage",
          ],

          overrides: {
            "mainSeriesProperties.style": style,
            "mainSeriesProperties.priceSource": "close",
            "paneProperties.background": CHART_CONFIG.BACKGROUND_COLOR,
            "paneProperties.backgroundType": "solid",
            "scalesProperties.textColor": CHART_CONFIG.TEXT_COLOR,
          },
        };

        const widget = new (window as any).TradingView.widget(widgetConfig);
        widgetRef.current = widget;

        widget.onChartReady(() => {
          if (!isMounted) return;
          chartReadyRef.current = true;
          setTimeout(applyStyle, 300);
          if (isMounted) setLoaded(true);
        });
      } catch (e) {
        console.error("Chart init error:", e);
      }
    };

    init();

    return () => {
      isMounted = false;
      chartReadyRef.current = false;
      if (widgetRef.current) {
        try { widgetRef.current.remove?.(); } catch { /* silent */ }
        widgetRef.current = null;
      }
    };
  }, [symbol, style, height, stableContainerId]);

  return (
    <div
      className={`w-full rounded-xl overflow-hidden bg-[#131722] flex flex-col ${className}`}
    >
      {/* Optional label header */}
      {label && (
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/5 bg-[#0F1419] shrink-0">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{label}</span>
          {!loaded && (
            <div className="w-3 h-3 border border-gray-500 border-t-transparent rounded-full animate-spin ml-auto" />
          )}
        </div>
      )}

      {/* Chart mount target */}
      <div
        ref={containerRef}
        data-chart-id={stableContainerId}
        className="w-full flex-1"
        // Only set inline height when explicit height prop passed (non-autosize mode)
        style={height !== undefined ? { height: `${height}px` } : { flex: "1 1 0" }}
      />
    </div>
  );
};

export default AdvancedStockChart;
