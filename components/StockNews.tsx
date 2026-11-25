"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  Clock,
  TrendingUp,
  TrendingDown,
  Layers,
  Sparkles,
  Newspaper,
} from "lucide-react";
import MarketNewsReaderModal from "./MarketNewsReaderModal";
import type { NewsArticleItem } from "./NewsSection";
import MediaLogo from "./MediaLogo";
import { Panel, PanelHeader } from "@/components/Panel";
import { cn } from "@/lib/utils";
import { decodeHtmlEntities } from "@/lib/news/html-decode";

export interface StockNewsArticle {
  id: string | number;
  headline: string;
  summary: string;
  source: string;
  url: string;
  datetime: number;
  image?: string;
  category?: string;
  related?: string;
  importance?: string;
  direction?: string;
  impactSummary?: string;
  status?: string;
  tickers?: string[];
  macroAssets?: string[];
  sources?: Array<{
    sourceId: string;
    name: string;
    url: string;
    tier: string;
    reportedAt: number;
  }>;
  sourceCount?: number;
  primaryAuthority?: string;
  isAiEnriched?: boolean;
  confidence?: number;
}

interface StockNewsProps {
  articles: StockNewsArticle[];
  symbol?: string;
  className?: string;
}

function formatTimeAgo(timestamp: number, now: number | null): string {
  if (!timestamp || !Number.isFinite(timestamp)) return "Recent";
  const normSeconds = timestamp > 1e11 ? Math.floor(timestamp / 1000) : timestamp;
  const published = new Date(normSeconds * 1000);
  if (!Number.isFinite(published.valueOf())) return "Recent";
  const date = published.toISOString().slice(0, 10);
  if (now === null) return date;
  const nowSec = Math.floor(now / 1000);
  const seconds = Math.max(0, nowSec - normSeconds);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date;
}

/** Check if summary is meaningful and not just a verbatim copy of the headline */
function shouldShowSummary(headline: string, summary?: string): boolean {
  if (!summary || !summary.trim()) return false;
  const cleanH = headline.toLowerCase().replace(/[^a-z0-9]/g, "");
  const cleanS = summary.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleanS || cleanH === cleanS) return false;
  if (cleanS.startsWith(cleanH) && cleanS.length - cleanH.length < 24) return false;
  return true;
}

export default function StockNews({ articles, symbol, className }: StockNewsProps) {
  const [selectedArticleIndex, setSelectedArticleIndex] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const [activeFilter, setActiveFilter] = useState<"all" | "impact">("all");

  // Calculate high-impact articles count
  const impactCount = useMemo(() => {
    return (articles || []).filter((a) => {
      const isCritical = a.importance === "CRITICAL";
      const isHigh = a.importance === "HIGH";
      const isBullish = a.direction === "BULLISH";
      const isBearish = a.direction === "BEARISH";
      return isCritical || isHigh || isBullish || isBearish;
    }).length;
  }, [articles]);

  // Filtered list based on toggle
  const displayedArticles = useMemo(() => {
    if (!articles || articles.length === 0) return [];
    if (activeFilter === "impact") {
      return articles.filter((a) => {
        const isCritical = a.importance === "CRITICAL";
        const isHigh = a.importance === "HIGH";
        const isBullish = a.direction === "BULLISH";
        const isBearish = a.direction === "BEARISH";
        return isCritical || isHigh || isBullish || isBearish;
      });
    }
    return articles;
  }, [articles, activeFilter]);

  // Convert articles to format expected by MarketNewsReaderModal
  const modalArticles = useMemo<NewsArticleItem[]>(() => {
    return displayedArticles.map((a, idx) => ({
      id: a.id != null ? String(a.id) : `news-${idx}`,
      category: a.category || "MARKET_ACTION",
      datetime: a.datetime,
      headline: decodeHtmlEntities(a.headline),
      image: a.image,
      related: a.related || (symbol ? symbol : ""),
      source: a.primaryAuthority || a.source || "Market Wire",
      summary: decodeHtmlEntities(a.summary || ""),
      url: a.url || "#",
      importance: a.importance || "MEDIUM",
      direction: a.direction || "NEUTRAL",
      tickers: a.tickers && a.tickers.length > 0 ? a.tickers : (symbol ? [symbol] : []),
      primaryAuthority: a.primaryAuthority || a.source,
      sources: a.sources,
      sourceCount: a.sourceCount || 1,
    }));
  }, [displayedArticles, symbol]);

  return (
    <Panel className={cn("neu-card bg-white dark:bg-[var(--neu-surface)] p-2 sm:p-3 rounded-none sm:rounded-3xl border-x-0 sm:border flex flex-col overflow-hidden", className || "h-[540px] sm:h-[640px] xl:h-[695px] xl:max-h-[695px]")}>
      <PanelHeader
        className="bg-white dark:bg-[var(--neu-surface)]"
        title={
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-amber-500" />
            <span className="font-bold text-slate-900 dark:text-zinc-100">Market Coverage</span>
            {symbol && (
              <span className="font-mono text-[10px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 px-1.5 py-0.5 rounded-lg font-bold">
                ${symbol}
              </span>
            )}
          </div>
        }
        subtitle="Institutional wire & real-time sentiment"
        actions={
          articles && articles.length > 0 ? (
            <div className="flex items-center rounded-xl bg-slate-100 dark:bg-zinc-800/80 p-0.5 border border-slate-200/80 dark:border-zinc-700/60">
              <button
                type="button"
                onClick={() => setActiveFilter("all")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer",
                  activeFilter === "all"
                    ? "bg-white dark:bg-zinc-700 text-slate-900 dark:text-zinc-100 shadow-xs"
                    : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
                )}
              >
                All ({articles.length})
              </button>
              {impactCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveFilter("impact")}
                  className={cn(
                    "flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold transition-all cursor-pointer",
                    activeFilter === "impact"
                      ? "bg-amber-500 text-white dark:bg-amber-500/25 dark:text-amber-300 shadow-xs"
                      : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100"
                  )}
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  <span>Impact ({impactCount})</span>
                </button>
              )}
            </div>
          ) : null
        }
      />

      <div className="pt-1.5 sm:pt-2 flex-1 min-h-0 flex flex-col">
        <div className="h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 bg-white dark:bg-[var(--neu-surface)] border border-slate-200/80 dark:border-[var(--neu-rim-dark)]/50 shadow-xs flex flex-col">
          <div
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-thin divide-y divide-slate-100 dark:divide-[var(--neu-rim-dark)]/30 outline-none focus:outline-none touch-pan-y bg-white dark:bg-[var(--neu-surface)]"
            style={{ WebkitOverflowScrolling: "touch" }}
            tabIndex={0}
            aria-label="Stock market coverage feed"
          >
        {!articles || articles.length === 0 ? (
          <div className="flex flex-col items-center justify-center flex-1 h-full py-16 px-4 text-center">
            <div className="neu-inset flex h-10 w-10 items-center justify-center rounded-xl mb-3 text-text-muted">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div className="text-xs font-semibold text-text-primary">
              No recent coverage for {symbol ? `$${symbol}` : "this asset"}
            </div>
            <p className="mt-1 text-[11px] text-text-muted max-w-[240px] leading-relaxed">
              Global financial feeds will automatically populate when fresh filings or stories break.
            </p>
          </div>
        ) : displayedArticles.length === 0 ? (
          <div className="flex flex-col items-center justify-center flex-1 h-full py-16 px-4 text-center">
            <p className="text-xs font-semibold text-text-secondary">No high-impact headlines</p>
            <p className="mt-1 text-[11px] text-text-muted">Switch back to view all recent wire updates.</p>
            <button
              type="button"
              onClick={() => setActiveFilter("all")}
              className="mt-3 rounded-xl neu-btn px-3 py-1.5 text-xs font-medium text-text-primary transition-colors cursor-pointer"
            >
              Show all {articles.length} stories
            </button>
          </div>
        ) : (
          displayedArticles.map((article, idx) => {
            const isCritical = article.importance === "CRITICAL";
            const isHigh = article.importance === "HIGH";
            const isBullish = article.direction === "BULLISH";
            const isBearish = article.direction === "BEARISH";
            const hasValidSummary = shouldShowSummary(article.headline, article.summary);

            // Left edge indicator rail: Rose for Critical/Bearish, Emerald for Bullish, Amber for High
            const railClass = isCritical
              ? "border-l-rose-500"
              : isBearish
              ? "border-l-rose-500/80"
              : isBullish
              ? "border-l-emerald-500"
              : isHigh
              ? "border-l-amber-500"
              : "border-l-transparent";

            return (
              <div
                key={article.id}
                className={cn(
                  "group relative flex flex-col justify-center px-3.5 py-1.5 sm:py-2 transition-colors border-l-[3px] bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-[var(--neu-surface-raised)]/70 outline-none focus:outline-none",
                  railClass
                )}
              >
                {/* Meta header: Logo + Source + Time + Direction badge + Link */}
                <div className="flex items-center justify-between gap-2 text-[10.5px] text-text-muted mb-1">
                  <div className="flex min-w-0 items-center gap-1.5 truncate">
                    <MediaLogo
                      sourceName={article.primaryAuthority || article.source}
                      url={article.url}
                      size="xs"
                      className="shrink-0 rounded-full"
                    />
                    <span className="truncate font-medium text-text-secondary">
                      {article.primaryAuthority || article.source}
                    </span>
                    <span className="text-text-muted/60">·</span>
                    <span className="whitespace-nowrap text-text-muted text-[10px] flex items-center gap-0.5">
                      <Clock className="h-2.5 w-2.5 inline" />
                      {formatTimeAgo(article.datetime, now)}
                    </span>
                    {article.sourceCount && article.sourceCount > 1 ? (
                      <span className="flex items-center gap-0.5 rounded bg-surface-2 px-1 py-0.2 text-[9px] text-text-muted border border-hairline/40">
                        <Layers className="h-2 w-2" />
                        +{article.sourceCount - 1}
                      </span>
                    ) : null}
                    {article.isAiEnriched && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[8.5px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20" title="AI Enriched">
                        <Sparkles className="h-2 w-2" />
                        AI
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {/* Direction / Sentiment tag */}
                    {isBullish && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/25">
                        <TrendingUp className="h-2.5 w-2.5" />
                        Bullish
                      </span>
                    )}
                    {isBearish && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-400 border border-rose-200 dark:border-rose-500/25">
                        <TrendingDown className="h-2.5 w-2.5" />
                        Bearish
                      </span>
                    )}
                    {isCritical && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                        Critical
                      </span>
                    )}
                    {isHigh && !isCritical && !isBullish && !isBearish && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[8.5px] font-bold uppercase tracking-wider bg-amber-50 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                        High
                      </span>
                    )}
                    {article.category && !isCritical && !isHigh && !isBullish && !isBearish && (
                      <span className="rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-200 dark:border-zinc-700/60 px-1.5 py-0.5 text-[8.5px] font-mono font-medium uppercase tracking-wider">
                        {article.category.replace("_", " ")}
                      </span>
                    )}
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open external article in new tab"
                      aria-label="Open external article in new tab"
                      className="text-slate-400 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-200 p-0.5 transition-all"
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                </div>

                {/* Headline */}
                <h3 className="line-clamp-2 min-h-[2rem] text-[12px] sm:text-[12.5px] font-semibold leading-snug text-text-primary group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  <button type="button" className="text-left font-inherit hover:underline focus-visible:underline" onClick={() => setSelectedArticleIndex(idx)}>
                  {decodeHtmlEntities(article.headline)}
                </button>
                </h3>

                {/* Summary snippet */}
                {hasValidSummary && article.summary ? (
                  <p className="mt-0.5 line-clamp-1 text-[11px] leading-relaxed text-text-muted">
                    {decodeHtmlEntities(article.summary)}
                  </p>
                ) : (
                  <p className="mt-0.5 line-clamp-1 text-[11px] leading-relaxed text-text-muted/65">
                    Real-time market wire coverage for {symbol ? `$${symbol}` : "equities"}
                  </p>
                )}
              </div>
            );
          })
        )}
          </div>
        </div>
      </div>

      {/* Market News Reader Preview Modal */}
      {selectedArticleIndex !== null && (
        <MarketNewsReaderModal
          articles={modalArticles}
          initialIndex={selectedArticleIndex}
          open={selectedArticleIndex !== null}
          onClose={() => setSelectedArticleIndex(null)}
        />
      )}
    </Panel>
  );
}
