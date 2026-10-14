import { EventSchemas, Inngest } from "inngest";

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
};

export const inngest = new Inngest({
    id: "wows-background-jobs",
    ai: { gemini: { apiKey: process.env.GEMINI_API_KEY! } },
    schemas: new EventSchemas().fromRecord<AppEvents>(),
});
