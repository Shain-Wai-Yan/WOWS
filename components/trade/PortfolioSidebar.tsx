"use client";

import React from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fmtUSD, fmtPct, fmtQty, pnlColor } from "@/components/trade/format";
import AllocationDonut from "@/components/trade/AllocationDonut";
import SymbolIcon from "@/components/trade/SymbolIcon";
import ExportTradesButton from "@/components/trade/ExportTradesButton";
import type { PortfolioSnapshot } from "@/lib/paper-trading/types";
import type { ValuedPosition } from "@/lib/paper-trading/engine";
import type { PortfolioAnalytics } from "@/lib/analytics/types";
import type { OpenTicketOptions } from "@/components/PaperTradingProvider";
import CorrelationMatrix from "@/components/trade/CorrelationMatrix";
import EarningsBadge from "@/components/market/EarningsBadge";

export type HoldingsTab = "position" | "price" | "performance" | "financials" | "risk" | "technicals";

interface PortfolioSidebarProps {
  initialView?: "overview" | "orders" | "holdings";
  snap: PortfolioSnapshot;
  v: PortfolioSnapshot["valuation"];
  sortedPositions: ValuedPosition[];
  activeHoldingsTab: HoldingsTab;
  setActiveHoldingsTab: (tab: HoldingsTab) => void;
  openTicket: (symbol?: string, assetType?: "stock" | "crypto", options?: OpenTicketOptions) => void;
  cancel: (id: string) => void;
  totalGainDollar: number;
  totalReturnPct: number;
}

export default function PortfolioSidebar({
  snap,
  initialView = "overview",
  v,
  sortedPositions,
  activeHoldingsTab,
  setActiveHoldingsTab,
  openTicket,
  cancel,
  totalGainDollar,
  totalReturnPct,
  analytics,
}: PortfolioSidebarProps & { analytics?: PortfolioAnalytics | null }) {
  return (
    <div id="paper-portfolio" className="flex scroll-mt-20 h-[720px] sm:h-[800px] lg:h-[860px] max-h-[860px] w-full shrink-0 flex-col rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-3.5 sm:p-5 shadow-sm neu-card overflow-hidden">
      {/* Sidebar Header: Portfolio Terminal */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--neu-rim-dark)] mb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
          </span>
          <h2 className="text-sm sm:text-[15px] font-bold tracking-tight text-text-primary">
            Portfolio Terminal
          </h2>
        </div>
        
        <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold text-text-secondary neu-inset-sm px-2.5 py-1 rounded-xl">
          <span className="text-amber-500">⚡</span> Desk <span className="bg-amber-500/20 text-amber-500 font-bold px-1.5 py-0.2 rounded-md text-[9px]">SIM</span>
        </div>
      </div>

      {/* Sidebar Tabs */}
      <Tabs defaultValue={initialView} className="flex flex-col flex-1 min-h-0 pt-1">
        <div className="mb-3">
          <TabsList className="grid h-auto w-full grid-cols-4 gap-1 rounded-xl neu-inset-sm p-1 bg-transparent">
            <TabsTrigger value="overview" className="rounded-lg py-1.5 text-[11px] sm:text-xs font-semibold text-text-muted transition-all data-[state=active]:neu-convex data-[state=active]:text-text-primary data-[state=active]:font-bold data-[state=active]:shadow-xs">
              Overview
            </TabsTrigger>
            <TabsTrigger value="holdings" className="rounded-lg py-1.5 text-[11px] sm:text-xs font-semibold text-text-muted transition-all data-[state=active]:neu-convex data-[state=active]:text-text-primary data-[state=active]:font-bold data-[state=active]:shadow-xs">
              Holdings {sortedPositions.length > 0 && <span className="ml-1 text-[10px] opacity-75">({sortedPositions.length})</span>}
            </TabsTrigger>
            <TabsTrigger value="orders" className="rounded-lg py-1.5 text-[11px] sm:text-xs font-semibold text-text-muted transition-all data-[state=active]:neu-convex data-[state=active]:text-text-primary data-[state=active]:font-bold data-[state=active]:shadow-xs">
              Orders {snap.openOrders.length > 0 && <span className="ml-1 text-amber-500 font-bold">({snap.openOrders.length})</span>}
            </TabsTrigger>
            <TabsTrigger value="history" className="rounded-lg py-1.5 text-[11px] sm:text-xs font-semibold text-text-muted transition-all data-[state=active]:neu-convex data-[state=active]:text-text-primary data-[state=active]:font-bold data-[state=active]:shadow-xs">
              Analysis
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Overview Tab */}
        <TabsContent value="overview" className="custom-scrollbar m-0 flex-1 min-h-0 overflow-y-auto p-0 pt-1 lg:pr-1">
          <div className="space-y-3 sm:space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <div className="flex flex-col justify-between rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)]/40 p-3 sm:p-3.5">
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted sm:text-[11px]">Portfolio Value</div>
                <div>
                  <div className="font-mono text-base font-bold tracking-tight text-text-primary sm:text-xl">{fmtUSD(v?.equity)}</div>
                  <div className="mt-0.5 text-[9px] font-mono text-text-muted sm:text-[10px]">Cash {fmtUSD(v?.cash)}</div>
                </div>
              </div>
              <div className="flex flex-col justify-between rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)]/40 p-3 sm:p-3.5">
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-text-muted sm:text-[11px]">Unrealized Gain</div>
                <div>
                  <div className={`font-mono text-base font-bold tracking-tight sm:text-xl ${pnlColor(totalGainDollar)}`}>
                    {totalGainDollar >= 0 ? `+${fmtUSD(totalGainDollar)}` : fmtUSD(totalGainDollar)}
                  </div>
                  <div className={`mt-0.5 text-[9px] font-mono sm:text-[10px] ${pnlColor(totalReturnPct)}`}>
                    <span className="text-text-muted">Return</span> {totalGainDollar >= 0 ? "+" : ""}{fmtPct(totalReturnPct)}
                  </div>
                </div>
              </div>
            </div>

            <div className="min-h-[240px] w-full pb-2 sm:min-h-[280px] sm:pb-3">
              <AllocationDonut positions={v?.positions ?? []} cash={v?.cash ?? 0} analytics={analytics} />
            </div>

            <CorrelationMatrix analytics={analytics} />

            <div className="rounded-2xl neu-well border border-[var(--neu-rim-dark)]/50 p-4 shadow-xs">
              <h3 className="text-[10px] sm:text-[11px] font-bold text-text-muted uppercase tracking-wider mb-3">Trading & Risk Analytics</h3>
              <div className="grid grid-cols-2 gap-y-4 gap-x-4">
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Realized P&L</div>
                  <div className={`text-[14px] font-semibold ${pnlColor(snap.stats?.realizedTotal ?? 0)}`}>{snap.stats?.realizedTotal != null ? (snap.stats.realizedTotal >= 0 ? '+' : '') + fmtUSD(snap.stats.realizedTotal) : '—'}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Unrealized P&L</div>
                  <div className={`text-[14px] font-semibold ${pnlColor(totalGainDollar)}`}>{totalGainDollar >= 0 ? '+' : ''}{fmtUSD(totalGainDollar)}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Total Return</div>
                  <div className={`text-[14px] font-semibold ${pnlColor(totalReturnPct)}`}>{totalReturnPct >= 0 ? '+' : ''}{fmtPct(totalReturnPct)}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Max Drawdown</div>
                  <div className="text-[14px] font-semibold text-rose-500">{snap.drawdown?.maxDrawdownPercent ? `-${snap.drawdown.maxDrawdownPercent.toFixed(1)}%` : '0.0%'}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Best Trade</div>
                  <div className={`text-[14px] font-semibold ${pnlColor(snap.stats?.bestTrade ?? 0)}`}>{snap.stats?.bestTrade != null ? fmtUSD(snap.stats.bestTrade) : '—'}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Worst Trade</div>
                  <div className={`text-[14px] font-semibold ${pnlColor(snap.stats?.worstTrade ?? 0)}`}>{snap.stats?.worstTrade != null ? fmtUSD(snap.stats.worstTrade) : '—'}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Avg Win</div>
                  <div className="text-[14px] font-semibold text-emerald-500">{fmtUSD(snap.stats?.avgWin ?? 0)}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Avg Loss</div>
                  <div className="text-[14px] font-semibold text-rose-500">{fmtUSD(snap.stats?.avgLoss ?? 0)}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Expectancy</div>
                  <div className={`text-[14px] font-semibold ${pnlColor(snap.stats?.expectancy ?? 0)}`}>{fmtUSD(snap.stats?.expectancy ?? 0)}</div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5 whitespace-nowrap">
                    <Tooltip>
                      <TooltipTrigger className="cursor-help decoration-dashed underline underline-offset-2">Portfolio VaR</TooltipTrigger>
                      <TooltipContent side="bottom" className="w-64 p-3 bg-surface-2 border-hairline-strong shadow-lg">
                        <p className="font-semibold text-[13px] mb-1">Portfolio VaR (95%)</p>
                        <p className="text-xs text-zinc-400 leading-relaxed mb-2">
                          Uses today&apos;s portfolio weights applied to historical asset returns. This is an approximation and does not reconstruct past holdings.
                        </p>
                        {analytics?.portfolioRisk?.portfolioVaR95?.meta && (
                          <p className="text-[10px] text-zinc-500 border-t border-border/50 pt-2">
                            Method: {analytics.portfolioRisk.portfolioVaR95.meta.method}<br/>
                            Lookback: {analytics.portfolioRisk.portfolioVaR95.meta.requestedLookback} days
                          </p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <div className={`text-[14px] font-semibold text-rose-500/80`}>
                    {analytics?.portfolioRisk?.portfolioVaR95?.value != null ? fmtUSD(analytics.portfolioRisk.portfolioVaR95.value) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-zinc-500 mb-0.5 whitespace-nowrap">
                    <Tooltip>
                      <TooltipTrigger className="cursor-help decoration-dashed underline underline-offset-2">Sharpe Ratio</TooltipTrigger>
                      <TooltipContent side="bottom" className="w-64 p-3 bg-surface-2 border-hairline-strong shadow-lg">
                        <p className="font-semibold text-[13px] mb-1">Portfolio Sharpe Ratio</p>
                        <p className="text-xs text-zinc-400 leading-relaxed mb-2">
                          Current-weight historical approximation. Measures risk-adjusted historical return.
                        </p>
                        {analytics?.portfolioRisk?.portfolioSharpe?.meta && (
                          <p className="text-[10px] text-zinc-500 border-t border-border/50 pt-2">
                            Lookback: {analytics.portfolioRisk.portfolioSharpe.meta.requestedLookback} days
                          </p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <div className={`text-[14px] font-semibold text-foreground`}>
                    {analytics?.portfolioRisk?.portfolioSharpe?.value?.toFixed(2) ?? '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* Holdings Tab */}
        <TabsContent value="holdings" className="flex-1 min-h-0 overflow-y-auto m-0 p-0 pr-1 custom-scrollbar">
          <div className="py-2.5 sm:py-3">
            <h3 className="text-sm font-bold text-text-primary mb-2">Active Holdings</h3>
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl neu-inset-sm p-1 text-[10px] sm:text-[11px] font-semibold text-text-muted">
              {(["position", "price", "performance", "financials", "risk", "technicals"] as const).map((tab) => (
                <button 
                  key={tab}
                  type="button"
                  onClick={() => setActiveHoldingsTab(tab)}
                  className={`px-2.5 py-1 rounded-lg transition-all capitalize whitespace-nowrap ${
                    activeHoldingsTab === tab 
                      ? "neu-convex text-text-primary font-bold shadow-xs" 
                      : "hover:text-text-primary text-text-muted"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          
          {!v || sortedPositions.length === 0 ? (
            <div className="py-8 text-center text-text-muted text-[13px]">No active holdings</div>
          ) : (
            <div className="w-full overflow-x-auto no-scrollbar pb-2 rounded-xl neu-well border border-[var(--neu-rim-dark)]/40">
              <table className="w-full text-left text-[12px] whitespace-nowrap">
                <thead className="sticky top-0 bg-[var(--neu-surface-raised)]/95 backdrop-blur-md z-10 text-text-muted border-b border-[var(--neu-rim-dark)]">
                  <tr>
                    <th className="font-semibold py-2 px-2.5">Symbol <span className="text-[10px] ml-1 opacity-70">{sortedPositions.length}</span></th>
                    {activeHoldingsTab === "position" && (
                      <>
                        <th className="font-semibold py-2 px-2 text-right">Allocation</th>
                        <th className="font-semibold py-2 px-2 text-right">Qty</th>
                        <th className="font-semibold py-2 px-2 text-right">Avg price</th>
                        <th className="font-semibold py-2 px-2 text-right pr-2.5">Action</th>
                      </>
                    )}
                    {activeHoldingsTab === "price" && (
                      <>
                        <th className="font-semibold py-2 px-2 text-right">Market Price</th>
                        <th className="font-semibold py-2 px-2 text-right">Day Change</th>
                        <th className="font-semibold py-2 px-2 text-right pr-2.5">Market Value</th>
                      </>
                    )}
                    {activeHoldingsTab === "performance" && (
                      <>
                        <th className="font-semibold py-2 px-2 text-right">Cost Basis</th>
                        <th className="font-semibold py-2 px-2 text-right">Unrealized P&L</th>
                        <th className="font-semibold py-2 px-2 text-right pr-2.5">Return %</th>
                      </>
                    )}
                    {activeHoldingsTab === "financials" && (
                      <>
                        <th className="font-semibold py-2 px-2 text-right">Mkt Cap</th>
                        <th className="font-semibold py-2 px-2 text-right">P/E</th>
                        <th className="font-semibold py-2 px-2 text-right pr-2.5">Yield</th>
                      </>
                    )}
                    {activeHoldingsTab === "risk" && (
                      <>
                        <th className="font-semibold py-2 px-2 text-right">Weight</th>
                        <th className="font-semibold py-2 px-2 text-right">Beta</th>
                        <th className="font-semibold py-2 px-2 text-right pr-2.5">VaR (95%)</th>
                      </>
                    )}
                    {activeHoldingsTab === "technicals" && (
                      <>
                        <th className="font-semibold py-2 px-2 text-right">RSI</th>
                        <th className="font-semibold py-2 px-2 text-right">MACD</th>
                        <th className="font-semibold py-2 px-2 text-right pr-2.5">Trend</th>
                      </>
                    )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--neu-rim-dark)]/30">
                {sortedPositions.map((p) => (
                  <tr 
                    key={p.symbol} 
                    className="hover:bg-[var(--neu-surface-raised)]/70 cursor-pointer transition-colors"
                    onClick={() => openTicket(p.symbol, p.assetType)}
                  >
                    <td className="py-2.5 px-2.5">
                      <div className="flex items-center gap-2">
                        <SymbolIcon symbol={p.symbol} type={p.assetType} />
                        <span className="font-bold text-text-primary">{p.symbol}</span>
                        {p.assetType === 'stock' && <EarningsBadge symbol={p.symbol} />}
                      </div>
                    </td>
                    {activeHoldingsTab === "position" && (
                      <>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary">
                          {p.portfolioWeight.toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary">
                          <span className={p.quantity < 0 ? "text-rose-400 font-mono" : "text-text-primary font-mono"}>
                            {p.quantity < 0 ? "SHORT " : ""}{fmtQty(Math.abs(p.quantity))}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary font-mono">
                          {(p.avgCostNative ?? p.avgCost ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px] text-text-muted">{p.currency ?? "USD"}</span>
                        </td>
                        <td className="py-2.5 px-2 text-right pr-2.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openTicket(p.symbol, p.assetType, {
                                side: p.quantity > 0 ? "sell" : "buy",
                                initialQuantity: Math.abs(p.quantity),
                                initialType: "market",
                              });
                            }}
                            className="rounded-lg neu-btn px-2.5 py-0.5 text-rose-500 hover:text-rose-400 border border-rose-500/30 text-[10px] sm:text-[11px] font-bold transition-all active:scale-95"
                            title={`Close ${p.symbol} position at market`}
                          >
                            Close
                          </button>
                        </td>
                      </>
                    )}
                    {activeHoldingsTab === "price" && (
                      <>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary font-mono">
                          {p.priceNative.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px] text-text-muted">{p.currency ?? "USD"}</span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium">
                          <span className={pnlColor(p.dayChangePercent)}>{p.dayChangePercent >= 0 ? "+" : ""}{p.dayChangePercent.toFixed(2)}%</span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary pr-2.5 font-mono">{fmtUSD(p.marketValue)}</td>
                      </>
                    )}
                    {activeHoldingsTab === "performance" && (
                      <>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary font-mono">{fmtUSD(Math.abs(p.costBasisUsd ?? p.quantity * (p.avgCostNative ?? p.avgCost ?? 0)))}</td>
                        <td className="py-2.5 px-2 text-right font-medium font-mono">
                          <span className={pnlColor(p.unrealizedPnl)}>{p.unrealizedPnl >= 0 ? `+${fmtUSD(p.unrealizedPnl)}` : fmtUSD(p.unrealizedPnl)}</span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium pr-2.5 font-mono">
                          <span className={pnlColor(p.unrealizedPnlPercent)}>{p.unrealizedPnlPercent >= 0 ? "+" : ""}{p.unrealizedPnlPercent.toFixed(2)}%</span>
                        </td>
                      </>
                    )}
                    {activeHoldingsTab === "financials" && (() => {
                      const fund = analytics?.positions?.[p.symbol]?.fundamentals;
                      return (
                      <>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary">
                          {fund?.marketCap ? `$${(fund.marketCap / 1e9).toFixed(1)}B` : 'Unavailable'}
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary">
                          {fund?.assetClass === 'crypto' ? 'N/A' : (fund?.peRatio?.toFixed(1) ?? 'Unavailable')}
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary pr-2.5">
                          {fund?.assetClass === 'crypto' ? 'N/A' : (fund?.dividendYield ? `${(fund.dividendYield * 100).toFixed(2)}%` : 'Unavailable')}
                        </td>
                      </>
                      );
                    })()}
                    {activeHoldingsTab === "risk" && (() => {
                      const risk = analytics?.positions?.[p.symbol]?.risk;
                      return (
                      <>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary">
                          {p.portfolioWeight.toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary">
                          <Tooltip>
                            <TooltipTrigger className="cursor-help decoration-dashed underline underline-offset-2">
                              {risk?.beta?.value?.toFixed(2) ?? '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-1 border border-line-soft shadow-xl text-text-primary rounded-xl">
                              <p className="font-semibold text-[13px] mb-1">Beta (vs {risk?.beta?.meta?.benchmark ?? 'Benchmark'})</p>
                              <p className="text-xs text-text-muted leading-relaxed">
                                Estimates how strongly this asset&apos;s returns move relative to the {risk?.beta?.meta?.benchmark ?? 'benchmark'}. &gt;1 means more volatile than the market.
                              </p>
                              {risk?.beta?.meta && (
                                <p className="text-[10px] text-text-muted mt-2 border-t border-[var(--neu-rim-dark)] pt-2">{risk.beta.meta.observations} matched daily returns.</p>
                              )}
                            </TooltipContent>
                          </Tooltip>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-rose-500/80 pr-2.5 font-mono">
                          <Tooltip>
                            <TooltipTrigger className="cursor-help decoration-dashed underline underline-offset-2">
                              {risk?.positionVaR95?.value != null ? fmtUSD(risk.positionVaR95.value) : '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-1 border border-line-soft shadow-xl text-text-primary rounded-xl">
                              <p className="font-semibold text-[13px] mb-1">95% Historical VaR</p>
                              <p className="text-xs text-text-muted leading-relaxed">
                                Estimated loss: <strong>{risk?.positionVaR95?.value != null ? fmtUSD(risk.positionVaR95.value) : '—'}</strong>
                              </p>
                              <p className="text-xs text-text-muted leading-relaxed mt-1">
                                Based on historical returns, the model estimates that losses larger than this amount occurred about 5% of the time.
                              </p>
                              {risk?.positionVaR95?.meta && (
                                <p className="text-[10px] text-text-muted mt-2 border-t border-[var(--neu-rim-dark)] pt-2">Method: {risk.positionVaR95.meta.method} | Horizon: {risk.positionVaR95.meta.horizon} | Lookback: {risk.positionVaR95.meta.requestedLookback} days</p>
                              )}
                            </TooltipContent>
                          </Tooltip>
                        </td>
                      </>
                      );
                    })()}
                    {activeHoldingsTab === "technicals" && (() => {
                      const tech = analytics?.positions?.[p.symbol]?.technicals;
                      return (
                      <>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary">
                          <Tooltip>
                            <TooltipTrigger className={`cursor-help decoration-dashed underline underline-offset-2 ${tech?.rsi14 && tech.rsi14 > 70 ? 'text-rose-500/80' : tech?.rsi14 && tech.rsi14 < 30 ? 'text-emerald-500/80' : ''}`}>
                              {tech?.rsi14?.toFixed(1) ?? '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-1 border border-line-soft shadow-xl text-text-primary rounded-xl">
                              <p className="font-semibold text-[13px] mb-1">RSI (14)</p>
                              <p className="text-xs text-text-muted leading-relaxed">
                                Current: <strong>{tech?.rsi14?.toFixed(1) ?? '—'}</strong>
                              </p>
                              <p className="text-xs text-text-muted leading-relaxed mt-1">
                                {tech?.rsi14 && tech.rsi14 > 70 ? 'Overbought zone. Indicates strong recent upward momentum, but does not guarantee a reversal.' : tech?.rsi14 && tech.rsi14 < 30 ? 'Oversold zone. Indicates strong recent downward momentum.' : 'Neutral zone.'}
                              </p>
                              <p className="text-[10px] text-text-muted mt-2 border-t border-[var(--neu-rim-dark)] pt-2">Method: Wilder&apos;s smoothing over 14 daily candles.</p>
                            </TooltipContent>
                          </Tooltip>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary">
                          <Tooltip>
                            <TooltipTrigger className={`cursor-help decoration-dashed underline underline-offset-2 ${tech?.macd && tech.macd.histogram > 0 ? 'text-emerald-500/80' : 'text-rose-500/80'}`}>
                              {tech?.macd ? (tech.macd.histogram > 0 ? 'Bull' : 'Bear') : '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-1 border border-line-soft shadow-xl text-text-primary rounded-xl">
                              <p className="font-semibold text-[13px] mb-1">MACD (12, 26, 9)</p>
                              <p className="text-xs text-text-muted leading-relaxed">
                                Histogram: <strong>{tech?.macd?.histogram.toFixed(2) ?? '—'}</strong>
                              </p>
                              <p className="text-[10px] text-text-muted mt-2 border-t border-[var(--neu-rim-dark)] pt-2">MACD Line: {tech?.macd?.value.toFixed(2)} | Signal Line: {tech?.macd?.signal.toFixed(2)}</p>
                            </TooltipContent>
                          </Tooltip>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium pr-2.5">
                          <Tooltip>
                            <TooltipTrigger className={`cursor-help decoration-dashed underline underline-offset-2 ${tech?.trend === 'Bullish' ? 'text-emerald-500/80' : tech?.trend === 'Bearish' ? 'text-rose-500/80' : 'text-text-muted'}`}>
                              {tech?.trend ?? '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-1 border border-line-soft shadow-xl text-text-primary rounded-xl">
                              <p className="font-semibold text-[13px] mb-1">SMA Structure Trend</p>
                              <p className="text-xs text-text-muted leading-relaxed">
                                Logic: <strong>{tech?.trendReason ?? '—'}</strong>
                              </p>
                              <p className="text-[10px] text-text-muted mt-2 border-t border-[var(--neu-rim-dark)] pt-2">SMA50: {tech?.sma50?.toFixed(2) ?? '—'} | SMA200: {tech?.sma200?.toFixed(2) ?? '—'}</p>
                            </TooltipContent>
                          </Tooltip>
                        </td>
                      </>
                      );
                    })()}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </TabsContent>

        {/* Orders Tab */}
        <TabsContent value="orders" className="flex-1 min-h-0 overflow-y-auto m-0 p-0 pr-1 custom-scrollbar">
          {snap.openOrders.length === 0 ? (
            <div className="py-8 text-center text-text-muted text-[13px]">No pending orders</div>
          ) : (
            <div className="w-full overflow-x-auto no-scrollbar pb-2 rounded-xl bg-transparent border border-[var(--neu-rim-dark)]/30">
              <table className="w-full text-left text-[12px] whitespace-nowrap">
                <thead className="sticky top-0 bg-[var(--neu-surface-raised)]/95 backdrop-blur-md z-10 text-text-muted border-b border-[var(--neu-rim-dark)]">
                  <tr>
                    <th className="font-semibold py-2 px-2.5">Symbol</th>
                    <th className="font-semibold py-2 px-2">Type</th>
                    <th className="font-semibold py-2 px-2 text-right">Qty</th>
                    <th className="font-semibold py-2 px-2 text-right pr-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--neu-rim-dark)]/30">
                  {snap.openOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-[var(--neu-surface-raised)]/70 transition-colors">
                      <td className="py-2.5 px-2.5">
                        <div className="flex items-center gap-2">
                          <SymbolIcon symbol={o.symbol} />
                          <span className="font-bold text-text-primary">{o.symbol}</span>
                          <span className={`text-[10px] font-bold ${o.side === 'buy' ? 'text-emerald-500' : 'text-rose-500'}`}>{o.side.toUpperCase()}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-text-muted font-medium">
                        {o.type.toUpperCase()} {o.limitPrice ? `@ ${fmtUSD(o.limitPrice)}` : o.stopPrice ? `@ ${fmtUSD(o.stopPrice)}` : ""}
                      </td>
                      <td className="py-2.5 px-2 text-right font-medium text-text-primary font-mono">
                        {fmtQty(o.quantity)}
                      </td>
                      <td className="py-2.5 px-2 text-right pr-2.5">
                        <button 
                          type="button"
                          onClick={(e) => { e.stopPropagation(); cancel(o.id); }} 
                          className="rounded-lg neu-btn px-2.5 py-0.5 text-rose-500 hover:text-rose-400 border border-rose-500/30 text-[10px] font-bold transition-all active:scale-95"
                        >
                          Cancel
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="flex-1 min-h-0 overflow-y-auto m-0 p-0 pr-1 custom-scrollbar">
          {snap.recentTrades.length === 0 ? (
            <div className="py-8 text-center text-text-muted text-[13px]">No trade history</div>
          ) : (
            <div className="flex flex-col relative min-h-0 flex-1">
              <div className="sticky top-0 bg-[var(--neu-surface)] z-10 flex justify-end py-1 border-b border-[var(--neu-rim-dark)] mb-2">
                <ExportTradesButton />
              </div>
              <div className="w-full overflow-x-auto no-scrollbar pb-2 rounded-xl bg-transparent border border-[var(--neu-rim-dark)]/30">
                <table className="w-full text-left text-[12px] whitespace-nowrap">
                  <thead className="sticky top-0 bg-[var(--neu-surface-raised)]/95 backdrop-blur-md z-10 text-text-muted border-b border-[var(--neu-rim-dark)]">
                    <tr>
                      <th className="font-semibold py-2 px-2.5">Symbol</th>
                      <th className="font-semibold py-2 px-2 text-right">Date</th>
                      <th className="font-semibold py-2 px-2 text-right">Qty @ Price</th>
                      <th className="font-semibold py-2 px-2 text-right pr-2.5">P&L</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--neu-rim-dark)]/30">
                    {snap.recentTrades.map((t) => (
                      <tr key={t.id} className="hover:bg-[var(--neu-surface-raised)]/70 transition-colors">
                        <td className="py-2.5 px-2.5">
                          <div className="flex items-center gap-2">
                            <SymbolIcon symbol={t.symbol} />
                            <span className="font-bold text-text-primary">{t.symbol}</span>
                            <span className={`text-[10px] font-bold ${t.side === 'buy' ? 'text-emerald-500' : 'text-rose-500'}`}>{t.side.toUpperCase()}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-muted">
                          {new Date(t.executedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium text-text-primary font-mono">
                          {fmtQty(t.quantity)} @ {t.priceNative.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px] text-text-muted">{t.currency}</span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-medium pr-2.5 font-mono">
                          <span className={pnlColor(t.realizedPnl)}>
                            {t.realizedPnl ? (t.realizedPnl >= 0 ? `+${fmtUSD(t.realizedPnl)}` : fmtUSD(t.realizedPnl)) : "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </TabsContent>
        
      </Tabs>
    </div>
  );
}
