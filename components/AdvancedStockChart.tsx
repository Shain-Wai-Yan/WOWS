"use client";

import { useEffect, useRef, useMemo } from "react";
import { UDFDatafeed } from "@/lib/udf-datafeed";

// ============================================
// CONFIGURATION - EASILY TWEAKABLE SETTINGS
// ============================================
// Chart Types: 1=Candles, 2=Line, 3=Area, 4=Baseline, 5=Renko, 6=Bars
// Volume Indicator: Set to true to show red/green volume bars at bottom
// Theme: "dark" or "light"
const CHART_CONFIG = {
  VOLUME_INDICATOR_ENABLED: true, // Enable red/green volume bars
  THEME: "dark",
  BACKGROUND_COLOR: "#131722",
  TEXT_COLOR: "#ccc",
};

interface AdvancedStockChartProps {
  symbol: string;
  height?: number;
  style?: number; // Chart type: 1=candle, 2=line, 3=area, 4=baseline, 5=renko, 6=bars
  containerId?: string;
}

// Singleton library loading
let isLibraryLoaded = false;
let libraryLoadPromise: Promise<void> | null = null;

const loadChartingLibrary = async (): Promise<void> => {
  if (isLibraryLoaded) return Promise.resolve();
  if (libraryLoadPromise) return libraryLoadPromise;

  libraryLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/charting_library/charting_library.standalone.js";
    script.async = true;
    script.type = "text/javascript";
    
    script.onload = () => {
      isLibraryLoaded = true;
      resolve();
    };
    
    script.onerror = () => {
      libraryLoadPromise = null;
      reject(new Error("Failed to load TradingView library"));
    };
    
    document.head.appendChild(script);
  });

  return libraryLoadPromise;
};

const AdvancedStockChart = ({
  symbol,
  height = 700,
  style = 1,
  containerId,
}: AdvancedStockChartProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<any>(null);
  const chartReadyRef = useRef<boolean>(false);
  const readyCallbackRef = useRef<any>(null);
  
  const stableContainerId = useMemo(() => {
    return containerId || `tv_chart_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`;
  }, [containerId]);

  useEffect(() => {
    let isMounted = true;
    let retryCount = 0;
    const maxRetries = 5;

    const applyChartStyle = () => {
      if (!widgetRef.current || !chartReadyRef.current) return;

      try {
        const widget = widgetRef.current;
        
        if (typeof widget.chart === "function") {
          const chart = widget.chart();
          
          if (chart && typeof chart.setChartType === "function") {
            chart.setChartType(style);
          }
        }
      } catch (error) {
        console.error("Error applying chart style:", error);
      }
    };


    const initializeChart = async () => {
      try {
        await loadChartingLibrary();
        if (!isMounted || !containerRef.current) return;

        const container = containerRef.current;

        // Clean previous widget
        if (widgetRef.current) {
          try {
            if (typeof widgetRef.current.remove === "function") {
              widgetRef.current.remove();
            }
          } catch (e) {
            console.warn("Error removing widget:", e);
          }
          widgetRef.current = null;
        }

        container.innerHTML = "";
        chartReadyRef.current = false;

        if (typeof (window as any).TradingView === "undefined") {
          throw new Error("TradingView not available");
        }

        // Create fresh datafeed for this chart
        const datafeed = new UDFDatafeed("/api/tradingview");

        // Generate unique client/user IDs to force separate state
        const uniqueClientId = `client_${stableContainerId}`;
        const uniqueUserId = `user_${stableContainerId}`;

        const widgetConfig: any = {
          symbol: symbol.toUpperCase(),
          interval: "D",
          container: container,
          width: "100%",
          height: height,
          theme: "dark",
          style: style,
          
          // Force unique identifiers to prevent state sharing
          client_id: uniqueClientId,
          user_id: uniqueUserId,
          charts_storage_el_id: stableContainerId,
          
          datafeed: datafeed,
          library_path: "/charting_library/",
          autosize: false,
          
          disabled_features: [
            "use_localstorage_for_settings",
            "header_saveload",
            "header_settings",
            "header_chart_type",
            "save_chart_properties_to_local_storage",
          ],
          
          load_last_chart: false,
          
          overrides: {
            "mainSeriesProperties.style": style,
            "mainSeriesProperties.priceSource": "close",
            "paneProperties.background": CHART_CONFIG.BACKGROUND_COLOR,
            "paneProperties.backgroundType": "solid",
            "scalesProperties.textColor": CHART_CONFIG.TEXT_COLOR,
          },
        };

        widgetRef.current = new (window as any).TradingView.widget(widgetConfig);

        if (readyCallbackRef.current) {
          widgetRef.current.onChartReady(readyCallbackRef.current);
        }
      } catch (error) {
        console.error("Chart initialization error:", error);
      }
    };

    readyCallbackRef.current = () => {
      if (!isMounted) return;
      
      chartReadyRef.current = true;
      
      setTimeout(() => {
        applyChartStyle();
      }, 300);
    };

    // Initialize chart
    initializeChart();

    return () => {
      isMounted = false;
      chartReadyRef.current = false;
      
      if (widgetRef.current) {
        try {
          if (typeof widgetRef.current.remove === "function") {
            widgetRef.current.remove();
          }
        } catch (e) {
          console.error("Error during cleanup:", e);
        }
        widgetRef.current = null;
      }
    };
  }, [symbol, style, height, stableContainerId]);

  return (
    <div 
      ref={containerRef} 
      style={{ height: `${height}px` }} 
      className="w-full rounded-lg overflow-hidden bg-[#131722]"
      data-chart-id={stableContainerId}
    />
  );
};

export default AdvancedStockChart;
