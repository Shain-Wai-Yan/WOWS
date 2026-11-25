export type WatchlistButtonProps = {
  symbol: string;
  company: string;
  /**
   * Render variant:
   * - 'button' (default): full text button ("Add/Remove from Watchlist")
   * - 'compact': labelled secondary button, sized to sit beside a primary CTA
   * - 'icon': star toggle icon
   * - 'remove': compact X button used inside the watchlist table
   */
  type?: 'button' | 'compact' | 'icon' | 'remove';
  showTrashIcon?: boolean;
};

export type WatchlistTableProps = {
  watchlist: StockWithData[];
};
export type AssetType =
  | "stock"
  | "etf"
  | "crypto"
  | "forex"
  | "commodity"
  | "index"
  | "fund"
  | "future"
  | "option"
  | "unknown";

export type StockWithData = {
  userId: string;
  symbol: string;
  company: string;
  assetType?: AssetType;
  addedAt: Date;
  currentPrice?: number;
  changePercent?: number;
  priceFormatted?: string;
  changeFormatted?: string;
  quoteCurrency?: string;
  quoteTimestamp?: number;
  dayLow?: number;
  dayHigh?: number;
  exchange?: string;
  marketCap?: string;
  peRatio?: string;
  /** User annotations — see `lib/watchlist/format.ts`. */
  targetPrice?: number;
  note?: string;
  listName?: string;
};
