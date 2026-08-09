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
import { describeAlert, firesImmediately, parseThreshold, thresholdUnit } from "@/lib/alerts/engine";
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

  const option = ALERT_CONDITION_OPTIONS.find((o) => o.value === condition)!;
  const unit = thresholdUnit(condition);

  useEffect(() => {
    if (!open || !symbol) return;

    let cancelled = false;
    setLoadingPrice(true);

    getCurrentPrice(symbol, assetType)
      .then((value) => {
        if (cancelled) return;
        setPrice(value);
      })
      .finally(() => {
        if (!cancelled) setLoadingPrice(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, symbol, assetType]);

  // Seeding is per condition, not once on open: the live price is a sensible
  // starting point for a price level and a nonsense one for "move by 250%".
  // Switching condition therefore reseeds rather than carrying the old number
  // into a field where it means something completely different.
  useEffect(() => {
    if (!open) return;
    if (condition === "above" || condition === "below") setThreshold(price != null ? price.toFixed(2) : "");
    else if (condition === "percentChange") setThreshold("5");
    else setThreshold("3");
  }, [condition, open, price]);

  const parsed = parseThreshold(threshold, condition);
  const validThreshold = "value" in parsed ? parsed.value : null;
  // Only price and percent conditions can be judged from what we have on open.
  // Volume needs a 20-day baseline this dialog does not fetch, so it stays
  // silent rather than guessing.
  const willFireNow =
    validThreshold != null &&
    price != null &&
    condition !== "volumeSpike" &&
    firesImmediately({ condition, threshold: validThreshold }, { price, changePercent: undefined });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (validThreshold == null) {
      toast.error("error" in parsed ? parsed.error : "Enter a valid value.");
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
        toast.success(`Alert set for ${symbol}`, {
          description: `We'll email you when ${describeAlert(symbol, { condition, threshold: validThreshold })}.`,
        });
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
          <DialogTitle className="text-gray-100">Set an alert</DialogTitle>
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
              Notify me when {symbol}
            </Label>
            <Select value={condition} onValueChange={(v) => setCondition(v as AlertCondition)}>
              <SelectTrigger id="alert-condition" className="field-select-trigger">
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
              {option.field}
            </Label>
            {/* The unit sits on whichever side it is read on: a dollar sign
                leads, a percent sign and a multiplier trail. */}
            <div className="relative">
              {unit === "$" && (
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                  $
                </span>
              )}
              <input
                id="alert-threshold"
                type="text"
                inputMode="decimal"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value)}
                placeholder={option.placeholder}
                autoComplete="off"
                className={`h-11 w-full rounded-lg border border-hairline bg-surface-2 text-sm text-gray-100 outline-none placeholder:text-gray-500 focus:border-hairline-strong ${
                  unit === "$" ? "pl-7 pr-3" : "pl-3 pr-9"
                }`}
              />
              {unit !== "$" && (
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">
                  {unit}
                </span>
              )}
            </div>
            {"error" in parsed && threshold.trim() !== "" && (
              <p className="text-sm text-red-400">{parsed.error}</p>
            )}
            {condition === "percentChange" && (
              <p className="text-xs text-gray-500">
                Either direction — a {threshold || "5"}% fall counts as much as a rise.
              </p>
            )}
            {condition === "volumeSpike" && (
              <p className="text-xs text-gray-500">
                Compared against the 20-day average. Heavy volume often precedes a move.
              </p>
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
