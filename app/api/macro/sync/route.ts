import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";

export const maxDuration = 300;

function reply(body: object, status = 200) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(status === 409 ? { "Retry-After": "30" } : {}),
    },
  });
}

/** Refreshes shared macro data for trusted server-to-server jobs. */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return reply({ success: false, error: "Macro synchronization is unavailable" }, 503);

  const expected = Buffer.from(`Bearer ${secret}`);
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return reply({ success: false, error: "Unauthorized" }, 401);
  }

  try {
    const { syncLiveMacroData } = await import("@/lib/macro/service");
    const outcome = await syncLiveMacroData();
    if (outcome.status === "busy") {
      return reply({ success: false, error: "Macro synchronization is already running" }, 409);
    }
    if (outcome.status === "unavailable") {
      return reply({ success: false, error: "Macro synchronization is unavailable" }, 503);
    }
    if (outcome.status === "updated") {
      revalidatePath("/economy");
      revalidatePath("/economy/[country]", "page");
      revalidatePath("/api/workstation/economy");
    }
    return reply(outcome.result);
  } catch {
    console.error("[MacroSyncRoute] Sync failed");
    return reply({ success: false, error: "Internal sync failure" }, 500);
  }
}
