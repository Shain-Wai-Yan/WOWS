import { NextRequest, NextResponse } from "next/server";
import { getWorkstationNews } from "@/lib/news/workstation";
import { isWorkstationNewsRateLimited } from "@/lib/redis/rate-limit";
import { getSessionUserId } from "@/lib/better-auth/session";

const MAX_SYMBOLS = 8;

export async function GET(request: NextRequest) {
  // The route is only used by the signed-in workstation. Keeping the provider
  // proxy behind the same session boundary prevents anonymous callers from
  // spending our Finnhub quota with arbitrary symbol lists.
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in to view workstation news." }, { status: 401 });
  }

  if (await isWorkstationNewsRateLimited(userId)) {
    return NextResponse.json(
      { articles: [], unavailableSymbols: [], error: "News requests are temporarily rate limited." },
      { status: 429, headers: { "Cache-Control": "private, no-store", "Retry-After": "60" } },
    );
  }

  const symbols = Array.from(new Set(
    (request.nextUrl.searchParams.get("symbols") ?? "")
      .split(",")
      .map((symbol) => symbol.trim().toUpperCase())
      .filter((symbol) => /^[A-Z0-9.\-=]{1,24}$/.test(symbol)),
  )).slice(0, MAX_SYMBOLS);

  if (symbols.length === 0) return NextResponse.json({ articles: [], unavailableSymbols: [] });

  try {
    const result = await getWorkstationNews(symbols);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, max-age=300, stale-while-revalidate=600" },
    });
  } catch (error) {
    console.error("[workstation-news] route failed", error);
    return NextResponse.json(
      { articles: [], unavailableSymbols: symbols },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
