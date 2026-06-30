"use client";

import React, { useMemo } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import type { ValuedPosition } from "@/lib/paper-trading/engine";
import { fmtUSD } from "@/components/trade/format";

const COLORS = ["#f59e0b", "#3b82f6", "#10b981", "#a855f7", "#ec4899", "#06b6d4", "#ef4444", "#84cc16", "#eab308"];
const CASH_COLOR = "#52525b";

export default function AllocationDonut({ positions, cash }: { positions: ValuedPosition[]; cash: number }) {
  const data = useMemo(() => {
    const slices = positions
      .map((p) => ({ name: p.symbol, value: Math.abs(p.marketValue) }))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value);
    if (cash > 0) slices.push({ name: "Cash", value: cash });
    return slices;
  }, [positions, cash]);

  const total = data.reduce((s, d) => s + d.value, 0);

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
      <h3 className="text-sm font-semibold text-zinc-300 mb-3">Allocation</h3>
      {total <= 0 ? (
        <div className="h-[240px] flex items-center justify-center text-sm text-zinc-500">No holdings yet.</div>
      ) : (
        <div className="flex items-center gap-4">
          <ResponsiveContainer width="55%" height={220}>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} stroke="none">
                {data.map((d, i) => (
                  <Cell key={d.name} fill={d.name === "Cash" ? CASH_COLOR : COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: "#18181b", border: "1px solid #3f3f46", borderRadius: 8, fontSize: 12 }}
                itemStyle={{ color: "#e4e4e7" }}
                labelStyle={{ color: "#e4e4e7" }}
                formatter={(value, name) => {
                  const v = Number(value);
                  return [`${fmtUSD(v)} (${((v / total) * 100).toFixed(1)}%)`, name];
                }}
              />
            </PieChart>
          </ResponsiveContainer>
          <ul className="flex-1 space-y-1.5 text-sm min-w-0">
            {data.slice(0, 7).map((d, i) => (
              <li key={d.name} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: d.name === "Cash" ? CASH_COLOR : COLORS[i % COLORS.length] }} />
                  <span className="text-zinc-300 truncate">{d.name}</span>
                </span>
                <span className="text-zinc-500 font-mono shrink-0">{((d.value / total) * 100).toFixed(1)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
