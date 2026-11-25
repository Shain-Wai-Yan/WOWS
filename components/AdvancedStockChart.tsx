"use client";
/* eslint-disable @typescript-eslint/no-explicit-any -- interfaces with the untyped window.TradingView global */

import { useEffect, useId, useRef, useMemo, useState } from "react";
import { UDFDatafeed } from "@/lib/udf-datafeed";
import { loadChartingLibrary } from "@/lib/charting-library-loader";
import { ChartError } from "@/components/ChartSkeleton";
import ChartTradeOverlay from "@/components/charts/ChartTradeOverlay";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import useIsCompactViewport from "@/hooks/useIsCompactViewport";
import { chartingLibraryOverrides } from "@/lib/widget-theme";
import { createLiveChartTheme } from "@/lib/chart/live-theme";
import { getCustomIndicators } from "@/lib/chart/indicators/relative-volume";
import { cn } from "@/lib/utils";

/**
 * Chrome the charting library draws that doesn't survive a phone.
 *
 * The vertical drawing toolbar is ~46px of a ~340px-wide panel and its icon
 * column is taller than the chart, so it clipped. The remaining entries are
 * header buttons that pushed the top toolbar past the right edge, hiding the
 * symbol and interval controls that actually matter.
 */
const COMPACT_DISABLED_FEATURES = [
  "left_toolbar",
  "header_compare",
  "header_undo_redo",
  "header_screenshot",
  "header_fullscreen_button",
];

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
  const datafeedRef    = useRef<UDFDatafeed | null>(null);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const theme = useResolvedTheme();
  const themeReady = theme !== null;
  const themeRef = useRef(theme);
  const liveThemeRef = useRef<ReturnType<typeof createLiveChartTheme> | null>(null);
  const compact = useIsCompactViewport();

  useEffect(() => {
    themeRef.current = theme;
    if (theme) void liveThemeRef.current?.setTheme(theme);
  }, [theme]);

  // `useId`, not `Math.random()`. This value is rendered into `data-chart-id`, so
  // a random fallback produced a different string on the server than on the
  // client and tripped a hydration mismatch. Dormant while every call site passes
  // an explicit `containerId`, but a trap for the next one that doesn't.
  const reactId = useId();
  const stableContainerId = useMemo(
    () => containerId || `tv_chart_${reactId.replace(/:/g, "")}`,
    [containerId, reactId],
  );

  useEffect(() => {
    // Start with the resolved theme and viewport features. Later theme changes
    // are applied to the existing widget.
    if (!themeReady || compact === null) return;

    let isMounted = true;
    setFailed(false);
    setReady(false);

    const init = async () => {
      try {
        await loadChartingLibrary();
        const initialTheme = themeRef.current;
        if (!isMounted || !containerRef.current || !initialTheme) return;

        const container = containerRef.current;

        // Clean up previous instance
        if (widgetRef.current) {
          try { widgetRef.current.remove?.(); } catch { /* silent */ }
          widgetRef.current = null;
        }
        container.innerHTML = "";

        if (typeof (window as any).TradingView === "undefined") {
          throw new Error("TradingView not available");
        }

        const datafeed = new UDFDatafeed("/api/tradingview");
        datafeedRef.current = datafeed;

        // When height prop is omitted we let autosize fill the CSS container
        const useAutosize = height === undefined;

        const widgetConfig: any = {
          symbol: symbol.toUpperCase(),
          interval: "D",
          container,
          theme: initialTheme,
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

          // Runs indicator calculations off the main thread (CL v32). Falls back
          // to the main thread by itself if the worker fails to start.
          workers: { enabled: true },
          custom_indicators_getter: getCustomIndicators,

          disabled_features: [
            "use_localstorage_for_settings",
            "header_saveload",
            "save_chart_properties_to_local_storage",
            ...(compact ? COMPACT_DISABLED_FEATURES : []),
          ],

          enabled_features: [
            // Required for workers.enabled above: the library resolves the worker
            // URL against document.baseURI, and in its default blob: iframe that
            // relative path cannot resolve, so worker startup fails silently and
            // the chart quietly stays on the main thread.
            "iframe_loading_same_origin",
            "show_symbol_logos",
            "show_symbol_logo_in_legend",
            "study_overlay_compare_legend_option",
            // Keep header controls (indicators, chart types, settings) and drawing
            // toolbar visible in fullscreen mode for individual charts.
            "header_in_fullscreen_mode",
            "side_toolbar_in_fullscreen_mode",
            "header_fullscreen_button",
          ],

          overrides: {
            ...chartingLibraryOverrides(initialTheme),
            "mainSeriesProperties.style": style,
            // v32 extends the bar-close countdown to daily/weekly/monthly.
            "mainSeriesProperties.showCountdown": true,
            // No `mainSeriesProperties.priceSource`: the charting library rejects
            // it with "Path ... does not exist" on every chart construction. It
            // never applied — it only logged.
          },
        };

        const widget = new (window as any).TradingView.widget(widgetConfig);
        widgetRef.current = widget;

        // v32 deprecates the onChartReady callback in favour of a promise, but the
        // library is reached through an untyped global, so feature-detect it.
        const whenReady: Promise<void> = typeof widget.chartReady === "function"
          ? widget.chartReady()
          : new Promise<void>((resolve) => widget.onChartReady(resolve));

        await whenReady;
        if (!isMounted) return;
        const liveTheme = createLiveChartTheme(widget, initialTheme, (error) => {
          console.warn("Chart theme update failed:", error);
        });
        liveThemeRef.current = liveTheme;
        if (themeRef.current) void liveTheme.setTheme(themeRef.current);
        setReady(true);
      } catch (e) {
        if (isMounted) {
          console.error("Chart init error:", e);
          setReady(false);
          setFailed(true);
        }
      }
    };

    init();

    return () => {
      isMounted = false;
      liveThemeRef.current?.dispose();
      liveThemeRef.current = null;
      if (widgetRef.current) {
        try { widgetRef.current.remove?.(); } catch { /* silent */ }
        widgetRef.current = null;
      }
      // Cancels polling and any in-flight request the widget can't reach itself.
      datafeedRef.current?.destroy();
      datafeedRef.current = null;
    };
    // `compact` is in here deliberately: crossing the sm breakpoint changes the
    // feature set, which the library only reads at construction. In practice that
    // fires on orientation change or a desktop window resize, not during scroll.
  }, [symbol, style, height, stableContainerId, retryKey, themeReady, compact]);

  return (
    <div
      className={cn("w-full rounded-none sm:rounded-xl overflow-hidden bg-surface-1 flex flex-col", className)}
    >
      {/* Optional label header */}
      {label && (
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-hairline bg-surface-1 shrink-0">
          <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">{label}</span>
        </div>
      )}

      {/* Chart mount target + error overlay */}
      <div
        data-chart-trade-host
        className="relative w-full flex-1"
        style={{
          ...(height !== undefined ? { height: `${height}px` } : { flex: "1 1 0" }),
          containerName: 'chart-pane',
          containerType: 'inline-size',
        }}
      >
        <div
          ref={containerRef}
          data-chart-id={stableContainerId}
          className="w-full h-full"
        />
        {ready && !failed && (
          <ChartTradeOverlay
            symbol={symbol}
            isSplitMode={false}
            canDock={false}
            observeChartChrome
          />
        )}
        {failed && <ChartError onRetry={() => setRetryKey((k) => k + 1)} />}
      </div>
    </div>
  );
};

export default AdvancedStockChart;
