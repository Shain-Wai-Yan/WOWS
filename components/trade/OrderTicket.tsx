"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { usePaperTrading } from "@/components/PaperTradingProvider";
import { getLiveQuoteAndFx } from "@/lib/actions/paperTrading.actions";
import { signInHref } from "@/lib/config/auth-return";
import { marketDataHub } from "@/lib/market-engine/market-data-hub";
import {
  CRYPTO_VENUES,
  SUPPORTED_CRYPTO_VENUES,
  isBrowserMarketDataRestricted,
  type CryptoVenue,
} from "@/lib/market-engine/types";
import { TRADE_NOTE_MAX_LENGTH, canonicalPaperSymbol, computeFillPrice } from "@/lib/paper-trading/engine";
import type { PlaceOrderInput } from "@/lib/paper-trading/types";
import type { AssetType, OrderSide, OrderType, TimeInForce } from "@/lib/paper-trading/engine";
import { calculateRiskSize, type RiskSizingMetadata, type RiskSizingMode } from "@/lib/paper-trading/risk-sizing";
import { fmtUSD, fmtQty } from "@/components/trade/format";
import { parseCryptoSymbol } from "@/lib/instruments/crypto-symbol";
import { sameQuoteUnit } from "@/lib/paper-trading/currency";
import { isCrypto } from "@/lib/stream/symbols";
import { getMarketStatus, exchangeForSymbol } from "@/lib/exchange-metadata";
import {
  Loader2,
  X,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  MoreHorizontal,
  PanelRightClose,
  PanelRightOpen,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import useIsMobileLandscape from "@/hooks/useIsMobileLandscape";

const COMMISSION = 1;

function formatPrice(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val) || val <= 0) return '0.00';
  if (val >= 1) return val.toFixed(2);
  if (val >= 0.0001) return val.toFixed(4);
  return val.toPrecision(4);
}

function parseExitValue(
  mode: string,
  rawValue: string,
  referencePrice: number | null | undefined,
  kind: "take-profit" | "stop-loss",
  side: OrderSide,
): number | undefined {
  const value = Number(rawValue);
  if (!Number.isFinite(value) || value <= 0 || !referencePrice || referencePrice <= 0) return undefined;
  if (mode === "Price") return value;
  const isTakeProfit = kind === "take-profit";
  const movesUp = side === "buy" ? isTakeProfit : !isTakeProfit;
  if (mode === "Ticks") return referencePrice + (movesUp ? value : -value) * 0.01;
  const ratio = value / 100;
  return referencePrice * (movesUp ? 1 + ratio : 1 - ratio);
}

type OrderTicketProps = {
  /** The dashboard mounts a second view of the same ticket inside its dock. */
  mode?: "modal" | "dock";
};

export default function OrderTicket({ mode = "modal" }: OrderTicketProps) {
  const isMobileLandscape = useIsMobileLandscape();
  const {
    ticket,
    closeTicket,
    snapshot,
    refresh,
    submitOrder,
    setTicketPresentation,
    orderDockRegistered,
    authenticated,
    acknowledgeRisk,
  } = usePaperTrading();

  const [showRiskModal, setShowRiskModal] = useState(false);
  const [acknowledgingRisk, setAcknowledgingRisk] = useState(false);

  const [symbol, setSymbol] = useState("");
  const [assetType, setAssetType] = useState<AssetType>("stock");
  const [side, setSide] = useState<OrderSide>("buy");
  const [type, setType] = useState<OrderType>("limit");
  const [tif, setTif] = useState<TimeInForce>("day");

  // Units mode
  const [unitMode, setUnitMode] = useState<"units" | "dollars" | "percent" | RiskSizingMode>("units");
  const [quantity, setQuantity] = useState("1");
  const [amount, setAmount] = useState("");
  const [percent, setPercent] = useState("");
  const [riskValue, setRiskValue] = useState("");

  const [limitPrice, setLimitPrice] = useState("");
  const [stopPrice, setStopPrice] = useState("");
  const [thesis, setThesis] = useState("");
  const [venue, setVenue] = useState<CryptoVenue | 'auto'>('auto');
  const [live, setLive] = useState<number | null>(null);
  const [liveBid, setLiveBid] = useState<number | null>(null);
  const [liveAsk, setLiveAsk] = useState<number | null>(null);
  const [liveSpread, setLiveSpread] = useState<number | null>(null);
  const [quoteInfo, setQuoteInfo] = useState<{ asOf?: number; venue?: CryptoVenue; streaming?: boolean }>();
  const [quoteClock, setQuoteClock] = useState(0);
  const [fxRate, setFxRate] = useState<number>(1.0);
  const [currency, setCurrency] = useState<string>("USD");
  const [loadingPrice, setLoadingPrice] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [unconfirmedOrder, setUnconfirmedOrder] = useState<PlaceOrderInput>();
  const orderFieldsLocked = submitting || Boolean(unconfirmedOrder);
  const submissionInFlight = useRef(false);

  // Exits are submitted as attached native-price bracket orders.
  const [showExits, setShowExits] = useState(false);

  const [tpEnabled, setTpEnabled] = useState(false);
  const [tpMode, setTpMode] = useState("Price");
  const [tpValue, setTpValue] = useState("");

  const [slEnabled, setSlEnabled] = useState(false);
  const [slMode, setSlMode] = useState("Price");
  const [slValue, setSlValue] = useState("");

  // Extra Settings state
  const [showExtra, setShowExtra] = useState(false);

  useEffect(() => {
    setUnconfirmedOrder(undefined);
    if (ticket.open) {
      const canonical = canonicalPaperSymbol(ticket.symbol, ticket.assetType);
      setSymbol(canonical);
      setAssetType(ticket.assetType);
      setVenue(ticket.venue || 'auto');
      setSide(ticket.side ?? "buy");
      const exKey = ticket.assetType === 'stock' ? exchangeForSymbol(canonical, 'stock') : undefined;
      const status = exKey ? getMarketStatus(exKey) : undefined;
      const isClosed = ticket.assetType === 'stock' && Boolean(status && !status.isOpen);
      const requestedType = ticket.initialType ?? (isClosed ? "limit" : "limit");
      const resolvedType = isClosed && requestedType === "market" ? "limit" : requestedType;
      setType(resolvedType);
      setUnitMode("units");
      setQuantity(ticket.initialQuantity != null && ticket.initialQuantity > 0 ? String(ticket.initialQuantity) : (ticket.assetType === "crypto" ? "0.1" : "1"));
      setAmount(""); setLimitPrice(""); setStopPrice(""); setThesis(""); setPercent(""); setRiskValue("");
      setShowExits(false); setTpEnabled(false); setSlEnabled(false); setShowExtra(false); setTif("day");
      setTpMode("Price"); setSlMode("Price"); setTpValue(""); setSlValue("");
    }
  }, [ticket.open, ticket.symbol, ticket.assetType, ticket.side, ticket.initialQuantity, ticket.initialType, ticket.venue]);

  useEffect(() => {
    if (ticket.open && authenticated && !snapshot) refresh();
  }, [authenticated, refresh, snapshot, ticket.open]);

  useEffect(() => {
    if (!ticket.open) return;
    const tick = () => setQuoteClock(Date.now());
    tick();
    const timer = window.setInterval(tick, 5_000);
    return () => window.clearInterval(timer);
  }, [ticket.open]);

  useEffect(() => {
    setLive(null);
    setLiveBid(null);
    setLiveAsk(null);
    setLiveSpread(null);
    setQuoteInfo(undefined);
    setCurrency("USD");
    setFxRate(1);
    const selectedSymbol = symbol.trim();
    if (!ticket.open || !authenticated || !selectedSymbol) {
      setLoadingPrice(false);
      return;
    }

    let active = true;
    let referenceCurrency: string | undefined;
    let streamingQuote: { currency: string; asOf: number } | undefined;
    const requestedQuote = parseCryptoSymbol(selectedSymbol)?.quote;
    setLoadingPrice(true);
    const timeout = setTimeout(async () => {
      try {
        const quote = await getLiveQuoteAndFx(selectedSymbol, assetType, venue);
        if (!active || !quote) return;
        referenceCurrency = quote.quoteCurrency;
        setCurrency(quote.currency);
        setFxRate(quote.fxRate);
        if (streamingQuote && sameQuoteUnit(streamingQuote.currency, quote.quoteCurrency) &&
            streamingQuote.asOf >= (quote.asOf ?? 0)) return;
        setLive(quote.priceNative);
        setLiveBid(quote.bid ?? null);
        setLiveAsk(quote.ask ?? null);
        setLiveSpread(quote.spread ?? null);
        setQuoteInfo({ asOf: quote.asOf, venue: quote.venue });
      } catch {
        // An eligible stream can still supply a quote when the REST lookup fails.
      } finally {
        if (active) setLoadingPrice(false);
      }
    }, 200);

    const unsubscribe = assetType === "crypto" && (venue === "auto" || !isBrowserMarketDataRestricted(venue))
      ? marketDataHub.subscribeQuote(venue, selectedSymbol, (quote) => {
        if (!active || quote.isStale) return;
        if (referenceCurrency) {
          if (!sameQuoteUnit(quote.quote, referenceCurrency)) return;
        } else if (!sameQuoteUnit(quote.quote, "USD") || (requestedQuote && !sameQuoteUnit(quote.quote, requestedQuote))) {
          return; // Non-USD quotes require the server's FX reference.
        }
        const asOf = quote.exchangeTimestamp || quote.receivedAt;
        streamingQuote = { currency: quote.quote, asOf };
        setLive((quote.ask + quote.bid) / 2);
        setLiveBid(quote.bid);
        setLiveAsk(quote.ask);
        setLiveSpread(quote.spread);
        setQuoteInfo({ asOf, venue: quote.venue, streaming: true });
        setLoadingPrice(false);
      })
      : undefined;

    return () => {
      active = false;
      clearTimeout(timeout);
      unsubscribe?.();
    };
  }, [authenticated, ticket.open, symbol, assetType, venue]);

  const buyingPower = snapshot?.valuation?.buyingPower ?? 0;
  const accountEquity = snapshot?.valuation?.equity ?? 0;
  const canonicalSymbol = canonicalPaperSymbol(symbol.trim(), assetType);
  const exchangeKey = assetType === 'stock' ? exchangeForSymbol(symbol.trim(), 'stock') : undefined;
  const marketStatus = exchangeKey ? getMarketStatus(exchangeKey) : undefined;
  const isMarketClosed = assetType === 'stock' && (!marketStatus || !marketStatus.isOpen);
  const activePosition = snapshot?.valuation?.positions?.find(
    (p) => canonicalPaperSymbol(p.symbol, p.assetType) === canonicalSymbol
  );
  const isLong = (activePosition?.quantity ?? 0) > 0;
  const isShort = (activePosition?.quantity ?? 0) < 0;
  const posQty = Math.abs(activePosition?.quantity ?? 0);

  const quoteAge = quoteInfo?.asOf ? Math.max(0, quoteClock - quoteInfo.asOf) : null;
  const recentQuote = !loadingPrice && live !== null && quoteAge !== null && quoteAge <= (assetType === "crypto" ? 15_000 : 60_000);
  const quoteLabel = loadingPrice ? "Getting quote…" : live === null ? "Quote unavailable"
    : quoteAge === null ? "Quote time unavailable"
    : !recentQuote ? "Last available quote"
    : quoteInfo?.streaming ? "Live quote" : "Recent quote";
  const quoteVenue = quoteInfo?.venue ? CRYPTO_VENUES[quoteInfo.venue].name : exchangeKey;

  const currentSidePrice = side === 'buy' ? (liveAsk ?? live) : (liveBid ?? live);
  const refPrice = type === "limit" ? parseFloat(limitPrice) || currentSidePrice : type === "stop" ? parseFloat(stopPrice) || currentSidePrice : currentSidePrice;
  const riskEntryPrice = type === 'market' && refPrice ? computeFillPrice(side, 'market', refPrice) : refPrice;
  const resolvedStopLoss = slEnabled ? parseExitValue(slMode, slValue, refPrice, "stop-loss", side) : undefined;
  const isRiskMode = unitMode === "risk_dollars" || unitMode === "risk_percent";
  const riskInput = Number(riskValue);
  const riskBudgetUsd = unitMode === "risk_percent"
    ? accountEquity * riskInput / 100
    : riskInput;
  const riskBudgetCannotCoverFees = Number.isFinite(riskBudgetUsd)
    && riskBudgetUsd > 0
    && riskBudgetUsd <= COMMISSION * 2;
  const riskResult = isRiskMode && riskEntryPrice && resolvedStopLoss
    ? calculateRiskSize({
        mode: unitMode,
        value: riskInput,
        equityUsd: accountEquity,
        entryPriceNative: riskEntryPrice,
        stopPriceNative: resolvedStopLoss,
        fxRate,
        assetType,
        side,
        buyingPowerUsd: buyingPower,
        commissionPerFillUsd: COMMISSION,
      })
    : null;

  // Canonical quantity to submit
  let effectiveQty = 0;
  if (isRiskMode) {
    effectiveQty = riskResult?.quantity ?? 0;
  } else if (unitMode === "dollars") {
    effectiveQty = refPrice && parseFloat(amount) > 0 ? parseFloat(amount) / (refPrice * fxRate) : 0;
  } else if (unitMode === "percent") {
    const pct = parseFloat(percent);
    if (!isNaN(pct) && pct > 0 && refPrice) {
      effectiveQty = ((pct / 100) * buyingPower) / (refPrice * fxRate);
    }
  } else {
    effectiveQty = parseFloat(quantity) || 0;
  }

  const notionalNative = refPrice && effectiveQty > 0 ? effectiveQty * refPrice : null;
  const notionalUsd = notionalNative ? notionalNative * fxRate : null;
  const initialMarginUsd = notionalUsd ? notionalUsd * (assetType === 'crypto' ? 1.0 : 0.5) : null;
  // WOWS has 1:2 leverage (50% initial margin) for stocks, 1:1 for crypto.
  const estCost = notionalUsd ? notionalUsd + COMMISSION : null;

  const sendOrder = async (input: PlaceOrderInput) => {
    if (submissionInFlight.current) return;
    submissionInFlight.current = true;
    setSubmitting(true);
    try {
      const outcome = await submitOrder(input);
      setUnconfirmedOrder(outcome === "unconfirmed" ? input : undefined);
      if (outcome !== "accepted") return;
      if (mode === "modal") {
        closeTicket();
        return;
      }
      setQuantity("1");
      setAmount("");
      setPercent("");
      setRiskValue("");
      setLimitPrice("");
      setStopPrice("");
      setThesis("");
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  };

  const executeOrderSubmission = async () => {
    const finalSymbol = canonicalPaperSymbol(symbol.trim(), assetType);
    if (!finalSymbol || effectiveQty <= 0) return;
    const takeProfitPrice = tpEnabled ? parseExitValue(tpMode, tpValue, refPrice, "take-profit", side) : undefined;
    const stopLossPrice = resolvedStopLoss;
    if ((tpEnabled && !takeProfitPrice) || (slEnabled && !stopLossPrice)) {
      toast.error("Enter valid take-profit and stop-loss values.");
      return;
    }
    if (isRiskMode && (!riskResult || !riskResult.affordable)) {
      toast.error(riskResult ? "Risk-sized order exceeds available buying power." : "Enter a valid risk budget, entry, and stop-loss.");
      return;
    }
    const riskSizing: RiskSizingMetadata | undefined = isRiskMode && riskResult && riskEntryPrice && stopLossPrice
      ? {
          ...riskResult,
          mode: unitMode,
          riskPercent: unitMode === "risk_percent" ? Number(riskValue) : undefined,
          entryPriceNative: riskEntryPrice,
          stopPriceNative: stopLossPrice,
          fxRate,
        }
      : undefined;
    const resolvedLimitPrice = type === "limit" ? (parseFloat(limitPrice) || (refPrice ?? undefined)) : undefined;
    const resolvedStopPrice = type === "stop" ? (parseFloat(stopPrice) || (refPrice ?? undefined)) : undefined;
    await sendOrder({
      symbol: finalSymbol, assetType, side, type,
      quantity: effectiveQty,
      limitPrice: resolvedLimitPrice,
      stopPrice: resolvedStopPrice,
      timeInForce: tif,
      venue: assetType === "crypto" ? venue : undefined,
      takeProfitPrice,
      stopLossPrice,
      riskSizing,
      thesis: thesis.trim() || undefined,
    });
  };

  const onSubmit = async () => {
    if (unconfirmedOrder) {
      await sendOrder(unconfirmedOrder);
      return;
    }
    if (isMarketClosed && type === "market") {
      toast.error(`Market is currently closed for ${symbol.trim()} (${marketStatus?.detail} on ${exchangeKey}). Switched to a Limit order to queue on the order book.`);
      setType("limit");
      if (refPrice != null) setLimitPrice(formatPrice(refPrice));
      return;
    }
    if (snapshot && snapshot.hasAcknowledgedSimulatedRisk === false) {
      setShowRiskModal(true);
      return;
    }
    await executeOrderSubmission();
  };

  const handleAcknowledgeAndSubmit = async () => {
    setAcknowledgingRisk(true);
    try {
      const ok = await acknowledgeRisk();
      if (ok) {
        setShowRiskModal(false);
        await executeOrderSubmission();
      }
    } finally {
      setAcknowledgingRisk(false);
    }
  };

  const getButtonText = () => {
    const qty = effectiveQty > 0 ? fmtQty(effectiveQty) : 0;
    const sym = canonicalSymbol || symbol || "";
    const activePrice = type === "market"
      ? "MARKET"
      : type === "limit"
        ? (limitPrice ? limitPrice : (refPrice != null ? formatPrice(refPrice) : ""))
        : (stopPrice ? stopPrice : (refPrice != null ? formatPrice(refPrice) : ""));
    const typ = type === "limit" ? "LIMIT" : type === "stop" ? "STOP" : "";
    if (type === "market") return `${qty} ${sym} @ MARKET`;
    if (activePrice) return `${qty} ${sym} @ ${activePrice} ${typ}`.trim();
    return `${qty} ${sym} @ ${typ}`.trim();
  };

  const getActionDetails = () => {
    let title = side === "buy" ? "Buy" : "Sell";
    let explanation = "";

    if (side === "sell") {
      if (isLong) {
        if (effectiveQty < posQty - 1e-6) {
          title = "Sell (Reduce Long)";
          explanation = `Reduces Long from ${fmtQty(posQty)} to ${fmtQty(posQty - effectiveQty)}`;
        } else if (Math.abs(effectiveQty - posQty) <= 1e-6) {
          title = "Sell (Close Position)";
          explanation = "Closes entire Long position";
        } else {
          title = "Sell (Flip to Short)";
          explanation = `Closes Long, opens ${fmtQty(effectiveQty - posQty)} Short`;
        }
      } else if (isShort) {
        title = "Sell (Increase Short)";
        explanation = `Increases Short to ${fmtQty(posQty + effectiveQty)}`;
      } else {
        title = "Sell (Open Short)";
        explanation = "Opens new Short position";
      }
    } else {
      if (isShort) {
        if (effectiveQty < posQty - 1e-6) {
          title = "Buy (Reduce Short)";
          explanation = `Covers Short, ${fmtQty(posQty - effectiveQty)} remaining`;
        } else if (Math.abs(effectiveQty - posQty) <= 1e-6) {
          title = "Buy (Close Short)";
          explanation = "Covers and closes entire Short position";
        } else {
          title = "Buy (Flip to Long)";
          explanation = `Covers Short, opens ${fmtQty(effectiveQty - posQty)} Long`;
        }
      } else if (isLong) {
        title = "Buy (Increase Long)";
        explanation = `Increases Long to ${fmtQty(posQty + effectiveQty)}`;
      } else {
        title = "Buy (Open Long)";
        explanation = "Opens new Long position";
      }
    }

    if (isMarketClosed) {
      if (type === "market") {
        title = `${title} • Market Closed`;
        explanation = `Market closed (${marketStatus?.detail} on ${exchangeKey}). Switch to Limit order to queue on the book.`;
      } else if (type === "limit") {
        explanation = explanation ? `${explanation} • Queued for ${exchangeKey} open` : `Queued for ${exchangeKey} open (${marketStatus?.detail})`;
      }
    }

    return { title, explanation };
  };

  const { title: actionTitle, explanation: actionExplanation } = getActionDetails();

  const toggleUnitMode = () => setUnitMode((prev) => prev === "units" ? "dollars" : prev === "dollars" ? "percent" : "units");

  const shouldRender = mode === "dock"
    ? ticket.open && ticket.presentation === "dock"
    : ticket.open && ticket.presentation !== "dock";

  if (!shouldRender) return null;

  const body = (
        !authenticated ? (
          <div className="relative px-5 py-6 text-left sm:px-6">
            {mode === "modal" && (
              <>
                <DialogTitle className="pr-9 text-lg font-semibold text-text-primary">Sign In</DialogTitle>
                <button type="button" onClick={closeTicket} aria-label="Close order ticket" className="absolute top-3 right-3 grid size-9 place-items-center rounded-lg text-text-secondary hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent-ink"><X className="size-4" aria-hidden /></button>
              </>
            )}
            {mode === "modal" ? <DialogDescription className="mt-1 text-sm text-text-secondary">Sign in to open the paper order ticket.</DialogDescription> : <p className="text-sm text-text-secondary">Sign in to open the paper order ticket.</p>}
            <Button asChild className="mt-5 h-11 w-full bg-brand-500 font-semibold text-ink hover:bg-brand-400"><Link href={signInHref(ticket.returnTo)} onClick={closeTicket}>Sign in</Link></Button>
          </div>
        ) : (
          <>
            <div className={`z-10 shrink-0 border-b border-hairline bg-surface-1 ${isMobileLandscape ? "px-3 py-1.5" : "space-y-2 px-3 py-3 sm:px-4"}`}>
              {mode === "modal" ? (
                <>
                  <DialogTitle className={isMobileLandscape ? "sr-only" : "text-base font-semibold tracking-tight text-text-primary"}>Order Ticket</DialogTitle>
                  <DialogDescription className="sr-only">Review and place a simulated order.</DialogDescription>
                </>
              ) : !isMobileLandscape && <p className="text-sm font-semibold text-text-primary">Order ticket</p>}
              <div className="flex min-w-0 items-center gap-1.5">
                <fieldset disabled={orderFieldsLocked} className="flex min-w-0 flex-1 items-center gap-1.5">
                  <input
                    value={symbol}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setSymbol(val);
                      if (isCrypto(val)) {
                        setAssetType('crypto');
                      } else {
                        setAssetType('stock');
                      }
                    }}
                    onBlur={() => {
                      if (assetType === 'crypto' && symbol.trim()) {
                        const canonical = canonicalPaperSymbol(symbol, 'crypto');
                        if (canonical && canonical !== symbol) {
                          setSymbol(canonical);
                        }
                      }
                    }}
                    placeholder="SYMBOL"
                    aria-label="Order symbol"
                    className={`min-w-0 flex-1 rounded-lg border border-hairline-strong bg-surface-2 px-2 font-mono font-semibold text-text-primary uppercase placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-accent-ink ${isMobileLandscape ? "h-7 text-xs" : "h-9 text-sm"}`}
                  />
                  <select
                    aria-label="Asset type"
                    value={assetType}
                    onChange={(e) => setAssetType(e.target.value as AssetType)}
                    className={`shrink-0 rounded-lg border border-hairline-strong bg-surface-2 font-medium text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink ${isMobileLandscape ? "h-7 px-1 text-[10px]" : "h-9 px-1.5 text-xs"}`}
                  >
                    <option value="stock">Stock</option>
                    <option value="crypto">Crypto</option>
                  </select>

                  {assetType === 'crypto' && (
                    <select
                      aria-label="Execution venue"
                      value={venue}
                      onChange={(e) => setVenue(e.target.value as CryptoVenue | 'auto')}
                      className={`min-w-0 max-w-[34%] shrink-0 truncate rounded-lg border border-hairline-strong bg-surface-2 font-medium text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink ${isMobileLandscape ? "h-7 px-1 text-[10px]" : "h-9 px-1.5 text-xs"}`}
                    >
                      <option value="auto">Auto</option>
                      {SUPPORTED_CRYPTO_VENUES.map((candidate) => (
                        <option key={candidate} value={candidate}>{CRYPTO_VENUES[candidate].name}</option>
                      ))}
                    </select>
                  )}

                  {isMobileLandscape && live && (
                    <div className="flex items-center gap-1.5 ml-1 shrink-0">
                      <span className="font-mono text-[11px] font-bold text-gray-200">
                        ${formatPrice(live)}
                      </span>
                      <span className="text-[8px] text-zinc-500 uppercase font-medium">{currency}</span>
                    </div>
                  )}
                </fieldset>
                <div className="shrink-0 ml-auto flex gap-1 sm:gap-1.5 text-zinc-400 items-center">
                  {orderDockRegistered && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label="Order panel menu"
                          title="Order panel menu"
                          className={`flex items-center justify-center rounded-lg text-zinc-400 neu-btn hover:text-gray-200 transition-colors ${isMobileLandscape ? "h-6 w-6" : "h-7 w-7 sm:h-8 sm:w-8"}`}
                        >
                          <MoreHorizontal className={isMobileLandscape ? "h-4 w-4" : "h-4 sm:h-5 w-4 sm:w-5"} aria-hidden="true" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        sideOffset={8}
                        className="w-56 border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] neu-card p-1.5 text-zinc-300 shadow-elev-overlay"
                      >
                        <DropdownMenuItem
                          disabled={orderFieldsLocked}
                          onSelect={() => setTicketPresentation(ticket.presentation === "dock" ? "modal" : "dock")}
                          className="h-9 cursor-pointer gap-2 text-[13px] rounded-lg neu-btn"
                        >
                          {ticket.presentation === "dock" ? (
                            <PanelRightClose className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <PanelRightOpen className="h-4 w-4" aria-hidden="true" />
                          )}
                          {ticket.presentation === "dock" ? "Undock order panel" : "Dock order panel"}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                  <button
                    type="button"
                    onClick={closeTicket}
                    aria-label="Close order ticket"
                    title="Close order ticket"
                    className={`grid shrink-0 place-items-center rounded-lg text-text-secondary hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-accent-ink ${isMobileLandscape ? "size-7" : "size-9"}`}
                  >
                    <X className={isMobileLandscape ? "h-4 w-4" : "h-4 sm:h-5 w-4 sm:w-5"} />
                  </button>
                </div>
              </div>
              {!isMobileLandscape && (
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-text-secondary" aria-live="polite">
                  <span className="flex items-center gap-1.5"><span aria-hidden className={`size-1.5 shrink-0 rounded-full ${recentQuote ? "bg-positive" : "bg-accent-ink"}`} />{[quoteLabel, quoteVenue, live !== null ? currency : undefined].filter(Boolean).join(" · ")}</span>
                  {quoteInfo?.asOf && <time className="tabular-nums" dateTime={new Date(quoteInfo.asOf).toISOString()} title="Quote time in your local time zone">{new Date(quoteInfo.asOf).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" })}</time>}
                </div>
              )}
            </div>

            {/* Scrollable Middle Content */}
            <fieldset disabled={orderFieldsLocked} className="relative min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-surface-0">
              {/* Active Position Badge */}
              {activePosition && Math.abs(activePosition.quantity) > 1e-6 ? (
                <div className={`${isMobileLandscape ? "mx-3 mt-1.5 p-1.5 text-[11px]" : "mx-4 mt-3 p-2.5 text-[12px]"} rounded-xl border border-[var(--neu-rim-dark)] neu-inset-sm flex items-center justify-between`}>
                  <div className="flex flex-col min-w-0 pr-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">Position:</span>
                      <span className={`font-bold font-mono ${isMobileLandscape ? "text-[11px]" : "text-[13px]"} ${isLong ? "text-blue-400" : "text-rose-400"}`}>
                        {isLong ? "LONG" : "SHORT"} {fmtQty(posQty)} {activePosition.symbol}
                      </span>
                      {isMobileLandscape && (
                        <span className={`font-mono font-semibold text-[11px] ${activePosition.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          ({activePosition.unrealizedPnl >= 0 ? "+" : ""}{fmtUSD(activePosition.unrealizedPnl)})
                        </span>
                      )}
                    </div>
                    {!isMobileLandscape && (
                      <div className="text-[11px] text-zinc-400 mt-0.5 flex items-center gap-2">
                        <span>Avg: <span className="font-mono text-zinc-300">${((activePosition.avgCostNative ?? activePosition.avgCost) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span></span>
                        <span>•</span>
                        <span>P&L: <span className={`font-mono font-semibold ${activePosition.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {activePosition.unrealizedPnl >= 0 ? "+" : ""}{fmtUSD(activePosition.unrealizedPnl)}
                        </span></span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSide(isLong ? "sell" : "buy");
                      if (isMarketClosed) {
                        setType("limit");
                        if (refPrice != null) setLimitPrice(formatPrice(refPrice));
                        toast.info(`Market is closed for ${symbol.trim()} (${marketStatus?.detail} on ${exchangeKey}). Switched to Limit order to queue on the order book.`);
                      } else {
                        setType("market");
                      }
                      setUnitMode("units");
                      setQuantity(String(posQty));
                    }}
                    className={`shrink-0 font-semibold rounded-lg neu-btn text-rose-400 hover:text-rose-300 border border-rose-500/30 transition-all ${isMobileLandscape ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]"}`}
                    title={isMarketClosed ? "Queue Limit order to close full position" : "Fill ticket to close full position at market"}
                  >
                    Close Position
                  </button>
                </div>
              ) : (
                !isMobileLandscape && (
                  <div className="mx-4 mt-3 px-3 py-1.5 rounded-lg border border-[var(--neu-rim-dark)] neu-inset-sm flex items-center justify-between text-[11px] text-zinc-500">
                    <span>Position: <strong className="text-zinc-400 font-normal">None (Flat)</strong></span>
                    {side === 'sell' ? (
                      <span className="text-rose-600 dark:text-rose-400 font-medium">Selling opens a Short</span>
                    ) : (
                      <span className="text-blue-600 dark:text-blue-400 font-medium">Buying opens a Long</span>
                    )}
                  </div>
                )
              )}

              {/* Buy/Sell Split Button */}
              <div className={isMobileLandscape ? "px-3 py-1.5" : "px-4 py-3"}>
                <div className="flex w-full rounded-xl overflow-hidden relative border border-[var(--neu-rim-dark)] neu-inset p-1 gap-2">
                  {/* Sell Button */}
                  <button
                    type="button"
                    className={`flex-1 flex flex-col transition-all rounded-lg cursor-pointer ${
                      isMobileLandscape ? "p-1.5" : "p-2.5"
                    } ${
                      side === 'sell'
                        ? 'bg-gradient-to-br from-rose-500 to-rose-600 dark:from-rose-600 dark:to-rose-700 text-white shadow-[0_2px_12px_rgba(244,63,94,0.4)] border border-rose-400/80 ring-1 ring-rose-400/40'
                        : 'neu-btn border border-[var(--neu-rim-dark)] hover:border-rose-500/60 hover:bg-rose-500/10'
                    }`}
                    onClick={() => setSide('sell')}
                    aria-pressed={side === 'sell'}
                  >
                    <div className="flex flex-col items-start w-full pr-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className={`font-semibold ${isMobileLandscape ? "text-[10px]" : "text-[12px]"} ${
                          side === 'sell' ? 'text-white font-bold' : 'text-rose-600 dark:text-rose-400 font-semibold'
                        }`}>
                          Sell
                        </span>
                        {liveBid != null && (
                          <span className={`text-[8px] font-mono uppercase px-1 py-0.5 rounded font-semibold ${
                            side === 'sell'
                              ? 'bg-rose-700/60 text-white border border-rose-300/40'
                              : 'neu-inset-sm text-rose-600/80 dark:text-rose-400/80 border border-rose-500/20'
                          }`}>
                            BID
                          </span>
                        )}
                      </div>
                      <span className={`tracking-tight font-bold font-mono mt-0.5 ${isMobileLandscape ? "text-[13px]" : "text-[18px]"} ${
                        side === 'sell' ? 'text-white font-extrabold' : 'text-rose-600 dark:text-rose-400 font-bold'
                      }`}>
                        {liveBid ? formatPrice(liveBid) : (live ? formatPrice(live) : '—')}{' '}
                        <small className={`${isMobileLandscape ? "text-[8px] font-medium" : "text-[9px] font-medium"} ${
                          side === 'sell' ? 'text-rose-100/90' : 'text-zinc-500 dark:text-zinc-400'
                        }`}>
                          {currency}
                        </small>
                      </span>
                    </div>
                  </button>

                  {/* Spread Divider */}
                  <div
                    className={`absolute left-1/2 -translate-x-1/2 neu-card-sm rounded-full text-zinc-700 dark:text-zinc-300 font-mono font-bold z-10 border border-[var(--neu-rim-dark)] shadow-xs ${
                      isMobileLandscape ? "bottom-2 text-[8px] px-1.5 py-0.5" : "bottom-3 text-[10px] px-2 py-0.5"
                    }`}
                    title={liveSpread != null ? `Spread: $${formatPrice(liveSpread)}` : 'Spread'}
                  >
                    {liveSpread != null ? `$${formatPrice(liveSpread)}` : '0.00'}
                  </div>

                  {/* Buy Button */}
                  <button
                    type="button"
                    className={`flex-1 flex flex-col transition-all rounded-lg cursor-pointer ${
                      isMobileLandscape ? "p-1.5" : "p-2.5"
                    } ${
                      side === 'buy'
                        ? 'bg-gradient-to-br from-blue-500 to-blue-600 dark:from-blue-600 dark:to-blue-700 text-white shadow-[0_2px_12px_rgba(59,130,246,0.4)] border border-blue-400/80 ring-1 ring-blue-400/40'
                        : 'neu-btn border border-[var(--neu-rim-dark)] hover:border-blue-500/60 hover:bg-blue-500/10'
                    }`}
                    onClick={() => setSide('buy')}
                    aria-pressed={side === 'buy'}
                  >
                    <div className="flex flex-col items-end w-full pl-1.5">
                      <div className="flex items-center gap-1.5">
                        {liveAsk != null && (
                          <span className={`text-[8px] font-mono uppercase px-1 py-0.5 rounded font-semibold ${
                            side === 'buy'
                              ? 'bg-blue-700/60 text-white border border-blue-300/40'
                              : 'neu-inset-sm text-blue-600/80 dark:text-blue-400/80 border border-blue-500/20'
                          }`}>
                            ASK
                          </span>
                        )}
                        <span className={`font-semibold ${isMobileLandscape ? "text-[10px]" : "text-[12px]"} ${
                          side === 'buy' ? 'text-white font-bold' : 'text-blue-600 dark:text-blue-400 font-semibold'
                        }`}>
                          Buy
                        </span>
                      </div>
                      <span className={`tracking-tight font-bold font-mono mt-0.5 ${isMobileLandscape ? "text-[13px]" : "text-[18px]"} ${
                        side === 'buy' ? 'text-white font-extrabold' : 'text-blue-600 dark:text-blue-400 font-bold'
                      }`}>
                        {liveAsk ? formatPrice(liveAsk) : (live ? formatPrice(live) : '—')}{' '}
                        <small className={`${isMobileLandscape ? "text-[8px] font-medium" : "text-[9px] font-medium"} ${
                          side === 'buy' ? 'text-blue-100/90' : 'text-zinc-500 dark:text-zinc-400'
                        }`}>
                          {currency}
                        </small>
                      </span>
                    </div>
                  </button>
                </div>
                {assetType === 'crypto' && (
                  <div className="flex items-center justify-between mt-1 px-1 text-[9px] text-zinc-500 font-mono">
                    <span>Indicative live BBO</span>
                    <span>Authoritative fill on submit</span>
                  </div>
                )}
              </div>

              {/* Order Type Tabs */}
              <div className={`mx-3 sm:mx-4 mb-3 sm:mb-4 flex items-center justify-between neu-inset-sm rounded-xl p-1 gap-2 border border-[var(--neu-rim-dark)]`}>
                {(["market", "limit", "stop"] as OrderType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`flex-1 py-1.5 sm:py-2 text-center transition-all font-semibold rounded-lg cursor-pointer ${isMobileLandscape ? "text-[11px]" : "text-[12px]"} ${type === t ? "neu-btn-active text-accent-ink font-bold shadow-xs" : "neu-btn text-zinc-400 hover:text-gray-200"}`}
                    onClick={() => setType(t)}
                    aria-pressed={type === t}
                  >
                    {t.charAt(0).toUpperCase() + t.slice(1)}
                  </button>
                ))}
              </div>

              {isMarketClosed && type === "market" && (
                <div className="mx-3 mb-3 flex items-start gap-2 rounded-xl border border-brand-500/35 bg-brand-400/10 p-2.5 text-xs sm:mx-4">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-accent-ink" aria-hidden />
                  <div className="flex-1">
                    <p className="font-semibold text-text-primary">
                      {marketStatus?.label || "Market closed"}{exchangeKey ? ` · ${exchangeKey}` : ""}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
                      {marketStatus?.detail ? `${marketStatus.detail}. ` : ""}Use a{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setType("limit");
                          if (refPrice != null) setLimitPrice(formatPrice(refPrice));
                        }}
                        className="rounded-sm font-semibold text-accent-ink underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-accent-ink"
                      >
                        limit order
                      </button>{" "}
                      to queue for the next session.
                    </p>
                  </div>
                </div>
              )}
              {isMarketClosed && type === "limit" && (
                <div className="mx-3 mb-3 rounded-lg border border-blue-500/25 bg-blue-500/8 px-3 py-2 text-xs text-text-secondary sm:mx-4">
                  If submitted, this order will queue for the {exchangeKey} open.
                </div>
              )}

              <div className={isMobileLandscape ? "px-3 grid grid-cols-2 gap-2 mb-2" : "px-4 space-y-4"}>

                {/* Price Input */}
                <div className={isMobileLandscape ? "space-y-1" : "space-y-1.5"}>
                  <label className={`text-zinc-400 font-medium ${isMobileLandscape ? "text-[10px]" : "text-[12px]"}`}>Price</label>
                  <div className={`flex items-center neu-inset-sm border rounded-xl focus-within:border-brand-500/50 transition-colors ${isMobileLandscape ? "h-8 px-2" : "h-10 px-3"} ${type === 'market' ? 'opacity-50 border-transparent cursor-not-allowed' : 'border-[var(--neu-rim-dark)]'}`}>
                    <input
                      type="number" min="0" step="any"
                      disabled={type === 'market'}
                      value={type === 'market' ? '' : type === 'limit' ? limitPrice : stopPrice}
                      onChange={(e) => type === 'limit' ? setLimitPrice(e.target.value) : setStopPrice(e.target.value)}
                      className={`flex-1 bg-transparent font-mono outline-none text-gray-100 disabled:cursor-not-allowed ${isMobileLandscape ? "text-[12px]" : "text-[14px]"}`}
                      placeholder={type === "market" ? "Market price" : live ? formatPrice(live) : "Enter price"}
                      aria-label={type === "stop" ? "Stop price" : "Limit price"}
                    />
                    {loadingPrice && <Loader2 className="mr-1 h-3 w-3 animate-spin text-zinc-500" aria-label="Updating price" />}
                    <span className={`text-zinc-400 text-right font-medium ${isMobileLandscape ? "text-[10px] w-8" : "text-[12px] w-10"}`}>{currency}</span>
                  </div>
                </div>

                {/* Units Input */}
                <div className={isMobileLandscape ? "space-y-1" : "space-y-1.5"}>
                  <div className="flex justify-between items-center">
                    <select
                      aria-label="Quantity mode"
                      value={unitMode}
                      onChange={(e) => {
                        const next = e.target.value as typeof unitMode;
                        setUnitMode(next);
                        if (next === 'risk_dollars' || next === 'risk_percent') {
                          setShowExits(true);
                          setSlEnabled(true);
                        }
                      }}
                      className={`rounded-lg border border-[var(--neu-rim-dark)] neu-btn pr-1 font-medium text-zinc-300 outline-none ${isMobileLandscape ? "h-4 text-[10px]" : "h-6 px-1.5 text-[11px]"}`}
                    >
                      <option value="units">Units</option>
                      <option value="dollars">Currency (USD)</option>
                      <option value="percent">% balance</option>
                      <option value="risk_dollars">Risk $</option>
                      <option value="risk_percent">Risk % equity</option>
                    </select>
                  </div>
                  <div className={`flex items-center neu-inset-sm border border-[var(--neu-rim-dark)] rounded-xl focus-within:border-brand-500/50 transition-colors ${isMobileLandscape ? "h-8 px-2" : "h-10 px-3"}`}>
                    <input
                      type="number" min="0" step="any"
                      value={unitMode === 'units' ? quantity : unitMode === 'dollars' ? amount : unitMode === 'percent' ? percent : riskValue}
                      onChange={(e) => {
                        if (unitMode === 'units') setQuantity(e.target.value);
                        else if (unitMode === 'dollars') setAmount(e.target.value);
                        else if (unitMode === 'percent') setPercent(e.target.value);
                        else setRiskValue(e.target.value);
                      }}
                      className={`flex-1 bg-transparent font-mono outline-none text-gray-100 ${isMobileLandscape ? "text-[12px]" : "text-[14px]"}`}
                      placeholder="1"
                      aria-label="Order quantity"
                    />
                    <button
                      type="button"
                      onClick={toggleUnitMode}
                      className="p-1 neu-btn rounded-md text-zinc-400 hover:text-gray-200 transition-colors"
                    >
                      <ArrowLeftRight className={isMobileLandscape ? "w-3 h-3" : "w-3.5 h-3.5"} />
                    </button>
                    <span className={`text-right font-medium text-zinc-400 ${isMobileLandscape ? "text-[10px] w-14" : "text-[12px] w-20"}`}>
                      {unitMode === 'units'
                        ? (assetType === 'stock' ? 'Shares' : (parseCryptoSymbol(symbol)?.base || 'Units'))
                        : unitMode === 'dollars' || unitMode === 'risk_dollars'
                          ? 'USD'
                          : '%'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Exits Accordion */}
              <div className="border-t border-[var(--neu-rim-dark)]">
                <button type="button"
                  className={`flex items-center justify-between w-full font-bold text-gray-200 hover:bg-[var(--neu-surface-raised)] transition-colors ${isMobileLandscape ? "px-3 py-1.5 text-[11px]" : "px-4 py-2.5 text-[13px]"}`}
                  onClick={() => setShowExits(!showExits)}
                >
                  Exits
                  {showExits ? <ChevronUp className={isMobileLandscape ? "w-3.5 h-3.5 text-zinc-400" : "w-4 h-4 text-zinc-400"} /> : <ChevronDown className={isMobileLandscape ? "w-3.5 h-3.5 text-zinc-400" : "w-4 h-4 text-zinc-400"} />}
                </button>

                {showExits && (
                  <div className={`space-y-3 ${isMobileLandscape ? "px-3 pb-2 space-y-2" : "px-4 pb-4 space-y-4"}`}>
                    {/* Take Profit */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className={`flex items-center gap-1.5 text-zinc-300 ${isMobileLandscape ? "text-[10px]" : "text-[12px]"}`}>
                          <span>Take profit,</span>
                          <select value={tpMode} onChange={(e) => setTpMode(e.target.value)} className="rounded-md border border-[var(--neu-rim-dark)] neu-btn px-1 py-0.5 text-zinc-200 outline-none text-[11px]">
                            <option value="Price">price</option>
                            <option value="Ticks">ticks</option>
                            <option value="% price">% price</option>
                          </select>
                        </label>
                        <Switch checked={tpEnabled} onCheckedChange={setTpEnabled} className="scale-75 origin-right" />
                      </div>
                      {tpEnabled && (
                        <div className={`flex items-center neu-inset-sm border border-[var(--neu-rim-dark)] rounded-xl focus-within:border-brand-500/50 transition-colors ${isMobileLandscape ? "h-8 px-2" : "h-10 px-3"}`}>
                          <input
                            type="number" min="0" step="any"
                            value={tpValue}
                            onChange={(e) => setTpValue(e.target.value)}
                            className={`flex-1 bg-transparent font-mono outline-none text-gray-100 ${isMobileLandscape ? "text-[12px]" : "text-[14px]"}`}
                            placeholder="0.00"
                          />
                          <button type="button" className="p-1 neu-btn rounded-md text-zinc-400 hover:text-gray-200 transition-colors">
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                          <span className={`min-w-[50px] text-right text-zinc-400 ${isMobileLandscape ? "text-[10px]" : "text-[12px]"}`}>{tpMode}</span>
                        </div>
                      )}
                    </div>

                    {/* Stop Loss */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className={`flex items-center gap-1.5 text-zinc-300 ${isMobileLandscape ? "text-[10px]" : "text-[12px]"}`}>
                          <span>Stop loss,</span>
                          <select value={slMode} onChange={(e) => setSlMode(e.target.value)} className="rounded-md border border-[var(--neu-rim-dark)] neu-btn px-1 py-0.5 text-zinc-200 outline-none text-[11px]">
                            <option value="Price">price</option>
                            <option value="Ticks">ticks</option>
                            <option value="% price">% price</option>
                          </select>
                        </label>
                        <Switch checked={slEnabled} onCheckedChange={setSlEnabled} className="scale-75 origin-right" />
                      </div>
                      {slEnabled && (
                        <div className={`flex items-center neu-inset-sm border border-[var(--neu-rim-dark)] rounded-xl focus-within:border-brand-500/50 transition-colors ${isMobileLandscape ? "h-8 px-2" : "h-10 px-3"}`}>
                          <input
                            type="number" min="0" step="any"
                            value={slValue}
                            onChange={(e) => setSlValue(e.target.value)}
                            className={`flex-1 bg-transparent font-mono outline-none text-gray-100 ${isMobileLandscape ? "text-[12px]" : "text-[14px]"}`}
                            placeholder="0.00"
                          />
                          <button type="button" className="p-1 neu-btn rounded-md text-zinc-400 hover:text-gray-200 transition-colors">
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                          </button>
                          <span className={`min-w-[50px] text-right text-zinc-400 ${isMobileLandscape ? "text-[10px]" : "text-[12px]"}`}>{slMode}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Extra Settings Accordion */}
              <div className="border-t border-[var(--neu-rim-dark)]">
                <button type="button"
                  className={`flex items-center justify-between w-full font-bold text-gray-200 hover:bg-[var(--neu-surface-raised)] transition-colors ${isMobileLandscape ? "px-3 py-1.5 text-[11px]" : "px-4 py-2.5 text-[13px]"}`}
                  onClick={() => setShowExtra(!showExtra)}
                >
                  Extra settings
                  {showExtra ? <ChevronUp className={isMobileLandscape ? "w-3.5 h-3.5 text-zinc-400" : "w-4 h-4 text-zinc-400"} /> : <ChevronDown className={isMobileLandscape ? "w-3.5 h-3.5 text-zinc-400" : "w-4 h-4 text-zinc-400"} />}
                </button>

                {showExtra && (
                  <div className={`space-y-1.5 ${isMobileLandscape ? "px-3 pb-2" : "px-4 pb-4"}`}>
                    <label className={`text-zinc-400 font-medium ${isMobileLandscape ? "text-[10px]" : "text-[12px]"}`}>Time in force</label>
                    <select
                      aria-label="Time in force"
                      value={tif}
                      onChange={(e) => setTif(e.target.value as TimeInForce)}
                      className={`w-full rounded-xl border border-[var(--neu-rim-dark)] neu-inset-sm px-2 text-gray-100 outline-none focus:border-brand-500/50 ${isMobileLandscape ? "h-7 text-[11px]" : "h-10 px-3 text-[13px]"}`}
                    >
                      <option value="day">DAY</option>
                      <option value="gtc">GTC</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Order Info Summary */}
              {isMobileLandscape ? (
                <div className="px-3 py-1.5 neu-well border-t border-[var(--neu-rim-dark)] flex items-center justify-between text-[10px]">
                  <div className="flex items-center gap-1">
                    <span className="text-zinc-500">Total:</span>
                    <span className="font-mono font-bold text-gray-100">{estCost ? fmtUSD(estCost) : "0.00"}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-zinc-500">Margin:</span>
                    <span className="font-mono text-zinc-300 font-medium">
                      {initialMarginUsd ? fmtUSD(initialMarginUsd) : "0.00"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-zinc-500">Lev:</span>
                    <span className="font-mono text-zinc-300">{assetType === "crypto" ? "1:1" : "1:2"}</span>
                  </div>
                </div>
              ) : (
                <div className="mx-4 my-3 p-3.5 rounded-xl neu-card-sm border border-[var(--neu-rim-dark)] space-y-2.5">
                  <h3 className="text-[13px] font-bold text-gray-100">Order info</h3>

                  <div className="flex justify-between items-center text-[12px]">
                    <span className="text-zinc-400">Notional</span>
                    <span className="font-mono text-gray-100 font-bold">
                      {notionalUsd ? fmtUSD(notionalUsd) : "0.00"}
                    </span>
                  </div>
                  {currency !== 'USD' && (
                    <div className="flex justify-between items-center text-[10px] text-zinc-500 -mt-1.5">
                      <span>FX Rate</span>
                      <span className="font-mono">
                        ({currency} {refPrice?.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 }) ?? '—'} × {fxRate.toFixed(4)})
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between items-center text-[12px]">
                    <span className="text-zinc-400">Initial Margin</span>
                    <span className="font-mono text-gray-100">
                      <span className="font-bold">{initialMarginUsd ? fmtUSD(initialMarginUsd) : "0.00"}</span> <span className="text-zinc-500">/ {fmtUSD(buyingPower)}</span>
                    </span>
                  </div>

                  {/* Visual margin usage bar */}
                  <div className="w-full h-2 neu-inset-sm rounded-full overflow-hidden p-[1px]">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all duration-300 shadow-[0_0_8px_rgba(59,130,246,0.6)]"
                      style={{ width: buyingPower > 0 && estCost ? `${Math.min((estCost / buyingPower) * 100, 100)}%` : '0%' }}
                    />
                  </div>

                  <div className="flex justify-between items-center text-[12px]">
                    <span className="text-zinc-400">Leverage</span>
                    <span className="font-mono text-gray-100 font-medium">{assetType === "crypto" ? "1:1" : "1:2"}</span>
                  </div>

                  <div className="flex justify-between items-center text-[12px]">
                    <span className="text-zinc-400">Tick value</span>
                    <span className="font-mono text-gray-100 font-medium">0.01</span>
                  </div>

                  <div className="flex justify-between items-center text-[12px]">
                    <span className="text-zinc-400">Trade value</span>
                    <span className="font-mono text-gray-100 font-bold">{estCost ? fmtUSD(estCost) : "0.00"}</span>
                  </div>
                  {isRiskMode && (
                    <div className={`rounded-xl border p-2.5 text-[11px] neu-inset-sm ${
                      riskResult?.affordable ? 'border-blue-500/40 text-blue-300' : 'border-amber-500/40 text-amber-300'
                    }`}>
                      {riskResult ? (
                        <div className="space-y-1">
                          <div className="flex justify-between"><span className="text-zinc-400">Risk budget</span><span className="font-mono">{fmtUSD(riskResult.riskBudgetUsd)}</span></div>
                          <div className="flex justify-between"><span className="text-zinc-400">Price risk + fees</span><span className="font-mono">{fmtUSD(riskResult.plannedRiskUsd)}</span></div>
                          <div className="flex justify-between"><span className="text-zinc-400">Calculated size</span><span className="font-mono">{fmtQty(riskResult.quantity)}</span></div>
                          {!riskResult.affordable && <p className="text-amber-400">This size exceeds available buying power.</p>}
                        </div>
                      ) : (
                        <p className="text-amber-400">
                          {riskBudgetCannotCoverFees
                            ? 'Risk budget must exceed the estimated $2 round-trip fees.'
                            : 'Enter a risk budget and a valid stop on the protective side of the entry.'}
                        </p>
                      )}
                      <p className="mt-1.5 text-zinc-500">Planned risk can change with gaps, slippage, fees, and FX movement.</p>
                    </div>
                  )}
                </div>
              )}
              <label className="mx-3 my-3 block text-xs font-medium text-text-secondary sm:mx-4">
                Order note <span className="font-normal text-text-muted">(optional)</span>
                <input value={thesis} onChange={(event) => setThesis(event.target.value)} maxLength={TRADE_NOTE_MAX_LENGTH}
                  className="mt-1 block h-9 w-full rounded-lg border border-hairline-strong bg-surface-1 px-2.5 text-sm text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink" />
              </label>
            </fieldset>

            <div className={`z-10 shrink-0 border-t border-hairline bg-surface-1 ${isMobileLandscape ? "space-y-1.5 p-2.5 pt-1.5" : "space-y-2 px-3 py-3 sm:px-4"}`}>
              {unconfirmedOrder && <p role="status" className="text-xs text-text-secondary">Order details are locked until you check the original submission.</p>}
              {isMobileLandscape && <p className="text-[11px] text-text-secondary">{[quoteLabel, quoteVenue, live !== null ? currency : undefined].filter(Boolean).join(" · ")}</p>}
              {estCost !== null && (
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs">
                  <span className="text-text-secondary">{side === "buy" ? "Estimated cost" : "Estimated value"} <span className="text-text-muted">(USD)</span></span>
                  <strong className="text-sm tabular-nums text-text-primary">{fmtUSD(side === "buy" ? estCost : (notionalUsd ?? 0))}</strong>
                </div>
              )}
              <button
                type="button"
                onClick={onSubmit}
                aria-label={unconfirmedOrder
                  ? `Retry order confirmation for ${fmtQty(unconfirmedOrder.quantity)} ${unconfirmedOrder.symbol}`
                  : `Submit paper order. ${actionTitle} ${getButtonText()} ${actionExplanation}`.trim()}
                disabled={submitting || (!unconfirmedOrder && (!symbol.trim() || effectiveQty <= 0 || (isRiskMode && (!riskResult || !riskResult.affordable))))}
                className={`w-full rounded-xl border border-transparent font-semibold text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-ink disabled:cursor-not-allowed disabled:opacity-50 ${
                  isMobileLandscape
                    ? "flex min-h-[38px] items-center justify-between gap-2 px-2.5 py-1 text-xs"
                    : "flex min-h-12 flex-col items-center justify-center px-3 py-2 text-sm"
                } ${
                  side === "buy"
                    ? "bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                    : "bg-rose-700 hover:bg-rose-800 dark:bg-rose-600 dark:hover:bg-rose-700"
                }`}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin mx-auto text-white" />
                ) : unconfirmedOrder ? (
                  <span>Retry order confirmation for {fmtQty(unconfirmedOrder.quantity)} {unconfirmedOrder.symbol}</span>
                ) : isMobileLandscape ? (
                  <>
                    <span className="text-[12px] font-bold text-white truncate">{actionTitle}</span>
                    <span className={`text-[10px] font-mono truncate ml-1.5 shrink-0 ${side === 'buy' ? 'text-blue-100' : 'text-rose-100'}`}>{getButtonText()}</span>
                  </>
                ) : (
                  <>
                    <span className="text-center leading-tight">{actionTitle}</span>
                    <span className={`mt-0.5 font-mono text-[11px] ${side === 'buy' ? 'text-blue-100' : 'text-rose-100'}`}>{getButtonText()}</span>
                  </>
                )}
              </button>
              {!isMobileLandscape && !unconfirmedOrder && actionExplanation && <p className="text-center text-xs leading-snug text-text-secondary">{actionExplanation}</p>}
            </div>

          </>
        )
  );

  const riskModal = (
    <Dialog open={showRiskModal} onOpenChange={setShowRiskModal}>
      <DialogContent
        showCloseButton={true}
        className="max-w-[420px] bg-[var(--neu-surface)] border border-[var(--neu-rim-dark)] neu-card p-5 sm:rounded-2xl text-stone-100 font-sans shadow-elev-overlay"
      >
        <DialogHeader className="space-y-2">
          <div className="flex items-center gap-2 text-amber-400">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <DialogTitle className="text-sm font-bold text-white tracking-wide">
              First-Trade Simulated Risk Disclosure
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-text-secondary leading-relaxed space-y-2 pt-1">
            <span className="block text-stone-300">
              Before submitting your first simulated trade, please acknowledge the following platform operational terms:
            </span>
            <span className="block text-[11px] space-y-1.5 text-stone-400 border-l-2 border-amber-500/40 pl-2.5 my-2">
              <span className="block"><strong>1. Virtual Simulation:</strong> WOWS trades are executed with simulated paper money. No real capital, fiat currency, or securities are transferred.</span>
              <span className="block"><strong>2. Not a Broker-Dealer:</strong> WOWS is an educational and analytics research platform, not a licensed broker or financial advisor.</span>
              <span className="block"><strong>3. Execution Realism:</strong> Simulated fills execute against reference tick feeds and simplified fill algorithms, which do not reflect real market depth, slippage, liquidity, or actual exchange queues.</span>
            </span>
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-3 border-t border-[var(--neu-rim-dark)]">
          <Link
            href="/disclaimer"
            target="_blank"
            className="text-[11px] text-amber-400 hover:text-amber-300 font-medium underline underline-offset-2 flex items-center gap-1"
          >
            Read Disclaimer
            <ExternalLink className="h-3 w-3" />
          </Link>
          <Button
            type="button"
            disabled={acknowledgingRisk}
            onClick={handleAcknowledgeAndSubmit}
            className="w-full sm:w-auto h-8 px-3.5 text-xs font-bold bg-amber-400 hover:bg-amber-300 text-stone-950 rounded-xl"
          >
            {acknowledgingRisk ? <Loader2 className="h-4 w-4 animate-spin" /> : "I Acknowledge & Trade"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  if (mode === "dock") {
    return (
      <>
        <section
          aria-label={`Order ticket for ${symbol || "symbol"}`}
          className="flex h-full min-h-0 w-full flex-col overflow-hidden border-x border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] font-sans neu-card"
        >
          {body}
        </section>
        {riskModal}
      </>
    );
  }

  return (
    <>
      <Dialog open={ticket.open} onOpenChange={(o) => !o && closeTicket()}>
        <DialogContent
          showCloseButton={false}
          className={`!fixed max-h-[calc(100dvh-1rem)] flex flex-col w-[calc(100vw-1rem)] p-0 gap-0 bg-[var(--neu-surface)] border border-[var(--neu-rim-dark)] neu-card sm:rounded-2xl overflow-hidden font-sans shadow-elev-overlay motion-reduce:animate-none! ${
            isMobileLandscape ? "max-w-[320px] max-h-[calc(100dvh-0.5rem)]" : "max-w-[360px] sm:max-w-[440px]"
          }`}
        >
          {body}
        </DialogContent>
      </Dialog>
      {riskModal}
    </>
  );
}
