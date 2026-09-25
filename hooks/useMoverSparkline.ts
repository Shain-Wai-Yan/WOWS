'use client';

import { useEffect, useMemo, useState } from 'react';
import type { PulseVenue } from '@/lib/market-engine/crypto-market-pulse';

export type SparklineWindow = '1h' | '24h' | '7d';
export type SparklineState = 'idle' | 'loading' | 'ready' | 'unavailable';

const SETTLE_MS = 200;
const CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_ENTRIES = 300;
const MAX_IN_FLIGHT = 4;

interface CacheEntry {
  points: number[];
  expiresAt: number;
}

const valueCache = new Map<string, CacheEntry>();
const requestCache = new Map<string, Promise<number[]>>();
const queue: Array<() => void> = [];
let inFlight = 0;

function schedule<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      inFlight++;
      void task().then(resolve, reject).finally(() => {
        inFlight--;
        queue.shift()?.();
      });
    };
    if (inFlight < MAX_IN_FLIGHT) run();
    else queue.push(run);
  });
}

function venueId(venue: PulseVenue): string {
  return venue.toLowerCase();
}

function cacheKey(venue: PulseVenue, base: string, quote: string, windowName: SparklineWindow): string {
  return `${venueId(venue)}:${base.toUpperCase()}:${quote.toUpperCase()}:${windowName}`;
}

function readCache(key: string): number[] | null {
  const entry = valueCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    valueCache.delete(key);
    return null;
  }
  valueCache.delete(key);
  valueCache.set(key, entry);
  return entry.points;
}

async function loadSparkline(
  key: string,
  venue: PulseVenue,
  base: string,
  quote: string,
  windowName: SparklineWindow,
): Promise<number[]> {
  const cached = readCache(key);
  if (cached) return cached;
  const existing = requestCache.get(key);
  if (existing) return existing;

  const request = schedule(async () => {
    const params = new URLSearchParams({
      venue: venueId(venue),
      base: base.toUpperCase(),
      quote: quote.toUpperCase(),
      window: windowName,
    });
    const response = await fetch(`/api/crypto/sparkline?${params}`, {
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    const raw = typeof payload === 'object' && payload !== null
      ? (payload as { points?: unknown }).points
      : null;
    if (!Array.isArray(raw)) return [];
    return raw.filter((point): point is number => Number.isFinite(point) && point > 0);
  }).then((points) => {
    if (points.length >= 2) {
      valueCache.set(key, { points, expiresAt: Date.now() + CACHE_TTL_MS });
      while (valueCache.size > MAX_CACHE_ENTRIES) {
        const oldest = valueCache.keys().next().value;
        if (oldest === undefined) break;
        valueCache.delete(oldest);
      }
    }
    return points;
  }).finally(() => {
    requestCache.delete(key);
  });

  requestCache.set(key, request);
  return request;
}

export function useMoverSparkline(
  venue: PulseVenue | undefined,
  base: string,
  quote: string,
  windowName: SparklineWindow,
  visible: boolean,
): { points: number[]; state: SparklineState } {
  const key = useMemo(
    () => venue ? cacheKey(venue, base, quote, windowName) : '',
    [venue, base, quote, windowName],
  );
  const cached = key ? readCache(key) : null;
  const [result, setResult] = useState<{ key: string; points: number[]; state: SparklineState }>(() => ({
    key,
    points: cached ?? [],
    state: cached ? 'ready' : 'idle',
  }));

  useEffect(() => {
    if (!key || !venue) {
      setResult({ key, points: [], state: 'unavailable' });
      return;
    }
    const hit = readCache(key);
    if (hit) {
      setResult({ key, points: hit, state: 'ready' });
      return;
    }
    if (!visible) {
      setResult({ key, points: [], state: 'idle' });
      return;
    }

    let active = true;
    setResult({ key, points: [], state: 'loading' });
    const timer = setTimeout(() => {
      void loadSparkline(key, venue, base, quote, windowName).then((points) => {
        if (!active) return;
        setResult({
          key,
          points,
          state: points.length >= 2 ? 'ready' : 'unavailable',
        });
      });
    }, SETTLE_MS);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, venue, base, quote, windowName, visible]);

  if (result.key !== key) return { points: [], state: visible ? 'loading' : 'idle' };
  return { points: result.points, state: result.state };
}
