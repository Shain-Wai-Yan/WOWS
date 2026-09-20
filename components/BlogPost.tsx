import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, Calendar, Clock, User } from 'lucide-react';
import type { BlogPost as BlogPostData } from '@/lib/blog';
import { PERSON, blogPostingJsonLd, breadcrumbJsonLd, jsonLdGraph } from '@/lib/seo';
import { sanitizeHtml } from '@/lib/sanitize-html';

export interface ArticlePreview {
  slug: string;
  title: string;
  excerpt?: string;
  featuredImage: string;
  featuredImageWidth?: number;
  featuredImageHeight?: number;
  categories?: string[];
  publishDate: string;
  readingTime?: string;
}

interface BlogPostProps {
  post: BlogPostData;
  previous?: ArticlePreview | null;
  next?: ArticlePreview | null;
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatShortDate(value: string): string {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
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

  const hasRelated = Boolean(previous || next);
  const bothRelated = Boolean(previous && next);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, '\\u003c') }}
      />

      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {/* Navigation Bar / Breadcrumbs */}
        <div className="mb-6 flex items-center justify-between gap-4">
          <Link
            href="/blogs"
            className="group inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-1" aria-hidden />
            All articles
          </Link>

          <nav aria-label="Breadcrumb" className="hidden text-xs text-muted-foreground sm:block">
            <ol className="flex items-center gap-1.5">
              <li>
                <Link href="/" className="transition-colors hover:text-foreground">
                  Home
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>
                <Link href="/blogs" className="transition-colors hover:text-foreground">
                  Blog
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li className="max-w-[200px] truncate text-foreground/80" aria-current="page">
                {post.title}
              </li>
            </ol>
          </nav>
        </div>

        <article>
          {/* Categories */}
          {post.categories && post.categories.length > 0 && (
            <div className="mb-3.5 flex flex-wrap gap-2">
              {post.categories.map((category) => (
                <span
                  key={category}
                  className="inline-flex items-center rounded-full border border-hairline bg-surface-2 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-foreground"
                >
                  {category}
                </span>
              ))}
            </div>
          )}

          {/* Post Title */}
          <h1 className="mb-4 text-balance text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl md:text-4xl lg:text-[40px] leading-[1.18]">
            {post.title}
          </h1>

          {/* Post Metadata Row */}
          <div className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-hairline py-3.5 text-xs font-medium text-muted-foreground sm:text-sm">
            <div className="flex items-center gap-2">
              <User className="h-4 w-4 text-accent-ink" aria-hidden />
              <span className="text-foreground">{post.author || PERSON.name}</span>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-accent-ink" aria-hidden />
              <time dateTime={post.publishDate}>{publishedDate}</time>
            </div>

            {updatedDate && (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground/60">•</span>
                <time dateTime={post.updatedAt}>Updated {updatedDate}</time>
              </div>
            )}

            {post.readingTime && (
              <div className="flex items-center gap-2 sm:ml-auto">
                <Clock className="h-4 w-4 text-accent-ink" aria-hidden />
                <span>{post.readingTime}</span>
              </div>
            )}
          </div>

          {/* Lead Excerpt */}
          {post.excerpt && (
            <p className="mb-6 text-base font-normal leading-relaxed text-muted-foreground sm:text-lg lg:text-xl sm:mb-8">
              {post.excerpt}
            </p>
          )}

          {/* Featured Image (Full size, uncropped, responsive) */}
          {post.featuredImage && (
            <div className="my-6 sm:my-8 w-full overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-sm">
              <Image
                src={post.featuredImage}
                unoptimized={/^https?:\/\//i.test(post.featuredImage)}
                alt={post.title}
                width={post.featuredImageWidth || 1920}
                height={post.featuredImageHeight || 1080}
                priority
                className="w-full h-auto block"
                sizes="(max-width: 800px) 100vw, 768px"
              />
            </div>
          )}

          {/* Article Body */}
          <div
            className="article-body mb-12 sm:mb-16"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.content, { allowImages: true }) }}
          />

          {/* Tags */}
          {post.tags && post.tags.length > 0 && (
            <div className="mb-8 border-t border-hairline pt-6">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Tags
              </h2>
              <div className="flex flex-wrap gap-2">
                {post.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-hairline bg-surface-2 px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-surface-3 hover:text-foreground"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>
          )}
        </article>

        {/* FEATURED / RELATED ARTICLES SECTION */}
        {hasRelated && (
          <section
            aria-label="Featured articles"
            className="mt-12 border-t border-hairline pt-8 sm:mt-16 sm:pt-10"
          >
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
                  Featured Articles
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">
                  Continue reading more market insights and terminal updates
                </p>
              </div>
              <Link
                href="/blogs"
                className="hidden items-center gap-1.5 text-xs font-semibold text-accent-ink transition-colors hover:text-brand-500 sm:inline-flex"
              >
                All articles
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>

            {bothRelated ? (
              /* Two cards: Side-by-side balanced grid */
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5">
                {previous && (
                  <ArticleCard article={previous} direction="previous" isSingle={false} />
                )}
                {next && <ArticleCard article={next} direction="next" isSingle={false} />}
              </div>
            ) : (
              /* Single card: Expands comfortably across full width without awkward gaps */
              <div>
                {previous && <ArticleCard article={previous} direction="previous" isSingle={true} />}
                {next && <ArticleCard article={next} direction="next" isSingle={true} />}
              </div>
            )}

            {/* Mobile All Articles Button */}
            <div className="mt-6 flex justify-center sm:hidden">
              <Link href="/blogs">
                <Button variant="outline" className="gap-2 rounded-full text-xs">
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                  All articles
                </Button>
              </Link>
            </div>
          </section>
        )}
      </div>
    </>
  );
}

function ArticleCard({
  article,
  direction,
  isSingle,
}: {
  article: ArticlePreview;
  direction: 'previous' | 'next';
  isSingle: boolean;
}) {
  const isPrev = direction === 'previous';
  const displayDate = formatShortDate(article.publishDate);
  const primaryCategory = article.categories?.[0];

  return (
    <Link
      href={`/blogs/${article.slug}`}
      className={`group flex rounded-2xl border border-hairline bg-surface-1 p-4 transition-all hover:border-hairline-strong hover:bg-surface-2 shadow-xs ${
        isSingle
          ? 'flex-col gap-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5'
          : 'flex-col gap-3.5'
      }`}
    >
      {/* Thumbnail */}
      {article.featuredImage && (
        <div
          className={`relative aspect-video shrink-0 overflow-hidden rounded-xl border border-hairline bg-surface-2 ${
            isSingle ? 'w-full sm:w-56 md:w-64' : 'w-full'
          }`}
        >
          <Image
            src={article.featuredImage}
            unoptimized={/^https?:\/\//i.test(article.featuredImage)}
            alt={article.title}
            fill
            className="object-cover"
            sizes="(max-width: 640px) 100vw, 300px"
          />
          {primaryCategory && (
            <div className="absolute bottom-2 left-2 z-10 pointer-events-none">
              <span className="inline-block rounded bg-black/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm backdrop-blur-md border border-white/10">
                {primaryCategory}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Details */}
      <div className="flex flex-1 flex-col justify-between min-w-0">
        <div>
          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors group-hover:text-accent-ink">
            {isPrev ? (
              <>
                <ArrowLeft className="h-3 w-3 transition-transform group-hover:-translate-x-1" />
                Previous Story
              </>
            ) : (
              <>
                Next Story
                <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </div>

          <h3
            className={`font-bold leading-snug text-foreground transition-colors group-hover:text-accent-ink line-clamp-2 ${
              isSingle ? 'text-base sm:text-lg' : 'text-sm sm:text-base'
            }`}
          >
            {article.title}
          </h3>

          {isSingle && article.excerpt && (
            <p className="mt-1.5 hidden text-xs leading-relaxed text-muted-foreground line-clamp-2 sm:block">
              {article.excerpt}
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center gap-2 text-xs font-medium text-muted-foreground">
          {displayDate && <time dateTime={article.publishDate}>{displayDate}</time>}
          {article.readingTime && (
            <>
              <span>•</span>
              <span>{article.readingTime}</span>
            </>
          )}
        </div>
      </div>
    </Link>
  );
}
