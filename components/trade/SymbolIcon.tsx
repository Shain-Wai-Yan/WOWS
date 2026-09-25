"use client";

import React, { useEffect, useState } from "react";
import { logoSources, monogram, getCryptoLogoSources } from "@/lib/symbol-logo";
import { parseCryptoSymbol } from "@/lib/instruments/crypto-symbol";

interface SymbolIconProps {
  symbol: string;
  type?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | number;
  className?: string;
}

const SIZE_MAP = {
  xs: { box: "w-4 h-4", text: "text-[8px]" },
  sm: { box: "w-[18px] h-[18px]", text: "text-[9px]" },
  md: { box: "w-6 h-6", text: "text-[11px]" },
  lg: { box: "w-8 h-8", text: "text-xs" },
};

// Minimalist Colored Circle for Symbols / Actual Logos matching TradingView
export default function SymbolIcon({ symbol, type = 'stock', size = 'sm', className = '' }: SymbolIconProps) {
  const [attempt, setAttempt] = useState(0);

  const clean = symbol.includes(':') ? symbol.split(':')[1].toUpperCase() : symbol.toUpperCase();

  useEffect(() => setAttempt(0), [symbol, type]);

  const isCrypto = Boolean(
    type === 'crypto' ||
    clean === 'USDC' ||
    clean === 'USDT' ||
    clean === 'DAI' ||
    clean === 'FDUSD' ||
    parseCryptoSymbol(clean) ||
    clean.endsWith('USDT') ||
    clean.endsWith('USDC')
  );
  const urls = isCrypto ? getCryptoLogoSources(clean) : logoSources(clean, type);
  const currentUrl = urls[attempt];

  const sizeClass = typeof size === 'string' ? SIZE_MAP[size]?.box || SIZE_MAP.sm.box : '';
  const textClass = typeof size === 'string' ? SIZE_MAP[size]?.text || SIZE_MAP.sm.text : 'text-[9px]';
  const inlineSize = typeof size === 'number' ? { width: size, height: size } : undefined;

  if (currentUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img 
        key={currentUrl}
        src={currentUrl}
        alt={symbol} 
        style={inlineSize}
        className={`${sizeClass} rounded-full object-cover shrink-0 shadow-xs bg-white ${className}`}
        onError={() => setAttempt((prev) => prev + 1)}
      />
    );
  }

  // Generate a consistent, vibrant hue based on string if image fails
  let hash = 0;
  for (let i = 0; i < symbol.length; i++) {
    hash = symbol.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h = Math.abs(hash) % 360;
  return (
    <div 
      style={{ ...inlineSize, backgroundColor: `hsl(${h}, 70%, 55%)` }}
      className={`flex items-center justify-center shrink-0 ${sizeClass} rounded-full text-white ${textClass} font-bold shadow-xs select-none ${className}`}
    >
      {monogram(clean)}
    </div>
  );
}
