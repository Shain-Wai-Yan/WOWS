import { Inngest } from "inngest";

export const inngest = new Inngest({
    id: "wows-background-jobs",
    ai: { gemini: { apiKey: process.env.GEMINI_API_KEY! } },
});
