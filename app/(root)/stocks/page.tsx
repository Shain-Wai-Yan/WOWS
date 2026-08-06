import type { Metadata } from "next";
import Link from "next/link";
import { SYMBOL_UNIVERSE } from "@/lib/seo/symbol-universe";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph } from "@/lib/seo";

/**
 * The symbol directory. `/stocks` was listed as a public route since the
 * route gate's allowlist days and has been in the sitemap since the sitemap
 * cleanup — both assumed a page existed here. It didn't; the bare path
 * 404ed.
 *
 * Beyond fixing that 404, this is the internal-link surface every
 * `/stocks/[symbol]` page depends on. A symbol page links out to `/compare`
 * and `/markets`, but nothing in the app linked *into* the ~150 curated
 * symbol pages as a set — they were reachable only one at a time, from
 * search or from a mover row. A crawler discovers pages by following links,
 * so a page with no inbound links from anywhere but the sitemap is
 * discovered far more slowly than one linked from a hub like this.
 *
 * Grouped by first letter rather than sector or exchange: every value here
 * is already in `SYMBOL_UNIVERSE` as a plain string, so this page costs no
 * data fetch and can be fully static. Sector/exchange grouping would need
 * live company-profile data for the whole universe just to render an index,
 * which is a real request cost for a page whose only job is linking onward.
 */

export const metadata: Metadata = buildMetadata({
  title: "Stock Directory — Browse by Ticker",
  description:
    "Every stock covered on WOWS, indexed by ticker. Live prices, charts, financials and analysis for each.",
  path: "/stocks",
});

function groupByLetter(symbols: readonly string[]): Map<string, string[]> {
  const groups = new Map<string, string[]>();

  for (const symbol of symbols) {
    const letter = /^[A-Z]/.test(symbol) ? symbol[0] : "#";
    const bucket = groups.get(letter);
    if (bucket) bucket.push(symbol);
    else groups.set(letter, [symbol]);
  }

  return new Map([...groups.entries()].sort(([a], [b]) => a.localeCompare(b)));
}

export default function StocksDirectoryPage() {
  const groups = groupByLetter(SYMBOL_UNIVERSE);
  const letters = [...groups.keys()];

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Stocks", path: "/stocks" },
    ]),
  );

  return (
    <div className="page-shell pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
      />

      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          Stock directory
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-gray-400">
          {SYMBOL_UNIVERSE.length} stocks with a live price, chart, technical analysis and
          company financials on WOWS — browse by ticker, or use search for anything not listed
          here.
        </p>
      </header>

      {/* Jump nav — sticky-free on purpose; the page is short enough that a
          fixed strip would cost more layout than it saves in scrolling. */}
      <nav aria-label="Jump to letter" className="mb-6 flex flex-wrap gap-1.5">
        {letters.map((letter) => (
          <a
            key={letter}
            href={`#${letter}`}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-hairline bg-surface-1 text-xs font-semibold text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
          >
            {letter}
          </a>
        ))}
      </nav>

      <div className="flex flex-col gap-6">
        {[...groups.entries()].map(([letter, symbols]) => (
          <section key={letter} id={letter} className="scroll-mt-20">
            <h2 className="mb-2.5 text-sm font-semibold text-gray-400">{letter}</h2>
            <div className="flex flex-wrap gap-2">
              {symbols.map((symbol) => (
                <Link
                  key={symbol}
                  href={`/stocks/${symbol}`}
                  className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-sm font-medium tracking-tight text-gray-300 transition-colors hover:border-hairline-strong hover:bg-tint-strong hover:text-gray-100"
                >
                  {symbol}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-2 border-t border-hairline pt-6">
        <Link
          href="/markets/gainers"
          className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
        >
          Today&apos;s market movers
        </Link>
        <Link
          href="/compare"
          className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
        >
          Compare two stocks
        </Link>
      </div>
    </div>
  );
}
