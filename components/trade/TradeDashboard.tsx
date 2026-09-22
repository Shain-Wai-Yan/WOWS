"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
          <div className="mb-1 flex flex-col gap-3 sm:mb-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-2">
                <h1 className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">Paper Trading Strategy <span className="text-pink-500">🧪</span></h1>
              </div>
              <div className="flex items-center gap-5 pt-1 text-xs font-medium sm:text-[13px]">
                <button 
                  onClick={() => setActiveReportTab("metrics")}
                  className={`focus:outline-none focus-visible:ring-0 pb-1 -mb-[5px] transition-colors border-b-2 ${activeReportTab === "metrics" ? "text-foreground border-foreground" : "text-zinc-500 border-transparent hover:text-foreground"}`}
                >
                  Metrics
                </button>
                <button 
                  onClick={() => setActiveReportTab("list_of_trades")}
                  className={`focus:outline-none focus-visible:ring-0 pb-1 -mb-[5px] transition-colors border-b-2 ${activeReportTab === "list_of_trades" ? "text-foreground border-foreground" : "text-zinc-500 border-transparent hover:text-foreground"}`}
                >
                  List of trades
                </button>
              </div>
            </div>
            
            <div className="grid w-full grid-cols-2 gap-2 sm:mt-0 sm:flex sm:w-auto">
              <Button
                onClick={() => setResetOpen(true)}
                variant="outline"
                size="sm"
                className="h-9 min-w-0 border-hairline-strong px-2 text-[11px] text-zinc-400 hover:border-red-500/30 hover:bg-red-500/10 hover:text-rose-400 sm:h-8 sm:px-3"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reset Account
              </Button>
              <Button
                onClick={() => openTicket()}
                size="sm"
                className="h-9 min-w-0 bg-yellow-500 px-2 text-[11px] font-bold text-ink shadow-sm hover:bg-yellow-400 sm:h-8 sm:px-3"
              >
                <Plus className="mr-1 h-3.5 w-3.5" /> New Order
              </Button>
            </div>
          </div>

          {v?.marginCall && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-rose-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span><strong>Margin Call Active:</strong> Maintenance margin requirement breached. Positions may be liquidated.</span>
            </div>
          )}

          {v?.missingPrices.length ? (
            <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 px-3 py-2 text-xs text-yellow-200">
              Live quotes are unavailable for {v.missingPrices.join(", ")}; those positions are shown at cost basis until pricing recovers.
            </div>
          ) : null}

          {activeReportTab === "metrics" ? (
            <>
              {/* Flat Metric Ribbon (TradingView Style) */}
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
        <div className="order-last min-w-0 lg:col-start-1 lg:row-start-2 lg:order-3">
          <Tabs defaultValue="leaderboard" className="w-full">
            <div className="flex items-center justify-between border-b border-hairline pb-1 sm:pb-2">
              <TabsList className="bg-transparent w-auto justify-start rounded-none p-0 h-auto gap-6">
                <TabsTrigger 
                  value="leaderboard" 
                  className="focus:outline-none focus-visible:ring-0 rounded-none border-b-2 border-transparent data-[state=active]:border-accent-ink data-[state=active]:bg-transparent px-0 py-2 font-semibold text-zinc-400 data-[state=active]:text-gray-100"
                >
                  Leaderboard
                </TabsTrigger>
              </TabsList>
              <span className="text-[11px] font-mono text-zinc-500 hidden sm:inline">
                Open public aggregate trader profiles
              </span>
            </div>
              
            <TabsContent value="leaderboard" className="mt-3 sm:mt-4">
              {initialLeaderboard.length === 0 ? (
                <EmptyState title="No Ranked Traders" description="Leaderboard rankings update dynamically." />
              ) : (
                <Table headers={["Rank", "Trader", "Account Equity", "Total Return", "Desk Profile"]} className="text-xs sm:text-sm" containerClassName="-mx-1 sm:mx-0">
                  {initialLeaderboard.map((e) => {
                    const traderLink = e.publicId ? `/trader/${e.publicId}` : "/trade/leaderboard";

                    return (
                      <tr
                        key={e.rank}
                        className={`group border-t border-hairline transition-colors cursor-pointer ${
                          e.isCurrentUser ? "bg-yellow-500/10 hover:bg-yellow-500/15" : "hover:bg-surface-2/60"
                        }`}
                      >
                        <Td>
                          <Link href={traderLink} className="inline-flex items-center gap-1.5 font-bold text-gray-100">
                            {e.rank === 1 ? (
                              <Crown className="h-4 w-4 text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]" />
                            ) : e.rank === 2 ? (
                              <Trophy className="h-4 w-4 text-purple-400" />
                            ) : e.rank === 3 ? (
                              <Trophy className="h-4 w-4 text-amber-500" />
                            ) : (
                              <span className="text-zinc-500 font-mono text-xs">#{e.rank}</span>
                            )}
                            {e.rank <= 3 && <span>#{e.rank}</span>}
                          </Link>
                        </Td>
                        <Td className="font-medium">
                          <Link href={traderLink} className="flex items-center gap-2 text-foreground group-hover:text-amber-400 transition-colors">
                            <span>{e.name}</span>
                            {e.isCurrentUser && (
                              <span className="rounded bg-yellow-500/20 px-1.5 py-0.5 text-[10px] font-bold text-accent-ink">YOU</span>
                            )}
                          </Link>
                        </Td>
                        <Td mono className="font-semibold">
                          <Link href={traderLink} className="block text-foreground">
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
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-surface-2 border border-hairline group-hover:border-amber-500/40 group-hover:bg-amber-500/10 group-hover:text-amber-400 text-[11px] font-mono text-zinc-400 transition-all"
                          >
                            View Desk <ExternalLink className="h-2.5 w-2.5" />
                          </Link>
                        </Td>
                      </tr>
                    );
                  })}
                </Table>
              )}
            </TabsContent>
          </Tabs>
        </div>

      </div>

      {/* Reset Confirmation Dialog */}
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent className="bg-surface-1 border-hairline">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-gray-100">Reset paper trading account?</AlertDialogTitle>
            <AlertDialogDescription className="text-zinc-400">
              This will restore your starting balance to $100,000 and permanently erase all open positions, pending orders, and historical fills.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-hairline-strong text-zinc-300">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => reset()}
              className="bg-red-500 text-white hover:bg-red-600"
            >
              Reset to $100,000
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TooltipProvider>
  );
}
