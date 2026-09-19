'use client';

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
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
import { createAlert, getCurrentPrice, getAlerts, deleteAlert } from "@/lib/actions/alerts.actions";
import { describeAlert, firesImmediately, parseThreshold, thresholdUnit } from "@/lib/alerts/engine";
import type { AlertCondition } from "@/database/models/alert.model";
import type { AlertView } from "@/lib/alerts/alert-engine";
import { Trash2, Bell, X } from "lucide-react";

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
  inline = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  symbol: string;
  company: string;
  assetType?: "stock" | "crypto";
  onCreated?: () => void;
  inline?: boolean;
}) => {
  const [condition, setCondition] = useState<AlertCondition>("above");
  const [threshold, setThreshold] = useState("");
  const [price, setPrice] = useState<number | null>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const [pending, startTransition] = useTransition();
  const [activeAlerts, setActiveAlerts] = useState<AlertView[]>([]);
  const alertsRequestId = useRef(0);

  const option = ALERT_CONDITION_OPTIONS.find((o) => o.value === condition)!;
  const unit = thresholdUnit(condition);

  const fetchAlerts = useCallback(async () => {
    const requestId = ++alertsRequestId.current;
    try {
      const alerts = await getAlerts();
      if (requestId === alertsRequestId.current) {
        setActiveAlerts(alerts.filter(a => a.symbol === symbol && a.status === 'active'));
      }
    } catch (e) {
      console.error(e);
    }
  }, [symbol]);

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

    if (inline) {
      fetchAlerts();
    }

    return () => {
      cancelled = true;
    };
  }, [assetType, fetchAlerts, inline, open, symbol]);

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
        if (inline) {
          fetchAlerts();
        } else {
          onOpenChange(false);
        }
        onCreated?.();
      } else {
        toast.error(result.error ?? "Could not create the alert.");
      }
    });
  };

  const content = (
    <div className={`flex flex-col ${inline ? 'h-full bg-surface-1 min-h-0' : ''}`}>
      {inline && (
        <div className="shrink-0 flex items-center justify-between px-3 sm:px-4 py-2 sm:py-2.5 border-b border-hairline bg-surface-1">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-md bg-yellow-500/10 text-yellow-400 border border-yellow-500/20">
              <Bell className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xs sm:text-[13px] font-bold text-gray-100 tracking-tight truncate">Price Alert</h2>
              <span className="text-[9px] font-mono text-accent-ink font-semibold">{symbol}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="tap-target text-zinc-400 hover:text-gray-100 transition p-1 rounded-lg hover:bg-surface-2"
            title="Close Alert Panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className={`${inline ? 'flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 pb-safe-6 scrollbar-thin' : ''}`}>
        {!inline && (
          <DialogHeader>
            <DialogTitle className="text-gray-100">Set an alert</DialogTitle>
            <DialogDescription className="text-gray-400">
              {company} ({symbol})
              {loadingPrice && " · loading price…"}
              {!loadingPrice && price != null && ` · trading at $${price.toFixed(2)}`}
              {!loadingPrice && price == null && " · price unavailable"}
            </DialogDescription>
          </DialogHeader>
        )}

        {inline && (
          <div className="mb-3 sm:mb-4 rounded-lg border border-hairline bg-surface-2/40 p-2.5 sm:p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-xs sm:text-sm font-bold text-gray-100">{company}</h3>
                <p className="text-[10px] sm:text-xs text-zinc-400 font-mono mt-0.5">
                  {loadingPrice ? "Fetching live price…" : price != null ? `Live: $${price.toFixed(2)}` : "Price unavailable"}
                </p>
              </div>
              {price != null && (
                <span className="shrink-0 rounded bg-surface-3 px-2 py-1 font-mono text-xs font-bold text-accent-ink border border-hairline">
                  ${price.toFixed(2)}
                </span>
              )}
            </div>
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3 sm:space-y-4">
          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="alert-condition" className="text-xs sm:text-sm text-gray-400">
              Notify me when {symbol}
            </Label>
            <Select value={condition} onValueChange={(v) => setCondition(v as AlertCondition)}>
              <SelectTrigger id="alert-condition" className="field-select-trigger h-9 sm:h-10 text-xs sm:text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-hairline bg-surface-2 text-gray-100">
                {ALERT_CONDITION_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value} className="text-xs sm:text-sm">
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:space-y-2">
            <Label htmlFor="alert-threshold" className="text-xs sm:text-sm text-gray-400">
              {option.field}
            </Label>
            <div className="relative">
              {unit === "$" && (
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs sm:text-sm text-gray-500">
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
                className={`h-9 sm:h-10 w-full rounded-lg border border-hairline bg-surface-2 text-xs sm:text-sm text-gray-100 outline-none placeholder:text-gray-500 focus:border-hairline-strong ${
                  unit === "$" ? "pl-7 pr-3" : "pl-3 pr-9"
                }`}
              />
              {unit !== "$" && (
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs sm:text-sm text-gray-500">
                  {unit}
                </span>
              )}
            </div>
            {"error" in parsed && threshold.trim() !== "" && (
              <p className="text-xs text-red-400">{parsed.error}</p>
            )}
            {condition === "percentChange" && (
              <p className="text-[10px] sm:text-xs text-gray-500">
                Either direction — a {threshold || "5"}% fall counts as much as a rise.
              </p>
            )}
            {condition === "volumeSpike" && (
              <p className="text-[10px] sm:text-xs text-gray-500">
                Compared against the 20-day average. Heavy volume often precedes a move.
              </p>
            )}
          </div>

          {willFireNow && (
            <p className="rounded-lg border border-yellow-500/25 bg-yellow-500/10 px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs leading-relaxed text-gray-400">
              {symbol} already meets this condition, so the alert will fire within a minute
              of being created.
            </p>
          )}

          <div className="flex justify-end gap-2 pt-0.5">
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
              className="h-8 sm:h-9 px-3 sm:px-4 text-xs text-gray-400 hover:bg-tint-strong hover:text-gray-100"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={pending || validThreshold == null}
              className="h-8 sm:h-9 bg-yellow-500 px-4 sm:px-5 text-xs font-bold text-ink hover:bg-yellow-400"
            >
              {pending ? "Setting…" : "Set alert"}
            </Button>
          </div>
        </form>

        {inline && (
          <div className="mt-5 sm:mt-6 border-t border-hairline pt-4 sm:pt-5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-2.5">Active Alerts</h3>
            {activeAlerts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-4 sm:py-6 text-gray-600">
                <p className="text-xs">No active alerts for {symbol}</p>
              </div>
            ) : (
              <div className="space-y-1.5 sm:space-y-2">
                {activeAlerts.map(alert => (
                  <div key={alert.id} className="flex items-center justify-between p-2.5 sm:p-3 rounded-lg border border-hairline bg-surface-2 transition hover:border-hairline-strong">
                    <div className="min-w-0 pr-2">
                      <p className="text-xs font-medium text-gray-200 truncate">
                        {describeAlert(symbol, alert)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await deleteAlert(alert.id);
                        if (res.success) fetchAlerts();
                      }}
                      className="tap-target text-gray-500 hover:text-red-400 p-1.5 transition rounded"
                      title="Delete alert"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (inline) {
    if (!open) return null;
    return content;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-hairline bg-surface-1 sm:max-w-md">
        {content}
      </DialogContent>
    </Dialog>
  );
};

export default AlertDialog;
