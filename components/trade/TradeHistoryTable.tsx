"use client";

import React from "react";
import SymbolIcon from "@/components/trade/SymbolIcon";
import { fmtUSD, fmtQty, pnlColor } from "@/components/trade/format";
import type { TradeDTO } from "@/lib/paper-trading/types";

export default function TradeHistoryTable({ trades }: { trades: TradeDTO[] }) {
  return (
    <div className="border border-border/50 rounded-lg overflow-hidden bg-background">
      <div className="overflow-auto max-h-[500px] custom-scrollbar">
        <table className="w-full text-left text-[12px] whitespace-nowrap">
          <thead className="sticky top-0 bg-surface-2/95 backdrop-blur z-10 text-zinc-500 border-b border-border/50">
            <tr>
              <th className="font-normal py-2.5 px-4 font-medium">Trade #</th>
              <th className="font-normal py-2.5 px-4 font-medium">Symbol</th>
              <th className="font-normal py-2.5 px-4 font-medium">Type</th>
              <th className="font-normal py-2.5 px-4 font-medium">Signal</th>
              <th className="font-normal py-2.5 px-4 font-medium text-right">Date/Time</th>
              <th className="font-normal py-2.5 px-4 font-medium text-right">Price</th>
              <th className="font-normal py-2.5 px-4 font-medium text-right">Contracts</th>
              <th className="font-normal py-2.5 px-4 font-medium text-right">Profit</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/30">
            {trades.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-zinc-500">No trade history available.</td>
              </tr>
            ) : (
              trades.map((t, idx) => (
                <tr key={t.id} className="hover:bg-muted/50 transition-colors">
                  <td className="py-2.5 px-4 font-medium text-zinc-500">{trades.length - idx}</td>
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2">
                      <SymbolIcon symbol={t.symbol} />
                      <span className="font-bold text-foreground">{t.symbol}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4 text-zinc-500">Entry</td>
                  <td className="py-2.5 px-4">
                    <span className={`text-[10px] uppercase tracking-wider font-bold ${t.side === 'buy' ? 'text-emerald-500' : 'text-rose-500'}`}>{t.side === 'buy' ? 'Long' : 'Short'}</span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-medium text-zinc-500">
                    {new Date(t.executedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </td>
                  <td className="py-2.5 px-4 text-right font-medium text-zinc-600 dark:text-zinc-400">
                    {t.priceNative.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px]">{t.currency}</span>
                  </td>
                  <td className="py-2.5 px-4 text-right font-medium text-zinc-600 dark:text-zinc-400">
                    {fmtQty(t.quantity)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-medium">
                    <span className={pnlColor(t.realizedPnl)}>
                      {t.realizedPnl ? (t.realizedPnl >= 0 ? `+${fmtUSD(t.realizedPnl)}` : fmtUSD(t.realizedPnl)) : "—"}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
