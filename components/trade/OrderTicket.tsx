"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import { getLivePrice } from "@/lib/actions/paperTrading.actions";
import { TRADE_NOTE_MAX_LENGTH } from "@/lib/paper-trading/engine";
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
  const [thesis, setThesis] = useState("");
  const [live, setLive] = useState<number | null>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ticket.open) {
      setSymbol(ticket.symbol);
      setAssetType(ticket.assetType);
      setSide("buy"); setType("market"); setMode("shares");
      setQuantity(ticket.assetType === "crypto" ? "0.1" : "1");
      setAmount(""); setLimitPrice(""); setStopPrice(""); setThesis("");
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
      thesis: thesis.trim() || undefined,
    });
    setSubmitting(false);
    if (ok) closeTicket();
  };

  // 36px tall — the old py-1.5 pills were ~28px, below a comfortable tap size.
  const seg = (active: boolean) => `flex-1 rounded-md px-3 py-2 text-sm font-semibold transition-colors ${active ? "bg-surface-3 text-gray-100" : "text-zinc-400 hover:text-gray-100"}`;

  return (
    <Dialog open={ticket.open} onOpenChange={(o) => !o && closeTicket()}>
      {/* Capped height with internal scroll: with the limit/stop fields shown
          this form is taller than a small phone in landscape, and DialogContent
          has no max-height of its own. */}
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Place Paper Order</DialogTitle>
          <DialogDescription>Practice with virtual money — real prices, no real risk.</DialogDescription>
        </DialogHeader>

        {!authed ? (
          <div className="py-6 text-center">
            <p className="text-sm text-zinc-300 mb-4">Sign in to start paper trading.</p>
            <Button asChild className="bg-yellow-500 font-bold text-ink hover:bg-yellow-400"><Link href="/sign-in" onClick={closeTicket}>Sign In</Link></Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="text-xs text-zinc-500 mb-1 block">Symbol</label>
                <Input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} placeholder="AAPL" className="h-11 uppercase" />
              </div>
              <div className="text-right">
                <div className="text-xs text-zinc-500">Live price</div>
                <div className="text-lg font-bold text-gray-100 font-mono h-7 flex items-center justify-end">
                  {loadingPrice ? <Loader2 className="h-4 w-4 animate-spin text-zinc-500" /> : fmtUSD(live)}
                </div>
              </div>
            </div>

            <div role="group" aria-label="Asset type" className="flex gap-1 rounded-lg bg-surface-2 p-1">
              <button aria-pressed={assetType === "stock"} className={seg(assetType === "stock")} onClick={() => setAssetType("stock")}>Stock</button>
              <button aria-pressed={assetType === "crypto"} className={seg(assetType === "crypto")} onClick={() => setAssetType("crypto")}>Crypto</button>
            </div>

            <div role="group" aria-label="Order side" className="flex gap-1 rounded-lg bg-surface-2 p-1">
              <button aria-pressed={side === "buy"} className={`flex-1 rounded-md px-3 py-2 text-sm font-bold transition-colors ${side === "buy" ? "bg-emerald-600 text-white" : "text-zinc-400 hover:text-gray-100"}`} onClick={() => setSide("buy")}>Buy / Cover</button>
              <button aria-pressed={side === "sell"} className={`flex-1 rounded-md px-3 py-2 text-sm font-bold transition-colors ${side === "sell" ? "bg-rose-600 text-white" : "text-zinc-400 hover:text-gray-100"}`} onClick={() => setSide("sell")}>Sell / Short</button>
            </div>

            <div role="group" aria-label="Order type" className="flex gap-1 rounded-lg bg-surface-2 p-1">
              {(["market", "limit", "stop"] as OrderType[]).map((t) => (
                <button key={t} aria-pressed={type === t} className={seg(type === t)} onClick={() => setType(t)}>{t.charAt(0).toUpperCase() + t.slice(1)}</button>
              ))}
            </div>

            {/* Quantity in shares or dollars */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-zinc-500">Amount</label>
                <div role="group" aria-label="Amount unit" className="flex gap-1 rounded-md bg-surface-2 p-0.5 text-xs">
                  <button aria-pressed={mode === "shares"} className={`rounded px-2.5 py-1.5 font-medium ${mode === "shares" ? "bg-surface-3 text-gray-100" : "text-zinc-400 hover:text-gray-100"}`} onClick={() => setMode("shares")}>Shares</button>
                  <button aria-pressed={mode === "dollars"} className={`rounded px-2.5 py-1.5 font-medium ${mode === "dollars" ? "bg-surface-3 text-gray-100" : "text-zinc-400 hover:text-gray-100"}`} onClick={() => setMode("dollars")}>Dollars</button>
                </div>
              </div>
              {mode === "shares" ? (
                <Input type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-11" />
              ) : (
                <Input type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$ amount" className="h-11" />
              )}
              <div className="text-xs text-zinc-500 mt-1">
                {mode === "dollars" ? `≈ ${fmtQty(effectiveQty)} shares` : refPrice ? `≈ ${fmtUSD(effectiveQty * refPrice)}` : ""}
              </div>
            </div>

            {/* Buying-power presets */}
            <div className="flex gap-1.5">
              {[0.25, 0.5, 0.75, 1].map((pct) => (
                <button
                  key={pct}
                  onClick={() => applyPreset(pct)}
                  className="flex-1 rounded-md bg-surface-2 py-2 text-xs font-semibold text-zinc-300 hover:bg-surface-3"
                >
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
                    className="h-11" />
                </div>
                <div>
                  <label className="text-xs text-zinc-500 mb-1 block">Time in force</label>
                  <div role="group" aria-label="Time in force" className="flex gap-1 rounded-lg bg-surface-2 p-1">
                    <button aria-pressed={tif === "gtc"} className={seg(tif === "gtc")} onClick={() => setTif("gtc")}>GTC</button>
                    <button aria-pressed={tif === "day"} className={seg(tif === "day")} onClick={() => setTif("day")}>Day</button>
                  </div>
                </div>
              </div>
            )}

            {/* Why this trade? Optional, and last, so it never stands between
                the trader and the button. Captured here because the reasoning
                is only available now — a resting order may fill days later,
                filled by a cron with nobody watching. */}
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <label htmlFor="order-thesis" className="text-xs text-zinc-500">
                  Why this trade? <span className="text-zinc-600">(optional)</span>
                </label>
                {thesis.length > TRADE_NOTE_MAX_LENGTH - 100 && (
                  <span className="text-xs tabular-nums text-zinc-500">
                    {TRADE_NOTE_MAX_LENGTH - thesis.length} left
                  </span>
                )}
              </div>
              <Textarea
                id="order-thesis"
                value={thesis}
                onChange={(e) => setThesis(e.target.value)}
                maxLength={TRADE_NOTE_MAX_LENGTH}
                rows={2}
                placeholder="Breakout above the 200-day, earnings next week…"
                className="min-h-[4.5rem] resize-none text-sm"
              />
            </div>

            {/* Plain-English confirmation */}
            <div className="space-y-1 rounded-lg border border-hairline bg-surface-2 p-3 text-sm">
              <div className="text-zinc-300">
                {effectiveQty > 0 && symbol
                  ? <>{side === "buy" ? "Buy" : "Sell"} <span className="font-mono text-gray-100">{fmtQty(effectiveQty)}</span> {symbol}{type !== "market" ? ` (${type})` : ""} {estCost ? <>≈ <span className="font-mono text-gray-100">{fmtUSD(estCost)}</span> incl. {fmtUSD(COMMISSION)} fee</> : ""}</>
                  : "Enter a symbol and amount."}
              </div>
              <div className="flex justify-between text-xs"><span className="text-zinc-500">Buying power</span><span className="text-zinc-300 font-mono">{fmtUSD(buyingPower)}</span></div>
            </div>

            {/* Sticky so the confirm action stays reachable while the form
                scrolls inside the capped-height dialog. */}
            <Button onClick={onSubmit} disabled={submitting || !symbol.trim() || effectiveQty <= 0}
              className={`sticky bottom-0 h-12 w-full text-base font-bold text-white ${side === "buy" ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"}`}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : `${side === "buy" ? "Buy" : "Sell"} ${symbol || ""}`.trim()}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
