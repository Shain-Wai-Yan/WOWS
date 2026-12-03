'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion, Variants } from 'framer-motion';
import SymbolLogo from '@/components/SymbolLogo';
import { usePolledJson } from '@/hooks/usePolledJson';
import type { CryptoMarketPulseData } from '@/lib/market-engine/crypto-market-pulse';

const containerVariants: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: { staggerChildren: 0.04 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, x: -16 },
  show: {
    opacity: 1,
    x: 0,
    transition: { type: 'spring', stiffness: 320, damping: 26 },
  },
};

export default function TopCryptoOverview() {
  const [activeTab, setActiveTab] = useState<'top10' | 'analytics'>('top10');

  // Pull from the five-venue server-side Market Pulse aggregator.
  const { data: res, loading } = usePolledJson<{ s: string; data: CryptoMarketPulseData }>(
    '/api/crypto/market-pulse',
    30_000
  );

  const pulseData = res?.s === 'ok' ? res.data : null;
  const topCoins = pulseData?.topCoins ?? [];
  const movers = pulseData?.movers;

  return (
    <div className="flex flex-col h-full min-h-0 bg-transparent">
      {/* Tabs Header */}
      <div className="flex items-center justify-between gap-1 p-2 border-b border-[var(--neu-rim-dark)]/50 bg-transparent shrink-0">
        <div className="flex items-center rounded-xl neu-inset-sm p-1 text-xs gap-1 w-full sm:w-auto">
          {(
            [
              { id: 'top10', label: 'Top 10' },
              { id: 'analytics', label: 'Analytics' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 sm:flex-initial px-3 py-1 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                  active
                    ? 'neu-convex text-text-primary shadow-xs font-bold'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="text-[10px] font-mono text-text-muted neu-inset-sm px-2 py-0.5 rounded-lg hidden sm:inline-block">
          5 visible · scroll for 10
        </span>
      </div>

      {/* Content Body */}
      <div className="flex-1 overflow-hidden flex flex-col min-h-0">
        {activeTab === 'top10' ? (
          loading && topCoins.length === 0 ? (
            <div className="flex items-center justify-center flex-1 text-text-muted h-[360px]">
              <div className="h-4 w-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="overflow-y-auto overscroll-contain p-2 flex-1 space-y-1.5 custom-scrollbar h-[464px] max-h-[464px]">
              <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="show"
                className="space-y-1.5"
              >
                {topCoins.slice(0, 10).map((crypto) => {
                  const hasChange = crypto.change24h !== null && Number.isFinite(crypto.change24h);
                  const isUp = hasChange && crypto.change24h! >= 0;
                  return (
                    <motion.div variants={itemVariants} key={crypto.symbol}>
                      <Link
                        href={`/crypto/${crypto.symbol.toLowerCase()}`}
                        prefetch={false}
                        className="block bg-white dark:bg-[var(--neu-surface)] neu-card-interactive rounded-xl px-2.5 py-1.5 transition-all duration-200 group border border-line-soft dark:border-[var(--neu-rim-dark)]/40 shadow-xs"
                      >
                        {/* Top row: Rank, Logo, Symbol, Name, 24h Change */}
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] font-mono font-bold text-text-muted w-4 text-center shrink-0">
                              {crypto.rank}
                            </span>
                            <SymbolLogo
                              symbol={crypto.pair}
                              size="sm"
                              logoUrl={crypto.logoUrl}
                            />
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-text-primary group-hover:text-amber-500 dark:group-hover:text-amber-400 transition-colors leading-tight truncate">
                                {crypto.symbol}
                              </p>
                              <p className="text-[10px] text-text-muted truncate leading-tight">
                                {crypto.name}
                              </p>
                            </div>
                          </div>

                          <div
                            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-lg shrink-0 ml-2 ${
                              !hasChange
                                ? 'bg-surface-2 text-text-muted'
                                : isUp
                                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                            }`}
                          >
                            {!hasChange ? '—' : `${isUp ? '+' : ''}${crypto.change24h!.toFixed(2)}%`}
                          </div>
                        </div>

                        {/* Bottom Row: Price, Real Market Cap, Volume */}
                        <div className="grid grid-cols-3 gap-1.5 text-[11px] pt-1 border-t border-line-soft dark:border-[var(--neu-rim-dark)]/40 font-mono">
                          <div>
                            <p className="text-[9px] text-text-muted font-sans mb-0.5">Price</p>
                            <p className="text-text-primary font-semibold truncate text-[11px]">
                              {crypto.priceFormatted ?? '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[9px] text-text-muted font-sans mb-0.5">Market Cap</p>
                            <p className="text-text-secondary font-medium truncate text-[11px]">
                              {crypto.marketCapFormatted ?? '—'}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[9px] text-text-muted font-sans mb-0.5">24h Vol</p>
                            <p className="text-text-secondary font-medium truncate text-[11px]">
                              {crypto.volumeFormatted ?? '—'}
                            </p>
                          </div>
                        </div>
                      </Link>
                    </motion.div>
                  );
                })}
              </motion.div>
            </div>
          )
        ) : (
          <div className="overflow-y-auto overscroll-contain flex-1 p-3 space-y-3 custom-scrollbar h-[464px] max-h-[464px]">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              {/* Exchange-scoped 24h Volume Card */}
              <div className="bg-white dark:bg-[var(--neu-surface)] rounded-xl p-3 border border-zinc-200/60 dark:border-[var(--neu-rim-dark)]/40 shadow-xs">
                <p className="text-[11px] text-text-muted font-medium mb-1">Tracked 24h Volume</p>
                <p className="text-xl sm:text-2xl font-bold font-mono text-text-primary">
                  {pulseData?.global?.trackedSpotVolume24hFormatted ?? '—'}
                </p>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1.5 flex items-center gap-1.5 font-medium">
                  <span className="live-indicator shrink-0" />
                  <span>
                    BTC 24h:{' '}
                    {pulseData?.global?.btc.change24h === null || pulseData?.global?.btc.change24h === undefined
                      ? '—'
                      : `${pulseData.global.btc.change24h >= 0 ? '+' : ''}${pulseData.global.btc.change24h.toFixed(2)}%`}
                    {' · '}Breadth: {pulseData?.global?.breadth.up ?? '—'} up
                  </span>
                </div>
                <p className="text-[9px] text-text-muted mt-1">
                  {pulseData?.global?.trackedVenues.length
                    ? `${pulseData.global.trackedVenues.join(' + ')} stablecoin spot`
                    : 'Exchange data unavailable'}
                </p>
              </div>

              {/* Top Gainers Quick Access */}
              <div className="bg-white dark:bg-[var(--neu-surface)] rounded-xl p-3 border border-line-soft dark:border-[var(--neu-rim-dark)]/40 shadow-xs">
                <p className="text-[11px] text-text-muted font-semibold mb-2 uppercase tracking-wider">
                  Top Gainers
                </p>
                <div className="space-y-1.5">
                  {(movers?.gainers?.slice(0, 3) ?? []).map((coin) => (
                    <Link
                      key={coin.pair}
                      href={`/crypto/${coin.base.toLowerCase()}`}
                      prefetch={false}
                      className="flex justify-between items-center text-xs p-1.5 rounded-lg hover:bg-surface-2 transition-colors group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <SymbolLogo symbol={coin.pair} size="xs" logoUrl={coin.logoUrl} />
                        <span className="text-text-primary font-bold group-hover:text-primary-500 transition-colors truncate">
                          {coin.base}
                        </span>
                        <span className="text-[10px] text-text-muted font-mono">
                          {coin.priceFormatted}
                        </span>
                      </div>
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold font-mono bg-emerald-500/10 px-1.5 py-0.5 rounded text-[11px]">
                        +{coin.change24h.toFixed(2)}%
                      </span>
                    </Link>
                  ))}
                </div>
              </div>

              {/* Top Losers Quick Access */}
              <div className="bg-white dark:bg-[var(--neu-surface)] rounded-xl p-3 border border-line-soft dark:border-[var(--neu-rim-dark)]/40 shadow-xs">
                <p className="text-[11px] text-text-muted font-semibold mb-2 uppercase tracking-wider">
                  Top Losers
                </p>
                <div className="space-y-1.5">
                  {(movers?.losers?.slice(0, 3) ?? []).map((coin) => (
                    <Link
                      key={coin.pair}
                      href={`/crypto/${coin.base.toLowerCase()}`}
                      prefetch={false}
                      className="flex justify-between items-center text-xs p-1.5 rounded-lg hover:bg-surface-2 transition-colors group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <SymbolLogo symbol={coin.pair} size="xs" logoUrl={coin.logoUrl} />
                        <span className="text-text-primary font-bold group-hover:text-primary-500 transition-colors truncate">
                          {coin.base}
                        </span>
                        <span className="text-[10px] text-text-muted font-mono">
                          {coin.priceFormatted}
                        </span>
                      </div>
                      <span className="text-rose-600 dark:text-rose-400 font-bold font-mono bg-rose-500/10 px-1.5 py-0.5 rounded text-[11px]">
                        {coin.change24h.toFixed(2)}%
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
}
