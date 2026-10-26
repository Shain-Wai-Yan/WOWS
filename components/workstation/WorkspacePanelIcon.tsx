import { Activity, Bell, BookOpen, BriefcaseBusiness, CalendarDays, CandlestickChart, Globe2, Grid2X2, Landmark, Layers, ListFilter, Newspaper, Rows3, ScanLine, Ship, Sparkles, Table2, TrendingUp, Waves } from "lucide-react";
import type { WorkspacePanelType } from "@/lib/workstation/panel-layout";

const icons = {
  chart: CandlestickChart, "stock-heatmap": Grid2X2, "crypto-heatmap": Grid2X2,
  screener: ListFilter, "crypto-screener": ListFilter, economy: Globe2,
  "macro-matrix": Table2, "economic-calendar": CalendarDays, "yield-curves": TrendingUp,
  "central-banks": Landmark, commodities: Ship, "macro-pulse": Activity,
  "crypto-pulse": Activity, watchlist: BookOpen, news: Newspaper, portfolio: BriefcaseBusiness,
  market: Layers, orderbook: Rows3, depth: Waves, technicals: ScanLine, alerts: Bell,
  tape: Rows3, schema: Sparkles, datawindow: Table2,
} satisfies Record<WorkspacePanelType, typeof Activity>;

export default function WorkspacePanelIcon({ type, className = "h-4 w-4" }: { type: WorkspacePanelType; className?: string }) {
  const Icon = icons[type];
  return <Icon className={className} strokeWidth={1.7} />;
}
