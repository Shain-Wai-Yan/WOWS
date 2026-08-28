"use client";

import { useState } from "react";
import { ExternalLink, Clock, TrendingUp } from "lucide-react";

interface NewsArticle {
  id: string | number;
  headline: string;
  summary: string;
  source: string;
  url: string;
  datetime: number;
  image: string;
  related?: string;
}

interface StockNewsProps {
  articles: NewsArticle[];
  symbol?: string;
}

function formatTimeAgo(timestamp: number): string {
  const now = Date.now();
  const seconds = Math.floor((now - timestamp * 1000) / 1000);
  
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return new Date(timestamp * 1000).toLocaleDateString();
}

export default function StockNews({ articles, symbol }: StockNewsProps) {
  const [imageErrors, setImageErrors] = useState<Set<string>>(new Set());

  const handleImageError = (articleId: string | number) => {
    setImageErrors(prev => new Set(prev).add(String(articleId)));
  };

  if (!articles || articles.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-line/50 backdrop-blur-sm">
        <div className="grid-texture pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
              <TrendingUp className="h-5 w-5 text-blue-500" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-gray-100">Market News</h2>
              <p className="text-sm text-zinc-400">Latest updates {symbol ? `for ${symbol}` : ''}</p>
            </div>
          </div>
          
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="text-zinc-500 mb-2">No news articles available</div>
            <p className="text-sm text-zinc-500">Check back later for updates</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-line/50 backdrop-blur-sm">
      <div className="grid-texture pointer-events-none absolute inset-0" aria-hidden />
      
      <div className="relative p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-800/50 border border-zinc-700/50">
            <TrendingUp className="h-4 w-4 text-blue-500" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-gray-100">Market News</h2>
            <p className="text-xs text-zinc-400">Latest updates {symbol ? `for ${symbol}` : ''}</p>
          </div>
        </div>

        <div className="space-y-3">
          {articles.map((article) => {
            const hasImage = article.image && !imageErrors.has(String(article.id));
            
            return (
              <a
                key={article.id}
                href={article.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block"
              >
                <div className="relative overflow-hidden rounded-lg bg-zinc-800/30 border border-zinc-700/50 backdrop-blur-sm transition-all duration-200 hover:bg-zinc-800/50 hover:border-zinc-600/50 hover:shadow-elev-1">
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-zinc-700/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                  
                  <div className="relative p-4">
                    <div className="flex gap-4">
                      {/* Article Image */}
                      {hasImage && (
                        <div className="relative h-20 w-28 shrink-0 rounded-lg overflow-hidden bg-zinc-700/30">
                          {/* News images come from arbitrary publisher CDNs;
                              keep this as a native image instead of opening
                              an unbounded next/image remote allowlist. */}
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={article.image || "/placeholder.svg"}
                            alt={article.headline}
                            className="w-full h-full object-cover"
                            onError={() => handleImageError(article.id)}
                          />
                        </div>
                      )}
                      
                      {/* Article Content */}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-gray-100 text-sm leading-tight mb-2 group-hover:text-blue-400 transition-colors line-clamp-2">
                          {article.headline}
                        </h3>
                        
                        <p className="text-xs text-zinc-400 leading-relaxed mb-3 line-clamp-2">
                          {article.summary}
                        </p>
                        
                        <div className="flex items-center gap-3 text-xs text-zinc-500">
                          <span className="font-medium text-zinc-400">{article.source}</span>
                          <span className="text-zinc-500">•</span>
                          <div className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            <span>{formatTimeAgo(article.datetime)}</span>
                          </div>
                          {article.related && (
                            <>
                              <span className="text-zinc-500">•</span>
                              <span className="text-blue-400 font-mono">{article.related}</span>
                            </>
                          )}
                          <div className="ml-auto">
                            <ExternalLink className="h-3 w-3 text-zinc-500 group-hover:text-blue-400 transition-colors" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </a>
            );
          })}
        </div>

        {/* View More Link */}
        <div className="mt-4 text-center">
          <button className="text-sm text-zinc-400 hover:text-blue-400 transition-colors font-medium">
            View all news articles
          </button>
        </div>
      </div>
    </div>
  );
}
