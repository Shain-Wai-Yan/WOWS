"use client";

import { CardContent } from "@/components/ui/card"
import { CardTitle } from "@/components/ui/card"
import { CardHeader } from "@/components/ui/card"
import { Card } from "@/components/ui/card"
import React, { useState, useEffect } from 'react';
import { Newspaper, ExternalLink, Clock, Loader2 } from 'lucide-react';
import { getNews } from "@/lib/actions/finnhub.actions";

type NewsArticle = {
  id: number;
  category: string;
  datetime: number;
  headline: string;
  image: string;
  related: string;
  source: string;
  summary: string;
  url: string;
};

function formatTimeAgo(timestamp: number): string {
  const now = Date.now() / 1000;
  const diff = now - timestamp;
  
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(timestamp * 1000).toLocaleDateString();
}

export default function NewsSection() {
  const [articles, setArticles] = useState<NewsArticle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchNews = async () => {
      try {
        setLoading(true);
        const news = await getNews();
        setArticles(news as NewsArticle[]);
      } catch (error) {
        console.error('[v0] Failed to fetch news:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchNews();
  }, []);

  if (loading) {
    return (
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-800/50 backdrop-blur-sm">
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:60px_60px]" />
        <div className="relative p-8">
          <div className="flex items-center gap-3 mb-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
              <Newspaper className="h-5 w-5 text-blue-500" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">Market News</h2>
          </div>
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Loader2 className="h-10 w-10 text-blue-500 animate-spin mb-4" />
            <p className="text-sm text-zinc-400">Loading latest market news...</p>
          </div>
        </div>
      </div>
    );
  }
  if (!articles || articles.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-800/50 backdrop-blur-sm">
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:60px_60px]" />
        <div className="relative p-8">
          <div className="flex items-center gap-3 mb-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
              <Newspaper className="h-5 w-5 text-blue-500" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">Market News</h2>
          </div>
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-800/50 border border-zinc-700/50">
                <Newspaper className="h-10 w-10 text-blue-500/60" />
              </div>
            </div>
            <h3 className="text-xl font-semibold text-white mb-2">No news available</h3>
            <p className="text-sm text-zinc-400 max-w-sm">
              Check back later for the latest market news and updates
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-3 mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
            <Newspaper className="h-5 w-5 text-blue-500" />
          </div>
          <div>
            <CardTitle className="text-2xl font-bold tracking-tight text-white">Market News</CardTitle>
            <p className="text-sm text-zinc-400">Latest updates from financial markets</p>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <a
              key={article.id}
              href={article.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative overflow-hidden rounded-xl bg-zinc-800/30 border border-zinc-700/50 backdrop-blur-sm transition-all duration-300 hover:bg-zinc-800/50 hover:border-zinc-600/50 hover:shadow-xl hover:shadow-zinc-900/50 hover:-translate-y-1"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-transparent via-zinc-700/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              
              {/* Image */}
              {article.image && (
                <div className="relative h-40 w-full overflow-hidden bg-zinc-800/50">
                  <img
                    src={article.image || "/placeholder.svg"}
                    alt={article.headline}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      const parent = target.parentElement;
                      if (parent) {
                        parent.innerHTML = '<div class="flex items-center justify-center h-full"><div class="text-zinc-600"><svg class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg></div></div>';
                      }
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/40 to-transparent" />
                  
                  {/* Source badge */}
                  <div className="absolute top-3 left-3">
                    <div className="px-2.5 py-1 rounded-md bg-zinc-900/80 backdrop-blur-sm border border-zinc-700/50">
                      <span className="text-xs font-semibold text-zinc-300">{article.source}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Content */}
              <div className="relative p-4">
                {/* Headline */}
                <h3 className="text-base font-bold text-white leading-tight mb-2 line-clamp-2 group-hover:text-blue-400 transition-colors">
                  {article.headline}
                </h3>

                {/* Summary */}
                <p className="text-sm text-zinc-400 leading-relaxed mb-3 line-clamp-2">
                  {article.summary}
                </p>

                {/* Footer */}
                <div className="flex items-center justify-between pt-3 border-t border-zinc-700/30">
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <Clock className="h-3 w-3" />
                    <span>{formatTimeAgo(article.datetime)}</span>
                  </div>
                  
                  <div className="flex items-center gap-1.5 text-xs text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity">
                    <span>Read more</span>
                    <ExternalLink className="h-3 w-3" />
                  </div>
                </div>

                {/* Related Symbol */}
                {article.related && (
                  <div className="mt-2">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-amber-400">
                      {article.related}
                    </span>
                  </div>
                )}
              </div>
            </a>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
