"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import type { PortfolioSnapshot, LeaderboardEntry } from "@/lib/paper-trading/types";
import type { ValuedPosition } from "@/lib/paper-trading/engine";
import { fmtUSD, fmtPct, pnlColor } from "@/components/trade/format";
import EquityCurve from "@/components/trade/EquityCurve";
import PerformanceStats from "@/components/trade/PerformanceStats";
import { usePositionAnalytics } from "@/lib/analytics/usePositionAnalytics";
import { Table, Td, EmptyState } from "@/components/trade/TableComponents";
import PortfolioSidebar, { type HoldingsTab } from "@/components/trade/PortfolioSidebar";
import TradeHistoryTable from "@/components/trade/TradeHistoryTable";
import {
  Plus,
  RotateCcw,
  TrendingUp,
  AlertTriangle,
  Trophy,
  Crown,
  ExternalLink,
  ChevronRight,
} from "lucide-react";


export default function TradeDashboard({
  initialSnapshot,
  initialLeaderboard,
}: {
  initialSnapshot: PortfolioSnapshot;
  initialLeaderboard: LeaderboardEntry[];
}) {
  const { snapshot, seed, openTicket, cancel, reset } = usePaperTrading();
  const [resetOpen, setResetOpen] = useState(false);
  const [activeReportTab, setActiveReportTab] = useState<"metrics" | "list_of_trades">("metrics");
  const [activeHoldingsTab, setActiveHoldingsTab] = useState<HoldingsTab>("position");

  useEffect(() => {
    seed(initialSnapshot);
  }, [initialSnapshot, seed]);

  const snap = snapshot ?? initialSnapshot;
  const v = snap.valuation;

  const sortedPositions = useMemo(() => {
    const rows: ValuedPosition[] = [...(v?.positions ?? [])];
    rows.sort((a, b) => b.portfolioWeight - a.portfolioWeight);
    return rows;
  }, [v?.positions]);

  const { analytics } = usePositionAnalytics(sortedPositions);

  if (!snap.authenticated) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-20 text-center sm:py-24">
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-yellow-500/20 bg-yellow-500/10">
          <TrendingUp className="h-8 w-8 text-accent-ink" />
        </div>
        <h2 className="mb-2 text-xl font-semibold text-gray-100">Paper Trading is for members</h2>
        <p className="mb-6 max-w-sm text-sm text-zinc-400">
          Sign in to get a $100,000 virtual account and practice trading stocks & crypto with real live prices.
        </p>
        <Button asChild className="bg-yellow-500 font-bold text-ink hover:bg-yellow-400">
          <Link href="/sign-in">Sign In</Link>
        </Button>
      </div>
    );
  }

  const totalGainDollar = v ? v.equity - v.startingCash : 0;
  const totalReturnPct = v?.totalReturnPercent ?? 0;

  return (
    <TooltipProvider delayDuration={150}>
      <div className="mx-auto grid w-full max-w-[1400px] grid-cols-1 gap-3 pb-8 sm:gap-4 lg:grid-cols-[1fr_380px]">
        {/* ── LEFT MAIN (Charts & Stats) ── */}
        <div className="order-1 flex min-w-0 flex-col gap-3 sm:gap-4 lg:col-start-1 lg:row-start-1">
          
          {/* Header & Actions */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-3 sm:p-4 shadow-sm neu-card">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <h1 className="truncate text-base sm:text-lg font-bold tracking-tight text-text-primary">
                  Paper Trading Terminal
                </h1>
                <span className="rounded-lg neu-inset-sm px-2 py-0.5 text-[10px] font-mono font-semibold text-text-secondary uppercase">
                  SIM VIRTUAL
                </span>
              </div>
              <p className="text-xs text-text-muted hidden sm:block">
                Real-time paper trading engine & live execution desk
              </p>
            </div>

            {/* Navigation Switch & Primary Action Buttons */}
            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
              {/* Segmented View Switch */}
              <div className="flex items-center rounded-xl neu-inset-sm p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setActiveReportTab("metrics")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    activeReportTab === "metrics"
                      ? "neu-convex text-text-primary shadow-xs font-bold"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  Analytics & Chart
                </button>
                <button
                  type="button"
                  onClick={() => setActiveReportTab("list_of_trades")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    activeReportTab === "list_of_trades"
                      ? "neu-convex text-text-primary shadow-xs font-bold"
                      : "text-text-muted hover:text-text-primary"
                  }`}
                >
                  Trade Ledger {snap.recentTrades.length > 0 && <span className="text-[10px] opacity-75">({snap.recentTrades.length})</span>}
                </button>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setResetOpen(true)}
                  className="h-8.5 rounded-xl neu-btn border border-[var(--neu-rim)] px-3 text-xs font-semibold text-text-secondary hover:text-rose-500 hover:border-rose-500/40 transition-all flex items-center gap-1.5 active:scale-[0.98]"
                  title="Reset Account to $100,000"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-text-muted" />
                  <span className="hidden xs:inline">Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => openTicket()}
                  className="h-8.5 rounded-xl neu-btn bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-stone-950 font-bold px-3.5 text-xs shadow-md border border-amber-300/40 transition-all flex items-center gap-1.5 active:scale-[0.98]"
                >
                  <Plus className="h-4 w-4" />
                  <span>New Order</span>
                </button>
              </div>
            </div>
          </div>

          {/* Simulated Trading Educational & Risk Notice */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl border border-amber-500/25 bg-amber-500/10 text-xs neu-card">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              <span className="truncate text-text-secondary">
                <strong className="text-amber-400 font-semibold">Simulated Trading Sandbox:</strong> All executions, orders, and portfolio values are virtual simulations for research and educational purposes only.
              </span>
            </div>
            <Link
              href="/disclaimer"
              className="shrink-0 text-amber-400 hover:text-amber-300 font-semibold underline underline-offset-2 flex items-center gap-1 text-[11px] transition-colors"
            >
              Risk Disclosure
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>

          {v?.marginCall && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/40 bg-red-500/10 neu-inset-sm p-3 text-xs text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span><strong>Margin Call Active:</strong> Maintenance margin requirement breached. Positions may be liquidated.</span>
            </div>
          )}

          {v?.missingPrices.length ? (
            <div className="rounded-2xl border border-yellow-500/40 bg-yellow-500/10 neu-inset-sm p-3 text-xs text-yellow-200">
              Live quotes are unavailable for {v.missingPrices.join(", ")}; those positions are shown at cost basis until pricing recovers.
            </div>
          ) : null}

          {activeReportTab === "metrics" ? (
            <>
              {/* Flat Metric Ribbon */}
              <PerformanceStats
                stats={snap.stats}
                unrealizedPnl={v?.totalUnrealizedPnl ?? 0}
                drawdown={snap.drawdown}
              />

              {/* Massive Equity Curve with Histogram */}
              <div className="h-auto">
                <EquityCurve
                  points={snap.equityCurve}
                  startingCash={v?.startingCash ?? 100000}
                  trades={snap.recentTrades}
                />
              </div>
            </>
          ) : (
            <TradeHistoryTable trades={snap.recentTrades} />
          )}
        </div>

        {/* ── RIGHT SIDEBAR (Portfolio Dock) ── */}
        <div className="order-2 min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2">
          <PortfolioSidebar 
            snap={snap}
            v={v!}
            sortedPositions={sortedPositions}
            activeHoldingsTab={activeHoldingsTab}
            setActiveHoldingsTab={setActiveHoldingsTab}
            openTicket={openTicket}
            cancel={cancel}
            totalGainDollar={totalGainDollar}
            totalReturnPct={totalReturnPct}
            analytics={analytics}
          />
        </div>

        {/* ── BOTTOM LEFT (Leaderboard) ── */}
        <div className="order-last min-w-0 lg:col-start-1 lg:row-start-2 lg:order-3 neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-3 sm:p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-[var(--neu-rim-dark)] pb-3 mb-3">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-bold text-text-primary">
                Community Trader Leaderboard
              </h3>
            </div>
            <Link
              href="/trade/leaderboard"
              className="text-xs font-semibold text-text-secondary hover:text-amber-400 flex items-center gap-1 transition-colors"
            >
              Full Rankings <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
            
          <div>
            {initialLeaderboard.length === 0 ? (
              <EmptyState title="No Ranked Traders" description="Leaderboard rankings update dynamically." />
            ) : (
              <>
                {/* ── Mobile-Optimized List (< sm) ── */}
                <div className="block sm:hidden space-y-1.5">
                  {initialLeaderboard.map((e) => {
                    const traderLink = e.publicId ? `/trader/${e.publicId}` : "/trade/leaderboard";

                    return (
                      <Link
                        key={e.rank}
                        href={traderLink}
                        className={`flex items-center justify-between p-2.5 rounded-xl transition-all active:scale-[0.99] border ${
                          e.isCurrentUser
                            ? "bg-amber-500/10 border-amber-500/30 shadow-xs"
                            : "bg-transparent border-[var(--neu-rim-dark)]/25 hover:bg-[var(--neu-surface-raised)]"
                        }`}
                      >
                        {/* Left: Rank & Trader Info */}
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-6 flex justify-center shrink-0">
                            {e.rank === 1 ? (
                              <Crown className="h-4.5 w-4.5 text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]" />
                            ) : e.rank === 2 ? (
                              <Trophy className="h-4.5 w-4.5 text-purple-400" />
                            ) : e.rank === 3 ? (
                              <Trophy className="h-4.5 w-4.5 text-amber-500" />
                            ) : (
                              <span className="text-text-muted font-mono text-xs font-semibold">#{e.rank}</span>
                            )}
                          </div>
                          
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-xs text-text-primary truncate max-w-[130px]">
                                {e.name}
                              </span>
                              {e.isCurrentUser && (
                                <span className="rounded neu-inset-sm px-1.5 py-0.2 text-[9px] font-bold text-amber-500 shrink-0">YOU</span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono text-text-muted mt-0.5">
                              {fmtUSD(e.equity)}
                            </div>
                          </div>
                        </div>

                        {/* Right: Total Return & Chevron */}
                        <div className="flex items-center gap-2.5 shrink-0 text-right">
                          <div>
                            <div className={`font-mono text-xs font-bold ${pnlColor(e.totalReturnPercent)}`}>
                              {fmtPct(e.totalReturnPercent)}
                            </div>
                            <div className="text-[9px] uppercase tracking-wider text-text-muted font-medium">
                              Return
                            </div>
                          </div>
                          <span className="inline-flex items-center justify-center h-7 w-7 rounded-lg neu-btn text-text-secondary">
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {/* ── Desktop View (>= sm) ── */}
                <div className="hidden sm:block">
                  <Table headers={["Rank", "Trader", "Account Equity", "Total Return", "Desk Profile"]} className="text-xs sm:text-sm" containerClassName="-mx-1 sm:mx-0">
                    {initialLeaderboard.map((e) => {
                      const traderLink = e.publicId ? `/trader/${e.publicId}` : "/trade/leaderboard";

                      return (
                        <tr
                          key={e.rank}
                          className={`group transition-colors cursor-pointer ${
                            e.isCurrentUser ? "bg-amber-500/10 hover:bg-amber-500/15" : "hover:bg-[var(--neu-surface-raised)]"
                          }`}
                        >
                          <Td>
                            <Link href={traderLink} className="inline-flex items-center gap-1.5 font-bold text-text-primary">
                              {e.rank === 1 ? (
                                <Crown className="h-4 w-4 text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]" />
                              ) : e.rank === 2 ? (
                                <Trophy className="h-4 w-4 text-purple-400" />
                              ) : e.rank === 3 ? (
                                <Trophy className="h-4 w-4 text-amber-500" />
                              ) : (
                                <span className="text-text-muted font-mono text-xs">#{e.rank}</span>
                              )}
                              {e.rank <= 3 && <span>#{e.rank}</span>}
                            </Link>
                          </Td>
                          <Td className="font-medium">
                            <Link href={traderLink} className="flex items-center gap-2 text-text-primary group-hover:text-amber-400 transition-colors">
                              <span>{e.name}</span>
                              {e.isCurrentUser && (
                                <span className="rounded-md neu-inset-sm px-1.5 py-0.5 text-[10px] font-bold text-amber-500">YOU</span>
                              )}
                            </Link>
                          </Td>
                          <Td mono className="font-semibold">
                            <Link href={traderLink} className="block text-text-primary">
                              {fmtUSD(e.equity)}
                            </Link>
                          </Td>
                          <Td mono className={`font-bold ${pnlColor(e.totalReturnPercent)}`}>
                            <Link href={traderLink} className="block">
                              {fmtPct(e.totalReturnPercent)}
                            </Link>
                          </Td>
                          <Td>
                            <Link
                              href={traderLink}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg neu-btn text-[11px] font-mono text-text-secondary group-hover:text-amber-400 transition-all"
                            >
                              View Desk <ExternalLink className="h-2.5 w-2.5" />
                            </Link>
                          </Td>
                        </tr>
                      );
                    })}
                  </Table>
                </div>
              </>
            )}
          </div>
        </div>

      </div>

      {/* Reset Confirmation Dialog */}
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent className="bg-surface-1 border border-[var(--neu-rim-dark)] neu-card rounded-2xl p-6 shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-text-primary font-bold text-lg">Reset paper trading account?</AlertDialogTitle>
            <AlertDialogDescription className="text-text-muted text-sm leading-relaxed">
              This will restore your starting balance to $100,000 and permanently erase all open positions, pending orders, and historical fills.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-4 gap-2">
            <AlertDialogCancel className="neu-btn rounded-xl border border-[var(--neu-rim)] text-text-secondary hover:text-text-primary">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => reset()}
              className="neu-btn rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold border border-rose-500/40 shadow-md"
            >
              Reset to $100,000
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TooltipProvider>
  );
}
