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
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { NormalizedCryptoNews } from '@/lib/market-engine/crypto-news/types.ts';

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

function getDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function formatCategory(cat: string): string {
  switch (cat) {
    case 'MACRO': return 'Economy Macro';
    case 'CRYPTO_POLICY': return 'Crypto Policy';
    case 'MARKET_STRUCTURE': return 'Market Structure';
    case 'ASSET': return 'Asset Analysis';
    case 'GENERAL': return 'General Crypto';
    default: return cat.replace(/_/g, ' ');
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
}: {
  src?: string;
  alt: string;
  eager?: boolean;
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
          <span className="text-[11px] font-mono tracking-widest uppercase">Crypto Wire Preview</span>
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
}: {
  article: NormalizedCryptoNews;
  eager: boolean;
  onClose: () => void;
}) {
  const domain = getDomain(article.url);
  const tickers = useMemo(() => {
    const list: string[] = [];
    if (article.primaryAsset) list.push(article.primaryAsset);
    for (const sym of article.relatedAssets || []) {
      if (!list.includes(sym)) list.push(sym);
    }
    return list;
  }, [article.primaryAsset, article.relatedAssets]);

  return (
    <article className="relative flex h-full snap-start snap-always flex-col shrink-0 select-text bg-surface-1">
      {/* ── 1. Hero Banner Area (Clean banner with smooth bottom fade) ── */}
      <div className="relative h-44 sm:h-52 shrink-0 overflow-hidden bg-surface-2">
        <ArticleHeroImage key={article.imageUrl || article.id} src={article.imageUrl} alt={article.title} eager={eager} />

        {/* Soft gradient dissolve into card surface */}
        <div className="absolute inset-0 bg-gradient-to-t from-surface-1 via-surface-1/40 to-transparent pointer-events-none" />
      </div>

      {/* ── 2. Scrollable Body Content ── */}
      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-3 sm:px-6 sm:py-4 pr-14 sm:pr-16 scrollbar-thin scrollbar-thumb-surface-3">
        {/* Floating metadata line: Source badge, time ago, sentiment */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs">
          <span className="font-semibold text-text-primary px-2 py-0.5 rounded bg-surface-2 border border-hairline">
            {article.source}
          </span>

          <span className="flex items-center gap-1 font-mono text-[11px] text-text-muted">
            <Clock className="h-3 w-3 opacity-80" />
            {formatTimeAgo(article.publishedAt)}
          </span>

          <SentimentBadge sentiment={article.sentiment} score={article.sentimentScore} />
        </div>

        {/* Headline — High contrast dark text on light mode, clean white on dark mode */}
        <h2 className="text-balance text-base sm:text-lg md:text-xl font-bold leading-snug tracking-tight text-text-primary">
          {article.title}
        </h2>

        {/* Clean summary paragraph */}
        <p className="text-xs sm:text-sm leading-relaxed text-text-secondary font-normal">
          {article.summary}
        </p>

        {/* Author / Source attribution */}
        <div className="flex items-center gap-1.5 text-xs text-text-muted pt-0.5">
          <User className="h-3.5 w-3.5 opacity-70" />
          <span>Reported by <strong className="text-text-primary font-medium">{article.source}</strong></span>
          {article.clusterSize > 1 && (
            <span className="text-[11px] font-mono text-text-muted">
              · syndicated across {article.clusterSize} publishers
            </span>
          )}
        </div>

        {/* Category taxonomy badges */}
        {article.categories.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {article.categories.map((cat) => (
              <span
                key={cat}
                className="px-2.5 py-0.5 rounded-md text-[11px] font-mono font-medium bg-surface-2 text-text-secondary border border-hairline uppercase tracking-wide"
              >
                {formatCategory(cat)}
              </span>
            ))}
          </div>
        )}

        {/* Ticker Sentiment section */}
        {tickers.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-hairline">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Ticker Sentiment
            </span>
            <div className="flex flex-wrap gap-2">
              {tickers.map((sym) => {
                const isPrimary = sym === article.primaryAsset;
                const tone = article.sentiment;
                const toneClass =
                  tone === 'bullish'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20'
                    : tone === 'bearish'
                      ? 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20'
                      : 'border-hairline bg-surface-2 text-text-primary hover:bg-surface-3';

                return (
                  <Link
                    key={sym}
                    href={`/crypto/${encodeURIComponent(sym.toLowerCase())}`}
                    prefetch={false}
                    onClick={onClose}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-mono font-bold transition-colors border ${toneClass}`}
                    title={`Open ${sym} market chart`}
                  >
                    <span>{sym}</span>
                    <span className="font-normal opacity-85 text-[10px]">
                      · {tone === 'bullish' ? 'Somewhat-Bullish' : tone === 'bearish' ? 'Somewhat-Bearish' : 'Neutral'}
                    </span>
                    {isPrimary && article.primaryAssetChange != null && (
                      <span className="ml-0.5 text-[10px] font-semibold opacity-95">
                        ({article.primaryAssetChange > 0 ? '+' : ''}{article.primaryAssetChange.toFixed(2)}%)
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ── 3. Bottom Action Bar ── */}
      <div className="flex items-center justify-between gap-3 border-t border-hairline px-5 py-3 sm:px-6 bg-surface-1/95 shrink-0">
        <a
          href={article.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 active:bg-blue-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm transition-all active:scale-[0.98]"
        >
          <ExternalLink className="h-4 w-4" />
          <span>Visit Article</span>
        </a>

        {domain && (
          <span className="truncate text-xs font-mono text-text-muted" title={article.url}>
            {domain}
          </span>
        )}
      </div>
    </article>
  );
});

export interface CryptoNewsReaderModalProps {
  articles: NormalizedCryptoNews[];
  initialIndex: number;
  onClose: () => void;
}

export function CryptoNewsReaderModal({
  articles,
  initialIndex,
  onClose,
}: CryptoNewsReaderModalProps) {
  const feedRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const rafRef = useRef<number>(0);

  const trimmed = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (!trimmed) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(trimmed) ||
        a.summary.toLowerCase().includes(trimmed) ||
        a.source.toLowerCase().includes(trimmed) ||
        (a.primaryAsset && a.primaryAsset.toLowerCase().includes(trimmed)) ||
        a.relatedAssets?.some((sym) => sym.toLowerCase().includes(trimmed))
    );
  }, [articles, trimmed]);

  const scrollToIndex = useCallback((idx: number) => {
    const el = feedRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(idx, visible.length - 1));
    el.scrollTo({ top: clamped * el.clientHeight, behavior: 'smooth' });
    setActiveIndex(clamped);
  }, [visible.length]);

  // Align to initialIndex when mounted
  const alignedRef = useRef(false);
  const setFeedCallback = useCallback(
    (el: HTMLDivElement | null) => {
      feedRef.current = el;
      if (!el || alignedRef.current) return;
      if (initialIndex <= 0) {
        alignedRef.current = true;
        return;
      }
      if (el.clientHeight > 0) {
        el.scrollTop = initialIndex * el.clientHeight;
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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/75 backdrop-blur-md"
        className="flex h-[min(90vh,46rem)] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl bg-surface-1 border border-hairline rounded-2xl shadow-2xl dark:shadow-[0_25px_50px_-12px_rgba(0,0,0,0.7)]"
        onKeyDown={handleKeyDown}
      >
        <DialogTitle className="sr-only">Crypto News Reader</DialogTitle>
        <DialogDescription className="sr-only">Article preview and metadata</DialogDescription>

        {/* ── Header: Search + Position Counter + Close button ── */}
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-hairline py-2.5 px-4 bg-surface-1/95">
          <div className="relative w-full max-w-56">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search news..."
              className="h-8 w-full rounded-md border border-hairline bg-surface-2 pl-8 pr-7 text-xs text-text-primary placeholder:text-text-muted focus:border-blue-500 focus:bg-surface-1 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 transition-all"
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
              className="flex h-7 w-7 items-center justify-center rounded-md border border-hairline bg-surface-2 text-text-muted hover:bg-surface-3 hover:text-text-primary transition-colors"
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
              />
            ))}

            {visible.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                <Search className="h-8 w-8 text-text-muted/50" />
                <p className="text-sm font-medium text-text-secondary">Nothing matches your search</p>
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="rounded-md border border-hairline bg-surface-2 px-3 py-1.5 text-xs font-medium text-text-secondary hover:bg-surface-3 hover:text-text-primary transition-colors"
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
                className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface-1 text-text-secondary shadow-md backdrop-blur-xs transition-all hover:bg-surface-2 hover:text-text-primary disabled:pointer-events-none disabled:opacity-30"
                disabled={activeIndex <= 0}
                onClick={() => scrollToIndex(activeIndex - 1)}
                aria-label="Previous article"
                title="Previous article (ArrowUp)"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-hairline bg-surface-1 text-text-secondary shadow-md backdrop-blur-xs transition-all hover:bg-surface-2 hover:text-text-primary disabled:pointer-events-none disabled:opacity-30"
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
