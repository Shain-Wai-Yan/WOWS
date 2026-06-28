export type WatchlistButtonProps = {
  symbol: string;
  company: string;
  /**
   * Render variant:
   * - 'button' (default): full text button ("Add/Remove from Watchlist")
   * - 'icon': star toggle icon
   * - 'remove': compact X button used inside the watchlist table
   */
  type?: 'button' | 'icon' | 'remove';
  showTrashIcon?: boolean;
};

export type WatchlistTableProps = {
  watchlist: StockWithData[];
};

export type StockWithData = {
  userId: string;
  symbol: string;
  company: string;
  addedAt: Date;
  currentPrice?: number;
  changePercent?: number;
  priceFormatted?: string;
  changeFormatted?: string;
  marketCap?: string;
  peRatio?: string;
};
