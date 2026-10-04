"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BriefcaseBusiness, RefreshCw, WalletCards, X } from "lucide-react";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import SymbolIcon from "@/components/trade/SymbolIcon";
import { fmtPct, fmtQty, fmtUSD, pnlColor } from "@/components/trade/format";
import type { AssetType } from "@/lib/paper-trading/engine";
import AllocationDonut from "@/components/trade/AllocationDonut";
import CorrelationMatrix from "@/components/trade/CorrelationMatrix";
import { usePositionAnalytics } from "@/lib/analytics/usePositionAnalytics";
import EarningsBadge from "@/components/market/EarningsBadge";

type HoldingsView = "position" | "price" | "performance" | "financials" | "risk" | "technicals";

interface WorkstationPortfolioProps {
  activeSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onClose?: () => void;
  compact?: boolean;
}

export default function WorkstationPortfolio({ activeSymbol, onSelectSymbol, onClose, compact = false }: WorkstationPortfolioProps) {
  const { authenticated, snapshot, isPending, refresh, openTicket } = usePaperTrading();
  const [tab, setTab] = useState<"overview" | "holdings">("overview");
  const [holdingsView, setHoldingsView] = useState<HoldingsView>("position");
  const valuation = snapshot?.valuation;
  const positions = useMemo(() => [...(valuation?.positions ?? [])].sort((a, b) => Math.abs(b.marketValue) - Math.abs(a.marketValue)), [valuation?.positions]);
  const { analytics, loading: analyticsLoading } = usePositionAnalytics(positions);
  const gain = valuation ? valuation.equity - valuation.startingCash : 0;
  const returnPct = valuation?.totalReturnPercent ?? 0;

  return <section className="flex h-full min-h-0 w-full flex-col bg-[var(--neu-bg)] text-text-primary" aria-label="Paper portfolio">
    <header className={`shrink-0 border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] ${compact ? "px-2.5 py-2" : "px-4 py-3"}`}>
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-blue-500/20 neu-inset-sm text-blue-500"><BriefcaseBusiness className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1"><h2 className="truncate text-[13px] font-semibold text-text-primary">Paper portfolio</h2><p className="text-[9px] uppercase tracking-[0.14em] text-text-muted">Live account overview</p></div>
        <button type="button" onClick={refresh} disabled={isPending || !authenticated} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--neu-rim-dark)] neu-btn text-text-muted hover:text-text-primary disabled:opacity-40" title="Refresh portfolio"><RefreshCw className={`h-3.5 w-3.5 ${isPending ? "animate-spin" : ""}`} /></button>
        {onClose && <button type="button" onClick={onClose} className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--neu-rim-dark)] neu-btn text-text-muted hover:text-text-primary" title="Close portfolio"><X className="h-3.5 w-3.5" /></button>}
      </div>
      <div className="mt-3 flex p-1 gap-1.5 rounded-xl border border-[var(--neu-rim-dark)] neu-inset-sm bg-[var(--neu-surface-sunken)]">
        {(["overview", "holdings"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={`flex-1 py-1.5 text-[11px] rounded-lg capitalize transition-all cursor-pointer ${
              tab === value
                ? "bg-white dark:bg-[var(--neu-surface-raised)] text-slate-900 dark:text-zinc-100 font-bold shadow-xs border border-slate-200/80 dark:border-[var(--neu-rim)]"
                : "bg-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 font-medium"
            }`}
          >
            {value}{value === "holdings" && positions.length > 0 ? ` (${positions.length})` : ""}
          </button>
        ))}
      </div>
    </header>

    {!authenticated ? <div className="flex flex-1 flex-col items-center justify-center px-6 text-center"><WalletCards className="h-8 w-8 text-blue-500" /><h3 className="mt-3 text-sm font-semibold">Sign in to view your portfolio</h3><p className="mt-1 max-w-56 text-[11px] leading-4 text-text-muted">Your paper positions and account overview will appear here.</p><Link href="/sign-in" className="mt-4 rounded-xl neu-btn neu-convex bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-md">Sign in</Link></div>
    : !snapshot || !valuation ? <div className="flex flex-1 items-center justify-center"><div className="text-center text-[11px] text-text-muted"><RefreshCw className="mx-auto mb-2 h-5 w-5 animate-spin text-blue-500" />Loading portfolio</div></div>
    : tab === "overview" ? <div className="custom-scrollbar flex-1 space-y-3 overflow-y-auto p-3">
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col justify-between rounded-xl border border-[var(--neu-rim-dark)] neu-card-sm p-3"><p className="text-[11px] font-medium text-foreground">Portfolio value</p><div><p className={`${compact ? "text-base" : "text-lg"} mt-2 truncate font-sans font-semibold tracking-tight text-foreground`}>{fmtUSD(valuation.equity)}</p><p className="mt-1 truncate text-[9px] text-zinc-500">Cash {fmtUSD(valuation.cash)}</p></div></div>
        <div className="flex min-w-0 flex-col justify-between rounded-xl border border-[var(--neu-rim-dark)] neu-card-sm p-3"><p className="text-[11px] font-medium text-foreground">Unrealized gain</p><div><p className={`${compact ? "text-base" : "text-lg"} mt-2 truncate font-sans font-semibold tracking-tight ${pnlColor(valuation.totalUnrealizedPnl)}`}>{valuation.totalUnrealizedPnl >= 0 ? "+" : ""}{fmtUSD(valuation.totalUnrealizedPnl)}</p><p className={`mt-1 truncate text-[9px] ${pnlColor(returnPct)}`}><span className="text-zinc-500">Total return </span>{returnPct >= 0 ? "+" : ""}{fmtPct(returnPct)}</p></div></div>
      </div>
      <div className={compact ? "min-h-[278px]" : "min-h-[280px]"}>
        <AllocationDonut positions={positions} cash={valuation.cash} analytics={analytics} compact={compact} />
      </div>
      {analyticsLoading && positions.length > 0 && <p className="px-1 text-[9px] text-text-muted">Updating industry and correlation data…</p>}
      <CorrelationMatrix analytics={analytics} />
      <div className="rounded-xl border border-[var(--neu-rim-dark)] neu-card-sm p-3">
        <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Trading stats</h3>
        <div className="grid grid-cols-2 gap-x-3 gap-y-3">
          <Stat label="Realized P&L" value={`${(snapshot.stats?.realizedTotal ?? 0) >= 0 ? "+" : ""}${fmtUSD(snapshot.stats?.realizedTotal ?? 0)}`} tone={pnlColor(snapshot.stats?.realizedTotal ?? 0)} />
          <Stat label="Unrealized P&L" value={`${valuation.totalUnrealizedPnl >= 0 ? "+" : ""}${fmtUSD(valuation.totalUnrealizedPnl)}`} tone={pnlColor(valuation.totalUnrealizedPnl)} />
          <Stat label="Total Return" value={`${returnPct >= 0 ? "+" : ""}${fmtPct(returnPct)}`} tone={pnlColor(returnPct)} />
          <Stat label="Max Drawdown" value={snapshot.drawdown?.maxDrawdownPercent ? `-${snapshot.drawdown.maxDrawdownPercent.toFixed(1)}%` : "0.0%"} tone="text-rose-500" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <Metric label="Buying power" value={fmtUSD(valuation.buyingPower)} />
        <Metric label="Unrealized P&L" value={`${valuation.totalUnrealizedPnl >= 0 ? "+" : ""}${fmtUSD(valuation.totalUnrealizedPnl)}`} tone={pnlColor(valuation.totalUnrealizedPnl)} />
        <Metric label="Long exposure" value={fmtUSD(valuation.longMarketValue)} />
        <Metric label="Short exposure" value={fmtUSD(valuation.shortMarketValue)} />
        <Metric label="Account gain" value={`${gain >= 0 ? "+" : ""}${fmtUSD(gain)}`} tone={pnlColor(gain)} />
        <Metric label="Open orders" value={String(snapshot.openOrders.length)} />
      </div>
      {valuation.marginCall && <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2.5 text-[10px] font-medium text-rose-500">Margin maintenance requirement has been breached.</div>}
    </div>
    : <div className="custom-scrollbar flex-1 overflow-y-auto px-3">
      <div className="py-4">
        <h3 className="text-[15px] font-bold text-foreground">Total holdings</h3>
        <div className="no-scrollbar mt-3 flex items-center gap-1 overflow-x-auto p-1 rounded-xl border border-[var(--neu-rim-dark)]/40 neu-inset-sm bg-[var(--neu-surface-sunken)] text-[12px] font-medium">
          {(["position", "price", "performance", "financials", "risk", "technicals"] as const).map((view) => (
            <button
              key={view}
              type="button"
              onClick={() => setHoldingsView(view)}
              className={`whitespace-nowrap capitalize px-2.5 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${
                holdingsView === view
                  ? "bg-white dark:bg-[var(--neu-surface-raised)] text-slate-900 dark:text-zinc-100 font-bold shadow-xs border border-slate-200/80 dark:border-[var(--neu-rim)]"
                  : "bg-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 font-medium"
              }`}
            >
              {view}
            </button>
          ))}
        </div>
      </div>
      {positions.length === 0 ? <div className="py-8 text-center text-[13px] text-zinc-500">No active holdings</div>
      : <div className="no-scrollbar w-full overflow-x-auto pb-4">
        <table className="w-full whitespace-nowrap text-left text-[12px]">
          <thead className="sticky top-0 z-10 bg-[var(--neu-surface)] text-zinc-400 border-b border-[var(--neu-rim-dark)]"><tr><th className="py-2.5 font-medium px-2">Symbol <span className="ml-1 text-[10px] font-mono">({positions.length})</span></th>{holdingsView === "position" && <><th className="py-2.5 text-right font-medium">Allocation</th><th className="py-2.5 text-right font-medium">Qty</th><th className="py-2.5 text-right font-medium">Avg price</th><th className="py-2.5 pr-2 text-right font-medium">Action</th></>}{holdingsView === "price" && <><th className="py-2.5 text-right font-medium">Market Price</th><th className="py-2.5 text-right font-medium">Day Change</th><th className="py-2.5 pr-2 text-right font-medium">Market Value</th></>}{holdingsView === "performance" && <><th className="py-2.5 text-right font-medium">Cost Basis</th><th className="py-2.5 text-right font-medium">Unrealized P&amp;L</th><th className="py-2.5 pr-2 text-right font-medium">Return %</th></>}{holdingsView === "financials" && <><th className="py-2.5 text-right font-medium">Mkt Cap</th><th className="py-2.5 text-right font-medium">P/E</th><th className="py-2.5 pr-2 text-right font-medium">Yield</th></>}{holdingsView === "risk" && <><th className="py-2.5 text-right font-medium">Weight</th><th className="py-2.5 text-right font-medium">Beta</th><th className="py-2.5 pr-2 text-right font-medium">VaR (95%)</th></>}{holdingsView === "technicals" && <><th className="py-2.5 text-right font-medium">RSI</th><th className="py-2.5 text-right font-medium">MACD</th><th className="py-2.5 pr-2 text-right font-medium">Trend</th></>}</tr></thead>
          <tbody className="divide-y divide-[var(--neu-rim-dark)]/50">{positions.map((position) => {
            const selected = position.symbol.toUpperCase() === activeSymbol.toUpperCase();
            const fund = analytics?.positions?.[position.symbol]?.fundamentals;
            const risk = analytics?.positions?.[position.symbol]?.risk;
            const tech = analytics?.positions?.[position.symbol]?.technicals;
            return <tr key={position.symbol} onClick={() => onSelectSymbol(position.symbol)} className={`cursor-pointer transition-colors ${selected ? "bg-blue-500/[0.08]" : "hover:bg-[var(--neu-surface-raised)]"}`}>
              <td className="py-2.5 pr-4 px-2"><div className="flex items-center gap-2"><SymbolIcon symbol={position.symbol} type={position.assetType} /><span className="font-medium text-foreground">{position.symbol}</span>{position.assetType === "stock" && <EarningsBadge symbol={position.symbol} />}</div></td>
              {holdingsView === "position" && <><td className="px-2 py-2.5 text-right font-medium text-foreground">{position.portfolioWeight.toFixed(2)}%</td><td className={`px-2 py-2.5 text-right font-mono font-medium ${position.quantity < 0 ? "text-rose-400" : "text-foreground"}`}>{position.quantity < 0 ? "SHORT " : ""}{fmtQty(Math.abs(position.quantity))}</td><td className="px-2 py-2.5 text-right font-medium text-foreground">{(position.avgCostNative ?? position.avgCost ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px] text-muted-foreground">{position.currency}</span></td><td className="py-2.5 pl-2 pr-2 text-right"><button type="button" onClick={(event) => { event.stopPropagation(); openTicket(position.symbol, position.assetType as AssetType, { presentation: "dock", side: position.quantity > 0 ? "sell" : "buy", initialQuantity: Math.abs(position.quantity), initialType: "market" }); }} className="rounded-lg border border-rose-500/30 neu-btn px-2.5 py-0.5 text-[11px] font-semibold text-rose-400 transition-colors hover:text-rose-300">Close</button></td></>}
              {holdingsView === "price" && <><td className="px-2 py-2.5 text-right font-medium text-foreground">{position.priceNative.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px] text-muted-foreground">{position.currency}</span></td><td className={`px-2 py-2.5 text-right font-medium ${pnlColor(position.dayChangePercent)}`}>{position.dayChangePercent >= 0 ? "+" : ""}{fmtPct(position.dayChangePercent)}</td><td className="py-2.5 pl-2 pr-2 text-right font-medium text-foreground">{fmtUSD(position.marketValue)}</td></>}
              {holdingsView === "performance" && <><td className="px-2 py-2.5 text-right font-medium text-foreground">{fmtUSD(Math.abs(position.costBasisUsd ?? position.quantity * (position.avgCostNative ?? position.avgCost ?? 0)))}</td><td className={`px-2 py-2.5 text-right font-medium ${pnlColor(position.unrealizedPnl)}`}>{position.unrealizedPnl >= 0 ? "+" : ""}{fmtUSD(position.unrealizedPnl)}</td><td className={`py-2.5 pl-2 pr-2 text-right font-medium ${pnlColor(position.unrealizedPnlPercent)}`}>{position.unrealizedPnlPercent >= 0 ? "+" : ""}{fmtPct(position.unrealizedPnlPercent)}</td></>}
              {holdingsView === "financials" && <><td className="px-2 py-2.5 text-right font-medium text-foreground">{fund?.marketCap ? `$${(fund.marketCap / 1e9).toFixed(1)}B` : "Unavailable"}</td><td className="px-2 py-2.5 text-right font-medium text-foreground">{fund?.assetClass === "crypto" ? "N/A" : fund?.peRatio?.toFixed(1) ?? "Unavailable"}</td><td className="py-2.5 pl-2 pr-2 text-right font-medium text-foreground">{fund?.assetClass === "crypto" ? "N/A" : fund?.dividendYield ? `${(fund.dividendYield * 100).toFixed(2)}%` : "Unavailable"}</td></>}
              {holdingsView === "risk" && <><td className="px-2 py-2.5 text-right font-medium text-foreground">{position.portfolioWeight.toFixed(2)}%</td><td className="px-2 py-2.5 text-right font-medium text-foreground">{risk?.beta?.value?.toFixed(2) ?? "—"}</td><td className="py-2.5 pl-2 pr-2 text-right font-medium text-rose-500/80">{risk?.positionVaR95?.value != null ? fmtUSD(risk.positionVaR95.value) : "—"}</td></>}
              {holdingsView === "technicals" && <><td className={`px-2 py-2.5 text-right font-medium ${tech?.rsi14 && tech.rsi14 > 70 ? "text-rose-500/80" : tech?.rsi14 && tech.rsi14 < 30 ? "text-emerald-500/80" : "text-foreground"}`}>{tech?.rsi14?.toFixed(1) ?? "—"}</td><td className={`px-2 py-2.5 text-right font-medium ${tech?.macd ? tech.macd.histogram > 0 ? "text-emerald-500/80" : "text-rose-500/80" : "text-foreground"}`}>{tech?.macd ? tech.macd.histogram > 0 ? "Bull" : "Bear" : "—"}</td><td className={`py-2.5 pl-2 pr-2 text-right font-medium ${tech?.trend === "Bullish" ? "text-emerald-500/80" : tech?.trend === "Bearish" ? "text-rose-500/80" : "text-zinc-400"}`}>{tech?.trend ?? "—"}</td></>}
            </tr>;
          })}</tbody>
        </table>
      </div>}
    </div>}
  </section>;
}

function Metric({ label, value, tone = "text-text-primary" }: { label: string; value: string; tone?: string }) {
  return <div className="rounded-xl border border-[var(--neu-rim-dark)] neu-inset-sm p-2.5"><p className="text-[8px] uppercase tracking-wider text-text-muted">{label}</p><p className={`mt-1 truncate font-mono text-[11px] font-semibold ${tone}`}>{value}</p></div>;
}

function Stat({ label, value, tone = "text-foreground" }: { label: string; value: string; tone?: string }) {
  return <div><p className="text-[9px] font-medium text-zinc-500">{label}</p><p className={`mt-0.5 truncate text-[12px] font-semibold ${tone}`}>{value}</p></div>;
}
