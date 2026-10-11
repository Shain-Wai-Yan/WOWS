/**
 * Core Sleeve Macro Regime Filter & Dynamic Drift Band Calculator
 * =================================================================
 * Implements Option C risk controls:
 * 1. Macro Regime Off-Ramp: 200-day Simple Moving Average on BTC.
 *    If BTC < 200D SMA, shifts 50% of risk assets into USD Yield reserve to cap drawdowns.
 * 2. Dynamic Drift Bands (±5%):
 *    Avoids calendar rebalancing churn. Rebalances only when asset weights exceed drift tolerance.
 */

export interface MacroRegimeStatus {
  isDefensive: boolean;
  currentPrice: number;
  sma200: number;
  distancePct: number;
  recommendedAllocation: {
    coreBtcRatio: number;
    coreSolRatio: number;
    coreYieldRatio: number;
  };
}

export interface PortfolioHoldings {
  btcUsd: number;
  solUsd: number;
  yieldUsd: number;
  tacticalUsd: number;
}

export interface DriftBandAnalysis {
  totalEquity: number;
  coreEquity: number;
  tacticalEquity: number;
  actualWeights: {
    coreRatio: number;
    tacticalRatio: number;
    btcSleeveRatio: number;
    solSleeveRatio: number;
    yieldSleeveRatio: number;
  };
  rebalanceRequired: boolean;
  driftTriggers: string[];
  targetHoldings: {
    btcUsd: number;
    solUsd: number;
    yieldUsd: number;
    tacticalUsd: number;
  };
}

/**
 * Calculates 200-day Simple Moving Average from daily closing prices
 * and returns macro defensive regime status.
 */
export function evaluateBtcMacroRegime(dailyCloses: number[]): MacroRegimeStatus {
  if (!dailyCloses || dailyCloses.length === 0) {
    return {
      isDefensive: false,
      currentPrice: 0,
      sma200: 0,
      distancePct: 0,
      recommendedAllocation: { coreBtcRatio: 0.60, coreSolRatio: 0.25, coreYieldRatio: 0.15 },
    };
  }

  const currentPrice = dailyCloses[dailyCloses.length - 1];
  const lookback = Math.min(200, dailyCloses.length);
  const subset = dailyCloses.slice(-lookback);
  const sma200 = subset.reduce((acc, val) => acc + val, 0) / lookback;

  const distancePct = ((currentPrice - sma200) / sma200) * 100;
  const isDefensive = currentPrice < sma200;

  // Normal Regime: 60% BTC, 25% SOL, 15% Yield
  // Defensive Regime: 30% BTC, 12.5% SOL, 57.5% Yield (50% de-risked into USD Yield)
  const recommendedAllocation = isDefensive
    ? { coreBtcRatio: 0.30, coreSolRatio: 0.125, coreYieldRatio: 0.575 }
    : { coreBtcRatio: 0.60, coreSolRatio: 0.25, coreYieldRatio: 0.15 };

  return {
    isDefensive,
    currentPrice,
    sma200,
    distancePct,
    recommendedAllocation,
  };
}

/**
 * Evaluates portfolio drift against target bands (default: ±5% tolerance).
 * Triggers rebalance only when allocation breaches tolerance bounds.
 */
export function calculateDriftBands(
  holdings: PortfolioHoldings,
  isDefensive = false,
  tolerance = 0.05
): DriftBandAnalysis {
  const coreEquity = holdings.btcUsd + holdings.solUsd + holdings.yieldUsd;
  const totalEquity = coreEquity + holdings.tacticalUsd;

  if (totalEquity <= 0) {
    throw new Error('Total equity must be greater than zero for drift band evaluation.');
  }

  const actualCoreRatio = coreEquity / totalEquity;
  const actualTacticalRatio = holdings.tacticalUsd / totalEquity;

  const actualBtcSleeveRatio = coreEquity > 0 ? holdings.btcUsd / coreEquity : 0;
  const actualSolSleeveRatio = coreEquity > 0 ? holdings.solUsd / coreEquity : 0;
  const actualYieldSleeveRatio = coreEquity > 0 ? holdings.yieldUsd / coreEquity : 0;

  // Target ratios (Option C: 70% Core / 30% Tactical)
  const targetCoreRatio = 0.70;
  const targetTacticalRatio = 0.30;

  const targetCoreBtc = isDefensive ? 0.30 : 0.60;
  const targetCoreSol = isDefensive ? 0.125 : 0.25;
  const targetCoreYield = isDefensive ? 0.575 : 0.15;

  const driftTriggers: string[] = [];

  // 1. Overall Sleeve Drift (±5% on 70/30 split)
  if (Math.abs(actualCoreRatio - targetCoreRatio) > tolerance) {
    driftTriggers.push(
      `Core/Tactical sleeve drift: Core is ${(actualCoreRatio * 100).toFixed(1)}% (Target: 70.0% ± ${(tolerance * 100).toFixed(0)}%)`
    );
  }

  // 2. Intra-Core Drift (±5% on asset weights)
  if (Math.abs(actualBtcSleeveRatio - targetCoreBtc) > tolerance) {
    driftTriggers.push(
      `BTC core drift: ${(actualBtcSleeveRatio * 100).toFixed(1)}% (Target: ${(targetCoreBtc * 100).toFixed(1)}%)`
    );
  }
  if (Math.abs(actualSolSleeveRatio - targetCoreSol) > tolerance) {
    driftTriggers.push(
      `SOL core drift: ${(actualSolSleeveRatio * 100).toFixed(1)}% (Target: ${(targetCoreSol * 100).toFixed(1)}%)`
    );
  }

  const targetCoreTotal = totalEquity * targetCoreRatio;
  const targetHoldings = {
    btcUsd: targetCoreTotal * targetCoreBtc,
    solUsd: targetCoreTotal * targetCoreSol,
    yieldUsd: targetCoreTotal * targetCoreYield,
    tacticalUsd: totalEquity * targetTacticalRatio,
  };

  return {
    totalEquity,
    coreEquity,
    tacticalEquity: holdings.tacticalUsd,
    actualWeights: {
      coreRatio: actualCoreRatio,
      tacticalRatio: actualTacticalRatio,
      btcSleeveRatio: actualBtcSleeveRatio,
      solSleeveRatio: actualSolSleeveRatio,
      yieldSleeveRatio: actualYieldSleeveRatio,
    },
    rebalanceRequired: driftTriggers.length > 0,
    driftTriggers,
    targetHoldings,
  };
}
