import { NextRequest, NextResponse } from 'next/server';
import { getNewsAIProvider } from '@/lib/news/ai/nvidia-nim';
import { isValidTickerSymbol } from '@/lib/news/entity-resolver';
import { isNewsEnrichRateLimited } from '@/lib/redis/rate-limit';
import { getSessionUserId } from '@/lib/better-auth/session';
import { createHash } from 'node:crypto';

export async function POST(request: NextRequest) {
  try {
    const userId = await getSessionUserId();
    const ip =
      request.headers.get('cf-connecting-ip')?.trim() ||
      request.headers.get('x-real-ip')?.trim() ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
    const clientKey = userId
      ? `user:${userId}`
      : ip
      ? `ip:${ip}`
      : `guest:${createHash('sha256').update(request.headers.get('user-agent') || 'anon').digest('hex').slice(0, 16)}`;

    if (await isNewsEnrichRateLimited(clientKey)) {
      return NextResponse.json(
        { error: 'AI analysis requests are temporarily rate limited. Please wait a moment.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Valid JSON payload is required' }, { status: 400 });
    }

    const { headline: rawHeadline, summary: rawSummary, source: rawSource, storyId } = body;

    if (!rawHeadline || typeof rawHeadline !== 'string' || !rawHeadline.trim()) {
      return NextResponse.json({ error: 'Headline is required' }, { status: 400 });
    }

    const headline = String(rawHeadline).trim().slice(0, 400);
    const summary = rawSummary ? String(rawSummary).trim().slice(0, 1000) : '';
    const source = rawSource ? String(rawSource).trim().slice(0, 100) : 'Market Wire';

    const provider = getNewsAIProvider();
    if (!provider) {
      return NextResponse.json(
        { error: 'AI provider is not enabled or API key is missing' },
        { status: 503 }
      );
    }

    const id = storyId || 'adhoc_story';
    const enrichments = await provider.enrichStories([
      {
        storyId: id,
        headline,
        summary: summary || '',
        primaryAuthority: source || 'Market Wire',
      },
    ]);

    let enrichment = enrichments.get(id) || (enrichments.size > 0 ? enrichments.values().next().value : null);
    let isAi = true;

    if (!enrichment) {
      console.warn(`[API /api/news/enrich] Inference returned no enrichment for "${headline}". Generating resilient deterministic baseline.`);
      const { classifyHeadline } = await import('@/lib/news/deterministic-rules');
      const { resolveEntities } = await import('@/lib/news/entity-resolver');

      const classified = classifyHeadline(headline, summary);
      const entities = resolveEntities(headline, summary);

      enrichment = {
        eventCategory: classified.category,
        importance: classified.importance,
        direction: classified.direction,
        affectedTickers: entities.tickers.slice(0, 8),
        macroAssets: classified.macroAssets || [],
        confidence: 0.8,
        impactSummary: classified.impactSummary,
        tradingImplication: 'Tactical positioning: monitor breakout levels and key volume liquidity.',
      };
      isAi = false;
    }

    return NextResponse.json({
      success: true,
      enrichment: {
        ...enrichment,
        affectedTickers: (enrichment.affectedTickers || []).filter(isValidTickerSymbol).slice(0, 8),
        isAiEnriched: isAi,
      },
    });
  } catch (error) {
    console.error('[API /api/news/enrich Error]:', error);
    return NextResponse.json(
      { error: 'Failed to generate ad-hoc AI enrichment' },
      { status: 500 }
    );
  }
}
