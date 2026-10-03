import { NextRequest, NextResponse } from "next/server";
import { getWorkstationNews } from "@/lib/news/workstation";
import { isWorkstationNewsRateLimited } from "@/lib/redis/rate-limit";
import { getSessionUserId } from "@/lib/better-auth/session";

import { createHash } from "node:crypto";

const MAX_SYMBOLS = 16;

export async function GET(request: NextRequest) {
  const userId = await getSessionUserId();
  const isAuthenticated = Boolean(userId);
  const ip =
    request.headers.get("cf-connecting-ip")?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientKey = userId
    ? `user:${userId}`
    : ip
    ? `ip:${ip}`
    : `guest:${createHash("sha256").update(request.headers.get("user-agent") || "anon").digest("hex").slice(0, 16)}`;

  if (await isWorkstationNewsRateLimited(clientKey)) {
    return NextResponse.json(
      { articles: [], unavailableSymbols: [], error: "News requests are temporarily rate limited." },
      { status: 429, headers: { "Cache-Control": "private, no-store", "Retry-After": "60" } },
    );
  }

  // Guests are capped at 6 symbols (standard dashboard mover preview), while authenticated users can query up to 16
  const maxSymbols = isAuthenticated ? MAX_SYMBOLS : 6;
  const symbols = Array.from(new Set(
    (request.nextUrl.searchParams.get("symbols") ?? "")
      .split(",")
      .map((symbol) => symbol.trim().toUpperCase())
      .filter((symbol) => /^[A-Z0-9.\-=_:/]{1,32}$/i.test(symbol)),
  )).slice(0, maxSymbols);

  if (symbols.length === 0) return NextResponse.json({ articles: [], unavailableSymbols: [] });

  try {
    // Dual-Tier Shield: Guests are strictly served from internal cached wire + crypto engines.
    // External paid API fallbacks (Finnhub) are strictly restricted to authenticated users.
    const result = await getWorkstationNews(symbols, {
      allowExternalProvider: isAuthenticated,
    });
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": isAuthenticated
          ? "private, max-age=300, stale-while-revalidate=600"
          : "public, max-age=180, stale-while-revalidate=300",
      },
    });
  } catch (error) {
    console.error("[workstation-news] route failed", error);
    return NextResponse.json(
      { articles: [], unavailableSymbols: symbols },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
