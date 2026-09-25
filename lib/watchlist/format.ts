/**
 * Pure helpers for the watchlist's target prices, notes and named lists.
 *
 * Import-free (except for type-only imports which are stripped by runners
 * like node --experimental-strip-types), so this remains loadable by tests
 * without resolving the `../../` alias.
 *
 * `normalizeWatchNote` deliberately duplicates a few lines of `normalizeNote`
 * in the paper-trading engine rather than sharing them. The shared version
 * would have to live in a third module that both import — and `engine.ts` must
 * have *zero* imports to stay loadable by the test runner at all. Ten
 * duplicated lines is the cheaper half of that trade.
 */
import type { AssetType } from '@/types/watchlist.types';

export const DEFAULT_LIST_NAME = 'Default';
export const LIST_NAME_MAX_LENGTH = 24;
export const WATCH_NOTE_MAX_LENGTH = 280;

import { parseCryptoSymbol, isCryptoAsset } from '../instruments/crypto-symbol.ts';
import { isCryptoTicker } from '../markets/instrument-classification.ts';
import { CRYPTO_CATEGORY_TAGS } from '../market-engine/crypto-screener.ts';

export function classifyAsset(item: { symbol: string; company?: string; assetType?: AssetType }): AssetType {
  // Provider-normalized metadata always wins,
  // except when the provider explicitly couldn't classify it.
  if (item.assetType && item.assetType !== "unknown") {
    return item.assetType;
  }

  const symbol = item.symbol.trim().toUpperCase();
  const company = (item.company ?? "").trim().toUpperCase();

  // Yahoo-style instrument conventions.
  if (symbol.endsWith("=F")) {
    return "future";
  }

  if (symbol.endsWith("=X")) {
    return "forex";
  }

  // Crypto exchange prefixes.
  if (/^(BINANCE|OKX|COINBASE|BITSTAMP|BYBIT|KRAKEN):/i.test(symbol)) {
    return "crypto";
  }

  // Crypto fallback using the robust regex parser. Real provider metadata is preferred.
  if (parseCryptoSymbol(symbol)) {
    return "crypto";
  }

  // Bare crypto tickers, pairs, and known category assets
  if (isCryptoAsset(symbol) || isCryptoTicker(symbol) || symbol in CRYPTO_CATEGORY_TAGS) {
    return "crypto";
  }

  // ETF fallback only.
  if (
    company.includes(" ETF") ||
    company.includes("EXCHANGE-TRADED FUND") ||
    company.includes("EXCHANGE TRADED FUND") ||
    company.includes("ISHARES") ||
    company.includes("SPDR") ||
    company.includes("PROSHARES")
  ) {
    return "etf";
  }

  // Until provider metadata becomes universal,
  // ordinary equity is the safest practical fallback.
  return "stock";
}

/**
 * Paper trading currently supports equities and crypto only. Keep that narrow
 * execution type derived from the same classifier the watchlist uses so chart,
 * dashboard, and workstation entry points cannot disagree about a symbol.
 */
export function classifyPaperAsset(item: {
  symbol: string;
  company?: string;
  assetType?: AssetType;
}): "stock" | "crypto" {
  return classifyAsset(item) === "crypto" ? "crypto" : "stock";
}

const capCodePoints = (text: string, max: number): string => {
  const points = [...text];
  if (points.length <= max) return text;
  // By code point, so a trailing emoji is not cut into half a surrogate pair.
  return points.slice(0, max).join('').trimEnd();
};

/** Clean a watchlist note for storage, or `undefined` if there is nothing to store. */
export function normalizeWatchNote(input: unknown): string | undefined {
  if (typeof input !== 'string') return undefined;
  const cleaned = input.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (cleaned.length === 0) return undefined;
  return capCodePoints(cleaned, WATCH_NOTE_MAX_LENGTH);
}

/**
 * Clean a list name, falling back to the default.
 *
 * Newlines collapse to spaces — a list name is a heading and a tab label, and
 * one containing a line break breaks both. Never returns empty, because a
 * nameless group would render as an untitled section the user cannot target.
 */
export function normalizeListName(input: unknown): string {
  if (typeof input !== 'string') return DEFAULT_LIST_NAME;
  const cleaned = input.replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) return DEFAULT_LIST_NAME;
  return capCodePoints(cleaned, LIST_NAME_MAX_LENGTH);
}

/**
 * Validate a target price from a user. `null` clears it.
 *
 * An empty field means "no target", which is different from "zero" — hence the
 * explicit null rather than treating a blank string as an error.
 */
export function parseTargetPrice(input: unknown): { value: number | null } | { error: string } {
  if (input === null || input === undefined) return { value: null };
  if (typeof input === 'string' && input.trim() === '') return { value: null };

  const value = typeof input === 'number' ? input : Number(String(input).trim());
  if (!Number.isFinite(value)) return { error: 'Enter a price as a number.' };
  if (value <= 0) return { error: 'A target must be greater than zero.' };
  if (value > 1e12) return { error: 'That target is unrealistically large.' };

  return { value };
}

export interface TargetProgress {
  /** Signed % the current price must move to reach the target. */
  percent: number;
  /** Where the target sits relative to the price right now. */
  direction: 'above' | 'below' | 'at';
}

/**
 * How far a symbol is from its target, as a signed percentage.
 *
 * Returns null when either side is missing or nonsensical, so a row renders
 * nothing rather than "NaN% to target" off a failed quote.
 *
 * Deliberately reports distance and **not** a "target reached" flag. Whether a
 * target has been hit depends on which side it started on — 250 with the price
 * at 260 means "passed through" for a sell target and "never got there" for a
 * buy-the-dip one — and nothing stored here records that. A signed distance is
 * the honest answer to what is actually known, and its sign already tells the
 * reader which side they are on.
 */
export function targetProgress(
  currentPrice: number | null | undefined,
  targetPrice: number | null | undefined,
): TargetProgress | null {
  if (typeof currentPrice !== 'number' || !Number.isFinite(currentPrice) || currentPrice <= 0) return null;
  if (typeof targetPrice !== 'number' || !Number.isFinite(targetPrice) || targetPrice <= 0) return null;

  const percent = Math.round(((targetPrice - currentPrice) / currentPrice) * 10_000) / 100;

  return {
    percent,
    direction: percent === 0 ? 'at' : percent > 0 ? 'above' : 'below',
  };
}

/**
 * Group items by list name, default list first and the rest alphabetical.
 *
 * The default leads because it is where everything starts and where most
 * people leave it; sorting it alphabetically among the others would move the
 * bulk of the list to an arbitrary position the day someone adds "Airlines".
 */
export function groupByList<T extends { listName?: string }>(items: readonly T[]): [string, T[]][] {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const key = normalizeListName(item.listName);
    const bucket = groups.get(key);
    if (bucket) bucket.push(item);
    else groups.set(key, [item]);
  }

  return [...groups.entries()].sort(([a], [b]) => {
    if (a === DEFAULT_LIST_NAME) return -1;
    if (b === DEFAULT_LIST_NAME) return 1;
    return a.localeCompare(b);
  });
}
