/**
 * Groups a flush cycle's ticks by which client should receive them.
 *
 * Kept out of index.ts, like the rest of the worker's real logic, because
 * index.ts starts listening sockets and connecting to Finnhub/Binance the
 * moment it is loaded — merely importing it for a function would mean every
 * test that touches this grouping also opens live connections.
 *
 * The grouping is what makes the flush one physical SSE write per *client*
 * rather than one per *symbol*: a client watching many symbols (a watchlist)
 * gets every symbol that changed in one frame, instead of one frame per symbol
 * per flush, which used to mean N writes and N event dispatches per client per
 * flush once N symbols were live at once.
 */
import type { Tick } from './upstream.ts';

export function groupTicksByClient(
  pending: Map<string, Tick>,
  watchersOf: (symbol: string) => string[],
): Map<string, Tick[]> {
  const byClient = new Map<string, Tick[]>();
  for (const [, tick] of pending) {
    for (const clientId of watchersOf(tick.symbol)) {
      const batch = byClient.get(clientId);
      if (batch) batch.push(tick);
      else byClient.set(clientId, [tick]);
    }
  }
  return byClient;
}
