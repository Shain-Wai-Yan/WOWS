import { PortfolioRiskAnalytics } from './types';
import { calculateVolatility } from './risk';

export function generatePortfolioAnalytics(
  portfolioReturns: number[],
  totalEquity: number,
  lookbackObservations: number = 252,
  annualizationFactor: number = 252,
  calendarConvention: string = "common trading days",
  riskFreeRate: number = 0.038
): PortfolioRiskAnalytics {
  if (portfolioReturns.length === 0) {
    return { portfolioVaR95: null, portfolioVolatility30d: null, portfolioSharpe: null };
  }

  const volatility = calculateVolatility(portfolioReturns, 30);
  
  // Portfolio VaR 95%
  let portfolioVaR95 = null;
  if (portfolioReturns.length >= 60) {
    const sample = portfolioReturns.slice(-lookbackObservations);
    const sorted = [...sample].sort((a, b) => a - b);
    const idx = Math.floor(sorted.length * 0.05);
    const varLoss = sorted[idx];
    
    // Expressed as a percentage loss. For $ amount, UI will multiply by total equity.
    const varFraction = varLoss >= 0 ? 0 : Math.abs(varLoss);
    
    portfolioVaR95 = {
      value: varFraction * totalEquity,
      unit: "currency" as const,
      confidence: 0.95 as const,
      meta: {
        observations: sample.length,
        requestedLookback: lookbackObservations,
        method: "Historical Simulation (Discrete)",
        horizon: "1 day",
        approximation: "Current-weight historical approximation"
      }
    };
  }

  // Portfolio Sharpe (Compounded Annualized Return)
  let portfolioSharpe = null;
  if (volatility && volatility.value > 0 && portfolioReturns.length >= 60) {
    const sample = portfolioReturns.slice(-lookbackObservations);
    
    // Compounded return: Product(1 + r)
    const productReturn = sample.reduce((prod, r) => prod * (1 + r), 1);
    const annualizedReturn = Math.pow(productReturn, annualizationFactor / sample.length) - 1;
    
    const sharpe = (annualizedReturn - riskFreeRate) / volatility.value;
    
    portfolioSharpe = {
      value: sharpe,
      meta: {
        observations: sample.length,
        requestedLookback: lookbackObservations,
        approximation: "Current-weight historical approximation",
        frequency: "daily",
        annualizationFactor: annualizationFactor,
        returnAnnualization: "arithmetic",
        calendarConvention: calendarConvention,
        riskFreeRate: riskFreeRate
      }
    };
  }

  return {
    portfolioVaR95,
    portfolioVolatility30d: volatility,
    portfolioSharpe
  };
}
