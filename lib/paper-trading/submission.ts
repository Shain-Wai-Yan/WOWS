import { createHash } from 'node:crypto';
import type { OrderSubmissionInput } from './types.ts';

export function submissionIdentity(userId: string, input: OrderSubmissionInput) {
  if (!input || typeof input.requestId !== 'string' || !/^[a-zA-Z0-9_-]{16,128}$/.test(input.requestId)) {
    throw new Error('A valid order request ID is required. Refresh the page and try again.');
  }
  // Explicit field order makes retries independent of object property order.
  const payload = JSON.stringify([
    input.symbol, input.assetType, input.side, input.type, input.quantity,
    input.limitPrice ?? null, input.stopPrice ?? null, input.timeInForce ?? 'gtc',
    input.venue ?? null,
    input.thesis ?? null, input.takeProfitPrice ?? null, input.stopLossPrice ?? null,
    input.riskSizing?.mode ?? null,
    input.riskSizing?.riskPercent ?? null,
    input.riskSizing?.riskBudgetUsd ?? null,
  ]);
  return {
    _id: createHash('sha256').update(JSON.stringify([userId, input.requestId])).digest('hex'),
    fingerprint: createHash('sha256').update(payload).digest('hex'),
  };
}
