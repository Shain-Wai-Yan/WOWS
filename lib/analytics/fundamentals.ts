import { Fundamentals } from './types';

export interface FundamentalsProvider {
  getFundamentals(symbol: string): Promise<Fundamentals | null>;
}

export class DefaultFundamentalsProvider implements FundamentalsProvider {
  private cache = new Map<string, { data: Fundamentals | null; timestamp: number }>();

  async getFundamentals(symbol: string): Promise<Fundamentals | null> {
    const now = Date.now();
    const cached = this.cache.get(symbol);
    if (cached && now - cached.timestamp < 3600000) {
      return cached.data;
    }

    try {
      const res = await fetch(`/api/fundamentals?symbol=${encodeURIComponent(symbol)}&_t=${now}`);
      if (!res.ok) return null;
      const json = await res.json();
      const data = json.data || null;
      
      // If data is null (failed or unavailable), cache it for only 1 minute so we can retry sooner
      // If valid, cache for 1 hour
      if (data) {
        this.cache.set(symbol, { data, timestamp: now });
      } else {
        this.cache.set(symbol, { data: null, timestamp: now - 3540000 }); // Expires in 1 minute (3600000 - 60000)
      }
      return data;
    } catch {
      return null;
    }
  }
}

// Global cached provider instance
export const fundamentalsProvider: FundamentalsProvider = new DefaultFundamentalsProvider();
