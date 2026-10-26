import { NextResponse } from "next/server";
import { listScreenerPresets } from "@/lib/actions/screenerPreset.actions";

// Reads must not dispatch a Server Action from an Activity mount effect: action
// responses update the router tree, which can reactivate that effect again.
export async function GET() {
  try {
    return NextResponse.json(await listScreenerPresets(), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Saved filters unavailable" }, { status: 503 });
  }
}
