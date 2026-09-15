import { describe, it, expect } from 'vitest';
import { calculateSMA, calculateRSI, calculateMACD } from '../lib/analytics/technicals';
import { calculateDailyReturns, joinReturns } from '../lib/analytics/returns';
import { calculatePositionVaR95, calculateBeta } from '../lib/analytics/risk';
import { normalizeBars } from '../lib/analytics/normalize';
import { generatePortfolioAnalytics } from '../lib/analytics/portfolio';
import type { OHLCV } from '../lib/analytics/types';

const bar = (close: number, time = 0): OHLCV => ({
  time,
  open: close,
  high: close,
  low: close,
  close,
  volume: 0,
});

describe('Analytics Math & Edge Cases', () => {

  describe('Normalize Bars', () => {
    it('handles missing/malformed payloads', () => {
      expect(normalizeBars(null)).toEqual([]);
      expect(normalizeBars({ s: 'error' })).toEqual([]);
      expect(normalizeBars({ s: 'ok', t: [1, 2], c: [1] })).toEqual([]); // mismatched length
      expect(normalizeBars({ s: 'ok', t: [1], o: [1], h: [NaN], l: [1], c: [1], v: [1] })).toEqual([]); // NaN value
    });

    it('deduplicates timestamps and sorts', () => {
      const data = {
        s: 'ok',
        t: [100, 50, 100], // Duplicate 100
        o: [1, 2, 3],
        h: [1, 2, 3],
        l: [1, 2, 3],
        c: [1, 2, 3],
        v: [1, 2, 3]
      };
      const bars = normalizeBars(data);
      expect(bars.length).toBe(2);
      expect(bars[0].time).toBe(50);
      expect(bars[1].time).toBe(100);
      expect(bars[1].close).toBe(1);
    });
  });

  describe('Daily Returns', () => {
    it('calculates returns correctly', () => {
      // 100 -> 110 -> 104.5
      // Ret1 = 110/100 - 1 = 0.10
      // Ret2 = 104.5/110 - 1 = -0.05
      const bars = [
        bar(100, 1),
        bar(110, 2),
        bar(104.5, 3),
      ];
      const result = calculateDailyReturns(bars);
      expect(result.returns.length).toBe(2);
      expect(result.returns[0]).toBeCloseTo(0.10, 4);
      expect(result.returns[1]).toBeCloseTo(-0.05, 4);
      expect(result.timestamps).toEqual([2, 3]);
    });
  });

  describe('Technicals', () => {
    it('SMA calculates known values', () => {
      // Known closes: 10, 20, 30, 40, 50. SMA5 should be 30.
      const bars = [10, 20, 30, 40, 50].map((c, i) => bar(c, i));
      expect(calculateSMA(bars, 5)).toBe(30);
    });

    it('SMA handles insufficient data', () => {
      const bars = [bar(1)];
      expect(calculateSMA(bars, 2)).toBeNull();
    });

    it('RSI handles flat series', () => {
      const bars = new Array(15).fill(0).map((_, i) => bar(100, i));
      expect(calculateRSI(bars, 14)).toBe(50);
    });

    it('MACD handles warm-up correctly', () => {
      const bars = new Array(34).fill(0).map((_, i) => bar(100, i));
      expect(calculateMACD(bars)).toBeNull(); // Requires at least 35 bars
      
      const bars35 = new Array(35).fill(0).map((_, i) => bar(100, i));
      const macd = calculateMACD(bars35);
      expect(macd).not.toBeNull();
      expect(macd?.histogram).toBe(0); // Flat series = 0
    });
  });

  describe('Risk & Returns (Timestamp Alignment)', () => {
    it('Beta matches exact dates and handles mismatched arrays', () => {
      // Asset missing timestamp 2
      const assetSeries = {
        timestamps: [1, 3, 4],
        returns: [0.01, 0.02, 0.03]
      };
      
      // Benchmark missing timestamp 4
      const benchmarkSeries = {
        timestamps: [1, 2, 3],
        returns: [0.01, -0.01, 0.02]
      };

      const { assetReturns, benchmarkReturns, timestamps } = joinReturns(assetSeries, benchmarkSeries);
      // Intersection should just be [1, 3]
      expect(timestamps).toEqual([1, 3]);
      expect(assetReturns).toEqual([0.01, 0.02]);
      expect(benchmarkReturns).toEqual([0.01, 0.02]);
    });

    it('Beta calculates known values and enforces minimum observations', () => {
      // Asset = 2 * Benchmark
      const benchmark = new Array(60).fill(0).map((_, i) => (i % 2 === 0 ? 0.01 : -0.01));
      const asset = benchmark.map(r => r * 2);
      
      const beta = calculateBeta(asset, benchmark);
      expect(beta?.value).toBeCloseTo(2, 4);
      expect(beta?.meta.observations).toBe(60);

      // Fails if less than 60 observations
      const betaInsufficient = calculateBeta(asset.slice(0, 59), benchmark.slice(0, 59));
      expect(betaInsufficient).toBeNull();
    });

    it('Position VaR computes exposure correctly (long vs short)', () => {
      // Create exactly 60 observations (minimum required)
      const returns = new Array(60).fill(0.01);
      returns[0] = -0.10; // 10% loss
      returns[1] = -0.05; // 5% loss
      returns[2] = -0.02; 
      returns[3] = -0.01;

      // Long Position ($10,000)
      const longVaR = calculatePositionVaR95(returns, 10000, 60);
      expect(longVaR?.value).toBe(100); // 0.01 loss on 10,000 -> 100. (Index 3 is -0.01 PnL change -> -100, absolute is 100)

      // Short Position (-$10,000)
      // Loss happens when asset goes up.
      // Sorted PnL changes for short: [-100 (from +0.01), -100, -100, ... , +200, +500, +1000]
      // 5th percentile is index 3 -> -100
      const shortVaR = calculatePositionVaR95(returns, -10000, 60);
      expect(shortVaR?.value).toBe(100); 
    });
  });

  describe('Portfolio Risk', () => {
    it('generatePortfolioAnalytics returns null Sharpe for zero volatility series', () => {
      // 60 daily returns of exactly 1% -> variance = 0
      const returns = new Array(60).fill(0.01);
      const risk = generatePortfolioAnalytics(returns, 10000, 60, 252, 'common trading days', 0.038);
      
      expect(risk.portfolioVaR95?.meta.approximation).toContain('Current-weight historical approximation');
      // 1% daily return, zero variance. Volatility is 0, Sharpe should be null.
      expect(risk.portfolioSharpe).toBeNull();
      
      // VaR 95 should be negative (since it only goes up) -> returns 0
      expect(risk.portfolioVaR95?.value).toBe(0);
      expect(risk.portfolioVaR95?.unit).toBe('currency');
    });

    it('generatePortfolioAnalytics calculates Sharpe correctly for valid variance', () => {
      // Mix of 1% and -1% -> variance > 0
      const returns = new Array(60).fill(0).map((_, i) => (i % 2 === 0 ? 0.01 : -0.01));
      const risk = generatePortfolioAnalytics(returns, 10000, 60, 252, 'common trading days', 0.038);
      
      expect(risk.portfolioSharpe).not.toBeNull();
      expect(risk.portfolioSharpe?.meta.annualizationFactor).toBe(252);
    });
  });
});
