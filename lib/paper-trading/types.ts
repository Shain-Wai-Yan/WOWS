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
import type { RiskSizingMetadata } from './risk-sizing.ts';
export type { RiskSizingMetadata } from './risk-sizing.ts';

// Defined in `engine.ts` because the pure drawdown/sampling functions operate on
// it and that module cannot import from here. Re-exported so every existing
// consumer of `../../lib/paper-trading/types` is unaffected.
export type { EquityPoint, DrawdownResult } from '../../lib/paper-trading/engine.ts';

import type { CryptoVenue } from '../market-engine/types.ts';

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
  venue?: CryptoVenue | 'auto';
  /** Optional "why this trade?" from the ticket, copied onto the fill(s). */
  thesis?: string;
  /** Optional attached exits, expressed as absolute native-currency prices. */
  takeProfitPrice?: number;
  stopLossPrice?: number;
  /** Entry plan captured when quantity was calculated from a risk budget. */
  riskSizing?: RiskSizingMetadata;
  /** Testing & simulated off-hours fill bypass. */
  allowOffHours?: boolean;
  /** Optional reference time injection for market session validation. */
  referenceDate?: Date;
}

export interface OrderSubmissionInput extends PlaceOrderInput {
  requestId: string;
}

export interface OrderReceipt {
  requestId: string;
  orderId: string;
}

export interface OrderSubmissionResult {
  receipt: OrderReceipt;
  snapshot: PortfolioSnapshot | null;
}

export interface OrderDTO {
  id: string;
  symbol: string;
  assetType: AssetType;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  /** Currency of the order's entered trigger/limit prices. */
  currency: string;
  /** Venue-native currency of the fill. Falls back to `currency` for legacy records. */
  executionCurrency?: string;
  estimatedFxRate: number;
  estimatedUsdValue?: number;
  executionFxRate?: number;
  filledUsdValue?: number;
  limitPrice?: number;
  stopPrice?: number;
  timeInForce: TimeInForce;
  status: 'open' | 'filled' | 'cancelled' | 'rejected';
  filledPrice?: number;
  filledQty?: number;
  reason?: string;
  thesis?: string;
  riskSizing?: RiskSizingMetadata;
  createdAt: string;
  filledAt?: string;
  parentOrderId?: string;
  ocoGroupId?: string;
  venue?: string;
}

export interface TradeDTO {
  id: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  currency: string;
  priceNative: number;
  fxPair: string;
  fxRate: number;
  notionalNative: number;
  notionalUsd: number;
  commission: number;
  realizedPnl: number;
  executedAt: string;
  venue?: string;
  note?: string;
  riskSizing?: RiskSizingMetadata;
  /** Legacy alias for imports created before the multi-currency migration. */
  price?: number;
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
  /** FX rates used to value the current snapshot */
  fxRates: Record<string, number>;
  /** Explicit first-trade user acknowledgement of simulated risk and non-brokerage status. */
  hasAcknowledgedSimulatedRisk?: boolean;
}

export type TraderInsigniaId = string;

export type TraderThemeColor =
  | 'amber'
  | 'emerald'
  | 'cyan'
  | 'rose'
  | 'purple'
  | 'blue'
  | 'orange'
  | 'pink'
  | 'teal'
  | 'slate';

export interface LeaderboardEntry {
  rank: number;
  name: string;
  equity: number;
  totalReturnPercent: number;
  isCurrentUser: boolean;
  publicId?: string;
  profileVisible: boolean;
  avatarUrl?: string;
  level?: number;
  tier?: string;
  winRate?: number;
  tradeCount?: number;
  winStreak?: number;
  performanceRating?: number;
  customInsignia?: TraderInsigniaId;
  customBio?: string;
  customThemeColor?: TraderThemeColor;
}

export type RankTierCode =
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'master'
  | 'apex';

export interface RankTierInfo {
  code: RankTierCode;
  name: string;
  title: string;
  minRank: number;
  maxRank: number;
  color: string;
  accentBorder: string;
  glow: string;
}

export interface PlaystyleAttributes {
  conviction: number | null;
  precision: number | null;
  discipline: number | null;
  volume: number | null;
  consistency: number | null;
  diversification: number | null;
}

export interface TraderBadge {
  id: string;
  name: string;
  description: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  icon: string;
  unlocked: boolean;
  progress?: string;
}

export interface GamifiedStats {
  level: number;
  xp: number;
  xpCurrentLevel: number;
  xpNextLevel: number;
  xpProgressPercent: number;
  tier: RankTierInfo;
  winStreak: number;
  performanceRating: number; // Quantitative Performance Index (1000 - 9999)
  sampleQualified: boolean;
  playstyle: {
    title: string;
    description: string;
    attributes: PlaystyleAttributes;
  };
  badges: TraderBadge[];
}

export interface PublicPerformancePoint {
  t: number;
  equity: number;
}

export interface PublicTraderAggregates {
  winRate: number | null;
  profitFactor: number | null;
  maxDrawdownPercent: number | null;
  qualifiedTradeCount: number;
  allocationDiversity: number | null;
}

export interface TraderProfileData {
  publicId: string;
  name: string;
  avatarUrl?: string;
  joinedDate?: string;
  rank: number;
  totalTraders: number;
  equity: number;
  startingCash: number;
  totalReturnPercent: number;
  isCurrentUser: boolean;
  performanceCurve: PublicPerformancePoint[];
  aggregates: PublicTraderAggregates;
  gamified: GamifiedStats;
  customInsignia?: TraderInsigniaId;
  customBio?: string;
  customThemeColor?: TraderThemeColor;
  snapshot: PortfolioSnapshot;
  /** @deprecated Never serialize an account identifier to a public client. */
  userId?: string;
  /** @deprecated Use publicId. */
  shortId?: string;
  /** @deprecated Use publicId. */
  traderPublicId?: string;
}

export interface OwnerTraderProfileSettings {
  publicId: string;
  bio: string;
  insignia: TraderInsigniaId;
  theme: TraderThemeColor;
  isPublic: boolean;
}
