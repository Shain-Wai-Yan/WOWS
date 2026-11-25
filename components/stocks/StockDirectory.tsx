'use client';

import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Globe2, Search } from 'lucide-react';
import SymbolLogo from '@/components/SymbolLogo';
import { cn } from '@/lib/utils';
import type { DirectoryEntry, Exchange, ExchangeCode, RegionId, Sector, SectorId } from '@/lib/seo/symbol-universe';
import DirectoryStockPicker from './DirectoryStockPicker';

export interface SectorGroup {
  sector: Sector;
  entries: DirectoryEntry[];
}

export interface ExchangeGroup {
  exchange: Exchange;
  entries: DirectoryEntry[];
  status?: { isOpen: boolean; label: string; detail: string } | null;
}

const buttonClass = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-text-secondary hover:bg-surface-2 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink disabled:opacity-40 disabled:hover:bg-transparent';

function DirectorySelect({ label, value, onChange, children }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="relative min-w-0">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full cursor-pointer appearance-none truncate rounded-lg border border-hairline-strong bg-surface-1 pl-2.5 pr-7 text-sm font-medium text-text-secondary focus-visible:outline-2 focus-visible:outline-accent-ink sm:pl-3"
      >
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-2.5 top-3.5 size-3.5 text-text-muted" />
    </label>
  );
}

function CompanyCard({ entry, detail, sector }: { entry: DirectoryEntry; detail?: string; sector?: string }) {
  return (
    <li className="min-w-0">
      <Link
        href={`/stocks/${entry.symbol}`}
        prefetch={false}
        style={{ '--company-sector-color': `var(--sector-${entry.sector})` } as CSSProperties}
        className="group neu-card-interactive relative flex h-full min-h-16 items-center gap-3 overflow-hidden rounded-2xl border border-hairline bg-surface-1 py-2.5 pl-4 pr-3 transition-colors hover:border-hairline-strong focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-ink"
      >
        <span aria-hidden className="absolute inset-y-2.5 left-1.5 w-1 rounded-full bg-[var(--company-sector-color)] opacity-60 transition-opacity group-hover:opacity-100" />
        <SymbolLogo symbol={entry.symbol} type="stock" size="md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold leading-5 text-text-primary" title={entry.name}>{entry.name}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs leading-4 text-text-muted">
            <span className="shrink-0 font-mono font-semibold text-text-secondary">{entry.symbol}</span>
            {detail && <span aria-hidden>·</span>}
            <span className="truncate" title={detail}>{detail}</span>
          </span>
          {sector && <span className="mt-0.5 block truncate text-[11px] leading-4 text-text-muted" title={sector}>{sector}</span>}
        </span>
        <ArrowUpRight aria-hidden className="size-4 shrink-0 text-text-muted transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 sm:opacity-0" />
      </Link>
    </li>
  );
}

type View = 'sector' | 'exchange' | 'alpha';

const VIEWS = [
  { id: 'sector', label: 'Sector' },
  { id: 'exchange', label: 'Exchange' },
  { id: 'alpha', label: 'A–Z' },
] as const;

const DIRECTORY_PAGE_SIZE = 36;

function searchRank(entry: DirectoryEntry, needle: string) {
  const symbol = entry.symbol.toLowerCase();
  const name = entry.name.toLowerCase();
  if (symbol === needle) return 0;
  if (symbol.startsWith(needle)) return 1;
  if (name === needle || name.startsWith(needle)) return 2;
  return 3;
}

function paginateGroups<T extends { entries: DirectoryEntry[] }>(groups: readonly T[], page: number) {
  const offset = (page - 1) * DIRECTORY_PAGE_SIZE;
  let start = 0;
  return groups.flatMap((group) => {
    const first = Math.max(offset - start, 0);
    const last = offset + DIRECTORY_PAGE_SIZE - start;
    start += group.entries.length;
    return last > 0 && first < group.entries.length
      ? [{ ...group, entries: group.entries.slice(first, last), groupTotal: group.entries.length }]
      : [];
  });
}

export default function StockDirectory({
  sectorGroups,
  exchangeGroups,
}: {
  sectorGroups: SectorGroup[];
  exchangeGroups: ExchangeGroup[];
}) {
  const [query, setQuery] = useState('');
  const [activeRegion, setActiveRegion] = useState<RegionId | null>(null);
  const [activeSector, setActiveSector] = useState<SectorId | null>(null);
  const [activeExchange, setActiveExchange] = useState<ExchangeCode | null>(null);
  const [view, setView] = useState<View>('sector');
  const [page, setPage] = useState(1);
  const resultsHeading = useRef<HTMLHeadingElement>(null);

  const sectorLabels = useMemo(
    () => new Map(sectorGroups.map(({ sector }) => [sector.id, sector.label])),
    [sectorGroups],
  );
  const exchangeLabels = useMemo(
    () => new Map(exchangeGroups.map(({ exchange }) => [exchange.code, exchange.label])),
    [exchangeGroups],
  );
  const exchangeRegions = useMemo(
    () => new Map(exchangeGroups.map(({ exchange }) => [exchange.code, exchange.region])),
    [exchangeGroups],
  );
  const regions = [...new Set(exchangeGroups.map(({ exchange }) => exchange.region))];
  const selectedVenue = exchangeGroups.find(({ exchange }) => exchange.code === activeExchange);
  const visibleRegions = activeRegion ? [activeRegion] : regions;

  /** One predicate, applied by every view, so they can never disagree about
   *  what the current filters admit. */
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (entry: DirectoryEntry) => {
      if (activeRegion !== null && exchangeRegions.get(entry.exchange) !== activeRegion) return false;
      if (activeSector !== null && entry.sector !== activeSector) return false;
      if (activeExchange !== null && entry.exchange !== activeExchange) return false;
      if (!needle) return true;
      return (
        entry.symbol.toLowerCase().includes(needle) || entry.name.toLowerCase().includes(needle)
      );
    };
  }, [query, activeRegion, activeSector, activeExchange, exchangeRegions]);

  const sectorView = useMemo(
    () =>
      sectorGroups
        .map(({ sector, entries }) => ({ sector, entries: entries.filter(matches) }))
        .filter((g) => g.entries.length > 0),
    [sectorGroups, matches],
  );

  const exchangeView = useMemo(
    () =>
      exchangeGroups
        .map(({ exchange, entries }) => ({ exchange, entries: entries.filter(matches) }))
        .filter((g) => g.entries.length > 0),
    [exchangeGroups, matches],
  );

  const suggestions = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return sectorView.flatMap(({ entries }) => entries)
      .sort((a, b) => searchRank(a, needle) - searchRank(b, needle) || a.name.localeCompare(b.name))
      .slice(0, 6);
  }, [query, sectorView]);

  /** The surviving entries re-grouped by the first character of the ticker. */
  const alphaView = useMemo(() => {
    const buckets = new Map<string, DirectoryEntry[]>();

    for (const { entries } of sectorView) {
      for (const entry of entries) {
        const letter = /^[A-Z]/.test(entry.symbol) ? entry.symbol[0] : '#';
        const bucket = buckets.get(letter);
        if (bucket) bucket.push(entry);
        else buckets.set(letter, [entry]);
      }
    }

    return [...buckets.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([letter, entries]) => ({
        letter,
        entries: entries.sort((a, b) => a.symbol.localeCompare(b.symbol)),
      }));
  }, [sectorView]);

  const shown = sectorView.reduce((n, g) => n + g.entries.length, 0);
  const pageCount = Math.max(1, Math.ceil(shown / DIRECTORY_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const resultsLabel = shown === 0 ? 'No matching companies' : shown === 1 ? 'Showing 1 company' :
    `Showing ${(currentPage - 1) * DIRECTORY_PAGE_SIZE + 1}–${Math.min(currentPage * DIRECTORY_PAGE_SIZE, shown)} of ${shown} companies`;
  const isFiltered = query.trim().length > 0 || activeRegion !== null || activeSector !== null || activeExchange !== null;

  const clearAll = () => {
    setPage(1);
    setQuery('');
    setActiveRegion(null);
    setActiveSector(null);
    setActiveExchange(null);
  };

  function selectRegion(region: RegionId | null) {
    setPage(1);
    setActiveRegion(region);
    if (region && selectedVenue && selectedVenue.exchange.region !== region) setActiveExchange(null);
  }

  const resultGroups = view === 'sector'
    ? sectorView.map(({ sector, entries }) => ({ id: sector.id, title: sector.label, entries }))
    : view === 'exchange'
      ? exchangeView.map(({ exchange, entries }) => ({ id: `exchange-${exchange.code}`, title: exchange.label, entries }))
      : alphaView.map(({ letter, entries }) => ({ id: `letter-${letter}`, title: letter, entries }));

  function changePage(nextPage: number) {
    setPage(nextPage);
    resultsHeading.current?.focus({ preventScroll: true });
    resultsHeading.current?.scrollIntoView({ block: 'start' });
  }

  return (
    <section aria-labelledby="directory-results">
      <div className="rounded-xl border border-hairline-strong bg-surface-1 p-3">
        <div className="mb-3 flex items-center gap-3 border-b border-hairline pb-3">
          <span aria-hidden className="hidden items-center gap-1.5 pl-1 text-xs font-semibold text-text-secondary sm:inline-flex">
            <Globe2 className="size-4 text-text-muted" /> Region
          </span>
          <div role="group" aria-label="Market region" className="grid w-full grid-cols-4 gap-0.5 rounded-lg bg-surface-2 p-0.5 sm:w-auto sm:grid-cols-none sm:grid-flow-col">
            {[null, ...regions].map((region) => (
              <button
                type="button"
                key={region ?? 'worldwide'}
                aria-label={region ?? 'Worldwide'}
                aria-pressed={activeRegion === region}
                onClick={() => selectRegion(region)}
                className="min-h-9 cursor-pointer whitespace-nowrap rounded-md border border-transparent px-0.5 text-[11px] font-medium text-text-secondary transition-colors hover:bg-surface-3 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink aria-pressed:border-hairline aria-pressed:bg-surface-1 aria-pressed:font-semibold aria-pressed:text-accent-ink sm:px-3 sm:text-xs"
              >
                {region === 'North America' ? <><span className="sm:hidden">N. America</span><span className="hidden sm:inline">North America</span></> : region ?? 'Worldwide'}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(12rem,0.38fr)_minmax(10.5rem,0.32fr)]">
          <DirectoryStockPicker
            query={query}
            onQueryChange={(value) => { setPage(1); setQuery(value); }}
            suggestions={suggestions}
            exchangeLabels={exchangeLabels}
          />
          <DirectorySelect label="Filter by exchange" value={activeExchange ?? ''} onChange={(value) => { setPage(1); setActiveExchange(value ? value as ExchangeCode : null); }}>
            <option value="">All exchanges</option>
            {visibleRegions.map((region) => (
              <optgroup key={region} label={region}>
                {exchangeGroups.filter(({ exchange }) => exchange.region === region).map(({ exchange, entries }) => (
                  <option key={exchange.code} value={exchange.code}>{exchange.label} ({entries.length})</option>
                ))}
              </optgroup>
            ))}
          </DirectorySelect>
          <DirectorySelect label="Filter by sector" value={activeSector ?? ''} onChange={(value) => { setPage(1); setActiveSector(value ? value as SectorId : null); }}>
            <option value="">All sectors</option>
            {sectorGroups.map(({ sector, entries }) => <option key={sector.id} value={sector.id}>{sector.label} ({entries.length})</option>)}
          </DirectorySelect>
        </div>

        {(isFiltered || selectedVenue?.status) && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            {isFiltered && (
              <button type="button" onClick={clearAll} className="min-h-7 rounded-sm text-xs font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-accent-ink">
                Clear all filters
              </button>
            )}
            {selectedVenue?.status && (
              <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-text-muted">
                <span aria-hidden className={cn('size-1.5 shrink-0 rounded-full', selectedVenue.status.isOpen ? 'bg-positive' : 'bg-text-muted')} />
                <span className="font-semibold text-text-secondary">{selectedVenue.status.label}</span>
                <span>{selectedVenue.status.detail}</span>
              </span>
            )}
          </div>
        )}
      </div>

      <div className="my-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="directory-results" ref={resultsHeading} tabIndex={-1} aria-live="polite" className="scroll-mt-24 rounded text-xs font-medium tabular-nums text-text-secondary focus-visible:outline-2 focus-visible:outline-accent-ink sm:text-sm">
          {resultsLabel}
        </h2>
        <div className="flex items-center gap-2">
          <span aria-hidden className="hidden text-xs text-text-muted sm:inline">Group by</span>
          <div role="group" aria-label="Group companies by" className="flex rounded-lg border border-hairline bg-surface-2 p-0.5">
            {VIEWS.map(({ id, label }) => (
              <button key={id} type="button" onClick={() => { setPage(1); setView(id); }} aria-pressed={view === id}
                className="min-h-8 cursor-pointer rounded-md px-2.5 text-xs font-medium text-text-secondary hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink aria-pressed:bg-surface-1 aria-pressed:font-semibold aria-pressed:text-text-primary aria-pressed:shadow-xs sm:px-3">
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {shown > 0 ? (
        <div className="space-y-5">
          {paginateGroups(resultGroups, currentPage).map(({ id, title, entries, groupTotal }) => (
            <section key={id} id={id} aria-labelledby={`heading-${id}`}>
              <div className="mb-2.5 flex min-h-9 items-center gap-2 border-b border-hairline py-1.5">
                <h3 id={`heading-${id}`} className="flex items-center gap-2 text-sm font-semibold text-text-primary">
                  {view === 'exchange' && <Globe2 aria-hidden className="size-3.5 text-text-muted" />}
                  {title}
                </h3>
                <span className="ml-auto shrink-0 text-xs tabular-nums text-text-muted">{groupTotal} {groupTotal === 1 ? 'company' : 'companies'}</span>
              </div>
              <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {entries.map((entry) => (
                  <CompanyCard
                    key={entry.symbol}
                    entry={entry}
                    detail={view === 'exchange' ? sectorLabels.get(entry.sector) : exchangeLabels.get(entry.exchange)}
                    sector={view === 'alpha' ? sectorLabels.get(entry.sector) : undefined}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="border-t border-hairline px-4 py-12 text-center">
          <Search aria-hidden className="mx-auto mb-3 size-6 text-text-muted" />
          <p className="text-sm text-text-secondary">
            {query.trim() ? `No results for “${query.trim()}”.` : 'Try a different region, exchange, or sector.'}
          </p>
          <Link href={`/search${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`} className="mt-2 inline-flex min-h-9 items-center rounded-sm text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-accent-ink">
            Search all symbols <ChevronRight aria-hidden className="ml-1 size-4" />
          </Link>
        </div>
      )}

      {pageCount > 1 && (
        <nav aria-label="Stock directory pages" className="mt-4 flex flex-wrap items-center justify-between gap-1 border-t border-hairline py-2">
          <button type="button" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)} className={buttonClass}>
            <ChevronLeft aria-hidden className="size-4" /> Previous
          </button>
          <span aria-live="polite" className="text-xs tabular-nums text-text-muted">Page {currentPage} of {pageCount}</span>
          <button type="button" disabled={currentPage === pageCount} onClick={() => changePage(currentPage + 1)} className={buttonClass}>
            Next <ChevronRight aria-hidden className="size-4" />
          </button>
        </nav>
      )}
    </section>
  );
}
