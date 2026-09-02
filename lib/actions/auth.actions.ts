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
import { BACKUP_MAINTENANCE_MESSAGE, isBackupWriteBlockedError, withWritePermit } from '../../database/backup-gate.ts';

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

type PublicSignUpData = SignUpFormData & { captchaToken?: string | null };

export const signUpWithEmail = async ({ email, password, fullName, country, investmentGoals, riskTolerance, preferredIndustry, captchaToken }: PublicSignUpData) => {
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
            body: { email, password, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry },
            headers: reqHeaders,
        });

        return response;
    });
};

export const signInWithEmail = async ({ email, password }: SignInFormData) =>
    attempt('Sign in', 'Could not sign in. If you just created an account, check your inbox to verify your email.', async () => {
        const auth = await getAuth();
        const credentials = { email, password };

        try {
            return await auth.api.signInEmail({ body: credentials, headers: await headers() });
        } catch (error) {
            if (!isEmailNotVerifiedError(error)) throw error;

            // Better Auth reaches EMAIL_NOT_VERIFIED only after validating the
            // credential password. That makes this a safe point to grandfather
            // accounts created before mandatory verification was introduced.
            if (await verifyLegacyEmailAccount(email)) {
                return auth.api.signInEmail({ body: credentials, headers: await headers() });
            }

            // A genuinely new, unverified account remains blocked but receives
            // a fresh link. sendOnSignIn is disabled in auth.ts to avoid first
            // emailing legacy accounts that are immediately upgraded above.
            await auth.api.sendVerificationEmail({
                body: { email, callbackURL: '/' },
                headers: await headers(),
            });
            throw error;
        }
    });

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
