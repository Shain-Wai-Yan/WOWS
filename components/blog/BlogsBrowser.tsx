'use client';

import React, { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import BlogCard from '@/components/BlogCard';
import type { BlogPost } from '@/lib/blog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/**
 * Search / filter / sort / paginate over posts the server already fetched.
 *
 * The list used to be fetched here in a `useEffect`, which meant the server
 * shipped a skeleton and Google indexed 158 words of nav and footer — no post
 * titles, no excerpts, no links to any article. Taking `posts` as a prop keeps
 * every card in the initial HTML while leaving the interaction client-side.
 *
 * There is deliberately no loading state left: the first paint already has the
 * real data.
 */

const POSTS_PER_PAGE = 12;

/** Radix Select cannot use "" as an item value, so "everything" needs a
 *  sentinel. Without it a chosen category could never be cleared. */
const ALL_CATEGORIES = '__all__';

/**
 * Page numbers to render, with `null` marking an elided run.
 * Always shows first, last, current and its neighbours — at most 7 slots, so
 * the control fits a phone no matter how many pages there are.
 */
function getPageWindow(current: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);

  const pages = new Set<number>([1, total, current]);
  if (current - 1 > 1) pages.add(current - 1);
  if (current + 1 < total) pages.add(current + 1);
  // Keep the strip a stable width near the ends.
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

  const totalPages = Math.max(1, Math.ceil(filteredPosts.length / POSTS_PER_PAGE));
  // Clamp rather than reset in an effect: a filter change that shortens the
  // list should not need a second render pass to land on a valid page.
  const page = Math.min(currentPage, totalPages);
  const paginatedPosts = filteredPosts.slice((page - 1) * POSTS_PER_PAGE, page * POSTS_PER_PAGE);

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('');
    setCurrentPage(1);
  };

  return (
    <>
      <div className="container py-6 sm:py-8">
        <div className="flex flex-1 flex-col gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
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
              className="h-10 pl-10"
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1.5 block text-sm text-gray-400" htmlFor="blog-category">
                Category
              </label>
              <Select
                value={selectedCategory || ALL_CATEGORIES}
                onValueChange={(v) => {
                  setSelectedCategory(v === ALL_CATEGORIES ? '' : v);
                  setCurrentPage(1);
                }}
              >
                <SelectTrigger id="blog-category" className="h-10 w-full">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_CATEGORIES}>All Categories</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1">
              <label className="mb-1.5 block text-sm text-gray-400" htmlFor="blog-sort">
                Sort By
              </label>
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger id="blog-sort" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date-desc">Newest First</SelectItem>
                  <SelectItem value="date-asc">Oldest First</SelectItem>
                  <SelectItem value="title">Title (A-Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </div>

      {filteredPosts.length === 0 ? (
        <div className="container pb-16">
          <div className="rounded-2xl border border-hairline bg-surface-1 py-16 text-center">
            <p className="mb-1 text-lg font-semibold text-gray-100">No articles found</p>
            <p className="mb-6 text-sm text-gray-500">
              {searchQuery || selectedCategory
                ? 'Try a different search term or category.'
                : 'New posts will show up here.'}
            </p>
            {(searchQuery || selectedCategory) && (
              <Button onClick={resetFilters} variant="outline">
                Clear filters
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="container pb-16">
          <div className="mb-5 text-sm text-gray-400">
            Showing {(page - 1) * POSTS_PER_PAGE + 1}–
            {Math.min(page * POSTS_PER_PAGE, filteredPosts.length)} of {filteredPosts.length}{' '}
            articles
          </div>

          {/* Grid — 2-up from sm so tablets don't get a single tall column */}
          <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {paginatedPosts.map((post) => (
              <BlogCard
                key={post.id}
                id={post.id}
                title={post.title}
                slug={post.slug}
                excerpt={post.excerpt || ''}
                featuredImage={post.featuredImage}
                publishDate={post.publishDate}
                author={post.author || 'WOWS'}
                categories={post.categories || []}
                tags={post.tags || []}
                readingTime={post.readingTime || '5 min read'}
              />
            ))}
          </div>

          {/* Pagination. Windowed rather than one button per page — the old
              version rendered every page number and overflowed on mobile. */}
          {totalPages > 1 && (
            <nav className="flex items-center justify-center gap-2" aria-label="Pagination">
              <Button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                variant="outline"
                size="icon"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <div className="flex items-center gap-1">
                {getPageWindow(page, totalPages).map((pageNumber, i) =>
                  pageNumber === null ? (
                    <span key={`gap-${i}`} className="px-1 text-sm text-gray-500" aria-hidden>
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
                      className={page === pageNumber ? 'font-bold' : ''}
                    >
                      {pageNumber}
                    </Button>
                  ),
                )}
              </div>

              <Button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                variant="outline"
                size="icon"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </nav>
          )}
        </div>
      )}
    </>
  );
}
