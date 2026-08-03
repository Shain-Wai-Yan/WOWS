'use client';

import { useState, useMemo } from 'react';
import { usePolledJson } from '@/hooks/usePolledJson';
import { motion, Variants } from 'framer-motion';
import SymbolLogo from '@/components/SymbolLogo';

/**
 * Logos come from the shared `SymbolLogo` rather than a URL built here.
 *
 * This component used to render `cryptologos.cc/logos/<name>-<sym>-logo.png`,
 * built from a hand-maintained symbol→name map in the quote route. Any coin
 * missing from that map, or whose slug didn't match, fell through to initials —
 * which is what most of this panel was showing. `SymbolLogo` derives its URLs
 * from the ticker itself and chains two providers before giving up.
 */

interface CryptoData {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  price_change_percentage_24h: number;
  total_volume: number;
}

// Shape returned by /api/tradingview/quote
interface QuoteResult {
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  volume?: number;
}

const TOP_CRYPTO_SYMBOLS = 'BTC,ETH,SOL,BNB,XRP,ADA,DOGE,TRX,LINK,AVAX';

const TopCryptoOverview = () => {
  const [activeTab, setActiveTab] = useState('top10');

  // Each symbol costs one upstream request, so this is ten per poll. The hook
  // pauses entirely while the tab is hidden and aborts in flight on unmount.
  const { data: quotes, loading } = usePolledJson<QuoteResult[]>(
    `/api/tradingview/quote?symbols=${TOP_CRYPTO_SYMBOLS}`,
    60_000,
  );

  const cryptos: CryptoData[] = useMemo(() => {
    if (!Array.isArray(quotes)) return [];
    return quotes.map((item: QuoteResult) => ({
      id: item.symbol,
      symbol: item.symbol.replace('-USD', '').toLowerCase(),
      name: item.name,
      current_price: item.price,
      price_change_percentage_24h: item.changePercent,
      total_volume: item.volume || 0,
    }));
  }, [quotes]);

  const formatNumber = (num: number) => {
    if (num >= 1e12) return `$${(num / 1e12).toFixed(2)}T`;
    if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
    if (num >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
    return `$${num.toFixed(2)}`;
  };

  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.05 }
    }
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, x: -20 },
    show: { opacity: 1, x: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Tabs */}
      <div className="flex gap-1 px-3 pt-3 border-b border-hairline bg-surface-1 shrink-0">
        {(['top10', 'stats'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`relative px-3 py-2 text-xs sm:text-sm font-medium transition-colors rounded-t-lg ${
              activeTab === tab ? 'text-gray-100' : 'text-gray-400 hover:text-gray-100'
            }`}
          >
            {activeTab === tab && (
              <motion.div
                layoutId="active-tab-crypto"
                className="absolute inset-0 bg-zinc-800/50 rounded-t-lg z-0 border-b-2 border-blue-500"
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              />
            )}
            <span className="relative z-10">{tab === 'top10' ? 'Top 10' : 'Analytics'}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden flex flex-col min-h-0">
        {activeTab === 'top10' ? (
          loading ? (
            <div className="flex items-center justify-center flex-1 text-gray-400">
              <div className="h-4 w-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="overflow-y-auto hide-scroll p-3 sm:p-4 flex-1">
              <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="show"
                className="space-y-2"
              >
                {cryptos.map((crypto, index) => (
                  <motion.div
                    variants={itemVariants}
                    key={crypto.id}
                    className="bg-surface-1 rounded-xl p-3 hover:bg-surface-2 transition-colors border border-hairline group"
                  >
                    {/* Top row: rank + coin + badge */}
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold text-gray-500 w-4 shrink-0">{index + 1}</span>
                        <SymbolLogo symbol={crypto.id} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-gray-100 group-hover:text-blue-400 transition-colors leading-tight">
                            {crypto.symbol.toUpperCase()}
                          </p>
                          <p className="text-xs text-gray-500 truncate">{crypto.name}</p>
                        </div>
                      </div>
                      <div className={`text-xs font-bold px-2 py-0.5 rounded-md shrink-0 ml-2 ${
                        crypto.price_change_percentage_24h >= 0
                          ? 'bg-green-500/10 text-green-400'
                          : 'bg-red-500/10 text-red-400'
                      }`}>
                        {crypto.price_change_percentage_24h >= 0 ? '+' : ''}
                        {crypto.price_change_percentage_24h.toFixed(2)}%
                      </div>
                    </div>
                    {/* Bottom row: price + 24h volume.
                        This showed market cap, which read "$0.00" on every row
                        for as long as it has existed: the quote route is a
                        per-symbol chart lookup and Yahoo's chart metadata does
                        not carry a market cap, so the field was always
                        undefined and `|| 0` turned that into a number. Volume
                        is on the same response and is real. */}
                    <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-hairline">
                      <div>
                        <p className="text-gray-500 mb-0.5">Price</p>
                        <p className="text-gray-100 font-medium">
                          ${crypto.current_price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 })}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-gray-500 mb-0.5">24h Volume</p>
                        <p className="text-gray-100 font-medium">{formatNumber(crypto.total_volume)}</p>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </motion.div>
            </div>
          )
        ) : (
          <div className="overflow-y-auto flex-1 p-4 hide-scroll">
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              {/* Two tiles used to sit above this one: "Total Top 10 Market
                  Cap" and "Avg Circulating Supply". Neither had a data source —
                  market cap is absent from the quote response and circulating
                  supply was hardcoded to 0 — so both rendered a permanent zero.
                  A zero on a finance dashboard is not a placeholder, it is a
                  wrong number, so they are gone rather than faked. */}
              <div className="bg-surface-1 rounded-lg p-4 border border-hairline glass-panel">
                <p className="text-xs text-gray-400 mb-1 font-medium">Total 24h Volume</p>
                <p className="text-2xl font-bold text-gray-100 glow-text">
                  {formatNumber(cryptos.reduce((sum, c) => sum + (c.total_volume || 0), 0))}
                </p>
                <p className="text-xs text-green-400 mt-2 flex items-center gap-1">
                  <span className="live-indicator inline-block mr-1"></span>
                  Avg Change: {(cryptos.reduce((sum, c) => sum + c.price_change_percentage_24h, 0) / cryptos.length).toFixed(2)}%
                </p>
              </div>

              <div className="bg-surface-1 rounded-lg p-4 border border-hairline glass-panel">
                <p className="text-xs text-gray-400 mb-3 font-medium">Top Gainers</p>
                <div className="space-y-2">
                  {[...cryptos]
                    .sort((a, b) => b.price_change_percentage_24h - a.price_change_percentage_24h)
                    .slice(0, 3)
                    .map((crypto) => (
                      <div key={crypto.id} className="flex justify-between items-center text-xs">
                        <div className="flex items-center gap-2">
                           <SymbolLogo symbol={crypto.id} size="xs" />
                           <span className="text-gray-100 font-bold">{crypto.symbol.toUpperCase()}</span>
                        </div>
                        <span className="text-green-400 font-bold bg-green-500/10 px-2 py-0.5 rounded">+{crypto.price_change_percentage_24h.toFixed(2)}%</span>
                      </div>
                    ))}
                </div>
              </div>

              <div className="bg-surface-1 rounded-lg p-4 border border-hairline glass-panel">
                <p className="text-xs text-gray-400 mb-3 font-medium">Top Losers</p>
                <div className="space-y-2">
                  {[...cryptos]
                    .sort((a, b) => a.price_change_percentage_24h - b.price_change_percentage_24h)
                    .slice(0, 3)
                    .map((crypto) => (
                      <div key={crypto.id} className="flex justify-between items-center text-xs">
                        <div className="flex items-center gap-2">
                           <SymbolLogo symbol={crypto.id} size="xs" />
                           <span className="text-gray-100 font-bold">{crypto.symbol.toUpperCase()}</span>
                        </div>
                        <span className="text-red-400 font-bold bg-red-500/10 px-2 py-0.5 rounded">{crypto.price_change_percentage_24h.toFixed(2)}%</span>
                      </div>
                  ))}
              </div>
            </div>
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TopCryptoOverview;
