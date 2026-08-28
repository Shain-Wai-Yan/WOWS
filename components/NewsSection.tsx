"use client";

import React from 'react';
import { Newspaper, ExternalLink, Clock } from 'lucide-react';
import { motion, Variants } from 'framer-motion';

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

type NewsSectionProps = {
  articles: NewsArticle[];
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

export default function NewsSection({ articles }: NewsSectionProps) {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!articles || articles.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-line/50 backdrop-blur-sm">
        <div className="grid-texture pointer-events-none absolute inset-0" aria-hidden />
        <div className="relative p-8">
          <div className="flex items-center gap-3 mb-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
              <Newspaper className="h-5 w-5 text-blue-500" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-gray-100">Market News</h2>
          </div>
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-blue-500/20 blur-3xl rounded-full" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-800/50 border border-zinc-700/50">
                <Newspaper className="h-10 w-10 text-blue-500/60" />
              </div>
            </div>
            <h3 className="text-xl font-semibold text-gray-100 mb-2">No news available</h3>
            <p className="text-sm text-zinc-400 max-w-sm">
              Check back later for the latest market news and updates
            </p>
          </div>
        </div>
      </div>
    );
  }

  const container: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const item: Variants = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } }
  };

  return (
    <div className="relative w-full rounded-2xl overflow-hidden bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-line/50">
      <div className="grid-texture pointer-events-none absolute inset-0" aria-hidden />
      <div className="relative p-4 sm:p-6 md:p-8">
        <div className="flex items-center gap-3 mb-5 sm:mb-8">
          <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50 shrink-0">
            <Newspaper className="h-4 w-4 sm:h-5 sm:w-5 text-blue-500" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-100">Market News</h2>
            <p className="text-xs sm:text-sm text-zinc-400">Latest updates from financial markets</p>
          </div>
        </div>

        <motion.div 
          variants={container}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-50px" }}
          className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3"
        >
              {articles.map((article, index) => (
             <motion.a
               variants={item}
               whileHover={{ y: -4, scale: 1.01 }}
               key={`${article.id}-${index}`}
               href={article.url}
               target="_blank"
               rel="noopener noreferrer"
               className="group relative flex flex-col overflow-hidden rounded-xl bg-zinc-800/30 border border-zinc-700/50 backdrop-blur-sm transition-shadow duration-300 hover:bg-zinc-800/50 hover:border-zinc-600/50 hover:shadow-elev-2"
              >
              <div className="absolute inset-0 bg-gradient-to-br from-transparent via-zinc-700/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
              
              {article.image && (
                <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-surface-2">
                  {/* News images come from arbitrary publisher CDNs; using a
                      native image avoids maintaining an unsafe allowlist of
                      every possible source hostname. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={article.image}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      const parent = target.parentElement;
                      if (parent) {
                        parent.innerHTML = '<div class="flex items-center justify-center h-full bg-zinc-800/80"><svg class="h-10 w-10 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg></div>';
                      }
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-900/90 via-zinc-900/20 to-transparent" />
                  
                  <div className="absolute top-2.5 left-2.5">
                    <div className="px-2 py-0.5 rounded-md bg-zinc-900/85 backdrop-blur-sm border border-zinc-700/50">
                      <span className="text-[11px] font-semibold text-zinc-300">{article.source}</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="relative p-4">
                <h3 className="text-base font-bold text-gray-100 leading-tight mb-2 line-clamp-2 group-hover:text-blue-400 transition-colors">
                  {article.headline}
                </h3>

                <p className="text-sm text-zinc-400 leading-relaxed mb-3 line-clamp-2">
                  {article.summary}
                </p>

                <div className="flex items-center justify-between pt-3 border-t border-zinc-700/30">
                  <div className="flex items-center gap-1.5 text-xs text-zinc-500">
                    <Clock className="h-3 w-3" />
                    <span>{mounted ? formatTimeAgo(article.datetime) : '...'}</span>
                  </div>
                  
                  {/* Was `opacity-0 group-hover:opacity-100`, i.e. invisible on
                      any touch device. Dimmed-but-present instead. */}
                  <div className="flex items-center gap-1.5 text-xs text-blue-400 opacity-70 transition-opacity group-hover:opacity-100">
                    <span>Read more</span>
                    <ExternalLink className="h-3 w-3" />
                  </div>
                </div>

                {article.related && (
                  <div className="mt-2">
                    <span className="inline-block px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-xs font-semibold text-accent-ink">
                      {article.related}
                    </span>
                  </div>
                )}
              </div>
            </motion.a>
          ))}
        </motion.div>
      </div>
    </div>
  );
}
