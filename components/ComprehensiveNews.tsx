"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Newspaper, Search, Filter, ExternalLink, Clock, TrendingUp, X, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface NewsArticle {
  id: number;
  headline: string;
  summary: string;
  source: string;
  url: string;
  datetime: number;
  image?: string;
  category: string;
  related?: string;
}

interface ComprehensiveNewsProps {
  initialArticles?: NewsArticle[];
  categories?: string[];
  enableSearch?: boolean;
  enableFilters?: boolean;
  articlesPerPage?: number;
}

const DEFAULT_CATEGORIES = [
  { value: "general", label: "All News" },
  { value: "forex", label: "Forex" },
  { value: "crypto", label: "Crypto" },
  { value: "merger", label: "M&A" },
];

function formatTimeAgo(timestamp: number): string {
  const now = Date.now();
  const seconds = Math.floor((now - timestamp * 1000) / 1000);
  
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(timestamp * 1000).toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric',
    year: timestamp * 1000 < Date.now() - 31536000000 ? 'numeric' : undefined 
  });
}

export default function ComprehensiveNews({
  initialArticles = [],
  enableSearch = true,
  enableFilters = true,
  articlesPerPage = 12,
}: ComprehensiveNewsProps) {
  const [articles, setArticles] = useState<NewsArticle[]>(initialArticles);
  const [filteredArticles, setFilteredArticles] = useState<NewsArticle[]>(initialArticles);
  const [displayedArticles, setDisplayedArticles] = useState<NewsArticle[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("general");
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(1);
  const [imageErrors, setImageErrors] = useState<Set<number>>(new Set());
  const observerTarget = useRef<HTMLDivElement>(null);

  // Fetch news from API
  const fetchNews = useCallback(async (category: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/news?category=${category}`);
      const data = await response.json();
      setArticles(data.articles || []);
      setFilteredArticles(data.articles || []);
    } catch (error) {
      console.error("[v0] Error fetching news:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load more articles (pagination)
  const loadMore = useCallback(() => {
    const start = (page - 1) * articlesPerPage;
    const end = start + articlesPerPage;
    const newArticles = filteredArticles.slice(start, end);
    
    if (newArticles.length === 0) {
      setHasMore(false);
      return;
    }
    
    setDisplayedArticles(prev => [...prev, ...newArticles]);
    setPage(prev => prev + 1);
  }, [page, filteredArticles, articlesPerPage]);

  // Intersection Observer for infinite scroll
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );

    const currentTarget = observerTarget.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [hasMore, loading, loadMore]);

  // Initialize displayed articles
  useEffect(() => {
    setDisplayedArticles(filteredArticles.slice(0, articlesPerPage));
    setPage(2);
    setHasMore(filteredArticles.length > articlesPerPage);
  }, [filteredArticles, articlesPerPage]);

  // Handle category change
  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category);
    setPage(1);
    setHasMore(true);
    fetchNews(category);
  };

  // Handle search
  useEffect(() => {
    if (!searchQuery.trim()) {
      setFilteredArticles(articles);
      return;
    }

    const query = searchQuery.toLowerCase();
    const filtered = articles.filter(
      (article) =>
        article.headline.toLowerCase().includes(query) ||
        article.summary.toLowerCase().includes(query) ||
        article.source.toLowerCase().includes(query)
    );
    setFilteredArticles(filtered);
  }, [searchQuery, articles]);

  const handleImageError = (articleId: number) => {
    setImageErrors(prev => new Set(prev).add(articleId));
  };

  if (loading && articles.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-800/50 backdrop-blur-sm">
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:60px_60px]" />
        <div className="relative p-8">
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2 className="h-12 w-12 text-blue-500 animate-spin mb-4" />
            <p className="text-zinc-400">Loading news articles...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-800/50 backdrop-blur-sm">
      <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:60px_60px]" />
      
      <div className="relative">
        {/* Header */}
        <div className="p-6 border-b border-zinc-800/50">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
                <Newspaper className="h-5 w-5 text-blue-500" />
              </div>
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-white">Market News</h2>
                <p className="text-sm text-zinc-400">Comprehensive financial news and updates</p>
              </div>
            </div>

            {/* Article Count */}
            <Badge variant="secondary" className="bg-zinc-800/50 text-zinc-300 border-zinc-700/50">
              {filteredArticles.length} articles
            </Badge>
          </div>

          {/* Search Bar */}
          {enableSearch && (
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <Input
                type="text"
                placeholder="Search news by headline, summary, or source..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-zinc-800/30 border-zinc-700/50 text-white placeholder:text-zinc-500 focus:border-blue-500/50 focus:ring-blue-500/20"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {/* Category Filters */}
          {enableFilters && (
            <Tabs value={selectedCategory} onValueChange={handleCategoryChange}>
              <TabsList className="bg-zinc-800/30 border border-zinc-700/50">
                {DEFAULT_CATEGORIES.map((cat) => (
                  <TabsTrigger
                    key={cat.value}
                    value={cat.value}
                    className="data-[state=active]:bg-blue-500/20 data-[state=active]:text-blue-400"
                  >
                    {cat.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
        </div>

        {/* News Grid */}
        <div className="p-6">
          {displayedArticles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full" />
                <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-800/50 border border-zinc-700/50">
                  <Newspaper className="h-10 w-10 text-blue-500/60" />
                </div>
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">No articles found</h3>
              <p className="text-sm text-zinc-400 max-w-sm">
                {searchQuery ? "Try adjusting your search query" : "Check back later for updates"}
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {displayedArticles.map((article) => {
                  const hasImage = article.image && !imageErrors.has(article.id);
                  
                  return (
                    <a
                      key={article.id}
                      href={article.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group block"
                    >
                      <Card className="relative overflow-hidden bg-zinc-800/30 border-zinc-700/50 backdrop-blur-sm transition-all duration-300 hover:bg-zinc-800/50 hover:border-zinc-600/50 hover:shadow-xl hover:shadow-zinc-900/50 hover:-translate-y-1 h-full">
                        <div className="absolute inset-0 bg-gradient-to-br from-transparent via-zinc-700/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                        
                        {/* Image */}
                        {hasImage ? (
                          <div className="relative h-48 w-full overflow-hidden bg-zinc-800/50">
                            <img
                              src={article.image || "/placeholder.svg"}
                              alt={article.headline}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                              onError={() => handleImageError(article.id)}
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/40 to-transparent" />
                            
                            {/* Source Badge */}
                            <div className="absolute top-3 left-3">
                              <Badge className="bg-zinc-900/80 backdrop-blur-sm border-zinc-700/50 text-zinc-300 hover:bg-zinc-900/90">
                                {article.source}
                              </Badge>
                            </div>

                            {/* Category Badge */}
                            {article.category && article.category !== 'general' && (
                              <div className="absolute top-3 right-3">
                                <Badge variant="outline" className="bg-blue-500/10 backdrop-blur-sm border-blue-500/30 text-blue-400">
                                  {article.category}
                                </Badge>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="relative h-48 w-full bg-gradient-to-br from-zinc-800/50 to-zinc-900/50 flex items-center justify-center border-b border-zinc-700/50">
                            <Newspaper className="h-16 w-16 text-zinc-700" />
                            
                            {/* Source Badge */}
                            <div className="absolute top-3 left-3">
                              <Badge className="bg-zinc-900/80 backdrop-blur-sm border-zinc-700/50 text-zinc-300">
                                {article.source}
                              </Badge>
                            </div>
                          </div>
                        )}

                        {/* Content */}
                        <div className="relative p-4">
                          <h3 className="text-base font-bold text-white leading-tight mb-2 line-clamp-2 group-hover:text-blue-400 transition-colors">
                            {article.headline}
                          </h3>

                          <p className="text-sm text-zinc-400 leading-relaxed mb-3 line-clamp-3">
                            {article.summary}
                          </p>

                          {/* Footer */}
                          <div className="flex items-center justify-between pt-3 border-t border-zinc-700/30">
                            <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                              <Clock className="h-3 w-3" />
                              <span>{formatTimeAgo(article.datetime)}</span>
                            </div>
                            
                            <div className="flex items-center gap-1.5 text-xs text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">
                              <span className="font-medium">Read</span>
                              <ExternalLink className="h-3 w-3" />
                            </div>
                          </div>

                          {/* Related Symbol */}
                          {article.related && (
                            <div className="mt-2">
                              <Badge variant="outline" className="bg-amber-500/10 border-amber-500/30 text-amber-400 text-xs">
                                <TrendingUp className="h-3 w-3 mr-1" />
                                {article.related}
                              </Badge>
                            </div>
                          )}
                        </div>
                      </Card>
                    </a>
                  );
                })}
              </div>

              {/* Infinite Scroll Trigger */}
              {hasMore && (
                <div ref={observerTarget} className="flex items-center justify-center py-8">
                  {loading ? (
                    <div className="flex items-center gap-2 text-zinc-400">
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span className="text-sm">Loading more articles...</span>
                    </div>
                  ) : (
                    <Button
                      onClick={loadMore}
                      variant="outline"
                      className="bg-zinc-800/30 border-zinc-700/50 text-zinc-300 hover:bg-zinc-800/50 hover:text-white hover:border-blue-500/50"
                    >
                      Load more articles
                    </Button>
                  )}
                </div>
              )}

              {!hasMore && displayedArticles.length > 0 && (
                <div className="text-center py-8">
                  <p className="text-sm text-zinc-500">You've reached the end of the news feed</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
