// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PortfolioSnapshot } from "@/lib/paper-trading/types";

const providerState = {
  authenticated: false,
  userId: undefined as string | undefined,
  snapshot: null as PortfolioSnapshot | null,
  watchlistReady: false,
  watchedSymbols: new Set<string>(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/dynamic", () => ({
  default: () => () => null,
}));

vi.mock("@/components/WatchlistProvider", () => ({
  useWatchlist: () => ({
    ready: providerState.watchlistReady,
    symbols: providerState.watchedSymbols,
    isPending: false,
    isWatched: (sym: string) => providerState.watchedSymbols.has(sym.toUpperCase()),
    toggle: vi.fn(),
  }),
}));

vi.mock("@/components/PaperTradingProvider", () => ({
  usePaperTrading: () => ({
    authenticated: providerState.authenticated,
    userId: providerState.userId,
    snapshot: providerState.snapshot,
    isPending: false,
    openTicket: vi.fn(),
  }),
}));

vi.mock("@/lib/analytics/cache", () => ({
  fetchBarsCached: vi.fn().mockResolvedValue([]),
}));

import ScreenerClient from "@/components/markets/ScreenerClient";

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  providerState.authenticated = false;
  providerState.userId = undefined;
  providerState.snapshot = null;
  providerState.watchlistReady = false;
  providerState.watchedSymbols = new Set();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });
}

function rowText(symbol: string): string {
  const row = Array.from(host.querySelectorAll("tbody tr")).find((tr) =>
    tr.textContent?.includes(symbol),
  );
  return row?.textContent ?? "";
}

describe("ScreenerClient + TrackedScreener public shell hydration", () => {
  it("hydrates holdings/watchlist badges after sign-in without refiring curated quotes, skips holding fetch when snapshot exists, and clears on sign-out", async () => {
    let holdingCalls = 0;
    let quoteCalls = 0;
    let holdingResponse = ["AAPL"];

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("/api/paper-trading/holding-symbols")) {
        holdingCalls += 1;
        return new Response(JSON.stringify(holdingResponse), { status: 200 });
      }
      if (url.startsWith("/api/screener-presets")) {
        return new Response("[]", { status: 200 });
      }
      if (url.startsWith("/api/markets/screener-quotes")) {
        quoteCalls += 1;
        return new Response(
          JSON.stringify({
            quotes: {
              AAPL: { price: 225, changePercent: 1.2, name: "Apple Inc." },
              MSFT: { price: 420, changePercent: 0.7, name: "Microsoft Corp." },
              NVDA: { price: 145, changePercent: 2.3, name: "NVIDIA Corp." },
            },
          }),
          { status: 200 },
        );
      }
      if (url.startsWith("/api/markets/screener-history")) {
        return new Response(JSON.stringify({ series: {} }), { status: 200 });
      }
      if (url.startsWith("/api/markets/screener-fundamentals")) {
        return new Response(JSON.stringify({ fundamentals: {} }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1. Public signed-out render
    await act(async () => {
      root.render(<ScreenerClient />);
    });
    await flush();

    expect(holdingCalls).toBe(0);
    expect(quoteCalls).toBeGreaterThan(0);
    const quoteCallsAfterPublicLoad = quoteCalls;
    expect(rowText("AAPL")).not.toContain("Holding");
    expect(rowText("MSFT")).not.toContain("Watchlist");

    // 2. Signed in without portfolio snapshot -> fetches /api/paper-trading/holding-symbols
    providerState.authenticated = true;
    providerState.userId = "user-1";
    providerState.watchlistReady = true;
    providerState.watchedSymbols = new Set(["MSFT", "AAPL"]);
    await act(async () => {
      root.render(<ScreenerClient />);
    });
    await flush();

    expect(holdingCalls).toBe(1);
    expect(quoteCalls).toBe(quoteCallsAfterPublicLoad);
    expect(rowText("AAPL")).toContain("Holding");
    expect(rowText("AAPL")).not.toContain("Watchlist");
    expect(rowText("MSFT")).toContain("Watchlist");

    // 3. Snapshot already populated -> derives holding symbols directly without holding fetch
    providerState.snapshot = {
      authenticated: true,
      valuation: {
        cash: 50_000,
        startingCash: 100_000,
        longMarketValue: 500,
        shortMarketValue: 0,
        grossExposure: 500,
        equity: 50_500,
        buyingPower: 50_000,
        maintenanceRequirement: 0,
        marginCall: false,
        totalUnrealizedPnl: 0,
        totalReturnPercent: 0,
        missingPrices: [],
        missingFxRates: [],
        positions: [
          {
            symbol: "NVDA",
            assetType: "stock",
            quantity: 3,
            avgCost: 140,
            avgCostNative: 140,
            currency: "USD",
            costBasisUsd: 420,
            priceNative: 145,
            priceUsd: 145,
            price: 145,
            marketValue: 435,
            unrealizedPnl: 15,
            unrealizedPnlPercent: 3.57,
            dayChangePercent: 2.3,
            portfolioWeight: 100,
          },
          {
            symbol: "AMD",
            assetType: "stock",
            quantity: 0,
            avgCost: 100,
            avgCostNative: 100,
            currency: "USD",
            costBasisUsd: 0,
            priceNative: 110,
            priceUsd: 110,
            price: 110,
            marketValue: 0,
            unrealizedPnl: 0,
            unrealizedPnlPercent: 0,
            dayChangePercent: 0,
            portfolioWeight: 0,
          },
        ],
      },
      openOrders: [],
      recentTrades: [],
      equityCurve: [],
      stats: null,
      drawdown: null,
      todayPnl: 0,
      todayPnlPercent: 0,
      recentlyFilledOrders: [],
      fxRates: {},
      hasAcknowledgedSimulatedRisk: true,
    };
    await act(async () => {
      root.render(<ScreenerClient />);
    });
    await flush();

    expect(holdingCalls).toBe(1);
    expect(quoteCalls).toBe(quoteCallsAfterPublicLoad);
    expect(rowText("NVDA")).toContain("Holding");
    expect(rowText("AMD")).not.toContain("Holding");
    expect(rowText("AAPL")).toContain("Watchlist");

    // 4. Sign out -> clears both Holding and Watchlist badges immediately
    providerState.authenticated = false;
    providerState.userId = undefined;
    providerState.snapshot = null;
    providerState.watchlistReady = false;
    providerState.watchedSymbols = new Set();
    holdingResponse = [];
    await act(async () => {
      root.render(<ScreenerClient />);
    });
    await flush();

    expect(holdingCalls).toBe(1);
    expect(rowText("NVDA")).not.toContain("Holding");
    expect(rowText("AAPL")).not.toContain("Holding");
    expect(rowText("AAPL")).not.toContain("Watchlist");
    expect(rowText("MSFT")).not.toContain("Watchlist");
  });

  it("isolates holdings across direct account switches and fetches only newly added non-curated symbols", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const requestedQuoteSymbolSets: string[] = [];
      const delayedUser1Refresh = Promise.withResolvers<Response>();
      const holdingResponses: Array<Response | Promise<Response>> = [
        new Response(JSON.stringify(["AAPL"]), { status: 200 }),
        delayedUser1Refresh.promise,
        new Response("{}", { status: 503 }),
      ];

      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = new URL(String(input), "https://example.test");
        if (url.pathname === "/api/paper-trading/holding-symbols") {
          const next = holdingResponses.shift();
          return next ?? new Response("[]", { status: 200 });
        }
        if (url.pathname === "/api/screener-presets") {
          return new Response("[]", { status: 200 });
        }
        if (url.pathname === "/api/markets/screener-quotes") {
          const symbolsParam = url.searchParams.get("symbols") ?? "";
          requestedQuoteSymbolSets.push(symbolsParam);
          return new Response(
            JSON.stringify({
              quotes: {
                AAPL: { price: 225, changePercent: 1.2, name: "Apple Inc." },
                CUSTOMX: { price: 55, changePercent: 4.1, name: "Custom Alpha" },
              },
            }),
            { status: 200 },
          );
        }
        if (url.pathname === "/api/markets/screener-history") {
          return new Response(JSON.stringify({ series: {} }), { status: 200 });
        }
        if (url.pathname === "/api/markets/screener-fundamentals") {
          return new Response(JSON.stringify({ fundamentals: {} }), { status: 200 });
        }
        return new Response("{}", { status: 200 });
      });
      vi.stubGlobal("fetch", fetchMock);

      const setSearchFilter = async (value: string) => {
        const input = host.querySelector('input[placeholder="Search ticker or name..."]') as HTMLInputElement;
        const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
        await act(async () => {
          valueSetter.call(input, value);
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });
      };

      // Initial signed-out render loads curated universe once
      await act(async () => {
        root.render(<ScreenerClient />);
      });
      await flush();
      const initialQuoteRequests = requestedQuoteSymbolSets.length;
      expect(initialQuoteRequests).toBeGreaterThan(0);

      // User 1 signs in with curated AAPL holding + non-curated CUSTOMX watchlist symbol
      providerState.authenticated = true;
      providerState.userId = "user-1";
      providerState.watchlistReady = true;
      providerState.watchedSymbols = new Set(["CUSTOMX"]);
      await act(async () => {
        root.render(<ScreenerClient />);
      });
      await flush();

      // Only CUSTOMX should be fetched incrementally, not the whole curated universe
      const incrementalRequests = requestedQuoteSymbolSets.slice(initialQuoteRequests);
      expect(incrementalRequests).toEqual(["CUSTOMX"]);
      expect(rowText("AAPL")).toContain("Holding");

      // Filter to verify CUSTOMX row rendered with Watchlist badge & live quote
      await setSearchFilter("CUSTOMX");
      expect(rowText("CUSTOMX")).toContain("Watchlist");
      expect(rowText("CUSTOMX")).toContain("55.00");
      await setSearchFilter("");

      // Start an in-flight holding fetch for user-3, then switch immediately to user-4 whose fetch fails
      providerState.userId = "user-3";
      providerState.watchedSymbols = new Set();
      await act(async () => {
        root.render(<ScreenerClient />);
      });

      providerState.userId = "user-4";
      await act(async () => {
        root.render(<ScreenerClient />);
      });
      await flush();

      expect(rowText("AAPL")).not.toContain("Holding");
      await setSearchFilter("CUSTOMX");
      expect(rowText("CUSTOMX")).toBe("");
      await setSearchFilter("");

      // Delayed resolution from user-3 must not bleed into user-4
      delayedUser1Refresh.resolve(new Response(JSON.stringify(["AAPL", "MSFT"]), { status: 200 }));
      await flush();
      expect(rowText("AAPL")).not.toContain("Holding");
      expect(rowText("MSFT")).not.toContain("Holding");
    } finally {
      warn.mockRestore();
    }
  });
});

