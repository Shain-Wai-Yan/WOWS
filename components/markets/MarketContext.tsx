"use client";

import { useEffect, useState } from "react";
import SymbolLogo from "@/components/SymbolLogo";

interface Quote {
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
}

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
      .then((response) => (response.ok ? response.json() : []))
      .then((value) => setQuotes(Array.isArray(value) ? value : []))
      .catch((error) => {
        if (error?.name !== "AbortError") setQuotes([]);
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4" aria-label="Market context">
      {INSTRUMENTS.map((instrument) => {
        const quote = quotes.find((item) => item.symbol === instrument.response);
        return (
          <div
            key={instrument.response}
            className="neu-card-sm flex min-w-0 items-center gap-2.5 rounded-xl sm:rounded-2xl border border-[var(--neu-rim)] p-2.5 sm:p-3 shadow-sm hover:translate-y-[-1px] transition-all duration-200"
          >
            <div className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--neu-rim)] bg-gradient-to-br from-[var(--neu-surface-raised)] to-[var(--neu-surface)] p-1 shadow-xs">
              <SymbolLogo symbol={instrument.logoSymbol} size="sm" circular className="!h-6 !w-6 sm:!h-7 sm:!w-7" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[9px] font-bold uppercase tracking-wider text-text-muted sm:text-[10px]">
                <span className="sm:hidden">{instrument.shortLabel}</span>
                <span className="hidden sm:inline">{instrument.label}</span>
              </div>
              {quote ? (
                <div className="mt-1 flex min-w-0 items-baseline justify-between gap-1.5">
                  <span className="min-w-0 truncate font-mono text-xs font-bold text-text-primary sm:text-sm">
                    {quote.price.toLocaleString(undefined, {
                      minimumFractionDigits: instrument.precision,
                      maximumFractionDigits: instrument.precision,
                    })}
                  </span>
                  <span
                    className={`shrink-0 rounded-md neu-inset-sm px-1.5 py-0.5 font-mono text-[9px] font-bold sm:text-[10px] border border-[var(--neu-rim-dark)] ${
                      quote.changePercent >= 0
                        ? "text-emerald-500 dark:text-emerald-400 bg-emerald-500/10"
                        : "text-rose-500 dark:text-rose-400 bg-rose-500/10"
                    }`}
                  >
                    {quote.changePercent >= 0 ? "+" : ""}
                    {quote.changePercent.toFixed(2)}%
                  </span>
                </div>
              ) : (
                <div className="mt-1 text-[10px] text-text-muted sm:text-xs">Unavailable</div>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}
