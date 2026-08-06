import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getGlossaryTerm, GLOSSARY_TERMS, relatedTerms } from "@/lib/glossary";
import { breadcrumbJsonLd, buildMetadata, definedTermJsonLd, jsonLdGraph } from "@/lib/seo";

interface GlossaryTermPageProps {
  params: Promise<{ term: string }>;
}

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

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: "Home", path: "/" },
      { name: "Glossary", path: "/glossary" },
      { name: entry.term, path: `/glossary/${entry.slug}` },
    ]),
    definedTermJsonLd({ term: entry.term, short: entry.short, path: `/glossary/${entry.slug}` }),
  );

  return (
    <div className="page-shell pb-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
      />

      <div className="mx-auto w-full max-w-3xl">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li><Link href="/" className="transition-colors hover:text-gray-300">Home</Link></li>
            <li aria-hidden>/</li>
            <li><Link href="/glossary" className="transition-colors hover:text-gray-300">Glossary</Link></li>
            <li aria-hidden>/</li>
            <li className="truncate text-gray-400" aria-current="page">{entry.term}</li>
          </ol>
        </nav>

        <article className="legal-prose">
          <h1>{entry.term}</h1>
          <p className="!mb-8 !max-w-none text-lg italic text-gray-300">{entry.short}</p>
          {entry.body.map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
        </article>

        {related.length > 0 && (
          <div className="mt-10 border-t border-hairline pt-6">
            <h2 className="mb-3 text-sm font-semibold text-gray-400">Related terms</h2>
            <div className="flex flex-wrap gap-2">
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={`/glossary/${r.slug}`}
                  className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
                >
                  {r.term}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap gap-2">
          <Link
            href="/glossary"
            className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
          >
            All glossary terms
          </Link>
          <Link
            href="/stocks"
            className="rounded-lg border border-hairline bg-surface-1 px-3 py-1.5 text-xs font-medium text-gray-400 transition-colors hover:border-hairline-strong hover:text-gray-100"
          >
            Browse stocks
          </Link>
        </div>
      </div>
    </div>
  );
}
