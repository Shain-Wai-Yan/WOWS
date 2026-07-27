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

/** Regular-hours session per exchange, in that exchange's own local time. */
export const exchangeSessions: Record<string, string> = {
  'NASDAQ': '0930-1600', 'NYSE': '0930-1600', 'ARCA': '0930-1600', 'AMEX': '0930-1600',
  'BATS': '0930-1600', 'OTC': '0930-1600', 'BINANCE': '24x7', 'COINBASE': '24x7',
  'EURONEXT': '0900-1730', 'XETRA': '0800-2200', 'FWB': '0800-2200', 'LSE': '0800-1630',
  'VIE': '0900-1730', 'TSE': '0900-1500', 'TSX': '0930-1600', 'TSXV': '0930-1600',
  'BOVESPA': '1000-1755', 'BMV': '0830-1500', 'SGX': '0900-1700', 'SSE': '0930-1500',
  'SZSE': '0930-1500', 'HKEX': '0930-1600', 'IDX': '0900-1600', 'KRX': '0900-1530',
  'TWSE': '0900-1330', 'TASE': '0930-1702', 'STO': '0900-1730', 'OSL': '0900-1625',
  'NSE': '0915-1530', 'BSE': '0915-1530', 'ATHEN': '1000-1720', 'BURSA': '0900-1700',
  'SET': '1000-1640', 'SIX': '0900-1730', 'CPH': '0900-1700', 'HEL': '1000-1830',
  'ICE': '0915-1616', 'ASX': '1000-1600', 'JSE': '0900-1700', 'DEFAULT': '24x7',
};

/** The timezone each session above is expressed in. Keep the two maps in step. */
export const exchangeTimezones: Record<string, string> = {
  'NASDAQ': 'America/New_York', 'NYSE': 'America/New_York', 'ARCA': 'America/New_York',
  'AMEX': 'America/New_York', 'BATS': 'America/New_York', 'OTC': 'America/New_York',
  'BINANCE': 'Etc/UTC', 'COINBASE': 'Etc/UTC',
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
  [/XETRA/i, 'XETRA'],
  [/FRANKFURT|BOERSE/i, 'FWB'],
  [/LONDON|\bLSE\b/i, 'LSE'],
  [/PARIS|AMSTERDAM|BRUSSELS|LISBON|MILAN|EURONEXT/i, 'EURONEXT'],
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
