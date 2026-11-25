import type { Metadata } from "next";
import LandingHome from "@/components/home/LandingHome";
import HomeSessionRedirect from "@/components/home/HomeSessionRedirect";
import { buildMetadata } from "@/lib/seo";

/**
 * Describes the product, not the dashboard. Crawlers are always signed out, so
 * the landing branch is what actually gets indexed for the canonical URL.
 */
export const metadata: Metadata = buildMetadata({
  title: "WOWS — A trading desk that fits in a browser tab",
  description:
    "Licensed TradingView charts, live prices across global stocks and crypto, price alerts and Schema AI market intelligence that reads your watchlist — plus a $100,000 paper account to trade on.",
  path: "/",
});
export const dynamic = "error";

export default function Home() {
  return (
    <>
      <HomeSessionRedirect />
      <LandingHome />
    </>
  );
}
