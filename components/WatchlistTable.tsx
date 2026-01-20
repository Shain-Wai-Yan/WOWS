"use client";

import React from "react";
import Link from "next/link";
import { TrendingUp, TrendingDown, Star, X } from "lucide-react";
import WatchlistButton from "@/components/WatchlistButton";
import type { StockWithData } from "@/types/watchlist.types";
import Image from "next/image";

type WatchlistTableProps = {
  watchlist: StockWithData[];
};

function WatchlistTable({ watchlist }: WatchlistTableProps) {
  if (!watchlist || watchlist.length === 0) {
    return (
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-800/50 backdrop-blur-sm">
        <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:60px_60px]" />
        <div className="relative p-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
              <Star className="h-5 w-5 text-amber-500" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">Watchlist</h2>
          </div>
          <p className="text-sm text-zinc-400 mb-8">Track your favorite stocks in real-time</p>
          
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-amber-500/20 blur-3xl rounded-full" />
              <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-800/50 border border-zinc-700/50">
                <Star className="h-10 w-10 text-amber-500/60" />
              </div>
            </div>
            <h3 className="text-xl font-semibold text-white mb-2">No stocks in your watchlist</h3>
            <p className="text-sm text-zinc-400 max-w-sm">
              Start tracking stocks by clicking the star icon on any stock page
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-zinc-900 via-zinc-900 to-zinc-800 border border-zinc-800/50 backdrop-blur-sm">
      <div className="absolute inset-0 bg-grid-white/[0.02] bg-[size:60px_60px]" />
      
      <div className="relative p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-800/50 border border-zinc-700/50">
              <Star className="h-4 w-4 text-amber-500" />
            </div>
            <div>
              <h2 className="text-xl font-bold tracking-tight text-white">Watchlist</h2>
              <p className="text-xs text-zinc-400">
                {watchlist.length} {watchlist.length === 1 ? 'stock' : 'stocks'} tracked
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {watchlist.map((stock) => {
            const isPositive = stock.changePercent && stock.changePercent > 0;
            const isNegative = stock.changePercent && stock.changePercent < 0;
            
            return (
              <div
                key={stock.symbol}
                className="group relative"
              >
                <Link
                  href={`/stocks/${stock.symbol}`}
                  className="block"
                >
                  <div className="relative overflow-hidden rounded-lg bg-zinc-800/30 border border-zinc-700/50 backdrop-blur-sm transition-all duration-200 hover:bg-zinc-800/50 hover:border-zinc-600/50 hover:shadow-lg hover:shadow-zinc-900/50">
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-zinc-700/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    
                    <div className="relative p-3.5">
                      <div className="flex items-center justify-between">
                        {/* Left: Logo + Symbol & Company */}
                        <div className="flex items-center gap-3 min-w-0 flex-shrink-0" style={{ width: '200px' }}>
                          {/* Company Logo */}
                          <div className="relative h-10 w-10 shrink-0 rounded-lg overflow-hidden bg-white flex items-center justify-center">
                            <img
                              src={`https://logo.clearbit.com/${stock.symbol.toLowerCase()}.com`}
                              alt={stock.symbol}
                              className="w-full h-full object-contain p-1"
                              onError={(e) => {
                                const target = e.target as HTMLImageElement;
                                target.style.display = 'none';
                                const parent = target.parentElement;
                                if (parent && !parent.querySelector('.fallback-text')) {
                                  const fallback = document.createElement('div');
                                  fallback.className = 'fallback-text text-zinc-900 font-bold text-sm';
                                  fallback.textContent = stock.symbol.substring(0, 2);
                                  parent.appendChild(fallback);
                                }
                              }}
                            />
                          </div>
                          
                          {/* Symbol & Company */}
                          <div className="min-w-0">
                            <div className="font-bold text-white text-base tracking-tight group-hover:text-amber-500 transition-colors">
                              {stock.symbol}
                            </div>
                            <div className="text-xs text-zinc-500 truncate">{stock.symbol}</div>
                          </div>
                        </div>

                        {/* Center: Price + Change Badge */}
                        <div className="flex items-center gap-3 flex-1 justify-center">
                          {/* Price */}
                          <div className="text-lg font-bold text-white font-mono">
                            {stock.priceFormatted}
                          </div>

                          {/* Change Badge */}
                          <div
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold text-xs ${
                              isPositive
                                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                                : isNegative
                                ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                                : "bg-zinc-700/30 text-zinc-400 border border-zinc-600/30"
                            }`}
                          >
                            {isPositive && <TrendingUp className="h-3 w-3" />}
                            {isNegative && <TrendingDown className="h-3 w-3" />}
                            <span className="font-mono">{stock.changeFormatted}</span>
                          </div>
                        </div>

                        {/* Right: Market Cap */}
                        <div className="text-right pr-12 flex-shrink-0" style={{ width: '150px' }}>
                          <div className="text-xs text-zinc-500 mb-0.5">Market Cap</div>
                          <div className="text-sm font-mono font-semibold text-zinc-300">
                            {stock.marketCap}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
                
                {/* Remove Button - Positioned absolutely on hover */}
                <div 
                  className="absolute right-2 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none group-hover:pointer-events-auto z-10"
                  onClick={(e) => e.preventDefault()}
                >
                  <WatchlistButton
                    symbol={stock.symbol}
                    company={stock.company}
                    isInWatchlist={true}
                    showIcon={true}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default WatchlistTable;
