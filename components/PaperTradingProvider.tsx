"use client";

import React, { createContext, useCallback, useContext, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  getPortfolio,
  placeOrder,
  cancelOrder,
  resetAccount,
  annotateTrade,
} from "@/lib/actions/paperTrading.actions";
import type { PlaceOrderInput, PortfolioSnapshot } from "@/lib/paper-trading/types";
import type { AssetType } from "@/lib/paper-trading/engine";
import OrderTicket from "@/components/trade/OrderTicket";
import { fmtQty } from "@/components/trade/format";

type TicketState = { open: boolean; symbol: string; assetType: AssetType };

type PaperTradingContextValue = {
  snapshot: PortfolioSnapshot | null;
  isPending: boolean;
  /** Seed the snapshot from server-rendered data without a network call. */
  seed: (snapshot: PortfolioSnapshot) => void;
  refresh: () => void;
  submitOrder: (input: PlaceOrderInput) => Promise<boolean>;
  cancel: (orderId: string) => Promise<boolean>;
  reset: () => Promise<boolean>;
  /** Save or clear a trade's journal note. Patches that row in place. */
  annotate: (tradeId: string, note: string) => Promise<boolean>;
  ticket: TicketState;
  openTicket: (symbol?: string, assetType?: AssetType) => void;
  closeTicket: () => void;
};

const PaperTradingContext = createContext<PaperTradingContextValue | null>(null);

const FILL_SEEN_KEY = "wows:lastFillSeen";

/** Toast any limit/stop fills that happened since the user last saw them (incl. background cron fills). */
function processFillAlerts(s: PortfolioSnapshot) {
  if (typeof window === "undefined" || !s.recentlyFilledOrders?.length) return;
  let stored: string | null = null;
  try { stored = localStorage.getItem(FILL_SEEN_KEY); } catch { return; }
  // First ever load: don't replay history, just mark the baseline.
  if (stored === null) { try { localStorage.setItem(FILL_SEEN_KEY, String(Date.now())); } catch {} return; }

  const lastSeen = Number(stored) || 0;
  let maxTs = lastSeen;
  for (const o of s.recentlyFilledOrders) {
    const ts = o.filledAt ? new Date(o.filledAt).getTime() : 0;
    if (ts > lastSeen) {
      toast.success(`Your ${o.type.toUpperCase()} order for ${o.symbol} filled at $${(o.filledPrice ?? 0).toFixed(2)}`);
      if (ts > maxTs) maxTs = ts;
    }
  }
  if (maxTs > lastSeen) { try { localStorage.setItem(FILL_SEEN_KEY, String(maxTs)); } catch {} }
}

export function PaperTradingProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<PortfolioSnapshot | null>(null);
  const [isPending, startTransition] = useTransition();
  const [ticket, setTicket] = useState<TicketState>({ open: false, symbol: "", assetType: "stock" });

  // Single funnel for snapshot updates so fill alerts fire consistently.
  const applySnapshot = useCallback((s: PortfolioSnapshot) => {
    setSnapshot(s);
    processFillAlerts(s);
  }, []);

  const seed = useCallback((s: PortfolioSnapshot) => applySnapshot(s), [applySnapshot]);

  const refresh = useCallback(() => {
    startTransition(async () => {
      try {
        applySnapshot(await getPortfolio());
      } catch {
        /* keep last snapshot */
      }
    });
  }, [applySnapshot]);

  const submitOrder = useCallback(async (input: PlaceOrderInput): Promise<boolean> => {
    const result = await placeOrder(input);
    if (result.success) {
      applySnapshot(result.data);
      const verb = input.type === "market" ? "executed" : "placed";
      toast.success(`${input.side === "buy" ? "Buy" : "Sell"} order ${verb}: ${fmtQty(input.quantity)} ${input.symbol.toUpperCase()}`);
      return true;
    }
    toast.error(result.error || "Order failed");
    return false;
  }, [applySnapshot]);

  const cancel = useCallback(async (orderId: string): Promise<boolean> => {
    const result = await cancelOrder(orderId);
    if (result.success) {
      applySnapshot(result.data);
      toast.success("Order cancelled");
      return true;
    }
    toast.error(result.error || "Failed to cancel");
    return false;
  }, [applySnapshot]);

  const annotate = useCallback(async (tradeId: string, note: string): Promise<boolean> => {
    const result = await annotateTrade(tradeId, note);
    if (!result.success) {
      toast.error(result.error || "Failed to save note");
      return false;
    }
    // Patch the one row instead of re-seeding the snapshot. `applySnapshot`
    // would replay fill alerts for a change that filled nothing, and a note is
    // the only field on a trade that can move.
    setSnapshot((s) =>
      s
        ? { ...s, recentTrades: s.recentTrades.map((t) => (t.id === tradeId ? { ...t, note: result.data.note } : t)) }
        : s,
    );
    toast.success(result.data.note ? "Note saved" : "Note cleared");
    return true;
  }, []);

  const reset = useCallback(async (): Promise<boolean> => {
    const result = await resetAccount();
    if (result.success) {
      applySnapshot(result.data);
      toast.success("Account reset to $100,000");
      return true;
    }
    toast.error(result.error || "Failed to reset");
    return false;
  }, [applySnapshot]);

  const openTicket = useCallback(
    (symbol = "", assetType: AssetType = "stock") => setTicket({ open: true, symbol: symbol.toUpperCase(), assetType }),
    [],
  );
  const closeTicket = useCallback(() => setTicket((t) => ({ ...t, open: false })), []);

  const value = useMemo<PaperTradingContextValue>(
    () => ({ snapshot, isPending, seed, refresh, submitOrder, cancel, reset, annotate, ticket, openTicket, closeTicket }),
    [snapshot, isPending, seed, refresh, submitOrder, cancel, reset, annotate, ticket, openTicket, closeTicket],
  );

  return (
    <PaperTradingContext.Provider value={value}>
      {children}
      <OrderTicket />
    </PaperTradingContext.Provider>
  );
}

export function usePaperTrading(): PaperTradingContextValue {
  const ctx = useContext(PaperTradingContext);
  if (!ctx) throw new Error("usePaperTrading must be used within a PaperTradingProvider");
  return ctx;
}
