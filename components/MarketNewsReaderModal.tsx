'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Minus,
  Newspaper,
  Search,
  TrendingDown,
  TrendingUp,
  User,
  X,
  Sparkles,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { NewsArticleItem } from './NewsSection';
import type { NewsAiEnrichment } from '@/lib/news/ai/provider';
import MediaLogo from './MediaLogo';
import { decodeHtmlEntities } from '@/lib/news/html-decode';
import { isValidTickerSymbol } from '@/lib/news/entity-resolver';

function formatTimeAgo(timestamp: number): string {
  const diffSec = Math.floor(Date.now() / 1000 - timestamp);
  if (diffSec < 60) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function formatCategory(cat: string): string {
  switch (cat.toUpperCase()) {
    case 'MONETARY_POLICY':
      return 'Monetary Policy';
    case 'MACRO_ECONOMY':
    case 'MACRO':
      return 'Macro Economy';
    case 'EARNINGS':
      return 'Earnings';
    case 'ENERGY_COMMODITIES':
      return 'Energy & Commodities';
    case 'REGULATORY':
    case 'REGULATORY_LEGAL':
      return 'Regulatory';
    case 'MARKET_ACTION':
      return 'Market Action';
    default:
      return cat.replace(/_/g, ' ');
  }
}

/**
 * Bearish -> Bullish horizontal scale meter
 */
function SentimentScale({ score }: { score: number }) {
  const clamped = Math.max(-1, Math.min(1, score));
  const pct = ((clamped + 1) / 2) * 100;

  return (
    <span className="relative inline-block h-[3px] w-12 shrink-0 rounded-full" aria-hidden>
      <span className="absolute inset-0 rounded-full bg-current opacity-25" />
      <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-current opacity-60" />
      <span
        className="absolute inset-y-0 rounded-full bg-current"
        style={{
          left: `${Math.min(50, pct)}%`,
          width: `${Math.max(Math.abs(pct - 50), 6)}%`,
        }}
      />
    </span>
  );
}

function SentimentBadge({ sentiment, score }: { sentiment: string; score: number }) {
  const isBullish = sentiment === 'bullish';
  const isBearish = sentiment === 'bearish';
  const scoreStr = `${score > 0 ? '+' : ''}${score.toFixed(2)}`;

  if (isBullish) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-300 dark:text-emerald-400 dark:bg-emerald-500/15 dark:border-emerald-500/30">
        <TrendingUp className="h-3 w-3 shrink-0" />
        <span>Bullish</span>
        <SentimentScale score={score} />
        <span className="font-mono text-[10px] tabular-nums opacity-90">{scoreStr}</span>
      </span>
    );
  }

  if (isBearish) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-300 dark:text-rose-400 dark:bg-rose-500/15 dark:border-rose-500/30">
        <TrendingDown className="h-3 w-3 shrink-0" />
        <span>Bearish</span>
        <SentimentScale score={score} />
        <span className="font-mono text-[10px] tabular-nums opacity-90">{scoreStr}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold text-text-secondary bg-surface-2 border border-hairline">
      <Minus className="h-3 w-3 shrink-0 text-text-muted" />
      <span>Neutral</span>
      <SentimentScale score={score} />
      <span className="font-mono text-[10px] tabular-nums opacity-85">{scoreStr}</span>
    </span>
  );
}

const ArticleHeroImage = memo(function ArticleHeroImage({
  src,
  alt,
  eager = false,
  sourceName,
}: {
  src?: string;
  alt: string;
  eager?: boolean;
  sourceName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-surface-2 via-surface-1 to-surface-0">
        <div className="flex flex-col items-center gap-2 text-text-muted">
          <Newspaper className="h-10 w-10 sm:h-12 sm:w-12 opacity-60" strokeWidth={1.5} />
          <span className="text-[11px] font-mono tracking-widest uppercase">
            {sourceName ? `${sourceName} · Market Wire` : 'Market Wire Preview'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailed(true)}
      className="h-full w-full object-cover"
    />
  );
});

const ReaderSlide = memo(function ReaderSlide({
  article,
  eager,
  onClose,
  onAnalyzeInChat,
}: {
  article: NewsArticleItem;
  eager: boolean;
  onClose: () => void;
  onAnalyzeInChat?: (article: NewsArticleItem) => void;
}) {
  const [localEnrichment, setLocalEnrichment] = useState<NewsAiEnrichment | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  useEffect(() => {
    setLocalEnrichment(null);
    setIsAnalyzing(false);
    setAnalyzeError(null);
  }, [article.id]);

  const handleAnalyzeWithAI = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalyzeError(null);
    try {
      const res = await fetch('/api/news/enrich', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyId: String(article.id),
          headline: article.headline,
          summary: article.summary,
          source: article.primaryAuthority || article.source,
        }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await res.json();
      if (!res.ok || !data.enrichment) {
        throw new Error(data.error || 'AI analysis temporarily unavailable');
      }
      setLocalEnrichment(data.enrichment as NewsAiEnrichment);
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string } | undefined;
      const msg = errorObj?.name === 'TimeoutError'
        ? 'AI analysis timed out. The inference provider is experiencing high load.'
        : (errorObj?.message || 'Analysis failed. Please try again.');
      setAnalyzeError(msg);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const domain = getDomain(article.url);
  const tickers = useMemo(() => {
    const list: string[] = [];
    const addClean = (raw: string) => {
      const sym = raw.trim().toUpperCase().replace(/^\$/, '');
      if (isValidTickerSymbol(sym) && !list.includes(sym)) {
        list.push(sym);
      }
    };

    if (article.tickers) {
      for (const t of article.tickers) addClean(t);
    }
    if (localEnrichment?.affectedTickers) {
      for (const t of localEnrichment.affectedTickers) addClean(t);
    }
    if (article.related) {
      for (const t of article.related.split(',')) addClean(t);
    }
    return list.slice(0, 8);
  }, [article.tickers, article.related, localEnrichment]);

  const activeDirection = (localEnrichment?.direction || article.direction || 'NEUTRAL').toUpperCase();
  const sentiment = activeDirection === 'BULLISH' ? 'bullish' : activeDirection === 'BEARISH' ? 'bearish' : 'neutral';
  const sentimentScore = sentiment === 'bullish' ? 0.7 : sentiment === 'bearish' ? -0.7 : 0;

  const hasAi = Boolean((article.isAiEnriched && article.impactSummary) || (localEnrichment && localEnrichment.impactSummary));
  const activeImpact = localEnrichment?.impactSummary || article.impactSummary;
  const activeTradingImplication = localEnrichment?.tradingImplication || article.tradingImplication;
  const activeMacroAssets = localEnrichment?.macroAssets || article.macroAssets;
  const activeConfidence = localEnrichment?.confidence || article.confidence;

  return (
    <article className="relative flex h-full snap-start snap-always flex-col shrink-0 select-text bg-surface-1">
      {/* ── 1. Hero Banner Area (Clean banner with smooth bottom fade) ── */}
      <div className="relative h-44 sm:h-52 shrink-0 overflow-hidden bg-surface-2">
        <ArticleHeroImage
          key={article.image || article.id}
          src={article.image}
          alt={article.headline}
          eager={eager}
          sourceName={article.primaryAuthority || article.source}
        />

        {/* Soft gradient dissolve into card surface */}
        <div className="absolute inset-0 bg-gradient-to-t from-surface-1 via-transparent to-transparent pointer-events-none" />
      </div>

      {/* ── 2. Scrollable Body Content ── */}
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-3 sm:px-6 sm:py-4 pr-14 sm:pr-16 scrollbar-thin scrollbar-thumb-surface-3">
        {/* Floating metadata line: Source badge, time ago, sentiment */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-text-primary px-2 py-0.5 rounded bg-surface-2 border border-hairline">
            <MediaLogo sourceName={article.primaryAuthority || article.source} url={article.url} size="xs" />
            <span>{article.primaryAuthority || article.source}</span>
          </span>

          <span className="flex items-center gap-1 font-mono text-[11px] text-text-muted">
            <Clock className="h-3 w-3 opacity-80" />
            {formatTimeAgo(article.datetime)}
          </span>

          <SentimentBadge sentiment={sentiment} score={sentimentScore} />
        </div>

        {/* Headline — High contrast dark text on light mode, clean white on dark mode */}
        <h2 className="text-balance text-base sm:text-lg md:text-xl font-bold leading-snug tracking-tight text-text-primary">
          {decodeHtmlEntities(article.headline)}
        </h2>

        {/* Clean summary paragraph */}
        <p className="text-xs sm:text-sm leading-relaxed text-text-secondary font-normal">
          {decodeHtmlEntities(article.summary)}
        </p>

        {/* Author / Source attribution */}
        <div className="flex items-center gap-1.5 text-xs text-text-muted pt-0.5">
          <MediaLogo sourceName={article.primaryAuthority || article.source} url={article.url} size="xs" />
          <span>
            Reported by <strong className="text-text-primary font-medium">{article.primaryAuthority || article.source}</strong>
          </span>
          {article.sourceCount && article.sourceCount > 1 ? (
            <span className="text-[11px] font-mono text-text-muted">
              · syndicated across {article.sourceCount} publishers
            </span>
          ) : null}
        </div>

        {/* AI Market Impact Intelligence Block (NVIDIA NIM / Gemini) */}
        {hasAi ? (
          <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 dark:bg-blue-500/10 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Market Intelligence</span>
              </div>
              {activeConfidence ? (
                <span className="text-[10px] font-mono text-blue-600/80 dark:text-blue-400/80 font-medium">
                  Confidence: {Math.round(activeConfidence * 100)}%
                </span>
              ) : null}
            </div>

            {activeImpact && (
              <p className="text-xs sm:text-sm text-text-primary leading-relaxed font-medium">
                {activeImpact}
              </p>
            )}

            {activeTradingImplication && (
              <div className="pt-1.5 border-t border-blue-500/15">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 block mb-0.5">
                  Trading Implication
                </span>
                <p className="text-xs text-text-secondary leading-relaxed">
                  {activeTradingImplication}
                </p>
              </div>
            )}

            {activeMacroAssets && activeMacroAssets.length > 0 && (
              <div className="flex items-center gap-1.5 pt-1 text-[11px] font-mono text-text-muted">
                <span>Macro Proxies:</span>
                <div className="flex flex-wrap gap-1">
                  {activeMacroAssets.map((proxy: string) => (
                    <span key={proxy} className="px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-300 font-bold">
                      ${proxy}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="pt-1">
            <button
              type="button"
              onClick={handleAnalyzeWithAI}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-600 dark:text-blue-400 transition-all cursor-pointer active:scale-[0.98] disabled:opacity-60"
            >
              <Sparkles className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>{isAnalyzing ? 'Analyzing with AI...' : 'Analyze with AI'}</span>
            </button>
            {analyzeError && (
              <p className="text-[11px] text-rose-500 mt-1 font-mono">{analyzeError}</p>
            )}
          </div>
        )}

        {/* Category taxonomy badges */}
        {article.category && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            <span className="neu-pill px-2.5 py-0.5 text-[11px] font-mono font-medium text-text-secondary uppercase tracking-wide">
              {formatCategory(article.category)}
            </span>
            {article.importance && (
              <span className="neu-pill px-2.5 py-0.5 text-[11px] font-mono font-medium text-text-secondary uppercase tracking-wide">
                {article.importance}
              </span>
            )}
          </div>
        )}

        {/* Ticker / Affected Assets section */}
        {tickers.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-[var(--neu-rim-dark)]">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Affected Assets
            </span>
            <div className="flex flex-wrap gap-2">
              {tickers.map((sym) => {
                const toneClass =
                  sentiment === 'bullish'
                    ? 'text-emerald-500 hover:text-emerald-400'
                    : sentiment === 'bearish'
                      ? 'text-rose-500 hover:text-rose-400'
                      : 'text-text-primary hover:text-brand-400';

                return (
                  <Link
                    key={sym}
                    href={`/stocks/${encodeURIComponent(sym)}`}
                    prefetch={false}
                    onClick={onClose}
                    className={`inline-flex items-center gap-1.5 neu-btn rounded-xl px-2.5 py-1 text-xs font-mono font-bold transition-all ${toneClass}`}
                    title={`Open ${sym} stock chart`}
                  >
                    <span>${sym}</span>
                    <span className="font-normal opacity-85 text-[10px]">
                      · {sentiment === 'bullish' ? 'Bullish' : sentiment === 'bearish' ? 'Bearish' : 'Neutral'}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── 3. Bottom Action Bar ── */}
      <div className="flex items-center justify-between gap-3 border-t border-[var(--neu-rim-dark)] px-5 py-3 sm:px-6 bg-[var(--neu-surface)] shrink-0">
        <div className="flex items-center gap-2">
          <a
            href={article.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl neu-btn neu-convex px-4 py-2 text-xs sm:text-sm font-semibold text-text-primary transition-all active:scale-[0.98] cursor-pointer"
          >
            <ExternalLink className="h-4 w-4 text-brand-400" />
            <span>Visit Article</span>
          </a>

          {onAnalyzeInChat && (
            <button
              type="button"
              onClick={() => {
                onAnalyzeInChat(article);
                onClose();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-amber-500 hover:text-amber-400 transition-all active:scale-[0.98] cursor-pointer border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 hover:border-amber-500/50"
              title="Discuss with Schema AI"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>Ask Schema AI</span>
            </button>
          )}
        </div>

        {domain && (
          <span className="truncate text-xs font-mono text-text-muted" title={article.url}>
            {domain}
          </span>
        )}
      </div>
    </article>
  );
});

export interface MarketNewsReaderModalProps {
  articles: NewsArticleItem[];
  initialIndex: number;
  open?: boolean;
  onClose: () => void;
  onAnalyzeInChat?: (article: NewsArticleItem) => void;
}

export default function MarketNewsReaderModal({
  articles,
  initialIndex,
  onClose,
  onAnalyzeInChat,
}: MarketNewsReaderModalProps) {
  const feedRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const rafRef = useRef<number>(0);
  const alignedRef = useRef(false);

  const trimmed = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!articles) return [];
    if (!trimmed) return articles;
    return articles.filter((a) => {
      const h = (a.headline || '').toLowerCase();
      const s = (a.summary || '').toLowerCase();
      const src = (a.primaryAuthority || a.source || '').toLowerCase();
      const cat = (a.category || '').toLowerCase();
      const tickers = (a.tickers || []).some((t) => t.toLowerCase().includes(trimmed));
      const rel = (a.related || '').toLowerCase();
      return h.includes(trimmed) || s.includes(trimmed) || src.includes(trimmed) || cat.includes(trimmed) || tickers || rel.includes(trimmed);
    });
  }, [articles, trimmed]);

  // Scroll to index helper
  const scrollToIndex = useCallback((targetIndex: number) => {
    const el = feedRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(targetIndex, visible.length - 1));
    const top = clamped * el.clientHeight;
    el.scrollTo({ top, behavior: 'smooth' });
    setActiveIndex(clamped);
  }, [visible.length]);

  // Align to initial article once layout is ready
  const setFeedCallback = useCallback(
    (el: HTMLDivElement | null) => {
      feedRef.current = el;
      if (!el || alignedRef.current) return;
      if (initialIndex <= 0) {
        alignedRef.current = true;
        return;
      }
      const ro = new ResizeObserver(() => {
        if (el.clientHeight === 0) return;
        el.scrollTop = initialIndex * el.clientHeight;
        alignedRef.current = true;
        ro.disconnect();
      });
      ro.observe(el);
      return () => ro.disconnect();
    },
    [initialIndex]
  );

  // Reset to top when search query changes
  useEffect(() => {
    feedRef.current?.scrollTo({ top: 0 });
    setActiveIndex(0);
  }, [trimmed]);

  // Track active slide on scroll
  const handleScroll = useCallback(() => {
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = feedRef.current;
      if (!el || el.clientHeight === 0) return;
      const idx = Math.round(el.scrollTop / el.clientHeight);
      setActiveIndex((prev) => (prev === idx ? prev : idx));
    });
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown' || e.key === 'j') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'k') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    },
    [activeIndex, scrollToIndex]
  );

  const counterCurrent = visible.length > 0 ? Math.min(activeIndex + 1, visible.length) : 0;

  return (
    <Dialog open onOpenChange={(openState) => !openState && onClose()}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/75 backdrop-blur-md"
        className="!fixed flex h-[min(90vh,46rem)] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl neu-card border-[var(--neu-rim-dark)] rounded-2xl shadow-[0_25px_70px_rgba(0,0,0,0.35)]"
        onKeyDown={handleKeyDown}
      >
        <DialogTitle className="sr-only">Market News Reader</DialogTitle>
        <DialogDescription className="sr-only">Article preview and metadata</DialogDescription>

        {/* ── Header: Search + Position Counter + Close button ── */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--neu-rim-dark)] py-2.5 px-4 bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)]">
          <div className="relative w-full max-w-56">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search news..."
              className="h-8 w-full rounded-xl neu-inset-sm pl-8 pr-7 text-xs text-text-primary placeholder:text-text-muted/70 focus:outline-none transition-all"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary"
                aria-label="Clear search"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="whitespace-nowrap font-mono text-xs tabular-nums text-text-muted">
              {visible.length > 0 ? `${counterCurrent} / ${visible.length}` : '0 / 0'}
            </span>

            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-3 transition-colors cursor-pointer"
              aria-label="Close reader"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* ── Main Viewport: Vertical snap feed with floating prev/next rail ── */}
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            ref={setFeedCallback}
            onScroll={handleScroll}
            className="h-full snap-y snap-mandatory overflow-y-auto scrollbar-none"
          >
            {visible.map((article, i) => (
              <ReaderSlide
                key={article.id || article.url}
                article={article}
                eager={Math.abs(i - activeIndex) <= 1}
                onClose={onClose}
                onAnalyzeInChat={onAnalyzeInChat}
              />
            ))}

            {visible.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                <Search className="h-8 w-8 text-text-muted/50" />
                <p className="text-sm font-medium text-text-secondary">Nothing matches your search</p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="rounded-xl border border-hairline bg-surface-2 px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-surface-3 transition-colors cursor-pointer"
                >
                  Clear search
                </button>
              </div>
            )}
          </div>

          {/* Prev/Next floating button rail on right side */}
          {visible.length > 1 && (
            <div className="pointer-events-none absolute inset-y-0 right-3 z-20 flex flex-col items-center justify-center gap-2">
              <button
                type="button"
                className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface-2 text-text-secondary transition-all hover:text-text-primary hover:bg-surface-3 hover:border-hairline-strong disabled:pointer-events-none disabled:opacity-30 cursor-pointer shadow-elev-1"
                disabled={activeIndex <= 0}
                onClick={() => scrollToIndex(activeIndex - 1)}
                aria-label="Previous article"
                title="Previous article (ArrowUp)"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface-2 text-text-secondary transition-all hover:text-text-primary hover:bg-surface-3 hover:border-hairline-strong disabled:pointer-events-none disabled:opacity-30 cursor-pointer shadow-elev-1"
                disabled={activeIndex >= visible.length - 1}
                onClick={() => scrollToIndex(activeIndex + 1)}
                aria-label="Next article"
                title="Next article (ArrowDown)"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
