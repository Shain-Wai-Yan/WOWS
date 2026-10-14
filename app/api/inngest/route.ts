import {serve} from "inngest/next";
import {inngest} from "@/lib/inngest/client";
import {sendDailyNewsSummary, sendSignUpEmail, warmDailyBars, expireUnverifiedRegistration, syncCoreRegimeDaily} from "@/lib/inngest/functions";

export const { GET, POST, PUT } = serve({
    client: inngest,
    functions: [sendSignUpEmail, sendDailyNewsSummary, warmDailyBars, expireUnverifiedRegistration, syncCoreRegimeDaily],
})

