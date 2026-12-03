"use client";

import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import Link from 'next/link';
import {
  ExternalLink,
  Search,
  LayoutGrid,
  List,
  ArrowUpRight,
  TrendingUp,
  TrendingDown,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import MarketNewsReaderModal from './MarketNewsReaderModal';
import MediaLogo from './MediaLogo';
import { decodeHtmlEntities, isMeaningfulHeadline } from '@/lib/news/html-decode';
import { isValidTickerSymbol } from '@/lib/news/entity-resolver';
import { cn } from '@/lib/utils';
import useIsCompactViewport from '@/hooks/useIsCompactViewport';

export type NewsArticleItem = {
  id: number | string;
  category?: string;
  datetime: number;
  headline: string;
  image?: string;
  related?: string;
  source: string;
  summary: string;
  url: string;
  importance?: string;
  direction?: string;
  impactSummary?: string;
  tradingImplication?: string;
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
};

type NewsSectionProps = {
  articles: NewsArticleItem[];
  className?: string;
};

function formatTimeAgo(timestamp: number): string {
  const now = Date.now() / 1000;
  const diff = Math.max(0, now - timestamp);

  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(timestamp * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function cleanSource(sourceName: string): string {
  const s = (sourceName || '').trim();
  if (!s) return 'Newswire';
  return s
    .replace(/ Markets$/i, '')
    .replace(/ Business$/i, '')
    .replace(/ Economy$/i, '')
    .replace(/ Breaking$/i, '');
}

const CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  {
    id: 'policy',
    label: 'Fed & Policy',
    match: ['MONETARY_POLICY', 'REGULATORY', 'REGULATORY_LEGAL', 'GEOPOLITICS_TRADE', 'POLICY'],
    keywords: ['fed', 'federal reserve', 'powell', 'fomc', 'sec', 'central bank', 'rate cut', 'rate hike', 'treasury', 'tariff', 'sanction', 'white house', 'biden', 'trump', 'congress', 'ecb'],
  },
  {
    id: 'macro',
    label: 'Macro',
    match: ['MACRO_ECONOMY', 'MACRO_DATA', 'MACRO', 'ECONOMIC'],
    keywords: ['inflation', 'cpi', 'gdp', 'jobs', 'unemployment', 'recession', 'economy', 'yield', 'bonds', 'dollar', 'dxy'],
  },
  {
    id: 'earnings',
    label: 'Corporate',
    match: ['EARNINGS', 'CORPORATE_ACTION', 'MARKET_ACTION', 'BUSINESS', 'COMPANY'],
    keywords: ['earnings', 'revenue', 'profit', 'quarterly', 'guidance', 'q1', 'q2', 'q3', 'q4', 'acquisition', 'merger', 'dividend', 'ceo', 'shares', 'stock', 'investors'],
  },
  {
    id: 'commodities',
    label: 'Commodities',
    match: ['ENERGY_COMMODITIES', 'COMMODITIES', 'ENERGY', 'OIL'],
    keywords: ['oil', 'crude', 'brent', 'wti', 'gas', 'gold', 'silver', 'copper', 'opec', 'energy', 'metals'],
  },
  {
    id: 'crypto',
    label: 'Crypto',
    match: ['CRYPTO_MARKETS', 'CRYPTO', 'BLOCKCHAIN', 'WEB3'],
    keywords: ['bitcoin', 'btc', 'crypto', 'ethereum', 'eth', 'solana', 'binance', 'coinbase', 'token', 'blockchain', 'etf'],
  },
];

const INITIAL_VISIBLE_COUNT = 24;
const BATCH_INCREMENT = 18;

function matchesTab(art: NewsArticleItem, tabId: string): boolean {
  if (tabId === 'all') return true;
  const tabDef = CATEGORY_TABS.find((t) => t.id === tabId);
  if (!tabDef) return true;

  const cat = (art.category || '').toUpperCase();
  if (tabDef.match?.some((m) => cat.includes(m))) return true;

  const h = (art.headline || '').toLowerCase();
  const s = (art.summary || '').toLowerCase();
  const auth = (art.primaryAuthority || art.source || '').toLowerCase();
  const full = `${h} ${s} ${auth}`;
  return Boolean(tabDef.keywords?.some((k) => full.includes(k)));
}

export default function NewsSection({ articles, className }: NewsSectionProps) {
  const isCompact = useIsCompactViewport();
  const [mounted, setMounted] = React.useState(false);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'stream'>('cards');
  const userOverrodeViewRef = useRef(false);
  const [selectedStoryIndex, setSelectedStoryIndex] = useState<number | null>(null);

  // Default to 'stream' (linear lines) on mobile, and 'cards' on desktop
  useEffect(() => {
    if (!userOverrodeViewRef.current && isCompact !== null) {
      setViewMode(isCompact ? 'stream' : 'cards');
    }
  }, [isCompact]);

  // Dynamic state for continuous news stream
  const [articlesState, setArticlesState] = useState<NewsArticleItem[]>(articles || []);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isServerFetching, setIsServerFetching] = useState(false);
  const [tabHasMore, setTabHasMore] = useState<Record<string, boolean>>({
    all: true,
    policy: true,
    macro: true,
    earnings: true,
    commodities: true,
    crypto: true,
  });

  const isFetchingRef = useRef(false);
  const isLoadingMoreRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  // Sync initial SSR articles
  useEffect(() => {
    if (articles && articles.length > 0) {
      setArticlesState((prev) => {
        const existingIds = new Set(prev.map((a) => String(a.id)));
        const newArticles = articles.filter((a) => !existingIds.has(String(a.id)));
        return newArticles.length > 0 ? [...prev, ...newArticles] : prev;
      });
    }
  }, [articles]);

  const tabCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tab of CATEGORY_TABS) {
      counts[tab.id] = articlesState.filter((art) => matchesTab(art, tab.id)).length;
    }
    return counts;
  }, [articlesState]);

  const filteredArticles = useMemo(() => {
    let list = articlesState.filter((art) => matchesTab(art, activeTab));

    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((art) => {
        const h = (art.headline || '').toLowerCase();
        const s = (art.summary || '').toLowerCase();
        const t = (art.tickers || []).some((sym) => sym.toLowerCase().includes(q));
        const m = (art.macroAssets || []).some((sym) => sym.toLowerCase().includes(q));
        const r = (art.related || '').toLowerCase().includes(q);
        const src = (art.primaryAuthority || art.source || '').toLowerCase().includes(q);
        return h.includes(q) || s.includes(q) || t || m || r || src;
      });
    }

    // Deduplicate identical/near-identical stories and reject stubs
    const seenHeadlines = new Set<string>();
    list = list.filter((art) => {
      const rawH = (art.headline || '').trim();
      if (!isMeaningfulHeadline(rawH)) {
        return false;
      }
      const normH = rawH.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (seenHeadlines.has(normH)) {
        return false;
      }
      seenHeadlines.add(normH);
      return true;
    });

    return list;
  }, [articlesState, activeTab, searchQuery]);

  // Server fetcher for next batch for the requested tab
  const fetchMoreArticlesFromServer = useCallback(
    async (targetTab = activeTab) => {
      if (isFetchingRef.current || tabHasMore[targetTab] === false) return;
      isFetchingRef.current = true;
      setIsServerFetching(true);

      try {
        const currentCountInTab = articlesState.filter((art) => matchesTab(art, targetTab)).length;
        const params = new URLSearchParams();
        if (targetTab !== 'all') params.set('tab', targetTab);
        params.set('offset', String(currentCountInTab));
        params.set('limit', '24');

        const res = await fetch(`/api/news?${params.toString()}`);
        if (!res.ok) throw new Error('API news fetch failed');
        const data = await res.json();
        const incoming: NewsArticleItem[] = data.articles || [];

        if (incoming.length > 0) {
          const existingIds = new Set(articlesState.map((p) => String(p.id)));
          const unique = incoming.filter((item) => !existingIds.has(String(item.id)));

          if (unique.length > 0) {
            setArticlesState((prev) => [...prev, ...unique]);
            setVisibleCount((prev) => prev + unique.length);
          }

          if (unique.length === 0 || data.hasMore === false) {
            setTabHasMore((prev) => ({ ...prev, [targetTab]: false }));
          }
        } else {
          setTabHasMore((prev) => ({ ...prev, [targetTab]: false }));
        }
      } catch (err) {
        console.warn('[NewsSection] Fetch more articles error:', err);
      } finally {
        setIsServerFetching(false);
        isFetchingRef.current = false;
      }
    },
    [tabHasMore, activeTab, articlesState]
  );

  // Reset visible count and scroll position when switching tabs or searching
  useEffect(() => {
    setVisibleCount(INITIAL_VISIBLE_COUNT);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }

    const countInTab = articlesState.filter((a) => matchesTab(a, activeTab)).length;
    if (countInTab < 12 && tabHasMore[activeTab] !== false) {
      void fetchMoreArticlesFromServer(activeTab);
    }
  }, [activeTab, searchQuery]);

  const hasMore = visibleCount < filteredArticles.length || tabHasMore[activeTab] !== false;

  const loadMore = useCallback(() => {
    if (isLoadingMoreRef.current || isFetchingRef.current) return;

    if (visibleCount < filteredArticles.length) {
      isLoadingMoreRef.current = true;
      setIsLoadingMore(true);
      requestAnimationFrame(() => {
        setVisibleCount((prev) => Math.min(prev + BATCH_INCREMENT, filteredArticles.length));
        setIsLoadingMore(false);
        isLoadingMoreRef.current = false;
      });
      return;
    }

    if (tabHasMore[activeTab] !== false) {
      void fetchMoreArticlesFromServer(activeTab);
    }
  }, [visibleCount, filteredArticles.length, activeTab, tabHasMore, fetchMoreArticlesFromServer]);

  const loadMoreRef = useRef(loadMore);
  useEffect(() => {
    loadMoreRef.current = loadMore;
  }, [loadMore]);

  // Container IntersectionObserver
  useEffect(() => {
    const el = sentinelRef.current;
    const container = scrollContainerRef.current;
    if (!el || !container || !hasMore) return;

    const containerObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadMoreRef.current();
        }
      },
      { root: container, rootMargin: '200px' }
    );
    containerObserver.observe(el);

    return () => {
      containerObserver.disconnect();
    };
  }, [hasMore, visibleCount, activeTab]);

  const handleContainerScroll = useCallback(
    (e: React.UIEvent<HTMLDivElement>) => {
      const target = e.currentTarget;
      if (!hasMore || isLoadingMoreRef.current || isFetchingRef.current) return;
      const distanceToBottom = target.scrollHeight - target.scrollTop - target.clientHeight;
      if (distanceToBottom < 350) {
        loadMoreRef.current();
      }
    },
    [hasMore]
  );

  const displayedArticles = useMemo(() => {
    return filteredArticles.slice(0, visibleCount);
  }, [filteredArticles, visibleCount]);

  if (articlesState.length === 0) {
    return (
      <div className={cn("rounded-2xl border border-hairline bg-surface-1 p-10 text-center", className)}>
        <p className="text-xs uppercase tracking-widest text-text-muted font-mono">Market Wire</p>
        <p className="mt-1 text-sm text-text-secondary">
          {isServerFetching ? "Streaming institutional newswires..." : "No news articles available at the moment."}
        </p>
      </div>
    );
  }

  return (
    <section id="market-wire" className={cn("relative w-full rounded-2xl neu-card overflow-hidden", className)}>
      {/* Refined Minimalist Header */}
      <header className="border-b border-[var(--neu-rim-dark)] px-4 sm:px-6 py-3.5 sm:py-4.5 bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          
          {/* Title & Live Status */}
          <div className="flex items-center gap-3">
            <span className="neu-inset-sm h-5 w-1.5 rounded-full bg-brand-400/80 shrink-0 block" aria-hidden="true" />
            <h2 className="text-xs font-mono font-semibold tracking-[0.2em] uppercase text-text-primary">
              Market Wire
            </h2>
            <span className="h-3 w-px bg-hairline-strong" aria-hidden="true" />
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-text-muted">
              <span className="neu-led-pulse text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 block" />
              </span>
              <span>Live Terminal</span>
              <span className="tabular-nums text-text-secondary">
                ({tabCounts[activeTab] ?? filteredArticles.length})
              </span>
            </div>
          </div>

          {/* Controls: Search & Layout Toggle */}
          <div className="flex items-center gap-3">
            {/* Minimal Search Input */}
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search wire..."
                className="w-full rounded-xl neu-inset-sm pl-8.5 pr-7 py-1.5 text-xs text-text-primary placeholder:text-text-muted/70 focus:outline-none transition-all font-sans"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Layout Mode Switcher */}
            <div className="flex items-center rounded-xl neu-inset-sm p-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  userOverrodeViewRef.current = true;
                  setViewMode('cards');
                }}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'cards'
                    ? 'neu-convex text-text-primary shadow-xs font-bold'
                    : 'text-text-muted hover:text-text-primary'
                }`}
                title="Grid View"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  userOverrodeViewRef.current = true;
                  setViewMode('stream');
                }}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'stream'
                    ? 'neu-convex text-text-primary shadow-xs font-bold'
                    : 'text-text-muted hover:text-text-primary'
                }`}
                title="Stream View"
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

        </div>

        {/* Minimal Tactile Tab Bar inside a Grey Long Pill */}
        <div className="pt-4 pb-1 overflow-x-auto scrollbar-none">
          <nav className="inline-flex items-center rounded-2xl neu-inset-sm p-1 gap-1 text-xs">
            {CATEGORY_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              const count = tabCounts[tab.id] ?? 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 select-none ${
                    isActive
                      ? 'neu-convex text-text-primary shadow-xs font-bold'
                      : 'text-text-muted hover:text-text-primary font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  {count > 0 && (
                    <span className={`font-mono text-[10px] tabular-nums ${isActive ? 'opacity-90 font-bold' : 'opacity-60'}`}>
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Scrollable Feed Container (Fixed 820px Height) */}
      <div
        ref={scrollContainerRef}
        onScroll={handleContainerScroll}
        className="relative h-[820px] max-h-[820px] overflow-y-auto overscroll-contain p-3.5 sm:p-6 [scrollbar-width:thin] [scrollbar-color:#3f3f46_transparent] scrollbar-thin scrollbar-thumb-zinc-700/60 scrollbar-track-transparent hover:scrollbar-thumb-zinc-500 transition-colors"
      >
        {filteredArticles.length === 0 ? (
          <div className="py-24 text-center">
            <p className="text-xs text-text-muted font-mono">No matching stories</p>
          </div>
        ) : viewMode === 'stream' ? (
          /* =========================================================================
             STREAM VIEW (Linear, Ultra-scannable Editorial Feed)
             ========================================================================= */
          <div className="divide-y divide-hairline">
            {displayedArticles.map((article, index) => {
              const rawTickers = article.tickers && article.tickers.length > 0
                ? article.tickers
                : (article.related ? article.related.split(',').map((s) => s.trim()).filter(Boolean) : []);
              const displayTickers = rawTickers.filter(isValidTickerSymbol).slice(0, 4);
              const isBullish = article.direction === 'BULLISH';
              const isBearish = article.direction === 'BEARISH';
              const sourceName = cleanSource(article.primaryAuthority || article.source);
              const isCritical = article.importance === 'CRITICAL';
              const isHigh = article.importance === 'HIGH';
              const hasRail = isCritical || isHigh;
              const railColor = isCritical ? 'bg-rose-500' : 'bg-amber-400';

              return (
                <article
                  key={`stream-${article.id}-${index}`}
                  className={`group relative flex flex-col sm:flex-row sm:items-baseline justify-between gap-2.5 sm:gap-4 py-3 sm:py-4 pr-3.5 rounded-lg hover:bg-surface-2/60 transition-colors ${
                    hasRail ? 'pl-6 sm:pl-7' : 'pl-3 sm:pl-3.5'
                  }`}
                >
                  {/* Left Vertical Importance Bar (Red for Critical, Yellow for High) */}
                  {hasRail && (
                    <span
                      className={`absolute bottom-3 left-2 top-3 w-1 rounded-full ${railColor}`}
                      aria-label={isCritical ? 'Critical market event' : 'High importance market event'}
                      title={isCritical ? 'Critical market event' : 'High importance market event'}
                    />
                  )}

                  <div className="flex-1 min-w-0 space-y-1.5">
                    {/* Meta line */}
                    <div className="flex items-center gap-2 text-[11px] font-mono text-text-muted">
                      <div className="flex items-center gap-1.5 shrink-0">
                        <MediaLogo sourceName={sourceName} url={article.url} size="xs" />
                        <span className="font-semibold text-text-secondary uppercase tracking-wider">
                          {sourceName}
                        </span>
                      </div>
                      {isCritical && (
                        <span className="text-[10px] font-mono font-bold text-rose-500 uppercase tracking-wider">
                          · Critical
                        </span>
                      )}
                      {isHigh && (
                        <span className="text-[10px] font-mono font-bold text-amber-500 dark:text-amber-400 uppercase tracking-wider">
                          · High
                        </span>
                      )}
                      <span>·</span>
                      <time className="tabular-nums">
                        {mounted ? formatTimeAgo(article.datetime) : ''}
                      </time>
                      {article.sourceCount && article.sourceCount > 1 && (
                        <span className="opacity-70">({article.sourceCount} wires)</span>
                      )}
                      {article.isAiEnriched && (
                        <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-[9px] font-bold border border-blue-500/20" title="AI Enriched">
                          <Sparkles className="h-2.5 w-2.5" />
                          AI
                        </span>
                      )}
                    </div>

                    {/* Headline */}
                    <h3 className="text-sm font-medium tracking-tight text-text-primary leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      <button type="button" onClick={() => setSelectedStoryIndex(index)} className="text-left hover:underline focus-visible:underline">
                        {decodeHtmlEntities(article.headline)}
                      </button>
                    </h3>

                    {/* Summary Excerpt */}
                    <p className="text-xs text-text-muted leading-relaxed line-clamp-1">
                      {decodeHtmlEntities(article.summary)}
                    </p>
                  </div>

                  {/* Right Tags & Direction */}
                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                    {displayTickers.slice(0, 3).map((sym) => (
                      <Link
                        key={sym}
                        href={`/stocks/${sym}`}
                        prefetch={false}
                        className="font-mono text-[10px] font-medium text-text-secondary hover:text-blue-600 dark:hover:text-blue-400 bg-surface-3/70 hover:bg-surface-3 px-1.5 py-0.5 rounded border border-hairline transition-colors"
                      >
                        ${sym}
                      </Link>
                    ))}

                    {isBullish && (
                      <span className="inline-flex items-center text-[10px] font-mono text-positive gap-0.5 font-medium">
                        <TrendingUp className="h-3 w-3" />
                      </span>
                    )}
                    {isBearish && (
                      <span className="inline-flex items-center text-[10px] font-mono text-negative gap-0.5 font-medium">
                        <TrendingDown className="h-3 w-3" />
                      </span>
                    )}

                    <ChevronRight className="h-3.5 w-3.5 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity ml-1" />
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* =========================================================================
             CARDS VIEW (Compact, Sharp Terminal Edge Grid)
             ========================================================================= */
          <div className="grid gap-2.5 sm:gap-3 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
            {displayedArticles.map((article, index) => {
              const rawTickers = article.tickers && article.tickers.length > 0
                ? article.tickers
                : (article.related ? article.related.split(',').map((s) => s.trim()).filter(Boolean) : []);
              const displayTickers = rawTickers.filter(isValidTickerSymbol).slice(0, 4);
              const isBullish = article.direction === 'BULLISH';
              const isBearish = article.direction === 'BEARISH';
              const sourceName = cleanSource(article.primaryAuthority || article.source);
              const isCritical = article.importance === 'CRITICAL';
              const isHigh = article.importance === 'HIGH';
              const hasRail = isCritical || isHigh;
              const railColor = isCritical ? 'bg-rose-500' : 'bg-amber-400';
              const hasFooter = displayTickers.length > 0 || (article.sourceCount && article.sourceCount > 1) || isBullish || isBearish;

              return (
                <article
                  key={`card-${article.id}-${index}`}
                  className={`group relative flex flex-col justify-between rounded-2xl neu-card-interactive transition-all duration-150 overflow-hidden ${
                    hasRail ? 'pl-4.5 pr-3.5 py-3 sm:pl-5 sm:pr-4 sm:py-3.5' : 'p-3.5 sm:p-4'
                  }`}
                >
                  {/* Left Flush Edge Importance Rail */}
                  {hasRail && (
                    <span
                      className={`absolute bottom-0 left-0 top-0 w-1 ${railColor}`}
                      aria-label={isCritical ? 'Critical market event' : 'High importance market event'}
                      title={isCritical ? 'Critical market event' : 'High importance market event'}
                    />
                  )}

                  <div className="space-y-1.5">
                    {/* Top Meta Strip */}
                    <div className="flex items-center justify-between text-[11px] font-mono text-text-muted">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <MediaLogo sourceName={sourceName} url={article.url} size="xs" />
                        <span className="font-semibold text-text-secondary uppercase tracking-wider text-[10px] truncate">
                          {sourceName}
                        </span>
                        {isCritical && (
                          <span className="text-[9.5px] font-mono font-bold text-rose-500 uppercase tracking-wider">
                            · Critical
                          </span>
                        )}
                        {isHigh && (
                          <span className="text-[9.5px] font-mono font-bold text-amber-500 dark:text-amber-400 uppercase tracking-wider">
                            · High
                          </span>
                        )}
                        {article.isAiEnriched && (
                          <span className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono text-[8.5px] font-bold border border-blue-500/20" title="AI Enriched">
                            <Sparkles className="h-2 w-2" />
                            AI
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <time className="tabular-nums text-[10px]">
                          {mounted ? formatTimeAgo(article.datetime) : ''}
                        </time>
                        <ArrowUpRight className="h-3 w-3 text-text-muted/40 opacity-0 group-hover:opacity-100 transition-all transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </div>
                    </div>

                    {/* Headline */}
                    <h3 className="text-[13px] sm:text-[13.5px] font-semibold tracking-tight text-text-primary leading-snug group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors line-clamp-2">
                      <button type="button" onClick={() => setSelectedStoryIndex(index)} className="text-left hover:underline focus-visible:underline">
                        {decodeHtmlEntities(article.headline)}
                      </button>
                    </h3>

                    {/* Excerpt */}
                    <p className="text-[11.5px] text-text-muted leading-relaxed line-clamp-2 font-normal">
                      {decodeHtmlEntities(article.summary)}
                    </p>
                  </div>

                  {/* Bottom Strip: Tickers & Syndication */}
                  {hasFooter && (
                    <div className="mt-2.5 pt-2 border-t border-hairline/50 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {displayTickers.slice(0, 3).map((sym) => (
                          <Link
                            key={sym}
                            href={`/stocks/${sym}`}
                            prefetch={false}
                            className="font-mono text-[9.5px] font-medium text-text-secondary hover:text-blue-600 dark:hover:text-blue-400 bg-surface-3/70 hover:bg-surface-3 px-1.5 py-0.2 rounded-sm border border-hairline transition-colors"
                          >
                            ${sym}
                          </Link>
                        ))}
                        {article.sourceCount && article.sourceCount > 1 && (
                          <span className="font-mono text-[9.5px] text-text-muted/80">
                            +{article.sourceCount - 1} wires
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isBullish && (
                          <span className="text-[10px] font-mono text-positive flex items-center gap-0.5 font-medium">
                            <TrendingUp className="h-3 w-3" />
                          </span>
                        )}
                        {isBearish && (
                          <span className="text-[10px] font-mono text-negative flex items-center gap-0.5 font-medium">
                            <TrendingDown className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Quiet Infinite Load Sentinel */}
        {hasMore ? (
          <div ref={sentinelRef} className="pt-8 pb-4 flex flex-col items-center justify-center">
            {isLoadingMore || isServerFetching ? (
              <div className="flex items-center gap-2 font-mono text-xs text-text-muted py-2">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-ping" />
                <span>Streaming wire stories...</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={loadMore}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-hairline bg-surface-2/60 hover:bg-surface-2 text-xs font-mono text-text-secondary hover:text-text-primary transition-all cursor-pointer shadow-xs active:scale-98"
              >
                <span>Load More</span>
                <span className="tabular-nums text-text-muted">
                  {tabHasMore[activeTab] !== false
                    ? `(${displayedArticles.length} loaded)`
                    : `(${displayedArticles.length} of ${filteredArticles.length})`}
                </span>
              </button>
            )}
          </div>
        ) : (
          filteredArticles.length > 0 && (
            <div className="py-8 text-center text-xs text-text-muted/70 font-mono tracking-wider">
              — End of wire stream · {filteredArticles.length} stories —
            </div>
          )
        )}
      </div>

      {/* Reader Modal */}
      {selectedStoryIndex !== null && (
        <MarketNewsReaderModal
          articles={filteredArticles}
          initialIndex={selectedStoryIndex}
          open={selectedStoryIndex !== null}
          onClose={() => setSelectedStoryIndex(null)}
        />
      )}
    </section>
  );
}
