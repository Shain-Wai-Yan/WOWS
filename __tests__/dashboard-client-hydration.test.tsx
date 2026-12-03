// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mover } from "@/lib/markets/screener";
import type { StockWithData } from "@/types/watchlist.types";

const authState = {
  authenticated: false,
  userId: undefined as string | undefined,
  watchlistReady: false,
  watchedSymbols: new Set<string>(),
};

vi.mock("@/components/PaperTradingProvider", () => ({
  usePaperTrading: () => ({
    authenticated: authState.authenticated,
    userId: authState.userId,
    ticket: { open: false, presentation: "modal" },
    registerOrderDock: () => () => {},
    syncOpenTicketInstrument: () => {},
    closeTicket: () => {},
  }),
}));

vi.mock("@/components/WatchlistProvider", () => ({
  useWatchlist: () => ({
    ready: authState.watchlistReady,
    symbols: authState.watchedSymbols,
    isPending: false,
    isWatched: (sym: string) => authState.watchedSymbols.has(sym.toUpperCase()),
    toggle: vi.fn(),
  }),
}));

vi.mock("next/dynamic", () => ({
  default: () =>
    function DynamicStub({
      watchlist = [],
      onDetailsSaved,
    }: {
      watchlist?: StockWithData[];
      onDetailsSaved?: () => void;
    }) {
      return (
        <div
          data-testid="wows-watchlist"
          data-symbols={watchlist.map((item) => item.symbol).join(",")}
        >
          <button
            type="button"
            data-testid="save-details-btn"
            onClick={() => onDetailsSaved?.()}
          >
            Save details
          </button>
        </div>
      );
    },
}));

vi.mock("@/components/AdvancedChart", () => ({
  default: ({ symbols, activeSymbol }: { symbols: string[]; activeSymbol: string }) => (
    <div
      data-testid="advanced-chart"
      data-active={activeSymbol}
      data-symbols={symbols.join(",")}
    />
  ),
}));

vi.mock("@/components/home/WatchlistPreview", () => ({
  default: ({ movers }: { movers: Mover[] }) => (
    <div
      data-testid="watchlist-preview"
      data-movers={movers.map((item) => item.symbol).join(",")}
    />
  ),
}));

vi.mock("@/components/watchlist/AddSymbolModal", () => ({ default: () => null }));
vi.mock("@/components/alerts/AlertDialog", () => ({ default: () => null }));
vi.mock("@/components/SchemaMark", () => ({ default: () => null }));

import WOWSDashboardStation from "@/components/home/WOWSDashboardStation";
import { toChartSymbols } from "@/lib/chart-symbols";

const PUBLIC_MOVERS: Mover[] = [
  { symbol: "NVDA", name: "NVIDIA", exchange: "NASDAQ", price: 140, change: 4, changePercent: 2.9, volume: 1000, marketCap: 3e12 },
];
const PUBLIC_CHART_SYMBOLS = ["NASDAQ:NVDA"];

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  authState.authenticated = false;
  authState.userId = undefined;
  authState.watchlistReady = false;
  authState.watchedSymbols = new Set();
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
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

describe("WOWSDashboardStation public shell hydration", () => {
  it("hydrates signed-in watchlist items, derives chart symbols, skips empty /api/watchlist fetch, and clears on sign-out", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        { symbol: "MSFT", company: "Microsoft", userId: "u1", addedAt: new Date() },
      ],
    });
    vi.stubGlobal("fetch", fetchMock);

    // 1. Public signed-out render
    await act(async () => {
      root.render(
        <WOWSDashboardStation
          watchlistItems={[]}
          previewMovers={PUBLIC_MOVERS}
          chartSymbols={PUBLIC_CHART_SYMBOLS}
        />,
      );
    });
    expect(host.querySelector("[data-testid='watchlist-preview']")).not.toBeNull();
    expect(host.querySelector("[data-testid='wows-watchlist']")).toBeNull();
    expect(host.querySelector("[data-testid='advanced-chart']")?.getAttribute("data-symbols")).toBe("NVDA,NASDAQ:NVDA");
    expect(fetchMock).not.toHaveBeenCalled();

    // 2. Signed in with an empty watchlist -> skips /api/watchlist and keeps public chart symbols
    authState.authenticated = true;
    authState.userId = "user-1";
    authState.watchlistReady = true;
    authState.watchedSymbols = new Set();
    await act(async () => {
      root.render(
        <WOWSDashboardStation
          watchlistItems={[]}
          previewMovers={PUBLIC_MOVERS}
          chartSymbols={PUBLIC_CHART_SYMBOLS}
        />,
      );
    });
    await flush();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(host.querySelector("[data-testid='wows-watchlist']")?.getAttribute("data-symbols")).toBe("");
    expect(host.querySelector("[data-testid='advanced-chart']")?.getAttribute("data-symbols")).toBe("NASDAQ:NVDA");

    // 3. Watchlist gains MSFT -> fetches /api/watchlist and updates chart symbols
    authState.watchedSymbols = new Set(["MSFT"]);
    await act(async () => {
      root.render(
        <WOWSDashboardStation
          watchlistItems={[]}
          previewMovers={PUBLIC_MOVERS}
          chartSymbols={PUBLIC_CHART_SYMBOLS}
        />,
      );
    });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/watchlist",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(host.querySelector("[data-testid='watchlist-preview']")).toBeNull();
    expect(host.querySelector("[data-testid='wows-watchlist']")?.getAttribute("data-symbols")).toBe("MSFT");
    expect(host.querySelector("[data-testid='advanced-chart']")?.getAttribute("data-symbols")).toBe(toChartSymbols(["MSFT"]).join(","));

    // Editing watchlist item details triggers a client /api/watchlist refresh
    const saveButton = host.querySelector("[data-testid='save-details-btn']") as HTMLButtonElement;
    await act(async () => {
      saveButton.click();
    });
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // 4. Sign out -> restores public preview movers and public chart symbols
    authState.authenticated = false;
    authState.userId = undefined;
    authState.watchlistReady = false;
    authState.watchedSymbols = new Set();
    await act(async () => {
      root.render(
        <WOWSDashboardStation
          watchlistItems={[]}
          previewMovers={PUBLIC_MOVERS}
          chartSymbols={PUBLIC_CHART_SYMBOLS}
        />,
      );
    });
    await flush();
    expect(host.querySelector("[data-testid='watchlist-preview']")).not.toBeNull();
    expect(host.querySelector("[data-testid='wows-watchlist']")).toBeNull();
    expect(host.querySelector("[data-testid='advanced-chart']")?.getAttribute("data-symbols")).toBe("NVDA,NASDAQ:NVDA");
  });

  it("isolates watchlist items across direct account switches and failed refreshes", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const slowUser1Fetch = Promise.withResolvers<Response>();
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify([{ symbol: "MSFT", company: "Microsoft", userId: "u1", addedAt: new Date() }]),
            { status: 200 },
          ),
        )
        .mockReturnValueOnce(slowUser1Fetch.promise)
        .mockResolvedValueOnce(new Response("{}", { status: 503 }));
      vi.stubGlobal("fetch", fetchMock);

      // Account 1 loads MSFT
      authState.authenticated = true;
      authState.userId = "u1";
      authState.watchlistReady = true;
      authState.watchedSymbols = new Set(["MSFT"]);
      await act(async () => {
        root.render(
          <WOWSDashboardStation
            watchlistItems={[]}
            previewMovers={PUBLIC_MOVERS}
            chartSymbols={PUBLIC_CHART_SYMBOLS}
          />,
        );
      });
      await flush();
      expect(host.querySelector("[data-testid='wows-watchlist']")?.getAttribute("data-symbols")).toBe("MSFT");

      // Start an in-flight refresh for Account 1, then switch to Account 2 whose fetch fails
      authState.watchedSymbols = new Set(["MSFT", "AAPL"]);
      await act(async () => {
        root.render(
          <WOWSDashboardStation
            watchlistItems={[]}
            previewMovers={PUBLIC_MOVERS}
            chartSymbols={PUBLIC_CHART_SYMBOLS}
          />,
        );
      });

      authState.userId = "u2";
      authState.watchedSymbols = new Set(["TSLA"]);
      await act(async () => {
        root.render(
          <WOWSDashboardStation
            watchlistItems={[]}
            previewMovers={PUBLIC_MOVERS}
            chartSymbols={PUBLIC_CHART_SYMBOLS}
          />,
        );
      });
      // Immediately clear Account 1's watchlist before Account 2's fetch resolves
      expect(host.querySelector("[data-testid='wows-watchlist']")).toBeNull();

      await flush();
      // Account 2 fetch failed -> falls back to public preview, never Account 1 items
      expect(host.querySelector("[data-testid='wows-watchlist']")).toBeNull();
      expect(host.querySelector("[data-testid='watchlist-preview']")).not.toBeNull();

      // Late resolution of Account 1's request is ignored
      slowUser1Fetch.resolve(
        new Response(
          JSON.stringify([{ symbol: "MSFT", company: "Microsoft", userId: "u1", addedAt: new Date() }]),
          { status: 200 },
        ),
      );
      await flush();
      expect(host.querySelector("[data-testid='wows-watchlist']")).toBeNull();
    } finally {
      warn.mockRestore();
    }
  });
});
