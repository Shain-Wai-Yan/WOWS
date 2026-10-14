import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/better-auth/session';
import { verifyBotAuth } from '../../webhooks/bot/route';
import { syncAccountCoreRegime } from '@/lib/bot-trading/core-regime';

export const dynamic = 'force-dynamic';

async function resolveTargetUserId(req: NextRequest): Promise<string | null> {
  const isBot = verifyBotAuth(req);
  if (isBot) {
    const { searchParams } = new URL(req.url);
    return searchParams.get('userId') || process.env.BOT_ACCOUNT_USER_ID || 'bot-alpha';
  }

  // Session user
  const sessionUserId = await getSessionUserId();
  if (sessionUserId) {
    return sessionUserId;
  }

  // Fallback for public demo/preview if requested
  const { searchParams } = new URL(req.url);
  const requestedUserId = searchParams.get('userId');
  if (requestedUserId && (requestedUserId === 'bot-alpha' || requestedUserId === 'demo')) {
    return requestedUserId;
  }

  return null;
}

/**
 * GET /api/portfolio/core-rebalance
 * Reads the latest 200-day SMA macro regime and evaluates +-5% drift bands.
 */
export async function GET(req: NextRequest) {
  try {
    const userId = await resolveTargetUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized: Session or Bot API Key required' }, { status: 401 });
    }

    const result = await syncAccountCoreRegime(userId, false);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[CoreRebalance GET Error]', msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

/**
 * POST /api/portfolio/core-rebalance
 * Evaluates regime and optionally rebalances asset allocations if drift threshold is breached.
 */
export async function POST(req: NextRequest) {
  try {
    const userId = await resolveTargetUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized: Session or Bot API Key required' }, { status: 401 });
    }

    let applyRebalance = false;
    try {
      const body = await req.json();
      if (body && typeof body.applyRebalance === 'boolean') {
        applyRebalance = body.applyRebalance;
      }
    } catch {
      // Empty body is acceptable; defaults applyRebalance to false
    }

    const result = await syncAccountCoreRegime(userId, applyRebalance);
    return NextResponse.json({ success: true, rebalanced: applyRebalance && result.drift.rebalanceRequired, ...result });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[CoreRebalance POST Error]', msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
