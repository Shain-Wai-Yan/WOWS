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
  // Ordered so the most disambiguating fact comes first. The exchange is not
  // decoration: Rio Tinto is in this directory three times (NYSE, LSE, ASX),
  // Stellantis twice, HSBC twice — same name, three securities, three
  // currencies. Without the venue on the card those read as duplicates.
  const meta = [exchangeLabel, sectorLabel].filter(Boolean);

  return (
    <Link
      href={`/stocks/${entry.symbol}`}
      style={sectorVars(entry.sector)}
      className="group relative flex items-center gap-3 overflow-hidden rounded-xl border border-hairline bg-surface-1 p-2.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-hairline-strong hover:shadow-elev-1 sm:p-3"
    >
      {/* Sector hue, revealed on hover: a rail down the leading edge and the
          faintest wash behind it. Colour is how the eye keeps track of which
          group a card belongs to once the A–Z or exchange view has scrambled
          them out of their sector sections. */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-[3px] scale-y-0 rounded-r-full transition-transform duration-200 group-hover:scale-y-100"
        style={{ background: 'var(--sector)' }}
      />
      <span
        aria-hidden
        className="absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
        style={{
          background:
            'linear-gradient(90deg, color-mix(in oklab, var(--sector) 9%, transparent), transparent 55%)',
        }}
      />

      <SymbolLogo symbol={entry.symbol} size="md" className="relative shrink-0" />

      <span className="relative min-w-0 flex-1">
        <span className="block truncate text-[0.8125rem] font-semibold text-gray-100 sm:text-sm">
          {entry.name}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-gray-500">
          <span className="tnum shrink-0 font-semibold tracking-wide text-gray-400">
            {entry.symbol}
          </span>
          {meta.map((label) => (
            <span key={label} className="flex items-center gap-1.5 truncate">
              <span aria-hidden>·</span>
              <span className="truncate">{label}</span>
            </span>
          ))}
        </span>
      </span>

      <ArrowUpRight
        className="relative h-4 w-4 shrink-0 -translate-x-1 text-gray-500 opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100"
        aria-hidden
      />
    </Link>
  );
}

/* ── Sector map ──────────────────────────────────────────────────────────── */

/**
 * The sector map: eleven tiles whose widths are proportional to how many
 * companies each sector holds, wrapped into rows.
 *
 * It is a treemap in the sense that matters — area encodes a quantity — but
 * built out of `flex-grow` rather than a layout algorithm, which is what lets
 * it reflow at any width instead of being computed for one. `flexGrow` and
 * `flexBasis` both scale with the count so the ratios survive wrapping;
 * `min-width` stops the smallest sectors collapsing to an unreadable sliver
 * on a phone.
 */
function SectorMap({
  groups,
  active,
  onToggle,
}: {
  groups: SectorGroup[];
  active: SectorId | null;
  onToggle: (id: SectorId) => void;
}) {
  const largest = Math.max(...groups.map((g) => g.entries.length));

  return (
    // One swipeable row on a phone, the wrapped treemap from `sm:` up.
    //
    // Eleven tiles at a 132px minimum wrap to six rows on a 375px screen —
    // roughly 570px of chrome above the first company, and the exchange rail
    // below it was worse. Neither is content; both are navigation. A
    // horizontal strip costs one tile's height and keeps all eleven reachable.
    //
    // The proportional widths are what get sacrificed, and they were already
    // meaningless at that size: a tile can't be 11/400ths of 375px and still
    // hold a word. The count and the bar still carry the quantity.
    <div className="scroll-x -mx-4 gap-2 px-4 sm:mx-0 sm:flex-wrap sm:overflow-x-visible sm:px-0">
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
                // Passed as custom properties rather than `flexGrow` /
                // `flexBasis` directly: an inline style beats any class, so
                // the mobile layout could not have overridden them.
                ['--tile-grow' as string]: entries.length,
                ['--tile-basis' as string]: `${entries.length * 4.5}px`,
              } as React.CSSProperties
            }
            className={cn(
              'group relative flex h-[76px] w-[124px] shrink-0 grow-0 flex-col justify-between overflow-hidden rounded-xl border p-2.5 text-left transition-all duration-200',
              'sm:h-[104px] sm:w-auto sm:min-w-[150px] sm:shrink sm:grow-[var(--tile-grow)] sm:basis-[var(--tile-basis)] sm:p-3',
              isActive
                ? 'border-[var(--sector)] shadow-elev-1'
                : 'border-hairline hover:-translate-y-0.5 hover:border-hairline-strong hover:shadow-elev-1',
              isDimmed && 'opacity-45 hover:opacity-100',
            )}
          >
            <span
              aria-hidden
              className="absolute inset-0 transition-opacity duration-200"
              style={{
                background:
                  'linear-gradient(150deg, color-mix(in oklab, var(--sector) 22%, transparent), color-mix(in oklab, var(--sector) 4%, transparent) 60%, transparent)',
                opacity: isActive ? 1 : 0.72,
              }}
            />

            <span className="relative flex items-start justify-between gap-2">
              <Icon
                className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
                style={{ color: 'var(--sector)' }}
                aria-hidden
              />
              <span className="tnum text-base leading-none font-bold text-gray-100 sm:text-xl">
                {entries.length}
              </span>
            </span>

            <span className="relative">
              <span className="line-clamp-2 block text-[10.5px] leading-tight font-semibold text-gray-200 sm:text-xs">
                {sector.label}
              </span>
              {/* Share of the directory, as a rule under the label — the tile
                  widths already say this, but flex-wrap stretches the last row
                  to fill it, so width is only proportional within a row. This
                  bar is scaled against the largest sector and unaffected by
                  wrapping, so it is the honest encoding of the two. */}
              <span aria-hidden className="mt-1.5 block h-[3px] rounded-full bg-tint-strong">
                <span
                  className="block h-full rounded-full"
                  style={{
                    width: `${(entries.length / largest) * 100}%`,
                    background: 'var(--sector)',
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
          <div className="mb-2 flex items-center gap-3 sm:mb-2.5">
            <h3 className="text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
              {region}
            </h3>
            <span className="h-px flex-1 bg-hairline" aria-hidden />
            <span className="tnum text-[11px] text-gray-500">
              {venues.reduce((n, v) => n + v.entries.length, 0)} companies
            </span>
          </div>

          {/* Same treatment as the sector map, and this was the worse of the
              two: fourteen cards stacked one per column ran to roughly a
              thousand pixels on a phone before the toolbar even appeared. */}
          <div className="scroll-x -mx-4 gap-2 px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-x-visible sm:px-0 lg:grid-cols-3 2xl:grid-cols-4">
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
                    'group relative w-[196px] shrink-0 overflow-hidden rounded-xl border p-2.5 text-left transition-all duration-200 sm:w-auto sm:p-3',
                    isActive
                      ? 'border-accent-ink/45 shadow-elev-1'
                      : 'border-hairline bg-surface-1 hover:-translate-y-0.5 hover:border-hairline-strong hover:shadow-elev-1',
                    isDimmed && 'opacity-45 hover:opacity-100',
                  )}
                >
                  {/* Open markets get a faint green wash so the eye finds
                      them without reading a word. */}
                  {status?.isOpen && (
                    <span
                      aria-hidden
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(135deg, color-mix(in oklab, var(--positive) 10%, transparent), transparent 60%)',
                      }}
                    />
                  )}
                  {isActive && (
                    <span
                      aria-hidden
                      className="absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(135deg, color-mix(in oklab, var(--brand-400) 14%, transparent), transparent 65%)',
                      }}
                    />
                  )}

                  <span className="relative flex items-start justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      {/* Decorative: the country is spelled out on the next
                          line, so a screen reader gains nothing from a flag
                          and loses nothing by skipping it. */}
                      <span aria-hidden className="text-base leading-none">
                        {exchange.flag}
                      </span>
                      {/* City on a phone, full venue name from `sm:` up.
                          Both are in the HTML; only one is ever visible. */}
                      <span className="truncate text-[0.8125rem] font-bold tracking-tight text-gray-100">
                        <span className="sm:hidden">{exchange.short}</span>
                        <span className="hidden sm:inline">{exchange.label}</span>
                      </span>
                    </span>
                    <span className="tnum shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-gray-400">
                      {entries.length}
                    </span>
                  </span>

                  <span className="relative mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                    {status ? (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 text-[11px] font-semibold',
                          status.isOpen ? 'text-green-400' : 'text-gray-500',
                        )}
                      >
                        {status.isOpen ? (
                          <span className="relative flex h-1.5 w-1.5">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60" />
                            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-green-400" />
                          </span>
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-gray-600" aria-hidden />
                        )}
                        {status.label}
                      </span>
                    ) : (
                      <span className="text-[11px] text-gray-500">{exchange.country}</span>
                    )}
                    {status?.detail && (
                      <span className="truncate text-[11px] text-gray-500">{status.detail}</span>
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

  const cardGrid = 'grid grid-cols-1 gap-2 xs:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4';

  return (
    <>
      <section aria-labelledby="sector-map-heading" className="mt-6 sm:mt-10">
        <div className="mb-2.5 flex items-baseline justify-between gap-3 sm:mb-3">
          <h2
            id="sector-map-heading"
            className="text-sm font-semibold tracking-tight text-gray-100"
          >
            Browse by sector
          </h2>
          <p className="hidden text-xs text-gray-500 sm:block">Largest coverage first</p>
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
            className="text-sm font-semibold tracking-tight text-gray-100"
          >
            Browse by exchange
          </h2>
          <p className="hidden text-xs text-gray-500 sm:block">Local currency and session on every page</p>
        </div>
        <ExchangeRail
          groups={exchangeGroups}
          active={activeExchange}
          onToggle={(code) => setActiveExchange((current) => (current === code ? null : code))}
        />
      </section>

      {/* ── Toolbar ───────────────────────────────────────────────────────
          Sticky so the filter stays reachable however far down the list you
          have scrolled. */}
      <div className="sticky top-0 z-10 -mx-4 mt-6 border-y sm:mt-8 border-hairline bg-surface-0/85 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-500"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Filter ${total} companies by name or ticker…`}
              aria-label="Filter the stock directory"
              className="h-10 w-full rounded-lg border border-hairline bg-surface-1 pr-9 pl-9 text-sm text-gray-100 transition-colors outline-none placeholder:text-gray-500 focus:border-hairline-strong focus:ring-2 focus:ring-[var(--focus-ring)]/35"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear filter"
                className="tap-target absolute top-1/2 right-2.5 -translate-y-1/2 rounded text-gray-500 transition-colors hover:text-gray-100"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 sm:justify-start">
            <p aria-live="polite" className="tnum text-xs whitespace-nowrap text-gray-500">
              {shown === total ? `${total} companies` : `${shown} of ${total}`}
            </p>

            <div
              role="group"
              aria-label="Group companies by"
              className="flex shrink-0 items-center gap-0.5 rounded-lg border border-hairline bg-surface-1 p-0.5"
            >
              {VIEWS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setView(id)}
                  aria-pressed={view === id}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors',
                    view === id ? 'bg-surface-3 text-gray-100' : 'text-gray-500 hover:text-gray-300',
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
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {activeSector && (
              <span
                style={sectorVars(activeSector)}
                className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 text-xs font-semibold"
              >
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: 'var(--sector)' }}
                />
                <span className="text-gray-200">{sectorLabels.get(activeSector)}</span>
                <button
                  type="button"
                  onClick={() => setActiveSector(null)}
                  aria-label={`Clear the ${sectorLabels.get(activeSector)} filter`}
                  className="text-gray-500 transition-colors hover:text-gray-100"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            )}
            {activeExchange && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-2.5 py-1 text-xs font-semibold">
                <Globe className="h-3 w-3 text-accent-ink" aria-hidden />
                <span className="text-gray-200">{exchangeLabels.get(activeExchange)}</span>
                <button
                  type="button"
                  onClick={() => setActiveExchange(null)}
                  aria-label={`Clear the ${exchangeLabels.get(activeExchange)} filter`}
                  className="text-gray-500 transition-colors hover:text-gray-100"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            )}
            <button
              type="button"
              onClick={clearAll}
              className="text-xs font-medium text-gray-500 underline-offset-2 transition-colors hover:text-gray-100 hover:underline"
            >
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* ── Results ───────────────────────────────────────────────────────── */}
      {shown === 0 ? (
        <div className="mt-10 rounded-2xl border border-dashed border-hairline-strong px-6 py-14 text-center">
          <p className="text-sm font-semibold text-gray-100">
            Nothing in the directory matches{query.trim() ? ` “${query.trim()}”` : ' those filters'}.
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-gray-500">
            The directory is a curated {total}. WOWS itself is not limited to it — search pulls
            any symbol our providers carry, and that page works exactly the same way.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href={`/search${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`}
              className="inline-flex h-9 items-center rounded-lg bg-gradient-to-b from-yellow-400 to-yellow-500 px-4 text-xs font-bold text-ink transition-colors hover:from-yellow-500 hover:to-yellow-400"
            >
              Search all symbols
            </Link>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex h-9 items-center rounded-lg border border-hairline bg-surface-1 px-4 text-xs font-semibold text-gray-100 transition-colors hover:border-hairline-strong hover:bg-tint-strong"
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
                <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline pb-2.5">
                  <span
                    aria-hidden
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                    style={{ background: 'color-mix(in oklab, var(--sector) 14%, transparent)' }}
                  >
                    <Icon className="h-3.5 w-3.5" style={{ color: 'var(--sector)' }} />
                  </span>
                  <h3 className="text-sm font-bold tracking-tight text-gray-100">{sector.label}</h3>
                  <span className="tnum rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-gray-400">
                    {entries.length}
                  </span>
                  <p className="w-full text-xs text-gray-500 sm:w-auto">{sector.blurb}</p>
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
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline pb-2.5">
                <span
                  aria-hidden
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-2"
                >
                  <Globe className="h-3.5 w-3.5 text-accent-ink" />
                </span>
                <h3 className="text-sm font-bold tracking-tight text-gray-100">{exchange.label}</h3>
                <span className="tnum rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-gray-400">
                  {entries.length}
                </span>
                <p className="w-full text-xs text-gray-500 sm:w-auto">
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
              <div className="mb-3 flex items-center gap-3 border-b border-hairline pb-2.5">
                <span className="text-sm font-bold tracking-tight text-gray-100">{letter}</span>
                <span className="tnum rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-gray-400">
                  {entries.length}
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
