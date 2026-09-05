import {serve} from "inngest/next";
import {inngest} from "@/lib/inngest/client";
import {processDigestEmailQueue, processTransactionalEmailQueue, sendDailyNewsSummary, sendSignUpEmail, warmDailyBars, expireUnverifiedRegistration} from "@/lib/inngest/functions";

export const { GET, POST, PUT } = serve({
    client: inngest,
    functions: [sendSignUpEmail, sendDailyNewsSummary, processTransactionalEmailQueue, processDigestEmailQueue, warmDailyBars, expireUnverifiedRegistration],
})
