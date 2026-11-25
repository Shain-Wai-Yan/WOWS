'use client';

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpRight, Search, X } from 'lucide-react';
import SymbolLogo from '@/components/SymbolLogo';
import { cn } from '@/lib/utils';
import type { DirectoryEntry, ExchangeCode } from '@/lib/seo/symbol-universe';

export default function DirectoryStockPicker({ query, onQueryChange, suggestions, exchangeLabels }: {
  query: string;
  onQueryChange: (query: string) => void;
  suggestions: DirectoryEntry[];
  exchangeLabels: ReadonlyMap<ExchangeCode, string>;
}) {
  const router = useRouter();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [highlighted, setHighlighted] = useState('');
  const isOpen = showSuggestions && query.trim().length > 0 && suggestions.length > 0;
  const activeIndex = suggestions.findIndex(({ symbol }) => symbol === highlighted);

  function select(symbol: string) {
    setShowSuggestions(false);
    setHighlighted('');
    router.push(`/stocks/${encodeURIComponent(symbol)}`);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      setShowSuggestions(false);
      setHighlighted('');
      return;
    }
    if (event.key === 'Enter' && isOpen) {
      event.preventDefault();
      select(suggestions[Math.max(activeIndex, 0)].symbol);
      return;
    }
    if (!suggestions.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;

    event.preventDefault();
    setShowSuggestions(true);
    const last = suggestions.length - 1;
    const next = event.key === 'ArrowDown' ? Math.min(last, activeIndex + 1) : activeIndex <= 0 ? last : activeIndex - 1;
    setHighlighted(suggestions[next].symbol);
    list.current?.children[next]?.scrollIntoView({ block: 'nearest' });
  }

  return (
    <div
      className="relative col-span-2 min-w-0 lg:col-span-1"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setShowSuggestions(false);
          setHighlighted('');
        }
      }}
    >
      <div className="flex min-w-0 items-center rounded-lg border border-hairline-strong bg-surface-2 focus-within:border-accent-ink focus-within:ring-1 focus-within:ring-accent-ink/25">
        <Search aria-hidden className="ml-3 size-4 shrink-0 text-text-muted" />
        <input
          ref={input}
          type="search"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          aria-label="Find a stock"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={isOpen && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          value={query}
          onChange={(event) => {
            onQueryChange(event.target.value);
            setShowSuggestions(true);
            setHighlighted('');
          }}
          onFocus={() => setShowSuggestions(true)}
          onClick={() => setShowSuggestions(true)}
          onKeyDown={handleKeyDown}
          placeholder="Find a company or ticker"
          className="h-9.5 w-full min-w-0 bg-transparent px-2.5 text-base text-text-primary outline-none placeholder:text-text-muted sm:text-sm [&::-webkit-search-cancel-button]:appearance-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              input.current?.focus();
              onQueryChange('');
              setShowSuggestions(false);
              setHighlighted('');
            }}
            aria-label="Clear stock search"
            className="mr-1 grid size-8 shrink-0 place-items-center rounded-md text-text-muted hover:bg-surface-3 hover:text-text-primary focus-visible:outline-2 focus-visible:outline-accent-ink"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-xl border border-hairline-strong bg-surface-1 shadow-elev-overlay">
          <p aria-hidden className="border-b border-hairline px-3 py-2 text-xs font-medium text-text-muted">Matching stocks</p>
          <ul ref={list} id={listId} role="listbox" aria-label="Matching stocks" className="max-h-64 overflow-y-auto overscroll-contain p-1">
            {suggestions.map((entry, index) => (
              <li
                key={entry.symbol}
                role="option"
                id={`${listId}-${index}`}
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(entry.symbol)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-surface-2', index === activeIndex && 'bg-surface-3 ring-1 ring-inset ring-accent-ink/25')}
              >
                <SymbolLogo symbol={entry.symbol} type="stock" size="sm" eager />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-text-primary">{entry.name}</span>
                  <span className="block truncate text-xs text-text-muted">
                    <span className="font-mono font-semibold text-text-secondary">{entry.symbol}</span>
                    {' · '}{exchangeLabels.get(entry.exchange)}
                  </span>
                </span>
                <ArrowUpRight aria-hidden className="size-4 shrink-0 text-text-muted" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
