"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Clock, ExternalLink, Loader2, Newspaper, RefreshCw, X } from "lucide-react";
import TradingViewWidget from "@/components/TradingViewWidget";
import { newsSymbolLabel, toTradingViewNewsSymbol } from "@/lib/news/symbols";
import type { WorkstationNewsArticle, WorkstationNewsResponse } from "@/lib/news/types";

interface WorkstationNewsProps {
  symbols: string[];
  onClose: () => void;
  activeSymbol?: string;
  className?: string;
}

function timeAgo(timestamp: number): string {
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - timestamp));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export default function WorkstationNews({ symbols, onClose, activeSymbol, className }: WorkstationNewsProps) {
  const [articles, setArticles] = useState<WorkstationNewsArticle[]>([]);
  const [unavailableSymbols, setUnavailableSymbols] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [selectedFallback, setSelectedFallback] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const cleanSymbols = useMemo(() => {
    const combined = activeSymbol ? [activeSymbol, ...symbols] : symbols;
    const set = Array.from(new Set(
      combined.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean),
    ));
    return (set.length > 0 ? set : ["AAPL", "NVDA", "MSFT"]).slice(0, 8);
  }, [symbols, activeSymbol]);
  const symbolKey = cleanSymbols.join(",");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);

    if (!symbolKey) {
      setArticles([]);
      setUnavailableSymbols([]);
      setLoading(false);
      return () => controller.abort();
    }

    fetch(`/api/workstation/news?symbols=${encodeURIComponent(symbolKey)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("News request failed");
        return response.json() as Promise<WorkstationNewsResponse>;
      })
      .then((data) => {
        setArticles(Array.isArray(data.articles) ? data.articles : []);
        setUnavailableSymbols(Array.isArray(data.unavailableSymbols) ? data.unavailableSymbols : []);
      })
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        setError(true);
        setArticles([]);
        setUnavailableSymbols(cleanSymbols);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [cleanSymbols, refreshKey, symbolKey]);

  useEffect(() => {
    setSelectedFallback((current) => (
      unavailableSymbols.includes(current) ? current : unavailableSymbols[0] ?? ""
    ));
  }, [unavailableSymbols]);

  const fallbackTradingViewSymbol = selectedFallback
    ? toTradingViewNewsSymbol(selectedFallback)
    : null;
  const fallbackConfig = useMemo(
    () => ({
      // Compact mode removes the large Top Stories masthead and keeps the
      // fallback usable inside the narrow workstation panel.
      displayMode: "compact",
      feedMode: "symbol",
      symbol: fallbackTradingViewSymbol ?? "NASDAQ:AAPL",
      colorTheme: "dark",
      isTransparent: true,
      locale: "en",
      width: "100%",
      height: "100%",
    }),
    [fallbackTradingViewSymbol],
  );

  return (
    <div className={`flex min-h-0 flex-col bg-surface-1 ${className || "relative h-full w-full"}`}>
      <div className="flex shrink-0 items-center justify-between border-b border-hairline bg-surface-1 px-3 py-2 sm:py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Newspaper className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-xs sm:text-[13px] font-bold text-gray-100">Market News</h2>
            <p className="truncate text-[9px] text-zinc-500">Live headlines for active symbols</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            title="Refresh news"
            aria-label="Refresh news"
            className="tap-target flex h-7 w-7 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-surface-2 hover:text-gray-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close news"
            aria-label="Close news"
            className="tap-target flex h-7 w-7 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-surface-2 hover:text-gray-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin pb-safe-6">
        <div className="flex flex-wrap gap-1 border-b border-hairline/60 bg-surface-2/20 px-3 py-1.5 sm:py-2">
          {cleanSymbols.map((symbol) => (
            <span key={symbol} className="rounded bg-surface-2 px-1.5 py-0.5 text-[9px] font-semibold text-zinc-400">
              {newsSymbolLabel(symbol)}
            </span>
          ))}
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center text-xs text-zinc-500">
            <Loader2 className="h-5 w-5 animate-spin text-accent-ink" />
            Loading symbol news…
          </div>
        ) : articles.length > 0 ? (
          <div className="divide-y divide-hairline/50">
            {articles.map((article) => (
              <a
                key={article.id}
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block px-3 py-2.5 transition-colors hover:bg-surface-2/70"
              >
                <div className="mb-1 flex items-center justify-between gap-2 text-[9px] text-zinc-500">
                  <span className="font-bold uppercase tracking-wider text-accent-ink">{newsSymbolLabel(article.symbol)}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    <Clock className="h-2.5 w-2.5" />
                    {timeAgo(article.publishedAt)}
                  </span>
                </div>
                <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-gray-200 transition-colors group-hover:text-accent-ink">
                  {article.headline}
                </h3>
                <div className="mt-1 flex items-center gap-1 text-[9px] text-zinc-500">
                  <span className="truncate">{article.source}</span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                </div>
              </a>
            ))}
          </div>
        ) : (
          <div className="px-4 py-8 text-center">
            <Newspaper className="mx-auto mb-2 h-7 w-7 text-zinc-600" />
            <p className="text-xs font-semibold text-gray-300">No headlines for the open symbols</p>
          </div>
        )}

        {unavailableSymbols.length > 0 && (
          <div className="border-t border-hairline bg-surface-2/20 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
              {unavailableSymbols.map((symbol) => (
                <button
                  key={symbol}
                  type="button"
                  onClick={() => setSelectedFallback(symbol)}
                  className={`rounded px-2 py-1 text-[10px] font-semibold transition-colors ${
                    selectedFallback === symbol
                      ? "bg-accent-ink text-ink"
                      : "bg-surface-2 text-zinc-400 hover:text-gray-100"
                  }`}
                >
                  {newsSymbolLabel(symbol)}
                </button>
              ))}
              </div>
              {error && <span className="text-[9px] text-rose-400">Unavailable</span>}
            </div>
            {fallbackTradingViewSymbol ? (
              <div className="min-h-[270px] overflow-hidden rounded border border-hairline bg-surface-1">
                <TradingViewWidget
                  key={fallbackTradingViewSymbol}
                  scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-timeline.js"
                  config={fallbackConfig}
                  className="h-[250px] w-full"
                  fallbackLabel={`${newsSymbolLabel(selectedFallback)} news`}
                />
              </div>
            ) : (
              <p className="text-[10px] text-zinc-500">No TradingView symbol mapping is available.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
