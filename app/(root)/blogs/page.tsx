'use client';

import React, { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, RefreshCw, ChevronLeft, ChevronRight } from 'lucide-react';
import BlogCard from '@/components/BlogCard';
import {
  Select,
  SelectContent,
  SelectItem, 
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface BlogPost {
  id: number;
  title: string;
  slug: string;
  excerpt?: string;
  content: string;
  featuredImage: string;
  publishDate: string;
  updatedAt?: string;
  author?: string;
  categories?: string[];
  tags?: string[];
  readingTime?: string;
}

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

export default function BlogsPage() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [filteredPosts, setFilteredPosts] = useState<BlogPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [categories, setCategories] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState('date-desc');

  const postsPerPage = 12;

  // Radix Select can't use "" as an item value, so the "everything" choice
  // needs a sentinel. Without it there was no way to clear a category from the
  // dropdown once one had been picked.
  const ALL_CATEGORIES = "__all__";

  // Load blog posts
  useEffect(() => {
    const loadPosts = async () => {
      try {
        setIsLoading(true);
        const response = await fetch('/api/blogs');
        const data = await response.json();

        if (data.posts) {
          setPosts(data.posts);
          setTotalPages(Math.ceil(data.posts.length / postsPerPage));

          // Extract unique categories from posts
          const uniqueCategories = new Set<string>();
          data.posts.forEach((post: BlogPost) => {
            if (post.categories) {
              post.categories.forEach((cat) => uniqueCategories.add(cat));
            }
          });
          setCategories(Array.from(uniqueCategories).sort());
        }
      } catch (error) {
        console.error('[v0] Error loading posts:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadPosts();
  }, []);

  // Filter and sort posts
  useEffect(() => {
    let result = [...posts];

    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter((post) => {
        const titleMatch = post.title.toLowerCase().includes(query);
        const excerptMatch = post.excerpt?.toLowerCase().includes(query);
        const tagsMatch = post.tags?.some((tag) =>
          tag.toLowerCase().includes(query)
        );
        return titleMatch || excerptMatch || tagsMatch;
      });
    }

    // Category filter
    if (selectedCategory) {
      result = result.filter((post) =>
        post.categories?.includes(selectedCategory)
      );
    }

    // Sort
    if (sortBy === 'date-desc') {
      result.sort(
        (a, b) =>
          new Date(b.publishDate).getTime() -
          new Date(a.publishDate).getTime()
      );
    } else if (sortBy === 'date-asc') {
      result.sort(
        (a, b) =>
          new Date(a.publishDate).getTime() -
          new Date(b.publishDate).getTime()
      );
    } else if (sortBy === 'title') {
      result.sort((a, b) => a.title.localeCompare(b.title));
    }

    setFilteredPosts(result);
    setCurrentPage(1);
    setTotalPages(Math.ceil(result.length / postsPerPage));
  }, [posts, searchQuery, selectedCategory, sortBy]);

  const paginatedPosts = filteredPosts.slice(
    (currentPage - 1) * postsPerPage,
    currentPage * postsPerPage
  );

  const handleRefresh = async () => {
    setIsLoading(true);
    try {
      const response = await fetch('/api/blogs');
      const data = await response.json();
      if (data.posts) {
        setPosts(data.posts);
      }
    } catch (error) {
      console.error('[v0] Error refreshing posts:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="text-gray-100">
      {/* Header Section */}
      <div className="border-b border-white/[0.06] bg-gradient-to-br from-white/[0.04] to-transparent">
        <div className="container py-8 sm:py-10 lg:py-12">
          <div className="max-w-3xl">
            <h1 className="mb-2 text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl lg:text-4xl">
              Insights &amp; Analysis
            </h1>
            <p className="text-sm text-gray-400 sm:text-base lg:text-lg">
              Stay updated with market trends, investment strategies, and stock
              analysis insights
            </p>
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div className="container py-6 sm:py-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-1 flex-col gap-3">
            {/* Search Bar */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <label className="sr-only" htmlFor="blog-search">Search articles</label>
              <Input
                id="blog-search"
                type="search"
                placeholder="Search articles..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 pl-10"
              />
            </div>

            {/* Filters */}
            <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
              <div className="flex-1">
                <label className="mb-1.5 block text-sm text-gray-400" htmlFor="blog-category">
                  Category
                </label>
                <Select
                  value={selectedCategory || ALL_CATEGORIES}
                  onValueChange={(v) => setSelectedCategory(v === ALL_CATEGORIES ? '' : v)}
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

              <Button
                onClick={handleRefresh}
                disabled={isLoading}
                variant="outline"
                className="h-10 shrink-0 gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Loading State — skeleton cards in the final grid shape, so the page
          doesn't jump when the posts arrive. */}
      {isLoading && (
        <div className="container pb-12">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-white/[0.06] bg-surface-1">
                <Skeleton className="aspect-[16/9] w-full rounded-none" />
                <div className="space-y-3 p-4">
                  <Skeleton className="h-4 w-20" />
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && filteredPosts.length === 0 && (
        <div className="container pb-16">
          <div className="rounded-2xl border border-white/[0.06] bg-surface-1 py-16 text-center">
            <p className="mb-1 text-lg font-semibold text-gray-100">No articles found</p>
            <p className="mb-6 text-sm text-gray-500">
              {searchQuery || selectedCategory
                ? 'Try a different search term or category.'
                : 'New posts will show up here.'}
            </p>
            {searchQuery || selectedCategory ? (
              <Button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('');
                }}
                variant="outline"
              >
                Clear filters
              </Button>
            ) : null}
          </div>
        </div>
      )}

      {/* Blog Posts Grid */}
      {!isLoading && paginatedPosts.length > 0 && (
        <div className="container pb-16">
          {/* Results Count */}
          <div className="mb-5 text-sm text-gray-400">
            Showing {(currentPage - 1) * postsPerPage + 1}–
            {Math.min(currentPage * postsPerPage, filteredPosts.length)} of{' '}
            {filteredPosts.length} articles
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
                author={post.author || 'Stock Analyzer'}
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
                disabled={currentPage === 1}
                variant="outline"
                size="icon"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <div className="flex items-center gap-1">
                {getPageWindow(currentPage, totalPages).map((page, i) =>
                  page === null ? (
                    <span key={`gap-${i}`} className="px-1 text-sm text-gray-500" aria-hidden>
                      …
                    </span>
                  ) : (
                    <Button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      variant={currentPage === page ? 'default' : 'outline'}
                      size="icon"
                      aria-label={`Page ${page}`}
                      aria-current={currentPage === page ? 'page' : undefined}
                      className={currentPage === page ? 'font-bold' : ''}
                    >
                      {page}
                    </Button>
                  )
                )}
              </div>

              <Button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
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
    </div>
  );
}
