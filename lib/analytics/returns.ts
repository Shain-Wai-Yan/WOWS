import { OHLCV } from './types';

export interface ReturnSeries {
  timestamps: number[];
  returns: number[];
}

export function calculateDailyReturns(bars: OHLCV[]): ReturnSeries {
  if (bars.length < 2) return { timestamps: [], returns: [] };
  
  const timestamps: number[] = [];
  const returns: number[] = [];

  for (let i = 1; i < bars.length; i++) {
    const prev = bars[i - 1];
    const curr = bars[i];
    
    // We compute the return from prev close to curr close
    const r = (curr.close - prev.close) / prev.close;
    timestamps.push(curr.time);
    returns.push(r);
  }

  return { timestamps, returns };
}

export function joinReturns(asset: ReturnSeries, benchmark: ReturnSeries): { assetReturns: number[], benchmarkReturns: number[], timestamps: number[] } {
  // Join by intersection of timestamps
  let i = 0;
  let j = 0;
  
  const assetReturns: number[] = [];
  const benchmarkReturns: number[] = [];
  const timestamps: number[] = [];

  while (i < asset.timestamps.length && j < benchmark.timestamps.length) {
    const tA = asset.timestamps[i];
    const tB = benchmark.timestamps[j];

    if (tA === tB) {
      timestamps.push(tA);
      assetReturns.push(asset.returns[i]);
      benchmarkReturns.push(benchmark.returns[j]);
      i++;
      j++;
    } else if (tA < tB) {
      i++;
    } else {
      j++;
    }
  }

  return { assetReturns, benchmarkReturns, timestamps };
}
