import type { Metadata } from "next";
import TradingViewWidget from "@/components/TradingViewWidget";
import { Panel, PanelHeader, PanelBody } from "@/components/Panel";
import {
  ECONOMIC_CALENDAR_WIDGET_CONFIG,
  SYMBOL_EVENTS_WIDGET_CONFIG,
} from "@/lib/constants";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: "Economic & Earnings Calendar",
  description:
    "Upcoming economic releases, central-bank decisions and company earnings — the scheduled events that move markets.",
  path: "/calendar",
});

/**
 * Scheduled market events.
 *
 * Built on TradingView's embed widgets and the existing `TradingViewWidget` +
 * `Panel` harness, so this page costs a config object rather than a data
 * pipeline — there was no calendar anywhere in the app before it.
 */
const CalendarPage = () => {
  const scriptUrl = `https://s3.tradingview.com/external-embedding/embed-widget-`;

  return (
    <div className="page-shell pb-16">
      <header className="mb-5 sm:mb-7">
        <h1 className="text-2xl font-bold tracking-tight text-gray-100 sm:text-3xl">
          Market calendar
        </h1>
        <p className="mt-1.5 text-sm text-gray-400">
          What&apos;s scheduled: economic releases, rate decisions and company earnings.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
        <Panel className="widget-frame lg:col-span-2">
          <PanelHeader
            title="Economic Calendar"
            subtitle="Releases and central-bank decisions across major economies"
          />
          <PanelBody height="xl">
            <TradingViewWidget
              scriptUrl={`${scriptUrl}events.js`}
              config={ECONOMIC_CALENDAR_WIDGET_CONFIG}
              className="h-full w-full"
              hideAttribution
              fallbackLabel="Economic calendar"
            />
          </PanelBody>
        </Panel>

        <Panel className="widget-frame lg:col-span-1">
          <PanelHeader
            title="Upcoming Earnings"
            subtitle="Reports due from the largest US listings"
          />
          <PanelBody height="xl">
            <TradingViewWidget
              scriptUrl={`${scriptUrl}events.js`}
              config={{
                ...SYMBOL_EVENTS_WIDGET_CONFIG,
                // Restricting to the US surfaces earnings rather than the
                // macro releases that dominate the unfiltered feed.
                countryFilter: "us",
                importanceFilter: "1",
              }}
              className="h-full w-full"
              hideAttribution
              fallbackLabel="Upcoming earnings"
            />
          </PanelBody>
        </Panel>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-gray-500">
        Times are shown in your local timezone. Scheduled events move and estimates are
        revised — treat everything here as indicative, not confirmed.
      </p>
    </div>
  );
};

export default CalendarPage;
