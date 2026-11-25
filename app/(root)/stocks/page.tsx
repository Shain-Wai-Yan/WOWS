import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ChevronRight, GitCompareArrows, LineChart, Search, TrendingUp } from "lucide-react";
import StockDirectory from "@/components/stocks/StockDirectory";
import {
  directoryByExchange,
  directoryBySector,
  SECTORS,
  SYMBOL_DIRECTORY,
} from "@/lib/seo/symbol-universe";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph, absoluteUrl } from "@/lib/seo";
import { getMarketStatus } from "@/lib/exchange-metadata";

const TOTAL = SYMBOL_DIRECTORY.length;
const VENUES = directoryByExchange();

export const metadata: Metadata = buildMetadata({
  title: "Stock Directory — Browse Every Company by Sector & Exchange",
  description: `Live prices, charts, technical analysis and financials for ${TOTAL} companies across ${SECTORS.length} sectors and ${VENUES.length} exchanges — New York, London, Frankfurt, Paris, Tokyo, Hong Kong, Sydney, Toronto, Mumbai and more.`,
  path: "/stocks",
});

const NEXT_STEPS = [
  {
    href: "/markets/gainers",
    icon: TrendingUp,
    title: "Today's movers",
  },
  {
    href: "/compare",
    icon: GitCompareArrows,
    title: "Compare two stocks",
  },
  {
    href: "/glossary",
    icon: LineChart,
    title: "What the metrics mean",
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
    <div className="page-shell max-w-6xl! pb-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <nav aria-label="Breadcrumb" className="mb-4 text-xs font-medium text-text-muted">
        <ol className="flex items-center gap-1.5">
          <li><Link href="/" className="rounded-sm hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink">Home</Link></li>
          <li aria-hidden><ChevronRight className="size-3" /></li>
          <li className="text-text-secondary" aria-current="page">Stocks</li>
        </ol>
      </nav>

      <header className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">Stock directory</h1>
          <p className="mt-1.5 text-sm leading-6 text-text-secondary">
            {TOTAL} companies across {VENUES.length} exchanges and {SECTORS.length} sectors.
          </p>
        </div>
        <Link href="/search" className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-hairline-strong bg-surface-1 px-3 text-xs font-semibold text-text-secondary hover:bg-surface-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink">
          <Search className="size-3.5" aria-hidden /> Search all markets
        </Link>
      </header>

      <StockDirectory sectorGroups={sectorGroups} exchangeGroups={venues} />

      <nav aria-label="Related market tools" className="mt-5 flex flex-wrap gap-x-5 gap-y-1">
        {NEXT_STEPS.map(({ href, icon: Icon, title }) => (
          <Link key={href} href={href} className="inline-flex min-h-9 items-center gap-1.5 rounded-sm text-xs font-medium text-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink">
            <Icon aria-hidden className="size-3.5 text-text-muted" />
            {title}
            <ArrowUpRight aria-hidden className="ml-0.5 size-3 text-text-muted" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
