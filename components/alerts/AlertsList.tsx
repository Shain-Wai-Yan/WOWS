'use client';

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Bell, BellOff, RotateCcw, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteAlert, reactivateAlert } from "@/lib/actions/alerts.actions";
import type { AlertView } from "@/lib/alerts/alert-engine";

const formatMoney = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatWhen = (iso?: string) => {
  if (!iso) return null;
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

const EmptyState = () => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-hairline bg-surface-1 py-16 text-center shadow-elev-1 sm:rounded-2xl">
    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-surface-2">
      <BellOff className="h-6 w-6 text-gray-500" />
    </div>
    <h2 className="mb-1.5 text-lg font-semibold text-gray-100">No alerts yet</h2>
    <p className="max-w-sm text-sm leading-relaxed text-gray-400">
      Open any stock page and use “Set alert” to be emailed when it crosses a price you
      care about. Alerts are checked every minute, whether or not you have the tab open.
    </p>
    <Button
      asChild
      className="mt-5 h-10 bg-yellow-500 px-5 text-sm font-bold text-ink hover:bg-yellow-400"
    >
      <Link href="/search">Find a stock</Link>
    </Button>
  </div>
);

const AlertRow = ({ alert, onChanged }: { alert: AlertView; onChanged: () => void }) => {
  const [pending, startTransition] = useTransition();
  const isActive = alert.status === "active";
  const Icon = alert.condition === "above" ? TrendingUp : TrendingDown;

  const remove = () => {
    startTransition(async () => {
      const result = await deleteAlert(alert.id);
      if (result.success) {
        toast.success("Alert deleted");
        onChanged();
      } else {
        toast.error(result.error ?? "Could not delete the alert");
      }
    });
  };

  const rearm = () => {
    startTransition(async () => {
      const result = await reactivateAlert(alert.id);
      if (result.success) {
        toast.success(`Watching ${alert.symbol} again`);
        onChanged();
      } else {
        toast.error(result.error ?? "Could not re-arm the alert");
      }
    });
  };

  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-hairline px-4 py-3.5 last:border-b-0 sm:flex-nowrap">
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-hairline ${
          isActive ? "bg-surface-2 text-accent-ink" : "bg-surface-2 text-gray-500"
        }`}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <Link
          href={`/stocks/${alert.symbol}`}
          className="block truncate text-sm font-semibold text-gray-100 hover:text-accent-ink"
        >
          {alert.symbol}
          <span className="ml-2 font-normal text-gray-500">{alert.company}</span>
        </Link>
        <p className="mt-0.5 truncate text-xs text-gray-500">
          {alert.condition === "above" ? "Rises above" : "Falls below"}{" "}
          <span className="tnum text-gray-400">{formatMoney(alert.threshold)}</span>
          {alert.status === "triggered" && alert.triggeredPrice != null && (
            <>
              {" · fired at "}
              <span className="tnum text-gray-400">{formatMoney(alert.triggeredPrice)}</span>
              {alert.triggeredAt && ` on ${formatWhen(alert.triggeredAt)}`}
            </>
          )}
        </p>
      </div>

      <span
        className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${
          isActive
            ? "bg-green-500/10 text-green-400"
            : alert.status === "triggered"
              ? "bg-yellow-500/10 text-accent-ink"
              : "bg-surface-3 text-gray-500"
        }`}
      >
        {isActive ? "Active" : alert.status === "triggered" ? "Fired" : "Cancelled"}
      </span>

      <div className="flex shrink-0 items-center gap-1">
        {!isActive && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={rearm}
            disabled={pending}
            aria-label={`Re-arm alert for ${alert.symbol}`}
            className="h-8 px-2 text-gray-400 hover:bg-tint-strong hover:text-gray-100"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={remove}
          disabled={pending}
          aria-label={`Delete alert for ${alert.symbol}`}
          className="h-8 px-2 text-gray-400 hover:bg-tint-strong hover:text-red-400"
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
    </li>
  );
};

const AlertsList = ({ alerts }: { alerts: AlertView[] }) => {
  const router = useRouter();
  const [filter, setFilter] = useState<"active" | "all">("active");

  const activeCount = alerts.filter((a) => a.status === "active").length;
  const visible = filter === "active" ? alerts.filter((a) => a.status === "active") : alerts;

  if (alerts.length === 0) return <EmptyState />;

  return (
    <>
      <div className="mb-3 flex items-center gap-2">
        {(["active", "all"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
              filter === value
                ? "bg-tint-strong text-gray-100"
                : "text-gray-400 hover:bg-tint-strong hover:text-gray-100"
            }`}
          >
            {value === "active" ? `Active (${activeCount})` : `All (${alerts.length})`}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-hairline bg-surface-1 py-12 text-center shadow-elev-1 sm:rounded-2xl">
          <Bell className="mb-3 h-6 w-6 text-gray-500" />
          <p className="text-sm text-gray-400">
            No active alerts. Switch to “All” to see ones that have already fired.
          </p>
        </div>
      ) : (
        <ul className="overflow-hidden rounded-xl border border-hairline bg-surface-1 shadow-elev-1 sm:rounded-2xl">
          {visible.map((alert) => (
            <AlertRow key={alert.id} alert={alert} onChanged={() => router.refresh()} />
          ))}
        </ul>
      )}
    </>
  );
};

export default AlertsList;
