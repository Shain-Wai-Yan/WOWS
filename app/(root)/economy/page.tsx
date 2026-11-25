import type { Metadata } from "next";
import { buildMetadata } from "@/lib/seo";
import { getWorldEconomyDashboardData } from "@/lib/macro/service";
import WorldEconomyDesk from "@/components/economy/WorldEconomyDesk";

export const metadata: Metadata = buildMetadata({
  title: "World Macro Desk | WOWS Terminal",
  description:
    "Institutional macroeconomic terminal across G10 and emerging markets — real-time sovereign matrix, yield curves, commodity flows, central bank carry differentials, and causal market transmissions.",
  path: "/economy",
});

export const revalidate = 300; // 5 minutes ISR cache

export default async function EconomyPage() {
  const data = await getWorldEconomyDashboardData();

  return (
    <div className="w-full min-h-[calc(100vh-4rem)] bg-[var(--surface-0)] text-[var(--text-primary)] px-0 sm:px-4 py-0 sm:py-4 transition-colors">
      <h1 className="sr-only">World Economy</h1>
      <WorldEconomyDesk
        profiles={data.profiles}
        centralBanks={data.centralBanks}
        pulse={data.pulse}
        differentials={data.differentials}
        transmissions={data.transmissions}
        calendar={data.calendar}
        yieldSpreads={data.yieldSpreads}
        sovereignBonds={data.sovereignBonds}
        commodityFlows={data.commodityFlows}
      />
    </div>
  );
}
