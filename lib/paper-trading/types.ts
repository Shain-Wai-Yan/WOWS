import type {
  AssetType,
  OrderSide,
  OrderType,
  TimeInForce,
  PortfolioValuation,
  TradeStats,
  EquityPoint,
  DrawdownResult,
} from '../../lib/paper-trading/engine.ts';

// Defined in `engine.ts` because the pure drawdown/sampling functions operate on
// it and that module cannot import from here. Re-exported so every existing
// consumer of `../../lib/paper-trading/types` is unaffected.
export type { EquityPoint, DrawdownResult } from '../../lib/paper-trading/engine.ts';

export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string };

export interface PlaceOrderInput {
  symbol: string;
  assetType: AssetType;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice?: number;
  stopPrice?: number;
  timeInForce?: TimeInForce;
  /** Optional "why this trade?" from the ticket, copied onto the fill(s). */
  thesis?: string;
}

export interface OrderDTO {
  id: string;
  symbol: string;
  assetType: AssetType;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice?: number;
  stopPrice?: number;
  timeInForce: TimeInForce;
  status: 'open' | 'filled' | 'cancelled' | 'rejected';
  filledPrice?: number;
  filledQty?: number;
  reason?: string;
  thesis?: string;
  createdAt: string;
  filledAt?: string;
}

export interface TradeDTO {
  id: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  price: number;
  commission: number;
  realizedPnl: number;
  executedAt: string;
  note?: string;
}

export interface PortfolioSnapshot {
  authenticated: boolean;
  valuation: PortfolioValuation | null;
  openOrders: OrderDTO[];
  recentTrades: TradeDTO[];
  /** Thinned for transport. Drawdown below is computed over the full series. */
  equityCurve: EquityPoint[];
  stats: TradeStats | null;
  drawdown: DrawdownResult | null;
  todayPnl: number;
  todayPnlPercent: number;
  /** Limit/stop orders filled in the last 24h — used for client fill alerts. */
  recentlyFilledOrders: OrderDTO[];
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  equity: number;
  totalReturnPercent: number;
  isCurrentUser: boolean;
}
