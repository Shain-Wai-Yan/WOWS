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
    const containerRef = useTradingViewWidget(scriptUrl, config, height);

    return (
        <div className="w-full">
            {title && <h3 className="font-semibold text-2xl text-gray-100 mb-5">{title}</h3>}
            {/* REMOVE: bg-[#131722] and border-white/5 */}
            <div 
                className={cn('tradingview-widget-container', className)} 
                ref={containerRef}
            >
                <div 
                    className="tradingview-widget-container__widget" 
                    style={{ height: `${height}px`, width: "100%" }} 
                />
            </div>
        </div>
    );
};

export default memo(TradingViewWidget);