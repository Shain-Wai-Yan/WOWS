'use client';

import React from 'react';
import useTradingViewWidget from "@/hooks/useTradingViewWidget";
import useResolvedTheme from "@/hooks/useResolvedTheme";
import useTradingViewEmbedStatus from "@/hooks/useTradingViewEmbedStatus";
import WidgetUnavailable from "@/components/WidgetUnavailable";
import { themeWidgetConfig } from "@/lib/widget-theme";
import { cn } from "@/lib/utils";
import ChartTradeOverlay from "@/components/charts/ChartTradeOverlay";

interface TradingViewWidgetProps {
    title?: string;
    scriptUrl: string;
    config: Record<string, unknown>;
    height?: number;
    className?: string;
    /** Pass a stable, unique ID to target this widget container */
    containerId?: string;
    /** If true, hides the "Powered by TradingView" attribution below the chart */
    hideAttribution?: boolean;
    /**
     * What this panel shows, in words — "Market heatmap", "Economic calendar".
     * Named in the notice shown when TradingView is unreachable.
     */
    fallbackLabel?: string;
    /** Adds authenticated paper-trading controls to a self-hosted advanced chart. */
    tradeSymbol?: string;
}

export default function TradingViewWidget({
    title,
    scriptUrl,
    config,
    height,
    className,
    containerId,
    hideAttribution = false,
    fallbackLabel,
    tradeSymbol,
}: TradingViewWidgetProps) {
    const id = React.useId();

    // Advanced charting library requires explicit container height for autosize
    const isAdvancedChart = React.useMemo(() =>
        scriptUrl?.includes('charting_library') || scriptUrl?.includes('tv.js'),
    [scriptUrl]);

    // Ensure a consistent ID between server and client renders
    const uniqueId = containerId || `tv-widget-${id.replace(/:/g, '')}`;

    // Single point where app theme reaches TradingView. Every embedded widget in
    // the app renders through this component, so the static dark-only configs in
    // lib/constants.ts get rewritten here instead of being duplicated per theme.
    // `null` until the theme is known — the hook holds the widget back rather
    // than building it dark and refetching the iframe a tick later.
    const theme = useResolvedTheme();
    const themedConfig = React.useMemo(
        () => (theme ? themeWidgetConfig(config, theme) : config),
        [config, theme]
    );

    // Only third-party embeds can be cut off. This component also drives the
    // self-hosted charting library (BitcoinPriceChart, AdvancedStockChart),
    // which is served from our own origin against our own UDF datafeed — it
    // works on precisely the networks the embeds fail on, so substituting it
    // would replace a working chart with an apology.
    const isSelfHosted = React.useMemo(
        () => scriptUrl.startsWith('/') || scriptUrl.includes('charting_library'),
        [scriptUrl]
    );

    // `blocked` means TradingView's own hosts are unreachable from here, so
    // there is no point injecting a script that will leave an empty box. The
    // hook is still called unconditionally — hooks must be — and simply holds
    // off, exactly as it does while the theme resolves.
    const embedStatus = useTradingViewEmbedStatus();
    const blocked = embedStatus === 'blocked' && !isSelfHosted;

    const containerRef = useTradingViewWidget(
        scriptUrl,
        themedConfig,
        height,
        uniqueId,
        theme !== null && !blocked
    );

    if (blocked) {
        return (
            <div className={cn("w-full", className)}>
                {title && (
                    <h3 className="font-semibold text-xl text-gray-100 mb-4 px-1">{title}</h3>
                )}
                <WidgetUnavailable label={fallbackLabel ?? title ?? 'This panel'} height={height} />
            </div>
        );
    }

    return (
        <div
            className={cn("w-full", className)}
            style={(height && isAdvancedChart) ? { height: `${height}px` } : undefined}
        >
            {title && (
                <h3 className="font-semibold text-xl text-gray-100 mb-4 px-1">{title}</h3>
            )}
            {tradeSymbol ? (
                <div
                    data-chart-trade-host
                    className="relative h-full w-full"
                    style={{ containerName: 'chart-pane', containerType: 'inline-size' }}
                >
                    <div
                        id={uniqueId}
                        className="tradingview-widget-container w-full h-full"
                        ref={containerRef}
                    >
                        <div className="tradingview-widget-container__widget w-full h-full" />
                    </div>
                    <ChartTradeOverlay
                        symbol={tradeSymbol}
                        isSplitMode={false}
                        canDock={false}
                        observeChartChrome
                    />
                </div>
            ) : (
                <div
                    id={uniqueId}
                    className="tradingview-widget-container w-full h-full"
                    ref={containerRef}
                >
                    <div className="tradingview-widget-container__widget w-full h-full" />
                </div>
            )}

            {/* Attribution — hidden when the parent component provides its own */}
            {!hideAttribution && (
                <div className="tradingview-attribution text-gray-500 text-[11px] mt-1.5 text-right px-1">
                    Powered by{' '}
                    <a
                        href="https://www.tradingview.com/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent-ink/80 hover:text-accent-ink transition-colors"
                    >
                        TradingView
                    </a>
                </div>
            )}
        </div>
    );
}
