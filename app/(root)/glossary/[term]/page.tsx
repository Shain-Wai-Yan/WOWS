import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CandlestickChart,
  Calculator,
  ClipboardList,
  Compass,
  type LucideIcon,
  Sigma,
  Tag,
} from "lucide-react";
import {
  adjacentTerms,
  getGlossaryTerm,
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  type GlossaryCategoryId,
  relatedTerms,
} from "@/lib/glossary";
import { breadcrumbJsonLd, buildMetadata, definedTermJsonLd, jsonLdGraph } from "@/lib/seo";

interface GlossaryTermPageProps {
  params: Promise<{ term: string }>;
}

/**
 * A single glossary entry.
 *
 * Previously rendered through `.legal-prose` — the shared style for the terms,
 * privacy and disclaimer pages. That made every definition read like a
 * contract clause: same measure, same rules above headings, same grey. A
 * definition is a different kind of document. It wants one idea stated
 * prominently up front, the arithmetic if there is any, then the explanation.
 */

const CATEGORY_STYLE: Record<GlossaryCategoryId, { icon: LucideIcon; accent: string }> = {
  basics: { icon: Tag, accent: "var(--accent-ink)" },
  valuation: { icon: Calculator, accent: "var(--accent-teal)" },
  charts: { icon: CandlestickChart, accent: "var(--accent-blue-ink)" },
  orders: { icon: ClipboardList, accent: "var(--accent-orange)" },
  strategy: { icon: Compass, accent: "var(--accent-purple)" },
};

export async function generateStaticParams() {
  return GLOSSARY_TERMS.map((t) => ({ term: t.slug }));
}

export async function generateMetadata({ params }: GlossaryTermPageProps): Promise<Metadata> {
  const { term: slug } = await params;
  const entry = getGlossaryTerm(slug);

  if (!entry) notFound();

  return buildMetadata({
    title: `What is ${entry.term}? — Definition`,
    description: entry.short,
    path: `/glossary/${entry.slug}`,
  });
}

export default async function GlossaryTermPage({ params }: GlossaryTermPageProps) {
  const { term: slug } = await params;
  const entry = getGlossaryTerm(slug);

  if (!entry) notFound();

  const related = relatedTerms(entry);
  const { previous, next } = adjacentTerms(entry);
  const category = GLOSSARY_CATEGORIES.find((c) => c.id === entry.category);
  const { icon: CategoryIcon, accent } = CATEGORY_STYLE[entry.category];

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Glossary", path: "/glossary" },
      { name: entry.term, path: `/glossary/${entry.slug}` },
    ]),
    definedTermJsonLd({ term: entry.term, short: entry.short, path: `/glossary/${entry.slug}` }),
  );

  return (
    <div className="page-shell pb-16" style={{ ["--cat" as string]: accent } as React.CSSProperties}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <div className="mx-auto w-full max-w-3xl">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-gray-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/" className="transition-colors hover:text-gray-300">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href="/glossary" className="transition-colors hover:text-gray-300">
                Glossary
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="truncate text-gray-400" aria-current="page">
              {entry.term}
            </li>
          </ol>
        </nav>

        {/* ── Definition card ──────────────────────────────────────────────
            The one-line definition is the thing most visitors came for and
            the thing Google lifts as a snippet, so it gets the prominent
            treatment rather than being set in grey italics under the title
            like a subtitle. */}
        <header className="relative overflow-hidden rounded-2xl border border-hairline bg-surface-1 px-5 py-6 shadow-elev-1 sm:px-7 sm:py-7">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "radial-gradient(110% 100% at 0% 0%, color-mix(in oklab, var(--cat) 14%, transparent), transparent 62%)",
            }}
          />
          <div aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: "var(--cat)" }} />

          <div className="relative">
            {category && (
              <Link
                href={`/glossary#${category.id}`}
                className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
              >
                <CategoryIcon className="h-3 w-3" style={{ color: "var(--cat)" }} aria-hidden />
                {category.label}
              </Link>
            )}

            <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl lg:text-4xl">
              {entry.term}
            </h1>

            <p className="mt-3 max-w-2xl text-base leading-relaxed text-gray-300 sm:text-lg">
              {entry.short}
            </p>

            {entry.formula && (
              <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-hairline pt-4">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
                  <Sigma className="h-3 w-3" aria-hidden />
                  Formula
                </span>
                <code className="rounded-lg bg-surface-2 px-3 py-1.5 font-mono text-sm text-gray-200">
                  {entry.formula}
                </code>
              </div>
            )}
          </div>
        </header>

        {/* ── Body ─────────────────────────────────────────────────────────
            Deliberately not `.legal-prose`. Measure is capped at ~70ch and
            the type is a step larger than the legal pages use, because this
            is copy meant to be read start to finish rather than skimmed for
            a clause. */}
        <article className="mt-8 flex flex-col gap-5">
          {entry.body.map((paragraph, i) => (
            <p
              key={i}
              className="max-w-[70ch] text-[0.9375rem] leading-[1.75] text-gray-400 sm:text-base"
            >
              {paragraph}
            </p>
          ))}
        </article>

        {related.length > 0 && (
          <section className="mt-12 border-t border-hairline pt-7">
            <h2 className="mb-3.5 text-sm font-semibold tracking-tight text-gray-100">
              Related terms
            </h2>
            {/* Cards carrying each term's own one-liner, rather than bare
                chips. A chip makes the reader click to find out whether it
                was worth clicking; this lets them decide first, and puts
                three more real sentences on the page while it's at it. */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {related.map((r) => {
                const style = CATEGORY_STYLE[r.category];
                return (
                  <Link
                    key={r.slug}
                    href={`/glossary/${r.slug}`}
                    className="group relative overflow-hidden rounded-xl border border-hairline bg-surface-1 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-hairline-strong hover:shadow-elev-1"
                  >
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 w-[3px] scale-y-0 rounded-r-full transition-transform duration-200 group-hover:scale-y-100"
                      style={{ background: style.accent }}
                    />
                    <span className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-gray-100">
                      {r.term}
                      <ArrowRight
                        className="h-3.5 w-3.5 -translate-x-1 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
                        aria-hidden
                      />
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-gray-500">
                      {r.short}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* ── Prev / next ──────────────────────────────────────────────────
            Chains the twenty entries into one walkable path. See
            `adjacentTerms` for why that matters beyond navigation. */}
        {(previous || next) && (
          <nav
            aria-label="Glossary"
            className="mt-8 grid grid-cols-1 gap-3 border-t border-hairline pt-7 sm:grid-cols-2"
          >
            {previous ? (
              <Link
                href={`/glossary/${previous.slug}`}
                className="group flex items-center gap-3 rounded-xl border border-hairline bg-surface-1 p-3.5 transition-colors hover:border-hairline-strong hover:bg-tint-strong"
              >
                <ArrowLeft
                  className="h-4 w-4 shrink-0 text-gray-500 transition-transform duration-200 group-hover:-translate-x-0.5"
                  aria-hidden
                />
                <span className="min-w-0">
                  <span className="block text-[11px] text-gray-500">Previous</span>
                  <span className="block truncate text-sm font-semibold text-gray-100">
                    {previous.term}
                  </span>
                </span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link
                href={`/glossary/${next.slug}`}
                className="group flex items-center justify-end gap-3 rounded-xl border border-hairline bg-surface-1 p-3.5 text-right transition-colors hover:border-hairline-strong hover:bg-tint-strong sm:col-start-2"
              >
                <span className="min-w-0">
                  <span className="block text-[11px] text-gray-500">Next</span>
                  <span className="block truncate text-sm font-semibold text-gray-100">
                    {next.term}
                  </span>
                </span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-gray-500 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            )}
          </nav>
        )}

        <div className="mt-8 flex flex-wrap gap-2">
          <Link
            href="/glossary"
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-semibold text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden />
            All {GLOSSARY_TERMS.length} terms
          </Link>
          <Link
            href="/stocks"
            className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-semibold text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
          >
            See it on a live stock page
          </Link>
        </div>
      </div>
    </div>
  );
}
