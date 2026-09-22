import assert from 'node:assert/strict';
import test from 'node:test';
import { submissionIdentity } from '../lib/paper-trading/submission.ts';
import { pendingSubmission, completeSubmission, resetPendingSubmissions, PendingSubmissionCorruptError } from '../lib/paper-trading/pending-submission.ts';
import type { PlaceOrderInput } from '../lib/paper-trading/types.ts';

const input: PlaceOrderInput = { symbol: 'AAPL', assetType: 'stock', side: 'buy', type: 'market', quantity: 2 };
const requestId = '12345678-abcd-1234-abcd-123456789012';

test('submission identity is user scoped and rejects missing IDs', () => {
  assert.notEqual(submissionIdentity('a', { ...input, requestId })._id, submissionIdentity('b', { ...input, requestId })._id);
  assert.throws(() => submissionIdentity('a', { ...input, requestId: '' }));
  assert.equal(submissionIdentity('a', { ...input, requestId }).fingerprint, submissionIdentity('a', { requestId, ...input }).fingerprint);
  assert.notEqual(submissionIdentity('a', { ...input, requestId }).fingerprint, submissionIdentity('a', { ...input, requestId, quantity: 3 }).fingerprint);
});

test('risk-plan changes alter the idempotency fingerprint', () => {
  const base = { ...input, requestId, riskSizing: { mode: 'risk_dollars' as const, riskBudgetUsd: 100 } };
  assert.notEqual(
    submissionIdentity('user-a', base).fingerprint,
    submissionIdentity('user-a', { ...base, riskSizing: { ...base.riskSizing, riskBudgetUsd: 200 } }).fingerprint,
  );
});

test('lost responses reuse the saved ID across remounts and intervening edits', () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  const first = pendingSubmission(storage, 'a', input, () => requestId);
  const changed = pendingSubmission(storage, 'a', { ...input, quantity: 3 }, () => 'changed-order-id-1234');
  assert.equal(pendingSubmission(storage, 'a', input, () => 'must-not-be-used').requestId, requestId);
  completeSubmission(storage, changed);
  assert.equal(pendingSubmission(storage, 'a', input, () => 'must-not-be-used').requestId, requestId);
  completeSubmission(storage, first);
  assert.equal(pendingSubmission(storage, 'a', input, () => 'new-order-intent-1234').requestId, 'new-order-intent-1234');
});

test('late duplicate success cannot erase a subsequent order ID', () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  const first = pendingSubmission(storage, 'a', input, () => requestId);
  completeSubmission(storage, first);
  pendingSubmission(storage, 'a', input, () => 'new-order-intent-1234');
  completeSubmission(storage, first);
  assert.equal(pendingSubmission(storage, 'a', input, () => 'must-not-be-used').requestId, 'new-order-intent-1234');
});

test('corrupted primary storage recovers the original request ID from its backup', () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  const first = pendingSubmission(storage, 'a', input, () => requestId);
  values.set(first.key, '{broken');
  const recovered = pendingSubmission(storage, 'a', input, () => 'must-not-be-used');
  assert.equal(recovered.requestId, requestId);
  assert.doesNotThrow(() => JSON.parse(values.get(first.key)!));
});

test('unrecoverable storage offers explicit reset without silently duplicating a trade', () => {
  for (const raw of ['{broken', '[]', 'null', '{"order":23}', '{"order":"bad"}']) {
    const values = new Map<string, string>([['paper-order-pending:v1:a', raw]]);
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    assert.throws(() => pendingSubmission(storage, 'a', input, () => requestId), PendingSubmissionCorruptError);
    resetPendingSubmissions(storage, 'a');
    assert.equal(pendingSubmission(storage, 'a', input, () => requestId).requestId, requestId);
  }
});
