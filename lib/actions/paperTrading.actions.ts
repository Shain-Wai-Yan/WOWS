'use server';

import { getAuth } from '@/lib/better-auth/auth';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import * as orderEngine from '@/lib/paper-trading/order-engine';
import { getExecutionPrice } from '@/lib/paper-trading/pricing';
import type { ActionResult, PlaceOrderInput, PortfolioSnapshot, LeaderboardEntry } from '@/lib/paper-trading/types';
import type { AssetType } from '@/lib/paper-trading/engine';

async function getUserId(): Promise<string | null> {
  try {
    const auth = await getAuth();
    const session = await auth.api.getSession({ headers: await headers() });
    return session?.user?.id ?? null;
  } catch (err) {
    console.error('paper-trading auth error:', err);
    return null;
  }
}

const EMPTY: PortfolioSnapshot = {
  authenticated: false,
  valuation: null,
  openOrders: [],
  recentTrades: [],
  equityCurve: [],
  stats: null,
  drawdown: null,
  todayPnl: 0,
  todayPnlPercent: 0,
  recentlyFilledOrders: [],
};

export async function getPortfolio(): Promise<PortfolioSnapshot> {
  const userId = await getUserId();
  if (!userId) return EMPTY;
  try {
    // Opportunistically fill any resting orders so it feels live while active,
    // then enforce maintenance margin. The margin call is explicit because
    // `evaluateUserOpenOrders` no longer runs it, and because loading this page
    // used to be the one moment a breached account was *shown* the margin-call
    // banner while nothing acted on it.
    const account = await orderEngine.getAccountForUser(userId);
    await orderEngine.evaluateUserOpenOrders(userId, account);
    await orderEngine.runMarginCall(userId, account);
    return await orderEngine.buildSnapshot(userId);
  } catch (err) {
    console.error('getPortfolio error:', err);
    return { ...EMPTY, authenticated: true };
  }
}

export async function placeOrder(input: PlaceOrderInput): Promise<ActionResult<PortfolioSnapshot>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    const res = await orderEngine.placeOrderForUser(userId, input);
    if (!res.ok) return { success: false, error: res.error };
    revalidatePath('/trade');
    return { success: true, data: await orderEngine.buildSnapshot(userId) };
  } catch (err) {
    console.error('placeOrder error:', err);
    return { success: false, error: 'Failed to place order' };
  }
}

export async function cancelOrder(orderId: string): Promise<ActionResult<PortfolioSnapshot>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    const res = await orderEngine.cancelOrderForUser(userId, orderId);
    if (!res.ok) return { success: false, error: res.error };
    revalidatePath('/trade');
    return { success: true, data: await orderEngine.buildSnapshot(userId) };
  } catch (err) {
    console.error('cancelOrder error:', err);
    return { success: false, error: 'Failed to cancel order' };
  }
}

/**
 * Save or clear a trade's journal note.
 *
 * Returns the stored note rather than a fresh `PortfolioSnapshot`, unlike the
 * order actions above, and deliberately does **not** `revalidatePath('/trade')`.
 * Revalidating re-runs the page, which calls `getPortfolio()` — so saving a
 * sentence of your own prose would re-quote every held symbol, fill resting
 * orders and run a margin call. Editing a note changes nothing a server
 * component renders, and the client patches the one row it edited.
 */
export async function annotateTrade(
  tradeId: string,
  note: string,
): Promise<ActionResult<{ note?: string }>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    const res = await orderEngine.annotateTradeForUser(userId, tradeId, note);
    if (!res.ok) return { success: false, error: res.error };
    return { success: true, data: { note: res.note } };
  } catch (err) {
    console.error('annotateTrade error:', err);
    return { success: false, error: 'Failed to save note' };
  }
}

export async function resetAccount(): Promise<ActionResult<PortfolioSnapshot>> {
  const userId = await getUserId();
  if (!userId) return { success: false, error: 'Not authenticated' };
  try {
    await orderEngine.resetAccountForUser(userId);
    revalidatePath('/trade');
    return { success: true, data: await orderEngine.buildSnapshot(userId) };
  } catch (err) {
    console.error('resetAccount error:', err);
    return { success: false, error: 'Failed to reset account' };
  }
}

export async function getLivePrice(symbol: string, assetType: AssetType): Promise<number | null> {
  try {
    return await getExecutionPrice(symbol, assetType);
  } catch {
    return null;
  }
}

export async function getLeaderboard(): Promise<LeaderboardEntry[]> {
  const userId = await getUserId();
  try {
    return await orderEngine.getLeaderboard(userId);
  } catch (err) {
    console.error('getLeaderboard error:', err);
    return [];
  }
}
