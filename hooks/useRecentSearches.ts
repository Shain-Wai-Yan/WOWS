'use client';

import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'wows:recent-searches';
const MAX_ITEMS = 8;

export type RecentSearch = {
  /** Symbol used for navigation (may include an exchange suffix, e.g. UBI.PA). */
  symbol: string;
  /** Company / display name. */
  name: string;
  exchange?: string;
  /** The asset type (e.g. 'Crypto') for routing. */
  type?: string;
};

function read(): RecentSearch[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_ITEMS) : [];
  } catch {
    return [];
  }
}

/**
 * Tracks the user's most recently selected stocks in localStorage.
 * Newest first, deduped by symbol, capped at MAX_ITEMS.
 */
export function useRecentSearches() {
  const [recent, setRecent] = useState<RecentSearch[]>([]);

  // Hydrate from storage after mount to avoid SSR mismatch.
  useEffect(() => {
    setRecent(read());
  }, []);

  const add = useCallback((item: RecentSearch) => {
    if (!item?.symbol) return;
    setRecent((prev) => {
      const next = [
        item,
        ...prev.filter((r) => r.symbol.toUpperCase() !== item.symbol.toUpperCase()),
      ].slice(0, MAX_ITEMS);
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota / private-mode errors.
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setRecent([]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore.
    }
  }, []);

  return { recent, add, clear };
}
