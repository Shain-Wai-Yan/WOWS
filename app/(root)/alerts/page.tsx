import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAlerts } from "@/lib/actions/alerts.actions";
import { getSessionUserId } from "@/lib/better-auth/session";
import { signInHref } from "@/lib/config/auth-return";
import AlertsList from "@/components/alerts/AlertsList";
import { MAX_ACTIVE_ALERTS_PER_USER } from "@/lib/alerts/engine";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Price Alerts",
  description: "Get an email when a stock or crypto symbol crosses a price you set.",
  path: "/alerts",
  noindex: true,
});
export const dynamic = "force-dynamic";

const AlertsPage = async () => {
  // The gate in `proxy.ts` only proves a session cookie exists. Without this,
  // a cookie whose session has been revoked renders "no alerts yet" instead of
  // sending the visitor to sign in. See `getSessionUserId`.
  if (!(await getSessionUserId())) redirect(signInHref("/alerts"));

  const alerts = await getAlerts();
  const activeCount = alerts.filter((a) => a.status === "active").length;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 pb-16 sm:px-6 sm:py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          Price alerts
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">
          Checked about every minute in the background — you don&apos;t need the tab open.
          {activeCount > 0 && ` ${activeCount} of ${MAX_ACTIVE_ALERTS_PER_USER} active.`}
        </p>
      </header>

      <AlertsList alerts={alerts} />
    </div>
  );
};

export default AlertsPage;
