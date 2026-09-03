function validHashes(values: readonly unknown[]): string[] {
  return values.filter((value): value is string => typeof value === 'string' && value.length > 0);
}

/**
 * Counts distinct people represented by product-activity events and executed
 * paper trades. Both inputs must contain pseudonyms produced from the same
 * actor ID and pseudonym key for an exact union.
 *
 * If the collector cannot pseudonymize every trader, it cannot safely join the
 * two sources. In that case, the larger distinct source is used as a
 * conservative lower bound. The result is always capped by registered users.
 */
export function countMeaningfulUsers(input: {
  eventActorHashes: readonly unknown[];
  activeTraderHashes: readonly unknown[];
  activeTraderCount: number;
  registeredUserCount: number;
}): number {
  const eventActors = new Set(validHashes(input.eventActorHashes));
  const traderActors = new Set(validHashes(input.activeTraderHashes));
  const allTradersPseudonymized = traderActors.size === input.activeTraderCount;
  const observedCount = allTradersPseudonymized
    ? new Set([...eventActors, ...traderActors]).size
    : Math.max(eventActors.size, input.activeTraderCount);

  return Math.min(Math.max(0, input.registeredUserCount), observedCount);
}
