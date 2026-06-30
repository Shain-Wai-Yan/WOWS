/* eslint-disable @typescript-eslint/no-explicit-any -- maps loosely-typed Mongoose lean() docs */
/**
 * Database-operating order engine. Pure-by-userId (no auth here — callers supply
 * the userId). Shared by the auth'd server actions and the Inngest cron so fills
 * behave identically whether triggered on page load or in the background.
 */
import { connectToDatabase } from '@/database/mongoose';
import {
  PaperAccountModel,
  PaperPositionModel,
  PaperOrderModel,
  PaperTradeModel,
  PaperEquityPointModel,
  type PaperAccount,
} from '@/database/models/paperTrading.model';
import * as engine from '@/lib/paper-trading/engine';
import { getExecutionPrice, getPricesForSymbols, getQuotesForSymbols } from '@/lib/paper-trading/pricing';
import type { OrderDTO, TradeDTO, PlaceOrderInput, PortfolioSnapshot, LeaderboardEntry, EquityPoint } from '@/lib/paper-trading/types';

const MAX_EQUITY_POINTS = 500;

/** Append an equity sample (deduped/throttled) and cap the per-user history. */
async function recordEquityPoint(userId: string, equity: number, cash: number): Promise<void> {
  const last = await PaperEquityPointModel.findOne({ userId }).sort({ timestamp: -1 }).lean();
  const now = Date.now();
  const changed = !last || Math.abs((last as any).equity - equity) > 0.01;
  const stale = !last || now - new Date((last as any).timestamp).getTime() > 60_000;
  if (!changed && !stale) return;

  await PaperEquityPointModel.create({ userId, equity, cash, timestamp: new Date() });

  const count = await PaperEquityPointModel.countDocuments({ userId });
  if (count > MAX_EQUITY_POINTS) {
    const oldest = await PaperEquityPointModel.find({ userId }).sort({ timestamp: 1 }).limit(count - MAX_EQUITY_POINTS).select('_id').lean();
    await PaperEquityPointModel.deleteMany({ _id: { $in: (oldest as any[]).map((o) => o._id) } });
  }
}

type EngineResult = { ok: true } | { ok: false; error: string };

// ── Helpers ──────────────────────────────────────────────────────────────────
async function getOrCreateAccount(userId: string): Promise<PaperAccount> {
  let account = await PaperAccountModel.findOne({ userId });
  if (!account) {
    account = await PaperAccountModel.create({
      userId,
      cash: engine.STARTING_CASH,
      startingCash: engine.STARTING_CASH,
      resetCount: 0,
      createdAt: new Date(),
    });
    await recordEquityPoint(userId, engine.STARTING_CASH, engine.STARTING_CASH);
  }
  return account;
}

async function loadPositionStates(userId: string): Promise<engine.PositionState[]> {
  const docs = await PaperPositionModel.find({ userId }).lean();
  return docs.map((d: any) => ({
    symbol: String(d.symbol),
    assetType: d.assetType,
    quantity: d.quantity,
    avgCost: d.avgCost,
  }));
}

const toOrderDTO = (o: any): OrderDTO => ({
  id: String(o._id),
  symbol: o.symbol,
  assetType: o.assetType,
  side: o.side,
  type: o.type,
  quantity: o.quantity,
  limitPrice: o.limitPrice ?? undefined,
  stopPrice: o.stopPrice ?? undefined,
  timeInForce: o.timeInForce,
  status: o.status,
  filledPrice: o.filledPrice ?? undefined,
  filledQty: o.filledQty ?? undefined,
  reason: o.reason ?? undefined,
  createdAt: new Date(o.createdAt).toISOString(),
  filledAt: o.filledAt ? new Date(o.filledAt).toISOString() : undefined,
});

const toTradeDTO = (t: any): TradeDTO => ({
  id: String(t._id),
  symbol: t.symbol,
  side: t.side,
  quantity: t.quantity,
  price: t.price,
  commission: t.commission,
  realizedPnl: t.realizedPnl,
  executedAt: new Date(t.executedAt).toISOString(),
});

/** Persist one fill: update cash, position (upsert/delete) and append a trade. */
async function executeFill(
  userId: string,
  account: PaperAccount,
  side: engine.OrderSide,
  symbol: string,
  assetType: engine.AssetType,
  quantity: number,
  fillPrice: number,
): Promise<void> {
  const signedDelta = side === 'buy' ? quantity : -quantity;
  const posDoc = await PaperPositionModel.findOne({ userId, symbol });
  const posState: engine.PositionState | null = posDoc
    ? { symbol, assetType, quantity: posDoc.quantity, avgCost: posDoc.avgCost }
    : null;

  const result = engine.applyFill(account.cash, posState, symbol, assetType, signedDelta, fillPrice);

  account.cash = result.newCash;
  await PaperAccountModel.updateOne({ userId }, { $set: { cash: result.newCash } });

  if (!result.newPosition) {
    if (posDoc) await PaperPositionModel.deleteOne({ userId, symbol });
  } else {
    await PaperPositionModel.updateOne(
      { userId, symbol },
      { $set: { assetType, quantity: result.newPosition.quantity, avgCost: result.newPosition.avgCost, updatedAt: new Date() } },
      { upsert: true },
    );
  }

  await PaperTradeModel.create({
    userId,
    symbol,
    side,
    quantity,
    price: fillPrice,
    commission: engine.COMMISSION,
    realizedPnl: result.realizedPnl,
    executedAt: new Date(),
  });
}

async function currentValuation(userId: string, account: PaperAccount) {
  const positions = await loadPositionStates(userId);
  const prices = await getPricesForSymbols(positions.map((p) => ({ symbol: p.symbol, assetType: p.assetType })));
  return engine.valuePortfolio(account.cash, account.startingCash, positions, prices);
}

// ── Margin-call liquidation ──────────────────────────────────────────────────
export async function runMarginCall(userId: string, account: PaperAccount): Promise<void> {
  for (let guard = 0; guard < 50; guard++) {
    const val = await currentValuation(userId, account);
    if (!val.marginCall || val.positions.length === 0) break;

    // Liquidate the largest unrealized loser first.
    const worst = [...val.positions].sort((a, b) => a.unrealizedPnl - b.unrealizedPnl)[0];
    if (!worst) break;
    const side: engine.OrderSide = worst.quantity > 0 ? 'sell' : 'buy';
    const qty = Math.abs(worst.quantity);
    const fillPrice = engine.computeFillPrice(side, 'market', worst.price);
    await executeFill(userId, account, side, worst.symbol, worst.assetType, qty, fillPrice);
    await PaperOrderModel.create({
      userId,
      symbol: worst.symbol,
      assetType: worst.assetType,
      side,
      type: 'market',
      quantity: qty,
      timeInForce: 'gtc',
      status: 'filled',
      filledPrice: fillPrice,
      filledQty: qty,
      reason: 'Margin call liquidation',
      createdAt: new Date(),
      filledAt: new Date(),
    });
  }
}

// ── Evaluate resting limit/stop orders ───────────────────────────────────────
export async function evaluateUserOpenOrders(userId: string, account?: PaperAccount): Promise<void> {
  await connectToDatabase();
  const acct = account ?? (await getOrCreateAccount(userId));
  const open = await PaperOrderModel.find({ userId, status: 'open' }).sort({ createdAt: 1 });
  if (open.length === 0) return;

  const prices = await getPricesForSymbols(open.map((o) => ({ symbol: o.symbol, assetType: o.assetType })));
  const startOfTodayUTC = new Date();
  startOfTodayUTC.setUTCHours(0, 0, 0, 0);

  for (const order of open) {
    // Expire day orders placed before today.
    if (order.timeInForce === 'day' && order.createdAt < startOfTodayUTC) {
      order.status = 'cancelled';
      order.reason = 'Day order expired';
      await order.save();
      continue;
    }

    const price = prices[order.symbol];
    if (price == null) continue;
    if (!engine.shouldFill(order.type, order.side, price, order.limitPrice, order.stopPrice)) continue;

    const val = await currentValuation(userId, acct);
    const existing = val.positions.find((p) => p.symbol === order.symbol)?.quantity ?? 0;
    const fillPrice = engine.computeFillPrice(order.side, order.type, price, order.limitPrice, order.stopPrice);
    const afford = engine.canAfford(order.side, order.quantity, fillPrice, val.buyingPower, existing);

    if (!afford.ok) {
      order.status = 'rejected';
      order.reason = afford.reason;
      await order.save();
      continue;
    }

    await executeFill(userId, acct, order.side, order.symbol, order.assetType, order.quantity, fillPrice);
    order.status = 'filled';
    order.filledPrice = fillPrice;
    order.filledQty = order.quantity;
    order.filledAt = new Date();
    await order.save();
  }

  await runMarginCall(userId, acct);
}

// ── Public operations (called by server actions / inngest) ───────────────────
export async function placeOrderForUser(userId: string, input: PlaceOrderInput): Promise<EngineResult> {
  await connectToDatabase();
  const account = await getOrCreateAccount(userId);

  const symbol = input.symbol?.toUpperCase().trim();
  const quantity = Number(input.quantity);
  if (!symbol) return { ok: false, error: 'Symbol required' };
  if (!(quantity > 0)) return { ok: false, error: 'Quantity must be positive' };

  const tif = input.timeInForce ?? 'gtc';
  const live = await getExecutionPrice(symbol, input.assetType);
  if (live == null) return { ok: false, error: `No live price for ${symbol}` };

  const val = await currentValuation(userId, account);
  const existing = val.positions.find((p) => p.symbol === symbol)?.quantity ?? 0;

  if (input.type === 'market') {
    const afford = engine.canAfford(input.side, quantity, live, val.buyingPower, existing);
    if (!afford.ok) return { ok: false, error: afford.reason! };
    const fillPrice = engine.computeFillPrice(input.side, 'market', live);
    await executeFill(userId, account, input.side, symbol, input.assetType, quantity, fillPrice);
    await PaperOrderModel.create({
      userId, symbol, assetType: input.assetType, side: input.side, type: 'market', quantity,
      timeInForce: tif, status: 'filled', filledPrice: fillPrice, filledQty: quantity,
      createdAt: new Date(), filledAt: new Date(),
    });
    await runMarginCall(userId, account);
    return { ok: true };
  }

  // limit / stop
  if (input.type === 'limit' && !(Number(input.limitPrice) > 0)) return { ok: false, error: 'Limit price required' };
  if (input.type === 'stop' && !(Number(input.stopPrice) > 0)) return { ok: false, error: 'Stop price required' };

  const refPrice = input.limitPrice ?? input.stopPrice ?? live;
  const afford = engine.canAfford(input.side, quantity, refPrice, val.buyingPower, existing);
  if (!afford.ok) return { ok: false, error: afford.reason! };

  await PaperOrderModel.create({
    userId, symbol, assetType: input.assetType, side: input.side, type: input.type, quantity,
    limitPrice: input.limitPrice, stopPrice: input.stopPrice, timeInForce: tif, status: 'open',
    createdAt: new Date(),
  });

  // A limit order may already be marketable — try to fill immediately.
  await evaluateUserOpenOrders(userId, account);
  return { ok: true };
}

export async function cancelOrderForUser(userId: string, orderId: string): Promise<EngineResult> {
  await connectToDatabase();
  const order = await PaperOrderModel.findOne({ _id: orderId, userId, status: 'open' });
  if (!order) return { ok: false, error: 'Open order not found' };
  order.status = 'cancelled';
  order.reason = 'Cancelled by user';
  await order.save();
  return { ok: true };
}

export async function resetAccountForUser(userId: string): Promise<EngineResult> {
  await connectToDatabase();
  await Promise.all([
    PaperPositionModel.deleteMany({ userId }),
    PaperOrderModel.deleteMany({ userId }),
    PaperTradeModel.deleteMany({ userId }),
  ]);
  await PaperAccountModel.updateOne(
    { userId },
    { $set: { cash: engine.STARTING_CASH, startingCash: engine.STARTING_CASH }, $inc: { resetCount: 1 } },
    { upsert: true },
  );
  return { ok: true };
}

export async function buildSnapshot(userId: string): Promise<PortfolioSnapshot> {
  await connectToDatabase();
  const account = await getOrCreateAccount(userId);
  const positions = await loadPositionStates(userId);

  // Richer quotes (price + today's % change) for display valuation.
  const quotes = await getQuotesForSymbols(positions.map((p) => ({ symbol: p.symbol, assetType: p.assetType })));
  const prices: Record<string, number> = {};
  const dayChange: Record<string, number> = {};
  for (const [sym, q] of Object.entries(quotes)) { prices[sym] = q.price; dayChange[sym] = q.changePercent; }

  const valuation = engine.valuePortfolio(account.cash, account.startingCash, positions, prices, dayChange);

  // Persist an equity sample for the performance curve.
  await recordEquityPoint(userId, valuation.equity, account.cash);

  const since24h = new Date(Date.now() - 24 * 3600 * 1000);
  const [openOrders, recentTrades, allTrades, points, recentlyFilled] = await Promise.all([
    PaperOrderModel.find({ userId, status: 'open' }).sort({ createdAt: -1 }).lean(),
    PaperTradeModel.find({ userId }).sort({ executedAt: -1 }).limit(50).lean(),
    PaperTradeModel.find({ userId }).select('realizedPnl').lean(),
    PaperEquityPointModel.find({ userId }).sort({ timestamp: 1 }).lean(),
    PaperOrderModel.find({ userId, status: 'filled', type: { $in: ['limit', 'stop'] }, filledAt: { $gte: since24h } })
      .sort({ filledAt: -1 }).lean(),
  ]);

  const equityCurve: EquityPoint[] = (points as any[]).map((p) => ({ t: new Date(p.timestamp).getTime(), equity: p.equity }));
  const stats = engine.computeStats((allTrades as any[]).map((t) => ({ realizedPnl: t.realizedPnl || 0 })));

  // Today's P&L = current equity − equity as of the last point before today (UTC).
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  const startMs = startOfToday.getTime();
  let refEquity = account.startingCash;
  for (const pt of equityCurve) { if (pt.t < startMs) refEquity = pt.equity; else break; }
  const todayPnl = Math.round((valuation.equity - refEquity + Number.EPSILON) * 100) / 100;
  const todayPnlPercent = refEquity > 0 ? Math.round((todayPnl / refEquity) * 10000) / 100 : 0;

  return {
    authenticated: true,
    valuation,
    openOrders: (openOrders as any[]).map(toOrderDTO),
    recentTrades: (recentTrades as any[]).map(toTradeDTO),
    equityCurve,
    stats,
    todayPnl,
    todayPnlPercent,
    recentlyFilledOrders: (recentlyFilled as any[]).map(toOrderDTO),
  };
}

export async function getLeaderboard(currentUserId: string | null): Promise<LeaderboardEntry[]> {
  const mongoose = await connectToDatabase();
  const [accounts, allPositions] = await Promise.all([
    PaperAccountModel.find().lean(),
    PaperPositionModel.find().lean(),
  ]);
  if (accounts.length === 0) return [];

  const positionsByUser = new Map<string, engine.PositionState[]>();
  for (const p of allPositions as any[]) {
    const list = positionsByUser.get(p.userId) ?? [];
    list.push({ symbol: String(p.symbol), assetType: p.assetType, quantity: p.quantity, avgCost: p.avgCost });
    positionsByUser.set(p.userId, list);
  }

  const prices = await getPricesForSymbols(
    (allPositions as any[]).map((p) => ({ symbol: String(p.symbol), assetType: p.assetType })),
  );

  // Map userId → display name from the Better Auth `user` collection.
  const nameById = new Map<string, string>();
  try {
    const db = mongoose.connection.db;
    if (db) {
      const users = await db.collection('user').find({}, { projection: { name: 1, id: 1 } }).toArray();
      for (const u of users) {
        const name = (u as any).name || 'Trader';
        if ((u as any).id) nameById.set(String((u as any).id), name);
        if (u._id) nameById.set(String(u._id), name);
      }
    }
  } catch {
    /* names are best-effort */
  }

  const rows = (accounts as any[]).map((a) => {
    const val = engine.valuePortfolio(a.cash, a.startingCash, positionsByUser.get(a.userId) ?? [], prices);
    return {
      userId: a.userId as string,
      name: nameById.get(a.userId) || 'Trader',
      equity: val.equity,
      totalReturnPercent: val.totalReturnPercent,
    };
  });

  rows.sort((a, b) => b.totalReturnPercent - a.totalReturnPercent);

  return rows.slice(0, 50).map((r, i) => ({
    rank: i + 1,
    name: r.name,
    equity: r.equity,
    totalReturnPercent: r.totalReturnPercent,
    isCurrentUser: currentUserId != null && r.userId === currentUserId,
  }));
}

/** Value the account and append an equity-curve point (used by the cron after fills). */
export async function recordEquitySnapshot(userId: string): Promise<void> {
  await connectToDatabase();
  const account = await getOrCreateAccount(userId);
  const positions = await loadPositionStates(userId);
  const prices = await getPricesForSymbols(positions.map((p) => ({ symbol: p.symbol, assetType: p.assetType })));
  const val = engine.valuePortfolio(account.cash, account.startingCash, positions, prices);
  await recordEquityPoint(userId, val.equity, account.cash);
}

/** Used by the Inngest cron: every account that currently has resting orders. */
export async function userIdsWithOpenOrders(): Promise<string[]> {
  await connectToDatabase();
  const ids = await PaperOrderModel.distinct('userId', { status: 'open' });
  return ids.map((x) => String(x));
}
