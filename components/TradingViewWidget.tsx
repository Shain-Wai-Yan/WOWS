'use client';

import React, { memo } from 'react';
import useTradingViewWidget from "@/hooks/useTradingViewWidget";
import { cn } from "@/lib/utils";

interface TradingViewWidgetProps {
    title?: string;
    scriptUrl: string;
    config: Record<string, unknown>;
    height?: number;
    className?: string;
    containerId?: string; // Added for unique targeting
}

// Change your default config to this for the "Old Time" look
const ZOOMED_OUT_CONFIG = {
    // ... your other settings
    "range": "ALL",       // This is the "magic" for the zoomed out look
    "interval": "W",      // Using Weekly candles makes the zoom look more compressed
    "autosize": true,
    "allow_symbol_change": true,
    "hide_top_toolbar": true, 
};

export default function TradingViewWidget({ 
    title, 
    scriptUrl, 
    config, 
    height, 
    className,
    containerId 
}: TradingViewWidgetProps) {
    const id = React.useId();
    // Determine if this is an Advanced Chart (which requires an explicit container height for autosize)
    const isAdvancedChart = React.useMemo(() => 
        scriptUrl?.includes('charting_library') || scriptUrl?.includes('tv.js'), 
    [scriptUrl]);

    // Ensure we have a consistent ID between server and client
    const uniqueId = containerId || `tv-widget-${id.replace(/:/g, '')}`;

    const containerRef = useTradingViewWidget(scriptUrl, config, height, uniqueId);

    return (
        <div 
            className={cn("w-full", className)} 
            style={(height && isAdvancedChart) ? { height: `${height}px` } : undefined}
        >
            {title && <h3 className="font-semibold text-2xl text-gray-100 mb-5">{title}</h3>}
            <div 
                id={uniqueId}
                className={cn("tradingview-widget-container w-full", isAdvancedChart ? "h-full" : "")} 
                ref={containerRef}
            >
                <div 
                    className={cn("tradingview-widget-container__widget w-full", isAdvancedChart ? "h-full" : "")} 
                />
            </div>
            {/* Attribution link under widget */}
            <div className="tradingview-attribution text-gray-400 text-sm mt-2">
                Powered by <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="text-yellow-500 hover:underline">TradingView</a>
            </div>
        </div>
    );
}