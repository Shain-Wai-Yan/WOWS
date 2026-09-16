"use client";

import React, { useState } from "react";
import Link from "next/link";
import { fmtUSD, fmtPct, fmtQty, pnlColor } from "@/components/trade/format";
import SymbolIcon from "@/components/trade/SymbolIcon";
import type { PortfolioSnapshot } from "@/lib/paper-trading/types";
import { ExternalLink } from "lucide-react";

interface TraderDeploymentsAndCombatLogProps {
  snapshot: PortfolioSnapshot;
  traderName?: string;
  traderId?: string;
}

function formatTradeDateShort(dateInput: string | Date): string {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return "—";
  const day = d.toLocaleDateString("en-US", { day: "numeric", timeZone: "UTC" });
  const month = d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" });
  return `${day} ${month}`;
}



export default function TraderDeploymentsAndCombatLog({
  snapshot,
}: TraderDeploymentsAndCombatLogProps) {
  const [activeTab, setActiveTab] = useState<"holdings" | "analysis">(
    "holdings"
  );
  const [activeHoldingsSubtab, setActiveHoldingsSubtab] = useState<
    "position" | "price" | "performance"
  >("position");

  const positions = snapshot.valuation?.positions ?? [];
  const trades = snapshot.recentTrades ?? [];

  return (
    <div className="rounded-3xl border border-hairline/80 bg-surface-1/75 backdrop-blur-xl p-4 sm:p-5 shadow-xs h-full flex flex-col">
      {/* ── Top Bar: Segmented Tab Switcher ── */}
      <div className="border-b border-hairline/70 pb-3.5 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        {/* Apple-style Segmented Tab Bar */}
        <div className="inline-flex items-center rounded-xl bg-surface-2/70 p-0.5 border border-hairline/70 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab("holdings")}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "holdings"
                ? "bg-surface-1 text-foreground shadow-xs font-semibold"
                : "text-zinc-500 hover:text-foreground"
            }`}
          >
            Active Holdings {positions.length > 0 && `(${positions.length})`}
          </button>
          
          <button
            type="button"
            onClick={() => setActiveTab("analysis")}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "analysis"
                ? "bg-surface-1 text-foreground shadow-xs font-semibold"
                : "text-zinc-500 hover:text-foreground"
            }`}
          >
            Analysis & Flows
          </button>
        </div>
      </div>

      {/* ── TAB 2: ANALYSIS ── */}
      {activeTab === "analysis" && (
        <>
          {trades.length === 0 ? (
            <div className="py-14 text-center text-zinc-400 dark:text-zinc-500 rounded-2xl bg-surface-2/30 border border-hairline/60 text-xs">
              No transactions recorded to analyze for this desk yet.
            </div>
          ) : (
            <div className="rounded-2xl border border-hairline/70 overflow-hidden bg-surface-1/40">
              <div className="overflow-auto max-h-[480px] custom-scrollbar">
                <table className="w-full text-left text-[12px] whitespace-nowrap">
                  <thead className="sticky top-0 bg-surface-2/90 backdrop-blur-md z-10 text-zinc-500 border-b border-hairline/70">
                    <tr>
                      <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase">Symbol</th>
                      <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">Date</th>
                      <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">Execution</th>
                      <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline/50 font-mono">
                    {trades.map((t) => (
                      <tr key={t.id} className="hover:bg-surface-2/40 transition-colors">
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-2">
                            <SymbolIcon symbol={t.symbol} />
                            <span className="font-bold font-sans text-foreground">{t.symbol}</span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                                t.side === "buy" ? "bg-emerald-500/10 text-emerald-500" : "bg-rose-500/10 text-rose-500"
                              }`}
                            >
                              {t.side === "buy" ? "BUY" : "SELL"}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right text-zinc-500">
                          {formatTradeDateShort(t.executedAt)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-foreground">
                          {fmtQty(t.quantity)} @{" "}
                          {t.priceNative.toLocaleString(undefined, {
                            maximumFractionDigits: 2,
                          })}{" "}
                          <span className="text-[10px] text-zinc-400">{t.currency}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-bold">
                          <span className={pnlColor(t.realizedPnl)}>
                            {t.realizedPnl
                              ? t.realizedPnl >= 0
                                ? `+${fmtUSD(t.realizedPnl)}`
                                : fmtUSD(t.realizedPnl)
                              : "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── TAB 3: HOLDINGS ── */}
      {activeTab === "holdings" && (
        <div>
          {/* Subtabs */}
          <div className="flex items-center gap-2 mb-3 text-xs font-medium">
            {(["position", "price", "performance"] as const).map((subtab) => (
              <button
                key={subtab}
                type="button"
                onClick={() => setActiveHoldingsSubtab(subtab)}
                className={`px-2.5 py-1 rounded-lg font-mono text-[11px] capitalize transition-all cursor-pointer ${
                  activeHoldingsSubtab === subtab
                    ? "bg-surface-2 text-foreground font-bold border border-hairline shadow-xs"
                    : "text-zinc-500 hover:text-foreground"
                }`}
              >
                {subtab}
              </button>
            ))}
          </div>

          {positions.length === 0 ? (
            <div className="py-14 text-center text-zinc-400 dark:text-zinc-500 rounded-2xl bg-surface-2/30 border border-hairline/60 text-xs">
              This desk is currently allocated 100% in cash reserves waiting for market setups.
            </div>
          ) : (
            <div className="rounded-2xl border border-hairline/70 overflow-hidden bg-surface-1/40">
              <div className="overflow-auto max-h-[480px] custom-scrollbar">
                <table className="w-full text-left text-[12px] whitespace-nowrap">
                  <thead className="sticky top-0 bg-surface-2/90 backdrop-blur-md z-10 text-zinc-500 border-b border-hairline/70">
                    <tr>
                      <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase">
                        Symbol <span className="text-[10px] ml-1 opacity-70">({positions.length})</span>
                      </th>
                      {activeHoldingsSubtab === "position" && (
                        <>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">
                            Allocation
                          </th>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">Qty</th>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">
                            Avg Cost
                          </th>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">Inspect</th>
                        </>
                      )}
                      {activeHoldingsSubtab === "price" && (
                        <>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">
                            Market Price
                          </th>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">
                            Day Change
                          </th>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">
                            Market Value
                          </th>
                        </>
                      )}
                      {activeHoldingsSubtab === "performance" && (
                        <>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">
                            Cost Basis
                          </th>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">
                            Unrealized P&L
                          </th>
                          <th className="py-2.5 px-4 font-mono font-medium text-[10px] uppercase text-right">
                            Return %
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline/50 font-mono">
                    {positions.map((p) => {
                      const isLong = p.quantity > 0;
                      const pnl = p.unrealizedPnl;
                      const pnlPct = p.unrealizedPnlPercent;
                      const tone = pnlColor(pnlPct);

                      return (
                        <tr key={p.symbol} className="hover:bg-surface-2/40 transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2">
                              <SymbolIcon symbol={p.symbol} type={p.assetType} />
                              <span className="font-bold font-sans text-foreground">{p.symbol}</span>
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full ${
                                  isLong ? "bg-emerald-500/10 text-emerald-500" : "bg-rose-500/10 text-rose-500"
                                }`}
                              >
                                {isLong ? "LONG" : "SHORT"}
                              </span>
                            </div>
                          </td>

                          {activeHoldingsSubtab === "position" && (
                            <>
                              <td className="py-2.5 px-4 text-right font-medium text-foreground">
                                {p.portfolioWeight.toFixed(1)}%
                              </td>
                              <td className="py-2.5 px-4 text-right font-medium text-foreground">
                                {fmtQty(p.quantity)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-medium text-zinc-500">
                                {fmtUSD(p.avgCostNative)}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <Link
                                  href={`/stocks/${p.symbol.toLowerCase()}`}
                                  className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-amber-500 transition-colors"
                                >
                                  <span>Chart</span>
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              </td>
                            </>
                          )}

                          {activeHoldingsSubtab === "price" && (
                            <>
                              <td className="py-2.5 px-4 text-right font-medium text-foreground">
                                {p.priceNative.toLocaleString(undefined, {
                                  maximumFractionDigits: 2,
                                })}{" "}
                                <span className="text-[10px] text-zinc-400">
                                  {p.currency ?? "USD"}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold">
                                <span className={pnlColor(p.dayChangePercent)}>
                                  {p.dayChangePercent >= 0 ? "+" : ""}
                                  {p.dayChangePercent.toFixed(2)}%
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right font-medium text-foreground">
                                {fmtUSD(p.marketValue)}
                              </td>
                            </>
                          )}

                          {activeHoldingsSubtab === "performance" && (
                            <>
                              <td className="py-2.5 px-4 text-right font-medium text-foreground">
                                {fmtUSD(
                                  Math.abs(
                                    p.costBasisUsd ??
                                      p.quantity * (p.avgCostNative ?? p.avgCost ?? 0)
                                  )
                                )}
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold">
                                <span className={tone}>
                                  {pnl >= 0 ? `+${fmtUSD(pnl)}` : fmtUSD(pnl)}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold">
                                <span className={tone}>
                                  {pnlPct >= 0 ? "+" : ""}
                                  {fmtPct(pnlPct)}
                                </span>
                              </td>
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
