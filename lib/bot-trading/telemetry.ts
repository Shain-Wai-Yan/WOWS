import { connectToDatabase } from '../../database/mongoose.ts';
import {
  BotHeartbeatModel,
  BotEventLogModel,
  type BotTelemetryStatus,
  type BotEventType,
  type BotLogLevel,
} from '../../database/models/botTelemetry.model.ts';
import { resolveServerBotConfig } from './bot-config.ts';
import { verifyBotAuth } from './auth.ts';
import {
  withWritePermit,
  isBackupWriteBlockedError,
  BACKUP_MAINTENANCE_MESSAGE,
} from '../../database/backup-gate.ts';

const STALE_HEARTBEAT_THRESHOLD_MS = 3 * 60 * 1000; // 3 minutes
const MAX_EVENTS_BATCH_SIZE = 50;
const VALID_STATUSES: BotTelemetryStatus[] = [
  'running',
  'warming_up',
  'halted',
  'cooling_down',
  'attention_required',
];

export interface BotTelemetryInput {
  botId: string;
  status: BotTelemetryStatus;
  timestamp?: number;
  activePairs?: string[];
  openTradesCount?: number;
  currentExposureQuote?: number;
  guardState?: {
    realizedToday?: number;
    consecutiveLosses?: number;
    activeCooldowns?: Record<string, number>;
  };
  events?: Array<{
    eventType: BotEventType;
    level: BotLogLevel;
    message: string;
    details?: Record<string, unknown>;
  }>;
}

/**
 * POST /api/webhooks/bot/telemetry
 * Ingests periodic 60s heartbeats and structured operational events with bounded retention.
 */
export async function postBotTelemetry(req: Request) {
  if (!verifyBotAuth(req)) {
    return Response.json({ error: 'Unauthorized: Invalid or missing Bearer token' }, { status: 401 });
  }

  let body: BotTelemetryInput;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ error: 'Invalid JSON payload' }, { status: 400 });
  }

  const { botId, status, timestamp, activePairs, openTradesCount, currentExposureQuote, guardState, events } = body;

  if (!botId || typeof botId !== 'string') {
    return Response.json({ error: 'Missing or invalid botId' }, { status: 400 });
  }
  if (!VALID_STATUSES.includes(status)) {
    return Response.json(
      { error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` },
      { status: 400 }
    );
  }

  const botConfig = resolveServerBotConfig(botId);
  if (!botConfig) {
    return Response.json({ error: `Unauthorized: Bot ID '${botId}' is not registered` }, { status: 403 });
  }

  try {
    await connectToDatabase();

    const now = new Date();
    const clientTs = typeof timestamp === 'number' && Number.isFinite(timestamp) && !Number.isNaN(new Date(timestamp).getTime()) ? new Date(timestamp) : now;

    await withWritePermit('bot.telemetry', async () => {
      // Upsert authoritative heartbeat with server-generated lastSeenAt
      await BotHeartbeatModel.findOneAndUpdate(
        { botId },
        {
          $set: {
            status,
            lastSeenAt: now,
            clientTimestamp: clientTs,
            activePairs: Array.isArray(activePairs) ? activePairs.filter((p) => typeof p === 'string').slice(0, 50) : [],
            openTradesCount: typeof openTradesCount === 'number' && Number.isFinite(openTradesCount) && openTradesCount >= 0 ? openTradesCount : 0,
            currentExposureQuote:
              typeof currentExposureQuote === 'number' && Number.isFinite(currentExposureQuote) && currentExposureQuote >= 0 ? currentExposureQuote : 0,
            guardState: typeof guardState === 'object' && guardState !== null ? guardState : undefined,
          },
        },
        { upsert: true, new: true }
      );

      // Ingest batch events if present (capped at MAX_EVENTS_BATCH_SIZE)
      if (Array.isArray(events) && events.length > 0) {
        const validEvents = events
          .slice(0, MAX_EVENTS_BATCH_SIZE)
          .filter((e) => e && typeof e.message === 'string' && typeof e.eventType === 'string')
          .map((e) => ({
            botId,
            eventType: e.eventType,
            level: ['info', 'warning', 'error'].includes(e.level) ? e.level : 'info',
            message: e.message.slice(0, 500),
            details: typeof e.details === 'object' && e.details !== null ? e.details : undefined,
            createdAt: now,
          }));

        if (validEvents.length > 0) {
          await BotEventLogModel.insertMany(validEvents);
        }
      }
    });

    return Response.json({
      success: true,
      serverTime: now.getTime(),
    });
  } catch (error) {
    if (isBackupWriteBlockedError(error)) {
      return Response.json({ error: BACKUP_MAINTENANCE_MESSAGE }, { status: 503 });
    }
    console.error('Error ingesting bot telemetry:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Internal Server Error' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/webhooks/bot/telemetry
 * Surfaces bot health status, heartbeat freshness (isStale), and recent activity feed.
 */
export async function getBotTelemetry(req: Request) {
  if (!verifyBotAuth(req)) {
    return Response.json({ error: 'Unauthorized: Invalid or missing Bearer token' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const botId = searchParams.get('botId') || process.env.BOT_REGISTERED_ID || 'freqtrade-alpha-1';

  const botConfig = resolveServerBotConfig(botId);
  if (!botConfig) {
    return Response.json({ error: `Unauthorized: Bot ID '${botId}' is not registered` }, { status: 403 });
  }

  await connectToDatabase();

  const [heartbeat, recentEvents] = await Promise.all([
    BotHeartbeatModel.findOne({ botId }).lean(),
    BotEventLogModel.find({ botId }).sort({ createdAt: -1 }).limit(50).lean(),
  ]);

  const lastSeenMs = heartbeat?.lastSeenAt ? new Date(heartbeat.lastSeenAt).getTime() : 0;
  const isStale = !heartbeat || Date.now() - lastSeenMs > STALE_HEARTBEAT_THRESHOLD_MS;

  return Response.json({
    botId,
    isStale,
    heartbeat: heartbeat
      ? {
          status: heartbeat.status,
          lastSeenAt: heartbeat.lastSeenAt,
          activePairs: heartbeat.activePairs,
          openTradesCount: heartbeat.openTradesCount,
          currentExposureQuote: heartbeat.currentExposureQuote,
          guardState: heartbeat.guardState,
        }
      : null,
    recentEvents: recentEvents.map((e) => ({
      eventType: e.eventType,
      level: e.level,
      message: e.message,
      details: e.details,
      createdAt: e.createdAt,
    })),
    serverTime: Date.now(),
  });
}
