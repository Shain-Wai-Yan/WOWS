import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ExternalLink, Scale, ChevronRight } from "lucide-react";
import { getStockQuote } from "@/lib/actions/finnhub.actions";
import AdvancedChart from "@/components/AdvancedChart";
import SymbolLogo from "@/components/SymbolLogo";
import CompareForm from "@/components/compare/CompareForm";
import RelativePerformanceBenchmark from "@/components/compare/RelativePerformanceBenchmark";
import { MAX_COMPARE_SYMBOLS } from "@/lib/seo/compare-pairs";

function formatCompactNumber(num: number | undefined | null): string {
  if (num === undefined || num === null || isNaN(num)) return "—";
  if (num >= 1e12) return (num / 1e12).toFixed(2) + "T";
  if (num >= 1e9) return (num / 1e9).toFixed(2) + "B";
  if (num >= 1e6) return (num / 1e6).toFixed(2) + "M";
  if (num >= 1e3) return (num / 1e3).toFixed(1) + "K";
  return num.toLocaleString();
}

function formatDisplayPrice(price: number | undefined | null): string {
  if (price == null || isNaN(price)) return "—";
  return Number(price).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * The comparison body — stat cards, per-symbol charts, and the rebased
 * overlay — shared by `/compare` (the query-string form, still how the
 * in-app picker navigates while building a set) and `/compare/[pair]` (the
 * pretty, indexable "aapl-vs-msft" path). Extracted so the two routes render
 * identically by construction rather than by two hand-kept-in-sync copies.
 */

const CHART_GRID: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 xl:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4",
};

export default async function CompareView({
  symbols,
  heading,
  showForm = true,
}: {
  symbols: string[];
  /** Defaults to "A vs B"; the pretty-path route passes its own so the H1
   *  doesn't imply query-string navigation when there is none. */
  heading?: string;
  /** The bare `/compare` picker shows the add/remove form; a pretty-path
   *  comparison is a fixed, linkable page and does not. */
  showForm?: boolean;
}) {
  const quotes = await Promise.all(
    symbols.map(async (symbol) => {
      const quote = await getStockQuote(symbol).catch(() => null);
      return { symbol, quote };
    }),
  );

  return (
    <div className="page-shell pb-12 sm:pb-16 space-y-4 sm:space-y-6">
      {/* ── Breadcrumb & Header ── */}
      <header className="neu-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 lg:p-7 border border-[var(--neu-rim)]">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 mb-3.5 sm:mb-4">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[var(--neu-text-secondary)] min-w-0 max-w-full">
            <Link href="/" className="hover:text-amber-500 transition-colors shrink-0">Home</Link>
            <ChevronRight className="w-3.5 h-3.5 opacity-50 shrink-0" />
            <Link href="/compare" className="hover:text-amber-500 transition-colors shrink-0">Compare</Link>
            <ChevronRight className="w-3.5 h-3.5 opacity-50 shrink-0" />
            <span className="font-mono text-amber-500 font-semibold truncate">{symbols.join(" vs ")}</span>
          </nav>

          <div className="neu-pill-inset px-2.5 sm:px-3 py-1 flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-mono font-medium text-emerald-500 shrink-0">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span>Live Side-by-Side</span>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
          <div>
            <div className="flex items-start sm:items-center gap-2.5 sm:gap-3">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl neu-btn flex items-center justify-center text-amber-500 shrink-0 mt-0.5 sm:mt-0">
                <Scale className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-[var(--neu-text-primary)] break-words">
                {heading ?? symbols.join(" vs ")}
              </h1>
            </div>
            <p className="mt-2 text-xs sm:text-sm text-[var(--neu-text-secondary)] max-w-2xl leading-relaxed">
              Multi-asset real-time analysis comparing quotes, synchronized candlestick charts, and rebased percentage performance benchmark across {symbols.length} of {MAX_COMPARE_SYMBOLS} selected assets.
            </p>
          </div>
        </div>
      </header>

      {/* ── Symbol Selector Form ── */}
      {showForm && (
        <div>
          <CompareForm symbols={symbols} max={MAX_COMPARE_SYMBOLS} />
        </div>
      )}

      {/* ── Stat Cards ── */}
      <div className={`grid gap-2.5 sm:gap-4 ${CHART_GRID[symbols.length] ?? "grid-cols-1 sm:grid-cols-2"}`}>
        {quotes.map(({ symbol, quote }) => {
          const up = (quote?.changePercent ?? 0) >= 0;
          const change = quote?.change != null ? Number(quote.change).toFixed(2) : null;
          const pct = quote?.changePercent != null ? Number(quote.changePercent).toFixed(2) : null;

          return (
            <div
              key={symbol}
              className="neu-card rounded-xl sm:rounded-3xl p-2.5 sm:p-5 border border-[var(--neu-rim)] transition-all duration-200 group flex flex-col justify-between overflow-hidden"
            >
              <div>
                {/* Header row: Logo, Ticker, Exchange & Quick Link */}
                <div className="flex items-center justify-between gap-1.5 mb-1.5 sm:mb-3">
                  <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                    <div className="neu-inset-sm p-1 sm:p-1.5 rounded-lg sm:rounded-xl shrink-0">
                      <SymbolLogo symbol={symbol} size="sm" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs sm:text-base font-bold text-[var(--neu-text-primary)] group-hover:text-amber-500 transition-colors">
                          {symbol}
                        </span>
                        {quote?.currency && (
                          <span className="neu-pill-inset px-1.5 py-0.5 text-[9px] sm:text-[10px] font-mono text-[var(--neu-text-secondary)]">
                            {quote.currency}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[10px] sm:text-xs text-[var(--neu-text-secondary)]">
                        {quote?.longName || quote?.fullExchangeName || "Equity"}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={`/stocks/${symbol}`}
                    title={`View full chart & analysis for ${symbol}`}
                    className="neu-btn rounded-lg sm:rounded-xl p-1 sm:p-2 text-[var(--neu-text-secondary)] hover:text-amber-500 transition-colors shrink-0 touch-manipulation flex items-center justify-center"
                  >
                    <ExternalLink className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                  </Link>
                </div>

                {/* Price & Change */}
                {quote && quote.price != null ? (
                  <div className="mb-1.5 sm:mb-4">
                    <div className="flex items-baseline justify-between gap-1 sm:gap-2">
                      <span className="tnum font-mono text-base sm:text-2xl font-extrabold text-[var(--neu-text-primary)] tracking-tight">
                        ${formatDisplayPrice(quote.price)}
                      </span>
                      <div
                        className={`neu-pill-inset px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-mono font-bold flex items-center gap-0.5 sm:gap-1 shrink-0 ${
                          up ? "text-emerald-500" : "text-rose-500"
                        }`}
                      >
                        {up ? (
                          <ArrowUpRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                        ) : (
                          <ArrowDownRight className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                        )}
                        <span className="whitespace-nowrap">
                          {up ? "+" : ""}{change} ({up ? "+" : ""}{pct}%)
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mb-1.5 sm:mb-4">
                    <p className="neu-pill-inset px-2 py-1 text-[10px] sm:text-xs font-mono text-[var(--neu-text-secondary)] inline-block">
                      Awaiting live quote...
                    </p>
                  </div>
                )}
              </div>

              {/* Day Metrics Strip */}
              {quote && (
                <div className="pt-1.5 sm:pt-3 border-t border-[var(--neu-rim-dark)]/50 flex items-center justify-between gap-2 text-[9px] sm:text-[11px] font-mono">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-[9px] sm:text-[10px] text-[var(--neu-text-secondary)] uppercase tracking-wider shrink-0">Range</span>
                    <span className="text-[var(--neu-text-primary)] font-medium truncate">
                      {quote.dayLow != null && quote.dayHigh != null
                        ? `$${formatDisplayPrice(quote.dayLow)}–$${formatDisplayPrice(quote.dayHigh)}`
                        : "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-right shrink-0">
                    <span className="text-[9px] sm:text-[10px] text-[var(--neu-text-secondary)] uppercase tracking-wider shrink-0">
                      {quote.marketCap ? "Cap" : "Vol"}
                    </span>
                    <span className="text-[var(--neu-text-primary)] font-medium">
                      {quote.marketCap
                        ? formatCompactNumber(quote.marketCap)
                        : formatCompactNumber(quote.volume)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── One chart per symbol ──
          The user explicitly requested to keep this section untouched */}
      <div>
        <AdvancedChart
          symbols={symbols}
          defaultPanes={symbols.length}
          storageKey="wows:compare-charts"
          title="Comparison"
          narrowBehaviour="stack"
        />
      </div>

      {/* ── Overlaid relative performance benchmark ── */}
      <RelativePerformanceBenchmark symbols={symbols} />
    </div>
  );
}
