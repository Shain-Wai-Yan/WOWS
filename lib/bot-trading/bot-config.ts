export interface ServerBotConfig {
  botId: string;
  ownerUserId: string;
  maxOrderNotional: number;
  maxAggregateExposure: number;
  maxOpenPositions: number;
  allowEntries: boolean;
}

/**
 * Resolves server-managed bot configuration and risk parameters.
 *
 * Invariants:
 * 1. The incoming request can NEVER dictate its ledger owner or raise its limits.
 * 2. If the requested bot ID is not registered on this server, returns null.
 * 3. Fallbacks are safe and strictly bounded.
 */
export function resolveServerBotConfig(requestedBotId: string): ServerBotConfig | null {
  const allowedBotIds = (process.env.BOT_REGISTERED_IDS || process.env.BOT_REGISTERED_ID || 'freqtrade-alpha-1,freqtrade-tactical-v3')
    .split(',')
    .map(s => s.trim());

  if (!allowedBotIds.includes(requestedBotId)) {
    return null;
  }

  const ownerUserId = process.env.BOT_ACCOUNT_USER_ID || 'bot-alpha';
  const maxOrderNotional = Number(process.env.BOT_MAX_ORDER_NOTIONAL ?? 750);
  const maxAggregateExposure = Number(process.env.BOT_MAX_AGGREGATE_EXPOSURE ?? 3000);
  const maxOpenPositions = Number(process.env.BOT_MAX_OPEN_POSITIONS ?? 4);
  const allowEntries = process.env.ALLOW_BOT_ENTRIES !== 'false';

  return {
    botId: requestedBotId,
    ownerUserId,
    maxOrderNotional: Number.isFinite(maxOrderNotional) && maxOrderNotional > 0 ? maxOrderNotional : 750,
    maxAggregateExposure: Number.isFinite(maxAggregateExposure) && maxAggregateExposure > 0 ? maxAggregateExposure : 3000,
    maxOpenPositions: Number.isFinite(maxOpenPositions) && maxOpenPositions > 0 ? maxOpenPositions : 4,
    allowEntries,
  };
}
