import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, Calendar, Clock, User } from 'lucide-react';
import type { BlogPost as BlogPostData } from '@/lib/blog';
import { PERSON, blogPostingJsonLd, breadcrumbJsonLd, jsonLdGraph } from '@/lib/seo';
import { sanitizeHtml } from '@/lib/sanitize-html';

/**
 * A blog article.
 *
 * This was a client component that fetched `/api/blogs/{slug}` in a
 * `useEffect`. During the server render `post` was always null, so the branch
 * that shipped was the spinner — the `<h1>`, the entire article body and the
 * BlogPosting JSON-LD existed only after hydration plus a second network round
 * trip. Googlebot received 158 words of navigation chrome and no indication
 * that the page was an article at all.
 *
 * It now takes the post as a prop from a server component that already had it,
 * so all of that lands in the initial HTML.
 */

interface BlogPostProps {
  post: BlogPostData;
  previous?: { slug: string; title: string } | null;
  next?: { slug: string; title: string } | null;
}

function formatDate(value: string): string {
  // Fixed locale, not the runtime default: on the server that default is the
  // container's, on the client it is the visitor's, and the two disagreeing is
  // a hydration mismatch.
  return new Date(value).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export default function BlogPost({ post, previous, next }: BlogPostProps) {
  const publishedDate = formatDate(post.publishDate);
  const updatedDate =
    post.updatedAt && post.updatedAt !== post.publishDate ? formatDate(post.updatedAt) : null;

  const graph = jsonLdGraph(
    blogPostingJsonLd(post),
    breadcrumbJsonLd([
      { name: 'Home', path: '/' },
      { name: 'Blog', path: '/blogs' },
      { name: post.title, path: `/blogs/${post.slug}` },
    ]),
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        {/* Visible breadcrumb, matching the BreadcrumbList above. Structured
            data describing a trail the page does not actually show is a
            mismatch Google flags. */}
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/" className="transition-colors hover:text-gray-300">
                Home
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>
              <Link href="/blogs" className="transition-colors hover:text-gray-300">
                Blog
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li className="truncate text-gray-400" aria-current="page">
              {post.title}
            </li>
          </ol>
        </nav>

        <article>
          {post.categories && post.categories.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2">
              {post.categories.map((category) => (
                <Badge key={category} className="bg-yellow-500/90 text-gray-900 hover:bg-yellow-500">
                  {category}
                </Badge>
              ))}
            </div>
          )}

          <h1 className="mb-6 text-3xl font-bold text-balance text-gray-100 sm:text-4xl md:text-5xl">
            {post.title}
          </h1>

          <div className="mb-8 flex flex-wrap gap-x-6 gap-y-2 border-t border-b border-hairline py-4 text-sm text-gray-400">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-accent-ink" aria-hidden />
              <span>{post.author || PERSON.name}</span>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-accent-ink" aria-hidden />
              <time dateTime={post.publishDate}>Published {publishedDate}</time>
            </div>

            {updatedDate && (
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-accent-ink" aria-hidden />
                <time dateTime={post.updatedAt}>Updated {updatedDate}</time>
              </div>
            )}

            {post.readingTime && (
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-accent-ink" aria-hidden />
                <span>{post.readingTime}</span>
              </div>
            )}
          </div>

          {post.excerpt && (
            <p className="mb-8 text-lg leading-relaxed text-gray-300 italic">{post.excerpt}</p>
          )}

          {/* Styling comes from `.article-body` in globals.css rather than from
              classes stamped onto each node at runtime — see the note there. */}
          <div
            className="article-body mb-12"
        dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.content) }}
          />

          {post.tags && post.tags.length > 0 && (
            <div className="mb-8 border-t border-hairline pt-8">
              <h2 className="mb-3 text-sm font-semibold text-gray-400">Tags</h2>
              <div className="flex flex-wrap gap-2">
                {post.tags.map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                    className="bg-surface-2 text-gray-300 hover:text-accent-ink"
                  >
                    #{tag}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </article>

        {/* Neighbouring posts. Without these an article is a leaf with exactly
            one inbound link, and crawl depth stops here. */}
        {(previous || next) && (
          <nav
            aria-label="More articles"
            className="grid grid-cols-1 gap-3 border-t border-hairline pt-8 sm:grid-cols-2"
          >
            {previous ? (
              <Link
                href={`/blogs/${previous.slug}`}
                className="group rounded-xl border border-hairline bg-surface-1 p-4 transition-colors hover:border-hairline-strong hover:bg-tint-strong"
              >
                <span className="flex items-center gap-1.5 text-xs text-gray-500">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  Previous
                </span>
                <span className="mt-1 block text-sm font-semibold text-gray-100 transition-colors group-hover:text-accent-ink">
                  {previous.title}
                </span>
              </Link>
            ) : (
              <span />
            )}

            {next && (
              <Link
                href={`/blogs/${next.slug}`}
                className="group rounded-xl border border-hairline bg-surface-1 p-4 text-right transition-colors hover:border-hairline-strong hover:bg-tint-strong"
              >
                <span className="flex items-center justify-end gap-1.5 text-xs text-gray-500">
                  Next
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </span>
                <span className="mt-1 block text-sm font-semibold text-gray-100 transition-colors group-hover:text-accent-ink">
                  {next.title}
                </span>
              </Link>
            )}
          </nav>
        )}

        <div className="mt-8 border-t border-hairline pt-8">
          <Link href="/blogs">
            <Button className="gap-2 bg-yellow-500 text-gray-900 hover:bg-yellow-600">
              <ArrowLeft className="h-4 w-4" aria-hidden />
              All articles
            </Button>
          </Link>
        </div>
      </div>
    </>
  );
}
