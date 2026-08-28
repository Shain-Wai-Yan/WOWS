"use client";

import React, { useMemo } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import type { ValuedPosition } from "@/lib/paper-trading/engine";
import { fmtUSD } from "@/components/trade/format";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import { chartPalette } from "@/lib/widget-theme";
import { PieChart as PieIcon } from "lucide-react";

type AllocationSlice = {
  name: string;
  value: number;
  assetType: ValuedPosition["assetType"] | "cash";
  qty: number;
};

export default function AllocationDonut({
  positions,
  cash,
}: {
  positions: ValuedPosition[];
  cash: number;
}) {
  const c = chartPalette(useResolvedTheme() ?? "dark");
  const COLORS = c.series;
  const CASH_COLOR = c.cash;

  const { data, total, holdingsCount } = useMemo(() => {
    const slices: AllocationSlice[] = positions
      .map((p) => ({
        name: p.symbol,
        value: Math.abs(p.marketValue),
        assetType: p.assetType,
        qty: p.quantity,
      }))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value);

    const activeHoldings = slices.length;
    if (cash > 0) {
      slices.push({ name: "Cash", value: cash, assetType: "cash", qty: 1 });
    }
    const sum = slices.reduce((s, d) => s + d.value, 0);
    return { data: slices, total: sum, holdingsCount: activeHoldings };
  }, [positions, cash]);

  return (
    <div className="flex h-full flex-col justify-between rounded-xl border border-hairline bg-surface-1 p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between border-b border-hairline pb-2.5">
        <div>
          <span className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Portfolio Allocation
          </span>
          <div className="mt-0.5 text-xs text-zinc-400">
            {holdingsCount} {holdingsCount === 1 ? "Position" : "Positions"} · {cash > 0 ? "Cash Settled" : "Fully Invested"}
          </div>
        </div>
        <span className="font-mono text-sm font-bold text-gray-200">
          {fmtUSD(total)}
        </span>
      </div>

      {total <= 0 || data.length === 0 ? (
        <div className="flex h-[200px] flex-col items-center justify-center rounded-lg border border-dashed border-hairline bg-surface-2/40 px-4 text-center">
          <PieIcon className="mb-2 h-6 w-6 text-zinc-500" />
          <p className="text-xs text-zinc-400">No active positions to allocate.</p>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <div className="h-[170px] w-[170px] shrink-0 relative flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={50}
                  outerRadius={75}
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

          <div className="flex-1 w-full space-y-1.5 min-w-0 max-h-[170px] overflow-y-auto pr-1">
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
                    <span className="text-zinc-400">{fmtUSD(d.value)}</span>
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
