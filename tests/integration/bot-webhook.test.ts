import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { resolve } from 'node:path';
import { NextRequest } from 'next/server';

vi.mock('../../lib/paper-trading/fx.ts', () => ({
  getExchangeRateQuote: async () => ({
    rate: 1,
    source: 'test',
    quoteType: 'market',
    isFallback: false,
    asOf: Date.now(),
  }),
  getExchangeRates: async () => ({ USD: 1, USDT: 1 }),
  validateObservationDate: () => ({ valid: true, date: '2026-10-10', timestamp: Date.now() }),
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('../../lib/better-auth/session.ts', () => ({ getSessionUserId: async () => 'bot-test-user' }));
vi.mock('../../lib/redis/ai-context-cache.ts', () => ({ invalidateAiContextCache: async () => {} }));
vi.mock('../../lib/observability/store.ts', () => ({ recordActivity: async () => {} }));

import {
  PaperAccountModel,
  PaperOrderModel,
  PaperPositionModel,
  PaperTradeModel,
  PaperEquityPointModel,
} from '../../database/models/paperTrading.model.ts';
import { PaperSubmissionModel } from '../../database/models/paperSubmission.model.ts';
import { PaperWorkModel } from '../../database/models/paperWork.model.ts';
import { BotQuarantineModel } from '../../database/models/botQuarantine.model.ts';
import { BotHeartbeatModel, BotEventLogModel } from '../../database/models/botTelemetry.model.ts';
import * as cryptoPricing from '../../lib/paper-trading/crypto-pricing.ts';
import { connectToDatabase } from '../../database/mongoose.ts';
import { POST, GET, type BotFillPayload } from '../../app/api/webhooks/bot/route.ts';
import { POST as postTelemetry, GET as getTelemetry } from '../../app/api/webhooks/bot/telemetry/route.ts';

let replica: MongoMemoryReplSet;
const botUserId = 'bot-alpha-test';
const apiKey = 'test_secret_bot_key_12345';
const models = [
  PaperAccountModel,
  PaperOrderModel,
  PaperPositionModel,
  PaperTradeModel,
  PaperEquityPointModel,
  PaperSubmissionModel,
  PaperWorkModel,
  BotQuarantineModel,
  BotHeartbeatModel,
  BotEventLogModel,
];

function createRequest(payload: unknown, token: string = apiKey): NextRequest {
  return new NextRequest('http://localhost:3000/api/webhooks/bot', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

function createGetRequest(token: string = apiKey, params: string = ''): NextRequest {
  return new NextRequest(`http://localhost:3000/api/webhooks/bot${params ? `?${params}` : ''}`, {
    method: 'GET',
    headers: {
      authorization: `Bearer ${token}`,
    },
  });
}

function createTelemetryRequest(payload: unknown, token: string = apiKey): NextRequest {
  return new NextRequest('http://localhost:3000/api/webhooks/bot/telemetry', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

function createTelemetryGetRequest(token: string = apiKey, params: string = ''): NextRequest {
  return new NextRequest(`http://localhost:3000/api/webhooks/bot/telemetry${params ? `?${params}` : ''}`, {
    method: 'GET',
    headers: {
      authorization: `Bearer ${token}`,
    },
  });
}

const basePayload = (overrides: Partial<BotFillPayload> = {}): BotFillPayload => ({
  botId: 'freqtrade-alpha-1',
  tradeId: 101,
  orderId: 'order-sol-001',
  eventType: 'entry_fill',
  isEntry: true,
  pair: 'SOL/USDT',
  side: 'buy',
  filledAmount: 10,
  fillPrice: 150,
  cost: 1500,
  timestamp: Date.now(),
  strategy: 'RsiMomentumStrategy',
  tag: 'rsi_oversold_entry',
  ...overrides,
});

beforeAll(async () => {
  replica = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    instanceOpts: [{ launchTimeout: 60_000 }],
    binary: { version: '8.2.6', downloadDir: resolve('node_modules/.cache/mongodb-memory-server') },
  });
  const uri = replica.getUri('wows_bot_webhook_test');
  process.env.MONGODB_URI = uri;
  await connectToDatabase();
  await Promise.all(models.map((model) => model.init()));
}, 180_000);

beforeEach(async () => {
  vi.restoreAllMocks();
  process.env.BOT_API_KEY = apiKey;
  process.env.BOT_REGISTERED_ID = 'freqtrade-alpha-1';
  process.env.BOT_ACCOUNT_USER_ID = botUserId;
  process.env.BOT_MAX_ORDER_NOTIONAL = '2000';
  process.env.BOT_MAX_AGGREGATE_EXPOSURE = '5000';
  process.env.BOT_MAX_OPEN_POSITIONS = '3';
  process.env.ALLOW_BOT_ENTRIES = 'true';
  process.env.BACKUP_GATE_ENABLED = 'false';

  await Promise.all(models.map((model) => model.collection.deleteMany({})));
  await PaperAccountModel.create({
    userId: botUserId,
    cash: 50_000,
    startingCash: 50_000,
    resetCount: 0,
  });

  // Mock deterministic crypto price
  vi.spyOn(cryptoPricing, 'getCryptoExecutionQuote').mockImplementation(async ({ side }) => ({
    bid: 149.9,
    ask: 150.1,
    last: 150.0,
    executionPrice: side === 'sell' ? 149.9 : 150.1,
    requestedVenue: 'binance',
    venue: 'binance',
    quoteCurrency: 'USDT',
    receivedAt: Date.now(),
    source: 'rest-bbo',
  }));
});

afterAll(async () => {
  await mongoose.disconnect();
  await replica?.stop();
});

describe('Bot Webhook Ingestion API', { timeout: 25_000 }, () => {
  describe('Authentication & Payload Validation', () => {
    it('rejects missing or invalid Bearer token with 401', async () => {
      const reqNoAuth = new NextRequest('http://localhost:3000/api/webhooks/bot', {
        method: 'POST',
        body: JSON.stringify(basePayload()),
      });
      const res1 = await POST(reqNoAuth);
      expect(res1.status).toBe(401);

      const reqWrongToken = createRequest(basePayload(), 'wrong_token');
      const res2 = await POST(reqWrongToken);
      expect(res2.status).toBe(401);
    });

    it('rejects invalid or incomplete payloads with 400', async () => {
      const invalidCases = [
        { ...basePayload(), filledAmount: -5 },
        { ...basePayload(), filledAmount: 0 },
        { ...basePayload(), fillPrice: -100 },
        { ...basePayload(), orderId: '' },
        { ...basePayload(), pair: '' },
        { ...basePayload(), side: 'invalid_side' },
        { ...basePayload(), eventType: 'invalid_event' },
      ];

      for (const badPayload of invalidCases) {
        const res = await POST(createRequest(badPayload));
        expect(res.status).toBe(400);
      }
    });

    it('rejects unregistered botId with 403 and records quarantine', async () => {
      const unregReq = createRequest(basePayload({ botId: 'malicious-bot-999' }));
      const res = await POST(unregReq);
      expect(res.status).toBe(403);

      const quarantined = await BotQuarantineModel.findOne({ botId: 'malicious-bot-999' }).lean();
      expect(quarantined).toBeDefined();
      expect(quarantined?.reason).toMatch(/unregistered/i);
    });
  });

  describe('Circuit Breaker (Accounting-Safe Kill Switch)', () => {
    it('blocks new entry fills with 403 and persists to quarantine when ALLOW_BOT_ENTRIES=false', async () => {
      process.env.ALLOW_BOT_ENTRIES = 'false';
      const entryReq = createRequest(basePayload({ isEntry: true, eventType: 'entry_fill' }));
      const res = await POST(entryReq);
      expect(res.status).toBe(403);
      const json = await res.json();
      expect(json.error).toMatch(/paused/i);

      const q = await BotQuarantineModel.findOne({ orderId: 'order-sol-001' }).lean();
      expect(q).toBeDefined();
      expect(q?.reason).toMatch(/Circuit breaker active/i);
    });

    it('always permits exit fills even when ALLOW_BOT_ENTRIES=false', async () => {
      process.env.ALLOW_BOT_ENTRIES = 'false';
      await PaperPositionModel.create({
        userId: botUserId,
        symbol: 'SOLUSDT',
        quantity: 10,
        assetType: 'crypto',
        avgCostNative: 140,
        costBasisUsd: 1400,
        currency: 'USDT',
        updatedAt: new Date(),
      });

      const exitReq = createRequest(
        basePayload({
          isEntry: false,
          eventType: 'exit_fill',
          side: 'sell',
          filledAmount: 10,
          orderId: 'order-sol-exit-001',
        }),
      );
      const res = await POST(exitReq);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
    });
  });

  describe('Server-Side Exposure & Sizing Enforcement', () => {
    it('rejects an entry exceeding maxOrderNotional and quarantines the event', async () => {
      const oversizeReq = createRequest(
        basePayload({
          filledAmount: 20,
          fillPrice: 150,
          orderId: 'order-oversize',
        }),
      );
      const res = await POST(oversizeReq);
      expect(res.status).toBe(422);
      const json = await res.json();
      expect(json.error).toMatch(/maxOrderNotional/i);

      const q = await BotQuarantineModel.findOne({ orderId: 'order-oversize' }).lean();
      expect(q).toBeDefined();
      expect(q?.reason).toMatch(/exceeds maxOrderNotional/i);
    });

    it('rejects an entry exceeding maxAggregateExposure across the portfolio', async () => {
      await PaperPositionModel.create({
        userId: botUserId,
        symbol: 'BTCUSDT',
        quantity: 0.1,
        assetType: 'crypto',
        avgCostNative: 40_000,
        costBasisUsd: 4000,
        currency: 'USDT',
        updatedAt: new Date(),
      });

      const res = await POST(
        createRequest(
          basePayload({
            filledAmount: 10,
            fillPrice: 150,
            orderId: 'order-agg-breach',
          }),
        ),
      );
      expect(res.status).toBe(422);
      const json = await res.json();
      expect(json.error).toMatch(/maxAggregateExposure/i);

      const q = await BotQuarantineModel.findOne({ orderId: 'order-agg-breach' }).lean();
      expect(q).toBeDefined();
      expect(q?.reason).toMatch(/exceeds maxAggregateExposure/i);
    });

    it('rejects adding a new symbol when maxOpenPositions count is reached', async () => {
      for (const sym of ['BTCUSDT', 'ETHUSDT', 'BNBUSDT']) {
        await PaperPositionModel.create({
          userId: botUserId,
          symbol: sym,
          quantity: 1,
          assetType: 'crypto',
          avgCostNative: 100,
          costBasisUsd: 100,
          currency: 'USDT',
          updatedAt: new Date(),
        });
      }

      const res = await POST(
        createRequest(
          basePayload({
            pair: 'SOL/USDT',
            filledAmount: 5,
            fillPrice: 150,
            orderId: 'order-pos-cap',
          }),
        ),
      );
      expect(res.status).toBe(422);
      const json = await res.json();
      expect(json.error).toMatch(/maxOpenPositions/i);

      const q = await BotQuarantineModel.findOne({ orderId: 'order-pos-cap' }).lean();
      expect(q).toBeDefined();
    });

    it('correctly calculates aggregate exposure when adding to an existing position', async () => {
      // Seed existing position of 5 SOL at $150 ($750 costBasisUsd)
      await PaperPositionModel.create({
        userId: botUserId,
        symbol: 'SOLUSDT',
        quantity: 5,
        assetType: 'crypto',
        avgCostNative: 150,
        costBasisUsd: 750,
        currency: 'USDT',
        updatedAt: new Date(),
      });

      // Add 5 more SOL at $150 ($750 notional) -> new exposure is $1,500 <= $5,000 limit
      const addRes = await POST(
        createRequest(
          basePayload({
            orderId: 'order-sol-add-pos',
            filledAmount: 5,
            fillPrice: 150,
          }),
        ),
      );
      expect(addRes.status).toBe(200);

      const updatedPos = await PaperPositionModel.findOne({ userId: botUserId, symbol: 'SOLUSDT' }).lean();
      expect(updatedPos?.quantity).toBe(10);
    });
  });

  describe('Spot Long-Only Protection & Rejection Quarantine', () => {
    it('rejects an exit if no active position is held and records to quarantine', async () => {
      const exitReq = createRequest(
        basePayload({
          isEntry: false,
          eventType: 'exit_fill',
          side: 'sell',
          filledAmount: 5,
          orderId: 'order-sol-exit-naked',
        }),
      );
      const res = await POST(exitReq);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toMatch(/No active long position held/i);

      const q = await BotQuarantineModel.findOne({ orderId: 'order-sol-exit-naked' }).lean();
      expect(q).toBeDefined();
      expect(q?.reason).toMatch(/No active long position held/i);
    });

    it('rejects an exit that exceeds currently held quantity and records to quarantine', async () => {
      await PaperPositionModel.create({
        userId: botUserId,
        symbol: 'SOLUSDT',
        quantity: 5,
        assetType: 'crypto',
        avgCostNative: 140,
        costBasisUsd: 700,
        currency: 'USDT',
        updatedAt: new Date(),
      });

      const exitReq = createRequest(
        basePayload({
          isEntry: false,
          eventType: 'exit_fill',
          side: 'sell',
          filledAmount: 10,
          orderId: 'order-sol-oversell',
        }),
      );
      const res = await POST(exitReq);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toMatch(/exceeds current position holdings/i);

      const q = await BotQuarantineModel.findOne({ orderId: 'order-sol-oversell' }).lean();
      expect(q).toBeDefined();
      expect(q?.reason).toMatch(/exceeds current position holdings/i);
    });
  });

  describe('Concurrency & Race-Condition Safeguards', () => {
    it('handles simultaneous duplicate deliveries without double-mutating ledger', async () => {
      const payload = basePayload({ orderId: 'simult-idemp-001' });

      // Dispatch identical request simultaneously
      const [res1, res2] = await Promise.all([
        POST(createRequest(payload)),
        POST(createRequest(payload)),
      ]);

      expect(res1.status).toBe(200);
      expect(res2.status).toBe(200);

      const json1 = await res1.json();
      const json2 = await res2.json();

      // One was executed, one was replayed
      const replayedFlags = [json1.replayed, json2.replayed];
      expect(replayedFlags).toContain(false);
      expect(replayedFlags).toContain(true);

      // Verify exact single position and single trade mutation
      expect(await PaperTradeModel.countDocuments({ userId: botUserId })).toBe(1);
      const pos = await PaperPositionModel.findOne({ userId: botUserId, symbol: 'SOLUSDT' }).lean();
      expect(pos?.quantity).toBe(10);
    });

    it('prevents overselling when two exit requests arrive simultaneously', async () => {
      // Seed position with quantity 10
      await PaperPositionModel.create({
        userId: botUserId,
        symbol: 'SOLUSDT',
        quantity: 10,
        assetType: 'crypto',
        avgCostNative: 150,
        costBasisUsd: 1500,
        currency: 'USDT',
        updatedAt: new Date(),
      });

      // Dispatch two concurrent exits of 8 each (total 16 > 10 held)
      const exit1 = basePayload({
        orderId: 'concurrent-exit-1',
        eventType: 'exit_fill',
        isEntry: false,
        side: 'sell',
        filledAmount: 8,
      });
      const exit2 = basePayload({
        orderId: 'concurrent-exit-2',
        eventType: 'exit_fill',
        isEntry: false,
        side: 'sell',
        filledAmount: 8,
      });

      const [res1, res2] = await Promise.all([
        POST(createRequest(exit1)),
        POST(createRequest(exit2)),
      ]);

      const statuses = [res1.status, res2.status].sort();
      // Exactly one succeeds (200), the other is rejected (400)
      expect(statuses).toEqual([200, 400]);

      // Position must NEVER flip negative
      const remainingPos = await PaperPositionModel.findOne({ userId: botUserId, symbol: 'SOLUSDT' }).lean();
      expect(remainingPos?.quantity).toBe(2);

      // The rejected order must be quarantined
      const quarantined = await BotQuarantineModel.findOne({
        orderId: { $in: ['concurrent-exit-1', 'concurrent-exit-2'] },
      }).lean();
      expect(quarantined).toBeDefined();
    });

    it('enforces aggregate exposure ceiling under simultaneous entry races', async () => {
      // Aggregate limit is $5,000. Seed existing exposure of $3,500.
      await PaperPositionModel.create({
        userId: botUserId,
        symbol: 'BTCUSDT',
        quantity: 0.1,
        assetType: 'crypto',
        avgCostNative: 35_000,
        costBasisUsd: 3500,
        currency: 'USDT',
        updatedAt: new Date(),
      });

      // Fire two concurrent entry fills of $1,000 each
      // $3,500 + $1,000 = $4,500 (fits)
      // $4,500 + $1,000 = $5,500 (exceeds $5,000 cap)
      const entry1 = basePayload({
        orderId: 'race-entry-1',
        pair: 'SOL/USDT',
        filledAmount: 10,
        fillPrice: 100, // $1,000
      });
      const entry2 = basePayload({
        orderId: 'race-entry-2',
        pair: 'ETH/USDT',
        filledAmount: 0.5,
        fillPrice: 2000, // $1,000
      });

      const [res1, res2] = await Promise.all([
        POST(createRequest(entry1)),
        POST(createRequest(entry2)),
      ]);

      const statuses = [res1.status, res2.status].sort();
      expect(statuses).toEqual([200, 422]);

      // One entry rejected and quarantined
      const q = await BotQuarantineModel.findOne({
        orderId: { $in: ['race-entry-1', 'race-entry-2'] },
      }).lean();
      expect(q).toBeDefined();
      expect(q?.reason).toMatch(/maxAggregateExposure/i);
    });

    it('safely recovers lost acknowledgements on client retry after committed ledger write', async () => {
      const payload = basePayload({ orderId: 'lost-ack-001' });

      // First call succeeds
      const res1 = await POST(createRequest(payload));
      expect(res1.status).toBe(200);
      const json1 = await res1.json();
      expect(json1.replayed).toBe(false);

      // Client experienced network drop before reading ACK, so it retries
      const res2 = await POST(createRequest(payload));
      expect(res2.status).toBe(200);
      const json2 = await res2.json();
      expect(json2.replayed).toBe(true);
      expect(json2.receipt.orderId).toBe(json1.receipt.orderId);

      // Verify zero double mutation
      expect(await PaperTradeModel.countDocuments({ userId: botUserId })).toBe(1);
    });
  });

  describe('Startup Position Reconciliation (GET /api/webhooks/bot)', () => {
    it('returns authoritative positions and flags attention_required when quarantines exist', async () => {
      await PaperPositionModel.create({
        userId: botUserId,
        symbol: 'SOLUSDT',
        quantity: 10,
        assetType: 'crypto',
        avgCostNative: 150,
        costBasisUsd: 1500,
        currency: 'USDT',
        updatedAt: new Date(),
      });

      // Quarantine record present
      await BotQuarantineModel.create({
        botId: 'freqtrade-alpha-1',
        orderId: 'stray-001',
        eventType: 'exit_fill',
        reason: 'Oversell attempt',
        rawPayload: {},
        resolved: false,
      });

      const res = await GET(createGetRequest(apiKey));
      expect(res.status).toBe(200);
      const json = await res.json();

      expect(json.botId).toBe('freqtrade-alpha-1');
      // Verify internal ownerUserId is omitted
      expect(json.ownerUserId).toBeUndefined();
      // First-class operational state
      expect(json.status).toBe('attention_required');
      expect(json.account.cash).toBe(50_000);
      expect(json.account.currentExposure).toBe(1500);
      expect(json.positions.length).toBe(1);
      expect(json.unresolvedQuarantineCount).toBe(1);
    });
  });

  describe('Telemetry & Heartbeat Ingestion (POST/GET /api/webhooks/bot/telemetry)', () => {
    it('ingests valid heartbeat and structured decision events', async () => {
      const telemetryPayload = {
        botId: 'freqtrade-alpha-1',
        status: 'running',
        timestamp: Date.now(),
        activePairs: ['SOL/USDT', 'BTC/USDT'],
        openTradesCount: 1,
        currentExposureQuote: 1500,
        guardState: {
          realizedToday: 120,
          consecutiveLosses: 0,
          activeCooldowns: {},
        },
        events: [
          {
            eventType: 'guard_blocked',
            level: 'info',
            message: 'Skipped BUY on ETH/USDT: 2 cooldown bars remaining',
          },
          {
            eventType: 'signal_generated',
            level: 'info',
            message: 'RSI oversold crossover on SOL/USDT',
          },
        ],
      };

      const res = await postTelemetry(createTelemetryRequest(telemetryPayload));
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);

      // Verify heartbeat saved
      const hb = await BotHeartbeatModel.findOne({ botId: 'freqtrade-alpha-1' }).lean();
      expect(hb).toBeDefined();
      expect(hb?.status).toBe('running');
      expect(hb?.activePairs).toEqual(['SOL/USDT', 'BTC/USDT']);
      expect(hb?.lastSeenAt).toBeDefined();

      // Verify events saved
      const events = await BotEventLogModel.find({ botId: 'freqtrade-alpha-1' }).lean();
      expect(events.length).toBe(2);
      expect(events.some((e) => e.eventType === 'guard_blocked')).toBe(true);
    });

    it('detects fresh vs stale heartbeat status via GET /telemetry', async () => {
      // 1. Fresh heartbeat
      await BotHeartbeatModel.create({
        botId: 'freqtrade-alpha-1',
        status: 'running',
        lastSeenAt: new Date(),
        clientTimestamp: new Date(),
        activePairs: ['SOL/USDT'],
      });

      const freshRes = await getTelemetry(createTelemetryGetRequest(apiKey));
      expect(freshRes.status).toBe(200);
      const freshJson = await freshRes.json();
      expect(freshJson.isStale).toBe(false);

      // 2. Stale heartbeat (4 minutes ago)
      await BotHeartbeatModel.updateOne(
        { botId: 'freqtrade-alpha-1' },
        { $set: { lastSeenAt: new Date(Date.now() - 4 * 60 * 1000) } }
      );

      const staleRes = await getTelemetry(createTelemetryGetRequest(apiKey));
      expect(staleRes.status).toBe(200);
      const staleJson = await staleRes.json();
      expect(staleJson.isStale).toBe(true);
    });

    it('rejects telemetry with invalid status or unregistered botId', async () => {
      const invalidStatusReq = createTelemetryRequest({
        botId: 'freqtrade-alpha-1',
        status: 'invalid_status_xyz',
      });
      const res1 = await postTelemetry(invalidStatusReq);
      expect(res1.status).toBe(400);

      const unregReq = createTelemetryRequest({
        botId: 'unregistered-bot',
        status: 'running',
      });
      const res2 = await postTelemetry(unregReq);
      expect(res2.status).toBe(403);
    });
  });
});
