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

  // Pull directly from native exchange market pulse engine (Binance Vision + OKX)
  const { data: res, loading } = usePolledJson<{ s: string; data: CryptoMarketPulseData }>(
    '/api/crypto/market-pulse',
    30_000
  );

  const pulseData = res?.s === 'ok' ? res.data : null;
  const topCoins = pulseData?.topCoins ?? [];
  const movers = pulseData?.movers;

  return (
    <div className="flex flex-col h-full min-h-0 bg-surface-1">
      {/* Tabs Header */}
      <div className="flex items-center gap-1 px-3 pt-2.5 border-b border-hairline bg-surface-1 shrink-0">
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
              className={`relative px-3 py-1.5 text-xs font-semibold transition-colors rounded-t-lg ${
                active ? 'text-gray-100' : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {active && (
                <motion.div
                  layoutId="active-tab-top-crypto"
                  className="absolute inset-0 bg-surface-2 rounded-t-lg z-0 border-b-2 border-primary-500"
                  transition={{ type: 'spring', stiffness: 350, damping: 30 }}
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content Body */}
      <div className="flex-1 overflow-hidden flex flex-col min-h-0">
        {activeTab === 'top10' ? (
          loading && topCoins.length === 0 ? (
            <div className="flex items-center justify-center flex-1 text-gray-400">
              <div className="h-4 w-4 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="overflow-y-auto overscroll-contain p-2.5 sm:p-3 flex-1 space-y-2">
              <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="show"
                className="space-y-2"
              >
                {topCoins.slice(0, 10).map((crypto) => {
                  const hasChange = crypto.change24h !== null && Number.isFinite(crypto.change24h);
                  const isUp = hasChange && crypto.change24h! >= 0;
                  return (
                    <motion.div variants={itemVariants} key={crypto.symbol}>
                      <Link
                        href={`/crypto/${crypto.symbol.toLowerCase()}`}
                        className="block bg-surface-1 hover:bg-surface-2/70 rounded-xl p-2.5 border border-hairline hover:border-hairline-strong transition-all duration-200 group shadow-2xs"
                      >
                        {/* Top row: Rank, Logo, Symbol, Name, 24h Change */}
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[11px] font-mono font-bold text-gray-400 w-4 text-center shrink-0">
                              {crypto.rank}
                            </span>
                            <SymbolLogo
                              symbol={crypto.pair}
                              size="sm"
                              circular
                              logoUrl={crypto.logoUrl}
                            />
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-gray-100 group-hover:text-primary-400 transition-colors leading-tight truncate">
                                {crypto.symbol}
                              </p>
                              <p className="text-[11px] text-gray-400 truncate leading-tight">
                                {crypto.name}
                              </p>
                            </div>
                          </div>

                          <div
                            className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded-md shrink-0 ml-2 ${
                              !hasChange
                                ? 'bg-surface-2 text-gray-400'
                                : isUp
                                  ? 'bg-emerald-500/10 text-emerald-400'
                                  : 'bg-rose-500/10 text-rose-400'
                            }`}
                          >
                            {!hasChange ? '—' : `${isUp ? '+' : ''}${crypto.change24h!.toFixed(2)}%`}
                          </div>
                        </div>

                        {/* Bottom Row: Price, Real Market Cap, Volume */}
                        <div className="grid grid-cols-3 gap-1.5 text-[11px] pt-2 border-t border-hairline font-mono">
                          <div>
                            <p className="text-[10px] text-gray-400 font-sans mb-0.5">Price</p>
                            <p className="text-gray-100 font-semibold truncate">
                              {crypto.priceFormatted ?? '—'}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-gray-400 font-sans mb-0.5">Market Cap</p>
                            <p className="text-gray-200 font-medium truncate">
                              {crypto.marketCapFormatted ?? '—'}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[10px] text-gray-400 font-sans mb-0.5">24h Vol</p>
                            <p className="text-gray-300 font-medium truncate">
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
          <div className="overflow-y-auto overscroll-contain flex-1 p-3 space-y-3">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              {/* Exchange-scoped 24h Volume Card */}
              <div className="bg-surface-2/40 rounded-xl p-3 border border-hairline">
                <p className="text-[11px] text-gray-400 font-medium mb-1">Tracked 24h Volume</p>
                <p className="text-xl sm:text-2xl font-bold font-mono text-gray-100">
                  {pulseData?.global?.trackedSpotVolume24hFormatted ?? '—'}
                </p>
                <div className="text-[11px] text-emerald-400 mt-1.5 flex items-center gap-1.5 font-medium">
                  <span className="live-indicator shrink-0" />
                  <span>
                    BTC 24h:{' '}
                    {pulseData?.global?.btc.change24h === null || pulseData?.global?.btc.change24h === undefined
                      ? '—'
                      : `${pulseData.global.btc.change24h >= 0 ? '+' : ''}${pulseData.global.btc.change24h.toFixed(2)}%`}
                    {' · '}Breadth: {pulseData?.global?.breadth.up ?? '—'} up
                  </span>
                </div>
                <p className="text-[9px] text-gray-500 mt-1">
                  {pulseData?.global?.trackedVenues.length
                    ? `${pulseData.global.trackedVenues.join(' + ')} stablecoin spot`
                    : 'Exchange data unavailable'}
                </p>
              </div>

              {/* Top Gainers Quick Access */}
              <div className="bg-surface-2/40 rounded-xl p-3 border border-hairline">
                <p className="text-[11px] text-gray-400 font-semibold mb-2 uppercase tracking-wider">
                  Top Gainers
                </p>
                <div className="space-y-1.5">
                  {(movers?.gainers?.slice(0, 3) ?? []).map((coin) => (
                    <Link
                      key={coin.pair}
                      href={`/crypto/${coin.base.toLowerCase()}`}
                      className="flex justify-between items-center text-xs p-1.5 rounded-lg hover:bg-surface-3 transition-colors group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <SymbolLogo symbol={coin.pair} size="xs" circular logoUrl={coin.logoUrl} />
                        <span className="text-gray-100 font-bold group-hover:text-primary-400 transition-colors truncate">
                          {coin.base}
                        </span>
                        <span className="text-[10px] text-gray-400 font-mono">
                          {coin.priceFormatted}
                        </span>
                      </div>
                      <span className="text-emerald-400 font-bold font-mono bg-emerald-500/10 px-1.5 py-0.5 rounded text-[11px]">
                        +{coin.change24h.toFixed(2)}%
                      </span>
                    </Link>
                  ))}
                </div>
              </div>

              {/* Top Losers Quick Access */}
              <div className="bg-surface-2/40 rounded-xl p-3 border border-hairline">
                <p className="text-[11px] text-gray-400 font-semibold mb-2 uppercase tracking-wider">
                  Top Losers
                </p>
                <div className="space-y-1.5">
                  {(movers?.losers?.slice(0, 3) ?? []).map((coin) => (
                    <Link
                      key={coin.pair}
                      href={`/crypto/${coin.base.toLowerCase()}`}
                      className="flex justify-between items-center text-xs p-1.5 rounded-lg hover:bg-surface-3 transition-colors group"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <SymbolLogo symbol={coin.pair} size="xs" circular logoUrl={coin.logoUrl} />
                        <span className="text-gray-100 font-bold group-hover:text-primary-400 transition-colors truncate">
                          {coin.base}
                        </span>
                        <span className="text-[10px] text-gray-400 font-mono">
                          {coin.priceFormatted}
                        </span>
                      </div>
                      <span className="text-rose-400 font-bold font-mono bg-rose-500/10 px-1.5 py-0.5 rounded text-[11px]">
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
