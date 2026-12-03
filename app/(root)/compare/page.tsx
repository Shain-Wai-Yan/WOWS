import type { Metadata } from "next";
import Link from "next/link";
import { Sparkles, ArrowRightLeft } from "lucide-react";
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

      {/* ── Popular comparisons hub ── */}
      <div className="page-shell pb-12 sm:pb-16">
        <div className="neu-card rounded-2xl sm:rounded-3xl p-4 sm:p-6 lg:p-7 border border-[var(--neu-rim)]">
          <div className="flex items-center gap-2.5 sm:gap-3 mb-3.5 sm:mb-4">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl neu-btn flex items-center justify-center text-amber-500 shrink-0">
              <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-lg font-bold text-[var(--neu-text-primary)]">
                Popular Head-to-Head Comparisons
              </h2>
              <p className="text-xs text-[var(--neu-text-secondary)]">
                Direct benchmark matchups between industry leaders and rival tickers
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 sm:gap-2.5 pt-1.5 sm:pt-2">
            {CURATED_PAIRS.map((slug) => {
              const [first, second] = slug.split("-vs-");
              return (
                <Link
                  key={slug}
                  href={`/compare/${slug}`}
                  prefetch={false}
                  className="neu-btn rounded-xl px-3 sm:px-3.5 py-2 min-h-[38px] font-mono text-xs font-semibold text-[var(--neu-text-secondary)] hover:text-amber-500 transition-all flex items-center gap-1.5 group touch-manipulation cursor-pointer"
                >
                  <span className="text-[var(--neu-text-primary)] group-hover:text-amber-500 uppercase">{first}</span>
                  <span className="neu-pill-inset text-[9px] px-1.5 py-0.5 text-amber-500 font-bold uppercase tracking-wider">
                    vs
                  </span>
                  <span className="text-[var(--neu-text-primary)] group-hover:text-amber-500 uppercase">{second}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
