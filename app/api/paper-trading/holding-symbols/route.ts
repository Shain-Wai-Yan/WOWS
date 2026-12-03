import { NextResponse } from "next/server";
import { getMyPaperPositionSymbols } from "@/lib/actions/paperTrading.actions";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const symbols = await getMyPaperPositionSymbols();
    return NextResponse.json(symbols, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("[api/paper-trading/holding-symbols] Failed to load holdings", error);
    return NextResponse.json(
      { error: "Unable to load holding symbols." },
      {
        status: 503,
        headers: {
          "Cache-Control": "private, no-store",
        },
      },
    );
  }
}

