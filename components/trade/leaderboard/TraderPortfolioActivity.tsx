"use client";

import React, { useState } from "react";
import Link from "next/link";
import { fmtUSD, fmtPct, fmtQty, pnlColor } from "@/components/trade/format";
import SymbolIcon from "@/components/trade/SymbolIcon";
import type { PortfolioSnapshot } from "@/lib/paper-trading/types";
import { ExternalLink } from "lucide-react";

interface TraderPortfolioActivityProps {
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

export default function TraderPortfolioActivity({
  snapshot,
}: TraderPortfolioActivityProps) {
  const [activeTab, setActiveTab] = useState<"holdings" | "analysis">("holdings");
  const [activeHoldingsSubtab, setActiveHoldingsSubtab] = useState<
    "position" | "price" | "performance"
  >("position");

  const positions = snapshot.valuation?.positions ?? [];
  const trades = snapshot.recentTrades ?? [];

  return (
    <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-5 sm:p-6 shadow-sm h-full flex flex-col">
      {/* ── Top Bar: Segmented Tab Switcher ── */}
      <div className="border-b border-[var(--neu-rim-dark)]/25 pb-4 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="inline-flex items-center rounded-xl border border-[var(--neu-rim)]/50 bg-[var(--neu-surface-raised)]/70 p-1 gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab("holdings")}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "holdings"
                ? "bg-[var(--neu-surface)] text-text-primary font-bold shadow-xs"
                : "text-text-muted hover:text-text-primary hover:bg-[var(--neu-surface)]/40"
            }`}
          >
            <span>Active Holdings</span>
            {positions.length > 0 && (
              <span className={`ml-1.5 text-[11px] font-mono ${activeTab === "holdings" ? "text-amber-500 font-bold" : "text-text-muted"}`}>
                ({positions.length})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("analysis")}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
              activeTab === "analysis"
                ? "bg-[var(--neu-surface)] text-text-primary font-bold shadow-xs"
                : "text-text-muted hover:text-text-primary hover:bg-[var(--neu-surface)]/40"
            }`}
          >
            <span>Recent Execution Ledger</span>
            {trades.length > 0 && (
              <span className={`ml-1.5 text-[11px] font-mono ${activeTab === "analysis" ? "text-amber-500 font-bold" : "text-text-muted"}`}>
                ({trades.length})
              </span>
            )}
          </button>
        </div>

        {activeTab === "holdings" && (
          <div className="flex items-center gap-1 rounded-xl border border-[var(--neu-rim)]/50 bg-[var(--neu-surface-raised)]/70 p-1 text-xs">
            {(["position", "price", "performance"] as const).map((subtab) => (
              <button
                key={subtab}
                type="button"
                onClick={() => setActiveHoldingsSubtab(subtab)}
                className={`px-3 py-1 rounded-lg font-mono text-[11px] capitalize transition-all cursor-pointer ${
                  activeHoldingsSubtab === subtab
                    ? "bg-[var(--neu-surface)] text-text-primary font-bold shadow-xs"
                    : "text-text-muted hover:text-text-primary hover:bg-[var(--neu-surface)]/40"
                }`}
              >
                {subtab}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* ── TAB 1: HOLDINGS ── */}
      {activeTab === "holdings" && (
        <div className="flex-1 flex flex-col">
          {positions.length === 0 ? (
            <div className="py-14 text-center text-text-muted rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/30 text-xs font-mono">
              This desk is currently allocated 100% in cash reserves waiting for market setups.
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--neu-rim)] overflow-hidden bg-[var(--neu-surface)]">
              <div className="overflow-auto max-h-[460px] custom-scrollbar">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="sticky top-0 bg-[var(--neu-surface-raised)]/95 backdrop-blur-md z-10 text-text-muted border-b border-[var(--neu-rim-dark)]/25">
                    <tr>
                      <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider">
                        Asset Symbol <span className="opacity-70">({positions.length})</span>
                      </th>
                      {activeHoldingsSubtab === "position" && (
                        <>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Weight
                          </th>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Quantity
                          </th>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Avg Cost
                          </th>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Terminal
                          </th>
                        </>
                      )}
                      {activeHoldingsSubtab === "price" && (
                        <>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Market Price
                          </th>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Day Change
                          </th>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Market Value
                          </th>
                        </>
                      )}
                      {activeHoldingsSubtab === "performance" && (
                        <>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Cost Basis
                          </th>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Unrealized P&L
                          </th>
                          <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">
                            Return %
                          </th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--neu-rim-dark)]/20 font-mono">
                    {positions.map((p) => {
                      const isLong = p.quantity > 0;
                      const pnl = p.unrealizedPnl;
                      const pnlPct = p.unrealizedPnlPercent;
                      const tone = pnlColor(pnlPct);

                      return (
                        <tr key={p.symbol} className="hover:bg-[var(--neu-surface-raised)]/60 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <SymbolIcon symbol={p.symbol} type={p.assetType} />
                              <span className="font-bold font-sans text-text-primary">{p.symbol}</span>
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${
                                  isLong
                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                                    : "border-rose-500/30 bg-rose-500/10 text-rose-500"
                                }`}
                              >
                                {isLong ? "LONG" : "SHORT"}
                              </span>
                            </div>
                          </td>

                          {activeHoldingsSubtab === "position" && (
                            <>
                              <td className="py-3 px-4 text-right font-bold text-text-primary">
                                {p.portfolioWeight.toFixed(1)}%
                              </td>
                              <td className="py-3 px-4 text-right font-medium text-text-primary">
                                {fmtQty(p.quantity)}
                              </td>
                              <td className="py-3 px-4 text-right font-medium text-text-muted">
                                {fmtUSD(p.avgCostNative)}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <Link
                                  href={`/stocks/${p.symbol.toLowerCase()}`}
                                  prefetch={false}
                                  className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-amber-500 transition-colors"
                                >
                                  <span>Chart</span>
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              </td>
                            </>
                          )}

                          {activeHoldingsSubtab === "price" && (
                            <>
                              <td className="py-3 px-4 text-right font-bold text-text-primary">
                                {p.priceNative.toLocaleString(undefined, {
                                  maximumFractionDigits: 2,
                                })}{" "}
                                <span className="text-[10px] text-text-muted">{p.currency ?? "USD"}</span>
                              </td>
                              <td className="py-3 px-4 text-right font-bold">
                                <span className={pnlColor(p.dayChangePercent)}>
                                  {p.dayChangePercent >= 0 ? "+" : ""}
                                  {p.dayChangePercent.toFixed(2)}%
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-bold text-text-primary">
                                {fmtUSD(p.marketValue)}
                              </td>
                            </>
                          )}

                          {activeHoldingsSubtab === "performance" && (
                            <>
                              <td className="py-3 px-4 text-right font-medium text-text-primary">
                                {fmtUSD(
                                  Math.abs(
                                    p.costBasisUsd ??
                                      p.quantity * (p.avgCostNative ?? p.avgCost ?? 0)
                                  )
                                )}
                              </td>
                              <td className="py-3 px-4 text-right font-bold">
                                <span className={tone}>
                                  {pnl >= 0 ? `+${fmtUSD(pnl)}` : fmtUSD(pnl)}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right font-bold">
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

      {/* ── TAB 2: EXECUTION LEDGER ── */}
      {activeTab === "analysis" && (
        <div className="flex-1 flex flex-col">
          {trades.length === 0 ? (
            <div className="py-14 text-center text-text-muted rounded-2xl border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]/30 text-xs font-mono">
              No transactions recorded for this desk yet.
            </div>
          ) : (
            <div className="rounded-2xl border border-[var(--neu-rim)] overflow-hidden bg-[var(--neu-surface)]">
              <div className="overflow-auto max-h-[460px] custom-scrollbar">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="sticky top-0 bg-[var(--neu-surface-raised)]/95 backdrop-blur-md z-10 text-text-muted border-b border-[var(--neu-rim-dark)]/25">
                    <tr>
                      <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider">Symbol</th>
                      <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">Date</th>
                      <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">Execution</th>
                      <th className="py-3 px-4 font-mono font-bold text-[10px] uppercase tracking-wider text-right">Realized P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--neu-rim-dark)]/20 font-mono">
                    {trades.map((t) => (
                      <tr key={t.id} className="hover:bg-[var(--neu-surface-raised)]/60 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <SymbolIcon symbol={t.symbol} />
                            <span className="font-bold font-sans text-text-primary">{t.symbol}</span>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${
                                t.side === "buy"
                                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                                  : "border-rose-500/30 bg-rose-500/10 text-rose-500"
                              }`}
                            >
                              {t.side === "buy" ? "BUY" : "SELL"}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right text-text-muted">
                          {formatTradeDateShort(t.executedAt)}
                        </td>
                        <td className="py-3 px-4 text-right text-text-primary">
                          {fmtQty(t.quantity)} @{" "}
                          {t.priceNative.toLocaleString(undefined, {
                            maximumFractionDigits: 2,
                          })}{" "}
                          <span className="text-[10px] text-text-muted">{t.currency}</span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold">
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
        </div>
      )}
    </div>
  );
}
