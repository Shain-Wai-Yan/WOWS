"use client";

import dynamic from "next/dynamic";
import WorkstationMacroPanel from "./WorkstationMacroPanel";
import styles from "./WorkstationPanels.module.css";
import { resolveMarket } from "@/lib/market-engine/market-resolver";
import type { CryptoVenue } from "@/lib/market-engine/types";
import type { WorkspacePanelType } from "@/lib/workstation/panel-layout";

const loading = () => <div role="status" className="grid h-full min-h-32 place-items-center text-xs text-text-muted">Loading panel…</div>;
const StockHeatmap = dynamic(() => import("@/components/markets/StockHeatmap"), { loading });
const CryptoHeatmap = dynamic(() => import("@/components/crypto/CryptoHeatmap"), { loading });
const TrackedScreener = dynamic(() => import("@/components/markets/TrackedScreener"), { loading });
const CryptoScreener = dynamic(() => import("@/components/crypto/CryptoScreener"), { loading });
const OrderBook = dynamic(() => import("@/components/market-engine/OrderBookPane"), { loading });
const Depth = dynamic(() => import("@/components/trade/MarketDepthVisualizer"), { loading });
const Technicals = dynamic(() => import("@/components/crypto/CryptoTechnicalAnalysis"), { loading });
const CryptoPulse = dynamic(() => import("@/components/crypto/CryptoMarketOverview"), { loading });

export default function WorkstationMarketPanel({ type, watchlistSymbols, onSelectSymbol, symbol, venue, isCrypto }: {
  type: WorkspacePanelType;
  symbol: string;
  venue: CryptoVenue;
  isCrypto: boolean;
  watchlistSymbols: string[];
  onSelectSymbol: (symbol: string) => void;
}) {
  const cryptoOnly = type === "orderbook" || type === "depth" || type === "technicals";
  if (cryptoOnly && !isCrypto) return <div className="grid h-full place-content-center gap-2 p-5 text-center text-xs text-text-muted"><p>This tool needs a crypto pair.</p><button type="button" className="text-blue-500" onClick={() => onSelectSymbol("BTC/USDT")}>Use BTC/USDT</button></div>;
  const resolved = cryptoOnly ? resolveMarket(null, venue, symbol) : null;
  if (["economy", "macro-matrix", "economic-calendar", "yield-curves", "central-banks", "commodities", "macro-pulse"].includes(type)) return <WorkstationMacroPanel type={type} />;
  return <div className={type === "crypto-pulse" ? styles.scroll : "h-full min-h-0 overflow-hidden"}>
    {type === "stock-heatmap" && <StockHeatmap embedded onSelectSymbol={onSelectSymbol} hideFullscreenButton className="h-full" />}
    {type === "crypto-heatmap" && <CryptoHeatmap embedded onSelectSymbol={onSelectSymbol} />}
    {type === "screener" && <TrackedScreener embedded watchlistSymbols={watchlistSymbols} onSelectSymbol={onSelectSymbol} />}
    {type === "crypto-screener" && <CryptoScreener embedded onSelectSymbol={onSelectSymbol} />}
    {type === "orderbook" && <OrderBook venue={venue} symbol={symbol} depthLimit={20} fitHeight className="h-full border-0" />}
    {type === "depth" && <Depth venue={venue} symbol={symbol} className="h-full border-0" />}
    {type === "technicals" && resolved && <div className={styles.scroll}><Technicals venue={venue} base={resolved.base} quote={resolved.quote} /></div>}
    {type === "crypto-pulse" && <CryptoPulse onSelectSymbol={onSelectSymbol} embedded /> }
  </div>;
}
