import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, GitCompareArrows, LineChart, Search, TrendingUp } from "lucide-react";
import StockDirectory from "@/components/stocks/StockDirectory";
import {
  directoryByExchange,
  directoryBySector,
  regionBreakdown,
  SECTORS,
  SYMBOL_DIRECTORY,
} from "@/lib/seo/symbol-universe";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph, absoluteUrl } from "@/lib/seo";
import { getMarketStatus } from "@/lib/exchange-metadata";

/**
 * The symbol directory. `/stocks` was listed as a public route since the
 * route gate's allowlist days and has been in the sitemap since the sitemap
 * cleanup — both assumed a page existed here. It didn't; the bare path 404ed.
 *
 * Beyond fixing that 404, this is the internal-link surface every
 * `/stocks/[symbol]` page depends on. A symbol page links out to `/compare`
 * and `/markets`, but nothing in the app linked *into* the curated symbol
 * pages as a set — they were reachable only one at a time, from search or
 * from a mover row. A crawler discovers pages by following links, so a page
 * with no inbound links from anywhere but the sitemap is discovered far more
 * slowly than one linked from a hub like this.
 *
 * The first version of this page rendered the universe as bare tickers under
 * A–Z headings, and it was the wrong shape twice over. For a person: nobody
 * browses a directory by ticker unless they already know the ticker, which
 * makes the directory redundant. For a crawler: a page whose entire body is
 * 500 four-letter strings has essentially no indexable text, and the anchor
 * text on every link — the strongest signal a hub page can pass to the pages
 * it links — was a ticker rather than a company name.
 *
 * Both are fixed by the directory carrying names and sectors (see
 * `lib/seo/symbol-universe.ts`). The page stays fully static and fetch-free:
 * everything here comes from that module at build time.
 */

const TOTAL = SYMBOL_DIRECTORY.length;
const VENUES = directoryByExchange();
const REGION_STATS = regionBreakdown();

export const metadata: Metadata = buildMetadata({
  title: "Stock Directory — Browse Every Company by Sector & Exchange",
  description: `Live prices, charts, technical analysis and financials for ${TOTAL} companies across ${SECTORS.length} sectors and ${VENUES.length} exchanges — New York, London, Frankfurt, Paris, Tokyo, Hong Kong, Sydney, Toronto, Mumbai and more.`,
  path: "/stocks",
});

/** Every number here is counted from the directory, never written as copy —
 *  `tests/symbol-universe.test.mts` fails if they stop adding up. The page
 *  used to claim "NYSE + Nasdaq" as a static string, which was true only for
 *  as long as the directory happened to be US-only. */
const HERO_STATS = [
  { value: String(TOTAL), label: "companies" },
  { value: String(VENUES.length), label: "exchanges" },
  { value: String(SECTORS.length), label: "sectors" },
  { value: String(REGION_STATS.length), label: "regions" },
];

const NEXT_STEPS = [
  {
    href: "/markets/gainers",
    icon: TrendingUp,
    title: "Today's movers",
    body: "The biggest gainers, losers and most-traded names, refreshed through the session.",
  },
  {
    href: "/compare",
    icon: GitCompareArrows,
    title: "Compare two stocks",
    body: "Put any two tickers side by side — price, charts and the numbers that separate them.",
  },
  {
    href: "/glossary",
    icon: LineChart,
    title: "What the metrics mean",
    body: "P/E, market cap, 52-week range and the rest, defined in plain English.",
  },
];

export default function StocksDirectoryPage() {
  const sectorGroups = directoryBySector();

  // Live session state per venue, resolved on the server and passed down as
  // plain data. Deliberately NOT computed in the client component: it depends
  // on the current time, so a client that recalculated it would render a
  // different string from the server on the very first paint and trip a
  // hydration mismatch. This route already renders per request, so the value
  // is fresh on every load.
  const venues = VENUES.map((group) => ({
    ...group,
    status: getMarketStatus(group.exchange.code),
  }));

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Stocks", path: "/stocks" },
    ]),
    // An ItemList of the sectors rather than of all 500 companies: the sector
    // sections are what this page is *about*, and a 500-element ItemList is
    // the kind of thing Google reads as boilerplate. The company links are
    // already in the HTML for it to follow.
    {
      "@type": "ItemList",
      "@id": `${absoluteUrl("/stocks")}#sectors`,
      name: "Stock sectors covered on WOWS",
      numberOfItems: sectorGroups.length,
      itemListElement: sectorGroups.map(({ sector, entries }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: sector.label,
        description: `${entries.length} companies — ${sector.blurb}`,
        url: `${absoluteUrl("/stocks")}#${sector.id}`,
      })),
    },
  );

  return (
    <div className="page-shell pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-gray-500">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="transition-colors hover:text-gray-300">
              Home
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li className="text-gray-400" aria-current="page">
            Stocks
          </li>
        </ol>
      </nav>

      {/* ── Hero ──────────────────────────────────────────────────────────
          The gradient is drawn with CSS radials over the page surface rather
          than an image: it costs no request, resolves per theme through the
          brand tokens, and can't be the thing that delays LCP on a page whose
          whole job is to be fast and static. */}
      <header className="relative overflow-hidden rounded-2xl border border-hairline bg-surface-1 px-5 py-6 shadow-elev-1 sm:px-7 sm:py-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 90% at 8% 0%, color-mix(in oklab, var(--brand-400) 16%, transparent), transparent 58%), radial-gradient(90% 80% at 95% 10%, color-mix(in oklab, var(--accent-blue) 12%, transparent), transparent 55%)",
          }}
        />
        {/* A faint dot grid, faded out toward the bottom so the copy sits on
            flat surface. `--grid-line` is the same token the chart surfaces
            use, so the texture matches the rest of the app in both themes. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: "radial-gradient(var(--grid-line) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
            maskImage: "linear-gradient(to bottom, black, transparent 78%)",
            WebkitMaskImage: "linear-gradient(to bottom, black, transparent 78%)",
          }}
        />

        {/* Copy left, numbers right from `lg:` up. Stacked, the four stats sat
            under a 2/3-width paragraph and left the whole right half of a
            desktop hero empty; as a panel they fill it and read as a summary
            card rather than a stray row of figures. */}
        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-10">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-wider text-accent-ink uppercase">
              Directory
            </p>
            {/* Not "every company WOWS covers" — that was false. WOWS resolves
                any symbol its providers carry, tens of thousands of them; this
                page is the curated, indexed slice. Saying so plainly is both
                accurate and better copy, because the honest version is the one
                that mentions search. */}
            <h1 className="max-w-2xl text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl lg:text-[2.125rem] lg:leading-[1.15]">
              {TOTAL} companies, {VENUES.length} exchanges, one terminal
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-gray-400">
              A hand-checked directory spanning {SECTORS.length} sectors and {VENUES.length}{" "}
              exchanges across {REGION_STATS.length} regions — New York to London, Frankfurt,
              Tokyo, Hong Kong and Mumbai. Each one gets a live price in its own currency,
              interactive charts and technical analysis. WOWS itself reaches far beyond this
              list: search pulls any symbol our providers carry.
            </p>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link
                href="/markets/gainers"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-gradient-to-b from-yellow-400 to-yellow-500 px-3.5 text-[0.8125rem] font-bold text-ink shadow-lg transition-colors hover:from-yellow-500 hover:to-yellow-400"
              >
                <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                Today&apos;s movers
              </Link>
              <Link
                href="/search"
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-hairline bg-surface-1 px-3.5 text-[0.8125rem] font-semibold text-gray-100 transition-colors hover:border-hairline-strong hover:bg-tint-strong"
              >
                <Search className="h-3.5 w-3.5" aria-hidden />
                Search all symbols
              </Link>
            </div>
          </div>

          {/* One compact row of four rather than a 2×2 card: the panel version
              was taller than the copy beside it and pushed the sector map —
              the thing the page is actually for — below the fold. */}
          <dl className="flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-hairline pt-4 lg:gap-x-7 lg:border-t-0 lg:pt-0">
            {HERO_STATS.map(({ value, label }) => (
              <div key={label}>
                <dt className="sr-only">{label}</dt>
                <dd>
                  <span className="tnum block text-lg leading-none font-bold tracking-tight text-gray-100 sm:text-xl">
                    {value}
                  </span>
                  <span className="mt-1 block text-[11px] leading-tight text-gray-500">
                    {label}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </header>

      <StockDirectory sectorGroups={sectorGroups} exchangeGroups={venues} />

      {/* ── Where to go next ─────────────────────────────────────────────── */}
      <section className="mt-14 border-t border-hairline pt-8">
        <h2 className="mb-4 text-sm font-semibold tracking-tight text-gray-100">
          From here
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {NEXT_STEPS.map(({ href, icon: Icon, title, body }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-xl border border-hairline bg-surface-1 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-hairline-strong hover:shadow-elev-1"
            >
              <span className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg border border-hairline bg-surface-2">
                <Icon className="h-4 w-4 text-accent-ink" aria-hidden />
              </span>
              <span className="flex items-center gap-1.5 text-sm font-semibold text-gray-100">
                {title}
                <ArrowRight
                  className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
                  aria-hidden
                />
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-gray-500">{body}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
