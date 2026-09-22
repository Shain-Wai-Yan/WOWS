/**
 * Yahoo continuous futures contracts supported by the market-data layer.
 *
 * This list is shared by the screener and the Turso warmer so a commodity
 * cannot appear in the UI while remaining permanently absent from the cache.
 */
export const COMMODITY_FUTURES = [
  { symbol: 'CL=F', name: 'WTI Crude Oil Futures', sector: 'Energy futures' },
  { symbol: 'BZ=F', name: 'Brent Crude Oil Futures', sector: 'Energy futures' },
  { symbol: 'NG=F', name: 'Natural Gas Futures', sector: 'Energy futures' },
  { symbol: 'RB=F', name: 'RBOB Gasoline Futures', sector: 'Energy futures' },
  { symbol: 'HO=F', name: 'Heating Oil Futures', sector: 'Energy futures' },
  { symbol: 'GC=F', name: 'Gold Futures', sector: 'Metals futures' },
  { symbol: 'SI=F', name: 'Silver Futures', sector: 'Metals futures' },
  { symbol: 'HG=F', name: 'Copper Futures', sector: 'Metals futures' },
  { symbol: 'PL=F', name: 'Platinum Futures', sector: 'Metals futures' },
  { symbol: 'PA=F', name: 'Palladium Futures', sector: 'Metals futures' },
  { symbol: 'ZC=F', name: 'Corn Futures', sector: 'Grain futures' },
  { symbol: 'ZW=F', name: 'Chicago Wheat Futures', sector: 'Grain futures' },
  { symbol: 'KE=F', name: 'Kansas City Wheat Futures', sector: 'Grain futures' },
  { symbol: 'ZS=F', name: 'Soybean Futures', sector: 'Grain futures' },
  { symbol: 'ZM=F', name: 'Soybean Meal Futures', sector: 'Grain futures' },
  { symbol: 'ZL=F', name: 'Soybean Oil Futures', sector: 'Grain futures' },
  { symbol: 'ZO=F', name: 'Oat Futures', sector: 'Grain futures' },
  { symbol: 'ZR=F', name: 'Rough Rice Futures', sector: 'Grain futures' },
  { symbol: 'KC=F', name: 'Coffee Futures', sector: 'Soft commodity futures' },
  { symbol: 'CC=F', name: 'Cocoa Futures', sector: 'Soft commodity futures' },
  { symbol: 'SB=F', name: 'Sugar Futures', sector: 'Soft commodity futures' },
  { symbol: 'CT=F', name: 'Cotton Futures', sector: 'Soft commodity futures' },
  { symbol: 'OJ=F', name: 'Orange Juice Futures', sector: 'Soft commodity futures' },
  { symbol: 'LE=F', name: 'Live Cattle Futures', sector: 'Livestock futures' },
  { symbol: 'HE=F', name: 'Lean Hogs Futures', sector: 'Livestock futures' },
  { symbol: 'GF=F', name: 'Feeder Cattle Futures', sector: 'Livestock futures' },
  { symbol: 'LBR=F', name: 'Lumber Futures', sector: 'Forest product futures' },
] as const;

export const COMMODITY_SYMBOLS: readonly string[] = COMMODITY_FUTURES.map(({ symbol }) => symbol);

export const COMMODITY_FUTURES_BY_SYMBOL: ReadonlyMap<
  string,
  (typeof COMMODITY_FUTURES)[number]
> = new Map(
  COMMODITY_FUTURES.map((future) => [future.symbol, future] as const),
);
