"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import type { PortfolioSnapshot, LeaderboardEntry } from "@/lib/paper-trading/types";
import { fmtUSD, fmtPct, fmtQty, pnlColor } from "@/components/trade/format";
import { Plus, RotateCcw, TrendingUp, AlertTriangle, Trophy } from "lucide-react";

function StatCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <div className="rounded-xl bg-zinc-800/40 border border-zinc-700/40 p-4">
      <div className="text-xs text-zinc-500 mb-1">{label}</div>
      <div className={`text-xl font-bold font-mono ${tone ?? "text-white"}`}>{value}</div>
      {sub && <div className={`text-xs mt-0.5 ${tone ?? "text-zinc-400"}`}>{sub}</div>}
    </div>
  );
}

export default function TradeDashboard({
  initialSnapshot,
  initialLeaderboard,
}: {
  initialSnapshot: PortfolioSnapshot;
  initialLeaderboard: LeaderboardEntry[];
}) {
  const { snapshot, seed, openTicket, cancel, reset, submitOrder, isPending } = usePaperTrading();

  useEffect(() => { seed(initialSnapshot); }, [initialSnapshot, seed]);

  const snap = snapshot ?? initialSnapshot;

  if (!snap.authenticated) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/20 mb-5">
          <TrendingUp className="h-8 w-8 text-amber-500" />
        </div>
        <h2 className="text-xl font-semibold text-white mb-2">Paper Trading is for members</h2>
        <p className="text-sm text-zinc-400 max-w-sm mb-6">
          Sign in to get a $100,000 virtual account and practice trading stocks & crypto with real prices.
        </p>
        <Button asChild className="bg-amber-500 hover:bg-amber-600 text-black font-bold">
          <Link href="/sign-in">Sign In</Link>
        </Button>
      </div>
    );
  }

  const v = snap.valuation;
  const onReset = async () => {
    if (window.confirm("Reset your paper account back to $100,000? This clears all positions, orders and history.")) {
      await reset();
    }
  };
  const closePosition = (symbol: string, assetType: "stock" | "crypto", quantity: number) =>
    submitOrder({ symbol, assetType, side: quantity > 0 ? "sell" : "buy", type: "market", quantity: Math.abs(quantity) });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white">Paper Trading</h1>
          <p className="text-sm text-zinc-400">Virtual $100,000 account · real-time prices</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => openTicket()} className="bg-amber-500 hover:bg-amber-600 text-black font-bold">
            <Plus className="h-4 w-4 mr-1" /> New Order
          </Button>
          <Button onClick={onReset} variant="ghost" className="text-zinc-400 hover:text-rose-400 border border-zinc-700/50">
            <RotateCcw className="h-4 w-4 mr-1" /> Reset
          </Button>
        </div>
      </div>

      {v?.marginCall && (
        <div className="flex items-center gap-2 rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-sm text-rose-300">
          <AlertTriangle className="h-4 w-4" /> Margin call — positions may be liquidated to restore the maintenance requirement.
        </div>
      )}

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Equity (net liq.)" value={fmtUSD(v?.equity)} />
        <StatCard
          label="Total Return"
          value={fmtPct(v?.totalReturnPercent)}
          tone={pnlColor(v?.totalReturnPercent)}
          sub={v ? fmtUSD(v.equity - v.startingCash) : undefined}
        />
        <StatCard label="Cash" value={fmtUSD(v?.cash)} />
        <StatCard label="Buying Power" value={fmtUSD(v?.buyingPower)} />
      </div>

      {/* Tabs */}
      <Tabs defaultValue="positions" className="w-full">
        <TabsList className="bg-zinc-800/60">
          <TabsTrigger value="positions">Positions</TabsTrigger>
          <TabsTrigger value="orders">Open Orders ({snap.openOrders.length})</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="leaderboard">Leaderboard</TabsTrigger>
        </TabsList>

        {/* Positions */}
        <TabsContent value="positions" className="mt-4">
          {!v || v.positions.length === 0 ? (
            <Empty text="No open positions. Hit New Order to start." />
          ) : (
            <Table headers={["Symbol", "Qty", "Avg Cost", "Price", "Mkt Value", "Unrealized P&L", ""]}>
              {v.positions.map((p) => (
                <tr key={p.symbol} className="border-t border-zinc-800 hover:bg-zinc-800/30">
                  <Td><Link href={`/stocks/${p.symbol}`} className="font-bold text-white hover:text-amber-500">{p.symbol}</Link>{p.quantity < 0 && <span className="ml-2 text-[10px] font-bold text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded">SHORT</span>}</Td>
                  <Td mono>{fmtQty(p.quantity)}</Td>
                  <Td mono>{fmtUSD(p.avgCost)}</Td>
                  <Td mono>{fmtUSD(p.price)}</Td>
                  <Td mono>{fmtUSD(Math.abs(p.marketValue))}</Td>
                  <Td mono className={pnlColor(p.unrealizedPnl)}>{fmtUSD(p.unrealizedPnl)} ({fmtPct(p.unrealizedPnlPercent)})</Td>
                  <Td>
                    <div className="flex gap-1 justify-end">
                      <button onClick={() => openTicket(p.symbol, p.assetType)} className="text-xs px-2 py-1 rounded bg-zinc-700/50 hover:bg-zinc-700 text-zinc-200">Trade</button>
                      <button onClick={() => closePosition(p.symbol, p.assetType, p.quantity)} disabled={isPending} className="text-xs px-2 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 disabled:opacity-50">Close</button>
                    </div>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </TabsContent>

        {/* Open Orders */}
        <TabsContent value="orders" className="mt-4">
          {snap.openOrders.length === 0 ? (
            <Empty text="No open orders." />
          ) : (
            <Table headers={["Symbol", "Side", "Type", "Qty", "Trigger", "TIF", ""]}>
              {snap.openOrders.map((o) => (
                <tr key={o.id} className="border-t border-zinc-800 hover:bg-zinc-800/30">
                  <Td><span className="font-bold text-white">{o.symbol}</span></Td>
                  <Td className={o.side === "buy" ? "text-emerald-400" : "text-rose-400"}>{o.side.toUpperCase()}</Td>
                  <Td className="capitalize">{o.type}</Td>
                  <Td mono>{fmtQty(o.quantity)}</Td>
                  <Td mono>{o.type === "limit" ? fmtUSD(o.limitPrice) : o.type === "stop" ? fmtUSD(o.stopPrice) : "—"}</Td>
                  <Td className="uppercase">{o.timeInForce}</Td>
                  <Td><div className="flex justify-end"><button onClick={() => cancel(o.id)} disabled={isPending} className="text-xs px-2 py-1 rounded bg-zinc-700/50 hover:bg-zinc-700 text-zinc-200 disabled:opacity-50">Cancel</button></div></Td>
                </tr>
              ))}
            </Table>
          )}
        </TabsContent>

        {/* History */}
        <TabsContent value="history" className="mt-4">
          {snap.recentTrades.length === 0 ? (
            <Empty text="No trades yet." />
          ) : (
            <Table headers={["Date", "Symbol", "Side", "Qty", "Price", "Realized P&L"]}>
              {snap.recentTrades.map((t) => (
                <tr key={t.id} className="border-t border-zinc-800 hover:bg-zinc-800/30">
                  <Td className="text-zinc-400">{new Date(t.executedAt).toLocaleString()}</Td>
                  <Td><span className="font-bold text-white">{t.symbol}</span></Td>
                  <Td className={t.side === "buy" ? "text-emerald-400" : "text-rose-400"}>{t.side.toUpperCase()}</Td>
                  <Td mono>{fmtQty(t.quantity)}</Td>
                  <Td mono>{fmtUSD(t.price)}</Td>
                  <Td mono className={pnlColor(t.realizedPnl)}>{t.realizedPnl ? fmtUSD(t.realizedPnl) : "—"}</Td>
                </tr>
              ))}
            </Table>
          )}
        </TabsContent>

        {/* Leaderboard */}
        <TabsContent value="leaderboard" className="mt-4">
          {initialLeaderboard.length === 0 ? (
            <Empty text="No ranked traders yet — be the first!" />
          ) : (
            <Table headers={["Rank", "Trader", "Equity", "Return"]}>
              {initialLeaderboard.map((e) => (
                <tr key={e.rank} className={`border-t border-zinc-800 ${e.isCurrentUser ? "bg-amber-500/5" : "hover:bg-zinc-800/30"}`}>
                  <Td><span className="inline-flex items-center gap-1 font-bold text-white">{e.rank <= 3 && <Trophy className="h-3.5 w-3.5 text-amber-400" />}{e.rank}</span></Td>
                  <Td>{e.name}{e.isCurrentUser && <span className="ml-2 text-[10px] text-amber-400">(you)</span>}</Td>
                  <Td mono>{fmtUSD(e.equity)}</Td>
                  <Td mono className={pnlColor(e.totalReturnPercent)}>{fmtPct(e.totalReturnPercent)}</Td>
                </tr>
              ))}
            </Table>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Table({ headers, children }: { headers: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/40">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            {headers.map((h, i) => <th key={i} className={`px-3 py-2.5 font-medium ${i >= 1 ? "text-right" : ""}`}>{h}</th>)}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function Td({ children, mono, className = "" }: { children: React.ReactNode; mono?: boolean; className?: string }) {
  return <td className={`px-3 py-2.5 text-right ${mono ? "font-mono" : ""} ${className} first:text-left text-zinc-200`}>{children}</td>;
}

function Empty({ text }: { text: string }) {
  return <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 py-12 text-center text-sm text-zinc-500">{text}</div>;
}
