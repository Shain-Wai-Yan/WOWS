'use client';

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALERT_CONDITION_OPTIONS } from "@/lib/constants";
import { createAlert, getCurrentPrice } from "@/lib/actions/alerts.actions";
import { firesImmediately, parseThreshold } from "@/lib/alerts/engine";
import type { AlertCondition } from "@/database/models/alert.model";

/**
 * Create-alert dialog, shared by the alerts page and the stock detail page.
 *
 * It fetches the live price on open for two reasons: so the user has an anchor
 * for the number they are typing, and so a level that is *already* satisfied
 * can be called out. That case is legitimate but fires on the next cron tick,
 * which reads as a bug if nothing warned you.
 */
const AlertDialog = ({
  open,
  onOpenChange,
  symbol,
  company,
  assetType = "stock",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  symbol: string;
  company: string;
  assetType?: "stock" | "crypto";
  onCreated?: () => void;
}) => {
  const [condition, setCondition] = useState<AlertCondition>("above");
  const [threshold, setThreshold] = useState("");
  const [price, setPrice] = useState<number | null>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open || !symbol) return;

    let cancelled = false;
    setLoadingPrice(true);

    getCurrentPrice(symbol, assetType)
      .then((value) => {
        if (cancelled) return;
        setPrice(value);
        // Seed the field with the live price so the user edits a number rather
        // than composing one from scratch.
        if (value != null) setThreshold((current) => current || value.toFixed(2));
      })
      .finally(() => {
        if (!cancelled) setLoadingPrice(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, symbol, assetType]);

  const parsed = parseThreshold(threshold);
  const validThreshold = "value" in parsed ? parsed.value : null;
  const willFireNow =
    validThreshold != null && firesImmediately({ condition, threshold: validThreshold }, price);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validThreshold == null) {
      toast.error("error" in parsed ? parsed.error : "Enter a valid price.");
      return;
    }

    startTransition(async () => {
      const result = await createAlert({
        symbol,
        company,
        condition,
        threshold: validThreshold,
        assetType,
      });

      if (result.success) {
        toast.success(
          `Alert set for ${symbol}`,
          { description: `We'll email you when it ${condition === "above" ? "rises above" : "falls below"} $${validThreshold.toFixed(2)}.` },
        );
        setThreshold("");
        onOpenChange(false);
        onCreated?.();
      } else {
        toast.error(result.error ?? "Could not create the alert.");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-hairline bg-surface-1 sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-gray-100">Set a price alert</DialogTitle>
          <DialogDescription className="text-gray-400">
            {company} ({symbol})
            {loadingPrice && " · loading price…"}
            {!loadingPrice && price != null && ` · trading at $${price.toFixed(2)}`}
            {!loadingPrice && price == null && " · price unavailable"}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="alert-condition" className="text-sm text-gray-400">
              Notify me when the price
            </Label>
            <Select value={condition} onValueChange={(v) => setCondition(v as AlertCondition)}>
              <SelectTrigger id="alert-condition" className="select-trigger">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-hairline bg-surface-2 text-gray-100">
                {ALERT_CONDITION_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="alert-threshold" className="text-sm text-gray-400">
              Price level
            </Label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                $
              </span>
              <input
                id="alert-threshold"
                type="text"
                inputMode="decimal"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                placeholder="0.00"
                autoComplete="off"
                className="h-11 w-full rounded-lg border border-hairline bg-surface-2 pl-7 pr-3 text-sm text-gray-100 outline-none placeholder:text-gray-500 focus:border-hairline-strong"
              />
            </div>
            {"error" in parsed && threshold.trim() !== "" && (
              <p className="text-sm text-red-400">{parsed.error}</p>
            )}
          </div>

          {willFireNow && (
            <p className="rounded-lg border border-yellow-500/25 bg-yellow-500/10 px-3 py-2 text-xs leading-relaxed text-gray-400">
              {symbol} already meets this condition, so the alert will fire within a minute
              of being created.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-10 px-4 text-sm text-gray-400 hover:bg-tint-strong hover:text-gray-100"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending || validThreshold == null}
              className="h-10 bg-yellow-500 px-5 text-sm font-bold text-ink hover:bg-yellow-400"
            >
              {pending ? "Setting…" : "Set alert"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AlertDialog;
