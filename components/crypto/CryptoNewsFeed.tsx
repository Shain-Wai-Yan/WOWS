'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  RefreshCw,
  Search,
  X,
  ExternalLink,
  Layers,
  Sparkles,
  Globe2,
} from 'lucide-react';
import type { NormalizedCryptoNews, NewsQueryResponse } from '@/lib/market-engine/crypto-news/types.ts';
import { useWatchlist } from '@/components/WatchlistProvider';
import { CryptoNewsReaderModal } from './CryptoNewsReaderModal';

export interface CryptoNewsFeedProps {
  /** Optional ticker constraint (e.g. 'BTC' on /crypto/btc) */
  symbol?: string;
  initialTab?: 'all' | 'macro' | 'your_assets';
  maxHeight?: string;
  className?: string;
  showHeader?: boolean;
}

function formatTimeAgo(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

type PriceMoveTone = 'up' | 'down' | 'neutral';

function priceMoveTone(change: number | null | undefined): PriceMoveTone {
  if (change == null || !Number.isFinite(change) || Math.abs(change) < 0.05) return 'neutral';
  return change > 0 ? 'up' : 'down';
}

function formatPriceChange(change: number): string {
  const rounded = Number(change.toFixed(2));
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)}%`;
}

export default function CryptoNewsFeed({
  symbol,
  initialTab = 'all',
  maxHeight,
  className = '',
  showHeader = true,
}: CryptoNewsFeedProps) {
  const [tab, setTab] = useState<'all' | 'macro' | 'your_assets'>(initialTab);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showSearchInput, setShowSearchInput] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [articles, setArticles] = useState<NormalizedCryptoNews[]>([]);
  const [counts, setCounts] = useState({ all: 0, macro: 0, yourAssets: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [latestPublishedAt, setLatestPublishedAt] = useState<number | null>(null);
  const [selectedArticleIndex, setSelectedArticleIndex] = useState<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);
  const requestRef = useRef<AbortController | null>(null);
  const requestGenerationRef = useRef(0);

  const { symbols } = useWatchlist();
  const watchlistKey = useMemo(() => Array.from(symbols || []).sort().join(','), [symbols]);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!showSearchInput) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 80);
    return () => window.clearTimeout(timer);
  }, [showSearchInput]);

  // Fetch news data. New filters abort their predecessor so an older, slower
  // response cannot overwrite the current selection.
  const loadNews = useCallback(async (isManualRefresh = false) => {
    const refreshStartedAt = Date.now();
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const generation = ++requestGenerationRef.current;
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadFailed(false);

    try {
      const params = new URLSearchParams();
      params.set('tab', tab);
      if (symbol) params.set('symbol', symbol);
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (watchlistKey) params.set('watchlist', watchlistKey);
      params.set('limit', '50');
      if (isManualRefresh) params.set('refresh', '1');

      const res = await fetch(`/api/crypto/news?${params.toString()}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        cache: isManualRefresh ? 'no-store' : 'default',
      });
      if (!res.ok) throw new Error('Network response was not ok');
      const data: NewsQueryResponse = await res.json();

      if (data.s === 'ok' && generation === requestGenerationRef.current) {
        setArticles(data.articles);
        setHasMore(data.articles.length < data.total);
        setCounts({
          all: data.allCount,
          macro: data.macroCount,
          yourAssets: data.yourAssetsCount,
        });
        setLatestPublishedAt(data.latestPublishedAt);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.error('[CryptoNewsFeed] Error loading news:', err);
        if (generation === requestGenerationRef.current) setLoadFailed(true);
      }
    } finally {
      if (generation === requestGenerationRef.current) {
        setLoading(false);
        if (isManualRefresh) {
          const remainingSpinMs = Math.max(0, 650 - (Date.now() - refreshStartedAt));
          if (remainingSpinMs > 0) {
            await new Promise((resolve) => window.setTimeout(resolve, remainingSpinMs));
          }
        }
        if (generation === requestGenerationRef.current) setRefreshing(false);
      }
    }
  }, [tab, symbol, debouncedSearch, watchlistKey]);

  const loadMore = useCallback(async () => {
    if (loading || loadingMore || !hasMore) return;
    setLoadingMore(true);

    try {
      const params = new URLSearchParams();
      params.set('tab', tab);
      if (symbol) params.set('symbol', symbol);
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (watchlistKey) params.set('watchlist', watchlistKey);
      params.set('offset', String(articles.length));
      params.set('limit', '30');

      const res = await fetch(`/api/crypto/news?${params.toString()}`, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) throw new Error('Network error loading more crypto news');
      const data: NewsQueryResponse = await res.json();
      if (data.s === 'ok' && data.articles.length > 0) {
        setArticles((prev) => {
          const existingIds = new Set(prev.map((a) => a.id));
          const newItems = data.articles.filter((a) => !existingIds.has(a.id));
          return [...prev, ...newItems];
        });
        setHasMore(articles.length + data.articles.length < data.total);
      } else {
        setHasMore(false);
      }
    } catch (err) {
      console.error('[CryptoNewsFeed] Error loading more news:', err);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, loadingMore, hasMore, tab, symbol, debouncedSearch, watchlistKey, articles.length]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    const container = scrollContainerRef.current;
    if (!sentinel || !container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !loadingMore) {
          void loadMore();
        }
      },
      {
        root: container,
        rootMargin: '250px',
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, loadMore]);

  useEffect(() => {
    void loadNews(false);
    const timer = setInterval(() => {
      void loadNews(false);
    }, 60_000);
    return () => {
      clearInterval(timer);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- invalidates whichever request is current at cleanup time
      requestGenerationRef.current++;
      requestRef.current?.abort();
    };
  }, [loadNews]);

  return (
    <section
      className={`neu-card bg-white dark:bg-[var(--neu-surface)] rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden flex flex-col w-full ${className}`}
      aria-label="Cryptocurrency and macro market news wire"
    >
      {/* ── 1. Premium Terminal Header (Fixed Height, Zero Shift) ── */}
      {showHeader && (
        <div className="border-b border-[var(--neu-rim-dark)]/40 bg-white dark:bg-gradient-to-b dark:from-[var(--neu-surface-raised)] dark:to-[var(--neu-surface)] px-3.5 py-2 sm:px-4 sm:py-2.5 flex flex-col gap-2 shrink-0">
          {/* Top Bar: Title + Status + Action Controls */}
          <div className="flex items-center justify-between gap-2 h-7.5 relative">
            <div className={`flex items-center gap-2 min-w-0 transition-opacity duration-200 ${showSearchInput ? 'opacity-20 sm:opacity-100' : 'opacity-100'}`}>
              <span className="neu-inset-sm h-5 w-1.5 rounded-full bg-blue-500/80 shrink-0 block" aria-hidden="true" />
              <h2 className="text-xs sm:text-sm font-bold tracking-tight text-text-primary whitespace-nowrap shrink-0">
                Crypto News & Wire
              </h2>

              {symbol && (
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-lg bg-blue-500/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/25 shrink-0">
                  {symbol.toUpperCase()}
                </span>
              )}

              {latestPublishedAt && (
                <span
                  className="text-[10px] font-mono text-text-muted truncate shrink-0"
                  title={`Latest published article: ${new Date(latestPublishedAt).toLocaleString()}`}
                >
                  · Updated {formatTimeAgo(latestPublishedAt)}
                </span>
              )}
            </div>

            {/* Quick Actions (Animated Slide-out Search Input + Toggle + Refresh) */}
            <div className="flex items-center gap-1.5 shrink-0 relative">
              {/* Expanding Search Bar sliding out from magnifying button to the left */}
              <div
                className={`overflow-hidden transition-all duration-300 ease-out flex items-center ${
                  showSearchInput
                    ? 'w-44 sm:w-56 opacity-100 pointer-events-auto mr-0.5'
                    : 'w-0 opacity-0 pointer-events-none'
                }`}
              >
                <div className="relative w-full">
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setSearch('');
                        setShowSearchInput(false);
                      }
                    }}
                    placeholder="Search wire..."
                    className="h-7.5 w-full rounded-xl bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 pl-2.5 pr-6 text-xs text-slate-900 dark:text-zinc-100 outline-none placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none transition-all"
                  />
                  {search ? (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200 p-0.5 transition-colors cursor-pointer"
                      title="Clear search"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Magnifying Glass Toggle Button */}
              <button
                type="button"
                onClick={() => {
                  setShowSearchInput((prev) => !prev);
                }}
                className={`flex h-7.5 w-7.5 items-center justify-center rounded-xl border transition-all cursor-pointer ${
                  showSearchInput || search
                    ? 'bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-500/40 shadow-xs'
                    : 'bg-white dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-700 border-slate-200/80 dark:border-zinc-700'
                }`}
                title={showSearchInput ? "Close search" : "Search news wire"}
                aria-label="Toggle search input"
              >
                {showSearchInput && !search ? (
                  <X className="h-3.5 w-3.5" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
              </button>

              {/* Refresh Button */}
              <button
                type="button"
                onClick={() => void loadNews(true)}
                disabled={refreshing}
                className="flex h-7.5 w-7.5 items-center justify-center rounded-xl border bg-white dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-700 border-slate-200/80 dark:border-zinc-700 transition-all cursor-pointer disabled:cursor-wait"
                title="Refresh news wire"
                aria-label="Refresh news"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin [animation-duration:700ms] text-blue-500' : ''}`} />
              </button>
            </div>
          </div>

          {/* Lower Bar: Pairlens 3-Filter Segmented Tabs */}
          <div className="flex items-center justify-between gap-1 overflow-x-auto scrollbar-none pt-0.5">
            <div className="flex w-full items-center rounded-xl bg-slate-100 dark:bg-zinc-800/80 p-0.5 text-[11px] font-medium sm:w-auto gap-0.5 border border-slate-200/80 dark:border-zinc-700/60">
              {!symbol && (
                <button
                  type="button"
                  onClick={() => setTab('your_assets')}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1 transition-all cursor-pointer ${
                    tab === 'your_assets'
                      ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-zinc-100 font-bold shadow-xs border border-slate-200/80 dark:border-zinc-600'
                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                  }`}
                >
                  <span>Your assets</span>
                  {counts.yourAssets > 0 && (
                    <span className="inline-flex items-center justify-center px-1.5 py-0.2 rounded-full text-[9px] font-mono bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 font-semibold">
                      {counts.yourAssets}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => setTab('macro')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1 transition-all cursor-pointer ${
                  tab === 'macro'
                    ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-zinc-100 font-bold shadow-xs border border-slate-200/80 dark:border-zinc-600'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                <span>Macro</span>
                {counts.macro > 0 && (
                  <span className="inline-flex items-center justify-center px-1.5 py-0.2 rounded-full text-[9px] font-mono bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 font-semibold">
                    {counts.macro}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setTab('all')}
                className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1 transition-all cursor-pointer ${
                  tab === 'all'
                    ? 'bg-white dark:bg-zinc-700 text-slate-900 dark:text-zinc-100 font-bold shadow-xs border border-slate-200/80 dark:border-zinc-600'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                }`}
              >
                <span>All</span>
                {counts.all > 0 && (
                  <span className="inline-flex items-center justify-center px-1.5 py-0.2 rounded-full text-[9px] font-mono bg-slate-200 text-slate-700 dark:bg-zinc-600 dark:text-zinc-200 font-semibold">
                    {counts.all}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 2. Scrollable News Feed List ── */}
      <div className="pt-1.5 sm:pt-2 flex-1 min-h-0 flex flex-col p-1.5 sm:p-2">
        <div className="h-full w-full overflow-hidden rounded-xl sm:rounded-2xl p-1 bg-white dark:bg-[var(--neu-surface)] border border-slate-200/80 dark:border-[var(--neu-rim-dark)]/50 shadow-xs flex flex-col">
          <div
            ref={scrollContainerRef}
            className={`flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-[var(--neu-rim-dark)]/30 bg-white dark:bg-[var(--neu-surface)] scroll-smooth outline-none focus:outline-none ${
              maxHeight ? maxHeight : ''
            }`}
            tabIndex={0}
            aria-label="News articles wire"
          >
        {loading && articles.length === 0 ? (
          // Sleek Shimmer Skeleton
          <div className="divide-y divide-hairline">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="p-3.5 space-y-2 animate-pulse">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-16 bg-surface-2 rounded" />
                  <div className="h-3 w-12 bg-surface-2 rounded" />
                </div>
                <div className="h-4 w-5/6 bg-surface-2 rounded" />
                <div className="h-3 w-2/3 bg-surface-2/60 rounded" />
                <div className="h-3 w-1/4 bg-surface-2/40 rounded" />
              </div>
            ))}
          </div>
        ) : loadFailed && articles.length === 0 ? (
          <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 p-8 text-center text-xs text-text-muted">
            <Globe2 className="h-8 w-8 text-text-muted opacity-40" />
            <p>News providers are temporarily unavailable.</p>
            <button type="button" onClick={() => void loadNews(true)} className="rounded-md border border-hairline bg-surface-2 px-3 py-1.5 font-semibold text-text-primary hover:bg-surface-3">
              Try again
            </button>
          </div>
        ) : articles.length > 0 ? (
          articles.map((item, idx) => {
            const hasAsset = Boolean(item.primaryAsset);
            const moveTone = priceMoveTone(item.primaryAssetChange);
            const changeStr =
              item.primaryAssetChange != null
                ? formatPriceChange(item.primaryAssetChange)
                : null;
            const railTone = moveTone === 'up'
              ? 'bg-emerald-500'
              : moveTone === 'down'
                ? 'bg-rose-500'
                : 'bg-surface-3';
            const assetTone = moveTone === 'up'
              ? 'text-emerald-500 dark:text-emerald-400 hover:text-emerald-600'
              : moveTone === 'down'
                ? 'text-rose-500 dark:text-rose-400 hover:text-rose-600'
                : 'text-text-secondary hover:text-text-primary';

            return (
              <article
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedArticleIndex(idx)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedArticleIndex(idx);
                  }
                }}
                className="group relative flex cursor-pointer flex-col gap-1 py-2.5 pl-6 pr-3.5 transition-colors bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-surface-2/65 sm:py-2.5 sm:pl-7 sm:pr-4 outline-none focus:outline-none"
              >
                <span
                  className={`absolute bottom-3 left-3 top-3 w-1 rounded-full ${railTone}`}
                  aria-label={`${moveTone} price movement`}
                  title={changeStr ? `${item.primaryAsset} ${changeStr} over 24 hours` : 'No live price direction available'}
                />

                {/* ── Strip 1: Asset Pill / Macro Tag + Timestamp + Cluster Count ── */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {hasAsset ? (
                    <Link
                      href={`/crypto/${encodeURIComponent(item.primaryAsset!.toLowerCase())}`}
                      prefetch={false}
                      onClick={(e) => e.stopPropagation()}
                      className={`inline-flex items-center gap-1 font-mono text-xs font-bold transition-colors ${assetTone}`}
                      title={`Open ${item.primaryAsset} terminal page`}
                    >
                      <span>{item.primaryAsset}</span>
                      {changeStr && (
                        <span className="font-semibold">
                          {changeStr}
                        </span>
                      )}
                    </Link>
                  ) : item.categories.includes('MACRO') ? (
                    <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 border border-amber-200 dark:border-amber-500/25">
                      MACRO
                    </span>
                  ) : item.categories.includes('CRYPTO_POLICY') ? (
                    <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300 border border-blue-200 dark:border-blue-500/25">
                      POLICY
                    </span>
                  ) : (
                    <span className="font-mono text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300 border border-slate-200 dark:border-zinc-700">
                      CRYPTO
                    </span>
                  )}

                  {/* Relative Timestamp */}
                  <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                    · {formatTimeAgo(item.publishedAt)}
                  </span>

                  {/* Syndicated Cluster Counter */}
                  {item.clusterSize > 1 && (
                    <span
                      className="ml-auto inline-flex items-center gap-1 font-mono text-[10px] text-slate-500 dark:text-zinc-400"
                      title={`Syndicated across ${item.sources.map((s) => s.source).join(', ')}`}
                    >
                      <Layers className="h-2.5 w-2.5 opacity-70" />
                      <span>{item.clusterSize} sources</span>
                    </span>
                  )}
                </div>

                {/* ── Strip 2: Headline ── */}
                <h3 className="text-[13px] font-semibold leading-snug text-slate-900 dark:text-zinc-100 transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400 sm:text-sm min-h-[2.25rem]">
                  <span className="inline-flex items-start gap-1">
                    <span className="line-clamp-2">{item.title}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(item.url, '_blank', 'noopener,noreferrer');
                      }}
                      className="mt-0.5 p-0.5 rounded text-slate-400 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-200 opacity-0 transition-opacity group-hover:opacity-100"
                      title="Open article in new tab"
                      aria-label="Open article in new tab"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </button>
                  </span>
                </h3>

                {/* ── Strip 3: Summary Snippet ── */}
                {item.summary ? (
                  <p className="line-clamp-1 text-[11px] font-normal leading-relaxed text-slate-600 dark:text-zinc-400 sm:text-xs">
                    {item.summary}
                  </p>
                ) : (
                  <p className="line-clamp-1 text-[11px] font-normal leading-relaxed text-slate-500 dark:text-zinc-400/80 sm:text-xs">
                    Real-time market wire update for {item.primaryAsset || symbol || 'digital assets'}
                  </p>
                )}

                {/* ── Strip 4: Publisher + Pair Mentions + Category Badge ── */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  <span className="font-medium text-slate-700 dark:text-zinc-300">
                    {item.source}
                  </span>

                  {/* Watchlist Mentions Badge (Pairlens signature feature) */}
                  {item.mentionsCount && item.mentionsCount > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                      <span aria-hidden>·</span>
                      <Sparkles className="h-2.5 w-2.5 text-amber-500 dark:text-amber-400" />
                      <span>mentions {item.mentionsCount} of your pairs</span>
                    </span>
                  ) : item.relatedAssets.length > 1 ? (
                    <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-mono">
                      · mentions {item.relatedAssets.slice(0, 3).join(', ')}
                    </span>
                  ) : null}

                  {/* Specific category tag on right */}
                  {item.categories.length > 0 &&
                    item.categories[0] !== 'GENERAL' &&
                    item.categories[0] !== 'MACRO' &&
                    item.categories[0] !== 'CRYPTO_POLICY' && (
                      <span className="ml-auto font-mono text-[9px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 border border-slate-200/80 dark:border-zinc-700/60">
                        {item.categories[0].replace('_', ' ')}
                      </span>
                    )}
                </div>
              </article>
            );
          })
        ) : null}

        {/* Sentinel loader for infinite scrolling */}
        {articles.length > 0 && (
          <div ref={sentinelRef} className="py-2.5 flex items-center justify-center text-xs text-text-muted">
            {loadingMore && (
              <div className="flex items-center gap-1.5 font-mono text-[10px] text-text-muted py-1">
                <RefreshCw className="h-3 w-3 animate-spin text-text-muted" />
                <span>Loading more stories...</span>
              </div>
            )}
          </div>
        )}

        {articles.length === 0 && !loading && (
          <div className="p-8 text-center text-text-muted text-xs flex flex-col items-center justify-center gap-3">
            <Globe2 className="h-8 w-8 text-text-muted opacity-40" />
            <div className="space-y-1">
              <p className="font-semibold text-text-primary">No news articles found</p>
              {tab === 'your_assets' ? (
                <p className="text-[11px] text-text-muted max-w-xs mx-auto">
                  Star cryptocurrencies on the Screener or Market Pulse to see news tailored to your tracked pairs.
                </p>
              ) : (
                <p className="text-[11px] text-text-muted">
                  Try adjusting your search filter or checking back shortly.
                </p>
              )}
            </div>
            {tab === 'your_assets' && (
              <button
                type="button"
                onClick={() => setTab('all')}
                className="mt-1 px-3 py-1 rounded-md text-[11px] font-semibold bg-surface-2 text-text-primary border border-hairline hover:bg-surface-3 transition-colors"
              >
                Browse All News
              </button>
            )}
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="mt-1 px-3 py-1 rounded-md text-[11px] font-semibold bg-surface-2 text-text-primary border border-hairline hover:bg-surface-3 transition-colors"
              >
                Clear Search
              </button>
            )}
          </div>
        )}
      </div>
        </div>
      </div>

      {/* ── Immersive PairLens-style News Reader Modal ── */}
      {selectedArticleIndex !== null && (
        <CryptoNewsReaderModal
          articles={articles}
          initialIndex={selectedArticleIndex}
          onClose={() => setSelectedArticleIndex(null)}
        />
      )}
    </section>
  );
}
