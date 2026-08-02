import type { Metadata } from "next";
import Link from "next/link";
import { getStockQuote } from "@/lib/actions/finnhub.actions";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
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
          Up to {MAX_SYMBOLS} symbols on one chart, with today&apos;s numbers side by side.
        </p>
      </header>

      <div className="mb-6">
        <CompareForm symbols={symbols} max={MAX_SYMBOLS} />
      </div>

      {/* ── Numbers ── */}
      <div className="mb-6 overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline text-left text-xs uppercase tracking-wide text-gray-500">
                <th scope="col" className="px-4 py-3 font-medium">Symbol</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Price</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">Change</th>
                <th scope="col" className="px-4 py-3 text-right font-medium">%</th>
                <th scope="col" className="hidden px-4 py-3 text-right font-medium sm:table-cell">Currency</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map(({ symbol, quote }) => {
                if (!quote) {
                  return (
                    <tr key={symbol} className="border-b border-hairline last:border-b-0">
                      <td className="px-4 py-3 font-semibold text-gray-100">{symbol}</td>
                      <td colSpan={4} className="px-4 py-3 text-right text-sm text-gray-500">
                        No quote available
                      </td>
                    </tr>
                  );
                }

                const up = (quote.changePercent ?? 0) >= 0;

                return (
                  <tr
                    key={symbol}
                    className="border-b border-hairline transition-colors last:border-b-0 hover:bg-tint-strong"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/stocks/${symbol}`}
                        className="font-semibold text-gray-100 hover:text-accent-ink"
                      >
                        {symbol}
                      </Link>
                    </td>
                    <td className="tnum px-4 py-3 text-right text-gray-100">
                      {quote.price?.toFixed(2) ?? "—"}
                    </td>
                    <td className={`tnum px-4 py-3 text-right ${up ? "text-green-400" : "text-red-400"}`}>
                      {up ? "+" : ""}
                      {quote.change?.toFixed(2) ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={`tnum inline-block rounded-md px-2 py-0.5 text-xs font-bold ${
                          up ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
                        }`}
                      >
                        {up ? "+" : ""}
                        {quote.changePercent?.toFixed(2) ?? "—"}%
                      </span>
                    </td>
                    <td className="hidden px-4 py-3 text-right text-gray-400 sm:table-cell">
                      {quote.currency ?? "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Overlaid chart ── */}
      <Panel className="widget-frame">
        <PanelHeader title="Performance" subtitle="Rebased so the lines are comparable" />
        <PanelBody height="xl">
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
