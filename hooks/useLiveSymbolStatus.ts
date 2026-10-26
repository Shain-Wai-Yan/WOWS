'use client';

import { useEffect, useState } from 'react';
import { liveTicks } from '@/lib/live-ticks';
import { routeSymbol, detectCryptoVenueAndSymbol, type LiveFeed } from '@/lib/stream/symbols';
import { getMarketStatus } from '@/lib/exchange-metadata';
import { exchangeCodeFor } from '@/lib/seo/symbol-format';

/**
 * What the badge above a chart should actually say about *this* symbol.
 *
 * `useLiveStreamStatus` answers a different question — "is the shared
 * EventSource carrying anything at all" — and that is one flag for the whole
 * page. On the multi-chart grid, which mixes equities and crypto, a single
 * accepted crypto pair kept it true forever, so an AAPL pane frozen since
 * Friday's close still read "Live" with a tooltip promising real-time prices.
 *
 * The missing piece is that Finnhub's feed relays *executed trades*. Outside
 * an exchange's session there are none, so a stock chart being still is the
 * correct behaviour of a working feed, not a fault — but "Delayed" describes
 * it just as badly as "Live" does, since nothing is going to arrive however
 * long you wait. Hence a third state.
 *
 * Crypto is unaffected in both directions: Binance runs 24/7, so its exchange
 * session is `24x7` and `closed` is never reached.
 */
export type LiveSymbolStatus =
  /** Ticks are arriving, or can at any moment: accepted, and the venue is open. */
  | 'live'
  /** The venue is shut. Nothing will arrive until it reopens, and that is fine. */
  | 'closed'
  /** No live feed for this symbol, no slot for it, or the worker is unreachable. */
  | 'delayed';

export interface LiveSymbolState {
  status: LiveSymbolStatus;
  label: string;
  /** Long-form text for the `title` attribute. */
  detail: string;
}

/**
 * How often the open/closed verdict is re-checked while a chart sits open.
 *
 * `getMarketStatus` is a pure function of wall-clock time — nothing pushes a
 * change when a session boundary passes. Without this, a chart left open
 * from Saturday into Monday's open would keep reading "Market closed" until
 * some unrelated prop change happened to re-render it. Half a minute is
 * frequent enough that the badge flips close to the actual bell without
 * running a timer on every mounted pane for no real benefit.
 */
const RECHECK_MS = 30_000;

/**
 * Which calendar governs a symbol: crypto's (none) or a specific venue's.
 *
 * Resolved as an explicit asset class rather than by asking
 * `exchangeCodeFor` and hoping. That function reads the venue out of a
 * symbol's suffix, and a bare `BTCUSD` has none, so it returns its documented
 * NASDAQ fallback — and an earlier version of this hook took that answer at
 * face value and had Bitcoin observing Wall Street's trading hours, reporting
 * "Market closed" on a pair that trades every hour of every day. Naming the
 * asset class first makes that class of mistake unrepresentable instead of
 * merely avoided by getting the order right.
 */
type MarketCalendar =
  | { kind: 'always-open' }
  | { kind: 'exchange'; code: string };

function calendarFor(chartSymbol: string, feed: LiveFeed): MarketCalendar {
  // The routing layer already decided this is crypto; that verdict is the
  // authority on the asset class, not the symbol text read a second time.
  if (feed === 'binance') return { kind: 'always-open' };
  return { kind: 'exchange', code: exchangeCodeFor(chartSymbol) };
}

/**
 * Whether the venue that actually trades this symbol is open right now.
 *
 * Equities go through their OWN exchange rather than assuming New York: the
 * directory spans 14 venues, and Tokyo (0900-1130, 1230-1530 JST), Hong Kong
 * (0930-1200, 1300-1600 HKT) and London (0800-1630 GMT) share neither hours
 * nor, in Tokyo's case, any overlap with 0930-1600 in New York.
 * `getMarketStatus` converts the current instant into the exchange's local
 * time and compares local minutes to local minutes, so daylight saving and
 * the date line never become this file's problem.
 *
 * Asked for symbols with NO live feed too, deliberately. Those sit
 * permanently on the 60s poll, and while their exchange trades "Delayed" is
 * the honest word for it — but once it shuts, the poll is re-fetching an
 * unchanging closing price, and "Market closed" explains a still chart far
 * better than "Delayed" does.
 */
function marketIsOpen(chartSymbol: string, feed: LiveFeed): boolean | null {
  const calendar = calendarFor(chartSymbol, feed);
  if (calendar.kind === 'always-open') return true;
  const status = getMarketStatus(calendar.code);
  return status ? status.isOpen : null;
}

export function useLiveSymbolStatus(chartSymbol: string, chartStreamLive?: boolean): LiveSymbolState {
  // Always 'delayed' on the server and for the first client render. Subscribing
  // during render would not hydrate consistently, and a badge that flips from
  // "Live" to something else on hydration is worse than one that arrives a tick
  // late — same reasoning as useLiveStreamStatus.
  const [accepted, setAccepted] = useState(false);
  // Bumped on a timer purely to force the market-status re-check below; the
  // value itself is never read.
  const [, setClockTick] = useState(0);

  const route = routeSymbol(chartSymbol);
  const upstream = route.upstream;

  useEffect(() => {
    if (!upstream) {
      setAccepted(false);
      return;
    }
    const read = () => setAccepted(liveTicks.isSymbolAccepted(upstream));
    read();
    return liveTicks.onAcceptedChange(read);
  }, [upstream]);

  useEffect(() => {
    const id = setInterval(() => setClockTick((n) => n + 1), RECHECK_MS);
    return () => clearInterval(id);
  }, []);

  // Browser crypto streams bypass the worker. Only the active chart's own
  // subscription can establish that it is receiving live exchange data.
  const crypto = detectCryptoVenueAndSymbol(chartSymbol);
  if (crypto.isCrypto && crypto.supportsDirectMarketData && chartStreamLive !== undefined) {
    return chartStreamLive
      ? { status: 'live', label: 'Live', detail: 'Receiving live data from the chart’s exchange. Volume reconciles with exchange OHLCV.' }
      : { status: 'delayed', label: 'Delayed', detail: 'Waiting for live exchange data. Historical candles refresh every 60 seconds.' };
  }

  // The venue comes first, ahead of both "no feed" and "no slot", because it
  // is the one answer that explains a motionless chart no matter which of
  // those is also true. A Tokyo listing at 3am JST has no live feed AND a
  // shut exchange; saying "Delayed" invites the reader to wait for an update
  // that cannot arrive for hours, while "Market closed" is complete on its own.
  if (marketIsOpen(chartSymbol, route.feed) === false) {
    return {
      status: 'closed',
      label: 'Market closed',
      detail:
        'The exchange is closed, so there are no trades to stream. ' +
        'The last price shown is the most recent close.',
    };
  }

  if (route.feed === 'none') {
    return {
      status: 'delayed',
      label: 'Delayed',
      detail:
        'Its exchange is open, but no live feed covers this listing — ' +
        'prices refresh every 60 seconds.',
    };
  }

  if (!accepted) {
    return {
      status: 'delayed',
      label: 'Delayed',
      detail: 'Live stream unavailable for this symbol. Prices refresh every 60 seconds.',
    };
  }

  return {
    status: 'live',
    label: 'Live',
    detail:
      'Real-time price from a single venue. ' +
      'Volume and OHLC reconcile to consolidated data every 60s.',
  };
}

export default useLiveSymbolStatus;
