'use server';

import { getAuth } from "../../lib/better-auth/auth.ts";
import { headers } from "next/headers";
import { getSignupSecurityConfig } from "../better-auth/signup-security.ts";
import {
    isEmailNotVerifiedError,
    verifyLegacyEmailAccount,
} from "../better-auth/legacy-email.ts";

type ActionResult<T> = { success: true; data: T } | { success: false; error: string };

async function attempt<T>(label: string, fallbackMessage: string, run: () => Promise<T>): Promise<ActionResult<T>> {
    try {
        return { success: true, data: await run() };
    } catch (e) {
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
        // The profile fields are persisted on the user document via the
        // `additionalFields` declared in `lib/better-auth/auth.ts`. They used
        // to travel only on the Inngest event below, which meant the sign-up
        // form collected four answers and stored none of them.
        const response = await auth.api.signUpEmail({
            body: { email, password, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry },
            headers: captchaToken ? { 'x-captcha-response': captchaToken } : undefined,
        });

        return response;
    });
};

export const signInWithEmail = async ({ email, password }: SignInFormData) =>
    attempt('Sign in', 'Could not sign in. If you just created an account, check your inbox to verify your email.', async () => {
        const auth = await getAuth();
        const credentials = { email, password };

        try {
            return await auth.api.signInEmail({ body: credentials });
        } catch (error) {
            if (!isEmailNotVerifiedError(error)) throw error;

            // Better Auth reaches EMAIL_NOT_VERIFIED only after validating the
            // credential password. That makes this a safe point to grandfather
            // accounts created before mandatory verification was introduced.
            if (await verifyLegacyEmailAccount(email)) {
                return auth.api.signInEmail({ body: credentials });
            }

            // A genuinely new, unverified account remains blocked but receives
            // a fresh link. sendOnSignIn is disabled in auth.ts to avoid first
            // emailing legacy accounts that are immediately upgraded above.
            await auth.api.sendVerificationEmail({
                body: { email, callbackURL: '/' },
            });
            throw error;
        }
    });

export const signOut = async () => {
    const result = await attempt('Sign out', 'Sign out failed', async () => {
        const auth = await getAuth();
        await auth.api.signOut({ headers: await headers() });
    });
    return result.success ? undefined : result;
};
