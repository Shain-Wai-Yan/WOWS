"use client";

import React from "react";
import type { TradeStats } from "@/lib/paper-trading/engine";
import { fmtUSD, pnlColor } from "@/components/trade/format";

function Cell({ label, value, tone, hint }: { label: string; value: string; tone?: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-zinc-900/40 p-3" title={hint}>
      <div className="text-xs text-zinc-500 mb-1">{label}</div>
      <div className={`text-base font-bold font-mono ${tone ?? "text-gray-100"}`}>{value}</div>
    </div>
  );
}

export default function PerformanceStats({ stats, unrealizedPnl }: { stats: TradeStats | null; unrealizedPnl: number }) {
  const s = stats;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      <Cell label="Realized P&L" value={fmtUSD(s?.realizedTotal ?? 0)} tone={pnlColor(s?.realizedTotal)} hint="Profit/loss you've locked in by closing positions." />
      <Cell label="Unrealized P&L" value={fmtUSD(unrealizedPnl)} tone={pnlColor(unrealizedPnl)} hint="Paper profit/loss on positions you still hold." />
      <Cell label="Win Rate" value={s && s.wins + s.losses > 0 ? `${s.winRate.toFixed(0)}%` : "—"} hint="Share of closed trades that were profitable." />
      <Cell label="Trades" value={String(s?.tradeCount ?? 0)} hint="Total fills executed." />
      {/* `!= null`, not a falsy check. These are null only when nothing has been
          closed; a truthiness test also swallowed the case where every trade
          lost, which used to report 0 and render as "—" — hiding the one number
          that account most needs to see. */}
      <Cell
        label="Best Trade"
        value={s?.bestTrade != null ? fmtUSD(s.bestTrade) : "—"}
        tone={pnlColor(s?.bestTrade ?? 0)}
      />
      <Cell
        label="Worst Trade"
        value={s?.worstTrade != null ? fmtUSD(s.worstTrade) : "—"}
        tone="text-rose-400"
      />
    </div>
  );
}
