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
  const registeredBotId = process.env.BOT_REGISTERED_ID || 'freqtrade-alpha-1';

  if (requestedBotId !== registeredBotId) {
    return null;
  }

  const ownerUserId = process.env.BOT_ACCOUNT_USER_ID || 'bot-alpha';
  const maxOrderNotional = Number(process.env.BOT_MAX_ORDER_NOTIONAL ?? 1000);
  const maxAggregateExposure = Number(process.env.BOT_MAX_AGGREGATE_EXPOSURE ?? 5000);
  const maxOpenPositions = Number(process.env.BOT_MAX_OPEN_POSITIONS ?? 5);
  const allowEntries = process.env.ALLOW_BOT_ENTRIES !== 'false';

  return {
    botId: registeredBotId,
    ownerUserId,
    maxOrderNotional: Number.isFinite(maxOrderNotional) && maxOrderNotional > 0 ? maxOrderNotional : 1000,
    maxAggregateExposure: Number.isFinite(maxAggregateExposure) && maxAggregateExposure > 0 ? maxAggregateExposure : 5000,
    maxOpenPositions: Number.isFinite(maxOpenPositions) && maxOpenPositions > 0 ? maxOpenPositions : 5,
    allowEntries,
  };
}
