"use client";

import React from "react";
import type { TradeStats, DrawdownResult } from "@/lib/paper-trading/engine";
import { fmtUSD, pnlColor } from "@/components/trade/format";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { HelpCircle } from "lucide-react";

// ── TACTILE METRIC COMPONENT ──

interface FlatMetricProps {
  label: string;
  value: React.ReactNode;
  secondary?: React.ReactNode;
  hint?: string;
}

function FlatMetric({ label, value, secondary, hint }: FlatMetricProps) {
  return (
    <div className="flex min-w-0 flex-col justify-between rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)]/40 p-2.5 sm:p-3 transition-all hover:border-[var(--neu-rim)]">
      <div className="mb-1.5 flex items-center justify-between text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-text-muted">
        <span className="truncate">{label}</span>
        {hint && (
          <Tooltip>
            <TooltipTrigger asChild>
              <HelpCircle className="h-3 w-3 shrink-0 cursor-help text-text-muted hover:text-text-primary transition-colors" />
            </TooltipTrigger>
            <TooltipContent className="max-w-[240px] text-xs font-normal bg-surface-1 text-text-primary border border-line-soft shadow-xl p-2.5 rounded-xl">
              {hint}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 sm:gap-2">
        <div className="font-mono text-sm sm:text-base font-bold tracking-tight text-text-primary">
          {value}
        </div>
        {secondary && <div className="font-mono text-[10px] sm:text-[11px] text-text-secondary">{secondary}</div>}
      </div>
    </div>
  );
}

// ── MAIN COMPONENT ──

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
  const winRate = s?.winRate ?? 0;
  
  const totalPnl = s?.netRealizedTotal ?? 0;
  const pnlTone = pnlColor(totalPnl);

  const ddPct = drawdown?.maxDrawdownPercent ?? 0;
  const ddVal = drawdown ? (drawdown.peakEquity * (ddPct / 100)) : 0;

  return (
    <TooltipProvider delayDuration={150}>
      <div className="mb-3 rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-2.5 sm:p-3.5 shadow-sm neu-card">
        <div className="grid grid-cols-2 gap-2 sm:gap-2.5 md:grid-cols-3 lg:grid-cols-5">
          {/* Total Realized P&L */}
          <FlatMetric
            label="Realized P&L"
            value={<span className={pnlTone}>{totalPnl >= 0 ? `+${fmtUSD(totalPnl)}` : fmtUSD(totalPnl)}</span>}
            secondary={
              unrealizedPnl !== 0 ? (
                <span className={`text-[10px] font-semibold ${pnlColor(unrealizedPnl)}`}>
                  {unrealizedPnl >= 0 ? `+${fmtUSD(unrealizedPnl)}` : fmtUSD(unrealizedPnl)} open
                </span>
              ) : undefined
            }
            hint="Sum of realized profits and losses across all closed trades."
          />

          {/* Max equity drawdown */}
          <FlatMetric
            label="Max Drawdown"
            value={<span className="text-rose-500">{fmtUSD(ddVal)}</span>}
            secondary={<span className="text-rose-400 font-semibold">{ddPct > 0 ? `-${ddPct.toFixed(2)}%` : "0.00%"}</span>}
            hint="The largest drop from a historical equity peak to a trough."
          />

          {/* Total trades */}
          <FlatMetric
            label="Trades Closed"
            value={<span>{closed}</span>}
            secondary={
              closed > 0 ? (
                <span className="text-text-muted text-[10px]">
                  {s?.wins ?? 0}W / {s?.losses ?? 0}L
                </span>
              ) : undefined
            }
            hint="Number of completed round-trip trades."
          />

          {/* Profitable trades */}
          <FlatMetric
            label="Win Rate"
            value={
              <span className={winRate >= 50 ? "text-emerald-500" : "text-text-primary"}>
                {winRate.toFixed(1)}%
              </span>
            }
            secondary={
              closed > 0 ? (
                <span className="text-text-muted text-[10px]">
                  {s?.wins ?? 0} of {closed}
                </span>
              ) : undefined
            }
            hint="Percentage of trades that resulted in a positive net profit."
          />

          {/* Profit factor */}
          <FlatMetric
            label="Profit Factor"
            value={
              <span className={(s?.profitFactor ?? 0) >= 1.5 ? "text-emerald-500" : (s?.profitFactor ?? 0) >= 1 ? "text-amber-500" : "text-text-primary"}>
                {s?.profitFactor != null ? (s.profitFactor as number).toFixed(2) : s && s.grossProfit > 0 ? "∞" : "0.00"}
              </span>
            }
            secondary={
              <span className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
                {(s?.profitFactor ?? 0) >= 1 ? "Positive" : "Developing"}
              </span>
            }
            hint="Gross profit divided by gross loss. Above 1.0 means your winning trades outsize your losing trades."
          />
        </div>
      </div>
    </TooltipProvider>
  );
}
