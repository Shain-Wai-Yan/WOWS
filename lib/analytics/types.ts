export interface OHLCV {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type NullableSeries = Array<number | null>;

export type TrendState = 'Bullish' | 'Bearish' | 'Neutral' | 'Insufficient data';

export interface TechnicalAnalytics {
  rsi14: number | null;
  macd: { value: number; signal: number; histogram: number } | null;
  sma50: number | null;
  sma200: number | null;
  trend: TrendState;
  trendReason: string;
}

export interface RiskMetadata {
  observations: number;
  requestedLookback: number;
}

export interface RiskAnalytics {
  portfolioWeight: number; // position value / total portfolio equity
  volatility30d: { value: number; meta: RiskMetadata } | null;
  positionVaR95: { value: number; meta: RiskMetadata & { method: string; horizon: string } } | null;
  beta: { value: number; meta: RiskMetadata & { benchmark: string } } | null;
}

export interface PortfolioRiskAnalytics {
  portfolioVaR95: { 
    value: number; // Currency amount (not fraction)
    unit: "currency";
    confidence: 0.95;
    meta: RiskMetadata & { method: string; horizon: string; approximation: string } 
  } | null;
  portfolioVolatility30d: { value: number; meta: RiskMetadata } | null;
  portfolioSharpe: { 
    value: number; 
    meta: RiskMetadata & { 
      approximation: string; 
      frequency: string; 
      annualizationFactor: number; 
      returnAnnualization: string;
      calendarConvention: string;
      riskFreeRate: number; 
    } 
  } | null;
}

export interface Fundamentals {
  marketCap: number | null;
  peRatio: number | null;
  eps: number | null;
  dividendYield: number | null;
  // Educational Metadata
  asOf: string; 
  fetchedAt: string;
  source: string;
  assetClass: 'stock' | 'crypto';
  industry: string | null;
}

export interface PositionAnalytics {
  symbol: string;
  assetType: 'stock' | 'crypto';
  technicals: TechnicalAnalytics;
  risk: RiskAnalytics;
  fundamentals: Fundamentals | null;
}

export interface AnalyticsMeta {
  calculatedAt: string;
  historyStart: string | null;
  historyEnd: string | null;
}

export interface PortfolioAnalytics {
  positions: Record<string, PositionAnalytics>;
  portfolioRisk: PortfolioRiskAnalytics;
  meta: AnalyticsMeta;
  correlations: {
    90: import('./correlation.ts').CorrelationResult;
    252: import('./correlation.ts').CorrelationResult;
  };
}
