"use client";

import React from "react";
import type { TradeStats, DrawdownResult } from "@/lib/paper-trading/engine";
import { fmtUSD, pnlColor } from "@/components/trade/format";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { HelpCircle } from "lucide-react";

// ── FLAT METRIC COMPONENT ──

interface FlatMetricProps {
  label: string;
  value: React.ReactNode;
  secondary?: React.ReactNode;
  hint?: string;
}

function FlatMetric({ label, value, secondary, hint }: FlatMetricProps) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="mb-1 flex items-center gap-1 text-[9px] font-medium leading-tight text-zinc-500 sm:gap-1.5 sm:text-[11px]">
        {label}
        {hint && (
          <Tooltip>
            <TooltipTrigger asChild>
              <HelpCircle className="h-3 w-3 cursor-help text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors" />
            </TooltipTrigger>
            <TooltipContent className="max-w-[240px] text-xs font-normal bg-zinc-800 text-zinc-100 border-zinc-700">{hint}</TooltipContent>
          </Tooltip>
        )}
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 sm:gap-2.5">
        <span className="font-sans text-[13px] font-medium tracking-tight text-foreground sm:text-[17px]">{value}</span>
        {secondary && <span className="font-sans text-[9px] text-zinc-500 sm:text-[13px]">{secondary}</span>}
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
      <div className="mb-3 grid grid-cols-2 gap-x-3 gap-y-4 rounded-xl border border-border/50 bg-surface-1 p-3 shadow-sm sm:mb-6 sm:gap-x-4 sm:gap-y-6 sm:p-5 md:grid-cols-3 lg:grid-cols-5">
        
        {/* Total P&L */}
        <FlatMetric
          label="Total P&L"
          value={<span className={pnlTone}>{totalPnl >= 0 ? `+${fmtUSD(totalPnl)}` : fmtUSD(totalPnl)}</span>}
          secondary={
            unrealizedPnl !== 0 && (
              <span className={pnlTone}>
                {unrealizedPnl >= 0 ? `+${fmtUSD(unrealizedPnl)}` : `${fmtUSD(unrealizedPnl)}`}
              </span>
            )
          }
          hint="Sum of realized profits and losses across all closed trades."
        />

        {/* Max equity drawdown */}
        <FlatMetric
          label="Max equity drawdown"
          value={<span>{fmtUSD(ddVal)}</span>}
          secondary={ddPct > 0 ? `${ddPct.toFixed(2)}%` : "0.00%"}
          hint="The largest drop from a historical equity peak to a trough."
        />

        {/* Total trades */}
        <FlatMetric
          label="Total trades"
          value={<span>{closed}</span>}
          hint="Number of completed round-trip trades."
        />

        {/* Profitable trades */}
        <FlatMetric
          label="Profitable trades"
          value={<span>{winRate.toFixed(2)}%</span>}
          secondary={`${s?.wins ?? 0}/${closed}`}
          hint="Percentage of trades that resulted in a positive net profit."
        />

        {/* Profit factor */}
        <FlatMetric
          label="Profit factor"
          value={
            <span>
              {s?.profitFactor != null ? (s.profitFactor as number).toFixed(3) : s && s.grossProfit > 0 ? "∞" : "0.000"}
            </span>
          }
          hint="Gross profit divided by gross loss. Above 1.0 means your winning trades outsize your losing trades."
        />

      </div>
    </TooltipProvider>
  );
}
