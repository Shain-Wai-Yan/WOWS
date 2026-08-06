import type { Metadata } from "next";
import Link from "next/link";
import { GLOSSARY_TERMS } from "@/lib/glossary";
import { breadcrumbJsonLd, buildMetadata, definedTermSetJsonLd, jsonLdGraph } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Finance Glossary",
  description:
    "Plain-language definitions of the trading and market terms used across WOWS — P/E ratio, market cap, RSI, candlestick charts, order types and more.",
  path: "/glossary",
});

export default function GlossaryPage() {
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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
      />

      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          Finance glossary
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-gray-400">
          Plain-language definitions of the terms used across the charts, order tickets and stat
          tiles on WOWS — no finance degree required.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {sorted.map((t) => (
          <Link
            key={t.slug}
            href={`/glossary/${t.slug}`}
            className="group rounded-xl border border-hairline bg-surface-1 p-4 transition-colors hover:border-hairline-strong hover:bg-tint-strong"
          >
            <p className="text-sm font-bold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink">
              {t.term}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-gray-500">{t.short}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
