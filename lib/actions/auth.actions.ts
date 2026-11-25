'use server';

import { getAuth } from "../../lib/better-auth/auth.ts";
import { headers } from "next/headers";
import { getSignupSecurityConfig } from "../better-auth/signup-security.ts";
import {
    isEmailNotVerifiedError,
    verifyLegacyEmailAccount,
} from "../better-auth/legacy-email.ts";
import {
    normalizeRecoveryEmail,
    validateResetPassword,
} from "../better-auth/password-recovery.ts";
import { resolveAuthBaseURL } from "../better-auth/base-url.ts";
import { getSafeInternalRedirect } from "../config/visitor-gate.ts";
import { BACKUP_MAINTENANCE_MESSAGE, isBackupWriteBlockedError, withWritePermit } from '../../database/backup-gate.ts';

import { inngest } from "../inngest/client.ts";
import { connectToDatabase } from "../../database/mongoose.ts";
import { isVerificationEmailRateLimited } from "../redis/rate-limit.ts";

type ActionResult<T> = { success: true; data: T } | { success: false; error: string };

async function attempt<T>(label: string, fallbackMessage: string, run: () => Promise<T>): Promise<ActionResult<T>> {
    try {
        return { success: true, data: await withWritePermit(`auth.${label.toLowerCase().replaceAll(' ', '-')}`, run) };
    } catch (e) {
        if (isBackupWriteBlockedError(e)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
        console.error(`${label} failed`, e);
        return { success: false, error: fallbackMessage };
    }
}

type PublicSignUpData = SignUpFormData & { captchaToken?: string | null; redirect?: string };

export const signUpWithEmail = async ({ email, password, fullName, country, investmentGoals, riskTolerance, preferredIndustry, captchaToken, redirect }: PublicSignUpData) => {
    const signupSecurity = getSignupSecurityConfig();
    if (!signupSecurity.isReady) {
        return { success: false, error: 'Sign up is temporarily unavailable. Please try again later.' } as const;
    }
    if (signupSecurity.isProduction && !captchaToken) {
        return { success: false, error: 'Please complete the security check and try again.' } as const;
    }

    return attempt('Sign up', 'An error occurred during sign up. Please try again.', async () => {
        const auth = await getAuth();
        const reqHeaders = new Headers(await headers());
        if (captchaToken) {
            reqHeaders.set('x-captcha-response', captchaToken);
        }

        // The profile fields are persisted on the user document via the
        // `additionalFields` declared in `lib/better-auth/auth.ts`. They used
        // to travel only on the Inngest event below, which meant the sign-up
        // form collected four answers and stored none of them.
        const response = await auth.api.signUpEmail({
            body: { email, password, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry, callbackURL: getSafeInternalRedirect(redirect, '/dashboard') },
            headers: reqHeaders,
        });

        return response;
    });
};

export const signInWithEmail = async ({ email, password }: SignInFormData): Promise<ActionResult<unknown>> => {
    const auth = await getAuth();
    const credentials = { email, password };

    try {
        const result = await withWritePermit('auth.sign-in', async () =>
            auth.api.signInEmail({ body: credentials, headers: await headers() })
        );
        return { success: true, data: result };
    } catch (error) {
        if (isBackupWriteBlockedError(error)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };

        if (isEmailNotVerifiedError(error)) {
            // Better Auth reaches EMAIL_NOT_VERIFIED only after validating the
            // credential password. That makes this a safe point to grandfather
            // accounts created before mandatory verification was introduced.
            if (await verifyLegacyEmailAccount(email)) {
                const result = await withWritePermit('auth.sign-in', async () =>
                    auth.api.signInEmail({ body: credentials, headers: await headers() })
                );
                return { success: true, data: result };
            }

            // A genuinely unverified account receives an explicit instruction.
            // Passive notification avoids turning sign-in attempts into unsolicited outbound emails.
            return {
                success: false,
                error: 'Please verify your email before signing in. Check your inbox or request a new link below.',
            };
        }

        console.error('Sign in failed', error);
        return { success: false, error: 'Invalid email or password. Please check your credentials.' };
    }
};

export async function resendVerificationEmail(emailInput: unknown, redirect?: string): Promise<ActionResult<undefined>> {
    const email = typeof emailInput === 'string' ? emailInput.trim().toLowerCase() : '';
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
        return { success: false, error: 'Enter a valid email address.' };
    }

    if (await isVerificationEmailRateLimited(email)) {
        return { success: false, error: 'Too many requests. Please try again later.' };
    }

    return attempt('Resend verification email', 'Could not send verification email. Please try again later.', async () => {
        const auth = await getAuth();

        // 1. Send the verification email first
        await auth.api.sendVerificationEmail({
            body: { email, callbackURL: getSafeInternalRedirect(redirect, '/dashboard') },
            headers: await headers(),
        });

        // 2. Only after email send succeeds, update deadline and dispatch sleeper using the exact same nextExpiry
        const nextExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const mongoose = await connectToDatabase();
        const db = mongoose.connection.db;
        if (db) {
            const user = await db.collection('user').findOneAndUpdate(
                { email, emailVerified: { $ne: true }, verificationExpiresAt: { $exists: true } },
                { $set: { verificationExpiresAt: nextExpiry, updatedAt: new Date() } },
                { returnDocument: 'after' },
            );

            if (user) {
                const userStringId = user.id || user._id.toString();
                try {
                    await inngest.send({
                        name: 'app/registration.started',
                        data: {
                            id: userStringId,
                            expiresAt: nextExpiry.toISOString(),
                        },
                    });
                } catch (inngestErr) {
                    console.error('[auth] failed to dispatch resend registration sleeper', inngestErr);
                }
            }
        }

        return undefined;
    });
}

export async function requestPasswordReset(emailInput: unknown): Promise<ActionResult<undefined>> {
    const email = normalizeRecoveryEmail(emailInput);
    if (!email) return { success: false, error: 'Enter a valid email address.' };

    try {
        const auth = await getAuth();
        await withWritePermit('auth.request-password-reset', async () => auth.api.requestPasswordReset({
            body: {
                email,
                redirectTo: `${resolveAuthBaseURL()}/reset-password`,
            },
            headers: await headers(),
        }));
        // Better Auth intentionally returns the same success response whether
        // the account exists or not, preventing account enumeration.
        return { success: true, data: undefined };
    } catch (error) {
        if (isBackupWriteBlockedError(error)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
        console.error('[auth] password reset request failed', error);
        return { success: false, error: 'Could not send a reset email. Please try again later.' };
    }
}

export async function completePasswordReset(input: {
    token: unknown;
    newPassword: unknown;
}): Promise<ActionResult<undefined>> {
    const token = typeof input.token === 'string' && input.token.length > 0 && input.token.length <= 256
        ? input.token
        : null;
    const passwordError = validateResetPassword(input.newPassword);
    if (!token) return { success: false, error: 'This password reset link is invalid or expired. Request a new one.' };
    if (passwordError) return { success: false, error: passwordError };

    try {
        const auth = await getAuth();
        await withWritePermit('auth.reset-password', async () => auth.api.resetPassword({
            body: { token, newPassword: input.newPassword as string },
            headers: await headers(),
        }));
        return { success: true, data: undefined };
    } catch (error) {
        if (isBackupWriteBlockedError(error)) return { success: false, error: BACKUP_MAINTENANCE_MESSAGE };
        // Treat malformed, expired, and previously consumed tokens identically.
        return { success: false, error: 'This password reset link is invalid or expired. Request a new one.' };
    }
}

export const signOut = async () => {
    const result = await attempt('Sign out', 'Sign out failed', async () => {
        const auth = await getAuth();
        await auth.api.signOut({ headers: await headers() });
    });
    return result.success ? undefined : result;
};
