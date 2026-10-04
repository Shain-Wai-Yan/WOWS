'use client';

import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowLeftRight, Monitor } from 'lucide-react';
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
  primaryVenue?: CryptoVenue,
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
    const ranked = !isRestricted && hasBook && (q?.freshness === 'live' || q?.freshness === 'aging');
    const bps = hasBook ? spreadBps(bid, ask) : null;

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
    // Only current, complete books compete for BEST. A cached stale quote must
    // never outrank a live venue merely because its old price looks cheaper.
    if (a.ranked !== b.ranked) return a.ranked ? -1 : 1;

    const aHasQuotes = a.bid !== null || a.ask !== null;
    const bHasQuotes = b.bid !== null || b.ask !== null;

    // 1. Quoted venues always come before unquoted venues
    if (aHasQuotes !== bHasQuotes) return aHasQuotes ? -1 : 1;

    // 2. Both quoted: sort by best price
    if (a.ranked && b.ranked) {
      const pa = priceOf(a);
      const pb = priceOf(b);
      if (pa !== null && pb !== null && pa !== pb) {
        return side === 'buy' ? pa - pb : pb - pa;
      }
    }

    if (aHasQuotes && bHasQuotes) return a.name.localeCompare(b.name);

    // 3. For unquoted: prioritize primary venue, then connection status
    if (primaryVenue) {
      if (a.venue === primaryVenue) return -1;
      if (b.venue === primaryVenue) return 1;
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
  const disabled = unreachable || unlisted || geoBlocked;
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
        isPrimary
          ? 'bg-blue-500/10 dark:bg-blue-500/15 border-l-2 border-blue-500 hover:bg-blue-500/15 dark:hover:bg-blue-500/20'
          : row.isBest
          ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
          : !disabled
          ? 'bg-white dark:bg-transparent hover:bg-zinc-50 dark:hover:bg-surface-2/60'
          : 'bg-white/70 dark:bg-transparent opacity-50 cursor-not-allowed'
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
      {/* Venue logo & name & badges */}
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
        {isPrimary && (
          <span className="shrink-0 rounded-sm bg-blue-500/20 px-1 text-[8.5px] font-bold uppercase leading-[14px] tracking-wide text-blue-600 dark:text-blue-400">
            PRIMARY
          </span>
        )}
        {row.isBest && !isPrimary && (
          <span className="shrink-0 rounded-sm bg-emerald-500/20 px-1 text-[8.5px] font-semibold uppercase leading-[14px] tracking-wide text-emerald-600 dark:text-emerald-400">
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
  const [activeVenue, setActiveVenue] = useState<CryptoVenue>(primaryVenue);

  useEffect(() => {
    setActiveVenue(primaryVenue);
  }, [primaryVenue]);

  const handleSelectVenue = useCallback((venue: CryptoVenue) => {
    setActiveVenue(venue);
    onSelectPrimaryVenue?.(venue);
  }, [onSelectPrimaryVenue]);

  const snapshot = useVenueLadder(symbol, activeVenue);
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
        activeVenue,
      );
      setOrder(ladder.map((r) => r.venue));
    };
    resort();
    const timer = setInterval(resort, RESORT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [side, symbol, activeVenue]);

  const rows = useMemo(() => {
    const built = buildVenueLadderRows(
      snapshot.quotes,
      snapshot.availability,
      side,
      activeVenue,
    );
    if (order.length === 0) return built;
    const pos = new Map(order.map((v, i) => [v, i]));
    return [...built].sort(
      (a, b) =>
        (pos.get(a.venue) ?? Number.MAX_SAFE_INTEGER) -
        (pos.get(b.venue) ?? Number.MAX_SAFE_INTEGER),
    );
  }, [snapshot.quotes, snapshot.availability, side, activeVenue, order]);

  const liveQuotes = useMemo(
    () => rows.filter((r) => r.bid !== null || r.ask !== null),
    [rows],
  );

  return (
    <div
      className={`flex flex-col bg-white dark:bg-[var(--neu-bg)] text-text-primary select-none overflow-hidden h-full max-h-full min-h-0 text-xs ${className}`}
    >
      {/* ── Card Header with Venue Selector ── */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--neu-rim-dark)] bg-white dark:bg-gradient-to-b dark:from-[var(--neu-surface-raised)] dark:to-[var(--neu-surface)] shrink-0 gap-2 flex-nowrap">
        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
          <span className="font-semibold text-xs text-text-primary tracking-tight shrink-0 whitespace-nowrap">
            Venue Ladder
          </span>
          {liveQuotes.length > 0 && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-mono font-semibold whitespace-nowrap shrink-0 bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 leading-none">
              <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="whitespace-nowrap">{liveQuotes.length} live</span>
            </span>
          )}
        </div>

        {/* Dropdown Venue Picker */}
        <div className="flex items-center gap-1.5 shrink-0">
          <label htmlFor="venue-ladder-picker" className="text-[10px] text-text-muted hidden xs:inline shrink-0 font-medium">
            Venue:
          </label>
          <select
            id="venue-ladder-picker"
            value={activeVenue}
            onChange={(e) => handleSelectVenue(e.target.value as CryptoVenue)}
            className="neu-btn text-text-primary text-[10.5px] font-semibold py-1 px-2 rounded-lg border border-[var(--neu-rim-dark)] focus:outline-none cursor-pointer transition-all max-w-[140px] truncate"
            aria-label="Select primary trading venue"
          >
            {SUPPORTED_CRYPTO_VENUES.map((v) => {
              const q = snapshot.quotes[v];
              const hasQuotes = q?.bid != null || q?.ask != null;
              const def = CRYPTO_VENUES[v];
              return (
                <option key={v} value={v} className="bg-[var(--neu-surface)] text-text-primary">
                  {def.name} {hasQuotes ? '● (Live Quotes)' : ''}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* ── Quick Pick Venue Chips ── */}
      {liveQuotes.length > 0 && (
        <div className="flex items-center gap-1.5 px-3 py-1.5 bg-white dark:bg-[var(--neu-surface)] border-b border-[var(--neu-rim-dark)] overflow-x-auto scrollbar-none shrink-0">
          <span className="text-[9.5px] text-text-muted font-semibold shrink-0 uppercase tracking-wider">Quick:</span>
          {liveQuotes.map((r) => {
            const isActive = activeVenue === r.venue;
            const price = side === 'buy' ? (r.ask ?? r.bid) : (r.bid ?? r.ask);
            return (
              <button
                key={r.venue}
                type="button"
                onClick={() => handleSelectVenue(r.venue)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-mono transition-all shrink-0 cursor-pointer ${
                  isActive
                    ? '!bg-blue-500/15 !border-blue-500 !text-blue-600 dark:!text-blue-400 font-extrabold outline outline-2 outline-blue-500 dark:outline-blue-400 outline-offset-1 shadow-sm'
                    : 'neu-btn text-text-secondary hover:text-text-primary border border-[var(--neu-rim-dark)]'
                }`}
                title={`Switch primary venue to ${r.name}`}
              >
                <img
                  src={`/venues/${r.venue}.png`}
                  alt=""
                  className="w-3.5 h-3.5 object-contain rounded-full shrink-0"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
                <span className={`font-sans ${isActive ? '!text-blue-600 dark:!text-blue-400 font-bold' : 'text-text-primary font-medium'}`}>
                  {r.name}
                </span>
                {price !== null && (
                  <span
                    className={
                      isActive
                        ? 'text-emerald-400 font-bold'
                        : 'text-emerald-500 font-semibold'
                    }
                  >
                    ${formatBookPrice(price)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* ── Table Header / Side Toggle ── */}
      <div
        className={`py-2 border-b border-[var(--neu-rim-dark)] text-[10px] font-bold text-zinc-400 uppercase tracking-wider bg-white dark:bg-[var(--neu-surface-sunken)] shrink-0 ${LADDER_GRID}`}
      >
        <div className="flex min-w-0 items-center gap-1.5 pl-3">
          <span className="truncate">VENUE</span>
          <button
            type="button"
            onClick={() => setSide((s) => (s === 'buy' ? 'sell' : 'buy'))}
            className="neu-btn inline-flex size-5 items-center justify-center rounded-md text-accent-ink hover:text-gray-100 transition-all cursor-pointer"
            title={
              side === 'buy'
                ? 'Ranked by ask (cheapest buy first). Click to switch to sell.'
                : 'Ranked by bid (richest sell first). Click to switch to buy.'
            }
            aria-label="Switch buy/sell side"
          >
            <ArrowLeftRight className="size-3" />
          </button>
        </div>
        <div className="text-right">BID $</div>
        <div className="text-right">ASK $</div>
        <div className="text-right pr-3">BPS</div>
      </div>

      {/* ── Venue Rows ── */}
      <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--neu-rim-dark)]/30 bg-white dark:bg-transparent">
        {rows.map((row) => (
          <VenueLadderRow
            key={row.venue}
            row={row}
            isPrimary={activeVenue === row.venue}
            onSelect={handleSelectVenue}
          />
        ))}
      </div>

      {/* ── Footer ── */}
      <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--neu-rim-dark)] bg-white dark:bg-gradient-to-b dark:from-[var(--neu-surface)] dark:to-[var(--neu-surface-raised)] text-[10px] text-text-muted shrink-0">
        <span className="truncate">
          Primary: <strong className="text-accent-ink uppercase font-bold">{activeVenue}</strong>
        </span>
        <span className="text-zinc-500 font-medium">Click row or chip to switch</span>
      </div>
    </div>
  );
};

export default VenueLadder;
