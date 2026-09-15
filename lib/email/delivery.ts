import { createHash } from 'node:crypto';
import { Resend, type WebhookEventPayload } from 'resend';
import { connectToDatabase } from '../../database/mongoose.ts';
import { getRedis } from '../redis/client.ts';
import {
  EmailSuppressionModel,
  OutboundEmailModel,
  ResendWebhookEventModel,
  type EmailStream,
  type OutboundEmail,
} from '../../database/models/outboundEmail.model.ts';
import { withWritePermit } from '../../database/backup-gate.ts';
import { numericHeader } from '../observability/provider-evidence.ts';
import { recordProviderRequest, recordReportedProviderQuota } from '../observability/store.ts';
import { userIdFilter } from '../user-store.ts';

export type MailAccountId = 'email' | 'e-mail';

type MailAccount = {
  id: MailAccountId;
  apiKey: string;
  domain: string;
  webhookSecret?: string;
  rateLimitPerSecond: number;
};

export type EmailEnvelope = {
  idempotencyKey: string;
  stream: EmailStream;
  to: string;
  userId?: string;
  subject: string;
  html: string;
  text: string;
  fromLocalPart: string;
  replyTo?: string;
};

const DEFAULT_REPLY_TO = process.env.WOWS_EMAIL_REPLY_TO ?? 'support@wows.shainwaiyan.com';
const ACCOUNT_DEFINITIONS: Array<{
  id: MailAccountId;
  key: 'RESEND_EMAIL_API_KEY' | 'RESEND_E_MAIL_API_KEY';
  enabled: 'RESEND_EMAIL_ENABLED' | 'RESEND_E_MAIL_ENABLED';
  domain: 'RESEND_EMAIL_FROM_DOMAIN' | 'RESEND_E_MAIL_FROM_DOMAIN';
  webhook: 'RESEND_EMAIL_WEBHOOK_SECRET' | 'RESEND_E_MAIL_WEBHOOK_SECRET';
  defaultDomain: string;
}> = [
  { id: 'email', key: 'RESEND_EMAIL_API_KEY', enabled: 'RESEND_EMAIL_ENABLED', domain: 'RESEND_EMAIL_FROM_DOMAIN', webhook: 'RESEND_EMAIL_WEBHOOK_SECRET', defaultDomain: 'email.wows.shainwaiyan.com' },
  { id: 'e-mail', key: 'RESEND_E_MAIL_API_KEY', enabled: 'RESEND_E_MAIL_ENABLED', domain: 'RESEND_E_MAIL_FROM_DOMAIN', webhook: 'RESEND_E_MAIL_WEBHOOK_SECRET', defaultDomain: 'e-mail.wows.shainwaiyan.com' },
];

type Health = { failures: number; openUntil: number; sentThisSecond: number; second: number };
const health = new Map<MailAccountId, Health>();
const CIRCUIT_BREAKER_FAILURES = 3;
const CIRCUIT_BREAKER_MS = 60_000;
const LEASE_MS = 2 * 60_000;
const MAX_ATTEMPTS = 8;

function envAccount(definition: (typeof ACCOUNT_DEFINITIONS)[number]): MailAccount | null {
  const apiKey = process.env[definition.key];
  if (!apiKey || process.env[definition.enabled] === 'false') return null;
  return {
    id: definition.id,
    apiKey,
    domain: process.env[definition.domain] || definition.defaultDomain,
    webhookSecret: process.env[definition.webhook],
    rateLimitPerSecond: Math.max(1, Number(process.env.RESEND_ACCOUNT_RATE_LIMIT_PER_SECOND ?? 5) || 5),
  };
}

/** Returns enabled server-side accounts only. No account secrets leave this module. */
export function getMailAccounts(): MailAccount[] {
  const accounts = ACCOUNT_DEFINITIONS.map(envAccount).filter((account): account is MailAccount => account !== null);
  // Transitional support avoids breaking an already working deployment while
  // the two named account keys are being provisioned.
  if (accounts.length === 0 && process.env.RESEND_API_KEY) {
    accounts.push({ id: 'email', apiKey: process.env.RESEND_API_KEY, domain: 'email.wows.shainwaiyan.com', rateLimitPerSecond: 5 });
  }
  return accounts;
}

function accountHealth(account: MailAccount, now = Date.now()): Health {
  const existing = health.get(account.id);
  if (!existing || existing.second !== Math.floor(now / 1000)) {
    const next = { failures: existing?.failures ?? 0, openUntil: existing?.openUntil ?? 0, sentThisSecond: 0, second: Math.floor(now / 1000) };
    health.set(account.id, next);
    return next;
  }
  return existing;
}

function canSend(account: MailAccount, now = Date.now()): boolean {
  const state = accountHealth(account, now);
  return state.openUntil <= now && state.sentThisSecond < account.rateLimitPerSecond;
}

/** Reserve synchronously before the network await to prevent Promise.all from
 * admitting more requests than an account's per-second provider limit. */
function reserveLocalMailAccount(account: MailAccount, now = Date.now()): boolean {
  if (!canSend(account, now)) return false;
  accountHealth(account, now).sentThisSecond += 1;
  return true;
}

/**
 * Reserve globally when Upstash is available. Redis INCR is atomic across
 * Vercel invocations, so concurrent lambdas cannot all observe zero local
 * usage and flood Resend. Local development/CI intentionally falls back to
 * the synchronous reservation above.
 */
async function reserveMailAccount(account: MailAccount): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return reserveLocalMailAccount(account);

  const second = Math.floor(Date.now() / 1000);
  const key = `wows:email:rate:${account.id}:${second}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 2);
  return count <= account.rateLimitPerSecond;
}

/** Random among healthy capacity. `random` makes the policy unit-testable. */
export function chooseMailAccount(accounts = getMailAccounts(), exclude: MailAccountId[] = [], random = Math.random): MailAccount | null {
  const candidates = accounts.filter((account) => !exclude.includes(account.id) && canSend(account));
  if (candidates.length === 0) return null;
  return candidates[Math.min(candidates.length - 1, Math.floor(random() * candidates.length))] ?? null;
}

function accountById(id?: string): MailAccount | null {
  return getMailAccounts().find((account) => account.id === id) ?? null;
}

function idempotencyHeader(key: string, account: MailAccount): string {
  // Resend idempotency is scoped to one account. Prefixing avoids collisions
  // when an account-level outage requires a legitimate failover.
  return `${account.id}:${createHash('sha256').update(key).digest('hex')}`;
}

function retryAt(attemptCount: number): Date {
  const seconds = Math.min(60 * 30, 15 * 2 ** Math.max(0, attemptCount - 1));
  return new Date(Date.now() + seconds * 1000);
}

function errorText(error: unknown): string {
  if (error && typeof error === 'object') {
    const value = error as Record<string, unknown>;
    return String(value.message ?? value.name ?? JSON.stringify(value));
  }
  return String(error);
}

function isRateLimited(error: unknown): boolean {
  const value = error as Record<string, unknown> | null;
  return value?.statusCode === 429 || value?.name === 'rate_limit_exceeded' || value?.name === 'daily_quota_exceeded';
}

function isAccountFailure(error: unknown): boolean {
  const value = error as Record<string, unknown> | null;
  const code = String(value?.name ?? value?.code ?? '');
  const status = Number(value?.statusCode ?? 0);
  return ['invalid_api_key', 'restricted_api_key', 'missing_api_key', 'TypeError'].includes(code) || status >= 500;
}

function recordSuccess(account: MailAccount): void {
  const state = accountHealth(account);
  state.failures = 0;
  state.openUntil = 0;
}

function recordAccountFailure(account: MailAccount): void {
  const state = accountHealth(account);
  state.failures += 1;
  if (state.failures >= CIRCUIT_BREAKER_FAILURES) state.openUntil = Date.now() + CIRCUIT_BREAKER_MS;
}

function sender(localPart: string, account: MailAccount): string {
  const safeLocalPart = localPart.replace(/[^a-z0-9._+-]/gi, '').toLowerCase() || 'hello';
  return `${safeLocalPart}@${account.domain}`;
}

function priorityForStream(stream: EmailStream): number {
  return stream === 'verification' || stream === 'password-reset' ? 100 : stream === 'welcome' ? 90 : stream === 'alert' ? 80 : 10;
}

async function ready(): Promise<void> {
  await connectToDatabase();
}

export async function sendEmail(envelope: EmailEnvelope): Promise<OutboundEmail> {
  return withWritePermit('email.enqueue-or-dispatch', () => sendEmailWithPermit(envelope));
}

async function sendEmailWithPermit(envelope: EmailEnvelope): Promise<OutboundEmail> {
  await ready();
  let existing: OutboundEmail | null;
  try {
    existing = await OutboundEmailModel.findOneAndUpdate(
      { idempotencyKey: envelope.idempotencyKey },
      {
        $setOnInsert: {
          idempotencyKey: envelope.idempotencyKey,
          stream: envelope.stream,
          recipient: envelope.to,
          userId: envelope.userId,
          subject: envelope.subject,
          html: envelope.html,
          text: envelope.text,
          fromLocalPart: envelope.fromLocalPart,
          replyTo: envelope.replyTo ?? DEFAULT_REPLY_TO,
          priority: priorityForStream(envelope.stream),
          status: 'queued',
          nextAttemptAt: new Date(),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  } catch (error) {
    // Two concurrent workers can both see an absent key before Mongo's unique
    // index resolves the race. The loser must reuse the winner's email rather
    // than turn an idempotent request into an application error.
    if ((error as { code?: number }).code !== 11000) throw error;
    existing = await OutboundEmailModel.findOne({ idempotencyKey: envelope.idempotencyKey });
  }

  if (!existing) throw new Error('Could not create outbound email record');
  if (['sent', 'delivered', 'suppressed', 'bounced', 'complained'].includes(existing.status)) return existing;
  if (existing.status === 'queued' && existing.nextAttemptAt && existing.nextAttemptAt > new Date()) return existing;
  return dispatchOutboundEmail(String(existing._id));
}

async function claimOutboundEmail(id: string): Promise<OutboundEmail | null> {
  const now = new Date();
  return OutboundEmailModel.findOneAndUpdate(
    {
      _id: id,
      status: { $in: ['queued', 'sending'] },
      $or: [{ leaseExpiresAt: { $exists: false } }, { leaseExpiresAt: { $lte: now } }],
    },
    { $set: { status: 'sending', leaseExpiresAt: new Date(Date.now() + LEASE_MS) }, $inc: { attemptCount: 1 } },
    { new: true },
  );
}

/** Dispatch one persisted email. A second worker cannot send it while leased. */
export async function dispatchOutboundEmail(id: string): Promise<OutboundEmail> {
  return withWritePermit('email.dispatch-one', () => dispatchOutboundEmailWithPermit(id));
}

async function dispatchOutboundEmailWithPermit(id: string): Promise<OutboundEmail> {
  await ready();
  const message = await claimOutboundEmail(id);
  if (!message) {
    const existing = await OutboundEmailModel.findById(id);
    if (!existing) throw new Error('Outbound email not found');
    return existing;
  }

  const suppressed = await EmailSuppressionModel.exists({ recipient: message.recipient });
  if (suppressed) {
    return (await OutboundEmailModel.findByIdAndUpdate(message._id, {
      $set: { status: 'suppressed', leaseExpiresAt: null, lastFailureReason: 'Recipient is suppressed' },
    }, { new: true }))!;
  }

  if (message.stream === 'digest') {
    const db = (await connectToDatabase()).connection.db;
    const eligible = message.userId && db
      ? await db.collection('user').findOne({
        $and: [
          await userIdFilter(message.userId),
          { email: message.recipient, emailVerified: true, dailyDigestOptOut: { $ne: true } },
        ],
      }, { projection: { _id: 1 } })
      : null;
    if (!eligible) {
      return (await OutboundEmailModel.findByIdAndUpdate(message._id, {
        $set: { status: 'suppressed', leaseExpiresAt: null, lastFailureReason: 'Digest subscription is no longer eligible' },
      }, { new: true }))!;
    }
  }

  const selected = accountById(message.selectedAccount);
  // Once a message has a sender, retain it unless that account's circuit is
  // open. Capacity exhaustion queues the message instead of jumping accounts.
  const selectedState = selected ? accountHealth(selected) : null;
  const primary = selected && canSend(selected)
    ? selected
    : selected && selectedState && selectedState.openUntil > Date.now()
      ? chooseMailAccount(getMailAccounts(), [selected.id])
      : !selected ? chooseMailAccount() : null;
  if (!primary) {
    const queued = await OutboundEmailModel.findByIdAndUpdate(message._id, {
      $set: { status: 'queued', leaseExpiresAt: null, nextAttemptAt: retryAt(message.attemptCount), lastFailureReason: 'No healthy configured Resend account has capacity' },
    }, { new: true });
    if (!queued) throw new Error('Outbound email disappeared while queuing');
    return queued;
  }

  return attemptDelivery(message, primary, selected ? [selected.id] : []);
}

async function attemptDelivery(message: OutboundEmail, account: MailAccount, attempted: MailAccountId[]): Promise<OutboundEmail> {
  if (!await reserveMailAccount(account)) {
    const queued = await OutboundEmailModel.findByIdAndUpdate(message._id, {
      $set: { status: 'queued', leaseExpiresAt: null, nextAttemptAt: new Date(Date.now() + 1_000), lastFailureReason: 'Local account rate capacity reserved by another send' },
    }, { new: true });
    if (!queued) throw new Error('Outbound email disappeared while reserving rate capacity');
    return queued;
  }
  const from = sender(message.fromLocalPart, account);
  await OutboundEmailModel.updateOne({ _id: message._id }, { $set: { selectedAccount: account.id, from } });
  const resend = new Resend(account.apiKey);
  let providerError: unknown = null;
  let providerMessageId: string | undefined;
  try {
    const response = await resend.emails.send({
      from: `"WOWS${message.stream === 'alert' ? ' Alerts' : message.stream === 'digest' ? ' News' : ''}" <${from}>`,
      to: message.recipient,
      subject: message.subject,
      html: message.html,
      text: message.text,
      replyTo: message.replyTo,
    }, { idempotencyKey: idempotencyHeader(message.idempotencyKey, account) });
    providerError = response.error;
    providerMessageId = response.data?.id;
    const dailyUsed = numericHeader(response.headers, 'x-resend-daily-quota');
    const monthlyUsed = numericHeader(response.headers, 'x-resend-monthly-quota');
    const rateLimit = numericHeader(response.headers, 'ratelimit-limit');
    const rateRemaining = numericHeader(response.headers, 'ratelimit-remaining');
    const quotaWrites: Promise<void>[] = [];
    if (dailyUsed !== undefined) quotaWrites.push(recordReportedProviderQuota({ provider: 'resend', kind: `emails_daily_${account.id.replace('-', '_')}`, used: dailyUsed, limit: 100 }));
    if (monthlyUsed !== undefined) quotaWrites.push(recordReportedProviderQuota({ provider: 'resend', kind: `emails_monthly_${account.id.replace('-', '_')}`, used: monthlyUsed, limit: 3_000 }));
    if (rateLimit !== undefined && rateRemaining !== undefined) {
      quotaWrites.push(recordReportedProviderQuota({ provider: 'resend', kind: `requests_per_second_${account.id.replace('-', '_')}`, used: Math.max(0, rateLimit - rateRemaining), limit: rateLimit }));
    }
    void Promise.all(quotaWrites);
  } catch (error) {
    providerError = error;
  }

  if (!providerError) {
    void recordProviderRequest({ provider: 'resend', outcome: 'success' });
    recordSuccess(account);
    const sent = await OutboundEmailModel.findByIdAndUpdate(message._id, {
      $set: { status: 'sent', providerMessageId, leaseExpiresAt: null, nextAttemptAt: null, lastFailureReason: null, selectedAccount: account.id, from },
    }, { new: true });
    if (!sent) throw new Error('Outbound email disappeared after provider acceptance');
    return sent;
  }

  const reason = errorText(providerError);
  if (isRateLimited(providerError)) {
    void recordProviderRequest({ provider: 'resend', outcome: 'rate_limited' });
    const queued = await OutboundEmailModel.findByIdAndUpdate(message._id, {
      $set: { status: 'queued', leaseExpiresAt: null, nextAttemptAt: new Date(Date.now() + 60_000), lastFailureReason: reason, selectedAccount: account.id, from },
    }, { new: true });
    if (!queued) throw new Error('Outbound email disappeared after rate limit');
    return queued;
  }

  void recordProviderRequest({ provider: 'resend', outcome: 'failure' });

  if (isAccountFailure(providerError)) {
    recordAccountFailure(account);
    const fallback = chooseMailAccount(getMailAccounts(), [...attempted, account.id]);
    if (fallback) return attemptDelivery(message, fallback, [...attempted, account.id]);
  }

  const terminal = message.attemptCount >= MAX_ATTEMPTS;
  const result = await OutboundEmailModel.findByIdAndUpdate(message._id, {
    $set: {
      status: terminal ? 'failed' : 'queued',
      leaseExpiresAt: null,
      nextAttemptAt: terminal ? null : retryAt(message.attemptCount),
      lastFailureReason: reason,
      selectedAccount: account.id,
      from,
    },
  }, { new: true });
  if (!result) throw new Error('Outbound email disappeared after failed delivery');
  return result;
}

const DRAIN_ROUNDS = 5;
const DRAIN_INTERVAL_MS = 1_100;

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function dispatchQueuedEmails(limit = 50, streams?: EmailStream[]): Promise<{ attempted: number; sent: number; queued: number }> {
  return withWritePermit('email.dispatch-queue', () => dispatchQueuedEmailsWithPermit(limit, streams));
}

async function dispatchQueuedEmailsWithPermit(limit = 50, streams?: EmailStream[]): Promise<{ attempted: number; sent: number; queued: number }> {
  await ready();
  const results: OutboundEmail[] = [];
  // A round is deliberately bounded: it gives the Redis token window time to
  // roll over without holding a serverless invocation indefinitely. Five
  // rounds drain up to 250 rows while preserving each account's real limit.
  for (let round = 0; round < DRAIN_ROUNDS; round += 1) {
    const now = new Date();
    const messages = await OutboundEmailModel.find({
      status: { $in: ['queued', 'sending'] },
      ...(streams ? { stream: { $in: streams } } : {}),
      $or: [
        { status: 'queued', nextAttemptAt: { $lte: now } },
        { status: 'sending', leaseExpiresAt: { $lte: now } },
      ],
    }).sort({ priority: -1, nextAttemptAt: 1 }).limit(limit);
    if (messages.length === 0) break;

    const roundResults = await Promise.all(messages.map((message) => dispatchOutboundEmail(String(message._id))));
    results.push(...roundResults);
    if (!roundResults.some((message) => message.status === 'queued') || round === DRAIN_ROUNDS - 1) break;
    await sleep(DRAIN_INTERVAL_MS);
  }

  return {
    attempted: results.length,
    sent: results.filter((message) => message.status === 'sent').length,
    queued: results.filter((message) => message.status === 'queued').length,
  };
}

export function verificationEmailKey(verificationUrl: string): string {
  return `verification:${createHash('sha256').update(verificationUrl).digest('hex')}`;
}

export function passwordResetEmailKey(resetUrl: string): string {
  return `password-reset:${createHash('sha256').update(resetUrl).digest('hex')}`;
}

export async function recordResendWebhookEvent(accountId: MailAccountId, providerEventId: string, payload: WebhookEventPayload): Promise<void> {
  return withWritePermit('email.resend-webhook', () => recordResendWebhookEventWithPermit(accountId, providerEventId, payload));
}

async function recordResendWebhookEventWithPermit(accountId: MailAccountId, providerEventId: string, payload: WebhookEventPayload): Promise<void> {
  const connection = await connectToDatabase();
  const data = 'data' in payload ? payload.data : undefined;
  const providerMessageId = data && 'email_id' in data ? data.email_id : undefined;
  const status = payload.type === 'email.delivered' ? 'delivered'
    : payload.type === 'email.bounced' ? 'bounced'
      : payload.type === 'email.complained' ? 'complained'
        : payload.type === 'email.suppressed' ? 'suppressed' : null;
  const session = await connection.startSession();
  try {
    await session.withTransaction(async () => {
      const event = await ResendWebhookEventModel.findOneAndUpdate(
        { providerEventId },
        { $setOnInsert: { providerEventId, accountId, eventType: payload.type }, $inc: { revision: 1 } },
        { upsert: true, new: true, session },
      );
      if (event.processedAt) return;

      if (providerMessageId && status) {
        await OutboundEmailModel.updateOne({ providerMessageId }, { $set: { status } }, { session });
        if (data && (status === 'bounced' || status === 'complained' || status === 'suppressed')) {
          const recipients = 'to' in data && Array.isArray(data.to) ? data.to : [];
          await Promise.all(recipients.map((recipient) => EmailSuppressionModel.updateOne(
            { recipient: recipient.toLowerCase() },
            { $set: { reason: status === 'bounced' ? 'bounce' : status === 'complained' ? 'complaint' : 'provider-suppression' } },
            { upsert: true, session },
          )));
        }
      }
      await ResendWebhookEventModel.updateOne(
        { _id: event._id }, { $set: { processedAt: new Date() } }, { session },
      );
    });
  } finally {
    await session.endSession();
  }
}

export function getWebhookSecret(accountId: string): string | null {
  const account = accountById(accountId);
  return account?.webhookSecret ?? null;
}

export const __test = { accountHealth, canSend, priorityForStream, retryAt, health };
