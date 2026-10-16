const SCREENER_SYMBOL = /^[A-Z0-9^][A-Z0-9.\-:=^]{0,19}$/;
export const SCREENER_BATCH_SIZE = 100;

export function parseScreenerSymbols(raw: string, max = 100): string[] | null {
  const symbols = Array.from(new Set(
    raw.split(',').map((symbol) => symbol.trim().toUpperCase()).filter(Boolean),
  ));
  if (symbols.length === 0 || symbols.length > max) return null;
  return symbols.every((symbol) => SCREENER_SYMBOL.test(symbol)) ? symbols : null;
}

export function chunkScreenerSymbols(symbols: readonly string[] | string[], size = SCREENER_BATCH_SIZE): string[][] {
  const unique = Array.from(new Set(symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean)));
  if (!Number.isInteger(size) || size < 1) return [];
  return Array.from({ length: Math.ceil(unique.length / size) }, (_, index) =>
    unique.slice(index * size, (index + 1) * size));
}
