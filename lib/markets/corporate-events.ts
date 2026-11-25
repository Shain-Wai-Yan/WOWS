import type { CorporateEvent, CorporateEventsResponse } from '../corporate-events.ts';

const FINNHUB_BASE_URL = 'https://finnhub.io/api/v1';

interface FinnhubEarnings {
  date?: string;
  hour?: string;
  year?: number;
  quarter?: number;
  epsEstimate?: number;
  epsActual?: number;
}

export async function getCorporateEvents(symbol: string, from: string, to: string): Promise<CorporateEventsResponse> {
  const fetchedAt = new Date().toISOString();
  const token = process.env.FINNHUB_API_KEY;
  if (!token) return { available: false, events: [], fetchedAt };
  const clean = symbol.trim().toUpperCase().replace(/^[A-Z]+:/, '');
  if (!/^[A-Z0-9.-]{1,20}$/.test(clean)) return { available: false, events: [], fetchedAt };
  try {
    const url = `${FINNHUB_BASE_URL}/calendar/earnings?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&symbol=${encodeURIComponent(clean)}`;
    const response = await fetch(url, {
      headers: { 'X-Finnhub-Token': token },
      cache: 'force-cache',
      next: { revalidate: 21_600 },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return { available: false, events: [], fetchedAt };
    const payload: { earningsCalendar?: FinnhubEarnings[] } = await response.json();
    const events: CorporateEvent[] = (payload.earningsCalendar ?? []).flatMap((item) => {
      if (!item?.date) return [];
      const time = Math.floor(new Date(`${item.date}T12:00:00Z`).getTime() / 1000);
      if (!Number.isFinite(time)) return [];
      const hour = String(item.hour ?? '').toLowerCase();
      const timing = hour === 'bmo' ? 'before-market' : hour === 'amc' ? 'after-market' : hour === 'dmh' ? 'during-market' : 'unknown';
      return [{
        id: `earnings:${clean}:${item.date}`, symbol: clean, type: 'earnings' as const,
        date: item.date, time, timing, confirmed: item.year != null && item.quarter != null,
        estimate: typeof item.epsEstimate === 'number' && Number.isFinite(item.epsEstimate) ? item.epsEstimate : undefined,
        actual: typeof item.epsActual === 'number' && Number.isFinite(item.epsActual) ? item.epsActual : undefined,
        source: 'Finnhub' as const, fetchedAt,
      }];
    });
    return { available: true, events, fetchedAt };
  } catch {
    return { available: false, events: [], fetchedAt };
  }
}
