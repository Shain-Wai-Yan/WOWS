'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { liveTicks } from '@/lib/live-ticks';
import { marketDataHub } from '@/lib/market-engine/market-data-hub';
import { isCryptoTicker } from '@/lib/markets/instrument-classification';
import { isCryptoAsset, parseCryptoSymbol } from '@/lib/instruments/crypto-symbol';
import { CRYPTO_CATEGORY_TAGS } from '@/lib/market-engine/crypto-screener';
import { derivePreviousClose, applyLiveTick, flashDirection, type FlashDirection } from '@/lib/watchlist/live-price';
import { isCryptoVenue, type CryptoVenue } from '@/lib/market-engine/types';
import { sameQuoteUnit } from '@/lib/paper-trading/currency';

export interface LiveRowState {
  currentPrice: number;
  changePercent: number;
  /** Cleared 600ms after the tick that set it — see the flush loop below. */
  flash: FlashDirection;
  venue?: CryptoVenue;
  asOf?: number;
  range?: { low: number; high: number };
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
  rows: { symbol: string; currentPrice?: number; changePercent?: number; quoteCurrency?: string }[],
): Record<string, LiveRowState> {
  const [live, setLive] = useState<Record<string, LiveRowState>>({});

  const anchors = useRef<Map<string, number>>(new Map());
  const lastPrice = useRef<Map<string, number>>(new Map());
  const pending = useRef<Map<string, { price: number; venue?: CryptoVenue; asOf?: number; range?: LiveRowState['range'] }>>(new Map());
  const currencies = useRef(new Map<string, string>());
  const frame = useRef<number | null>(null);
  const flashTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  // A signature of every row's own baseline, not just which symbols are
  // present. Recomputing this is how the hook notices a fresh server snapshot
  // (e.g. after router.refresh()) rather than only a changed watchlist.
  const snapshotKey = useMemo(
    () => rows.map((r) => `${r.symbol}:${r.currentPrice ?? ''}:${r.changePercent ?? ''}:${r.quoteCurrency ?? ''}`).join('|'),
    [rows],
  );
  const symbolsKey = useMemo(() => rows.map((r) => r.symbol).join(','), [rows]);

  // Anchors follow the snapshot, not just the symbol set: a symbol staying on
  // the list across a refresh still needs its anchor re-derived from the
  // fresh (currentPrice, changePercent) pair, or later ticks would fold
  // against a previous-close the new snapshot no longer agrees with.
  useEffect(() => {
    const seen = new Set<string>();
    pending.current.clear();
    currencies.current.clear();
    for (const row of rows) {
      seen.add(row.symbol);
      if (row.quoteCurrency) currencies.current.set(row.symbol, row.quoteCurrency);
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

      const updates: Record<string, LiveRowState> = {};
      for (const [symbol, { price, venue, asOf, range }] of pending.current) {
        const anchor = anchors.current.get(symbol);
        if (anchor === undefined) continue;

        const previous = lastPrice.current.get(symbol) ?? price;
        const direction = flashDirection(previous, price);
        lastPrice.current.set(symbol, price);
        updates[symbol] = { ...applyLiveTick(anchor, price), flash: direction, venue, asOf, range };

        const timer = flashTimers.current.get(symbol);
        if (timer !== undefined) clearTimeout(timer);
        flashTimers.current.delete(symbol);
        if (direction) {
          flashTimers.current.set(symbol, setTimeout(() => {
            flashTimers.current.delete(symbol);
            setLive((current) => current[symbol] ? { ...current, [symbol]: { ...current[symbol], flash: null } } : current);
          }, FLASH_MS));
        }
      }
      pending.current.clear();
      if (Object.keys(updates).length) setLive((current) => ({ ...current, ...updates }));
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
        const prefix = symbol.includes(':') ? symbol.split(':', 1)[0].toLowerCase() : '';
        const venue = isCryptoVenue(prefix) ? prefix : 'okx';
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
        return marketDataHub.subscribeTicker(venue, pair, (ticker) => {
          const currency = currencies.current.get(symbol);
          const pairCurrency = parseCryptoSymbol(ticker.symbol)?.quote;
          if (currency && (!pairCurrency || !sameQuoteUnit(currency, pairCurrency))) return;
          if (typeof ticker.last === 'number' && ticker.last > 0) {
            const range = ticker.low24h != null && ticker.high24h != null ? { low: ticker.low24h, high: ticker.high24h } : undefined;
            pending.current.set(symbol, { price: ticker.last, venue, asOf: ticker.timestamp, range });
            if (frame.current === null) frame.current = requestAnimationFrame(flushFrame);
          }
        });
      }

      return liveTicks.subscribe(symbol, (tick) => {
        pending.current.set(symbol, { price: tick.price, asOf: tick.timeMs });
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
      frame.current = null;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      buffered.clear();
    };
  }, [symbolsKey]);

  return live;
}

export default useLiveWatchlistPrices;
