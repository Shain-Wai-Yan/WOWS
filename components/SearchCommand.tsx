"use client"

import { useEffect, useState } from "react"
import { CommandDialog, CommandEmpty, CommandInput, CommandList } from "@/components/ui/command"
import {Button} from "@/components/ui/button";
import {Loader2,  TrendingUp} from "lucide-react";
import Link from "next/link";
import {searchStocks} from "@/lib/actions/finnhub.actions";
import {useDebounce} from "@/hooks/useDebounce";

export default function SearchCommand({ renderAs = 'button', label = 'Add stock', initialStocks }: SearchCommandProps) {
  const [open, setOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(false)
  const [stocks, setStocks] = useState<StockWithWatchlistStatus[]>(initialStocks || []);

  const isSearchMode = !!searchTerm.trim();
  const displayStocks = isSearchMode ? stocks : stocks.slice(0, 10);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen(v => !v)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  const handleSearch = async () => {
    if(!isSearchMode) return setStocks(initialStocks);

    setLoading(true)
    try {
        const results = await searchStocks(searchTerm.trim());
        setStocks(results);
    } catch {
      setStocks([])
    } finally {
      setLoading(false)
    }
  }

  const debouncedSearch = useDebounce(handleSearch, 300);

  useEffect(() => {
    debouncedSearch();
  }, [searchTerm]);

  const handleSelectStock = () => {
    setOpen(false);
    setSearchTerm("");
    setStocks(initialStocks);
  }

  return (
    <>
      {renderAs === 'text' ? (
          <span onClick={() => setOpen(true)} className="search-text">
            {label}
          </span>
      ): (
          <Button onClick={() => setOpen(true)} className="search-btn">
            {label}
          </Button>
      )}
      <CommandDialog open={open} onOpenChange={setOpen} className="search-dialog">
        <div className="search-field">
          <CommandInput value={searchTerm} onValueChange={setSearchTerm} placeholder="Search stocks..." className="search-input" />
          {loading && <Loader2 className="search-loader" />}
        </div>
        <CommandList className="search-list">
          {loading ? (
              <CommandEmpty className="search-list-empty">Loading stocks...</CommandEmpty>
          ) : displayStocks?.length === 0 ? (
              <div className="search-list-indicator">
                {isSearchMode ? 'No results found' : 'No stocks available'}
              </div>
            ) : (
            <ul>
              <div className="search-count">
                {isSearchMode ? 'Search results' : 'Popular stocks'}
                {` `}({displayStocks?.length || 0})
              </div>
              {displayStocks.length > 0 && displayStocks.filter(s => s.symbol).map((stock, index) => {
  // Map TradingView exchange back to Yahoo suffix for Advanced Chart
  const tvToYahooSuffix: Record<string, string> = {
    'EURONEXT': '.PA',
    'XETRA': '.DE',
    'FWB': '.F',
    'LSE': '.L',
    'VIE': '.VI',
    'HKEX': '.HK',
    'TSE': '.T',
    'TSX': '.TO',
    'TSXV': '.V',
    'BOVESPA': '.SA',
    'BMV': '.MX',
    'SGX': '.SI',
    'SSE': '.SS',
    'SZSE': '.SZ',
    'IDX': '.JK',
    'KRX': '.KS',
    'TWSE': '.TW',
    'TASE': '.TA',
    'STO': '.ST',
    'NSE': '.NS',
    'BSE': '.BO',
    'ATHEN': '.EL',
    'BURSA': '.KL',
    'SET': '.BK',
    'SIX': '.SW',      // Swiss
    'MALTA': '.MT',    // Malta
    'BYMA': '.BA',     // Buenos Aires
    'BVCR': '.CR',     // Costa Rica
    'ISE': '.IS',      // Iceland
    'CPH': '.CO',      // Copenhagen
    'HEL': '.HE',      // Helsinki
    'ICE': '.IC',      // Iceland alt
    'BVCV': '.PR',     // Venezuela
    'MVB': '.UR',      // Uruguay
    'ASX': '.AX',      // Australia
  };
  
  // For US exchanges (NASDAQ, NYSE, etc), no suffix needed
  const usExchanges = ['NASDAQ', 'NYSE', 'ARCA', 'AMEX', 'BATS', 'OTC'];
  
  // Build the navigation symbol with suffix for non-US stocks
  let navigationSymbol = stock.symbol;
  if (!usExchanges.includes(stock.exchange)) {
    const suffix = tvToYahooSuffix[stock.exchange] || '';
    navigationSymbol = `${stock.symbol}${suffix}`;
  }
  
  const uniqueKey = `${stock.exchange}:${stock.symbol}-${index}`;
  
  return (
    <li key={uniqueKey} className="search-item">
      <Link
          href={`/stocks/${navigationSymbol}`}
          onClick={handleSelectStock}
          className="search-item-link"
      >
        <TrendingUp className="h-4 w-4 text-gray-500" />
        <div className="flex-1">
          <div className="search-item-name">
            {stock.name}
          </div>
          <div className="text-sm text-gray-500">
            {stock.symbol} | {stock.exchange} | {stock.type}
          </div>
        </div>
      </Link>
    </li>
  );
})}
            </ul>
          )
          }
        </CommandList>
      </CommandDialog>
    </>
  )
}