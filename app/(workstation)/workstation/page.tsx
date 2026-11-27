import type { Metadata } from "next";
import { getCurrentSession } from "@/lib/better-auth/session";
import AppProviders from "@/components/AppProviders";
import KeyboardShortcuts from "@/components/KeyboardShortcuts";
import { getMovers } from "@/lib/markets/movers";
import { toChartSymbol, toChartSymbols } from "@/lib/chart-symbols";
import WorkstationScreen from "@/components/workstation/WorkstationScreen";
import { buildMetadata } from "@/lib/seo";
import type { Mover } from "@/lib/markets/screener";

export const metadata: Metadata = {
    ...buildMetadata({
        title: "Market Workstation",
        description: "Immersive trading terminal featuring advanced charts, technical indicators, order ticket, and your watchlist.",
        path: "/workstation",
    }),
    appleWebApp: {
        capable: true,
        statusBarStyle: "black-translucent",
        title: "WOWS Workstation",
    },
    other: {
        "mobile-web-app-capable": "yes",
    },
};

export const dynamic = "force-dynamic";

const MOVERS_FOR_CHART = 16;

interface WorkstationPageProps {
    searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

async function loadWorkstation(requestedSymbol: string | undefined) {
    let session = null;
    try {
        session = await getCurrentSession();
    } catch (error) {
        console.error("[workstation] session lookup failed, falling back to guest mode:", error);
    }

    if (!session?.user) {
        // Unauthenticated users get the active movers instead of a watchlist
        const actives = await getMovers("actives", MOVERS_FOR_CHART).catch((error): Mover[] => {
            console.error("[workstation] actives failed", error);
            return [];
        });

        let chartSymbols = toChartSymbols(actives.map((m) => m.symbol));
        if (requestedSymbol && !chartSymbols.includes(requestedSymbol)) {
            chartSymbols = [requestedSymbol, ...chartSymbols];
        }

        return { watchlistItems: [], chartSymbols, isAuthenticated: false, previewMovers: actives };
    }

    const { getWorkstationWatchlist } = await import("@/lib/actions/watchlist.actions");
    const { items: watchlistItems, membership } = await getWorkstationWatchlist();
    let chartSymbols = toChartSymbols(watchlistItems.map((item) => item.symbol));
    let previewMovers: Mover[] | undefined;

    if (chartSymbols.length === 0) {
        const actives = await getMovers("actives", MOVERS_FOR_CHART).catch((error): Mover[] => {
            console.error("[workstation] actives failed", error);
            return [];
        });
        chartSymbols = toChartSymbols(actives.map((m) => m.symbol));
        previewMovers = actives;
    }

    if (requestedSymbol && !chartSymbols.includes(requestedSymbol)) {
        chartSymbols = [requestedSymbol, ...chartSymbols];
    }

    const initialWatchlist = membership ? { userId: session.user.id, symbols: membership } : undefined;
    return { watchlistItems, chartSymbols, isAuthenticated: true, previewMovers, initialWatchlist };
}

const WorkstationPage = async ({ searchParams }: WorkstationPageProps) => {
    const rawSymbol = (await searchParams)?.symbol;
    const requestedSymbol = typeof rawSymbol === "string" ? toChartSymbol(rawSymbol) ?? undefined : undefined;
    const { initialWatchlist, ...screen } = await loadWorkstation(requestedSymbol);

    return (
        <AppProviders initialWatchlist={initialWatchlist}>
            <main className="flex h-full w-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <h1 className="sr-only">Trading Workstation</h1>
                <WorkstationScreen {...screen} initialTargetSymbol={requestedSymbol} />
            </main>
            <KeyboardShortcuts />
        </AppProviders>
    );
};

export default WorkstationPage;
