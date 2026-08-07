import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { getStockQuote } from "@/lib/actions/finnhub.actions";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import SymbolLogo from "@/components/SymbolLogo";
import CompareForm from "@/components/compare/CompareForm";
import { MAX_COMPARE_SYMBOLS } from "@/lib/seo/compare-pairs";

/**
 * The comparison body — stat cards, per-symbol charts, and the rebased
 * overlay — shared by `/compare` (the query-string form, still how the
 * in-app picker navigates while building a set) and `/compare/[pair]` (the
 * pretty, indexable "aapl-vs-msft" path). Extracted so the two routes render
 * identically by construction rather than by two hand-kept-in-sync copies.
 */

/**
 * Column counts per symbol count.
 *
 * A lookup rather than an interpolated class, because Tailwind only ships
 * classes it can see as complete strings at build time — `md:grid-cols-${n}`
 * compiles to nothing.
 */
const CHART_GRID: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 lg:grid-cols-2",
  3: "grid-cols-1 md:grid-cols-2 xl:grid-cols-3",
  4: "grid-cols-1 md:grid-cols-2",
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
    <div className="page-shell pb-16">
      <header className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          {heading ?? symbols.join(" vs ")}
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">
          Up to {MAX_COMPARE_SYMBOLS} symbols side by side, with today&apos;s numbers and a
          rebased performance chart.
        </p>
      </header>

      {showForm && (
        <div className="mb-6">
          <CompareForm symbols={symbols} max={MAX_COMPARE_SYMBOLS} />
        </div>
      )}

      {/* ── Stat cards ── */}
      <div className={`mb-5 grid gap-3 sm:gap-4 ${CHART_GRID[symbols.length] ?? "grid-cols-1 md:grid-cols-2"}`}>
        {quotes.map(({ symbol, quote }) => {
          const up = (quote?.changePercent ?? 0) >= 0;

          return (
            <Link
              key={symbol}
              href={`/stocks/${symbol}`}
              className="group rounded-xl border border-hairline bg-surface-1 p-4 shadow-elev-1 transition-colors hover:border-hairline-strong hover:bg-tint-strong sm:rounded-2xl"
            >
              <div className="flex items-center gap-2.5">
                <SymbolLogo symbol={symbol} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink">
                    {symbol}
                  </p>
                  <p className="truncate text-[11px] text-gray-500">
                    {quote?.currency ?? "—"}
                  </p>
                </div>
              </div>

              {quote ? (
                <>
                  <p className="tnum mt-3 text-xl font-bold leading-none text-gray-100 sm:text-2xl">
                    {quote.price?.toFixed(2)}
                  </p>
                  <p
                    className={`tnum mt-1.5 flex items-center gap-1 text-sm font-semibold ${
                      up ? "text-green-400" : "text-red-400"
                    }`}
                  >
                    {up ? (
                      <ArrowUpRight className="h-4 w-4" aria-hidden />
                    ) : (
                      <ArrowDownRight className="h-4 w-4" aria-hidden />
                    )}
                    {up ? "+" : ""}
                    {quote.change?.toFixed(2)} ({up ? "+" : ""}
                    {quote.changePercent?.toFixed(2)}%)
                  </p>
                </>
              ) : (
                <p className="mt-3 text-sm text-gray-500">No quote available</p>
              )}
            </Link>
          );
        })}
      </div>

      {/* ── One chart per symbol ──
          Side by side from lg up, stacked on a phone where two charts across
          would each be too narrow to read a candle in. */}
      <div className={`mb-6 grid gap-4 sm:gap-5 ${CHART_GRID[symbols.length] ?? "grid-cols-1 md:grid-cols-2"}`}>
        {symbols.map((symbol) => (
          <Panel key={symbol} className="widget-frame">
            <PanelHeader
              title={
                <span className="flex items-center gap-2">
                  <SymbolLogo symbol={symbol} size="sm" />
                  {symbol}
                </span>
              }
              subtitle="12-month price"
            />
            <PanelBody height={symbols.length > 2 ? "sm" : "md"}>
              <TradingViewWidget
                scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js"
                config={{
                  symbols: [[symbol, `${symbol}|12M`]],
                  chartOnly: true,
                  width: "100%",
                  height: "100%",
                  locale: "en",
                  colorTheme: "dark",
                  isTransparent: true,
                  autosize: true,
                  showVolume: false,
                  showMA: false,
                  fontSize: "10",
                  lineWidth: 2,
                  chartType: "area",
                }}
                className="h-full w-full"
                hideAttribution
                fallbackLabel={`${symbol} price chart`}
              />
            </PanelBody>
          </Panel>
        ))}
      </div>

      {/* ── Overlaid comparison ── */}
      <Panel className="widget-frame">
        <PanelHeader
          title="Relative performance"
          subtitle="All symbols rebased to a common start, so the lines are comparable"
        />
        <PanelBody height="lg">
          <TradingViewWidget
            // Keyed on the symbol set so changing it rebuilds the widget —
            // TradingView reads its config once at mount and will not pick up
            // a new symbol list on its own.
            key={symbols.join(",")}
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js"
            config={{
              symbols: symbols.map((s) => [s, `${s}|12M`]),
              chartOnly: false,
              width: "100%",
              height: "100%",
              locale: "en",
              colorTheme: "dark",
              isTransparent: true,
              autosize: true,
              showVolume: false,
              showMA: false,
              fontSize: "10",
              lineWidth: 2,
              // Percentage rather than absolute price: a $400 stock and a $40
              // stock on one absolute axis makes the cheaper line look flat.
              percentage: true,
            }}
            className="h-full w-full"
            hideAttribution
            fallbackLabel="Relative performance"
          />
        </PanelBody>
      </Panel>
    </div>
  );
}
