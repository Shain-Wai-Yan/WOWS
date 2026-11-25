/**
 * Currency/unit normalization for market quotes.
 *
 * Yahoo can return a quote in a minor unit instead of the accounting currency.
 * For example, London equities commonly report `GBp`: the price is pence, but
 * the FX market and our ledger use GBP. Keep the raw quote currency for display
 * provenance, and normalize the price before any USD conversion.
 */

export interface CurrencyUnit {
  quoteCurrency: string;
  accountingCurrency: string;
  minorUnitFactor: number;
}

export interface NormalizedQuote extends CurrencyUnit {
  priceNative: number;
}

/**
 * Yahoo symbols encode the listing venue in a suffix. Keep this mapping in one
 * place so live quote normalization, migrations, and backup restores agree on
 * the accounting currency.
 */
const SYMBOL_CURRENCY_BY_SUFFIX: Record<string, string> = {
  T: 'JPY', PA: 'EUR', AS: 'EUR', BR: 'EUR', LS: 'EUR', MI: 'EUR',
  DE: 'EUR', F: 'EUR', VI: 'EUR', AT: 'EUR', MT: 'EUR', HE: 'EUR', IR: 'EUR',
  EL: 'EUR', L: 'GBP', HK: 'HKD', TO: 'CAD', V: 'CAD', SA: 'BRL',
  MX: 'MXN', UR: 'MXN', SI: 'SGD', SS: 'CNY', SZ: 'CNY', JK: 'IDR',
  KS: 'KRW', TW: 'TWD', AX: 'AUD', ST: 'SEK', CO: 'DKK', OL: 'NOK',
  NO: 'NOK', SW: 'CHF', TA: 'ILS', NS: 'INR', BO: 'INR', KL: 'MYR',
  BK: 'THB', BA: 'ARS', CR: 'CRC', IS: 'TRY', IC: 'ISK', PR: 'COP',
  JO: 'ZAR', NZ: 'NZD',
};

function symbolSuffix(symbol: string): string | null {
  const match = String(symbol).trim().toUpperCase().match(/\.([A-Z]+)$/);
  return match?.[1] ?? null;
}

/** Return the ledger currency for a symbol. Crypto is accounted for in USD. */
export function currencyForSymbol(symbol: string, assetType: 'stock' | 'crypto' = 'stock'): string {
  if (assetType === 'crypto') return 'USD';
  return SYMBOL_CURRENCY_BY_SUFFIX[symbolSuffix(symbol) ?? ''] ?? 'USD';
}

/** Price scale used by legacy Yahoo quotes that were stored in minor units. */
export function minorUnitFactorForSymbol(symbol: string): number {
  const suffix = symbolSuffix(symbol);
  return suffix === 'L' || suffix === 'JO' || suffix === 'TA' ? 100 : 1;
}

/** Convert a legacy raw quote/order price into the accounting currency unit. */
export function normalizeLegacyPrice(symbol: string, price: unknown): number {
  const raw = Number(price);
  if (!Number.isFinite(raw) || raw <= 0) throw new Error(`Invalid legacy price for ${symbol}`);
  return raw / minorUnitFactorForSymbol(symbol);
}

const MINOR_UNIT_ALIASES: Record<string, CurrencyUnit> = {
  GBp: { quoteCurrency: 'GBp', accountingCurrency: 'GBP', minorUnitFactor: 100 },
  GBX: { quoteCurrency: 'GBX', accountingCurrency: 'GBP', minorUnitFactor: 100 },
  ZAc: { quoteCurrency: 'ZAc', accountingCurrency: 'ZAR', minorUnitFactor: 100 },
  ZAC: { quoteCurrency: 'ZAC', accountingCurrency: 'ZAR', minorUnitFactor: 100 },
  ILA: { quoteCurrency: 'ILA', accountingCurrency: 'ILS', minorUnitFactor: 100 },
};

/** Match quotes that can share a price reference without currency conversion. */
export function sameQuoteUnit(left: string, right: string): boolean {
  if (!left.trim() || !right.trim()) return false;
  try {
    const a = normalizeCurrencyUnit(left);
    const b = normalizeCurrencyUnit(right);
    return a.accountingCurrency === b.accountingCurrency && a.minorUnitFactor === b.minorUnitFactor;
  } catch {
    return false;
  }
}

/** Return the accounting currency and unit scale represented by a quote code. */
export function normalizeCurrencyUnit(rawCurrency: unknown): CurrencyUnit {
  const raw = String(rawCurrency || 'USD').trim();
  const minor = MINOR_UNIT_ALIASES[raw] ?? MINOR_UNIT_ALIASES[raw.toUpperCase()];
  if (minor) return minor;

  const accountingCurrency = raw.toUpperCase();
  // Crypto quote currencies (e.g. USDT, USDC, FDUSD) are accounted for in USD
  if (accountingCurrency === 'USDT' || accountingCurrency === 'USDC' || accountingCurrency === 'FDUSD' || accountingCurrency === 'BUSD') {
    return {
      quoteCurrency: accountingCurrency,
      accountingCurrency: 'USD',
      minorUnitFactor: 1,
    };
  }

  if (!/^[A-Z]{3,5}$/.test(accountingCurrency)) {
    throw new Error(`Invalid quote currency: ${rawCurrency}`);
  }

  return {
    quoteCurrency: accountingCurrency,
    accountingCurrency,
    minorUnitFactor: 1,
  };
}

/** Normalize a raw market price into the accounting currency's major unit. */
export function normalizeQuote(price: unknown, rawCurrency: unknown): NormalizedQuote {
  const rawPrice = Number(price);
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) throw new Error('Invalid quote price');

  const unit = normalizeCurrencyUnit(rawCurrency);
  return {
    ...unit,
    priceNative: rawPrice / unit.minorUnitFactor,
  };
}
