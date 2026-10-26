/** Only membership changes should restart a screener load, not new prop arrays. */
export function screenerSymbolsKey(symbols: readonly string[]) {
  return [...new Set(symbols.map((symbol) => symbol.trim().toUpperCase()).filter(Boolean))].sort().join(",");
}

/** A real task boundary: Promise.resolve alone does not let the browser paint. */
export function yieldScreenerWork(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason ?? new DOMException("Aborted", "AbortError")); return; }
    const abort = () => { clearTimeout(timer); reject(signal?.reason ?? new DOMException("Aborted", "AbortError")); };
    const timer = setTimeout(() => { signal?.removeEventListener("abort", abort); resolve(); }, 0);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export async function normalizeScreenerInChunks<T, R>(items: T[], map: (item: T) => R, signal?: AbortSignal): Promise<R[]> {
  const results: R[] = [];
  for (let index = 0; index < items.length; index++) {
    signal?.throwIfAborted();
    if (index % 8 === 0) await yieldScreenerWork(signal);
    results.push(map(items[index]));
  }
  return results;
}
