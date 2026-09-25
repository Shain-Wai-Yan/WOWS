import { MarketPulseGlobal } from '../types';
import { DEFAULT_HEADERS, fetchJson, isRecord, finiteNumber, finitePositive } from '../state';

/**
 * Fear & Greed Index from Alternative.me
 */
export async function fetchFearAndGreed(): Promise<MarketPulseGlobal['fearAndGreed']> {
  let fearAndGreed: MarketPulseGlobal['fearAndGreed'] = {
    value: null,
    classification: null,
    updatedAt: null,
    source: 'Alternative.me',
  };
  try {
    const res = await fetchJson('https://api.alternative.me/fng/?limit=1', {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(5000),
    });
    if (isRecord(res) && Array.isArray(res.data) && res.data.length > 0) {
      const item = res.data[0];
      if (isRecord(item)) {
        const val = finiteNumber(item.value);
        const timestampSeconds = finitePositive(item.timestamp);
        if (val !== null && val >= 0 && val <= 100) {
          fearAndGreed = {
            value: val,
            classification: typeof item.value_classification === 'string'
              ? item.value_classification
              : val > 55 ? 'Greed' : val < 45 ? 'Fear' : 'Neutral',
            updatedAt: timestampSeconds === null ? null : timestampSeconds * 1000,
            source: 'Alternative.me',
          };
        }
      }
    }
  } catch {}
  return fearAndGreed;
}
