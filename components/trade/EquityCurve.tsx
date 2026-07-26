"use client";

import React, { useMemo, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import type { EquityPoint } from "@/lib/paper-trading/types";
import { fmtUSD } from "@/components/trade/format";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import { chartPalette } from "@/lib/widget-theme";

const RANGES = [
  { key: "1D", ms: 24 * 3600 * 1000 },
  { key: "1W", ms: 7 * 24 * 3600 * 1000 },
  { key: "1M", ms: 30 * 24 * 3600 * 1000 },
  { key: "All", ms: Infinity },
] as const;

export default function EquityCurve({ points, startingCash }: { points: EquityPoint[]; startingCash: number }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("All");
  // recharts writes these onto SVG attributes, so they can't come from CSS.
  // Dark until resolved: it matches the surface the chart renders on first paint.
  const c = chartPalette(useResolvedTheme() ?? "dark");

  const data = useMemo(() => {
    const cutoff = Date.now() - (RANGES.find((r) => r.key === range)?.ms ?? Infinity);
    return points.filter((p) => p.t >= cutoff);
  }, [points, range]);

  const last = points[points.length - 1]?.equity ?? startingCash;
  const up = last >= startingCash;
  const stroke = up ? c.up : c.down;

  return (
    <div className="rounded-2xl border border-hairline bg-surface-1 p-4 shadow-elev-1">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-semibold text-zinc-300">Account Value</h3>
          <p className="text-2xl font-bold text-gray-100 font-mono">{fmtUSD(last)}</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-tint-strong p-1">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${range === r.key ? "bg-surface-3 text-gray-100" : "text-zinc-400 hover:text-gray-100"}`}
            >
              {r.key}
            </button>
          ))}
        </div>
      </div>

      {data.length < 2 ? (
        <div className="h-[240px] flex items-center justify-center text-sm text-zinc-500">
          Make a trade to start your performance curve.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={data} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={stroke} stopOpacity={0.35} />
                <stop offset="100%" stopColor={stroke} stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(t) => new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              tick={{ fill: c.axisText, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={40}
            />
            <YAxis
              domain={["auto", "auto"]}
              tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
              tick={{ fill: c.axisText, fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            <ReferenceLine y={startingCash} stroke={c.refLine} strokeDasharray="4 4" />
            <Tooltip
              contentStyle={{ background: c.tooltipBg, border: `1px solid ${c.tooltipBorder}`, borderRadius: 8, fontSize: 12 }}
              labelStyle={{ color: c.tooltipLabel }}
              itemStyle={{ color: c.tooltipItem }}
              labelFormatter={(t) => new Date(t as number).toLocaleString()}
              formatter={(value) => [fmtUSD(Number(value)), "Equity"]}
            />
            <Area type="monotone" dataKey="equity" stroke={stroke} strokeWidth={2} fill="url(#equityFill)" />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
