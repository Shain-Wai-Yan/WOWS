import type { Metadata } from "next";
import { getCurrentSession } from "@/lib/better-auth/session";
import { getWatchlistItems } from "@/lib/actions/watchlist.actions";
import { getMovers } from "@/lib/markets/screener";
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

const WorkstationPage = async ({ searchParams }: WorkstationPageProps) => {
    const resolvedParams = await searchParams;
    const rawSymbol = resolvedParams?.symbol;
    const requestedSymbol = typeof rawSymbol === "string" ? toChartSymbol(rawSymbol) ?? undefined : undefined;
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

        return (
            <WorkstationScreen
                watchlistItems={[]}
                chartSymbols={chartSymbols}
                isAuthenticated={false}
                previewMovers={actives}
                initialTargetSymbol={requestedSymbol}
            />
        );
    }

    let watchlistItems: Awaited<ReturnType<typeof getWatchlistItems>> = [];
    try {
        watchlistItems = await getWatchlistItems();
    } catch (error) {
        console.error("[workstation] getWatchlistItems failed, falling back to empty:", error);
    }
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

    return (
        <WorkstationScreen
            watchlistItems={watchlistItems}
            chartSymbols={chartSymbols}
            isAuthenticated={true}
            previewMovers={previewMovers}
            initialTargetSymbol={requestedSymbol}
        />
    );
};

export default WorkstationPage;
