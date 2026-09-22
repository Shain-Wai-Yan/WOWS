"use client";

import { useEffect, useState } from "react";
import SymbolLogo from "@/components/SymbolLogo";

interface Quote { symbol: string; price: number; change: number; changePercent: number; }

const INSTRUMENTS = [
  { request: "^GSPC", response: "^GSPC", label: "S&P 500 Index", shortLabel: "S&P 500", precision: 2, logoSymbol: "^GSPC" },
  { request: "^NDX", response: "^NDX", label: "Nasdaq-100 Index", shortLabel: "Nasdaq 100", precision: 2, logoSymbol: "^NDX" },
  { request: "BTC", response: "BTC-USD", label: "Bitcoin", shortLabel: "Bitcoin", precision: 0, logoSymbol: "BTC-USD" },
  { request: "GC=F", response: "GC=F", label: "Gold Futures", shortLabel: "Gold", precision: 2, logoSymbol: "GC=F" },
] as const;

export default function MarketContext() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      asset: "market",
      symbols: INSTRUMENTS.map(({ request }) => request).join(","),
    });
    fetch(`/api/tradingview/quote?${params}`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : [])
      .then(value => setQuotes(Array.isArray(value) ? value : []))
      .catch((error) => { if (error?.name !== 'AbortError') setQuotes([]); });
    return () => controller.abort();
  }, []);
  return <section className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Market context">
    {INSTRUMENTS.map(instrument => {
      const quote = quotes.find(item => item.symbol === instrument.response);
      return <div key={instrument.response} className="flex min-w-0 items-center gap-2 rounded-lg border border-hairline bg-surface-1 px-2 py-2 shadow-xs sm:gap-2.5 sm:px-3">
        <SymbolLogo symbol={instrument.logoSymbol} size="sm" className="!h-7 !w-7 !rounded-full shadow-xs sm:!h-8 sm:!w-8" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[9px] font-semibold uppercase tracking-wider text-text-muted sm:text-[10px]"><span className="sm:hidden">{instrument.shortLabel}</span><span className="hidden sm:inline">{instrument.label}</span></div>
          {quote ? <div className="mt-1 flex min-w-0 items-baseline justify-between gap-1"><span className="min-w-0 truncate font-mono text-xs font-bold text-text-primary sm:text-sm">{quote.price.toLocaleString(undefined, { minimumFractionDigits: instrument.precision, maximumFractionDigits: instrument.precision })}</span><span className={`shrink-0 text-[9px] font-semibold sm:text-[11px] ${quote.changePercent >= 0 ? "text-emerald-500" : "text-rose-500"}`}>{quote.changePercent >= 0 ? "+" : ""}{quote.changePercent.toFixed(2)}%</span></div> : <div className="mt-1 text-[10px] text-text-muted sm:text-xs">Unavailable</div>}
        </div>
      </div>;
    })}
  </section>;
}
