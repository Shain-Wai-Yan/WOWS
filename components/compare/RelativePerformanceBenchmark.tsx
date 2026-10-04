'use client';

import React, { useState } from 'react';
import { TrendingUp, Activity } from 'lucide-react';
import TradingViewWidget from '@/components/TradingViewWidget';
import { isCryptoAsset, getCryptoBase } from '@/lib/instruments/crypto-symbol';

interface RelativePerformanceBenchmarkProps {
  symbols: string[];
}

export function toTradingViewSymbol(raw: string): string {
  if (!raw) return raw;
  const s = raw.trim().toUpperCase();
  if (s.includes(':')) return s;

  // Crypto assets need a valid exchange prefix on TradingView
  if (isCryptoAsset(s)) {
    const base = getCryptoBase(s) || s;
    return `BINANCE:${base}USDT`;
  }

  // Commodities & Indices mapping
  if (s === 'GC=F' || s === 'GOLD') return 'TVC:GOLD';
  if (s === 'CL=F' || s === 'USOIL') return 'TVC:USOIL';
  if (s === '^VIX' || s === 'VIX') return 'TVC:VIX';
  if (s === '^GSPC' || s === 'SPX') return 'SP:SPX';
  if (s === '^DJI' || s === 'DJI') return 'TVC:DJI';
  if (s === '^IXIC' || s === 'IXIC') return 'TVC:IXIC';

  return s;
}

export default function RelativePerformanceBenchmark({ symbols }: RelativePerformanceBenchmarkProps) {
  const [selectedSymbol, setSelectedSymbol] = useState<string>(symbols[0] || 'AAPL');

  // Ensure selectedSymbol is valid within active symbols
  const activeSymbol = symbols.includes(selectedSymbol) ? selectedSymbol : (symbols[0] || 'AAPL');

  // Reorder so that the active selected symbol is first in the TradingView list
  const orderedSymbols = [
    activeSymbol,
    ...symbols.filter((s) => s !== activeSymbol),
  ];

  const tvConfigSymbols = orderedSymbols.map((s) => [
    s,
    `${toTradingViewSymbol(s)}|12M`,
  ]);

  return (
    <div className="neu-card rounded-2xl sm:rounded-3xl p-3.5 sm:p-6 border border-[var(--neu-rim)]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3.5 sm:mb-5">
        <div>
          <div className="flex items-center gap-2 sm:gap-2.5">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl neu-btn flex items-center justify-center text-amber-500 shrink-0">
              <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </div>
            <h2 className="text-sm sm:text-lg font-bold text-[var(--neu-text-primary)]">
              Relative Performance Benchmark
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--neu-text-secondary)] leading-relaxed">
            Normalized percentage baseline (% scale) across trailing 12 months for multi-asset benchmarking.
          </p>
        </div>

        {/* Tactile interactive ticker selector */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1 max-w-full -mx-0.5 px-0.5"
          role="tablist"
          aria-label="Select comparison benchmark ticker"
        >
          {symbols.map((s) => {
            const isActive = s === activeSymbol;
            return (
              <button
                key={s}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSelectedSymbol(s)}
                className={`px-3 py-1.5 min-h-[36px] text-xs font-mono font-semibold rounded-xl transition-all duration-150 flex items-center gap-1.5 shrink-0 cursor-pointer touch-manipulation ${
                  isActive
                    ? 'neu-btn text-amber-500 border border-amber-500/40 shadow-inner bg-amber-500/10'
                    : 'neu-btn text-[var(--neu-text-secondary)] hover:text-[var(--neu-text-primary)]'
                }`}
              >
                {isActive && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                )}
                <span>{s}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Debossed monitor bezel */}
      <div className="neu-well rounded-xl sm:rounded-2xl p-1 sm:p-2 border border-[var(--neu-rim-dark)]">
        <div className="h-[360px] xs:h-[400px] sm:h-[460px] lg:h-[520px] rounded-lg sm:rounded-xl overflow-hidden">
          <TradingViewWidget
            key={`${activeSymbol}-${symbols.join(',')}`}
            scriptUrl="https://s3.tradingview.com/external-embedding/embed-widget-symbol-overview.js"
            config={{
              symbols: tvConfigSymbols,
              chartOnly: false,
              width: '100%',
              height: '100%',
              locale: 'en',
              colorTheme: 'dark',
              isTransparent: true,
              autosize: true,
              showVolume: false,
              showMA: false,
              fontSize: '10',
              lineWidth: 2,
              percentage: true,
            }}
            className="h-full w-full"
            hideAttribution
            fallbackLabel="Relative performance"
          />
        </div>
      </div>
    </div>
  );
}
