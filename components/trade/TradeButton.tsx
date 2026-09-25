"use client";

import { usePaperTrading } from "@/components/PaperTradingProvider";
import type { AssetType } from "@/lib/paper-trading/engine";
import { classifyPaperAsset } from "@/lib/watchlist/format";
import { LineChart } from "lucide-react";

export default function TradeButton({ symbol, assetType }: { symbol: string; assetType?: AssetType }) {
  const { openTicket } = usePaperTrading();
  const resolvedAssetType = assetType ?? classifyPaperAsset({ symbol });
  return (
    <button
      onClick={() => openTicket(symbol, resolvedAssetType)}
      title={`Paper trade ${symbol}`}
      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-ink font-semibold px-3 py-2 text-sm transition-colors"
    >
      <LineChart className="h-4 w-4" />
      Trade
    </button>
  );
}
