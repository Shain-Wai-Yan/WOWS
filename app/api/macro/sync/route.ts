import { NextRequest, NextResponse } from "next/server";
import { syncLiveMacroData } from "@/lib/macro/service";

export const dynamic = "force-dynamic";

/**
 * On-demand synchronization endpoint for macroeconomic telemetry.
 *
 * Pulls latest published indicators from FRED (US Unemployment, Fed Funds, 10Y Yield)
 * and World Bank Indicators API, updating Upstash Redis cache.
 *
 * Protected: requires matching CRON_SECRET if configured, or same-origin browser request.
 */
export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const expectedSecret = process.env.CRON_SECRET;
    const isCronAuthorized =
      Boolean(expectedSecret) && authHeader === `Bearer ${expectedSecret}`;

    // If a CRON_SECRET is configured, require either authorization header or same-origin request
    if (expectedSecret && !isCronAuthorized) {
      const secFetchSite = req.headers.get("sec-fetch-site");
      const host = req.headers.get("host") || "";
      const referer = req.headers.get("referer") || "";
      const isSameOrigin =
        secFetchSite === "same-origin" || (referer && referer.includes(host));

      if (!isSameOrigin) {
        return NextResponse.json(
          { success: false, error: "Unauthorized: Invalid or missing authorization token" },
          { status: 401 }
        );
      }
    }

    const result = await syncLiveMacroData();
    return NextResponse.json(result);
  } catch (error) {
    console.error("[MacroSyncRoute] Sync failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal sync failure",
      },
      { status: 500 }
    );
  }
}

