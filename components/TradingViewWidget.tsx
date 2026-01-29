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

const TradingViewWidget = ({ 
    title, 
    scriptUrl, 
    config, 
    height = 600, 
    className,
    containerId = "tradingview-widget-container" 
}: TradingViewWidgetProps) => {
    const containerRef = useTradingViewWidget(scriptUrl, config, height, containerId);

    return (
        <div className="w-full flex flex-col">
            {title && <h3 className="font-semibold text-2xl text-gray-100 mb-5">{title}</h3>}
            <div 
                id={containerId}
                className={cn('tradingview-widget-container w-full flex-1', className)} 
                ref={containerRef}
                style={{ 
                  width: "100%", 
                  display: "flex",
                  flexDirection: "column",
                  position: "relative", 
                  height: `${height}px`,
                  minHeight: `${height}px`,
                  maxHeight: `${height}px`,
                  overflow: "hidden"
                }}
            />
            {/* Attribution link under widget */}
            <div className="tradingview-attribution text-gray-400 text-sm mt-2">
                Powered by <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer" className="text-yellow-500 hover:underline">TradingView</a>
            </div>
        </div>
    );
};


export default memo(TradingViewWidget);