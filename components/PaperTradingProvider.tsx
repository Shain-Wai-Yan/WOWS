"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  getPortfolioSnapshot,
  placeOrder,
  cancelOrder,
  resetAccount,
  annotateTrade,
  acknowledgeSimulatedRisk,
} from "@/lib/actions/paperTrading.actions";
import type { PlaceOrderInput, PortfolioSnapshot } from "@/lib/paper-trading/types";
import { pendingSubmission, completeSubmission, PendingSubmissionCorruptError, resetPendingSubmissions } from "@/lib/paper-trading/pending-submission";
import type { AssetType, OrderSide, OrderType } from "@/lib/paper-trading/engine";
import type { CryptoVenue } from "@/lib/market-engine/types";
import { fmtQty } from "@/components/trade/format";
import { classifyPaperAsset } from "@/lib/watchlist/format";

const OrderTicket = dynamic(() => import("@/components/trade/OrderTicket"), { ssr: false });

export type TicketPresentation = "modal" | "dock";
export type OpenTicketOptions = {
  presentation?: TicketPresentation;
  side?: OrderSide;
  initialQuantity?: number;
  initialType?: OrderType;
  venue?: CryptoVenue | 'auto';
  returnTo?: string;
};

type TicketState = {
  open: boolean;
  symbol: string;
  assetType: AssetType;
  presentation: TicketPresentation;
  side?: OrderSide;
  initialQuantity?: number;
  initialType?: OrderType;
  venue?: CryptoVenue | 'auto';
  returnTo?: string;
};

type PaperTradingContextValue = {
  authenticated: boolean;
  userId?: string;
  snapshot: PortfolioSnapshot | null;
  isPending: boolean;
  /** Seed the snapshot from server-rendered data without a network call. */
  seed: (snapshot: PortfolioSnapshot) => void;
  refresh: () => void;
  submitOrder: (input: PlaceOrderInput) => Promise<"accepted" | "rejected" | "unconfirmed">;
  cancel: (orderId: string) => Promise<boolean>;
  reset: () => Promise<boolean>;
  /** Save or clear a trade's journal note. Patches that row in place. */
  annotate: (tradeId: string, note: string) => Promise<boolean>;
  /** Acknowledge simulation risk and disclaimer for first trade. */
  acknowledgeRisk: () => Promise<boolean>;
  ticket: TicketState;
  openTicket: (symbol?: string, assetType?: AssetType, options?: OpenTicketOptions) => void;
  syncOpenTicketInstrument: (symbol: string, assetType: AssetType) => void;
  closeTicket: () => void;
  setTicketPresentation: (presentation: TicketPresentation) => void;
  registerOrderDock: () => () => void;
  orderDockRegistered: boolean;
};

const PaperTradingContext = createContext<PaperTradingContextValue | null>(null);

/** Toast any limit/stop fills that happened since the user last saw them (incl. background cron fills). */
function processFillAlerts(s: PortfolioSnapshot, userId?: string) {
  if (typeof window === "undefined" || !s.recentlyFilledOrders?.length) return;
  if (!userId) return;
  const fillSeenKey = `wows:lastFillSeen:${userId}`;
  let stored: string | null = null;
  try { stored = localStorage.getItem(fillSeenKey); } catch { return; }
  // First ever load: don't replay history, just mark the baseline.
  if (stored === null) { try { localStorage.setItem(fillSeenKey, String(Date.now())); } catch {} return; }

  const lastSeen = Number(stored) || 0;
  let maxTs = lastSeen;
  for (const o of s.recentlyFilledOrders) {
    const ts = o.filledAt ? new Date(o.filledAt).getTime() : 0;
    if (ts > lastSeen) {
      toast.success(`Your ${o.type.toUpperCase()} order for ${o.symbol} filled at ${(o.filledPrice ?? 0).toFixed(2)} ${o.executionCurrency ?? o.currency ?? "USD"}`);
      if (ts > maxTs) maxTs = ts;
    }
  }
  if (maxTs > lastSeen) { try { localStorage.setItem(fillSeenKey, String(maxTs)); } catch {} }
}

export function PaperTradingProvider({ children, authenticated = false, userId }: { children: React.ReactNode, authenticated?: boolean, userId?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  // Portfolio snapshots are expensive: they quote every held symbol and read
  // several MongoDB collections. The context is intentionally global because
  // order tickets can open from charts/watchlists, but live polling is only
  // useful on the portfolio screen. Opening a ticket elsewhere still fetches
  // one snapshot on demand through OrderTicket.
  const portfolioScreenActive = pathname === "/trade" || pathname.startsWith("/trade/") || pathname === "/workstation" || pathname === "/dashboard";
  const [snapshotState, setSnapshotState] = useState<{ userId: string | undefined; data: PortfolioSnapshot } | null>(null);
  const snapshot = authenticated && userId && snapshotState?.userId === userId ? snapshotState.data : null;
  const [isPending, startTransition] = useTransition();
  const refreshInFlight = useRef(false);
  const authGeneration = useRef(0);
  const [ticket, setTicket] = useState<TicketState>({
    open: false,
    symbol: "",
    assetType: "stock",
    presentation: "modal",
  });
  const [orderDockCount, setOrderDockCount] = useState(0);
  const previousAuthenticated = useRef(authenticated);
  const previousUserId = useRef(userId);

  // Single funnel for snapshot updates so fill alerts fire consistently.
  const applySnapshot = useCallback((s: PortfolioSnapshot, ownerUserId: string | undefined = userId) => {
    if (!authenticated || !ownerUserId || ownerUserId !== previousUserId.current) return;
    setSnapshotState({ userId: ownerUserId, data: s });
    processFillAlerts(s, ownerUserId);
  }, [authenticated, userId]);

  const seed = useCallback((s: PortfolioSnapshot) => applySnapshot(s, userId), [applySnapshot, userId]);

  const refresh = useCallback(() => {
    if (!authenticated || !userId || refreshInFlight.current) return;
    const generation = authGeneration.current;
    const requestedUserId = userId;
    refreshInFlight.current = true;
    startTransition(async () => {
      try {
        const next = await getPortfolioSnapshot();
        if (generation === authGeneration.current && requestedUserId === previousUserId.current) {
          applySnapshot(next, requestedUserId);
        }
      } catch {
        /* keep last snapshot */
      } finally {
        refreshInFlight.current = false;
      }
    });
  }, [authenticated, applySnapshot, startTransition, userId]);

  // Auth can change without a full document reload. Drop the previous user's
  // portfolio and ticket immediately, then refresh once the new user is known.
  useEffect(() => {
    const wasAuthenticated = previousAuthenticated.current;
    const changedUser = previousUserId.current !== userId;
    if (changedUser || previousAuthenticated.current !== authenticated) authGeneration.current += 1;
    previousAuthenticated.current = authenticated;
    previousUserId.current = userId;
    if (!authenticated || !userId) {
      refreshInFlight.current = false;
      setSnapshotState(null);
      setTicket((current) => ({ ...current, open: false }));
    } else if (!wasAuthenticated || changedUser) {
      setSnapshotState(null);
      if (wasAuthenticated && changedUser) setTicket((current) => ({ ...current, open: false }));
      refresh();
    }
  }, [authenticated, refresh, userId]);

  // The server-rendered snapshot is the fast first paint. Keep it live after
  // hydration as well: otherwise holdings and the equity curve stay frozen
  // until an order is placed or the route is visited again.
  useEffect(() => {
    if (!authenticated || !portfolioScreenActive) return;

    // Refresh immediately when entering the portfolio screen, then keep it
    // current while the tab remains visible.
    refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, 30_000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [authenticated, portfolioScreenActive, refresh]);

  const submitOrder = useCallback(async (input: PlaceOrderInput): Promise<"accepted" | "rejected" | "unconfirmed"> => {
    if (!userId) return "rejected";
    // Persist before sending: a lost response or page reload must reuse the
    // same request ID. A confirmed success starts a new intent next time.
    const generation = authGeneration.current;
    let submission: ReturnType<typeof pendingSubmission>;
    try {
      submission = pendingSubmission(sessionStorage, userId, input, () => crypto.randomUUID());
    } catch (error) {
      if (error instanceof PendingSubmissionCorruptError) {
        toast.error('Saved order confirmations are damaged. Review your orders before resetting them.', {
          duration: Infinity,
          action: { label: 'Review orders', onClick: () => { router.push('/trade'); } },
          cancel: {
            label: 'Reset',
            onClick: () => {
              if (!window.confirm('An earlier order may already have been accepted. Have you checked your portfolio and want to clear the damaged saved confirmations?')) return;
              try {
                resetPendingSubmissions(sessionStorage, userId);
                toast.success('Saved confirmations cleared. You can now submit a new order.');
              } catch {
                toast.error('Allow this site to save data in your browser, then try again.');
              }
            },
          },
        });
        return "rejected";
      }
      toast.error('Allow this site to save data in your browser, then try again.');
      return "rejected";
    }
    let accepted = false;
    try {
      const result = await placeOrder({ ...input, requestId: submission.requestId });
      if (result.success) {
        accepted = true;
        // Storage cleanup must not change the result of an accepted trade.
        try { completeSubmission(sessionStorage, submission); } catch { /* keep the safe retry ID */ }
        if (generation !== authGeneration.current) return "accepted";
        if (result.data.snapshot) applySnapshot(result.data.snapshot, userId);
        else refresh();
        const orderId = result.data.receipt.orderId;
        const filled = result.data.snapshot?.recentlyFilledOrders.some((order) => order.id === orderId);
        const queued = result.data.snapshot?.openOrders.some((order) => order.id === orderId);
        const label = filled ? "Filled" : queued ? "Queued" : "Accepted";
        toast.success(`${label}: ${input.side === "buy" ? "Buy" : "Sell"} ${fmtQty(input.quantity)} ${input.symbol.toUpperCase()}`, {
          action: {
            label: filled ? "View holdings" : "View orders",
            onClick: () => router.push(`/trade?view=${filled ? "holdings" : "orders"}#paper-portfolio`),
          },
        });
        return "accepted";
      }
      toast.error("Order rejected", { description: result.error || "Review the order and try again." });
    } catch {
      if (accepted) {
        toast.success('Order accepted. Refresh your portfolio to see the latest details.');
        return "accepted";
      }
      toast.error("Order confirmation unavailable. Retry the same order to check its status.");
      return "unconfirmed";
    }
    return "rejected";
  }, [applySnapshot, refresh, router, userId]);

  const cancel = useCallback(async (orderId: string): Promise<boolean> => {
    const requestGeneration = authGeneration.current;
    const requestUserId = userId;
    try {
      const result = await cancelOrder(orderId);
      if (result.success) {
        if (requestGeneration === authGeneration.current) {
          applySnapshot(result.data, requestUserId);
        }
        toast.success("Order cancelled");
        return true;
      }
      toast.error(result.error || "Failed to cancel");
    } catch {
      toast.error("Failed to cancel. Check your connection and try again.");
    }
    return false;
  }, [applySnapshot, userId]);

  const annotate = useCallback(async (tradeId: string, note: string): Promise<boolean> => {
    const requestGeneration = authGeneration.current;
    const requestUserId = userId;
    try {
      const result = await annotateTrade(tradeId, note);
      if (!result.success) {
        toast.error(result.error || "Failed to save note");
        return false;
      }
      if (requestGeneration === authGeneration.current) {
        // Patch the one row instead of re-seeding the snapshot. `applySnapshot`
        // would replay fill alerts for a change that filled nothing, and a note is
        // the only field on a trade that can move.
        setSnapshotState((prev) =>
          prev && prev.userId === requestUserId
            ? {
                ...prev,
                data: {
                  ...prev.data,
                  recentTrades: prev.data.recentTrades.map((t) =>
                    t.id === tradeId ? { ...t, note: result.data.note } : t,
                  ),
                },
              }
            : prev,
        );
      }
      toast.success(result.data.note ? "Note saved" : "Note cleared");
      return true;
    } catch {
      toast.error("Failed to save note. Check your connection and try again.");
      return false;
    }
  }, [userId]);

  const reset = useCallback(async (): Promise<boolean> => {
    const requestGeneration = authGeneration.current;
    const requestUserId = userId;
    try {
      const result = await resetAccount();
      if (result.success) {
        if (requestGeneration === authGeneration.current) {
          applySnapshot(result.data, requestUserId);
        }
        toast.success("Account reset to $100,000");
        return true;
      }
      toast.error(result.error || "Failed to reset");
    } catch {
      toast.error("Failed to reset. Check your connection and try again.");
    }
    return false;
  }, [applySnapshot, userId]);

  const acknowledgeRisk = useCallback(async (): Promise<boolean> => {
    const requestGeneration = authGeneration.current;
    const requestUserId = userId;
    try {
      const result = await acknowledgeSimulatedRisk();
      if (result.success) {
        if (requestGeneration === authGeneration.current) {
          setSnapshotState((current) =>
            current && current.userId === requestUserId
              ? { ...current, data: { ...current.data, hasAcknowledgedSimulatedRisk: true } }
              : current,
          );
        }
        return true;
      }
      toast.error(result.error || "Failed to acknowledge risk disclaimer");
    } catch {
      toast.error("Failed to acknowledge risk disclaimer. Check your connection.");
    }
    return false;
  }, [userId]);

  const openTicket = useCallback(
    (symbol = "", assetType?: AssetType, options: OpenTicketOptions = {}) => {
      const normalizedSymbol = symbol.toUpperCase();
      const resolvedAssetType = assetType && assetType !== "stock"
        ? assetType
        : classifyPaperAsset({ symbol: normalizedSymbol, assetType });
      setTicket({
        open: true,
        symbol: normalizedSymbol,
        assetType: resolvedAssetType,
        presentation: options.presentation ?? (orderDockCount > 0 ? "dock" : "modal"),
        side: options.side,
        initialQuantity: options.initialQuantity,
        initialType: options.initialType,
        venue: options.venue,
        returnTo: options.returnTo,
      });
    },
    [orderDockCount],
  );
  const syncOpenTicketInstrument = useCallback((symbol: string, assetType: AssetType) => {
    const normalizedSymbol = symbol.trim().toUpperCase();
    if (!normalizedSymbol) return;

    setTicket((current) => {
      if (!current.open) return current;
      if (current.symbol === normalizedSymbol && current.assetType === assetType) return current;
      return { ...current, symbol: normalizedSymbol, assetType };
    });
  }, []);
  const closeTicket = useCallback(() => setTicket((t) => ({ ...t, open: false })), []);
  const setTicketPresentation = useCallback((presentation: TicketPresentation) => {
    setTicket((current) => ({ ...current, presentation }));
  }, []);
  const registerOrderDock = useCallback(() => {
    setOrderDockCount((count) => count + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setOrderDockCount((count) => {
        const next = Math.max(0, count - 1);
        if (next === 0) {
          // A dock is owned by the workstation route. If the user navigates
          // away while it is open, promote it to the global modal so an order
          // ticket can never disappear between routes.
          setTicket((current) => current.presentation === "dock"
            ? { ...current, presentation: "modal" }
            : current);
        }
        return next;
      });
    };
  }, []);

  const resolvedExposedUserId = authenticated ? userId : undefined;
  const value = useMemo<PaperTradingContextValue>(
    () => ({
      authenticated,
      userId: resolvedExposedUserId,
      snapshot,
      isPending,
      seed,
      refresh,
      submitOrder,
      cancel,
      reset,
      annotate,
      acknowledgeRisk,
      ticket,
      openTicket,
      syncOpenTicketInstrument,
      closeTicket,
      setTicketPresentation,
      registerOrderDock,
      orderDockRegistered: orderDockCount > 0,
    }),
    [
      authenticated,
      resolvedExposedUserId,
      snapshot,
      isPending,
      seed,
      refresh,
      submitOrder,
      cancel,
      reset,
      annotate,
      acknowledgeRisk,
      ticket,
      openTicket,
      syncOpenTicketInstrument,
      closeTicket,
      setTicketPresentation,
      registerOrderDock,
      orderDockCount,
    ],
  );

  return (
    <PaperTradingContext.Provider value={value}>
      {children}
      {ticket.open && ticket.presentation === "modal" && <OrderTicket />}
    </PaperTradingContext.Provider>
  );
}

export function usePaperTrading(): PaperTradingContextValue {
  const ctx = useContext(PaperTradingContext);
  if (!ctx) throw new Error("usePaperTrading must be used within a PaperTradingProvider");
  return ctx;
}
