'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { getAuth } from '../../lib/better-auth/auth.ts';
import * as alertEngine from '../../lib/alerts/alert-engine.ts';
import { getExecutionPrice } from '../../lib/paper-trading/pricing.ts';
import type { AlertCondition } from '../../database/models/alert.model.ts';

/**
 * Session-resolving wrappers over the alert engine.
 *
 * Deliberately thin — all the logic lives in `lib/alerts/`, which takes a
 * `userId` and knows nothing about requests. Same split as
 * `lib/actions/paperTrading.actions.ts`, and it is what lets the Inngest cron
 * reuse the engine without a session to resolve.
 */

async function requireUserId(): Promise<string | null> {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user?.id ?? null;
}

export async function getAlerts(): Promise<alertEngine.AlertView[]> {
  const userId = await requireUserId();
  if (!userId) return [];

  try {
    return await alertEngine.listAlertsForUser(userId);
  } catch (err) {
    console.error('getAlerts error:', err);
    return [];
  }
}

export async function createAlert(input: {
  symbol: string;
  company: string;
  condition: AlertCondition;
  threshold: string | number;
  assetType?: 'stock' | 'crypto';
}): Promise<alertEngine.AlertResult & { alert?: alertEngine.AlertView }> {
  const userId = await requireUserId();
  // `/stocks/[symbol]` is public and carries the "Set alert" button, so a
  // signed-out visitor can reach this. The message is what they see in a toast,
  // so it has to name the fix rather than the failure.
  if (!userId) return { success: false, error: 'Sign in to use price alerts.' };

  try {
    const result = await alertEngine.createAlertForUser(userId, input);
    if (result.success) revalidatePath('/alerts');
    return result;
  } catch (err) {
    console.error('createAlert error:', err);
    return { success: false, error: 'Could not create the alert. Please try again.' };
  }
}

export async function deleteAlert(alertId: string): Promise<alertEngine.AlertResult> {
  const userId = await requireUserId();
  // `/stocks/[symbol]` is public and carries the "Set alert" button, so a
  // signed-out visitor can reach this. The message is what they see in a toast,
  // so it has to name the fix rather than the failure.
  if (!userId) return { success: false, error: 'Sign in to use price alerts.' };

  try {
    const result = await alertEngine.deleteAlertForUser(userId, alertId);
    if (result.success) revalidatePath('/alerts');
    return result;
  } catch (err) {
    console.error('deleteAlert error:', err);
    return { success: false, error: 'Could not delete the alert.' };
  }
}

export async function reactivateAlert(alertId: string): Promise<alertEngine.AlertResult> {
  const userId = await requireUserId();
  // `/stocks/[symbol]` is public and carries the "Set alert" button, so a
  // signed-out visitor can reach this. The message is what they see in a toast,
  // so it has to name the fix rather than the failure.
  if (!userId) return { success: false, error: 'Sign in to use price alerts.' };

  try {
    const result = await alertEngine.reactivateAlertForUser(userId, alertId);
    if (result.success) revalidatePath('/alerts');
    return result;
  } catch (err) {
    console.error('reactivateAlert error:', err);
    return { success: false, error: 'Could not re-arm the alert.' };
  }
}

/**
 * Current price for the alert dialog, so it can show what the symbol is trading
 * at and warn when the level being entered would fire immediately.
 */
export async function getCurrentPrice(
  symbol: string,
  assetType: 'stock' | 'crypto' = 'stock',
): Promise<number | null> {
  if (!symbol?.trim()) return null;

  try {
    return await getExecutionPrice(symbol.trim().toUpperCase(), assetType);
  } catch (err) {
    console.error('getCurrentPrice error:', err);
    return null;
  }
}
