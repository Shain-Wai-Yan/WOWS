'use client';

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { BarChart3, Bell, BellOff, Percent, RotateCcw, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import SymbolLogo from "@/components/SymbolLogo";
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
  <div className="panel items-center px-6 py-16 text-center">
    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-hairline bg-surface-2">
      <BellOff className="h-6 w-6 text-gray-500" />
    </div>
    <h2 className="mb-1.5 text-lg font-semibold text-gray-100">No alerts yet</h2>
    <p className="max-w-sm text-sm leading-relaxed text-gray-400">
      Open any stock page and use “Set alert” to be emailed when it crosses a price you
      care about. Alerts are checked about every minute, whether or not you have the tab open.
    </p>
    <Button
      asChild
      className="mt-5 h-10 bg-yellow-500 px-5 text-sm font-bold text-ink hover:bg-yellow-400"
    >
      <Link href="/search">Find a stock</Link>
    </Button>
  </div>
);

/**
 * Icon, badge colour and predicate text per condition.
 *
 * A map rather than a chain of ternaries because the previous two-way version
 * silently rendered every new condition as "Falls below $3.00" — the threshold
 * is a multiple or a percentage now, and `formatMoney` on it is nonsense.
 */
const CONDITION_STYLE: Record<
  AlertView["condition"],
  { Icon: typeof TrendingUp; badge: string; label: (threshold: number) => string }
> = {
  above: { Icon: TrendingUp, badge: "bg-green-500", label: (t) => `Rises above ${formatMoney(t)}` },
  below: { Icon: TrendingDown, badge: "bg-red-500", label: (t) => `Falls below ${formatMoney(t)}` },
  percentChange: { Icon: Percent, badge: "bg-blue-500", label: (t) => `Moves ${t}% in a day` },
  volumeSpike: { Icon: BarChart3, badge: "bg-purple-500", label: (t) => `Trades ${t}× average volume` },
};

const AlertRow = ({ alert, onChanged }: { alert: AlertView; onChanged: () => void }) => {
  const [pending, startTransition] = useTransition();
  const isActive = alert.status === "active";
  const style = CONDITION_STYLE[alert.condition] ?? CONDITION_STYLE.above;
  const Icon = style.Icon;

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
    <li className="group flex flex-wrap items-center gap-3 border-b border-hairline px-4 py-3 transition-colors last:border-b-0 hover:bg-tint-strong sm:flex-nowrap">
      <div className="relative shrink-0">
        <SymbolLogo symbol={alert.symbol} type={alert.assetType} size="md" />
        {/* Direction badge tucked onto the logo, so a row communicates
            "which symbol" and "which way" in one glance. */}
        <span
          className={`absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full ring-2 ring-surface-1 ${style.badge}`}
        >
          <Icon className="h-2.5 w-2.5 text-white" aria-hidden />
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <Link
          href={`/stocks/${alert.symbol}`}
          prefetch={false}
          className="flex min-w-0 items-baseline gap-2"
        >
          <span className="truncate text-sm font-bold tracking-tight text-gray-100 transition-colors group-hover:text-accent-ink">
            {alert.symbol}
          </span>
          <span className="truncate text-xs font-normal text-gray-500">{alert.company}</span>
        </Link>
        <p className="mt-0.5 truncate text-xs text-gray-500">
          <span className="tnum font-medium text-gray-400">{style.label(alert.threshold)}</span>
          {alert.status === "triggered" && alert.triggeredPrice != null && (
            <>
              {" · fired at "}
              <span className="tnum font-medium text-gray-400">
                {formatMoney(alert.triggeredPrice)}
              </span>
              {alert.triggeredAt && ` on ${formatWhen(alert.triggeredAt)}`}
            </>
          )}
        </p>
      </div>

      <span
        className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
          isActive
            ? "bg-green-500/10 text-green-400"
            : alert.status === "triggered"
              ? "bg-yellow-500/10 text-accent-ink"
              : "bg-surface-3 text-gray-500"
        }`}
      >
        {isActive ? "Active" : alert.status === "triggered" ? "Fired" : "Cancelled"}
      </span>

      {/* Actions stay dim until the row is hovered or focused within, so a long
          list reads as data rather than a wall of buttons. */}
      <div className="flex shrink-0 items-center gap-1 opacity-60 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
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
      <div className="mb-4 inline-flex w-full gap-1 rounded-xl border border-hairline bg-surface-2 p-1 sm:w-auto">
        {(["active", "all"] as const).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={`flex-1 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors sm:flex-none ${
              filter === value
                ? "bg-surface-1 text-gray-100 shadow-elev-1"
                : "text-gray-400 hover:text-gray-100"
            }`}
          >
            {value === "active" ? `Active (${activeCount})` : `All (${alerts.length})`}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="panel items-center px-6 py-12 text-center">
          <Bell className="mb-3 h-6 w-6 text-gray-500" />
          <p className="text-sm text-gray-400">
            No active alerts. Switch to “All” to see ones that have already fired.
          </p>
        </div>
      ) : (
        <ul className="panel">
          {visible.map((alert) => (
            <AlertRow key={alert.id} alert={alert} onChanged={() => router.refresh()} />
          ))}
        </ul>
      )}
    </>
  );
};

export default AlertsList;
