import type { Metadata } from "next";
import Link from "next/link";
import CompareView from "@/components/compare/CompareView";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph } from "@/lib/seo";
import { CURATED_PAIRS, parseSymbolsParam } from "@/lib/seo/compare-pairs";

const DEFAULT_SYMBOLS = ["AAPL", "MSFT"];

/**
 * The query-string entry point. Still how `CompareForm` navigates while a
 * comparison has zero or one symbol — there is no "vs" to make a pretty path
 * out of yet. Two or more symbols is `/compare/[pair]`; see that route for
 * the indexable, canonical form of an actual comparison.
 */

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ symbols?: string }>;
}): Promise<Metadata> {
  const symbols = parseSymbolsParam((await searchParams).symbols);

  if (symbols.length < 2) {
    return buildMetadata({
      title: "Compare Stocks",
      description:
        "Put two or more stocks side by side — price, daily change and performance on one chart.",
      path: "/compare",
    });
  }

  // Two or more symbols belong at the pretty path now. `proxy.ts` 301s the
  // request there, but metadata still has to describe *this* response
  // correctly for the moment before that redirect is followed — `noindex`
  // rather than a canonical pointing elsewhere, since a canonical is a hint
  // Google may ignore while a 301 is not.
  const joined = symbols.join(" vs ");
  return buildMetadata({
    title: `${joined} — compare`,
    description: `${joined}: price, daily change and performance compared side by side on WOWS.`,
    path: "/compare",
    noindex: true,
  });
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ symbols?: string }>;
}) {
  const requested = parseSymbolsParam((await searchParams).symbols);
  const symbols = requested.length > 0 ? requested : DEFAULT_SYMBOLS;

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Compare", path: "/compare" },
    ]),
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />
      <CompareView symbols={symbols} />

      {/* ── Popular comparisons hub ──
          Links into the curated, indexed /compare/[pair] pages — without
          this, those pages have almost no inbound links pointing at them
          from anywhere in the app. */}
      <div className="page-shell pb-16">
        <h2 className="mb-3 text-sm font-semibold text-gray-400">Popular comparisons</h2>
        <div className="flex flex-wrap gap-2">
          {CURATED_PAIRS.map((slug) => (
            <Link
              key={slug}
              href={`/compare/${slug}`}
              className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
            >
              {slug.replace(/-vs-/, " vs ").toUpperCase()}
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
