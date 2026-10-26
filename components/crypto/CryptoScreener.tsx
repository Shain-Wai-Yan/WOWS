'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Search,
  RefreshCw,
  Maximize2,
  Minimize2,
  ArrowUp,
  ArrowDown,
  Star,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { SlidersHorizontal } from 'lucide-react';
import styles from '@/components/workstation/WorkstationPanels.module.css';
import SymbolLogo from '@/components/SymbolLogo';
import { useWatchlist } from '@/components/WatchlistProvider';
import {
  CryptoScreenerRow,
  CryptoScreenerTab,
  CRYPTO_CATEGORIES,
  CryptoCategory,
  formatCryptoPercent,
  formatCryptoScreenerPrice,
} from '@/lib/market-engine/crypto-screener';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const PRESET_OPTIONS = [
  { value: 'marketcap', label: 'Market Cap' },
  { value: 'gainers', label: 'Top Gainers' },
  { value: 'losers', label: 'Top Losers' },
  { value: 'volume', label: 'Highest Vol' },
  { value: 'fdv', label: 'Highest FDV' },
  { value: '7dgainers', label: 'Top 7d' },
] as const;

type SortField =
  | 'name'
  | 'price'
  | 'change24h'
  | 'change1h'
  | 'change7d'
  | 'marketCap'
  | 'fdv'
  | 'availableCoins'
  | 'totalCoins'
  | 'tradedVolume'
  | 'high24h'
  | 'low24h'
  | 'athChangePercent';

export default function CryptoScreener({ onSelectSymbol, embedded = false }: { onSelectSymbol?: (symbol: string) => void; embedded?: boolean }) {
  const [rows, setRows] = useState<CryptoScreenerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  // Tabs and Controls
  const [tab, setTab] = useState<CryptoScreenerTab>('overview');
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CryptoCategory>('All categories');
  const [preset, setPreset] = useState<string>('marketcap');

  // Sorting
  const [sortField, setSortField] = useState<SortField>('marketCap');
  const [sortAsc, setSortAsc] = useState(false);

  // Pagination
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState(1);

  // Fullscreen
  const containerRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<AbortController | null>(null);
  const requestGenerationRef = useRef(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Watchlist
  const watchlist = useWatchlist();

  const loadData = useCallback(async (isRefresh = false) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const generation = ++requestGenerationRef.current;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setLoadFailed(false);

    try {
      const res = await fetch('/api/crypto/screener', {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      if (Array.isArray(json.data) && generation === requestGenerationRef.current) {
        setRows(json.data);
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        console.warn('[CryptoScreener] Failed to fetch data:', err);
        if (generation === requestGenerationRef.current) setLoadFailed(true);
        toast.error('Failed to load cryptocurrency screener data.');
      }
    } finally {
      if (generation === requestGenerationRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadData();
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- invalidates whichever request is current at cleanup time
      requestGenerationRef.current++;
      requestRef.current?.abort();
    };
  }, [loadData]);

  // Fullscreen Handler
  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Filter & Sort Logic
  const filteredAndSorted = useMemo(() => {
    let result = [...rows];

    // Search query
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      result = result.filter(
        (r) => r.name.toLowerCase().includes(q) || r.symbol.toLowerCase().includes(q),
      );
    }

    // Category
    if (selectedCategory !== 'All categories') {
      result = result.filter((r) => r.category === selectedCategory);
    }

    // Sort
    result.sort((a, b) => {
      let valA: number | string | null = null;
      let valB: number | string | null = null;

      switch (sortField) {
        case 'name':
          valA = a.name.toLowerCase();
          valB = b.name.toLowerCase();
          break;
        case 'price':
          valA = a.price;
          valB = b.price;
          break;
        case 'change24h':
          valA = a.change24h;
          valB = b.change24h;
          break;
        case 'change1h':
          valA = a.change1h ?? -9999;
          valB = b.change1h ?? -9999;
          break;
        case 'change7d':
          valA = a.change7d ?? -9999;
          valB = b.change7d ?? -9999;
          break;
        case 'marketCap':
          valA = a.marketCap;
          valB = b.marketCap;
          break;
        case 'fdv':
          valA = a.fdv ?? 0;
          valB = b.fdv ?? 0;
          break;
        case 'availableCoins':
          valA = a.availableCoins ?? 0;
          valB = b.availableCoins ?? 0;
          break;
        case 'totalCoins':
          valA = a.totalCoins ?? 0;
          valB = b.totalCoins ?? 0;
          break;
        case 'tradedVolume':
          valA = a.tradedVolume;
          valB = b.tradedVolume;
          break;
        case 'high24h':
          valA = a.high24h ?? 0;
          valB = b.high24h ?? 0;
          break;
        case 'low24h':
          valA = a.low24h ?? 0;
          valB = b.low24h ?? 0;
          break;
        case 'athChangePercent':
          valA = a.athChangePercent ?? -999;
          valB = b.athChangePercent ?? -999;
          break;
        default:
          valA = a.marketCap;
          valB = b.marketCap;
      }

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }

      const numA = Number(valA);
      const numB = Number(valB);
      return sortAsc ? numA - numB : numB - numA;
    });

    return result;
  }, [rows, query, selectedCategory, sortField, sortAsc]);

  // Pagination calculation
  const totalMatches = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalMatches / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedRows = useMemo(() => {
    if (pageSize >= 1000) return filteredAndSorted;
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredAndSorted.slice(start, start + pageSize);
  }, [filteredAndSorted, safeCurrentPage, pageSize]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      // Default price, marketCap, volume, change to descending
      setSortAsc(field === 'name');
    }
    setCurrentPage(1);
  };

  const handlePresetChange = (value: string) => {
    setPreset(value);
    setCurrentPage(1);
    switch (value) {
      case 'gainers':
        setSortField('change24h');
        setSortAsc(false);
        break;
      case 'losers':
        setSortField('change24h');
        setSortAsc(true);
        break;
      case 'volume':
        setSortField('tradedVolume');
        setSortAsc(false);
        break;
      case 'fdv':
        setSortField('fdv');
        setSortAsc(false);
        break;
      case '7dgainers':
        setSortField('change7d');
        setSortAsc(false);
        break;
      case 'marketcap':
      default:
        setSortField('marketCap');
        setSortAsc(false);
        break;
    }
  };

  const filterControls = (<div className="border-b border-[var(--neu-rim-dark)] bg-[var(--neu-surface)] px-2 sm:px-4 py-2 shrink-0">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2.5 w-full">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-1 min-w-0">
            {/* 1. Search Input */}
            <div className="relative flex-1 min-w-[70px] sm:max-w-xs">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search coin..."
                className="h-7.5 sm:h-8 w-full rounded-xl neu-inset-sm pl-7.5 sm:pl-8 pr-2 text-[11px] sm:text-xs text-text-primary outline-none transition-colors placeholder:text-text-muted border-none truncate"
              />
            </div>

            {/* 2. Preset Selector */}
            <Select value={preset} onValueChange={handlePresetChange}>
              <SelectTrigger
                className="h-7.5 sm:h-8 w-auto min-w-[96px] xs:min-w-[114px] sm:min-w-[124px] inline-flex items-center justify-between gap-1.5 sm:gap-2 rounded-xl neu-btn border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-2.5 sm:px-3 text-[11px] sm:text-xs font-semibold text-text-secondary hover:text-text-primary transition-all active:scale-[0.98] shadow-xs cursor-pointer focus:ring-0 [&>svg]:size-3 sm:[&>svg]:size-3.5 [&>svg]:text-text-muted [&>svg]:opacity-80 shrink-0"
                aria-label="Preset filter"
              >
                <SelectValue placeholder="Market Cap" />
              </SelectTrigger>
              <SelectContent className="border border-[var(--neu-rim-dark)] bg-surface-1 neu-card rounded-2xl text-text-primary shadow-2xl p-1.5 min-w-[11.5rem] z-[100] max-h-72">
                <SelectGroup>
                  <SelectLabel className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Preset Filters
                  </SelectLabel>
                  {PRESET_OPTIONS.map((opt) => (
                    <SelectItem
                      key={opt.value}
                      value={opt.value}
                      className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-surface-2 focus:bg-surface-2 focus:text-text-primary transition-all"
                    >
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            {/* 3. Category Dropdown */}
            <Select
              value={selectedCategory}
              onValueChange={(val) => {
                setSelectedCategory(val as CryptoCategory);
                setCurrentPage(1);
              }}
            >
              <SelectTrigger
                className="h-7.5 sm:h-8 w-auto min-w-[96px] xs:min-w-[110px] sm:min-w-[126px] inline-flex items-center justify-between gap-1.5 sm:gap-2 rounded-xl neu-btn border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-2.5 sm:px-3 text-[11px] sm:text-xs font-semibold text-text-secondary hover:text-text-primary transition-all active:scale-[0.98] shadow-xs cursor-pointer focus:ring-0 [&>svg]:size-3 sm:[&>svg]:size-3.5 [&>svg]:text-text-muted [&>svg]:opacity-80 shrink-0"
                aria-label="Category filter"
              >
                <SelectValue placeholder="All categories" />
              </SelectTrigger>
              <SelectContent className="border border-[var(--neu-rim-dark)] bg-surface-1 neu-card rounded-2xl text-text-primary shadow-2xl p-1.5 min-w-[13rem] z-[100] max-h-72">
                <SelectGroup>
                  <SelectLabel className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Categories
                  </SelectLabel>
                  {CRYPTO_CATEGORIES.map((cat) => (
                    <SelectItem
                      key={cat}
                      value={cat}
                      className="rounded-xl px-2.5 py-1.5 text-xs font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-surface-2 focus:bg-surface-2 focus:text-text-primary transition-all"
                    >
                      {cat}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          {/* Match Count Indicator (Desktop) */}
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-text-muted shrink-0 ml-auto">
            <span className="text-[10px] text-text-muted hidden md:inline">Universe: 250 Top Assets</span>
            <span className="font-mono text-[10px] sm:text-[11px] font-semibold text-text-secondary neu-inset-sm px-2 py-0.5 rounded-lg">
              {totalMatches} {totalMatches === 1 ? 'MATCH' : 'MATCHES'}
            </span>
          </div>
        </div>
      </div>);

  return (
    <div
      ref={containerRef}
      className={`${embedded ? styles.screener : ""} ${
        isFullscreen
          ? 'fixed inset-0 z-50 rounded-none bg-[var(--neu-surface)] h-screen max-h-screen overflow-hidden'
          : 'neu-card rounded-none sm:rounded-3xl border-x-0 sm:border overflow-hidden flex flex-col w-full'
      }`}
    >
      {/* ─────────────────────────────────────────────────────────────
          1. HEADER WITH TABS & TOOLS
          ───────────────────────────────────────────────────────────── */}
      {embedded ? <div className="flex h-9 shrink-0 items-center gap-2 border-b border-hairline px-2">
        <select aria-label="Crypto screener view" value={tab} onChange={(event) => setTab(event.target.value as CryptoScreenerTab)} className="h-6 rounded border border-hairline bg-surface-1 px-1 text-[10px]"><option value="overview">Overview</option><option value="performance">Performance</option><option value="valuation">Valuation</option></select>
        <span className="min-w-0 flex-1 truncate text-[9px] text-text-muted">{totalMatches} matches</span>
        <Popover><PopoverTrigger asChild><button type="button" aria-label="Crypto screener filters" className="p-1 text-text-muted"><SlidersHorizontal className="h-3.5 w-3.5" /></button></PopoverTrigger><PopoverContent align="end" className={`w-[min(380px,calc(100vw-2rem))] bg-surface-1 p-2 ${styles.screenerFilters}`}>{filterControls}</PopoverContent></Popover>
        <button type="button" aria-label="Refresh crypto screener" onClick={() => void loadData(true)} disabled={refreshing} className="p-1 text-text-muted"><RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /></button>
      </div> : <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 border-b border-[var(--neu-rim-dark)] px-3.5 py-2.5 sm:px-5 sm:py-3.5 bg-gradient-to-b from-[var(--neu-surface-raised)] to-[var(--neu-surface)] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <h2 className="text-sm sm:text-base font-bold tracking-tight text-text-primary">
              Crypto Screener
            </h2>
            <div className="live-indicator shrink-0" title="Live multi-exchange pricing active" />
            <span className="sm:hidden font-mono text-[10px] text-text-muted neu-inset-sm px-1.5 py-0.5 rounded-md">
              {totalMatches}
            </span>
          </div>
          {/* Mobile-only quick action buttons */}
          <div className="flex sm:hidden items-center gap-1.5">
            <button
              onClick={() => void loadData(true)}
              disabled={refreshing}
              className="flex h-7.5 w-7.5 items-center justify-center rounded-xl neu-btn text-text-muted hover:text-text-primary transition-all disabled:opacity-50"
              title="Refresh market data"
            >
              <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`} />
            </button>
            <button
              onClick={toggleFullscreen}
              className="flex h-7.5 w-7.5 items-center justify-center rounded-xl neu-btn text-text-muted hover:text-text-primary transition-all"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            </button>
          </div>
        </div>

        {/* Right Tools & Tabs */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto">
          {/* Tabs: compact segmented control */}
          <div className="flex items-center neu-inset-sm rounded-xl p-0.5 text-[11px] sm:text-xs flex-1 sm:flex-none justify-between sm:justify-start">
            <button
              onClick={() => setTab('overview')}
              className={`rounded-lg px-2.5 py-1 sm:px-3 sm:py-1 font-medium transition-all ${
                tab === 'overview'
                  ? 'neu-convex text-text-primary shadow-xs font-semibold'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setTab('performance')}
              className={`rounded-lg px-2.5 py-1 sm:px-3 sm:py-1 font-medium transition-all ${
                tab === 'performance'
                  ? 'neu-convex text-text-primary shadow-xs font-semibold'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              Performance
            </button>
            <button
              onClick={() => setTab('valuation')}
              className={`rounded-lg px-2.5 py-1 sm:px-3 sm:py-1 font-medium transition-all ${
                tab === 'valuation'
                  ? 'neu-convex text-text-primary shadow-xs font-semibold'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              Valuation
            </button>
          </div>

          {/* Desktop action buttons */}
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              onClick={() => void loadData(true)}
              disabled={refreshing}
              className="flex h-8 w-8 items-center justify-center rounded-xl neu-btn text-text-muted hover:text-text-primary transition-all disabled:opacity-50"
              title="Refresh market data"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`} />
            </button>
            <button
              onClick={toggleFullscreen}
              className="flex h-8 w-8 items-center justify-center rounded-xl neu-btn text-text-muted hover:text-text-primary transition-all"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      }

      {/* ─────────────────────────────────────────────────────────────
          2. FILTER & SEARCH SUBHEADER (All 3 in one single line on small screen)
          ───────────────────────────────────────────────────────────── */}
      {!embedded && filterControls}

      {/* ─────────────────────────────────────────────────────────────
          3. SCREENER TABLE (Matching TradingView Reference)
          ───────────────────────────────────────────────────────────── */}
      <div className={embedded ? "flex flex-1 min-h-0 flex-col" : "p-2 sm:p-3 flex-1 min-h-0 flex flex-col"}>
        <div className={embedded ? "flex flex-1 min-h-0 flex-col overflow-hidden" : "neu-well rounded-xl sm:rounded-2xl p-1 overflow-hidden flex-1 min-h-0 flex flex-col"}>
          <div
            className={`${embedded ? styles.screenerBody : ""} custom-scrollbar touch-pan-x touch-pan-y overflow-auto overscroll-contain rounded-lg sm:rounded-xl ${
              isFullscreen || embedded ? 'flex-1 min-h-0' : 'min-h-[380px] max-h-[72dvh]'
            }`}
          >
            <table className="w-full min-w-max border-separate border-spacing-0 text-left text-xs [&_tbody_td]:border-b [&_tbody_td]:border-[var(--neu-rim-dark)]/30 [&_td]:px-2.5 [&_td]:py-2 sm:[&_td]:px-4 sm:[&_td]:py-2.5 [&_th]:px-2.5 [&_th]:py-2 sm:[&_th]:px-4 sm:[&_th]:py-2.5">
              <thead className="sticky top-0 z-20 bg-[var(--neu-surface-raised)] border-b border-[var(--neu-rim-dark)] text-text-muted font-semibold select-none text-[11px] uppercase tracking-wider">
                <tr>
                  {/* 1. NAME Column (Sticky Left) */}
                  <th
                    className={`sticky left-0 z-30 min-w-[135px] sm:min-w-[185px] cursor-pointer border-r border-[var(--neu-rim-dark)]/40 bg-[var(--neu-surface-raised)] text-left transition-colors hover:bg-[var(--neu-surface)] ${
                      sortField === 'name' ? 'text-blue-600 dark:text-blue-400' : 'text-text-muted'
                    }`}
                onClick={() => handleSort('name')}
              >
                <div className="relative pb-1">
                  <div className="flex items-center gap-1.5">
                    <span>NAME</span>
                    {sortField === 'name' && (
                      sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                    )}
                  </div>
                  <div className="text-[9px] font-normal font-mono text-text-muted lowercase normal-case tracking-normal">
                    {totalMatches} matches
                  </div>
                  {sortField === 'name' && (
                    <div className="absolute -bottom-2.5 sm:-bottom-3 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-500 rounded-full" />
                  )}
                </div>
              </th>

              {/* OVERVIEW TAB COLUMNS (TradingView Reference Layout) */}
              {tab === 'overview' && (
                <>
                  {/* MKT CAP */}
                  <th
                    className={`relative text-right cursor-pointer transition-colors hover:bg-surface-2 ${
                      sortField === 'marketCap' ? 'text-blue-600 dark:text-blue-400' : 'text-text-muted'
                    }`}
                    onClick={() => handleSort('marketCap')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>MKT CAP</span>
                      {sortField === 'marketCap' && (
                        sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      )}
                    </div>
                    {sortField === 'marketCap' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-500 rounded-full" />
                    )}
                  </th>

                  {/* FD MKT CAP */}
                  <th
                    className={`relative text-right cursor-pointer transition-colors hover:bg-surface-2 ${
                      sortField === 'fdv' ? 'text-blue-600 dark:text-blue-400' : 'text-text-muted'
                    }`}
                    onClick={() => handleSort('fdv')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>FD MKT CAP</span>
                      {sortField === 'fdv' && (
                        sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      )}
                    </div>
                    {sortField === 'fdv' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-500 rounded-full" />
                    )}
                  </th>

                  {/* PRICE */}
                  <th
                    className={`relative text-right cursor-pointer transition-colors hover:bg-surface-2 ${
                      sortField === 'price' ? 'text-blue-600 dark:text-blue-400' : 'text-text-muted'
                    }`}
                    onClick={() => handleSort('price')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>PRICE</span>
                      {sortField === 'price' && (
                        sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      )}
                    </div>
                    {sortField === 'price' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-500 rounded-full" />
                    )}
                  </th>

                  {/* AVAIL COINS */}
                  <th
                    className={`relative text-right cursor-pointer transition-colors hover:bg-surface-2 ${
                      sortField === 'availableCoins' ? 'text-blue-600 dark:text-blue-400' : 'text-text-muted'
                    }`}
                    onClick={() => handleSort('availableCoins')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>AVAIL COINS</span>
                      {sortField === 'availableCoins' && (
                        sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      )}
                    </div>
                    {sortField === 'availableCoins' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-500 rounded-full" />
                    )}
                  </th>

                  {/* TOTAL COINS */}
                  <th
                    className={`relative text-right cursor-pointer transition-colors hover:bg-surface-2 ${
                      sortField === 'totalCoins' ? 'text-blue-600 dark:text-blue-400' : 'text-text-muted'
                    }`}
                    onClick={() => handleSort('totalCoins')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>TOTAL COINS</span>
                      {sortField === 'totalCoins' && (
                        sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      )}
                    </div>
                    {sortField === 'totalCoins' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-500 rounded-full" />
                    )}
                  </th>

                  {/* TRADED VOL */}
                  <th
                    className={`relative text-right cursor-pointer transition-colors hover:bg-surface-2 ${
                      sortField === 'tradedVolume' ? 'text-blue-600 dark:text-blue-400' : 'text-text-muted'
                    }`}
                    onClick={() => handleSort('tradedVolume')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>TRADED VOL</span>
                      {sortField === 'tradedVolume' && (
                        sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      )}
                    </div>
                    {sortField === 'tradedVolume' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-500 rounded-full" />
                    )}
                  </th>

                  {/* CHG % */}
                  <th
                    className={`relative text-right cursor-pointer transition-colors hover:bg-surface-2 ${
                      sortField === 'change24h' ? 'text-blue-600 dark:text-blue-400' : 'text-text-muted'
                    }`}
                    onClick={() => handleSort('change24h')}
                  >
                    <div className="flex items-center justify-end gap-1">
                      <span>CHG %</span>
                      {sortField === 'change24h' && (
                        sortAsc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      )}
                    </div>
                    {sortField === 'change24h' && (
                      <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-500 rounded-full" />
                    )}
                  </th>
                </>
              )}

              {/* PERFORMANCE TAB COLUMNS */}
              {tab === 'performance' && (
                <>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('price')}>PRICE</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('change1h')}>1H CHG %</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('change24h')}>24H CHG %</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('change7d')}>7D CHG %</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('high24h')}>24H HIGH</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('low24h')}>24H LOW</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('athChangePercent')}>ATH DIST %</th>
                </>
              )}

              {/* VALUATION TAB COLUMNS */}
              {tab === 'valuation' && (
                <>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('price')}>PRICE</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('marketCap')}>MKT CAP</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('fdv')}>FD MKT CAP</th>
                  <th className="text-right">FDV / MCAP</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('availableCoins')}>AVAIL COINS</th>
                  <th className="text-right cursor-pointer hover:bg-surface-2" onClick={() => handleSort('totalCoins')}>TOTAL COINS</th>
                  <th className="text-right">CIRCULATING %</th>
                </>
              )}

              {/* Action Column */}
              <th className="w-10 text-center text-text-muted font-normal">
                <Star className="h-3.5 w-3.5 mx-auto" />
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--neu-rim-dark)]/30">
            {loading ? (
              // Loading Skeleton
              Array.from({ length: 12 }).map((_, i) => (
                <tr key={i} className="animate-pulse bg-[var(--neu-surface)]">
                  <td className="sticky left-0 bg-[var(--neu-surface)] border-r border-[var(--neu-rim-dark)]/40 py-2.5 px-2.5 sm:px-3">
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-6 rounded-full bg-surface-3 shrink-0" />
                      <div className="space-y-1 flex-1">
                        <div className="h-3 w-20 rounded bg-surface-3" />
                        <div className="h-2 w-10 rounded bg-surface-3" />
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right"><div className="h-3 w-16 ml-auto rounded bg-surface-3" /></td>
                  <td className="py-2.5 px-3 text-right"><div className="h-3 w-16 ml-auto rounded bg-surface-3" /></td>
                  <td className="py-2.5 px-3 text-right"><div className="h-3 w-16 ml-auto rounded bg-surface-3" /></td>
                  <td className="py-2.5 px-3 text-right"><div className="h-3 w-16 ml-auto rounded bg-surface-3" /></td>
                  <td className="py-2.5 px-3 text-right"><div className="h-3 w-16 ml-auto rounded bg-surface-3" /></td>
                  <td className="py-2.5 px-3 text-right"><div className="h-3 w-16 ml-auto rounded bg-surface-3" /></td>
                  <td className="py-2.5 px-3 text-right"><div className="h-3 w-12 ml-auto rounded bg-surface-3" /></td>
                  <td className="py-2.5 px-2 text-center"><div className="h-4 w-4 mx-auto rounded bg-surface-3" /></td>
                </tr>
              ))
            ) : loadFailed && rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="h-48 text-center text-xs text-text-muted">
                  <div className="flex flex-col items-center gap-3">
                    <span>Market screener data is temporarily unavailable.</span>
                    <button type="button" onClick={() => void loadData(true)} className="neu-btn rounded-xl px-3.5 py-1.5 font-semibold text-text-secondary hover:text-text-primary">
                      Try again
                    </button>
                  </div>
                </td>
              </tr>
            ) : paginatedRows.length > 0 ? (
              paginatedRows.map((row) => {
                const chg24 = formatCryptoPercent(row.change24h);
                const chg1h = formatCryptoPercent(row.change1h);
                const chg7d = formatCryptoPercent(row.change7d);
                const athDist = formatCryptoPercent(row.athChangePercent);
                const pairSymbol = row.symbol.includes('-') || row.symbol.endsWith('USDT') ? row.symbol : `${row.symbol}-USDT`;
                const isWatched = (watchlist?.isWatched?.(row.symbol) || watchlist?.isWatched?.(pairSymbol)) ?? false;

                // Circulating % and FDV/MCap
                const circPercent = row.totalCoins && row.availableCoins && row.totalCoins > 0
                  ? Math.min(100, (row.availableCoins / row.totalCoins) * 100).toFixed(1) + '%'
                  : '—';
                const fdvRatio = row.marketCap > 0 && row.fdv
                  ? (row.fdv / row.marketCap).toFixed(2) + 'x'
                  : '—';

                return (
                  <tr
                    key={row.id}
                    className="group bg-[var(--neu-surface)] even:bg-[var(--neu-surface-inset)]/30 hover:bg-[var(--neu-surface-raised)] transition-colors"
                  >
                    {/* NAME Column */}
                    <td className="sticky left-0 z-10 border-r border-[var(--neu-rim-dark)]/40 bg-[var(--neu-surface)] transition-colors group-hover:bg-[var(--neu-surface-raised)] py-2 px-2.5 sm:px-3">
                      <Link
                        href={`/crypto/${encodeURIComponent(row.symbol.toLowerCase())}`}
                        onClick={(event) => { if (onSelectSymbol && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onSelectSymbol(`${row.symbol.toUpperCase()}/USDT`); } }}
                        className="flex items-center gap-2 min-w-0"
                      >
                        <SymbolLogo
                          symbol={row.symbol}
                          size="sm"
                          circular
                          logoUrl={row.logoUrl}
                        />
                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-text-primary group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors text-xs truncate max-w-[105px] sm:max-w-[135px]">
                              {row.name}
                            </span>
                            <span className="text-text-muted text-[10px] font-mono shrink-0">
                              {row.symbol}
                            </span>
                          </div>
                          {row.category && (
                            <span className="text-[9px] text-text-muted font-medium tracking-tight">
                              {row.category}
                            </span>
                          )}
                        </div>
                      </Link>
                    </td>

                    {/* OVERVIEW TAB DATA (TV Layout) */}
                    {tab === 'overview' && (
                      <>
                        <td className="text-right font-mono font-medium text-text-secondary text-xs">
                          {row.marketCapFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {row.fdvFormatted}
                        </td>
                        <td className="text-right font-mono font-medium text-text-primary text-xs">
                          {row.priceFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {row.availableCoinsFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {row.totalCoinsFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {row.tradedVolumeFormatted}
                        </td>
                        <td className={`text-right font-mono text-xs ${chg24.color}`}>
                          {chg24.text}
                        </td>
                      </>
                    )}

                    {/* PERFORMANCE TAB DATA */}
                    {tab === 'performance' && (
                      <>
                        <td className="text-right font-mono text-text-primary text-xs">
                          {row.priceFormatted}
                        </td>
                        <td className={`text-right font-mono text-xs ${chg1h.color}`}>
                          {chg1h.text}
                        </td>
                        <td className={`text-right font-mono text-xs ${chg24.color}`}>
                          {chg24.text}
                        </td>
                        <td className={`text-right font-mono text-xs ${chg7d.color}`}>
                          {chg7d.text}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {formatCryptoScreenerPrice(row.high24h)}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {formatCryptoScreenerPrice(row.low24h)}
                        </td>
                        <td className={`text-right font-mono text-xs ${athDist.color}`}>
                          {athDist.text}
                        </td>
                      </>
                    )}

                    {/* VALUATION TAB DATA */}
                    {tab === 'valuation' && (
                      <>
                        <td className="text-right font-mono text-text-primary text-xs">
                          {row.priceFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {row.marketCapFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {row.fdvFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {fdvRatio}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {row.availableCoinsFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {row.totalCoinsFormatted}
                        </td>
                        <td className="text-right font-mono text-text-secondary text-xs">
                          {circPercent}
                        </td>
                      </>
                    )}

                    {/* Action Column: Watchlist Star */}
                    <td className="text-center py-2 px-2">
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          if (watchlist?.toggle) {
                            watchlist.toggle(pairSymbol, row.name);
                          }
                        }}
                        className={`tap-target flex h-6 w-6 items-center justify-center rounded transition-colors mx-auto ${
                          isWatched
                            ? 'text-amber-400 hover:text-amber-300'
                            : 'text-text-muted hover:text-text-primary opacity-60 group-hover:opacity-100'
                        }`}
                        title={isWatched ? `Remove ${pairSymbol} from watchlist` : `Add ${pairSymbol} to watchlist`}
                      >
                        <Star className={`h-3.5 w-3.5 ${isWatched ? 'fill-amber-400' : ''}`} />
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={9} className="py-12 text-center text-text-muted text-xs">
                  No cryptocurrencies match your search filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </div>

      {/* ─────────────────────────────────────────────────────────────
          4. PAGINATION FOOTER
          ───────────────────────────────────────────────────────────── */}
      {embedded ? <div className="flex h-7 shrink-0 items-center justify-between border-t border-hairline px-2 text-[10px] text-text-muted"><span>{totalMatches} assets · {safeCurrentPage}/{Math.max(1, totalPages)}</span><div className="flex gap-3"><button type="button" aria-label="Previous crypto page" disabled={safeCurrentPage <= 1} onClick={() => setCurrentPage((value) => Math.max(1, value - 1))} className="disabled:opacity-30"><ChevronLeft className="h-3.5 w-3.5" /></button><button type="button" aria-label="Next crypto page" disabled={safeCurrentPage >= totalPages} onClick={() => setCurrentPage((value) => Math.min(totalPages, value + 1))} className="disabled:opacity-30"><ChevronRight className="h-3.5 w-3.5" /></button></div></div> : <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[var(--neu-rim-dark)] px-4 py-3 bg-gradient-to-b from-[var(--neu-surface)] to-[var(--neu-surface-raised)] text-xs text-text-muted shrink-0">
        {/* Page size toggle */}
        <div className="flex items-center gap-2">
          <span className="text-text-muted text-xs">Show rows:</span>
          <Select
            value={String(pageSize)}
            onValueChange={(val) => {
              setPageSize(Number(val));
              setCurrentPage(1);
            }}
          >
            <SelectTrigger
              className="h-7.5 w-auto min-w-[72px] inline-flex items-center justify-between gap-1.5 rounded-xl neu-btn border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-2.5 text-xs font-mono font-medium text-text-primary hover:text-accent-ink transition-all active:scale-[0.98] shadow-xs cursor-pointer focus:ring-0 [&>svg]:size-3 [&>svg]:text-text-muted [&>svg]:opacity-80"
              aria-label="Rows per page"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="border border-[var(--neu-rim-dark)] bg-surface-1 neu-card rounded-2xl text-text-primary shadow-2xl p-1.5 min-w-[7.5rem] z-[100]">
              <SelectGroup>
                {[
                  { value: '25', label: '25' },
                  { value: '50', label: '50' },
                  { value: '100', label: '100' },
                  { value: '250', label: '250 (All)' },
                ].map((item) => (
                  <SelectItem
                    key={item.value}
                    value={item.value}
                    className="rounded-xl px-2.5 py-1 text-xs font-mono font-medium cursor-pointer text-text-secondary hover:text-text-primary hover:bg-surface-2 focus:bg-surface-2 focus:text-text-primary transition-all"
                  >
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
          <span className="text-text-muted font-mono text-[11px] ml-1.5">
            Showing {paginatedRows.length > 0 ? (safeCurrentPage - 1) * pageSize + 1 : 0}–
            {Math.min(safeCurrentPage * pageSize, totalMatches)} of {totalMatches}
          </span>
        </div>

        {/* Page buttons */}
        {totalPages > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safeCurrentPage <= 1}
              className="flex h-7.5 w-7.5 items-center justify-center rounded-lg neu-btn text-text-secondary hover:text-text-primary transition-all disabled:opacity-40 disabled:pointer-events-none"
              title="Previous Page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="font-mono text-xs px-2 text-text-secondary">
              Page {safeCurrentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safeCurrentPage >= totalPages}
              className="flex h-7.5 w-7.5 items-center justify-center rounded-lg neu-btn text-text-secondary hover:text-text-primary transition-all disabled:opacity-40 disabled:pointer-events-none"
              title="Next Page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
      }
    </div>
  );
}
