'use client';

import { useState } from "react";
import { Bell } from "lucide-react";
import AlertDialog from "@/components/alerts/AlertDialog";

/**
 * "Set alert" control for the stock detail page.
 *
 * Placed alongside the watchlist and trade buttons deliberately: an alert is
 * something you decide to set while looking at a price, and a feature that can
 * only be reached from its own page mostly doesn't get used.
 */
const AlertButton = ({
  symbol,
  company,
  assetType = "stock",
}: {
  symbol: string;
  company?: string;
  assetType?: "stock" | "crypto";
}) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Set a price alert for ${symbol}`}
        className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-surface-2 px-3 py-2 text-sm font-medium text-gray-400 transition-colors hover:bg-tint-strong hover:text-gray-100"
      >
        <Bell className="h-4 w-4" />
        Set alert
      </button>

      <AlertDialog
        open={open}
        onOpenChange={setOpen}
        symbol={symbol}
        company={company || symbol}
        assetType={assetType}
      />
    </>
  );
};

export default AlertButton;
