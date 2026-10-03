"use client";

import React, { useMemo, useState } from "react";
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

function formatTimeAgo(timestamp: number): string {
  if (!timestamp || !Number.isFinite(timestamp)) return "Recent";
  const normSeconds = timestamp > 1e11 ? Math.floor(timestamp / 1000) : timestamp;
  const nowSec = Math.floor(Date.now() / 1000);
  const seconds = Math.max(0, nowSec - normSeconds);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(normSeconds * 1000).toLocaleDateString();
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
      importance: (a.importance as any) || "MEDIUM",
      direction: (a.direction as any) || "NEUTRAL",
      tickers: a.tickers && a.tickers.length > 0 ? a.tickers : (symbol ? [symbol] : []),
      primaryAuthority: a.primaryAuthority || a.source,
      sources: a.sources,
      sourceCount: a.sourceCount || 1,
    }));
  }, [displayedArticles, symbol]);

  return (
    <Panel className={cn("widget-frame flex flex-col h-[520px] lg:h-[626px] overflow-hidden", className)}>
      <PanelHeader
        title={
          <div className="flex items-center gap-2">
            <Newspaper className="h-3.5 w-3.5 text-blue-400" />
            <span className="font-semibold">Market Coverage</span>
            {symbol && (
              <span className="font-mono text-[10px] text-blue-400 bg-blue-500/10 border border-blue-500/20 px-1.5 py-0.2 rounded font-bold">
                ${symbol}
              </span>
            )}
          </div>
        }
        subtitle="Institutional wire & sentiment"
        actions={
          articles && articles.length > 0 ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveFilter("all")}
                className={cn(
                  "px-2 py-0.5 rounded text-[10px] font-semibold transition-colors",
                  activeFilter === "all"
                    ? "bg-accent-ink text-ink font-bold"
                    : "bg-surface-2 text-text-muted hover:text-text-primary"
                )}
              >
                All ({articles.length})
              </button>
              {impactCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveFilter("impact")}
                  className={cn(
                    "flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-colors",
                    activeFilter === "impact"
                      ? "bg-blue-600 text-white font-bold"
                      : "bg-surface-2 text-text-muted hover:text-text-primary"
                  )}
                >
                  <Sparkles className="h-2.5 w-2.5 text-amber-400" />
                  <span>Impact ({impactCount})</span>
                </button>
              )}
            </div>
          ) : null
        }
      />

      <div
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-thin divide-y divide-hairline/60 outline-none touch-pan-y"
        style={{ WebkitOverflowScrolling: "touch" }}
        tabIndex={0}
        aria-label="Stock market coverage feed"
      >
        {!articles || articles.length === 0 ? (
          <div className="flex flex-col items-center justify-center flex-1 h-full py-16 px-4 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-2 border border-hairline mb-3 shadow-inner text-text-muted">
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
              className="mt-3 rounded bg-surface-2 px-3 py-1 text-xs font-medium text-text-primary hover:bg-surface-3 transition-colors border border-hairline"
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
            const isVolatile = article.direction === "MIXED_VOLATILE";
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
                role="button"
                tabIndex={0}
                onClick={() => setSelectedArticleIndex(idx)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedArticleIndex(idx);
                  }
                }}
                className={cn(
                  "group relative flex flex-col justify-center px-3.5 py-2.5 transition-colors cursor-pointer border-l-[3px] hover:bg-surface-2/60",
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
                      {formatTimeAgo(article.datetime)}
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
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <TrendingUp className="h-2.5 w-2.5" />
                        Bullish
                      </span>
                    )}
                    {isBearish && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[9px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        <TrendingDown className="h-2.5 w-2.5" />
                        Bearish
                      </span>
                    )}
                    {isCritical && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[8.5px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-300 border border-rose-500/30">
                        Critical
                      </span>
                    )}
                    {isHigh && !isCritical && !isBullish && !isBearish && (
                      <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[8.5px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        High
                      </span>
                    )}
                    {article.category && !isCritical && !isHigh && !isBullish && !isBearish && (
                      <span className="rounded bg-surface-2 px-1 py-0.2 text-[8.5px] font-mono font-medium text-text-muted border border-hairline/40 uppercase">
                        {article.category.replace("_", " ")}
                      </span>
                    )}
                    <a
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title="Open external article in new tab"
                      aria-label="Open external article in new tab"
                      className="text-text-muted hover:text-text-primary p-0.5 opacity-60 group-hover:opacity-100 transition-all"
                    >
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  </div>
                </div>

                {/* Headline */}
                <h3 className="line-clamp-2 text-[12px] sm:text-[12.5px] font-semibold leading-snug text-text-primary group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {decodeHtmlEntities(article.headline)}
                </h3>

                {/* Optional non-duplicate summary snippet */}
                {hasValidSummary && (
                  <p className="mt-0.5 line-clamp-1 text-[11px] leading-relaxed text-text-muted">
                    {decodeHtmlEntities(article.summary)}
                  </p>
                )}
              </div>
            );
          })
        )}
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
