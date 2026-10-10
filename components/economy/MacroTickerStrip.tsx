"use client";

import React, { useEffect, useState, useMemo, useRef, useCallback } from "react";
import { TrendingUp, TrendingDown, Minus, RefreshCw, Radio } from "lucide-react";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Skeleton } from "@/components/ui/skeleton";


interface LiveQuote {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  name?: string;
}

interface BenchmarkConfig {
  requestSymbol: string;
  responseSymbol: string;
  displaySymbol: string;
  name: string;
  category: "Equity" | "Yield" | "FX" | "Commodity" | "Crypto";
  precision: number;
  prefix?: string;
  suffix?: string;
  isYield?: boolean;
}

const BENCHMARK_INSTRUMENTS: BenchmarkConfig[] = [
  {
    requestSymbol: "^GSPC",
    responseSymbol: "^GSPC",
    displaySymbol: "S&P 500",
    name: "US Large Cap",
    category: "Equity",
    precision: 2,
  },
  {
    requestSymbol: "^NDX",
    responseSymbol: "^NDX",
    displaySymbol: "NASDAQ 100",
    name: "US Tech 100",
    category: "Equity",
    precision: 2,
  },
  {
    requestSymbol: "^N225",
    responseSymbol: "^N225",
    displaySymbol: "NIKKEI 225",
    name: "Japan 225",
    category: "Equity",
    precision: 2,
  },
  {
    requestSymbol: "^TNX",
    responseSymbol: "^TNX",
    displaySymbol: "US 10Y",
    name: "Treasury Yield",
    category: "Yield",
    precision: 2,
    suffix: "%",
    isYield: true,
  },
  {
    requestSymbol: "DX-Y.NYB",
    responseSymbol: "DX-Y.NYB",
    displaySymbol: "DXY",
    name: "US Dollar Index",
    category: "FX",
    precision: 2,
  },
  {
    requestSymbol: "EURUSD=X",
    responseSymbol: "EURUSD=X",
    displaySymbol: "EUR/USD",
    name: "Euro / Dollar",
    category: "FX",
    precision: 4,
  },
  {
    requestSymbol: "JPY=X",
    responseSymbol: "JPY=X",
    displaySymbol: "USD/JPY",
    name: "Dollar / Yen",
    category: "FX",
    precision: 2,
  },
  {
    requestSymbol: "BZ=F",
    responseSymbol: "BZ=F",
    displaySymbol: "BRENT",
    name: "Crude Oil",
    category: "Commodity",
    precision: 2,
    prefix: "$",
  },
  {
    requestSymbol: "GC=F",
    responseSymbol: "GC=F",
    displaySymbol: "GOLD",
    name: "Spot Gold / Oz",
    category: "Commodity",
    precision: 2,
    prefix: "$",
  },
  {
    requestSymbol: "BTC",
    responseSymbol: "BTC-USD",
    displaySymbol: "BTC",
    name: "Bitcoin",
    category: "Crypto",
    precision: 0,
    prefix: "$",
  },
];

const TICKER_TAPE_WIDGET_CONFIG = {
  symbols: [
    { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
    { proName: "FOREXCOM:NSXUSD", title: "Nasdaq 100" },
    { proName: "INDEX:NKY", title: "Nikkei 225" },
    { proName: "TVC:US10Y", title: "US 10Y Yield" },
    { proName: "CAPITALCOM:DXY", title: "DXY" },
    { proName: "FX_IDC:EURUSD", title: "EUR/USD" },
    { proName: "FX_IDC:USDJPY", title: "USD/JPY" },
    { proName: "TVC:UKOIL", title: "Brent Crude" },
    { proName: "OANDA:XAUUSD", title: "Gold" },
    { proName: "BITSTAMP:BTCUSD", title: "Bitcoin" },
  ],
  showSymbolLogo: true,
  isTransparent: true,
  displayMode: "adaptive",
  colorTheme: "dark",
  locale: "en",
};

interface MacroTickerStripProps {
  initialQuotes?: Record<string, LiveQuote>;
}

export default function MacroTickerStrip({ initialQuotes }: MacroTickerStripProps = {}) {
  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>(initialQuotes ?? {});
  const [loading, setLoading] = useState<boolean>(!initialQuotes || Object.keys(initialQuotes).length === 0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [viewMode, setViewMode] = useState<"cards" | "tape">("cards");

  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchLiveQuotes = useCallback(async () => {
    try {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      abortControllerRef.current = new AbortController();

      const symbolsQuery = BENCHMARK_INSTRUMENTS.map((i) => i.requestSymbol).join(",");
      const res = await fetch(`/api/tradingview/quote?asset=market&symbols=${symbolsQuery}`, {
        cache: "no-store",
        signal: abortControllerRef.current.signal,
      });

      if (!res.ok) return;

      const data = await res.json();
      if (isMountedRef.current && Array.isArray(data)) {
        const mapped: Record<string, LiveQuote> = {};
        for (const item of data) {
          if (item?.symbol) {
            mapped[item.symbol] = item;
          }
        }
        setQuotes(mapped);
        setLastUpdated(new Date());
      }
    } catch (err: unknown) {
      const errorObj = err as { name?: string } | undefined;
      if (errorObj?.name !== "AbortError" && isMountedRef.current) {
        console.warn("[MacroTickerStrip] Failed to load live quotes:", err);
      }
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    fetchLiveQuotes();
    // Poll every 25 seconds for fresh quotes
    const interval = setInterval(fetchLiveQuotes, 25000);
    return () => {
      isMountedRef.current = false;
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      clearInterval(interval);
    };
  }, [fetchLiveQuotes]);



  return (
    <div className="panel w-full overflow-hidden rounded-none sm:rounded-xl border-x-0 sm:border-x p-1.5 sm:p-2 transition-all">
      {/* Ticker Keyframe Styles for TV-style Seamless Infinite Loop */}
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes wowsTickerStream {
              0% { transform: translate3d(0, 0, 0); }
              100% { transform: translate3d(-50%, 0, 0); }
            }
            .wows-ticker-stream {
              display: flex;
              width: max-content;
              will-change: transform;
              animation: wowsTickerStream 38s linear infinite;
            }
            .wows-ticker-stream:hover {
              animation-play-state: paused;
            }
          `,
        }}
      />

      {/* Top Header / Mode Switcher */}
      <div className="flex items-center justify-between gap-2 px-1 mb-1 border-b border-[var(--line)]/40 pb-1">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--text-primary)]">
            GLOBAL BENCHMARKS (S&P 500 • NASDAQ • BTC • GOLD • YIELDS)
          </span>
          {lastUpdated && (
            <span className="hidden sm:inline text-[9px] font-mono text-[var(--text-muted)]">
              • Sync: {lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={fetchLiveQuotes}
            className="neu-ticker-box inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all cursor-pointer bg-white dark:bg-[var(--surface-1)]"
            title="Refresh Benchmarks"
          >
            <RefreshCw className={`h-2.5 w-2.5 ${loading ? "animate-spin text-amber-500" : ""}`} />
            <span className="hidden md:inline">REFRESH</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode(viewMode === "cards" ? "tape" : "cards")}
            className="neu-ticker-box inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all cursor-pointer bg-white dark:bg-[var(--surface-1)]"
          >
            <Radio className="h-2.5 w-2.5 text-amber-500 dark:text-amber-400" />
            <span>{viewMode === "cards" ? "TradingView Tape" : "TV Stream"}</span>
          </button>
        </div>
      </div>

      {viewMode === "tape" ? (
        /* Streaming TradingView Ticker Tape */
        <div className="h-14 overflow-hidden rounded-lg bg-white dark:bg-[var(--surface-1)] border border-[var(--neu-rim-dark)]/40 dark:border-[var(--line)] shadow-[2px_2px_5px_var(--neu-shadow-dark),-2px_-2px_5px_var(--neu-shadow-light)] dark:shadow-none">
          <TradingViewWidget
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js"
            config={TICKER_TAPE_WIDGET_CONFIG}
            height={56}
            hideAttribution
          />
        </div>
      ) : (
        /* Seamless Streaming TV Ticker Tape (Our Own Real Data) */
        <div
          className="relative w-full overflow-hidden py-0.5"
          style={{
            maskImage:
              "linear-gradient(to right, transparent 0%, black 24px, black calc(100% - 24px), transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(to right, transparent 0%, black 24px, black calc(100% - 24px), transparent 100%)",
          }}
        >
          <div className="wows-ticker-stream flex items-center gap-2">
            {[...BENCHMARK_INSTRUMENTS, ...BENCHMARK_INSTRUMENTS].map((inst, index) => {
              const quote = quotes[inst.responseSymbol];
              const isPositive = quote ? quote.change > 0 : false;
              const isNegative = quote ? quote.change < 0 : false;

              if (loading && !quote) {
                return (
                  <div
                    key={`${inst.displaySymbol}-${index}`}
                    className="neu-ticker-box flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 w-32 bg-white dark:bg-[var(--surface-1)]"
                  >
                    <div className="space-y-1 w-full">
                      <Skeleton className="h-2.5 w-14" />
                      <Skeleton className="h-3.5 w-20" />
                    </div>
                  </div>
                );
              }

              const formattedPrice = quote
                ? `${inst.prefix ?? ""}${quote.price.toLocaleString(undefined, {
                    minimumFractionDigits: inst.precision,
                    maximumFractionDigits: inst.precision,
                  })}${inst.suffix ?? ""}`
                : "—";

              const formattedChange = quote
                ? `${isPositive ? "+" : ""}${quote.changePercent.toFixed(2)}%`
                : "—";

              return (
                <div
                  key={`${inst.displaySymbol}-${index}`}
                  className="neu-ticker-box flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1 bg-white dark:bg-[var(--surface-1)] transition-all cursor-default select-none"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] font-bold text-[var(--text-primary)] font-mono">
                        {inst.displaySymbol}
                      </span>
                      <span className="text-[8px] font-mono uppercase tracking-tight text-[var(--text-muted)] opacity-70">
                        {inst.category}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono font-bold text-[var(--text-strong)]">
                      {formattedPrice}
                    </div>
                  </div>

                  <div
                    className={`flex items-center gap-0.5 text-[10px] font-mono font-semibold ml-1.5 ${
                      isPositive
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isNegative
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {isPositive ? (
                      <TrendingUp className="h-2.5 w-2.5" />
                    ) : isNegative ? (
                      <TrendingDown className="h-2.5 w-2.5" />
                    ) : (
                      <Minus className="h-2.5 w-2.5" />
                    )}
                    <span>{formattedChange}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
