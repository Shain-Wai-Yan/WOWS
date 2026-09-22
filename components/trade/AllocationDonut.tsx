"use client";

import React, { useMemo, useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import type { ValuedPosition } from "@/lib/paper-trading/engine";
import { fmtUSD } from "@/components/trade/format";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import { chartPalette } from "@/lib/widget-theme";
import { PieChart as PieIcon } from "lucide-react";
import type { PortfolioAnalytics } from "@/lib/analytics/types";

type AllocationSlice = {
  name: string;
  value: number;
  assetType: string;
  qty: number;
};

export default function AllocationDonut({
  positions,
  cash,
  analytics,
  compact = false,
}: {
  positions: ValuedPosition[];
  cash: number;
  analytics?: PortfolioAnalytics | null;
  compact?: boolean;
}) {
  const [view, setView] = useState<'symbol' | 'industry' | 'asset'>('symbol');
  const c = chartPalette(useResolvedTheme() ?? "dark");
  const COLORS = c.series;
  const CASH_COLOR = c.cash;

  const { data, total, holdingsCount } = useMemo(() => {
    const grouped = new Map<string, AllocationSlice>();
    for (const position of positions) {
      const industry = analytics?.positions?.[position.symbol]?.fundamentals?.industry || 'Unknown';
      const name = view === 'symbol' ? position.symbol : view === 'industry' ? industry : position.assetType === 'crypto' ? 'Crypto' : 'Stocks';
      const current = grouped.get(name);
      const value = Math.abs(position.marketValue);
      grouped.set(name, { name, value: (current?.value ?? 0) + value, assetType: position.assetType, qty: (current?.qty ?? 0) + position.quantity });
    }
    const slices = [...grouped.values()].filter((slice) => slice.value > 0).sort((a, b) => b.value - a.value);

    const activeHoldings = slices.length;
    if (cash > 0) {
      slices.push({ name: "Cash", value: cash, assetType: "cash", qty: 1 });
    }
    const sum = slices.reduce((s, d) => s + d.value, 0);
    return { data: slices, total: sum, holdingsCount: activeHoldings };
  }, [positions, cash, analytics, view]);
  const longExposure = positions.reduce((sum, position) => sum + Math.max(0, position.marketValue), 0);
  const shortExposure = positions.reduce((sum, position) => sum + Math.max(0, -position.marketValue), 0);

  return (
    <div className={`flex h-full flex-col justify-between rounded-xl border border-hairline bg-surface-1 shadow-sm ${compact ? "p-3" : "p-4"}`}>
      <div className={`mb-3 border-b border-hairline pb-2.5 ${compact ? "space-y-1.5" : "flex items-center justify-between"}`}>
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">Portfolio Allocation</span>
          <div className="mt-0.5 text-xs text-zinc-400">
            {holdingsCount} {holdingsCount === 1 ? "Position" : "Positions"} · {cash > 0 ? "Cash Settled" : "Fully Invested"}
          </div>
        </div>
        <div className={compact ? "text-left" : "text-right"}><span className="font-mono text-sm font-bold text-gray-200">{fmtUSD(total)}</span><p className="text-[9px] text-zinc-500">Long {fmtUSD(longExposure)} · Short {fmtUSD(shortExposure)}{cash < 0 ? ` · Borrowed ${fmtUSD(Math.abs(cash))}` : ''}</p></div>
      </div>

      <div className="mb-2 flex rounded-md border border-hairline bg-surface-2 p-0.5">
        {(['symbol', 'industry', 'asset'] as const).map((mode) => <button key={mode} type="button" onClick={() => setView(mode)} className={`flex-1 rounded px-1.5 py-1 text-[10px] font-semibold capitalize ${view === mode ? 'bg-surface-1 text-gray-100' : 'text-zinc-500'}`}>{mode === 'asset' ? 'Asset class' : mode}</button>)}
      </div>

      {total <= 0 || data.length === 0 ? (
        <div className="flex h-[200px] flex-col items-center justify-center rounded-lg border border-dashed border-hairline bg-surface-2/40 px-4 text-center">
          <PieIcon className="mb-2 h-6 w-6 text-zinc-500" />
          <p className="text-xs text-zinc-400">No active positions to allocate.</p>
        </div>
      ) : (
        <div className={`flex items-center gap-3 ${compact ? "flex-row" : "flex-col sm:flex-row"}`}>
          <div className={`${compact ? "h-[126px] w-[126px]" : "h-[170px] w-[170px]"} relative flex shrink-0 items-center justify-center`}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={compact ? 37 : 50}
                  outerRadius={compact ? 56 : 75}
                  paddingAngle={2}
                  stroke="none"
                >
                  {data.map((d, i) => (
                    <Cell
                      key={d.name}
                      fill={d.name === "Cash" ? CASH_COLOR : COLORS[i % COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: c.tooltipBg,
                    border: `1px solid ${c.tooltipBorder}`,
                    borderRadius: 8,
                    fontSize: 12,
                    fontFamily: "var(--font-geist-mono), monospace",
                  }}
                  itemStyle={{ color: c.tooltipItem }}
                  labelStyle={{ color: c.tooltipItem }}
                  formatter={(value, name) => {
                    const v = Number(value);
                    return [`${fmtUSD(v)} (${((v / total) * 100).toFixed(1)}%)`, name];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            {/* Center label */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <span className="text-[10px] text-zinc-400 font-medium uppercase">Assets</span>
              <span className="text-xs font-bold font-mono text-gray-200">{data.length}</span>
            </div>
          </div>

          <div className={`min-w-0 flex-1 space-y-1.5 overflow-y-auto pr-1 ${compact ? "max-h-[126px]" : "max-h-[170px] w-full"}`}>
            {data.map((d, i) => {
              const pct = total > 0 ? (d.value / total) * 100 : 0;
              const color = d.name === "Cash" ? CASH_COLOR : COLORS[i % COLORS.length];
              return (
                <div
                  key={d.name}
                  className="flex items-center justify-between gap-2 rounded px-2 py-1 hover:bg-surface-2 transition-colors text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ background: color }}
                    />
                    <span className="font-semibold text-zinc-200 truncate">
                      {d.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]">
                    {!compact && <span className="text-zinc-400">{fmtUSD(d.value)}</span>}
                    <span className="font-semibold text-gray-200 w-10 text-right">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
