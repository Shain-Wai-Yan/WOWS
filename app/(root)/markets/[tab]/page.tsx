import type { Metadata } from "next";
import { notFound } from "next/navigation";
import MarketsView from "@/components/markets/MarketsView";
import { MOVER_CATEGORIES, isMoverCategory, type MoverCategory } from "@/lib/markets/screener";
import { buildMetadata } from "@/lib/seo";

export const revalidate = 120;
export const dynamicParams = false;

interface MarketsTabPageProps {
  params: Promise<{ tab: string }>;
}

const DESCRIPTIONS: Record<MoverCategory, string> = {
  gainers:
    "Today's biggest stock market gainers, ranked by percentage price increase, updated live during trading hours.",
  losers:
    "Today's biggest stock market losers, ranked by percentage price decline, updated live during trading hours.",
  actives:
    "Today's most actively traded stocks by volume, updated live during trading hours.",
  crypto: "The largest cryptocurrencies by market capitalisation, with live price and 24-hour change.",
};

const TITLES: Record<MoverCategory, string> = {
  gainers: "Top Stock Gainers Today",
  losers: "Top Stock Losers Today",
  actives: "Most Active Stocks Today",
  crypto: "Top Cryptocurrencies by Market Cap",
};

export async function generateStaticParams() {
  return MOVER_CATEGORIES.map((tab) => ({ tab }));
}

export async function generateMetadata({ params }: MarketsTabPageProps): Promise<Metadata> {
  const { tab } = await params;
  if (!isMoverCategory(tab)) return { title: "Not found", robots: { index: false, follow: true } };

  return buildMetadata({
    title: TITLES[tab],
    description: DESCRIPTIONS[tab],
    path: `/markets/${tab}`,
  });
}

export default async function MarketsTabPage({ params }: MarketsTabPageProps) {
  const { tab } = await params;
  if (!isMoverCategory(tab)) notFound();

  return <MarketsView active={tab} />;
}
