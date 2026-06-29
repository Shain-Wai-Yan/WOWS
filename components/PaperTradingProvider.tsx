"use client";

import React, { createContext, useCallback, useContext, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  getPortfolio,
  placeOrder,
  cancelOrder,
  resetAccount,
} from "@/lib/actions/paperTrading.actions";
import type { PlaceOrderInput, PortfolioSnapshot } from "@/lib/paper-trading/types";
import type { AssetType } from "@/lib/paper-trading/engine";
import OrderTicket from "@/components/trade/OrderTicket";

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
  ticket: TicketState;
  openTicket: (symbol?: string, assetType?: AssetType) => void;
  closeTicket: () => void;
};

const PaperTradingContext = createContext<PaperTradingContextValue | null>(null);

export function PaperTradingProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<PortfolioSnapshot | null>(null);
  const [isPending, startTransition] = useTransition();
  const [ticket, setTicket] = useState<TicketState>({ open: false, symbol: "", assetType: "stock" });

  const seed = useCallback((s: PortfolioSnapshot) => setSnapshot(s), []);

  const refresh = useCallback(() => {
    startTransition(async () => {
      try {
        setSnapshot(await getPortfolio());
      } catch {
        /* keep last snapshot */
      }
    });
  }, []);

  const submitOrder = useCallback(async (input: PlaceOrderInput): Promise<boolean> => {
    const result = await placeOrder(input);
    if (result.success) {
      setSnapshot(result.data);
      const verb = input.type === "market" ? "executed" : "placed";
      toast.success(`${input.side === "buy" ? "Buy" : "Sell"} order ${verb}: ${input.quantity} ${input.symbol.toUpperCase()}`);
      return true;
    }
    toast.error(result.error || "Order failed");
    return false;
  }, []);

  const cancel = useCallback(async (orderId: string): Promise<boolean> => {
    const result = await cancelOrder(orderId);
    if (result.success) {
      setSnapshot(result.data);
      toast.success("Order cancelled");
      return true;
    }
    toast.error(result.error || "Failed to cancel");
    return false;
  }, []);

  const reset = useCallback(async (): Promise<boolean> => {
    const result = await resetAccount();
    if (result.success) {
      setSnapshot(result.data);
      toast.success("Account reset to $100,000");
      return true;
    }
    toast.error(result.error || "Failed to reset");
    return false;
  }, []);

  const openTicket = useCallback(
    (symbol = "", assetType: AssetType = "stock") => setTicket({ open: true, symbol: symbol.toUpperCase(), assetType }),
    [],
  );
  const closeTicket = useCallback(() => setTicket((t) => ({ ...t, open: false })), []);

  const value = useMemo<PaperTradingContextValue>(
    () => ({ snapshot, isPending, seed, refresh, submitOrder, cancel, reset, ticket, openTicket, closeTicket }),
    [snapshot, isPending, seed, refresh, submitOrder, cancel, reset, ticket, openTicket, closeTicket],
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
