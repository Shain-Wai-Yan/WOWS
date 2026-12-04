import { EventSchemas, Inngest } from "inngest";
import { resolveInngestAppId } from "./scope.ts";

type AppEvents = {
    "app/user.created": {
        data: {
            id: string;
            email: string;
            name: string;
            country: string;
            investmentGoals: string;
            riskTolerance: string;
            preferredIndustry: string;
        };
    };
    "app/registration.started": {
        data: {
            id: string;
            expiresAt: string;
        };
    };
    "app/send.daily.news": {
        data: Record<string, never>;
    };
    "app/portfolio.sync-regime": {
        data: Record<string, never>;
    };
    "app/macro.sync-market": {
        data: Record<string, never>;
    };
    "app/macro.sync-rates": {
        data: Record<string, never>;
    };
    "app/macro.sync-release": {
        data: Record<string, never>;
    };
};

export { INNGEST_DEFAULT_APP_ID, resolveInngestAppId } from "./scope.ts";

export const inngest = new Inngest({
    id: resolveInngestAppId(),
    ai: { gemini: { apiKey: process.env.GEMINI_API_KEY! } },
    schemas: new EventSchemas().fromRecord<AppEvents>(),
});
