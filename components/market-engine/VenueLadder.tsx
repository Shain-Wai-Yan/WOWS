'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowLeftRight, GripVertical, Monitor } from 'lucide-react';
import type { CryptoVenue, VenueAvailability } from '../../lib/market-engine/types';
import { CRYPTO_VENUES, SUPPORTED_CRYPTO_VENUES } from '../../lib/market-engine/types';
import { useVenueLadder } from '../../hooks/useVenueLadder';
import type { VenueQuote } from '../../lib/market-engine/venue-quote-store';

export type LadderSide = 'buy' | 'sell';

export interface VenueLadderProps {
  symbol: string;
  primaryVenue?: CryptoVenue;
  onSelectPrimaryVenue?: (venue: CryptoVenue) => void;
  className?: string;
}

export type TickDirection = 'up' | 'down' | null;

/**
 * Format book price cleanly:
 * - >= 1000: '84,497.68' (two decimals with thousand separators)
 * - >= 1: '1.2345'
 * - >= 0.01: '0.012345'
 * - < 0.01: 8 decimals
 */
export function formatBookPrice(price: number): string {
  if (price >= 1000) {
    return price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  if (price >= 1) return price.toFixed(4);
  if (price >= 0.01) return price.toFixed(6);
  return price.toFixed(8);
}

/**
 * Top-of-book spread in basis points: ((ask - bid) / mid) * 10,000
 */
export function spreadBps(bid: number | null, ask: number | null): number | null {
  if (bid === null || ask === null || bid <= 0 || ask <= 0 || ask < bid) return null;
  const mid = (ask + bid) / 2;
  if (mid <= 0) return null;
  return ((ask - bid) / mid) * 10_000;
}

/**
 * Flags price changes for a brief directional flash
 */
export function usePriceTick(price: number | null | undefined): TickDirection {
  const [direction, setDirection] = useState<TickDirection>(null);
  const prevRef = useRef<number | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (price == null) return;
    const prev = prevRef.current;
    prevRef.current = price;
    if (prev == null || price === prev) return;

    setDirection(price > prev ? 'up' : 'down');
    clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setDirection(null), 700);
  }, [price]);

  useEffect(() => () => clearTimeout(flashTimerRef.current), []);

  return direction;
}

/**
 * Directional tick caret with stable width
 */
export function TickArrow({ direction }: { direction: TickDirection }) {
  return (
    <span
      aria-hidden
      className="inline-flex w-3 shrink-0 items-center justify-center text-[10px] select-none font-bold"
    >
      {direction === 'up' && <span className="text-emerald-500">^</span>}
      {direction === 'down' && <span className="text-rose-500">˅</span>}
    </span>
  );
}

export interface LadderRow {
  venue: CryptoVenue;
  name: string;
  iconUrl: string;
  bid: number | null;
  ask: number | null;
  nativeQuote: string | null;
  spreadBps: number | null;
  availability: VenueAvailability;
  freshness: 'live' | 'aging' | 'stale';
  ranked: boolean;
  isBest: boolean;
}

const RESORT_INTERVAL_MS = 3000;

const LADDER_GRID =
  'grid grid-cols-[minmax(0,1.2fr)_4.2rem_4.2rem_2.6rem] items-center gap-1.5 px-3';

function buildVenueLadderRows(
  quotes: Record<CryptoVenue, VenueQuote | null>,
  availability: Record<CryptoVenue, VenueAvailability>,
  side: LadderSide,
): LadderRow[] {
  const rows: LadderRow[] = SUPPORTED_CRYPTO_VENUES.map((venue) => {
    const q = quotes[venue];
    const avail = availability[venue] ?? (q ? q.freshness : 'connecting');
    // All ranked and displayed prices share the USD numeraire. Raw native
    // prices (for example Bitvavo EUR) must never enter a cross-venue sort.
    const bid = q?.normalizedBid ?? null;
    const ask = q?.normalizedAsk ?? null;
    const isRestricted =
      avail === 'platform_restricted' ||
      avail === 'geo_blocked' ||
      avail === 'unsupported_pair';
    const hasBook = bid !== null && ask !== null && bid > 0 && ask > 0 && ask >= bid;
    const ranked =
      !isRestricted &&
      hasBook &&
      (q?.freshness === 'live' || q?.freshness === 'aging');
    const bps = ranked ? spreadBps(bid, ask) : null;

    return {
      venue,
      name: CRYPTO_VENUES[venue].name,
      iconUrl: `/venues/${venue}.png`,
      bid,
      ask,
      nativeQuote: q?.quote ?? null,
      spreadBps: bps,
      availability: avail,
      freshness: q?.freshness ?? 'stale',
      ranked,
      isBest: false,
    };
  });

  const priceOf = (r: LadderRow) => (side === 'buy' ? r.ask : r.bid);

  rows.sort((a, b) => {
    if (a.ranked !== b.ranked) return a.ranked ? -1 : 1;
    if (a.ranked && b.ranked) {
      const pa = priceOf(a);
      const pb = priceOf(b);
      if (pa !== null && pb !== null && pa !== pb) {
        return side === 'buy' ? pa - pb : pb - pa;
      }
      return a.name.localeCompare(b.name);
    }
    const availabilityRank = (av: VenueAvailability) => {
      switch (av) {
        case 'live':
          return 0;
        case 'aging':
          return 1;
        case 'connecting':
          return 2;
        case 'waiting_for_data':
          return 3;
        case 'stale':
          return 4;
        case 'unsupported_pair':
          return 5;
        case 'geo_blocked':
          return 6;
        case 'platform_restricted':
          return 7;
        default:
          return 8;
      }
    };
    const diff = availabilityRank(a.availability) - availabilityRank(b.availability);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });

  const rankedCount = rows.filter((r) => r.ranked).length;
  if (rankedCount > 1 && rows[0]?.ranked) {
    rows[0].isBest = true;
  }

  return rows;
}

interface VenueLadderRowProps {
  row: LadderRow;
  isPrimary: boolean;
  onSelect?: (venue: CryptoVenue) => void;
}

const VenueLadderRow = memo(function VenueLadderRow({
  row,
  isPrimary,
  onSelect,
}: VenueLadderRowProps) {
  const bidTick = usePriceTick(row.bid);
  const askTick = usePriceTick(row.ask);

  const unreachable = row.availability === 'platform_restricted';
  const unlisted = row.availability === 'unsupported_pair';
  const geoBlocked = row.availability === 'geo_blocked';
  const disabled = unreachable || unlisted;
  const quoted = row.bid !== null || row.ask !== null;

  const handleClick = useCallback(() => {
    if (disabled) return;
    onSelect?.(row.venue);
  }, [disabled, onSelect, row.venue]);

  return (
    <div
      onClick={handleClick}
      role="button"
      tabIndex={disabled ? -1 : 0}
      className={`w-full py-1.5 transition-colors cursor-pointer text-left font-mono text-[11px] tabular-nums select-none ${LADDER_GRID} ${
        row.isBest
          ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
          : isPrimary
          ? 'bg-primary/10 border-l-2 border-primary hover:bg-primary/15'
          : !disabled
          ? 'hover:bg-surface-2/60'
          : 'opacity-50 cursor-not-allowed'
      }`}
      title={
        unreachable
          ? `${row.name} requires a desktop relay environment`
          : unlisted
          ? `${row.name} does not list this pair`
          : geoBlocked
          ? `${row.name} is geo-restricted from this location`
          : row.nativeQuote && row.nativeQuote !== 'USD'
          ? `${row.name} ${row.nativeQuote} quote, normalized to USD. Click to make primary.`
          : `Click to make ${row.name} primary`
      }
    >
      {/* Venue logo & name & BEST badge */}
      <span className="flex min-w-0 items-center gap-1.5 pr-1">
        <Image
          src={row.iconUrl}
          alt={row.name}
          width={14}
          height={14}
          className={`size-3.5 shrink-0 rounded-full object-contain ${
            unreachable ? 'opacity-40 grayscale' : ''
          }`}
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
        />
        <span className="truncate font-sans text-[11.5px] font-medium text-text-primary">
          {row.name}
        </span>
        {row.isBest && (
          <span className="shrink-0 rounded-sm bg-emerald-500/20 px-1 text-[9px] font-semibold uppercase leading-[14px] tracking-wide text-emerald-600 dark:text-emerald-400">
            BEST
          </span>
        )}
      </span>

      {quoted ? (
        <>
          {/* BID */}
          <div className="flex items-center justify-end text-right font-mono text-[11px] tabular-nums text-emerald-600 dark:text-emerald-400">
            <TickArrow direction={bidTick} />
            <span className="truncate">
              {row.bid === null ? '—' : formatBookPrice(row.bid)}
            </span>
          </div>

          {/* ASK */}
          <div className="flex items-center justify-end text-right font-mono text-[11px] tabular-nums text-rose-600 dark:text-rose-400">
            <TickArrow direction={askTick} />
            <span className="truncate">
              {row.ask === null ? '—' : formatBookPrice(row.ask)}
            </span>
          </div>

          {/* BPS */}
          <div className="text-right font-mono text-[11px] tabular-nums text-text-muted">
            {row.spreadBps === null ? '—' : row.spreadBps.toFixed(1)}
          </div>
        </>
      ) : (
        <div className="col-span-3 text-right font-sans text-[11px] text-text-muted pr-1 truncate">
          {unreachable ? (
            <span className="inline-flex items-center gap-1">
              <Monitor className="size-2.5" />
              desktop only
            </span>
          ) : unlisted ? (
            'unsupported'
          ) : geoBlocked ? (
            <span className="text-amber-500">geo restricted</span>
          ) : row.availability === 'connecting' ? (
            <span className="text-zinc-500">connecting...</span>
          ) : (
            'no quotes yet'
          )}
        </div>
      )}
    </div>
  );
});

export const VenueLadder: React.FC<VenueLadderProps> = ({
  symbol,
  primaryVenue = 'okx',
  onSelectPrimaryVenue,
  className = '',
}) => {
  const snapshot = useVenueLadder(symbol, primaryVenue);
  const [side, setSide] = useState<LadderSide>('buy');

  const quotesRef = useRef(snapshot.quotes);
  const availabilityRef = useRef(snapshot.availability);
  useEffect(() => {
    quotesRef.current = snapshot.quotes;
    availabilityRef.current = snapshot.availability;
  });

  const [order, setOrder] = useState<Array<CryptoVenue>>([]);
  useEffect(() => {
    const resort = () => {
      const ladder = buildVenueLadderRows(
        quotesRef.current,
        availabilityRef.current,
        side,
      );
      setOrder(ladder.map((r) => r.venue));
    };
    resort();
    const timer = setInterval(resort, RESORT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [side, symbol]);

  const rows = useMemo(() => {
    const built = buildVenueLadderRows(
      snapshot.quotes,
      snapshot.availability,
      side,
    );
    if (order.length === 0) return built;
    const pos = new Map(order.map((v, i) => [v, i]));
    return [...built].sort(
      (a, b) =>
        (pos.get(a.venue) ?? Number.MAX_SAFE_INTEGER) -
        (pos.get(b.venue) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [snapshot.quotes, snapshot.availability, side, order]);

  return (
    <div
      className={`flex flex-col bg-surface-1 text-text-primary select-none overflow-hidden text-xs ${className}`}
    >
      {/* ── Card Header ── */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-hairline bg-surface-2/40 shrink-0">
        <span className="font-semibold text-xs text-text-primary tracking-tight">
          Venue Ladder
        </span>
        <GripVertical className="size-3.5 text-text-muted opacity-60" />
      </div>

      {/* ── Table Header / Side Toggle ── */}
      <div
        className={`py-1.5 border-b border-hairline text-[10px] font-bold text-text-secondary uppercase tracking-wider bg-surface-2/20 shrink-0 ${LADDER_GRID}`}
      >
        <div className="flex min-w-0 items-center gap-1">
          <span className="truncate">VE...</span>
          <button
            type="button"
            onClick={() => setSide((s) => (s === 'buy' ? 'sell' : 'buy'))}
            className="inline-flex size-4 items-center justify-center rounded hover:bg-surface-3 transition-colors text-primary"
            title={
              side === 'buy'
                ? 'Ranked by ask (cheapest buy first)'
                : 'Ranked by bid (richest sell first)'
            }
            aria-label="Switch buy/sell side"
          >
            <ArrowLeftRight className="size-2.5" />
          </button>
        </div>
        <div className="text-right">BID $</div>
        <div className="text-right">ASK $</div>
        <div className="text-right">BPS</div>
      </div>

      {/* ── Venue Rows ── */}
      <div className="flex-1 overflow-y-auto divide-y divide-hairline">
        {rows.map((row) => (
          <VenueLadderRow
            key={row.venue}
            row={row}
            isPrimary={primaryVenue === row.venue}
            onSelect={onSelectPrimaryVenue}
          />
        ))}
      </div>

      {/* ── Footer ── */}
      <div className="flex items-center justify-between px-3 py-1 border-t border-hairline bg-surface-2/30 text-[9px] text-text-muted shrink-0">
        <span className="truncate">
          Primary: <strong className="text-text-primary uppercase font-bold">{primaryVenue}</strong>
        </span>
        <span className="text-text-muted">Click venue to switch primary</span>
      </div>
    </div>
  );
};

export default VenueLadder;
