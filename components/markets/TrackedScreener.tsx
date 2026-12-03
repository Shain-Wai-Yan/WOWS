'use client';

import React, { startTransition, useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import MarketPanelFeedback from '@/components/market/MarketPanelFeedback';
import {
  Search,
  RefreshCw,
  Maximize2,
  Minimize2,
  Table as TableIcon,
  LineChart,
  LayoutGrid,
  Star,
  ArrowUp,
  ArrowDown,
  Bookmark,
  BriefcaseBusiness,
} from 'lucide-react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SlidersHorizontal } from 'lucide-react';
import styles from '@/components/workstation/WorkstationPanels.module.css';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import SymbolIcon from '@/components/trade/SymbolIcon';
const ScreenerChartGrid = dynamic(() => import('@/components/markets/ScreenerChartGrid'), { loading: () => <div role="status" className="p-4 text-xs text-text-muted">Loading chart view…</div> });
const ScreenerHeatmap = dynamic(() => import('@/components/markets/ScreenerHeatmap'), { loading: () => <div role="status" className="p-4 text-xs text-text-muted">Loading heatmap view…</div> });
import { addToWatchlist } from '@/lib/actions/watchlist.actions';
import { fetchBarsCached } from '@/lib/analytics/cache';
import { normalizeBars } from '@/lib/analytics/normalize';
import type { OHLCV } from '@/lib/analytics/types';
import { currencyForSymbol } from '@/lib/paper-trading/currency';
import { exchangeCodeFor } from '@/lib/seo/symbol-format';
import { normalizeExchange } from '@/lib/exchange-metadata';
import { COMMODITY_FUTURES_BY_SYMBOL } from '@/lib/markets/commodity-futures';
import { SCREENER_CURATED_SYMBOLS } from '@/lib/markets/screener-universe';
import { normalizeStockSector } from '@/lib/market-engine/stock-heatmap-engine';
import {
  instrumentClassification,
  classifyInstrument,
  type InstrumentType,
} from '@/lib/markets/instrument-classification';
import { screenerSymbolsKey, normalizeScreenerInChunks, yieldScreenerWork } from '@/lib/markets/screener-work';
import { chunkScreenerSymbols } from '@/lib/markets/screener-symbols';
import { SECTORS as DIRECTORY_SECTORS, SYMBOL_DIRECTORY } from '@/lib/seo/symbol-universe';
import { CURATED_BASELINE_MARKET_CAPS } from '@/lib/markets/screener-universe';
import {
  calculateScreenerTechnicals,
  isCryptoTicker,
  type ScreenerResult,
} from '@/lib/markets/tracked-screener';
import {
  saveScreenerPreset,
  type ScreenerPreset,
} from '@/lib/actions/screenerPreset.actions';

type ScreenerTab =
  | 'overview'
  | 'performance'
  | 'technicals'
  | 'valuation'
  | 'dividends'
  ;

type ViewMode = 'table' | 'chart' | 'heatmap';

const TABS: { id: ScreenerTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'performance', label: 'Performance' },
  { id: 'technicals', label: 'Technicals' },
  { id: 'valuation', label: 'Valuation' },
  { id: 'dividends', label: 'Dividends' },
];

const SCREENER_CURATED_SET = new Set<string>(SCREENER_CURATED_SYMBOLS);

const SECTOR_MAP: Record<string, string> = Object.fromEntries(
  DIRECTORY_SECTORS.map((sector) => [sector.id, sector.label]),
);


async function fetchScreenerPresets(signal?: AbortSignal): Promise<ScreenerPreset[]> {
  const response = await fetch('/api/screener-presets', { signal, cache: 'no-store' });
  if (!response.ok) throw new Error('Saved filters unavailable');
  return response.json();
}

const EMPTY_SYMBOLS: string[] = [];
const TABLE_PAGE_SIZE = 40;
const DIRECTORY_BY_SYMBOL = new Map(SYMBOL_DIRECTORY.map((entry) => [entry.symbol, entry]));

function formatCompactUSD(val: number | null): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (val >= 1e12) return `${(val / 1e12).toFixed(2)} T`;
  if (val >= 1e9) return `${(val / 1e9).toFixed(2)} B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)} M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(2)} K`;
  return val.toFixed(2);
}

function formatVolume(val: number | null): string {
  if (val == null || !Number.isFinite(val)) return '—';
  if (val >= 1e9) return `${(val / 1e9).toFixed(2)} B`;
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)} M`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(2)} K`;
  return val.toLocaleString();
}

function formatPercent(val: number | null, withSign = true): { text: string; color: string } {
  if (val == null || !Number.isFinite(val)) return { text: '—', color: 'text-text-muted' };
  const sign = val > 0 && withSign ? '+' : '';
  const text = `${sign}${val.toFixed(2)}%`;
  const color = val > 0 ? 'text-emerald-500 font-semibold' : val < 0 ? 'text-rose-500 font-semibold' : 'text-text-muted';
  return { text, color };
}

function emptyRow(symbol: string, name: string, source: ScreenerResult['source']): ScreenerResult {
  const directory = DIRECTORY_BY_SYMBOL.get(symbol);
  const future = futureMetadata(symbol);
  const classification = instrumentClassification(symbol);
  const resolvedName = name === symbol ? future?.name ?? classification?.name ?? name : name;
  const instrumentType = classifyInstrument(symbol);
  return {
    symbol, name: resolvedName, source, instrumentType, price: null, change: null, changePercent: null, volume: null,
    relativeVolume: null, rsi14: null, sma50: null, sma200: null,
    smaRelationship: 'unavailable', freshCrossover: null,
    distanceFrom52WeekHigh: null, distanceFrom52WeekLow: null,
    marketCap: CURATED_BASELINE_MARKET_CAPS[symbol] ?? null, peRatio: null, eps: null, epsGrowthYoY: null, dividendYield: null,
    sector: directory ? SECTOR_MAP[directory.sector] ?? 'Unknown' : fallbackSector(symbol, resolvedName, instrumentType),
    exchange: directory?.exchange ?? inferredExchange(symbol, instrumentType),
    currency: currencyForSymbol(symbol, instrumentType === 'crypto' ? 'crypto' : 'stock'),
    perf1W: null, perf1M: null, perf3M: null, perf6M: null, perf1Y: null,
    volatility: null, technicalRating: 'Unavailable', completedThrough: null, freshness: 'missing',
  };
}

interface ScreenerQuote {
  price: number;
  change?: number;
  changePercent: number;
  volume?: number;
  currency?: string;
  exchange?: string;
  name?: string;
}

interface ScreenerFundamentals {
  marketCap: number | null;
  peRatio: number | null;
  eps: number | null;
  dividendYield: number | null;
  industry: string | null;
  epsGrowthYoY?: number | null;
}

const INDEX_FUTURE_NAMES: Record<string, { name: string; sector: string }> = {
  'ES=F': { name: 'S&P 500 E-mini Futures', sector: 'Index futures' },
  'NQ=F': { name: 'Nasdaq 100 E-mini Futures', sector: 'Index futures' },
};

function futureMetadata(symbol: string): { name: string; sector: string } | undefined {
  return COMMODITY_FUTURES_BY_SYMBOL.get(symbol) ?? INDEX_FUTURE_NAMES[symbol];
}

const KNOWN_LISTINGS: Record<string, string> = {
  GLD: 'ARCA', SPY: 'ARCA', IWM: 'ARCA', DIA: 'ARCA', USO: 'ARCA',
  QQQ: 'NASDAQ', AIQ: 'NASDAQ',
};

function inferredExchange(symbol: string, instrumentType?: InstrumentType): string | null {
  if (KNOWN_LISTINGS[symbol]) return KNOWN_LISTINGS[symbol];
  if (symbol.endsWith('=F') || instrumentType === 'future') return exchangeCodeFor(symbol);
  if (symbol.includes(':')) return normalizeExchange(symbol.split(':')[0]);
  if (symbol.includes('.')) return exchangeCodeFor(symbol);
  if (instrumentType === 'crypto' || isCryptoTicker(symbol)) return 'CRYPTO';
  return null;
}

function fallbackSector(symbol: string, name: string, instrumentType?: InstrumentType): string {
  const future = futureMetadata(symbol);
  if (future) return future.sector;
  const classification = instrumentClassification(symbol);
  if (classification) return classification.sector;
  if (instrumentType === 'crypto' || isCryptoTicker(symbol)) return 'Digital assets';
  if (/\b(ETF|Fund|Trust|Invesco|SPDR|iShares|Global X)\b/i.test(name)) return 'Exchange-traded funds';
  return 'Unknown';
}

function instrumentKind(row: ScreenerResult): string {
  if (row.instrumentType === 'future' || row.symbol.endsWith('=F')) return 'FUTURE';
  if (row.instrumentType === 'crypto') return 'CRYPTO';
  return instrumentClassification(row.symbol)?.kind ?? 'STOCK';
}

function SectorBadge({ sector }: { sector: string | null }) {
  const label = !sector || sector === 'Unknown' ? 'Unclassified' : sector;
  return (
    <span className={`inline-flex max-w-[180px] truncate rounded-md border px-2 py-1 text-[10px] font-medium ${
      label === 'Unclassified'
        ? 'border-hairline bg-surface-2 text-text-muted'
        : 'border-blue-500/15 bg-blue-500/8 text-text-secondary'
    }`} title={label}>
      {label}
    </span>
  );
}

function SourceBadge({ source }: { source: Exclude<ScreenerResult['source'], 'curated'> }) {
  if (source === 'holding') {
    return (
      <span
        className="inline-flex h-[19px] items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 text-[8px] font-bold uppercase tracking-[0.12em] text-emerald-600 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)] dark:text-emerald-400"
        title="Currently held in your paper portfolio"
      >
        <BriefcaseBusiness className="h-2.5 w-2.5" strokeWidth={2.4} aria-hidden="true" />
        Holding
      </span>
    );
  }

  return (
    <span
      className="inline-flex h-[19px] items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/8 px-2 text-[8px] font-bold uppercase tracking-[0.12em] text-amber-600 dark:text-amber-400"
      title="Included in your watchlist"
    >
      <Bookmark className="h-2.5 w-2.5" strokeWidth={2.4} aria-hidden="true" />
      Watchlist
    </span>
  );
}

async function fetchScreenerQuotes(symbols: string[], signal: AbortSignal, forceRefresh: boolean, onBatch: (quotes: Record<string, ScreenerQuote>) => void): Promise<number> {
  const batches = await Promise.allSettled(chunkScreenerSymbols(symbols).map(async (batch) => {
    const params = new URLSearchParams({ symbols: batch.join(',') });
    if (forceRefresh) params.set('_t', String(Date.now()));
    const response = await fetch(`/api/markets/screener-quotes?${params}`, {
      signal,
      cache: forceRefresh ? 'no-store' : 'default',
    });
    if (!response.ok) throw new Error(`Screener quotes failed (${response.status})`);
    const payload = await response.json();
    const quotes = Object.fromEntries(batch.flatMap((symbol) => {
      const quote: ScreenerQuote | undefined = payload?.quotes?.[symbol];
      return quote && Number.isFinite(quote.price) && quote.price > 0 ? [[symbol, quote]] : [];
    }));
    const count = Object.keys(quotes).length;
    if (!signal.aborted && count > 0) onBatch(quotes);
    return count;
  }));
  return batches.reduce((count, batch) => count + (batch.status === 'fulfilled' ? batch.value : 0), 0);
}

const MAX_HISTORY_FALLBACKS = 16;
const DAY_SECONDS = 24 * 3600;

async function fetchWarmScreenerHistory(
  symbols: string[],
  from: number,
  to: number,
  signal?: AbortSignal,
): Promise<Map<string, OHLCV[]>> {
  if (symbols.length === 0) return new Map();
  // Use one cache key per UTC day. Today's unfinished candle is excluded by
  // the screener, and the first day is trimmed to the exact window below.
  const cacheFrom = Math.floor(from / DAY_SECONDS) * DAY_SECONDS;
  const cacheTo = Math.floor(to / DAY_SECONDS) * DAY_SECONDS - 1;
  const payloads = await Promise.allSettled(chunkScreenerSymbols(symbols).map(async (batch) => {
    const params = new URLSearchParams({ symbols: batch.join(','), from: String(cacheFrom), to: String(cacheTo) });
    const response = await fetch(`/api/markets/screener-history?${params}`, { signal });
    if (!response.ok) throw new Error(`Screener history failed (${response.status})`);
    return response.json();
  }));
  const entries = payloads.flatMap((payload) => payload.status === 'fulfilled' && payload.value?.series && typeof payload.value.series === 'object'
    ? Object.entries(payload.value.series as Record<string, unknown>) : []);
  const normalized = await normalizeScreenerInChunks(entries, ([symbol, bars]) => (
    [symbol, normalizeBars(bars).filter((bar) => bar.time >= from)] as [string, OHLCV[]]
  ), signal);
  return new Map(normalized.filter(([, bars]) => bars.length > 0));
}

async function fetchScreenerFundamentals(
  symbols: string[],
  signal: AbortSignal,
  forceRefresh: boolean,
  onBatch: (fundamentals: Record<string, ScreenerFundamentals>) => void,
): Promise<boolean> {
  const eligible = symbols.filter((symbol) => !symbol.endsWith('=F'));
  const batches = await Promise.allSettled(chunkScreenerSymbols(eligible).map(async (batch) => {
    const params = new URLSearchParams({ symbols: batch.join(',') });
    if (forceRefresh) params.set('_t', String(Date.now()));
    const response = await fetch(`/api/markets/screener-fundamentals?${params}`, {
      signal,
      cache: forceRefresh ? 'no-store' : 'default',
    });
    if (!response.ok) throw new Error(`Screener fundamentals failed (${response.status})`);
    const payload = await response.json();
    if (!signal.aborted && payload?.fundamentals && typeof payload.fundamentals === 'object') {
      onBatch(payload.fundamentals);
    }
  }));
  return batches.every((batch) => batch.status === 'fulfilled');
}

interface TrackedScreenerProps {
  embedded?: boolean;
  onSelectSymbol?: (symbol: string) => void;
  watchlistSymbols?: string[];
  holdingSymbols?: string[];
}

export default function TrackedScreener({
  embedded = false,
  onSelectSymbol,
  watchlistSymbols = EMPTY_SYMBOLS,
  holdingSymbols = EMPTY_SYMBOLS,
}: TrackedScreenerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ScreenerTab>('overview');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const loadGenerationRef = useRef(0);
  const loadControllerRef = useRef<AbortController | null>(null);
  const extraControllerRef = useRef<AbortController | null>(null);
  const loadedUniverseSymbolsRef = useRef(new Set<string>());
  const liveQuoteSymbolsRef = useRef(new Set<string>());
  const averageVolumesRef = useRef(new Map<string, number>());

  const holdingKey = screenerSymbolsKey(holdingSymbols);
  const watchlistKey = screenerSymbolsKey(watchlistSymbols);
  const badgeSourceBySymbol = useMemo(() => {
    const map = new Map<string, ScreenerResult['source']>();
    for (const symbol of watchlistKey.split(',').filter(Boolean)) {
      map.set(symbol.toUpperCase(), 'watchlist');
    }
    for (const symbol of holdingKey.split(',').filter(Boolean)) {
      map.set(symbol.toUpperCase(), 'holding');
    }
    return map;
  }, [holdingKey, watchlistKey]);
  const badgeSourceRef = useRef(badgeSourceBySymbol);
  badgeSourceRef.current = badgeSourceBySymbol;

  const extraUniverseKey = useMemo(() => {
    const extras = new Set<string>();
    for (const symbol of holdingKey.split(',').filter(Boolean)) {
      const normalized = symbol.toUpperCase();
      if (!SCREENER_CURATED_SET.has(normalized)) extras.add(normalized);
    }
    for (const symbol of watchlistKey.split(',').filter(Boolean)) {
      const normalized = symbol.toUpperCase();
      if (!SCREENER_CURATED_SET.has(normalized)) extras.add(normalized);
    }
    return [...extras].sort().join(',');
  }, [holdingKey, watchlistKey]);

  const initialEntries = useMemo(() => {
    const entries = new Map<string, { name: string; source: ScreenerResult['source'] }>();
    for (const symbol of SCREENER_CURATED_SYMBOLS) {
      const directory = DIRECTORY_BY_SYMBOL.get(symbol);
      entries.set(symbol, {
        name: directory?.name ?? symbol,
        source: badgeSourceRef.current.get(symbol) ?? 'curated',
      });
    }
    for (const symbol of extraUniverseKey.split(',').filter(Boolean)) {
      const normalized = symbol.toUpperCase();
      entries.set(normalized, {
        name: normalized,
        source: badgeSourceRef.current.get(normalized) ?? 'watchlist',
      });
    }
    return [...entries.entries()];
  }, [extraUniverseKey]);

  const initialEntriesRef = useRef(initialEntries);
  initialEntriesRef.current = initialEntries;

  const [rows, setRows] = useState<ScreenerResult[]>(() =>
    initialEntries.map(([symbol, meta]) => emptyRow(symbol, meta.name, meta.source)),
  );
  const [chartHistory, setChartHistory] = useState<Map<string, OHLCV[]>>(new Map());
  const [loading, setLoading] = useState(true);
  const [quoteLoadFailed, setQuoteLoadFailed] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [historyLimited, setHistoryLimited] = useState(false);
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [tablePage, setTablePage] = useState(0);
  const [query, setQuery] = useState('');
  const [selectedSector, setSelectedSector] = useState('All sectors');
  const [rsiMax, setRsiMax] = useState(100);
  const [sortField, setSortField] = useState<keyof ScreenerResult>('marketCap');
  const [sortAsc, setSortAsc] = useState(false);
  const [presets, setPresets] = useState<ScreenerPreset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<string>('marketcap');

  const handlePresetChange = useCallback((val: string) => {
    setSelectedPreset(val);
    if (val === 'gainers') {
      setRsiMax(100);
      setSortField('changePercent');
      setSortAsc(false);
    } else if (val === 'losers') {
      setRsiMax(100);
      setSortField('changePercent');
      setSortAsc(true);
    } else if (val === 'volume') {
      setRsiMax(100);
      setSortField('volume');
      setSortAsc(false);
    } else if (val === 'relvol') {
      setRsiMax(100);
      setSortField('relativeVolume');
      setSortAsc(false);
    } else if (val === 'oversold') {
      setRsiMax(30);
      setSortField('rsi14');
      setSortAsc(true);
    } else if (val === 'marketcap') {
      setRsiMax(100);
      setSortField('marketCap');
      setSortAsc(false);
    } else if (val === 'dividend') {
      setRsiMax(100);
      setSortField('dividendYield');
      setSortAsc(false);
    } else {
      const custom = presets.find((p) => p.id === val);
      if (custom) {
        setQuery(custom.filters.query || '');
        setRsiMax(custom.filters.rsiMax ?? 100);
        if (custom.filters.sort) setSortField(custom.filters.sort as keyof ScreenerResult);
      }
    }
  }, [presets]);

  const sectorOptions = useMemo(() => [
    'All sectors',
    ...Array.from(new Set(
      rows
        .map((row) => row.sector)
        .filter((sector): sector is string => Boolean(sector) && sector !== 'Unknown'),
    )).sort(),
  ], [rows]);

  const applyQuotes = useCallback((quotes: Record<string, ScreenerQuote>, generation: number) => {
    if (generation !== loadGenerationRef.current) return;
    Object.keys(quotes).forEach((symbol) => liveQuoteSymbolsRef.current.add(symbol));
    setRows((current) => current.map((row) => {
      const quote = quotes[row.symbol];
      if (!quote) return row;
      const averageVolume = averageVolumesRef.current.get(row.symbol);
      return {
        ...row,
        price: quote.price,
        change: quote.change ?? (
          quote.changePercent > -100
            ? quote.price - quote.price / (1 + quote.changePercent / 100)
            : row.change
        ),
        changePercent: quote.changePercent,
        volume: quote.volume ?? row.volume,
        currency: quote.currency ?? row.currency,
        exchange: quote.exchange ? normalizeExchange(quote.exchange) : row.exchange,
        name: row.name === row.symbol && quote.name ? quote.name : row.name,
        sector: row.sector === 'Unknown' && quote.name
          ? fallbackSector(row.symbol, quote.name)
          : row.sector,
        relativeVolume: quote.volume != null && averageVolume
          ? Number((quote.volume / averageVolume).toFixed(2))
          : row.relativeVolume,
      };
    }));
  }, []);

  const enrichEntries = useCallback(async (
    symbolEntries: Array<[string, { name: string; source: ScreenerResult['source'] }]>,
    {
      signal,
      generation,
      forceRefresh,
      manageStatusFlags,
    }: {
      signal: AbortSignal;
      generation: number;
      forceRefresh: boolean;
      manageStatusFlags: boolean;
    },
  ): Promise<{ quoteCoverage: number; requestedQuotes: number }> => {
    const allSymbols = symbolEntries.map(([symbol]) => symbol);
    const requestedQuotes = allSymbols.length;
    let quoteCoverage = 0;
    const now = Math.floor(Date.now() / 1000);

    const quotesPromise = fetchScreenerQuotes(allSymbols, signal, forceRefresh, (quotes) => {
      if (signal.aborted || generation !== loadGenerationRef.current) return;
      applyQuotes(quotes, generation);
      if (manageStatusFlags) setLoading(false);
    })
      .then((loaded) => {
        quoteCoverage = loaded;
        if (manageStatusFlags && !signal.aborted && generation === loadGenerationRef.current) {
          setQuoteLoadFailed(loaded < requestedQuotes);
        }
      })
      .finally(() => {
        if (manageStatusFlags && !signal.aborted && generation === loadGenerationRef.current) {
          setLoading(false);
        }
      });

    const warmHistoryPromise = fetchWarmScreenerHistory(
      allSymbols,
      now - 400 * DAY_SECONDS,
      now,
      signal,
    ).catch((error) => {
      if (signal?.aborted) return new Map<string, OHLCV[]>();
      console.warn('[TrackedScreener] warm history unavailable', error);
      return new Map<string, OHLCV[]>();
    });

    const fundamentalsPromise = fetchScreenerFundamentals(allSymbols, signal, forceRefresh, (fundamentals) => {
      if (signal.aborted || generation !== loadGenerationRef.current) return;
      setRows((current) => current.map((row) => {
        const fund = fundamentals[row.symbol];
        if (!fund) return row;
        return {
          ...row,
          marketCap: fund.marketCap ?? row.marketCap,
          peRatio: fund.peRatio ?? row.peRatio,
          eps: fund.eps ?? row.eps,
          epsGrowthYoY: fund.epsGrowthYoY ?? row.epsGrowthYoY,
          dividendYield: fund.dividendYield ?? row.dividendYield,
          sector: row.sector && row.sector !== 'Unknown'
            ? row.sector
            : (fund.industry ? normalizeStockSector(fund.industry) : row.sector),
        };
      }));
    }).then((complete) => {
      if (manageStatusFlags && !complete && !signal.aborted && generation === loadGenerationRef.current) {
        toast.warning('Some screener fundamentals could not be loaded.');
      }
    });

    await quotesPromise;
    if (signal.aborted || generation !== loadGenerationRef.current) return { quoteCoverage, requestedQuotes };

    const warmHistory = await warmHistoryPromise;
    if (signal.aborted || generation !== loadGenerationRef.current) return { quoteCoverage, requestedQuotes };
    setChartHistory((current) => new Map([...current, ...warmHistory]));

    // Bound the work triggered by a warm-store outage. User-added instruments
    // get first access to the fallback budget.
    const missing = symbolEntries.filter(([symbol]) => !warmHistory.has(symbol));
    const isPrioritized = (symbol: string, fallbackSource: ScreenerResult['source']) =>
      (badgeSourceRef.current.get(symbol) ?? fallbackSource) !== 'curated';
    const fallbackSymbols = new Set([
      ...missing.filter(([symbol, entry]) => isPrioritized(symbol, entry.source)),
      ...missing.filter(([symbol, entry]) => !isPrioritized(symbol, entry.source)),
    ].slice(0, MAX_HISTORY_FALLBACKS).map(([symbol]) => symbol));
    const historyEntries = symbolEntries.filter(([symbol]) => warmHistory.has(symbol) || fallbackSymbols.has(symbol));
    const availableHistory = new Set(warmHistory.keys());
    const batchSize = 8;
    for (let i = 0; i < historyEntries.length; i += batchSize) {
      if (signal.aborted || generation !== loadGenerationRef.current) return { quoteCoverage, requestedQuotes };
      await yieldScreenerWork(signal);
      const batch = historyEntries.slice(i, i + batchSize);
      const batchResults = await Promise.all(
        batch.map(async ([sym, meta]): Promise<{
          row: ScreenerResult;
          averageVolume20: number | null;
          bars: OHLCV[];
        } | null> => {
          try {
            const warmBars = warmHistory.get(sym);
            const bars = warmBars
              ? warmBars
              : await fetchBarsCached(sym, '1D', now - 400 * DAY_SECONDS, now, signal).catch(() => []);

            if (signal.aborted || bars.length === 0) return null;
            const resolvedType = classifyInstrument(sym);
            const tech = calculateScreenerTechnicals(bars, {
              symbol: sym,
              nowMs: now * 1000,
              assetType: resolvedType !== 'unknown' ? resolvedType : undefined,
            });
            const instrumentType = tech.instrumentType;
            const isCrypto = instrumentType === 'crypto';
            const dir = DIRECTORY_BY_SYMBOL.get(sym);
            const sector =
              (dir ? SECTOR_MAP[dir.sector] : null) ||
              fallbackSector(sym, meta.name || dir?.name || sym, instrumentType);

            return { row: {
              symbol: sym,
              name: meta.name || dir?.name || sym,
              source: badgeSourceRef.current.get(sym) ?? meta.source,
              instrumentType,
              price: tech.price,
              change: tech.change,
              changePercent: tech.changePercent,
              volume: tech.volume,
              relativeVolume: tech.relativeVolume,
              rsi14: tech.rsi14,
              sma50: tech.sma50,
              sma200: tech.sma200,
              smaRelationship: tech.smaRelationship,
              freshCrossover: tech.freshCrossover,
              distanceFrom52WeekHigh: tech.distanceFrom52WeekHigh,
              distanceFrom52WeekLow: tech.distanceFrom52WeekLow,
              marketCap: CURATED_BASELINE_MARKET_CAPS[sym] ?? null,
              peRatio: null,
              eps: null,
              epsGrowthYoY: null,
              dividendYield: null,
              sector,
              exchange: dir?.exchange ?? inferredExchange(sym, instrumentType),
              currency: currencyForSymbol(sym, isCrypto ? 'crypto' : 'stock'),
              perf1W: tech.perf1W,
              perf1M: tech.perf1M,
              perf3M: tech.perf3M,
              perf6M: tech.perf6M,
              perf1Y: tech.perf1Y,
              volatility: tech.volatility,
              technicalRating: tech.technicalRating,
              completedThrough: tech.completedThrough,
              freshness: tech.freshness,
            }, averageVolume20: tech.averageVolume20, bars };
          } catch {
            return null;
          }
        })
      );
      if (signal.aborted || generation !== loadGenerationRef.current) return { quoteCoverage, requestedQuotes };
      const completedBatch = batchResults.filter((result): result is NonNullable<typeof result> => result !== null);
      for (const { row } of completedBatch) availableHistory.add(row.symbol);
      startTransition(() => {
        setRows((current) => {
          if (signal.aborted || generation !== loadGenerationRef.current) return current;
          const next = new Map(current.map((row) => [row.symbol, row]));
          completedBatch.forEach(({ row, averageVolume20 }) => {
            if (averageVolume20 != null) averageVolumesRef.current.set(row.symbol, averageVolume20);
            const existing = next.get(row.symbol);
            const resolvedSource = badgeSourceRef.current.get(row.symbol) ?? row.source;
            if (!existing || !liveQuoteSymbolsRef.current.has(row.symbol)) {
              next.set(row.symbol, {
                ...row,
                source: resolvedSource,
                marketCap: existing?.marketCap ?? row.marketCap,
                peRatio: existing?.peRatio ?? row.peRatio,
                eps: existing?.eps ?? row.eps,
                epsGrowthYoY: existing?.epsGrowthYoY ?? row.epsGrowthYoY,
                dividendYield: existing?.dividendYield ?? row.dividendYield,
                sector: row.sector === 'Unknown' ? (existing?.sector ?? row.sector) : row.sector,
              });
              return;
            }
            next.set(row.symbol, {
              ...row,
              source: resolvedSource,
              price: existing.price,
              change: existing.change,
              changePercent: existing.changePercent,
              volume: existing.volume,
              currency: existing.currency,
              exchange: existing.exchange,
              name: existing.name,
              marketCap: existing.marketCap ?? row.marketCap,
              peRatio: existing.peRatio ?? row.peRatio,
              eps: existing.eps ?? row.eps,
              epsGrowthYoY: existing.epsGrowthYoY ?? row.epsGrowthYoY,
              dividendYield: existing.dividendYield ?? row.dividendYield,
              sector: row.sector === 'Unknown' && existing.sector !== 'Unknown'
                ? existing.sector
                : row.sector,
              relativeVolume: existing.volume != null && averageVolume20
                ? Number((existing.volume / averageVolume20).toFixed(2))
                : row.relativeVolume,
            });
          });
          return [...next.values()];
        });
        setChartHistory((current) => {
          if (signal.aborted || generation !== loadGenerationRef.current) return current;
          const next = new Map(current);
          completedBatch.forEach(({ row, bars }) => {
            if (bars.length > 0) next.set(row.symbol, bars);
          });
          return next;
        });
      });
    }

    if (manageStatusFlags && !signal.aborted && generation === loadGenerationRef.current) {
      setHistoryLimited(availableHistory.size < symbolEntries.length);
    }
    await fundamentalsPromise;
    return { quoteCoverage, requestedQuotes };
  }, [applyQuotes]);

  // Quotes arrive first; history and fundamentals enrich the visible rows later.
  const loadLiveData = useCallback(async (forceRefresh = false) => {
    loadControllerRef.current?.abort();
    extraControllerRef.current?.abort();
    const controller = new AbortController();
    loadControllerRef.current = controller;
    const { signal } = controller;
    const generation = ++loadGenerationRef.current;
    setLoading(true);
    setEnriching(true);
    setQuoteLoadFailed(false);
    setHistoryLimited(false);
    let quoteCoverage = 0;
    let requestedQuotes = 0;
    liveQuoteSymbolsRef.current = new Set();
    averageVolumesRef.current = new Map();
    if (!forceRefresh) {
      setChartHistory(new Map());
    }
    try {
      const symbolEntries = initialEntriesRef.current;
      requestedQuotes = symbolEntries.length;
      loadedUniverseSymbolsRef.current = new Set(symbolEntries.map(([symbol]) => symbol));

      setRows((current) => {
        const next = new Map(current.map((row) => [row.symbol, row]));
        return symbolEntries.map(([symbol, meta]) => {
          const existing = next.get(symbol);
          return existing ? { ...existing, source: meta.source } : emptyRow(symbol, meta.name, meta.source);
        });
      });

      const result = await enrichEntries(symbolEntries, {
        signal,
        generation,
        forceRefresh,
        manageStatusFlags: true,
      });
      quoteCoverage = result.quoteCoverage;
      requestedQuotes = result.requestedQuotes;
    } catch (err) {
      if (!signal.aborted) {
        if (generation === loadGenerationRef.current) setQuoteLoadFailed(true);
        console.warn('[TrackedScreener] background refresh error', err);
      }
    } finally {
      if (!signal.aborted && generation === loadGenerationRef.current) {
        setLoading(false);
        setEnriching(false);
      }
      if (loadControllerRef.current === controller) loadControllerRef.current = null;
    }
    if (!signal.aborted && generation === loadGenerationRef.current) return { quoteCoverage, requestedQuotes };
  }, [enrichEntries]);

  const handleManualRefresh = useCallback(async () => {
    if (isManualRefreshing) return;
    setIsManualRefreshing(true);
    const minSpinPromise = new Promise((resolve) => setTimeout(resolve, 1000));
    try {
      const [refreshed] = await Promise.all([
        loadLiveData(true),
        minSpinPromise,
      ]);
      if (!refreshed || refreshed.requestedQuotes === 0) return;
      if (refreshed.quoteCoverage > 0 && refreshed.quoteCoverage === refreshed.requestedQuotes) {
        toast.success('Quotes refreshed', { id: 'screener-refresh' });
      } else if (refreshed.quoteCoverage > 0) {
        toast.warning(`Refreshed ${refreshed.quoteCoverage} of ${refreshed.requestedQuotes} quotes`, { id: 'screener-refresh' });
      } else {
        toast.error('No quotes could be refreshed', { id: 'screener-refresh' });
      }
    } catch {
      toast.error('Failed to refresh market data', { id: 'screener-refresh' });
    } finally {
      setIsManualRefreshing(false);
    }
  }, [loadLiveData, isManualRefreshing]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchScreenerPresets(controller.signal).then((nextPresets) => {
      if (!controller.signal.aborted) setPresets(nextPresets);
    }).catch((error) => { if (!controller.signal.aborted) console.warn('[TrackedScreener] saved filters unavailable', error); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    badgeSourceRef.current = badgeSourceBySymbol;
    setRows((current) => {
      const currentBySymbol = new Map(current.map((row) => [row.symbol, row]));
      let changed = current.length !== initialEntries.length;
      const next = initialEntries.map(([symbol, meta]) => {
        const nextSource = badgeSourceBySymbol.get(symbol) ?? 'curated';
        const existing = currentBySymbol.get(symbol);
        if (!existing) {
          changed = true;
          return emptyRow(symbol, meta.name, nextSource);
        }
        if (existing.source !== nextSource) {
          changed = true;
          return { ...existing, source: nextSource };
        }
        return existing;
      });
      return changed ? next : current;
    });
  }, [badgeSourceBySymbol, initialEntries]);

  useEffect(() => {
    void loadLiveData();
    return () => {
      loadGenerationRef.current += 1;
      loadControllerRef.current?.abort();
      extraControllerRef.current?.abort();
    };
  }, [loadLiveData]);

  useEffect(() => {
    if (loadedUniverseSymbolsRef.current.size === 0) return;

    const currentEntries = initialEntriesRef.current;
    const currentSymbols = new Set(currentEntries.map(([symbol]) => symbol));
    const removedSymbols: string[] = [];
    for (const symbol of loadedUniverseSymbolsRef.current) {
      if (!currentSymbols.has(symbol)) {
        removedSymbols.push(symbol);
      }
    }
    if (removedSymbols.length > 0) {
      for (const symbol of removedSymbols) {
        loadedUniverseSymbolsRef.current.delete(symbol);
        liveQuoteSymbolsRef.current.delete(symbol);
        averageVolumesRef.current.delete(symbol);
      }
      setChartHistory((current) => {
        let changed = false;
        const next = new Map(current);
        for (const symbol of removedSymbols) {
          if (next.delete(symbol)) changed = true;
        }
        return changed ? next : current;
      });
    }

    const addedEntries = currentEntries.filter(
      ([symbol]) => !loadedUniverseSymbolsRef.current.has(symbol),
    );
    extraControllerRef.current?.abort();
    if (addedEntries.length === 0) {
      extraControllerRef.current = null;
      return;
    }

    const controller = new AbortController();
    extraControllerRef.current = controller;
    const generation = loadGenerationRef.current;
    for (const [symbol] of addedEntries) {
      loadedUniverseSymbolsRef.current.add(symbol);
    }

    let finished = false;
    void enrichEntries(addedEntries, {
      signal: controller.signal,
      generation,
      forceRefresh: false,
      manageStatusFlags: false,
    })
      .then(() => {
        finished = !controller.signal.aborted;
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          console.warn('[TrackedScreener] incremental extra-symbol refresh error', error);
        }
      })
      .finally(() => {
        if (extraControllerRef.current === controller) {
          extraControllerRef.current = null;
        }
      });

    return () => {
      controller.abort();
      if (!finished) {
        for (const [symbol] of addedEntries) {
          loadedUniverseSymbolsRef.current.delete(symbol);
        }
      }
    };
  }, [extraUniverseKey, enrichEntries]);

  const handleSort = (field: keyof ScreenerResult) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(false); // default descending for financial metrics
    }
  };

  const filtered = useMemo(() => {
    return rows
      .filter((row) => {
        const matchesQuery =
          !query ||
          row.symbol.toUpperCase().includes(query.toUpperCase()) ||
          row.name.toUpperCase().includes(query.toUpperCase());

        const matchesSector =
          selectedSector === 'All sectors' ||
          row.sector?.toLowerCase() === selectedSector.toLowerCase();

        const matchesRsi = rsiMax >= 100 || (row.rsi14 != null && row.rsi14 < rsiMax);
        return matchesQuery && matchesSector && matchesRsi;
      })
      .sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (valA == null && valB == null) return 0;
        if (valA == null) return 1;
        if (valB == null) return -1;

        if (typeof valA === 'number' && typeof valB === 'number') {
          return sortAsc ? valA - valB : valB - valA;
        }
        return sortAsc
          ? String(valA).localeCompare(String(valB))
          : String(valB).localeCompare(String(valA));
      });
  }, [rows, query, selectedSector, rsiMax, sortField, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / TABLE_PAGE_SIZE));
  const currentPage = Math.min(tablePage, pageCount - 1);
  const visibleRows = filtered.slice(currentPage * TABLE_PAGE_SIZE, (currentPage + 1) * TABLE_PAGE_SIZE);
  useEffect(() => { setTablePage(0); }, [query, selectedSector, rsiMax, sortField, sortAsc]);

  useEffect(() => {
    const syncFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };

    document.addEventListener('fullscreenchange', syncFullscreenState);
    return () => document.removeEventListener('fullscreenchange', syncFullscreenState);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement === containerRef.current) {
        await document.exitFullscreen();
      } else if (!document.fullscreenElement) {
        await containerRef.current?.requestFullscreen();
      }
    } catch {
      // The browser can reject fullscreen when it is unavailable or blocked.
      // `fullscreenchange` remains the single source of truth for the UI state.
    }
  };

  const handleRowClick = (symbol: string) => {
    if (onSelectSymbol) return onSelectSymbol(symbol);
    router.push(`/stocks/${encodeURIComponent(symbol)}`);
  };

  const filterControls = (<div className="border-b border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] px-2.5 py-2.5 sm:px-4 sm:py-3">
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {/* Symbol Search */}
          <div className="relative flex min-w-0 w-full sm:w-56 md:w-64 lg:w-72 items-center">
            <Search className="absolute left-2.5 h-3.5 w-3.5 text-text-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ticker or name..."
              className="h-8.5 w-full rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)] pl-8 pr-2.5 text-[11px] text-text-primary outline-none transition-colors placeholder:text-text-muted focus:border-amber-500/40 sm:text-xs"
            />
          </div>

          {/* Sector Selector */}
          <Select value={selectedSector} onValueChange={(val) => setSelectedSector(val)}>
            <SelectTrigger
              className="h-8.5 w-auto inline-flex items-center gap-2 rounded-xl neu-btn border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] px-3 text-[11px] sm:text-xs font-semibold text-text-primary hover:text-accent-ink transition-all active:scale-[0.98] shadow-xs cursor-pointer focus:ring-0 focus:border-amber-500/40 [&>svg]:size-3.5 [&>svg]:text-text-muted [&>svg]:opacity-80"
              aria-label="Filter by Sector"
            >
              <SelectValue placeholder="All sectors" />
            </SelectTrigger>
            <SelectContent className="border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] neu-card rounded-2xl text-text-primary shadow-2xl p-1.5 min-w-[13rem] z-[100] max-h-72">
              <SelectGroup>
                <SelectLabel className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Sectors
                </SelectLabel>
                {sectorOptions.map((s) => (
                  <SelectItem
                    key={s}
                    value={s}
                    className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all"
                  >
                    {s}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          {/* Preset Selector */}
          <Select value={selectedPreset} onValueChange={handlePresetChange}>
            <SelectTrigger
              className="h-8.5 w-auto inline-flex items-center gap-2 rounded-xl neu-btn border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] px-3 text-[11px] sm:text-xs font-semibold text-text-primary hover:text-accent-ink transition-all active:scale-[0.98] shadow-xs cursor-pointer focus:ring-0 focus:border-amber-500/40 [&>svg]:size-3.5 [&>svg]:text-text-muted [&>svg]:opacity-80"
              aria-label="Select Preset Filter"
            >
              <SelectValue placeholder="Top Market Cap" />
            </SelectTrigger>
            <SelectContent className="border border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] neu-card rounded-2xl text-text-primary shadow-2xl p-1.5 min-w-[14rem] z-[100] max-h-72">
              <SelectGroup>
                <SelectLabel className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Preset Filters
                </SelectLabel>
                <SelectItem value="marketcap" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all">
                  Top Market Cap
                </SelectItem>
                <SelectItem value="gainers" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all">
                  Top Gainers (%)
                </SelectItem>
                <SelectItem value="losers" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all">
                  Top Losers (%)
                </SelectItem>
                <SelectItem value="volume" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all">
                  Highest Volume
                </SelectItem>
                <SelectItem value="relvol" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all">
                  High Relative Volume
                </SelectItem>
                <SelectItem value="oversold" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all">
                  RSI Oversold (&lt;30)
                </SelectItem>
                <SelectItem value="dividend" className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all">
                  High Dividend Yield
                </SelectItem>
              </SelectGroup>
              {presets.length > 0 && (
                <SelectGroup>
                  <SelectLabel className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted border-t border-[var(--neu-rim-dark)]/50 mt-1 pt-1.5">
                    Saved Presets
                  </SelectLabel>
                  {presets.map((p) => (
                    <SelectItem
                      key={p.id}
                      value={p.id}
                      className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/70 focus:bg-[var(--neu-surface-raised)] transition-all"
                    >
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              )}
            </SelectContent>
          </Select>

          {/* Save Preset Button */}
          <button
            type="button"
            className="h-8.5 min-w-0 px-3 rounded-xl neu-btn border border-[var(--neu-rim-dark)] text-xs font-semibold text-text-secondary hover:text-text-primary transition-all active:scale-[0.98] cursor-pointer inline-flex items-center gap-1.5 shrink-0"
            onClick={async () => {
              const name = window.prompt('Name this screener preset:');
              if (!name) return;
              const res = await saveScreenerPreset(name, {
                query,
                rsiMax,
                relationship: 'all',
                sort: String(sortField),
              });
              if (res.success) {
                const nextPresets = await fetchScreenerPresets();
                setPresets(nextPresets);
                const created = nextPresets.find((p) => p.name === name);
                if (created) setSelectedPreset(created.id);
                toast.success('Preset saved');
              } else {
                toast.error(res.error);
              }
            }}
          >
            <Bookmark className="h-3.5 w-3.5 shrink-0 text-text-muted" />
            <span className="truncate sm:hidden">Save</span>
            <span className="hidden truncate sm:inline">Save Preset</span>
          </button>

          {rsiMax < 100 && (
            <button
              type="button"
              onClick={() => setRsiMax(100)}
              className="h-8.5 min-w-0 rounded-xl neu-btn border border-amber-500/40 bg-amber-500/10 px-2.5 text-[11px] font-bold text-amber-500 active:scale-95 cursor-pointer"
            >
              RSI &lt; {rsiMax} ×
            </button>
          )}

          {/* Symbol Count Header */}
          <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2 sm:ml-auto border-t sm:border-0 border-[var(--neu-rim-dark)]/60 pt-2 sm:pt-0 text-xs font-semibold text-text-muted">
            <span className="text-[10px] font-normal text-text-muted">
              <span className="sm:hidden">Swipe for more columns →</span>
              <span className="hidden sm:inline">Tracked universe</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="uppercase text-[10px] font-mono tracking-wider text-text-muted">Symbols</span>
              <span className="neu-pill-inset px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold text-accent-ink border border-[var(--neu-rim-dark)]">
                {filtered.length}
              </span>
            </span>
          </div>
        </div>
      </div>);

  return (
    <div
      ref={containerRef}
      className={`${embedded ? styles.screener : ""} flex w-full flex-col overflow-hidden ${
        isFullscreen
          ? 'h-dvh rounded-none bg-background p-2 sm:p-4'
          : 'neu-card border-x-0 sm:border border-[var(--neu-rim)] rounded-none sm:rounded-3xl shadow-2xl bg-[var(--neu-surface)]'
      }`}
    >
      {quoteLoadFailed && <MarketPanelFeedback onRetry={handleManualRefresh}>Some quotes are unavailable. Showing the available data.</MarketPanelFeedback>}
      {historyLimited && <p role="status" className="border-b border-hairline px-3 py-2 text-xs text-text-muted">Technical history is incomplete. Available indicators are shown.</p>}
      {/* ─────────────────────────────────────────────────────────────
          1. TOP NAVIGATION BAR (TradingView View Toggles & Tabs)
          ───────────────────────────────────────────────────────────── */}
      {embedded ? <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-hairline px-2">
        <select aria-label="Stock screener metrics" value={activeTab} onChange={(event) => setActiveTab(event.target.value as ScreenerTab)} className="h-6 min-w-0 rounded border border-hairline bg-surface-1 px-1 text-[10px]">{TABS.map((tab) => <option key={tab.id} value={tab.id}>{tab.label}</option>)}</select>
        <select aria-label="Stock screener display" value={viewMode} onChange={(event) => setViewMode(event.target.value as ViewMode)} className="h-6 min-w-0 rounded border border-hairline bg-surface-1 px-1 text-[10px]"><option value="table">Table</option><option value="chart">Charts</option><option value="heatmap">Heatmap</option></select>
        <span className="flex-1" />
        <Popover><PopoverTrigger asChild><button type="button" aria-label="Stock screener filters" className="p-1 text-text-muted"><SlidersHorizontal className="h-3.5 w-3.5" /></button></PopoverTrigger><PopoverContent align="end" className={`max-h-[70dvh] w-[min(380px,calc(100vw-2rem))] overflow-auto bg-surface-1 p-2 ${styles.screenerFilters}`}>{filterControls}</PopoverContent></Popover>
        <button type="button" aria-label="Refresh stock screener" onClick={() => void handleManualRefresh()} disabled={isManualRefreshing} className="p-1 text-text-muted"><RefreshCw className={`h-3.5 w-3.5 ${isManualRefreshing ? 'animate-spin' : ''}`} /></button>
      </div> : <div className="flex flex-col border-b border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] px-2 py-2 sm:px-4 sm:py-2.5 lg:flex-row lg:items-center lg:justify-between lg:gap-3 rounded-none sm:rounded-t-2xl shadow-xs">
        <div className="flex min-w-0 flex-col gap-2.5 lg:flex-row lg:items-center">
          {/* View Toggles (Table / Chart / Heatmap) */}
          <div className="flex items-center justify-between gap-2 lg:contents">
            <div className="flex shrink-0 items-center rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)] p-1 gap-1 shadow-inner">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'table' ? 'neu-convex text-accent-ink font-bold shadow-xs' : 'text-text-muted hover:text-text-primary'
                }`}
                title="Table view"
              >
                <TableIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('chart')}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'chart' ? 'neu-convex text-accent-ink font-bold shadow-xs' : 'text-text-muted hover:text-text-primary'
                }`}
                title="Chart overview"
              >
                <LineChart className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('heatmap')}
                className={`p-1.5 rounded-lg transition-all ${
                  viewMode === 'heatmap' ? 'neu-convex text-accent-ink font-bold shadow-xs' : 'text-text-muted hover:text-text-primary'
                }`}
                title="Heatmap view"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-1.5 lg:hidden">
              <button
                type="button"
                onClick={() => void handleManualRefresh()}
                disabled={isManualRefreshing}
                className={`group relative flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--neu-rim-dark)] transition-all active:scale-95 cursor-pointer disabled:cursor-not-allowed ${
                  isManualRefreshing
                    ? 'neu-btn-active !text-amber-500 shadow-inner'
                    : 'neu-btn text-text-muted hover:text-text-primary'
                }`}
                title={isManualRefreshing ? 'Refreshing screener data...' : 'Refresh data'}
                aria-label="Refresh screener data"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${
                    isManualRefreshing
                      ? 'animate-spin text-amber-500 dark:text-amber-400'
                      : 'group-active:rotate-180 transition-transform duration-300'
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex h-8 w-8 items-center justify-center rounded-xl neu-btn border border-[var(--neu-rim-dark)] text-text-muted hover:text-text-primary cursor-pointer active:scale-95 transition-all"
                title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Open fullscreen'}
              >
                {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {viewMode === 'table' && (
            <>
              <div className="mx-1 hidden h-5 w-px shrink-0 bg-[var(--neu-rim-dark)] lg:block" />

              {/* Table column groups */}
              <div className="grid w-full grid-cols-5 gap-1 rounded-xl neu-inset-sm border border-[var(--neu-rim-dark)] p-1 lg:flex lg:w-auto lg:items-center">
                {TABS.map((tab) => {
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      type="button"
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`min-w-0 rounded-lg px-2 py-1.5 text-[10px] font-semibold transition-all sm:text-xs lg:px-3.5 lg:py-1.5 text-center ${
                        isActive
                          ? 'neu-convex text-accent-ink font-bold shadow-xs'
                          : 'text-text-muted hover:text-text-primary hover:bg-[var(--neu-surface-raised)]/40'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Right Tools (Refresh & Fullscreen) */}
        <div className="ml-auto hidden shrink-0 items-center gap-1.5 lg:flex">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={isManualRefreshing}
            className={`group relative flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--neu-rim-dark)] transition-all active:scale-95 cursor-pointer disabled:cursor-not-allowed ${
              isManualRefreshing
                ? 'neu-btn-active !text-amber-500 shadow-inner'
                : 'neu-btn text-text-muted hover:text-text-primary'
            }`}
            title={isManualRefreshing ? 'Refreshing screener data...' : 'Refresh data'}
            aria-label="Refresh screener data"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                isManualRefreshing
                  ? 'animate-spin text-amber-500 dark:text-amber-400'
                  : 'group-active:rotate-180 transition-transform duration-300'
              }`}
            />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="flex h-8 w-8 items-center justify-center rounded-xl neu-btn border border-[var(--neu-rim-dark)] text-text-muted hover:text-text-primary cursor-pointer active:scale-95 transition-all"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Open fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      }
      {/* ─────────────────────────────────────────────────────────────
          2. FILTER & SEARCH SUBHEADER
          ───────────────────────────────────────────────────────────── */}
      {!embedded && filterControls}

      {/* ─────────────────────────────────────────────────────────────
          3. SCREENER TABLE (TradingView Layout)
          ───────────────────────────────────────────────────────────── */}
      {viewMode === 'table' && (
        <div className={embedded ? styles.screenerBody : "custom-scrollbar min-h-[420px] max-h-[72dvh] touch-pan-x touch-pan-y overflow-auto overscroll-contain md:min-h-[500px] md:max-h-[750px]"}>
          <table aria-busy={loading} className="w-full min-w-max whitespace-nowrap border-separate border-spacing-0 text-left text-[10px] sm:text-xs [&_tbody_td]:border-b [&_tbody_td]:border-[var(--neu-rim-dark)]/40 [&_td]:px-2 [&_td]:py-2.5 [&_th]:px-2 [&_th]:py-3 sm:[&_td]:px-4 sm:[&_td]:py-3 sm:[&_th]:px-4 sm:[&_th]:py-3.5">
            <thead className="sticky top-0 z-20 bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] border-b border-[var(--neu-rim-dark)] text-text-muted font-semibold uppercase tracking-wider text-[11px] select-none shadow-xs">
              <tr>
                {/* 1. Sticky Symbol Column */}
                <th
                  className="sticky left-0 z-30 min-w-[160px] cursor-pointer border-r border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] text-left font-semibold text-text-primary transition-colors hover:text-accent-ink sm:min-w-[260px] lg:min-w-[280px]"
                  onClick={() => handleSort('symbol')}
                >
                  <div className="flex items-center gap-1.5">
                    <span>Symbol</span>
                    {sortField === 'symbol' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                  </div>
                </th>

                {/* 2. Price */}
                <th
                  className="min-w-[76px] text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors"
                  onClick={() => handleSort('price')}
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Price</span>
                    {sortField === 'price' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                  </div>
                </th>

                {/* 3. Chg % */}
                <th
                  className="min-w-[64px] text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors"
                  onClick={() => handleSort('changePercent')}
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Chg %</span>
                    {sortField === 'changePercent' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                  </div>
                </th>

                {/* OVERVIEW TAB COLUMNS */}
                {activeTab === 'overview' && (
                  <>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('volume')}>
                      <div className="flex items-center justify-end gap-1">
                        <span>Vol</span>
                        {sortField === 'volume' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('relativeVolume')}>
                      <div className="flex items-center justify-end gap-1">
                        <span>Rel vol</span>
                        {sortField === 'relativeVolume' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('marketCap')}>
                      <div className="flex items-center justify-end gap-1">
                        <span>Mkt cap</span>
                        {sortField === 'marketCap' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('peRatio')}>
                      <div className="flex items-center justify-end gap-1">
                        <span>P/E</span>
                        {sortField === 'peRatio' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('eps')}>
                      <div className="flex items-center justify-end gap-1">
                        <span>EPS dil TTM</span>
                        {sortField === 'eps' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('dividendYield')}>
                      <div className="flex items-center justify-end gap-1">
                        <span>Div yield % TTM</span>
                        {sortField === 'dividendYield' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </div>
                    </th>
                    <th className="px-4 py-3 text-left font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('sector')}>
                      <div className="flex items-center gap-1">
                        <span>Sector</span>
                        {sortField === 'sector' && (sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                      </div>
                    </th>
                  </>
                )}

                {/* PERFORMANCE TAB COLUMNS */}
                {activeTab === 'performance' && (
                  <>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('perf1W')}>1W %</th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('perf1M')}>1M %</th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('perf3M')}>3M %</th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('perf6M')}>6M %</th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('perf1Y')}>1Y %</th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('distanceFrom52WeekHigh')}>52W High dist</th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('volatility')}>Volatility</th>
                    <th className="px-4 py-3 text-left font-semibold">Sector</th>
                  </>
                )}

                {/* TECHNICALS TAB COLUMNS */}
                {activeTab === 'technicals' && (
                  <>
                    <th className="px-4 py-3 text-center font-semibold" title="WOWS trend score derived from completed-bar RSI and SMA state">WOWS trend</th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('rsi14')}>RSI (14)</th>
                    <th className="px-4 py-3 text-right font-semibold">SMA 50</th>
                    <th className="px-4 py-3 text-right font-semibold">SMA 200</th>
                    <th className="px-4 py-3 text-center font-semibold">SMA State</th>
                    <th className="px-4 py-3 text-right font-semibold">52W High</th>
                    <th className="px-4 py-3 text-left font-semibold">Sector</th>
                  </>
                )}

                {/* VALUATION TAB COLUMNS */}
                {activeTab === 'valuation' && (
                  <>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('marketCap')}>Mkt cap</th>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('peRatio')}>P/E</th>
                    <th className="px-4 py-3 text-right font-semibold">EPS dil TTM</th>
                    <th className="px-4 py-3 text-right font-semibold">Div yield %</th>
                    <th className="px-4 py-3 text-right font-semibold">52W High dist</th>
                    <th className="px-4 py-3 text-right font-semibold">52W Low dist</th>
                    <th className="px-4 py-3 text-left font-semibold">Sector</th>
                  </>
                )}

                {/* DIVIDENDS TAB COLUMNS */}
                {activeTab === 'dividends' && (
                  <>
                    <th className="px-4 py-3 text-right font-semibold cursor-pointer hover:bg-surface-2 transition-colors" onClick={() => handleSort('dividendYield')}>Div yield % TTM</th>
                    <th className="px-4 py-3 text-right font-semibold">P/E</th>
                    <th className="px-4 py-3 text-right font-semibold">Mkt cap</th>
                    <th className="px-4 py-3 text-left font-semibold">Sector</th>
                  </>
                )}

                {/* Action Column */}
                <th className="pr-4 py-3 text-right font-semibold w-12">+</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[var(--neu-rim-dark)]/40">
              {visibleRows.map((row) => {
                const chg = formatPercent(row.changePercent);
                const fundamentalsNotApplicable = row.instrumentType === 'future' || row.symbol.endsWith('=F');
                return (
                  <tr
                    key={row.symbol}
                    onClick={() => handleRowClick(row.symbol)}
                    className="group cursor-pointer border-b border-[var(--neu-rim-dark)]/40 hover:bg-[var(--neu-surface-raised)]/60 dark:hover:bg-[var(--neu-surface-raised)]/40 transition-colors"
                  >
                    <td className="sticky left-0 z-10 min-w-[160px] border-r border-[var(--neu-rim-dark)]/50 bg-[var(--neu-surface)] transition-colors group-hover:bg-[var(--neu-surface-raised)]/90 sm:min-w-[260px] lg:min-w-[280px]">
                      <div className="flex items-center gap-2.5 sm:gap-3 py-1">
                        <div className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--neu-rim)] bg-gradient-to-br from-[var(--neu-surface-raised)] to-[var(--neu-surface)] p-0.5 shadow-xs group-hover:scale-105 group-hover:border-accent-ink/40 transition-all">
                          <SymbolIcon symbol={row.symbol} type={row.instrumentType === 'crypto' ? 'crypto' : 'stock'} size={24} className="sm:size-7" />
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 overflow-hidden">
                          <div className="flex flex-wrap items-center gap-1.5 pr-2">
                            <span className="font-mono text-xs font-bold text-text-primary transition-colors group-hover:text-accent-ink sm:text-[13px] shrink-0">
                              {row.symbol}
                            </span>
                            {row.exchange && (
                              <span className="neu-inset-sm px-1.5 py-0.2 rounded text-[8.5px] font-mono font-medium text-text-muted border border-[var(--neu-rim-dark)] hidden sm:inline-flex shrink-0 uppercase">
                                {row.exchange}
                              </span>
                            )}
                            <span className="hidden rounded-md neu-inset-sm px-1.5 py-0.2 text-[8px] font-mono font-bold tracking-wider text-text-muted min-[430px]:inline-flex shrink-0 border border-[var(--neu-rim-dark)]">
                              {instrumentKind(row)}
                            </span>
                            {row.source !== 'curated' && (
                              <span className="hidden sm:inline-flex shrink-0"><SourceBadge source={row.source} /></span>
                            )}
                          </div>
                          {row.name !== row.symbol && (
                            <span className="max-w-[112px] truncate text-[10px] text-text-muted sm:max-w-[170px] sm:text-[11px] lg:max-w-[210px] font-medium">
                              {row.name}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Price */}
                    <td className="px-4 py-3 text-right font-mono font-medium text-text-primary">
                      {row.price != null ? (
                        <span>
                          {row.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          <span className="ml-1 hidden font-sans text-[10px] text-text-muted sm:inline">{row.currency ?? 'USD'}</span>
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>

                    {/* Change % */}
                    <td className={`px-4 py-3 text-right font-mono ${chg.color}`}>
                      {chg.text}
                    </td>

                    {/* OVERVIEW CELLS */}
                    {activeTab === 'overview' && (
                      <>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">
                          {formatVolume(row.volume)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">
                          {row.relativeVolume != null ? row.relativeVolume.toFixed(2) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">
                          <span>
                            {fundamentalsNotApplicable ? 'N/A' : formatCompactUSD(row.marketCap)}
                            {row.marketCap && <span className="text-[10px] text-text-muted ml-1 font-sans">USD</span>}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">
                          {fundamentalsNotApplicable ? 'N/A' : row.peRatio != null ? row.peRatio.toFixed(2) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">
                          {fundamentalsNotApplicable ? 'N/A' : row.eps != null ? (
                            <span>
                              {row.eps.toFixed(2)}
                              <span className="text-[10px] text-text-muted ml-1 font-sans">{row.currency ?? 'USD'}</span>
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">
                          {fundamentalsNotApplicable ? 'N/A' : row.dividendYield != null ? `${row.dividendYield.toFixed(2)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-left"><SectorBadge sector={row.sector} /></td>
                      </>
                    )}

                    {/* PERFORMANCE CELLS */}
                    {activeTab === 'performance' && (
                      <>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.perf1W).color}`}>{formatPercent(row.perf1W).text}</td>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.perf1M).color}`}>{formatPercent(row.perf1M).text}</td>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.perf3M).color}`}>{formatPercent(row.perf3M).text}</td>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.perf6M).color}`}>{formatPercent(row.perf6M).text}</td>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.perf1Y).color}`}>{formatPercent(row.perf1Y).text}</td>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.distanceFrom52WeekHigh, false).color}`}>{formatPercent(row.distanceFrom52WeekHigh, false).text}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{row.volatility != null ? `${row.volatility.toFixed(1)}%` : '—'}</td>
                        <td className="px-4 py-3 text-left"><SectorBadge sector={row.sector} /></td>
                      </>
                    )}

                    {/* TECHNICALS CELLS */}
                    {activeTab === 'technicals' && (
                      <>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                              row.technicalRating === 'Strong bullish'
                                ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                                : row.technicalRating === 'Bullish'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                : row.technicalRating === 'Strong bearish'
                                ? 'bg-rose-500/15 text-rose-500 border border-rose-500/30'
                                : row.technicalRating === 'Bearish'
                                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                : 'bg-surface-3 text-text-muted'
                            }`}
                          >
                            {row.technicalRating}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{row.rsi14 != null ? row.rsi14.toFixed(1) : '—'}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{row.sma50 != null ? row.sma50.toFixed(2) : '—'}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{row.sma200 != null ? row.sma200.toFixed(2) : '—'}</td>
                        <td className="px-4 py-3 text-center text-[11px] text-text-muted">{row.freshCrossover || row.smaRelationship}</td>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.distanceFrom52WeekHigh, false).color}`}>{formatPercent(row.distanceFrom52WeekHigh, false).text}</td>
                        <td className="px-4 py-3 text-left"><SectorBadge sector={row.sector} /></td>
                      </>
                    )}

                    {/* VALUATION CELLS */}
                    {activeTab === 'valuation' && (
                      <>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{fundamentalsNotApplicable ? 'N/A' : formatCompactUSD(row.marketCap)}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{fundamentalsNotApplicable ? 'N/A' : row.peRatio != null ? row.peRatio.toFixed(2) : '—'}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{fundamentalsNotApplicable ? 'N/A' : row.eps != null ? row.eps.toFixed(2) : '—'}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{fundamentalsNotApplicable ? 'N/A' : row.dividendYield != null ? `${row.dividendYield.toFixed(2)}%` : '—'}</td>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.distanceFrom52WeekHigh, false).color}`}>{formatPercent(row.distanceFrom52WeekHigh, false).text}</td>
                        <td className={`px-4 py-3 text-right font-mono ${formatPercent(row.distanceFrom52WeekLow, false).color}`}>{formatPercent(row.distanceFrom52WeekLow, false).text}</td>
                        <td className="px-4 py-3 text-left"><SectorBadge sector={row.sector} /></td>
                      </>
                    )}

                    {/* DIVIDENDS CELLS */}
                    {activeTab === 'dividends' && (
                      <>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{row.dividendYield != null ? `${row.dividendYield.toFixed(2)}%` : '—'}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{row.peRatio != null ? row.peRatio.toFixed(2) : '—'}</td>
                        <td className="px-4 py-3 text-right font-mono text-text-primary">{formatCompactUSD(row.marketCap)}</td>
                        <td className="px-4 py-3 text-left"><SectorBadge sector={row.sector} /></td>
                      </>
                    )}

                    {/* Quick Action Button (prevent row click propagation) */}
                    <td className="pr-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1 opacity-70 group-hover:opacity-100 transition-opacity">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="neu-btn h-7 w-7 p-0 rounded-lg border border-[var(--neu-rim-dark)] text-text-muted hover:text-accent-ink transition-all"
                          title="Add to Watchlist"
                          onClick={async () => {
                            const res = await addToWatchlist(row.symbol, row.name);
                            if (res.success) toast.success(`${row.symbol} added to watchlist`);
                            else toast.error(res.error);
                          }}
                        >
                          <Star className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {filtered.length === 0 && !loading && (
            <div className="p-16 text-center text-sm text-text-muted">
              No matching stocks found for your query and filters.
            </div>
          )}
        </div>
      )}

      {viewMode === 'chart' && (
        <div className={embedded ? styles.screenerBody : ''}><ScreenerChartGrid rows={filtered} histories={chartHistory} onOpen={handleRowClick} /></div>
      )}

      {viewMode === 'heatmap' && (
        <ScreenerHeatmap
          embedded={embedded}
          rows={filtered}
          onOpen={handleRowClick}
          metric={activeTab}
          onMetricChange={(newMetric) => setActiveTab(newMetric)}
        />
      )}

      {/* ─────────────────────────────────────────────────────────────
          6. FOOTER BAR
          ───────────────────────────────────────────────────────────── */}
      <div className={embedded ? "flex min-h-7 shrink-0 items-center gap-1 border-t border-hairline px-2 text-[9px] text-text-muted" : "flex flex-col gap-1 border-t border-[var(--neu-rim-dark)] bg-gradient-to-b from-[var(--neu-surface)] to-[var(--neu-surface-raised)] px-3 py-2 text-[10px] text-text-muted sm:px-4 sm:text-xs lg:flex-row lg:items-center lg:justify-between rounded-none sm:rounded-b-2xl"}>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>{viewMode === 'table' ? `${filtered.length ? currentPage * TABLE_PAGE_SIZE + 1 : 0}–${Math.min((currentPage + 1) * TABLE_PAGE_SIZE, filtered.length)} of ${filtered.length} symbols` : `${filtered.length} symbols`}</span>
          {enriching && <span role="status" title="Loading indicators and fundamentals" className="text-accent-ink font-medium">{embedded ? "· Enriching…" : "· Loading indicators and fundamentals…"}</span>}
          {!embedded && <span className="hidden sm:inline">· Click any ticker to open analysis</span>}
        </div>
        {viewMode === 'table' && pageCount > 1 && <div className="ml-auto flex shrink-0 items-center gap-1" aria-label="Stock screener pages">
          <button type="button" aria-label="Previous stocks" disabled={currentPage === 0} onClick={() => setTablePage(currentPage - 1)} className="rounded px-1.5 py-0.5 hover:bg-surface-3 disabled:opacity-30">‹</button>
          <span className="font-mono">{currentPage + 1}/{pageCount}</span>
          <button type="button" aria-label="Next stocks" disabled={currentPage >= pageCount - 1} onClick={() => setTablePage(currentPage + 1)} className="rounded px-1.5 py-0.5 hover:bg-surface-3 disabled:opacity-30">›</button>
        </div>}
        <div className={embedded ? "hidden" : "hidden text-[11px] text-text-muted sm:inline"}>
          Technicals use completed daily bars · provider fields may be unavailable
        </div>
      </div>
    </div>
  );
}
