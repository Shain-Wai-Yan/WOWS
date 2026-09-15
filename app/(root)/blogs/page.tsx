import type { Metadata } from 'next';
import BlogsBrowser from '@/components/blog/BlogsBrowser';
import { listPosts } from '@/lib/blog';
import { absoluteUrl, breadcrumbJsonLd, buildMetadata, jsonLdGraph, orgRef } from '@/lib/seo';

export const revalidate = 3600;

/**
 * Metadata used to live in a sibling `layout.tsx` because this page was
 * `'use client'` and could not export it. That layout hardcoded
 * `wows-stock-analyzer.vercel.app` as both the canonical and the OG url, so
 * production was telling Google the Vercel subdomain was the authoritative copy
 * of the blog. It also pointed at `/og-image.jpg`, which does not exist.
 */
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
    <div className="text-gray-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <div className="border-b border-hairline bg-gradient-to-br from-tint to-transparent">
        <div className="container py-8 sm:py-10 lg:py-12">
          <div className="max-w-3xl">
            <h1 className="mb-2 text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl lg:text-4xl">
              Insights &amp; Analysis
            </h1>
            <p className="text-sm text-gray-400 sm:text-base lg:text-lg">
              Market trends, investment strategy and stock analysis — plus notes on how the
              terminal itself is built.
            </p>
          </div>
        </div>
      </div>

      {/* The posts are fetched here, on the server, and handed to the browser
          component as a prop. It used to fetch them itself on mount, which left
          the crawler with an empty grid and no link to a single article. */}
      <BlogsBrowser posts={posts} />
    </div>
  );
}
