/* eslint-disable @typescript-eslint/no-explicit-any -- Better Auth plugin/config objects are loosely typed */
import { betterAuth } from "better-auth";
import { mongodbAdapter} from "better-auth/adapters/mongodb";
import { connectToDatabase} from "../../database/mongoose.ts";
import { nextCookies} from "better-auth/next-js";

/**
 * Built through a named factory rather than inline in `getAuth` so the instance
 * type is inferred from these exact options. Annotating the cache as
 * `ReturnType<typeof betterAuth>` widens it back to the generic instance and
 * loses the `additionalFields` below — which shows up as `signUpEmail` refusing
 * to accept `country` and friends.
 */
const createAuth = (db: any) =>
    betterAuth({
        database: mongodbAdapter(db),
        secret: process.env.BETTER_AUTH_SECRET,
        baseURL: process.env.BETTER_AUTH_URL,
        emailAndPassword: {
            enabled: true,
            disableSignUp: false,
            requireEmailVerification: false,
            minPasswordLength: 8,
            maxPasswordLength: 128,
            autoSignIn: true,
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
            },
        },
        plugins: [nextCookies()],
    });

let authInstance: ReturnType<typeof createAuth> | null = null;

export const getAuth = async () => {
    if (authInstance) return authInstance;

    const mongoose = await connectToDatabase();
    const db = mongoose.connection.db;

    if (!db) throw new Error('MongoDB connection not found');

    authInstance = createAuth(db);

    return authInstance;
}
