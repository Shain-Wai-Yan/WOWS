export const MOVER_CATEGORIES = ['gainers', 'losers', 'actives', 'crypto'] as const;
export type MoverCategory = (typeof MOVER_CATEGORIES)[number];

export interface Mover {
  symbol: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number | null;
  marketCap: number | null;
  exchange: string | null;
}

export interface MoversSnapshot {
  movers: Mover[];
  fetchedAt: string;
}

export const MOVERS_REFRESH_SECONDS = 120;

export function isMoverCategory(value: string | null): value is MoverCategory {
  return !!value && (MOVER_CATEGORIES as readonly string[]).includes(value);
}
