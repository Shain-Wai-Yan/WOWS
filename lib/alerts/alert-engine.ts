/**
 * Persistence and evaluation for price alerts.
 *
 * Keyed by `userId` with no session handling anywhere in this file — the thin
 * wrappers in `lib/actions/alerts.actions.ts` resolve the session and pass the
 * id in, exactly like `lib/paper-trading/order-engine.ts`. That is what lets
 * the standalone worker call the same code with no request to authenticate.
 */
import { connectToDatabase } from '../../database/mongoose.ts';
import { PriceAlertModel, type AlertCondition } from '../../database/models/alert.model.ts';
import { getQuotesForSymbols, getVolumeStats, type VolumeStats } from '../../lib/paper-trading/pricing.ts';
import * as engine from '../../lib/alerts/engine.ts';
import { addAlertSymbol, removeAlertSymbol, getAlertSymbols } from '../../lib/redis/alert-symbols.ts';

const CONDITIONS: readonly AlertCondition[] = ['above', 'below', 'percentChange', 'volumeSpike'];
type AlertSymbolDocument = { symbol?: unknown };

/**
 * Narrow a stored condition to the union.
 *
 * Falls back to `above` for anything unrecognised. The previous version tested
 * only for `'below'` and treated everything else as `'above'`, which was fine
 * when those were the only two and silently mis-evaluates every new condition
 * now that they are not.
 */
const normalizeCondition = (value: unknown): AlertCondition =>
  CONDITIONS.includes(value as AlertCondition) ? (value as AlertCondition) : 'above';

export interface AlertView {
  id: string;
  symbol: string;
  company: string;
  assetType: 'stock' | 'crypto';
  condition: AlertCondition;
  threshold: number;
  status: 'active' | 'triggered' | 'cancelled';
  triggeredPrice?: number;
  triggeredAt?: string;
  createdAt: string;
}

export interface AlertResult {
  success: boolean;
  error?: string;
}

/** Shape handed to the notifier for each alert that fired. */
export interface TriggeredAlert {
  id: string;
  userId: string;
  symbol: string;
  company: string;
  condition: AlertCondition;
  threshold: number;
  price: number;
  /** Present for every fire; the volume-spike email renders these too. */
  changePercent?: number;
  volume?: number;
  averageVolume?: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- lean() returns loosely typed documents */
function toView(doc: any): AlertView {
  return {
    id: String(doc._id),
    symbol: String(doc.symbol),
    company: String(doc.company ?? doc.symbol),
    assetType: doc.assetType === 'crypto' ? 'crypto' : 'stock',
    condition: normalizeCondition(doc.condition),
    threshold: Number(doc.threshold),
    status: doc.status ?? 'active',
    triggeredPrice: doc.triggeredPrice != null ? Number(doc.triggeredPrice) : undefined,
    triggeredAt: doc.triggeredAt ? new Date(doc.triggeredAt).toISOString() : undefined,
    createdAt: new Date(doc.createdAt ?? Date.now()).toISOString(),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export async function listAlertsForUser(userId: string): Promise<AlertView[]> {
  await connectToDatabase();

  const docs = await PriceAlertModel.find({ userId })
    .sort({ status: 1, createdAt: -1 })
    .limit(200)
    .lean();

  return docs.map(toView);
}

export async function createAlertForUser(
  userId: string,
  input: {
    symbol: string;
    company: string;
    condition: AlertCondition;
    threshold: unknown;
    assetType?: 'stock' | 'crypto';
  },
): Promise<AlertResult & { alert?: AlertView }> {
  await connectToDatabase();

  const parsedSymbol = engine.parseSymbol(input.symbol);
  if ('error' in parsedSymbol) return { success: false, error: parsedSymbol.error };
  const symbol = parsedSymbol.value;
  if (input.assetType !== undefined && input.assetType !== 'stock' && input.assetType !== 'crypto') {
    return { success: false, error: 'Choose a valid asset type.' };
  }
  if (typeof input.company !== 'string' || input.company.trim().length === 0) {
    return { success: false, error: 'A company name is required.' };
  }

  // Condition first, then threshold — the bounds depend on it, and validating
  // "3" as a price before knowing it is a volume multiple gets both wrong.
  if (!CONDITIONS.includes(input.condition)) {
    return { success: false, error: 'Choose what should trigger this alert.' };
  }

  const parsed = engine.parseThreshold(input.threshold, input.condition);
  if ('error' in parsed) return { success: false, error: parsed.error };

  const activeCount = await PriceAlertModel.countDocuments({ userId, status: 'active' });
  if (activeCount >= engine.MAX_ACTIVE_ALERTS_PER_USER) {
    return {
      success: false,
      error: `You can have ${engine.MAX_ACTIVE_ALERTS_PER_USER} active alerts at a time. Delete one to add another.`,
    };
  }

  // A duplicate is almost always a double submit rather than an intention.
  const duplicate = await PriceAlertModel.findOne({
    userId,
    symbol,
    condition: input.condition,
    threshold: parsed.value,
    status: 'active',
  }).lean();

  if (duplicate) {
    return { success: false, error: 'You already have that exact alert.' };
  }

  const doc = await PriceAlertModel.create({
    userId,
    symbol,
    // Free text, unlike the symbol, so it is only bounded — the mailer escapes
    // it before it reaches an email template.
    company: input.company.trim().slice(0, 120),
    assetType: input.assetType ?? 'stock',
    condition: input.condition,
    threshold: parsed.value,
    status: 'active',
    createdAt: new Date(),
  }).catch((error: unknown) => {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
      throw new Error('DUPLICATE_ACTIVE_ALERT');
    }
    throw error;
  });

  // Keep the Redis symbol index up to date. Fire-and-forget — a Redis hiccup
  // must never fail a user's alert creation.
  addAlertSymbol(symbol).catch(() => {});

  return { success: true, alert: toView(doc.toObject()) };
}

export async function deleteAlertForUser(userId: string, alertId: string): Promise<AlertResult> {
  await connectToDatabase();

  // Fetch the symbol before deleting so we can clean up the Redis index.
  const toDelete = await PriceAlertModel.findOne({ _id: alertId, userId }).select('symbol').lean();

  // Scoped by userId as well as id, so a guessed id from another account
  // deletes nothing.
  const result = await PriceAlertModel.deleteOne({ _id: alertId, userId });

  if (result.deletedCount === 0) return { success: false, error: 'Alert not found.' };

  // Remove from the Redis symbol index only if no other active alerts still
  // exist for this symbol. Fire-and-forget — a Redis hiccup must not fail
  // the deletion response.
  if (toDelete) {
    const symbol = String((toDelete as AlertSymbolDocument).symbol);
    PriceAlertModel.countDocuments({ symbol, status: 'active' })
      .then((remaining) => { if (remaining === 0) return removeAlertSymbol(symbol); })
      .catch(() => {});
  }

  return { success: true };
}

/** Re-arms a triggered alert without making the user retype it. */
export async function reactivateAlertForUser(userId: string, alertId: string): Promise<AlertResult> {
  await connectToDatabase();

  const activeCount = await PriceAlertModel.countDocuments({ userId, status: 'active' });
  if (activeCount >= engine.MAX_ACTIVE_ALERTS_PER_USER) {
    return { success: false, error: 'You are at the active alert limit.' };
  }

  // Fetch the symbol so we can re-add it to the Redis index after reactivation.
  const doc = await PriceAlertModel.findOne({ _id: alertId, userId }).select('symbol').lean();

  const result = await PriceAlertModel.updateOne(
    { _id: alertId, userId, status: { $in: ['triggered', 'cancelled'] } },
    { $set: { status: 'active' }, $unset: { triggeredAt: '', triggeredPrice: '', notifiedAt: '' } },
  );

  if (result.matchedCount === 0) return { success: false, error: 'Alert not found.' };

  // Re-add to the Redis index. Fire-and-forget.
  if (doc) addAlertSymbol(String((doc as AlertSymbolDocument).symbol)).catch(() => {});

  return { success: true };
}

/**
 * Sweeps every active alert across all users and returns the ones that fired.
 *
 * Prices are fetched once per distinct symbol, not once per alert — see
 * `engine.groupBySymbol`.
 *
 * Claiming a triggered alert is a conditional update on `status: 'active'`, so
 * if two runs of the cron ever overlap only one of them wins the write and the
 * user gets one email rather than two. Reading, deciding and then writing would
 * leave exactly that gap.
 */
export async function evaluateActiveAlerts(): Promise<TriggeredAlert[]> {
  await connectToDatabase();

  const active = await PriceAlertModel.find({ status: 'active' })
    .select({ userId: 1, symbol: 1, company: 1, assetType: 1, condition: 1, threshold: 1 })
    .lean();

  if (active.length === 0) return [];

  const grouped = engine.groupBySymbol(
    active.map((a) => ({
      id: String(a._id),
      userId: String(a.userId),
      symbol: String(a.symbol),
      company: String(a.company ?? a.symbol),
      assetType: (a.assetType === 'crypto' ? 'crypto' : 'stock') as 'stock' | 'crypto',
      condition: normalizeCondition(a.condition),
      threshold: Number(a.threshold),
    })),
  );

  // Use the Redis symbol index to build the pricing input when available.
  // If the index is empty (Redis unconfigured, first run, or drift), fall
  // back to deriving the list from the full alert documents just fetched.
  const redisSymbols = await getAlertSymbols();
  // Redis is an optimization, not the source of truth. It can contain a
  // partial set when a create/update races a worker sweep or an index write
  // is interrupted. Always add MongoDB symbols missing from the index so an
  // active alert can never be silently skipped; stale Redis symbols are still
  // discarded by the `grouped.has` filter.
  const indexedSymbols = new Set(redisSymbols);
  const symbolsToQuote = redisSymbols.length > 0
    ? [
        ...redisSymbols.filter((symbol) => grouped.has(symbol)),
        ...Array.from(grouped.keys()).filter((symbol) => !indexedSymbols.has(symbol)),
      ]
    : Array.from(grouped.keys());
  const symbolInputs = symbolsToQuote.map((symbol) => ({
    symbol,
    assetType: grouped.get(symbol)![0].assetType,
  }));

  // Quotes carry price *and* today's move, so one batch serves three of the
  // four conditions. Volume history is a heavier, separate request, so only the
  // symbols that actually have a volume-spike alert pay for it.
  const spikeSymbols = symbolInputs.filter(({ symbol }) =>
    grouped.get(symbol)!.some((a) => a.condition === 'volumeSpike'),
  );

  const [quotes, volumes] = await Promise.all([
    getQuotesForSymbols(symbolInputs),
    spikeSymbols.length > 0
      ? getVolumeStats(spikeSymbols)
      : Promise.resolve({} as Record<string, VolumeStats>),
  ]);

  const fired: TriggeredAlert[] = [];

  for (const [symbol, alerts] of grouped) {
    const quote = quotes[symbol];
    // No quote this tick — leave the alerts active and try again next minute
    // rather than treating a provider hiccup as "condition not met".
    if (!quote) continue;

    const sample: engine.MarketSample = {
      price: quote.price,
      changePercent: quote.changePercent,
      ...volumes[symbol],
    };

    for (const alert of alerts) {
      if (!engine.shouldTrigger(alert, sample)) continue;

      const claimed = await PriceAlertModel.findOneAndUpdate(
        { _id: alert.id, status: 'active' },
        {
          $set: {
            status: 'triggered',
            triggeredPrice: quote.price,
            triggeredAt: new Date(),
          },
        },
        { new: true },
      );

      if (!claimed) continue; // another run got there first

      fired.push({
        id: alert.id,
        userId: alert.userId,
        symbol: alert.symbol,
        company: alert.company,
        condition: alert.condition,
        threshold: alert.threshold,
        price: quote.price,
        changePercent: quote.changePercent,
        volume: sample.volume,
        averageVolume: sample.averageVolume,
      });
    }
  }

  return fired;
}

/**
 * Leases an alert for a notification attempt. Succeeds only if unclaimed or
 * the previous lease is stale (crashed mid-send) — bounds how long a failed
 * attempt blocks a retry without ever marking the alert as delivered.
 */
export async function leaseAlertForNotification(alertId: string): Promise<boolean> {
  await connectToDatabase();
  const staleBefore = new Date(Date.now() - 2 * 60 * 1000); // 2 min lease
  const res = await PriceAlertModel.updateOne(
    {
      _id: alertId,
      notifiedAt: null,
      $or: [{ notifyLeaseAt: null }, { notifyLeaseAt: { $lt: staleBefore } }],
    },
    { $set: { notifyLeaseAt: new Date() } },
  );
  return res.modifiedCount === 1;
}

/** Marks an alert as actually delivered. Only called after a successful send. */
export async function markAlertNotified(alertId: string): Promise<void> {
  await connectToDatabase();
  await PriceAlertModel.updateOne({ _id: alertId }, { $set: { notifiedAt: new Date() } });
}

/* eslint-disable @typescript-eslint/no-explicit-any -- lean() returns loosely typed documents */
export async function findUnnotifiedTriggeredAlerts(): Promise<TriggeredAlert[]> {
  await connectToDatabase();
  const staleBefore = new Date(Date.now() - 2 * 60 * 1000);
  const docs = await PriceAlertModel.find({
    status: 'triggered',
    notifiedAt: null,
    $or: [{ notifyLeaseAt: null }, { notifyLeaseAt: { $lt: staleBefore } }],
  }).lean();
  return docs.map((a: any) => ({
    id: String(a._id), userId: String(a.userId), symbol: String(a.symbol),
    company: String(a.company ?? a.symbol), condition: normalizeCondition(a.condition),
    threshold: Number(a.threshold), price: a.triggeredPrice ?? 0,
  }));
}
/* eslint-enable @typescript-eslint/no-explicit-any */
