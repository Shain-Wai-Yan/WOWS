"use client";

import React, { useEffect, useMemo, useState, useRef } from "react";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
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
import { fmtUSD, fmtPct, fmtQty, pnlColor } from "@/components/trade/format";
import EquityCurve from "@/components/trade/EquityCurve";
import PerformanceStats from "@/components/trade/PerformanceStats";
import { usePositionAnalytics } from "@/lib/analytics/usePositionAnalytics";
import TradeNote from "@/components/trade/TradeNote";
import SymbolIcon from "@/components/trade/SymbolIcon";
import ExportTradesButton from "@/components/trade/ExportTradesButton";
import { Table, Td, PriceFlashCell, EmptyState } from "@/components/trade/TableComponents";
import PortfolioSidebar from "@/components/trade/PortfolioSidebar";
import TradeHistoryTable from "@/components/trade/TradeHistoryTable";
import { exportTrades } from "@/lib/actions/paperTrading.actions";
import { UTF8_BOM } from "@/lib/csv";
import { toast } from "sonner";
import {
  Plus,
  RotateCcw,
  TrendingUp,
  AlertTriangle,
  Trophy,
  ArrowUp,
  ArrowDown,
  NotebookPen,
  Download,
  Loader2,
  Wallet,
  ShieldCheck,
} from "lucide-react";


type SortKey = "symbol" | "dayChangePercent" | "unrealizedPnl" | "portfolioWeight" | "marketValue";

const HISTORY_PAGE_SIZE = 50;

export default function TradeDashboard({
  initialSnapshot,
  initialLeaderboard,
}: {
  initialSnapshot: PortfolioSnapshot;
  initialLeaderboard: LeaderboardEntry[];
}) {
  const { snapshot, seed, openTicket, cancel, reset, annotate, submitOrder, isPending } =
    usePaperTrading();
  const [sortKey, setSortKey] = useState<SortKey>("portfolioWeight");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [resetOpen, setResetOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [activeReportTab, setActiveReportTab] = useState<"metrics" | "list_of_trades">("metrics");
  const [activeHoldingsTab, setActiveHoldingsTab] = useState<"position" | "price" | "performance" | "financials" | "risk" | "technicals">("position");

  useEffect(() => {
    seed(initialSnapshot);
  }, [initialSnapshot, seed]);

  const snap = snapshot ?? initialSnapshot;
  const v = snap.valuation;

  const sortedPositions = useMemo(() => {
    const rows: ValuedPosition[] = [...(v?.positions ?? [])];
    rows.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      if (sortKey === "symbol") return a.symbol.localeCompare(b.symbol) * dir;
      return ((a[sortKey] as number) - (b[sortKey] as number)) * dir;
    });
    return rows;
  }, [v?.positions, sortKey, sortDir]);

  const { analytics, loading: analyticsLoading } = usePositionAnalytics(sortedPositions);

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

  const closePosition = (symbol: string, assetType: "stock" | "crypto", quantity: number) =>
    submitOrder({
      symbol,
      assetType,
      side: quantity > 0 ? "sell" : "buy",
      type: "market",
      quantity: Math.abs(quantity),
    });

  const capacity = v ? 2 * v.equity : 0;
  const bpUsedPct =
    capacity > 0 ? Math.min(100, Math.round((v!.grossExposure / capacity) * 100)) : 0;

  const totalGainDollar = v ? v.equity - v.startingCash : 0;
  const totalReturnPct = v?.totalReturnPercent ?? 0;

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(k);
      setSortDir("desc");
    }
  };

  const SortHead = ({ k, children }: { k: SortKey; children: React.ReactNode }) => (
    <button
      onClick={() => toggleSort(k)}
      className="inline-flex items-center gap-1 font-semibold text-zinc-400 transition-colors hover:text-gray-100"
    >
      {children}
      {sortKey === k &&
        (sortDir === "asc" ? <ArrowUp className="h-3 w-3 text-accent-ink" /> : <ArrowDown className="h-3 w-3 text-accent-ink" />)}
    </button>
  );

  return (
    <TooltipProvider delayDuration={150}>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4 max-w-[1400px] mx-auto w-full pb-8">
        {/* ── LEFT MAIN (Charts & Stats) ── */}
        <div className="min-w-0 lg:col-start-1 lg:row-start-1 order-1 flex flex-col gap-4">
          
          {/* Header & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <h1 className="text-lg font-bold tracking-tight text-foreground">Paper Trading Strategy <span className="text-pink-500">🧪</span></h1>
              </div>
              <div className="flex items-center gap-5 text-[13px] font-medium pt-1">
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
            
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0">
              <Button
                onClick={() => setResetOpen(true)}
                variant="outline"
                size="sm"
                className="flex-1 sm:flex-none h-8 border-hairline-strong text-zinc-400 hover:border-red-500/30 hover:bg-red-500/10 hover:text-rose-400"
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                Reset Account
              </Button>
              <Button
                onClick={() => openTicket()}
                size="sm"
                className="flex-1 sm:flex-none h-8 bg-yellow-500 font-bold text-ink shadow-sm hover:bg-yellow-400"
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
        <div className="min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2 order-2">
          <PortfolioSidebar 
            snap={snap}
            v={v!}
            sortedPositions={sortedPositions}
            activeHoldingsTab={activeHoldingsTab as any}
            setActiveHoldingsTab={setActiveHoldingsTab as any}
            openTicket={openTicket}
            cancel={cancel}
            totalGainDollar={totalGainDollar}
            totalReturnPct={totalReturnPct}
            analytics={analytics}
          />
        </div>

        {/* ── BOTTOM LEFT (Leaderboard) ── */}
        <div className="min-w-0 lg:col-start-1 lg:row-start-2 order-last lg:order-3">
          <Tabs defaultValue="leaderboard" className="w-full">
              <TabsList className="bg-transparent border-b border-hairline w-full justify-start rounded-none p-0 h-auto gap-6">
                <TabsTrigger 
                  value="leaderboard" 
                  className="focus:outline-none focus-visible:ring-0 rounded-none border-b-2 border-transparent data-[state=active]:border-accent-ink data-[state=active]:bg-transparent px-0 py-2 font-semibold text-zinc-400 data-[state=active]:text-gray-100"
                >
                  Leaderboard
                </TabsTrigger>
              </TabsList>
              
              <TabsContent value="leaderboard" className="mt-4">
                {initialLeaderboard.length === 0 ? (
                  <EmptyState title="No Ranked Traders" description="Leaderboard rankings update dynamically." />
                ) : (
                  <Table headers={["Rank", "Trader", "Account Equity", "Total Return"]}>
                    {initialLeaderboard.map((e) => (
                      <tr
                        key={e.rank}
                        className={`border-t border-hairline transition-colors ${
                          e.isCurrentUser ? "bg-yellow-500/10 hover:bg-yellow-500/15" : "hover:bg-surface-2/40"
                        }`}
                      >
                        <Td>
                          <span className="inline-flex items-center gap-1.5 font-bold text-gray-100">
                            {e.rank === 1 && <Trophy className="h-4 w-4 text-yellow-400" />}
                            #{e.rank}
                          </span>
                        </Td>
                        <Td className="font-medium">
                          {e.name}
                          {e.isCurrentUser && (
                            <span className="ml-2 rounded bg-yellow-500/20 px-1.5 py-0.5 text-[10px] font-bold text-accent-ink">YOU</span>
                          )}
                        </Td>
                        <Td mono className="font-semibold">{fmtUSD(e.equity)}</Td>
                        <Td mono className={`font-bold ${pnlColor(e.totalReturnPercent)}`}>
                          {fmtPct(e.totalReturnPercent)}
                        </Td>
                      </tr>
                    ))}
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

