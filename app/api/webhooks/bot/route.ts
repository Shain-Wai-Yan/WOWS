import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual, createHash } from 'node:crypto';
import { connectToDatabase } from '../../../../database/mongoose.ts';
import { PaperAccountModel, PaperPositionModel } from '../../../../database/models/paperTrading.model.ts';
import { BotQuarantineModel } from '../../../../database/models/botQuarantine.model.ts';
import { resolveServerBotConfig } from '../../../../lib/bot-trading/bot-config.ts';
import { placeOrderForUser } from '../../../../lib/paper-trading/order-engine.ts';
import { formatVenuePair } from '../../../../lib/paper-trading/crypto-pricing.ts';
import {
  withWritePermit,
  isBackupWriteBlockedError,
  BACKUP_MAINTENANCE_MESSAGE,
} from '../../../../database/backup-gate.ts';

export const dynamic = 'force-dynamic';

export interface BotFillPayload {
  botId: string;
  tradeId: number | string;
  orderId: string;
  eventType: 'entry_fill' | 'exit_fill';
  isEntry: boolean;
  pair: string;
  side: 'buy' | 'sell';
  filledAmount: number;
  fillPrice: number;
  cost?: number;
  timestamp?: number;
  strategy?: string;
  tag?: string;
}

// In-process serialization queue per bot to prevent concurrent race conditions
// on exposure validation and position holdings checks.
const botQueueMap = new Map<string, Promise<unknown>>();

function serializeBotAction<T>(botId: string, action: () => Promise<T>): Promise<T> {
  const currentChain = botQueueMap.get(botId) ?? Promise.resolve();
  const nextChain = currentChain.then(action);
  botQueueMap.set(botId, nextChain.catch(() => undefined));
  return nextChain;
}

export function verifyBotAuth(req: NextRequest): boolean {
  const secret = process.env.BOT_API_KEY;
  if (!secret) return false;

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;

  const providedToken = authHeader.slice(7).trim();
  const expectedBuf = Buffer.from(secret, 'utf-8');
  const providedBuf = Buffer.from(providedToken, 'utf-8');

  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * GET /api/webhooks/bot or /api/webhooks/bot/positions
 * Startup position reconciliation endpoint.
 * Note: omits internal system identifiers (e.g. ownerUserId) to protect privacy.
 */
export async function GET(req: NextRequest) {
  if (!verifyBotAuth(req)) {
    return NextResponse.json({ error: 'Unauthorized: Invalid or missing Bearer token' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const botId = searchParams.get('botId') || process.env.BOT_REGISTERED_ID || 'freqtrade-alpha-1';

  const botConfig = resolveServerBotConfig(botId);
  if (!botConfig) {
    return NextResponse.json({ error: `Unauthorized: Bot ID '${botId}' is not registered` }, { status: 403 });
  }

  await connectToDatabase();

  const [account, positions, unresolvedQuarantines] = await Promise.all([
    PaperAccountModel.findOne({ userId: botConfig.ownerUserId }).lean(),
    PaperPositionModel.find({ userId: botConfig.ownerUserId, quantity: { $gt: 0 } }).lean(),
    BotQuarantineModel.countDocuments({ botId: botConfig.botId, resolved: false }),
  ]);

  const cash = Number(account?.cash ?? 0);
  const currentExposure = positions.reduce(
    (sum, p) => sum + (Number(p.costBasisUsd) || (Number(p.quantity) * Number(p.avgCostNative))),
    0
  );
  const totalEquity = cash + currentExposure;

  // Derive operational status: unresolved quarantine is a first-class state
  let status: 'running' | 'paused' | 'attention_required' = 'running';
  if (unresolvedQuarantines > 0) {
    status = 'attention_required';
  } else if (!botConfig.allowEntries) {
    status = 'paused';
  }

  return NextResponse.json({
    botId: botConfig.botId,
    status,
    limits: {
      maxOrderNotional: botConfig.maxOrderNotional,
      maxAggregateExposure: botConfig.maxAggregateExposure,
      maxOpenPositions: botConfig.maxOpenPositions,
    },
    account: {
      cash,
      totalEquity,
      currentExposure,
    },
    positions: positions.map((p) => ({
      symbol: p.symbol,
      quantity: Number(p.quantity),
      avgCostNative: Number(p.avgCostNative),
      costBasisUsd: Number(p.costBasisUsd ?? 0),
      updatedAt: p.updatedAt,
    })),
    unresolvedQuarantineCount: unresolvedQuarantines,
    serverTime: Date.now(),
  });
}

/**
 * POST /api/webhooks/bot
 * Authoritative fill ingestion endpoint with serialized exposure enforcement and durable quarantine.
 */
export async function POST(req: NextRequest) {
  // 1. Bearer Token Verification
  if (!verifyBotAuth(req)) {
    return NextResponse.json({ error: 'Unauthorized: Invalid or missing Bearer token' }, { status: 401 });
  }

  // 2. Parse and Validate JSON Body
  let body: BotFillPayload;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const {
    botId,
    tradeId,
    orderId,
    eventType,
    isEntry,
    pair,
    side,
    filledAmount,
    fillPrice,
  } = body;

  if (!botId || typeof botId !== 'string') {
    return NextResponse.json({ error: 'Missing or invalid botId' }, { status: 400 });
  }
  if (tradeId === undefined || tradeId === null || String(tradeId).trim() === '') {
    return NextResponse.json({ error: 'Missing or invalid tradeId' }, { status: 400 });
  }
  const cleanOrderId = String(orderId ?? '').trim();
  if (!cleanOrderId) {
    return NextResponse.json({ error: 'Missing or invalid orderId' }, { status: 400 });
  }
  if (eventType !== 'entry_fill' && eventType !== 'exit_fill') {
    return NextResponse.json({ error: 'eventType must be entry_fill or exit_fill' }, { status: 400 });
  }
  if (typeof isEntry !== 'boolean') {
    return NextResponse.json({ error: 'isEntry must be a boolean' }, { status: 400 });
  }
  if (!pair || typeof pair !== 'string') {
    return NextResponse.json({ error: 'Missing or invalid pair' }, { status: 400 });
  }
  if (side !== 'buy' && side !== 'sell') {
    return NextResponse.json({ error: 'side must be buy or sell' }, { status: 400 });
  }
  if (typeof filledAmount !== 'number' || !Number.isFinite(filledAmount) || filledAmount <= 0) {
    return NextResponse.json({ error: 'filledAmount must be a positive finite number' }, { status: 400 });
  }
  if (typeof fillPrice !== 'number' || !Number.isFinite(fillPrice) || fillPrice <= 0) {
    return NextResponse.json({ error: 'fillPrice must be a positive finite number' }, { status: 400 });
  }

  // 3. Server-Managed Bot Configuration & Identity (Addition A)
  const botConfig = resolveServerBotConfig(botId);
  if (!botConfig) {
    await connectToDatabase();
    await BotQuarantineModel.create({
      botId,
      tradeId,
      orderId: cleanOrderId,
      eventType,
      reason: `Unregistered or unauthorized botId: ${botId}`,
      rawPayload: body as unknown as Record<string, unknown>,
      createdAt: new Date(),
      resolved: false,
    });
    return NextResponse.json({ error: `Unauthorized: Bot ID '${botId}' is not registered` }, { status: 403 });
  }

  await connectToDatabase();

  // 4. Accounting-Safe Kill Switch (Addition B)
  // When allowEntries is false, halt new buys but ALWAYS allow exits and recovery
  if (isEntry && !botConfig.allowEntries) {
    await withWritePermit('bot.quarantine', async () => {
      await BotQuarantineModel.create({
        botId,
        tradeId,
        orderId: cleanOrderId,
        eventType,
        reason: 'Circuit breaker active: New bot entries are currently paused',
        rawPayload: body as unknown as Record<string, unknown>,
        createdAt: new Date(),
        resolved: false,
      });
    });
    return NextResponse.json(
      { error: 'Circuit breaker active: New bot entries are currently paused' },
      { status: 403 },
    );
  }

  // 5. Symbol Normalization
  const { productId: normalizedSymbol } = formatVenuePair('binance', pair);
  if (!/^[A-Z0-9.\-=]{1,15}$/.test(normalizedSymbol)) {
    return NextResponse.json({ error: `Unsupported or invalid symbol format: ${normalizedSymbol}` }, { status: 400 });
  }

  // Serialize execution per bot to prevent concurrent race conditions on exposure and holdings
  return serializeBotAction(botConfig.botId, async () => {
    return withWritePermit('bot.fill', async () => {
    // 6. Server-Side Exposure & Sizing Enforcement
    if (isEntry) {
      const notional = filledAmount * fillPrice;

      // Single order notional ceiling
      if (notional > botConfig.maxOrderNotional) {
        const reason = `Order notional ($${notional.toFixed(2)}) exceeds maxOrderNotional limit ($${botConfig.maxOrderNotional.toFixed(2)})`;
        await BotQuarantineModel.create({
          botId,
          tradeId,
          orderId: cleanOrderId,
          eventType,
          reason,
          rawPayload: body as unknown as Record<string, unknown>,
          createdAt: new Date(),
          resolved: false,
        });
        return NextResponse.json({ error: reason }, { status: 422 });
      }

      const activePositions = await PaperPositionModel.find({
        userId: botConfig.ownerUserId,
        quantity: { $gt: 0 },
      }).lean();

      const currentExposure = activePositions.reduce(
        (sum, p) => sum + (Number(p.costBasisUsd) || (Number(p.quantity) * Number(p.avgCostNative))),
        0,
      );

      // Aggregate portfolio exposure ceiling (accurately handles both new symbols and adding to existing positions)
      if (currentExposure + notional > botConfig.maxAggregateExposure) {
        const reason = `Total exposure ($${(currentExposure + notional).toFixed(2)}) exceeds maxAggregateExposure limit ($${botConfig.maxAggregateExposure.toFixed(2)})`;
        await BotQuarantineModel.create({
          botId,
          tradeId,
          orderId: cleanOrderId,
          eventType,
          reason,
          rawPayload: body as unknown as Record<string, unknown>,
          createdAt: new Date(),
          resolved: false,
        });
        return NextResponse.json({ error: reason }, { status: 422 });
      }

      // Maximum concurrent open positions ceiling
      const isNewSymbol = !activePositions.some((p) => p.symbol === normalizedSymbol);
      if (isNewSymbol && activePositions.length >= botConfig.maxOpenPositions) {
        const reason = `Active positions count (${activePositions.length}) reached maxOpenPositions limit (${botConfig.maxOpenPositions})`;
        await BotQuarantineModel.create({
          botId,
          tradeId,
          orderId: cleanOrderId,
          eventType,
          reason,
          rawPayload: body as unknown as Record<string, unknown>,
          createdAt: new Date(),
          resolved: false,
        });
        return NextResponse.json({ error: reason }, { status: 422 });
      }
    }

    // 7. Spot Long-Only Invariant Enforcement
    if (!isEntry) {
      const existingPosition = await PaperPositionModel.findOne({
        userId: botConfig.ownerUserId,
        symbol: normalizedSymbol,
      }).lean();

      const heldQuantity = Number(existingPosition?.quantity ?? 0);
      if (heldQuantity <= 0) {
        const reason = `Cannot exit ${normalizedSymbol}: No active long position held in bot portfolio`;
        await BotQuarantineModel.create({
          botId,
          tradeId,
          orderId: cleanOrderId,
          eventType,
          reason,
          rawPayload: body as unknown as Record<string, unknown>,
          createdAt: new Date(),
          resolved: false,
        });
        return NextResponse.json({ error: reason }, { status: 400 });
      }
      if (filledAmount > heldQuantity + 1e-8) {
        const reason = `Exit quantity (${filledAmount}) exceeds current position holdings (${heldQuantity}) for ${normalizedSymbol}`;
        await BotQuarantineModel.create({
          botId,
          tradeId,
          orderId: cleanOrderId,
          eventType,
          reason,
          rawPayload: body as unknown as Record<string, unknown>,
          createdAt: new Date(),
          resolved: false,
        });
        return NextResponse.json({ error: reason }, { status: 400 });
      }
    }

    // 8. Deterministic, Order-Level Idempotency Key
    const requestId = createHash('sha256')
      .update(`ft-${botId}-${tradeId}-${cleanOrderId}-${eventType}`)
      .digest('hex')
      .slice(0, 32);

    const thesis = `[Bot: ${body.strategy || 'Freqtrade'}] ${eventType} trade #${tradeId} order #${cleanOrderId}${body.tag ? ` (${body.tag})` : ''}`.slice(0, 500);

    // 9. Atomic Order Execution via WOWS Paper Order Engine
    const result = await placeOrderForUser(botConfig.ownerUserId, {
      requestId,
      symbol: normalizedSymbol,
      assetType: 'crypto',
      side,
      type: 'market',
      quantity: filledAmount,
      venue: 'binance',
      thesis,
      allowOffHours: true,
    });

    if (result.ok) {
      return NextResponse.json({
        success: true,
        receipt: result.receipt,
        replayed: result.replayed ?? false,
      });
    }

    // 10. Error Classification & Quarantine
    if (result.error.includes('already used for different order details')) {
      return NextResponse.json(
        { error: 'Conflict: requestId was already committed for different order details' },
        { status: 409 },
      );
    }

    // Durably record the execution failure
    await BotQuarantineModel.create({
      botId,
      tradeId,
      orderId: cleanOrderId,
      eventType,
      reason: `Order engine failure: ${result.error}`,
      rawPayload: body as unknown as Record<string, unknown>,
      createdAt: new Date(),
      resolved: false,
    });

    return NextResponse.json({ error: result.error }, { status: 422 });
    });
  });
}
