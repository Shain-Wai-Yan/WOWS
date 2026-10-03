"use client";

import React, { useEffect, useMemo, useState, useRef, useCallback } from "react";
import {
  Clock,
  ExternalLink,
  Loader2,
  Newspaper,
  RefreshCw,
  X,
  Search,
  Globe2,
  Bitcoin,
  Layers,
  TrendingUp,
  TrendingDown,
  Activity,
} from "lucide-react";
import MediaLogo from "@/components/MediaLogo";
import MarketNewsReaderModal from "@/components/MarketNewsReaderModal";
import { CryptoNewsReaderModal } from "@/components/crypto/CryptoNewsReaderModal";
import { newsSymbolLabel } from "@/lib/news/symbols";
import { decodeHtmlEntities } from "@/lib/news/html-decode";
import type {
  WorkstationNewsArticle,
  WorkstationNewsResponse,
  WorkstationSymbolInfo,
} from "@/lib/news/types";
import type { NewsArticleItem } from "@/components/NewsSection";
import type { NormalizedCryptoNews } from "@/lib/market-engine/crypto-news/types";

interface WorkstationNewsProps {
  symbols: string[];
  onClose: () => void;
  activeSymbol?: string;
  className?: string;
}

function timeAgo(timestamp: number): string {
  const normSeconds = timestamp > 1e11 ? timestamp / 1000 : timestamp;
  const seconds = Math.max(0, Math.floor(Date.now() / 1000 - normSeconds));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function formatChange(change: number | null | undefined): string | null {
  if (change == null || !Number.isFinite(change)) return null;
  const rounded = Number(change.toFixed(2));
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(2)}%`;
}

export default function WorkstationNews({
  symbols,
  onClose,
  activeSymbol,
  className,
}: WorkstationNewsProps) {
  // Navigation & filtering states
  const [activeTab, setActiveTab] = useState<"charts" | "broad" | "crypto">("charts");
  const [selectedSymbolFilter, setSelectedSymbolFilter] = useState<string>("all");
  const [broadCategoryFilter, setBroadCategoryFilter] = useState<string>("all");
  const [cryptoSubFilter, setCryptoSubFilter] = useState<string>("all");

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Data states
  const [chartArticles, setChartArticles] = useState<WorkstationNewsArticle[]>([]);
  const [broadStories, setBroadStories] = useState<WorkstationNewsArticle[]>([]);
  const [cryptoStories, setCryptoStories] = useState<WorkstationNewsArticle[]>([]);
  const [symbolsInfo, setSymbolsInfo] = useState<WorkstationSymbolInfo[]>([]);
  const [unavailableSymbols, setUnavailableSymbols] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Reader Modals
  const [selectedBroadIndex, setSelectedBroadIndex] = useState<number | null>(null);
  const [selectedCryptoIndex, setSelectedCryptoIndex] = useState<number | null>(null);

  // Clean deduplicated symbols from open charts
  const cleanSymbols = useMemo(() => {
    const combined = activeSymbol ? [activeSymbol, ...symbols] : symbols;
    const set = Array.from(
      new Set(combined.map((symbol) => symbol.trim()).filter(Boolean))
    );
    return (set.length > 0 ? set : ["AAPL", "NVDA", "BTC-USD"]).slice(0, 16);
  }, [symbols, activeSymbol]);

  const symbolKey = cleanSymbols.join(",");
  const abortControllerRef = useRef<AbortController | null>(null);

  // Focus search input when toggled
  useEffect(() => {
    if (showSearch) {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [showSearch]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Fetch workstation news across both engines
  const fetchNews = useCallback(async (isManualRefresh = false) => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (!symbolKey) {
      setChartArticles([]);
      setSymbolsInfo([]);
      setUnavailableSymbols([]);
      setLoading(false);
      return;
    }

    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setError(false);

    try {
      const response = await fetch(
        `/api/workstation/news?symbols=${encodeURIComponent(symbolKey)}`,
        {
          cache: isManualRefresh ? "no-store" : "default",
          signal: controller.signal,
        }
      );

      if (!response.ok) throw new Error("News request failed");
      const data: WorkstationNewsResponse = await response.json();

      setChartArticles(Array.isArray(data.articles) ? data.articles : []);
      setBroadStories(Array.isArray(data.broadStories) ? data.broadStories : []);
      setCryptoStories(Array.isArray(data.cryptoStories) ? data.cryptoStories : []);
      setSymbolsInfo(Array.isArray(data.symbolsInfo) ? data.symbolsInfo : []);
      setUnavailableSymbols(Array.isArray(data.unavailableSymbols) ? data.unavailableSymbols : []);
    } catch (requestError: unknown) {
      if (requestError instanceof DOMException && requestError.name === "AbortError") return;
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [symbolKey]);

  useEffect(() => {
    void fetchNews(false);
  }, [fetchNews, refreshKey]);

  // Only sync selected symbol if the user has explicitly chosen a specific symbol filter before
  const isCustomFilterRef = useRef(false);
  useEffect(() => {
    if (isCustomFilterRef.current && activeSymbol) {
      setSelectedSymbolFilter(activeSymbol);
    }
  }, [activeSymbol]);

  // Active articles list based on active tab & sub-filters
  const displayedArticles = useMemo(() => {
    let list: WorkstationNewsArticle[] = [];

    if (activeTab === "charts") {
      list = chartArticles;
      if (selectedSymbolFilter !== "all") {
        const targetClean = selectedSymbolFilter.toUpperCase().trim();
        const unqualified = targetClean.includes(":") ? targetClean.split(":")[1] : targetClean;
        list = list.filter((a) => {
          const artSym = a.symbol.toUpperCase().trim();
          const artUnqual = artSym.includes(":") ? artSym.split(":")[1] : artSym;
          const artAsset = (a.primaryAsset || "").toUpperCase().trim();
          return (
            artSym === targetClean ||
            artUnqual === unqualified ||
            artAsset === unqualified ||
            artSym.startsWith(unqualified) ||
            targetClean.startsWith(artUnqual) ||
            Boolean(a.relatedAssets && a.relatedAssets.map((r) => r.toUpperCase()).includes(unqualified))
          );
        });
      }
    } else if (activeTab === "broad") {
      list = broadStories;
      if (broadCategoryFilter !== "all") {
        const cat = broadCategoryFilter.toUpperCase();
        list = list.filter(
          (a) => (a.category || "").toUpperCase().includes(cat)
        );
      }
    } else if (activeTab === "crypto") {
      list = cryptoStories;
      if (cryptoSubFilter === "macro") {
        list = list.filter((a) =>
          a.headline.toLowerCase().includes("macro") ||
          a.headline.toLowerCase().includes("fed") ||
          a.headline.toLowerCase().includes("sec") ||
          a.headline.toLowerCase().includes("rate")
        );
      } else if (cryptoSubFilter === "assets") {
        list = list.filter((a) => Boolean(a.primaryAsset));
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (a) =>
          a.headline.toLowerCase().includes(q) ||
          (a.summary && a.summary.toLowerCase().includes(q)) ||
          a.symbol.toLowerCase().includes(q) ||
          a.source.toLowerCase().includes(q)
      );
    }

    return list;
  }, [
    activeTab,
    chartArticles,
    broadStories,
    cryptoStories,
    selectedSymbolFilter,
    broadCategoryFilter,
    cryptoSubFilter,
    searchQuery,
  ]);

  // Convert Broad articles to format expected by MarketNewsReaderModal
  const broadModalArticles = useMemo<NewsArticleItem[]>(() => {
    return displayedArticles
      .filter((a) => a.articleType === "broad")
      .map((a) => ({
        id: a.id,
        category: a.category || "MARKET_ACTION",
        datetime: a.publishedAt,
        headline: a.headline,
        image: a.imageUrl,
        related: a.symbol,
        source: a.source,
        summary: a.summary || "",
        url: a.url,
        importance: a.importance || "MEDIUM",
        direction: a.direction || "NEUTRAL",
        tickers: [a.symbol],
        primaryAuthority: a.primaryAuthority || a.source,
        sources: a.sources?.map((s) => ({
          sourceId: s.source.toLowerCase().replace(/\s+/g, "-"),
          name: s.source,
          url: s.url,
          tier: "media",
          reportedAt: s.publishedAt,
        })),
        sourceCount: a.clusterSize || 1,
      }));
  }, [displayedArticles]);

  // Convert Crypto articles to format expected by CryptoNewsReaderModal
  const cryptoModalArticles = useMemo<NormalizedCryptoNews[]>(() => {
    return displayedArticles
      .filter((a) => a.articleType === "crypto")
      .map((a) => ({
        id: a.id.replace(/^crypto_/, ""),
        title: a.headline,
        summary: a.summary || "",
        url: a.url,
        source: a.source,
        publishedAt: a.publishedAt * 1000,
        primaryAsset: a.primaryAsset || null,
        primaryAssetChange: a.primaryAssetChange ?? null,
        relatedAssets: a.relatedAssets || (a.primaryAsset ? [a.primaryAsset] : []),
        categories: ["ASSET"],
        sentiment: a.sentiment || "neutral",
        sentimentScore: a.sentimentScore || 0,
        sources: (a.sources || []).map((s) => ({
          source: s.source,
          url: s.url,
          publishedAt: s.publishedAt,
        })),
        clusterSize: a.clusterSize || 1,
        imageUrl: a.imageUrl,
      }));
  }, [displayedArticles]);

  // Open modal or link on click
  const handleArticleClick = useCallback(
    (article: WorkstationNewsArticle) => {
      if (article.articleType === "crypto") {
        const idToFind = article.id.replace(/^crypto_/, "");
        const idx = cryptoModalArticles.findIndex((c) => c.id === idToFind);
        if (idx >= 0) {
          setSelectedCryptoIndex(idx);
        } else {
          window.open(article.url, "_blank", "noopener,noreferrer");
        }
      } else {
        const idx = broadModalArticles.findIndex((b) => b.id === article.id);
        if (idx >= 0) {
          setSelectedBroadIndex(idx);
        } else {
          window.open(article.url, "_blank", "noopener,noreferrer");
        }
      }
    },
    [broadModalArticles, cryptoModalArticles]
  );

  return (
    <div className={`flex h-full w-full min-h-0 flex-col overflow-hidden bg-surface-1 ${className?.includes("absolute") ? "" : "relative"} ${className || ""}`}>
      {/* ── 1. Top Header & Primary Section Switcher ── */}
      <div className="flex shrink-0 flex-col border-b border-hairline bg-surface-1/95 backdrop-blur-xs">
        {/* Main Bar */}
        <div className="flex items-center justify-between px-3 py-2 sm:py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-md bg-blue-500/10 text-blue-400 border border-blue-500/20">
              <Newspaper className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-xs sm:text-[13px] font-bold text-gray-100">
                News Wire
              </h2>
              <p className="truncate text-[9.5px] text-zinc-400">
                {activeTab === "charts"
                  ? `${cleanSymbols.length} active chart symbols`
                  : activeTab === "broad"
                  ? "Broad Market & Corporate Wire"
                  : "Crypto Market & On-chain Wire"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* Search Toggle */}
            <button
              type="button"
              onClick={() => {
                setShowSearch((prev) => !prev);
                if (showSearch) setSearchQuery("");
              }}
              className={`tap-target flex h-7 w-7 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-surface-2 hover:text-gray-100 ${
                showSearch || searchQuery ? "bg-surface-2 text-blue-400" : ""
              }`}
              title="Search news"
              aria-label="Search news"
            >
              <Search className="h-3.5 w-3.5" />
            </button>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={() => void fetchNews(true)}
              disabled={refreshing || loading}
              title="Refresh news"
              aria-label="Refresh news"
              className="tap-target flex h-7 w-7 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-surface-2 hover:text-gray-100 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing || loading ? "animate-spin" : ""}`}
              />
            </button>

            {/* Close Button */}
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

        {/* Expandable Search Input */}
        {showSearch && (
          <div className="px-3 pb-2 pt-0.5">
            <div className="relative">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter stories by keyword or ticker…"
                className="h-7 w-full rounded border border-hairline bg-surface-2/80 pl-2.5 pr-7 text-xs text-text-primary outline-none placeholder:text-text-muted focus:border-blue-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* ── Section Mode Switcher: [Active Charts] | [Broad Wire] | [Crypto Wire] ── */}
        <div className="flex border-t border-hairline/60 bg-surface-2/30 px-3 py-1.5 gap-1 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => {
              setActiveTab("charts");
              isCustomFilterRef.current = false;
              setSelectedSymbolFilter("all");
            }}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition-all whitespace-nowrap ${
              activeTab === "charts"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-surface-2/70 text-zinc-400 hover:bg-surface-2 hover:text-zinc-200"
            }`}
          >
            <Activity className="h-3 w-3" />
            <span>Open Charts</span>
            {chartArticles.length > 0 && (
              <span className="rounded-full bg-black/20 px-1.5 py-0.2 text-[9px]">
                {chartArticles.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("broad")}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition-all whitespace-nowrap ${
              activeTab === "broad"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-surface-2/70 text-zinc-400 hover:bg-surface-2 hover:text-zinc-200"
            }`}
          >
            <Globe2 className="h-3 w-3" />
            <span>Broad Wire</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("crypto")}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition-all whitespace-nowrap ${
              activeTab === "crypto"
                ? "bg-blue-600 text-white shadow-xs"
                : "bg-surface-2/70 text-zinc-400 hover:bg-surface-2 hover:text-zinc-200"
            }`}
          >
            <Bitcoin className="h-3 w-3" />
            <span>Crypto Wire</span>
          </button>
        </div>

        {/* ── Sub-bar: Chart Symbol Pills or Category Filters ── */}
        {activeTab === "charts" && symbolsInfo.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none border-t border-hairline/40 bg-surface-2/15 px-3 py-1.5">
            <button
              type="button"
              onClick={() => {
                isCustomFilterRef.current = false;
                setSelectedSymbolFilter("all");
              }}
              className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors ${
                selectedSymbolFilter === "all"
                  ? "bg-accent-ink text-ink font-bold"
                  : "bg-surface-2 text-zinc-400 hover:text-gray-100"
              }`}
            >
              All ({chartArticles.length})
            </button>

            {symbolsInfo.map((info) => {
              const isSelected = selectedSymbolFilter === info.symbol;
              const isCrypto = info.assetType === "crypto";
              const changeStr = formatChange(info.change24h);
              const isUp = info.change24h != null && info.change24h > 0.05;
              const isDown = info.change24h != null && info.change24h < -0.05;

              return (
                <button
                  key={info.symbol}
                  type="button"
                  onClick={() => {
                    if (isSelected) {
                      isCustomFilterRef.current = false;
                      setSelectedSymbolFilter("all");
                    } else {
                      isCustomFilterRef.current = true;
                      setSelectedSymbolFilter(info.symbol);
                    }
                  }}
                  className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-all border ${
                    isSelected
                      ? "border-blue-500 bg-blue-500/20 text-white shadow-xs"
                      : "border-hairline bg-surface-2/80 text-zinc-300 hover:text-white hover:bg-surface-2"
                  }`}
                >
                  <span className="font-mono">{info.label}</span>
                  {isCrypto && changeStr ? (
                    <span
                      className={`text-[9px] font-mono ${
                        isUp ? "text-emerald-400" : isDown ? "text-rose-400" : "text-zinc-400"
                      }`}
                    >
                      {changeStr}
                    </span>
                  ) : info.articleCount > 0 ? (
                    <span className="text-[9px] text-zinc-400">
                      ({info.articleCount})
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}

        {/* Broad Wire Categories */}
        {activeTab === "broad" && (
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none border-t border-hairline/40 bg-surface-2/15 px-3 py-1.5">
            {[
              { id: "all", label: "All" },
              { id: "macro", label: "Macro" },
              { id: "policy", label: "Policy & Fed" },
              { id: "corporate", label: "Corporate" },
              { id: "commodities", label: "Commodities" },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setBroadCategoryFilter(cat.id)}
                className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors ${
                  broadCategoryFilter === cat.id
                    ? "bg-accent-ink text-ink font-bold"
                    : "bg-surface-2 text-zinc-400 hover:text-gray-100"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

        {/* Crypto Wire Sub-filters */}
        {activeTab === "crypto" && (
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none border-t border-hairline/40 bg-surface-2/15 px-3 py-1.5">
            {[
              { id: "all", label: "All Crypto" },
              { id: "assets", label: "Coin Updates" },
              { id: "macro", label: "Crypto Policy & Macro" },
            ].map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setCryptoSubFilter(sub.id)}
                className={`rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors ${
                  cryptoSubFilter === sub.id
                    ? "bg-accent-ink text-ink font-bold"
                    : "bg-surface-2 text-zinc-400 hover:text-gray-100"
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── 2. Scrollable News Feed ── */}
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-thin pb-8 outline-none touch-pan-y"
        style={{ WebkitOverflowScrolling: "touch" }}
        tabIndex={0}
        aria-label="News articles feed"
      >
        {loading && displayedArticles.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 px-4 py-16 text-center text-xs text-zinc-500">
            <Loader2 className="h-5 w-5 animate-spin text-accent-ink" />
            Loading real-time news wire…
          </div>
        ) : displayedArticles.length > 0 ? (
          <div className="divide-y divide-hairline/50">
            {displayedArticles.map((article) => {
              const isCrypto = article.articleType === "crypto";

              // Broad market importance rail
              const isCritical = article.importance === "CRITICAL";
              const isHigh = article.importance === "HIGH";
              const broadRailClass = isCritical
                ? "border-l-[3px] border-l-rose-500"
                : isHigh
                ? "border-l-[3px] border-l-amber-500"
                : "border-l-[3px] border-l-transparent";

              // Crypto pair performance rail
              const cryptoChange = article.primaryAssetChange;
              const isUp = cryptoChange != null && cryptoChange > 0.05;
              const isDown = cryptoChange != null && cryptoChange < -0.05;
              const cryptoRailClass = isUp
                ? "border-l-[3px] border-l-emerald-500"
                : isDown
                ? "border-l-[3px] border-l-rose-500"
                : "border-l-[3px] border-l-surface-3";

              const changeBadge = formatChange(cryptoChange);

              return (
                <div
                  key={article.id}
                  onClick={() => handleArticleClick(article)}
                  className={`group relative cursor-pointer px-3 py-2.5 transition-colors hover:bg-surface-2/60 ${
                    isCrypto ? cryptoRailClass : broadRailClass
                  }`}
                >
                  {/* Top Meta Header */}
                  <div className="mb-1 flex items-center justify-between gap-1.5 text-[9px] text-zinc-500">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {/* Broad News: Media Logo circular badge */}
                      {!isCrypto && (
                        <div className="shrink-0 flex items-center">
                          <MediaLogo
                            sourceName={article.source}
                            url={article.url}
                            size="xs"
                            className="rounded-full shrink-0"
                          />
                        </div>
                      )}

                      {/* Crypto News: Pair Performance Badge */}
                      {isCrypto && (
                        <span
                          className={`rounded px-1.5 py-0.2 text-[9px] font-mono font-bold border ${
                            isUp
                              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/25"
                              : isDown
                              ? "bg-rose-500/10 text-rose-400 border-rose-500/25"
                              : "bg-surface-2 text-zinc-300 border-hairline"
                          }`}
                        >
                          {article.primaryAsset || newsSymbolLabel(article.symbol)}
                          {changeBadge ? ` ${changeBadge}` : ""}
                        </span>
                      )}

                      {/* Source Name */}
                      <span className="truncate font-medium text-zinc-400">
                        {article.source}
                      </span>

                      {/* Stock Symbol Tag for broad news */}
                      {!isCrypto && article.symbol && article.symbol !== "MARKET" && (
                        <span className="rounded bg-surface-2 px-1 py-0.2 text-[8.5px] font-mono font-semibold text-accent-ink">
                          {newsSymbolLabel(article.symbol)}
                        </span>
                      )}

                      {/* Cluster size for syndicated crypto stories */}
                      {isCrypto && article.clusterSize && article.clusterSize > 1 && (
                        <span className="rounded bg-surface-2 px-1 py-0.2 text-[8px] text-zinc-400">
                          {article.clusterSize} sources
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="flex items-center gap-1">
                        <Clock className="h-2.5 w-2.5" />
                        {timeAgo(article.publishedAt)}
                      </span>
                      <a
                        href={article.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Open external article"
                        className="text-zinc-500 hover:text-zinc-200 p-0.5 transition-colors"
                      >
                        <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                      </a>
                    </div>
                  </div>

                  {/* Headline */}
                  <h3
                    className={`line-clamp-2 text-xs font-semibold leading-snug text-gray-200 transition-colors ${
                      isCrypto ? "group-hover:text-emerald-400" : "group-hover:text-blue-400"
                    }`}
                  >
                    {article.headline}
                  </h3>

                  {/* Snippet / Summary */}
                  {article.summary && (
                    <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-zinc-400">
                      {article.summary}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-800/80 border border-zinc-700/50 mb-3 shadow-inner">
              <Newspaper className="h-5 w-5 text-zinc-400" />
            </div>
            <p className="text-xs font-semibold text-gray-200">
              {searchQuery
                ? "No matching headlines found"
                : selectedSymbolFilter !== "all"
                ? `No recent coverage for ${newsSymbolLabel(selectedSymbolFilter)}`
                : "No headlines for open symbols"}
            </p>
            <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-zinc-500">
              {selectedSymbolFilter !== "all"
                ? "Institutional feeds will populate automatically when new company filings or stories break."
                : "Browse broader macro news or switch feeds to view market-wide stories."}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {selectedSymbolFilter !== "all" && chartArticles.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    isCustomFilterRef.current = false;
                    setSelectedSymbolFilter("all");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors"
                >
                  <Activity className="h-3.5 w-3.5" />
                  Show All {chartArticles.length} Chart Stories
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  isCustomFilterRef.current = false;
                  setSelectedSymbolFilter("all");
                  setActiveTab("broad");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 border border-zinc-700 transition-colors"
              >
                <Globe2 className="h-3.5 w-3.5 text-blue-400" />
                Browse Broad Wire
              </button>
              <button
                type="button"
                onClick={() => {
                  isCustomFilterRef.current = false;
                  setSelectedSymbolFilter("all");
                  setActiveTab("crypto");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-200 border border-zinc-700 transition-colors"
              >
                <Bitcoin className="h-3.5 w-3.5 text-emerald-400" />
                Crypto Pulse
              </button>
            </div>
          </div>
        )}

        {/* Unavailable symbol prompt (subtle and non-intrusive) */}
        {activeTab === "charts" && unavailableSymbols.length > 0 && displayedArticles.length > 0 && (
          <div className="border-t border-hairline/60 bg-surface-2/20 px-3 py-2 text-[10px] text-zinc-500 flex items-center justify-between">
            <span className="truncate">
              No recent news for: {unavailableSymbols.map((s) => newsSymbolLabel(s)).join(", ")}
            </span>
            <button
              type="button"
              onClick={() => {
                isCustomFilterRef.current = false;
                setSelectedSymbolFilter("all");
                setActiveTab("broad");
              }}
              className="text-blue-400 hover:underline shrink-0 ml-2"
            >
              Browse Broad Wire
            </button>
          </div>
        )}
      </div>

      {/* ── 3. Reader Modals ── */}
      {selectedBroadIndex !== null && (
        <MarketNewsReaderModal
          articles={broadModalArticles}
          initialIndex={selectedBroadIndex}
          onClose={() => setSelectedBroadIndex(null)}
        />
      )}

      {selectedCryptoIndex !== null && (
        <CryptoNewsReaderModal
          articles={cryptoModalArticles}
          initialIndex={selectedCryptoIndex}
          onClose={() => setSelectedCryptoIndex(null)}
        />
      )}
    </div>
  );
}
