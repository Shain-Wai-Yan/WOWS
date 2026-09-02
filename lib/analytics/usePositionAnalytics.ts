import { useState, useEffect } from 'react';
import { PortfolioAnalytics, OHLCV, PositionAnalytics } from './types';
import { generatePositionAnalytics, generateFullPortfolioAnalytics } from './coordinator';
import { ValuedPosition } from '../paper-trading/engine';
import { fundamentalsProvider } from './fundamentals';
import { fetchBarsCached } from './cache';
import { mapWithConcurrency } from '../async/concurrency';

const ANALYTICS_FETCH_CONCURRENCY = 8;

export function usePositionAnalytics(positions: ValuedPosition[]) {
  const [analytics, setAnalytics] = useState<PortfolioAnalytics | null>(null);
  const [loading, setLoading] = useState(false);

  // We derive a stable portfolio signature to prevent re-renders unless quantities or symbols change
  // Actually, since VaR and Weights depend on prices, we want to re-run when values change.
  // We can serialize the essential fields that drive risk/weights.
  const portfolioSignature = positions.map(p => `${p.symbol}:${p.quantity}:${p.marketValue.toFixed(2)}`).join('|');

  useEffect(() => {
    if (!positions || positions.length === 0) {
      setAnalytics(null);
      return;
    }

    let isMounted = true;
    
    async function fetchAnalytics() {
      setLoading(true);
      
      const now = Math.floor(Date.now() / 1000);
      const oneYearAgo = now - (365 * 24 * 60 * 60);

      // Fetch benchmark (SPY) for Beta calculation
      const benchmarkBars = await fetchBarsCached('SPY', '1D', oneYearAgo, now);

      const posAnalyticsMap: Record<string, PositionAnalytics> = {};
      const historyMap: Record<string, OHLCV[]> = {};

      await mapWithConcurrency(
        positions,
        ANALYTICS_FETCH_CONCURRENCY,
        async (pos) => {
          try {
            const bars = await fetchBarsCached(pos.symbol, '1D', oneYearAgo, now);
            historyMap[pos.symbol] = bars;
            
            const positionAnalytics = await generatePositionAnalytics(pos, bars, benchmarkBars, fundamentalsProvider);
            posAnalyticsMap[pos.symbol] = positionAnalytics;
          } catch (err) {
            console.error(`Failed to generate analytics for ${pos.symbol}:`, err);
          }
        },
      );

      if (isMounted) {
        const totalEquity = positions.reduce((sum, p) => sum + p.marketValue, 0);
        const fullAnalytics = generateFullPortfolioAnalytics(posAnalyticsMap, historyMap, totalEquity);
        try {
          if (typeof window !== 'undefined') {
            window.localStorage.setItem('portfolio_analytics_cache', JSON.stringify(fullAnalytics));
          }
        } catch (e) {
          console.warn('Failed to cache portfolio analytics', e);
        }
        setAnalytics(fullAnalytics);
        setLoading(false);
      }
    }

    fetchAnalytics();

    return () => {
      isMounted = false;
    };
    // `portfolioSignature` contains every position field used above. Provider
    // refreshes create a new array even when its values are unchanged, so
    // depending on `positions` as well caused duplicate analytics runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolioSignature]);

  return { analytics, loading };
}
