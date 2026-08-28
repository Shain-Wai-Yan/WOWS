'use server';

import { getAuth } from "../../lib/better-auth/auth.ts";
import { headers } from "next/headers";

type ActionResult<T> = { success: true; data: T } | { success: false; error: string };

async function attempt<T>(label: string, fallbackMessage: string, run: () => Promise<T>): Promise<ActionResult<T>> {
    try {
        return { success: true, data: await run() };
    } catch (e) {
        console.error(`${label} failed`, e);
        return { success: false, error: fallbackMessage };
    }
}

/**
 * Fire-and-forget POST to the standalone paper-trading-worker's /trigger/signup
 * endpoint, which runs runWelcomeEmail (Gemini summary → Resend).
 *
 * Welcome email is best-effort: a network hiccup or a cold-starting worker
 * must never block or fail the sign-up response. We log the error and move on.
 *
 * Set PAPER_WORKER_URL to the worker's base URL (e.g. https://worker.example.com).
 * Leave it unset in local dev to skip the email silently.
 */
async function triggerWelcomeEmail(payload: {
    email: string; name: string; country: string;
    investmentGoals: string; riskTolerance: string; preferredIndustry: string;
}) {
    const workerUrl = process.env.PAPER_WORKER_URL;
    if (!workerUrl) return; // not configured — skip silently in local dev

    try {
        const res = await fetch(`${workerUrl}/trigger/signup`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Paper-Worker-Secret': process.env.PAPER_WORKER_WEBHOOK_SECRET || '',
            },
            body: JSON.stringify(payload),
            // Don't hang the signup response — worker responds 202 Accepted
            // almost instantly and then handles Gemini in the background.
            signal: AbortSignal.timeout(5_000),
        });
        if (!res.ok) {
            console.error(`[signup-email] worker responded ${res.status}`);
        }
    } catch (e) {
        // Worker is unreachable (cold start, deploy gap). Email is skipped for
        // this signup. Not an error the user should see.
        console.error('[signup-email] worker unreachable, welcome email skipped', e);
    }
}

export const signUpWithEmail = async ({ email, password, fullName, country, investmentGoals, riskTolerance, preferredIndustry, invitationCode }: SignUpFormData) => {
    if (invitationCode !== process.env.SHAIN_STUDIO_INVITATION_CODE) {
        return { success: false, error: 'Invalid invitation code. Please check the code and try again.' } as const;
    }

    return attempt('Sign up', 'An error occurred during sign up. Please try again.', async () => {
        const auth = await getAuth();
        // The profile fields are persisted on the user document via the
        // `additionalFields` declared in `lib/better-auth/auth.ts`. They used
        // to travel only on the Inngest event below, which meant the sign-up
        // form collected four answers and stored none of them.
        const response = await auth.api.signUpEmail({
            body: { email, password, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry },
        });

        if (response) {
            // Detached — never awaited on the sign-up critical path.
            triggerWelcomeEmail({ email, name: fullName, country, investmentGoals, riskTolerance, preferredIndustry })
                .catch(() => { /* already logged inside triggerWelcomeEmail */ });
        }

        return response;
    });
};

export const signInWithEmail = async ({ email, password }: SignInFormData) =>
    attempt('Sign in', 'Invalid credentials. Please check your email and password.', async () => {
        const auth = await getAuth();
        return auth.api.signInEmail({ body: { email, password } });
    });

export const signOut = async () => {
    const result = await attempt('Sign out', 'Sign out failed', async () => {
        const auth = await getAuth();
        await auth.api.signOut({ headers: await headers() });
    });
    return result.success ? undefined : result;
};
