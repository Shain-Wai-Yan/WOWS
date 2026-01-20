"use client";

import React from "react";
import Link from "next/link";
import { TrendingUp, TrendingDown, Star, Trash2 } from "lucide-react";
import WatchlistButton from "@/components/WatchlistButton";
import type { StockWithData } from "@/types/watchlist.types";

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
      
      <div className="relative p-8">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800/50 border border-zinc-700/50">
              <Star className="h-5 w-5 text-amber-500" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-white">Watchlist</h2>
              <p className="text-sm text-zinc-400">
                {watchlist.length} {watchlist.length === 1 ? 'stock' : 'stocks'} tracked
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {watchlist.map((stock, index) => {
            const isPositive = stock.changePercent && stock.changePercent > 0;
            const isNegative = stock.changePercent && stock.changePercent < 0;
            
            return (
              <Link
                key={stock.symbol}
                href={`/stocks/${stock.symbol}`}
                className="group block"
              >
                <div className="relative overflow-hidden rounded-xl bg-zinc-800/30 border border-zinc-700/50 backdrop-blur-sm transition-all duration-300 hover:bg-zinc-800/50 hover:border-zinc-600/50 hover:shadow-xl hover:shadow-zinc-900/50 hover:-translate-y-0.5">
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-zinc-700/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                  
                  <div className="relative p-6">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                      {/* Symbol & Company */}
                      <div className="md:col-span-4 flex items-center gap-4">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-700/30 border border-zinc-600/30 text-white font-bold text-sm shrink-0">
                          {stock.symbol.substring(0, 2)}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white text-lg tracking-tight group-hover:text-amber-500 transition-colors">
                            {stock.symbol}
                          </div>
                          <div className="text-sm text-zinc-400 truncate">{stock.company}</div>
                        </div>
                      </div>

                      {/* Price */}
                      <div className="md:col-span-2 text-left md:text-right">
                        <div className="text-2xl font-bold text-white font-mono">
                          {stock.priceFormatted}
                        </div>
                      </div>

                      {/* Change */}
                      <div className="md:col-span-2 text-left md:text-right">
                        <div
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold text-sm ${
                            isPositive
                              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                              : isNegative
                              ? "bg-rose-500/10 text-rose-400 border border-rose-500/20"
                              : "bg-zinc-700/30 text-zinc-400 border border-zinc-600/30"
                          }`}
                        >
                          {isPositive && <TrendingUp className="h-4 w-4" />}
                          {isNegative && <TrendingDown className="h-4 w-4" />}
                          <span className="font-mono">{stock.changeFormatted}</span>
                        </div>
                      </div>

                      {/* Market Cap */}
                      <div className="md:col-span-3 text-left md:text-right">
                        <div className="text-xs text-zinc-500 uppercase tracking-wider mb-1">Market Cap</div>
                        <div className="text-sm font-mono font-semibold text-zinc-300">
                          {stock.marketCap}
                        </div>
                      </div>

                      {/* Action */}
                      <div className="md:col-span-1 text-right">
                        <div onClick={(e) => e.preventDefault()}>
                          <WatchlistButton
                            symbol={stock.symbol}
                            company={stock.company}
                            isInWatchlist={true}
                            showTrashIcon={true}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default WatchlistTable;
