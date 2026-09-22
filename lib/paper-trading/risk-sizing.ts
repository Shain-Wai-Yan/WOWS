import type { AssetType, OrderSide } from './engine.ts';

export type RiskSizingMode = 'risk_dollars' | 'risk_percent';

export interface RiskSizingInput {
  mode: RiskSizingMode;
  value: number;
  equityUsd: number;
  entryPriceNative: number;
  stopPriceNative: number;
  fxRate: number;
  assetType: AssetType;
  side: OrderSide;
  buyingPowerUsd: number;
  commissionPerFillUsd?: number;
}

export interface RiskSizingResult {
  quantity: number;
  riskBudgetUsd: number;
  priceRiskUsd: number;
  estimatedFeesUsd: number;
  plannedRiskUsd: number;
  notionalUsd: number;
  initialMarginUsd: number;
  affordable: boolean;
}

export interface RiskSizingMetadata extends RiskSizingResult {
  mode: RiskSizingMode;
  riskPercent?: number;
  entryPriceNative: number;
  stopPriceNative: number;
  fxRate: number;
}

const floorToPrecision = (value: number, decimals: number): number => {
  const factor = 10 ** decimals;
  return Math.floor((value + Number.EPSILON) * factor) / factor;
};

/** Pure risk-budget calculation shared by the ticket and server validation. */
export function calculateRiskSize(input: RiskSizingInput): RiskSizingResult | null {
  const {
    mode, value, equityUsd, entryPriceNative, stopPriceNative, fxRate,
    assetType, side, buyingPowerUsd, commissionPerFillUsd = 1,
  } = input;
  if (![value, equityUsd, entryPriceNative, stopPriceNative, fxRate, buyingPowerUsd, commissionPerFillUsd].every(Number.isFinite)) return null;
  if (value <= 0 || equityUsd <= 0 || entryPriceNative <= 0 || stopPriceNative <= 0 || fxRate <= 0 || buyingPowerUsd < 0 || commissionPerFillUsd < 0) return null;
  if (mode === 'risk_percent' && value > 100) return null;
  if (side === 'buy' ? stopPriceNative >= entryPriceNative : stopPriceNative <= entryPriceNative) return null;

  const riskBudgetUsd = mode === 'risk_percent' ? equityUsd * value / 100 : value;
  const estimatedFeesUsd = commissionPerFillUsd * 2;
  const unitRiskUsd = Math.abs(entryPriceNative - stopPriceNative) * fxRate;
  if (riskBudgetUsd <= estimatedFeesUsd || unitRiskUsd <= 0) return null;

  const quantity = floorToPrecision((riskBudgetUsd - estimatedFeesUsd) / unitRiskUsd, assetType === 'stock' ? 0 : 8);
  if (quantity <= 0) return null;
  const priceRiskUsd = quantity * unitRiskUsd;
  const plannedRiskUsd = priceRiskUsd + estimatedFeesUsd;
  const notionalUsd = quantity * entryPriceNative * fxRate;
  const initialMarginUsd = notionalUsd * (assetType === 'crypto' ? 1 : 0.5) + commissionPerFillUsd;
  return {
    quantity, riskBudgetUsd, priceRiskUsd, estimatedFeesUsd, plannedRiskUsd,
    notionalUsd, initialMarginUsd, affordable: initialMarginUsd <= buyingPowerUsd,
  };
}
