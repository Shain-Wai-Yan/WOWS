"use client";

import React from "react";

// Minimalist Colored Circle for Symbols / Actual Logos
export default function SymbolIcon({ symbol, type = 'stock' }: { symbol: string, type?: string }) {
  const [error, setError] = React.useState(false);

  const getLogoUrl = () => {
    const cleanSymbol = symbol.toUpperCase();
    
    // For crypto, try to strip USDT, USD, BUSD etc to get the base asset
    if (type === 'crypto' || ['BTC', 'ETH', 'SOL', 'USDT'].some(s => cleanSymbol.includes(s))) {
      let baseAsset = cleanSymbol;
      if (cleanSymbol.endsWith('USDT')) baseAsset = cleanSymbol.replace('USDT', '');
      else if (cleanSymbol.endsWith('USD')) baseAsset = cleanSymbol.replace('USD', '');
      
      return `https://cdn.jsdelivr.net/gh/atomiclabs/cryptocurrency-icons@1a63530be6e374711a8554f31b17e4cb92c25fa5/32/color/${baseAsset.toLowerCase()}.png`;
    }

    // For stocks, use high-quality modern logo CDN
    return `https://assets.parqet.com/logos/symbol/${cleanSymbol}?format=png`;
  };

  if (!error) {
    return (
      // These logo CDNs are intentionally runtime-selected; adding every
      // possible exchange/CDN hostname to next/image would make this small
      // fallback less reliable. The browser image is also only 18px.
      /* eslint-disable-next-line @next/next/no-img-element */
      <img 
        src={getLogoUrl()} 
        alt={symbol} 
        className="w-[18px] h-[18px] rounded-full object-cover shrink-0 shadow-sm bg-white"
        onError={() => setError(true)}
      />
    );
  }

  // Generate a consistent hue based on string if image fails
  let hash = 0;
  for (let i = 0; i < symbol.length; i++) {
    hash = symbol.charCodeAt(i) + ((hash << 5) - hash);
  }
  const h = Math.abs(hash) % 360;
  return (
    <div 
      className="flex items-center justify-center shrink-0 w-[18px] h-[18px] rounded-full text-white text-[9px] font-bold shadow-sm"
      style={{ backgroundColor: `hsl(${h}, 70%, 55%)` }}
    >
      {symbol.charAt(0)}
    </div>
  );
}
