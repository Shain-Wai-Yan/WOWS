import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CandlestickChart,
  Calculator,
  ClipboardList,
  Compass,
  type LucideIcon,
  Tag,
} from "lucide-react";
import {
  glossaryByCategory,
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  type GlossaryCategoryId,
} from "@/lib/glossary";
import { breadcrumbJsonLd, buildMetadata, definedTermSetJsonLd, jsonLdGraph } from "@/lib/seo";

/**
 * The glossary index.
 *
 * Was a single A–Z grid of twenty identical cards, which is the wrong shape
 * for the way anyone actually arrives here: nobody browses a glossary
 * alphabetically unless they already know the word, and if they already know
 * the word they came from a link on a symbol page rather than from here.
 * Grouping by category answers "what am I trying to understand" first — see
 * `GLOSSARY_CATEGORIES` — and gives each section a line of its own copy
 * instead of twenty bare headings on a page with none.
 */

/** Accent per category. These are the app's own theme-aware accent tokens,
 *  not raw Tailwind palette classes — the latter are unmapped in this project
 *  and would keep their dark-theme brightness against a white surface. */
const CATEGORY_STYLE: Record<GlossaryCategoryId, { icon: LucideIcon; accent: string }> = {
  basics: { icon: Tag, accent: "var(--accent-ink)" },
  valuation: { icon: Calculator, accent: "var(--accent-teal)" },
  charts: { icon: CandlestickChart, accent: "var(--accent-blue-ink)" },
  orders: { icon: ClipboardList, accent: "var(--accent-orange)" },
  strategy: { icon: Compass, accent: "var(--accent-purple)" },
};

export const metadata: Metadata = buildMetadata({
  title: "Finance Glossary — Trading Terms in Plain English",
  description: `${GLOSSARY_TERMS.length} trading and market terms defined without jargon — P/E ratio, market cap, RSI, candlestick charts, order types, short selling and more. Written for people who don't have a finance degree.`,
  path: "/glossary",
});

export default function GlossaryPage() {
  const groups = glossaryByCategory();
  const sorted = [...GLOSSARY_TERMS].sort((a, b) => a.term.localeCompare(b.term));

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Glossary", path: "/glossary" },
    ]),
    definedTermSetJsonLd(sorted.map((t) => ({ term: t.term, path: `/glossary/${t.slug}` }))),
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
            Glossary
          </li>
        </ol>
      </nav>

      {/* Hero, built the same way as `/stocks`: CSS radials plus a dot grid
          over the page surface, no image request, both theme-aware through
          the brand tokens. */}
      <header className="relative overflow-hidden rounded-2xl border border-hairline bg-surface-1 px-5 py-6 shadow-elev-1 sm:px-7 sm:py-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 90% at 8% 0%, color-mix(in oklab, var(--brand-400) 16%, transparent), transparent 58%), radial-gradient(90% 80% at 95% 10%, color-mix(in oklab, var(--accent-purple) 10%, transparent), transparent 55%)",
          }}
        />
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

        <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-10">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-accent-ink uppercase">
              <BookOpen className="h-3.5 w-3.5" aria-hidden />
              Glossary
            </p>
            <h1 className="max-w-2xl text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl lg:text-[2.125rem] lg:leading-[1.15]">
              Every term on WOWS, in plain English
            </h1>
            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-gray-400">
              {GLOSSARY_TERMS.length} definitions covering the numbers on a stock page, the
              lines on a chart and the orders on a trade ticket — each one written out properly
              rather than in a tooltip, and cross-linked to where it actually appears in the app.
              No finance degree required.
            </p>
          </div>

          <dl className="flex flex-wrap items-end gap-x-6 gap-y-3 border-t border-hairline pt-4 lg:gap-x-7 lg:border-t-0 lg:pt-0">
            <div>
              <dt className="sr-only">terms defined</dt>
              <dd>
                <span className="tnum block text-lg leading-none font-bold text-gray-100 sm:text-xl">
                  {GLOSSARY_TERMS.length}
                </span>
                <span className="mt-1 block text-[11px] text-gray-500">terms defined</span>
              </dd>
            </div>
            <div>
              <dt className="sr-only">categories</dt>
              <dd>
                <span className="tnum block text-lg leading-none font-bold text-gray-100 sm:text-xl">
                  {groups.length}
                </span>
                <span className="mt-1 block text-[11px] text-gray-500">categories</span>
              </dd>
            </div>
            <div>
              <dt className="sr-only">cost</dt>
              <dd>
                <span className="block text-lg leading-none font-bold text-gray-100 sm:text-xl">
                  Free
                </span>
                <span className="mt-1 block text-[11px] text-gray-500">no account needed</span>
              </dd>
            </div>
          </dl>
        </div>
      </header>

      {/* Category jump nav. Twenty entries is short enough that this is a
          convenience rather than a necessity, but it doubles as the page's
          table of contents for anything reading the HTML. */}
      <nav aria-label="Jump to category" className="mt-6 flex flex-wrap gap-2">
        {GLOSSARY_CATEGORIES.map(({ id, label }) => {
          const { icon: Icon, accent } = CATEGORY_STYLE[id];
          const count = groups.find((g) => g.category.id === id)?.terms.length ?? 0;
          return (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex items-center gap-2 rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-semibold text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
            >
              <Icon className="h-3.5 w-3.5" style={{ color: accent }} aria-hidden />
              {label}
              <span className="tnum rounded bg-surface-3 px-1.5 py-px text-[10px] text-gray-500">
                {count}
              </span>
            </a>
          );
        })}
      </nav>

      <div className="mt-10 flex flex-col gap-10">
        {groups.map(({ category, terms }) => {
          const { icon: Icon, accent } = CATEGORY_STYLE[category.id];

          return (
            <section
              key={category.id}
              id={category.id}
              className="scroll-mt-6"
              style={{ ["--cat" as string]: accent } as React.CSSProperties}
            >
              <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline pb-3">
                <span
                  aria-hidden
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                  style={{ background: "color-mix(in oklab, var(--cat) 14%, transparent)" }}
                >
                  <Icon className="h-4 w-4" style={{ color: "var(--cat)" }} />
                </span>
                <h2 className="text-base font-bold tracking-tight text-gray-100">
                  {category.label}
                </h2>
                <span className="tnum rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-gray-400">
                  {terms.length}
                </span>
                <p className="w-full text-xs text-gray-500 sm:w-auto">{category.blurb}</p>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
                {terms.map((t) => (
                  <Link
                    key={t.slug}
                    href={`/glossary/${t.slug}`}
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-hairline bg-surface-1 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-hairline-strong hover:shadow-elev-1"
                  >
                    <span
                      aria-hidden
                      className="absolute inset-y-0 left-0 w-[3px] scale-y-0 rounded-r-full transition-transform duration-200 group-hover:scale-y-100"
                      style={{ background: "var(--cat)" }}
                    />
                    <span
                      aria-hidden
                      className="absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                      style={{
                        background:
                          "linear-gradient(115deg, color-mix(in oklab, var(--cat) 8%, transparent), transparent 60%)",
                      }}
                    />

                    <span className="relative flex items-start justify-between gap-3">
                      <span className="text-sm font-bold tracking-tight text-gray-100">
                        {t.term}
                      </span>
                      <ArrowRight
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 -translate-x-1 text-gray-500 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
                        aria-hidden
                      />
                    </span>

                    <span className="relative mt-1.5 text-xs leading-relaxed text-gray-500">
                      {t.short}
                    </span>

                    {t.formula && (
                      <span
                        className="relative mt-3 inline-flex w-fit rounded-md bg-surface-2 px-2 py-1 font-mono text-[11px] text-gray-400"
                        style={{ boxShadow: "inset 2px 0 0 0 var(--cat)" }}
                      >
                        {t.formula}
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-14 border-t border-hairline pt-8">
        <h2 className="mb-4 text-sm font-semibold tracking-tight text-gray-100">
          Put these to work
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            {
              href: "/stocks",
              title: "Browse the stock directory",
              body: "Every metric defined here appears live on a symbol page — 400 companies across 14 exchanges.",
            },
            {
              href: "/paper-trading",
              title: "Practise with the order types",
              body: "Market, limit and stop orders on a simulated account, with no real money at risk.",
            },
            {
              href: "/charts",
              title: "See the indicators on a chart",
              body: "Candlesticks, moving averages and RSI on the same charting engine professionals use.",
            },
          ].map(({ href, title, body }) => (
            <Link
              key={href}
              href={href}
              className="group rounded-xl border border-hairline bg-surface-1 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-hairline-strong hover:shadow-elev-1"
            >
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
