/**
 * Persistence and evaluation for price alerts.
 *
 * Keyed by `userId` with no session handling anywhere in this file — the thin
 * wrappers in `lib/actions/alerts.actions.ts` resolve the session and pass the
 * id in, exactly like `lib/paper-trading/order-engine.ts`. That is what lets
 * the standalone worker call the same code with no request to authenticate.
 */
import { connectToDatabase } from '../../database/mongoose.ts';
import { withQuotaMutation } from '../quota.ts';
import { PriceAlertModel, type AlertCondition } from '../../database/models/alert.model.ts';
import { getQuotesForSymbols, getVolumeStats, type VolumeStats } from '../../lib/paper-trading/pricing.ts';
import * as engine from '../../lib/alerts/engine.ts';
import { isCryptoVenue } from '../market-engine/types.ts';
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

function alertAssetType(symbol: string, stored: unknown): 'stock' | 'crypto' {
  // Older crypto detail pages used the stock default with a venue-qualified pair.
  const venue = symbol.includes(':') ? symbol.split(':', 1)[0].toLowerCase() : '';
  return stored === 'crypto' || isCryptoVenue(venue) ? 'crypto' : 'stock';
}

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
    assetType: alertAssetType(String(doc.symbol), doc.assetType),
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

  const result = await withQuotaMutation<AlertResult & { alert?: AlertView }>(
    userId, 'activeAlerts', PriceAlertModel, { userId, status: 'active' }, async (session, count) => {
      const duplicate = await PriceAlertModel.exists({
        userId, symbol, condition: input.condition, threshold: parsed.value, status: 'active',
      }).session(session);
      if (duplicate) return { success: false, error: 'You already have that exact alert.' };
      if (count >= engine.MAX_ACTIVE_ALERTS_PER_USER) {
        return { success: false, error: `You can have ${engine.MAX_ACTIVE_ALERTS_PER_USER} active alerts at a time. Delete one to add another.` };
      }
      const [doc] = await PriceAlertModel.create([{
        userId, symbol, company: input.company.trim().slice(0, 120),
        assetType: alertAssetType(symbol, input.assetType), condition: input.condition,
        threshold: parsed.value, status: 'active', createdAt: new Date(),
      }], { session });
      return { success: true, alert: toView(doc.toObject()) };
    },
  );
  if (result.success) addAlertSymbol(symbol).catch(() => {});
  return result;
}

export async function deleteAlertForUser(userId: string, alertId: string): Promise<AlertResult> {
  await connectToDatabase();

  const toDelete = await withQuotaMutation(
    userId, 'activeAlerts', PriceAlertModel, { userId, status: 'active' }, async (session) =>
      PriceAlertModel.findOneAndDelete({ _id: alertId, userId }, { session }).select('symbol').lean(),
  );
  if (!toDelete) return { success: false, error: 'Alert not found.' };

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

  const result = await withQuotaMutation<AlertResult & { symbol?: string }>(
    userId, 'activeAlerts', PriceAlertModel, { userId, status: 'active' }, async (session, count) => {
      const doc = await PriceAlertModel.findOne({ _id: alertId, userId }).session(session);
      if (!doc) return { success: false, error: 'Alert not found.' };
      if (doc.status === 'active') return { success: true, symbol: doc.symbol };
      if (count >= engine.MAX_ACTIVE_ALERTS_PER_USER) return { success: false, error: 'You are at the active alert limit.' };
      await PriceAlertModel.updateOne(
        { _id: alertId, userId, status: { $in: ['triggered', 'cancelled'] } },
        { $set: { status: 'active' }, $unset: { triggeredAt: '', triggeredPrice: '', notifiedAt: '' } },
        { session },
      );
      return { success: true, symbol: doc.symbol };
    },
  );
  if (result.success && result.symbol) addAlertSymbol(result.symbol).catch(() => {});
  return { success: result.success, ...(result.error ? { error: result.error } : {}) };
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

  const alerts = active.map((row) => ({
    id: String(row._id),
    userId: String(row.userId),
    symbol: String(row.symbol),
    company: String(row.company ?? row.symbol),
    assetType: alertAssetType(String(row.symbol), row.assetType),
    condition: normalizeCondition(row.condition),
    threshold: Number(row.threshold),
  }));

  // The same ticker can exist as both an equity and a token.
  const indexedSymbols = await getAlertSymbols();
  const priced = await Promise.all((['stock', 'crypto'] as const).map(async (assetType) => {
    const grouped = engine.groupBySymbol(alerts.filter((alert) => alert.assetType === assetType));
    const symbols = [...new Set([...indexedSymbols, ...grouped.keys()])].filter((symbol) => grouped.has(symbol));
    const inputs = symbols.map((symbol) => ({ symbol, assetType }));
    const spikes = inputs.filter(({ symbol }) => grouped.get(symbol)?.some((alert) => alert.condition === 'volumeSpike'));
    const [quotes, volumes] = await Promise.all([
      getQuotesForSymbols(inputs),
      spikes.length ? getVolumeStats(spikes) : Promise.resolve({} as Record<string, VolumeStats>),
    ]);
    return { grouped, quotes, volumes };
  }));

  const fired: TriggeredAlert[] = [];

  for (const { grouped, quotes, volumes } of priced) {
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

        const claimed = await withQuotaMutation(
          alert.userId, 'activeAlerts', PriceAlertModel, { userId: alert.userId, status: 'active' }, async (session) =>
            PriceAlertModel.findOneAndUpdate(
              { _id: alert.id, userId: alert.userId, status: 'active' },
              { $set: { status: 'triggered', triggeredPrice: quote.price, triggeredAt: new Date() } },
              { new: true, session },
            ),
        );
        if (!claimed) continue;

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
