"use client";

import React from "react";
import type { TradeStats, DrawdownResult } from "@/lib/paper-trading/engine";
import { fmtUSD, pnlColor } from "@/components/trade/format";

/**
 * The scorecard under the equity curve.
 *
 * Twelve cells, not six, and the second row is the point of this component.
 * Total P&L and win rate say how it ended; on their own they are the two most
 * misleading numbers in trading — you can win four trades in five and still
 * lose money, and a total return says nothing about what it cost to earn. The
 * second row is what a trader would actually ask: how deep did it go against
 * me, do my winners outweigh my losers, and what is one trade worth on average.
 *
 * Twelve divides by 2, 3 and 6, so it fills exactly two rows at every
 * breakpoint the grid uses.
 */
function Cell({ label, value, tone, hint }: { label: string; value: string; tone?: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-line bg-zinc-900/40 p-3" title={hint}>
      <div className="text-xs text-zinc-500 mb-1">{label}</div>
      <div className={`text-base font-bold font-mono ${tone ?? "text-gray-100"}`}>{value}</div>
    </div>
  );
}

export default function PerformanceStats({
  stats,
  unrealizedPnl,
  drawdown,
}: {
  stats: TradeStats | null;
  unrealizedPnl: number;
  drawdown?: DrawdownResult | null;
}) {
  const s = stats;
  const closed = s ? s.wins + s.losses : 0;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
      {/* Net of commission, not gross. Every fill costs $1, and on an account
          doing small trades that is the difference between a strategy that
          looks profitable and one that is. Gross is in the tooltip. */}
      <Cell
        label="Realized P&L"
        value={fmtUSD(s?.netRealizedTotal ?? 0)}
        tone={pnlColor(s?.netRealizedTotal)}
        hint={
          s
            ? `Locked in by closing positions, after ${fmtUSD(s.totalCommission)} of commission. Before costs: ${fmtUSD(s.realizedTotal)}.`
            : "Profit/loss you've locked in by closing positions, after costs."
        }
      />
      <Cell label="Unrealized P&L" value={fmtUSD(unrealizedPnl)} tone={pnlColor(unrealizedPnl)} hint="Paper profit/loss on positions you still hold." />
      <Cell label="Win Rate" value={closed > 0 ? `${s!.winRate.toFixed(0)}%` : "—"} hint="Share of closed trades that were profitable. On its own this says very little — a high win rate with small wins and large losses still loses money." />
      <Cell label="Trades" value={String(s?.tradeCount ?? 0)} hint="Total fills executed, including the ones that opened a position." />
      {/* `!= null`, not a falsy check. These are null only when nothing has been
          closed; a truthiness test also swallowed the case where every trade
          lost, which used to report 0 and render as "—" — hiding the one number
          that account most needs to see. */}
      <Cell
        label="Best Trade"
        value={s?.bestTrade != null ? fmtUSD(s.bestTrade) : "—"}
        tone={pnlColor(s?.bestTrade ?? 0)}
        hint="Largest single realized gain. If every trade has lost, this is the least bad one."
      />
      <Cell
        label="Worst Trade"
        value={s?.worstTrade != null ? fmtUSD(s.worstTrade) : "—"}
        tone="text-rose-400"
        hint="Largest single realized loss."
      />

      {/* ── Second row: the numbers that say whether it is working ── */}
      <Cell
        label="Max Drawdown"
        value={drawdown && drawdown.maxDrawdownPercent > 0 ? `−${drawdown.maxDrawdownPercent.toFixed(1)}%` : "—"}
        tone={drawdown && drawdown.maxDrawdownPercent > 0 ? "text-rose-400" : undefined}
        hint={
          drawdown && drawdown.maxDrawdownPercent > 0
            ? `Deepest peak-to-trough fall in account value: ${fmtUSD(drawdown.peakEquity)} down to ${fmtUSD(drawdown.troughEquity)}. Currently ${drawdown.currentDrawdownPercent.toFixed(1)}% below the peak.`
            : "Deepest peak-to-trough fall in account value."
        }
      />
      <Cell
        label="Profit Factor"
        // null means nothing has lost yet, which is ∞ rather than "no data" —
        // but only once something has actually been won.
        value={s?.profitFactor != null ? s.profitFactor.toFixed(2) : s && s.grossProfit > 0 ? "∞" : "—"}
        tone={s?.profitFactor != null && s.profitFactor >= 1 ? "text-emerald-400" : s?.profitFactor != null ? "text-rose-400" : undefined}
        hint="Gross profit divided by gross loss. Above 1.0 means your winners outweigh your losers; below 1.0 means they do not, whatever the win rate says."
      />
      <Cell
        label="Avg Win"
        value={s && s.wins > 0 ? fmtUSD(s.avgWin) : "—"}
        tone={s && s.wins > 0 ? "text-emerald-400" : undefined}
        hint="Average size of a winning trade."
      />
      <Cell
        label="Avg Loss"
        // Negated for display so the sign matches the colour and reads against
        // Avg Win. Stored as a positive magnitude.
        value={s && s.losses > 0 ? fmtUSD(-s.avgLoss) : "—"}
        tone={s && s.losses > 0 ? "text-rose-400" : undefined}
        hint="Average size of a losing trade. Compare with Avg Win — this is the pair that decides whether a win rate means anything."
      />
      <Cell
        label="Expectancy"
        value={closed > 0 ? fmtUSD(s!.expectancy) : "—"}
        tone={closed > 0 ? pnlColor(s!.expectancy) : undefined}
        hint="What one closed trade is worth on average. Negative means the strategy loses money every time it is repeated."
      />
      <Cell
        label="Commission"
        value={fmtUSD(-(s?.totalCommission ?? 0))}
        tone={s && s.totalCommission > 0 ? "text-rose-400" : undefined}
        hint="Total commission paid across every fill. Already deducted from Realized P&L."
      />
    </div>
  );
}
