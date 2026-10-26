import { NextResponse } from "next/server";
import { getWorldEconomyDashboardData } from "@/lib/macro/service";

export const revalidate = 300;

export async function GET() {
  try {
    return NextResponse.json(await getWorldEconomyDashboardData(), {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (error) {
    console.error("[workstation/economy]", error);
    return NextResponse.json({ error: "World economy is temporarily unavailable" }, { status: 503 });
  }
}
