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

      <nav aria-label="Breadcrumb" className="mb-4 text-xs font-medium text-text-muted">
        <ol className="flex flex-wrap items-center gap-1.5">
          <li>
            <Link href="/" className="transition-colors hover:text-text-primary">
              Home
            </Link>
          </li>
          <li aria-hidden className="text-text-muted/50">/</li>
          <li className="text-text-primary font-semibold" aria-current="page">
            Stocks Directory
          </li>
        </ol>
      </nav>

      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <header className="neu-card relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-5 py-6 shadow-xl sm:px-8 sm:py-8 lg:px-9 lg:py-9">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 90% at 8% 0%, color-mix(in oklab, var(--brand-400) 16%, transparent), transparent 58%), radial-gradient(90% 80% at 95% 10%, color-mix(in oklab, var(--accent-blue) 12%, transparent), transparent 55%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-60"
          style={{
            backgroundImage: "radial-gradient(var(--grid-line) 1px, transparent 1px)",
            backgroundSize: "22px 22px",
            maskImage: "linear-gradient(to bottom, black, transparent 80%)",
            WebkitMaskImage: "linear-gradient(to bottom, black, transparent 80%)",
          }}
        />

        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-10">
          <div>
            <span className="neu-pill inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-mono font-bold tracking-wider text-accent-ink uppercase border border-[var(--neu-rim)]/80 mb-3 bg-[var(--neu-surface-raised)]">
              Market Directory
            </span>
            <h1 className="max-w-2xl text-2xl font-bold tracking-tight text-text-primary sm:text-3xl lg:text-[2.25rem] lg:leading-[1.15]">
              {TOTAL} companies, {VENUES.length} exchanges, one terminal
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-text-muted">
              A curated directory spanning {SECTORS.length} sectors and {VENUES.length}{" "}
              exchanges across {REGION_STATS.length} global regions — New York to London, Frankfurt,
              Tokyo, Hong Kong and Mumbai. Real-time quotes, technical charts and financial metrics
              in local currencies.
            </p>

            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link
                href="/markets/gainers"
                className="neu-btn inline-flex h-9.5 items-center gap-2 rounded-xl px-4 text-xs font-bold text-amber-500 dark:text-amber-400 border border-amber-500/30 hover:border-amber-500/50 shadow-sm transition-all"
              >
                <TrendingUp className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" aria-hidden />
                Today&apos;s movers
              </Link>
              <Link
                href="/search"
                className="neu-btn inline-flex h-9.5 items-center gap-2 rounded-xl px-4 text-xs font-bold text-text-primary border border-[var(--neu-rim)] hover:border-accent-ink/40 shadow-sm transition-all"
              >
                <Search className="h-3.5 w-3.5 text-accent-ink" aria-hidden />
                Search all symbols
              </Link>
            </div>
          </div>

          {/* Neumorphic Instrument Stats */}
          <dl className="grid grid-cols-2 gap-2.5 pt-4 sm:flex sm:flex-wrap sm:items-end sm:gap-3 lg:border-t-0 lg:pt-0">
            {HERO_STATS.map(({ value, label }) => (
              <div
                key={label}
                className="neu-card-sm flex flex-col justify-center rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-3 text-center transition-all min-w-[100px] sm:min-w-[110px]"
              >
                <dt className="sr-only">{label}</dt>
                <dd>
                  <span className="font-mono block text-xl leading-none font-bold tracking-tight text-text-primary sm:text-2xl">
                    {value}
                  </span>
                  <span className="mt-1.5 block text-[10.5px] font-medium uppercase tracking-wider text-text-muted">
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
      <section className="mt-14 border-t border-[var(--neu-rim-dark)]/30 pt-8">
        <h2 className="mb-4 text-sm font-bold tracking-tight text-text-primary">
          From here
        </h2>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          {NEXT_STEPS.map(({ href, icon: Icon, title, body }) => (
            <Link
              key={href}
              href={href}
              className="group neu-card-interactive flex flex-col justify-between rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-4 sm:p-5 transition-all duration-200"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="neu-inset-sm inline-flex h-9 w-9 items-center justify-center rounded-xl text-accent-ink border border-[var(--neu-rim-dark)]/40 bg-[var(--neu-surface-sunken)]">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="neu-btn inline-flex h-7 w-7 items-center justify-center rounded-lg text-text-muted opacity-0 transition-all duration-200 group-hover:opacity-100 group-hover:text-accent-ink -translate-x-1 group-hover:translate-x-0">
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </span>
              </div>
              <div>
                <span className="flex items-center gap-1.5 text-sm font-bold text-text-primary group-hover:text-accent-ink transition-colors">
                  {title}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-text-muted">{body}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
