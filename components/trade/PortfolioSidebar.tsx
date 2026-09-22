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
    <div className="flex h-auto w-full shrink-0 flex-col overflow-hidden rounded-xl border border-border/50 bg-surface-1 p-3 sm:p-4 lg:h-[880px] lg:overflow-visible lg:rounded-none lg:border-y-0 lg:border-r-0 lg:bg-transparent lg:p-0 lg:pl-6">
      {/* Sidebar Header: Watchlist Portfolio */}
      <div className="flex items-center justify-between gap-3 pb-3 lg:block lg:pb-4">
        <h2 className="mb-0 flex items-center gap-1 text-sm font-semibold text-foreground lg:mb-4 lg:text-[15px]">
          Watchlist portfolio <span className="text-[10px] text-muted-foreground mt-0.5">▼</span>
        </h2>
        
        <div className="mb-0 flex items-center gap-1.5 text-[10px] font-medium text-foreground lg:mb-4 lg:text-xs">
          <span className="text-zinc-400">›</span> Portfolio tips <span className="flex items-center justify-center bg-zinc-800 text-white rounded-full w-[14px] h-[14px] text-[9px]">4</span>
        </div>
      </div>

      {/* Sidebar Tabs */}
      <Tabs defaultValue="holdings" className="flex flex-col flex-1 min-h-0 pt-1">
        <div className="mb-0 border-b border-border/50">
          <TabsList className="grid h-auto w-full grid-cols-4 gap-0 rounded-none bg-transparent p-0 lg:flex lg:justify-start lg:gap-5">
            <TabsTrigger value="overview" className="min-w-0 rounded-none border-b-2 border-transparent px-1 py-2 text-[10px] font-medium text-zinc-500 transition-all focus:outline-none focus-visible:ring-0 data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground sm:text-xs lg:px-0 lg:py-2.5 lg:text-[13px]">
              Overview
            </TabsTrigger>
            <TabsTrigger value="holdings" className="min-w-0 rounded-none border-b-2 border-transparent px-1 py-2 text-[10px] font-medium text-zinc-500 transition-all focus:outline-none focus-visible:ring-0 data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground sm:text-xs lg:px-0 lg:py-2.5 lg:text-[13px]">
              Holdings
            </TabsTrigger>
            <TabsTrigger value="orders" className="min-w-0 rounded-none border-b-2 border-transparent px-1 py-2 text-[10px] font-medium text-zinc-500 transition-all focus:outline-none focus-visible:ring-0 data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground sm:text-xs lg:px-0 lg:py-2.5 lg:text-[13px]">
              <span className="truncate">Transactions</span> {snap.openOrders.length > 0 && <span className="ml-0.5 text-zinc-500">({snap.openOrders.length})</span>}
            </TabsTrigger>
            <TabsTrigger value="history" className="min-w-0 rounded-none border-b-2 border-transparent px-1 py-2 text-[10px] font-medium text-zinc-500 transition-all focus:outline-none focus-visible:ring-0 data-[state=active]:border-foreground data-[state=active]:bg-transparent data-[state=active]:text-foreground sm:text-xs lg:px-0 lg:py-2.5 lg:text-[13px]">
              Analysis
            </TabsTrigger>
          </TabsList>
        </div>

        {/* Overview Tab */}
        <TabsContent value="overview" className="custom-scrollbar m-0 flex-1 overflow-y-auto p-0 pt-3 lg:pr-1 lg:pt-4">
          <div className="space-y-3 sm:space-y-4">
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <div className="flex flex-col justify-between rounded-xl border border-border/50 bg-background p-3 shadow-sm sm:p-4">
                <div className="mb-1 text-[10px] font-medium text-foreground sm:text-[13px]">Portfolio value</div>
                <div>
                  <div className="font-sans text-base font-medium tracking-tight text-foreground sm:text-[22px]">{fmtUSD(v?.equity)} <span className="text-[8px] font-normal text-zinc-500 sm:text-xs">USD</span></div>
                  <div className="mt-0.5 text-[9px] text-zinc-500 sm:text-[11px]">Cash {fmtUSD(v?.cash)}</div>
                </div>
              </div>
              <div className="flex flex-col justify-between rounded-xl border border-border/50 bg-background p-3 shadow-sm sm:p-4">
                <div className="mb-1 text-[10px] font-medium text-foreground sm:text-[13px]">Unrealized gain</div>
                <div>
                  <div className={`font-sans text-base font-medium tracking-tight sm:text-[22px] ${pnlColor(totalGainDollar)}`}>
                    {totalGainDollar >= 0 ? `+${fmtUSD(totalGainDollar)}` : fmtUSD(totalGainDollar)} <span className="text-[8px] font-normal opacity-70 sm:text-xs">USD</span>
                  </div>
                  <div className={`mt-0.5 text-[9px] sm:text-[11px] ${pnlColor(totalReturnPct)}`}>
                    <span className="text-zinc-500">Last day</span> {totalGainDollar >= 0 ? "+" : ""}{fmtPct(totalReturnPct)}
                  </div>
                </div>
              </div>
            </div>

            <div className="min-h-[240px] w-full pb-2 sm:min-h-[280px] sm:pb-4">
              <AllocationDonut positions={v?.positions ?? []} cash={v?.cash ?? 0} analytics={analytics} />
            </div>

            <CorrelationMatrix analytics={analytics} />

            <div className="rounded-xl border border-border/50 bg-background/50 p-4 shadow-sm">
              <h3 className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider mb-3">Trading Stats</h3>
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
        <TabsContent value="holdings" className="flex-1 overflow-y-auto m-0 p-0 pr-1 custom-scrollbar">
          <div className="py-3 sm:py-4">
            <h3 className="text-[15px] font-bold text-foreground">Total holdings</h3>
            <div className="no-scrollbar mt-2 flex items-center gap-3 overflow-x-auto border-b border-border/50 pb-2 text-[10px] font-medium text-zinc-500 sm:mt-3 sm:gap-4 sm:text-[12px]">
              {(["position", "price", "performance", "financials", "risk", "technicals"] as const).map((tab) => (
                <button 
                  key={tab}
                  onClick={() => setActiveHoldingsTab(tab)}
                  className={`focus:outline-none focus-visible:ring-0 transition-colors capitalize whitespace-nowrap ${activeHoldingsTab === tab ? "text-foreground font-semibold" : "hover:text-foreground"}`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          
          {!v || sortedPositions.length === 0 ? (
            <div className="py-8 text-center text-zinc-500 text-[13px]">No active holdings</div>
          ) : (
            <div className="w-full overflow-x-auto no-scrollbar pb-4">
              <table className="w-full text-left text-[12px] whitespace-nowrap">
                <thead className="sticky top-0 bg-background z-10 text-zinc-500">
                  <tr>
                    <th className="font-normal py-2 font-medium">Symbol <span className="text-[10px] ml-1">{sortedPositions.length}</span></th>
                    {activeHoldingsTab === "position" && (
                      <>
                        <th className="font-normal py-2 font-medium text-right">Allocation</th>
                        <th className="font-normal py-2 font-medium text-right">Qty</th>
                        <th className="font-normal py-2 font-medium text-right">Avg price</th>
                        <th className="font-normal py-2 font-medium text-right pr-1">Action</th>
                      </>
                    )}
                    {activeHoldingsTab === "price" && (
                      <>
                        <th className="font-normal py-2 font-medium text-right">Market Price</th>
                        <th className="font-normal py-2 font-medium text-right">Day Change</th>
                        <th className="font-normal py-2 font-medium text-right">Market Value</th>
                      </>
                    )}
                    {activeHoldingsTab === "performance" && (
                      <>
                        <th className="font-normal py-2 font-medium text-right">Cost Basis</th>
                        <th className="font-normal py-2 font-medium text-right">Unrealized P&L</th>
                        <th className="font-normal py-2 font-medium text-right">Return %</th>
                      </>
                    )}
                    {activeHoldingsTab === "financials" && (
                      <>
                        <th className="font-normal py-2 font-medium text-right">Mkt Cap</th>
                        <th className="font-normal py-2 font-medium text-right">P/E</th>
                        <th className="font-normal py-2 font-medium text-right">Yield</th>
                      </>
                    )}
                    {activeHoldingsTab === "risk" && (
                      <>
                        <th className="font-normal py-2 font-medium text-right">Weight</th>
                        <th className="font-normal py-2 font-medium text-right">Beta</th>
                        <th className="font-normal py-2 font-medium text-right">VaR (95%)</th>
                      </>
                    )}
                    {activeHoldingsTab === "technicals" && (
                      <>
                        <th className="font-normal py-2 font-medium text-right">RSI</th>
                        <th className="font-normal py-2 font-medium text-right">MACD</th>
                        <th className="font-normal py-2 font-medium text-right">Trend</th>
                      </>
                    )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {sortedPositions.map((p) => (
                  <tr 
                    key={p.symbol} 
                    className="hover:bg-muted/50 cursor-pointer transition-colors"
                    onClick={() => openTicket(p.symbol, p.assetType)}
                  >
                    <td className="py-2.5">
                      <div className="flex items-center gap-2">
                        <SymbolIcon symbol={p.symbol} type={p.assetType} />
                        <span className="font-medium text-foreground">{p.symbol}</span>
                        {p.assetType === 'stock' && <EarningsBadge symbol={p.symbol} />}
                      </div>
                    </td>
                    {activeHoldingsTab === "position" && (
                      <>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          {p.portfolioWeight.toFixed(2)}%
                        </td>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          <span className={p.quantity < 0 ? "text-rose-400 font-mono" : "text-foreground font-mono"}>
                            {p.quantity < 0 ? "SHORT " : ""}{fmtQty(Math.abs(p.quantity))}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          {(p.avgCostNative ?? p.avgCost ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px] text-muted-foreground">{p.currency ?? "USD"}</span>
                        </td>
                        <td className="py-2.5 text-right pr-1">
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
                            className="rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-[11px] font-semibold px-2 py-0.5 border border-rose-500/30 transition-colors"
                            title={`Close ${p.symbol} position at market`}
                          >
                            Close
                          </button>
                        </td>
                      </>
                    )}
                    {activeHoldingsTab === "price" && (
                      <>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          {p.priceNative.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px] text-muted-foreground">{p.currency ?? "USD"}</span>
                        </td>
                        <td className="py-2.5 text-right font-medium">
                          <span className={pnlColor(p.dayChangePercent)}>{p.dayChangePercent >= 0 ? "+" : ""}{p.dayChangePercent.toFixed(2)}%</span>
                        </td>
                        <td className="py-2.5 text-right font-medium text-foreground">{fmtUSD(p.marketValue)}</td>
                      </>
                    )}
                    {activeHoldingsTab === "performance" && (
                      <>
                        <td className="py-2.5 text-right font-medium text-foreground">{fmtUSD(Math.abs(p.costBasisUsd ?? p.quantity * (p.avgCostNative ?? p.avgCost ?? 0)))}</td>
                        <td className="py-2.5 text-right font-medium">
                          <span className={pnlColor(p.unrealizedPnl)}>{p.unrealizedPnl >= 0 ? `+${fmtUSD(p.unrealizedPnl)}` : fmtUSD(p.unrealizedPnl)}</span>
                        </td>
                        <td className="py-2.5 text-right font-medium">
                          <span className={pnlColor(p.unrealizedPnlPercent)}>{p.unrealizedPnlPercent >= 0 ? "+" : ""}{p.unrealizedPnlPercent.toFixed(2)}%</span>
                        </td>
                      </>
                    )}
                    {activeHoldingsTab === "financials" && (() => {
                      const fund = analytics?.positions?.[p.symbol]?.fundamentals;
                      return (
                      <>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          {fund?.marketCap ? `$${(fund.marketCap / 1e9).toFixed(1)}B` : 'Unavailable'}
                        </td>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          {fund?.assetClass === 'crypto' ? 'N/A' : (fund?.peRatio?.toFixed(1) ?? 'Unavailable')}
                        </td>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          {fund?.assetClass === 'crypto' ? 'N/A' : (fund?.dividendYield ? `${(fund.dividendYield * 100).toFixed(2)}%` : 'Unavailable')}
                        </td>
                      </>
                      );
                    })()}
                    {activeHoldingsTab === "risk" && (() => {
                      const risk = analytics?.positions?.[p.symbol]?.risk;
                      return (
                      <>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          {p.portfolioWeight.toFixed(2)}%
                        </td>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          <Tooltip>
                            <TooltipTrigger className="cursor-help decoration-dashed underline underline-offset-2">
                              {risk?.beta?.value?.toFixed(2) ?? '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-2 border-hairline-strong shadow-lg">
                              <p className="font-semibold text-[13px] mb-1">Beta (vs {risk?.beta?.meta?.benchmark ?? 'Benchmark'})</p>
                              <p className="text-xs text-zinc-400 leading-relaxed">
                                Estimates how strongly this asset&apos;s returns move relative to the {risk?.beta?.meta?.benchmark ?? 'benchmark'}. &gt;1 means more volatile than the market.
                              </p>
                              {risk?.beta?.meta && (
                                <p className="text-[10px] text-zinc-500 mt-2 border-t border-border/50 pt-2">{risk.beta.meta.observations} matched daily returns.</p>
                              )}
                            </TooltipContent>
                          </Tooltip>
                        </td>
                        <td className="py-2.5 text-right font-medium text-rose-500/80">
                          <Tooltip>
                            <TooltipTrigger className="cursor-help decoration-dashed underline underline-offset-2">
                              {risk?.positionVaR95?.value != null ? fmtUSD(risk.positionVaR95.value) : '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-2 border-hairline-strong shadow-lg">
                              <p className="font-semibold text-[13px] mb-1">95% Historical VaR</p>
                              <p className="text-xs text-zinc-400 leading-relaxed">
                                Estimated loss: <strong>{risk?.positionVaR95?.value != null ? fmtUSD(risk.positionVaR95.value) : '—'}</strong>
                              </p>
                              <p className="text-xs text-zinc-400 leading-relaxed mt-1">
                                Based on historical returns, the model estimates that losses larger than this amount occurred about 5% of the time.
                              </p>
                              {risk?.positionVaR95?.meta && (
                                <p className="text-[10px] text-zinc-500 mt-2 border-t border-border/50 pt-2">Method: {risk.positionVaR95.meta.method} | Horizon: {risk.positionVaR95.meta.horizon} | Lookback: {risk.positionVaR95.meta.requestedLookback} days</p>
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
                        <td className="py-2.5 text-right font-medium text-foreground">
                          <Tooltip>
                            <TooltipTrigger className={`cursor-help decoration-dashed underline underline-offset-2 ${tech?.rsi14 && tech.rsi14 > 70 ? 'text-rose-500/80' : tech?.rsi14 && tech.rsi14 < 30 ? 'text-emerald-500/80' : ''}`}>
                              {tech?.rsi14?.toFixed(1) ?? '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-2 border-hairline-strong shadow-lg">
                              <p className="font-semibold text-[13px] mb-1">RSI (14)</p>
                              <p className="text-xs text-zinc-400 leading-relaxed">
                                Current: <strong>{tech?.rsi14?.toFixed(1) ?? '—'}</strong>
                              </p>
                              <p className="text-xs text-zinc-400 leading-relaxed mt-1">
                                {tech?.rsi14 && tech.rsi14 > 70 ? 'Overbought zone. Indicates strong recent upward momentum, but does not guarantee a reversal.' : tech?.rsi14 && tech.rsi14 < 30 ? 'Oversold zone. Indicates strong recent downward momentum.' : 'Neutral zone.'}
                              </p>
                              <p className="text-[10px] text-zinc-500 mt-2 border-t border-border/50 pt-2">Method: Wilder&apos;s smoothing over 14 daily candles.</p>
                            </TooltipContent>
                          </Tooltip>
                        </td>
                        <td className="py-2.5 text-right font-medium text-foreground">
                          <Tooltip>
                            <TooltipTrigger className={`cursor-help decoration-dashed underline underline-offset-2 ${tech?.macd && tech.macd.histogram > 0 ? 'text-emerald-500/80' : 'text-rose-500/80'}`}>
                              {tech?.macd ? (tech.macd.histogram > 0 ? 'Bull' : 'Bear') : '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-2 border-hairline-strong shadow-lg">
                              <p className="font-semibold text-[13px] mb-1">MACD (12, 26, 9)</p>
                              <p className="text-xs text-zinc-400 leading-relaxed">
                                Histogram: <strong>{tech?.macd?.histogram.toFixed(2) ?? '—'}</strong>
                              </p>
                              <p className="text-[10px] text-zinc-500 mt-2 border-t border-border/50 pt-2">MACD Line: {tech?.macd?.value.toFixed(2)} | Signal Line: {tech?.macd?.signal.toFixed(2)}</p>
                            </TooltipContent>
                          </Tooltip>
                        </td>
                        <td className="py-2.5 text-right font-medium">
                          <Tooltip>
                            <TooltipTrigger className={`cursor-help decoration-dashed underline underline-offset-2 ${tech?.trend === 'Bullish' ? 'text-emerald-500/80' : tech?.trend === 'Bearish' ? 'text-rose-500/80' : 'text-zinc-400'}`}>
                              {tech?.trend ?? '—'}
                            </TooltipTrigger>
                            <TooltipContent side="bottom" className="w-64 p-3 bg-surface-2 border-hairline-strong shadow-lg">
                              <p className="font-semibold text-[13px] mb-1">SMA Structure Trend</p>
                              <p className="text-xs text-zinc-400 leading-relaxed">
                                Logic: <strong>{tech?.trendReason ?? '—'}</strong>
                              </p>
                              <p className="text-[10px] text-zinc-500 mt-2 border-t border-border/50 pt-2">SMA50: {tech?.sma50?.toFixed(2) ?? '—'} | SMA200: {tech?.sma200?.toFixed(2) ?? '—'}</p>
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
        <TabsContent value="orders" className="flex-1 overflow-y-auto m-0 p-0 pr-1 custom-scrollbar">
          {snap.openOrders.length === 0 ? (
            <div className="py-8 text-center text-zinc-500 text-[13px]">No pending orders</div>
          ) : (
            <table className="w-full text-left text-[12px] whitespace-nowrap">
              <thead className="sticky top-0 bg-background z-10 text-zinc-500">
                <tr>
                  <th className="font-normal py-2 font-medium">Symbol</th>
                  <th className="font-normal py-2 font-medium">Type</th>
                  <th className="font-normal py-2 font-medium text-right">Qty</th>
                  <th className="font-normal py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                {snap.openOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-muted/50 transition-colors">
                    <td className="py-2.5">
                      <div className="flex items-center gap-2">
                        <SymbolIcon symbol={o.symbol} />
                        <span className="font-medium text-foreground">{o.symbol}</span>
                        <span className={`text-[10px] font-bold ${o.side === 'buy' ? 'text-emerald-500' : 'text-rose-500'}`}>{o.side.toUpperCase()}</span>
                      </div>
                    </td>
                    <td className="py-2.5 text-zinc-500 font-medium">
                      {o.type.toUpperCase()} {o.limitPrice ? `@ ${fmtUSD(o.limitPrice)}` : o.stopPrice ? `@ ${fmtUSD(o.stopPrice)}` : ""}
                    </td>
                    <td className="py-2.5 text-right font-medium text-foreground">
                      {fmtQty(o.quantity)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button 
                        onClick={(e) => { e.stopPropagation(); cancel(o.id); }} 
                        className="text-rose-500 hover:text-rose-600 font-medium"
                      >
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="flex-1 overflow-y-auto m-0 p-0 pr-1 custom-scrollbar">
          {snap.recentTrades.length === 0 ? (
            <div className="py-8 text-center text-zinc-500 text-[13px]">No trade history</div>
          ) : (
            <div className="flex flex-col relative">
              <div className="sticky top-0 bg-background z-10 flex justify-end py-1 border-b border-border/50">
                <ExportTradesButton />
              </div>
              <table className="w-full text-left text-[12px] whitespace-nowrap mt-2">
                <thead className="text-zinc-500">
                  <tr>
                    <th className="font-normal py-2 font-medium">Symbol</th>
                    <th className="font-normal py-2 font-medium text-right">Date</th>
                    <th className="font-normal py-2 font-medium text-right">Qty @ Price</th>
                    <th className="font-normal py-2 font-medium text-right">P&L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/30">
                  {snap.recentTrades.map((t) => (
                    <tr key={t.id} className="hover:bg-muted/50 transition-colors">
                      <td className="py-2.5">
                        <div className="flex items-center gap-2">
                          <SymbolIcon symbol={t.symbol} />
                          <span className="font-medium text-foreground">{t.symbol}</span>
                          <span className={`text-[10px] font-bold ${t.side === 'buy' ? 'text-emerald-500' : 'text-rose-500'}`}>{t.side.toUpperCase()}</span>
                        </div>
                      </td>
                      <td className="py-2.5 text-right font-medium text-zinc-500">
                        {new Date(t.executedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </td>
                      <td className="py-2.5 text-right font-medium text-foreground">
                        {fmtQty(t.quantity)} @ {t.priceNative.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[10px] text-muted-foreground">{t.currency}</span>
                      </td>
                      <td className="py-2.5 text-right font-medium">
                        <span className={pnlColor(t.realizedPnl)}>
                          {t.realizedPnl ? (t.realizedPnl >= 0 ? `+${fmtUSD(t.realizedPnl)}` : fmtUSD(t.realizedPnl)) : "—"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </TabsContent>
        
      </Tabs>
    </div>
  );
}
