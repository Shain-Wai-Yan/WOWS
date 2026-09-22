import { OHLCV, PositionAnalytics, PortfolioAnalytics } from './types';
import { FundamentalsProvider } from './fundamentals';
import { generateTechnicals } from './technicals';
import { calculateVolatility, calculatePositionVaR95, calculateBeta } from './risk';
import { calculateDailyReturns, joinReturns } from './returns';
import { generatePortfolioAnalytics } from './portfolio';
import { ValuedPosition } from '../paper-trading/engine';
import { calculateCorrelationMatrix } from './correlation';

export async function generatePositionAnalytics(
  position: ValuedPosition,
  dailyBars: OHLCV[], 
  benchmarkBars: OHLCV[], 
  fundamentalsProvider: FundamentalsProvider
): Promise<PositionAnalytics> {
  const technicals = generateTechnicals(dailyBars);
  
  const assetRet = calculateDailyReturns(dailyBars);
  const benchmarkRet = calculateDailyReturns(benchmarkBars);

  const assetType = position.assetType;
  const annualizationFactor = assetType === 'crypto' ? 365 : 252;

  const risk = {
    portfolioWeight: position.portfolioWeight, 
    volatility30d: calculateVolatility(assetRet.returns, 30, annualizationFactor),
    positionVaR95: calculatePositionVaR95(assetRet.returns, position.marketValue),
    // Align returns by timestamp before calculating Beta
    beta: (() => {
      const { assetReturns, benchmarkReturns } = joinReturns(assetRet, benchmarkRet);
      return calculateBeta(assetReturns, benchmarkReturns, 'SPY');
    })()
  };

  const fundamentals = await fundamentalsProvider.getFundamentals(position.symbol).catch(() => null);

  return {
    symbol: position.symbol,
    assetType,
    technicals,
    risk,
    fundamentals,
  };
}

export function generateFullPortfolioAnalytics(
  positions: Record<string, PositionAnalytics>,
  historicalBarsMap: Record<string, OHLCV[]>,
  totalEquity: number
): PortfolioAnalytics {
  
  // Create a synthetic historical portfolio return series based on current weights
  // V1 Approximation: we assume the user held the exact current weights over the whole lookback period.
  
  // 1. Map timestamps to returns for each asset for O(1) lookup
  const allTimestamps = new Set<number>();
  const returnSeriesMap: Record<string, Map<number, number>> = {};
  
  const symbols = Object.keys(positions);
  const activeSymbols = symbols.filter(sym => positions[sym].risk.portfolioWeight > 0);

  for (const symbol of symbols) {
    const bars = historicalBarsMap[symbol] || [];
    const ret = calculateDailyReturns(bars);
    
    const timestampMap = new Map<number, number>();
    for (let i = 0; i < ret.timestamps.length; i++) {
      allTimestamps.add(ret.timestamps[i]);
      timestampMap.set(ret.timestamps[i], ret.returns[i]);
    }
    returnSeriesMap[symbol] = timestampMap;
  }

  // 2. Sort timestamps
  const sortedTimestamps = Array.from(allTimestamps).sort((a, b) => a - b);
  
  // 3. For each timestamp, calculate portfolio return using strict intersection (Option A)
  const portfolioReturns: number[] = [];
  const validTimestamps: number[] = [];
  
  for (const t of sortedTimestamps) {
    let sumReturn = 0;
    let allAssetsPresent = true;

    for (const symbol of activeSymbols) {
      const p = positions[symbol];
      const weight = p.risk.portfolioWeight / 100; // e.g. 0.4 for 40%
      const series = returnSeriesMap[symbol];
      
      const r = series.get(t);
      if (r === undefined) {
        allAssetsPresent = false;
        break;
      }
      
      sumReturn += (r * weight);
    }
    
    // Strict Option A: only include the date if every active asset traded that day
    if (allAssetsPresent && activeSymbols.length > 0) {
      portfolioReturns.push(sumReturn);
      validTimestamps.push(t);
    }
  }

  // 4. Deterministic Calendar Rules
  let annualizationFactor = 252;
  let calendarConvention = 'common trading days';
  
  if (activeSymbols.length > 0) {
    const allCrypto = activeSymbols.every(sym => positions[sym].assetType === 'crypto');
    if (allCrypto) {
      annualizationFactor = 365;
      calendarConvention = 'daily (crypto)';
    } else {
      annualizationFactor = 252;
      calendarConvention = 'common weekday trading days (equity)';
    }
  }

  const portfolioRisk = generatePortfolioAnalytics(
    portfolioReturns, 
    totalEquity, 
    252, // lookbackObservations
    annualizationFactor, 
    calendarConvention
  );

  const calculatedAt = new Date().toISOString();
  
  return {
    positions,
    portfolioRisk,
    correlations: {
      90: calculateCorrelationMatrix(historicalBarsMap, 90),
      252: calculateCorrelationMatrix(historicalBarsMap, 252),
    },
    meta: {
      calculatedAt,
      historyStart: sortedTimestamps.length > 0 ? new Date(sortedTimestamps[0] * 1000).toISOString() : null,
      historyEnd: sortedTimestamps.length > 0 ? new Date(sortedTimestamps[sortedTimestamps.length - 1] * 1000).toISOString() : null
    }
  };
}
