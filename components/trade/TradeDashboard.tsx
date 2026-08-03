"use client";

import React, { useEffect, useMemo, useState } from "react";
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
import AllocationDonut from "@/components/trade/AllocationDonut";
import PerformanceStats from "@/components/trade/PerformanceStats";
import TradeNote from "@/components/trade/TradeNote";
import { exportTrades } from "@/lib/actions/paperTrading.actions";
import { UTF8_BOM } from "@/lib/csv";
import { toast } from "sonner";
import { Plus, RotateCcw, TrendingUp, AlertTriangle, Trophy, Info, ArrowUp, ArrowDown, NotebookPen, Download, Loader2 } from "lucide-react";

function MetricCard({ label, value, sub, tone, hint }: { label: string; value: string; sub?: React.ReactNode; tone?: string; hint: string }) {
  return (
    <div className="rounded-xl border border-hairline bg-surface-2 p-3 sm:p-4">
      <div className="mb-1 flex items-center gap-1 text-[11px] text-zinc-500 sm:text-xs">
        <span className="truncate">{label}</span>
        <Tooltip>
          <TooltipTrigger asChild>
            <button type="button" aria-label={`About ${label}`} className="shrink-0">
              <Info className="h-3 w-3 cursor-help opacity-60" />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-[220px] text-xs">{hint}</TooltipContent>
        </Tooltip>
      </div>
      <div className={`font-mono text-lg font-bold sm:text-xl ${tone ?? "text-gray-100"}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs">{sub}</div>}
    </div>
  );
}

type SortKey = "symbol" | "dayChangePercent" | "unrealizedPnl" | "portfolioWeight";

/** Mirrors the server-side `.limit(50)` on `recentTrades` in `buildSnapshot`. */
const HISTORY_PAGE_SIZE = 50;

export default function TradeDashboard({
  initialSnapshot,
  initialLeaderboard,
}: {
  initialSnapshot: PortfolioSnapshot;
  initialLeaderboard: LeaderboardEntry[];
}) {
  const { snapshot, seed, openTicket, cancel, reset, annotate, submitOrder, isPending } = usePaperTrading();
  const [sortKey, setSortKey] = useState<SortKey>("portfolioWeight");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [resetOpen, setResetOpen] = useState(false);
  // One id, not a flag per row: only one note can be open at a time, and the
  // editor unmounting is what discards a half-typed draft.
  const [editingNote, setEditingNote] = useState<string | null>(null);

  useEffect(() => { seed(initialSnapshot); }, [initialSnapshot, seed]);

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

  if (!snap.authenticated) {
    return (
      <div className="flex flex-col items-center justify-center px-4 py-20 text-center sm:py-24">
        <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-yellow-500/20 bg-yellow-500/10">
          <TrendingUp className="h-8 w-8 text-accent-ink" />
        </div>
        <h2 className="mb-2 text-xl font-semibold text-gray-100">Paper Trading is for members</h2>
        <p className="mb-6 max-w-sm text-sm text-zinc-400">
          Sign in to get a $100,000 virtual account and practice trading stocks & crypto with real prices.
        </p>
        <Button asChild className="bg-yellow-500 font-bold text-ink hover:bg-yellow-400">
          <Link href="/sign-in">Sign In</Link>
        </Button>
      </div>
    );
  }

  const closePosition = (symbol: string, assetType: "stock" | "crypto", quantity: number) =>
    submitOrder({ symbol, assetType, side: quantity > 0 ? "sell" : "buy", type: "market", quantity: Math.abs(quantity) });

  const capacity = v ? 2 * v.equity : 0;
  const bpUsedPct = capacity > 0 ? Math.min(100, Math.round((v!.grossExposure / capacity) * 100)) : 0;
  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(k); setSortDir("desc"); }
  };
  const SortHead = ({ k, children }: { k: SortKey; children: React.ReactNode }) => (
    <button onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 rounded hover:text-gray-100">
      {children}{sortKey === k && (sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
    </button>
  );

  const SORT_LABELS: Record<SortKey, string> = {
    portfolioWeight: "% of portfolio",
    unrealizedPnl: "Unrealized P&L",
    dayChangePercent: "Day change",
    symbol: "Symbol",
  };

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-gray-100 sm:text-3xl">Paper Trading</h1>
            <p className="text-sm text-zinc-400">Virtual $100,000 account · real-time prices</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button onClick={() => openTicket()} className="h-10 bg-yellow-500 font-bold text-ink hover:bg-yellow-400">
              <Plus className="mr-1 h-4 w-4" /> New Order
            </Button>
            <Button
              onClick={() => setResetOpen(true)}
              variant="ghost"
              className="h-10 border border-hairline-strong text-zinc-400 hover:text-red-400"
            >
              <RotateCcw className="h-4 w-4 sm:mr-1" />
              <span className="hidden sm:inline">Reset</span>
            </Button>
          </div>
        </div>

        {v?.marginCall && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-rose-300"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Margin call — positions may be liquidated to restore the maintenance requirement.</span>
          </div>
        )}

        {/* Summary */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard label="Equity" value={fmtUSD(v?.equity)} hint="Net liquidation value: cash + long positions − short liabilities. Your account's true worth right now." />
          <MetricCard label="Today's P&L" value={fmtUSD(snap.todayPnl)} tone={pnlColor(snap.todayPnl)} sub={<span className={pnlColor(snap.todayPnl)}>{fmtPct(snap.todayPnlPercent)}</span>} hint="Change in your equity since the start of today (UTC)." />
          <MetricCard label="Total Return" value={fmtPct(v?.totalReturnPercent)} tone={pnlColor(v?.totalReturnPercent)} sub={v ? <span className={pnlColor(v.equity - v.startingCash)}>{fmtUSD(v.equity - v.startingCash)}</span> : undefined} hint="Overall gain/loss vs your $100,000 starting balance." />
          <MetricCard label="Cash" value={fmtUSD(v?.cash)} hint="Settled cash available. Goes negative when you borrow on margin." />
        </div>

        {/* Buying power gauge */}
        <div className="rounded-xl border border-hairline bg-surface-2 p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
            <span className="flex items-center gap-1 text-zinc-400">
              Buying Power
              <Tooltip>
                <TooltipTrigger asChild>
                  <button type="button" aria-label="About buying power">
                    <Info className="h-3 w-3 cursor-help opacity-60" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-[220px] text-xs">Cash you can still deploy, including 2× margin (50% initial requirement). Opening trades use it; closing frees it.</TooltipContent>
              </Tooltip>
            </span>
            <span className="font-mono text-gray-100">{fmtUSD(v?.buyingPower)} available</span>
          </div>
          <Progress value={bpUsedPct} className="h-2" />
          <div className="mt-1 text-xs text-zinc-500">{bpUsedPct}% of margin capacity used</div>
        </div>

        {/* Performance visuals */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="min-w-0 lg:col-span-2"><EquityCurve points={snap.equityCurve} startingCash={v?.startingCash ?? 100000} /></div>
          <div className="min-w-0 lg:col-span-1"><AllocationDonut positions={v?.positions ?? []} cash={v?.cash ?? 0} /></div>
        </div>

        <PerformanceStats
          stats={snap.stats}
          unrealizedPnl={v?.totalUnrealizedPnl ?? 0}
          drawdown={snap.drawdown}
        />

        {/* Tabs. The strip scrolls horizontally on narrow screens instead of
            compressing four labels into an unreadable row. */}
        <Tabs defaultValue="positions" className="w-full">
          {/* The scroller is a wrapper rather than TabsList itself, so it
              doesn't have to win a display:inline-flex/flex fight with the
              component's own base styles. */}
          <div className="scroll-x scroll-x-fade">
            <TabsList className="h-auto w-max min-w-full justify-start bg-surface-2 p-1">
              <TabsTrigger value="positions" className="shrink-0">Positions</TabsTrigger>
              <TabsTrigger value="orders" className="shrink-0">Open Orders ({snap.openOrders.length})</TabsTrigger>
              <TabsTrigger value="history" className="shrink-0">History</TabsTrigger>
              <TabsTrigger value="leaderboard" className="shrink-0">Leaderboard</TabsTrigger>
            </TabsList>
          </div>

          {/* ── Positions ── */}
          <TabsContent value="positions" className="mt-4">
            {!v || sortedPositions.length === 0 ? (
              <Empty text="No open positions. Hit New Order to start." />
            ) : (
              <>
                {/* Mobile: one card per position. A nine-column table can't be
                    read at 375px, so below md the same data stacks. */}
                <div className="space-y-2 md:hidden">
                  <div className="flex items-center justify-between px-1 pb-1">
                    <span className="text-xs text-zinc-500">{sortedPositions.length} positions</span>
                    <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                      Sort
                      <select
                        value={sortKey}
                        onChange={(e) => setSortKey(e.target.value as SortKey)}
                        aria-label="Sort positions"
                        className="rounded-md border border-hairline-strong bg-surface-3 px-2 py-1 text-xs text-zinc-300"
                      >
                        {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                          <option key={k} value={k}>{SORT_LABELS[k]}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {sortedPositions.map((p) => (
                    <div key={p.symbol} className="rounded-xl border border-hairline bg-surface-1 p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link href={`/stocks/${p.symbol}`} className="font-bold text-gray-100 hover:text-accent-ink">
                            {p.symbol}
                          </Link>
                          {p.quantity < 0 && (
                            <span className="ml-2 rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] font-bold text-rose-400">SHORT</span>
                          )}
                          <div className="mt-0.5 font-mono text-xs text-zinc-500">
                            {fmtQty(p.quantity)} @ {fmtUSD(p.avgCost)}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-base font-bold text-gray-100">{fmtUSD(p.price)}</div>
                          <div className={`font-mono text-xs ${pnlColor(p.dayChangePercent)}`}>{fmtPct(p.dayChangePercent)}</div>
                        </div>
                      </div>

                      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-hairline pt-3 text-xs">
                        <div>
                          <dt className="text-zinc-500">Value</dt>
                          <dd className="font-mono text-zinc-200">{fmtUSD(Math.abs(p.marketValue))}</dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Unrealized</dt>
                          <dd className={`font-mono ${pnlColor(p.unrealizedPnl)}`}>{fmtUSD(p.unrealizedPnl)}</dd>
                        </div>
                        <div>
                          <dt className="text-zinc-500">Weight</dt>
                          <dd className="font-mono text-zinc-200">{p.portfolioWeight.toFixed(1)}%</dd>
                        </div>
                      </dl>

                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => openTicket(p.symbol, p.assetType)}
                          className="h-9 flex-1 rounded-lg bg-surface-3 text-sm font-semibold text-zinc-200 hover:bg-tint-hover"
                        >
                          Trade
                        </button>
                        <button
                          onClick={() => closePosition(p.symbol, p.assetType, p.quantity)}
                          disabled={isPending}
                          className="h-9 flex-1 rounded-lg bg-red-500/10 text-sm font-semibold text-rose-300 hover:bg-red-500/20 disabled:opacity-50"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* md+ : the full table */}
                <div className="hidden md:block">
                  <Table headers={[
                    <SortHead key="s" k="symbol">Symbol</SortHead>, "Qty", "Avg Cost", "Price",
                    <SortHead key="d" k="dayChangePercent">Day</SortHead>, "Mkt Value",
                    <SortHead key="p" k="unrealizedPnl">Unrealized P&L</SortHead>,
                    <SortHead key="w" k="portfolioWeight">% Port</SortHead>, "",
                  ]}>
                    {sortedPositions.map((p) => (
                      <tr key={p.symbol} className="border-t border-hairline hover:bg-tint">
                        <Td><Link href={`/stocks/${p.symbol}`} className="font-bold text-gray-100 hover:text-accent-ink">{p.symbol}</Link>{p.quantity < 0 && <span className="ml-2 rounded bg-red-500/10 px-1.5 py-0.5 text-[10px] font-bold text-rose-400">SHORT</span>}</Td>
                        <Td mono>{fmtQty(p.quantity)}</Td>
                        <Td mono>{fmtUSD(p.avgCost)}</Td>
                        <Td mono>{fmtUSD(p.price)}</Td>
                        <Td mono className={pnlColor(p.dayChangePercent)}>{fmtPct(p.dayChangePercent)}</Td>
                        <Td mono>{fmtUSD(Math.abs(p.marketValue))}</Td>
                        <Td mono className={pnlColor(p.unrealizedPnl)}>{fmtUSD(p.unrealizedPnl)} ({fmtPct(p.unrealizedPnlPercent)})</Td>
                        <Td mono>{p.portfolioWeight.toFixed(1)}%</Td>
                        <Td>
                          <div className="flex justify-end gap-1">
                            <button onClick={() => openTicket(p.symbol, p.assetType)} className="rounded bg-surface-3 px-2 py-1.5 text-xs text-zinc-200 hover:bg-tint-hover">Trade</button>
                            <button onClick={() => closePosition(p.symbol, p.assetType, p.quantity)} disabled={isPending} className="rounded bg-red-500/10 px-2 py-1.5 text-xs text-rose-300 hover:bg-red-500/20 disabled:opacity-50">Close</button>
                          </div>
                        </Td>
                      </tr>
                    ))}
                  </Table>
                </div>
              </>
            )}
          </TabsContent>

          {/* ── Open orders ── */}
          <TabsContent value="orders" className="mt-4">
            {snap.openOrders.length === 0 ? (
              <Empty text="No open orders." />
            ) : (
              <>
                <div className="space-y-2 md:hidden">
                  {snap.openOrders.map((o) => (
                    <div key={o.id} className="rounded-xl border border-hairline bg-surface-1 p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="font-bold text-gray-100">{o.symbol}</span>
                          <span className={`ml-2 text-xs font-semibold ${o.side === "buy" ? "text-emerald-400" : "text-rose-400"}`}>
                            {o.side.toUpperCase()}
                          </span>
                          <div className="mt-0.5 text-xs capitalize text-zinc-500">
                            {o.type} · {o.timeInForce.toUpperCase()}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-sm text-zinc-200">{fmtQty(o.quantity)}</div>
                          <div className="font-mono text-xs text-zinc-500">
                            {o.type === "limit" ? fmtUSD(o.limitPrice) : o.type === "stop" ? fmtUSD(o.stopPrice) : "market"}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => cancel(o.id)}
                        disabled={isPending}
                        className="mt-3 h-9 w-full rounded-lg bg-surface-3 text-sm font-semibold text-zinc-200 hover:bg-tint-hover disabled:opacity-50"
                      >
                        Cancel order
                      </button>
                    </div>
                  ))}
                </div>

                <div className="hidden md:block">
                  <Table headers={["Symbol", "Side", "Type", "Qty", "Trigger", "TIF", ""]}>
                    {snap.openOrders.map((o) => (
                      <tr key={o.id} className="border-t border-hairline hover:bg-tint">
                        <Td><span className="font-bold text-gray-100">{o.symbol}</span></Td>
                        <Td className={o.side === "buy" ? "text-emerald-400" : "text-rose-400"}>{o.side.toUpperCase()}</Td>
                        <Td className="capitalize">{o.type}</Td>
                        <Td mono>{fmtQty(o.quantity)}</Td>
                        <Td mono>{o.type === "limit" ? fmtUSD(o.limitPrice) : o.type === "stop" ? fmtUSD(o.stopPrice) : "—"}</Td>
                        <Td className="uppercase">{o.timeInForce}</Td>
                        <Td><div className="flex justify-end"><button onClick={() => cancel(o.id)} disabled={isPending} className="rounded bg-surface-3 px-2 py-1.5 text-xs text-zinc-200 hover:bg-tint-hover disabled:opacity-50">Cancel</button></div></Td>
                      </tr>
                    ))}
                  </Table>
                </div>
              </>
            )}
          </TabsContent>

          {/* ── History ── */}
          <TabsContent value="history" className="mt-4">
            {snap.recentTrades.length === 0 ? (
              <Empty text="No trades yet." />
            ) : (
              <>
                {/* The list below is the 50 most recent, capped server-side.
                    Saying so is the honest framing for the export button next
                    to it — otherwise a full history looks like a duplicate of
                    what is already on screen. */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-zinc-500">
                    {snap.recentTrades.length >= HISTORY_PAGE_SIZE
                      ? `Showing your ${HISTORY_PAGE_SIZE} most recent trades`
                      : `${snap.recentTrades.length} trade${snap.recentTrades.length === 1 ? "" : "s"}`}
                  </span>
                  <ExportTradesButton />
                </div>

                <div className="space-y-2 md:hidden">
                  {snap.recentTrades.map((t) => (
                    <div key={t.id} className="rounded-xl border border-hairline bg-surface-1 p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="font-bold text-gray-100">{t.symbol}</span>
                          <span className={`ml-2 text-xs font-semibold ${t.side === "buy" ? "text-emerald-400" : "text-rose-400"}`}>
                            {t.side.toUpperCase()}
                          </span>
                          <div className="mt-0.5 text-xs text-zinc-500">
                            {new Date(t.executedAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="font-mono text-sm text-zinc-200">{fmtQty(t.quantity)} @ {fmtUSD(t.price)}</div>
                          {t.realizedPnl ? (
                            <div className={`font-mono text-xs ${pnlColor(t.realizedPnl)}`}>{fmtUSD(t.realizedPnl)}</div>
                          ) : null}
                        </div>
                      </div>

                      {editingNote === t.id ? (
                        <div className="mt-3 border-t border-hairline pt-3">
                          <TradeNote
                            initial={t.note}
                            onSave={(note) => annotate(t.id, note)}
                            onCancel={() => setEditingNote(null)}
                          />
                        </div>
                      ) : (
                        <NoteAffordance note={t.note} onEdit={() => setEditingNote(t.id)} />
                      )}
                    </div>
                  ))}
                </div>

                <div className="hidden md:block">
                  <Table headers={["Date", "Symbol", "Side", "Qty", "Price", "Realized P&L", ""]}>
                    {snap.recentTrades.map((t) => (
                      <React.Fragment key={t.id}>
                        {/* The note is a spanning row underneath rather than a
                            seventh column: a paragraph in a 36rem-min table
                            would crush the numeric columns it sits beside. Only
                            the top-border is on the trade row, so the pair
                            reads as one record. */}
                        <tr className="border-t border-hairline hover:bg-tint">
                          <Td className="text-zinc-400">{new Date(t.executedAt).toLocaleString()}</Td>
                          <Td><span className="font-bold text-gray-100">{t.symbol}</span></Td>
                          <Td className={t.side === "buy" ? "text-emerald-400" : "text-rose-400"}>{t.side.toUpperCase()}</Td>
                          <Td mono>{fmtQty(t.quantity)}</Td>
                          <Td mono>{fmtUSD(t.price)}</Td>
                          <Td mono className={pnlColor(t.realizedPnl)}>{t.realizedPnl ? fmtUSD(t.realizedPnl) : "—"}</Td>
                          <Td>
                            <div className="flex justify-end">
                              <button
                                onClick={() => setEditingNote(editingNote === t.id ? null : t.id)}
                                aria-label={t.note ? `Edit note on ${t.symbol} trade` : `Add note to ${t.symbol} trade`}
                                aria-expanded={editingNote === t.id}
                                className={`rounded p-1.5 hover:bg-surface-3 ${t.note ? "text-accent-ink" : "text-zinc-500 hover:text-zinc-300"}`}
                              >
                                <NotebookPen className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </Td>
                        </tr>
                        {(editingNote === t.id || t.note) && (
                          <tr>
                            <td colSpan={7} className="px-3 pb-3 align-top">
                              {editingNote === t.id ? (
                                <TradeNote
                                  initial={t.note}
                                  onSave={(note) => annotate(t.id, note)}
                                  onCancel={() => setEditingNote(null)}
                                />
                              ) : (
                                <p className="max-w-prose whitespace-pre-wrap border-l-2 border-hairline-strong pl-3 text-xs leading-relaxed text-zinc-400">
                                  {t.note}
                                </p>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </Table>
                </div>
              </>
            )}
          </TabsContent>

          {/* ── Leaderboard ── */}
          <TabsContent value="leaderboard" className="mt-4">
            {initialLeaderboard.length === 0 ? (
              <Empty text="No ranked traders yet — be the first!" />
            ) : (
              <Table headers={["Rank", "Trader", "Equity", "Return"]}>
                {initialLeaderboard.map((e) => (
                  <tr key={e.rank} className={`border-t border-hairline ${e.isCurrentUser ? "bg-yellow-500/5" : "hover:bg-tint"}`}>
                    <Td><span className="inline-flex items-center gap-1 font-bold text-gray-100">{e.rank <= 3 && <Trophy className="h-3.5 w-3.5 text-accent-ink" />}{e.rank}</span></Td>
                    <Td className="max-w-[12ch] truncate sm:max-w-none">{e.name}{e.isCurrentUser && <span className="ml-2 text-[10px] text-accent-ink">(you)</span>}</Td>
                    <Td mono>{fmtUSD(e.equity)}</Td>
                    <Td mono className={pnlColor(e.totalReturnPercent)}>{fmtPct(e.totalReturnPercent)}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Replaces window.confirm(), which is unstyled, unbranded and blocks the
          main thread. */}
      <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset paper account?</AlertDialogTitle>
            <AlertDialogDescription>
              This returns your balance to $100,000 and permanently clears all
              positions, open orders and trade history. It can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep my account</AlertDialogCancel>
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

function Table({ headers, children }: { headers: React.ReactNode[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-hairline bg-surface-1">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            {headers.map((h, i) => <th key={i} scope="col" className={`px-3 py-2.5 font-medium ${i >= 1 ? "text-right" : ""}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Td({ children, mono, className = "" }: { children: React.ReactNode; mono?: boolean; className?: string }) {
  return <td className={`px-3 py-2.5 text-right ${mono ? "font-mono" : ""} ${className} text-zinc-200 first:text-left`}>{children}</td>;
}

/**
 * Downloads the full trade history as a CSV.
 *
 * The file is built on the server and handed back as a string rather than
 * streamed from a route: it is small, it is already behind a session-resolving
 * server action, and a download route would need its own auth gate.
 */
function ExportTradesButton() {
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const result = await exportTrades();
      if (!result.success) {
        toast.error(result.error || "Export failed");
        return;
      }
      // The BOM is what stops Excel on Windows reading a note's curly quotes
      // and emoji as mojibake.
      const blob = new Blob([UTF8_BOM + result.data.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.data.filename;
      a.click();
      // Revoked on the next frame, not immediately: Safari has not started
      // reading the blob by the time click() returns.
      requestAnimationFrame(() => URL.revokeObjectURL(url));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      onClick={download}
      disabled={busy}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-hairline-strong px-3 text-xs font-semibold text-zinc-300 hover:text-gray-100 disabled:opacity-50"
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
      Export CSV
    </button>
  );
}

/**
 * The read state of a trade note on mobile: the note itself if there is one,
 * otherwise a quiet prompt. Both are the same button, because tapping a note to
 * change it is the obvious gesture and a separate pencil on a 375px card is one
 * target too many.
 */
function NoteAffordance({ note, onEdit }: { note?: string; onEdit: () => void }) {
  if (!note) {
    return (
      <button
        onClick={onEdit}
        className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-accent-ink"
      >
        <NotebookPen className="h-3 w-3" /> Add note
      </button>
    );
  }
  return (
    <button
      onClick={onEdit}
      aria-label="Edit trade note"
      className="mt-3 block w-full border-t border-hairline pt-3 text-left"
    >
      <span className="block whitespace-pre-wrap text-xs leading-relaxed text-zinc-400">{note}</span>
    </button>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-xl border border-hairline bg-surface-1 py-12 text-center text-sm text-zinc-500">{text}</div>;
}
