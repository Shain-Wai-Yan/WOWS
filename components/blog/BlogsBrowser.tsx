'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, ChevronLeft, ChevronRight, X } from 'lucide-react';
import BlogCard from '@/components/BlogCard';
import type { BlogPost } from '@/lib/blog';
import { paginateBlogPosts } from '@/lib/blog-pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const GRID_POSTS_PER_PAGE = 12;

function formatHeroDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getPageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages = new Set<number>([1, total, current]);
  if (current - 1 > 1) pages.add(current - 1);
  if (current + 1 < total) pages.add(current + 1);
  if (current <= 3) [2, 3, 4].forEach((p) => p < total && pages.add(p));
  if (current >= total - 2) [total - 3, total - 2, total - 1].forEach((p) => p > 1 && pages.add(p));

  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push(null);
    out.push(p);
  });
  return out;
}

export default function BlogsBrowser({ posts }: { posts: BlogPost[] }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [sortBy, setSortBy] = useState('date-desc');
  const [currentPage, setCurrentPage] = useState(1);

  const categories = useMemo(() => {
    const unique = new Set<string>();
    posts.forEach((post) => post.categories?.forEach((category) => unique.add(category)));
    return Array.from(unique).sort();
  }, [posts]);

  const filteredPosts = useMemo(() => {
    let result = [...posts];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (post) =>
          post.title.toLowerCase().includes(query) ||
          post.excerpt?.toLowerCase().includes(query) ||
          post.tags?.some((tag) => tag.toLowerCase().includes(query)),
      );
    }

    if (selectedCategory) {
      result = result.filter((post) => post.categories?.includes(selectedCategory));
    }

    if (sortBy === 'date-desc') {
      result.sort((a, b) => new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime());
    } else if (sortBy === 'date-asc') {
      result.sort((a, b) => new Date(a.publishDate).getTime() - new Date(b.publishDate).getTime());
    } else if (sortBy === 'title') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    }

    return result;
  }, [posts, searchQuery, selectedCategory, sortBy]);

  const {
    featured: featuredPost,
    items: paginatedGridPosts,
    page,
    totalPages,
  } = paginateBlogPosts(
    filteredPosts,
    currentPage,
    GRID_POSTS_PER_PAGE,
    Boolean(searchQuery.trim()),
  );
  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setCurrentPage(1);
  };

  return (
    <div className="container max-w-[1400px] py-6 sm:py-8 lg:py-10">
      {/* 1. TOP FEATURED HERO POST (Compact & Balanced Layout) */}
      {featuredPost && (
        <section aria-label="Featured article" className="mb-8 sm:mb-10 lg:mb-12">
          <Link
            href={`/blogs/${featuredPost.slug}`}
            className="group block focus-visible:outline-none"
          >
            <article className="grid grid-cols-1 items-center gap-5 sm:gap-7 lg:grid-cols-12 lg:gap-8">
              {/* Media Thumbnail (Left Column - compact, full-size without cropping, no hover scale) */}
              <div className="relative w-full max-w-[540px] overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-sm lg:col-span-5">
                <Image
                  src={featuredPost.featuredImage}
                  unoptimized={/^https?:\/\//i.test(featuredPost.featuredImage)}
                  alt={featuredPost.title}
                  width={featuredPost.featuredImageWidth || 1920}
                  height={featuredPost.featuredImageHeight || 1080}
                  priority
                  className="w-full h-auto block"
                  sizes="(max-width: 1024px) 100vw, 42vw"
                />
                {featuredPost.categories?.[0] && (
                  <div className="absolute bottom-2.5 left-2.5 z-10 pointer-events-none sm:bottom-3 sm:left-3">
                    <span className="inline-block rounded-md bg-black/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-md backdrop-blur-md border border-white/10 sm:text-[11px]">
                      {featuredPost.categories[0]}
                    </span>
                  </div>
                )}
              </div>

              {/* Title & Metadata (Right Column) */}
              <div className="flex flex-col justify-center lg:col-span-7">
                <h2 className="text-xl font-bold tracking-tight text-foreground transition-colors group-hover:text-accent-ink sm:text-2xl lg:text-[26px] xl:text-[28px] leading-[1.24]">
                  {featuredPost.title}
                </h2>
                {featuredPost.excerpt && (
                  <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground sm:mt-3 sm:text-sm line-clamp-2">
                    {featuredPost.excerpt}
                  </p>
                )}
                <div className="mt-3 flex items-center gap-2.5 text-xs font-medium text-muted-foreground sm:mt-4">
                  {featuredPost.publishDate && (
                    <time dateTime={featuredPost.publishDate}>
                      {formatHeroDate(featuredPost.publishDate)}
                    </time>
                  )}
                  {featuredPost.readingTime && (
                    <>
                      <span>•</span>
                      <span>{featuredPost.readingTime}</span>
                    </>
                  )}
                </div>
              </div>
            </article>
          </Link>
        </section>
      )}

      {/* 2. REFINED FILTER & SEARCH BAR */}
      <section
        aria-label="Filter articles"
        className="mb-8 border-y border-hairline py-4 sm:mb-10 sm:py-5"
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          {/* Category Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('');
                setCurrentPage(1);
              }}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-200 sm:text-sm ${
                !selectedCategory
                  ? 'bg-foreground text-background shadow-sm'
                  : 'border border-hairline bg-surface-2 text-muted-foreground hover:bg-surface-3 hover:text-foreground'
              }`}
            >
              All
            </button>
            {categories.map((category) => {
              const isSelected = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(isSelected ? '' : category);
                    setCurrentPage(1);
                  }}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-all duration-200 sm:text-sm ${
                    isSelected
                      ? 'bg-foreground text-background shadow-sm'
                      : 'border border-hairline bg-surface-2 text-muted-foreground hover:bg-surface-3 hover:text-foreground'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {/* Search & Sort Controls */}
          <div className="flex items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1 sm:w-60 md:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <label className="sr-only" htmlFor="blog-search">
                Search articles
              </label>
              <Input
                id="blog-search"
                type="search"
                placeholder="Search articles..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-9 rounded-full border-hairline bg-surface-2 pl-8 pr-8 text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-brand-500 sm:text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCurrentPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Sort Select */}
            <div className="w-[130px] sm:w-[140px]">
              <label className="sr-only" htmlFor="blog-sort">
                Sort articles
              </label>
              <Select
                value={sortBy}
                onValueChange={(val) => {
                  setSortBy(val);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger
                  id="blog-sort"
                  className="h-9 rounded-full border-hairline bg-surface-2 px-3 text-xs text-foreground sm:text-sm"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date-desc">Newest</SelectItem>
                  <SelectItem value="date-asc">Oldest</SelectItem>
                  <SelectItem value="title">Title (A-Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Search Results Summary if searching */}
        {searchQuery.trim() && (
          <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Found {filteredPosts.length} {filteredPosts.length === 1 ? 'article' : 'articles'}{' '}
              matching &ldquo;{searchQuery}&rdquo;
            </span>
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-foreground underline hover:text-accent-ink"
            >
              Reset search
            </button>
          </div>
        )}
      </section>

      {/* 3. ARTICLES CONTENT AREA */}
      {filteredPosts.length === 0 ? (
        <div className="rounded-2xl border border-hairline bg-surface-1 py-16 text-center">
          <p className="mb-1 text-lg font-semibold text-foreground">No articles found</p>
          <p className="mb-6 text-sm text-muted-foreground">
            {searchQuery || selectedCategory
              ? 'Try adjusting your search query or choosing a different category.'
              : 'New articles will be published here soon.'}
          </p>
          {(searchQuery || selectedCategory) && (
            <Button onClick={resetFilters} variant="outline" className="rounded-full">
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <>
          {/* 3-Column Editorial Grid (Matching TradingView Reference) */}
          {paginatedGridPosts.length > 0 && (
            <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-12 lg:grid-cols-3">
              {paginatedGridPosts.map((post) => (
                <BlogCard
                  key={post.id}
                  id={post.id}
                  title={post.title}
                  slug={post.slug}
                  excerpt={post.excerpt || ''}
                  featuredImage={post.featuredImage}
                  featuredImageWidth={post.featuredImageWidth}
                  featuredImageHeight={post.featuredImageHeight}
                  publishDate={post.publishDate}
                  author={post.author || 'WOWS'}
                  categories={post.categories || []}
                  tags={post.tags || []}
                  readingTime={post.readingTime || '5 min read'}
                />
              ))}
            </div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <nav
              className="mt-12 flex items-center justify-center gap-2 sm:mt-16"
              aria-label="Pagination"
            >
              <Button
                onClick={() => setCurrentPage(Math.max(1, page - 1))}
                disabled={page === 1}
                variant="outline"
                size="icon"
                aria-label="Previous page"
                className="h-9 w-9 rounded-full border-hairline"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <div className="flex items-center gap-1">
                {getPageWindow(page, totalPages).map((pageNumber, i) =>
                  pageNumber === null ? (
                    <span key={`gap-${i}`} className="px-1 text-sm text-muted-foreground" aria-hidden>
                      …
                    </span>
                  ) : (
                    <Button
                      key={pageNumber}
                      onClick={() => setCurrentPage(pageNumber)}
                      variant={page === pageNumber ? 'default' : 'outline'}
                      size="icon"
                      aria-label={`Page ${pageNumber}`}
                      aria-current={page === pageNumber ? 'page' : undefined}
                      className={`h-9 w-9 rounded-full border-hairline ${
                        page === pageNumber ? 'bg-foreground text-background font-bold' : ''
                      }`}
                    >
                      {pageNumber}
                    </Button>
                  ),
                )}
              </div>

              <Button
                onClick={() => setCurrentPage(Math.min(totalPages, page + 1))}
                disabled={page === totalPages}
                variant="outline"
                size="icon"
                aria-label="Next page"
                className="h-9 w-9 rounded-full border-hairline"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
