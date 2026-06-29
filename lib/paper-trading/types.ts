import type {
  AssetType,
  OrderSide,
  OrderType,
  TimeInForce,
  PortfolioValuation,
} from '@/lib/paper-trading/engine';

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
}

export interface PortfolioSnapshot {
  authenticated: boolean;
  valuation: PortfolioValuation | null;
  openOrders: OrderDTO[];
  recentTrades: TradeDTO[];
}

export interface LeaderboardEntry {
  rank: number;
  name: string;
  equity: number;
  totalReturnPercent: number;
  isCurrentUser: boolean;
}
