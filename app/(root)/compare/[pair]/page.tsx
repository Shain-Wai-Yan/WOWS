import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CompareView from "@/components/compare/CompareView";
import { breadcrumbJsonLd, buildMetadata, jsonLdGraph } from "@/lib/seo";
import { CURATED_PAIRS, isCuratedPair, pairSlugFor, parsePairSlug } from "@/lib/seo/compare-pairs";

interface ComparePairPageProps {
  params: Promise<{ pair: string }>;
}

/**
 * "X vs Y" is one of the highest-volume search patterns in finance, and
 * until this route existed every comparison lived at `/compare?symbols=A,B`
 * — a form Google indexes weakly. This is the pretty, canonical form:
 * `/compare/aapl-vs-msft`.
 *
 * Pre-builds the curated pairs (`lib/seo/compare-pairs.ts`); any other valid
 * combination still renders — the comparison tool itself is unrestricted —
 * but ships `noindex`. Order and case are canonicalised by `proxy.ts`
 * (alphabetical, lowercase) before a request reaches here at all, so
 * `/compare/MSFT-vs-AAPL` never coexists in the index with
 * `/compare/aapl-vs-msft` for the same pair.
 */
export async function generateStaticParams() {
  return CURATED_PAIRS.map((pair) => ({ pair }));
}

export async function generateMetadata({ params }: ComparePairPageProps): Promise<Metadata> {
  const { pair } = await params;
  const symbols = parsePairSlug(pair);

  if (!symbols) notFound();

  const canonicalSlug = pairSlugFor(symbols);
  const joined = symbols.join(" vs ");

  return buildMetadata({
    title: `${joined} — compare stock price & performance`,
    description: `${joined}: live price, daily change, and a rebased 12-month performance chart, compared side by side on WOWS.`,
    path: `/compare/${canonicalSlug}`,
    noindex: !isCuratedPair(canonicalSlug),
  });
}

export default async function ComparePairPage({ params }: ComparePairPageProps) {
  const { pair } = await params;
  const symbols = parsePairSlug(pair);

  if (!symbols) notFound();

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Compare", path: "/compare" },
      { name: symbols.join(" vs "), path: `/compare/${pairSlugFor(symbols)}` },
    ]),
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />
      <CompareView symbols={symbols} />
    </>
  );
}
