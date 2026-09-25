'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { liveTicks } from '@/lib/live-ticks';
import { marketDataHub } from '@/lib/market-engine/market-data-hub';
import { isCryptoTicker } from '@/lib/markets/instrument-classification';
import { isCryptoAsset, parseCryptoSymbol } from '@/lib/instruments/crypto-symbol';
import { CRYPTO_CATEGORY_TAGS } from '@/lib/market-engine/crypto-screener';
import { derivePreviousClose, applyLiveTick, flashDirection, type FlashDirection } from '@/lib/watchlist/live-price';

export interface LiveRowState {
  currentPrice: number;
  changePercent: number;
  /** Cleared 600ms after the tick that set it — see the flush loop below. */
  flash: FlashDirection;
}

/** How long a directional flash stays visible after a price moves. */
const FLASH_MS = 600;

/**
 * Live overrides for a set of watchlist rows, keyed by symbol.
 *
 * Ticks are buffered in a ref and only committed to React state once per
 * `requestAnimationFrame`, not once per tick — the standard pattern for
 * high-frequency updates (buffer outside React state, flush on the browser's
 * own paint cadence). A watchlist with many symbols ticking at once stays
 * pinned to 60fps instead of re-rendering once per incoming tick; two ticks
 * for the same symbol inside one frame simply collapse to the second, exactly
 * as the worker's own per-flush coalescing already does upstream.
 *
 * A row without both `currentPrice` and `changePercent` in its initial
 * snapshot never receives live updates — there is no previous-close anchor to
 * fold a bare tick price against (see `lib/watchlist/live-price.ts`), and it
 * keeps showing whatever it loaded with, same as before this hook existed.
 */
export function useLiveWatchlistPrices(
  rows: { symbol: string; currentPrice?: number; changePercent?: number }[],
): Record<string, LiveRowState> {
  const [live, setLive] = useState<Record<string, LiveRowState>>({});

  const anchors = useRef<Map<string, number>>(new Map());
  const lastPrice = useRef<Map<string, number>>(new Map());
  const pending = useRef<Map<string, number>>(new Map());
  const frame = useRef<number | null>(null);
  const flashTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // A signature of every row's own baseline, not just which symbols are
  // present. Recomputing this is how the hook notices a fresh server snapshot
  // (e.g. after router.refresh()) rather than only a changed watchlist.
  const snapshotKey = useMemo(
    () => rows.map((r) => `${r.symbol}:${r.currentPrice ?? ''}:${r.changePercent ?? ''}`).join('|'),
    [rows],
  );
  const symbolsKey = useMemo(() => rows.map((r) => r.symbol).join(','), [rows]);

  // Anchors follow the snapshot, not just the symbol set: a symbol staying on
  // the list across a refresh still needs its anchor re-derived from the
  // fresh (currentPrice, changePercent) pair, or later ticks would fold
  // against a previous-close the new snapshot no longer agrees with.
  useEffect(() => {
    const seen = new Set<string>();
    for (const row of rows) {
      seen.add(row.symbol);
      const prev = derivePreviousClose(row);
      if (prev !== null) {
        anchors.current.set(row.symbol, prev);
        lastPrice.current.set(row.symbol, row.currentPrice!);
      } else {
        anchors.current.delete(row.symbol);
        lastPrice.current.delete(row.symbol);
      }
    }
    for (const symbol of anchors.current.keys()) {
      if (!seen.has(symbol)) { anchors.current.delete(symbol); lastPrice.current.delete(symbol); }
    }

    // The fresh snapshot is authoritative — any live-folded state computed
    // against the *previous* snapshot must stop being shown the moment a
    // newer one has arrived, exactly like a chart's own poll overwrites
    // whatever the live ticks did since its last cycle. Later ticks fold on
    // top of the new baseline via the anchors just set above.
    setLive({});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the signature, not `rows` itself
  }, [snapshotKey]);

  useEffect(() => {
    const flushFrame = () => {
      frame.current = null;
      if (pending.current.size === 0) return;

      setLive((current) => {
        const next = { ...current };
        for (const [symbol, price] of pending.current) {
          const anchor = anchors.current.get(symbol);
          if (anchor === undefined) continue; // no baseline for this symbol — nothing to fold against

          const state = applyLiveTick(anchor, price);
          const previous = lastPrice.current.get(symbol) ?? price;
          const direction = flashDirection(previous, price);
          lastPrice.current.set(symbol, price);
          next[symbol] = { ...state, flash: direction };

          if (direction) {
            const existing = flashTimers.current.get(symbol);
            if (existing) clearTimeout(existing);
            flashTimers.current.set(symbol, setTimeout(() => {
              flashTimers.current.delete(symbol);
              setLive((c) => (c[symbol] ? { ...c, [symbol]: { ...c[symbol], flash: null } } : c));
            }, FLASH_MS));
          }
        }
        return next;
      });
      pending.current.clear();
    };

    const symbols = symbolsKey ? symbolsKey.split(',') : [];
    const releases = symbols.map((symbol) => {
      const isCrypto =
        isCryptoAsset(symbol) ||
        isCryptoTicker(symbol) ||
        parseCryptoSymbol(symbol) !== null ||
        symbol.endsWith('USDT') ||
        symbol.endsWith('USD') ||
        symbol in CRYPTO_CATEGORY_TAGS;

      if (isCrypto) {
        let pair = symbol;
        const parsed = parseCryptoSymbol(symbol);
        if (parsed) {
          pair = `${parsed.base}-${parsed.quote}`;
        } else if (isCryptoAsset(symbol)) {
          pair = `${symbol.toUpperCase()}-USDT`;
        } else if (!symbol.includes('-') && !symbol.includes('/')) {
          if (symbol.endsWith('USDT')) {
            pair = `${symbol.slice(0, -4)}-USDT`;
          } else if (symbol.endsWith('USD')) {
            pair = `${symbol.slice(0, -3)}-USDT`;
          } else {
            pair = `${symbol}-USDT`;
          }
        }
        return marketDataHub.subscribeTicker('okx', pair, (ticker) => {
          if (typeof ticker.last === 'number' && ticker.last > 0) {
            pending.current.set(symbol, ticker.last);
            if (frame.current === null) frame.current = requestAnimationFrame(flushFrame);
          }
        });
      }

      return liveTicks.subscribe(symbol, (tick) => {
        pending.current.set(symbol, tick.price);
        if (frame.current === null) frame.current = requestAnimationFrame(flushFrame);
      });
    });

    // Captured once, up front: both refs hold the same Map instance for the
    // component's whole lifetime (only ever mutated, never reassigned), so
    // this is not a staleness fix, only what satisfies the lint rule without
    // implying a bug that isn't there.
    const timers = flashTimers.current;
    const buffered = pending.current;

    return () => {
      for (const release of releases) release();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      buffered.clear();
    };
  }, [symbolsKey]);

  return live;
}

export default useLiveWatchlistPrices;
