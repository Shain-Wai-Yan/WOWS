/* eslint-disable @typescript-eslint/no-explicit-any -- Better Auth plugin/config objects are loosely typed */
import { betterAuth } from "better-auth";
import { mongodbAdapter} from "better-auth/adapters/mongodb";
import { connectToDatabase} from "../../database/mongoose.ts";
import { nextCookies} from "better-auth/next-js";
import { captcha } from "better-auth/plugins";
import { after } from "next/server";
import { sendVerificationEmail } from "@/lib/email";
import { sendPasswordResetEmail } from "@/lib/email";
import { inngest } from "@/lib/inngest/client";
import { getSignupSecurityConfig } from "./signup-security";
import { resolveAuthBaseURL } from "./base-url";
import {
    RESET_PASSWORD_TOKEN_TTL_SECONDS,
    RESET_REQUEST_RATE_LIMIT,
    RESET_SUBMISSION_RATE_LIMIT,
} from "./password-recovery";
import { guardedDb, withWritePermit } from '../../database/backup-gate.ts';
import { incrementDurableCounter, recordActivity } from '../observability/store.ts';
import { userIdFilter } from '../user-store.ts';
import { TraderProfileModel } from '../../database/models/traderProfile.model.ts';
import { createPublicTraderId } from '../trader-profile/identity.ts';
import { TRADER_PROFILE_RULES_VERSION } from '../trader-profile/constants.ts';

async function createDefaultTraderProfile(userId: string) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
        try {
            await TraderProfileModel.create({
                userId,
                publicId: createPublicTraderId(),
                isPublic: true,
                insignia: 'cyber-shield',
                theme: 'emerald',
                rulesVersion: TRADER_PROFILE_RULES_VERSION,
            });
            return;
        } catch (error) {
            if ((error as { code?: number }).code !== 11000) throw error;
            if (await TraderProfileModel.exists({ userId })) return;
            if (attempt === 4) throw error;
        }
    }
}

/**
 * Built through a named factory rather than inline in `getAuth` so the instance
 * type is inferred from these exact options. Annotating the cache as
 * `ReturnType<typeof betterAuth>` widens it back to the generic instance and
 * loses the `additionalFields` below — which shows up as `signUpEmail` refusing
 * to accept `country` and friends.
 */
const createAuth = (db: any) => {
    const signupSecurity = getSignupSecurityConfig();

    return betterAuth({
        // Better Auth owns direct MongoDB mutations (users, sessions,
        // verification records, rate limits). The guarded facade makes a
        // missing write permit fail closed during a backup freeze.
        database: mongodbAdapter(guardedDb(db)),
        secret: process.env.BETTER_AUTH_SECRET,
        baseURL: resolveAuthBaseURL(),
        emailAndPassword: {
            enabled: true,
            disableSignUp: false,
            requireEmailVerification: true,
            minPasswordLength: 8,
            maxPasswordLength: 128,
            autoSignIn: false,
            resetPasswordTokenExpiresIn: RESET_PASSWORD_TOKEN_TTL_SECONDS,
            revokeSessionsOnPasswordReset: true,
            sendResetPassword: async ({ user, url }) => {
                await sendPasswordResetEmail({ email: user.email, name: user.name, resetUrl: url });
            },
        },
        emailVerification: {
            sendOnSignUp: true,
            autoSignInAfterVerification: true,
            // Sign-in handles this explicitly after password validation so
            // legacy accounts can be upgraded without receiving a redundant
            // verification message. New unverified accounts still get one.
            sendOnSignIn: false,
            sendVerificationEmail: async ({ user, url }) => {
                await sendVerificationEmail({ email: user.email, name: user.name, verificationUrl: url });
            },
            afterEmailVerification: async (user) => {
                // Claim this once before sending: verification links can be
                // clicked more than once, but a welcome message must not be.
                const claim = await withWritePermit<{ modifiedCount: number }>('better-auth.email-verification', async () => db.collection('user').updateOne(
                    // Better Auth's Mongo adapter persists its public `id`
                    // field as MongoDB's native `_id` field.
                    { $and: [await userIdFilter(user.id), { welcomeEmailSent: { $ne: true } }] },
                    { $set: { welcomeEmailSent: true } },
                ));
                if (claim.modifiedCount !== 1) return;

                await Promise.all([
                    incrementDurableCounter('wows_registrations_total'),
                    recordActivity({ actorId: user.id, feature: 'authentication', action: 'registration_verified' }),
                ]);

                const profile = user as typeof user & Record<string, unknown>;
                try {
                    await inngest.send({
                        name: 'app/user.created',
                        data: {
                            id: user.id,
                            email: user.email,
                            name: user.name,
                            country: typeof profile.country === 'string' ? profile.country : '',
                            investmentGoals: typeof profile.investmentGoals === 'string' ? profile.investmentGoals : '',
                            riskTolerance: typeof profile.riskTolerance === 'string' ? profile.riskTolerance : '',
                            preferredIndustry: typeof profile.preferredIndustry === 'string' ? profile.preferredIndustry : '',
                        },
                    });
                } catch (error) {
                    // Let a user retry a still-valid verification link if the
                    // scheduler was temporarily unavailable.
                    await withWritePermit('better-auth.email-verification-retry', async () => db.collection('user').updateOne(
                        await userIdFilter(user.id),
                        { $set: { welcomeEmailSent: false } },
                    ));
                    console.error('[email-verification] could not enqueue welcome email', error);
                }
            },
        },
        rateLimit: {
            // Database storage is shared by every serverless instance; memory
            // storage would let a bot evade the limit by hitting new instances.
            storage: 'database',
            customRules: {
                '/sign-up/email': { window: 60, max: 5 },
                '/send-verification-email': { window: 60, max: 3 },
                '/request-password-reset': RESET_REQUEST_RATE_LIMIT,
                '/reset-password': RESET_SUBMISSION_RATE_LIMIT,
            },
        },
        advanced: {
            // Keep auth emails outside the user-visible response while Next's
            // request lifecycle still waits for durable queueing to finish.
            backgroundTasks: {
                handler: (promise) => after(async () => { await promise; }),
            },
        },
        databaseHooks: {
            user: {
                create: {
                    before: async (user) => {
                        const verificationExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
                        return {
                            data: {
                                ...user,
                                verificationExpiresAt,
                            },
                        };
                    },
                    after: async (user) => {
                        try {
                            const rawUser = user as typeof user & { verificationExpiresAt?: Date };
                            const expiresAt = rawUser.verificationExpiresAt ? new Date(rawUser.verificationExpiresAt).toISOString() : null;
                            if (!expiresAt) {
                                console.error('[auth] missing verificationExpiresAt after user creation');
                                return;
                            }

                            await createDefaultTraderProfile(user.id);
                            const telemetryResults = await Promise.allSettled([
                                inngest.send({ name: 'app/registration.started', data: { id: user.id, expiresAt } }),
                                recordActivity({ actorId: user.id, feature: 'authentication', action: 'registration_started' }),
                                incrementDurableCounter('wows_registration_starts_total'),
                            ]);
                            for (const result of telemetryResults) {
                                if (result.status === 'rejected') {
                                    console.error('[auth] failed to record registration telemetry', result.reason);
                                }
                            }
                        } catch (error) {
                            console.error('[auth] failed to record registration start event or telemetry', error);
                        }
                    },
                },
            },
        },
        user: {
            /**
              * The sign-up form has always collected these, but they were only
              * ever put on the Inngest event for the welcome-email prompt and
              * then thrown away — nothing reached the user document. Declaring
              * them here is what lets `signUpEmail` persist them and what makes
              * the settings page able to read them back.
              *
              * Every one is optional: accounts created before this existed have
              * none of these fields, so readers must tolerate `undefined`.
              */
            additionalFields: {
                country: { type: 'string', required: false, input: true },
                investmentGoals: { type: 'string', required: false, input: true },
                riskTolerance: { type: 'string', required: false, input: true },
                preferredIndustry: { type: 'string', required: false, input: true },
                /**
                 * Opt-out rather than opt-in so existing users keep receiving
                 * the digest they already get. `input: false` keeps it out of
                 * the sign-up payload — it is only ever set from the settings
                 * page or the unsubscribe link.
                 */
                dailyDigestOptOut: {
                    type: 'boolean',
                    required: false,
                    defaultValue: false,
                    input: false,
                },
                // Internal idempotency marker for the post-verification
                // welcome event. It is never accepted from user input.
                welcomeEmailSent: {
                    type: 'boolean',
                    required: false,
                    defaultValue: false,
                    input: false,
                },
                // Expiry deadline for unverified account deletion.
                // Absent on historical legacy accounts to ensure they are never swept up.
                verificationExpiresAt: {
                    type: 'date',
                    required: false,
                    input: false,
                },
            },
        },
        plugins: [
            nextCookies(),
            ...(signupSecurity.turnstileSecretKey
                ? [captcha({
                    provider: 'cloudflare-turnstile',
                    secretKey: signupSecurity.turnstileSecretKey,
                    endpoints: ['/sign-up/email'],
                    expectedAction: 'sign_up',
                })]
                : []),
        ],
    });
};

let authInstance: ReturnType<typeof createAuth> | null = null;

export const getAuth = async () => {
    if (authInstance) return authInstance;

    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;

    if (!db) throw new Error('MongoDB connection not found');

    authInstance = createAuth(db);

    return authInstance;
}
