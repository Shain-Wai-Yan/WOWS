'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Clock, ExternalLink, TrendingUp, TrendingDown, Activity, Newspaper } from 'lucide-react';
import MediaLogo from '@/components/MediaLogo';
import MarketNewsReaderModal from '@/components/MarketNewsReaderModal';
import { decodeHtmlEntities } from '@/lib/news/html-decode';
import { isValidTickerSymbol } from '@/lib/news/entity-resolver';
import type { NewsArticleItem } from '@/components/NewsSection';

interface DashboardTopStoriesProps {
  articles?: NewsArticleItem[];
}

function formatTimeAgo(timestamp: number): string {
  const diffSec = Math.floor(Date.now() / 1000 - timestamp);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export default function DashboardTopStories({ articles = [] }: DashboardTopStoriesProps) {
  const [selectedArticleIndex, setSelectedArticleIndex] = useState<number | null>(null);

  // Take the most recent top 12 institutional stories
  const topArticles = articles.slice(0, 12);

  if (topArticles.length === 0) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-zinc-500">
        <Newspaper className="h-8 w-8 text-zinc-600" />
        <p className="text-xs font-semibold text-gray-300">Syncing institutional wire…</p>
        <p className="text-[11px] text-zinc-500">Headlines will stream automatically as news breaks.</p>
      </div>
    );
  }

  return (
    <>
      <div className="h-full w-full overflow-y-auto divide-y divide-hairline/40 scrollbar-thin">
        {topArticles.map((article, idx) => {
          const isCritical = article.importance === 'CRITICAL';
          const isHigh = article.importance === 'HIGH';
          const isBullish = article.direction === 'BULLISH';
          const isBearish = article.direction === 'BEARISH';
          const isVolatile = article.direction === 'MIXED_VOLATILE';

          const rawTickers = article.tickers && article.tickers.length > 0
            ? article.tickers
            : (article.related ? article.related.split(',').map((s) => s.trim()).filter(Boolean) : []);
          const displayTickers = rawTickers.filter(isValidTickerSymbol).slice(0, 4);

          return (
            <div
              key={article.id || idx}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedArticleIndex(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedArticleIndex(idx);
                }
              }}
              className={`group relative flex flex-col gap-1.5 p-3 sm:p-3.5 transition-colors cursor-pointer hover:bg-surface-2/60 border-l-[3px] ${
                isCritical
                  ? 'border-l-rose-500 bg-rose-500/[0.02]'
                  : isHigh
                  ? 'border-l-amber-500/80 bg-amber-500/[0.015]'
                  : 'border-l-transparent'
              }`}
            >
              {/* Meta row */}
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <div className="flex min-w-0 items-center gap-1.5 truncate">
                  <MediaLogo
                    sourceName={article.primaryAuthority || article.source}
                    url={article.url}
                    size="xs"
                    className="shrink-0"
                  />
                  <span className="font-semibold text-zinc-300 truncate">
                    {article.primaryAuthority || article.source}
                  </span>

                  {isCritical && (
                    <span className="rounded bg-rose-500/15 px-1 py-0.2 text-[8.5px] font-bold uppercase tracking-wider text-rose-300 border border-rose-500/30 shrink-0">
                      Critical
                    </span>
                  )}
                  {isHigh && (
                    <span className="rounded bg-amber-500/15 px-1 py-0.2 text-[8.5px] font-bold uppercase tracking-wider text-amber-300 border border-amber-500/30 shrink-0">
                      High
                    </span>
                  )}

                  {article.direction && article.direction !== 'NEUTRAL' && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded px-1 py-0.2 text-[8.5px] font-semibold border shrink-0 ${
                        isBullish
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : isBearish
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                          : 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                      }`}
                    >
                      {isBullish && <TrendingUp className="h-2 w-2" />}
                      {isBearish && <TrendingDown className="h-2 w-2" />}
                      {isVolatile && <Activity className="h-2 w-2" />}
                      <span>{article.direction}</span>
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1.5 text-zinc-500 text-[10px]">
                  <span className="flex items-center gap-1">
                    <Clock className="h-2.5 w-2.5" />
                    {formatTimeAgo(article.datetime)}
                  </span>
                  <a
                    href={article.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="p-0.5 text-zinc-500 hover:text-blue-400 transition-colors"
                    title="Open article in new tab"
                  >
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                </div>
              </div>

              {/* Headline */}
              <h3 className="line-clamp-2 text-xs font-semibold leading-snug text-text-primary group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                {decodeHtmlEntities(article.headline)}
              </h3>

              {/* Tickers */}
              {displayTickers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {displayTickers.slice(0, 3).map((t) => (
                    <Link
                      key={t}
                      href={`/stocks/${t}`}
                      onClick={(e) => e.stopPropagation()}
                      className="rounded bg-blue-500/10 px-1.2 py-0.2 font-mono text-[9px] font-semibold text-blue-400 hover:bg-blue-500/20 transition-colors"
                    >
                      ${t}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Reader Modal */}
      {selectedArticleIndex !== null && (
        <MarketNewsReaderModal
          articles={topArticles}
          initialIndex={selectedArticleIndex}
          open={selectedArticleIndex !== null}
          onClose={() => setSelectedArticleIndex(null)}
        />
      )}
    </>
  );
}
