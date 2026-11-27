import { formatForTVWidgets } from './seo/symbol-format.ts';
import { directoryEntry, SYMBOL_DIRECTORY } from './seo/symbol-universe.ts';

const chartAliases = new Map<string, string | null>();

for (const { symbol, exchange } of SYMBOL_DIRECTORY) {
  const [prefix, ticker] = formatForTVWidgets(symbol).split(':');
  const aliases = [`${exchange}:${symbol}`];
  if (!ticker && prefix !== symbol) aliases.push(prefix, `${exchange}:${prefix}`);
  if (ticker && prefix === exchange) {
    aliases.push(`${exchange}:${ticker}`);
    // Chart search uses XETRA, while TradingView widgets and the directory use XETR.
    if (exchange === 'XETR') aliases.push(`XETRA:${symbol}`, `XETRA:${ticker}`);
  }

  for (const alias of aliases) {
    const existing = chartAliases.get(alias);
    chartAliases.set(alias, existing === undefined || existing === symbol ? symbol : null);
  }
}

/** Match only directory tickers and unambiguous aliases for the same listing. */
export function curatedChartSymbol(symbol: string): string | undefined {
  const upper = symbol.toUpperCase();
  return directoryEntry(upper)?.symbol ?? chartAliases.get(upper) ?? undefined;
}
