'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDownAZ,
  ArrowUpRight,
  Building2,
  Cpu,
  Factory,
  Flame,
  Globe,
  HeartPulse,
  Landmark,
  LayoutGrid,
  type LucideIcon,
  Pickaxe,
  Search,
  Signal,
  ShoppingBag,
  ShoppingCart,
  X,
  Zap,
} from 'lucide-react';
import SymbolLogo from '@/components/SymbolLogo';
import { cn } from '@/lib/utils';
import type {
  DirectoryEntry,
  Exchange,
  ExchangeCode,
  Sector,
  SectorId,
} from '@/lib/seo/symbol-universe';

/**
 * The browsable half of `/stocks`.
 *
 * Client-side because the three things that make a 400-row, 14-exchange
 * directory usable — type-to-filter, pick a sector, pick a venue — have to be
 * instant, and a round trip per keystroke to re-sort a list the browser
 * already holds would be absurd. Nothing here fetches: the whole directory
 * arrives as a prop from the server component, which reads it from a static
 * module.
 *
 * That matters for indexing, and is the reason the filter is a filter rather
 * than a search box that swaps in results. Every one of the `<Link>`s is
 * present in the server-rendered HTML on first paint, in the default
 * unfiltered state — this component's interactivity subtracts from what is
 * already there, it never adds. Google gets the complete set of internal
 * links to the symbol pages without executing a line of this file.
 */

const SECTOR_ICONS: Record<SectorId, LucideIcon> = {
  technology: Cpu,
  communication: Signal,
  'consumer-discretionary': ShoppingBag,
  'consumer-staples': ShoppingCart,
  financials: Landmark,
  healthcare: HeartPulse,
  industrials: Factory,
  energy: Flame,
  materials: Pickaxe,
  'real-estate': Building2,
  utilities: Zap,
};

export interface SectorGroup {
  sector: Sector;
  entries: DirectoryEntry[];
}

export interface ExchangeGroup {
  exchange: Exchange;
  entries: DirectoryEntry[];
  /** Session state, resolved on the server — see the note where this is built
   *  in `app/(root)/stocks/page.tsx` for why it isn't computed here. */
  status?: { isOpen: boolean; label: string; detail: string } | null;
}

/** Binds `--sector` to this sector's hue so descendants can use it in a
 *  gradient, a border or a text colour without an eleven-way class map.
 *  The variable names in `globals.css` are the sector ids verbatim. */
function sectorVars(id: SectorId) {
  return { ['--sector' as string]: `var(--sector-${id})` } as React.CSSProperties;
}

/* ── Company card ────────────────────────────────────────────────────────── */

function CompanyCard({
  entry,
  exchangeLabel,
  sectorLabel,
}: {
  entry: DirectoryEntry;
  exchangeLabel?: string;
  sectorLabel?: string;
}) {
  const meta = [exchangeLabel, sectorLabel].filter(Boolean);

  return (
    <Link
      href={`/stocks/${entry.symbol}`}
      style={sectorVars(entry.sector)}
      className="group neu-card-interactive relative flex items-center gap-3 overflow-hidden rounded-2xl border border-[var(--neu-rim)]/80 bg-[var(--neu-surface)] p-2.5 sm:p-3 transition-all duration-200 hover:border-[var(--sector)]/50"
    >
      {/* Sector hue, revealed on hover: a glowing tactile rail and faint ambient wash */}
      <span
        aria-hidden
        className="absolute inset-y-2 left-1.5 w-1 rounded-full opacity-60 transition-all duration-200 group-hover:opacity-100 group-hover:w-1.5"
        style={{
          background: 'var(--sector)',
          boxShadow: '0 0 8px var(--sector)',
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        style={{
          background:
            'linear-gradient(90deg, color-mix(in oklab, var(--sector) 12%, transparent), transparent 60%)',
        }}
      />

      <div className="relative shrink-0 pl-1">
        <div className="neu-inset-sm flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--neu-rim-dark)]/40 bg-[var(--neu-surface-sunken)] p-1">
          <SymbolLogo symbol={entry.symbol} size="md" className="shrink-0" />
        </div>
      </div>

      <span className="relative min-w-0 flex-1">
        <span className="block truncate text-[13px] font-bold text-text-primary transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400 sm:text-sm">
          {entry.name}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-text-muted">
          <span className="font-mono shrink-0 font-bold tracking-wide text-text-secondary">
            {entry.symbol}
          </span>
          {meta.map((label) => (
            <span key={label} className="flex items-center gap-1.5 truncate">
              <span aria-hidden className="text-text-muted/40">·</span>
              <span className="truncate">{label}</span>
            </span>
          ))}
        </span>
      </span>

      <span className="neu-btn relative -translate-x-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-text-muted opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100 group-hover:text-accent-ink">
        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
      </span>
    </Link>
  );
}

/* ── Sector map ──────────────────────────────────────────────────────────── */

function SectorMap({
  groups,
  active,
  onToggle,
}: {
  groups: SectorGroup[];
  active: SectorId | null;
  onToggle: (id: SectorId) => void;
  largest?: number;
}) {
  const largest = Math.max(...groups.map((g) => g.entries.length));

  return (
    <div className="scroll-x -mx-4 gap-2.5 px-4 sm:mx-0 sm:flex-wrap sm:overflow-x-visible sm:px-0">
      {groups.map(({ sector, entries }) => {
        const Icon = SECTOR_ICONS[sector.id];
        const isActive = active === sector.id;
        const isDimmed = active !== null && !isActive;

        return (
          <button
            key={sector.id}
            type="button"
            onClick={() => onToggle(sector.id)}
            aria-pressed={isActive}
            title={sector.blurb}
            style={
              {
                ...sectorVars(sector.id),
                ['--tile-grow' as string]: entries.length,
                ['--tile-basis' as string]: `${entries.length * 4.5}px`,
              } as React.CSSProperties
            }
            className={cn(
              'group relative flex h-[84px] w-[130px] shrink-0 grow-0 flex-col justify-between overflow-hidden rounded-2xl border p-3 text-left transition-all duration-200 cursor-pointer',
              'sm:h-[112px] sm:w-auto sm:min-w-[155px] sm:shrink sm:grow-[var(--tile-grow)] sm:basis-[var(--tile-basis)]',
              isActive
                ? 'neu-pressed border-[var(--sector)] shadow-[0_0_16px_color-mix(in_oklab,var(--sector)_30%,transparent)]'
                : 'neu-card-interactive border-[var(--neu-rim)] hover:border-[var(--sector)]/60',
              isDimmed && 'opacity-50 hover:opacity-100',
            )}
          >
            <span
              aria-hidden
              className="absolute inset-0 transition-opacity duration-200 pointer-events-none"
              style={{
                background:
                  'linear-gradient(150deg, color-mix(in oklab, var(--sector) 20%, transparent), color-mix(in oklab, var(--sector) 4%, transparent) 60%, transparent)',
                opacity: isActive ? 1 : 0.75,
              }}
            />

            <span className="relative flex items-start justify-between gap-2">
              <span
                className="neu-inset-sm flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-xl"
                style={{
                  background: 'color-mix(in oklab, var(--sector) 16%, transparent)',
                  borderColor: 'color-mix(in oklab, var(--sector) 35%, transparent)',
                }}
              >
                <Icon
                  className="h-3.5 w-3.5 sm:h-4 sm:w-4"
                  style={{ color: 'var(--sector)' }}
                  aria-hidden
                />
              </span>
              <span className="font-mono text-base font-bold text-text-primary sm:text-xl">
                {entries.length}
              </span>
            </span>

            <span className="relative">
              <span className="line-clamp-2 block text-[11px] font-bold leading-tight text-text-primary sm:text-xs">
                {sector.label}
              </span>
              <span aria-hidden className="neu-inset-sm mt-2 block h-1.5 w-full rounded-full overflow-hidden bg-[var(--neu-surface-sunken)] border border-[var(--neu-rim-dark)]/30">
                <span
                  className="block h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${(entries.length / largest) * 100}%`,
                    background: 'var(--sector)',
                    boxShadow: '0 0 6px var(--sector)',
                  }}
                />
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Exchange rail ───────────────────────────────────────────────────────── */

/**
 * The venues, as cards grouped by region.
 *
 * Cards rather than a second treemap: one quantitative map per page is a
 * device, two is a motif, and the exchange counts are far more lopsided
 * (three digits for New York, single digits for Taipei) than sectors are —
 * proportional widths would put Korea at four pixels.
 *
 * What each card carries instead is the thing a global directory actually
 * needs and a flat chip had no room for: whether that market is trading right
 * now. Fourteen venues across three regions means at any hour some are open
 * and most are not, and "Opens in 8h 19m" is the difference between a page
 * that lists exchanges and one that knows what time it is. The pulsing dot is
 * the same language the market badge on a symbol page uses, deliberately —
 * "this number is live" should look identical everywhere in the app.
 */
function ExchangeRail({
  groups,
  active,
  onToggle,
}: {
  groups: ExchangeGroup[];
  active: ExchangeCode | null;
  onToggle: (code: ExchangeCode) => void;
}) {
  const regions = useMemo(() => {
    const map = new Map<string, ExchangeGroup[]>();
    for (const group of groups) {
      const bucket = map.get(group.exchange.region);
      if (bucket) bucket.push(group);
      else map.set(group.exchange.region, [group]);
    }
    return [...map.entries()];
  }, [groups]);

  return (
    <div className="flex flex-col gap-4 sm:gap-5">
      {regions.map(([region, venues]) => (
        <div key={region}>
          <div className="mb-2.5 flex items-center gap-3 sm:mb-3">
            <h3 className="text-[11px] font-bold tracking-wider text-text-muted uppercase font-mono">
              {region}
            </h3>
            <span className="h-px flex-1 bg-[var(--neu-rim-dark)]/40" aria-hidden />
            <span className="font-mono text-[11px] text-text-muted">
              {venues.reduce((n, v) => n + v.entries.length, 0)} companies
            </span>
          </div>

          <div className="scroll-x -mx-4 gap-2.5 px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-x-visible sm:px-0 lg:grid-cols-3 2xl:grid-cols-4">
            {venues.map(({ exchange, entries, status }) => {
              const isActive = active === exchange.code;
              const isDimmed = active !== null && !isActive;

              return (
                <button
                  key={exchange.code}
                  type="button"
                  onClick={() => onToggle(exchange.code)}
                  aria-pressed={isActive}
                  className={cn(
                    'group relative w-[210px] shrink-0 overflow-hidden rounded-2xl border p-3 text-left transition-all duration-200 sm:w-auto cursor-pointer',
                    isActive
                      ? 'neu-pressed border-amber-500/70 shadow-[0_0_16px_rgba(245,190,60,0.25)]'
                      : 'neu-card-interactive border-[var(--neu-rim)] hover:border-accent-ink/40',
                    isDimmed && 'opacity-50 hover:opacity-100',
                  )}
                >
                  {status?.isOpen && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(135deg, color-mix(in oklab, var(--positive) 10%, transparent), transparent 60%)',
                      }}
                    />
                  )}
                  {isActive && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(135deg, color-mix(in oklab, var(--brand-400) 14%, transparent), transparent 65%)',
                      }}
                    />
                  )}

                  <span className="relative flex items-start justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span aria-hidden className="text-base leading-none">
                        {exchange.flag}
                      </span>
                      <span className="truncate text-[13px] font-bold tracking-tight text-text-primary">
                        <span className="sm:hidden">{exchange.short}</span>
                        <span className="hidden sm:inline">{exchange.label}</span>
                      </span>
                    </span>
                    <span className="neu-inset-sm font-mono shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold text-text-secondary bg-[var(--neu-surface-sunken)] border border-[var(--neu-rim-dark)]/40">
                      {entries.length}
                    </span>
                  </span>

                  <span className="relative mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {status ? (
                      <span
                        className={cn(
                          'neu-pill inline-flex items-center gap-1.5 px-2 py-0.5 text-[10.5px] font-semibold border',
                          status.isOpen
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                            : 'bg-[var(--neu-surface-raised)] text-text-muted border-[var(--neu-rim)]',
                        )}
                      >
                        {status.isOpen ? (
                          <span className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                          </span>
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-zinc-400 dark:bg-zinc-600" aria-hidden />
                        )}
                        {status.label}
                      </span>
                    ) : (
                      <span className="text-[11px] text-text-muted">{exchange.country}</span>
                    )}
                    {status?.detail && (
                      <span className="truncate text-[11px] text-text-muted font-mono">{status.detail}</span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Directory ───────────────────────────────────────────────────────────── */

type View = 'sector' | 'exchange' | 'alpha';

const VIEWS = [
  { id: 'sector', label: 'Sector', icon: LayoutGrid },
  { id: 'exchange', label: 'Exchange', icon: Globe },
  { id: 'alpha', label: 'A–Z', icon: ArrowDownAZ },
] as const;

export default function StockDirectory({
  sectorGroups,
  exchangeGroups,
}: {
  sectorGroups: SectorGroup[];
  exchangeGroups: ExchangeGroup[];
}) {
  const [query, setQuery] = useState('');
  const [activeSector, setActiveSector] = useState<SectorId | null>(null);
  const [activeExchange, setActiveExchange] = useState<ExchangeCode | null>(null);
  const [view, setView] = useState<View>('sector');

  const total = useMemo(
    () => sectorGroups.reduce((n, g) => n + g.entries.length, 0),
    [sectorGroups],
  );

  const sectorLabels = useMemo(
    () => new Map(sectorGroups.map(({ sector }) => [sector.id, sector.label])),
    [sectorGroups],
  );
  const exchangeLabels = useMemo(
    () => new Map(exchangeGroups.map(({ exchange }) => [exchange.code, exchange.label])),
    [exchangeGroups],
  );

  /** One predicate, applied by every view, so they can never disagree about
   *  what the current filters admit. */
  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (entry: DirectoryEntry) => {
      if (activeSector !== null && entry.sector !== activeSector) return false;
      if (activeExchange !== null && entry.exchange !== activeExchange) return false;
      if (!needle) return true;
      return (
        entry.symbol.toLowerCase().includes(needle) || entry.name.toLowerCase().includes(needle)
      );
    };
  }, [query, activeSector, activeExchange]);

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
  const isFiltered = query.trim().length > 0 || activeSector !== null || activeExchange !== null;

  const clearAll = () => {
    setQuery('');
    setActiveSector(null);
    setActiveExchange(null);
  };

  const cardGrid = 'grid grid-cols-1 gap-2.5 xs:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4';

  return (
    <>
      <section aria-labelledby="sector-map-heading" className="mt-6 sm:mt-10">
        <div className="mb-2.5 flex items-baseline justify-between gap-3 sm:mb-3">
          <h2
            id="sector-map-heading"
            className="text-sm font-bold tracking-tight text-text-primary"
          >
            Browse by sector
          </h2>
          <p className="hidden text-xs text-text-muted sm:block">Largest coverage first</p>
        </div>
        <SectorMap
          groups={sectorGroups}
          active={activeSector}
          onToggle={(id) => setActiveSector((current) => (current === id ? null : id))}
        />
      </section>

      <section aria-labelledby="exchange-rail-heading" className="mt-6 sm:mt-7">
        <div className="mb-2.5 flex items-baseline justify-between gap-3 sm:mb-3">
          <h2
            id="exchange-rail-heading"
            className="text-sm font-bold tracking-tight text-text-primary"
          >
            Browse by exchange
          </h2>
          <p className="hidden text-xs text-text-muted sm:block">Local currency and session on every page</p>
        </div>
        <ExchangeRail
          groups={exchangeGroups}
          active={activeExchange}
          onToggle={(code) => setActiveExchange((current) => (current === code ? null : code))}
        />
      </section>

      {/* ── Toolbar: Floating Neumorphic Control Dock ─────────────────────── */}
      <div className="sticky top-2 z-20 my-6 sm:my-8 rounded-2xl neu-card border border-[var(--neu-rim)] bg-[var(--neu-surface)]/90 backdrop-blur-xl px-4 py-3 sm:px-5 sm:py-3.5 shadow-xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <div className="neu-inset rounded-xl flex items-center h-10 px-3 border border-[var(--neu-rim-dark)]/40 bg-[var(--neu-surface-sunken)] focus-within:border-accent-ink/60 transition-colors">
              <Search
                className="h-4 w-4 shrink-0 text-text-muted"
                aria-hidden
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Filter ${total} companies by name or ticker…`}
                aria-label="Filter the stock directory"
                className="w-full bg-transparent px-2.5 text-xs sm:text-sm text-text-primary placeholder:text-text-muted outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear filter"
                  className="neu-btn flex h-6 w-6 items-center justify-center rounded-lg text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-start">
            <p aria-live="polite" className="font-mono text-xs whitespace-nowrap text-text-muted">
              {shown === total ? `${total} companies` : `${shown} of ${total}`}
            </p>

            <div
              role="group"
              aria-label="Group companies by"
              className="neu-inset flex shrink-0 items-center gap-1 rounded-xl p-1 border border-[var(--neu-rim-dark)]/40 bg-[var(--neu-surface-sunken)]"
            >
              {VIEWS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  aria-pressed={view === id}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition-all cursor-pointer',
                    view === id
                      ? 'neu-btn text-accent-ink border border-amber-500/30'
                      : 'text-text-muted hover:text-text-primary',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  <span className="hidden xs:inline">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {isFiltered && (
          <div className="mt-3 flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--neu-rim-dark)]/30">
            {activeSector && (
              <span
                style={sectorVars(activeSector)}
                className="neu-pill inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]"
              >
                <span
                  aria-hidden
                  className="h-2 w-2 rounded-full"
                  style={{ background: 'var(--sector)', boxShadow: '0 0 6px var(--sector)' }}
                />
                <span className="text-text-primary">{sectorLabels.get(activeSector)}</span>
                <button
                  type="button"
                  onClick={() => setActiveSector(null)}
                  aria-label={`Clear the ${sectorLabels.get(activeSector)} filter`}
                  className="neu-btn ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-text-muted hover:text-text-primary cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" aria-hidden />
                </button>
              </span>
            )}
            {activeExchange && (
              <span className="neu-pill inline-flex items-center gap-1.5 px-3 py-1 text-xs font-bold border border-[var(--neu-rim)] bg-[var(--neu-surface-raised)]">
                <Globe className="h-3 w-3 text-accent-ink" aria-hidden />
                <span className="text-text-primary">{exchangeLabels.get(activeExchange)}</span>
                <button
                  type="button"
                  onClick={() => setActiveExchange(null)}
                  aria-label={`Clear the ${exchangeLabels.get(activeExchange)} filter`}
                  className="neu-btn ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full text-text-muted hover:text-text-primary cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" aria-hidden />
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={clearAll}
              className="neu-btn px-2.5 py-1 rounded-lg text-xs font-semibold text-text-muted hover:text-text-primary transition-all cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* ── Results ───────────────────────────────────────────────────────── */}
      {shown === 0 ? (
        <div className="mt-10 rounded-3xl neu-card border border-[var(--neu-rim)] bg-[var(--neu-surface)] px-6 py-14 text-center shadow-xl">
          <div className="neu-inset-sm mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-text-muted border border-[var(--neu-rim-dark)]/40 bg-[var(--neu-surface-sunken)]">
            <Search className="h-6 w-6 text-accent-ink" />
          </div>
          <p className="text-base font-bold text-text-primary">
            Nothing in the directory matches{query.trim() ? ` “${query.trim()}”` : ' those filters'}.
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-text-muted">
            The directory is a curated {total} companies. WOWS covers tens of thousands of global tickers — search pulls any symbol in our database.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href={`/search${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`}
              className="neu-btn inline-flex h-10 items-center rounded-xl px-5 text-xs font-bold text-amber-500 dark:text-amber-400 border border-amber-500/30 hover:border-amber-500/50 shadow-sm"
            >
              Search all symbols
            </Link>
            <button
              type="button"
              onClick={clearAll}
              className="neu-btn inline-flex h-10 items-center rounded-xl px-5 text-xs font-bold text-text-primary border border-[var(--neu-rim)] hover:border-accent-ink/40 shadow-sm cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        </div>
      ) : view === 'sector' ? (
        <div className="mt-8 flex flex-col gap-9">
          {sectorView.map(({ sector, entries }) => {
            const Icon = SECTOR_ICONS[sector.id];
            return (
              <section key={sector.id} id={sector.id} style={sectorVars(sector.id)}>
                <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-[var(--neu-rim-dark)]/30 pb-3">
                  <span
                    aria-hidden
                    className="neu-inset-sm flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      background: 'color-mix(in oklab, var(--sector) 14%, transparent)',
                      borderColor: 'color-mix(in oklab, var(--sector) 30%, transparent)',
                    }}
                  >
                    <Icon className="h-4 w-4" style={{ color: 'var(--sector)' }} />
                  </span>
                  <h3 className="text-base font-bold tracking-tight text-text-primary">{sector.label}</h3>
                  <span className="neu-pill font-mono px-2.5 py-0.5 text-[11px] font-bold text-text-secondary bg-[var(--neu-surface-raised)] border border-[var(--neu-rim)]">
                    {entries.length} companies
                  </span>
                  <p className="w-full text-xs text-text-muted sm:w-auto">{sector.blurb}</p>
                </div>
                <div className={cardGrid}>
                  {entries.map((entry) => (
                    <CompanyCard
                      key={entry.symbol}
                      entry={entry}
                      exchangeLabel={exchangeLabels.get(entry.exchange)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : view === 'exchange' ? (
        <div className="mt-8 flex flex-col gap-9">
          {exchangeView.map(({ exchange, entries }) => (
            <section key={exchange.code} id={`exchange-${exchange.code}`}>
              <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-[var(--neu-rim-dark)]/30 pb-3">
                <span
                  aria-hidden
                  className="neu-inset-sm flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--neu-rim-dark)]/40 bg-[var(--neu-surface-sunken)]"
                >
                  <Globe className="h-4 w-4 text-accent-ink" />
                </span>
                <h3 className="text-base font-bold tracking-tight text-text-primary">{exchange.label}</h3>
                <span className="neu-pill font-mono px-2.5 py-0.5 text-[11px] font-bold text-text-secondary bg-[var(--neu-surface-raised)] border border-[var(--neu-rim)]">
                  {entries.length} companies
                </span>
                <p className="w-full text-xs text-text-muted sm:w-auto">
                  {exchange.country} · {exchange.region}
                </p>
              </div>
              <div className={cardGrid}>
                {entries.map((entry) => (
                  <CompanyCard
                    key={entry.symbol}
                    entry={entry}
                    sectorLabel={sectorLabels.get(entry.sector)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="mt-8 flex flex-col gap-7">
          {alphaView.map(({ letter, entries }) => (
            <section key={letter} id={`letter-${letter}`}>
              <div className="mb-4 flex items-center gap-3 border-b border-[var(--neu-rim-dark)]/30 pb-3">
                <span className="neu-card-sm flex h-8 w-8 items-center justify-center rounded-xl text-base font-bold text-accent-ink border border-[var(--neu-rim)] bg-[var(--neu-surface)] font-mono">
                  {letter}
                </span>
                <span className="neu-pill font-mono px-2.5 py-0.5 text-[11px] font-bold text-text-secondary bg-[var(--neu-surface-raised)] border border-[var(--neu-rim)]">
                  {entries.length} companies
                </span>
              </div>
              <div className={cardGrid}>
                {entries.map((entry) => (
                  <CompanyCard
                    key={entry.symbol}
                    entry={entry}
                    exchangeLabel={exchangeLabels.get(entry.exchange)}
                    sectorLabel={sectorLabels.get(entry.sector)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
