"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import { getLivePrice } from "@/lib/actions/paperTrading.actions";
import type { AssetType, OrderSide, OrderType, TimeInForce } from "@/lib/paper-trading/engine";
import { fmtUSD, fmtQty } from "@/components/trade/format";
import { Loader2 } from "lucide-react";

const COMMISSION = 1;

export default function OrderTicket() {
  const { ticket, closeTicket, snapshot, refresh, submitOrder } = usePaperTrading();

  const [symbol, setSymbol] = useState("");
  const [assetType, setAssetType] = useState<AssetType>("stock");
  const [side, setSide] = useState<OrderSide>("buy");
  const [type, setType] = useState<OrderType>("market");
  const [tif, setTif] = useState<TimeInForce>("gtc");
  const [mode, setMode] = useState<"shares" | "dollars">("shares");
  const [quantity, setQuantity] = useState("1");
  const [amount, setAmount] = useState("");
  const [limitPrice, setLimitPrice] = useState("");
  const [stopPrice, setStopPrice] = useState("");
  const [live, setLive] = useState<number | null>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ticket.open) {
      setSymbol(ticket.symbol);
      setAssetType(ticket.assetType);
      setSide("buy"); setType("market"); setMode("shares");
      setQuantity(ticket.assetType === "crypto" ? "0.1" : "1");
      setAmount(""); setLimitPrice(""); setStopPrice("");
      if (!snapshot) refresh();
    }
  }, [ticket.open, ticket.symbol, ticket.assetType, snapshot, refresh]);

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
  const buyingPower = snapshot?.valuation?.buyingPower ?? 0;
  const refPrice = type === "limit" ? parseFloat(limitPrice) || live : type === "stop" ? parseFloat(stopPrice) || live : live;

  // Canonical quantity to submit (derived from $ amount when in dollars mode).
  const effectiveQty = mode === "dollars"
    ? (refPrice && parseFloat(amount) > 0 ? parseFloat(amount) / refPrice : 0)
    : parseFloat(quantity) || 0;

  const estCost = refPrice && effectiveQty > 0 ? effectiveQty * refPrice + COMMISSION : null;

  const applyPreset = (pct: number) => {
    const notional = buyingPower * pct;
    if (mode === "dollars") setAmount(notional.toFixed(2));
    else if (refPrice) setQuantity((notional / refPrice).toString());
  };

  const onSubmit = async () => {
    if (!symbol.trim() || effectiveQty <= 0) return;
    setSubmitting(true);
    const ok = await submitOrder({
      symbol: symbol.trim(), assetType, side, type,
      quantity: effectiveQty,
      limitPrice: type === "limit" ? parseFloat(limitPrice) || undefined : undefined,
      stopPrice: type === "stop" ? parseFloat(stopPrice) || undefined : undefined,
      timeInForce: tif,
    });
    setSubmitting(false);
    if (ok) closeTicket();
  };

  const seg = (active: boolean) => `flex-1 rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${active ? "bg-zinc-700 text-white" : "text-zinc-400 hover:text-white"}`;

  return (
    <Dialog open={ticket.open} onOpenChange={(o) => !o && closeTicket()}>
      <DialogContent className="bg-zinc-900 border-zinc-800 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">Place Paper Order</DialogTitle>
          <DialogDescription className="text-zinc-400">Practice with virtual money — real prices, no real risk.</DialogDescription>
        </DialogHeader>

        {!authed ? (
          <div className="py-6 text-center">
            <p className="text-sm text-zinc-300 mb-4">Sign in to start paper trading.</p>
            <Button asChild className="bg-amber-500 hover:bg-amber-600 text-black font-bold"><Link href="/sign-in" onClick={closeTicket}>Sign In</Link></Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="text-xs text-zinc-500 mb-1 block">Symbol</label>
                <Input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="AAPL" className="bg-zinc-800 border-zinc-700 text-white uppercase" />
              </div>
              <div className="text-right">
                <div className="text-xs text-zinc-500">Live price</div>
                <div className="text-lg font-bold text-white font-mono h-7 flex items-center justify-end">
                  {loadingPrice ? <Loader2 className="h-4 w-4 animate-spin text-zinc-500" /> : fmtUSD(live)}
                </div>
              </div>
            </div>

            <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
              <button className={seg(assetType === "stock")} onClick={() => setAssetType("stock")}>Stock</button>
              <button className={seg(assetType === "crypto")} onClick={() => setAssetType("crypto")}>Crypto</button>
            </div>

            <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
              <button className={`flex-1 rounded-md px-3 py-1.5 text-sm font-bold transition-colors ${side === "buy" ? "bg-emerald-600 text-white" : "text-zinc-400 hover:text-white"}`} onClick={() => setSide("buy")}>Buy / Cover</button>
              <button className={`flex-1 rounded-md px-3 py-1.5 text-sm font-bold transition-colors ${side === "sell" ? "bg-rose-600 text-white" : "text-zinc-400 hover:text-white"}`} onClick={() => setSide("sell")}>Sell / Short</button>
            </div>

            <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
              {(["market", "limit", "stop"] as OrderType[]).map((t) => (
                <button key={t} className={seg(type === t)} onClick={() => setType(t)}>{t.charAt(0).toUpperCase() + t.slice(1)}</button>
              ))}
            </div>

            {/* Quantity in shares or dollars */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-zinc-500">Amount</label>
                <div className="flex gap-1 rounded-md bg-zinc-800/60 p-0.5 text-xs">
                  <button className={`px-2 py-0.5 rounded ${mode === "shares" ? "bg-zinc-700 text-white" : "text-zinc-400"}`} onClick={() => setMode("shares")}>Shares</button>
                  <button className={`px-2 py-0.5 rounded ${mode === "dollars" ? "bg-zinc-700 text-white" : "text-zinc-400"}`} onClick={() => setMode("dollars")}>Dollars</button>
                </div>
              </div>
              {mode === "shares" ? (
                <Input type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="bg-zinc-800 border-zinc-700 text-white" />
              ) : (
                <Input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$ amount" className="bg-zinc-800 border-zinc-700 text-white" />
              )}
              <div className="text-xs text-zinc-500 mt-1">
                {mode === "dollars" ? `≈ ${fmtQty(effectiveQty)} shares` : refPrice ? `≈ ${fmtUSD(effectiveQty * refPrice)}` : ""}
              </div>
            </div>

            {/* Buying-power presets */}
            <div className="flex gap-1.5">
              {[0.25, 0.5, 0.75, 1].map((pct) => (
                <button key={pct} onClick={() => applyPreset(pct)} className="flex-1 rounded-md bg-zinc-800/60 hover:bg-zinc-700 text-zinc-300 text-xs py-1.5 font-semibold">
                  {pct === 1 ? "Max" : `${pct * 100}%`}
                </button>
              ))}
            </div>

            {(type === "limit" || type === "stop") && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-zinc-500 mb-1 block">{type === "limit" ? "Limit price" : "Stop price"}</label>
                  <Input type="number" min="0" step="any" value={type === "limit" ? limitPrice : stopPrice}
                    onChange={(e) => (type === "limit" ? setLimitPrice(e.target.value) : setStopPrice(e.target.value))}
                    className="bg-zinc-800 border-zinc-700 text-white" />
                </div>
                <div>
                  <label className="text-xs text-zinc-500 mb-1 block">Time in force</label>
                  <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
                    <button className={seg(tif === "gtc")} onClick={() => setTif("gtc")}>GTC</button>
                    <button className={seg(tif === "day")} onClick={() => setTif("day")}>Day</button>
                  </div>
                </div>
              </div>
            )}

            {/* Plain-English confirmation */}
            <div className="rounded-lg bg-zinc-800/40 border border-zinc-700/40 p-3 text-sm space-y-1">
              <div className="text-zinc-300">
                {effectiveQty > 0 && symbol
                  ? <>{side === "buy" ? "Buy" : "Sell"} <span className="font-mono text-white">{fmtQty(effectiveQty)}</span> {symbol}{type !== "market" ? ` (${type})` : ""} {estCost ? <>≈ <span className="font-mono text-white">{fmtUSD(estCost)}</span> incl. {fmtUSD(COMMISSION)} fee</> : ""}</>
                  : "Enter a symbol and amount."}
              </div>
              <div className="flex justify-between text-xs"><span className="text-zinc-500">Buying power</span><span className="text-zinc-300 font-mono">{fmtUSD(buyingPower)}</span></div>
            </div>

            <Button onClick={onSubmit} disabled={submitting || !symbol.trim() || effectiveQty <= 0}
              className={`w-full font-bold ${side === "buy" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"} text-white`}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : `${side === "buy" ? "Buy" : "Sell"} ${symbol || ""}`.trim()}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
