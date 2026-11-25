"use client";

import SymbolLogo from "@/components/SymbolLogo";

const SIZES = { xs: 16, sm: 18, md: 24, lg: 32 } as const;

export default function SymbolIcon({ symbol, type, size = "sm", className }: {
  symbol: string;
  type?: string;
  size?: keyof typeof SIZES | number;
  className?: string;
}) {
  return <SymbolLogo symbol={symbol} type={type} size={typeof size === "number" ? size : SIZES[size]} className={className} />;
}
