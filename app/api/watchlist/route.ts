import { NextResponse } from "next/server";
import { getWatchlistItems } from "@/lib/actions/watchlist.actions";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await getWatchlistItems();
    return NextResponse.json(items, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("[api/watchlist] Failed to load watchlist items", error);
    return NextResponse.json(
      { error: "Unable to load watchlist items." },
      {
        status: 503,
        headers: {
          "Cache-Control": "private, no-store",
        },
      },
    );
  }
}

