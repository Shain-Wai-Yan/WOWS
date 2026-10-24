import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  profile: vi.fn(),
  profileExists: vi.fn(),
  send: vi.fn(),
  counter: vi.fn(),
  activity: vi.fn(),
  update: vi.fn(),
  find: vi.fn(),
}));

vi.mock('better-auth', () => ({ betterAuth: (options: unknown) => options }));
vi.mock('better-auth/adapters/mongodb', () => ({ mongodbAdapter: () => ({}) }));
vi.mock('better-auth/next-js', () => ({ nextCookies: () => ({}) }));
vi.mock('better-auth/plugins', () => ({ captcha: () => ({}) }));
vi.mock('next/server', () => ({ after: vi.fn() }));
vi.mock('../database/mongoose.ts', () => ({ connectToDatabase: async () => ({
  connection: { db: { collection: () => ({ updateOne: mocks.update, findOne: mocks.find }) } },
}) }));
vi.mock('../database/backup-gate.ts', () => ({
  guardedDb: (db: unknown) => db,
  withWritePermit: (_name: string, task: () => unknown) => task(),
}));
vi.mock('../database/models/traderProfile.model.ts', () => ({ TraderProfileModel: { create: mocks.profile, exists: mocks.profileExists } }));
vi.mock('../lib/observability/store.ts', () => ({ incrementDurableCounter: mocks.counter, recordActivity: mocks.activity }));
vi.mock('../lib/user-store.ts', () => ({ userIdFilter: async (id: string) => ({ _id: id }) }));
vi.mock('@/lib/email', () => ({ sendVerificationEmail: vi.fn(), sendPasswordResetEmail: vi.fn() }));
vi.mock('@/lib/inngest/client', () => ({ inngest: { send: mocks.send } }));

import { getAuth } from '../lib/better-auth/auth';

// The mocked Better Auth factory exposes the real configured hooks so these
// tests exercise creation/session recovery without a live database or email.
type HookUser = { id: string; email: string; name: string; emailVerified: boolean };
type Options = {
  account: { accountLinking: { requireLocalEmailVerified: boolean; allowDifferentEmails: boolean } };
  rateLimit: { customRules: Record<string, { window: number; max: number }> };
  databaseHooks: {
    user: { create: { after: (user: HookUser) => Promise<void> } };
    session: { create: { after: (session: { userId: string }) => Promise<void> } };
  };
};
const user: HookUser = { id: 'test-user', email: 'test@example.com', name: 'Trader', emailVerified: true };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.profile.mockResolvedValue({});
  mocks.profileExists.mockResolvedValue(null);
  mocks.send.mockResolvedValue({ ids: ['event'] });
  mocks.counter.mockResolvedValue(undefined);
  mocks.activity.mockResolvedValue(undefined);
  mocks.update.mockResolvedValue({ modifiedCount: 1 });
  mocks.find.mockResolvedValue(null);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

it('requires verified local accounts and limits OAuth starts', async () => {
  const options = await getAuth() as unknown as Options;
  expect(options.account.accountLinking.requireLocalEmailVerified).toBe(true);
  expect(options.account.accountLinking.allowDifferentEmails).toBe(false);
  expect(options.rateLimit.customRules['/sign-in/social']).toEqual({ window: 60, max: 10 });
});

it('enqueues welcome work even when profile creation and telemetry fail', async () => {
  mocks.profile.mockRejectedValue(new Error('database timeout'));
  mocks.counter.mockRejectedValue(new Error('telemetry unavailable'));
  const options = await getAuth() as unknown as Options;
  await options.databaseHooks.user.create.after(user);
  expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
    id: 'registration-welcome-test-user', name: 'app/user.created',
  }));
});

it('releases a failed welcome claim and retries on a later session', async () => {
  mocks.send.mockRejectedValueOnce(new Error('queue unavailable'));
  const options = await getAuth() as unknown as Options;
  await options.databaseHooks.user.create.after(user);
  expect(mocks.update).toHaveBeenCalledWith({ _id: user.id }, { $set: { welcomeEmailSent: false } });
  mocks.find.mockResolvedValue({ ...user, registrationFinalizationPending: true });
  await options.databaseHooks.session.create.after({ userId: user.id });
  expect(mocks.send).toHaveBeenCalledTimes(2);
  expect(mocks.send.mock.calls[0][0].id).toBe(mocks.send.mock.calls[1][0].id);
});

it('does not resend welcome work when the atomic claim has already been taken', async () => {
  mocks.update.mockResolvedValue({ modifiedCount: 0 });
  const options = await getAuth() as unknown as Options;
  await options.databaseHooks.user.create.after(user);
  expect(mocks.send).not.toHaveBeenCalled();
});

it('preserves an existing profile and skips welcome work for a historical user', async () => {
  mocks.profileExists.mockResolvedValue({ _id: 'existing-profile' });
  const options = await getAuth() as unknown as Options;
  await options.databaseHooks.session.create.after({ userId: user.id });
  expect(mocks.profile).not.toHaveBeenCalled();
  expect(mocks.send).not.toHaveBeenCalled();
  expect(mocks.find).toHaveBeenCalledWith(expect.objectContaining({
    $and: expect.arrayContaining([expect.objectContaining({ registrationFinalizationPending: true, emailVerified: true })]),
  }));
});
