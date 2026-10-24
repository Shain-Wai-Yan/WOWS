export type CorporateEventType = 'earnings' | 'dividend' | 'split';

export interface CorporateEvent {
  id: string;
  symbol: string;
  type: CorporateEventType;
  date: string;
  time: number;
  timing: 'before-market' | 'after-market' | 'during-market' | 'unknown';
  confirmed: boolean;
  estimate?: number;
  actual?: number;
  source: 'Finnhub';
  fetchedAt: string;
}

export interface CorporateEventsResponse {
  available: boolean;
  events: CorporateEvent[];
  fetchedAt: string;
}

/** Finnhub's company calendar does not support futures tickers such as CL=F. */
export function supportsCorporateEvents(symbol: string): boolean {
  return !/=F$/i.test(symbol.trim());
}
