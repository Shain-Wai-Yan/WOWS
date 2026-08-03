import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { getStockQuote } from "@/lib/actions/finnhub.actions";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import SymbolLogo from "@/components/SymbolLogo";
import CompareForm from "@/components/compare/CompareForm";

const MAX_SYMBOLS = 4;
const DEFAULT_SYMBOLS = ["AAPL", "MSFT"];

/**
 * Side-by-side symbol comparison.
 *
 * The symbols live in the query string so a comparison is linkable and
 * separately indexable — "X vs Y" is one of the highest-volume search patterns
 * in finance, and each pairing is its own page as far as a crawler is
 * concerned.
 */

function parseSymbols(raw: string | undefined): string[] {
  if (!raw) return [];

  return Array.from(
    new Set(
      raw
        .split(",")
        .map((s) => s.trim().toUpperCase())
        // Permit the dot and dash used by international and crypto tickers
        // (VOD.L, BTC-USD) but nothing that could reshape a provider URL.
        .filter((s) => /^[A-Z0-9.\-]{1,15}$/.test(s)),
    ),
  ).slice(0, MAX_SYMBOLS);
}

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

type ComparePageProps = { searchParams: Promise<{ symbols?: string }> };

export async function generateMetadata({ searchParams }: ComparePageProps): Promise<Metadata> {
  const symbols = parseSymbols((await searchParams).symbols);

  if (symbols.length < 2) {
    return {
      title: "Compare Stocks",
      description:
        "Put two or more stocks side by side — price, daily change and performance on one chart.",
      alternates: { canonical: "/compare" },
    };
  }

  const joined = symbols.join(" vs ");
  return {
    title: `${joined} — compare`,
    description: `${joined}: price, daily change and performance compared side by side on WOWS.`,
    alternates: { canonical: `/compare?symbols=${symbols.join(",")}` },
  };
}

const ComparePage = async ({ searchParams }: ComparePageProps) => {
  const requested = parseSymbols((await searchParams).symbols);
  const symbols = requested.length > 0 ? requested : DEFAULT_SYMBOLS;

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
          {requested.length >= 2 ? requested.join(" vs ") : "Compare stocks"}
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">
          Up to {MAX_SYMBOLS} symbols side by side, with today&apos;s numbers and a rebased
          performance chart.
        </p>
      </header>

      <div className="mb-6">
        <CompareForm symbols={symbols} max={MAX_SYMBOLS} />
      </div>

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
          />
        </PanelBody>
      </Panel>
    </div>
  );
};

export default ComparePage;
