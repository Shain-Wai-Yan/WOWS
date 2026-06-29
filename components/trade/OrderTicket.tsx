"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import { getLivePrice } from "@/lib/actions/paperTrading.actions";
import type { AssetType, OrderSide, OrderType, TimeInForce } from "@/lib/paper-trading/engine";
import { fmtUSD } from "@/components/trade/format";
import { Loader2 } from "lucide-react";

const COMMISSION = 1;

export default function OrderTicket() {
  const { ticket, closeTicket, snapshot, refresh, submitOrder } = usePaperTrading();

  const [symbol, setSymbol] = useState("");
  const [assetType, setAssetType] = useState<AssetType>("stock");
  const [side, setSide] = useState<OrderSide>("buy");
  const [type, setType] = useState<OrderType>("market");
  const [tif, setTif] = useState<TimeInForce>("gtc");
  const [quantity, setQuantity] = useState("1");
  const [limitPrice, setLimitPrice] = useState("");
  const [stopPrice, setStopPrice] = useState("");
  const [live, setLive] = useState<number | null>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Sync form to the symbol the ticket was opened with.
  useEffect(() => {
    if (ticket.open) {
      setSymbol(ticket.symbol);
      setAssetType(ticket.assetType);
      setSide("buy");
      setType("market");
      setQuantity(ticket.assetType === "crypto" ? "0.1" : "1");
      setLimitPrice("");
      setStopPrice("");
      if (!snapshot) refresh();
    }
  }, [ticket.open, ticket.symbol, ticket.assetType, snapshot, refresh]);

  // Fetch a live price preview for the entered symbol.
  useEffect(() => {
    if (!ticket.open || !symbol.trim()) { setLive(null); return; }
    let active = true;
    setLoadingPrice(true);
    const t = setTimeout(async () => {
      const p = await getLivePrice(symbol.trim(), assetType);
      if (active) { setLive(p); setLoadingPrice(false); }
    }, 350);
    return () => { active = false; clearTimeout(t); };
  }, [ticket.open, symbol, assetType]);

  const authed = snapshot?.authenticated ?? true;
  const buyingPower = snapshot?.valuation?.buyingPower;
  const qtyNum = parseFloat(quantity) || 0;
  const refPrice = type === "limit" ? parseFloat(limitPrice) || live : type === "stop" ? parseFloat(stopPrice) || live : live;
  const estCost = refPrice ? qtyNum * refPrice + COMMISSION : null;

  const onSubmit = async () => {
    if (!symbol.trim() || qtyNum <= 0) return;
    setSubmitting(true);
    const ok = await submitOrder({
      symbol: symbol.trim(),
      assetType,
      side,
      type,
      quantity: qtyNum,
      limitPrice: type === "limit" ? parseFloat(limitPrice) || undefined : undefined,
      stopPrice: type === "stop" ? parseFloat(stopPrice) || undefined : undefined,
      timeInForce: tif,
    });
    setSubmitting(false);
    if (ok) closeTicket();
  };

  const seg = (active: boolean) =>
    `flex-1 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
      active ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-white"
    }`;

  return (
    <Dialog open={ticket.open} onOpenChange={(o) => !o && closeTicket()}>
      <DialogContent className="bg-zinc-900 border-zinc-800 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">Place Paper Order</DialogTitle>
          <DialogDescription className="text-zinc-400">
            Practice with virtual money — real prices, no real risk.
          </DialogDescription>
        </DialogHeader>

        {!authed ? (
          <div className="py-6 text-center">
            <p className="text-sm text-zinc-300 mb-4">Sign in to start paper trading.</p>
            <Button asChild className="bg-amber-500 hover:bg-amber-600 text-black font-bold">
              <Link href="/sign-in" onClick={closeTicket}>Sign In</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Symbol + live price */}
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="text-xs text-zinc-500 mb-1 block">Symbol</label>
                <Input
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  placeholder="AAPL"
                  className="bg-zinc-800 border-zinc-700 text-white uppercase"
                />
              </div>
              <div className="text-right">
                <div className="text-xs text-zinc-500">Live price</div>
                <div className="text-lg font-bold text-white font-mono h-7 flex items-center justify-end">
                  {loadingPrice ? <Loader2 className="h-4 w-4 animate-spin text-zinc-500" /> : fmtUSD(live)}
                </div>
              </div>
            </div>

            {/* Asset type */}
            <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
              <button className={seg(assetType === "stock")} onClick={() => setAssetType("stock")}>Stock</button>
              <button className={seg(assetType === "crypto")} onClick={() => setAssetType("crypto")}>Crypto</button>
            </div>

            {/* Buy / Sell */}
            <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
              <button
                className={`flex-1 rounded-md px-3 py-1.5 text-sm font-bold transition-colors ${side === "buy" ? "bg-emerald-600 text-white" : "text-zinc-400 hover:text-white"}`}
                onClick={() => setSide("buy")}
              >Buy / Cover</button>
              <button
                className={`flex-1 rounded-md px-3 py-1.5 text-sm font-bold transition-colors ${side === "sell" ? "bg-rose-600 text-white" : "text-zinc-400 hover:text-white"}`}
                onClick={() => setSide("sell")}
              >Sell / Short</button>
            </div>

            {/* Order type */}
            <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
              {(["market", "limit", "stop"] as OrderType[]).map((t) => (
                <button key={t} className={seg(type === t)} onClick={() => setType(t)}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            {/* Quantity + limit/stop */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-zinc-500 mb-1 block">Quantity</label>
                <Input
                  type="number" min="0" step="any" value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="bg-zinc-800 border-zinc-700 text-white"
                />
              </div>
              {type === "limit" && (
                <div>
                  <label className="text-xs text-zinc-500 mb-1 block">Limit price</label>
                  <Input type="number" min="0" step="any" value={limitPrice}
                    onChange={(e) => setLimitPrice(e.target.value)}
                    className="bg-zinc-800 border-zinc-700 text-white" />
                </div>
              )}
              {type === "stop" && (
                <div>
                  <label className="text-xs text-zinc-500 mb-1 block">Stop price</label>
                  <Input type="number" min="0" step="any" value={stopPrice}
                    onChange={(e) => setStopPrice(e.target.value)}
                    className="bg-zinc-800 border-zinc-700 text-white" />
                </div>
              )}
            </div>

            {/* TIF for resting orders */}
            {type !== "market" && (
              <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
                <button className={seg(tif === "gtc")} onClick={() => setTif("gtc")}>GTC</button>
                <button className={seg(tif === "day")} onClick={() => setTif("day")}>Day</button>
              </div>
            )}

            {/* Summary */}
            <div className="rounded-lg bg-zinc-800/40 border border-zinc-700/40 p-3 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-zinc-400">Est. {type === "market" ? "cost" : "notional"}</span><span className="text-white font-mono">{estCost ? fmtUSD(estCost) : "—"}</span></div>
              <div className="flex justify-between"><span className="text-zinc-400">Buying power</span><span className="text-white font-mono">{fmtUSD(buyingPower)}</span></div>
            </div>

            <Button
              onClick={onSubmit}
              disabled={submitting || !symbol.trim() || qtyNum <= 0}
              className={`w-full font-bold ${side === "buy" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"} text-white`}
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : `${side === "buy" ? "Buy" : "Sell"} ${symbol || ""}`.trim()}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
