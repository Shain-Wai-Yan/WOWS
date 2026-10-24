"use client";

import { useEffect, useState } from "react";
import {
  supportsCorporateEvents,
  type CorporateEvent,
  type CorporateEventsResponse,
} from "@/lib/corporate-events";

const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 100;
const requests = new Map<string, { expiresAt: number; request: Promise<CorporateEventsResponse> }>();
const load = (symbol: string) => {
  const key = symbol.toUpperCase();
  if (!supportsCorporateEvents(key)) {
    return Promise.resolve({
      available: false,
      events: [],
      fetchedAt: new Date().toISOString(),
    });
  }
  const cached = requests.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    requests.delete(key);
    requests.set(key, cached);
    return cached.request;
  }
  if (cached) requests.delete(key);
  const request = fetch(`/api/corporate-events?symbol=${encodeURIComponent(key)}`)
    .then((response) => {
      if (!response.ok) throw new Error(`Corporate events failed (${response.status})`);
      return response.json() as Promise<CorporateEventsResponse>;
    })
    .then((result) => {
      if (!result.available) requests.delete(key);
      return result;
    })
    .catch((error) => { requests.delete(key); throw error; });
  requests.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, request });
  while (requests.size > CACHE_MAX_ENTRIES) {
    const oldest = requests.keys().next().value as string | undefined;
    if (!oldest) break;
    requests.delete(oldest);
  }
  return request;
};

export default function EarningsBadge({ symbol, className = '' }: { symbol: string; className?: string }) {
  const [event, setEvent] = useState<CorporateEvent | null>(null);
  useEffect(() => {
    let active = true;
    setEvent(null);
    load(symbol).then((result) => {
      if (!active || !result.available) return;
      const now = Date.now();
      const next = result.events.filter((item) => item.type === 'earnings' && item.time * 1000 >= now - 86_400_000).sort((a, b) => a.time - b.time)[0];
      if (next && next.time * 1000 <= now + 14 * 86_400_000) setEvent(next);
    }).catch(() => {});
    return () => { active = false; };
  }, [symbol]);
  if (!event) return null;
  const days = Math.max(0, Math.ceil((event.time * 1000 - Date.now()) / 86_400_000));
  const label = days === 0 ? 'Earnings today' : `Earnings in ${days}d`;
  return <span title={`${event.date} · ${event.timing.replaceAll('-', ' ')}${event.confirmed ? '' : ' · estimated'}`} className={`inline-flex rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300 ${className}`}>{label}</span>;
}
