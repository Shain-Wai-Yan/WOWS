/**
 * Exchange session and timezone metadata for the charting library.
 *
 * The library needs a `session` string and the `timezone` it is expressed in. The
 * two are a pair: "0930-1600" is meaningless without knowing it means 09:30 in New
 * York rather than UTC. Getting that pairing wrong misplaces intraday session
 * boundaries and makes the bar-close countdown wrong.
 *
 * Preference order, most trustworthy first:
 *   1. What the upstream quote API reports for the specific symbol —
 *      `sessionFromTradingPeriod` derives it from the real trading period.
 *   2. The per-exchange maps below, as a fallback.
 */

/**
 * Regular-hours session per exchange, in that exchange's own local time.
 *
 * A session is one or more `HHMM-HHMM` segments joined by commas. Most venues
 * trade continuously and need one; the Asian exchanges below break for lunch
 * and genuinely have two, which is not a rounding detail — Tokyo is shut from
 * 11:30 to 12:30 every trading day, and a single `0900-1530` span reports it
 * as open through the whole of it. Comma-separated segments are also exactly
 * what the charting library's `session` field accepts, so the same string
 * still feeds `app/api/tradingview/symbols/route.ts` unchanged.
 */
export const exchangeSessions: Record<string, string> = {
  'NASDAQ': '0930-1600', 'NYSE': '0930-1600', 'ARCA': '0930-1600', 'AMEX': '0930-1600',
  'BATS': '0930-1600', 'OTC': '0930-1600', 'BINANCE': '24x7', 'OKX': '24x7', 'COINBASE': '24x7',
  // Xetra's own continuous session is 0900-1730 CET. It previously shared
  // FWB's 0800-2200, which is the Frankfurt floor / Tradegate retail window —
  // a different venue with genuinely longer hours. The two only became
  // distinguishable on screen once `/stocks` started showing live session
  // state per exchange, where Xetra sat marked "open" in a row of European
  // venues that had all closed hours earlier.
  'EURONEXT': '0900-1730', 'XETRA': '0900-1730', 'FWB': '0800-2200', 'LSE': '0800-1630',
  'VIE': '0900-1730', 'TSX': '0930-1600', 'TSXV': '0930-1600',
  // Tokyo trades 0900-1130 and 1230-1530. The afternoon close moved from 1500
  // to 1530 on 2024-11-05, the exchange's first extension in seventy years —
  // so the previous '0900-1500' was wrong at both ends of the afternoon.
  'TSE': '0900-1130,1230-1530',
  // Hong Kong, Shanghai and Shenzhen all break for an hour at midday.
  'HKEX': '0930-1200,1300-1600',
  'SSE': '0930-1130,1300-1500', 'SZSE': '0930-1130,1300-1500',
  'SGX': '0900-1200,1300-1700', 'SET': '1000-1230,1430-1630',
  'BURSA': '0900-1230,1430-1700', 'IDX': '0900-1200,1330-1550',
  'BOVESPA': '1000-1755', 'BMV': '0830-1500', 'KRX': '0900-1530',
  'TWSE': '0900-1330', 'TASE': '0930-1702', 'STO': '0900-1730', 'OSL': '0900-1625',
  'NSE': '0915-1530', 'BSE': '0915-1530', 'ATHEN': '1000-1720',
  'SIX': '0900-1730', 'CPH': '0900-1700', 'HEL': '1000-1830',
  'ICE': '0915-1616', 'ASX': '1000-1600', 'JSE': '0900-1700', 'DEFAULT': '24x7',
};

/** The timezone each session above is expressed in. Keep the two maps in step. */
export const exchangeTimezones: Record<string, string> = {
  'NASDAQ': 'America/New_York', 'NYSE': 'America/New_York', 'ARCA': 'America/New_York',
  'AMEX': 'America/New_York', 'BATS': 'America/New_York', 'OTC': 'America/New_York',
  'BINANCE': 'Etc/UTC', 'OKX': 'Etc/UTC', 'COINBASE': 'Etc/UTC',
  'EURONEXT': 'Europe/Paris', 'XETRA': 'Europe/Berlin', 'FWB': 'Europe/Berlin',
  'LSE': 'Europe/London', 'VIE': 'Europe/Vienna', 'TSE': 'Asia/Tokyo',
  'TSX': 'America/Toronto', 'TSXV': 'America/Toronto', 'BOVESPA': 'America/Sao_Paulo',
  'BMV': 'America/Mexico_City', 'SGX': 'Asia/Singapore', 'SSE': 'Asia/Shanghai',
  'SZSE': 'Asia/Shanghai', 'HKEX': 'Asia/Hong_Kong', 'IDX': 'Asia/Jakarta',
  'KRX': 'Asia/Seoul', 'TWSE': 'Asia/Taipei', 'TASE': 'Asia/Jerusalem',
  'STO': 'Europe/Stockholm', 'OSL': 'Europe/Oslo', 'NSE': 'Asia/Kolkata',
  'BSE': 'Asia/Kolkata', 'ATHEN': 'Europe/Athens', 'BURSA': 'Asia/Kuala_Lumpur',
  'SET': 'Asia/Bangkok', 'SIX': 'Europe/Zurich', 'CPH': 'Europe/Copenhagen',
  'HEL': 'Europe/Helsinki', 'ICE': 'Atlantic/Reykjavik', 'ASX': 'Australia/Sydney',
  'JSE': 'Africa/Johannesburg', 'DEFAULT': 'Etc/UTC',
};

/** Yahoo suffixes used by the pricing layer, mapped to our session codes. */
const SYMBOL_SUFFIX_EXCHANGES: Record<string, string> = {
  L: 'LSE', PA: 'EURONEXT', AS: 'EURONEXT', BR: 'EURONEXT', LS: 'EURONEXT',
  MI: 'EURONEXT', OL: 'OSL', DE: 'XETRA', F: 'FWB', VI: 'VIE', HK: 'HKEX',
  T: 'TSE', TO: 'TSX', V: 'TSXV', SA: 'BOVESPA', MX: 'BMV', SI: 'SGX',
  SS: 'SSE', SZ: 'SZSE', JK: 'IDX', KS: 'KRX', TW: 'TWSE', TA: 'TASE',
  ST: 'STO', NS: 'NSE', BO: 'BSE', EL: 'ATHEN', KL: 'BURSA', BK: 'SET',
  SW: 'SIX', CO: 'CPH', HE: 'HEL', IC: 'ICE', AX: 'ASX', JO: 'JSE',
};

import { SYMBOL_DIRECTORY } from './seo/symbol-universe.ts';

const DIRECTORY_EXCHANGE_MAP: Record<string, string> = Object.fromEntries(
  SYMBOL_DIRECTORY.map((entry) => [entry.symbol.toUpperCase(), entry.exchange])
);

const ETF_EXCHANGE_MAP: Record<string, string> = {
  QQQ: 'NASDAQ',
  GLD: 'ARCA',
  SPY: 'ARCA',
  IWM: 'ARCA',
  DIA: 'NYSE',
  SLV: 'ARCA',
  TLT: 'NASDAQ',
  IEF: 'NASDAQ',
  XLE: 'ARCA',
  XLF: 'ARCA',
  XLK: 'ARCA',
  XLY: 'ARCA',
  USO: 'ARCA',
  BNO: 'ARCA',
  UNG: 'ARCA',
  CPER: 'ARCA',
  CORN: 'ARCA',
  WEAT: 'ARCA',
  SOYB: 'ARCA',
  AIQ: 'NASDAQ',
};

/** Infer a session code from a Yahoo-style symbol when quote metadata is absent. */
export function exchangeForSymbol(symbol: string | undefined, assetType: string = 'stock'): string {
  if (assetType === 'crypto') return 'BINANCE';
  return knownExchangeForSymbol(symbol) ?? 'NYSE';
}

/** Resolve recognized listing symbols without assigning a default exchange. */
export function knownExchangeForSymbol(symbol: string | undefined): string | undefined {
  const clean = String(symbol ?? '').trim().toUpperCase();
  const match = clean.match(/\.([A-Z]+)$/);
  if (match?.[1]) return SYMBOL_SUFFIX_EXCHANGES[match[1]];
  return ETF_EXCHANGE_MAP[clean] ?? DIRECTORY_EXCHANGE_MAP[clean];
}

/**
 * Upstream exchange names are human-readable and inconsistent — Yahoo yields
 * "NASDAQ NMS - GLOBAL MARKET", "NasdaqGS", "Tokyo", "HKSE"; Finnhub has its own
 * set. The maps above are keyed on canonical codes, so without this every lookup
 * falls through to DEFAULT and every stock is reported as a 24x7 symbol.
 *
 * Ordered most-specific-first: the first match wins.
 */
const exchangeAliases: [RegExp, string][] = [
  [/NASDAQ|NMS|NGM|NCM|NASD/i, 'NASDAQ'],
  [/NYSE\s*ARCA|ARCA/i, 'ARCA'],
  [/NYSE\s*(MKT|AMERICAN)|AMEX/i, 'AMEX'],
  [/NYSE|NEW YORK/i, 'NYSE'],
  [/BATS|CBOE/i, 'BATS'],
  [/OTC|PINK/i, 'OTC'],
  // TradingView's own widget-symbol prefix for Xetra is "XETR", not "XETRA" —
  // see `lib/seo/symbol-format.ts`, which has to emit "XETR" because that's
  // the string the embedded widgets require. Recognising it here is what lets
  // a German-stock page look up real session hours instead of falling through
  // to the 24x7 default.
  [/XETRA|\bXETR\b/i, 'XETRA'],
  [/FRANKFURT|BOERSE/i, 'FWB'],
  [/LONDON|\bLSE\b/i, 'LSE'],
  // Borsa Italiana ("MIL" is TradingView's prefix) keeps 0900-1730 CET, the
  // same session and the same UTC offset as the Euronext venues, so it maps
  // here rather than earning a near-duplicate row of its own.
  [/PARIS|AMSTERDAM|BRUSSELS|LISBON|MILAN|\bMIL\b|EURONEXT/i, 'EURONEXT'],
  [/SWISS|\bSIX\b|ZURICH/i, 'SIX'],
  [/VIENNA/i, 'VIE'],
  [/STOCKHOLM/i, 'STO'],
  [/COPENHAGEN/i, 'CPH'],
  [/HELSINKI/i, 'HEL'],
  [/OSLO/i, 'OSL'],
  [/ATHENS/i, 'ATHEN'],
  [/TORONTO|\bTSX\b/i, 'TSX'],
  [/VENTURE|TSXV/i, 'TSXV'],
  [/SAO PAULO|SAO PAOLO|BOVESPA|\bB3\b/i, 'BOVESPA'],
  [/MEXICO/i, 'BMV'],
  [/TOKYO/i, 'TSE'],
  [/HONG KONG|HKEX|HKSE/i, 'HKEX'],
  [/SHANGHAI/i, 'SSE'],
  [/SHENZHEN/i, 'SZSE'],
  [/KOREA|\bKSE\b|KOSDAQ/i, 'KRX'],
  [/TAIWAN/i, 'TWSE'],
  [/SINGAPORE|\bSGX\b/i, 'SGX'],
  [/JAKARTA|INDONESIA/i, 'IDX'],
  [/KUALA LUMPUR|KLSE|BURSA/i, 'BURSA'],
  [/THAIL|BANGKOK/i, 'SET'],
  [/NATIONAL STOCK EXCHANGE|\bNSE\b/i, 'NSE'],
  [/BOMBAY|\bBSE\b/i, 'BSE'],
  [/TEL AVIV|TASE/i, 'TASE'],
  [/JOHANNESBURG|\bJSE\b/i, 'JSE'],
  [/AUSTRALIAN|\bASX\b|SYDNEY/i, 'ASX'],
  [/BINANCE/i, 'BINANCE'],
  [/OKX/i, 'OKX'],
  [/COINBASE|\bCCC\b|CRYPTO/i, 'COINBASE'],
];

/** Maps an upstream exchange name onto a canonical code, or 'DEFAULT' if unknown. */
export function normalizeExchange(raw: string | undefined | null): string {
  if (!raw) return 'DEFAULT';
  const trimmed = raw.trim();
  if (exchangeSessions[trimmed.toUpperCase()]) return trimmed.toUpperCase();
  for (const [pattern, code] of exchangeAliases) {
    if (pattern.test(trimmed)) return code;
  }
  return 'DEFAULT';
}

/**
 * Renders a trading period as a charting-library session string ("0800-1630"), in
 * the exchange's own timezone.
 *
 * This is the symbol's actual session for the day rather than the per-exchange
 * approximation, so it stays correct through half-days and daylight-saving shifts.
 *
 * @param period Epoch-second start/end, as reported by the quote API.
 * @param timeZone IANA zone the session should be expressed in.
 * @returns The session string, or null when the input can't produce a usable one.
 */
export interface MarketStatus {
  isOpen: boolean;
  /** "Market open" / "Market closed" — the badge label. */
  label: string;
  /** "Closes in 2h 14m" / "Opens in 14h 6m" / "Opens Monday" — the detail line. */
  detail: string;
  /** Start time of the current active session in UTC when open */
  sessionOpenTime?: Date;
}

/** Minutes since local midnight, from an "HHMM" session token. */
function minutesFromToken(token: string): number {
  return Number(token.slice(0, 2)) * 60 + Number(token.slice(2, 4));
}

/** One continuous stretch of trading, in minutes since local midnight. */
export interface SessionSegment {
  open: number;
  close: number;
}

/**
 * Which session string to hand the charting library: the one the quote API
 * reported for this specific symbol, or the curated one for its exchange.
 *
 * Upstream normally wins — `sessionFromTradingPeriod` derives it from the real
 * trading period, so it tracks half-days and schedule changes we would
 * otherwise have to chase by hand.
 *
 * The exception is venues that break for lunch. Yahoo reports
 * `currentTradingPeriod.regular` as a single start/end pair, which cannot
 * express a midday gap *by construction* — Tokyo comes back as one unbroken
 * 0900-1530 span. Feeding that to the library makes its own market-status
 * indicator show Tokyo trading right through the 11:30-12:30 break. Where the
 * curated table carries more than one segment it therefore encodes something
 * the upstream field structurally cannot, and wins.
 */
export function preferredSession(
  exchangeKey: string,
  reportedSession: string | null | undefined,
): string {
  const curated = exchangeSessions[exchangeKey];
  if (curated && parseSession(curated).length > 1) return curated;
  return reportedSession || curated || exchangeSessions['DEFAULT'];
}

/**
 * Splits a session string into its segments, ascending.
 *
 * Tolerates the single-segment form unchanged, so every continuously-traded
 * venue in the table parses to a one-element list and the rest of the logic
 * needs no special case for "does this exchange break for lunch".
 */
export function parseSession(session: string): SessionSegment[] {
  const segments: SessionSegment[] = [];
  for (const part of session.split(',')) {
    const [openToken, closeToken] = part.trim().split('-');
    if (!openToken || !closeToken) continue;
    const open = minutesFromToken(openToken);
    const close = minutesFromToken(closeToken);
    if (!Number.isFinite(open) || !Number.isFinite(close) || close <= open) continue;
    segments.push({ open, close });
  }
  return segments.sort((a, b) => a.open - b.open);
}

function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/**
 * Whether an exchange is trading right now, computed from `exchangeSessions`
 * / `exchangeTimezones` rather than fetched — there is no live "is the market
 * open" upstream endpoint worth a request for something that follows
 * entirely from the clock and a fixed schedule.
 *
 * Deliberately does not model holidays: the session tables only carry
 * regular weekday hours, so a market closed for a holiday shows as "open" for
 * up to the length of that session. That is a known, disclosed gap rather
 * than a silent one — modelling ~30 exchanges' holiday calendars is out of
 * scope for a status badge, and being wrong a handful of days a year is a
 * better trade than fabricating holiday data with no source of truth.
 */
/**
 * Calculates Western Easter Sunday for a given year using the Anonymous Gregorian algorithm.
 * Used to compute Good Friday (two days prior), an official market holiday on NYSE and NASDAQ.
 */
function getEasterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

/**
 * Checks if a given calendar day is an official US exchange holiday or early close
 * according to NYSE Rule 7.2 / NASDAQ Rule 4752.
 */
export function isUsMarketHoliday(
  year: number,
  month: number,
  day: number,
  dayOfWeek: number,
): { isHoliday: boolean; name?: string; isEarlyClose?: boolean } {
  // dayOfWeek: 0 = Sun, 1 = Mon, ..., 6 = Sat; month: 1 = Jan, ..., 12 = Dec

  // 1. New Year's Day (Jan 1)
  if (month === 1 && day === 1 && dayOfWeek >= 1 && dayOfWeek <= 5) return { isHoliday: true, name: "New Year's Day" };
  if (month === 1 && day === 2 && dayOfWeek === 1) return { isHoliday: true, name: "New Year's Day (Observed)" };
  if (month === 12 && day === 31 && dayOfWeek === 5) return { isHoliday: true, name: "New Year's Day (Observed)" };

  // 2. Martin Luther King Jr. Day: Third Monday in January
  if (month === 1 && dayOfWeek === 1 && day >= 15 && day <= 21) return { isHoliday: true, name: 'Martin Luther King Jr. Day' };

  // 3. Washington's Birthday (Presidents' Day): Third Monday in February
  if (month === 2 && dayOfWeek === 1 && day >= 15 && day <= 21) return { isHoliday: true, name: "Presidents' Day" };

  // 4. Good Friday: 2 days before Easter Sunday
  const easter = getEasterSunday(year);
  const easterDate = new Date(Date.UTC(year, easter.month - 1, easter.day));
  const goodFridayDate = new Date(easterDate.getTime() - 2 * 24 * 60 * 60 * 1000);
  if (month === goodFridayDate.getUTCMonth() + 1 && day === goodFridayDate.getUTCDate()) {
    return { isHoliday: true, name: 'Good Friday' };
  }

  // 5. Memorial Day: Last Monday in May
  if (month === 5 && dayOfWeek === 1 && day >= 25 && day <= 31) return { isHoliday: true, name: 'Memorial Day' };

  // 6. Juneteenth National Independence Day (June 19)
  if (month === 6 && day === 19 && dayOfWeek >= 1 && dayOfWeek <= 5) return { isHoliday: true, name: 'Juneteenth' };
  if (month === 6 && day === 20 && dayOfWeek === 1) return { isHoliday: true, name: 'Juneteenth (Observed)' };
  if (month === 6 && day === 18 && dayOfWeek === 5) return { isHoliday: true, name: 'Juneteenth (Observed)' };

  // 7. Independence Day (July 4)
  if (month === 7 && day === 4 && dayOfWeek >= 1 && dayOfWeek <= 5) return { isHoliday: true, name: 'Independence Day' };
  if (month === 7 && day === 5 && dayOfWeek === 1) return { isHoliday: true, name: 'Independence Day (Observed)' };
  if (month === 7 && day === 3 && dayOfWeek === 5) return { isHoliday: true, name: 'Independence Day (Observed)' };
  if (month === 7 && day === 3 && dayOfWeek >= 1 && dayOfWeek <= 4) return { isHoliday: false, isEarlyClose: true };

  // 8. Labor Day: First Monday in September
  if (month === 9 && dayOfWeek === 1 && day >= 1 && day <= 7) return { isHoliday: true, name: 'Labor Day' };

  // 9. Thanksgiving Day: Fourth Thursday in November
  if (month === 11 && dayOfWeek === 4 && day >= 22 && day <= 28) return { isHoliday: true, name: 'Thanksgiving Day' };
  // Black Friday: Fourth Friday in Nov (early close at 13:00 ET)
  if (month === 11 && dayOfWeek === 5 && day >= 23 && day <= 29) return { isHoliday: false, isEarlyClose: true };

  // 10. Christmas Day (Dec 25)
  if (month === 12 && day === 25 && dayOfWeek >= 1 && dayOfWeek <= 5) return { isHoliday: true, name: 'Christmas Day' };
  if (month === 12 && day === 26 && dayOfWeek === 1) return { isHoliday: true, name: 'Christmas Day (Observed)' };
  if (month === 12 && day === 24 && dayOfWeek === 5) return { isHoliday: true, name: 'Christmas Day (Observed)' };
  // Christmas Eve (Dec 24) early close if on Monday-Thursday
  if (month === 12 && day === 24 && dayOfWeek >= 1 && dayOfWeek <= 4) return { isHoliday: false, isEarlyClose: true };

  return { isHoliday: false };
}

export function getMarketStatus(tvExchangeCode: string, referenceDate: Date = new Date()): MarketStatus | null {
  const code = normalizeExchange(tvExchangeCode);
  const session = exchangeSessions[code];
  const timezone = exchangeTimezones[code];
  if (!session || !timezone) return null;

  if (session === '24x7') {
    return { isOpen: true, label: 'Market open', detail: 'Trades around the clock' };
  }

  const segments = parseSession(session);
  if (segments.length === 0) return null;

  // The whole point of the timezone pairing: the instant is converted INTO the
  // exchange's local time, rather than its hours being converted into ours.
  // Everything below then compares local minutes to local minutes, so DST and
  // the date line are the formatter's problem and never this function's.
  const now = referenceDate;
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const weekday = get('weekday');
  const year = Number(get('year'));
  const month = Number(get('month'));
  const day = Number(get('day'));
  const dayOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(weekday);
  const nowMinutes = Number(get('hour')) * 60 + Number(get('minute'));
  const isWeekend = weekday === 'Sat' || weekday === 'Sun';

  if (isWeekend) {
    return { isOpen: false, label: 'Market closed', detail: 'Opens Monday' };
  }

  // Check US Market Holidays and early closes for New York exchanges
  if (timezone === 'America/New_York') {
    const holiday = isUsMarketHoliday(year, month, day, dayOfWeek);
    if (holiday.isHoliday) {
      return { isOpen: false, label: 'Market closed', detail: holiday.name || 'Exchange holiday' };
    }
    if (holiday.isEarlyClose && segments.length > 0) {
      // Early close at 13:00 ET (780 min)
      segments[segments.length - 1] = {
        open: segments[segments.length - 1].open,
        close: Math.min(segments[segments.length - 1].close, 13 * 60),
      };
    }
  }

  const firstOpen = segments[0].open;
  const current = segments.find((s) => nowMinutes >= s.open && nowMinutes < s.close);
  if (current) {
    const sessionOpenTime = new Date(now.getTime() - (nowMinutes - current.open) * 60 * 1000);
    return {
      isOpen: true,
      label: 'Market open',
      detail: `Closes in ${formatDuration(current.close - nowMinutes)}`,
      sessionOpenTime,
    };
  }

  // Inside the day but between two segments — a lunch break. Named as such
  // rather than reported as a plain close, because "Opens in 41m" on a Tokyo
  // chart at 11:49 reads like the market has not started yet, when in fact it
  // has been trading since nine and is pausing.
  const next = segments.find((s) => nowMinutes < s.open);
  if (next && nowMinutes >= firstOpen) {
    return {
      isOpen: false,
      label: 'Lunch break',
      detail: `Reopens in ${formatDuration(next.open - nowMinutes)}`,
    };
  }

  if (nowMinutes < firstOpen) {
    return {
      isOpen: false,
      label: 'Market closed',
      detail: `Opens in ${formatDuration(firstOpen - nowMinutes)}`,
    };
  }

  // Past today's final close. Minutes until tomorrow's open, in the exchange's
  // own timezone rather than the server's — a session that closed 10 minutes
  // ago in Tokyo is "opens in ~24h", not "opens in -10m".
  const minutesUntilMidnight = 24 * 60 - nowMinutes;
  return {
    isOpen: false,
    label: 'Market closed',
    detail: `Opens in ${formatDuration(minutesUntilMidnight + firstOpen)}`,
  };
}

export function sessionFromTradingPeriod(
  period: { start?: number; end?: number } | null | undefined,
  timeZone: string | null | undefined,
): string | null {
  if (!period?.start || !period?.end || !timeZone) return null;
  if (period.end <= period.start) return null;
  try {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    });
    const at = (epochSeconds: number) => fmt.format(new Date(epochSeconds * 1000)).replace(':', '');
    const open = at(period.start);
    const close = at(period.end);
    if (!/^\d{4}$/.test(open) || !/^\d{4}$/.test(close) || open === close) return null;
    return `${open}-${close}`;
  } catch {
    return null;   // unknown IANA zone
  }
}
