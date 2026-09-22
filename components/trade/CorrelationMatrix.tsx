"use client";

import { useState } from "react";
import type { PortfolioAnalytics } from "@/lib/analytics/types";

export default function CorrelationMatrix({ analytics }: { analytics?: PortfolioAnalytics | null }) {
  const [lookback, setLookback] = useState<90 | 252>(90);
  const result = analytics?.correlations?.[lookback];
  if (!result || result.symbols.length < 2) return null;
  const cell = (a: string, b: string) => result.cells.find((item) => item.symbolA === a && item.symbolB === b);
  const concentrated = result.cells.filter((item) => item.symbolA < item.symbolB && item.value != null && item.value >= 0.8);
  return (
    <div className="rounded-xl border border-hairline bg-surface-1 p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Holdings correlation</h3>
          <p className="mt-1 text-[11px] text-zinc-500">Matched close-to-close return intervals</p>
        </div>
        <select value={lookback} onChange={(event) => setLookback(Number(event.target.value) as 90 | 252)} className="rounded border border-hairline bg-surface-2 px-2 py-1 text-xs">
          <option value={90}>90 days</option>
          <option value={252}>252 days</option>
        </select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-center font-mono text-[10px]">
          <thead><tr><th className="p-1" />{result.symbols.map((symbol) => <th key={symbol} className="p-1 text-zinc-400">{symbol}</th>)}</tr></thead>
          <tbody>{result.symbols.map((a) => (
            <tr key={a}><th className="p-1 text-left text-zinc-400">{a}</th>{result.symbols.map((b) => {
              const item = cell(a, b);
              const value = item?.value;
              const intensity = value == null ? 0 : Math.min(0.7, Math.abs(value) * 0.65);
              const background = value == null ? 'transparent' : value >= 0 ? `rgba(16,185,129,${intensity})` : `rgba(244,63,94,${intensity})`;
              return <td key={b} title={item ? `${item.observations} matched observations` : undefined} className="min-w-12 border border-hairline p-1.5" style={{ background }}>{value == null ? '—' : value.toFixed(2)}</td>;
            })}</tr>
          ))}</tbody>
        </table>
      </div>
      {concentrated.length > 0 && <p className="mt-3 rounded border border-amber-500/20 bg-amber-500/5 p-2 text-[11px] text-amber-300">Concentration warning: {concentrated.map((pair) => `${pair.symbolA}/${pair.symbolB} ${pair.value!.toFixed(2)}`).join(', ')}.</p>}
    </div>
  );
}
