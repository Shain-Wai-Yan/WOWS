/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Rebuilds legacy paper-trading ledgers with native prices and historical FX.
 *
 * Dry-run is the default. `--commit` is required to write. The migration first
 * resolves every historical rate and replays every fill in memory; if one rate
 * is unavailable it aborts before changing MongoDB. Use `--userId=...` to
 * migrate one account at a time.
 */
import { connectToDatabase } from '../database/mongoose.ts';
import { PaperAccountModel, PaperPositionModel, PaperOrderModel, PaperTradeModel } from '../database/models/paperTrading.model.ts';
import { applyFill, type AssetType, type PositionState } from '../lib/paper-trading/engine.ts';
import { currencyForSymbol, normalizeLegacyPrice } from '../lib/paper-trading/currency.ts';

const commit = process.argv.includes('--commit');
const requestedUser = process.argv.find((arg) => arg.startsWith('--userId='))?.slice(9);

function assetTypeFor(symbol: string): AssetType {
  return /(?:USDT|USD)$/i.test(symbol) || symbol.toUpperCase() === 'BTC' ? 'crypto' : 'stock';
}

function dayBounds(date: Date): { start: number; end: number } {
  const startDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  return { start: Math.floor(startDate.getTime() / 1000) - 3 * 86400, end: Math.floor(startDate.getTime() / 1000) + 2 * 86400 };
}

async function yahooClose(pair: string, date: Date): Promise<number | null> {
  const bounds = dayBounds(date);
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(pair)}?period1=${bounds.start}&period2=${bounds.end}&interval=1d`;
  const response = await fetch(url, { headers: { 'User-Agent': 'WOWS-paper-ledger/2' } });
  if (!response.ok) return null;
  const result = (await response.json() as any)?.chart?.result?.[0];
  const timestamps: number[] = result?.timestamp || [];
  const closes: (number | null)[] = result?.indicators?.quote?.[0]?.close || [];
  const wanted = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 1000;
  let best: { distance: number; close: number } | null = null;
  for (let i = 0; i < Math.min(timestamps.length, closes.length); i++) {
    const close = closes[i];
    if (typeof close !== 'number' || !Number.isFinite(close) || close <= 0) continue;
    const distance = Math.abs(timestamps[i] - wanted);
    if (!best || distance < best.distance) best = { distance, close };
  }
  return best?.close ?? null;
}

const fxCache = new Map<string, number>();
async function historicalFx(currency: string, date: Date): Promise<number> {
  const from = currency.toUpperCase();
  if (from === 'USD') return 1;
  const key = `${from}:${date.toISOString().slice(0, 10)}`;
  const cached = fxCache.get(key);
  if (cached) return cached;

  const direct = await yahooClose(`${from}USD=X`, date);
  const rate = direct ?? (() => null)();
  if (rate && rate > 0) {
    fxCache.set(key, rate);
    return rate;
  }
  const inverse = await yahooClose(`USD${from}=X`, date);
  if (inverse && inverse > 0) {
    const result = 1 / inverse;
    fxCache.set(key, result);
    return result;
  }
  throw new Error(`Historical FX unavailable for ${from} on ${key.split(':')[1]}`);
}

async function run() {
  await connectToDatabase();
  const userFilter = requestedUser ? { userId: requestedUser } : {};
  const [accounts, trades, orders] = await Promise.all([
    PaperAccountModel.find(userFilter).lean(),
    PaperTradeModel.find(userFilter).sort({ executedAt: 1, _id: 1 }).lean(),
    PaperOrderModel.find(userFilter).lean(),
  ]);
  if (accounts.length === 0) throw new Error('No matching paper-trading account');

  const accountState = new Map<string, { cash: number; startingCash: number; migrate: boolean }>();
  const positions = new Map<string, Map<string, PositionState>>();
  for (const account of accounts as any[]) {
    const migrate = Number(account.accountingVersion ?? 1) < 2;
    accountState.set(account.userId, { cash: Number(account.startingCash), startingCash: Number(account.startingCash), migrate });
    positions.set(account.userId, new Map());
  }
  if (![...accountState.values()].some((state) => state.migrate)) {
    throw new Error('All matching accounts already use the v2 ledger');
  }

  const tradeUpdates: any[] = [];
  for (const trade of trades as any[]) {
    const symbol = String(trade.symbol).toUpperCase();
    const user = accountState.get(String(trade.userId));
    if (!user?.migrate) continue;
    const type = assetTypeFor(symbol);
    const currency = currencyForSymbol(symbol, type);
    const priceNative = normalizeLegacyPrice(symbol, trade.priceNative ?? trade.price);
    const quantity = Number(trade.quantity);
    const fxRate = await historicalFx(currency, new Date(trade.executedAt));
    const book = positions.get(String(trade.userId))!;
    const previous = book.get(symbol) || null;
    const result = applyFill(user.cash, previous, symbol, type, currency, trade.side === 'buy' ? quantity : -quantity, priceNative, fxRate, Number(trade.commission ?? 0));
    user.cash = result.newCash;
    if (result.newPosition) book.set(symbol, result.newPosition);
    else book.delete(symbol);
    tradeUpdates.push({
      updateOne: {
        filter: { _id: trade._id },
        update: { $set: {
          symbol, currency, priceNative, fxPair: currency === 'USD' ? 'USDUSD' : `${currency}USD=X`, fxRate,
          notionalNative: Math.abs(quantity) * priceNative, notionalUsd: Math.abs(quantity) * priceNative * fxRate,
          realizedPnl: result.realizedPnl,
        } },
      },
    });
  }

  const orderUpdates: any[] = [];
  for (const order of orders as any[]) {
    const symbol = String(order.symbol).toUpperCase();
    const type = assetTypeFor(symbol);
    const user = accountState.get(String(order.userId));
    if (!user?.migrate) continue;
    const currency = currencyForSymbol(symbol, type);
    const date = order.filledAt || order.createdAt;
    const fxRate = await historicalFx(currency, new Date(date));
    const rawRefPrice = Number(order.filledPrice ?? order.limitPrice ?? order.stopPrice ?? 0);
    const refPrice = rawRefPrice > 0 ? normalizeLegacyPrice(symbol, rawRefPrice) : 0;
    orderUpdates.push({ updateOne: {
      filter: { _id: order._id },
      update: { $set: {
        symbol, assetType: type, currency, estimatedFxRate: fxRate,
        estimatedUsdValue: refPrice > 0 ? Math.abs(Number(order.quantity)) * refPrice * fxRate : undefined,
      } },
    } });
  }

  console.log(`Prepared v2 ledger: ${trades.length} trades, ${orders.length} orders, ${positions.size} accounts`);
  for (const [userId, state] of accountState) {
    console.log(`${userId}: cash ${state.cash.toFixed(2)}, positions ${positions.get(userId)?.size ?? 0}`);
  }
  if (!commit) {
    console.log('Dry run only. Re-run with --commit to write the rebuilt ledger.');
    return;
  }

  const connection = await connectToDatabase();
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      if (tradeUpdates.length) await PaperTradeModel.bulkWrite(tradeUpdates, { session });
      if (orderUpdates.length) await PaperOrderModel.bulkWrite(orderUpdates, { session });
      for (const [userId, state] of accountState) {
        if (!state.migrate) continue;
        await PaperPositionModel.deleteMany({ userId }, { session });
        const rebuilt = [...(positions.get(userId)?.values() || [])].map((position) => ({
          userId, symbol: position.symbol, assetType: position.assetType, quantity: position.quantity,
          currency: position.currency, avgCostNative: position.avgCostNative, costBasisUsd: position.costBasisUsd,
          updatedAt: new Date(),
        }));
        if (rebuilt.length) await PaperPositionModel.insertMany(rebuilt, { session });
        await PaperAccountModel.updateOne(
          { userId },
          { $set: { cash: state.cash, accountingVersion: 2 }, $inc: { ledgerVersion: 1 } },
          { session },
        );
      }
    });
  } finally {
    await session.endSession();
  }
  console.log('Migration committed successfully.');
}

run().catch((error) => { console.error('Migration failed:', error); process.exitCode = 1; });
