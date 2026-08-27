import { RiskMetadata } from './types';

export function calculateVolatility(
  returns: number[], 
  lookback: number = 30,
  annualizationFactor: number = 252
): { value: number; meta: RiskMetadata } | null {
  if (returns.length < 2) return null;
  const sample = returns.slice(-lookback);
  if (sample.length < 2) return null;

  const mean = sample.reduce((a, b) => a + b, 0) / sample.length;
  const variance = sample.reduce((sq, val) => sq + Math.pow(val - mean, 2), 0) / (sample.length - 1);
  const value = Math.sqrt(variance) * Math.sqrt(annualizationFactor);

  return {
    value,
    meta: {
      observations: sample.length,
      requestedLookback: lookback
    }
  };
}

export function calculatePositionVaR95(
  returns: number[], 
  positionNotional: number, 
  lookback: number = 252
): { value: number; meta: RiskMetadata & { method: string; horizon: string } } | null {
  // Require at least 60 observations for a meaningful 95% historical VaR
  if (returns.length < 60) return null;
  
  const sample = returns.slice(-lookback);
  
  // To handle both long and short exposure:
  // If exposure is > 0 (long), loss occurs when return is negative.
  // If exposure is < 0 (short), loss occurs when return is positive.
  // We can normalize this by mapping returns to PnL changes:
  const pnlChanges = sample.map(r => r * positionNotional);

  // Sort PnL changes ascending (worst losses first)
  const sorted = [...pnlChanges].sort((a, b) => a - b);
  
  // 5th percentile index
  const idx = Math.floor(sorted.length * 0.05);
  const varLoss = sorted[idx];
  
  // If the 5th percentile is positive, there is no expected loss at this confidence.
  const value = varLoss >= 0 ? 0 : Math.abs(varLoss);

  return {
    value,
    meta: {
      observations: sample.length,
      requestedLookback: lookback,
      method: "Historical Simulation",
      horizon: "1 day"
    }
  };
}

/**
 * Calculates Beta relative to a benchmark.
 * Note: Inputs must be exactly timestamp-aligned return observations.
 */
export function calculateBeta(
  assetReturns: number[], 
  benchmarkReturns: number[],
  benchmarkName: string = "SPY"
): { value: number; meta: RiskMetadata & { benchmark: string } } | null {
  // Enforce a strict minimum of 60 aligned observations for a stable Beta
  if (assetReturns.length < 60 || benchmarkReturns.length < 60 || assetReturns.length !== benchmarkReturns.length) return null;

  const len = assetReturns.length;
  const meanA = assetReturns.reduce((a, b) => a + b, 0) / len;
  const meanB = benchmarkReturns.reduce((a, b) => a + b, 0) / len;

  let covariance = 0;
  let varianceB = 0;

  for (let i = 0; i < len; i++) {
    covariance += (assetReturns[i] - meanA) * (benchmarkReturns[i] - meanB);
    varianceB += Math.pow(benchmarkReturns[i] - meanB, 2);
  }

  if (varianceB === 0) return null;
  
  return {
    value: covariance / varianceB,
    meta: {
      observations: len,
      requestedLookback: len,
      benchmark: benchmarkName
    }
  };
}
