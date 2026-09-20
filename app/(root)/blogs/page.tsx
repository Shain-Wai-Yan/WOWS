import type { Metadata } from 'next';
import BlogsBrowser from '@/components/blog/BlogsBrowser';
import { listPosts } from '@/lib/blog';
import { absoluteUrl, breadcrumbJsonLd, buildMetadata, jsonLdGraph, orgRef } from '@/lib/seo';

export const revalidate = 3600;

export const metadata: Metadata = buildMetadata({
  title: 'Market insights & trading guides',
  description:
    'Articles on market analysis, charting, risk and how the WOWS terminal works — written for people who want to understand the numbers, not just read them.',
  path: '/blogs',
});

export default async function BlogsPage() {
  const { posts } = await listPosts();

  const graph = jsonLdGraph(
    breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Blog', path: '/blogs' },
    ]),
    {
      '@type': 'Blog',
      '@id': `${absoluteUrl('/blogs')}#blog`,
      name: 'WOWS Insights & Analysis',
      description:
        'Articles on market analysis, charting, risk and how the WOWS terminal works.',
      publisher: orgRef(),
      blogPost: posts.slice(0, 20).map((post) => ({
        '@type': 'BlogPosting',
        headline: post.title,
        url: absoluteUrl(`/blogs/${post.slug}`),
        datePublished: post.publishDate,
      })),
    },
  );

  return (
    <div className="min-h-screen text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      {/* Editorial Header */}
      <header className="border-b border-hairline bg-gradient-to-br from-tint to-transparent">
        <div className="container max-w-[1400px] py-8 sm:py-10 lg:py-12">
          <div className="max-w-3xl">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-hairline bg-surface-2 px-3 py-1 text-xs font-semibold text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500 animate-pulse" />
              WOWS Editorial
            </div>
            <h1 className="mb-2.5 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
              Insights &amp; Analysis
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base lg:text-lg">
              Market trends, investment strategy and stock analysis — plus notes on how the
              terminal itself is built.
            </p>
          </div>
        </div>
      </header>

      {/* Blog Explorer with Featured Post, Filters, and Frameless Grid */}
      <main>
        <BlogsBrowser posts={posts} />
      </main>
    </div>
  );
}
